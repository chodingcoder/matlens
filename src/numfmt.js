// @ts-check
// Writing numbers for people, and judging whether a number looks like one a person typed.

/**
 * A number with at most `sig` significant digits and no trailing zeros: 0.30000001 → "0.3",
 * 99.99999 → "100", 1e-9 → "1e-9". Minus zero is written as 0.
 * @param {number} x
 * @param {number} [sig]
 */
export function fmt(x, sig = 5) {
  if (Number.isNaN(x)) return 'NaN';
  if (x === Infinity) return '∞';
  if (x === -Infinity) return '-∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e9 || a < 1e-6) return Number(x.toPrecision(sig)).toExponential().replace('e+', 'e');
  // large numbers keep their whole part
  const digits = Math.max(sig, Math.floor(Math.log10(a)) + 1);
  const out = String(Number(x.toPrecision(Math.min(digits, 15))));
  return out === '-0' ? '0' : out;
}

/**
 * Like fmt, but values within `noise` of zero are written as 0 (so −1.2e-17 does not show up in a
 * rotation matrix).
 * @param {number} x @param {number} [noise] @param {number} [sig]
 */
export function fmtClean(x, noise = 1e-12, sig = 5) {
  return Math.abs(x) <= noise ? '0' : fmt(x, sig);
}

/** @param {ArrayLike<number>} v @param {number} [sig] @param {number} [noise] */
export function fmtVec(v, sig = 5, noise = 0) {
  return `(${Array.from(v, (x) => fmtClean(x, noise, sig)).join(', ')})`;
}

/** An angle in degrees, with the sign. @param {number} radians @param {number} [sig] */
export function fmtDeg(radians, sig = 5) {
  return `${fmtClean((radians * 180) / Math.PI, 1e-9, sig)}°`;
}

/** @param {number} x @param {number} n */
export function roundSig(x, n) {
  if (x === 0 || !Number.isFinite(x)) return x;
  return Number(x.toPrecision(n));
}

/**
 * How far a value is from the nearest number with at most two significant digits (0.1, 0.25 → 0.25
 * counts, 1000, 0.03), as a fraction of the value. People type such numbers for near and far
 * planes; values that come out of the wrong formula do not land on them.
 * @param {number} x
 */
export function niceError(x) {
  if (!Number.isFinite(x) || x === 0) return x === 0 ? 0 : Infinity;
  const r = roundSig(x, 2);
  return Math.abs(x - r) / Math.abs(x);
}

/** Clamp. @param {number} x @param {number} lo @param {number} hi */
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/**
 * The gap between neighbouring 32-bit floats at this size: how finely a float can place something
 * this far from the origin.
 * @param {number} x
 */
export function float32Step(x) {
  const a = Math.abs(x);
  if (!Number.isFinite(a) || a === 0) return 2 ** -149;
  return 2 ** (Math.floor(Math.log2(a)) - 23);
}

/** A 4x4 in row order as four lines of text, columns lined up. @param {ArrayLike<number>} m @param {number} [sig] @param {number} [noise] */
export function fmtMat4(m, sig = 5, noise = 1e-12) {
  const cells = Array.from(m, (x) => fmtClean(x, noise, sig));
  const cols = m.length === 9 ? 3 : 4;
  const widths = Array.from({ length: cols }, (_, c) => Math.max(...cells.filter((_, i) => i % cols === c).map((s) => s.length)));
  const lines = [];
  for (let r = 0; r < cells.length / cols; r++) lines.push(cells.slice(r * cols, r * cols + cols).map((s, c) => s.padStart(widths[c])).join('  '));
  return lines.join('\n');
}
