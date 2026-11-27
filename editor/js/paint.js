'use strict';
/* =========================================================================
   Paint = solid colour or gradient with any number of stops.
   { type: 'solid'|'linear'|'radial'|'conic'|'none', color, stops: [{p, c}], angle, cx, cy, r, repeat }
   cx / cy / r are fractions of the shape's box, so a gradient follows its shape.
   ========================================================================= */
function P(type, a, b, extra) {           // shorthand: P('linear', '#f00', '#00f', {angle: 45})
  if (type === 'solid') return { type, color: a };
  return { type, color: a, stops: [{ p: 0, c: a }, { p: 1, c: b }], angle: 90, cx: 0.5, cy: 0.5, r: 0.5, ...extra };
}
function normPaint(p) {
  if (p == null) return { type: 'none' };
  if (typeof p === 'string') return { type: 'solid', color: p };
  return p;
}
function paintFirstColor(p) { p = normPaint(p); return p.type === 'solid' ? p.color : p.stops?.[0]?.c || '#ffffff'; }
function paintCss(p) {     // for UI swatches
  p = normPaint(p);
  if (p.type === 'none') return 'transparent';
  if (p.type === 'solid') return p.color;
  const st = [...p.stops].sort((a, b) => a.p - b.p).map(s => `${s.c} ${(s.p * 100).toFixed(1)}%`).join(',');
  if (p.type === 'linear') return `linear-gradient(${p.angle + 90}deg,${st})`;
  if (p.type === 'radial') return `radial-gradient(circle at ${p.cx * 100}% ${p.cy * 100}%,${st})`;
  return `conic-gradient(from ${p.angle}deg at ${p.cx * 100}% ${p.cy * 100}%,${st})`;
}
/** Returns a fillStyle for a box {x,y,w,h} in the current coordinate space. */
function makePaint(ctx, p, x, y, w, h) {
  p = normPaint(p);
  if (p.type === 'none') return 'rgba(0,0,0,0)';
  if (p.type === 'solid') return p.color;
  const stops = [...p.stops].sort((a, b) => a.p - b.p);
  let g;
  const cx = x + p.cx * w, cy = y + p.cy * h;
  if (p.type === 'linear') {
    const a = p.angle * D2R, r = (Math.abs(w / 2 * Math.cos(a)) + Math.abs(h / 2 * Math.sin(a))) || 1;
    const mx = x + w / 2, my = y + h / 2;
    g = ctx.createLinearGradient(mx - Math.cos(a) * r, my - Math.sin(a) * r, mx + Math.cos(a) * r, my + Math.sin(a) * r);
  } else if (p.type === 'radial') {
    g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, (p.r ?? 0.5) * Math.max(w, h) * 2));
  } else {
    g = ctx.createConicGradient((p.angle - 90) * D2R, cx, cy);
  }
  for (const s of stops) g.addColorStop(clamp(s.p, 0, 1), s.c);
  return g;
}

/* ---------- background patterns ---------- */
const MATRIX_GLYPHS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜ0123456789Z:.=*+<>';
/** clock: seconds, used by animated patterns (code rain, scrolling stripes) */
function drawPattern(ctx, e, clock) {
  const s = e.patScale || 1, col = e.patColor, spd = e.patSpeed || 0;
  ctx.save(); ctx.beginPath(); ctx.rect(-180, -180, W, H); ctx.clip();
  ctx.globalAlpha *= e.patAlpha; ctx.fillStyle = col; ctx.strokeStyle = col;
  switch (e.pattern) {
    case 'stripes': { ctx.rotate((e.patAngle || 45) * D2R); const sp = 14 * s, off = (clock * spd * 20) % sp; for (let x = -300 + off; x < 300; x += sp) ctx.fillRect(x, -300, sp * 0.4, 600); break; }
    case 'dots': { const sp = 12 * s; for (let y = -180; y <= 180; y += sp) for (let x = -180; x <= 180; x += sp) { ctx.beginPath(); ctx.arc(x, y, 1.8 * s, 0, TAU); ctx.fill(); } break; }
    case 'grid': { const sp = 20 * s, off = (clock * spd * 10) % sp; ctx.lineWidth = 1; ctx.beginPath(); for (let v = -200 + off; v <= 200; v += sp) { ctx.moveTo(v, -180); ctx.lineTo(v, 180); ctx.moveTo(-180, v); ctx.lineTo(180, v); } ctx.stroke(); break; }
    case 'rays': { const n = Math.max(2, Math.round(36 / s) * 2); ctx.rotate(((e.patAngle || 0) + clock * spd * 10) * D2R); for (let i = 0; i < n; i += 2) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 270, a0, a1); ctx.closePath(); ctx.fill(); } break; }
    case 'circles': { ctx.lineWidth = 1.2 * s; const sp = 12 * s, off = (clock * spd * 10) % sp; for (let r = 4 + off; r < 260; r += sp) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); } break; }
    case 'carbon': { const c = 8 * s; for (let y = -184, j = 0; y < 184; y += c, j++) for (let x = -184, i = 0; x < 184; x += c, i++) { if ((i + j) % 2) ctx.fillRect(x, y, c, c / 2); else ctx.fillRect(x, y + c / 2, c, c / 2); } break; }
    case 'hex': { const r = 14 * s, hgt = Math.sqrt(3) * r; ctx.lineWidth = 1; ctx.beginPath();
      for (let col2 = -1, x = -190; x < 200; x += r * 1.5, col2++) for (let y = -190 + (col2 % 2 ? hgt / 2 : 0); y < 200; y += hgt)
        for (let k = 0; k <= 6; k++) { const a = k * Math.PI / 3, px = x + r * Math.cos(a), py = y + r * Math.sin(a); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.stroke(); break; }
    case 'matrix': {   // animated code rain: each column falls at its own speed, glyphs flicker
      const rnd = mulberry32(e.seed | 0), cw = 12 * s, rowH = cw * 1.05;
      ctx.font = `${11 * s}px "Share Tech Mono", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const base = ctx.globalAlpha, sp = spd || 0;
      for (let x = -180 + cw / 2; x < 180; x += cw) for (let k = 0; k < 2; k++) {
        const len = 6 + (rnd() * 18 | 0), colSpeed = (0.5 + rnd()) * sp * 60, span = H + len * rowH + 40;
        const head = -200 + ((rnd() * span + clock * colSpeed) % span);
        const seed = rnd() * 1000 | 0;
        for (let r = 0; r < len; r++) {
          const y = head - r * rowH; if (y < -190 || y > 190) continue;
          const flick = sp ? Math.floor(clock * 8 + r * 3 + seed) : 0;
          ctx.globalAlpha = base * (r === 0 ? 1 : (1 - r / len) * 0.85);
          ctx.fillStyle = r === 0 ? '#e8ffe8' : col;
          ctx.fillText(MATRIX_GLYPHS[(seed + r * 7 + flick * 13) % MATRIX_GLYPHS.length], x, y);
        }
      }
      break;
    }
    case 'noise': { const rnd = mulberry32((e.seed | 0) + (spd ? Math.floor(clock * 12) : 0)); for (let i = 0; i < 2200 * s; i++) ctx.fillRect(-180 + rnd() * 360, -180 + rnd() * 360, 1.2, 1.2); break; }
    case 'waves': { ctx.lineWidth = 1.4 * s; for (let y = -200; y < 200; y += 14 * s) { ctx.beginPath(); for (let x = -180; x <= 180; x += 6) { const yy = y + Math.sin(x / 26 / s + clock * spd * 2 + y / 40) * 5 * s; x === -180 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); } ctx.stroke(); } break; }
  }
  ctx.restore();
}
const PATTERNS = [['none', 'None'], ['matrix', 'Code rain'], ['stripes', 'Stripes'], ['dots', 'Dots'], ['grid', 'Grid'], ['rays', 'Sunburst'],
  ['circles', 'Rings'], ['waves', 'Waves'], ['carbon', 'Carbon'], ['hex', 'Hex'], ['noise', 'Grain']];

/* ---------- watch icons (24×24, filled, even-odd) ---------- */
const ICONS = {
  heart: 'M12 21C12 21 2.5 15 2.5 8.8 2.5 5.9 4.8 3.6 7.6 3.6c1.9 0 3.5 1 4.4 2.5.9-1.5 2.5-2.5 4.4-2.5 2.8 0 5.1 2.3 5.1 5.2C21.5 15 12 21 12 21z',
  pulse: 'M2 11h4.2l2-5 4 12 3-8 1.6 3H22v2h-6.4l-.6-1.2-3 8-4-12-.9 2.2H2z',
  steps: 'M8 2.5c-2 0-3.2 2.3-3.2 5.2 0 2.2.8 3.6 1.2 5.3h4c.4-1.7 1.2-3.2 1.2-5.3C11.2 4.8 10 2.5 8 2.5zM6.1 14.3h3.9v1.9c0 1.1-.9 2-2 2s-1.9-.9-1.9-2zM16 6.5c-2 0-3.2 2.3-3.2 5.2 0 2.2.8 3.6 1.2 5.3h4c.4-1.7 1.2-3.2 1.2-5.3 0-2.9-1.2-5.2-3.2-5.2zM14.1 18.3h3.9v1.4c0 1.1-.9 2-2 2s-1.9-.9-1.9-2z',
  run: 'M13.5 5.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9.8 8.4 7 9.8V13h2v-2l1.6-.7L9 18l-4.2-.8-.4 2 6.2 1.2 1.3-5.4 2.1 2V22h2v-6.2l-2.1-2 .6-3c1.2 1.4 3 2.2 4.8 2.2v-2c-1.6 0-2.9-.8-3.6-2l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5 0-.8.2z',
  flame: 'M12 2c.6 3.6 4.8 5.6 4.8 10.6A4.8 4.8 0 0 1 12 22a6.2 6.2 0 0 1-6.2-6.2c0-3.3 1.9-5.2 3.1-6.6.2 1.6.9 3 2.3 3.6C10.6 9.4 11 5.6 12 2z',
  drop: 'M12 2.5S5 10.2 5 14.8a7 7 0 0 0 14 0C19 10.2 12 2.5 12 2.5z',
  bolt: 'M13.5 2 4 14h6.6L9.5 22 20 9.6h-6.7z',
  battery: 'M3.5 7h14a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 2 15.5v-7A1.5 1.5 0 0 1 3.5 7zm16.5 3h1.6v4H20z',
  moon: 'M20 14.6A8.6 8.6 0 0 1 9.4 4a8.6 8.6 0 1 0 10.6 10.6z',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 1h2v3h-2zM11 20h2v3h-2zM1 11h3v2H1zM20 11h3v2h-3zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4zM16.3 17.7l1.4-1.4 2.1 2.1-1.4 1.4zM4.2 18.4l2.1-2.1 1.4 1.4-2.1 2.1zM16.3 6.3l2.1-2.1 1.4 1.4-2.1 2.1z',
  cloud: 'M7 19a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 18.8 10 4.5 4.5 0 0 1 18 19z',
  rain: 'M7 15a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 18.8 6 4.5 4.5 0 0 1 18 15zM8 17h1.6l-1.2 4H6.8zM12 17h1.6l-1.2 4h-1.6zM16 17h1.6l-1.2 4h-1.6z',
  snow: 'M11 2h2v20h-2zM2 11h20v2H2zM4.9 6.3l1.4-1.4 12.8 12.8-1.4 1.4zM4.9 17.7 17.7 4.9l1.4 1.4L6.3 19.1z',
  thermo: 'M10 4a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0zm1 3v7.2a2.2 2.2 0 1 0 2 0V7z',
  pin: 'M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z',
  bell: 'M12 22a2.5 2.5 0 0 0 2.5-2.5h-5A2.5 2.5 0 0 0 12 22zm7-6v-5a7 7 0 0 0-5.5-6.8V3a1.5 1.5 0 0 0-3 0v1.2A7 7 0 0 0 5 11v5l-2 2v1h18v-1z',
  phone: 'M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.1.37 2.3.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z',
  message: 'M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  music: 'M9 18.5V5l11-2.5v13a3 3 0 1 1-2-2.8V7.1l-7 1.6v9.8a3 3 0 1 1-2-2.8z',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM11 6h2v5.6l3.6 2.1-1 1.7L11 12.7z',
  alarm: 'M12 4a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 2a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm-1 2h2v4.6l3 1.8-1 1.7-4-2.4zM2.3 6.3 6.3 2.3l1.4 1.4-4 4zM16.3 3.7l1.4-1.4 4 4-1.4 1.4z',
  calendar: 'M5 4h2V2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm0 5v10h14V9z',
  star: 'M12 2l3 6.6 7.2.7-5.4 4.8 1.6 7.1L12 17.6l-6.4 3.6 1.6-7.1-5.4-4.8L9 8.6z',
  bluetooth: 'M11 2h1.4l5.3 5.3L13.4 12l4.3 4.7L12.4 22H11v-7.6l-3.8 3.8-1.4-1.4L10.4 12 5.8 7.2l1.4-1.4L11 9.6zm2 2.8v4.8l2.4-2.4zm0 9.6v4.8l2.4-2.4z',
  wifi: 'M12 18a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM5.6 13.4a9 9 0 0 1 12.8 0L17 14.8a7 7 0 0 0-10 0zM2.1 9.9a14 14 0 0 1 19.8 0l-1.4 1.4a12 12 0 0 0-17 0z',
  lungs: 'M11 3h2v8l3-2c3 1 5 4 5 8v3a2 2 0 0 1-2 2c-3 0-5-1-6-4v-5l-1-1-1 1v5c-1 3-3 4-6 4a2 2 0 0 1-2-2v-3c0-4 2-7 5-8l3 2z',
  sleep: 'M14 3h7v2l-4.5 5H21v2h-7v-2l4.5-5H14zM4 12h5v1.5l-3 3.5h3v1.5H4V17l3-3.5H4z',
  leaf: 'M20 3S9 3 6 8c-2.6 4.3-.3 8.6.6 9.7C8 13 12 10 15 9c-3 2-6.4 5-7.7 10.4C9 21 13.5 22 17 18c4-4.4 3-15 3-15z',
  rocket: 'M12 2c4 3 5 8 4 12l2 3-3 2-1.5-2h-3L9 19l-3-2 2-3c-1-4 0-9 4-12zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM10 20h4l-2 3z',
  crown: 'M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5zm2 14h14v2H5z',
};
