'use strict';
/* =========================================================================
   Watch face (.bin) export.
   Each element goes one of four ways:
     native  — the watch draws it live (time/date digits, data numbers, weekday,
               month and AM/PM image lists, rotating hour/minute/second hands)
     frames  — progress images picked by a sensor value (rings, bars, battery, gauges)
     anim    — an animation strip the watch loops (GIFs, code rain, animated elements)
     baked   — drawn into the background image (everything static, and anything
               the watch can't do live, frozen at the preview time)
   ========================================================================= */
const NATIVE_TEXT = {
  time_hm: { c: 2, t: 0, chars: '0123456789:' }, hours: { c: 2, t: 2, chars: '0123456789' }, minutes: { c: 2, t: 3, chars: '0123456789' },
  seconds: { c: 2, t: 4, chars: '0123456789' }, day: { c: 2, t: 1, chars: '0123456789' }, date_md: { c: 2, t: 13, chars: '0123456789/' },
  steps: { c: 3, t: 0, chars: '0123456789' }, kcal: { c: 3, t: 7, chars: '0123456789.' }, heart: { c: 3, t: 8, chars: '0123456789' },
  dist: { c: 3, t: 6, chars: '0123456789.' }, battery: { c: 3, t: 15, chars: '0123456789' }, temp: { c: 3, t: 11, chars: '0123456789-' },
};
const NATIVE_LIST = {
  wd_s: { t: 0, values: [1, 2, 3, 4, 5, 6, 0].map(d => WEEK_SHORT[d]) }, wd_l: { t: 0, values: [1, 2, 3, 4, 5, 6, 0].map(d => WEEK_LONG[d]) },
  month_s: { t: 7, values: MONTH_SHORT }, month_l: { t: 7, values: MONTH_LONG }, ampm: { t: 6, values: ['AM', 'PM'] },
};
// 5/0 battery: confirmed on the watch (probe face, 2026-11-27). 5/2 is NOT heart rate (stayed at 0 % with HR 68).
// 5/1 (steps) and 5/3 (calories) follow the official faces but are not yet confirmed on hardware.
const PROGRESS_TYPE = { battery: 0, steps: 1, kcal: 3 };
const HAND_NATIVE = { hour12: 6, minute: 7, second: 8 };

function alphaBounds(c) {
  const g = c.getContext('2d'), { width: w, height: h } = c, d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 3) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
const unionBox = (a, b) => !a ? b : !b ? a : { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x), h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) };
function cropCanvas(c, r) { const o = mkCanvas(r.w, r.h); o.getContext('2d').drawImage(c, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h); return o; }
function rgbaOf(c) { return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; }
const worldScale = m => Math.hypot(m.a, m.b);
const worldRot = m => Math.atan2(m.b, m.a) / D2R;

/** Renders only the given leaf ids (at their world transforms) into a 360×360 transparent canvas. */
function renderOnly(ids, envExtra = {}) {
  const c = mkCanvas(W, H), g = c.getContext('2d');
  renderFace(g, makeEnv(baseTime(), 1, { export: true, ...envExtra }), { opaque: false, only: ids instanceof Set ? ids : new Set(ids) });
  return c;
}
function leafIds(e) { const s = new Set(); if (e.type === 'group') walk(e.children, c => { if (c.type !== 'group') s.add(c.id); }); else s.add(e.id); return s; }

/** Decides how each element is exported. */
function planExport() {
  // fresh matrices at k=1, preview time
  const g = mkCanvas(W, H).getContext('2d');
  renderFace(g, makeEnv(baseTime(), 1, { export: true }), { record: true });
  const plan = [];
  const visit = (list, anc) => {
    for (const e of list) {
      if (!e.visible) continue;
      const animated = (e.anims || []).some(a => a.on);
      const fxd = Object.keys(e.fx || {}).length > 0 || !!e.showIf;
      if (animated) { plan.push({ e, how: 'anim', why: 'Animated' }); continue; }
      if (e.type === 'group') {
        if (fxd) { plan.push({ e, how: 'baked', why: 'Group formulas can’t run on the watch. Frozen at the preview time.', warn: true }); continue; }
        visit(e.children, [...anc, e]); continue;
      }
      if (!isDynamic(e)) { plan.push({ e, how: 'static' }); continue; }
      if (fxd) { plan.push({ e, how: 'baked', why: 'Formulas can’t run on the watch. Frozen at the preview time.', warn: true }); continue; }
      const m = state.wm.get(e.id), rot = m ? Math.abs(((worldRot(m) % 360) + 540) % 360 - 180) : 0;
      switch (e.type) {
        case 'background':
          plan.push({ e, how: 'anim', why: e.pattern !== 'none' && e.patSpeed > 0 ? 'Moving pattern' : 'Animated GIF' }); break;
        case 'image': plan.push({ e, how: 'anim', why: 'Animated GIF' }); break;
        case 'text': {
          if (e.layout === 'arc') { plan.push({ e, how: 'baked', why: 'Curved live text isn’t supported by the watch. Frozen.', warn: true }); break; }
          const n = NATIVE_TEXT[e.source], l = NATIVE_LIST[e.source];
          if (e.source === 'time_hm' && e.stacked) plan.push({ e, how: 'native', why: 'Hours + minutes digits', rotWarn: rot > 1 });
          else if (e.source === 'time_hms') plan.push({ e, how: 'native', why: 'HH:MM + seconds digits', rotWarn: rot > 1 });
          else if (e.source === 'wd_date') plan.push({ e, how: 'native', why: 'Weekday images + day digits', rotWarn: rot > 1 });
          else if (n) plan.push({ e, how: 'native', why: n.c === 2 ? 'Time/date digits' : 'Live number', rotWarn: rot > 1 });
          else if (l) plan.push({ e, how: 'native', why: `${l.values.length} images picked by the watch` });
          else plan.push({ e, how: 'baked', why: `“${SRC[e.source]?.l || e.source}” has no watch equivalent. Frozen.`, warn: true });
          break;
        }
        case 'hand': {
          const nat = HAND_NATIVE[e.source];
          if (nat && Math.abs(e.sweep - 360) < 0.5 && !e.reverse && !e.steps && Math.abs(e.start) < 0.5) plan.push({ e, how: 'native', why: 'Rotating hand (the watch moves it)' });
          else if (PROGRESS_TYPE[e.source] != null) plan.push({ e, how: 'frames', why: '11 positions picked by ' + HAND_SRC[e.source].l });
          else if (HAND_SRC[e.source]?.data) plan.push({ e, how: 'baked', why: `The watch has no confirmed progress source for “${HAND_SRC[e.source].l}” yet. Frozen.`, warn: true });
          else plan.push({ e, how: 'baked', why: 'Retrograde, stepped or partial-arc time hands can’t run on the watch. Frozen.', warn: true });
          break;
        }
        case 'ring': case 'bar':
          if (PROGRESS_TYPE[e.source] != null) plan.push({ e, how: 'frames', why: '11 progress images' });
          else plan.push({ e, how: 'baked', why: `Progress from “${PROG[e.source]?.l}” isn’t available on the watch. Frozen.`, warn: true });
          break;
        case 'battery': plan.push({ e, how: 'frames', why: '11 battery images' }); break;
        case 'week': plan.push({ e, how: 'native', why: '7 images, one per weekday' }); break;
        default: plan.push({ e, how: 'baked', why: 'Frozen.', warn: true });
      }
    }
  };
  visit(proj().elements, []);
  return plan;
}

/** Builds the dial. opts: { name, dialId, maxFrames, fps, includeStaticInAnim } */
async function buildBin(opts) {
  const plan = planExport();
  const images = [], fonts = [], controls = [], report = [];
  const addImage = (canvas, bpp, tiled) => {
    const d = rgbaOf(canvas), alpha = bpp !== 1;
    images.push({ bpp, w: canvas.width, h: canvas.height, data: PAR.encode(canvas.width, canvas.height, d, alpha, !!tiled) });
    return images.length - 1;
  };
  const liveIds = new Set();
  for (const p of plan) if (p.how === 'native' || p.how === 'frames' || p.how === 'anim') leafIds(p.e).forEach(id => liveIds.add(id));
  const extrasBg = [];      // functions painting prefix/suffix etc. onto the background

  // ---------- background (everything that isn't live) ----------
  const bg = mkCanvas(W, H);
  { const g = bg.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); renderFace(g, makeEnv(baseTime(), 1, { export: true }), { skipIds: liveIds }); }
  controls.push({ control: 0, type: 0, x: 0, y: 0, image_id: -1 });   // image added after extras
  const bgCtl = controls[0];

  // ---------- each live element ----------
  for (const p of plan) {
    const e = p.e, row = { name: e.name, type: TYPES[e.type].label, how: p.how, why: p.why || 'Background', warn: !!p.warn, bytes: 0 };
    const before = images.reduce((s, im) => s + im.data.length, 0);
    try {
      if (p.how === 'native' && e.type === 'text') exportText(e, p, controls, fonts, addImage, extrasBg, row);
      else if (p.how === 'native' && e.type === 'week') {
        const ids = new Set([e.id]), canv = [1, 2, 3, 4, 5, 6, 0].map(d => renderOnly(ids, { forceDay: d }));
        const box = canv.reduce((b, c) => unionBox(b, alphaBounds(c)), null); if (!box) throw new Error('Nothing visible');
        const first = images.length; canv.forEach(c => addImage(cropCanvas(c, box), 2));
        controls.push({ control: 4, type: 0, x: box.x, y: box.y, image_id: first });
      } else if (p.how === 'native' && e.type === 'hand') exportHand(e, controls, addImage);
      else if (p.how === 'frames') {
        const ids = leafIds(e), N = 11;
        const canv = Array.from({ length: N }, (_, i) => renderOnly(ids, { forceFrac: i / (N - 1) }));
        const box = canv.reduce((b, c) => unionBox(b, alphaBounds(c)), null); if (!box) throw new Error('Nothing visible');
        const first = images.length; canv.forEach(c => addImage(cropCanvas(c, box), 2));
        controls.push({ control: 5, type: PROGRESS_TYPE[e.type === 'battery' ? 'battery' : e.source], x: box.x, y: box.y, image_id: first });
      } else if (p.how === 'anim') exportAnim(e, p, plan, controls, addImage, liveIds, opts, row);
    } catch (err) { row.how = 'baked'; row.warn = true; row.why = 'Could not export live (' + err.message + '). Left out.'; }
    row.bytes = images.reduce((s, im) => s + im.data.length, 0) - before;
    if (p.how !== 'static') report.push(row);
  }
  // extras (prefix / suffix text) onto background, then encode it
  { const g = bg.getContext('2d'); for (const f of extrasBg) f(g); }
  bgCtl.image_id = images.length; images.push({ bpp: 1, w: W, h: H, data: PAR.encode(W, H, rgbaOf(bg), false, false) });
  // move the background image to the front of the list is not required; ids are explicit.
  // ---------- preview ----------
  const pv = mkCanvas(240, 240); pv.getContext('2d').drawImage(renderToCanvas({ t: baseTime() }), 0, 0, 240, 240);
  const pvId = addImage(pv, 1);
  controls.push({ control: 6, type: 1, x: 0, y: 0, image_id: pvId });
  const staticCount = plan.filter(p => p.how === 'static').length;
  const bin = buildDial({ name: opts.name, dialId: opts.dialId, controls, images, fonts, langMask: 8 });
  return { bin, report, staticCount, images: images.length, controls: controls.length };
}

/* ---------- text → digit fonts / image lists ---------- */
function exportText(e, p, controls, fonts, addImage, extrasBg, row) {
  const m = state.wm.get(e.id); if (!m) throw new Error('Not rendered');
  const s = worldScale(m), probe = mkCanvas(4, 4).getContext('2d');
  const base = { ...e, x: 0, y: 0, rot: 0, scale: 1, anims: [], fx: {}, showIf: '', layout: 'line', stacked: false, prefix: '', suffix: '', twoTone: false, align: 'left', case: 'none' };
  const tcase = str => e.case === 'upper' ? str.toUpperCase() : e.case === 'lower' ? str.toLowerCase() : e.case === 'title' ? str.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : str;
  // render one glyph string at scale s; returns canvas whose origin row `oy` is the text's centre line
  const PAD = Math.ceil((e.strokeW || 0) + (e.glow || 0) + (e.shadow ? e.shBlur + Math.abs(e.shX) + Math.abs(e.shY) : 0) + 4);
  const L1 = layoutText(probe, 'H0', base);
  const renderGlyph = str => {
    const L = layoutText(probe, str, base), w = Math.max(1, L.lines[0].w);
    const cw = Math.ceil(w * s + PAD * 2), ch = Math.ceil((base.size * 2.2) * s + PAD * 2);
    const c = mkCanvas(cw, ch), g = c.getContext('2d');
    g.translate(PAD, ch / 2); g.scale(s, s);
    if (e.shadow) g.filter = `drop-shadow(${e.shX * s}px ${e.shY * s}px ${e.shBlur * s}px ${e.shColor})`;
    TYPES.text.render(g, base, makeEnv(baseTime(), s, { export: true, textOverride: str }));
    return { c, adv: w * s, oy: ch / 2 };
  };
  // common vertical crop for a set of glyph strings; horizontal = advance width
  const glyphSet = strs => {
    const rs = strs.map(renderGlyph);
    let y0 = Infinity, y1 = -Infinity;
    for (const r of rs) { const b = alphaBounds(r.c); if (b) { y0 = Math.min(y0, b.y); y1 = Math.max(y1, b.y + b.h); } }
    if (!isFinite(y0)) { y0 = 0; y1 = 1; }
    return { top: y0 - rs[0].oy, imgs: rs.map(r => cropCanvas(r.c, { x: PAD, y: y0, w: Math.max(1, Math.round(r.adv)), h: y1 - y0 })) };
  };
  // where line i of the original text starts, in world coords
  const L = layoutText(probe, textValue(e, makeEnv(baseTime(), 1)), { ...e, layout: 'line' });
  const lineInfo = i => {
    const ln = L.lines[i] || L.lines[0], top = -L.blockH / 2, by = top + L.asc + i * L.lh;
    const ox = e.align === 'left' ? 0 : e.align === 'right' ? -ln.w : -ln.w / 2;
    return { ox, by, w: ln.w, ln };
  };
  // glyph canvases draw the single line centred on the origin -> its baseline sits at asc/2
  const baselineOffset = L1.asc / 2;
  const toWorld = (lx, ly) => m.transformPoint(new DOMPoint(lx, ly));
  const addFont = (chars, renderAs = {}) => {
    const set = glyphSet([...chars].map(ch => renderAs[ch] ?? ch));
    const ids = set.imgs.map(c => addImage(c, 2));
    fonts.push([...chars].map((ch, i) => [ch, ids[i]]));
    return { font: fonts.length - 1, top: set.top };
  };
  const alignCode = e.align === 'center' ? 1 : e.align === 'right' ? 2 : 0;
  const advB = str => layoutText(probe, str, base).lines[0].w;
  const valueSpan = i => {     // where the live value sits inside line i (after any prefix)
    const li = lineInfo(i), full = L.lines.length > 1 ? null : textValue(e, makeEnv(baseTime(), 1));
    if (!full) return { x: li.ox, w: li.w };
    const pre = tcase(e.prefix || ''), suf = tcase(e.suffix || '');
    return { x: li.ox + advB(pre), w: advB(full.slice(pre.length, full.length - suf.length)) };
  };
  const numCtl = (type, c, chars, i, anchorOverride, renderAs) => {
    const f = addFont(chars, renderAs), li = lineInfo(i), vs = valueSpan(i);
    const ax = anchorOverride ?? (c !== 3 || e.align === 'left' ? vs.x : e.align === 'right' ? vs.x + vs.w : vs.x + vs.w / 2);
    const lyTop = li.by - baselineOffset + f.top / s;
    const pW = toWorld(ax, lyTop);
    controls.push({ control: c, type, x: Math.round(pW.x), y: Math.round(pW.y), image_id: f.font, align: c === 3 ? alignCode : 0 });
  };
  const src = e.source;
  // prefix / suffix are baked into the background where they sit in the preview
  if (e.prefix || e.suffix) {
    const full = textValue(e, makeEnv(baseTime(), 1)), li = lineInfo(0);
    extrasBg.push(g => {
      const pre = tcase(e.prefix || ''), suf = tcase(e.suffix || '');
      const g2 = g; g2.save(); g2.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
      const tmp = { ...base, align: 'left' };
      const adv = str => layoutText(probe, str, tmp).lines[0].w;
      const drawAt = (str, lx) => { g2.save(); g2.translate(lx, 0); TYPES.text.render(g2, tmp, makeEnv(baseTime(), s, { export: true, textOverride: str })); g2.restore(); };
      const skipSuffix = (src === 'battery' && /%/.test(suf)) || (src === 'temp' && /C|F|°/.test(suf));
      if (pre) drawAt(pre, li.ox);
      if (suf && !skipSuffix) drawAt(suf, li.ox + adv(full) - adv(suf));
      g2.restore();
    });
    row.why += ' · prefix/suffix baked';
  }
  if (src === 'time_hm' && e.stacked) {
    numCtl(2, 2, '0123456789', 0); numCtl(3, 2, '0123456789', 1);
  } else if (src === 'time_hms') {
    // HH:MM as one control, seconds digits after the second colon
    const full = textValue(e, makeEnv(baseTime(), 1)), li = lineInfo(0), adv = str => layoutText(probe, str, base).lines[0].w;
    const pre = tcase(e.prefix || '');
    numCtl(0, 2, '0123456789:', 0, li.ox + adv(pre));
    const secX = li.ox + adv(full.slice(0, full.length - 2 - (e.suffix || '').length));
    const f = addFont('0123456789'), lyTop = li.by - baselineOffset + f.top / s, pw = toWorld(secX, lyTop);
    controls.push({ control: 2, type: 4, x: Math.round(pw.x), y: Math.round(pw.y), image_id: f.font });
    // bake the second ':'
    extrasBg.push(g => { g.save(); g.setTransform(m.a, m.b, m.c, m.d, m.e, m.f); g.translate(secX - adv(':') - (e.ls || 0), 0);
      TYPES.text.render(g, base, makeEnv(baseTime(), s, { export: true, textOverride: ':' })); g.restore(); });
  } else if (src === 'wd_date') {
    // weekday image list + day digits
    const li = lineInfo(0), adv = str => layoutText(probe, str, base).lines[0].w, pre = tcase(e.prefix || '');
    const names = [1, 2, 3, 4, 5, 6, 0].map(d => tcase(WEEK_SHORT[d]));
    const set = glyphSet(names), first = set.imgs.map(c => addImage(c, 2))[0];
    const x0 = li.ox + adv(pre), lyTop = li.by - baselineOffset + set.top / s, pw = toWorld(x0, lyTop);
    controls.push({ control: 4, type: 0, x: Math.round(pw.x), y: Math.round(pw.y), image_id: first });
    const dayX = x0 + adv(tcase(WEEK_SHORT[3]) + ' ');
    const f = addFont('0123456789'), pd = toWorld(dayX, li.by - baselineOffset + f.top / s);
    controls.push({ control: 2, type: 1, x: Math.round(pd.x), y: Math.round(pd.y), image_id: f.font });
  } else if (NATIVE_LIST[src]) {
    const l = NATIVE_LIST[src], ids = new Set([e.id]);
    const canv = l.values.map(v => renderOnly(ids, { textOverride: tcase((e.prefix || '') + v + (e.suffix || '')) }));
    const box = canv.reduce((b, c) => unionBox(b, alphaBounds(c)), null); if (!box) throw new Error('Nothing visible');
    const first = canv.map(c => addImage(cropCanvas(c, box), 2))[0];
    controls.push({ control: 4, type: l.t, x: box.x, y: box.y, image_id: first });
    if (e.prefix || e.suffix) extrasBg.pop();
  } else {
    const n = NATIVE_TEXT[src];
    let chars = n.chars; const renderAs = {};
    if (src === 'date_md') renderAs['/'] = e.sep ?? '-';
    if (src === 'battery' && /%/.test(e.suffix || '')) chars += '%';
    if (src === 'temp' && /C|F|°/.test(e.suffix || '')) { chars += 'C'; renderAs['C'] = tcase(e.suffix).replace(/^\s+/, ''); }
    numCtl(n.t, n.c, chars, 0, n.c === 3 ? undefined : undefined, renderAs);
    if (n.c === 3 && e.align !== 'left') row.why += ' · aligned ' + e.align;
  }
  if (p.rotWarn) { row.warn = true; row.why += ' · rotation ignored by the watch'; }
}

/* ---------- hands ---------- */
function exportHand(e, controls, addImage) {
  const m = state.wm.get(e.id), s = worldScale(m), piv = m.transformPoint(new DOMPoint(0, 0));
  const reach = Math.max(e.len, e.tail, e.capR, e.weight * 2, e.tipDot * 2) + 12;
  const size = Math.ceil(reach * 2 * s) + 8, c = mkCanvas(size, size), g = c.getContext('2d');
  g.translate(size / 2, size / 2); g.scale(s, s);
  if (e.shadow) g.filter = `drop-shadow(${e.shX * s}px ${e.shY * s}px ${e.shBlur * s}px ${e.shColor})`;
  const flat = { ...e, x: 0, y: 0, rot: 0, scale: 1, source: 'formula', expr: '0', start: 0, sweep: 360, steps: 0, reverse: false, flyback: 0, anims: [], fx: {} };
  TYPES.hand.render(g, flat, makeEnv(baseTime(), s, { export: true }));
  const b = alphaBounds(c); if (!b) throw new Error('Hand is empty');
  // keep the pivot column centred so the watch rotates cleanly
  const half = Math.max(size / 2 - b.x, b.x + b.w - size / 2), x0 = Math.floor(size / 2 - half), w = Math.ceil(half * 2);
  const img = cropCanvas(c, { x: x0, y: b.y, w, h: b.h });
  const pX = size / 2 - x0, pY = size / 2 - b.y;
  const id = addImage(img, 4, true);
  controls.push({ control: 1, type: HAND_NATIVE[e.source], x: Math.round(piv.x - pX), y: Math.round(piv.y - pY), w: Math.round(piv.x), h: Math.round(piv.y), image_id: id });
}

/* ---------- animations ---------- */
/**
 * How many frames an animation strip gets on the watch.
 * loopMs:     length of one loop of the animation
 * opts:       { fps, maxFrames } from the export dialog
 * fullScreen: true for a 360×360 background strip (each frame costs about 40–80 KB),
 *             false for a smaller layer (each frame costs a few KB)
 * gifFrames:  frame count of the source GIF, or 0 when it isn't a GIF
 * Must return an integer of at least 2.
 */
function animFrameCount(loopMs, opts, fullScreen, gifFrames) {
  // TODO(human): optional. This default already works: one frame per 1/fps of the loop, capped by maxFrames.
  return clamp(Math.round(loopMs / 1000 * opts.fps), 2, opts.maxFrames);
}
function exportAnim(e, p, plan, controls, addImage, liveIds, opts, row) {
  const isBg = e.type === 'background';
  let loop = animLoopMs(e);
  const gifId = e.type === 'background' ? e.img : e.type === 'image' ? e.src : null;
  if (gifId && assetIsAnimated(gifId)) loop = Math.max(loop, assetLoopMs(gifId) / (e.type === 'background' ? (e.imgSpeed || 1) : (e.speed || 1)));
  if (isBg && e.pattern !== 'none' && e.patSpeed > 0) loop = Math.max(loop, 2000);
  if (e.type === 'group') walk(e.children, c => { loop = Math.max(loop, animLoopMs(c)); if (c.type === 'image' && c.src && assetIsAnimated(c.src)) loop = Math.max(loop, assetLoopMs(c.src) / (c.speed || 1)); });
  if (!loop) loop = 1000;
  const N = animFrameCount(loop, opts, isBg, gifId && assetIsAnimated(gifId) ? assetRuntime(gifId).gif.frames.length : 0);
  const fps = clamp(Math.round(N / (loop / 1000)), 1, 15);
  const frames = [];
  if (isBg) {
    // full-screen strip: background + all static layers on top, so nothing disappears under it
    const skip = new Set(liveIds); leafIds(e).forEach(id => skip.delete(id));
    for (let i = 0; i < N; i++) { const c = mkCanvas(W, H), g = c.getContext('2d'); renderFace(g, makeEnv(baseTime(), 1, { export: true, clockMs: i * loop / N }), { skipIds: skip }); frames.push(c); }
    const first = frames.map(c => addImage(c, 1))[0];
    controls.push({ control: 7, type: 0, x: 0, y: 0, image_id: first, snl: fps, number: N });
  } else {
    // element strip with alpha; static layers above it are included so they stay on top
    const ids = leafIds(e), idx = plan.indexOf(p);
    for (const q of plan.slice(idx + 1)) if (q.how === 'static' || q.how === 'baked') leafIds(q.e).forEach(id => ids.add(id));
    const own = leafIds(e);
    let box = null;
    for (let i = 0; i < N; i++) box = unionBox(box, alphaBounds(renderOnly(own, { clockMs: i * loop / N })));
    if (!box) throw new Error('Nothing visible');
    for (let i = 0; i < N; i++) frames.push(cropCanvas(renderOnly(ids, { clockMs: i * loop / N }), box));
    const first = frames.map(c => addImage(c, 2))[0];
    controls.push({ control: 7, type: 0, x: box.x, y: box.y, image_id: first, snl: fps, number: N });
  }
  row.why = `${N} frames at ${fps} fps (${p.why})`;
}

/* =========================================================================
   Watch simulation: draws a parsed .bin the way the watch firmware does,
   using only the bytes we wrote. Used to verify every export.
   ========================================================================= */
function simulateDial(parsed, t, data, animMs) {
  const cache = parsed._cache || (parsed._cache = new Map());
  const img = i => { if (!cache.has(i)) { const r = parsed.imageRGBA(i); if (!r) { cache.set(i, null); return null; } const c = mkCanvas(r.w, r.h); c.getContext('2d').putImageData(new ImageData(r.rgba, r.w, r.h), 0, 0); cache.set(i, c); } return cache.get(i); };
  const out = mkCanvas(W, H), g = out.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const h = t.getHours(), mi = t.getMinutes(), se = t.getSeconds();
  const text = (font, str, x, y, align) => {
    const gl = [...str].map(ch => font[ch] != null ? img(font[ch]) : null).filter(Boolean);
    const w = gl.reduce((a, c) => a + c.width, 0); if (align === 1) x -= Math.floor(w / 2); else if (align === 2) x -= w;
    for (const c of gl) { g.drawImage(c, x, y); x += c.width; }
  };
  const TT = { 0: `${pad2(h)}:${pad2(mi)}`, 1: pad2(t.getDate()), 2: pad2(h), 3: pad2(mi), 4: pad2(se), 13: `${pad2(t.getMonth() + 1)}/${pad2(t.getDate())}` };
  const DT = { 0: String(Math.round(data.steps)), 6: (+data.dist).toFixed(1), 7: (+data.kcal).toFixed(1), 8: String(Math.round(data.heart)), 11: String(Math.round(data.temp)) + 'C', 15: Math.round(data.battery) + '%' };
  const PF = { 0: data.battery / 100, 1: data.steps / data.stepGoal, 2: data.heart / 200, 3: data.kcal / data.kcalGoal };
  for (const c of parsed.controls) {
    const k = c.control, ty = c.type;
    if (k === 0) { const i = img(c.image_id); if (i) g.drawImage(i, c.x, c.y); }
    else if (k === 2 && TT[ty] != null) text(parsed.fonts[c.image_id] || {}, TT[ty], c.x, c.y, c.align & 15);
    else if (k === 3 && DT[ty] != null) text(parsed.fonts[c.image_id] || {}, DT[ty], c.x, c.y, c.align & 15);
    else if (k === 4) { const idx = ty === 0 ? (t.getDay() + 6) % 7 : ty === 7 ? t.getMonth() : ty === 6 ? (h < 12 ? 0 : 1) : 0; const i = img(c.image_id + idx); if (i) g.drawImage(i, c.x, c.y); }
    else if (k === 5) { const f = clamp(PF[ty] ?? 0, 0, 1); const i = img(c.image_id + Math.round(f * 10)); if (i) g.drawImage(i, c.x, c.y); }
    else if (k === 7) { const n = Math.max(1, c.number), fr = Math.floor(animMs / 1000 * (c.snl || 5)) % n; const i = img(c.image_id + fr); if (i) g.drawImage(i, c.x, c.y); }
    else if (k === 1) {
      const ang = ty === 6 ? (h % 12 + mi / 60) * 30 : ty === 7 ? (mi + se / 60) * 6 : se * 6;
      const i = img(c.image_id); if (!i) continue;
      g.save(); g.translate(c.w, c.h); g.rotate(ang * D2R); g.drawImage(i, c.x - c.w, c.y - c.h); g.restore();
    }
  }
  return out;
}
