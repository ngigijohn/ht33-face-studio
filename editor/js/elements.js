'use strict';
/* =========================================================================
   Element types: defaults, inspector schema and renderers.
   Renderers draw around the element's origin (0,0) and return their local
   bounding box {x, y, w, h}. They receive the RESOLVED element (formulas and
   animations already applied).
   ========================================================================= */
const FONTS = ['Inter', 'Poppins', 'Montserrat', 'Oswald', 'Bebas Neue', 'Teko', 'Rajdhani', 'Orbitron', 'Michroma', 'Audiowide',
  'Russo One', 'Exo 2', 'Black Ops One', 'Righteous', 'Roboto Mono', 'Share Tech Mono', 'Pacifico', 'Dancing Script', 'Cinzel', 'Playfair Display', '7-Segment'];
const SEG_FONT = '7-Segment';
const WEIGHTS = [['300', 'Light'], ['400', 'Regular'], ['500', 'Medium'], ['600', 'Semibold'], ['700', 'Bold'], ['800', 'Extra bold'], ['900', 'Black']];
const HAND_STYLES = [['sword', 'Sword'], ['baton', 'Baton'], ['dauphine', 'Dauphine'], ['leaf', 'Leaf'], ['arrow', 'Arrow'], ['spade', 'Spade'],
  ['skeleton', 'Skeleton'], ['line', 'Line'], ['needle', 'Needle'], ['triangle', 'Triangle'], ['image', 'Custom image']];
const TICK_STYLES = [['line', 'Line'], ['rect', 'Bar'], ['round', 'Rounded'], ['dot', 'Dot'], ['triangle', 'Triangle'], ['diamond', 'Diamond'], ['none', 'None']];

/* property descriptor helpers */
const Hd = (l, o = {}) => ({ t: 'head', l, ...o });
const R = (k, l, min, max, step = 1, o = {}) => ({ k, l, t: 'range', min, max, step, fx: true, ...o });
const A = (k, l, o = {}) => ({ k, l, t: 'angle', fx: true, ...o });
const C = (k, l, o = {}) => ({ k, l, t: 'color', fx: true, ...o });
const PT = (k, l, o = {}) => ({ k, l, t: 'paint', ...o });
const S = (k, l, opts, o = {}) => ({ k, l, t: 'select', opts, ...o });
const SG = (k, l, opts, o = {}) => ({ k, l, t: 'seg', opts, ...o });
const B = (k, l, o = {}) => ({ k, l, t: 'bool', fx: true, ...o });
const T = (k, l, o = {}) => ({ k, l, t: 'text', fx: false, ...o });
const FNT = (k, l, o = {}) => ({ k, l, t: 'font', ...o });
const IMG = (k, l, o = {}) => ({ k, l, t: 'asset', ...o });
const NOTE = (html, o = {}) => ({ t: 'note', html, ...o });
const optsOf = obj => Object.entries(obj).map(([v, d]) => [v, d.l]);

/* ---------- drawing helpers ---------- */
function setShadow(ctx, env, blur, color, dx = 0, dy = 0) { const k = env.k || 1; ctx.shadowColor = color; ctx.shadowBlur = blur * k; ctx.shadowOffsetX = dx * k; ctx.shadowOffsetY = dy * k; }
function noShadow(ctx) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }

/* ---------- 7-segment glyphs ---------- */
const SEG_MAP = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', ' ': '',
  'A': 'abcefg', 'P': 'abefg', 'E': 'adefg', 'F': 'aefg', 'C': 'adef', 'H': 'bcefg', 'L': 'def', 'U': 'bcdef', 'o': 'cdeg', 'b': 'cdefg', 'd': 'bcdeg', 'r': 'eg', 'n': 'ceg', 't': 'defg', 'S': 'afgcd' };
function segAdvance(ch, e) {
  const s = e.size;
  if (ch === ':') return s * 0.26; if (ch === '.') return s * 0.2; if (ch === ' ') return s * 0.3;
  if (SEG_MAP[ch] !== undefined || SEG_MAP[ch.toUpperCase()] !== undefined) return s * 0.56;
  return null;
}
function drawSegGlyph(ctx, ch, x, e, ghostOnly) {
  const s = e.size, w = s * 0.56, t = s * 0.11 * (e.segW || 1), g = t * 0.12, hh = s;
  ctx.save(); ctx.translate(x, 0);
  if (e.italic) ctx.transform(1, 0, -0.12, 1, 0, 0);
  if (ch === ':' || ch === '.') {
    const d = t * 1.05, cx = (ch === ':' ? s * 0.26 : s * 0.2) / 2;
    if (!ghostOnly) { ctx.beginPath(); if (ch === ':') { ctx.rect(cx - d / 2, -hh * 0.7 - d / 2, d, d); ctx.rect(cx - d / 2, -hh * 0.3 - d / 2, d, d); } else ctx.rect(cx - d / 2, -d, d, d); ctx.fill(); }
    ctx.restore(); return;
  }
  const L = t / 2, Rr = w - t / 2, Tp = -hh + t / 2, M = -hh / 2, Bt = -t / 2;
  const hz = (x1, x2, y) => { x1 += g + t / 2; x2 -= g + t / 2; ctx.moveTo(x1 - t / 2, y); ctx.lineTo(x1, y - t / 2); ctx.lineTo(x2, y - t / 2); ctx.lineTo(x2 + t / 2, y); ctx.lineTo(x2, y + t / 2); ctx.lineTo(x1, y + t / 2); ctx.closePath(); };
  const vt = (x, y1, y2) => { y1 += g + t / 2; y2 -= g + t / 2; ctx.moveTo(x, y1 - t / 2); ctx.lineTo(x + t / 2, y1); ctx.lineTo(x + t / 2, y2); ctx.lineTo(x, y2 + t / 2); ctx.lineTo(x - t / 2, y2); ctx.lineTo(x - t / 2, y1); ctx.closePath(); };
  const segs = { a: () => hz(L, Rr, Tp), g: () => hz(L, Rr, M), d: () => hz(L, Rr, Bt), f: () => vt(L, Tp, M), b: () => vt(Rr, Tp, M), e: () => vt(L, M, Bt), c: () => vt(Rr, M, Bt) };
  const on = ghostOnly ? 'abcdefg' : (SEG_MAP[ch] ?? SEG_MAP[ch.toUpperCase()] ?? '');
  ctx.beginPath(); for (const k of on) segs[k](); ctx.fill();
  ctx.restore();
}

/* ---------- text ---------- */
function fontCss(e, size) {
  const fam = e.font === SEG_FONT ? 'Share Tech Mono' : e.font;
  return `${e.italic ? 'italic ' : ''}${e.weight || 400} ${size ?? e.size}px "${fam}", Inter, sans-serif`;
}
function layoutText(ctx, str, e) {
  const seg = e.font === SEG_FONT;
  ctx.font = fontCss(e, seg ? e.size * 0.9 : e.size);
  let digitW = 0;
  if (e.tabular && !seg) for (let i = 0; i < 10; i++) digitW = Math.max(digitW, ctx.measureText(String(i)).width);
  const asc = seg ? e.size : ctx.measureText('H0').actualBoundingBoxAscent;
  const lines = String(str).split('\n').map(line => {
    let x = 0; const gl = [];
    for (const ch of [...line]) {
      let w = seg ? segAdvance(ch, e) : null; const fb = seg && w == null;
      if (w == null) w = (digitW && /[0-9]/.test(ch)) ? digitW : ctx.measureText(ch).width;
      gl.push({ ch, x, w, fb }); x += w + (e.ls || 0);
    }
    const desc = seg ? 0 : Math.max(0, ctx.measureText(line).actualBoundingBoxDescent);
    return { gl, w: gl.length ? x - (e.ls || 0) : 0, desc };
  });
  const lh = e.size * (e.lineH || 1);
  return { lines, asc, lh, blockH: asc + (lines.length - 1) * lh, seg };
}
function drawText(ctx, e, env, str) {
  const L = layoutText(ctx, str, e);
  if (e.layout === 'arc') return drawArcText(ctx, e, env, L);
  const top = -L.blockH / 2;
  let minX = Infinity, maxX = -Infinity, maxDesc = 0;
  const placed = L.lines.map((ln, i) => {
    const ox = e.align === 'left' ? 0 : e.align === 'right' ? -ln.w : -ln.w / 2;
    minX = Math.min(minX, ox); maxX = Math.max(maxX, ox + ln.w); maxDesc = Math.max(maxDesc, ln.desc);
    return { ln, ox, by: top + L.asc + i * L.lh, i };
  });
  if (!isFinite(minX)) { minX = 0; maxX = 0; }
  const box = { x: minX, y: top, w: maxX - minX, h: L.blockH + maxDesc };
  const blinkOff = e.blink && TIME_SRC.has(e.source) && env.t.getSeconds() % 2 === 1;
  const fill = makePaint(ctx, e.fill, box.x, box.y, box.w || 1, L.blockH || 1);
  const fbFont = fontCss({ ...e, font: 'Share Tech Mono' }, e.size * 0.9);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const pass = mode => {
    for (const p of placed) for (const g of p.ln.gl) {
      if (blinkOff && g.ch === ':' && mode !== 'ghost') continue;
      const gx = p.ox + g.x;
      if (L.seg && !g.fb) {
        if (mode === 'stroke') continue;
        ctx.save(); ctx.translate(0, p.by);
        if (mode === 'ghost') drawSegGlyph(ctx, g.ch, gx, e, true);
        else { if (e.twoTone && p.i === 1) ctx.fillStyle = e.color3; drawSegGlyph(ctx, g.ch, gx, e, false); }
        ctx.restore();
      } else {
        if (mode === 'ghost') continue;
        if (L.seg) ctx.font = fbFont;
        if (mode === 'stroke') ctx.strokeText(g.ch, gx, p.by);
        else { const fs = ctx.fillStyle; if (e.twoTone && p.i === 1) ctx.fillStyle = e.color3; ctx.fillText(g.ch, gx, p.by); ctx.fillStyle = fs; }
      }
    }
  };
  textPasses(ctx, e, env, L, pass, fill);
  const pad = e.strokeW || 0;
  return { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 };
}
function textPasses(ctx, e, env, L, pass, fill) {
  if (L.seg && e.ghost > 0) { ctx.save(); ctx.globalAlpha *= e.ghost; ctx.fillStyle = paintFirstColor(e.fill); pass('ghost'); ctx.restore(); }
  if (!L.seg) ctx.font = fontCss(e);
  const glow = e.glow > 0;
  if (e.strokeW > 0) {
    ctx.save(); if (glow) setShadow(ctx, env, e.glow, e.glowColor);
    ctx.strokeStyle = makePaint(ctx, e.stroke, -50, -50, 100, 100); ctx.lineWidth = e.strokeW * 2; ctx.lineJoin = 'round'; pass('stroke'); ctx.restore();
  }
  ctx.save(); if (glow && !(e.strokeW > 0)) setShadow(ctx, env, e.glow, e.glowColor);
  ctx.fillStyle = fill; pass('fill'); ctx.restore();
}
/** Text bent around a circle centred at the element origin. */
function drawArcText(ctx, e, env, L) {
  const ln = L.lines[0] || { gl: [], w: 0 }, r = e.arcR, inside = e.arcDir === 'ccw';
  const total = ln.w / r;                      // radians
  let a0 = e.arcAngle * D2R - (e.align === 'left' ? 0 : e.align === 'right' ? total : total / 2) * (inside ? -1 : 1);
  const fill = makePaint(ctx, e.fill, -r, -r, r * 2, r * 2);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
  const pass = mode => {
    if (mode === 'ghost') return;
    for (const g of ln.gl) {
      const a = a0 + (g.x + g.w / 2) / r * (inside ? -1 : 1);
      ctx.save(); ctx.rotate(a); ctx.translate(0, -r); if (inside) ctx.rotate(Math.PI);
      if (L.seg && !g.fb) { if (mode !== 'stroke') drawSegGlyph(ctx, g.ch, -g.w / 2, e, false); }
      else if (mode === 'stroke') ctx.strokeText(g.ch, 0, 0); else ctx.fillText(g.ch, 0, 0);
      ctx.restore();
    }
  };
  textPasses(ctx, e, env, L, pass, fill);
  const R2 = r + L.asc;
  return { x: -R2, y: -R2, w: R2 * 2, h: R2 * 2 };
}

/* ---------- hands ---------- */
function handPath(ctx, style, len, w, tail) {
  ctx.beginPath();
  switch (style) {
    case 'baton': ctx.roundRect(-w / 2, -len, w, len + tail, w / 2); break;
    case 'sword': ctx.moveTo(-w * 0.3, tail); ctx.lineTo(-w / 2, -len * 0.22); ctx.lineTo(0, -len); ctx.lineTo(w / 2, -len * 0.22); ctx.lineTo(w * 0.3, tail); ctx.closePath(); break;
    case 'leaf': ctx.moveTo(0, tail); ctx.quadraticCurveTo(w * 1.1, -len * 0.42, 0, -len); ctx.quadraticCurveTo(-w * 1.1, -len * 0.42, 0, tail); break;
    case 'arrow': { const hw = w * 0.8, hl = Math.min(len * 0.3, w * 2.6), sw = Math.max(1, w * 0.32);
      ctx.moveTo(-sw / 2, tail); ctx.lineTo(-sw / 2, -len + hl); ctx.lineTo(-hw, -len + hl); ctx.lineTo(0, -len); ctx.lineTo(hw, -len + hl); ctx.lineTo(sw / 2, -len + hl); ctx.lineTo(sw / 2, tail); ctx.closePath(); break; }
    case 'dauphine': ctx.moveTo(0, tail); ctx.lineTo(-w / 2, 0); ctx.lineTo(0, -len); ctx.lineTo(w / 2, 0); ctx.closePath(); break;
    case 'triangle': ctx.moveTo(-w / 2, tail); ctx.lineTo(0, -len); ctx.lineTo(w / 2, tail); ctx.closePath(); break;
    case 'spade': { const sw = Math.max(1, w * 0.3), bl = len * 0.72;
      ctx.moveTo(-sw / 2, tail); ctx.lineTo(-sw / 2, -bl + w * 0.6); ctx.bezierCurveTo(-w * 1.1, -bl + w * 0.3, -w * 0.6, -bl - w, 0, -len);
      ctx.bezierCurveTo(w * 0.6, -bl - w, w * 1.1, -bl + w * 0.3, sw / 2, -bl + w * 0.6); ctx.lineTo(sw / 2, tail); ctx.closePath(); break; }
    default: ctx.rect(-w / 2, -len, w, len + tail);
  }
}
function drawHandShape(ctx, e, env, clock) {
  if (e.style === 'image') {
    const d = e.img && assetDrawable(e.img, clock * 1000 * e.imgSpeed);
    const h = e.len + e.tail, w = d ? h * d.w / d.h * e.imgW : e.w;
    if (d) ctx.drawImage(d.src, -w / 2, -e.len, w, h);
    else { ctx.setLineDash([3, 3]); ctx.strokeStyle = '#ffffff88'; ctx.lineWidth = 1; ctx.strokeRect(-w / 2, -e.len, w, h); ctx.setLineDash([]); }
    return;
  }
  const box = [-e.w, -e.len, e.w * 2, e.len + e.tail];
  if (e.style === 'skeleton') {
    handPath(ctx, 'sword', e.len, e.w, e.tail); ctx.strokeStyle = makePaint(ctx, e.fill, ...box); ctx.lineWidth = Math.max(1.2, e.w * 0.16); ctx.lineJoin = 'round'; ctx.stroke();
  } else {
    handPath(ctx, e.style, e.len, e.w, e.tail); ctx.fillStyle = makePaint(ctx, e.fill, ...box); ctx.fill();
    if (e.strokeW > 0) { noShadow(ctx); ctx.strokeStyle = e.strokeColor; ctx.lineWidth = e.strokeW; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  noShadow(ctx);
  if (e.weight > 0) { ctx.beginPath(); ctx.arc(0, e.tail * 0.75, e.weight, 0, TAU); ctx.fillStyle = makePaint(ctx, e.fill, ...box); ctx.fill(); }
  if (e.lume && parseColor(e.lume).a > 0.01 && !['needle', 'line', 'image'].includes(e.style)) {
    ctx.save(); ctx.translate(0, -e.len * 0.3);
    handPath(ctx, e.style === 'skeleton' ? 'sword' : e.style, e.len * 0.62, e.w * 0.42, 0); ctx.fillStyle = e.lume; ctx.fill(); ctx.restore();
  }
  if (e.tipDot > 0) { ctx.beginPath(); ctx.arc(0, -e.len + e.tipDot, e.tipDot, 0, TAU); ctx.fillStyle = e.tipColor; ctx.fill(); }
}

/* ---------- numerals for ticks ---------- */
function numeralLabels(e, count) {
  const R12 = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  const n = count;
  if (e.numerals === 'custom') { const list = String(e.numList || '').split(',').map(s => s.trim()); return Array.from({ length: n }, (_, i) => list[i] ?? ''); }
  return Array.from({ length: n }, (_, i) => {
    const j = Math.round(i * 12 / n) % 12;
    switch (e.numerals) {
      case 'arabic': return String(j || 12);
      case 'quarters': return j % 3 ? '' : String(j || 12);
      case 'roman': return R12[j];
      case 'romanQ': return j % 3 ? '' : R12[j];
      case 'minutes': return pad2(j ? j * 5 : 60);
      case 'h24': return String(j ? j + 12 : 24);
    }
    return '';
  });
}

/* =========================================================================
   Type registry
   ========================================================================= */
const TEXT_PROPS = [
  Hd('Content'),
  { k: 'source', l: 'Shows', t: 'select', groups: SRC_OPTS, rebuild: true, search: true },
  T('text', 'Text', { when: e => e.source === 'text', multiline: true, formulaHint: true }),
  B('stacked', 'Stack HH / MM', { when: e => e.source === 'time_hm', rebuild: true }),
  B('h12', '12-hour', { when: e => TIME_SRC.has(e.source) }), B('lz', 'Leading zero', { when: e => TIME_SRC.has(e.source) }),
  B('blink', 'Blink colon', { when: e => e.source === 'time_hm' || e.source === 'time_hms' }),
  T('sep', 'Separator', { when: e => /^date_/.test(e.source) }),
  T('prefix', 'Prefix'), T('suffix', 'Suffix'),
  SG('case', 'Case', [['none', 'Aa'], ['upper', 'AA'], ['lower', 'aa'], ['title', 'Ab']]),
  Hd('Typography'),
  FNT('font', 'Font', { rebuild: true }), R('size', 'Size', 6, 240, 1), S('weight', 'Weight', WEIGHTS), B('italic', 'Italic'),
  SG('align', 'Align', [['left', 'Left', 'al-left'], ['center', 'Centre', 'al-hc'], ['right', 'Right', 'al-right']]),
  R('ls', 'Spacing', -20, 40, 0.5), R('lineH', 'Line height', 0.6, 1.6, 0.01, { when: e => e.stacked || String(e.text || '').includes('\n') }),
  B('tabular', 'Fixed-width digits', { when: e => e.font !== SEG_FONT }),
  R('segW', 'Segment weight', 0.5, 2, 0.05, { when: e => e.font === SEG_FONT }), R('ghost', 'Unlit segments', 0, 0.5, 0.01, { when: e => e.font === SEG_FONT }),
  Hd('Layout'),
  SG('layout', 'Path', [['line', 'Straight'], ['arc', 'Curved']], { rebuild: true }),
  R('arcR', 'Radius', 10, 180, 0.5, { when: e => e.layout === 'arc' }), A('arcAngle', 'Position', { when: e => e.layout === 'arc' }),
  SG('arcDir', 'Reads', [['cw', 'Outside'], ['ccw', 'Inside']], { when: e => e.layout === 'arc' }),
  Hd('Fill'),
  PT('fill', 'Fill'),
  B('twoTone', 'Second line colour', { when: e => e.stacked, rebuild: true }), C('color3', 'Line 2', { when: e => e.stacked && e.twoTone }),
  Hd('Outline & glow', { closed: true }),
  R('strokeW', 'Outline', 0, 12, 0.5), PT('stroke', 'Outline paint'), R('glow', 'Glow', 0, 60, 1), C('glowColor', 'Glow colour'),
];
const SRC_PROG_OPTS = optsOf(PROG);

const TYPES = {
  background: {
    label: 'Background', icon: 'image', rotatable: false, noMove: true, scaleKeys: [],
    defaults: { name: 'Background', fill: P('radial', '#1a2a6c', '#000000', { r: 0.55 }), img: null, imgFit: 'cover', imgScale: 1, imgX: 0, imgY: 0, imgAlpha: 1, imgBlur: 0,
      imgBright: 1, imgSat: 1, imgSpeed: 1, pattern: 'none', patColor: '#ffffff', patAlpha: 0.08, patScale: 1, patAngle: 45, patSpeed: 0, seed: 7, vignette: 0.25, locked: true },
    props: [
      Hd('Fill'), PT('fill', 'Fill', { allowNone: false }),
      Hd('Image or GIF'), IMG('img', 'Image', { rebuild: true }),
      SG('imgFit', 'Fit', [['cover', 'Cover'], ['contain', 'Contain']], { when: e => e.img }),
      R('imgScale', 'Zoom', 0.2, 4, 0.01, { when: e => e.img }), R('imgX', 'Offset X', -300, 300, 1, { when: e => e.img }), R('imgY', 'Offset Y', -300, 300, 1, { when: e => e.img }),
      R('imgAlpha', 'Opacity', 0, 1, 0.01, { when: e => e.img }), R('imgBlur', 'Blur', 0, 20, 0.5, { when: e => e.img }),
      R('imgBright', 'Brightness', 0.2, 2, 0.01, { when: e => e.img }), R('imgSat', 'Saturation', 0, 2, 0.01, { when: e => e.img }),
      R('imgSpeed', 'GIF speed', 0.1, 4, 0.05, { when: e => e.img && assetIsAnimated(e.img) }),
      Hd('Pattern'),
      S('pattern', 'Pattern', PATTERNS, { rebuild: true }),
      C('patColor', 'Colour', { when: e => e.pattern !== 'none' }), R('patAlpha', 'Strength', 0, 1, 0.01, { when: e => e.pattern !== 'none' }),
      R('patScale', 'Scale', 0.4, 3, 0.05, { when: e => e.pattern !== 'none' }),
      R('patSpeed', 'Motion', 0, 3, 0.05, { when: e => ['matrix', 'stripes', 'grid', 'rays', 'circles', 'waves', 'noise'].includes(e.pattern) }),
      R('patAngle', 'Angle', 0, 180, 1, { when: e => e.pattern === 'stripes' || e.pattern === 'rays' }), R('seed', 'Seed', 1, 999, 1, { when: e => ['matrix', 'noise'].includes(e.pattern) }),
      NOTE('Code rain, waves and other patterns animate when <b>Motion</b> is above 0. On the watch they export as animation frames.', { when: e => e.pattern !== 'none' && e.patSpeed > 0 }),
      Hd('Finish'), R('vignette', 'Vignette', 0, 1, 0.01),
    ],
    dynamic: e => (e.pattern !== 'none' && e.patSpeed > 0) || (e.img && assetIsAnimated(e.img)),
    render(ctx, e, env) {
      const animated = (e.pattern !== 'none' && e.patSpeed > 0) || (e.img && assetIsAnimated(e.img));
      const key = animated ? null : JSON.stringify([e.fill, e.img, e.img && assetDrawable(e.img, 0) ? 1 : 0, e.imgFit, e.imgScale, e.imgX, e.imgY, e.imgAlpha, e.imgBlur, e.imgBright, e.imgSat,
        e.pattern, e.patColor, e.patAlpha, e.patScale, e.patAngle, e.seed, e.vignette, env.k]);
      if (key) {
        let c = BG_CACHE.get(e.id);
        if (!c || c.key !== key) { const k = env.k || 1, cv = mkCanvas(W * k, H * k), g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 180 * k, 180 * k); drawBackground(g, e, env, 0); c = { key, cv }; BG_CACHE.set(e.id, c); }
        ctx.drawImage(c.cv, -180, -180, W, H);
      } else drawBackground(ctx, e, env, env.clock);
      return { x: -180, y: -180, w: W, h: H };
    },
  },
  text: {
    label: 'Text', icon: 'text', rotatable: true, scaleKeys: ['size', 'strokeW', 'ls', 'glow', 'arcR'],
    defaults: { name: 'Text', source: 'time_hm', text: 'HELLO', stacked: false, h12: false, lz: true, blink: false, sep: '-', prefix: '', suffix: '', case: 'none',
      font: 'Inter', size: 64, weight: '700', italic: false, align: 'center', ls: 0, lineH: 0.95, tabular: true, segW: 1, ghost: 0.08,
      layout: 'line', arcR: 150, arcAngle: 0, arcDir: 'cw',
      fill: P('solid', '#ffffff'), twoTone: false, color3: '#ff3b5c', strokeW: 0, stroke: P('solid', '#000000'), glow: 0, glowColor: '#4f8cff' },
    props: TEXT_PROPS,
    dynamic: e => e.source !== 'text' || String(e.text || '').includes('$'),
    render: (ctx, e, env) => drawText(ctx, e, env, env.textOverride ?? textValue(e, env)),
  },
  hand: {
    label: 'Hand', icon: 'hand', rotatable: false, scaleKeys: ['len', 'w', 'tail', 'weight', 'tipDot', 'capR', 'capRingW', 'strokeW'],
    defaults: { name: 'Hand', source: 'second', expr: 'bat/100', start: 0, sweep: 360, motion: 'smooth', res: 'unit', tickEase: 'spring', tickMs: 220, steps: 0,
      flyback: 0, flyEase: 'out', reverse: false,
      style: 'sword', len: 120, w: 10, tail: 16, fill: P('solid', '#ffffff'), strokeW: 0, strokeColor: '#000000', lume: '#ffffff00', weight: 0, tipDot: 0, tipColor: '#ff3b30',
      img: null, imgW: 1, imgSpeed: 1, capR: 0, cap: P('solid', '#ffffff'), capRing: '#ff3b30', capRingW: 0 },
    props: [
      Hd('Driven by'),
      S('source', 'Source', optsOf(HAND_SRC), { rebuild: true }),
      T('expr', 'Formula', { when: e => e.source === 'formula', code: true }),
      A('start', 'Arc start'), R('sweep', 'Arc sweep', -360, 360, 1, { unit: '°' }),
      NOTE('A sweep under 360° makes a <b>retrograde</b> or <b>gauge</b> hand. Use Fly-back for the snap back to the start.', { when: e => Math.abs(e.sweep) < 359.5 }),
      Hd('Motion'),
      SG('motion', 'Movement', [['smooth', 'Smooth'], ['tick', 'Tick']], { rebuild: true, when: e => !HAND_SRC[e.source]?.data }),
      S('res', 'Ticks every', [['unit', 'Own unit'], ['sec', 'Second'], ['min', 'Minute'], ['hour', 'Hour']], { when: e => e.motion === 'tick' && !HAND_SRC[e.source]?.data }),
      S('tickEase', 'Tick feel', EASE_OPTS, { when: e => e.motion === 'tick' && !HAND_SRC[e.source]?.data }),
      R('tickMs', 'Tick time', 0, 1000, 10, { unit: 'ms', when: e => e.motion === 'tick' && !HAND_SRC[e.source]?.data }),
      R('steps', 'Snap to points', 0, 60, 1, { hint: '0 = free, 5 = points at five evenly spaced marks' }),
      R('flyback', 'Fly-back', 0, 3000, 10, { unit: 'ms', when: e => Math.abs(e.sweep) < 359.5 && !HAND_SRC[e.source]?.data }),
      S('flyEase', 'Fly-back feel', EASE_OPTS, { when: e => e.flyback > 0 && Math.abs(e.sweep) < 359.5 && !HAND_SRC[e.source]?.data }),
      B('reverse', 'Anticlockwise'),
      Hd('Shape'),
      S('style', 'Style', HAND_STYLES, { rebuild: true }),
      IMG('img', 'Hand image', { when: e => e.style === 'image', rebuild: true, hint: 'Draw it pointing straight up. Length + tail sets its height.' }),
      R('imgW', 'Width ×', 0.1, 4, 0.01, { when: e => e.style === 'image' }),
      R('len', 'Length', 4, 190, 0.5), R('w', 'Width', 0.5, 60, 0.5, { when: e => e.style !== 'image' }), R('tail', 'Tail', 0, 90, 0.5),
      PT('fill', 'Fill', { when: e => e.style !== 'image' }),
      R('strokeW', 'Outline', 0, 6, 0.25, { when: e => e.style !== 'image' && e.style !== 'skeleton' }), C('strokeColor', 'Outline colour', { when: e => e.strokeW > 0 }),
      C('lume', 'Inlay', { when: e => !['needle', 'line', 'image'].includes(e.style) }),
      R('weight', 'Counterweight', 0, 24, 0.5, { when: e => e.style !== 'image' }),
      R('tipDot', 'Tip dot', 0, 12, 0.5), C('tipColor', 'Tip colour', { when: e => e.tipDot > 0 }),
      Hd('Centre cap'), R('capR', 'Radius', 0, 30, 0.5), PT('cap', 'Fill', { when: e => e.capR > 0 }),
      R('capRingW', 'Ring', 0, 8, 0.25, { when: e => e.capR > 0 }), C('capRing', 'Ring colour', { when: e => e.capR > 0 && e.capRingW > 0 }),
    ],
    dynamic: () => true,
    hit(e, lx, ly, env) {
      const a = handAngle(e, env) * D2R, dx = Math.sin(a), dy = -Math.cos(a), proj = lx * dx + ly * dy;
      if (Math.hypot(lx, ly) < Math.max(e.capR, 6) + 4) return true;
      return proj > -e.tail - 3 && proj < e.len + 3 && Math.abs(lx * dy - ly * dx) < Math.max(e.w, 6) / 2 + 4;
    },
    render(ctx, e, env) {
      const ang = handAngle(e, env);
      ctx.save(); ctx.rotate(ang * D2R); drawHandShape(ctx, e, env, env.clock); ctx.restore();
      if (e.capR > 0) { ctx.beginPath(); ctx.arc(0, 0, e.capR, 0, TAU); ctx.fillStyle = makePaint(ctx, e.cap, -e.capR, -e.capR, e.capR * 2, e.capR * 2); ctx.fill();
        if (e.capRingW > 0) { ctx.lineWidth = e.capRingW; ctx.strokeStyle = e.capRing; ctx.stroke(); } }
      const r = Math.max(e.len, e.tail, e.capR);
      return { x: -r, y: -r, w: r * 2, h: r * 2 };
    },
  },
  ticks: {
    label: 'Ticks & numerals', icon: 'ticks', rotatable: true, scaleKeys: ['r', 'minLen', 'minW', 'majLen', 'majW', 'numSize', 'numR'],
    defaults: { name: 'Ticks', r: 174, start: 0, sweep: 360, count: 60, majorEvery: 5, minStyle: 'line', minLen: 8, minW: 2, minColor: '#ffffff88',
      majStyle: 'rect', majLen: 18, majW: 5, majColor: '#ffffff', skipUnderNum: false,
      numerals: 'none', numList: '0,20,40,60,80,100', numFont: 'Montserrat', numSize: 28, numWeight: '700', numColor: '#ffffff', numR: 130, numRotate: false },
    props: [
      Hd('Ticks'), R('r', 'Radius', 10, 180, 0.5), A('start', 'Arc start'), R('sweep', 'Arc sweep', 10, 360, 1, { unit: '°' }),
      R('count', 'Count', 2, 180, 1), R('majorEvery', 'Major every', 1, 60, 1),
      Hd('Minor ticks'), S('minStyle', 'Style', TICK_STYLES), R('minLen', 'Length', 1, 60, 0.5), R('minW', 'Width', 0.5, 20, 0.5), C('minColor', 'Colour'),
      Hd('Major ticks'), S('majStyle', 'Style', TICK_STYLES), R('majLen', 'Length', 1, 80, 0.5), R('majW', 'Width', 0.5, 30, 0.5), C('majColor', 'Colour'),
      Hd('Numerals'),
      S('numerals', 'Numerals', [['none', 'None'], ['arabic', '1 – 12'], ['quarters', '12 · 3 · 6 · 9'], ['roman', 'Roman'], ['romanQ', 'Roman quarters'], ['minutes', '05 – 60'], ['h24', '13 – 24'], ['custom', 'Custom list']], { rebuild: true }),
      T('numList', 'Labels', { when: e => e.numerals === 'custom', hint: 'Comma-separated, one per major tick' }),
      FNT('numFont', 'Font', { when: e => e.numerals !== 'none' }), S('numWeight', 'Weight', WEIGHTS, { when: e => e.numerals !== 'none' }),
      R('numSize', 'Size', 5, 80, 0.5, { when: e => e.numerals !== 'none' }), R('numR', 'Radius', 5, 180, 0.5, { when: e => e.numerals !== 'none' }),
      C('numColor', 'Colour', { when: e => e.numerals !== 'none' }), B('numRotate', 'Follow the circle', { when: e => e.numerals !== 'none' }),
      B('skipUnderNum', 'Hide ticks at numerals', { when: e => e.numerals !== 'none' }),
    ],
    hit(e, lx, ly) { const d = Math.hypot(lx, ly); const inner = Math.min(e.r - Math.max(e.majLen, e.minLen), e.numerals !== 'none' ? e.numR - e.numSize * 0.6 : 999) - 4; return d <= e.r + 4 && d >= inner; },
    render(ctx, e) {
      const full = e.sweep >= 359.5, n = Math.max(1, e.count), step = e.sweep / (full ? n : Math.max(1, n - 1));
      const majors = [];
      for (let i = 0; i < n; i++) { if (i % e.majorEvery === 0) majors.push(i); }
      const labels = e.numerals !== 'none' ? numeralLabels(e, majors.length) : null;
      for (let i = 0; i < n; i++) {
        const a = e.start + i * step, major = i % e.majorEvery === 0;
        if (e.skipUnderNum && labels && major && labels[majors.indexOf(i)]) continue;
        const st = major ? e.majStyle : e.minStyle; if (st === 'none') continue;
        const len = major ? e.majLen : e.minLen, w = major ? e.majW : e.minW;
        ctx.save(); ctx.rotate(a * D2R); ctx.fillStyle = ctx.strokeStyle = major ? e.majColor : e.minColor;
        ctx.beginPath();
        if (st === 'line') { ctx.lineWidth = w; ctx.moveTo(0, -e.r); ctx.lineTo(0, -e.r + len); ctx.stroke(); }
        else if (st === 'rect') ctx.fillRect(-w / 2, -e.r, w, len);
        else if (st === 'round') { ctx.roundRect(-w / 2, -e.r, w, len, w / 2); ctx.fill(); }
        else if (st === 'dot') { ctx.arc(0, -e.r + w / 2, w / 2, 0, TAU); ctx.fill(); }
        else if (st === 'triangle') { ctx.moveTo(-w / 2, -e.r); ctx.lineTo(w / 2, -e.r); ctx.lineTo(0, -e.r + len); ctx.closePath(); ctx.fill(); }
        else if (st === 'diamond') { ctx.moveTo(0, -e.r); ctx.lineTo(w / 2, -e.r + len / 2); ctx.lineTo(0, -e.r + len); ctx.lineTo(-w / 2, -e.r + len / 2); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      if (labels) {
        ctx.font = `${e.numWeight} ${e.numSize}px ${fontStack(e.numFont)}`; ctx.fillStyle = e.numColor; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        const capH = ctx.measureText('0').actualBoundingBoxAscent;
        majors.forEach((i, j) => {
          const s = labels[j]; if (!s) return; const a = (e.start + i * step) * D2R;
          ctx.save();
          if (e.numRotate) { ctx.rotate(a); ctx.translate(0, -e.numR); } else { ctx.translate(Math.sin(a) * e.numR, -Math.cos(a) * e.numR); ctx.rotate(-(e.rot || 0) * D2R); }
          ctx.fillText(s, 0, capH / 2); ctx.restore();
        });
      }
      return { x: -e.r, y: -e.r, w: e.r * 2, h: e.r * 2 };
    },
  },
  ring: {
    label: 'Progress ring', icon: 'ring', rotatable: true, scaleKeys: ['r', 'thick'],
    defaults: { name: 'Progress ring', source: 'steps', value: 65, expr: 'bat/100', r: 166, thick: 10, start: -135, sweep: 270, track: '#ffffff22',
      fill: P('linear', '#39d98a', '#00e5ff'), alongArc: true, round: true, segments: 0, gap: 3, ccw: false, endDot: false, dotColor: '#ffffff', glow: 0 },
    props: [
      Hd('Data'), S('source', 'Shows', SRC_PROG_OPTS, { rebuild: true }), R('value', 'Value %', 0, 100, 1, { when: e => e.source === 'fixed' }),
      T('expr', 'Formula', { when: e => e.source === 'formula', code: true }),
      Hd('Geometry'), R('r', 'Radius', 4, 180, 0.5), R('thick', 'Thickness', 1, 90, 0.5), A('start', 'Start'), R('sweep', 'Sweep', 5, 360, 1, { unit: '°' }), B('ccw', 'Anticlockwise'),
      Hd('Style'), C('track', 'Track'), PT('fill', 'Fill', { allowNone: false }), B('alongArc', 'Gradient follows the arc'),
      B('round', 'Round caps'), R('segments', 'Segments', 0, 120, 1, { rebuild: true }), R('gap', 'Segment gap', 0, 20, 0.1, { unit: '°', when: e => e.segments > 0 }),
      B('endDot', 'End dot', { rebuild: true }), C('dotColor', 'Dot colour', { when: e => e.endDot }), R('glow', 'Glow', 0, 40, 1),
    ],
    dynamic: e => e.source !== 'fixed',
    hit: (e, lx, ly) => Math.abs(Math.hypot(lx, ly) - e.r) < e.thick / 2 + 5,
    render(ctx, e, env) {
      const f = progressOf(e, env), a0 = (e.start - 90) * D2R, sw = e.sweep * D2R;
      if (e.ccw) ctx.scale(-1, 1);
      ctx.lineWidth = e.thick; ctx.lineCap = e.round ? 'round' : 'butt';
      const R2 = e.r + e.thick / 2;
      const fillStyle = () => {
        const p = normPaint(e.fill);
        if (p.type === 'solid' || !e.alongArc) return makePaint(ctx, p, -R2, -R2, R2 * 2, R2 * 2);
        const g = ctx.createConicGradient(a0, 0, 0), fe = clamp(sw / TAU, 0.001, 1);
        const st = [...p.stops].sort((x, y) => x.p - y.p);
        for (const s of st) g.addColorStop(clamp(s.p * fe, 0, 1), s.c);
        if (fe < 1) { g.addColorStop(Math.min(1, (fe + 1) / 2), st[st.length - 1].c); g.addColorStop(1, st[0].c); }
        return g;
      };
      if (e.glow > 0) setShadow(ctx, env, e.glow, paintFirstColor(e.fill));
      if (e.segments > 0) {
        const n = e.segments, gap = e.gap * D2R, full = Math.abs(e.sweep - 360) < 0.01, seg = (sw - gap * (full ? n : n - 1)) / n, lit = Math.round(f * n), g = fillStyle();
        for (let i = 0; i < n; i++) { const s = a0 + i * (seg + gap); ctx.beginPath(); ctx.arc(0, 0, e.r, s, s + Math.max(seg, 0.001)); ctx.strokeStyle = i < lit ? g : e.track; if (i >= lit) noShadow(ctx); ctx.stroke(); }
      } else {
        noShadow(ctx); ctx.beginPath(); ctx.arc(0, 0, e.r, a0, a0 + sw); ctx.strokeStyle = e.track; ctx.stroke();
        if (e.glow > 0) setShadow(ctx, env, e.glow, paintFirstColor(e.fill));
        if (f > 0) { ctx.beginPath(); ctx.arc(0, 0, e.r, a0, a0 + sw * f); ctx.strokeStyle = fillStyle(); ctx.stroke(); }
      }
      noShadow(ctx);
      if (e.endDot) { const a = a0 + sw * f; ctx.beginPath(); ctx.arc(Math.cos(a) * e.r, Math.sin(a) * e.r, e.thick * 0.42, 0, TAU); ctx.fillStyle = e.dotColor; ctx.fill(); }
      return { x: -R2, y: -R2, w: R2 * 2, h: R2 * 2 };
    },
  },
  bar: {
    label: 'Progress bar', icon: 'bar', rotatable: true, scaleKeys: ['w', 'h', 'radius'],
    defaults: { name: 'Progress bar', source: 'battery', value: 60, expr: 'bat/100', w: 120, h: 10, radius: 5, vertical: false, track: '#ffffff22',
      fill: P('linear', '#39d98a', '#00e5ff', { angle: 0 }), segments: 0, gap: 3 },
    props: [
      Hd('Data'), S('source', 'Shows', SRC_PROG_OPTS, { rebuild: true }), R('value', 'Value %', 0, 100, 1, { when: e => e.source === 'fixed' }),
      T('expr', 'Formula', { when: e => e.source === 'formula', code: true }),
      Hd('Geometry'), R('w', 'Width', 2, 360, 0.5), R('h', 'Height', 1, 160, 0.5), R('radius', 'Corner', 0, 80, 0.5), B('vertical', 'Fill upwards'),
      Hd('Style'), C('track', 'Track'), PT('fill', 'Fill', { allowNone: false }),
      R('segments', 'Segments', 0, 60, 1, { rebuild: true }), R('gap', 'Gap', 0, 20, 0.5, { when: e => e.segments > 0 }),
    ],
    dynamic: e => e.source !== 'fixed',
    render(ctx, e, env) {
      const f = progressOf(e, env), x = -e.w / 2, y = -e.h / 2, fill = makePaint(ctx, e.fill, x, y, e.w, e.h), rad = Math.min(e.radius, e.h / 2, e.w / 2);
      if (e.segments > 0) {
        const n = e.segments, L = e.vertical ? e.h : e.w, sl = (L - e.gap * (n - 1)) / n, lit = Math.round(f * n);
        for (let i = 0; i < n; i++) { ctx.beginPath();
          if (e.vertical) ctx.roundRect(x, y + e.h - (i + 1) * sl - i * e.gap, e.w, sl, Math.min(rad, sl / 2)); else ctx.roundRect(x + i * (sl + e.gap), y, sl, e.h, Math.min(rad, sl / 2));
          ctx.fillStyle = i < lit ? fill : e.track; ctx.fill(); }
      } else {
        ctx.beginPath(); ctx.roundRect(x, y, e.w, e.h, rad); ctx.fillStyle = e.track; ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, e.w, e.h, rad); ctx.clip();
        ctx.beginPath(); if (e.vertical) ctx.rect(x, y + e.h * (1 - f), e.w, e.h * f); else ctx.rect(x, y, e.w * f, e.h);
        ctx.fillStyle = fill; ctx.fill(); ctx.restore();
      }
      return { x, y, w: e.w, h: e.h };
    },
  },
  shape: {
    label: 'Shape', icon: 'shape', rotatable: true, scaleKeys: ['w', 'h', 'cr', 'strokeW', 'glow'],
    defaults: { name: 'Shape', kind: 'ellipse', w: 80, h: 80, cr: 12, sides: 6, inner: 0.5, pieStart: 0, pieSweep: 180, arcThick: 10, path: 'M0 -40 L35 30 L-35 30 Z',
      fill: P('solid', '#4f8cff'), stroke: P('solid', '#ffffff'), strokeW: 0, dash: '', cap: 'round', glow: 0, glowColor: '#4f8cff' },
    props: [
      Hd('Shape'),
      S('kind', 'Kind', [['ellipse', 'Ellipse'], ['rect', 'Rectangle'], ['triangle', 'Triangle'], ['polygon', 'Polygon'], ['star', 'Star'], ['pie', 'Pie / half'], ['arc', 'Arc'], ['line', 'Line'], ['path', 'SVG path']], { rebuild: true }),
      R('w', 'Width', 1, 400, 0.5), R('h', 'Height', 0.5, 400, 0.5, { when: e => e.kind !== 'line' }),
      R('cr', 'Corner', 0, 200, 0.5, { when: e => e.kind === 'rect' }),
      R('sides', 'Sides / points', 3, 24, 1, { when: e => e.kind === 'polygon' || e.kind === 'star' }), R('inner', 'Inner radius', 0.1, 0.95, 0.01, { when: e => e.kind === 'star' }),
      A('pieStart', 'Start', { when: e => e.kind === 'pie' || e.kind === 'arc' }), R('pieSweep', 'Sweep', 1, 360, 1, { unit: '°', when: e => e.kind === 'pie' || e.kind === 'arc' }),
      R('arcThick', 'Thickness', 0.5, 80, 0.5, { when: e => e.kind === 'arc' }),
      T('path', 'Path data', { when: e => e.kind === 'path', code: true, hint: 'SVG path "d" drawn around the origin' }),
      Hd('Fill & outline'),
      PT('fill', 'Fill'), R('strokeW', 'Outline', 0, 30, 0.25, { when: e => e.kind !== 'line' }), PT('stroke', 'Outline paint', { when: e => e.strokeW > 0 || e.kind === 'line' || e.kind === 'arc' }),
      T('dash', 'Dashes', { when: e => e.strokeW > 0 || e.kind === 'line' || e.kind === 'arc', hint: 'e.g. 6 4' }),
      SG('cap', 'Ends', [['butt', 'Flat'], ['round', 'Round'], ['square', 'Square']], { when: e => e.kind === 'line' || e.kind === 'arc' || e.dash }),
      R('glow', 'Glow', 0, 60, 1), C('glowColor', 'Glow colour', { when: e => e.glow > 0 }),
    ],
    render(ctx, e, env) {
      const w = e.w, h = e.h; ctx.beginPath();
      let strokeOnly = false;
      if (e.kind === 'ellipse') ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU);
      else if (e.kind === 'rect') ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(e.cr, w / 2, h / 2));
      else if (e.kind === 'triangle') { ctx.moveTo(0, -h / 2); ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.closePath(); }
      else if (e.kind === 'polygon' || e.kind === 'star') {
        const n = e.kind === 'star' ? e.sides * 2 : e.sides;
        for (let i = 0; i < n; i++) { const a = i / n * TAU - Math.PI / 2, rr = e.kind === 'star' && i % 2 ? e.inner : 1; const px = Math.cos(a) * w / 2 * rr, py = Math.sin(a) * h / 2 * rr; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
        ctx.closePath();
      } else if (e.kind === 'pie') { const a0 = (e.pieStart - 90) * D2R; ctx.moveTo(0, 0); ctx.ellipse(0, 0, w / 2, h / 2, 0, a0, a0 + e.pieSweep * D2R); ctx.closePath(); }
      else if (e.kind === 'arc') { const a0 = (e.pieStart - 90) * D2R; ctx.ellipse(0, 0, w / 2, h / 2, 0, a0, a0 + e.pieSweep * D2R); strokeOnly = true; }
      else if (e.kind === 'line') { ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); strokeOnly = true; }
      else if (e.kind === 'path') { try { const p = new Path2D(e.path); if (e.glow > 0) setShadow(ctx, env, e.glow, e.glowColor);
        if (normPaint(e.fill).type !== 'none') { ctx.fillStyle = makePaint(ctx, e.fill, -w / 2, -h / 2, w, h); ctx.fill(p); }
        if (e.strokeW > 0) { noShadow(ctx); ctx.lineWidth = e.strokeW; ctx.strokeStyle = makePaint(ctx, e.stroke, -w / 2, -h / 2, w, h); ctx.stroke(p); } } catch (_) { }
        return { x: -w / 2, y: -h / 2, w, h }; }
      if (e.glow > 0) setShadow(ctx, env, e.glow, e.glowColor);
      if (e.dash) ctx.setLineDash(String(e.dash).split(/[\s,]+/).map(Number).filter(n => n >= 0));
      if (strokeOnly) {
        ctx.lineWidth = e.kind === 'arc' ? e.arcThick : Math.max(0.5, e.h); ctx.lineCap = e.cap; ctx.strokeStyle = makePaint(ctx, normPaint(e.stroke).type === 'none' ? e.fill : e.stroke, -w / 2, -h / 2, w, h); ctx.stroke();
        const t = e.kind === 'arc' ? e.arcThick : e.h;
        return e.kind === 'line' ? { x: -w / 2, y: -t / 2 - 2, w, h: t + 4 } : { x: -w / 2 - t / 2, y: -h / 2 - t / 2, w: w + t, h: h + t };
      }
      if (normPaint(e.fill).type !== 'none') { ctx.fillStyle = makePaint(ctx, e.fill, -w / 2, -h / 2, w, h); ctx.fill(); noShadow(ctx); }
      if (e.strokeW > 0) { ctx.lineWidth = e.strokeW; ctx.lineCap = e.cap; ctx.strokeStyle = makePaint(ctx, e.stroke, -w / 2, -h / 2, w, h); ctx.lineJoin = 'round'; ctx.stroke(); }
      ctx.setLineDash([]);
      return { x: -w / 2, y: -h / 2, w, h };
    },
  },
  icon: {
    label: 'Icon', icon: 'star', rotatable: true, scaleKeys: ['size', 'glow'],
    defaults: { name: 'Icon', icon: 'heart', size: 26, fill: P('solid', '#ff3b5c'), glow: 0, glowColor: '#ff3b5c' },
    props: [Hd('Icon'), { k: 'icon', l: 'Icon', t: 'iconpick' }, R('size', 'Size', 4, 240, 0.5), PT('fill', 'Fill', { allowNone: false }), R('glow', 'Glow', 0, 40, 1), C('glowColor', 'Glow colour', { when: e => e.glow > 0 })],
    render(ctx, e, env) {
      const s = e.size / 24; ctx.save(); ctx.scale(s, s); ctx.translate(-12, -12);
      if (e.glow > 0) setShadow(ctx, env, e.glow, e.glowColor);
      ctx.fillStyle = makePaint(ctx, e.fill, 0, 0, 24, 24); ctx.fill(path2d(ICONS[e.icon] || ICONS.star), 'evenodd'); ctx.restore();
      return { x: -e.size / 2, y: -e.size / 2, w: e.size, h: e.size };
    },
  },
  image: {
    label: 'Image / GIF', icon: 'image', rotatable: true, scaleKeys: ['w', 'h', 'radius'],
    defaults: { name: 'Image', src: null, w: 120, h: 120, clip: 'none', radius: 16, bright: 1, sat: 1, contrast: 1, speed: 1, flip: false, tint: '#ffffff00' },
    props: [Hd('Image'), IMG('src', 'File', { rebuild: true }), R('w', 'Width', 2, 720, 0.5), R('h', 'Height', 2, 720, 0.5),
      { t: 'action', l: 'Aspect', label: 'Match the image', fn: e => { const d = assetDrawable(e.src, 0); if (d) e.h = round1(e.w * d.h / d.w); } },
      SG('clip', 'Crop', [['none', 'None'], ['circle', 'Circle'], ['rounded', 'Rounded']], { rebuild: true }), R('radius', 'Corner', 0, 200, 0.5, { when: e => e.clip === 'rounded' }),
      R('bright', 'Brightness', 0, 2, 0.01), R('sat', 'Saturation', 0, 2, 0.01), R('contrast', 'Contrast', 0, 2, 0.01), C('tint', 'Tint'), B('flip', 'Mirror'),
      R('speed', 'GIF speed', 0.1, 4, 0.05, { when: e => e.src && assetIsAnimated(e.src) })],
    dynamic: e => e.src && assetIsAnimated(e.src),
    render(ctx, e, env) {
      const x = -e.w / 2, y = -e.h / 2, d = assetDrawable(e.src, env.clock * 1000 * e.speed);
      ctx.save();
      if (e.clip !== 'none') { ctx.beginPath(); if (e.clip === 'circle') ctx.ellipse(0, 0, e.w / 2, e.h / 2, 0, 0, TAU); else ctx.roundRect(x, y, e.w, e.h, e.radius); ctx.clip(); }
      if (e.flip) ctx.scale(-1, 1);
      if (d) {
        const f = []; if (e.bright !== 1) f.push(`brightness(${e.bright})`); if (e.sat !== 1) f.push(`saturate(${e.sat})`); if (e.contrast !== 1) f.push(`contrast(${e.contrast})`);
        if (f.length) ctx.filter = (ctx.filter && ctx.filter !== 'none' ? ctx.filter + ' ' : '') + f.join(' ');
        ctx.drawImage(d.src, x, y, e.w, e.h);
        if (parseColor(e.tint).a > 0.01) { ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = e.tint; ctx.fillRect(x, y, e.w, e.h); }
      } else if (!env.export) {
        ctx.setLineDash([5, 4]); ctx.strokeStyle = '#ffffff66'; ctx.lineWidth = 1; ctx.strokeRect(x, y, e.w, e.h);
        ctx.fillStyle = '#ffffff88'; ctx.font = '11px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Choose an image', 0, 0);
      }
      ctx.restore();
      return { x, y, w: e.w, h: e.h };
    },
  },
  week: {
    label: 'Week strip', icon: 'week', rotatable: true, scaleKeys: ['size', 'spacing', 'hlPad'],
    defaults: { name: 'Week strip', letters: '2', startMon: false, font: 'Inter', size: 13, weight: '700', spacing: 32, color: '#ffffff66', hl: 'pill', hlColor: '#39d98a', activeColor: '#000000', hlPad: 4 },
    props: [
      Hd('Days'), SG('letters', 'Labels', [['1', 'S'], ['2', 'SU'], ['3', 'SUN']]), B('startMon', 'Starts Monday'),
      FNT('font', 'Font'), S('weight', 'Weight', WEIGHTS), R('size', 'Size', 6, 40, 0.5), R('spacing', 'Spacing', 8, 80, 0.5), C('color', 'Colour'),
      Hd('Today'), S('hl', 'Highlight', [['color', 'Colour only'], ['pill', 'Pill'], ['box', 'Box'], ['underline', 'Underline'], ['dot', 'Dot above']], { rebuild: true }),
      C('hlColor', 'Highlight'), C('activeColor', 'Text on pill', { when: e => e.hl === 'pill' || e.hl === 'box' }), R('hlPad', 'Padding', 0, 20, 0.5),
    ],
    dynamic: () => true,
    render(ctx, e, env) {
      const names = WEEK_SHORT.map(s => e.letters === '1' ? s[0] : e.letters === '2' ? s.slice(0, 2) : s);
      const order = e.startMon ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6], today = env.forceDay ?? env.t.getDay();
      ctx.font = `${e.weight} ${e.size}px ${fontStack(e.font)}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const capH = ctx.measureText('H').actualBoundingBoxAscent;
      order.forEach((d, i) => {
        const x = (i - 3) * e.spacing, label = names[d];
        if (d === today) {
          const tw = ctx.measureText(label).width, pw = tw + e.hlPad * 2 + 4, ph = capH + e.hlPad * 2 + 2;
          ctx.fillStyle = e.hlColor;
          if (e.hl === 'pill') { ctx.beginPath(); ctx.roundRect(x - pw / 2, -ph / 2, pw, ph, ph / 2); ctx.fill(); }
          else if (e.hl === 'box') { ctx.beginPath(); ctx.roundRect(x - pw / 2, -ph / 2, pw, ph, 2); ctx.fill(); }
          else if (e.hl === 'underline') ctx.fillRect(x - tw / 2, capH / 2 + e.hlPad, tw, 2);
          else if (e.hl === 'dot') { ctx.beginPath(); ctx.arc(x, -capH / 2 - e.hlPad - 2, 2, 0, TAU); ctx.fill(); }
          ctx.fillStyle = (e.hl === 'pill' || e.hl === 'box') ? e.activeColor : e.hlColor;
        } else ctx.fillStyle = e.color;
        ctx.fillText(label, x, capH / 2);
      });
      const hw = 3 * e.spacing + e.size, hh = capH / 2 + e.hlPad + 4;
      return { x: -hw, y: -hh, w: hw * 2, h: hh * 2 };
    },
  },
  battery: {
    label: 'Battery', icon: 'battery', rotatable: true, scaleKeys: ['w', 'h', 'pctSize'],
    defaults: { name: 'Battery', w: 40, h: 18, fill: P('solid', '#39d98a'), low: '#ff3b30', outline: '#ffffffcc', showPct: false, pctColor: '#ffffff', pctSize: 11, font: 'Inter' },
    props: [Hd('Shape'), R('w', 'Width', 10, 200, 0.5), R('h', 'Height', 5, 100, 0.5), C('outline', 'Outline'),
      Hd('Level'), PT('fill', 'Fill', { allowNone: false }), C('low', 'Below 20 %'),
      B('showPct', 'Percent inside', { rebuild: true }), C('pctColor', 'Text colour', { when: e => e.showPct }), R('pctSize', 'Text size', 5, 40, 0.5, { when: e => e.showPct }), FNT('font', 'Font', { when: e => e.showPct })],
    dynamic: () => true,
    render(ctx, e, env) {
      const f = env.forceFrac ?? clamp(env.data.battery / 100, 0, 1), nub = Math.max(2, e.w * 0.07), bw = e.w - nub, x = -e.w / 2, y = -e.h / 2, lw = Math.max(1, e.h * 0.09);
      ctx.beginPath(); ctx.roundRect(x + lw / 2, y + lw / 2, bw - lw, e.h - lw, e.h * 0.2); ctx.lineWidth = lw; ctx.strokeStyle = e.outline; ctx.stroke();
      ctx.fillStyle = e.outline; ctx.beginPath(); ctx.roundRect(x + bw, -e.h * 0.2, nub, e.h * 0.4, [0, nub / 2, nub / 2, 0]); ctx.fill();
      const p = lw * 1.8; ctx.fillStyle = f < 0.2 ? e.low : makePaint(ctx, e.fill, x, y, bw, e.h);
      ctx.beginPath(); ctx.roundRect(x + p, y + p, Math.max(0, (bw - p * 2) * f), e.h - p * 2, e.h * 0.12); ctx.fill();
      if (e.showPct && env.forceFrac == null) { ctx.font = `700 ${e.pctSize}px ${fontStack(e.font)}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = e.pctColor; ctx.fillText(Math.round(env.data.battery), x + bw / 2, 1); }
      return { x, y, w: e.w, h: e.h };
    },
  },
  group: {
    label: 'Group', icon: 'group', rotatable: true, scaleKeys: [], isGroup: true,
    defaults: { name: 'Group', children: [], clip: 'none', clipR: 60, clipW: 120, clipH: 120 },
    props: [Hd('Group'), SG('clip', 'Clip', [['none', 'None'], ['circle', 'Circle'], ['rect', 'Rectangle']], { rebuild: true }),
      R('clipR', 'Radius', 2, 200, 0.5, { when: e => e.clip === 'circle' }), R('clipW', 'Width', 2, 400, 0.5, { when: e => e.clip === 'rect' }), R('clipH', 'Height', 2, 400, 0.5, { when: e => e.clip === 'rect' }),
      NOTE('Children move, rotate, scale, fade and animate with the group. Double-click a child on the watch to select it. Ctrl/Cmd + click selects deep.')],
    render() { return null; },   // handled by the renderer
  },
};
const PATH_CACHE = new Map();
const path2d = d => { let p = PATH_CACHE.get(d); if (!p) { p = new Path2D(d); PATH_CACHE.set(d, p); } return p; };
const BG_CACHE = new Map();
function drawBackground(ctx, e, env, clock) {
  ctx.save(); ctx.beginPath(); ctx.rect(-180, -180, W, H); ctx.clip();
  ctx.fillStyle = makePaint(ctx, e.fill, -180, -180, W, H); ctx.fillRect(-180, -180, W, H);
  const d = e.img && assetDrawable(e.img, clock * 1000 * (e.imgSpeed || 1));
  if (d) {
    const sc = (e.imgFit === 'cover' ? Math.max(W / d.w, H / d.h) : Math.min(W / d.w, H / d.h)) * e.imgScale;
    const w = d.w * sc, h = d.h * sc;
    ctx.save(); ctx.globalAlpha *= e.imgAlpha;
    const k = env.k || 1; if (e.imgBlur || e.imgBright !== 1 || e.imgSat !== 1) ctx.filter = `blur(${e.imgBlur * k}px) brightness(${e.imgBright}) saturate(${e.imgSat})`;
    ctx.drawImage(d.src, -w / 2 + e.imgX, -h / 2 + e.imgY, w, h); ctx.restore();
  }
  if (e.pattern && e.pattern !== 'none') drawPattern(ctx, e, clock);
  if (e.vignette > 0) { const g = ctx.createRadialGradient(0, 0, 180 * (1 - e.vignette * 0.7), 0, 0, 182); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${e.vignette})`); ctx.fillStyle = g; ctx.fillRect(-180, -180, W, H); }
  ctx.restore();
}
function textValue(e, env) {
  let v = (SRC[e.source] || SRC.text).f(env.t, env.data, e, env.scope);
  v = (e.prefix || '') + v + (e.suffix || '');
  if (e.case === 'upper') v = v.toUpperCase(); else if (e.case === 'lower') v = v.toLowerCase();
  else if (e.case === 'title') v = v.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  return v;
}

/* ---------- common props shown for every element ---------- */
const COMMON = { visible: true, locked: false, x: CX, y: CY, rot: 0, scale: 1, opacity: 1, blend: 'source-over', shadow: false, shColor: '#000000aa', shBlur: 8, shX: 0, shY: 3,
  blur: 0, hueShift: 0, showIf: '', fx: {}, anims: [] };
const BLENDS = [['source-over', 'Normal'], ['screen', 'Screen'], ['lighter', 'Add'], ['multiply', 'Multiply'], ['overlay', 'Overlay'], ['soft-light', 'Soft light'],
  ['color-dodge', 'Dodge'], ['difference', 'Difference'], ['destination-out', 'Erase below']];
function mk(type, o = {}) {
  const e = { id: newId(), type, ...deep(COMMON), ...deep(TYPES[type].defaults), ...o };
  if (type === 'group') e.children = o.children || [];
  return e;
}
function isDynamic(e) {
  if (e.type === 'group') return (e.anims || []).some(a => a.on) || Object.keys(e.fx || {}).length > 0 || !!e.showIf || e.children.some(isDynamic);
  const T = TYPES[e.type];
  return !!((T.dynamic && T.dynamic(e)) || (e.anims || []).some(a => a.on) || Object.keys(e.fx || {}).length || e.showIf);
}
