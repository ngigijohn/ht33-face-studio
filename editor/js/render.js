'use strict';
/* =========================================================================
   Renderer: walks the element tree, resolves formulas + animations,
   applies transforms / effects, records world matrices for hit testing.
   ========================================================================= */
const FX_ERRORS = new Map();       // elementId:prop -> message (shown in the inspector)

/** Copy of e with formulas (e.fx) and animations applied. */
function resolveEl(e, env) {
  const hasFx = e.fx && Object.keys(e.fx).length, hasAnim = e.anims && e.anims.length;
  if (!hasFx && !hasAnim) return e;
  const Rr = { ...e };
  if (hasFx) for (const [k, src] of Object.entries(e.fx)) {
    if (!src) continue;
    try {
      let v = FX.evaluate(src, env.scope);
      const cur = e[k];
      if (typeof cur === 'number') { v = +v; if (!isFinite(v)) throw new Error('Not a number'); }
      else if (typeof cur === 'boolean') v = !!v && v !== 'false' && v !== '0';
      else if (cur && typeof cur === 'object' && cur.type) v = { type: 'solid', color: String(v) };
      else v = String(v);
      Rr[k] = v; FX_ERRORS.delete(e.id + ':' + k);
    } catch (err) { FX_ERRORS.set(e.id + ':' + k, err.message); }
  }
  if (hasAnim) applyAnims(e, Rr, env.clockMs);
  return Rr;
}
function showIfPasses(e, env) {
  if (!e.showIf) return true;
  try { const v = FX.evaluate(e.showIf, env.scope); FX_ERRORS.delete(e.id + ':showIf'); return !!v && v !== 'false' && v !== '0'; }
  catch (err) { FX_ERRORS.set(e.id + ':showIf', err.message); return true; }
}

/**
 * opt: { record, staticOnly, dynamicOnly, only (Set of ids to draw, others skipped but groups traversed), includeHidden, skipIds }
 * env: { t, data, scope, k, clock (s), clockMs, export, forceFrac, forceDay, textOverride }
 */
function renderList(ctx, list, env, opt, depth = 0) {
  for (const e of list) {
    if (!e.visible && !opt.includeHidden) continue;
    if (opt.skipIds && opt.skipIds.has(e.id)) continue;
    const T = TYPES[e.type]; if (!T) continue;
    const isG = e.type === 'group';
    if (!isG) {
      if (opt.staticOnly && isDynamic(e)) continue;
      if (opt.only && !opt.only.has(e.id)) continue;
    } else if (opt.staticOnly && ((e.anims || []).some(a => a.on) || Object.keys(e.fx || {}).length || e.showIf)) continue;
    if (!showIfPasses(e, env)) continue;
    const r = resolveEl(e, env);
    ctx.save();
    ctx.globalAlpha *= clamp(r.opacity ?? 1, 0, 1);
    if (r.blend && r.blend !== 'source-over') ctx.globalCompositeOperation = r.blend;
    ctx.translate(r.x, r.y);
    if (r.rot) ctx.rotate(r.rot * D2R);
    const sx = (r.scale ?? 1) * (r.sx ?? 1), sy = (r.scale ?? 1) * (r.sy ?? 1);
    if (sx !== 1 || sy !== 1) ctx.scale(sx || 0.0001, sy || 0.0001);
    const k = env.k || 1;
    const filt = [];
    if (r.shadow) filt.push(`drop-shadow(${r.shX * k}px ${r.shY * k}px ${r.shBlur * k}px ${r.shColor})`);
    if (r.blur > 0) filt.push(`blur(${r.blur * k}px)`);
    if (r.hueShift || r.hue) filt.push(`hue-rotate(${(r.hueShift || 0) + (r.hue || 0)}deg)`);
    if (filt.length) ctx.filter = filt.join(' ');
    if (opt.record) { const m = ctx.getTransform(); state.wm.set(e.id, new DOMMatrix([m.a / k, m.b / k, m.c / k, m.d / k, m.e / k, m.f / k])); }
    let bb = null;
    if (isG) {
      if (r.clip === 'circle') { ctx.beginPath(); ctx.arc(0, 0, r.clipR, 0, TAU); ctx.clip(); }
      else if (r.clip === 'rect') { ctx.beginPath(); ctx.rect(-r.clipW / 2, -r.clipH / 2, r.clipW, r.clipH); ctx.clip(); }
      renderList(ctx, e.children, env, opt, depth + 1);
      if (opt.record) bb = groupBox(e);
    } else {
      try { bb = T.render(ctx, r, env); } catch (err) { console.error(e.type, err); }
    }
    ctx.restore();
    if (opt.record && bb) state.boxes.set(e.id, bb);
  }
}
/** Bounding box of a group's children in the group's local space (from recorded matrices). */
function groupBox(g) {
  const gm = state.wm.get(g.id); if (!gm) return null;
  const inv = gm.inverse();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const visit = list => { for (const c of list) {
    if (!c.visible) continue;
    const bb = state.boxes.get(c.id), m = state.wm.get(c.id); if (!bb || !m) continue;
    const rel = inv.multiply(m);
    for (const [px, py] of [[bb.x, bb.y], [bb.x + bb.w, bb.y], [bb.x, bb.y + bb.h], [bb.x + bb.w, bb.y + bb.h]]) {
      const p = rel.transformPoint(new DOMPoint(px, py)); x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    } } };
  visit(g.children);
  if (!isFinite(x0)) return { x: -10, y: -10, w: 20, h: 20 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Full face render into ctx (already scaled by env.k). */
function renderFace(ctx, env, opt = {}) {
  if (opt.opaque !== false) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
  if (opt.record) { state.boxes.clear(); state.wm.clear(); }
  renderList(ctx, proj().elements, env, opt);
}
function makeEnv(t, k, extra = {}) {
  const clockMs = extra.clockMs ?? state.anim.clockMs;
  const p = proj();
  return { t, data: p.sim, k, clockMs, clock: clockMs / 1000, scope: buildScope(t, p.sim, p.globals, clockMs / 1000), ...extra };
}
function renderToCanvas(opt = {}) {
  const k = opt.k || 1, c = mkCanvas(W * k, H * k), g = c.getContext('2d');
  g.setTransform(k, 0, 0, k, 0, 0);
  renderFace(g, makeEnv(opt.t || now(), k, { export: true, ...(opt.env || {}) }), opt);
  if (opt.round) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.arc(W * k / 2, H * k / 2, W * k / 2, 0, TAU); g.fill(); }
  return c;
}

/* ---------- tree helpers ---------- */
function walk(list, fn, parent = null, depth = 0) { for (const e of list) { if (fn(e, parent, depth) === false) return false; if (e.type === 'group' && walk(e.children, fn, e, depth + 1) === false) return false; } }
function findEl(id, list = proj().elements, parent = null) {
  for (const e of list) { if (e.id === id) return { el: e, parent, list }; if (e.type === 'group') { const r = findEl(id, e.children, e); if (r) return r; } }
  return null;
}
const byId = id => findEl(id)?.el || null;
function ancestors(id) { const out = []; let f = findEl(id); while (f && f.parent) { out.unshift(f.parent); f = findEl(f.parent.id); } return out; }
function flatVisible(list = proj().elements, out = []) { for (const e of list) { if (!e.visible) continue; out.push(e); if (e.type === 'group') flatVisible(e.children, out); } return out; }
function allEls() { const out = []; walk(proj().elements, e => { out.push(e); }); return out; }

/* ---------- hit testing ---------- */
function hitLeafs(p) {
  const env = makeEnv(now(), 1), hits = [];
  const flat = flatVisible();
  for (let i = flat.length - 1; i >= 0; i--) {
    const e = flat[i]; if (e.type === 'group' || e.type === 'background') continue;
    const m = state.wm.get(e.id), bb = state.boxes.get(e.id); if (!m || !bb) continue;
    const l = m.inverse().transformPoint(new DOMPoint(p.x, p.y));
    const T = TYPES[e.type];
    if (l.x >= bb.x - 4 && l.x <= bb.x + bb.w + 4 && l.y >= bb.y - 4 && l.y <= bb.y + bb.h + 4 && (!T.hit || T.hit(e, l.x, l.y, env))) hits.push(e);
  }
  return hits;
}
/** World-space corner points of an element's box. */
function worldCorners(id) {
  const m = state.wm.get(id), bb = state.boxes.get(id); if (!m || !bb) return null;
  return [[bb.x, bb.y], [bb.x + bb.w, bb.y], [bb.x + bb.w, bb.y + bb.h], [bb.x, bb.y + bb.h]].map(([x, y]) => m.transformPoint(new DOMPoint(x, y)));
}
function worldBounds(ids) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const id of ids) { const c = worldCorners(id); if (!c) continue; for (const p of c) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); } }
  return isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
/** Matrix of the parent space an element lives in (identity at top level). */
function parentMatrix(id) {
  const f = findEl(id); if (!f || !f.parent) return new DOMMatrix();
  return state.wm.get(f.parent.id) || new DOMMatrix();
}
/** Converts a world-space delta into the element's parent space. */
function worldDeltaToParent(id, dx, dy) {
  const m = parentMatrix(id), inv = m.inverse();
  const a = inv.transformPoint(new DOMPoint(0, 0)), b = inv.transformPoint(new DOMPoint(dx, dy));
  return { dx: b.x - a.x, dy: b.y - a.y };
}
function worldToParent(id, x, y) { const p = parentMatrix(id).inverse().transformPoint(new DOMPoint(x, y)); return { x: p.x, y: p.y }; }
function parentToWorld(id, x, y) { const p = parentMatrix(id).transformPoint(new DOMPoint(x, y)); return { x: p.x, y: p.y }; }
