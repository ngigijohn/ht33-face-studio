'use strict';
/* =========================================================================
   Bluetrum PAR image codec + HT33 GUI dial (.bin) container.
   Port of tools/par.py and tools/ht33writer.py, which reproduce all 318
   official faces byte-for-byte.
   ========================================================================= */
const PAR = (() => {
  /** pixels: Uint8ClampedArray RGBA of n pixels starting at offset `o`, stride 4. */
  function encodeBlock(rgba, o, n, alpha, out) {
    const minRun = alpha ? 4 : 3, MAXN = 63;
    // convert to (a, r5, g6, b5, c)
    const A = new Uint8Array(n), Rr = new Uint8Array(n), G = new Uint8Array(n), Bb = new Uint8Array(n), Cc = new Uint16Array(n);
    for (let i = 0; i < n; i++) {
      const k = o + i * 4; let r = rgba[k], g = rgba[k + 1], b = rgba[k + 2], a = rgba[k + 3];
      if (!alpha) { r = (r * a * 0x8081) >>> 23; g = (g * a * 0x8081) >>> 23; b = (b * a * 0x8081) >>> 23; a = 0; }
      A[i] = a; Rr[i] = r >> 3; G[i] = g >> 2; Bb[i] = b >> 3; Cc[i] = (Rr[i] << 11) | (G[i] << 5) | Bb[i];
    }
    if (n < 1) return;
    let pa = 0, pr = 0, pg = 0, pb = 0, pc = 0;       // prev
    let run = 0, runDelta = false, pending = 0x52, lit = 0, litPos = 0;
    const flush = () => {
      if (run < minRun && runDelta) { out.push(pending); for (let j = 1; j < run; j++) out.push(0x52); pending = 0x52; }
      else { out.push(0x80 | run); if (alpha) out.push(pa); out.push(pc & 255, pc >> 8); }
    };
    const closeLit = () => { if (lit) { out[litPos] = 0xC0 | lit; lit = 0; } };
    for (let x = 1; x <= n; x++) {
      const i = x - 1, ca = A[i], cr = Rr[i], cg = G[i], cb = Bb[i], cc = Cc[i];
      if (run) {
        if (run < MAXN && ca === pa && cc === pc) { run++; continue; }
        flush();
      }
      runDelta = false; run = 1;
      if (ca !== pa) { closeLit(); pa = ca; pr = cr; pg = cg; pb = cb; pc = cc; continue; }
      const startsRun = x < n && cc === Cc[x];
      const dr = cr - pr, dg = cg - pg, db = cb - pb;
      if (dr >= -2 && dr <= 1 && dg >= -4 && dg <= 3 && db >= -2 && db <= 1) {
        const code = (((dr * 32 + 0x40) & 0x60) | ((dg * 4 + 0x10) & 0x1C) | (db + 2)) & 255;
        pending = code;
        if (startsRun) { runDelta = true; run = 1; }
        else { out.push(code); run = 0; runDelta = true; }
        closeLit(); pa = ca; pr = cr; pg = cg; pb = cb; pc = cc; continue;
      }
      if (startsRun) { runDelta = false; run = 1; closeLit(); pa = ca; pr = cr; pg = cg; pb = cb; pc = cc; continue; }
      if (lit === 0) { litPos = out.length; out.push(0); }
      out.push(cc & 255, cc >> 8); lit++; run = 0;
      if (lit >= MAXN) closeLit();
      pa = ca; pr = cr; pg = cg; pb = cb; pc = cc;
    }
    if (run) flush();
    closeLit();
  }
  function finish(header, blocks) {
    const count = blocks.length + 1, offs = [0];
    for (const b of blocks) offs.push(offs[offs.length - 1] + b.length);
    const total = offs[offs.length - 1], step = Math.min(Math.floor(total / count), 0xFFFF);
    const ent = offs.map((o, i) => o - i * step);
    const lo = Math.min(...ent), hi = Math.max(...ent);
    const size = hi <= 127 && lo > -129 ? 1 : hi < 0x8000 && lo >= -0x8000 ? 2 : hi < 0x800000 && lo >= -0x800000 ? 3 : 4;
    const out = new Uint8Array(16 + count * size + total);
    out.set(header, 0); out[9] = size; out[10] = step & 255; out[11] = step >> 8;
    let p = 16;
    for (const e of ent) { let v = e < 0 ? e + 2 ** (size * 8) : e; for (let j = 0; j < size; j++) { out[p++] = v & 255; v = Math.floor(v / 256); } }
    for (const b of blocks) { out.set(b, p); p += b.length; }
    return out;
  }
  /** Encodes RGBA pixels (ImageData.data) of w×h. tiled = 31×31 tiles for rotating hands. */
  function encode(w, h, rgba, alpha, tiled) {
    const header = new Uint8Array(16); header[0] = 0x50; header[1] = 0x41; header[3] = alpha ? 1 : 0;
    header[4] = w & 255; header[5] = w >> 8; header[6] = h & 255; header[7] = h >> 8;
    const blocks = [];
    if (!tiled) {
      for (let y = 0; y < h; y++) { const out = []; encodeBlock(rgba, y * w * 4, w, alpha, out); blocks.push(Uint8Array.from(out)); }
    } else {
      header[8] = 30;
      const tile = new Uint8ClampedArray(961 * 4);
      for (let ty = 0; ty < h - 1; ty += 30) {
        const th = Math.max(1, Math.min(h - ty, 31));
        for (let tx = 0; tx < w - 1; tx += 30) {
          const tw = Math.min(w - tx, 31); tile.fill(0);
          for (let r = 0; r < th; r++) if (ty + r < h) tile.set(rgba.subarray(((ty + r) * w + tx) * 4, ((ty + r) * w + tx + tw) * 4), r * 31 * 4);
          // zero pixels must carry alpha 0 in ARGB order -> our RGBA zeros are fine
          const out = []; encodeBlock(tile, 0, 961, alpha, out); blocks.push(Uint8Array.from(out));
        }
      }
    }
    return finish(header, blocks);
  }
  function decodeBlock(d, pos, end, npix, alpha, out, o) {
    let pa = 0, pc = 0, n = 0;
    const put = () => { const k = (o + n) * 4; out[k] = ((pc >> 11 & 31) * 527 + 23) >> 6; out[k + 1] = ((pc >> 5 & 63) * 259 + 33) >> 6; out[k + 2] = ((pc & 31) * 527 + 23) >> 6; out[k + 3] = alpha ? pa : 255; n++; };
    while (n < npix && pos < end) {
      const t = d[pos++];
      if ((t & 0xC0) === 0x80) { const c = t & 63; if (alpha) pa = d[pos++]; pc = d[pos] | d[pos + 1] << 8; pos += 2; for (let i = 0; i < c && n < npix; i++) put(); }
      else if ((t & 0xC0) === 0xC0) { const c = t & 63; for (let i = 0; i < c && n < npix; i++) { pc = d[pos] | d[pos + 1] << 8; pos += 2; put(); } }
      else { const r = ((pc >> 11) & 31) + ((t >> 5) & 3) - 2, g = ((pc >> 5) & 63) + ((t >> 2) & 7) - 4, b = (pc & 31) + (t & 3) - 2; pc = ((r & 31) << 11) | ((g & 63) << 5) | (b & 31); put(); }
    }
  }
  /** Returns {w, h, rgba} */
  function decode(d) {
    const alpha = d[3] === 1, w = d[4] | d[5] << 8, h = d[6] | d[7] << 8, tile = d[8], esz = d[9] & 15, step = d[10] | d[11] << 8;
    const txn = Math.floor((w + 28) / 30), tyn = Math.floor((h + 28) / 30), nb = tile ? txn * tyn : h, count = nb + 1;
    const ents = []; let p = 16;
    for (let i = 0; i < count; i++) { let v = 0; for (let j = esz - 1; j >= 0; j--) v = v * 256 + d[p + j]; if (v >= 2 ** (esz * 8 - 1)) v -= 2 ** (esz * 8); ents.push(v + i * step); p += esz; }
    const base = p, rgba = new Uint8ClampedArray(w * h * 4);
    if (!tile) for (let y = 0; y < h; y++) decodeBlock(d, base + ents[y], base + ents[y + 1], w, alpha, rgba, y * w);
    else {
      const t = new Uint8ClampedArray(961 * 4); let k = 0;
      for (let ty = 0; ty < tyn; ty++) for (let tx = 0; tx < txn; tx++) {
        t.fill(0); decodeBlock(d, base + ents[k], base + ents[k + 1], 961, alpha, t, 0); k++;
        for (let r = 0; r < 31; r++) { const yy = ty * 30 + r; if (yy >= h) break; for (let c = 0; c < 31; c++) { const xx = tx * 30 + c; if (xx >= w) continue; rgba.set(t.subarray((r * 31 + c) * 4, (r * 31 + c) * 4 + 4), (yy * w + xx) * 4); } }
      }
    }
    return { w, h, rgba };
  }
  return { encode, decode };
})();

/* ---------- CRC-16 (poly 0x8005, init 0, MSB first) ---------- */
const CRC16_T = (() => { const t = new Uint16Array(256); for (let i = 0; i < 256; i++) { let c = i << 8; for (let j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x8005) & 0xFFFF : (c << 1) & 0xFFFF; t[i] = c; } return t; })();
function crc16(bytes, start = 0) { let c = 0; for (let i = start; i < bytes.length; i++) c = ((c << 8) & 0xFFFF) ^ CRC16_T[((c >> 8) ^ bytes[i]) & 255]; return c; }

/* ---------- dial container ---------- */
/**
 * controls: [{control, type, x, y, w, h, image_id, align, snl, number}]
 * images:   [{bpp, w, h, data: Uint8Array}]  (cf is always 14)
 * fonts:    [[ [char, imageId], ... ], ...]
 */
function buildDial({ name, dialId = 1004999, controls, images, fonts, langMask = 8 }) {
  const n = images.length;
  const [ctlOff, bmiOff, fntOff, dataOff] = n <= 255 ? [160, 3360, 6432, 18720] : [160, 3360, 27936, 40224];
  if (controls.length > 100) throw new Error('Too many controls (max 100)');
  if (fonts.length > 32) throw new Error('Too many digit fonts (max 32)');
  let dataLen = 0; for (const im of images) dataLen += (im.data.length + 3) & ~3;
  const payloadLen = dataOff + dataLen + 4, total = 1024 + payloadLen;
  const buf = new Uint8Array(total), dv = new DataView(buf.buffer);
  // file header
  buf.set([0x54, 0x4F, 0x50, 0x53, 0x54, 0x45, 0x50, 0x01], 0);
  dv.setUint32(0x0C, total, true); buf[0x13] = 1;
  buf.set([0x4C, 0x05, 0x02, 0x00, 0x00, 0x04, 0x00, 0x00], 0x20);
  dv.setUint32(0x28, payloadLen, true); buf[0x30] = 1; buf[0x32] = 0x34;
  const nm = (name || 'face').replace(/[^\x20-\x7e]/g, '_').slice(0, 63);
  for (let i = 0; i < nm.length; i++) buf[0x38 + i] = nm.charCodeAt(i);
  // GUI header
  const B0 = 1024;
  buf.set([0x54, 0x42, 0x55, 0x49], B0); dv.setUint32(B0 + 4, 1, true);
  dv.setUint32(B0 + 8, (dialId & 0xFFFFFF) | (1 << 24), true); dv.setUint32(B0 + 12, payloadLen - 4, true);
  dv.setUint32(B0 + 16, 64, true); buf[B0 + 20] = langMask; buf[B0 + 30] = 3;
  dv.setUint16(B0 + 32, 360, true); dv.setUint16(B0 + 34, 360, true); buf.set([2, 0, 3, 0], B0 + 36);
  // WatchFaceOffset_t
  const O = B0 + 64;
  dv.setUint32(O, ctlOff, true); dv.setUint16(O + 4, controls.length, true); dv.setUint16(O + 6, 32, true);
  dv.setUint32(O + 8, bmiOff, true); dv.setUint16(O + 12, n, true); dv.setUint16(O + 14, 12, true);
  dv.setUint32(O + 16, fntOff, true); dv.setUint16(O + 20, fonts.length, true); dv.setUint16(O + 22, 96, true); dv.setUint16(O + 24, 4, true);
  dv.setUint32(O + 28, dataOff, true);
  const prev = controls.find(c => c.control === 6 && c.type === 1); dv.setUint16(O + 32, prev ? prev.image_id : 0, true);
  // controls
  controls.forEach((c, i) => {
    const p = B0 + ctlOff + i * 32;
    buf[p] = i; buf[p + 1] = c.control; buf[p + 2] = 1; buf[p + 3] = c.type;
    dv.setInt16(p + 4, Math.round(c.x || 0), true); dv.setInt16(p + 6, Math.round(c.y || 0), true);
    dv.setInt16(p + 8, Math.round(c.w || 0), true); dv.setInt16(p + 10, Math.round(c.h || 0), true);
    dv.setUint16(p + 12, c.image_id || 0, true); buf[p + 14] = c.align || 0; buf[p + 15] = c.snl || 0; buf[p + 16] = c.number || 0;
  });
  // fonts
  fonts.forEach((f, fi) => {
    const p = B0 + fntOff + fi * 96 * 4;
    if (f.length > 95) throw new Error('A digit font has too many characters');
    dv.setUint16(p, f.length, true);
    f.forEach(([ch, id], j) => { dv.setUint16(p + (j + 1) * 4, ch.charCodeAt(0), true); dv.setUint16(p + (j + 1) * 4 + 2, id, true); });
  });
  // images
  let off = dataOff;
  images.forEach((im, i) => {
    const p = B0 + bmiOff + 2 + i * 12;
    buf[p] = 14; buf[p + 1] = im.bpp; dv.setUint16(p + 2, im.w, true); dv.setUint16(p + 4, im.h, true);
    dv.setUint32(p + 6, off, true); dv.setUint16(p + 10, (i + 1) % n, true);
    buf.set(im.data, B0 + off); off += (im.data.length + 3) & ~3;
  });
  buf.set([0x54, 0x42, 0x55, 0x49], B0 + off);
  dv.setUint16(0x10, crc16(buf, 1024), true);
  return buf;
}

/** Parses a dial back into parts (used to verify exports and to import faces). */
function parseDial(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), B0 = 1024;
  if (String.fromCharCode(...buf.slice(0, 7)) !== 'TOPSTEP') throw new Error('Not a TOPSTEP dial file');
  const O = B0 + dv.getUint32(B0 + 16, true);
  const ctlOff = dv.getUint32(O, true), nCtl = dv.getUint16(O + 4, true), ctlSize = dv.getUint16(O + 6, true);
  const bmiOff = dv.getUint32(O + 8, true), nImg = dv.getUint16(O + 12, true);
  const fntOff = dv.getUint32(O + 16, true), nFnt = dv.getUint16(O + 20, true), fntAscii = dv.getUint16(O + 22, true);
  const controls = [];
  for (let i = 0; i < nCtl; i++) { const p = B0 + ctlOff + i * ctlSize;
    controls.push({ control: buf[p + 1], enable: buf[p + 2], type: buf[p + 3], x: dv.getInt16(p + 4, true), y: dv.getInt16(p + 6, true), w: dv.getInt16(p + 8, true), h: dv.getInt16(p + 10, true),
      image_id: dv.getUint16(p + 12, true), align: buf[p + 14], snl: buf[p + 15], number: buf[p + 16] }); }
  const images = [];
  for (let i = 0; i < nImg; i++) { const p = B0 + bmiOff + 2 + i * 12;
    images.push({ cf: buf[p], bpp: buf[p + 1], w: dv.getUint16(p + 2, true), h: dv.getUint16(p + 4, true), addr: dv.getUint32(p + 6, true) }); }
  const fonts = [];
  for (let f = 0; f < nFnt; f++) { const p = B0 + fntOff + f * fntAscii * 4, cnt = dv.getUint16(p, true), m = {};
    for (let j = 1; j <= cnt; j++) m[String.fromCharCode(dv.getUint16(p + j * 4, true))] = dv.getUint16(p + j * 4 + 2, true); fonts.push(m); }
  const crcOk = dv.getUint16(16, true) === crc16(buf, 1024);
  const imageRGBA = i => {
    const im = images[i], a = B0 + im.addr;
    if (buf[a] === 0x50 && buf[a + 1] === 0x41) return PAR.decode(buf.subarray(a));
    if (buf[a] === 0x42 && buf[a + 1] === 0x4D) {   // 16-bit BMP, bottom-up
      const off = buf[a + 10] | buf[a + 11] << 8, stride = (im.w * 2 + 3) & ~3, rgba = new Uint8ClampedArray(im.w * im.h * 4);
      for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { const q = a + off + (im.h - 1 - y) * stride + x * 2, v = buf[q] | buf[q + 1] << 8, k = (y * im.w + x) * 4;
        rgba[k] = ((v >> 11 & 31) * 527 + 23) >> 6; rgba[k + 1] = ((v >> 5 & 63) * 259 + 33) >> 6; rgba[k + 2] = ((v & 31) * 527 + 23) >> 6; rgba[k + 3] = 255; }
      return { w: im.w, h: im.h, rgba };
    }
    return null;
  };
  return { controls, images, fonts, crcOk, langMask: buf[B0 + 20], name: String.fromCharCode(...buf.slice(0x38, 0x78)).replace(/\0.*$/, ''), imageRGBA };
}
