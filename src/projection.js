// @ts-check
// Projection matrices: taking them apart and building them.
//
// A perspective projection in matlens's form (row order, column vectors):
//
//     sx   0   ox   0          sx, sy   how much the view is zoomed (1 / tan(fov / 2), and that over the aspect)
//      0  sy   oy   0          ox, oy   off-centre shift (0 for an ordinary camera)
//      0   0    A   B          A, B     where depth lands
//      0   0    s   0          s        −1: the camera looks down −Z   +1: it looks down +Z
//
// For a point at distance d in front of the camera, depth after the divide is  z = k + B / d  with
// k = A·s. Everything about near, far and the depth convention follows from k and B:
//
//     convention            near is where    far is where     B      at d → ∞
//     'gl'      −1 … 1      z = −1           z = +1           < 0    k (1 when far is infinite)
//     'zo'       0 … 1      z = 0            z = 1            < 0    k (1 when far is infinite)
//     'zo-rev'   1 … 0      z = 1            z = 0            > 0    k (0 when far is infinite)
//     'gl-rev'   1 … −1     z = 1            z = −1           > 0    k (−1 when far is infinite)
//
// The first two cannot be told apart for certain: the same numbers read as 'gl' with near 0.1 are a
// valid 'zo' projection with near 0.1998. What gives it away is that people type 0.1, not 0.1998.

import { niceError } from './numfmt.js';

/** @typedef {import('./linalg.js').Mat4} Mat4 */
/** @typedef {'gl' | 'zo' | 'zo-rev' | 'gl-rev'} DepthConvention */

/**
 * @typedef {object} DepthInfo
 * @property {DepthConvention} convention
 * @property {number} near
 * @property {number} far      may be Infinity
 * @property {boolean} reversed
 * @property {'told' | 'likely' | 'assumed'} confidence
 * @property {{ convention: DepthConvention, near: number, far: number }[]} alternatives  the other ways the same numbers can be read
 * @property {number} k
 * @property {number} B
 * @property {boolean} [rough]  the far plane is known only roughly: the digits run out
 *
 * @typedef {object} Projection
 * @property {'perspective' | 'orthographic'} type
 * @property {-1 | 1} look           the view-space axis the camera looks along: −1 for −Z, +1 for +Z
 * @property {number} sx
 * @property {number} sy
 * @property {number} ox
 * @property {number} oy
 * @property {boolean} flipX
 * @property {boolean} flipY
 * @property {number} fovY           radians (perspective)
 * @property {number} fovX           radians (perspective)
 * @property {number} aspect         width / height
 * @property {boolean} offCenter
 * @property {DepthInfo} depth
 * @property {number} left           at the near plane for a perspective projection
 * @property {number} right
 * @property {number} bottom
 * @property {number} top
 * @property {number} wScale         the size of the w row's entry (1 in every standard projection)
 * @property {string[]} issues       'near-not-positive' | 'far-not-beyond-near' | 'w-scale' | 'depth-constant' | 'depth-unusual'
 * @property {number | null} fovDegreesBug  the field of view in degrees that, passed to a function expecting radians, gives exactly this matrix
 */

/** Near and far for one way of reading k and B. @param {DepthConvention} c @param {number} k @param {number} B */
function nearFar(c, k, B) {
  const inf = (/** @type {number} */ x) => (Math.abs(x) < 1e-12 ? Infinity : null);
  switch (c) {
    case 'gl': return { near: -B / (k + 1), far: inf(1 - k) ?? B / (1 - k) };
    case 'zo': return { near: -B / k, far: inf(1 - k) ?? B / (1 - k) };
    case 'zo-rev': return { near: B / (1 - k), far: inf(k) ?? -B / k };
    case 'gl-rev': return { near: B / (1 - k), far: inf(k + 1) ?? -B / (1 + k) };
  }
}
const sane = (/** @type {{ near: number, far: number }} */ r) => r.near > 0 && (r.far === Infinity || r.far > r.near);

/**
 * Snap k to the value an infinite far plane gives when it is within the noise of it.
 * @param {number} k @param {number} tol
 */
function snapK(k, tol) {
  for (const v of [1, 0, -1]) if (Math.abs(k - v) <= tol) return v;
  return k;
}

/**
 * @param {number} k @param {number} B
 * @param {{ depth?: DepthConvention | 'gl' | 'zo' | null, look: -1 | 1, relNoise: number, kNoise?: number }} o
 *   relNoise: how far B and k may be off, as a fraction · kNoise: how far k itself may be off
 * @returns {{ depth: DepthInfo, issues: string[] }}
 */
export function readDepth(k, B, o) {
  /** @type {string[]} */
  const issues = [];
  const reversed = B > 0;
  /** @type {DepthConvention[]} */
  const family = reversed ? ['zo-rev', 'gl-rev'] : ['gl', 'zo'];
  // Only rounding in the text can hide an infinite far plane, and it moves k by one noise-width at
  // most: 1.002 written to three decimals is not 1. A float that is not exactly 1 means a far plane.
  const kk = snapK(k, Math.max(1.2 * (o.kNoise ?? 0), 1e-9));
  let all = family.map((c) => ({ convention: c, ...nearFar(c, kk, B) }));
  let ok = all.filter(sane);
  const toldBase = o.depth ? o.depth.replace('-rev', '') : null;
  if (!ok.length) {
    // No sane reading on this side. A near plane behind the camera has the same sign pattern as
    // reversed depth; read that way it is an ordinary projection with one bad number.
    /** @type {DepthConvention[]} */
    const other = reversed ? ['gl', 'zo'] : ['zo-rev', 'gl-rev'];
    const behind = other.map((c) => ({ convention: c, ...nearFar(c, kk, B) })).filter((r) => r.far > 0 && r.near <= 0 && (!toldBase || r.convention.startsWith(toldBase)));
    if (behind.length) {
      const pick = behind.find((r) => r.convention === (o.look < 0 ? 'gl' : 'zo')) || behind[0];
      return {
        depth: { convention: pick.convention, near: pick.near, far: pick.far, reversed: pick.convention.endsWith('-rev'), confidence: toldBase ? 'told' : 'assumed', k: kk, B, alternatives: [] },
        issues: ['near-not-positive'],
      };
    }
  }
  /** @type {DepthConvention} */
  let pick;
  /** @type {DepthInfo['confidence']} */
  let confidence = 'assumed';
  const told = o.depth ? (reversed ? /** @type {DepthConvention} */ (`${o.depth.replace('-rev', '')}-rev`) : /** @type {DepthConvention} */ (o.depth.replace('-rev', ''))) : null;
  if (told && family.includes(told)) { pick = told; confidence = 'told'; }
  else if (ok.length === 1) { pick = ok[0].convention; confidence = 'likely'; }
  // depth that tends to exactly −1 far away is the infinite far plane of reversed −1…1 depth,
  // not a 1…0 projection whose far plane happens to be at twice the near plane
  else if (reversed && kk === -1) { pick = 'gl-rev'; confidence = 'likely'; }
  else {
    // which reading gives a near plane that someone would type?
    const tol = Math.max(64 * o.relNoise, 2e-6);
    const judged = (ok.length ? ok : all).map((r) => {
      // with reversed depth and a finite far plane both readings share the near plane: judge by the far plane
      const value = reversed && Number.isFinite(r.far) ? r.far : r.near;
      return { ...r, err: niceError(value) };
    });
    const nice = judged.filter((r) => r.err <= tol);
    if (nice.length === 1) { pick = nice[0].convention; confidence = 'likely'; }
    else {
      // nothing in the numbers decides: a camera looking down −Z usually comes from an OpenGL-style
      // library, one looking down +Z from a DirectX-style one; reversed depth is nearly always 0…1
      pick = reversed ? 'zo-rev' : o.look < 0 ? 'gl' : 'zo';
      if (!judged.some((r) => r.convention === pick)) pick = judged[0].convention;
    }
  }
  const chosen = /** @type {{ convention: DepthConvention, near: number, far: number }} */ (all.find((r) => r.convention === pick));
  if (!(chosen.near > 0)) issues.push('near-not-positive');
  if (!(chosen.far === Infinity || chosen.far > chosen.near)) issues.push('far-not-beyond-near');
  return {
    depth: {
      convention: pick, near: chosen.near, far: chosen.far, reversed, confidence, k: kk, B,
      alternatives: all.filter((r) => r.convention !== pick && sane(r)).map((r) => ({ convention: r.convention, near: r.near, far: r.far })),
    },
    issues,
  };
}

/**
 * Take a perspective projection apart. Null when the matrix does not have the shape of one.
 * @param {Mat4} m  in matlens's form
 * @param {{ noise?: number, depth?: 'gl' | 'zo' | null }} [opts]
 *   noise: how far each entry may be off · depth: the depth range of the API it is used with, if known
 * @returns {Projection | null}
 */
export function readPerspective(m, opts = {}) {
  const size = Math.max(...m.map((x) => (Number.isFinite(x) ? Math.abs(x) : 0)), 1e-30);
  // a printed entry is either 0 or at least two noise-widths away from it, so one width is enough to tell
  const tol = Math.max(1.2 * (opts.noise || 0), 4e-7 * size);
  const z = (/** @type {number} */ x) => Math.abs(x) <= tol;
  if (m.some((x) => !Number.isFinite(x))) return null;
  if (!(z(m[1]) && z(m[3]) && z(m[4]) && z(m[7]) && z(m[8]) && z(m[9]) && z(m[12]) && z(m[13]) && z(m[15]))) return null;
  if (z(m[0]) || z(m[5]) || z(m[14])) return null;

  const wScale = Math.abs(m[14]);
  const look = /** @type {-1 | 1} */ (m[14] < 0 ? -1 : 1);
  // dividing the whole matrix by |w entry| changes nothing on screen and gives the standard form
  const sx = m[0] / wScale, sy = m[5] / wScale, A = m[10] / wScale, B = m[11] / wScale;
  // a point straight ahead at distance d is (0, 0, look·d): x_ndc = ox·look, so the shift on screen is ox·look
  const ox = (m[2] / wScale) * look, oy = (m[6] / wScale) * look;
  const k = A * look;
  const relNoise = Math.max((opts.noise || 0) / Math.max(Math.abs(B), 1e-30), (opts.noise || 0) / Math.max(Math.abs(k), 1e-30), 1e-12);
  /** @type {string[]} */
  const issues = [];
  if (Math.abs(wScale - 1) > Math.max(tol, 1e-6)) issues.push('w-scale');

  /** @type {DepthInfo} */
  let depth;
  if (z(m[11])) {
    // B = 0: every point gets the same depth
    issues.push('depth-constant');
    depth = { convention: look < 0 ? 'gl' : 'zo', near: NaN, far: NaN, reversed: false, confidence: 'assumed', alternatives: [], k, B: 0 };
  } else {
    const r = readDepth(k, B, { depth: opts.depth, look, relNoise, kNoise: (opts.noise || 0) / wScale });
    depth = r.depth;
    issues.push(...r.issues);
    // far = B / (a difference of nearly equal numbers): numbers that passed through 32-bit floats,
    // or were printed short, leave that difference with few good digits
    if (Number.isFinite(depth.far) && depth.far !== 0) {
      const single = m.every((x) => Math.fround(x) === x);
      const absNoise = Math.max(opts.noise || 0, single ? 6e-8 * Math.max(Math.abs(k), 1e-30) : 0) / wScale;
      depth.rough = absNoise / Math.abs(B / depth.far) > 0.01;
    }
  }

  const fovY = 2 * Math.atan(1 / Math.abs(sy)), fovX = 2 * Math.atan(1 / Math.abs(sx));
  const n = Number.isFinite(depth.near) && depth.near > 0 ? depth.near : 1;
  const offCenter = Math.abs(ox) > Math.max(tol, 1e-7) || Math.abs(oy) > Math.max(tol, 1e-7);
  return {
    type: 'perspective', look, sx, sy, ox, oy, flipX: sx < 0, flipY: sy < 0, fovY, fovX,
    aspect: Math.abs(sy / sx), offCenter, depth,
    left: (n * (-1 - ox)) / Math.abs(sx), right: (n * (1 - ox)) / Math.abs(sx),
    bottom: (n * (-1 - oy)) / Math.abs(sy), top: (n * (1 - oy)) / Math.abs(sy),
    wScale, issues, fovDegreesBug: degreesBug(sx, sy, (opts.noise || 0) / wScale),
  };
}

/**
 * The classic slip: `perspective(60, …)` on a function that wants radians. tan(30 rad) is −6.4, so
 * the picture comes out with the wrong zoom, sometimes upside down. If the vertical scale is
 * exactly what some round number of degrees gives when read as radians — and the real field of
 * view is not itself a round number — report that number.
 * @param {number} sx @param {number} sy @param {number} noise
 * @returns {number | null}
 */
function degreesBug(sx, sy, noise) {
  const relNoise = noise / Math.abs(sy);
  if (relNoise > 2e-4) return null; // too few digits to tell a coincidence from a match
  const tol = Math.max(2e-5, 8 * relNoise);
  const fovDeg = (2 * Math.atan(1 / Math.abs(sy)) * 180) / Math.PI;
  if (Math.abs(fovDeg - Math.round(fovDeg * 2) / 2) < 0.02) return null; // 60°, 45.5°: a normal camera
  for (const deg of [60, 45, 90, 75, 70, 50, 30, 35, 40, 55, 65, 80, 100, 110, 120, 25, 20, 27, 39.6]) {
    const wrong = 1 / Math.tan(deg / 2); // degrees used as radians
    // a negative tangent flips both axes together, so x and y must have the same sign
    if (Math.abs(Math.abs(sy) - Math.abs(wrong)) <= tol * Math.abs(wrong) && Math.sign(sx) === Math.sign(sy)) return deg;
  }
  return null;
}

/**
 * Take an orthographic projection apart. Null when the matrix is not an axis-aligned scale and
 * move (which is all an orthographic projection is).
 * @param {Mat4} m
 * @param {{ noise?: number, depth?: 'gl' | 'zo' | null, look?: -1 | 1 | null }} [opts]
 *   look: the direction its camera looks along, if known. Without it, depth is assumed to grow with distance.
 * @returns {Projection | null}
 */
export function readOrthographic(m, opts = {}) {
  const size = Math.max(...m.map((x) => (Number.isFinite(x) ? Math.abs(x) : 0)), 1e-30);
  // a printed entry is either 0 or at least two noise-widths away from it, so one width is enough to tell
  const tol = Math.max(1.2 * (opts.noise || 0), 4e-7 * size);
  const z = (/** @type {number} */ x) => Math.abs(x) <= tol;
  if (m.some((x) => !Number.isFinite(x))) return null;
  if (!(z(m[1]) && z(m[2]) && z(m[4]) && z(m[6]) && z(m[8]) && z(m[9]) && z(m[12]) && z(m[13]) && z(m[14]) && z(m[15] - 1))) return null;
  if (z(m[0]) || z(m[5]) || z(m[10])) return null;
  const sx = m[0], sy = m[5], q0 = m[10], c = m[11];
  // z_ndc = q0 · z_view + c. With depth growing with distance, the camera looks toward −Z when q0 < 0.
  const look = /** @type {-1 | 1} */ (opts.look || (q0 < 0 ? -1 : 1));
  const q = q0 * look; // z_ndc = q · d + c for distance d along the look direction
  const reversed = q < 0;
  /** @type {string[]} */
  const issues = [];
  const at = (/** @type {number} */ zn) => (zn - c) / q;
  /** @type {{ convention: DepthConvention, near: number, far: number }[]} */
  const all = reversed
    ? [{ convention: 'zo-rev', near: at(1), far: at(0) }, { convention: 'gl-rev', near: at(1), far: at(-1) }]
    : [{ convention: 'gl', near: at(-1), far: at(1) }, { convention: 'zo', near: at(0), far: at(1) }];
  /** @type {DepthConvention} */
  let pick;
  /** @type {DepthInfo['confidence']} */
  let confidence = 'assumed';
  const told = opts.depth ? /** @type {DepthConvention} */ (reversed ? `${opts.depth}-rev` : opts.depth) : null;
  if (told) { pick = told; confidence = 'told'; }
  else {
    const relNoise = Math.max((opts.noise || 0) / Math.max(Math.abs(c), Math.abs(q), 1e-30), 1e-7);
    const tolNice = Math.max(64 * relNoise, 2e-6);
    const span = Math.abs(all[0].far - all[0].near) || 1;
    // The readings differ in the near plane (in the far plane for reversed depth). A plausible one is
    // a round number, and not behind the camera — unless the box is centred on it (near = −far),
    // which is how people write a box around the origin.
    const nice = all.filter((r) => {
      const v = reversed ? r.far : r.near;
      const round = Math.abs(v) <= tolNice * span || niceError(v) <= tolNice;
      const centred = Math.abs(r.near + r.far) <= tolNice * span;
      return round && (r.near >= -tolNice * span || centred);
    });
    if (nice.length === 1) { pick = nice[0].convention; confidence = 'likely'; }
    else pick = reversed ? 'zo-rev' : look < 0 ? 'gl' : 'zo';
  }
  const chosen = /** @type {{ convention: DepthConvention, near: number, far: number }} */ (all.find((r) => r.convention === pick));
  if (!(chosen.far > chosen.near)) issues.push('far-not-beyond-near');
  const left = (-1 - m[3]) / sx, right = (1 - m[3]) / sx, bottom = (-1 - m[7]) / sy, top = (1 - m[7]) / sy;
  return {
    type: 'orthographic', look, sx, sy, ox: m[3], oy: m[7], flipX: sx < 0, flipY: sy < 0, fovY: 0, fovX: 0,
    aspect: Math.abs(sy / sx), offCenter: !z(m[3]) || !z(m[7]),
    depth: { convention: pick, near: chosen.near, far: chosen.far, reversed, confidence, k: q, B: c, alternatives: all.filter((r) => r.convention !== pick) },
    left: Math.min(left, right), right: Math.max(left, right), bottom: Math.min(bottom, top), top: Math.max(bottom, top),
    wScale: 1, issues, fovDegreesBug: null,
  };
}

/** The clip-space depth range of a convention: where the near and far planes land after the divide. @param {DepthConvention} c */
export function depthRange(c) {
  switch (c) {
    case 'gl': return { near: -1, far: 1, min: -1 };
    case 'zo': return { near: 0, far: 1, min: 0 };
    case 'zo-rev': return { near: 1, far: 0, min: 0 };
    case 'gl-rev': return { near: 1, far: -1, min: -1 };
  }
}

/**
 * Depth after the divide for a point at distance d in front of the camera.
 * @param {Projection} p @param {number} d
 */
export function depthAt(p, d) {
  return p.type === 'perspective' ? p.depth.k + p.depth.B / d : p.depth.k * d + p.depth.B;
}

/**
 * How far apart two surfaces at distance d must be for the depth buffer to tell them apart.
 * `bits`: 16 or 24 for an integer buffer, 32 for a 32-bit float buffer.
 * @param {Projection} p @param {number} d @param {16 | 24 | 32} [bits]
 */
export function depthResolution(p, d, bits = 24) {
  const range = depthRange(p.depth.convention);
  const toWindow = Math.abs(range.far - range.near); // 'gl' squeezes −1…1 into 0…1: half the slope
  const slope = p.type === 'perspective' ? Math.abs(p.depth.B) / (d * d) : Math.abs(p.depth.k);
  const windowSlope = slope / toWindow;
  if (!(windowSlope > 0)) return Infinity;
  let step;
  if (bits === 32) {
    // a float is finest near 0: where the value sits decides the step
    const zn = depthAt(p, d);
    const window = range.min === -1 ? (zn + 1) / 2 : zn;
    step = Math.max(2 ** (Math.floor(Math.log2(Math.max(Math.abs(window), 2 ** -126))) - 23), 2 ** -149);
  } else step = 1 / (2 ** bits - 1);
  return step / windowSlope;
}

// ───────────────────────────── building ─────────────────────────────

/**
 * A perspective projection.
 * @param {{ fovY: number, aspect: number, near: number, far?: number, look?: -1 | 1, depth?: DepthConvention, flipY?: boolean, shiftX?: number, shiftY?: number }} o
 *   fovY in radians · far: omit or Infinity for no far plane
 * @returns {Mat4}
 */
export function makePerspective(o) {
  const look = o.look ?? -1, depth = o.depth ?? 'gl', n = o.near, f = o.far ?? Infinity;
  const sy = (1 / Math.tan(o.fovY / 2)) * (o.flipY ? -1 : 1), sx = 1 / Math.tan(o.fovY / 2) / o.aspect;
  let k, B;
  const inf = !Number.isFinite(f);
  switch (depth) {
    case 'gl': k = inf ? 1 : (f + n) / (f - n); B = inf ? -2 * n : (-2 * f * n) / (f - n); break;
    case 'zo': k = inf ? 1 : f / (f - n); B = inf ? -n : (-f * n) / (f - n); break;
    case 'zo-rev': k = inf ? 0 : -n / (f - n); B = inf ? n : (f * n) / (f - n); break;
    case 'gl-rev': k = inf ? -1 : -(f + n) / (f - n); B = inf ? 2 * n : (2 * f * n) / (f - n); break;
  }
  return [sx, 0, (o.shiftX || 0) * look, 0, 0, sy, (o.shiftY || 0) * look, 0, 0, 0, k * look, B, 0, 0, look, 0];
}

/**
 * An orthographic projection.
 * @param {{ left: number, right: number, bottom: number, top: number, near: number, far: number, look?: -1 | 1, depth?: DepthConvention }} o
 * @returns {Mat4}
 */
export function makeOrthographic(o) {
  const look = o.look ?? -1, depth = o.depth ?? 'gl', n = o.near, f = o.far;
  const r = depthRange(depth);
  const q = (r.far - r.near) / (f - n), c = r.near - q * n;
  return [
    2 / (o.right - o.left), 0, 0, -(o.right + o.left) / (o.right - o.left),
    0, 2 / (o.top - o.bottom), 0, -(o.top + o.bottom) / (o.top - o.bottom),
    0, 0, q * look, c,
    0, 0, 0, 1,
  ];
}
