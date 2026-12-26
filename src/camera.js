// @ts-check
// Finding the camera inside a combined matrix (projection × view, or projection × view × model).
//
// Such a matrix looks like sixteen unrelated numbers, but the camera is all there:
//   - the w row points where the camera looks; its length is the scale of the space it is given
//   - the x and y rows, once their part along that direction is removed, point right and up, and
//     their lengths are the zoom (so the field of view)
//   - the point that the x, y and w rows all send to zero is the camera itself
//   - the depth row is a multiple of the w row plus an offset, and that gives near and far
// (This is the camera-calibration decomposition used in computer vision, applied to a clip matrix.)

import { dot, cross, len, unit, sub, add, scale as vscale, solve3, m3fromRows, m4inverse, m4mulVec, m4row } from './linalg.js';
import { readDepth, depthRange } from './projection.js';

/** @typedef {import('./linalg.js').Mat4} Mat4 */
/** @typedef {import('./linalg.js').Vec3} Vec3 */
/** @typedef {import('./linalg.js').Vec4} Vec4 */
/** @typedef {import('./projection.js').DepthInfo} DepthInfo */

/**
 * @typedef {object} Camera
 * @property {'perspective' | 'orthographic'} type
 * @property {Vec3 | null} position  the eye (perspective); the centre of the view box (orthographic); null if it cannot be found
 * @property {Vec3} forward   unit vector: where the camera looks, in the space the matrix takes its input from
 * @property {Vec3} right     unit vector: the direction that moves a point to the right on screen (+x after the divide)
 * @property {Vec3} up        unit vector: the direction that moves a point toward +y after the divide
 * @property {number} sx      zoom: horizontal
 * @property {number} sy      zoom: vertical
 * @property {number} ox      where straight ahead lands on screen, −1…1 (0: the centre)
 * @property {number} oy
 * @property {number} fovY    radians (perspective)
 * @property {number} fovX
 * @property {number} aspect
 * @property {number} unitScale   how long one input unit is in the camera's units (1 for projection × view; the model's scale for a full MVP)
 * @property {'right' | 'left'} parity  the picture is the right way round for a world of this handedness (with +y up on screen)
 * @property {boolean} clean      right, up and forward are at right angles: a real camera, not a sheared one
 * @property {boolean} depthAligned  depth follows the viewing direction (false: oblique clip plane or something unusual)
 * @property {DepthInfo | null} depth  near and far are distances in the units of the matrix's INPUT (multiply by unitScale for the camera's own units)
 * @property {string[]} issues
 */

/**
 * @param {Mat4} m  in matlens's form
 * @param {{ noise?: number, depth?: 'gl' | 'zo' | null }} [opts]
 * @returns {Camera | null}  null when the matrix has no usable w row or is not finite
 */
export function readCamera(m, opts = {}) {
  if (m.some((x) => !Number.isFinite(x))) return null;
  const size = Math.max(...m.map(Math.abs), 1e-30);
  const tol = Math.max(8 * (opts.noise || 0), 4e-7 * size);
  const r0 = m4row(m, 0), r1 = m4row(m, 1), r2 = m4row(m, 2), r3 = m4row(m, 3);
  const w3 = /** @type {Vec3} */ ([r3[0], r3[1], r3[2]]);
  const sigma = len(w3);
  /** @type {string[]} */
  const issues = [];

  if (sigma > tol) {
    // ── perspective ──
    const e3 = vscale(w3, 1 / sigma);
    const a0 = vscale([r0[0], r0[1], r0[2]], 1 / sigma), a1 = vscale([r1[0], r1[1], r1[2]], 1 / sigma), a2 = vscale([r2[0], r2[1], r2[2]], 1 / sigma);
    const ox = dot(a0, e3), oy = dot(a1, e3);
    const h = sub(a0, vscale(e3, ox)), v = sub(a1, vscale(e3, oy));
    const sx = len(h), sy = len(v);
    if (!(sx > tol / sigma) || !(sy > tol / sigma)) return null;
    const right = unit(h), up = unit(v);
    const skew = Math.abs(dot(right, up));
    const relTol = Math.max((opts.noise || 0) / Math.min(sx * sigma, sy * sigma, sigma), 5e-7);
    const clean = skew <= 8 * relTol;
    const k = dot(a2, e3);
    const off = len(sub(a2, vscale(e3, k)));
    const depthAligned = off <= Math.max(8 * relTol * Math.max(Math.abs(k), 1), 1e-6);
    const B = (r2[3] - k * r3[3]) / sigma;
    const position = solve3(m3fromRows(a0, a1, e3), [-r0[3] / sigma, -r1[3] / sigma, -r3[3] / sigma]);
    const parity = dot(cross(right, up), e3) > 0 ? 'left' : 'right';
    /** @type {DepthInfo | null} */
    let depth = null;
    if (!depthAligned) issues.push('depth-unusual');
    else if (Math.abs(B) <= tol / sigma) issues.push('depth-constant');
    else {
      const relNoise = Math.max((opts.noise || 0) / sigma / Math.max(Math.abs(B), 1e-30), 1e-12);
      // k is put together from three entries of the depth row
      const r = readDepth(k, B, { depth: opts.depth, look: parity === 'right' ? -1 : 1, relNoise, kNoise: (2 * (opts.noise || 0)) / sigma });
      depth = r.depth;
      issues.push(...r.issues);
    }
    if (!clean) issues.push('skewed');
    return {
      type: 'perspective', position, forward: e3, right, up, sx, sy, ox, oy,
      fovY: 2 * Math.atan(1 / sy), fovX: 2 * Math.atan(1 / sx), aspect: sy / sx, unitScale: sigma,
      parity, clean, depthAligned, depth, issues,
    };
  }

  // ── orthographic: w is the same everywhere ──
  const w = r3[3];
  if (!(Math.abs(w) > tol)) return null;
  const a0 = vscale([r0[0], r0[1], r0[2]], 1 / w), a1 = vscale([r1[0], r1[1], r1[2]], 1 / w), a2 = vscale([r2[0], r2[1], r2[2]], 1 / w);
  const sx = len(a0), sy = len(a1), q = len(a2);
  if (!(sx > 0) || !(sy > 0) || !(q > 0)) return null;
  const right = unit(a0), up = unit(a1), forward = unit(a2); // depth grows along `forward` (taken as: farther away)
  const relTol = Math.max((opts.noise || 0) / Math.abs(w) / Math.min(sx, sy, q), 5e-7);
  const clean = Math.abs(dot(right, up)) <= 8 * relTol && Math.abs(dot(right, forward)) <= 8 * relTol && Math.abs(dot(up, forward)) <= 8 * relTol;
  if (!clean) issues.push('skewed');
  const convention = opts.depth || (dot(cross(right, up), forward) > 0 ? 'zo' : 'gl');
  const range = depthRange(convention);
  // z_ndc = q·(forward·p) + c
  const c = r2[3] / w;
  const mid = (range.near + range.far) / 2;
  const position = solve3(m3fromRows(a0, a1, a2), [-r0[3] / w, -r1[3] / w, mid - c]);
  const along = position ? dot(forward, position) : 0; // distance of the box centre along forward
  const half = Math.abs(range.far - range.near) / 2 / q;
  return {
    type: 'orthographic', position, forward, right, up, sx, sy, ox: 0, oy: 0, fovY: 0, fovX: 0, aspect: sy / sx, unitScale: 1,
    parity: dot(cross(right, up), forward) > 0 ? 'left' : 'right', clean, depthAligned: true,
    depth: { convention, near: along - half, far: along + half, reversed: false, confidence: opts.depth ? 'told' : 'assumed', alternatives: [], k: q, B: c },
    issues,
  };
}

/**
 * The eight corners of what a camera sees, between two distances (perspective) — or of its view
 * box (orthographic). Order: near bottom-left, bottom-right, top-right, top-left, then the same far.
 * @param {Camera} cam
 * @param {number} dNear @param {number} dFar  distances in front of the eye, in the units of the matrix's input (ignored for orthographic)
 * @returns {Vec3[] | null}
 */
export function frustumCorners(cam, dNear, dFar) {
  if (!cam.position) return null;
  /** @type {Vec3[]} */
  const out = [];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  if (cam.type === 'perspective') {
    for (const d of [dNear, dFar]) {
      for (const [x, y] of corners) {
        // a point at distance d along `forward` that lands on (x, y)
        const dir = add(add(cam.forward, vscale(cam.right, (x - cam.ox) / cam.sx)), vscale(cam.up, (y - cam.oy) / cam.sy));
        out.push(add(cam.position, vscale(dir, d)));
      }
    }
    return out;
  }
  const depth = cam.depth;
  if (!depth) return null;
  const centre = dot(cam.forward, cam.position);
  for (const d of [depth.near, depth.far]) {
    for (const [x, y] of corners) {
      out.push(add(add(add(cam.position, vscale(cam.forward, d - centre)), vscale(cam.right, x / cam.sx)), vscale(cam.up, y / cam.sy)));
    }
  }
  return out;
}

/**
 * The six planes of the view volume, straight from the matrix (Gribb & Hartmann). Each plane is
 * [a, b, c, d] with a·x + b·y + c·z + d ≥ 0 for points inside, and (a, b, c) of length 1.
 * @param {Mat4} m @param {'gl' | 'zo'} depthMin  whether clip-space depth starts at −w ('gl') or 0 ('zo')
 * @returns {{ left: Vec4, right: Vec4, bottom: Vec4, top: Vec4, near: Vec4, far: Vec4 }}
 */
export function frustumPlanes(m, depthMin = 'gl') {
  const r0 = m4row(m, 0), r1 = m4row(m, 1), r2 = m4row(m, 2), r3 = m4row(m, 3);
  const plus = (/** @type {Vec4} */ a, /** @type {Vec4} */ b) => /** @type {Vec4} */ (a.map((x, i) => x + b[i]));
  const minus = (/** @type {Vec4} */ a, /** @type {Vec4} */ b) => /** @type {Vec4} */ (a.map((x, i) => x - b[i]));
  const norm = (/** @type {Vec4} */ p) => { const l = Math.hypot(p[0], p[1], p[2]); return /** @type {Vec4} */ (l > 0 ? p.map((x) => x / l) : p); };
  return {
    left: norm(plus(r3, r0)), right: norm(minus(r3, r0)),
    bottom: norm(plus(r3, r1)), top: norm(minus(r3, r1)),
    near: norm(depthMin === 'gl' ? plus(r3, r2) : r2), far: norm(minus(r3, r2)),
  };
}

/**
 * Corners of the view volume by undoing the matrix on the corners of clip space. Works for any
 * invertible matrix; points at infinity come back as null.
 * @param {Mat4} m @param {number} zNear @param {number} zFar  depth after the divide at the two ends
 * @returns {(Vec3 | null)[] | null}
 */
export function unprojectCorners(m, zNear, zFar) {
  const inv = m4inverse(m);
  if (!inv) return null;
  /** @type {(Vec3 | null)[]} */
  const out = [];
  for (const z of [zNear, zFar]) {
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = m4mulVec(inv, [x, y, z, 1]);
      out.push(Math.abs(p[3]) > 1e-12 * Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]), 1e-30) ? [p[0] / p[3], p[1] / p[3], p[2] / p[3]] : null);
    }
  }
  return out;
}
