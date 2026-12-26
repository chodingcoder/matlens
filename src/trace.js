// @ts-check
// Following a point from where it was written down to the pixel it lands on — or to the place
// where it leaves the picture.
//
//   local ──model──▶ world ──view──▶ view ──projection──▶ clip ──÷w──▶ NDC ──viewport──▶ pixel
//
// A point is drawn when its clip coordinates satisfy  −w ≤ x ≤ w,  −w ≤ y ≤ w,  zmin·w ≤ z ≤ w
// with w > 0 (zmin is −1 for OpenGL-style depth, 0 for everything else). Each of those can fail,
// and each failure has a plain meaning: behind the camera, off one edge, nearer than the near
// plane, beyond the far plane.
//
// When the point is not drawn, the trace also tries the classic mistakes one at a time — a
// transposed matrix, the camera's own matrix passed where its inverse belongs, a projection that
// looks the other way — and reports which single change would bring the point on screen.

import { m4mul, m4mulVec, m4transpose, m4inverse, m4identity, dot, sub, maxDiff, maxAbs } from './linalg.js';
import { readPerspective, readOrthographic } from './projection.js';
import { readCamera } from './camera.js';

/** @typedef {import('./linalg.js').Mat4} Mat4 */
/** @typedef {import('./linalg.js').Vec3} Vec3 */
/** @typedef {import('./linalg.js').Vec4} Vec4 */

/**
 * @typedef {object} TraceInput
 * @property {Mat4} [model]       local → world
 * @property {Mat4} [view]        world → view (camera) space
 * @property {Mat4} [projection]  view → clip
 * @property {Mat4} [combined]    everything in one matrix (projection × view, or projection × view × model); used instead of the three above
 * @property {ArrayLike<number>[]} points  one point, or three for a triangle
 * @property {{ width: number, height: number }} [viewport]
 * @property {'gl' | 'zo'} [depth]        clip-space depth range of the API; inferred from the projection when not given
 * @property {'up' | 'down'} [ndcY]       'down' for Vulkan
 * @property {'ccw' | 'cw' | null} [frontFace]
 * @property {'none' | 'back' | 'front'} [cull]
 *
 * @typedef {object} Step
 * @property {'local' | 'world' | 'view' | 'input' | 'clip' | 'ndc' | 'pixel'} space
 * @property {'model' | 'view' | 'projection' | 'combined' | 'divide' | 'viewport' | null} by  what produced it
 * @property {number[]} value
 *
 * @typedef {object} Outside
 * @property {'not-finite' | 'behind' | 'w-zero' | 'left' | 'right' | 'bottom' | 'top' | 'near' | 'far'} id
 * @property {number} by  how far: fraction of the screen's width or height beyond the edge; distance for behind / near / far when it is known (else NaN)
 * @property {string | null} at  for 'not-finite': the step where the bad number first appeared
 *
 * @typedef {object} PointTrace
 * @property {Step[]} steps
 * @property {boolean} inside
 * @property {Outside[]} outside
 * @property {[number, number] | null} pixel   from the top-left corner of the image
 * @property {number | null} depth             the value written to the depth buffer, 0…1
 * @property {{ ahead: number, right: number, up: number } | null} relative  where the point is as the camera sees it, in the units of the space the camera was found in
 *
 * @typedef {object} WhatIf
 * @property {string} id   'transpose-model' | 'transpose-view' | 'transpose-projection' | 'transpose-combined' | 'invert-view' | 'flip-look' | 'depth-gl'
 * @property {number} fixes  how many of the points it brings on screen
 * @property {([number, number] | null)[]} pixels
 *
 * @typedef {object} Facing
 * @property {'ccw' | 'cw' | 'edge-on'} winding  as it appears on screen
 * @property {boolean | null} front   null when the API has no default front face and none was given
 * @property {boolean} culled
 * @property {boolean} mirrored       the model (or combined) matrix mirrors, which is what reverses the winding
 *
 * @typedef {object} Trace
 * @property {PointTrace[]} points
 * @property {boolean} visible        at least part of it is on screen and not culled
 * @property {'all' | 'some' | 'none'} inside
 * @property {string[]} sharedOutside the sides every point is outside of (the whole thing is out of view that way)
 * @property {Facing | null} facing   for a triangle
 * @property {WhatIf[]} whatIf        single changes that would bring it on screen (only when it is not)
 * @property {{ depth: 'gl' | 'zo', depthAssumed: boolean, reversed: boolean, near: number | null, far: number | null, look: -1 | 1 | null, perspective: boolean | null }} setup
 * @property {string[]} notes         'depth-mismatch-gl-on-zo' | 'depth-mismatch-zo-on-gl' | 'no-projection' | 'mirrored'
 */

const EDGE = 1e-9;

/**
 * @param {{ name: 'model' | 'view' | 'projection' | 'combined', m: Mat4 }[]} stages
 * @param {ArrayLike<number>} point
 * @param {{ zmin: number, reversed: boolean, near: number | null, far: number | null, perspective: boolean | null, viewport: { width: number, height: number } | null, ndcY: 'up' | 'down', glDepth: boolean, start: Step['space'] }} o
 * @returns {PointTrace}
 */
function tracePoint(stages, point, o) {
  /** @type {Step[]} */
  const steps = [{ space: o.start, by: null, value: [point[0], point[1], point[2], point.length > 3 ? point[3] : 1] }];
  const after = { model: 'world', view: 'view', projection: 'clip', combined: 'clip' };
  let v = /** @type {Vec4} */ (steps[0].value);
  for (const s of stages) {
    v = m4mulVec(s.m, v);
    steps.push({ space: /** @type {Step['space']} */ (after[s.name]), by: s.name, value: v });
  }
  /** @type {Outside[]} */
  const outside = [];
  const bad = steps.find((s) => s.value.some((x) => !Number.isFinite(x)));
  if (bad) {
    outside.push({ id: 'not-finite', by: NaN, at: bad.by });
    return { steps, inside: false, outside, pixel: null, depth: null, relative: null };
  }
  const [x, y, z, w] = v;
  const size = Math.max(Math.abs(x), Math.abs(y), Math.abs(z), Math.abs(w), 1e-300);
  if (Math.abs(w) <= 1e-12 * size) outside.push({ id: 'w-zero', by: NaN, at: null });
  else if (w < 0) outside.push({ id: 'behind', by: o.perspective ? -w : NaN, at: null });
  else {
    const e = EDGE * w;
    if (x < -w - e) outside.push({ id: 'left', by: (-x / w - 1) / 2, at: null });
    if (x > w + e) outside.push({ id: 'right', by: (x / w - 1) / 2, at: null });
    if (y < -w - e) outside.push({ id: o.ndcY === 'up' ? 'bottom' : 'top', by: (-y / w - 1) / 2, at: null });
    if (y > w + e) outside.push({ id: o.ndcY === 'up' ? 'top' : 'bottom', by: (y / w - 1) / 2, at: null });
    // w is the distance in front of the camera for a standard perspective projection
    const d = o.perspective ? w : NaN;
    if (z < o.zmin * w - e) outside.push({ id: o.reversed ? 'far' : 'near', by: o.reversed ? (o.far !== null ? d - o.far : NaN) : (o.near !== null ? o.near - d : NaN), at: null });
    if (z > w + e) outside.push({ id: o.reversed ? 'near' : 'far', by: o.reversed ? (o.near !== null ? o.near - d : NaN) : (o.far !== null ? d - o.far : NaN), at: null });
  }
  /** @type {[number, number] | null} */
  let pixel = null;
  let depth = null;
  if (w > 0 && Math.abs(w) > 1e-12 * size) {
    const ndc = [x / w, y / w, z / w];
    steps.push({ space: 'ndc', by: 'divide', value: ndc });
    depth = o.glDepth ? (ndc[2] + 1) / 2 : ndc[2];
    if (o.viewport) {
      const px = (ndc[0] * 0.5 + 0.5) * o.viewport.width;
      const py = (o.ndcY === 'up' ? 1 - (ndc[1] * 0.5 + 0.5) : ndc[1] * 0.5 + 0.5) * o.viewport.height;
      pixel = [px, py];
      steps.push({ space: 'pixel', by: 'viewport', value: [px, py, depth] });
    }
  }
  return { steps, inside: outside.length === 0, outside, pixel, depth, relative: null };
}

/**
 * @param {TraceInput} input
 * @returns {Trace}
 */
export function trace(input) {
  /** @type {{ name: 'model' | 'view' | 'projection' | 'combined', m: Mat4 }[]} */
  const stages = [];
  if (input.combined) stages.push({ name: 'combined', m: input.combined });
  else {
    if (input.model) stages.push({ name: 'model', m: input.model });
    if (input.view) stages.push({ name: 'view', m: input.view });
    if (input.projection) stages.push({ name: 'projection', m: input.projection });
  }
  /** @type {string[]} */
  const notes = [];
  const last = stages[stages.length - 1];
  const hasProjection = !!last && (last.name === 'projection' || last.name === 'combined');
  if (!hasProjection) notes.push('no-projection');

  // what the projection says about itself
  let reversed = false, near = null, far = null, look = null, perspective = null;
  /** @type {'gl' | 'zo' | null} */
  let own = null;
  const proj = input.projection ? readPerspective(input.projection, { depth: input.depth }) || readOrthographic(input.projection, { depth: input.depth }) : null;
  const cam = !proj && input.combined ? readCamera(input.combined, { depth: input.depth }) : null;
  const ownFree = input.projection ? readPerspective(input.projection) || readOrthographic(input.projection) : input.combined ? readCamera(input.combined) : null;
  const depthInfo = proj ? proj.depth : cam ? cam.depth : null;
  if (depthInfo && Number.isFinite(depthInfo.near)) {
    reversed = depthInfo.reversed; near = depthInfo.near; far = depthInfo.far;
  }
  if (proj) { look = proj.look; perspective = proj.type === 'perspective'; }
  if (cam) perspective = cam.type === 'perspective';
  if (ownFree && ownFree.depth && ownFree.depth.confidence !== 'assumed') own = ownFree.depth.convention.startsWith('gl') ? 'gl' : 'zo';

  const depth = input.depth || (depthInfo ? (depthInfo.convention.startsWith('gl') ? 'gl' : 'zo') : 'gl');
  const depthAssumed = !input.depth;
  if (input.depth && own && own !== input.depth) notes.push(own === 'gl' ? 'depth-mismatch-gl-on-zo' : 'depth-mismatch-zo-on-gl');

  const start = input.combined ? 'input' : input.model ? 'local' : input.view ? 'world' : 'view';
  const base = {
    zmin: depth === 'gl' ? -1 : 0, reversed, near, far, perspective,
    viewport: input.viewport || null, ndcY: input.ndcY || 'up', glDepth: depth === 'gl', start: /** @type {Step['space']} */ (start),
  };
  const points = input.points.map((p) => tracePoint(stages, p, base));

  // where each point is as the camera sees it
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const viewStep = pt.steps.find((s) => s.space === 'view');
    if (viewStep && viewStep.value.every(Number.isFinite)) {
      const s = look ?? -1;
      pt.relative = { ahead: s * viewStep.value[2], right: viewStep.value[0] + 0, up: viewStep.value[1] + 0 };
    } else if (cam && cam.position && cam.type === 'perspective') {
      const p = input.points[i];
      const d = sub([p[0], p[1], p[2]], cam.position);
      pt.relative = { ahead: dot(cam.forward, d), right: dot(cam.right, d), up: dot(cam.up, d) };
    }
  }

  const insideCount = points.filter((p) => p.inside).length;
  const sides = ['behind', 'left', 'right', 'bottom', 'top', 'near', 'far', 'not-finite', 'w-zero'];
  const sharedOutside = sides.filter((id) => points.length > 0 && points.every((p) => p.outside.some((o) => o.id === id)));

  // a triangle: which way round it appears, and whether culling removes it
  /** @type {Facing | null} */
  let facing = null;
  const mirrored = stages.filter((s) => s.name !== 'projection').some((s) => {
    const m = s.m;
    const det3 = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);
    return s.name !== 'combined' && det3 < 0;
  });
  if (points.length === 3 && hasProjection && points.every((p) => !p.outside.some((o) => o.id === 'not-finite'))) {
    const c = points.map((p) => /** @type {Step} */ (p.steps.find((s) => s.space === 'clip')).value);
    // the sign of this determinant is the winding after the divide, and stays right when a corner is behind the camera
    const det = c[0][0] * (c[1][1] * c[2][3] - c[1][3] * c[2][1]) - c[0][1] * (c[1][0] * c[2][3] - c[1][3] * c[2][0]) + c[0][3] * (c[1][0] * c[2][1] - c[1][1] * c[2][0]);
    const scale = Math.max(...c.flat().map(Math.abs), 1e-300) ** 3;
    /** @type {Facing['winding']} */
    let winding = Math.abs(det) <= 1e-12 * scale ? 'edge-on' : (det > 0) !== (base.ndcY === 'down') ? 'ccw' : 'cw';
    const frontFace = input.frontFace === undefined ? null : input.frontFace;
    const front = winding === 'edge-on' || frontFace === null ? null : winding === frontFace;
    const cull = input.cull || 'none';
    const culled = winding === 'edge-on' || (front !== null && ((cull === 'back' && !front) || (cull === 'front' && front)));
    facing = { winding, front, culled, mirrored };
  }
  if (mirrored) notes.push('mirrored');

  const inside = insideCount === points.length ? 'all' : insideCount > 0 ? 'some' : 'none';
  // part of a triangle can be on screen with every corner off it; only "all corners off the same side" is surely invisible
  const maybeOn = points.length === 3 ? sharedOutside.length === 0 : inside !== 'none';
  const visible = hasProjection && maybeOn && !(facing && facing.culled);

  /** @type {WhatIf[]} */
  const whatIf = [];
  if (hasProjection && inside !== 'all') {
    /** @param {string} id @param {typeof stages} alt @param {Partial<typeof base>} [changes] */
    const attempt = (id, alt, changes) => {
      const o = { ...base, ...changes };
      const res = input.points.map((p) => tracePoint(alt, p, o));
      const fixes = res.filter((r, i) => r.inside && !points[i].inside).length;
      const breaks = res.filter((r, i) => !r.inside && points[i].inside).length;
      if (fixes > 0 && breaks === 0 && res.every((r) => r.inside)) whatIf.push({ id, fixes, pixels: res.map((r) => r.pixel) });
    };
    for (let i = 0; i < stages.length; i++) {
      const s = stages[i];
      const t = m4transpose(s.m);
      if (maxDiff(t, s.m) > 1e-9 * Math.max(maxAbs(s.m), 1e-30)) attempt(`transpose-${s.name}`, stages.map((x, j) => (j === i ? { ...x, m: t } : x)));
      if (s.name === 'view') {
        const inv = m4inverse(s.m);
        if (inv) attempt('invert-view', stages.map((x, j) => (j === i ? { ...x, m: inv } : x)));
      }
      if (s.name === 'projection' && perspective) {
        // the same projection for a camera that looks down the other Z direction
        const flip = m4mul(s.m, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1]);
        attempt('flip-look', stages.map((x, j) => (j === i ? { ...x, m: flip } : x)));
      }
    }
    // 0…1 lies inside −1…1, so widening the range can bring a point in; narrowing it never can
    if (depth === 'zo') attempt('depth-gl', stages, { zmin: -1, glDepth: true });
  }

  return {
    points, visible, inside, sharedOutside, facing, whatIf,
    setup: { depth, depthAssumed, reversed, near, far, look, perspective },
    notes,
  };
}

/**
 * Which product of its parts a combined matrix is. Tries every order, with each part as given or
 * transposed. All matrices are in matlens's form (they multiply column vectors), so there is one
 * right answer: projection × view × model.
 *
 * @param {Mat4} target
 * @param {Record<string, Mat4>} parts  two or three named matrices, e.g. { model, view, projection }
 * @param {number} [tolerance] relative
 * @returns {{ order: string[], transposed: string[], verdict: 'pipeline' | 'reversed' | 'pipeline-transposed' | 'other', error: number }[]}
 *   matches, simplest first; `order` is left to right as multiplied.
 *   'pipeline'            the right order
 *   'reversed'            model × view × projection: the order for row vectors, used with column-vector matrices
 *   'pipeline-transposed' the right product, but the combined matrix is written the other way round from its parts
 */
export function matchProduct(target, parts, tolerance = 1e-5) {
  const names = Object.keys(parts);
  if (names.length < 2 || names.length > 3) throw new RangeError('matchProduct needs two or three matrices');
  /** @type {string[][]} */
  const perms = [];
  const permute = (/** @type {string[]} */ rest, /** @type {string[]} */ acc) => {
    if (!rest.length) { perms.push(acc); return; }
    for (let i = 0; i < rest.length; i++) permute([...rest.slice(0, i), ...rest.slice(i + 1)], [...acc, rest[i]]);
  };
  permute(names, []);
  const size = Math.max(maxAbs(target), 1e-30);
  const pipeline = ['projection', 'view', 'model'].filter((n) => names.includes(n));
  const known = pipeline.length === names.length;
  /** @type {ReturnType<typeof matchProduct>} */
  const out = [];
  for (const order of perms) {
    for (let mask = 0; mask < 1 << names.length; mask++) {
      const transposed = names.filter((_, i) => mask & (1 << i));
      let prod = m4identity();
      for (const n of order) prod = m4mul(prod, transposed.includes(n) ? m4transpose(parts[n]) : parts[n]);
      const error = maxDiff(prod, target) / size;
      if (error > tolerance) continue;
      const forward = known && order.join() === pipeline.join(), backward = known && order.join() === pipeline.slice().reverse().join();
      /** @type {ReturnType<typeof matchProduct>[number]['verdict']} */
      let verdict = 'other';
      if (forward && transposed.length === 0) verdict = 'pipeline';
      else if (backward && transposed.length === 0) verdict = 'reversed';
      else if (backward && transposed.length === names.length) verdict = 'pipeline-transposed'; // Mᵀ·Vᵀ·Pᵀ = (P·V·M)ᵀ
      out.push({ order, transposed, verdict, error });
    }
  }
  const rank = { pipeline: 0, 'pipeline-transposed': 1, reversed: 2, other: 3 };
  out.sort((a, b) => rank[a.verdict] - rank[b.verdict] || a.transposed.length - b.transposed.length || a.error - b.error);
  return out;
}
