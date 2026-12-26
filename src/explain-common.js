// @ts-check
// Pieces shared by the explainers: the rows that describe a rotation, and the code for it.

import { fmt, fmtVec, fmtDeg, fmtClean } from './numfmt.js';
import { eulerFromMat3, quatFromMat3, axisAngleFromQuat } from './rotation.js';
import { SPACES, eulerFromCanonical, eulerConventionFor } from './spaces.js';
import { msg, row } from './report.js';

/** @typedef {import('./report.js').Row} Row */
/** @typedef {import('./report.js').Msg} Msg */
/** @typedef {import('./spaces.js').Space} Space */
/** @typedef {import('./linalg.js').Mat3} Mat3 */

/** The engines whose Euler angles are listed when no engine was named. */
export const EULER_ENGINES = ['three', 'unity', 'unreal', 'blender', 'godot'];

/**
 * A rotation as one engine's own three angles.
 * @param {Mat3} R @param {Space} space @param {string | null} [namedOrder]
 * @returns {{ text: string, gimbal: boolean, native: number[], order: string } | null}
 */
export function eulerIn(R, space, namedOrder = null) {
  const c = eulerConventionFor(space, namedOrder);
  if (!c) return null;
  const r = eulerFromMat3(R, c.order);
  const deg = eulerFromCanonical(r.angles, c, 'deg');
  const native = eulerFromCanonical(r.angles, c);
  const tidy = (/** @type {number} */ x) => fmtClean(x, 5e-5, 5);
  let text = c.labels.map((l, i) => `${l}=${tidy(deg[i])}°`).join('  ');
  if (c.unit === 'rad') text += `   (${native.map((x) => fmtClean(x, 5e-7, 5)).join(', ')} rad)`;
  return { text, gimbal: r.gimbal, native, order: c.native };
}

/**
 * Rows that describe a rotation: the turn itself, the quaternion, and each engine's angles.
 * @param {Mat3} R  a proper rotation
 * @param {{ space: Space | null, namedOrder?: string | null, quatOrder?: 'xyzw' | 'wxyz' | null }} o
 * @returns {{ rows: Row[], gimbal: string[], quat: import('./rotation.js').Quat, axisAngle: { axis: number[], angle: number } }}
 */
export function rotationRows(R, o) {
  const q = quatFromMat3(R);
  const aa = axisAngleFromQuat(q);
  /** @type {Row[]} */
  const rows = [];
  /** @type {string[]} */
  const gimbal = [];
  if (aa.angle < 1e-7) rows.push(row('label.rotation', msg('value.none')));
  else rows.push(row('label.rotation', msg('value.axis-angle', { angle: fmtDeg(aa.angle), axis: fmtVec(aa.axis, 4, 5e-7) })));
  const order = o.quatOrder || (o.space ? o.space.quat : 'xyzw');
  const qText = order === 'wxyz' ? [q[3], q[0], q[1], q[2]] : q;
  rows.push(row(msg('label.quaternion', { order: order === 'wxyz' ? 'w, x, y, z' : 'x, y, z, w' }), fmtVec(qText, 6, 5e-9)));
  if (aa.angle >= 1e-7) {
    const list = o.space && o.space.euler ? [o.space] : o.space ? [] : EULER_ENGINES.map((id) => SPACES[id]);
    for (const sp of list) {
      const e = eulerIn(R, sp, o.space ? o.namedOrder : null);
      if (!e) continue;
      rows.push(row(msg('label.euler-in', { engine: sp.name, order: e.order }), e.text));
      if (e.gimbal) gimbal.push(sp.name);
    }
  }
  return { rows, gimbal, quat: q, axisAngle: aa };
}

/** A number for a sentence. @param {number} x @param {number} [sig] */
export const n = (x, sig = 5) => fmt(x, sig);

/** A vector for a sentence, with tiny values shown as 0. @param {ArrayLike<number>} v @param {number} [noise] @param {number} [sig] */
export const v3 = (v, noise = 1e-9, sig = 5) => fmtVec(v, sig, noise);

/**
 * The name people use for an aspect ratio, when it has one.
 * @param {number} a width / height
 * @returns {string | null}
 */
export function aspectName(a) {
  const known = [[16, 9], [16, 10], [4, 3], [3, 2], [21, 9], [1, 1], [9, 16], [10, 16], [3, 4], [2, 3], [2, 1], [1, 2], [32, 9], [5, 4], [18, 9], [19.5, 9], [9, 19.5], [9, 18]];
  for (const [w, h] of known) if (Math.abs(a - w / h) <= 0.004 * (w / h)) return `${w}:${h}`;
  if (Math.abs(a - 2.39) < 0.012 || Math.abs(a - 2.35) < 0.012) return '2.39:1';
  return null;
}

/**
 * A scale factor that is what changing units looks like.
 * @param {number} s
 * @returns {{ from: string, to: string } | null}
 */
export function unitFactor(s) {
  const table = [
    [100, 'm', 'cm'], [0.01, 'cm', 'm'], [1000, 'm', 'mm'], [0.001, 'mm', 'm'], [10, 'cm', 'mm'], [0.1, 'mm', 'cm'],
    [0.0254, 'in', 'm'], [39.3701, 'm', 'in'], [2.54, 'in', 'cm'], [0.393701, 'cm', 'in'],
    [0.3048, 'ft', 'm'], [3.28084, 'm', 'ft'], [30.48, 'ft', 'cm'],
  ];
  for (const [f, from, to] of table) if (Math.abs(s - /** @type {number} */ (f)) <= 2e-4 * /** @type {number} */ (f)) return { from: /** @type {string} */ (from), to: /** @type {string} */ (to) };
  return null;
}

/**
 * The size of the picture in pixels, from "1920x1080" or { width, height }. Null when none was given.
 * @param {string | { width: number, height: number } | null | undefined} v
 * @returns {{ width: number, height: number } | null}
 */
export function readViewport(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string') return v.width > 0 && v.height > 0 ? { width: Number(v.width), height: Number(v.height) } : null;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(?:[x×*,]|\s)\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i.exec(v);
  if (!m || !(Number(m[1]) > 0) || !(Number(m[2]) > 0)) throw new RangeError(`Viewport "${v}" should look like 1920x1080.`);
  return { width: Number(m[1]), height: Number(m[2]) };
}
