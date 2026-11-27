'use strict';
/* =========================================================================
   Formula engine (KWGT-style). Text can embed $expressions$, and any
   property can be driven by an expression. Expressions are compiled once
   into closures and cached.

   Syntax: numbers, 'strings' or "strings", + - * / % ^, == != < <= > >=,
   && || !, cond ? a : b, function calls, variables (see FX_VARS).
   ========================================================================= */
const FX_VARS = [
  ['hh', 'hour 00–23'], ['h', 'hour 0–23'], ['h12', 'hour 1–12'], ['mm', 'minute 00–59'], ['m', 'minute'], ['ss', 'second 00–59'], ['s', 'second'],
  ['ms', 'millisecond 0–999'], ['secf', 'seconds with fraction'], ['minf', 'minutes with fraction'], ['hourf', 'hours with fraction'],
  ['ampm', 'AM or PM'], ['dd', 'day 01–31'], ['d', 'day of month'], ['mo', 'month 1–12'], ['mon', 'APR'], ['month', 'April'], ['yyyy', 'year'],
  ['wd', 'WED'], ['weekday', 'Wednesday'], ['wdn', 'weekday 0=Sun…6=Sat'], ['doy', 'day of year'],
  ['steps', 'steps'], ['stepgoal', 'step goal'], ['heart', 'heart rate'], ['kcal', 'calories'], ['kcalgoal', 'calorie goal'],
  ['dist', 'distance km'], ['distgoal', 'distance goal'], ['bat', 'battery %'], ['temp', 'temperature'], ['spo2', 'blood oxygen'], ['weather', 'weather text'],
  ['t', 'seconds since 1970'], ['anim', 'animation clock in seconds'],
];
const FX_FUNCS = [
  ['if(c, a, b)', 'a when c is true, else b'], ['min(a, b…)', ''], ['max(a, b…)', ''], ['abs(x)', ''], ['round(x, digits)', ''],
  ['floor(x)', ''], ['ceil(x)', ''], ['clamp(x, lo, hi)', ''], ['map(v, a, b, c, d)', 'rescale v from a..b to c..d'], ['lerp(a, b, t)', ''],
  ['sin(deg)', ''], ['cos(deg)', ''], ['sqrt(x)', ''], ['pow(x, y)', ''], ['mod(a, b)', 'always positive'],
  ['wave(sec)', '0…1…0 sine over sec seconds'], ['saw(sec)', '0→1 ramp every sec seconds'], ['blink(sec)', '1 / 0 every sec seconds'],
  ['pad(x, n)', 'zero-pad to n digits'], ['fixed(x, d)', 'd decimals'], ['upper(s)', ''], ['lower(s)', ''], ['title(s)', ''], ['len(s)', ''], ['sub(s, a, b)', ''],
  ['df(\'HH:mm:ss\')', 'date format: yyyy MM MMM MMMM dd d EEE EEEE HH H hh h mm m ss s SSS a'],
  ['rgb(r, g, b, a)', 'colour'], ['hsv(h, s, v, a)', 'colour, s and v 0–1'], ['mix(c1, c2, t)', 'blend colours'], ['alpha(c, a)', 'set opacity'],
  ['gv(\'name\')', 'global variable'],
];

const FX = (() => {
  const OPS = ['&&', '||', '==', '!=', '<=', '>=', '+', '-', '*', '/', '%', '^', '<', '>', '!', '?', ':', '(', ')', ','];
  function tokenize(src) {
    const t = []; let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        let j = i; while (j < src.length && /[0-9.]/.test(src[j])) j++;
        t.push({ k: 'n', v: parseFloat(src.slice(i, j)) }); i = j; continue;
      }
      if (c === '"' || c === "'") {
        let j = i + 1, s = '';
        while (j < src.length && src[j] !== c) { if (src[j] === '\\' && j + 1 < src.length) { s += src[j + 1]; j += 2; } else s += src[j++]; }
        if (j >= src.length) throw new Error('Unclosed string');
        t.push({ k: 's', v: s }); i = j + 1; continue;
      }
      if (c === '#' && /[0-9a-f]/i.test(src[i + 1] || '')) {
        let j = i + 1; while (j < src.length && /[0-9a-f]/i.test(src[j])) j++;
        t.push({ k: 's', v: src.slice(i, j) }); i = j; continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        let j = i; while (j < src.length && /[A-Za-z0-9_.]/.test(src[j])) j++;
        t.push({ k: 'id', v: src.slice(i, j) }); i = j; continue;
      }
      const op = OPS.find(o => src.startsWith(o, i));
      if (!op) throw new Error('Unexpected "' + c + '"');
      t.push({ k: 'op', v: op }); i += op.length;
    }
    return t;
  }
  const BP = { '?': 1, '||': 2, '&&': 3, '==': 4, '!=': 4, '<': 5, '<=': 5, '>': 5, '>=': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7, '^': 8 };
  function parse(src) {
    const tk = tokenize(src); let p = 0;
    const peek = () => tk[p], next = () => tk[p++];
    const expect = v => { const t = next(); if (!t || t.v !== v) throw new Error('Expected "' + v + '"'); };
    function prefix() {
      const t = next(); if (!t) throw new Error('Unexpected end');
      if (t.k === 'n' || t.k === 's') return { t: 'lit', v: t.v };
      if (t.k === 'id') {
        if (peek() && peek().v === '(') {
          next(); const args = [];
          if (peek() && peek().v !== ')') { do { args.push(expr(0)); } while (peek() && peek().v === ',' && next()); }
          expect(')'); return { t: 'call', name: t.v.toLowerCase(), args };
        }
        if (t.v === 'true') return { t: 'lit', v: true }; if (t.v === 'false') return { t: 'lit', v: false };
        return { t: 'var', name: t.v };
      }
      if (t.v === '(') { const e = expr(0); expect(')'); return e; }
      if (t.v === '-') return { t: 'neg', a: expr(9) };
      if (t.v === '+') return expr(9);
      if (t.v === '!') return { t: 'not', a: expr(9) };
      throw new Error('Unexpected "' + t.v + '"');
    }
    function expr(rbp) {
      let left = prefix();
      for (;;) {
        const t = peek(); if (!t || t.k !== 'op') break;
        const bp = BP[t.v]; if (!bp || bp <= rbp) break;
        next();
        if (t.v === '?') { const a = expr(0); expect(':'); const b = expr(0); left = { t: 'tern', c: left, a, b }; continue; }
        const right = expr(t.v === '^' ? bp - 1 : bp);
        left = { t: 'bin', op: t.v, a: left, b: right };
      }
      return left;
    }
    const ast = expr(0);
    if (p < tk.length) throw new Error('Unexpected "' + tk[p].v + '"');
    return ast;
  }
  const num = v => typeof v === 'number' ? v : typeof v === 'boolean' ? +v : (v === '' || isNaN(+v)) ? v : +v;
  function compile(n) {
    switch (n.t) {
      case 'lit': { const v = n.v; return () => v; }
      case 'var': { const name = n.name; return s => { const v = s[name]; if (v === undefined) { if (s.__g && name in s.__g) return s.__g[name]; throw new Error('Unknown "' + name + '"'); } return v; }; }
      case 'neg': { const a = compile(n.a); return s => -num(a(s)); }
      case 'not': { const a = compile(n.a); return s => !a(s); }
      case 'tern': { const c = compile(n.c), a = compile(n.a), b = compile(n.b); return s => c(s) ? a(s) : b(s); }
      case 'bin': {
        const a = compile(n.a), b = compile(n.b);
        switch (n.op) {
          case '+': return s => { const x = a(s), y = b(s); return (typeof x === 'string' || typeof y === 'string') && (isNaN(+x) || isNaN(+y) || x === '' || y === '') ? String(x) + String(y) : num(x) + num(y); };
          case '-': return s => num(a(s)) - num(b(s));
          case '*': return s => num(a(s)) * num(b(s));
          case '/': return s => num(a(s)) / num(b(s));
          case '%': return s => num(a(s)) % num(b(s));
          case '^': return s => Math.pow(num(a(s)), num(b(s)));
          case '==': return s => a(s) == b(s);
          case '!=': return s => a(s) != b(s);
          case '<': return s => num(a(s)) < num(b(s));
          case '<=': return s => num(a(s)) <= num(b(s));
          case '>': return s => num(a(s)) > num(b(s));
          case '>=': return s => num(a(s)) >= num(b(s));
          case '&&': return s => a(s) && b(s);
          case '||': return s => a(s) || b(s);
        }
        break;
      }
      case 'call': {
        const f = FN[n.name]; if (!f) throw new Error('Unknown function ' + n.name + '()');
        const args = n.args.map(compile);
        return s => f(s, ...args.map(g => g(s)));
      }
    }
    throw new Error('Bad expression');
  }
  const FN = {
    if: (s, c, a, b) => c ? a : (b ?? ''),
    min: (s, ...a) => Math.min(...a.map(num)), max: (s, ...a) => Math.max(...a.map(num)), abs: (s, x) => Math.abs(num(x)),
    round: (s, x, d = 0) => { const k = Math.pow(10, d); return Math.round(num(x) * k) / k; },
    floor: (s, x) => Math.floor(num(x)), ceil: (s, x) => Math.ceil(num(x)), sqrt: (s, x) => Math.sqrt(num(x)), pow: (s, x, y) => Math.pow(num(x), num(y)),
    clamp: (s, x, a, b) => clamp(num(x), num(a), num(b)), lerp: (s, a, b, t) => lerp(num(a), num(b), num(t)),
    map: (s, v, a, b, c, d) => num(c) + (num(v) - num(a)) * (num(d) - num(c)) / ((num(b) - num(a)) || 1),
    sin: (s, x) => Math.sin(num(x) * D2R), cos: (s, x) => Math.cos(num(x) * D2R), tan: (s, x) => Math.tan(num(x) * D2R),
    atan2: (s, y, x) => Math.atan2(num(y), num(x)) / D2R, mod: (s, a, b) => ((num(a) % num(b)) + num(b)) % num(b),
    wave: (s, p = 1) => 0.5 - 0.5 * Math.cos(TAU * s.__clock / (num(p) || 1)),
    saw: (s, p = 1) => (s.__clock / (num(p) || 1)) % 1,
    blink: (s, p = 1) => ((s.__clock / (num(p) || 1)) % 1) < 0.5 ? 1 : 0,
    pad: (s, x, n = 2, ch = '0') => String(x).padStart(num(n), ch), fixed: (s, x, d = 1) => num(x).toFixed(num(d)),
    upper: (s, x) => String(x).toUpperCase(), lower: (s, x) => String(x).toLowerCase(),
    title: (s, x) => String(x).toLowerCase().replace(/\b\w/g, c => c.toUpperCase()), len: (s, x) => String(x).length,
    sub: (s, x, a, b) => String(x).substring(num(a), b === undefined ? undefined : num(b)), str: (s, x) => String(x), num: (s, x) => num(x),
    rgb: (s, r, g, b, a = 1) => toHex({ r: num(r), g: num(g), b: num(b), a: num(a) }),
    hsv: (s, h, sat, v, a = 1) => toHex({ ...hsv2rgb(num(h), clamp(num(sat), 0, 1), clamp(num(v), 0, 1)), a: num(a) }),
    mix: (s, a, b, t) => mixColor(a, b, clamp(num(t), 0, 1)), alpha: (s, c, a) => withAlpha(c, clamp(num(a), 0, 1)),
    gv: (s, name) => { const g = s.__g || {}; if (!(name in g)) throw new Error('No global "' + name + '"'); return g[name]; },
    df: (s, fmt) => formatDate(s.__t, String(fmt)),
  };
  const cache = new Map();
  function get(src) {
    let c = cache.get(src);
    if (!c) {
      try { c = { fn: compile(parse(src)) }; } catch (e) { c = { err: e.message }; }
      cache.set(src, c);
      if (cache.size > 2000) cache.delete(cache.keys().next().value);
    }
    return c;
  }
  function evaluate(src, scope) {
    const c = get(src); if (c.err) throw new Error(c.err);
    return c.fn(scope);
  }
  // "Steps: $steps$ ($round(steps/stepgoal*100)$%)"  ($$ = literal $)
  function template(str, scope) {
    if (!str || str.indexOf('$') < 0) return str;
    let out = '', i = 0;
    while (i < str.length) {
      const j = str.indexOf('$', i);
      if (j < 0) { out += str.slice(i); break; }
      out += str.slice(i, j);
      if (str[j + 1] === '$') { out += '$'; i = j + 2; continue; }
      const k = str.indexOf('$', j + 1);
      if (k < 0) { out += str.slice(j); break; }
      try { const v = evaluate(str.slice(j + 1, k), scope); out += typeof v === 'number' ? String(round2(v)) : String(v); }
      catch (e) { out += '⚠'; }
      i = k + 1;
    }
    return out;
  }
  function check(src) { const c = get(src); return c.err || null; }
  function checkTemplate(str) {
    if (!str || str.indexOf('$') < 0) return null;
    const parts = str.split('$');
    for (let i = 1; i < parts.length; i += 2) { if (parts[i] === '') continue; const e = check(parts[i]); if (e) return e; }
    return parts.length % 2 === 0 ? 'Unclosed $' : null;
  }
  return { evaluate, template, check, checkTemplate };
})();

const WEEK_SHORT = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const WEEK_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function formatDate(t, fmt) {
  const map = {
    yyyy: () => t.getFullYear(), yy: () => pad2(t.getFullYear() % 100), MMMM: () => MONTH_LONG[t.getMonth()], MMM: () => MONTH_SHORT[t.getMonth()],
    MM: () => pad2(t.getMonth() + 1), M: () => t.getMonth() + 1, dd: () => pad2(t.getDate()), d: () => t.getDate(),
    EEEE: () => WEEK_LONG[t.getDay()], EEE: () => WEEK_SHORT[t.getDay()], HH: () => pad2(t.getHours()), H: () => t.getHours(),
    hh: () => pad2(t.getHours() % 12 || 12), h: () => t.getHours() % 12 || 12, mm: () => pad2(t.getMinutes()), m: () => t.getMinutes(),
    ss: () => pad2(t.getSeconds()), s: () => t.getSeconds(), SSS: () => pad3(t.getMilliseconds()), a: () => t.getHours() < 12 ? 'AM' : 'PM',
  };
  return fmt.replace(/yyyy|yy|MMMM|MMM|MM|M|dd|d|EEEE|EEE|HH|H|hh|h|mm|m|ss|s|SSS|a|'[^']*'/g, k => k[0] === "'" ? k.slice(1, -1) : String(map[k]()));
}
