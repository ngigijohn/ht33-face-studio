'use strict';
/* =========================================================================
   Presets (multi-element building blocks) and full-face templates
   ========================================================================= */
const H_ = (o) => mk('hand', o);
function clockHands(o = {}) {
  const c = { hour: '#ffffff', min: '#ffffff', sec: '#ff3b30', style: 'sword', ...o };
  return mk('group', { name: 'Clock hands', x: CX, y: CY, children: [
    H_({ name: 'Hour hand', x: 0, y: 0, source: 'hour12', style: c.style, len: c.hl ?? 82, w: c.hw ?? 12, tail: 14, fill: P('solid', c.hour), lume: c.lume || '#ffffff00', shadow: true, shBlur: 5, shY: 3 }),
    H_({ name: 'Minute hand', x: 0, y: 0, source: 'minute', style: c.style, len: c.ml ?? 128, w: c.mw ?? 10, tail: 16, fill: P('solid', c.min), lume: c.lume || '#ffffff00', shadow: true, shBlur: 5, shY: 3, capR: c.capR ?? 8, cap: P('solid', c.cap || c.min) }),
    H_({ name: 'Second hand', x: 0, y: 0, source: 'second', style: 'needle', len: c.sl ?? 145, w: c.sw ?? 2.5, tail: 32, weight: 5, fill: P('solid', c.sec), motion: c.secMotion || 'tick', tickEase: 'spring', tickMs: 260,
      capR: 3.5, cap: P('solid', c.sec), shadow: true, shBlur: 4, shY: 2 }),
  ] });
}
function subDial(o = {}) {
  const c = { x: 110, y: CY, r: 38, source: 'battery', label: 'BAT', accent: '#ff9f0a', face: '#00000099', rim: '#ffffff44', start: -135, sweep: 270, value: '$bat$%', ...o };
  return mk('group', { name: 'Sub-dial · ' + c.label, x: c.x, y: c.y, children: [
    mk('shape', { name: 'Dial face', x: 0, y: 0, kind: 'ellipse', w: c.r * 2, h: c.r * 2, fill: P('solid', c.face), strokeW: 1.5, stroke: P('solid', c.rim) }),
    mk('ticks', { name: 'Dial ticks', x: 0, y: 0, r: c.r - 3, start: c.start, sweep: c.sweep, count: c.ticks ?? 11, majorEvery: 5, minLen: 3, minW: 1, minColor: '#ffffff66', majStyle: 'line', majLen: 6, majW: 1.5, majColor: '#ffffffcc' }),
    mk('text', { name: 'Label', x: 0, y: -c.r * 0.38, source: 'text', text: c.label, font: 'Rajdhani', size: 10, weight: '700', ls: 1, fill: P('solid', '#ffffffaa') }),
    mk('text', { name: 'Value', x: 0, y: c.r * 0.45, source: 'text', text: c.value, font: 'Rajdhani', size: 12, weight: '700' }),
    H_({ name: 'Gauge hand', x: 0, y: 0, source: c.source, start: c.start, sweep: c.sweep, style: 'needle', len: c.r - 6, w: 2.2, tail: 6, fill: P('solid', c.accent), capR: 3, cap: P('solid', c.accent) }),
  ] });
}
function gaugeHand(o = {}) {
  const r = o.r ?? 60;
  return mk('group', { name: 'Gauge', x: o.x ?? CX, y: o.y ?? 250, children: [
    mk('ticks', { name: 'Scale', x: 0, y: 0, r, start: -120, sweep: 240, count: 25, majorEvery: 6, minLen: r * 0.07, minW: 1.2, majStyle: 'round', majLen: r * 0.15, majW: 3, numerals: 'custom', numList: '0,25,50,75,100', numSize: Math.max(8, r * 0.17), numR: r * 0.72, numFont: 'Rajdhani' }),
    H_({ name: 'Pointer', x: 0, y: 0, source: o.source || 'battery', start: -120, sweep: 240, steps: o.steps || 0, style: 'arrow', len: r * 0.86, w: 5, tail: 8, fill: o.fill || P('linear', '#ffd60a', '#ff3b30', { angle: 90 }), capR: 6, cap: P('solid', '#ffffff') }),
  ] });
}
function retroSeconds(o = {}) {
  return mk('group', { name: 'Retrograde seconds', x: CX, y: CY, children: [
    mk('ticks', { name: 'Seconds scale', x: 0, y: 0, r: 150, start: -90, sweep: 180, count: 31, majorEvery: 5, minLen: 6, minW: 1.4, majLen: 12, majW: 2.5, majStyle: 'round', numerals: 'custom', numList: '0,10,20,30,40,50,60', numSize: 12, numR: 128, numFont: 'Rajdhani', numColor: '#ffffffbb' }),
    H_({ name: 'Retrograde hand', x: 0, y: 0, source: 'second', start: -90, sweep: 180, motion: 'tick', tickEase: 'spring', tickMs: 240, flyback: 700, flyEase: 'elastic', style: 'needle', len: 146, w: 2.2, tail: 18, weight: 0, fill: P('solid', o.color || '#ff3b30'), capR: 4, cap: P('solid', o.color || '#ff3b30') }),
  ] });
}
function activityRings() {
  return mk('group', { name: 'Activity rings', x: CX, y: CY, children: [
    mk('ring', { name: 'Move', x: 0, y: 0, source: 'kcal', r: 60, thick: 12, start: 0, sweep: 360, track: '#ff2d5533', fill: P('linear', '#ff2d55', '#ff8a5c') }),
    mk('ring', { name: 'Exercise', x: 0, y: 0, source: 'steps', r: 46, thick: 12, start: 0, sweep: 360, track: '#a6ff0033', fill: P('linear', '#a6ff00', '#e0ff6a') }),
    mk('ring', { name: 'Stand', x: 0, y: 0, source: 'battery', r: 32, thick: 12, start: 0, sweep: 360, track: '#00e5ff33', fill: P('linear', '#00c2ff', '#6af2ff') }),
  ] });
}
function dataRow(o = {}) {
  const c = { icon: 'heart', source: 'heart', color: '#ff375f', x: 120, y: 250, ...o };
  return mk('group', { name: 'Data · ' + c.source, x: c.x, y: c.y, children: [
    mk('icon', { name: 'Icon', x: 0, y: 0, icon: c.icon, size: 20, fill: P('solid', c.color) }),
    mk('text', { name: 'Value', x: 14, y: 0, source: c.source, align: 'left', font: c.font || 'Rajdhani', size: 24, weight: '700' }),
  ] });
}

const PRESETS = [
  ['Clock hands', 'hand', () => clockHands()], ['Sub-dial', 'clock', () => subDial()], ['Gauge', 'target', () => gaugeHand()],
  ['Retrograde', 'rotate', () => retroSeconds()], ['Activity rings', 'ring', () => activityRings()], ['Data row', 'data', () => dataRow()],
];

const TEMPLATES = [
  { name: 'Deep Blue', note: 'Big stacked digits', build: () => [
    mk('background', { fill: P('radial', '#1f8ff0', '#020c1f', { cy: 0.32, r: 0.62 }), vignette: 0.35 }),
    mk('text', { name: 'Time', source: 'time_hm', stacked: true, font: 'Inter', weight: '800', size: 112, lineH: 0.93, y: 168, shadow: true, shY: 4, shBlur: 14, shColor: '#00000066' }),
    mk('text', { name: 'Weekday', source: 'wd_s', case: 'lower', size: 22, weight: '500', y: 304, fill: P('solid', '#ffffffcc'), ls: 1 }),
  ] },
  { name: 'Classic', note: 'White analog dial', build: () => [
    mk('background', { fill: P('radial', '#ffffff', '#d6dae0', { r: 0.6 }), vignette: 0 }),
    mk('ticks', { r: 176, minColor: '#222222', minW: 1.5, majColor: '#111111', majW: 4, majLen: 15, numerals: 'arabic', numFont: 'Montserrat', numWeight: '600', numSize: 30, numColor: '#111111', numR: 134 }),
    mk('text', { name: 'Brand', source: 'text', text: 'HT33', font: 'Montserrat', size: 14, weight: '600', ls: 4, y: 110, fill: P('solid', '#333333') }),
    mk('shape', { name: 'Date window', kind: 'rect', x: 256, w: 74, h: 26, cr: 4, fill: P('solid', '#ffffff'), strokeW: 1.5, stroke: P('solid', '#111111') }),
    mk('text', { name: 'Date', source: 'wd_date', font: 'Roboto Mono', size: 15, weight: '700', x: 256, fill: P('solid', '#111111') }),
    clockHands({ hour: '#111111', min: '#111111', sec: '#e53935', hl: 90, ml: 140, sl: 150, cap: '#111111' }),
  ] },
  { name: 'Sport Pulse', note: 'Digital with activity arcs', build: () => [
    mk('background', { fill: P('radial', '#18202c', '#000000', { r: 0.5 }), vignette: 0.2 }),
    mk('ring', { name: 'Steps arc', source: 'steps', r: 166, thick: 10, start: 205, sweep: 130, fill: P('linear', '#ff9f0a', '#ffd60a') }),
    mk('ring', { name: 'Battery arc', source: 'battery', r: 166, thick: 10, start: 25, sweep: 130, fill: P('linear', '#30d158', '#00e5ff') }),
    mk('text', { name: 'Date', source: 'wd_date', size: 18, weight: '600', y: 104, fill: P('solid', '#ff9f0a'), ls: 2 }),
    mk('text', { name: 'Time', source: 'time_hm', font: 'Oswald', weight: '700', size: 100, y: 172, ls: 1 }),
    dataRow({ icon: 'steps', source: 'steps', color: '#ff9f0a', x: 104, y: 250 }),
    dataRow({ icon: 'heart', source: 'heart', color: '#ff375f', x: 206, y: 250 }),
    mk('battery', { x: 162, y: 298, w: 30, h: 14 }),
    mk('text', { name: 'Battery %', source: 'battery', suffix: '%', size: 14, weight: '600', align: 'left', x: 182, y: 298, fill: P('solid', '#ffffffcc') }),
  ] },
  { name: 'Chrono Gold', note: 'Three sub-dials', build: () => [
    mk('background', { fill: P('radial', '#14284a', '#050a14', { r: 0.55 }), pattern: 'rays', patAlpha: 0.05, patScale: 0.7, vignette: 0.4 }),
    mk('ticks', { r: 175, minLen: 6, minW: 1.2, minColor: '#c9a96e99', majLen: 18, majW: 4, majColor: '#e5c07b' }),
    mk('text', { name: '12', source: 'text', text: 'XII', font: 'Cinzel', weight: '700', size: 28, y: 50, fill: P('linear', '#fff1c9', '#b8893f', { angle: 90 }) }),
    mk('text', { name: 'Label', source: 'text', text: 'CHRONOGRAPH', size: 9, weight: '600', ls: 3, y: 104, fill: P('solid', '#e5c07b99') }),
    subDial({ x: 108, label: 'SEC', source: 'second', start: 0, sweep: 360, accent: '#e5c07b', rim: '#e5c07b66', face: '#0a1426cc', value: '$ss$', ticks: 12 }),
    subDial({ x: 252, label: 'BAT', source: 'battery', accent: '#e5c07b', rim: '#e5c07b66', face: '#0a1426cc' }),
    subDial({ x: CX, y: 252, label: 'STEP', source: 'steps', accent: '#e5c07b', rim: '#e5c07b66', face: '#0a1426cc', value: '$steps$' }),
    clockHands({ style: 'baton', hour: '#e5c07b', min: '#e5c07b', sec: '#e5c07b', lume: '#fff6dd', hw: 9, mw: 7, sw: 1.8, sl: 152, cap: '#e5c07b' }),
  ] },
  { name: 'Neon Segment', note: 'LCD digits with glow', build: () => [
    mk('background', { fill: P('solid', '#030805'), pattern: 'grid', patColor: '#39ff14', patAlpha: 0.05, vignette: 0.5 }),
    mk('ring', { name: 'Seconds ring', source: 'seconds', r: 170, thick: 6, start: 0, sweep: 360, segments: 60, gap: 1.6, round: false, fill: P('solid', '#39ff14'), track: '#39ff1418' }),
    mk('week', { y: 108, font: 'Share Tech Mono', color: '#39ff1466', hlColor: '#39ff14', activeColor: '#000000', size: 13, spacing: 30 }),
    mk('text', { name: 'Time', source: 'time_hm', font: SEG_FONT, size: 86, ls: 8, y: 174, fill: P('solid', '#39ff14'), ghost: 0.08, glow: 16, glowColor: '#39ff14', blink: true }),
    mk('icon', { name: 'Heart icon', icon: 'pulse', x: 118, y: 248, size: 22, fill: P('solid', '#39ff14') }),
    mk('text', { name: 'Heart rate', source: 'heart', font: SEG_FONT, size: 22, align: 'left', x: 134, y: 248, fill: P('solid', '#39ff14'), ghost: 0.06 }),
    mk('icon', { name: 'Steps icon', icon: 'steps', x: 200, y: 248, size: 20, fill: P('solid', '#39ff14') }),
    mk('text', { name: 'Steps', source: 'steps', font: SEG_FONT, size: 22, align: 'left', x: 214, y: 248, fill: P('solid', '#39ff14'), ghost: 0.06 }),
    mk('text', { name: 'Date', source: 'date_md', font: SEG_FONT, size: 18, y: 290, fill: P('solid', '#39ff14aa'), ghost: 0.05 }),
  ] },
  { name: 'Code Rain', note: 'Live falling glyphs', build: () => [
    mk('background', { fill: P('solid', '#000000'), pattern: 'matrix', patColor: '#00ff41', patAlpha: 0.8, patSpeed: 1, seed: 7, vignette: 0.6 }),
    mk('shape', { name: 'Band', kind: 'rect', w: 360, h: 120, cr: 0, fill: P('linear', '#000000aa', '#000000dd', { angle: 90 }), y: 175 }),
    mk('text', { name: 'Status', source: 'text', text: '> SYSTEM ONLINE_', font: 'Share Tech Mono', size: 13, weight: '400', ls: 2, y: 112, fill: P('solid', '#00ff41cc'), anims: [{ ...newAnim('blink'), dur: 1100, amt: 0.6 }] }),
    mk('text', { name: 'Time', source: 'time_hm', font: 'Share Tech Mono', weight: '400', size: 80, y: 168, fill: P('solid', '#c8ffc0'), glow: 18, glowColor: '#00ff41' }),
    mk('text', { name: 'Date', source: 'wd_date', font: 'Share Tech Mono', weight: '400', size: 18, ls: 4, y: 222, fill: P('solid', '#00ff41') }),
    mk('bar', { name: 'Battery bar', source: 'battery', y: 262, w: 110, h: 8, radius: 1, segments: 10, gap: 3, fill: P('solid', '#00ff41'), track: '#00ff4122' }),
  ] },
  { name: 'Pastel Bloom', note: 'Soft gradient, two-tone digits', build: () => [
    mk('background', { fill: { type: 'linear', color: '#ffd1dc', angle: 120, cx: .5, cy: .5, r: .5, stops: [{ p: 0, c: '#ffd1dc' }, { p: 0.55, c: '#e7c6ef' }, { p: 1, c: '#c3b1e1' }] }, pattern: 'dots', patColor: '#ffffff', patAlpha: 0.18, patScale: 1.2, vignette: 0 }),
    mk('icon', { name: 'Heart', icon: 'heart', y: 56, size: 22, fill: P('solid', '#ff5c8a'), anims: [{ ...newAnim('pulse'), dur: 900, amt: 0.18 }] }),
    mk('text', { name: 'Time', source: 'time_hm', stacked: true, font: 'Poppins', weight: '800', size: 104, lineH: 0.9, y: 178, twoTone: true, color3: '#ff5c8a', shadow: true, shY: 4, shBlur: 12, shColor: '#00000026' }),
    mk('text', { name: 'Date', source: 'wd_date', font: 'Poppins', weight: '600', size: 18, y: 304, ls: 2 }),
  ] },
  { name: 'Tactical', note: 'HUD with segmented gauges', build: () => [
    mk('background', { fill: P('radial', '#1f2719', '#080a06', { r: 0.55 }), pattern: 'hex', patColor: '#a3ff12', patAlpha: 0.05, vignette: 0.4 }),
    mk('ring', { name: 'Battery gauge', source: 'battery', r: 166, thick: 9, start: 220, sweep: 100, segments: 10, gap: 2, round: false, fill: P('solid', '#ff7a00'), track: '#ff7a0022' }),
    mk('ring', { name: 'Steps gauge', source: 'steps', r: 166, thick: 9, start: 40, sweep: 100, segments: 10, gap: 2, round: false, fill: P('solid', '#a3ff12'), track: '#a3ff1222' }),
    mk('text', { name: 'Date', source: 'wd_date', font: 'Rajdhani', weight: '700', size: 22, ls: 3, y: 106, fill: P('solid', '#a3ff12') }),
    mk('text', { name: 'Time', source: 'time_hm', font: 'Rajdhani', weight: '700', size: 84, ls: 1, x: 166, y: 170, fill: P('solid', '#f2f2f2') }),
    mk('text', { name: 'Seconds', source: 'seconds', font: 'Rajdhani', weight: '700', size: 24, align: 'left', x: 276, y: 192, fill: P('solid', '#ff7a00') }),
    mk('icon', { name: 'kcal icon', icon: 'flame', x: 112, y: 236, size: 18, fill: P('solid', '#ff7a00') }),
    mk('text', { name: 'Calories', source: 'kcal', font: 'Rajdhani', weight: '700', size: 18, x: 112, y: 262 }),
    mk('icon', { name: 'Heart icon', icon: 'heart', x: 180, y: 236, size: 18, fill: P('solid', '#ff3b30') }),
    mk('text', { name: 'Heart rate', source: 'heart', font: 'Rajdhani', weight: '700', size: 18, x: 180, y: 262 }),
    mk('icon', { name: 'Steps icon', icon: 'steps', x: 248, y: 236, size: 18, fill: P('solid', '#a3ff12') }),
    mk('text', { name: 'Steps', source: 'steps', font: 'Rajdhani', weight: '700', size: 18, x: 248, y: 262 }),
    mk('text', { name: 'Label', source: 'text', text: 'TACTICAL', size: 9, weight: '600', ls: 4, y: 302, fill: P('solid', '#ffffff55') }),
  ] },
  { name: 'Minimal', note: 'Dots, batons, one accent', build: () => [
    mk('background', { fill: P('solid', '#0b0b0c'), vignette: 0 }),
    mk('ticks', { r: 168, count: 12, majorEvery: 1, majStyle: 'dot', majW: 7, majLen: 7, majColor: '#f5f5f5', minStyle: 'none' }),
    mk('text', { name: 'Date', source: 'wd_date', size: 14, weight: '500', ls: 3, y: 250, fill: P('solid', '#ffffff88') }),
    clockHands({ style: 'baton', hw: 7, hl: 88, mw: 5, ml: 142, sec: '#ff7a00', sw: 1.6, sl: 152, cap: '#f5f5f5', capR: 5, secMotion: 'smooth' }),
  ] },
  { name: 'Velocity', note: 'Bold italic sport', build: () => [
    mk('background', { fill: P('linear', '#0f2027', '#2c5364', { angle: 135 }), pattern: 'stripes', patAlpha: 0.05, patScale: 1.4, patSpeed: 0.4, vignette: 0.3 }),
    mk('text', { name: 'Steps', source: 'steps', suffix: ' STEPS', font: 'Exo 2', italic: true, weight: '800', size: 15, ls: 1, y: 60, fill: P('solid', '#ffffffaa') }),
    mk('text', { name: 'Time', source: 'time_hm', stacked: true, font: 'Exo 2', italic: true, weight: '800', size: 112, lineH: 0.86, x: 174, y: 172, twoTone: true, color3: '#ffd60a' }),
    mk('text', { name: 'Date', source: 'wd_date', font: 'Exo 2', italic: true, weight: '800', size: 20, ls: 2, y: 300, fill: P('solid', '#ffd60a') }),
  ] },
  { name: 'Retrograde', note: 'Fly-back seconds, curved date', build: () => [
    mk('background', { fill: P('radial', '#2a2f3a', '#0b0d12', { r: 0.6 }), pattern: 'circles', patAlpha: 0.04, vignette: 0.3 }),
    retroSeconds({ color: '#ff5b3a' }),
    mk('text', { name: 'Curved date', source: 'text', text: "$upper(weekday)$ · $dd$ $mon$", layout: 'arc', arcR: 160, arcAngle: 180, arcDir: 'ccw', font: 'Montserrat', size: 13, weight: '600', ls: 3, fill: P('solid', '#ffffffaa') }),
    mk('text', { name: 'Time', source: 'time_hm', font: 'Montserrat', weight: '300', size: 64, y: 228, fill: P('linear', '#ffffff', '#9aa3ae', { angle: 90 }) }),
    mk('text', { name: 'Millis', source: 'text', text: '$pad(floor(ms/10),2)$', font: 'JetBrains Mono', size: 14, weight: '400', y: 268, fill: P('solid', '#ff5b3a') }),
  ] },
  { name: 'Pilot Gauges', note: 'Data hands pointing at values', build: () => [
    mk('background', { fill: P('radial', '#232a1f', '#090b07', { r: 0.6 }), pattern: 'carbon', patAlpha: 0.06, vignette: 0.45 }),
    mk('ticks', { r: 176, count: 60, majorEvery: 5, minColor: '#ffffff55', majColor: '#f4e7c5', majStyle: 'triangle', majW: 10, majLen: 16, numerals: 'custom', numList: '12,1,2,3,4,5,,7,8,9,10,11', numFont: 'Oswald', numWeight: '500', numSize: 24, numColor: '#f4e7c5', numR: 140 }),
    gaugeHand({ source: 'battery', y: 266, r: 50, steps: 0, fill: P('linear', '#c8ffb0', '#6fe36a', { angle: 90 }) }),
    subDial({ x: CX, y: 108, r: 34, label: 'STEPS', source: 'steps', start: -120, sweep: 240, accent: '#a3ff12', value: '$round(steps/1000,1)$k' }),
    clockHands({ style: 'spade', hour: '#f4e7c5', min: '#f4e7c5', sec: '#ff9f0a', lume: '#c8ffb0', hw: 12, mw: 10, cap: '#f4e7c5' }),
  ] },
];
