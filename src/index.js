// @ts-check
// matlens: what the numbers in a 3D program mean, and what is wrong with them.
//
//   import { explain, trace, convert, toText } from 'matlens';
//   console.log(toText(explain(camera.projectionMatrix.elements, { from: 'three' })));
//
// Everything here is plain arithmetic on plain arrays: no dependencies, the same in Node and in a
// browser. The three entry points return a Report (see report.js) — ids and numbers, no sentences —
// which toText(), toJSON() and buildScene() turn into something to read, to parse or to draw.

import { explain as explainNumbers } from './explain.js';
import { explainTrace } from './explain-trace.js';
import { explainConvert } from './explain-convert.js';
import { renderText } from './render-text.js';
import { spell, translator, pickLanguage, LANGUAGES } from './i18n.js';
import { buildScene } from './scene.js';
import { verdict } from './report.js';
import { SPACES, APIS, findSpace, findApi } from './spaces.js';
import { CODE_ENGINES, CODE_NAMES, byEngine } from './codegen.js';

export const VERSION = '0.1.0';

// The shapes, by name, for programs written in TypeScript:  import type { Report } from 'matlens'
/** @typedef {import('./report.js').Report} Report  what explain(), trace() and convert() return */
/** @typedef {import('./report.js').Finding} Finding  one thing matlens noticed: an id, a level and the numbers that go with it */
/** @typedef {import('./report.js').Block} Block  one titled group of rows in a report */
/** @typedef {import('./report.js').Row} Row */
/** @typedef {import('./report.js').Msg} Msg  a sentence before it is written out: an id and its numbers */
/** @typedef {import('./codegen.js').Code} Code  a snippet for one engine */
/** @typedef {import('./explain.js').ExplainOptions} ExplainOptions */
/** @typedef {import('./explain-trace.js').TraceOptions} TraceOptions */
/** @typedef {import('./explain-convert.js').ConvertOptions} ConvertOptions */
/** @typedef {import('./render-text.js').TextOptions} TextOptions */
/** @typedef {import('./scene.js').Scene} Scene  what buildScene() returns: lines, points and labels to draw */
/** @typedef {import('./scene.js').Item} SceneItem */
/** @typedef {import('./linalg.js').Vec3} Vec3 */
/** @typedef {import('./linalg.js').Mat3} Mat3 */
/** @typedef {import('./linalg.js').Mat4} Mat4 */
/** @typedef {import('./rotation.js').Quat} Quat */

/**
 * Say what a set of numbers is: a 4×4 or 3×3 matrix, a quaternion, three angles, a point.
 * @param {string | ArrayLike<number>} input  text pasted from a debugger, a console or an editor — or the numbers themselves
 * @param {import('./explain.js').ExplainOptions} [options]
 * @returns {import('./report.js').Report}
 */
export const explain = (input, options) => explainNumbers(input, options);

/**
 * Follow a point (or a triangle) through the matrices to the screen, and say why it is or is not visible.
 * @param {import('./explain-trace.js').TraceOptions} options
 * @returns {import('./report.js').Report}
 */
export const trace = (options) => explainTrace(options);

/**
 * Carry a point, a rotation or a matrix from one engine's axes to another's.
 * @param {string | ArrayLike<number>} input
 * @param {import('./explain-convert.js').ConvertOptions} options
 * @returns {import('./report.js').Report}
 */
export const convert = (input, options) => explainConvert(input, options);

/**
 * A report as text for a terminal or a log.
 * @param {import('./report.js').Report} report
 * @param {import('./render-text.js').TextOptions} [options]
 */
export const toText = (report, options) => renderText(report, options);

/**
 * A report with every sentence written out, as plain data for JSON.
 * @param {import('./report.js').Report} report @param {string} [lang]  'en' (default) or 'ko'
 */
export const toJSON = (report, lang) => spell(report, lang);

/** The engines matlens knows, with the conventions it uses for each. */
export const engines = () => Object.values(SPACES).map((s) => ({
  id: s.id, name: s.name, handedness: s.hand, up: s.up, forward: s.front, unit: s.unitName,
  quaternionOrder: s.quat, eulerOrder: s.euler ? s.euler.native : null, eulerUnit: s.euler ? s.euler.unit : null,
  vectors: s.vectors, aliases: s.aliases,
}));

/** The graphics APIs matlens knows. */
export const graphicsApis = () => Object.values(APIS).map((a) => ({ id: a.id, name: a.name, depth: a.depth === 'gl' ? '-1..1' : '0..1', ndcY: a.ndcY, frontFace: a.frontFace, aliases: a.aliases }));

export { buildScene, verdict, translator, pickLanguage, LANGUAGES, findSpace, findApi, CODE_ENGINES, CODE_NAMES, byEngine };

// the arithmetic underneath, for programs that want the numbers and not the words
export * as linalg from './linalg.js';
export * as rotation from './rotation.js';
export { parseText, parseNumbers } from './parse.js';
export { decomposeAffine, composeTRS, cameraOfView, normalMatrix } from './affine.js';
export { readPerspective, readOrthographic, makePerspective, makeOrthographic, depthAt, depthResolution } from './projection.js';
export { readCamera, frustumCorners, frustumPlanes } from './camera.js';
export { axisMap, convertPoint, convertDirection, convertQuat, convertRotation, convertMatrix } from './convert.js';
export { trace as tracePoints, matchProduct } from './trace.js';
