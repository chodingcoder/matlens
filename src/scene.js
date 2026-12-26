// @ts-check
// A picture of a report: lines, points and labels in 3D, for any renderer to draw.
//
// Everything is in the report's own space (the engine's axes, the engine's units). `toView` turns
// that into the viewer's space — right-handed, Y up, looking down −Z — so that a Unity scene is
// drawn the way Unity shows it (Z going into the screen) and a Blender one with Z up.

import { add, sub, scale as vscale, len, unit, cross, dot, m3col, m3identity, m4point, m4mul, m4upper, m4translation, anyPerpendicular } from './linalg.js';
import { axisAngleFromQuat, quatFromMat3 } from './rotation.js';
import { readCamera, frustumCorners } from './camera.js';
import { findSpace, SPACES, axisVector } from './spaces.js';
import { axisMap } from './convert.js';
import { msg } from './report.js';
import { fmt } from './numfmt.js';

/** @typedef {import('./linalg.js').Vec3} Vec3 */
/** @typedef {import('./linalg.js').Mat3} Mat3 */
/** @typedef {import('./linalg.js').Mat4} Mat4 */
/** @typedef {import('./report.js').Report} Report */
/** @typedef {import('./report.js').Msg} Msg */

/**
 * @typedef {'x' | 'y' | 'z' | 'grid' | 'muted' | 'ghost' | 'object' | 'camera' | 'frustum' | 'good' | 'bad' | 'accent'} Tone
 *
 * @typedef {{ type: 'line', a: Vec3, b: Vec3, tone: Tone, dash?: boolean, bold?: boolean, arrow?: boolean }} LineItem
 * @typedef {{ type: 'point', at: Vec3, tone: Tone, label?: string | Msg }} PointItem
 * @typedef {{ type: 'label', at: Vec3, tone: Tone, text: string | Msg }} LabelItem
 * @typedef {{ type: 'face', points: Vec3[], tone: Tone }} FaceItem
 * @typedef {LineItem | PointItem | LabelItem | FaceItem} Item
 *
 * @typedef {object} Scene
 * @property {Item[]} items
 * @property {Vec3} center   the middle of what matters, in the report's space
 * @property {number} radius how far from the centre the picture has to reach
 * @property {Mat3} toView   report space → viewer space (right-handed, Y up)
 * @property {string | null} space   the engine whose axes these are
 * @property {Msg} caption
 * @property {{ yaw: number, pitch: number } | null} home  the angle to look from at first; null for the viewer's usual one
 */

const BOX_EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
const finite = (/** @type {ArrayLike<number> | null | undefined} */ v) => !!v && Array.from(v).every((x) => Number.isFinite(x));

/** @param {Item[]} items @param {Vec3[]} c @param {Tone} tone @param {boolean} [dash] */
function box(items, c, tone, dash) {
  for (const [i, j] of BOX_EDGES) items.push({ type: 'line', a: c[i], b: c[j], tone, dash });
}

/** The unit cube, half a unit either side of the origin. @returns {Vec3[]} */
const unitCube = () => [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5], [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]];

/**
 * The viewer's axes for an engine: its "into the scene" goes into the screen, its up goes up.
 * @param {string | null} space
 * @returns {Mat3}
 */
export function viewMapFor(space) {
  const s = findSpace(space);
  return s ? /** @type {Mat3} */ (axisMap(s, SPACES.three, 'look').C) : m3identity();
}

/**
 * A small camera: the view pyramid to `depth`, and a tick showing which way is up.
 * @param {Item[]} items @param {Vec3} eye @param {Vec3} forward @param {Vec3} up @param {Vec3} right
 * @param {number} depth @param {number} halfW @param {number} halfH  half-sizes at distance 1
 * @param {Tone} tone
 */
function cameraGlyph(items, eye, forward, up, right, depth, halfW, halfH, tone) {
  const corner = (/** @type {number} */ x, /** @type {number} */ y) => add(eye, vscale(add(add(forward, vscale(right, x * halfW)), vscale(up, y * halfH)), depth));
  const c = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
  for (let i = 0; i < 4; i++) {
    items.push({ type: 'line', a: eye, b: c[i], tone });
    items.push({ type: 'line', a: c[i], b: c[(i + 1) % 4], tone });
  }
  // the little roof that says which side is the top of the picture
  const top = add(vscale(add(c[2], c[3]), 0.5), vscale(up, depth * halfH * 0.5));
  items.push({ type: 'line', a: c[3], b: top, tone }, { type: 'line', a: top, b: c[2], tone });
  items.push({ type: 'point', at: eye, tone, label: msg('scene.camera') });
}

/**
 * What a camera sees, from its near plane to `dFar`.
 * @param {Item[]} items @param {import('./camera.js').Camera} cam @param {number} dNear @param {number} dFar
 * @param {boolean} cut  the far end drawn is nearer than the real far plane
 */
function frustum(items, cam, dNear, dFar, cut) {
  const c = frustumCorners(cam, dNear, dFar);
  if (!c || !c.every(finite)) return false;
  for (const [i, j] of BOX_EDGES) items.push({ type: 'line', a: c[i], b: c[j], tone: 'frustum', dash: cut && i >= 4 && j >= 4 });
  items.push({ type: 'face', points: c.slice(0, 4), tone: 'frustum' });
  if (cam.type === 'perspective' && cam.position) for (let i = 0; i < 4; i++) items.push({ type: 'line', a: cam.position, b: c[i], tone: 'frustum', dash: true });
  return true;
}

/**
 * @param {Report} report
 * @returns {Scene | null}  null when there is nothing to draw (a broken matrix, a list of numbers that is no shape)
 */
export function buildScene(report) {
  /** @type {Item[]} */
  const items = [];
  const d = report.data || {};
  /** @type {Vec3[]} */
  const reach = [];   // the points the picture must contain
  const space = d.spaces ? d.spaces.to : d.space || (d.input && d.input.engine) || null;
  let caption = msg('scene.caption.generic');
  /** @type {Vec3} */
  let center = [0, 0, 0];
  let drawOrigin = true;
  /** @type {Vec3 | null} */
  let looking = null;   // which way the camera in the picture looks, if there is one

  if (report.kind === 'trace' && d.trace && d.matrices) {
    // ── the camera, what it sees, and where the point is ──
    const m = d.matrices;
    /** @type {Mat4 | null} */
    const vp = m.projection && m.view ? m4mul(m.projection, m.view) : m.projection ? m.projection : m.mvp && !m.projection ? m.mvp : null;
    const model = m.projection && m.model ? m.model : null;
    /** @type {Vec3[]} */
    const pts = (d.points || []).map((/** @type {number[]} */ p) => {
      const q = model ? m4point(model, p) : [p[0], p[1], p[2], 1];
      return /** @type {Vec3} */ ([q[0], q[1], q[2]]);
    }).filter(finite);
    const cam = vp ? readCamera(vp, {}) : null;
    const eye = cam && cam.position && finite(cam.position) ? cam.position : null;
    pts.forEach((p, i) => {
      const inside = d.trace.points[i] && d.trace.points[i].inside;
      items.push({ type: 'point', at: p, tone: inside ? 'good' : 'bad', label: pts.length > 1 ? String(i + 1) : msg('scene.point') });
      if (eye) items.push({ type: 'line', a: eye, b: p, tone: inside ? 'good' : 'bad', dash: true });
      reach.push(p);
    });
    if (pts.length === 3) {
      const culled = d.trace.facing && d.trace.facing.culled;
      items.push({ type: 'face', points: pts, tone: culled ? 'bad' : 'object' });
      for (let i = 0; i < 3; i++) items.push({ type: 'line', a: pts[i], b: pts[(i + 1) % 3], tone: culled ? 'bad' : 'object', bold: true });
    }
    if (cam && eye) {
      const far = Math.max(...pts.map((p) => Math.abs(dot(sub(p, eye), cam.forward))), 0);
      const near = cam.depth && cam.depth.near > 0 ? cam.depth.near : 0;
      const realFar = cam.depth ? cam.depth.far : Infinity;
      const size = Math.max(far * 1.35, near * 4, len(eye) * 0.6, 1e-6);
      const shown = cam.type === 'perspective' ? Math.min(realFar > near ? realFar : size, size) : 0;
      if (frustum(items, cam, Math.min(near, shown), shown, shown < realFar)) {
        const c = frustumCorners(cam, Math.min(near, shown), shown);
        if (c) reach.push(...c.filter(finite));
      }
      items.push({ type: 'point', at: eye, tone: 'camera', label: msg('scene.camera') });
      reach.push(eye);
      looking = cam.forward;
      caption = msg('scene.caption.trace');
    } else caption = msg('scene.caption.trace-no-camera');
  } else if (d.camera && d.camera.position && finite(d.camera.position)) {
    // ── projection × view: a camera somewhere in the world ──
    const cam = d.camera;
    const near = cam.depth && cam.depth.near > 0 ? cam.depth.near : 0;
    const realFar = cam.depth ? cam.depth.far : Infinity;
    const away = len(cam.position);
    const size = Math.max(away * 1.4, near * 6, 1);
    const shown = cam.type === 'perspective' ? Math.min(realFar > near ? realFar : size, size) : 0;
    if (frustum(items, cam, Math.min(near, shown), shown, shown < realFar)) {
      const c = frustumCorners(cam, Math.min(near, shown), shown);
      if (c) reach.push(...c.filter(finite));
    }
    items.push({ type: 'point', at: cam.position, tone: 'camera', label: msg('scene.camera') });
    reach.push(cam.position);
    looking = cam.forward;
    caption = msg(shown < realFar ? 'scene.caption.camera-cut' : 'scene.caption.camera');
  } else if (d.projection && d.projection.depth) {
    // ── a projection alone: the camera sits at the origin ──
    const p = d.projection;
    const look = p.look || -1;
    /** @type {import('./camera.js').Camera} */
    const cam = /** @type {any} */ ({
      type: p.type, position: [0, 0, 0], forward: [0, 0, look], right: [1, 0, 0], up: [0, 1, 0],
      sx: Math.abs(p.sx), sy: Math.abs(p.sy), ox: p.ox || 0, oy: p.oy || 0, depth: p.depth,
    });
    const near = p.depth.near > 0 ? p.depth.near : 0;
    const realFar = p.depth.far;
    if (p.type === 'perspective') {
      // a frustum drawn to scale is a needle: show the first stretch of it
      const shown = realFar > near ? Math.min(realFar, Math.max(near * 12, 1e-9)) : Math.max(near * 12, 1);
      const cut = shown < realFar;
      if (frustum(items, cam, Math.min(near, shown), shown, cut)) {
        const c = /** @type {Vec3[]} */ (frustumCorners(cam, Math.min(near, shown), shown));
        reach.push(...c);
        items.push({ type: 'label', at: vscale(add(c[2], c[3]), 0.5), tone: 'frustum', text: `near ${fmt(p.depth.near, 4)}` });
        items.push({ type: 'label', at: vscale(add(c[6], c[7]), 0.5), tone: 'frustum', text: cut ? msg('scene.far-cut', { far: realFar === Infinity ? '∞' : fmt(realFar, 4) }) : `far ${fmt(realFar, 4)}` });
      }
      caption = msg(cut ? 'scene.caption.projection-cut' : 'scene.caption.projection');
    } else {
      const c = [];
      for (const z of [p.depth.near, p.depth.far]) for (const [x, y] of [[p.left, p.bottom], [p.right, p.bottom], [p.right, p.top], [p.left, p.top]]) c.push(/** @type {Vec3} */ ([x, y, look * z]));
      if (c.every(finite)) {
        box(items, c, 'frustum');
        items.push({ type: 'face', points: c.slice(0, 4), tone: 'frustum' });
        reach.push(...c);
        items.push({ type: 'label', at: vscale(add(c[2], c[3]), 0.5), tone: 'frustum', text: `near ${fmt(p.depth.near, 4)}` });
        items.push({ type: 'label', at: vscale(add(c[6], c[7]), 0.5), tone: 'frustum', text: `far ${fmt(p.depth.far, 4)}` });
      }
      caption = msg('scene.caption.orthographic');
    }
    items.push({ type: 'point', at: [0, 0, 0], tone: 'camera', label: msg('scene.camera') });
    // the line of sight, out to the furthest thing drawn — which is behind the camera when near and far are negative
    const end = reach.reduce((a, q) => (Math.abs(q[2]) > Math.abs(a) ? q[2] : a), look * 1e-9);
    items.push({ type: 'line', a: [0, 0, 0], b: [0, 0, end], tone: 'camera', dash: true });
    reach.push([0, 0, 0]);
    drawOrigin = false;
    looking = [0, 0, look];
  } else if (report.what.id === 'what.view' && d.viewCamera && finite(d.viewCamera.position)) {
    // ── a view matrix: where the camera is ──
    const v = d.viewCamera;
    const away = Math.max(len(v.position), 1);
    cameraGlyph(items, v.position, unit(v.toward), unit(v.up), unit(v.right), away * 0.35, 0.62, 0.35, 'camera');
    items.push({ type: 'line', a: v.position, b: add(v.position, vscale(unit(v.toward), away)), tone: 'camera', dash: true });
    reach.push(v.position, add(v.position, vscale(unit(v.toward), away)));
    looking = unit(v.toward);
    caption = msg('scene.caption.view');
  } else if ((d.affine || (d.converted && d.converted.matrix && !d.converted.fix)) && d.matrix && finite(d.matrix)) {
    // ── a transform: what it does to a unit cube ──
    const M = /** @type {Mat4} */ (d.matrix);
    const o = m4translation(M);
    const L = m4upper(M);
    const cube = unitCube();
    box(items, cube, 'ghost', true);
    const moved = cube.map((p) => { const q = m4point(M, p); return /** @type {Vec3} */ ([q[0], q[1], q[2]]); });
    box(items, moved, 'object');
    items.push({ type: 'face', points: [moved[4], moved[5], moved[6], moved[7]], tone: 'object' });
    for (const [j, tone] of /** @type {[number, Tone][]} */ ([[0, 'x'], [1, 'y'], [2, 'z']])) {
      const tip = add(o, m3col(L, j));
      items.push({ type: 'line', a: o, b: tip, tone, bold: true, arrow: true });
      reach.push(tip);
    }
    if (len(o) > 1e-9) items.push({ type: 'line', a: [0, 0, 0], b: o, tone: 'muted', dash: true });
    reach.push(...moved, ...cube);
    caption = msg('scene.caption.transform');
  } else if (finite(d.rotation) || (d.converted && finite(d.converted.rotation))) {
    // ── a rotation: where the three axes go ──
    const R = /** @type {Mat3} */ (finite(d.rotation) ? d.rotation : d.converted.rotation);
    for (const [j, tone, name] of /** @type {[number, Tone, string][]} */ ([[0, 'x', 'X′'], [1, 'y', 'Y′'], [2, 'z', 'Z′']])) {
      const tip = m3col(R, j);
      items.push({ type: 'line', a: [0, 0, 0], b: tip, tone, bold: true, arrow: true });
      items.push({ type: 'label', at: vscale(tip, 1.12), tone, text: name });
      reach.push(tip);
    }
    const aa = axisAngleFromQuat(quatFromMat3(R));
    if (aa.angle > 1e-6) {
      items.push({ type: 'line', a: vscale(aa.axis, -1.3), b: vscale(aa.axis, 1.3), tone: 'accent', dash: true });
      // the arc a point travels: from a vector across the axis to where the rotation takes it
      const start = unit(anyPerpendicular(aa.axis));
      const side = cross(aa.axis, start);
      const steps = Math.max(6, Math.ceil(aa.angle / 0.12));
      let prev = vscale(start, 0.55);
      for (let i = 1; i <= steps; i++) {
        const t = (aa.angle * i) / steps;
        const p = vscale(add(vscale(start, Math.cos(t)), vscale(side, Math.sin(t))), 0.55);
        items.push({ type: 'line', a: prev, b: p, tone: 'accent', arrow: i === steps });
        prev = p;
      }
    }
    reach.push([1.3, 1.3, 1.3], [-1.3, -1.3, -1.3]);
    caption = msg('scene.caption.rotation');
  } else {
    const v = d.converted && (d.converted.position || d.converted.direction) ? (d.converted.position || d.converted.direction) : d.vector;
    if (!v || v.length !== 3 || !finite(v)) return null;
    // ── a point or a direction ──
    const p = /** @type {Vec3} */ ([v[0], v[1], v[2]]);
    const direction = !!(d.converted && d.converted.direction);
    items.push({ type: 'line', a: [0, 0, 0], b: p, tone: 'accent', bold: true, arrow: direction });
    items.push({ type: 'point', at: p, tone: 'accent', label: `(${p.map((x) => fmt(x, 3)).join(', ')})` });
    reach.push(p);
    // the drop to the ground, so the eye can place the point in depth
    const s = findSpace(space);
    const upAxis = s ? axisVector(s.up) : /** @type {Vec3} */ ([0, 1, 0]);
    const foot = sub(p, vscale(upAxis, dot(p, upAxis)));
    if (len(sub(p, foot)) > 1e-9) items.push({ type: 'line', a: p, b: foot, tone: 'muted', dash: true }, { type: 'line', a: [0, 0, 0], b: foot, tone: 'muted', dash: true });
    caption = msg(direction ? 'scene.caption.direction' : 'scene.caption.point');
  }

  if (!reach.length) return null;
  if (drawOrigin) reach.push([0, 0, 0]);

  // ── how big the picture is ──
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of reach) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
  center = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  let radius = Math.max(...reach.map((p) => len(sub(p, center))), 1e-9);
  if (!Number.isFinite(radius)) return null;

  // ── the world: its three axes and a floor ──
  const s = findSpace(space);
  const upAxis = s ? axisVector(s.up) : /** @type {Vec3} */ ([0, 1, 0]);
  const axisLen = drawOrigin ? Math.max(radius * 0.45, Math.min(1, radius)) : radius * 0.3;
  for (const [axis, tone, name] of /** @type {[Vec3, Tone, string][]} */ ([[[1, 0, 0], 'x', 'X'], [[0, 1, 0], 'y', 'Y'], [[0, 0, 1], 'z', 'Z']])) {
    items.push({ type: 'line', a: [0, 0, 0], b: vscale(axis, axisLen), tone, arrow: true });
    items.push({ type: 'label', at: vscale(axis, axisLen * 1.1), tone, text: name });
  }
  if (drawOrigin) radius = Math.max(radius, len(center) + axisLen * 0.2);
  // a floor of squares through the origin, across the up axis; one square is a round number of units
  const span = radius + len(center);
  const step = niceStep(span / 5);
  const cells = Math.min(Math.ceil(span / step), 12);
  const u = pickFloorAxis(upAxis);
  const w = cross(upAxis, u);
  for (let i = -cells; i <= cells; i++) {
    items.unshift({ type: 'line', a: add(vscale(u, i * step), vscale(w, -cells * step)), b: add(vscale(u, i * step), vscale(w, cells * step)), tone: 'grid' });
    items.unshift({ type: 'line', a: add(vscale(w, i * step), vscale(u, -cells * step)), b: add(vscale(w, i * step), vscale(u, cells * step)), tone: 'grid' });
  }

  const toView = viewMapFor(space);
  return { items, center, radius, toView, space: s ? s.id : null, caption: { id: caption.id, p: { ...(caption.p || {}), step: fmt(step, 3), space: s ? s.name : null } }, home: looking ? sideView(toViewer(toView, looking)) : null };
}

/**
 * The angle to look from so that a camera in the picture is seen from behind and to one side,
 * looking from left to right — not end-on, where its view pyramid collapses into a rectangle.
 * The viewer's eye sits in the direction (−sin yaw, ·, cos yaw); screen-right is (cos yaw, ·, sin yaw).
 * @param {Vec3} forward  in the viewer's space
 */
export function sideView(forward) {
  const h = Math.hypot(forward[0], forward[2]);
  if (h < 0.2) return { yaw: -0.62, pitch: forward[1] > 0 ? -0.35 : 0.75 };   // looking straight up or down: any side will do
  const fx = forward[0] / h, fz = forward[2] / h;
  const turn = (115 * Math.PI) / 180;
  for (const a of [turn, -turn]) {
    const dx = fx * Math.cos(a) - fz * Math.sin(a), dz = fx * Math.sin(a) + fz * Math.cos(a);
    const yaw = Math.atan2(-dx, dz);
    if (fx * Math.cos(yaw) + fz * Math.sin(yaw) > 0) return { yaw, pitch: 0.36 };
  }
  return { yaw: -0.62, pitch: 0.36 };
}

/** One of the two world axes that lie on the floor. @param {Vec3} up @returns {Vec3} */
function pickFloorAxis(up) {
  return Math.abs(up[0]) > 0.5 ? [0, 1, 0] : [1, 0, 0];
}

/** 1, 2 or 5 times a power of ten, at least x. @param {number} x */
export function niceStep(x) {
  if (!(x > 0) || !Number.isFinite(x)) return 1;
  const p = 10 ** Math.floor(Math.log10(x));
  const f = x / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

/** A direction in the report's space, as the viewer sees it. @param {Mat3} toView @param {Vec3} v @returns {Vec3} */
export const toViewer = (toView, v) => [
  toView[0] * v[0] + toView[1] * v[1] + toView[2] * v[2],
  toView[3] * v[0] + toView[4] * v[1] + toView[5] * v[2],
  toView[6] * v[0] + toView[7] * v[1] + toView[8] * v[2],
];
