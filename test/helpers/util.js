// Shared helpers for the tests.
import assert from 'node:assert/strict';

/** A small seeded random number generator (mulberry32), so failures can be repeated. */
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.vec3 = (r = 1) => [next.range(-r, r), next.range(-r, r), next.range(-r, r)];
  next.unit3 = () => {
    for (;;) {
      const v = next.vec3(1), l = Math.hypot(v[0], v[1], v[2]);
      if (l > 0.1 && l <= 1) return [v[0] / l, v[1] / l, v[2] / l];
    }
  };
  return next;
}

/** Every pair of numbers within `tol`. */
export function close(actual, expected, tol = 1e-9, label = '') {
  assert.equal(actual.length, expected.length, `${label} length ${actual.length} != ${expected.length}`);
  for (let i = 0; i < expected.length; i++) {
    const d = Math.abs(actual[i] - expected[i]);
    if (!(d <= tol)) {
      assert.fail(`${label} [${i}]: ${actual[i]} != ${expected[i]} (off by ${d}, allowed ${tol})\n  actual:   ${Array.from(actual).join(', ')}\n  expected: ${Array.from(expected).join(', ')}`);
    }
  }
}

export function near(actual, expected, tol = 1e-9, label = '') {
  const d = Math.abs(actual - expected);
  if (!(d <= tol)) assert.fail(`${label}: ${actual} != ${expected} (off by ${d}, allowed ${tol})`);
}

/** three.js keeps a Matrix4 in column order; matlens keeps row order. */
export const fromColumnMajor = (e) => [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14], e[3], e[7], e[11], e[15]];
export const toColumnMajor = fromColumnMajor; // a transpose is its own inverse
export const mat3FromColumnMajor = (e) => [e[0], e[3], e[6], e[1], e[4], e[7], e[2], e[5], e[8]];
/** The upper-left 3x3 of a column-major 4x4, in row order. */
export const upper3FromColumnMajor4 = (e) => [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]];

/** Two quaternions that mean the same rotation (q and −q). */
export function sameRotationQuat(a, b, tol = 1e-9, label = '') {
  const dotp = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = dotp < 0 ? -1 : 1;
  close(a, b.map((x) => x * s), tol, label);
}
