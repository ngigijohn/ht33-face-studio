'use strict';
/* =========================================================================
   Element animations. Each element can stack several; they modify the
   resolved transform / opacity / hue every frame.
   ========================================================================= */
const ANIM_TYPES = {
  spin:   { l: 'Spin', amt: ['Turns per loop', 1, -10, 10, 0.25] },
  sway:   { l: 'Sway (rotate back and forth)', amt: ['Angle °', 15, 0, 180, 1] },
  pulse:  { l: 'Pulse (scale)', amt: ['Amount', 0.12, 0, 2, 0.01] },
  breathe:{ l: 'Breathe (fade)', amt: ['Depth', 0.6, 0, 1, 0.01] },
  blink:  { l: 'Blink', amt: ['Depth', 1, 0, 1, 0.01] },
  float:  { l: 'Float (up and down)', amt: ['Distance px', 8, 0, 120, 0.5] },
  drift:  { l: 'Drift (side to side)', amt: ['Distance px', 12, 0, 180, 0.5] },
  orbit:  { l: 'Orbit (circle)', amt: ['Radius px', 20, 0, 180, 0.5] },
  shake:  { l: 'Shake', amt: ['Strength px', 3, 0, 40, 0.5] },
  flip:   { l: 'Flip (3D card)', amt: ['Turns', 1, -4, 4, 0.5] },
  hue:    { l: 'Colour cycle', amt: ['Hue shift °', 360, 0, 720, 5] },
  slide:  { l: 'Slide loop (marquee)', amt: ['Distance px', 120, -360, 360, 1] },
};
function newAnim(type = 'pulse') { return { id: newId('a'), type, on: true, dur: 1600, delay: 0, ease: 'sine', loop: 'loop', amt: ANIM_TYPES[type].amt[1] }; }

/** Applies the animations of element e to the resolved props R (mutates R). clockMs: animation clock. */
function applyAnims(e, R, clockMs) {
  if (!e.anims || !e.anims.length) return;
  for (const a of e.anims) {
    if (!a.on) continue;
    const dur = Math.max(16, a.dur || 1000);
    let t = (clockMs - (a.delay || 0)) / dur;
    if (t < 0) t = 0;
    let p;
    if (a.loop === 'once') p = clamp(t, 0, 1);
    else if (a.loop === 'pingpong') { const k = Math.floor(t); p = t - k; if (k % 2) p = 1 - p; }
    else p = t - Math.floor(t);
    const ease = EASE[a.ease] || EASE.linear;
    const q = ease(p);                         // eased progress 0..1
    const wave = Math.sin(TAU * q);            // -1..1 over a cycle
    const bump = 0.5 - 0.5 * Math.cos(TAU * q); // 0..1..0
    const amt = +a.amt;
    switch (a.type) {
      case 'spin': R.rot = (R.rot || 0) + 360 * amt * q; break;
      case 'sway': R.rot = (R.rot || 0) + amt * wave; break;
      case 'pulse': R.scale = (R.scale ?? 1) * (1 + amt * bump); break;
      case 'breathe': R.opacity = (R.opacity ?? 1) * (1 - amt * bump); break;
      case 'blink': R.opacity = (R.opacity ?? 1) * (p < 0.5 ? 1 : 1 - amt); break;
      case 'float': R.y += -amt * wave; break;
      case 'drift': R.x += amt * wave; break;
      case 'orbit': R.x += amt * Math.cos(TAU * q); R.y += amt * Math.sin(TAU * q); break;
      case 'shake': { const r = mulberry32(Math.floor(clockMs / 40) * 7 + (e.id.length * 13)); R.x += (r() * 2 - 1) * amt; R.y += (r() * 2 - 1) * amt; break; }
      case 'flip': R.sx = (R.sx ?? 1) * Math.cos(TAU * amt * q); break;
      case 'hue': R.hue = (R.hue || 0) + amt * q; break;
      case 'slide': R.x += amt * (q - 0.5); break;
    }
  }
}
/** Length of one full loop of all of an element's animations (for exporting frames). */
function animLoopMs(e) {
  if (!e.anims) return 0;
  let L = 0;
  for (const a of e.anims) if (a.on) L = Math.max(L, (a.dur || 1000) * (a.loop === 'pingpong' ? 2 : 1) + (a.delay || 0));
  return L;
}

/* =========================================================================
   GIF decoder (GIF87a / GIF89a, interlacing, transparency, disposal)
   Returns { w, h, frames: [{ canvas, delay }], total }
   ========================================================================= */
function decodeGIF(bytes) {
  const b = bytes; let p = 0;
  const u8 = () => b[p++], u16 = () => { const v = b[p] | b[p + 1] << 8; p += 2; return v; };
  const sig = String.fromCharCode(...b.slice(0, 6)); if (!/^GIF8[79]a$/.test(sig)) throw new Error('Not a GIF');
  p = 6;
  const w = u16(), h = u16(), flags = u8(); u8(); u8();
  let gct = null;
  if (flags & 0x80) { const n = 2 << (flags & 7); gct = b.slice(p, p + n * 3); p += n * 3; }
  const canvas = mkCanvas(w, h), ctx = canvas.getContext('2d');
  let prevData = null;
  const frames = [];
  let gce = { delay: 100, trans: -1, disposal: 0 };
  while (p < b.length) {
    const blk = u8();
    if (blk === 0x3B) break;
    if (blk === 0x21) {
      const label = u8();
      if (label === 0xF9) { u8(); const f = u8(); const delay = u16() * 10; const ti = u8(); u8();
        gce = { delay: delay || 100, trans: f & 1 ? ti : -1, disposal: (f >> 2) & 7 }; }
      else { let sz; while ((sz = u8())) p += sz; }
      continue;
    }
    if (blk !== 0x2C) break;
    const fx = u16(), fy = u16(), fw = u16(), fh = u16(), ff = u8();
    let ct = gct;
    if (ff & 0x80) { const n = 2 << (ff & 7); ct = b.slice(p, p + n * 3); p += n * 3; }
    const interlaced = ff & 0x40;
    const minCode = u8();
    // gather sub-blocks
    let total = 0, sz; const parts = [];
    while ((sz = u8())) { parts.push(b.subarray(p, p + sz)); total += sz; p += sz; }
    const data = new Uint8Array(total); let o = 0; for (const s of parts) { data.set(s, o); o += s.length; }
    const idx = lzw(data, minCode, fw * fh);
    if (gce.disposal === 3) prevData = ctx.getImageData(0, 0, w, h);
    const img = ctx.getImageData(fx, fy, fw, fh);
    const rows = [];
    if (interlaced) { for (const [st, step] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let y = st; y < fh; y += step) rows.push(y); }
    else for (let y = 0; y < fh; y++) rows.push(y);
    for (let r = 0; r < fh; r++) {
      const y = rows[r];
      for (let x = 0; x < fw; x++) {
        const ci = idx[r * fw + x]; if (ci === gce.trans || ci === undefined) continue;
        const k = (y * fw + x) * 4; img.data[k] = ct[ci * 3]; img.data[k + 1] = ct[ci * 3 + 1]; img.data[k + 2] = ct[ci * 3 + 2]; img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, fx, fy);
    const snap = mkCanvas(w, h); snap.getContext('2d').drawImage(canvas, 0, 0);
    frames.push({ canvas: snap, delay: Math.max(20, gce.delay) });
    if (gce.disposal === 2) ctx.clearRect(fx, fy, fw, fh);
    else if (gce.disposal === 3 && prevData) ctx.putImageData(prevData, 0, 0);
    gce = { delay: 100, trans: -1, disposal: 0 };
  }
  return { w, h, frames, total: frames.reduce((s, f) => s + f.delay, 0) };
}
function lzw(data, minCode, npix) {
  const out = new Uint8Array(npix);
  const clear = 1 << minCode, eoi = clear + 1;
  let size = minCode + 1, mask = (1 << size) - 1, next = eoi + 1;
  const prefix = new Int32Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097);
  for (let i = 0; i < clear; i++) suffix[i] = i;
  let bits = 0, acc = 0, pos = 0, op = 0, old = -1, first = 0;
  while (op < npix) {
    while (bits < size) { if (pos >= data.length) return out; acc |= data[pos++] << bits; bits += 8; }
    let code = acc & mask; acc >>= size; bits -= size;
    if (code === clear) { size = minCode + 1; mask = (1 << size) - 1; next = eoi + 1; old = -1; continue; }
    if (code === eoi) break;
    if (old === -1) { out[op++] = suffix[code]; old = code; first = code; continue; }
    let sp = 0, c = code;
    if (code >= next) { stack[sp++] = first; c = old; }
    while (c >= clear) { stack[sp++] = suffix[c]; c = prefix[c]; }
    first = suffix[c]; stack[sp++] = first;
    while (sp && op < npix) out[op++] = stack[--sp];
    if (next < 4096) { prefix[next] = old; suffix[next] = first; next++; if (next > mask && size < 12) { size++; mask = (1 << size) - 1; } }
    old = code;
  }
  return out;
}

/* =========================================================================
   Asset runtime: images, animated GIFs and custom fonts
   state.assets[id] = { kind: 'image'|'gif'|'font', name, data (dataURL), family? }
   ========================================================================= */
const ASSET_RT = new Map();       // id -> { img } | { gif } | { font }
function assetRuntime(id) {
  const a = state.assets[id]; if (!a) return null;
  let rt = ASSET_RT.get(id);
  if (rt) return rt;
  rt = { loading: true }; ASSET_RT.set(id, rt);
  if (a.kind === 'gif') {
    try { rt.gif = decodeGIF(dataURLtoBytes(a.data)); rt.loading = false; }
    catch (e) { console.warn('GIF decode failed', e); rt.loading = false; rt.err = e.message; }
  } else if (a.kind === 'font') {
    const ff = new FontFace(a.family, `url(${a.data})`);
    ff.load().then(f => { document.fonts.add(f); rt.loading = false; rt.font = f; invalidateAll(); })
      .catch(err => { rt.err = err.message; toast('Font failed to load: ' + a.name, 'err'); });
  } else {
    const im = new Image(); im.onload = () => { rt.loading = false; invalidateAll(); }; im.src = a.data; rt.img = im;
  }
  return rt;
}
/** Drawable (image or canvas) for an asset at animation clock ms, plus natural size. */
function assetDrawable(id, clockMs) {
  const rt = assetRuntime(id); if (!rt || rt.loading && !rt.gif) return null;
  if (rt.gif) {
    const g = rt.gif; if (!g.frames.length) return null;
    let t = clockMs % g.total, i = 0;
    while (i < g.frames.length - 1 && t >= g.frames[i].delay) { t -= g.frames[i].delay; i++; }
    return { src: g.frames[i].canvas, w: g.w, h: g.h, animated: g.frames.length > 1, frame: i };
  }
  if (rt.img && rt.img.complete && rt.img.naturalWidth) return { src: rt.img, w: rt.img.naturalWidth, h: rt.img.naturalHeight };
  return null;
}
function assetIsAnimated(id) { const rt = assetRuntime(id); return !!(rt && rt.gif && rt.gif.frames.length > 1); }
function assetLoopMs(id) { const rt = assetRuntime(id); return rt && rt.gif ? rt.gif.total : 0; }
async function addAssetFromFile(f) {
  const data = await readFileAsDataURL(f);
  const isFont = /\.(ttf|otf|woff2?)$/i.test(f.name) || /font/.test(f.type);
  const kind = isFont ? 'font' : (/gif$/i.test(f.type) || /\.gif$/i.test(f.name)) ? 'gif' : 'image';
  const id = newId('a');
  state.assets[id] = { kind, name: f.name, data };
  if (kind === 'font') state.assets[id].family = 'U_' + slug(f.name.replace(/\.\w+$/, ''));
  assetRuntime(id);
  return id;
}
