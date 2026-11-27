'use strict';
/* =========================================================================
   Application: state, history, layers, inspector, canvas, dialogs
   ========================================================================= */
const state = {
  project: null, assets: {}, sel: [], zoom: 1.5, zoomMode: 'fit',
  view: { bezel: true, guides: false, grid: false, clip: false, snap: true, pixel: false, rgb565: false },
  time: { mode: 'preview', fixed: '10:09:30', date: '2022-04-06', t0: 0 },
  anim: { playing: true, clockMs: 0, last: performance.now(), speed: 1 },
  ref: { img: null, on: false, alpha: 0.5, diff: false, name: '' },
  dirty: true, boxes: new Map(), wm: new Map(), guides: [], drag: null, hover: null, clipboard: null, lastSec: -1,
  expanded: new Set(), itab: 'style', ltab: 'add', fps: 0,
};
const proj = () => state.project;
const sel = () => state.sel.length ? byId(state.sel[state.sel.length - 1]) : null;
const markDirty = () => { state.dirty = true; };
function invalidateAll() { BG_CACHE.clear(); state.dirty = true; }

/* ---------- time ---------- */
function baseTime() {
  const [y, mo, d] = state.time.date.split('-').map(Number), [h, m, s] = state.time.fixed.split(':').map(Number);
  return new Date(y, mo - 1, d, h, m, Math.floor(s || 0), Math.round(((s || 0) % 1) * 1000));
}
function now() {
  const T = state.time;
  if (T.mode === 'live') return new Date();
  const b = baseTime();
  if (T.mode === 'run') return new Date(b.getTime() + (performance.now() - T.t0));
  if (T.mode === 'fast') return new Date(b.getTime() + (performance.now() - T.t0) * 60);
  return b;
}

/* =========================================================================
   History & persistence
   ========================================================================= */
const hist = { stack: [], i: -1 };
let commitTimer = null;
function snapshot() {
  commitTimer = null;
  const s = JSON.stringify(proj());
  if (hist.stack[hist.i] === s) return;
  hist.stack = hist.stack.slice(0, hist.i + 1); hist.stack.push(s);
  if (hist.stack.length > 200) hist.stack.shift();
  hist.i = hist.stack.length - 1; updateUndo(); persist();
}
function commit(nowFlag) { clearTimeout(commitTimer); if (nowFlag === true) snapshot(); else commitTimer = setTimeout(snapshot, 300); }
function undo(dir) {
  if (commitTimer) { clearTimeout(commitTimer); snapshot(); }
  const ni = hist.i + dir; if (ni < 0 || ni >= hist.stack.length) return;
  hist.i = ni; state.project = JSON.parse(hist.stack[ni]);
  state.sel = state.sel.filter(id => byId(id));
  invalidateAll(); afterLoad(false); updateUndo(); persist();
}
function updateUndo() { $('#btnUndo').disabled = hist.i <= 0; $('#btnRedo').disabled = hist.i >= hist.stack.length - 1; }
const LS_KEY = 'ht33.facestudio.v2';
let persistTimer = null;
function usedAssets() {
  const ids = new Set();
  walk(proj().elements, e => { for (const k of ['img', 'src']) if (e[k]) ids.add(e[k]); for (const k of ['font', 'numFont']) { const a = Object.entries(state.assets).find(([, v]) => v.kind === 'font' && v.family === e[k]); if (a) ids.add(a[0]); } });
  for (const [id, a] of Object.entries(state.assets)) if (a.kind === 'font' && a.keep) ids.add(id);
  const out = {}; for (const id of ids) if (state.assets[id]) out[id] = state.assets[id]; return out;
}
function persist() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ project: proj(), assets: usedAssets(), view: state.view, time: { ...state.time, t0: 0 } })); $('#saveState').textContent = 'Saved in this browser'; }
    catch (err) { $('#saveState').textContent = err && err.name === 'QuotaExceededError' ? 'Too big to autosave. Use File → Save project.' : 'Autosave unavailable here. Use File → Save project.'; }
  }, 500);
}
function projectJSON() { return JSON.stringify({ format: 'ht33-facestudio', version: 2, project: proj(), assets: usedAssets() }); }
function normalizeTree(list) {
  for (const e of list) {
    if (!TYPES[e.type]) throw new Error('Unknown element type "' + e.type + '"');
    const filled = { ...deep(COMMON), ...deep(TYPES[e.type].defaults), ...e };
    Object.assign(e, filled);
    if (e.type === 'group') normalizeTree(e.children);
  }
}
function openProject(obj) {
  if (!obj || !obj.project || !Array.isArray(obj.project.elements)) throw new Error('Not a Face Studio project');
  if (obj.version === 1 || !obj.version) throw new Error('This project is from the first prototype. Rebuild it from a template.');
  const p = obj.project; p.sim = { ...DEFAULT_SIM, ...(p.sim || {}) }; p.globals = p.globals || [];
  normalizeTree(p.elements);
  Object.assign(state.assets, obj.assets || {});
  for (const id of Object.keys(obj.assets || {})) ASSET_RT.delete(id);
  state.project = p; state.sel = []; invalidateAll(); afterLoad(true); commit(true);
}
function newProject(elements, name) {
  state.project = { name: name || 'Untitled', elements, sim: deep(DEFAULT_SIM), globals: [{ name: 'accent', type: 'color', value: '#6ea3ff' }] };
  state.sel = []; invalidateAll(); afterLoad(true); commit(true);
}
function afterLoad(resetView) {
  $('#faceName').value = proj().name || 'Untitled';
  walk(proj().elements, e => { if (e.font) ensureFont(e.font); if (e.numFont) ensureFont(e.numFont); for (const k of ['img', 'src']) if (e[k]) assetRuntime(e[k]); });
  for (const [id, a] of Object.entries(state.assets)) if (a.kind === 'font') assetRuntime(id);
  buildInspector(); refreshLayers(); markDirty();
}

/* ---------- fonts ---------- */
const fontLoaded = new Set();
function ensureFont(f) {
  if (!f || f === SEG_FONT || fontLoaded.has(f) || f.startsWith('U_')) return;
  fontLoaded.add(f);
  Promise.all(['400', '700', 'italic 800', '300', '500', '600', '800', '900'].map(w => document.fonts.load(`${w} 40px "${f}"`).catch(() => { }))).then(invalidateAll);
}
document.fonts.addEventListener?.('loadingdone', invalidateAll);
function fontOptions() {
  const custom = Object.values(state.assets).filter(a => a.kind === 'font').map(a => [a.family, a.name.replace(/\.\w+$/, '') + ' (yours)']);
  return { 'Your fonts': custom, 'Built in': FONTS.map(f => [f, f]) };
}

/* =========================================================================
   Element operations
   ========================================================================= */
function topLevelOf(id) { const a = ancestors(id); return a.length ? a[0] : byId(id); }
function select(ids, opts = {}) {
  ids = (Array.isArray(ids) ? ids : ids ? [ids] : []).filter(Boolean);
  if (opts.toggle) { const s = new Set(state.sel); for (const id of ids) s.has(id) ? s.delete(id) : s.add(id); ids = [...s]; }
  const same = ids.length === state.sel.length && ids.every((id, i) => id === state.sel[i]);
  state.sel = ids;
  for (const id of ids) for (const a of ancestors(id)) state.expanded.add(a.id);
  markDirty();
  if (!same || opts.force) { buildInspector(); refreshLayers(); }
}
function addElement(e, opts = {}) {
  const cur = sel(), list = proj().elements;
  if (e.type === 'background') { list.unshift(e); }
  else if (cur && opts.inside !== false) {
    const f = findEl(cur.id);
    if (cur.type === 'group' && state.expanded.has(cur.id)) { cur.children.push(e); if (opts.center !== false) centerInParent(e); }
    else { f.list.splice(f.list.indexOf(cur) + 1, 0, e); if (f.parent && opts.center !== false) centerInParent(e); }
  } else list.push(e);
  select(e.id); commit(); refreshLayers();
  if (state.ltab === 'add') toast(`Added ${e.name}`, 'ok');
}
function centerInParent(e) { const p = worldToParent(e.id, CX, CY); e.x = round1(p.x); e.y = round1(p.y); }
function deleteSel() {
  if (!state.sel.length) return;
  for (const id of state.sel) { const f = findEl(id); if (f) f.list.splice(f.list.indexOf(f.el), 1); }
  state.sel = []; commit(); markDirty(); buildInspector(); refreshLayers();
}
function cloneEl(e) { const c = deep(e); const re = x => { x.id = newId(); (x.anims || []).forEach(a => a.id = newId('a')); if (x.type === 'group') x.children.forEach(re); }; re(c); return c; }
function duplicateSel(offset = 10) {
  const out = [];
  for (const id of state.sel) { const f = findEl(id); if (!f) continue; const c = cloneEl(f.el); c.name = f.el.name + ' copy'; c.x += offset; c.y += offset; c.locked = false; f.list.splice(f.list.indexOf(f.el) + 1, 0, c); out.push(c.id); }
  select(out); commit(); refreshLayers();
}
function moveLayer(dir) {
  for (const id of dir > 0 ? [...state.sel].reverse() : state.sel) {
    const f = findEl(id); if (!f) continue; const i = f.list.indexOf(f.el), j = clamp(i + dir, 0, f.list.length - 1); if (i === j) continue;
    [f.list[i], f.list[j]] = [f.list[j], f.list[i]];
  }
  commit(); markDirty(); refreshLayers();
}
function groupSel() {
  if (!state.sel.length) return;
  const fs = state.sel.map(id => findEl(id)).filter(Boolean);
  if (new Set(fs.map(f => f.list)).size > 1) { toast('Pick layers that sit in the same group', 'err'); return; }
  if (fs.some(f => f.el.type === 'background')) { toast('The background can’t be grouped', 'err'); return; }
  const list = fs[0].list, b = worldBounds(state.sel) || { x: CX, y: CY, w: 0, h: 0 };
  const c = worldToParent(fs[0].el.id, b.x + b.w / 2, b.y + b.h / 2);
  const g = mk('group', { name: 'Group', x: round1(c.x), y: round1(c.y) });
  const ordered = fs.map(f => f.el).sort((a, b2) => list.indexOf(a) - list.indexOf(b2));
  const at = Math.max(...ordered.map(e => list.indexOf(e)));
  list.splice(at + 1, 0, g);
  for (const e of ordered) { list.splice(list.indexOf(e), 1); e.x = round1(e.x - g.x); e.y = round1(e.y - g.y); g.children.push(e); }
  state.expanded.add(g.id); select(g.id); commit(); refreshLayers();
}
function ungroupSel() {
  const g = sel(); if (!g || g.type !== 'group') return;
  const f = findEl(g.id), i = f.list.indexOf(g), a = (g.rot || 0) * D2R, s = g.scale ?? 1;
  const kids = g.children.map(c => {
    const x = c.x * s, y = c.y * s;
    c.x = round1(g.x + x * Math.cos(a) - y * Math.sin(a)); c.y = round1(g.y + x * Math.sin(a) + y * Math.cos(a));
    c.rot = round1((c.rot || 0) + (g.rot || 0)); c.scale = round2((c.scale ?? 1) * s); c.opacity = round2((c.opacity ?? 1) * (g.opacity ?? 1));
    return c;
  });
  f.list.splice(i, 1, ...kids);
  if ((g.anims || []).length) toast('The group’s animations were removed with it');
  select(kids.map(k => k.id)); commit(); refreshLayers();
}

/* =========================================================================
   Palette
   ========================================================================= */
const PALETTE = [
  ['Time', [
    ['Digital time', 'text', () => mk('text', { name: 'Time', source: 'time_hm', size: 80, y: 170 })],
    ['Stacked time', 'stack', () => mk('text', { name: 'Time (stacked)', source: 'time_hm', stacked: true, size: 96, lineH: 0.92 })],
    ['Seconds', 'clock', () => mk('text', { name: 'Seconds', source: 'seconds', size: 30, y: 240 })],
    ['Milliseconds', 'clock', () => mk('text', { name: 'Milliseconds', source: 'millis', font: 'JetBrains Mono', size: 18, y: 250 })],
    ['Hand', 'hand', () => mk('hand', { name: 'Hand', source: 'second' })],
    ['Ticks', 'ticks', () => mk('ticks')],
  ]],
  ['Date', [
    ['Date', 'calendar', () => mk('text', { name: 'Date', source: 'date_md', size: 20, weight: '600', y: 115 })],
    ['Weekday', 'calendar', () => mk('text', { name: 'Weekday', source: 'wd_s', size: 20, weight: '600', y: 245, fill: P('solid', '#9db8ff') })],
    ['Week strip', 'week', () => mk('week', { y: 110 })],
  ]],
  ['Data', [
    ['Steps', 'data', () => mk('text', { name: 'Steps', source: 'steps', size: 22, weight: '600', y: 260 })],
    ['Heart rate', 'sensor', () => mk('text', { name: 'Heart rate', source: 'heart', size: 22, weight: '600', y: 260, fill: P('solid', '#ff5c7a') })],
    ['Battery %', 'bolt', () => mk('text', { name: 'Battery %', source: 'battery', suffix: '%', size: 18, weight: '600', y: 300 })],
    ['Calories', 'data', () => mk('text', { name: 'Calories', source: 'kcal', size: 22, weight: '600', y: 260, fill: P('solid', '#ff9f0a') })],
    ['Temperature', 'data', () => mk('text', { name: 'Temperature', source: 'temp', suffix: '°C', size: 20, weight: '600', y: 70 })],
    ['Formula text', 'fx', () => mk('text', { name: 'Formula text', source: 'text', text: '$wd$ $dd$ · $bat$%', size: 18, weight: '600', y: 110 })],
  ]],
  ['Widgets', [
    ['Progress ring', 'ring', () => mk('ring')], ['Progress bar', 'bar', () => mk('bar', { y: 300 })], ['Battery', 'battery', () => mk('battery', { y: 300 })],
  ]],
  ['Graphics', [
    ['Shape', 'shape', () => mk('shape')], ['Icon', 'star', () => mk('icon', { y: 230 })], ['Image / GIF', 'image', () => mk('image')],
    ['Text', 'text', () => mk('text', { name: 'Text', source: 'text', text: 'HT33', size: 18, weight: '600', ls: 3, y: 110 })],
    ['Curved text', 'rotate', () => mk('text', { name: 'Curved text', source: 'text', text: 'FACE STUDIO', layout: 'arc', arcR: 150, size: 14, weight: '700', ls: 3 })],
    ['Group', 'group', () => mk('group')], ['Background', 'image', () => mk('background', { locked: false })],
  ]],
];
function buildPalette() {
  const root = $('#palette'), q = ($('#addSearch').value || '').toLowerCase(); root.innerHTML = '';
  const add = (title, items, preset) => {
    const shown = items.filter(([l]) => !q || l.toLowerCase().includes(q)); if (!shown.length) return;
    const g = el('div', { class: 'pg' }, el('b', { text: title }), el('div', { class: 'pgrid' }));
    for (const [label, icon, fn] of shown) { const b = el('button', { class: 'pi' + (preset ? ' preset' : ''), html: ic(icon) + esc(label) }); b.onclick = () => addElement(fn()); $('.pgrid', g).append(b); }
    root.append(g);
  };
  add('Building blocks', PRESETS, true);
  for (const [g, items] of PALETTE) add(g, items);
}

/* =========================================================================
   Layers panel
   ========================================================================= */
let dragRow = null;
function refreshLayers() {
  const root = $('#layers'); root.innerHTML = '';
  let n = 0;
  const row = (e, depth, list, parent) => {
    n++;
    const T = TYPES[e.type], isG = e.type === 'group', open = state.expanded.has(e.id);
    const r = el('div', { class: 'layer' + (state.sel.includes(e.id) ? ' sel' : '') + (e.visible ? '' : ' hidden'), draggable: 'true', style: { '--d': depth } });
    const badges = [];
    if (isDynamic(e) && !isG) badges.push('<span class="badge live" title="Changes with time or data">LIVE</span>');
    if (Object.keys(e.fx || {}).length || e.showIf) badges.push('<span class="badge fx" title="Driven by formulas">ƒ</span>');
    if ((e.anims || []).some(a => a.on)) badges.push('<span class="badge an" title="Animated">ANIM</span>');
    r.innerHTML = `${isG ? `<button class="caret ${open ? 'open' : ''}">${ic('chev-right')}</button>` : '<span class="caret"></span>'}<span class="lt">${ic(T.icon)}</span><span class="lname"></span>${badges.join('')}
      <button class="lb ${e.locked ? 'act' : ''}" data-a="lock" title="Lock">${ic(e.locked ? 'lock' : 'unlock')}</button>
      <button class="lb ${!e.visible ? 'act' : ''}" data-a="eye" title="Show / hide">${ic(e.visible ? 'eye' : 'eye-off')}</button>`;
    $('.lname', r).textContent = e.name;
    r.onclick = ev => {
      const a = ev.target.closest('[data-a]')?.dataset.a;
      if (ev.target.closest('.caret') && isG) { open ? state.expanded.delete(e.id) : state.expanded.add(e.id); refreshLayers(); return; }
      if (a === 'lock') { e.locked = !e.locked; commit(); refreshLayers(); buildInspector(); return; }
      if (a === 'eye') { e.visible = !e.visible; commit(); markDirty(); refreshLayers(); return; }
      if (ev.shiftKey || ev.ctrlKey || ev.metaKey) select(e.id, { toggle: true }); else select(e.id);
    };
    r.oncontextmenu = ev => { ev.preventDefault(); if (!state.sel.includes(e.id)) select(e.id); layerMenu({ x: ev.clientX, y: ev.clientY }); };
    r.ondblclick = ev => {
      if (ev.target.closest('[data-a]') || ev.target.closest('.caret')) return;
      const span = $('.lname', r), inp = el('input', { value: e.name }); span.innerHTML = ''; span.append(inp); inp.focus(); inp.select();
      const done = () => { e.name = inp.value.trim() || e.name; commit(); refreshLayers(); buildInspector(); };
      inp.onblur = done; inp.onkeydown = k => { k.stopPropagation(); if (k.key === 'Enter') inp.blur(); if (k.key === 'Escape') { inp.value = e.name; inp.blur(); } };
    };
    r.ondragstart = ev => { dragRow = e.id; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', e.id); };
    r.ondragend = () => { dragRow = null; $$('.layer', root).forEach(x => x.classList.remove('drop-above', 'drop-below', 'drop-in')); };
    const zone = ev => { const b = r.getBoundingClientRect(), y = (ev.clientY - b.top) / b.height; return isG && y > 0.28 && y < 0.72 ? 'in' : y < 0.5 ? 'above' : 'below'; };
    r.ondragover = ev => { if (!dragRow || dragRow === e.id) return; if (ancestors(e.id).some(a => a.id === dragRow)) return; ev.preventDefault();
      const z = zone(ev); r.classList.toggle('drop-above', z === 'above'); r.classList.toggle('drop-below', z === 'below'); r.classList.toggle('drop-in', z === 'in'); };
    r.ondragleave = () => r.classList.remove('drop-above', 'drop-below', 'drop-in');
    r.ondrop = ev => {
      ev.preventDefault(); if (!dragRow || dragRow === e.id) return;
      const z = zone(ev), src = findEl(dragRow); if (!src) return;
      if (src.el.type === 'background' && (z === 'in' || parent)) { toast('Keep the background at the top level', 'err'); return; }
      // keep the element where it is on screen
      const wm0 = state.wm.get(src.el.id), worldPos = wm0 ? { x: wm0.e, y: wm0.f } : null;
      src.list.splice(src.list.indexOf(src.el), 1);
      let target, newParent;
      if (z === 'in') { e.children.push(src.el); state.expanded.add(e.id); newParent = e; }
      else { target = findEl(e.id); const i = target.list.indexOf(e); target.list.splice(z === 'above' ? i + 1 : i, 0, src.el); newParent = target.parent; }
      if (worldPos) { const pm = newParent ? state.wm.get(newParent.id) : new DOMMatrix(); const p = (pm || new DOMMatrix()).inverse().transformPoint(new DOMPoint(worldPos.x, worldPos.y)); src.el.x = round1(p.x); src.el.y = round1(p.y); }
      dragRow = null; commit(); markDirty(); refreshLayers();
    };
    root.append(r);
    if (isG && open) for (let i = e.children.length - 1; i >= 0; i--) row(e.children[i], depth + 1, e.children, e);
  };
  const els = proj().elements;
  for (let i = els.length - 1; i >= 0; i--) row(els[i], 0, els, null);
  if (!els.length) root.append(el('div', { class: 'empty', text: 'No layers yet. Add an element or open a template.' }));
  $('#layerCount').textContent = n;
  let live = 0; walk(els, e => { if (e.type !== 'group' && isDynamic(e)) live++; });
  $('#stInfo').textContent = `${n} layers · ${live} live`;
}
function layerMenu(at) {
  const e = sel(); if (!e) return;
  menu(null, [
    { label: 'Duplicate', icon: 'copy', kbd: 'Ctrl D', onClick: () => duplicateSel() },
    { label: 'Group selection', icon: 'group', kbd: 'Ctrl G', onClick: groupSel },
    { label: 'Ungroup', icon: 'ungroup', kbd: 'Ctrl ⇧ G', disabled: e.type !== 'group', onClick: ungroupSel },
    '-',
    { label: 'Bring forward', icon: 'chev-up', kbd: ']', onClick: () => moveLayer(1) }, { label: 'Send backward', icon: 'chev-down', kbd: '[', onClick: () => moveLayer(-1) },
    '-',
    { label: 'Copy style', icon: 'palette', onClick: () => { state.styleClip = { type: e.type, props: styleOf(e) }; toast('Style copied'); } },
    { label: 'Paste style', icon: 'wand', disabled: !state.styleClip, onClick: () => { for (const id of state.sel) { const t = byId(id); if (t && t.type === state.styleClip.type) Object.assign(t, deep(state.styleClip.props)); } commit(); invalidateAll(); buildInspector(); } },
    '-',
    { label: e.locked ? 'Unlock' : 'Lock', icon: e.locked ? 'unlock' : 'lock', onClick: () => { e.locked = !e.locked; commit(); refreshLayers(); } },
    { label: e.visible ? 'Hide' : 'Show', icon: e.visible ? 'eye-off' : 'eye', kbd: 'H', onClick: () => { e.visible = !e.visible; commit(); refreshLayers(); markDirty(); } },
    { label: 'Delete', icon: 'trash', kbd: 'Del', danger: true, onClick: deleteSel },
  ], { at });
}
const NON_STYLE = new Set(['id', 'name', 'x', 'y', 'visible', 'locked', 'children', 'source', 'text', 'expr', 'anims', 'fx', 'showIf']);
function styleOf(e) { const o = {}; for (const [k, v] of Object.entries(e)) if (!NON_STYLE.has(k)) o[k] = deep(v); return o; }

/* =========================================================================
   Inspector
   ========================================================================= */
let insControls = new Map();
function buildInspector() {
  const box = $('#inspector'), scroll = box.parentElement.scrollTop;
  box.innerHTML = ''; insControls = new Map();
  if (state.sel.length > 1) { buildMultiPanel(box); return; }
  const e = sel();
  if (!e) { buildFacePanel(box); return; }
  const T = TYPES[e.type];
  const head = el('div', { class: 'ins-head' });
  const title = el('div', { class: 'ins-title', html: `<span class="tic">${ic(T.icon, 'big')}</span><input spellcheck="false">` });
  const name = $('input', title); name.value = e.name; name.title = T.label;
  name.oninput = () => { e.name = name.value; refreshLayers(); commit(); };
  name.onkeydown = ev => ev.stopPropagation();
  const more = el('button', { class: 'ib', title: 'More', html: ic('more') }); more.onclick = () => layerMenu(null) || menu(more, [], {});
  more.onclick = () => { const r = more.getBoundingClientRect(); layerMenu({ x: r.left - 180, y: r.bottom + 4 }); };
  const dup = el('button', { class: 'ib', title: 'Duplicate (Ctrl+D)', html: ic('copy') }); dup.onclick = () => duplicateSel();
  const del = el('button', { class: 'ib', title: 'Delete', html: ic('trash') }); del.onclick = deleteSel;
  title.append(dup, del, more);
  const hasFx = Object.keys(e.fx || {}).length || e.showIf, hasAn = (e.anims || []).some(a => a.on);
  const tabs = el('div', { class: 'itabs' });
  for (const [k, l, icn, dot] of [['style', 'Style', 'sliders'], ['anim', 'Animate', 'anim', hasAn], ['logic', 'Logic', 'fx', hasFx]]) {
    const b = el('button', { class: state.itab === k ? 'on' : '', html: `${ic(icn)}${l}${dot ? '<span class="dot"></span>' : ''}` });
    b.onclick = () => { state.itab = k; buildInspector(); }; tabs.append(b);
  }
  head.append(title, tabs); box.append(head);
  if (state.itab === 'anim') buildAnimTab(box, e);
  else if (state.itab === 'logic') buildLogicTab(box, e);
  else buildStyleTab(box, e);
  box.parentElement.scrollTop = scroll;
}
function section(box, title, closed, key) {
  const k = key || title, isClosed = SEC_STATE[k] ?? closed;
  const s = el('div', { class: 'sec' + (isClosed ? ' closed' : '') }, el('button', { class: 'sh', html: `<span>${esc(title)}</span>${ic('chev-down')}` }), el('div', { class: 'sb' }));
  $('.sh', s).onclick = () => { s.classList.toggle('closed'); SEC_STATE[k] = s.classList.contains('closed'); };
  box.append(s); return $('.sb', s);
}
const SEC_STATE = {};
function buildStyleTab(box, e) {
  const T = TYPES[e.type];
  let body = null;
  for (const p of T.props) {
    if (p.t === 'head') { body = section(box, p.l, p.closed, e.type + ':' + p.l); continue; }
    if (p.when && !p.when(e)) continue;
    if (!body) body = section(box, 'Properties');
    body.append(propRow(e, p));
  }
  if (e.type !== 'background') {
    body = section(box, 'Position', false, 'pos');
    const al = el('div', { class: 'btnrow' });
    for (const [a, icn, t] of [['cx', 'al-hc', 'Centre horizontally'], ['cy', 'al-vc', 'Centre vertically'], ['cc', 'target', 'Centre on the watch']]) {
      const b = el('button', { class: 'tbtn', title: t, html: ic(icn) }); b.onclick = () => alignToFace(a); al.append(b);
    }
    body.append(al);
    body.append(propRow(e, R('x', 'X', -100, 460, 0.5)), propRow(e, R('y', 'Y', -100, 460, 0.5)), polarRow(e));
    if (T.rotatable || e.type === 'group') body.append(propRow(e, A('rot', 'Rotation')));
    body.append(propRow(e, R('scale', 'Scale', 0.05, 4, 0.01)));
    body = section(box, 'Layer & effects', true, 'fx');
    body.append(propRow(e, R('opacity', 'Opacity', 0, 1, 0.01)), propRow(e, S('blend', 'Blend', BLENDS)));
    body.append(propRow(e, B('shadow', 'Drop shadow', { rebuild: true })));
    if (e.shadow) body.append(propRow(e, C('shColor', 'Shadow colour')), propRow(e, R('shBlur', 'Shadow blur', 0, 40, 0.5)), propRow(e, R('shX', 'Shadow X', -30, 30, 0.5)), propRow(e, R('shY', 'Shadow Y', -30, 30, 0.5)));
    body.append(propRow(e, R('blur', 'Blur', 0, 20, 0.25)), propRow(e, R('hueShift', 'Hue shift', -180, 180, 1, { unit: '°' })));
    const n = el('div', { class: 'note', html: isDynamic(e) ? `<b>Live on the watch.</b> ${watchRouteNote(e)}` : '<b>Static.</b> Drawn into the background image of the watch file.' });
    body.append(n);
  } else {
    body = section(box, 'Layer', true, 'bglayer');
    body.append(propRow(e, R('opacity', 'Opacity', 0, 1, 0.01)), propRow(e, B('locked', 'Locked (click-through)')));
  }
}
function watchRouteNote(e) {
  if ((e.anims || []).some(a => a.on)) return 'Exported as an animation strip the watch loops.';
  if (Object.keys(e.fx || {}).length || e.showIf) return 'Formulas don’t run on the watch. It gets a snapshot.';
  if (e.type === 'text') return NATIVE_TEXT[e.source] || NATIVE_LIST[e.source] || ['time_hms', 'wd_date'].includes(e.source) ? 'The watch draws it from digit images.' : 'This source has no watch equivalent, so it’s frozen.';
  if (e.type === 'hand') return HAND_NATIVE[e.source] && Math.abs(e.sweep - 360) < 0.5 && !e.steps ? 'The watch rotates it.' : PROGRESS_TYPE[e.source] != null ? 'Exported as 11 positions picked by the sensor value.' : HAND_SRC[e.source]?.data ? 'This sensor has no confirmed progress source on the watch yet, so it’s frozen.' : 'Retrograde and stepped time hands are preview-only. The watch gets a snapshot.';
  if (e.type === 'ring' || e.type === 'bar') return PROGRESS_TYPE[e.source] != null ? 'Exported as 11 progress images.' : 'This source isn’t available on the watch, so it’s frozen.';
  return 'Exported as images the watch switches between.';
}
function alignToFace(a) {
  for (const id of state.sel) {
    const e = byId(id); if (!e || e.locked) continue;
    const m = state.wm.get(id); if (!m) continue;
    const wx = a === 'cy' ? m.e : CX, wy = a === 'cx' ? m.f : CY;
    const p = worldToParent(id, wx, wy); e.x = round1(p.x); e.y = round1(p.y);
  }
  markDirty(); syncInspector(); commit();
}
function polarRow(e) {
  const wrap = el('div', { class: 'row' }, el('label', { text: 'Polar ∠ / r', title: 'Angle clockwise from 12 o’clock and distance from the centre' }));
  const m = state.wm.get(e.id), wx = m ? m.e : e.x, wy = m ? m.f : e.y;
  const ang = Math.round((Math.atan2(wx - CX, -(wy - CY)) / D2R + 360) % 360), rad = Math.round(Math.hypot(wx - CX, wy - CY));
  let a = ang, r = rad;
  const apply = () => { const ar = a * D2R, p = worldToParent(e.id, CX + Math.sin(ar) * r, CY - Math.cos(ar) * r); e.x = round1(p.x); e.y = round1(p.y); markDirty(); commit(); syncInspector(['_ang', '_rad']); };
  const af = NumField({ value: ang, step: 1, unit: '°', onInput: v => { a = v; apply(); } }), rf = NumField({ value: rad, step: 1, unit: 'px', onInput: v => { r = v; apply(); } });
  af.style.flex = rf.style.flex = '1'; af.style.width = rf.style.width = 'auto';
  insControls.set('_ang', { set: v => af.set(v) }); insControls.set('_rad', { set: v => rf.set(v) });
  wrap.append(el('div', { class: 'ctl' }, af, rf));
  return wrap;
}
function setProp(e, k, v, opts = {}) {
  e[k] = v;
  if (e.type === 'background') BG_CACHE.delete(e.id);
  if (k === 'font' || k === 'numFont') ensureFont(v);
  markDirty(); commit();
  if (opts.rebuild) { buildInspector(); refreshLayers(); }
}
function propRow(e, p) {
  if (p.t === 'note') return el('div', { class: 'note', html: p.html });
  if (p.t === 'action') { const b = el('button', { class: 'tbtn', text: p.label }); b.onclick = () => { p.fn(e); markDirty(); commit(); buildInspector(); }; return el('div', { class: 'row' }, el('label', { text: p.l }), el('div', { class: 'ctl' }, b)); }
  const row = el('div', { class: 'row' }), lab = el('label', { text: p.l, title: p.hint || p.l }), ctl = el('div', { class: 'ctl' });
  row.append(lab, ctl);
  const k = p.k, v = e[k];
  const fxOn = p.fx && e.fx && e.fx[k] != null;
  if (fxOn) { ctl.append(formulaInput(e, k)); }
  else switch (p.t) {
    case 'range': {
      const c = rangeCtl(v, p.min, p.max, p.step, nv => setProp(e, k, nv), p.unit, nv => { if (p.rebuild) setProp(e, k, nv, { rebuild: true }); });
      c.nf.scrubFrom(lab); lab.classList.add('scrub');
      ctl.append(c); insControls.set(k, c); break;
    }
    case 'angle': { const c = AngleDial({ value: v, onInput: nv => setProp(e, k, nv) }); ctl.append(c); insControls.set(k, c); break; }
    case 'color': { const c = ColorButton({ value: v, onInput: nv => setProp(e, k, nv) }); ctl.append(c); insControls.set(k, c); break; }
    case 'paint': { const c = PaintButton({ value: v, allowNone: p.allowNone, onInput: nv => setProp(e, k, nv) }); ctl.append(c); insControls.set(k, c); break; }
    case 'select': {
      const c = Select({ value: v, options: p.opts, groups: p.groups, search: p.search, onChange: nv => setProp(e, k, nv, { rebuild: p.rebuild || !!p.groups }) });
      ctl.append(c); insControls.set(k, c); break;
    }
    case 'seg': { const c = Segmented({ value: v, options: p.opts, small: true, onChange: nv => setProp(e, k, nv, { rebuild: p.rebuild }) }); ctl.append(c); break; }
    case 'bool': { const c = Toggle({ value: v, onChange: nv => setProp(e, k, nv, { rebuild: p.rebuild }) }); ctl.append(c); insControls.set(k, c); break; }
    case 'text': {
      const multi = p.multiline || String(v || '').includes('\n');
      const inp = multi ? el('textarea', { class: 'ta' + (p.code ? ' code' : ''), rows: 2, spellcheck: 'false' }) : el('input', { class: 'inp' + (p.code ? ' code' : ''), spellcheck: 'false' });
      inp.value = v ?? '';
      const err = el('div', { class: 'errmsg' });
      const check = () => { const m = p.code ? FX.check(inp.value || '0') : FX.checkTemplate(inp.value); inp.classList.toggle('err', !!m); err.textContent = m ? '⚠ ' + m : ''; };
      inp.oninput = () => { setProp(e, k, inp.value); check(); };
      inp.onkeydown = ev => ev.stopPropagation();
      check();
      const wrapc = el('div', { style: { display: 'grid', gap: '4px', width: '100%' } }, inp, err);
      if (p.formulaHint) wrapc.append(el('div', { class: 'hint', html: 'Put formulas between <b>$</b> signs, e.g. <code>$hh$:$mm$</code> or <code>$if(bat&lt;20,"LOW","OK")$</code>. The Logic tab lists every variable.' }));
      if (p.hint) wrapc.append(el('div', { class: 'hint', text: p.hint }));
      ctl.append(wrapc); break;
    }
    case 'font': {
      const c = Select({ value: v, groups: fontOptions(), search: true, fontPreview: true, onChange: nv => setProp(e, k, nv, { rebuild: true }) });
      const up = el('button', { class: 'ib', title: 'Upload a font (TTF, OTF, WOFF)', html: ic('upload') });
      up.onclick = () => pickFiles('.ttf,.otf,.woff,.woff2', async fs => { const id = await addAssetFromFile(fs[0]); state.assets[id].keep = true; setProp(e, k, state.assets[id].family, { rebuild: true }); toast('Font added: ' + fs[0].name, 'ok'); });
      ctl.append(c, up); break;
    }
    case 'asset': ctl.append(assetPicker(e, k, p)); row.classList.add('full'); lab.style.display = 'none'; break;
    case 'iconpick': {
      const g = el('div', { class: 'icgrid' });
      for (const [name, d] of Object.entries(ICONS)) { const b = el('button', { class: name === v ? 'on' : '', title: name, html: `<svg viewBox="0 0 24 24"><path d="${d}" fill-rule="evenodd"/></svg>` }); b.onclick = () => setProp(e, k, name, { rebuild: true }); g.append(b); }
      row.classList.add('full'); lab.style.display = 'none'; ctl.append(g); break;
    }
  }
  if (p.fx) {
    const b = el('button', { class: 'fxb' + (fxOn ? ' on' : ''), title: fxOn ? 'Remove formula' : 'Drive with a formula', html: ic('fx') });
    b.onclick = () => {
      e.fx = e.fx || {};
      if (fxOn) delete e.fx[k]; else e.fx[k] = defaultFormula(e, k);
      commit(); markDirty(); buildInspector(); refreshLayers();
    };
    lab.prepend(b);
  }
  return row;
}
function defaultFormula(e, k) {
  const v = e[k];
  if (typeof v === 'boolean') return 'bat < 20';
  if (typeof v === 'number') return k === 'rot' ? 'secf * 6' : k === 'opacity' ? 'wave(2)' : String(v);
  if (typeof v === 'string' && v[0] === '#') return `if(bat < 20, '#ff3b30', '${v}')`;
  return `'${v ?? ''}'`;
}
function formulaInput(e, k) {
  const inp = el('input', { class: 'inp code', spellcheck: 'false', value: e.fx[k] });
  const err = el('div', { class: 'errmsg' });
  const check = () => { const m = FX.check(inp.value || '0') || FX_ERRORS.get(e.id + ':' + k); inp.classList.toggle('err', !!m); err.textContent = m ? '⚠ ' + m : ''; };
  inp.oninput = () => { e.fx[k] = inp.value; markDirty(); commit(); setTimeout(check, 60); };
  inp.onkeydown = ev => ev.stopPropagation();
  setTimeout(check, 60);
  return el('div', { style: { display: 'grid', gap: '3px', width: '100%' } }, inp, err);
}
function assetPicker(e, k, p) {
  const a = e[k] && state.assets[e[k]];
  const wrap = el('div', { class: 'asset' });
  if (a) { const t = el('img', { class: 'thumb', src: a.data }); wrap.append(t); }
  const info = el('div', { style: { flex: '1', minWidth: '0', display: 'grid' } }, el('b', { text: a ? a.name : p.l, style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: '500' } }),
    el('span', { class: 'hint', text: a ? (a.kind === 'gif' ? (assetRuntime(e[k])?.gif?.frames.length || '?') + ' frames · animated' : 'Image') : (p.hint || 'PNG, JPG, WebP or animated GIF') }));
  const pick = el('button', { class: 'tbtn', html: ic('upload') + (a ? 'Replace' : 'Choose') });
  pick.onclick = () => {
    const imgs = Object.entries(state.assets).filter(([, x]) => x.kind !== 'font');
    const choose = id => { setProp(e, k, id, { rebuild: true }); if (e.type === 'image') { const d = assetDrawable(id, 0); if (d) { e.h = round1(e.w * d.h / d.w); markDirty(); } } };
    if (!imgs.length) { pickFiles('image/*', async fs => choose(await addAssetFromFile(fs[0]))); return; }
    menu(pick, [{ label: 'Upload a file…', icon: 'upload', onClick: () => pickFiles('image/*', async fs => choose(await addAssetFromFile(fs[0]))) }, '-', { head: 'Already in this project' },
      ...imgs.slice(-12).reverse().map(([id, x]) => ({ label: x.name, icon: x.kind === 'gif' ? 'anim' : 'image', sub: x.kind === 'gif' ? 'Animated GIF' : '', onClick: () => choose(id) }))], { align: 'right' });
  };
  wrap.append(info, pick);
  if (a) { const rm = el('button', { class: 'ib', title: 'Remove', html: ic('close') }); rm.onclick = () => setProp(e, k, null, { rebuild: true }); wrap.append(rm); }
  return wrap;
}
function pickFiles(accept, cb, multiple) {
  const i = el('input', { type: 'file', accept, multiple: multiple || null });
  i.onchange = () => { if (i.files.length) cb([...i.files]); }; i.click();
}
function syncInspector(skip = []) {
  const e = sel(); if (!e) return;
  for (const [k, c] of insControls) {
    if (skip.includes(k)) continue;
    if (k === '_ang' || k === '_rad') { const m = state.wm.get(e.id); if (!m) continue; c.set(k === '_ang' ? Math.round((Math.atan2(m.e - CX, -(m.f - CY)) / D2R + 360) % 360) : Math.round(Math.hypot(m.e - CX, m.f - CY))); continue; }
    if (e[k] !== undefined && c.set) c.set(e[k]);
  }
}

/* ---------- Animate tab ---------- */
function buildAnimTab(box, e) {
  const body = section(box, 'Animations', false, 'anims');
  e.anims = e.anims || [];
  if (!e.anims.length) body.append(el('div', { class: 'empty-anim', html: `${ic('anim', 'big')}<div style="margin-top:6px">No animations yet.</div><div class="hint">Stack as many as you like. They loop together.</div>` }));
  e.anims.forEach((a, i) => {
    const card = el('div', { class: 'acard' + (a.on ? '' : ' off') });
    const typeSel = Select({ value: a.type, options: Object.entries(ANIM_TYPES).map(([k2, d]) => [k2, d.l]), onChange: v => { a.type = v; a.amt = ANIM_TYPES[v].amt[1]; commit(); markDirty(); buildInspector(); } });
    const tg = Toggle({ value: a.on, onChange: v => { a.on = v; commit(); markDirty(); buildInspector(); refreshLayers(); } });
    const rm = el('button', { class: 'ib sm', title: 'Remove', html: ic('trash') }); rm.onclick = () => { e.anims.splice(i, 1); commit(); markDirty(); buildInspector(); refreshLayers(); };
    card.append(el('div', { class: 'acard-h' }, tg, typeSel, rm));
    const def = ANIM_TYPES[a.type];
    const r = (label, key, min, max, step, unit) => { const rw = el('div', { class: 'row' }, el('label', { text: label })); const c = rangeCtl(a[key], min, max, step, v => { a[key] = v; markDirty(); commit(); }, unit); c.nf.scrubFrom($('label', rw)); $('label', rw).classList.add('scrub'); rw.append(el('div', { class: 'ctl' }, c)); return rw; };
    card.append(r(def.amt[0], 'amt', def.amt[2], def.amt[3], def.amt[4]), r('Duration', 'dur', 100, 10000, 50, 'ms'), r('Delay', 'delay', 0, 5000, 50, 'ms'));
    const er = el('div', { class: 'row' }, el('label', { text: 'Easing' }), el('div', { class: 'ctl' }, Select({ value: a.ease, options: EASE_OPTS, onChange: v => { a.ease = v; markDirty(); commit(); } })));
    const lr = el('div', { class: 'row' }, el('label', { text: 'Repeat' }), el('div', { class: 'ctl' }, Segmented({ value: a.loop, small: true, options: [['loop', 'Loop'], ['pingpong', 'Ping-pong'], ['once', 'Once']], onChange: v => { a.loop = v; markDirty(); commit(); } })));
    card.append(er, lr);
    body.append(card);
  });
  const add = el('button', { class: 'tbtn', html: ic('plus') + 'Add animation', style: { justifyContent: 'center' } });
  add.onclick = () => menu(add, Object.entries(ANIM_TYPES).map(([k2, d]) => ({ label: d.l, icon: 'anim', onClick: () => { e.anims.push(newAnim(k2)); commit(); markDirty(); buildInspector(); refreshLayers(); } })));
  body.append(add);
  body.append(el('div', { class: 'note', html: `<b>On the watch</b> animated layers become a frame strip (up to the frame limit you set when exporting). Keep them small for smooth playback. Animations play while ${ic('play')} is on in the time bar.` }));
}
/* ---------- Logic tab ---------- */
function buildLogicTab(box, e) {
  let body = section(box, 'Show only when', false, 'showif');
  const inp = el('input', { class: 'inp code', spellcheck: 'false', placeholder: 'Always shown. Try: bat < 20', value: e.showIf || '' });
  const err = el('div', { class: 'errmsg' });
  const check = () => { const m = inp.value ? FX.check(inp.value) : null; inp.classList.toggle('err', !!m); err.textContent = m ? '⚠ ' + m : ''; };
  inp.oninput = () => { e.showIf = inp.value.trim(); markDirty(); commit(); check(); refreshLayers(); };
  inp.onkeydown = ev => ev.stopPropagation(); check();
  body.append(inp, err, el('div', { class: 'hint', html: 'Examples: <code>h &gt;= 20 || h &lt; 7</code> (night) · <code>blink(1)</code> · <code>steps &gt;= stepgoal</code>' }));
  body = section(box, 'Property formulas', false, 'pfx');
  const keys = Object.keys(e.fx || {});
  if (!keys.length) body.append(el('div', { class: 'hint', html: `Any number, colour or switch can follow a formula. Click ${ic('fx')} next to a property on the Style tab, or add one here.` }));
  for (const k of keys) {
    const rm = el('button', { class: 'ib sm', title: 'Remove', html: ic('close') }); rm.onclick = () => { delete e.fx[k]; commit(); markDirty(); buildInspector(); refreshLayers(); };
    body.append(el('div', { class: 'row' }, el('label', { text: k }), el('div', { class: 'ctl' }, formulaInput(e, k), rm)));
  }
  const avail = allFxProps(e).filter(p => !(e.fx || {})[p.k]);
  const add = Select({ value: '', placeholder: 'Add a formula to…', options: avail.map(p => [p.k, p.l]), onChange: k => { e.fx = e.fx || {}; e.fx[k] = defaultFormula(e, k); commit(); markDirty(); buildInspector(); refreshLayers(); } });
  body.append(add);
  body = section(box, 'Variables', true, 'vars');
  const vl = el('div', { class: 'fxlist' });
  const glob = (proj().globals || []).map(g => [g.name, 'global ' + g.type]);
  for (const [n, d] of [...FX_VARS, ...glob]) { const c = el('span', { class: 'chip', title: d, text: n }); c.onclick = () => { navigator.clipboard?.writeText(n); toast('Copied ' + n); }; vl.append(c); }
  body.append(vl, el('div', { class: 'hint', text: 'Click to copy. Live values come from the clock and the Data panel.' }));
  body = section(box, 'Functions', true, 'funcs');
  const fl = el('div', { style: { display: 'grid', gap: '4px' } });
  for (const [n, d] of FX_FUNCS) fl.append(el('div', { class: 'hint', html: `<code style="color:#c4a5ff">${esc(n)}</code> ${esc(d)}` }));
  body.append(fl);
}
function allFxProps(e) {
  const out = [];
  for (const p of TYPES[e.type].props) if (p.fx && p.k) out.push(p);
  out.push(R('x', 'X', 0, 0), R('y', 'Y', 0, 0), A('rot', 'Rotation'), R('scale', 'Scale', 0, 0), R('opacity', 'Opacity', 0, 0), R('hueShift', 'Hue shift', 0, 0), R('blur', 'Blur', 0, 0));
  return out;
}

/* ---------- multi-select & face panels ---------- */
function buildMultiPanel(box) {
  box.append(el('div', { class: 'ins-head' }, el('div', { class: 'ins-title', html: `<span class="tic">${ic('layers', 'big')}</span><b style="flex:1">${state.sel.length} layers selected</b>` })));
  let body = section(box, 'Arrange', false, 'arr');
  const al = el('div', { class: 'btnrow' });
  for (const [a, icn, t] of [['l', 'al-left', 'Align left'], ['hc', 'al-hc', 'Align centres'], ['r', 'al-right', 'Align right'], ['t', 'al-top', 'Align top'], ['vc', 'al-vc', 'Align middles'], ['b', 'al-bottom', 'Align bottom'], ['dh', 'dist-h', 'Distribute horizontally'], ['dv', 'dist-v', 'Distribute vertically']]) {
    const b = el('button', { class: 'ib', title: t, html: ic(icn) }); b.onclick = () => alignMany(a); al.append(b);
  }
  body.append(al);
  const gr = el('div', { class: 'btnrow' });
  const g = el('button', { class: 'tbtn', html: ic('group') + 'Group' }); g.onclick = groupSel;
  const d = el('button', { class: 'tbtn', html: ic('copy') + 'Duplicate' }); d.onclick = () => duplicateSel();
  const x = el('button', { class: 'tbtn', html: ic('trash') + 'Delete' }); x.onclick = deleteSel;
  gr.append(g, d, x); body.append(gr);
  body.append(el('div', { class: 'hint', text: 'Drag any selected layer on the watch to move them together. Shift-click to add or remove layers.' }));
}
function alignMany(mode) {
  const ids = state.sel.filter(id => !byId(id)?.locked), boxes = ids.map(id => ({ id, b: worldBounds([id]) })).filter(x => x.b);
  if (boxes.length < 2) return;
  const all = worldBounds(ids);
  const moveWorld = (id, dx, dy) => { const e = byId(id), d = worldDeltaToParent(id, dx, dy); e.x = round1(e.x + d.dx); e.y = round1(e.y + d.dy); };
  if (mode === 'dh' || mode === 'dv') {
    const h = mode === 'dh', sorted = [...boxes].sort((a, b) => h ? a.b.x - b.b.x : a.b.y - b.b.y);
    const first = sorted[0].b, last = sorted[sorted.length - 1].b;
    const c0 = h ? first.x + first.w / 2 : first.y + first.h / 2, c1 = h ? last.x + last.w / 2 : last.y + last.h / 2;
    sorted.forEach((s, i) => { const target = c0 + (c1 - c0) * i / (sorted.length - 1), cur = h ? s.b.x + s.b.w / 2 : s.b.y + s.b.h / 2; moveWorld(s.id, h ? target - cur : 0, h ? 0 : target - cur); });
  } else for (const { id, b } of boxes) {
    const dx = mode === 'l' ? all.x - b.x : mode === 'r' ? all.x + all.w - b.x - b.w : mode === 'hc' ? all.x + all.w / 2 - b.x - b.w / 2 : 0;
    const dy = mode === 't' ? all.y - b.y : mode === 'b' ? all.y + all.h - b.y - b.h : mode === 'vc' ? all.y + all.h / 2 - b.y - b.h / 2 : 0;
    moveWorld(id, dx, dy);
  }
  markDirty(); commit();
}
function buildFacePanel(box) {
  const p = proj(), d = p.sim;
  box.append(el('div', { class: 'ins-head' }, el('div', { class: 'ins-title', html: `<span class="tic">${ic('watch', 'big')}</span><b style="flex:1">Face settings</b>` })));
  let body = section(box, 'Sensor data (preview)', false, 'sim');
  const items = [['steps', 'Steps', 0, 40000, 1], ['stepGoal', 'Step goal', 1000, 40000, 100], ['heart', 'Heart rate', 30, 220, 1], ['kcal', 'Calories', 0, 2000, 0.1],
    ['kcalGoal', 'Calorie goal', 50, 2000, 10], ['dist', 'Distance km', 0, 50, 0.1], ['distGoal', 'Distance goal', 1, 50, 0.5], ['battery', 'Battery %', 0, 100, 1],
    ['temp', 'Temperature', -30, 50, 1], ['spo2', 'Blood oxygen', 70, 100, 1]];
  for (const [k, l, mn, mx, st] of items) {
    const rw = el('div', { class: 'row' }, el('label', { text: l }));
    const c = rangeCtl(d[k], mn, mx, st, v => { d[k] = v; markDirty(); commit(); });
    c.nf.scrubFrom($('label', rw)); $('label', rw).classList.add('scrub'); rw.append(el('div', { class: 'ctl' }, c)); body.append(rw);
  }
  body.append(el('div', { class: 'row' }, el('label', { text: 'Weather' }), el('div', { class: 'ctl' }, Select({ value: d.weather, options: WEATHER.map(w => [w, w]), onChange: v => { d.weather = v; markDirty(); commit(); } }))));
  const rb = el('div', { class: 'btnrow' });
  for (const [l, fn] of [['Library sample', () => Object.assign(d, deep(DEFAULT_SIM))], ['Low battery', () => { d.battery = 12; }], ['Goals met', () => { d.steps = d.stepGoal; d.kcal = d.kcalGoal; d.dist = d.distGoal; }]]) {
    const b = el('button', { class: 'tbtn', text: l }); b.onclick = () => { fn(); commit(); markDirty(); buildInspector(); }; rb.append(b);
  }
  body.append(rb);
  body = section(box, 'Global variables', false, 'globals');
  body.append(el('div', { class: 'hint', html: 'Reuse one value everywhere: type its name in any formula, e.g. <code>accent</code>. Change it here and every layer that uses it updates.' }));
  (p.globals || []).forEach((g, i) => {
    const nm = el('input', { class: 'inp code', value: g.name, spellcheck: 'false', style: { width: '96px', flex: 'none' } });
    nm.onchange = () => { g.name = nm.value.replace(/[^A-Za-z0-9_]/g, '') || g.name; nm.value = g.name; commit(); markDirty(); };
    nm.onkeydown = ev => ev.stopPropagation();
    let ctl;
    if (g.type === 'color') ctl = ColorButton({ value: g.value, onInput: v => { g.value = v; markDirty(); commit(); } });
    else if (g.type === 'number') { ctl = NumField({ value: +g.value, step: 1, onInput: v => { g.value = v; markDirty(); commit(); } }); ctl.style.flex = '1'; ctl.style.width = 'auto'; }
    else if (g.type === 'bool') ctl = Toggle({ value: !!g.value, onChange: v => { g.value = v; markDirty(); commit(); } });
    else { ctl = el('input', { class: 'inp', value: g.value }); ctl.oninput = () => { g.value = ctl.value; markDirty(); commit(); }; ctl.onkeydown = ev => ev.stopPropagation(); }
    const rm = el('button', { class: 'ib sm', title: 'Remove', html: ic('close') }); rm.onclick = () => { p.globals.splice(i, 1); commit(); buildInspector(); };
    body.append(el('div', { class: 'ctl' }, nm, ctl, rm));
  });
  const ga = el('button', { class: 'tbtn', html: ic('plus') + 'Add global' });
  ga.onclick = () => menu(ga, [['color', 'Colour', '#ffffff'], ['number', 'Number', 0], ['text', 'Text', ''], ['bool', 'Switch', false]].map(([t, l, v]) => ({ label: l, icon: 'variable', onClick: () => { p.globals.push({ name: t + (p.globals.length + 1), type: t, value: v }); commit(); buildInspector(); } })));
  body.append(ga);
  body = section(box, 'Your fonts', true, 'fonts');
  const fonts = Object.entries(state.assets).filter(([, a]) => a.kind === 'font');
  if (!fonts.length) body.append(el('div', { class: 'hint', text: 'Upload TTF, OTF or WOFF files to use them in any text.' }));
  for (const [, a] of fonts) body.append(el('div', { class: 'hint', html: `<span style="font-family:'${a.family}';font-size:16px;color:var(--text)">Aa 0123</span> ${esc(a.name)}` }));
  const fu = el('button', { class: 'tbtn', html: ic('upload') + 'Upload font' });
  fu.onclick = () => pickFiles('.ttf,.otf,.woff,.woff2', async fs => { for (const f of fs) { const id = await addAssetFromFile(f); state.assets[id].keep = true; } persist(); buildInspector(); toast('Font added', 'ok'); }, true);
  body.append(fu);
  body = section(box, 'Screen', true, 'screen');
  body.append(el('div', { class: 'kv', html: '<span>Watch</span><span>HT33 · IC 568X</span><span>Screen</span><span>360 × 360 round</span><span>Format</span><span>GUI dial · lcd 3 · tool 1.5</span><span>Slots</span><span>single face</span>' }));
}

/* =========================================================================
   Canvas
   ========================================================================= */
const view = $('#view'), vctx = view.getContext('2d');
let faceCv = mkCanvas(W, H), fctx = faceCv.getContext('2d');
function quantize565(ctx, w, h) { const id = ctx.getImageData(0, 0, w, h), d = id.data; for (let i = 0; i < d.length; i += 4) { d[i] = (d[i] >> 3) * 255 / 31 | 0; d[i + 1] = (d[i + 1] >> 2) * 255 / 63 | 0; d[i + 2] = (d[i + 2] >> 3) * 255 / 31 | 0; } ctx.putImageData(id, 0, 0); }
function draw(t) {
  const dpr = window.devicePixelRatio || 1, z = state.zoom, V = state.view, exact = V.pixel || V.rgb565, k = exact ? 1 : z * dpr;
  const fw = Math.round(W * k);
  if (faceCv.width !== fw) { faceCv = mkCanvas(fw, fw); fctx = faceCv.getContext('2d'); }
  fctx.setTransform(k, 0, 0, k, 0, 0); fctx.clearRect(0, 0, W, H);
  renderFace(fctx, makeEnv(t, k), { record: true });
  if (V.rgb565) quantize565(fctx, faceCv.width, faceCv.height);
  const vw = Math.round(W * z * dpr);
  if (view.width !== vw) { view.width = view.height = vw; view.style.width = view.style.height = W * z + 'px'; }
  const g = vctx; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, vw, vw); g.imageSmoothingEnabled = !exact;
  if (V.clip) { g.fillStyle = '#0a0c10'; g.fillRect(0, 0, vw, vw); g.globalAlpha = 0.28; g.drawImage(faceCv, 0, 0, vw, vw); g.globalAlpha = 1; }
  g.save(); g.beginPath(); g.arc(vw / 2, vw / 2, vw / 2, 0, TAU); g.clip(); g.drawImage(faceCv, 0, 0, vw, vw);
  if (state.ref.on && state.ref.img) { g.globalAlpha = state.ref.alpha; if (state.ref.diff) g.globalCompositeOperation = 'difference'; g.drawImage(state.ref.img, 0, 0, vw, vw); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  g.restore();
  const s = z * dpr; g.setTransform(s, 0, 0, s, 0, 0); const px = 1 / s;
  if (V.grid) { g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = px; g.beginPath(); for (let v = 10; v < W; v += 10) { g.moveTo(v, 0); g.lineTo(v, H); g.moveTo(0, v); g.lineTo(W, v); } g.stroke(); }
  if (V.guides) { g.strokeStyle = 'rgba(110,163,255,.55)'; g.lineWidth = px; g.setLineDash([4 * px, 4 * px]); g.beginPath(); g.moveTo(CX, 0); g.lineTo(CX, H); g.moveTo(0, CY); g.lineTo(W, CY); g.stroke();
    g.beginPath(); g.arc(CX, CY, 165, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(62,224,143,.45)'; g.strokeRect(CX - 127, CY - 127, 254, 254); g.setLineDash([]); }
  for (const gd of state.guides) { g.strokeStyle = '#ff4fd8'; g.lineWidth = px; g.beginPath(); if (gd.x != null) { g.moveTo(gd.x, 0); g.lineTo(gd.x, H); } else { g.moveTo(0, gd.y); g.lineTo(W, gd.y); } g.stroke(); }
  if (state.hover && !state.sel.includes(state.hover)) drawBox(g, state.hover, px, 'rgba(255,255,255,.4)', false);
  for (const id of state.sel) { const e = byId(id); if (e && e.visible) drawBox(g, id, px, '#6ea3ff', state.sel.length === 1 && !e.locked); }
}
function drawBox(g, id, px, color, handles) {
  const m = state.wm.get(id), bb = state.boxes.get(id); if (!m || !bb) return;
  const e = byId(id);
  g.save(); g.transform(m.a, m.b, m.c, m.d, m.e, m.f);
  const sc = Math.hypot(m.a, m.b) || 1, p2 = px / sc;
  g.strokeStyle = color; g.lineWidth = 1.5 * p2; g.setLineDash(handles ? [] : [4 * p2, 3 * p2]);
  g.strokeRect(bb.x - 2 * p2, bb.y - 2 * p2, bb.w + 4 * p2, bb.h + 4 * p2); g.setLineDash([]);
  if (handles) {
    g.fillStyle = '#6ea3ff'; g.strokeStyle = '#fff'; g.lineWidth = 1.5 * p2;
    g.beginPath(); g.moveTo(-6 * p2, 0); g.lineTo(6 * p2, 0); g.moveTo(0, -6 * p2); g.lineTo(0, 6 * p2); g.stroke();
    const T = TYPES[e.type], hs = 10 * p2;
    if ((T.scaleKeys && T.scaleKeys.length) || e.type === 'group') { g.fillRect(bb.x + bb.w - hs / 2, bb.y + bb.h - hs / 2, hs, hs); g.strokeRect(bb.x + bb.w - hs / 2, bb.y + bb.h - hs / 2, hs, hs); }
    if (T.rotatable) { const ry = bb.y - 24 * p2; g.beginPath(); g.moveTo(bb.x + bb.w / 2, bb.y); g.lineTo(bb.x + bb.w / 2, ry); g.stroke(); g.beginPath(); g.arc(bb.x + bb.w / 2, ry, 6 * p2, 0, TAU); g.fill(); g.stroke(); }
  }
  g.restore();
}
function toFace(ev) { const r = view.getBoundingClientRect(); return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H }; }
function handleAt(e, p) {
  const m = state.wm.get(e.id), bb = state.boxes.get(e.id); if (!m || !bb) return null;
  const l = m.inverse().transformPoint(new DOMPoint(p.x, p.y)), sc = Math.hypot(m.a, m.b) || 1, tol = 9 / state.zoom / sc, T = TYPES[e.type];
  if (((T.scaleKeys && T.scaleKeys.length) || e.type === 'group') && Math.hypot(l.x - (bb.x + bb.w), l.y - (bb.y + bb.h)) < tol * 1.3) return 'scale';
  if (T.rotatable && Math.hypot(l.x - (bb.x + bb.w / 2), l.y - (bb.y - 24 / state.zoom / sc)) < tol * 1.3) return 'rotate';
  return null;
}
/** Picks what a click should select: the outermost group unless we're already inside it. */
function pickTarget(leaf, deep) {
  if (deep) return leaf;
  const anc = ancestors(leaf.id);
  if (!anc.length) return leaf;
  const chain = [...anc, leaf];
  // if the current selection is inside this chain, go one level deeper than it
  const cur = state.sel[state.sel.length - 1];
  const idx = chain.findIndex(x => x.id === cur);
  if (idx >= 0) return chain[Math.min(idx, chain.length - 1)];
  const curAnc = cur ? ancestors(cur).map(a => a.id) : [];
  for (let i = chain.length - 2; i >= 0; i--) if (curAnc.includes(chain[i].id)) return chain[i + 1];
  return chain[0];
}
view.addEventListener('pointerdown', ev => {
  if (ev.button !== 0) return;
  view.focus();
  const p = toFace(ev), cur = sel();
  if (cur && state.sel.length === 1 && !cur.locked && cur.visible) {
    const h = handleAt(cur, p);
    if (h) {
      const m = state.wm.get(cur.id);
      state.drag = { mode: h, id: cur.id, p0: p, orig: deep(cur), piv: { x: m.e, y: m.f }, a0: Math.atan2(p.y - m.f, p.x - m.e) };
      view.setPointerCapture(ev.pointerId); return;
    }
  }
  const hits = hitLeafs(p);
  let leaf = hits[0] || null;
  if (ev.altKey && hits.length > 1) { const curLeafIdx = hits.findIndex(h => state.sel.includes(h.id) || ancestors(h.id).some(a => state.sel.includes(a.id))); leaf = hits[(curLeafIdx + 1) % hits.length]; }
  if (!leaf) { if (!ev.shiftKey) select([]); return; }
  let target = pickTarget(leaf, ev.ctrlKey || ev.metaKey || ev.altKey);
  if (state.sel.includes(target.id) && !ev.shiftKey) { /* keep multi-selection to drag it */ }
  else if (ev.shiftKey) select(target.id, { toggle: true });
  else select(target.id);
  const movable = state.sel.map(byId).filter(e => e && !e.locked && !TYPES[e.type].noMove);
  if (movable.length) {
    state.drag = { mode: 'move', p0: p, items: movable.map(e => ({ id: e.id, x: e.x, y: e.y })), primary: target.id, moved: false };
    view.setPointerCapture(ev.pointerId);
  }
});
view.addEventListener('dblclick', ev => {
  const p = toFace(ev), leaf = hitLeafs(p)[0]; if (!leaf) return;
  const chain = [...ancestors(leaf.id), leaf], cur = state.sel[state.sel.length - 1], idx = chain.findIndex(x => x.id === cur);
  const next = chain[Math.min(idx + 1, chain.length - 1)] || leaf;
  select(next.id);
  if (next.type === 'text' && next.source === 'text') setTimeout(() => $('#inspector .ta, #inspector .inp:not([spellcheck])')?.focus(), 30);
});
view.addEventListener('pointermove', ev => {
  const p = toFace(ev); updateStatus(p);
  const d = state.drag;
  if (!d) {
    const leaf = hitLeafs(p)[0], id = leaf ? pickTarget(leaf, ev.ctrlKey || ev.metaKey).id : null;
    if (id !== state.hover) { state.hover = id; markDirty(); }
    const cur = sel(), hd = cur && state.sel.length === 1 && !cur.locked && handleAt(cur, p);
    view.style.cursor = hd === 'scale' ? 'nwse-resize' : hd === 'rotate' ? 'grab' : leaf ? 'move' : 'default';
    return;
  }
  if (d.mode === 'move') {
    let dx = p.x - d.p0.x, dy = p.y - d.p0.y;
    if (!d.moved && Math.hypot(dx, dy) < 1.5 / state.zoom) return;
    d.moved = true;
    if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
    state.guides = [];
    if (state.view.snap && !ev.altKey) {
      const pm = state.wm.get(d.primary), it = d.items.find(i => i.id === d.primary);
      if (pm && it) {
        // primary's world origin at drag start
        const w0 = parentToWorld(d.primary, it.x, it.y), nx = w0.x + dx, ny = w0.y + dy, th = 6 / state.zoom;
        const others = [];
        for (const e of flatVisible()) if (!state.sel.includes(e.id) && e.type !== 'background' && e.type !== 'group' && !ancestors(e.id).some(a => state.sel.includes(a.id))) { const m = state.wm.get(e.id); if (m) others.push(m); }
        const xs = [CX, ...others.map(m => m.e)], ys = [CY, ...others.map(m => m.f)];
        const bx = xs.find(v => Math.abs(nx - v) < th); if (bx != null) { dx = bx - w0.x; state.guides.push({ x: bx }); }
        const by = ys.find(v => Math.abs(ny - v) < th); if (by != null) { dy = by - w0.y; state.guides.push({ y: by }); }
      }
    }
    for (const it of d.items) { const e = byId(it.id), dd = worldDeltaToParent(it.id, dx, dy); e.x = round1(it.x + dd.dx); e.y = round1(it.y + dd.dy); }
  } else {
    const e = byId(d.id);
    if (d.mode === 'rotate') {
      let a = (Math.atan2(p.y - d.piv.y, p.x - d.piv.x) - d.a0) / D2R + (d.orig.rot || 0);
      if (ev.shiftKey) a = Math.round(a / 15) * 15;
      e.rot = round1(((a % 360) + 540) % 360 - 180);
    } else if (d.mode === 'scale') {
      const f = Math.max(0.05, Math.hypot(p.x - d.piv.x, p.y - d.piv.y) / Math.max(1, Math.hypot(d.p0.x - d.piv.x, d.p0.y - d.piv.y)));
      const keys = TYPES[e.type].scaleKeys;
      if (keys && keys.length && !ev.altKey) { for (const k of keys) if (typeof d.orig[k] === 'number') e[k] = round1(d.orig[k] * f); }
      else e.scale = round2((d.orig.scale ?? 1) * f);
    }
  }
  markDirty(); syncInspector();
});
const endDrag = () => { if (state.drag) { const moved = state.drag.mode !== 'move' || state.drag.moved; state.drag = null; state.guides = []; if (moved) commit(); markDirty(); } };
view.addEventListener('pointerup', endDrag);
view.addEventListener('pointercancel', endDrag);
view.addEventListener('pointerleave', () => { if (state.hover) { state.hover = null; markDirty(); } });
view.addEventListener('contextmenu', ev => { ev.preventDefault(); const leaf = hitLeafs(toFace(ev))[0]; if (leaf) { const t = pickTarget(leaf); if (!state.sel.includes(t.id)) select(t.id); layerMenu({ x: ev.clientX, y: ev.clientY }); } });
function updateStatus(p) {
  $('#stPos').textContent = `x ${p.x.toFixed(0).padStart(3)}  y ${p.y.toFixed(0).padStart(3)}`;
  const a = (Math.atan2(p.x - CX, -(p.y - CY)) / D2R + 360) % 360, r = Math.hypot(p.x - CX, p.y - CY);
  $('#stPolar').textContent = `∠ ${a.toFixed(0).padStart(3)}°  r ${r.toFixed(0).padStart(3)}`;
}

/* ---------- main loop ---------- */
function hasMotion() {
  let any = false;
  walk(proj().elements, e => {
    if (!e.visible) return;
    if ((e.anims || []).some(a => a.on)) any = true;
    else if (e.type === 'background' && ((e.pattern !== 'none' && e.patSpeed > 0) || (e.img && assetIsAnimated(e.img)))) any = true;
    else if (e.type === 'image' && e.src && assetIsAnimated(e.src)) any = true;
    else if (e.type === 'hand' && e.style === 'image' && e.img && assetIsAnimated(e.img)) any = true;
    else if (Object.values(e.fx || {}).some(f => /anim|wave|saw|blink/.test(f))) any = true;
    if (any) return false;
  });
  return any;
}
let fpsAcc = 0, fpsN = 0, lastF = performance.now();
function frame(ts) {
  const dt = ts - state.anim.last; state.anim.last = ts;
  if (state.anim.playing) state.anim.clockMs += dt * state.anim.speed;
  const t = now(), m = state.time.mode;
  const motion = state.anim.playing && hasMotion();
  if (state.dirty || motion || m !== 'preview') {
    draw(t); state.dirty = false;
    fpsAcc += ts - lastF; fpsN++; if (fpsAcc > 1000) { $('#stFps').textContent = Math.round(fpsN * 1000 / fpsAcc) + ' fps'; fpsAcc = 0; fpsN = 0; }
  }
  lastF = ts;
  updateClock(t);
  requestAnimationFrame(frame);
}
function updateClock(t) {
  const ro = $('#clockRO'), s = `${pad2(t.getHours())}:${pad2(t.getMinutes())}:${pad2(t.getSeconds())}`;
  ro.firstChild.nodeValue = s; ro.lastChild.textContent = '.' + pad3(t.getMilliseconds());
  if (state.time.mode !== 'preview' && timeUI.scrub && !timeUI.scrubbing) timeUI.scrub.set(t.getHours() * 60 + t.getMinutes());
}

/* =========================================================================
   Toolbars & time bar
   ========================================================================= */
function setZoom(z) {
  state.zoomMode = z;
  if (z === 'fit') { const wrap = $('#stageWrap'), avail = Math.min(wrap.clientWidth, wrap.clientHeight - 40) - 60; z = clamp(Math.floor(avail / (W + 40) * 20) / 20, 0.5, 4); }
  state.zoom = +z; document.documentElement.style.setProperty('--bz', Math.round(16 * state.zoom) + 'px');
  $$('#zoomSeg button').forEach(b => b.classList.toggle('on', b.dataset.z === String(state.zoomMode)));
  view.width = 0; markDirty();
}
$$('#zoomSeg button').forEach(b => b.onclick = () => setZoom(b.dataset.z === 'fit' ? 'fit' : +b.dataset.z));
$('#stageWrap').addEventListener('wheel', ev => { if (!ev.ctrlKey) return; ev.preventDefault(); setZoom(clamp(Math.round((state.zoom * (ev.deltaY < 0 ? 1.1 : 1 / 1.1)) * 20) / 20, 0.5, 5)); }, { passive: false });
window.addEventListener('resize', () => { if (state.zoomMode === 'fit') setZoom('fit'); });
function syncViewButtons() { $$('[data-v]').forEach(b => b.classList.toggle('on', !!state.view[b.dataset.v])); $('#bezel').classList.toggle('flat', !state.view.bezel || state.view.clip); }
$$('[data-v]').forEach(b => b.onclick = () => { const k = b.dataset.v; state.view[k] = !state.view[k]; syncViewButtons(); view.width = 0; markDirty(); persist(); });

// reference overlay controls
function buildRefCtl() {
  const box = $('#refCtl'); box.innerHTML = ''; box.hidden = !state.ref.img;
  $('#refBtn').classList.toggle('on', state.ref.on && !!state.ref.img);
  if (!state.ref.img) return;
  const sl = Slider({ value: state.ref.alpha, min: 0, max: 1, step: 0.05, onInput: v => { state.ref.alpha = v; markDirty(); } });
  const diff = el('button', { class: 'ib sm' + (state.ref.diff ? ' on' : ''), title: 'Difference blend for exact alignment', html: ic('flip') });
  diff.onclick = () => { state.ref.diff = !state.ref.diff; diff.classList.toggle('on', state.ref.diff); markDirty(); };
  const x = el('button', { class: 'ib sm', title: 'Remove reference', html: ic('close') }); x.onclick = () => { state.ref.img = null; state.ref.on = false; buildRefCtl(); markDirty(); };
  box.append(sl, diff, x);
}
$('#refBtn').onclick = () => { if (!state.ref.img) { openLibrary(); return; } state.ref.on = !state.ref.on; buildRefCtl(); markDirty(); };

const timeUI = {};
function buildTimeBar() {
  const seg = Segmented({ value: state.time.mode, small: true, options: [['preview', 'Frozen'], ['run', 'Running'], ['fast', '60×'], ['live', 'Live']], onChange: setTimeMode });
  seg.title = 'Frozen matches the official previews (10:09:30). Running ticks from the set time.';
  $('#timeSeg').replaceWith(Object.assign(seg, { id: 'timeSeg' }));
  const tc = $('#timeCtl'); tc.innerHTML = '';
  const ti = el('input', { class: 'tin', type: 'time', step: '1' }), di = el('input', { class: 'tin', type: 'date' });
  ti.value = state.time.fixed; di.value = state.time.date;
  ti.oninput = () => { if (!ti.value) return; state.time.fixed = ti.value.length === 5 ? ti.value + ':00' : ti.value; if (state.time.mode === 'live') setTimeMode('preview'); state.time.t0 = performance.now(); markDirty(); persist(); };
  di.oninput = () => { if (!di.value) return; state.time.date = di.value; markDirty(); persist(); };
  ti.onkeydown = di.onkeydown = ev => ev.stopPropagation();
  const scrub = Slider({ value: 609, min: 0, max: 1439, step: 1, onInput: v => { timeUI.scrubbing = true; if (state.time.mode !== 'preview') setTimeMode('preview'); const s = state.time.fixed.split(':')[2] || '00'; state.time.fixed = `${pad2(v / 60 | 0)}:${pad2(v % 60)}:${s}`; ti.value = state.time.fixed; markDirty(); }, onChange: () => { timeUI.scrubbing = false; persist(); } });
  scrub.title = 'Scrub through the day';
  const [hh, mm] = state.time.fixed.split(':').map(Number); scrub.set(hh * 60 + mm);
  tc.append(ti, di, scrub);
  Object.assign(timeUI, { ti, di, scrub });
}
function setTimeMode(m) {
  if (m === 'run' || m === 'fast') { if (state.time.mode === 'live') { const t = new Date(); state.time.fixed = `${pad2(t.getHours())}:${pad2(t.getMinutes())}:${pad2(t.getSeconds())}`; } state.time.t0 = performance.now(); }
  if (m === 'preview' && state.time.mode !== 'preview') { const t = now(); state.time.fixed = `${pad2(t.getHours())}:${pad2(t.getMinutes())}:${pad2(t.getSeconds())}`; state.time.date = `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`; if (timeUI.ti) { timeUI.ti.value = state.time.fixed; timeUI.di.value = state.time.date; } }
  state.time.mode = m; $$('#timeSeg button').forEach((b, i) => b.classList.toggle('on', ['preview', 'run', 'fast', 'live'][i] === m)); markDirty(); persist();
}
function togglePlay(v) {
  state.anim.playing = v ?? !state.anim.playing;
  const b = $('#btnPlay'); b.innerHTML = ic(state.anim.playing ? 'pause' : 'play'); b.classList.toggle('paused', !state.anim.playing);
  b.title = state.anim.playing ? 'Pause animations (Space)' : 'Play animations (Space)';
}
$('#btnPlay').onclick = () => togglePlay();
$('#btnData').onclick = () => select([]);
$('#faceName').oninput = ev => { proj().name = ev.target.value; commit(); };
$('#faceName').onkeydown = ev => ev.stopPropagation();
$('#btnUndo').onclick = () => undo(-1);
$('#btnRedo').onclick = () => undo(1);
$$('#ltabs button').forEach(b => b.onclick = () => setLeftTab(b.dataset.lt));
function setLeftTab(t) { state.ltab = t; $$('#ltabs button').forEach(b => b.classList.toggle('on', b.dataset.lt === t)); $('#paneAdd').hidden = t !== 'add'; $('#paneLayers').hidden = t !== 'layers'; }
$('#addSearch').oninput = buildPalette;
$('#addSearch').onkeydown = ev => ev.stopPropagation();

/* ---------- menus ---------- */
$('#mFile').onclick = () => menu($('#mFile'), [
  { label: 'New blank face', icon: 'plus', onClick: () => { if (proj().elements.length > 1 && !confirm('Start a blank face? You can undo this.')) return; newProject([mk('background', { fill: P('solid', '#000000'), vignette: 0 })], 'Untitled'); } },
  { label: 'Templates…', icon: 'template', onClick: openTemplates },
  { label: 'Library (official faces)…', icon: 'library', onClick: openLibrary },
  '-',
  { label: 'Open project…', icon: 'file', kbd: 'Ctrl O', onClick: () => pickFiles('.json,application/json', fs => readProjectFile(fs[0])) },
  { label: 'Save project', icon: 'download', kbd: 'Ctrl S', onClick: () => doExport('json') },
  { label: 'Open a .bin face…', icon: 'chip', sub: 'View an official face, trace it or use its parts', onClick: () => pickFiles('.bin', fs => openBinFile(fs[0])) },
  '-',
  { label: 'Add image or GIF…', icon: 'image', onClick: () => pickFiles('image/*', async fs => { const id = await addAssetFromFile(fs[0]); const d = assetDrawable(id, 0), sc = d ? Math.min(1, 300 / Math.max(d.w, d.h)) : 1; addElement(mk('image', { name: fs[0].name.replace(/\.\w+$/, ''), src: id, w: d ? round1(d.w * sc) : 120, h: d ? round1(d.h * sc) : 120 })); }) },
  { label: 'Upload font…', icon: 'font', onClick: () => pickFiles('.ttf,.otf,.woff,.woff2', async fs => { for (const f of fs) { const id = await addAssetFromFile(f); state.assets[id].keep = true; } persist(); toast('Font added. Pick it in any text’s font list.', 'ok'); }, true) },
], {});
$('#mExport').onclick = () => menu($('#mExport'), [
  { label: 'Watch file (.bin)…', icon: 'watch', sub: 'Installable with the Face Lab app', onClick: openBinExport },
  '-',
  { label: 'Face PNG', icon: 'image', sub: 'Round, 360×360', onClick: () => doExport('png') },
  { label: 'Square PNG', icon: 'image', onClick: () => doExport('square') },
  { label: 'Static background PNG', icon: 'image', sub: 'For the app’s Dial custom screen', onClick: () => doExport('static') },
  { label: 'Project file (.json)', icon: 'file', onClick: () => doExport('json') },
], { align: 'right' });
$('#btnBin').onclick = openBinExport;
$('#btnHelp').onclick = openHelp;
async function doExport(kind) {
  const name = slug(proj().name);
  try {
    if (kind === 'png') download(await canvasBlob(renderToCanvas({ round: true })), name + '.png');
    else if (kind === 'square') download(await canvasBlob(renderToCanvas({})), name + '_square.png');
    else if (kind === 'static') download(await canvasBlob(renderToCanvas({ staticOnly: true })), name + '_background.png');
    else if (kind === 'json') download(new Blob([projectJSON()], { type: 'application/json' }), name + '.facestudio.json');
    toast('Exported', 'ok');
  } catch (err) { console.error(err); toast('Export failed: ' + err.message, 'err'); }
}
function readProjectFile(f) { f.text().then(t => { openProject(JSON.parse(t)); toast('Opened ' + f.name, 'ok'); }).catch(err => toast('Could not open: ' + err.message, 'err')); }

/* =========================================================================
   Modals
   ========================================================================= */
function modal(title, sub, body, foot, opts = {}) {
  const box = el('div', { class: 'mbox', style: opts.width ? { width: opts.width } : null });
  const x = el('button', { class: 'ib x', title: 'Close', html: ic('close') });
  box.append(el('div', { class: 'mhead' }, el('h2', { text: title }), sub ? el('span', { class: 'sub', text: sub }) : null, x), el('div', { class: 'mbody' }, body));
  if (foot) box.append(el('div', { class: 'mfoot' }, foot));
  const m = el('div', { class: 'modal' }, box);
  const close = () => { m.remove(); opts.onClose && opts.onClose(); document.removeEventListener('keydown', esc_); };
  const esc_ = ev => { if (ev.key === 'Escape' && !Pop.open_) close(); };
  x.onclick = close; m.addEventListener('pointerdown', ev => { if (ev.target === m) close(); });
  document.addEventListener('keydown', esc_);
  document.body.append(m);
  return { close, box };
}
function openTemplates() {
  const grid = el('div', { class: 'tgrid' }), saved = state.project;
  let md;
  for (const t of TEMPLATES) {
    state.project = { name: t.name, elements: t.build(), sim: deep(DEFAULT_SIM), globals: [] };
    walk(state.project.elements, e => { if (e.font) ensureFont(e.font); if (e.numFont) ensureFont(e.numFont); });
    const c = renderToCanvas({ k: 124 / W * (window.devicePixelRatio || 1), round: true, t: new Date(2022, 3, 6, 10, 9, 30) });
    const card = el('div', { class: 'tcard' }, c, el('b', { text: t.name }), el('small', { text: t.note }));
    card.onclick = () => { state.project = saved; md.close(); if (proj().elements.length > 1 && !confirm(`Replace the current face with "${t.name}"? You can undo this.`)) return; newProject(t.build(), t.name); };
    grid.append(card);
  }
  state.project = saved; BG_CACHE.clear();
  md = modal('Start from a template', 'Each one is based on a family of faces in your library', grid);
}
function openHelp() {
  const k = (a, b) => [el('kbd', { text: a }), el('span', { text: b })];
  const keys = el('div', { class: 'keys' },
    ...k('Click', 'Select. Clicking a group selects the group; click again or double-click to go inside it.'),
    ...k('Ctrl / Cmd + click', 'Select the exact layer under the pointer, even inside groups'),
    ...k('Shift + click', 'Add to or remove from the selection'), ...k('Alt + click', 'Select the layer underneath'),
    ...k('Drag', 'Move. Corner handle scales, top handle rotates (Shift snaps to 15°). Alt + corner scales the whole layer.'),
    ...k('Arrows', 'Nudge 1 px (Shift: 10 px)'), ...k('Ctrl Z / Y', 'Undo / redo'), ...k('Ctrl C / V / D', 'Copy / paste / duplicate'),
    ...k('Ctrl G / Ctrl Shift G', 'Group / ungroup'), ...k('[ / ]', 'Send backward / bring forward'), ...k('Delete', 'Delete'), ...k('H', 'Hide / show'),
    ...k('Space', 'Play / pause animations'), ...k('Ctrl S', 'Save the project'), ...k('Drag a label', 'Scrub any number (Shift ×10, Alt ×0.1)'));
  const notes = el('div', { style: { marginTop: '16px', display: 'grid', gap: '10px' } },
    el('div', { class: 'note', html: '<b>Getting it onto the watch.</b> Use <b>Watch file (.bin)</b>, then in the Face Lab app open Dial → Install a face file. The exporter writes the same format as the official faces (worked out from the vendor SDK and checked byte-for-byte against all 318 faces in your library). Its preview is drawn from the bytes it wrote.' }),
    el('div', { class: 'note', html: '<b>What runs live on the watch.</b> Time and date digits, steps, heart rate, calories, distance, battery and temperature numbers, weekday/month/AM-PM labels, hour/minute/second hands, progress rings and bars for battery, steps, heart rate and calories, and looping animations. Formulas, retrograde hands and other preview-only effects are frozen into the background.' }),
    el('div', { class: 'note', html: '<b>Formulas.</b> Text can contain <code>$expressions$</code>. Any number, colour or switch can follow one (the ƒ button). The Logic tab lists every variable and function, and globals let several layers share one value.' }));
  modal('Shortcuts and workflow', null, el('div', {}, keys, notes), null, { width: 'min(760px,95vw)' });
}

/* ---------- library (official faces: PNG previews or .bin files) ---------- */
const lib = { items: [], sel: -1 };
function openLibrary() {
  const grid = el('div', { class: 'lgrid' }), note = el('div', { class: 'hint', html: 'Choose your <b>HT33FaceLab/library</b> folder. Preview PNGs and .bin files are read in your browser only. Pick a face to trace over it, use it as a background, or (for .bin files) see how the watch draws it.' });
  const selL = el('span', { class: 'sub', text: 'Nothing selected' });
  const acts = el('div', { class: 'btnrow', style: { flex: '1', justifyContent: 'flex-end' } });
  const bRef = el('button', { class: 'tbtn', html: ic('library') + 'Trace over it', disabled: true }), bBg = el('button', { class: 'tbtn', html: ic('image') + 'Use as background', disabled: true }), bImg = el('button', { class: 'tbtn', html: ic('plus') + 'Add as image layer', disabled: true });
  acts.append(bRef, bBg, bImg);
  const pickDir = el('button', { class: 'primary', html: ic('library') + 'Choose library folder…' }), pickF = el('button', { class: 'tbtn', html: ic('upload') + 'Choose files…' });
  const show = () => {
    grid.innerHTML = '';
    lib.items.forEach((it, i) => {
      const c = el('div', { class: 'lcell' + (i === lib.sel ? ' sel' : ''), title: it.name }, it.canvas || el('img', { loading: 'lazy', src: it.url }), el('span', { text: it.name.replace(/^dial_|_v\d+\.\w+$/g, '') }));
      c.onclick = () => { lib.sel = i; $$('.lcell', grid).forEach((x, j) => x.classList.toggle('sel', j === i)); selL.textContent = it.name; [bRef, bBg, bImg].forEach(b => b.disabled = false); };
      c.ondblclick = () => { c.onclick(); bRef.click(); };
      grid.append(c);
    });
  };
  const load = async files => {
    const pngs = files.filter(f => /\.(png|jpe?g|webp|gif)$/i.test(f.name)), bins = files.filter(f => /\.bin$/i.test(f.name));
    const names = new Set(pngs.map(f => f.name.replace(/\.\w+$/, '')));
    lib.items = pngs.sort((a, b) => a.name.localeCompare(b.name)).map(f => ({ name: f.name, file: f, url: URL.createObjectURL(f) }));
    for (const b of bins.filter(b => !names.has(b.name.replace(/\.\w+$/, ''))).slice(0, 60)) {
      try { const parsed = parseDial(new Uint8Array(await b.arrayBuffer())), c = simulateDial(parsed, new Date(2022, 3, 6, 10, 9, 30), DEFAULT_SIM, 0); lib.items.push({ name: b.name, canvas: c, file: b }); } catch (_) { }
    }
    lib.sel = -1; note.textContent = `${lib.items.length} faces. Double-click one to trace over it.`; show();
  };
  pickDir.onclick = () => { const i = el('input', { type: 'file', webkitdirectory: true, multiple: true }); i.onchange = () => load([...i.files]); i.click(); };
  pickF.onclick = () => pickFiles('image/*,.bin', load, true);
  const getImg = async it => { if (it.canvas) return it.canvas; const im = new Image(); im.src = it.url; await im.decode(); return im; };
  bRef.onclick = async () => { const it = lib.items[lib.sel]; if (!it) return; state.ref.img = await getImg(it); state.ref.on = true; state.ref.name = it.name; buildRefCtl(); markDirty(); md.close(); toast('Tracing over ' + it.name); };
  const asAsset = async it => { if (it.canvas) { const id = newId('a'); state.assets[id] = { kind: 'image', name: it.name.replace(/\.bin$/, '.png'), data: it.canvas.toDataURL('image/png') }; assetRuntime(id); return id; } return addAssetFromFile(it.file); };
  bBg.onclick = async () => { const it = lib.items[lib.sel]; if (!it) return; const id = await asAsset(it); let bg = proj().elements.find(e => e.type === 'background'); if (!bg) { bg = mk('background'); proj().elements.unshift(bg); } bg.img = id; bg.imgFit = 'cover'; invalidateAll(); select(bg.id, { force: true }); commit(); md.close(); };
  bImg.onclick = async () => { const it = lib.items[lib.sel]; if (!it) return; const id = await asAsset(it); addElement(mk('image', { name: it.name.replace(/\.\w+$/, ''), src: id, w: 360, h: 360, clip: 'circle', opacity: 0.6 })); md.close(); };
  const md = modal('Official face library', null, el('div', { style: { display: 'grid', gap: '12px' } }, el('div', { class: 'btnrow', style: { justifyContent: 'flex-start' } }, pickDir, pickF), note, grid), el('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', width: '100%' } }, selL, acts));
  if (lib.items.length) { note.textContent = `${lib.items.length} faces loaded.`; show(); }
}
async function openBinFile(f) {
  try {
    const parsed = parseDial(new Uint8Array(await f.arrayBuffer()));
    const c = simulateDial(parsed, now(), proj().sim, 0);
    const id = newId('a'); state.assets[id] = { kind: 'image', name: f.name.replace(/\.bin$/, '.png'), data: c.toDataURL('image/png') }; assetRuntime(id);
    const info = el('div', { class: 'note', html: `<b>${esc(parsed.name || f.name)}</b><br>${parsed.controls.length} controls · ${parsed.images.length} images · ${parsed.fonts.length} digit fonts · CRC ${parsed.crcOk ? 'OK' : 'mismatch'}` });
    const cv = el('div', { class: 'exp-sim' }, c, info);
    const bRef = el('button', { class: 'tbtn', html: ic('library') + 'Trace over it' }), bLayer = el('button', { class: 'tbtn', html: ic('plus') + 'Add as image layer' });
    bRef.onclick = () => { state.ref.img = c; state.ref.on = true; buildRefCtl(); markDirty(); md.close(); };
    bLayer.onclick = () => { addElement(mk('image', { name: f.name.replace(/\.bin$/, ''), src: id, w: 360, h: 360, clip: 'circle' })); md.close(); };
    const md = modal('Watch face file', f.name, cv, el('div', { class: 'btnrow', style: { width: '100%', justifyContent: 'flex-end' } }, bRef, bLayer), { width: 'min(460px,95vw)' });
  } catch (err) { toast('Could not read that .bin: ' + err.message, 'err'); }
}

/* ---------- .bin export dialog ---------- */
function openBinExport() {
  const o = { name: slug(proj().name), dialId: 1004000, maxFrames: 8, fps: 8 };
  const simC = mkCanvas(W, H); simC.style.width = simC.style.height = '280px';
  const cap = el('div', { class: 'cap', text: 'Building…' });
  const sim = el('div', { class: 'exp-sim' }, simC, cap);
  const right = el('div', { style: { display: 'grid', gap: '12px', alignContent: 'start' } });
  const nameIn = el('input', { class: 'inp', value: o.name, spellcheck: 'false' }); nameIn.onkeydown = ev => ev.stopPropagation(); nameIn.oninput = () => { o.name = nameIn.value; };
  const framesC = rangeCtl(o.maxFrames, 2, 24, 1, v => { o.maxFrames = v; }, ''), fpsC = rangeCtl(o.fps, 1, 15, 1, v => { o.fps = v; }, '');
  const settings = el('div', { class: 'formgrid' },
    el('div', { class: 'row' }, el('label', { text: 'File name' }), el('div', { class: 'ctl' }, nameIn)),
    el('div', { class: 'row' }, el('label', { text: 'Max frames' }), el('div', { class: 'ctl' }, framesC)),
    el('div', { class: 'row' }, el('label', { text: 'Frames / sec' }), el('div', { class: 'ctl' }, fpsC)));
  const rebuild = el('button', { class: 'tbtn', html: ic('reset') + 'Rebuild' });
  const dl = el('button', { class: 'primary', html: ic('download') + 'Download .bin', disabled: true });
  let result = null, parsed = null, raf = 0;
  const run = async () => {
    cap.textContent = 'Building…'; dl.disabled = true; right.innerHTML = '';
    await new Promise(r => setTimeout(r, 30));
    try {
      result = await buildBin(o);
      parsed = parseDial(result.bin);
      const tot = result.bin.length;
      const stats = el('div', { class: 'stats' },
        el('div', { class: 'stat', html: `<b>${fmtBytes(tot)}</b><span>file size</span>` }),
        el('div', { class: 'stat', html: `<b>${result.images}</b><span>images</span>` }),
        el('div', { class: 'stat', html: `<b>${result.controls}</b><span>watch controls</span>` }),
        el('div', { class: 'stat', html: `<b>${parsed.crcOk ? 'OK' : 'BAD'}</b><span>checksum</span>` }));
      const tbl = el('table', { class: 'rtable', html: '<tr><th>Layer</th><th>On the watch</th><th style="text-align:right">Size</th></tr>' });
      for (const r of result.report) tbl.append(el('tr', { html: `<td>${esc(r.name)}<div class="hint">${esc(r.type)}</div></td><td><span class="pill ${r.how}">${({ native: 'LIVE', frames: 'FRAMES', anim: 'ANIMATION', baked: 'FROZEN' })[r.how] || r.how.toUpperCase()}</span> ${r.warn ? '<span class="pill warn">CHECK</span>' : ''}<div class="hint">${esc(r.why)}</div></td><td class="n">${fmtBytes(r.bytes)}</td>` }));
      if (result.staticCount) tbl.append(el('tr', { html: `<td>${result.staticCount} static layers</td><td><span class="pill baked">BACKGROUND</span><div class="hint">Flattened into one 360×360 image</div></td><td class="n"></td>` }));
      right.append(stats, tbl);
      if (tot > 800 * 1024) right.append(el('div', { class: 'note', html: '<b>Large file.</b> Official faces go up to about 650 KB. Fewer animation frames or a smaller animated area will shrink it.' }));
      right.append(el('div', { class: 'note', html: '<b>Install:</b> copy the .bin to your phone, then in Face Lab tap <b>Dial → Install a face file</b>. Keep an official face handy in case you want to switch back.' }));
      cap.textContent = 'Drawn from the exported bytes, the way the watch reads them. Live values use the Data panel.';
      dl.disabled = false;
    } catch (err) { console.error(err); cap.textContent = 'Export failed: ' + err.message; right.append(el('div', { class: 'note', html: '<b>Export failed.</b> ' + esc(err.message) })); }
  };
  const tick = () => {
    if (parsed) { const c = simulateDial(parsed, now(), proj().sim, performance.now()); simC.getContext('2d').drawImage(c, 0, 0); }
    raf = requestAnimationFrame(tick);
  };
  rebuild.onclick = run;
  dl.onclick = () => { if (!result) return; download(new Blob([result.bin], { type: 'application/octet-stream' }), slug(o.name) + '.bin'); toast('Saved ' + slug(o.name) + '.bin', 'ok'); };
  const body = el('div', { class: 'exp' }, el('div', { style: { display: 'grid', gap: '14px', alignContent: 'start' } }, sim, settings), right);
  modal('Export watch face', 'HT33 GUI dial · 360×360', body, el('div', { style: { display: 'flex', gap: '10px', width: '100%', justifyContent: 'flex-end' } }, rebuild, dl), { onClose: () => cancelAnimationFrame(raf) });
  run(); tick();
}

/* =========================================================================
   Keyboard, clipboard, drag & drop
   ========================================================================= */
document.addEventListener('keydown', ev => {
  const tag = document.activeElement?.tagName, typing = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable;
  const mod = ev.ctrlKey || ev.metaKey, k = ev.key;
  if (mod && k.toLowerCase() === 's') { ev.preventDefault(); doExport('json'); return; }
  if (mod && k.toLowerCase() === 'o') { ev.preventDefault(); pickFiles('.json,application/json', fs => readProjectFile(fs[0])); return; }
  if (typing || $('.modal')) return;
  if (k === 'Escape') { if (state.sel.length) { const e = sel(), a = e && ancestors(e.id); select(a && a.length ? a[a.length - 1].id : []); } return; }
  if (mod && k.toLowerCase() === 'z') { ev.preventDefault(); undo(ev.shiftKey ? 1 : -1); return; }
  if (mod && k.toLowerCase() === 'y') { ev.preventDefault(); undo(1); return; }
  if (mod && k.toLowerCase() === 'g') { ev.preventDefault(); ev.shiftKey ? ungroupSel() : groupSel(); return; }
  if (mod && k.toLowerCase() === 'c' && state.sel.length) { state.clipboard = state.sel.map(id => deep(byId(id))); toast(`Copied ${state.clipboard.length} layer${state.clipboard.length > 1 ? 's' : ''}`); return; }
  if (mod && k.toLowerCase() === 'v' && state.clipboard) { const ids = []; for (const c of state.clipboard) { const n = cloneEl(c); n.x += 10; n.y += 10; n.locked = false; proj().elements.push(n); ids.push(n.id); } state.clipboard = state.clipboard.map(c => ({ ...c, x: c.x + 10, y: c.y + 10 })); select(ids); commit(); refreshLayers(); return; }
  if (mod && k.toLowerCase() === 'd') { ev.preventDefault(); duplicateSel(); return; }
  if (mod && k.toLowerCase() === 'a') { ev.preventDefault(); select(proj().elements.filter(e => e.type !== 'background').map(e => e.id)); return; }
  if (k === ' ') { ev.preventDefault(); togglePlay(); return; }
  if (k === '?') { openHelp(); return; }
  if (!state.sel.length) return;
  if (k === 'Delete' || k === 'Backspace') { ev.preventDefault(); deleteSel(); return; }
  if (k === ']') { moveLayer(1); return; }
  if (k === '[') { moveLayer(-1); return; }
  if (k.toLowerCase() === 'h') { for (const id of state.sel) { const e = byId(id); e.visible = !e.visible; } commit(); markDirty(); refreshLayers(); return; }
  const step = ev.shiftKey ? 10 : 1, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[k];
  if (mv) { ev.preventDefault(); for (const id of state.sel) { const e = byId(id); if (!e || e.locked || TYPES[e.type].noMove) continue; const d = worldDeltaToParent(id, mv[0], mv[1]); e.x = round1(e.x + d.dx); e.y = round1(e.y + d.dy); } markDirty(); syncInspector(); commit(); }
});
const stage = $('#stageWrap');
stage.addEventListener('dragover', ev => { if (dragRow || !ev.dataTransfer.types.includes('Files')) return; ev.preventDefault(); $('#dropHint').classList.add('show'); });
stage.addEventListener('dragleave', ev => { if (!stage.contains(ev.relatedTarget)) $('#dropHint').classList.remove('show'); });
stage.addEventListener('drop', async ev => {
  ev.preventDefault(); $('#dropHint').classList.remove('show');
  for (const f of [...ev.dataTransfer.files]) {
    if (/\.json$/i.test(f.name)) { readProjectFile(f); return; }
    if (/\.bin$/i.test(f.name)) { openBinFile(f); return; }
    if (/\.(ttf|otf|woff2?)$/i.test(f.name)) { const id = await addAssetFromFile(f); state.assets[id].keep = true; toast('Font added: ' + f.name, 'ok'); persist(); continue; }
    if (f.type.startsWith('image/')) {
      const id = await addAssetFromFile(f); const d = assetDrawable(id, 0), sc = d ? Math.min(1, 300 / Math.max(d.w, d.h)) : 1;
      addElement(mk('image', { name: f.name.replace(/\.\w+$/, ''), src: id, w: d ? round1(d.w * sc) : 160, h: d ? round1(d.h * sc) : 160 }), { inside: false });
    }
  }
});

/* =========================================================================
   Installable web app: offline cache, install button, updates, file opening
   ========================================================================= */
function setupPWA() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  // Install button (Chrome / Edge offer this once the app meets the install criteria)
  let deferred = null;
  window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); deferred = ev; if (!standalone) $('#btnInstall').hidden = false; });
  $('#btnInstall').onclick = async () => {
    if (!deferred) return;
    deferred.prompt(); const { outcome } = await deferred.userChoice; deferred = null; $('#btnInstall').hidden = true;
    if (outcome === 'accepted') toast('Installed. Find Face Studio in your Start menu or app list.', 'ok');
  };
  window.addEventListener('appinstalled', () => { $('#btnInstall').hidden = true; });
  // Offline cache + update prompt (service workers need http/https, not file://)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').then(reg => {
      const offer = w => { $('#btnUpdate').hidden = false; $('#btnUpdate').onclick = () => { snapshot(); w.postMessage('skip-waiting'); }; };
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
      setInterval(() => reg.update().catch(() => { }), 30 * 60 * 1000);
    }).catch(err => console.warn('Offline mode unavailable:', err));
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading && !$('#btnUpdate').hidden) { reloading = true; location.reload(); } });
  }
  // Files opened with the installed app (double-click a .json project or a .bin face)
  if ('launchQueue' in window) launchQueue.setConsumer(async params => {
    for (const h of params.files || []) { const f = await h.getFile(); if (/\.bin$/i.test(f.name)) openBinFile(f); else readProjectFile(f); }
  });
}

/* =========================================================================
   Boot
   ========================================================================= */
function boot() {
  buildPalette(); buildTimeBar(); togglePlay(true);
  FONTS.forEach(ensureFont);
  let saved = null; try { saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (_) { }
  if (saved && saved.project) {
    try {
      Object.assign(state.view, saved.view || {});
      if (saved.time) Object.assign(state.time, saved.time, { t0: performance.now() });
      openProject({ version: 2, project: saved.project, assets: saved.assets });
      hist.stack = []; hist.i = -1; commit(true);
    } catch (err) { console.warn('Saved project ignored:', err); saved = null; }
  }
  if (!saved || !saved.project) newProject(TEMPLATES[2].build(), TEMPLATES[2].name);
  syncViewButtons(); buildRefCtl(); setTimeMode(state.time.mode); setZoom('fit'); setLeftTab('layers'); setupPWA();
  requestAnimationFrame(frame);
}
boot();
