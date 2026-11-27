'use strict';
/* =========================================================================
   Time, simulated sensor data and the data sources elements bind to
   ========================================================================= */
const DEFAULT_SIM = { steps: 10349, stepGoal: 12000, heart: 104, kcal: 103.4, kcalGoal: 300, dist: 6.8, distGoal: 10,
  battery: 76, temp: 24, spo2: 98, weather: 'Sunny' };
const WEATHER = ['Sunny', 'Cloudy', 'Rain', 'Snow', 'Windy', 'Fog', 'Storm'];

/** Builds the variable scope that formulas and sources read from. */
function buildScope(t, d, globals, clock) {
  const h = t.getHours(), m = t.getMinutes(), s = t.getSeconds(), ms = t.getMilliseconds();
  const start = new Date(t.getFullYear(), 0, 0);
  const g = {}; for (const v of globals || []) g[v.name] = v.type === 'number' ? +v.value : v.type === 'bool' ? !!v.value : v.value;
  return {
    __t: t, __g: g, __clock: clock,
    hh: pad2(h), h, h12: h % 12 || 12, mm: pad2(m), m, ss: pad2(s), s, ms,
    secf: s + ms / 1000, minf: m + (s + ms / 1000) / 60, hourf: h + m / 60 + s / 3600,
    ampm: h < 12 ? 'AM' : 'PM', dd: pad2(t.getDate()), d: t.getDate(), mo: t.getMonth() + 1, mon: MONTH_SHORT[t.getMonth()], month: MONTH_LONG[t.getMonth()],
    yyyy: t.getFullYear(), wd: WEEK_SHORT[t.getDay()], weekday: WEEK_LONG[t.getDay()], wdn: t.getDay(), doy: Math.floor((t - start) / 86400000),
    steps: d.steps, stepgoal: d.stepGoal, heart: d.heart, kcal: d.kcal, kcalgoal: d.kcalGoal, dist: d.dist, distgoal: d.distGoal,
    bat: d.battery, temp: d.temp, spo2: d.spo2, weather: d.weather, t: Math.floor(t.getTime() / 1000), anim: clock,
  };
}

/* ---------- text sources ---------- */
function hourStr(t, e) { let h = t.getHours(); if (e.h12) h = h % 12 || 12; return e.lz === false ? String(h) : pad2(h); }
const SRC = {
  time_hm:  { l: 'Time  HH:MM', g: 'Time', f: (t, d, e) => hourStr(t, e) + (e.stacked ? '\n' : ':') + pad2(t.getMinutes()) },
  time_hms: { l: 'Time  HH:MM:SS', g: 'Time', f: (t, d, e) => hourStr(t, e) + ':' + pad2(t.getMinutes()) + ':' + pad2(t.getSeconds()) },
  time_ms:  { l: 'Time  HH:MM:SS.mmm', g: 'Time', f: (t, d, e) => hourStr(t, e) + ':' + pad2(t.getMinutes()) + ':' + pad2(t.getSeconds()) + '.' + pad3(t.getMilliseconds()) },
  hours:    { l: 'Hours', g: 'Time', f: (t, d, e) => hourStr(t, e) },
  minutes:  { l: 'Minutes', g: 'Time', f: t => pad2(t.getMinutes()) },
  seconds:  { l: 'Seconds', g: 'Time', f: t => pad2(t.getSeconds()) },
  millis:   { l: 'Milliseconds  000', g: 'Time', f: t => pad3(t.getMilliseconds()) },
  centis:   { l: 'Hundredths  00', g: 'Time', f: t => pad2(Math.floor(t.getMilliseconds() / 10)) },
  ampm:     { l: 'AM / PM', g: 'Time', f: t => t.getHours() < 12 ? 'AM' : 'PM' },
  date_md:  { l: 'Date  MM-DD', g: 'Date', f: (t, d, e) => pad2(t.getMonth() + 1) + (e.sep ?? '-') + pad2(t.getDate()) },
  date_dm:  { l: 'Date  DD-MM', g: 'Date', f: (t, d, e) => pad2(t.getDate()) + (e.sep ?? '-') + pad2(t.getMonth() + 1) },
  date_ymd: { l: 'Date  YYYY-MM-DD', g: 'Date', f: (t, d, e) => t.getFullYear() + (e.sep ?? '-') + pad2(t.getMonth() + 1) + (e.sep ?? '-') + pad2(t.getDate()) },
  day:      { l: 'Day of month', g: 'Date', f: t => pad2(t.getDate()) },
  month_num:{ l: 'Month  04', g: 'Date', f: t => pad2(t.getMonth() + 1) },
  wd_s:     { l: 'Weekday  WED', g: 'Date', f: t => WEEK_SHORT[t.getDay()] },
  wd_l:     { l: 'Weekday  Wednesday', g: 'Date', f: t => WEEK_LONG[t.getDay()] },
  wd_date:  { l: 'WED 06', g: 'Date', f: t => WEEK_SHORT[t.getDay()] + ' ' + pad2(t.getDate()) },
  month_s:  { l: 'Month  APR', g: 'Date', f: t => MONTH_SHORT[t.getMonth()] },
  month_l:  { l: 'Month  April', g: 'Date', f: t => MONTH_LONG[t.getMonth()] },
  year:     { l: 'Year', g: 'Date', f: t => String(t.getFullYear()) },
  steps:    { l: 'Steps', g: 'Health', f: (t, d) => String(Math.round(d.steps)) },
  heart:    { l: 'Heart rate', g: 'Health', f: (t, d) => String(Math.round(d.heart)) },
  kcal:     { l: 'Calories', g: 'Health', f: (t, d) => (+d.kcal).toFixed(1) },
  dist:     { l: 'Distance', g: 'Health', f: (t, d) => (+d.dist).toFixed(1) },
  spo2:     { l: 'Blood oxygen', g: 'Health', f: (t, d) => String(Math.round(d.spo2)) },
  battery:  { l: 'Battery %', g: 'Status', f: (t, d) => String(Math.round(d.battery)) },
  temp:     { l: 'Temperature', g: 'Status', f: (t, d) => String(Math.round(d.temp)) },
  weather:  { l: 'Weather', g: 'Status', f: (t, d) => d.weather },
  text:     { l: 'Text / formula', g: 'Custom', f: (t, d, e, sc) => FX.template(e.text, sc) },
};
const TIME_SRC = new Set(['time_hm', 'time_hms', 'time_ms', 'hours']);
const SRC_OPTS = (() => { const groups = {}; for (const [v, d] of Object.entries(SRC)) (groups[d.g] ||= []).push([v, d.l]); return groups; })();

/* ---------- progress sources (0..1) ---------- */
const PROG = {
  steps:   { l: 'Steps / goal', f: d => d.steps / d.stepGoal, v: d => Math.round(d.steps) },
  battery: { l: 'Battery', f: d => d.battery / 100, v: d => Math.round(d.battery) + '%' },
  heart:   { l: 'Heart rate (of 200)', f: d => d.heart / 200, v: d => Math.round(d.heart) },
  kcal:    { l: 'Calories / goal', f: d => d.kcal / d.kcalGoal, v: d => Math.round(d.kcal) },
  dist:    { l: 'Distance / goal', f: d => d.dist / d.distGoal, v: d => (+d.dist).toFixed(1) },
  spo2:    { l: 'Blood oxygen', f: d => d.spo2 / 100, v: d => Math.round(d.spo2) + '%' },
  seconds: { l: 'Seconds', f: (d, t) => (t.getSeconds() + t.getMilliseconds() / 1000) / 60, v: (d, t) => pad2(t.getSeconds()) },
  minutes: { l: 'Minutes', f: (d, t) => (t.getMinutes() + t.getSeconds() / 60) / 60, v: (d, t) => pad2(t.getMinutes()) },
  hours:   { l: 'Hours (12 h)', f: (d, t) => ((t.getHours() % 12) + t.getMinutes() / 60) / 12, v: (d, t) => pad2(t.getHours()) },
  day:     { l: 'Day progress', f: (d, t) => (t.getHours() * 60 + t.getMinutes()) / 1440, v: (d, t) => Math.round((t.getHours() * 60 + t.getMinutes()) / 14.4) + '%' },
  fixed:   { l: 'Fixed value', f: (d, t, e) => e.value / 100, v: (d, t, e) => e.value },
  formula: { l: 'Formula (0–1)', f: (d, t, e, sc) => +FX.evaluate(e.expr || '0', sc), v: (d, t, e, sc) => round2(+FX.evaluate(e.expr || '0', sc)) },
};
function progressOf(e, env) {
  if (env.forceFrac != null) return env.forceFrac;
  const p = PROG[e.source] || PROG.fixed;
  try { return clamp(p.f(env.data, env.t, e, env.scope) || 0, 0, 1); } catch (_) { return 0; }
}

/* ---------- hand sources ----------
   Each returns a value in [0, period) plus the length of one cycle in ms and the
   time already spent in the current cycle (for retrograde fly-back). */
const HAND_SRC = {
  hour12:  { l: 'Hour (12 h dial)', period: 12, unit: 3600000 },
  hour24:  { l: 'Hour (24 h dial)', period: 24, unit: 3600000 },
  minute:  { l: 'Minute', period: 60, unit: 60000 },
  second:  { l: 'Second', period: 60, unit: 1000 },
  milli:   { l: 'Millisecond (1 s)', period: 1000, unit: 1 },
  weekday: { l: 'Day of week', period: 7, unit: 86400000 },
  monthday:{ l: 'Day of month', period: 31, unit: 86400000 },
  month:   { l: 'Month', period: 12, unit: 0 },
  battery: { l: 'Battery %', data: true }, steps: { l: 'Steps / goal', data: true }, heart: { l: 'Heart rate', data: true },
  kcal: { l: 'Calories / goal', data: true }, dist: { l: 'Distance / goal', data: true }, spo2: { l: 'Blood oxygen', data: true },
  formula: { l: 'Formula (0–1)', data: true },
};
/** Continuous position of a time source, as {v (0..period), cycleMs (time into cycle)} */
function timeSourceValue(src, t) {
  const h = t.getHours(), m = t.getMinutes(), s = t.getSeconds(), ms = t.getMilliseconds();
  const secF = s + ms / 1000, minF = m + secF / 60, hourF = h + minF / 60;
  switch (src) {
    case 'hour12': return { v: hourF % 12, into: (hourF % 12) * 3600000 };
    case 'hour24': return { v: hourF, into: hourF * 3600000 };
    case 'minute': return { v: minF, into: minF * 60000 };
    case 'second': return { v: secF, into: secF * 1000 };
    case 'milli': return { v: ms, into: ms };
    case 'weekday': { const v = (t.getDay() + 6) % 7 + hourF / 24; return { v, into: v * 86400000 }; }
    case 'monthday': { const v = t.getDate() - 1 + hourF / 24; return { v, into: v * 86400000 }; }
    case 'month': return { v: t.getMonth() + (t.getDate() - 1) / 31, into: 0 };
  }
  return { v: 0, into: 0 };
}
/**
 * Angle of a hand, in degrees clockwise from 12 o'clock.
 * e.source, e.start, e.sweep (arc), e.motion: smooth | tick | steps, e.res: resolution unit for ticks,
 * e.steps (stepped gauge positions), e.tickEase + e.tickMs, e.flyback (ms) + e.flyEase, e.reverse
 */
function handAngle(e, env) {
  const t = env.t, src = HAND_SRC[e.source] || HAND_SRC.second;
  let f;            // position along the arc, 0..1
  let into = 0, cycleMs = Infinity;
  if (src.data) {
    if (e.source === 'formula') { try { f = clamp(+FX.evaluate(e.expr || '0', env.scope), 0, 1); } catch (_) { f = 0; } }
    else f = clamp(PROG[e.source].f(env.data, t, e, env.scope) || 0, 0, 1);
    if (env.forceFrac != null) f = env.forceFrac;
  } else {
    const sv = timeSourceValue(e.source, t), period = src.period;
    let v = sv.v;
    if (e.motion === 'tick') {
      // quantise to whole units of the chosen resolution, easing between them
      const unitMs = e.res === 'sec' ? 1000 : e.res === 'min' ? 60000 : e.res === 'hour' ? 3600000 : (src.unit || 1000);
      const perUnit = unitMs / (src.unit || 1);                  // source units per tick
      const idx = Math.floor(v / perUnit + 1e-9);
      const frac = v / perUnit - idx;                            // time into this tick, 0..1
      const elapsed = frac * unitMs;
      const p = e.tickMs > 0 ? clamp(elapsed / e.tickMs, 0, 1) : 1;
      v = (idx - 1 + (EASE[e.tickEase] || EASE.out)(p)) * perUnit;
      if (v < 0) v += period;
    }
    f = (v % period) / period;
    into = sv.into % (period * (src.unit || 1)); cycleMs = period * (src.unit || 1);
  }
  if (e.steps > 1) f = Math.round(f * (e.steps - 1)) / (e.steps - 1);
  let ang = e.start + e.sweep * f;
  // retrograde: when the hand runs past the end of a partial arc it flies back to the start
  if (!src.data && e.flyback > 0 && Math.abs(e.sweep) < 359.5 && into < e.flyback) {
    const p = (EASE[e.flyEase] || EASE.out)(clamp(into / e.flyback, 0, 1));
    ang = lerp(e.start + e.sweep, e.start + e.sweep * f, p);
  }
  return e.reverse ? -ang : ang;
}
