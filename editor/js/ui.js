'use strict';
/* =========================================================================
   Custom UI kit: icons, popovers, sliders, scrub fields, dropdowns,
   colour picker, gradient (paint) editor, angle dial, toggles.
   ========================================================================= */
const ICON_PATHS = {
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', close: 'M6 6l12 12M18 6 6 18', check: 'M5 12.5l4.5 4.5L19 7',
  'chev-down': 'M6 9l6 6 6-6', 'chev-right': 'M9 6l6 6-6 6', 'chev-left': 'M15 6l-6 6 6 6', 'chev-up': 'M6 15l6-6 6 6',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  'eye-off': 'M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3 3.8M6.5 7.6C3.8 9.5 2 12 2 12s3.6 6 10 6a9.7 9.7 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2',
  lock: 'M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3',
  unlock: 'M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 7.6-1.7',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M10 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11', redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  play: 'M7 4.5v15l12.5-7.5z', pause: 'M8 5v14M16 5v14',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5',
  text: 'M5 7V5h14v2M12 5v14M9 19h6', hand: 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 10V3M13.4 13.4l4.2 4.2',
  ticks: 'M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1',
  ring: 'M12 3a9 9 0 1 0 9 9', bar: 'M6 9h12a3 3 0 0 1 0 6H6a3 3 0 0 1 0-6zM6 12h7',
  shape: 'M4 3h9v9H4zM16 11a5 5 0 1 1 0 10 5 5 0 0 1 0-10z', image: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM21 16l-5-5-9 9',
  sparkle: 'M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z', star: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.3 6L12 16.4 6.6 19.4l1.3-6L3.4 9.3l6-.7z',
  group: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 3v4M16 3v4',
  battery: 'M4 7h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM22 11v2M5.5 10v4M8.5 10v4',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.2 2', grid: 'M4 4h16v16H4zM4 10h16M4 16h16M10 4v16M16 4v16',
  guides: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 1v6M12 17v6M1 12h6M17 12h6', magnet: 'M6 3v8a6 6 0 0 0 12 0V3h-4v8a2 2 0 0 1-4 0V3zM6 7h4M14 7h4',
  pixel: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', palette: 'M12 3a9 9 0 1 0 0 18c1 0 1.6-.7 1.6-1.6 0-1.4-1-1.7-1-2.9s1-1.9 2.4-1.9H18a3 3 0 0 0 3-3c0-4.5-4-8.6-9-8.6zM7.5 11.5h.01M10 7.5h.01M15 7.5h.01',
  fx: 'M14.5 4H14a3 3 0 0 0-3 3v13M7.5 10h7M15 13l5 6M20 13l-5 6', anim: 'M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8zM19 15l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z',
  download: 'M12 3v12M7 10l5 5 5-5M4 20h16', upload: 'M12 21V9M7 14l5-5 5 5M4 4h16',
  template: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM3 9h18M9 9v12', library: 'M4 4h4v16H4zM10 4h4v16h-4zM16 5l3.5-1 3 15.5-3.5 1z',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7v.5M12 17h.01', more: 'M5 12h.01M12 12h.01M19 12h.01',
  'al-left': 'M4 3v18M8 6h12v4H8zM8 14h8v4H8z', 'al-hc': 'M12 3v18M6 6h12v4H6zM8 14h8v4H8z', 'al-right': 'M20 3v18M4 6h12v4H4zM8 14h8v4H8z',
  'al-top': 'M3 4h18M6 8h4v12H6zM14 8h4v8h-4z', 'al-vc': 'M3 12h18M6 6h4v12H6zM14 8h4v8h-4z', 'al-bottom': 'M3 20h18M6 4h4v12H6zM14 8h4v8h-4z',
  'dist-h': 'M4 3v18M20 3v18M9 7h6v10H9z', 'dist-v': 'M3 4h18M3 20h18M7 9h10v6H7z',
  sliders: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4', sensor: 'M3 12h4l3-8 4 16 3-8h4',
  dropper: 'M14.5 3.5l6 6-2.2 2.2-6-6zM12.4 7.6 5 15v4h4l7.4-7.4', gradient: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM3 15 15 3M9 21 21 9',
  dice: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8.5 8.5h.01M15.5 15.5h.01M12 12h.01',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4', watch: 'M9 6h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zM9 6l1-3h4l1 3M9 18l1 3h4l1-3',
  rotate: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5', target: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  file: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6', chip: 'M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', bezel: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z',
  outside: 'M4 4h16v16H4zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z', variable: 'M8 4C6 4 5 5 5 7v2c0 1.5-1 3-2 3 1 0 2 1.5 2 3v2c0 2 1 3 3 3M16 4c2 0 3 1 3 3v2c0 1.5 1 3 2 3-1 0-2 1.5-2 3v2c0 2-1 3-3 3',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', font: 'M4 19 9.5 5h1L16 19M6.5 14h7M17 19l2-5 2 5M17.6 17.5h2.8',
  ungroup: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 13h6', week: 'M3 7h18M3 12h18M3 17h18M8 4v16',
  data: 'M4 19V9M10 19V5M16 19v-7M22 19H2', bolt: 'M13 2 4 14h7l-1 8 9-12h-7z', wand: 'M15 4V2M15 10V8M11 6h2M17 6h2M18.4 3.6l-1.4 1.4M12.6 3.6 14 5M3 21l12-12',
  stack: 'M4 6h16M4 12h16M4 18h16', reset: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5', flip: 'M12 3v18M8 7l-5 5 5 5M16 7l5 5-5 5',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9S14.5 18.5 12 21c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3z',
};
const ICON_FILLED = new Set(['play']);
(function injectSprite() {
  const s = ['<svg xmlns="http://www.w3.org/2000/svg" style="display:none">'];
  for (const [k, d] of Object.entries(ICON_PATHS)) s.push(`<symbol id="i-${k}" viewBox="0 0 24 24"><path d="${d}" ${ICON_FILLED.has(k) ? 'fill="currentColor" stroke="none"' : ''}/></symbol>`);
  s.push('</svg>');
  document.body.insertAdjacentHTML('afterbegin', s.join(''));
})();
const ic = (name, cls = '') => `<svg class="ic ${cls}"><use href="#i-${name}"/></svg>`;
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? e.style.setProperty(sk, sv) : (e.style[sk] = sv); }
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}

/* ---------- popover (one at a time, plus one nested level) ---------- */
const Pop = (() => {
  const stack = [];
  function open(anchor, content, opts = {}) {
    if (!opts.nested) closeAll(); else while (stack.length > 1) close();
    const box = el('div', { class: 'pop' + (opts.cls ? ' ' + opts.cls : '') }, content);
    document.body.appendChild(box);
    const r = anchor.getBoundingClientRect(), bw = box.offsetWidth, bh = box.offsetHeight;
    let x = opts.align === 'right' ? r.right - bw : r.left, y = r.bottom + 6;
    if (y + bh > innerHeight - 8) y = Math.max(8, r.top - bh - 6);
    x = clamp(x, 8, innerWidth - bw - 8);
    box.style.left = x + 'px'; box.style.top = y + 'px';
    const entry = { box, anchor, onClose: opts.onClose };
    stack.push(entry);
    requestAnimationFrame(() => box.classList.add('in'));
    return box;
  }
  function close() { const e = stack.pop(); if (!e) return; e.box.remove(); e.onClose && e.onClose(); }
  function closeAll() { while (stack.length) close(); }
  document.addEventListener('pointerdown', ev => {
    while (stack.length) {
      const top = stack[stack.length - 1];
      if (top.box.contains(ev.target) || top.anchor.contains(ev.target)) return;
      close();
    }
  }, true);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && stack.length) { close(); ev.stopPropagation(); } }, true);
  return { open, close, closeAll, get open_() { return stack.length; } };
})();

/** Context / dropdown menu. items: [{label, icon, kbd, onClick, danger, disabled} | '-'] */
function menu(anchor, items, opts = {}) {
  const list = el('div', { class: 'menu-list' });
  for (const it of items) {
    if (it === '-') { list.append(el('div', { class: 'menu-sep' })); continue; }
    if (it.head) { list.append(el('div', { class: 'menu-head', text: it.head })); continue; }
    const b = el('button', { class: 'menu-item' + (it.danger ? ' danger' : ''), disabled: it.disabled || null,
      html: `${it.icon ? ic(it.icon) : '<span class="ic"></span>'}<span class="mi-l">${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>${it.kbd ? `<kbd>${esc(it.kbd)}</kbd>` : ''}` });
    b.onclick = () => { Pop.closeAll(); it.onClick && it.onClick(); };
    list.append(b);
  }
  if (opts.at) {      // open at a point (context menu)
    const fake = el('div', { style: { position: 'fixed', left: opts.at.x + 'px', top: opts.at.y + 'px', width: '1px', height: '1px' } });
    document.body.append(fake); const p = Pop.open(fake, list, { cls: 'pop-menu' }); setTimeout(() => fake.remove(), 0); return p;
  }
  return Pop.open(anchor, list, { cls: 'pop-menu', align: opts.align });
}

/* ---------- drag helper ---------- */
function dragOn(target, { down, move, up, cursor }) {
  target.addEventListener('pointerdown', ev => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const st = down ? down(ev) : null; if (st === false) return;
    target.setPointerCapture(ev.pointerId);
    if (cursor) document.body.style.cursor = cursor;
    const mv = e => move && move(e, st), u = e => { target.removeEventListener('pointermove', mv); target.removeEventListener('pointerup', u); target.removeEventListener('pointercancel', u); document.body.style.cursor = ''; up && up(e, st); };
    target.addEventListener('pointermove', mv); target.addEventListener('pointerup', u); target.addEventListener('pointercancel', u);
  });
}
const decimals = step => { const s = String(step); return s.includes('.') ? s.split('.')[1].length : 0; };
const fmtNum = (v, step) => { const d = decimals(step); return d ? (+v).toFixed(d).replace(/\.?0+$/, '') : String(Math.round(v)); };

/* ---------- slider ---------- */
function Slider({ value, min, max, step = 1, onInput, onChange, gradient }) {
  const fill = el('div', { class: 'sl-fill' }), thumb = el('div', { class: 'sl-thumb' });
  const track = el('div', { class: 'sl-track' }, fill, thumb);
  const root = el('div', { class: 'sl', tabindex: 0 }, track);
  if (gradient) { track.style.background = gradient; fill.style.display = 'none'; }
  let v = value;
  const pct = x => clamp((x - min) / ((max - min) || 1), 0, 1) * 100;
  const paint = () => { const p = pct(v); fill.style.width = p + '%'; thumb.style.left = p + '%'; };
  const snap = x => { const s = Math.round((x - min) / step) * step + min; return clamp(+s.toFixed(decimals(step) + 2), min, max); };
  const fromX = cx => { const r = track.getBoundingClientRect(); return snap(min + clamp((cx - r.left) / r.width, 0, 1) * (max - min)); };
  dragOn(root, {
    down: e => { root.focus(); v = fromX(e.clientX); paint(); onInput && onInput(v); root.classList.add('drag'); },
    move: e => { const nv = fromX(e.clientX); if (nv !== v) { v = nv; paint(); onInput && onInput(v); } },
    up: () => { root.classList.remove('drag'); onChange && onChange(v); },
  });
  root.addEventListener('keydown', e => {
    const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (!d) return;
    e.preventDefault(); e.stopPropagation(); v = snap(v + d * step * (e.shiftKey ? 10 : 1)); paint(); onInput && onInput(v); onChange && onChange(v);
  });
  root.set = nv => { v = nv; paint(); };
  paint();
  return root;
}

/* ---------- number field with drag-to-scrub label ---------- */
function NumField({ value, step = 1, min = -Infinity, max = Infinity, unit, onInput, onChange, width }) {
  const inp = el('input', { class: 'nf-in', type: 'text', spellcheck: 'false', inputmode: 'decimal' });
  const root = el('div', { class: 'nf' }, inp, unit ? el('span', { class: 'nf-unit', text: unit }) : null);
  if (width) root.style.width = width;
  let v = value;
  const show = () => { inp.value = fmtNum(v, step); };
  const commit = (nv, final) => { nv = clamp(nv, min, max); if (isNaN(nv)) return; v = nv; onInput && onInput(v); if (final) onChange && onChange(v); };
  inp.addEventListener('focus', () => inp.select());
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { inp.blur(); return; }
    const d = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (d) { e.preventDefault(); commit(+(v + d * step * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1)).toFixed(decimals(step) + 2), true); show(); }
  });
  inp.addEventListener('change', () => {
    let t = inp.value.trim(), nv = parseFloat(t);
    if (/[-+*/()]/.test(t.slice(1))) { try { nv = +FX.evaluate(t, {}); } catch (_) { } }
    if (!isNaN(nv)) commit(nv, true); show();
  });
  root.scrubFrom = handle => dragOn(handle, {
    cursor: 'ew-resize',
    down: e => ({ x: e.clientX, v0: v }),
    move: (e, st) => { const k = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; const nv = +(st.v0 + Math.round((e.clientX - st.x) / 2) * step * k).toFixed(decimals(step) + 2); if (nv !== v) { commit(nv); show(); } },
    up: () => onChange && onChange(v),
  });
  root.set = nv => { v = nv; if (document.activeElement !== inp) show(); };
  show();
  return root;
}

/* ---------- toggle ---------- */
function Toggle({ value, onChange }) {
  const root = el('button', { class: 'tg' + (value ? ' on' : ''), role: 'switch', 'aria-checked': String(!!value) }, el('span'));
  root.onclick = () => { value = !value; root.classList.toggle('on', value); root.setAttribute('aria-checked', String(value)); onChange && onChange(value); };
  root.set = v => { value = !!v; root.classList.toggle('on', value); };
  return root;
}

/* ---------- segmented ---------- */
function Segmented({ value, options, onChange, small }) {
  const root = el('div', { class: 'seg' + (small ? ' sm' : '') });
  for (const [v, label, icon] of options) {
    const b = el('button', { class: v === value ? 'on' : '', title: icon ? label : null, html: icon ? ic(icon) : esc(label) });
    b.onclick = () => { $$('button', root).forEach(x => x.classList.remove('on')); b.classList.add('on'); onChange && onChange(v); };
    root.append(b);
  }
  return root;
}

/* ---------- dropdown select ---------- */
function Select({ value, options, groups, onChange, search, fontPreview, placeholder }) {
  // options: [[value, label]]; groups: { groupName: [[value,label]] }
  const all = groups ? Object.values(groups).flat() : options;
  const labelOf = v => (all.find(o => o[0] === v) || [, placeholder || String(v ?? '')])[1];
  const btn = el('button', { class: 'dd', html: `<span class="dd-l"></span>${ic('chev-down')}` });
  const setLabel = () => { const l = $('.dd-l', btn); l.textContent = labelOf(value); if (fontPreview) l.style.fontFamily = fontStack(value); };
  setLabel();
  btn.onclick = () => {
    const list = el('div', { class: 'dd-list' });
    const q = search ? el('input', { class: 'dd-q', placeholder: 'Search…', spellcheck: 'false' }) : null;
    const items = [];
    const build = () => {
      list.innerHTML = '';
      const f = q ? q.value.toLowerCase() : '';
      const add = (g, opts) => {
        const shown = opts.filter(o => !f || o[1].toLowerCase().includes(f) || String(o[0]).toLowerCase().includes(f));
        if (!shown.length) return;
        if (g) list.append(el('div', { class: 'dd-g', text: g }));
        for (const [v, l] of shown) {
          const it = el('button', { class: 'dd-i' + (v === value ? ' on' : ''), text: l });
          if (fontPreview) it.style.fontFamily = fontStack(v);
          it.onclick = () => { value = v; setLabel(); Pop.close(); onChange && onChange(v); };
          list.append(it);
        }
      };
      if (groups) for (const [g, o] of Object.entries(groups)) add(g, o); else add(null, options);
    };
    build();
    const box = el('div', { class: 'dd-box' }, q, list);
    if (q) q.oninput = build;
    Pop.open(btn, box, { nested: btn.closest('.pop') != null });
    box.parentElement.style.minWidth = btn.offsetWidth + 'px';
    (q || $('.dd-i.on', list) || list).focus?.();
    $('.dd-i.on', list)?.scrollIntoView({ block: 'center' });
  };
  btn.set = v => { value = v; setLabel(); };
  return btn;
}

/* ---------- colour picker ---------- */
const PALETTE_SWATCHES = ['#ffffff', '#c8ccd4', '#6b7280', '#000000', '#ff3b30', '#ff9f0a', '#ffd60a', '#30d158', '#39ff14', '#00e5ff', '#0a84ff', '#5e5ce6',
  '#bf5af2', '#ff375f', '#e5c07b', '#ff5c8a'];
let RECENT_COLORS = (() => { try { return JSON.parse(localStorage.getItem('fs.recent') || '[]'); } catch (_) { return []; } })();
function rememberColor(c) { RECENT_COLORS = [c, ...RECENT_COLORS.filter(x => x !== c)].slice(0, 10); try { localStorage.setItem('fs.recent', JSON.stringify(RECENT_COLORS)); } catch (_) { } }

function ColorPicker(value, onInput) {
  let c = parseColor(value), hsv = rgb2hsv(c), a = c.a;
  const sv = el('div', { class: 'cp-sv' }, el('div', { class: 'cp-sv-w' }), el('div', { class: 'cp-sv-b' }), el('div', { class: 'cp-dot' }));
  const hue = Slider({ value: hsv.h, min: 0, max: 360, step: 1, gradient: 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)', onInput: v => { hsv.h = v; emit(); } });
  const alpha = Slider({ value: a, min: 0, max: 1, step: 0.01, onInput: v => { a = v; emit(); } });
  alpha.classList.add('cp-alpha');
  const hex = el('input', { class: 'cp-hex', spellcheck: 'false' });
  const pct = el('span', { class: 'cp-pct' });
  const swatches = el('div', { class: 'cp-sw' });
  const mkSw = col => { const s = el('button', { class: 'sw', title: col, style: { '--c': col } }); s.onclick = () => set(col, true); return s; };
  PALETTE_SWATCHES.forEach(x => swatches.append(mkSw(x)));
  const recent = el('div', { class: 'cp-sw' }); RECENT_COLORS.forEach(x => recent.append(mkSw(x)));
  const globs = (state.project?.globals || []).filter(g => g.type === 'color');
  const gl = el('div', { class: 'cp-sw' }); globs.forEach(g => { const s = mkSw(g.value); s.title = 'Global: ' + g.name; gl.append(s); });
  const drop = window.EyeDropper ? el('button', { class: 'ib', title: 'Pick a colour from the screen', html: ic('dropper') }) : null;
  if (drop) drop.onclick = async () => { try { const r = await new EyeDropper().open(); set(r.sRGBHex, true); } catch (_) { } };
  const root = el('div', { class: 'cp' }, sv, el('div', { class: 'cp-row' }, el('div', { class: 'cp-sliders' }, hue, alpha), drop),
    el('div', { class: 'cp-row' }, el('span', { class: 'cp-lbl', text: 'HEX' }), hex, pct),
    el('div', { class: 'cp-lbl2', text: 'Palette' }), swatches,
    RECENT_COLORS.length ? el('div', { class: 'cp-lbl2', text: 'Recent' }) : null, RECENT_COLORS.length ? recent : null,
    globs.length ? el('div', { class: 'cp-lbl2', text: 'Global colours' }) : null, globs.length ? gl : null);
  function current() { return toHex({ ...hsv2rgb(hsv.h, hsv.s, hsv.v), a }); }
  function paint() {
    const base = toHex(hsv2rgb(hsv.h, 1, 1)); sv.style.background = base;
    const d = $('.cp-dot', sv); d.style.left = hsv.s * 100 + '%'; d.style.top = (1 - hsv.v) * 100 + '%';
    const solid = toHex(hsv2rgb(hsv.h, hsv.s, hsv.v));
    alpha.querySelector('.sl-track').style.setProperty('--c', solid);
    if (document.activeElement !== hex) hex.value = current().toUpperCase();
    pct.textContent = Math.round(a * 100) + '%';
  }
  function emit() { paint(); onInput && onInput(current()); }
  function set(col, fire) { c = parseColor(col); hsv = rgb2hsv(c); a = c.a; hue.set(hsv.h); alpha.set(a); if (fire) emit(); else paint(); }
  dragOn(sv, {
    down: e => { const r = sv.getBoundingClientRect(); hsv.s = clamp((e.clientX - r.left) / r.width, 0, 1); hsv.v = 1 - clamp((e.clientY - r.top) / r.height, 0, 1); emit(); },
    move: e => { const r = sv.getBoundingClientRect(); hsv.s = clamp((e.clientX - r.left) / r.width, 0, 1); hsv.v = 1 - clamp((e.clientY - r.top) / r.height, 0, 1); emit(); },
  });
  hex.onchange = () => { let t = hex.value.trim(); if (!t.startsWith('#')) t = '#' + t; if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(t)) set(t, true); else paint(); };
  root.set = set; root.value = current;
  paint();
  return root;
}
function ColorButton({ value, onInput, onChange }) {
  const sw = el('span', { class: 'cb-sw' }), txt = el('span', { class: 'cb-t' });
  const btn = el('button', { class: 'cb' }, sw, txt);
  const show = () => { sw.style.setProperty('--c', value); const p = parseColor(value); txt.textContent = toHex({ ...p, a: 1 }).toUpperCase().slice(1) + (p.a < 0.999 ? ` ${Math.round(p.a * 100)}%` : ''); };
  btn.onclick = () => {
    const start = value;
    const cp = ColorPicker(value, v => { value = v; show(); onInput && onInput(v); });
    Pop.open(btn, cp, { nested: btn.closest('.pop') != null, onClose: () => { if (value !== start) { rememberColor(value); onChange && onChange(value); } } });
  };
  btn.set = v => { value = v; show(); };
  show();
  return btn;
}

/* ---------- angle dial ---------- */
function AngleDial({ value, onInput, onChange }) {
  const knob = el('div', { class: 'ad' }, el('div', { class: 'ad-n' }));
  const nf = NumField({ value, step: 1, unit: '°', onInput: v => { value = v; paint(); onInput && onInput(v); }, onChange });
  const root = el('div', { class: 'ad-row' }, knob, nf);
  const paint = () => { $('.ad-n', knob).style.transform = `rotate(${value}deg)`; };
  const fromEv = (e, snap) => { const r = knob.getBoundingClientRect(); let a = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) / D2R + 90; a = ((a % 360) + 360) % 360; if (a > 180) a -= 360; if (snap) a = Math.round(a / 15) * 15; return Math.round(a); };
  dragOn(knob, { down: e => { value = fromEv(e, e.shiftKey); paint(); nf.set(value); onInput && onInput(value); }, move: e => { value = fromEv(e, e.shiftKey); paint(); nf.set(value); onInput && onInput(value); }, up: () => onChange && onChange(value) });
  root.set = v => { value = v; paint(); nf.set(v); };
  paint();
  return root;
}

/* ---------- paint editor (solid + multi-stop gradients) ---------- */
const GRADIENT_PRESETS = [
  ['#ff5f6d', '#ffc371'], ['#00c6ff', '#0072ff'], ['#39ff14', '#00b3ff'], ['#f953c6', '#b91d73'], ['#ffd60a', '#ff3b30'],
  ['#8e2de2', '#4a00e0'], ['#e5c07b', '#8a6d3b'], ['#ffffff', '#9aa3ae'], ['#0f2027', '#2c5364'], ['#ff9a9e', '#fad0c4'],
];
function PaintEditor(value, onInput, opts = {}) {
  let p = deep(normPaint(value));
  if (p.type !== 'none' && p.type !== 'solid' && !p.stops) p = P(p.type, '#ffffff', '#000000');
  let sel = 0;
  const root = el('div', { class: 'pe' });
  const emit = () => { onInput && onInput(deep(p)); };
  function convert(type) {
    if (type === p.type) return;
    const c = paintFirstColor(p);
    if (type === 'none' || type === 'solid') p = type === 'none' ? { type: 'none' } : { type: 'solid', color: c };
    else if (p.stops) p.type = type;
    else p = P(type, c, mixColor(c, '#000000', 0.7), { angle: type === 'conic' ? 0 : 90 });
    sel = 0; build(); emit();
  }
  function build() {
    root.innerHTML = '';
    const types = [['none', 'None'], ['solid', 'Solid'], ['linear', 'Linear'], ['radial', 'Radial'], ['conic', 'Conic']].filter(t => opts.allowNone !== false || t[0] !== 'none');
    root.append(Segmented({ value: p.type, options: types, onChange: convert, small: true }));
    if (p.type === 'none') return;
    if (p.type === 'solid') { root.append(ColorPicker(p.color, v => { p.color = v; emit(); })); return; }
    // gradient bar with stops
    const bar = el('div', { class: 'pe-bar' }, el('div', { class: 'pe-bar-g' }));
    const handles = el('div', { class: 'pe-stops' });
    const barG = () => { $('.pe-bar-g', bar).style.background = `linear-gradient(90deg,${[...p.stops].sort((a, b) => a.p - b.p).map(s => `${s.c} ${s.p * 100}%`).join(',')})`; };
    const drawHandles = () => {
      handles.innerHTML = '';
      p.stops.forEach((s, i) => {
        const h = el('div', { class: 'pe-h' + (i === sel ? ' on' : ''), style: { left: s.p * 100 + '%', '--c': s.c }, title: 'Drag to move · drag down to remove' });
        dragOn(h, {
          down: () => { sel = i; drawHandles(); cp.set(p.stops[i].c); return { y0: 0 }; },
          move: e => { const r = bar.getBoundingClientRect(); s.p = round2(clamp((e.clientX - r.left) / r.width, 0, 1)); h.style.left = s.p * 100 + '%';
            h.classList.toggle('del', e.clientY - r.bottom > 40 && p.stops.length > 2); barG(); posF.set(Math.round(s.p * 100)); emit(); },
          up: e => { const r = bar.getBoundingClientRect(); if (e.clientY - r.bottom > 40 && p.stops.length > 2) { p.stops.splice(i, 1); sel = 0; build(); emit(); } },
        });
        handles.append(h);
      });
    };
    bar.onclick = e => {
      const r = bar.getBoundingClientRect(), t = clamp((e.clientX - r.left) / r.width, 0, 1);
      const st = [...p.stops].sort((a, b) => a.p - b.p);
      let c = st[0].c; for (let i = 0; i < st.length - 1; i++) if (t >= st[i].p && t <= st[i + 1].p) c = mixColor(st[i].c, st[i + 1].c, (t - st[i].p) / ((st[i + 1].p - st[i].p) || 1));
      if (t > st[st.length - 1].p) c = st[st.length - 1].c;
      p.stops.push({ p: round2(t), c }); sel = p.stops.length - 1; build(); emit();
    };
    root.append(el('div', { class: 'pe-barwrap' }, bar, handles));
    const tools = el('div', { class: 'pe-tools' });
    const posF = NumField({ value: Math.round(p.stops[sel].p * 100), step: 1, min: 0, max: 100, unit: '%', width: '76px', onInput: v => { p.stops[sel].p = v / 100; barG(); drawHandles(); emit(); } });
    const rev = el('button', { class: 'ib', title: 'Reverse', html: ic('flip') }); rev.onclick = () => { p.stops.forEach(s => s.p = round2(1 - s.p)); build(); emit(); };
    const del = el('button', { class: 'ib', title: 'Remove stop', html: ic('trash') }); del.disabled = p.stops.length <= 2;
    del.onclick = () => { if (p.stops.length > 2) { p.stops.splice(sel, 1); sel = 0; build(); emit(); } };
    const add = el('button', { class: 'ib', title: 'Add stop', html: ic('plus') }); add.onclick = () => { const s = p.stops[sel]; p.stops.push({ p: round2(Math.min(1, s.p + 0.1)), c: s.c }); sel = p.stops.length - 1; build(); emit(); };
    tools.append(el('span', { class: 'lbl', text: 'Stop' }), posF, add, del, rev);
    root.append(tools);
    const cp = ColorPicker(p.stops[sel].c, v => { p.stops[sel].c = v; barG(); drawHandles(); emit(); });
    root.append(cp);
    const geo = el('div', { class: 'pe-geo' });
    const row = (label, ctl) => el('div', { class: 'row' }, el('label', { text: label }), el('div', { class: 'ctl' }, ctl));
    if (p.type === 'linear' || p.type === 'conic') geo.append(row('Angle', AngleDial({ value: p.angle, onInput: v => { p.angle = v; emit(); } })));
    if (p.type !== 'linear') {
      geo.append(row('Centre X', rangeCtl(Math.round(p.cx * 100), -50, 150, 1, v => { p.cx = v / 100; emit(); }, '%')));
      geo.append(row('Centre Y', rangeCtl(Math.round(p.cy * 100), -50, 150, 1, v => { p.cy = v / 100; emit(); }, '%')));
    }
    if (p.type === 'radial') geo.append(row('Radius', rangeCtl(Math.round(p.r * 100), 5, 200, 1, v => { p.r = v / 100; emit(); }, '%')));
    root.append(geo);
    const pres = el('div', { class: 'pe-pres' });
    GRADIENT_PRESETS.forEach(([a, b]) => { const s = el('button', { class: 'sw wide', style: { '--c': `linear-gradient(90deg,${a},${b})` } }); s.onclick = () => { p.stops = [{ p: 0, c: a }, { p: 1, c: b }]; sel = 0; build(); emit(); }; pres.append(s); });
    root.append(el('div', { class: 'cp-lbl2', text: 'Presets' }), pres);
    barG(); drawHandles();
  }
  build();
  return root;
}
function PaintButton({ value, onInput, onChange, allowNone }) {
  const sw = el('span', { class: 'cb-sw' }), txt = el('span', { class: 'cb-t' });
  const btn = el('button', { class: 'cb' }, sw, txt);
  const show = () => { const p = normPaint(value); sw.style.setProperty('--c', paintCss(p)); txt.textContent = p.type === 'solid' ? p.color.toUpperCase().slice(1, 7) : p.type === 'none' ? 'None' : `${p.type[0].toUpperCase() + p.type.slice(1)} · ${p.stops.length} stops`; };
  btn.onclick = () => {
    const start = JSON.stringify(value);
    Pop.open(btn, PaintEditor(value, v => { value = v; show(); onInput && onInput(v); }, { allowNone }), { cls: 'pop-pe', onClose: () => { if (JSON.stringify(value) !== start) onChange && onChange(value); } });
  };
  btn.set = v => { value = v; show(); };
  show();
  return btn;
}
/** slider + number in one row */
function rangeCtl(value, min, max, step, onInput, unit, onChange) {
  const nf = NumField({ value, step, min: -1e9, max: 1e9, unit, onInput: v => { sl.set(v); onInput(v); }, onChange });
  const sl = Slider({ value, min, max, step, onInput: v => { nf.set(v); onInput(v); }, onChange });
  const root = el('div', { class: 'rg' }, sl, nf);
  root.set = v => { sl.set(v); nf.set(v); };
  root.nf = nf;
  return root;
}
const fontStack = f => f === '7-Segment' ? '"Share Tech Mono", monospace' : `"${(state.assets && Object.values(state.assets).find(a => a.kind === 'font' && a.family === f)) ? f : f}", Inter, sans-serif`;
