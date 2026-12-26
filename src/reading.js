// @ts-check
// Which way round were the sixteen numbers written?
//
// The same transform is written in two ways. Engines that multiply COLUMN vectors and print row by
// row (Unity, Blender, numpy, maths textbooks) put the translation down the last column.
// Everything else — OpenGL/WebGL/three.js arrays, which store column by column, and DirectX/Unreal,
// which multiply ROW vectors — puts it along the last row. One is the transpose of the other.
//
// matlens works in the first form. This file decides whether the numbers as written are already in
// that form ('as-written') or have to be transposed ('transposed'), from the numbers themselves,
// and says when they cannot tell.

import { m4transpose, m4upper, maxAbs, maxDiff, cross, dot, len, sub, scale as vscale } from './linalg.js';

/** @typedef {import('./linalg.js').Mat4} Mat4 */

/**
 * @typedef {object} Reading
 * @property {Mat4} m                         the matrix in matlens's form (row order, multiplies column vectors)
 * @property {'as-written' | 'transposed'} layout
 * @property {'told' | 'certain' | 'likely' | 'assumed' | 'same'} confidence
 *   told: the caller or the pasted format said so · certain/likely: the numbers say so ·
 *   assumed: nothing says, the default was used · same: both ways give the same matrix
 * @property {'as-written' | 'transposed' | null} detected  what the numbers alone suggest (null: they do not say)
 * @property {boolean} mismatch  the numbers clearly suggest the opposite of what was told
 * @property {Mat4} other        the matrix read the other way
 * @property {string} evidence   'affine-row' | 'perspective-row' | 'camera-rows' | 'camera-unit' | 'none' | 'symmetric'
 */

/**
 * How strongly a matrix (in matlens's form) looks like something a renderer would use.
 * 3: a transform with a translation, or a standard perspective projection · 2.5: a perspective
 * projection whose w row is not ±1 · 2.4: a view-projection whose w row is a direction of length 1 ·
 * 2: a transform without translation, or a view-projection whose rows have the shape of a camera ·
 * 0: none of these.
 * @param {Mat4} m @param {number} tol
 * @returns {{ score: number, why: string }}
 */
export function structure(m, tol) {
  const z = (/** @type {number} */ x) => Math.abs(x) <= tol;
  if (m.some((x) => !Number.isFinite(x))) return { score: 0, why: 'none' };
  if (z(m[12]) && z(m[13]) && z(m[14]) && z(m[15] - 1)) {
    const moved = !z(m[3]) || !z(m[7]) || !z(m[11]);
    return { score: moved ? 3 : 2, why: 'affine-row' };
  }
  // a pure perspective projection: w comes from z alone
  if (z(m[12]) && z(m[13]) && z(m[15]) && !z(m[14]) && z(m[3]) && z(m[7]) && z(m[1]) && z(m[4]) && z(m[8]) && z(m[9]) && !z(m[0]) && !z(m[5])) {
    // every standard projection has exactly ±1 there; the transpose of one has the depth offset instead
    return { score: z(Math.abs(m[14]) - 1) ? 3 : 2.5, why: 'perspective-row' };
  }
  // projection × view (× model): the x, y and w rows, with the part along the w row removed, are at right angles
  const r0 = [m[0], m[1], m[2]], r1 = [m[4], m[5], m[6]], r3 = [m[12], m[13], m[14]];
  const l3 = len(r3);
  if (l3 > tol) {
    const e3 = vscale(r3, 1 / l3);
    const a = sub(r0, vscale(e3, dot(r0, e3))), b = sub(r1, vscale(e3, dot(r1, e3)));
    const la = len(a), lb = len(b);
    if (la > tol && lb > tol) {
      const cosAB = Math.abs(dot(a, b)) / (la * lb);
      const rel = tol / Math.min(la, lb, l3);
      if (cosAB <= Math.max(8 * rel, 1e-6) && len(cross(a, b)) > 0) {
        // A camera's w row is a direction of length 1 (times the model's scale, if a model is folded
        // in). Read the wrong way round, that row holds depth numbers instead, and is not.
        return Math.abs(l3 - 1) <= Math.max(2 * tol, 1e-6) ? { score: 2.4, why: 'camera-unit' } : { score: 2, why: 'camera-rows' };
      }
    }
  }
  return { score: 0, why: 'none' };
}

/**
 * Read sixteen numbers as a matrix.
 * @param {ArrayLike<number>} numbers  sixteen numbers in the order they were written
 * @param {{ layout?: 'as-written' | 'transposed' | null, noise?: number }} [opts]
 *   layout: what the caller or the pasted format says · noise: how far each number may be off
 * @returns {Reading}
 */
export function readMat4(numbers, opts = {}) {
  if (numbers.length !== 16) throw new RangeError(`A 4x4 matrix needs 16 numbers, got ${numbers.length}`);
  const a = Array.from(numbers, Number);
  const t = m4transpose(a);
  const finite = a.filter(Number.isFinite);
  const size = finite.length ? Math.max(...finite.map(Math.abs)) : 1;
  const tol = Math.max(1.2 * (opts.noise || 0), 4e-7 * Math.max(size, 1e-30));

  const same = maxDiff(a, t) <= tol;
  const sa = structure(a, tol), st = structure(t, tol);
  /** @type {'as-written' | 'transposed' | null} */
  let detected = null;
  let strength = 0;
  let evidence = 'none';
  if (same) evidence = 'symmetric';
  else if (sa.score !== st.score) {
    detected = sa.score > st.score ? 'as-written' : 'transposed';
    strength = Math.max(sa.score, st.score);
    evidence = sa.score > st.score ? sa.why : st.why;
  }

  const told = opts.layout || null;
  /** @type {Reading['layout']} */
  let layout;
  /** @type {Reading['confidence']} */
  let confidence;
  if (same) { layout = told || 'as-written'; confidence = 'same'; }
  else if (told) { layout = told; confidence = 'told'; }
  else if (detected) { layout = detected; confidence = strength >= 3 ? 'certain' : 'likely'; }
  else { layout = 'as-written'; confidence = 'assumed'; }

  return {
    m: layout === 'as-written' ? a : t,
    other: layout === 'as-written' ? t : a,
    layout, confidence, detected,
    mismatch: !same && !!told && !!detected && detected !== told && strength >= 3,
    evidence,
  };
}

/**
 * Twelve numbers can be three rows of four (rotation with the translation at the end of each row),
 * four groups of three (the three axes, then the translation), or a Roblox CFrame (the position,
 * then the rotation row by row). The reading whose 3x3 part has axes at right angles wins.
 * @param {ArrayLike<number>} numbers
 * @param {{ shape?: [number, number] | null, format?: string | null, noise?: number }} [opts]
 * @returns {{ m: Mat4, layout: 'rows-3x4' | 'axes-4x3' | 'cframe', confidence: 'told' | 'certain' | 'likely' | 'assumed', candidates: string[] }}
 */
export function readMat3x4(numbers, opts = {}) {
  if (numbers.length !== 12) throw new RangeError(`Expected 12 numbers, got ${numbers.length}`);
  const n = Array.from(numbers, Number);
  /** @type {Record<string, Mat4>} */
  const forms = {
    'rows-3x4': [n[0], n[1], n[2], n[3], n[4], n[5], n[6], n[7], n[8], n[9], n[10], n[11], 0, 0, 0, 1],
    'axes-4x3': [n[0], n[3], n[6], n[9], n[1], n[4], n[7], n[10], n[2], n[5], n[8], n[11], 0, 0, 0, 1],
    cframe: [n[3], n[4], n[5], n[0], n[6], n[7], n[8], n[1], n[9], n[10], n[11], n[2], 0, 0, 0, 1],
  };
  /** @param {Mat4} m  how far the three axes are from right angles, and how unequal their lengths are */
  const shape = (m) => {
    const u = m4upper(m);
    const c = [[u[0], u[3], u[6]], [u[1], u[4], u[7]], [u[2], u[5], u[8]]];
    const l = c.map(len);
    if (l.some((x) => !(x > 0))) return { angles: Infinity, lengths: Infinity };
    return {
      angles: Math.abs(dot(c[0], c[1])) / (l[0] * l[1]) + Math.abs(dot(c[0], c[2])) / (l[0] * l[2]) + Math.abs(dot(c[1], c[2])) / (l[1] * l[2]),
      lengths: (Math.max(...l) - Math.min(...l)) / Math.max(...l),
    };
  };
  /** @type {any} */
  let told = null;
  if (opts.format === 'roblox-cframe') told = 'cframe';
  else if (opts.shape && opts.shape[0] === 3 && opts.shape[1] === 4) told = 'rows-3x4';
  else if (opts.shape && opts.shape[0] === 4 && opts.shape[1] === 3) told = 'axes-4x3';
  const tol = Math.max(64 * (opts.noise || 0), 1e-5);
  const scores = Object.entries(forms).map(([k, m]) => ({ k, ...shape(m) }));
  // axes at right angles is what a transform looks like (a stretched one too); equal lengths breaks a tie
  const square = scores.filter((x) => x.angles <= tol);
  const even = square.filter((x) => x.lengths <= tol);
  const good = (even.length ? even : square).map((x) => x.k);
  if (told) return { m: forms[told], layout: told, confidence: 'told', candidates: good };
  if (good.length === 1) return { m: forms[good[0]], layout: /** @type {any} */ (good[0]), confidence: square.length === 1 ? 'certain' : 'likely', candidates: good };
  // several fit, or none does: rows of four is the most common
  const pick = good.includes('rows-3x4') || !good.length ? 'rows-3x4' : good[0];
  return { m: forms[pick], layout: /** @type {any} */ (pick), confidence: 'assumed', candidates: good };
}

/** Nine numbers as a 4x4 with no translation. @param {ArrayLike<number>} n @returns {Mat4} */
export function mat4FromMat3(n) {
  return [n[0], n[1], n[2], 0, n[3], n[4], n[5], 0, n[6], n[7], n[8], 0, 0, 0, 0, 1];
}

export { maxAbs };
