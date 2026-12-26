// @ts-check
// One input for every diagnosis matlens can make, with the findings it must (and must not) give.
// Used twice: test/explain.test.js checks the diagnoses, test/i18n.test.js checks that every
// sentence they need exists in both languages.

import * as THREE from 'three';
import { explain } from '../../src/explain.js';
import { explainTrace } from '../../src/explain-trace.js';
import { explainConvert } from '../../src/explain-convert.js';
import { makePerspective, makeOrthographic } from '../../src/projection.js';
import { composeTRS } from '../../src/affine.js';
import { mat3FromEuler, mat3FromAxisAngle, DEG } from '../../src/rotation.js';
import { m4mul, m4chain, m4transpose, m4scaling, m4translate, m4fromM3 } from '../../src/linalg.js';

/** A matrix in matlens form (row by row) as text, full precision. @param {ArrayLike<number>} m */
export const rows = (m) => Array.from(m).join(' ');
/** three.js elements (column by column) as text. @param {THREE.Matrix4} m */
export const el = (m) => m.elements.join(', ');
/** three.js matrix → matlens form. @param {THREE.Matrix4} m */
export const fromThree = (m) => m4transpose(Array.from(m.elements));

const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100);
cam.position.set(3, 2, 6);
cam.lookAt(0, 0.5, 0);
cam.updateMatrixWorld(true);
cam.updateProjectionMatrix();
export const threeCamera = cam;
const P = fromThree(cam.projectionMatrix), V = fromThree(cam.matrixWorldInverse), W = fromThree(cam.matrixWorld);
const VP = m4mul(P, V);
const Rz30 = mat3FromEuler([0, 0, 30 * DEG], 'XYZ');
const Ry90 = mat3FromAxisAngle([0, 1, 0], 90 * DEG);
const spin = mat3FromEuler([20 * DEG, 35 * DEG, -50 * DEG], 'XYZ');
const pGL = makePerspective({ fovY: 60 * DEG, aspect: 16 / 9, near: 0.5, far: 200 });
const pZO = makePerspective({ fovY: 60 * DEG, aspect: 16 / 9, near: 0.5, far: 200, depth: 'zo' });
const pLH = makePerspective({ fovY: 60 * DEG, aspect: 16 / 9, near: 0.5, far: 200, depth: 'zo', look: 1 });
const viewBack5 = m4translate(0, 0, -5);

/**
 * @typedef {object} Case
 * @property {string} name
 * @property {() => import('../../src/report.js').Report} run
 * @property {string[]} [has]   finding ids that must be present
 * @property {string[]} [not]   finding ids that must be absent
 * @property {string} [what]    the id of the one-line description
 * @property {'error' | 'warn' | 'ok'} [verdict]
 */

/** @type {Case[]} */
export const CASES = [
  // ── input that cannot be read ──
  { name: 'collapsed console array', run: () => explain('Float32Array(16) […]'), has: ['input.collapsed'], verdict: 'error' },
  { name: 'empty text', run: () => explain('   '), has: ['input.empty'] },
  { name: 'text without numbers', run: () => explain('the matrix is broken'), has: ['input.no-numbers'] },
  { name: 'five numbers', run: () => explain('1 2 3 4 5'), has: ['input.count'] },
  { name: 'NaN in a matrix', run: () => explain('1 0 0 0 0 NaN 0 0 0 0 1 0 0 0 0 1'), has: ['value.not-finite'], what: 'what.matrix-broken' },
  { name: 'infinity in a quaternion', run: () => explain('0 0 inf 1', { as: 'quat' }), has: ['value.not-finite'] },
  { name: 'uninitialised memory', run: () => explain('1 0 0 0 0 1 0 0 0 0 1 0 2.3e-38 4.1e31 0 1'), has: ['value.junk'] },
  { name: 'unknown matrix', run: () => explain('3 1 4 1 5 9 2 6 5 3 5 8 9 7 9 3'), has: ['matrix.unknown'], what: 'what.matrix-unknown' },
  { name: 'bottom row of zeros', run: () => explain('1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0'), has: ['matrix.w-zero'] },
  { name: 'w is 2', run: () => explain('2 0 0 0 0 2 0 0 0 0 2 0 0 0 0 2'), has: ['affine.w-not-one'] },

  // ── transforms ──
  { name: 'identity', run: () => explain('1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1'), has: ['affine.ok'], what: 'what.affine.identity', verdict: 'ok' },
  { name: 'three.js object matrix', run: () => explain(el(new THREE.Matrix4().compose(new THREE.Vector3(1, 2, 3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0.6, 0.9)), new THREE.Vector3(1, 1, 1)))), has: ['affine.ok'], what: 'what.affine.rigid', verdict: 'ok' },
  { name: 'row-major numbers said to be three.js', run: () => explain(rows(composeTRS([5, 2, -3], spin, [1, 1, 1])), { from: 'three' }), has: ['layout.mismatch'], verdict: 'error' },
  { name: 'row-major numbers said to be column-major', run: () => explain(rows(composeTRS([5, 2, -3], spin, [1, 1, 1])), { layout: 'column-major' }), has: ['layout.mismatch'] },
  { name: 'scale of zero on one axis', run: () => explain(rows(composeTRS([0, 0, 0], spin, [1, 0, 1]))), has: ['affine.singular'], what: 'what.affine.singular', verdict: 'error' },
  { name: 'shear', run: () => explain('1 0.5 0 0  0 1 0 0  0 0 1 0  0 0 0 1'), has: ['affine.shear'], not: ['affine.scale-after-rotation'], what: 'what.affine.sheared' },
  { name: 'scale applied after rotation', run: () => explain(rows(m4mul(m4scaling(2, 1, 1), m4fromM3(Rz30)))), has: ['affine.scale-after-rotation'], not: ['affine.shear'] },
  { name: 'drifted rotation', run: () => explain(rows(m4fromM3(spin.map((x, i) => (i === 1 ? x + 4e-4 : x))))), has: ['affine.drift'], verdict: 'warn' },
  { name: 'mirrored', run: () => explain(rows(composeTRS([1, 0, 0], spin, [-1, 1, 1]))), has: ['affine.mirrored'], verdict: 'warn' },
  { name: 'uneven scale', run: () => explain(rows(composeTRS([1, 0, 0], spin, [1, 2, 3]))), has: ['affine.nonuniform'], not: ['affine.shear'], verdict: 'ok' },
  { name: 'centimetres', run: () => explain(rows(composeTRS([1, 0, 0], spin, [0.01, 0.01, 0.01]))), has: ['affine.unit-scale'] },
  { name: 'far from the origin', run: () => explain(rows(composeTRS([250000, 10, -80000], spin, [1, 1, 1]))), has: ['affine.far-origin'], verdict: 'warn' },
  { name: 'gimbal lock', run: () => explain(rows(m4fromM3(Ry90)), { from: 'three' }), has: ['euler.gimbal'] },
  { name: 'three.js view matrix', run: () => explain(el(cam.matrixWorldInverse), { as: 'view' }), has: ['view.ok'], what: 'what.view', verdict: 'ok' },
  { name: 'view matrix with scale', run: () => explain(rows(m4mul(V, m4scaling(2, 2, 2))), { as: 'view' }), has: ['view.scaled'] },
  { name: 'mirrored view matrix', run: () => explain(rows(m4mul(m4scaling(1, 1, -1), V)), { as: 'view' }), has: ['view.mirrored'] },
  { name: 'orthographic matrix without being told', run: () => explain(rows(makeOrthographic({ left: -8, right: 8, bottom: -4.5, top: 4.5, near: 0.1, far: 50 }))), has: ['affine.maybe-orthographic'] },
  { name: 'twelve numbers', run: () => explain('1 0 0 5  0 1 0 2  0 0 1 -3'), has: ['affine.ok'], what: 'what.affine.translation' },
  { name: 'Roblox CFrame', run: () => explain('CFrame.new(5, 2, -3, 1, 0, 0, 0, 1, 0, 0, 0, 1)'), has: ['affine.ok'] },
  { name: 'nine numbers', run: () => explain(Rz30.join(' ')), has: ['mat3.ok'], what: 'what.mat3.rotation' },
  { name: 'CSS matrix', run: () => explain('matrix(0.866, 0.5, -0.5, 0.866, 40, 20)'), has: ['affine.ok'], what: 'what.matrix2d' },
  { name: 'glTF node', run: () => explain('{"translation":[1,2,3],"rotation":[0,0.7071068,0,0.7071068],"scale":[2,2,2]}'), has: ['affine.ok'], what: 'what.affine.similarity' },
  { name: 'pose with a bad quaternion', run: () => explain('1 2 3  0 0.7000 0 0.7500'), has: ['quat.not-unit'], not: ['affine.ok'] },

  // ── projections ──
  { name: 'three.js projection', run: () => explain(el(cam.projectionMatrix)), has: ['proj.ok', 'proj.convention-ambiguous'], what: 'what.perspective', verdict: 'ok' },
  { name: 'three.js projection, told OpenGL', run: () => explain(el(cam.projectionMatrix), { api: 'opengl' }), has: ['proj.ok'], not: ['proj.convention-ambiguous', 'proj.gl-on-zo'] },
  { name: 'depth offset missing', run: () => explain(rows(pGL.map((x, i) => (i === 11 ? 0 : x)))), has: ['proj.depth-constant'], verdict: 'error' },
  { name: 'negative near plane', run: () => explain(rows(makePerspective({ fovY: 1, aspect: 1, near: -1, far: 100 })), { api: 'opengl' }), has: ['proj.near-not-positive'], verdict: 'error' },
  { name: 'near and far swapped reads as reversed depth', run: () => explain(rows(makePerspective({ fovY: 1, aspect: 1, near: 100, far: 1 })), { api: 'opengl' }), has: ['proj.reversed'], not: ['proj.far-not-beyond-near'] },
  { name: 'orthographic with near and far swapped is still a box', run: () => explain(rows(makeOrthographic({ left: -1, right: 1, bottom: -1, top: 1, near: 50, far: 0.1 })), { as: 'projection', api: 'opengl' }), has: ['proj.ok'], not: ['proj.far-not-beyond-near'] },
  { name: 'w row scaled', run: () => explain(rows(pGL.map((x) => x * 2))), has: ['proj.w-scale'] },
  { name: 'degrees passed as radians', run: () => explain(rows(makePerspective({ fovY: 45, aspect: 16 / 9, near: 0.1, far: 100 }))), has: ['proj.fov-degrees'], verdict: 'error' },
  { name: 'narrow field of view', run: () => explain(rows(makePerspective({ fovY: 1 * DEG, aspect: 1.5, near: 0.1, far: 100 }))), has: ['proj.fov-narrow'] },
  { name: 'wide field of view', run: () => explain(rows(makePerspective({ fovY: 170 * DEG, aspect: 1.5, near: 0.1, far: 100 }))), has: ['proj.fov-wide'] },
  { name: 'flipped vertically', run: () => explain(rows(makePerspective({ fovY: 1, aspect: 1.5, near: 0.1, far: 100, flipY: true }))), has: ['proj.flip-y'] },
  { name: 'Vulkan projection with the flip', run: () => explain(rows(makePerspective({ fovY: 1, aspect: 1.5, near: 0.1, far: 100, depth: 'zo', flipY: true })), { api: 'vulkan' }), has: ['proj.ok'], not: ['proj.flip-y', 'proj.vulkan-no-flip'] },
  { name: 'Vulkan projection without the flip', run: () => explain(rows(pZO), { api: 'vulkan' }), has: ['proj.vulkan-no-flip'], verdict: 'warn' },
  { name: 'mirrored projection', run: () => explain(rows(pGL.map((x, i) => (i === 0 ? -x : x)))), has: ['proj.flip-x'] },
  { name: 'off-centre projection', run: () => explain(rows(makePerspective({ fovY: 1, aspect: 1.5, near: 0.1, far: 100, shiftX: 0.3 }))), has: ['proj.off-center'], not: ['proj.jitter'] },
  { name: 'jittered projection', run: () => explain(rows(makePerspective({ fovY: 1, aspect: 1.5, near: 0.1, far: 100, shiftX: 0.0007, shiftY: -0.0004 }))), has: ['proj.jitter'], not: ['proj.off-center'] },
  { name: 'aspect does not match the viewport', run: () => explain(rows(pGL), { viewport: { width: 1000, height: 1000 } }), has: ['proj.aspect-mismatch'] },
  { name: 'OpenGL projection on Direct3D', run: () => explain(el(cam.projectionMatrix), { api: 'directx' }), has: ['proj.gl-on-zo'], verdict: 'warn' },
  { name: '0…1 projection on OpenGL', run: () => explain(rows(pZO), { api: 'opengl' }), has: ['proj.zo-on-gl'] },
  { name: 'reversed depth', run: () => explain(rows(makePerspective({ fovY: 1, aspect: 1.5, near: 0.1, far: 1000, depth: 'zo-rev', look: 1 }))), has: ['proj.reversed'], not: ['proj.depth-precision'] },
  { name: 'infinite far plane', run: () => explain(rows(makePerspective({ fovY: 1, aspect: 1.5, near: 0.1 }))), has: ['proj.infinite-far'], not: ['proj.depth-precision'] },
  { name: 'near plane too small', run: () => explain(rows(makePerspective({ fovY: 1, aspect: 1.5, near: 0.01, far: 100000 }))), has: ['proj.depth-precision'], verdict: 'warn' },
  { name: 'left-handed engine, right-handed projection', run: () => explain(rows(pGL), { from: 'directx' }), has: ['proj.look-mismatch'] },
  { name: 'orthographic projection', run: () => explain(rows(makeOrthographic({ left: -8, right: 8, bottom: -4.5, top: 4.5, near: 0.1, far: 50 })), { as: 'projection' }), has: ['proj.ok'], what: 'what.orthographic' },

  // ── cameras ──
  { name: 'three.js projection × view', run: () => explain(rows(VP)), has: ['cam.ok'], what: 'what.viewprojection', verdict: 'ok' },
  { name: 'model with uneven scale multiplied in', run: () => explain(rows(m4chain(P, V, composeTRS([0, 0, 0], spin, [1, 3, 1])))), has: ['cam.skewed'] },
  { name: 'model in centimetres multiplied in', run: () => explain(rows(m4mul(VP, m4scaling(0.01, 0.01, 0.01)))), has: ['cam.scaled'], what: 'what.mvp' },
  { name: 'oblique near plane', run: () => explain(rows(VP.map((x, i) => (i >= 8 && i < 12 ? x + [0.3, 0.2, 0, 0.1][i - 8] : x)))), has: ['cam.depth-unusual'] },
  { name: 'camera with a huge depth range', run: () => explain(rows(m4mul(makePerspective({ fovY: 1, aspect: 1.5, near: 0.001, far: 100000 }), V))), has: ['cam.depth-ratio'] },
  { name: 'orthographic camera', run: () => explain(rows(m4mul(makeOrthographic({ left: -8, right: 8, bottom: -4.5, top: 4.5, near: 0.1, far: 50 }), V)), { as: 'mvp' }), has: ['cam.ok'], what: 'what.viewprojection-ortho' },

  // ── rotations ──
  { name: 'unit quaternion', run: () => explain('0 0.7071068 0 0.7071068', { from: 'unity' }), has: ['quat.ok'], not: ['quat.order-unknown'], verdict: 'ok' },
  { name: 'quaternion without an engine', run: () => explain('0.5 0.5 0.5 0.5'), has: ['quat.ok', 'quat.order-unknown'] },
  { name: 'identity quaternion', run: () => explain('0 0 0 1', { from: 'godot' }), has: ['quat.identity'] },
  { name: 'zero quaternion', run: () => explain('0 0 0 0', { as: 'quat' }), has: ['quat.zero'], verdict: 'error' },
  { name: 'quaternion slightly off', run: () => explain('0 0 0.7071 0.7200', { from: 'unity' }), has: ['quat.not-unit'], not: ['quat.ok'] },
  { name: 'quaternion rounded to four digits is fine', run: () => explain('0 0.7071 0 0.7071', { from: 'unity' }), has: ['quat.ok'], not: ['quat.not-unit'] },
  { name: 'not a quaternion', run: () => explain('1 2 3 4', { as: 'quat' }), has: ['quat.far-from-unit'] },
  { name: 'negative w', run: () => explain('0 0.7071068 0 -0.7071068', { from: 'unity' }), has: ['quat.negative-w'] },
  { name: 'Blender quaternion', run: () => explain('Quaternion((0.7071, 0.0, 0.7071, 0.0))'), has: ['quat.ok'], not: ['quat.order-unknown'] },
  { name: 'Unity Euler angles', run: () => explain('30 45 60', { as: 'euler', from: 'unity' }), has: ['euler.ok'], what: 'what.euler-engine' },
  { name: 'Euler angles without an engine', run: () => explain('30 45 60', { as: 'euler' }), has: ['euler.engine-needed'] },
  { name: 'zero angles', run: () => explain('0 0 0', { as: 'euler' }), has: ['euler.same-everywhere'] },
  { name: 'degrees given to three.js', run: () => explain('90 45 30', { as: 'euler', from: 'three' }), has: ['euler.degrees-in-radians'], verdict: 'warn' },
  { name: 'radians given to Unity', run: () => explain('1.5708 0.7854 0', { as: 'euler', from: 'unity' }), has: ['euler.radians-in-degrees'] },
  { name: 'Unreal rotator at gimbal lock', run: () => explain('P=90.000000 Y=10.000000 R=0.000000'), has: ['euler.gimbal'] },
  { name: 'a point', run: () => explain('1 2 3', { from: 'unreal' }), has: ['vec.plain'], what: 'what.vec3' },
  { name: 'a direction that is not unit', run: () => explain('1 2 3', { as: 'direction' }), has: ['vec.not-unit'] },
  { name: 'a zero direction', run: () => explain('0 0 0', { as: 'direction' }), has: ['vec.zero'] },
  { name: 'a vec4', run: () => explain('vec4(2, 4, 6, 2)'), has: ['vec.plain'], what: 'what.vec4' },

  // ── converting ──
  { name: 'Blender point to Unity', run: () => explainConvert('1 2 3', { from: 'blender', to: 'unity' }), has: ['convert.ok', 'convert.two-ways'] },
  { name: 'Blender point to Unreal', run: () => explainConvert('1 2 3', { from: 'blender', to: 'unreal' }), has: ['convert.units', 'convert.fbx-unreal'] },
  { name: 'three.js to glTF', run: () => explainConvert('1 2 3', { from: 'three', to: 'gltf' }), has: ['convert.same'] },
  { name: 'Unity quaternion to Unreal', run: () => explainConvert('0 0.3826834 0 0.9238795', { from: 'unity', to: 'unreal' }), has: ['convert.ok'] },
  { name: 'Unity Euler angles to Blender', run: () => explainConvert('30 45 60', { from: 'unity', to: 'blender', as: 'euler' }), has: ['convert.ok'] },
  { name: 'three.js matrix to Unity', run: () => explainConvert(el(new THREE.Matrix4().compose(new THREE.Vector3(1, 2, 3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0.6, 0.9)), new THREE.Vector3(1, 1, 1))), { from: 'three', to: 'unity' }), has: ['convert.ok'] },
  { name: 'Blender camera to Unity', run: () => explainConvert('Quaternion((1.0, 0.0, 0.0, 0.0))', { from: 'blender', to: 'unity', as: 'camera' }), has: ['convert.ok'] },
  { name: 'OpenGL projection to Vulkan', run: () => explainConvert(el(cam.projectionMatrix), { from: 'opengl', to: 'vulkan' }), has: ['convert.projection-ok', 'convert.y-flip-winding'] },
  { name: '0…1 projection said to be from OpenGL', run: () => explainConvert(rows(pZO), { from: 'opengl', to: 'directx' }), has: ['convert.projection-not-from'] },

  // ── tracing ──
  { name: 'point in view', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), point: '0 0 0', viewport: '1920x1080' }), has: ['trace.visible', 'trace.still-invisible'], what: 'what.trace.visible', verdict: 'ok' },
  { name: 'point off to the left', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), point: '-20 0 0', viewport: '1920x1080' }), has: ['trace.outside.left'], what: 'what.trace.hidden', verdict: 'error' },
  { name: 'point off to the right', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), point: '20 0 0' }), has: ['trace.outside.right'] },
  { name: 'point above the screen', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), point: '0 20 0' }), has: ['trace.outside.top'] },
  { name: 'point below the screen', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), point: '0 -20 0' }), has: ['trace.outside.bottom'] },
  { name: 'point above the screen in Vulkan', run: () => explainTrace({ projection: rows(pZO), view: rows(viewBack5), point: '0 20 0', api: 'vulkan' }), has: ['trace.outside.bottom'] },
  { name: 'point nearer than the near plane', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), point: '0 0 4.8' }), has: ['trace.outside.near'] },
  { name: 'point beyond the far plane', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), point: '0 0 -500' }), has: ['trace.outside.far'] },
  { name: 'camera matrix passed as the view matrix', run: () => explainTrace({ projection: el(cam.projectionMatrix), view: el(cam.matrixWorld), point: '0 0.5 0', viewport: '1280x720' }), has: ['trace.outside.behind', 'trace.whatif.invert-view'] },
  { name: 'left-handed projection with a right-handed view', run: () => explainTrace({ projection: rows(pLH), view: rows(viewBack5), point: '0 0 0' }), has: ['trace.outside.behind', 'trace.whatif.flip-look'] },
  { name: 'rotation matrix the wrong way round', run: () => explainTrace({ projection: rows(pGL), model: rows(m4fromM3(mat3FromAxisAngle([0, 1, 0], -90 * DEG))), point: '3 0 0' }), has: ['trace.outside.behind', 'trace.whatif.transpose'] },
  { name: 'point at the eye', run: () => explainTrace({ projection: rows(pGL), point: '0 0 0' }), has: ['trace.outside.w-zero'] },
  { name: 'NaN in the model matrix', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), model: '1 0 0 0 0 nan 0 0 0 0 1 0 0 0 0 1', point: '0 1 0' }), has: ['trace.outside.not-finite'] },
  { name: 'no projection', run: () => explainTrace({ model: rows(composeTRS([1, 2, 3], spin, [1, 1, 1])), point: '1 0 0' }), has: ['trace.no-projection'], what: 'what.trace.no-projection' },
  { name: 'triangle with no projection', run: () => explainTrace({ model: rows(composeTRS([1, 2, 3], spin, [1, 1, 1])), triangle: ['0 0 0', '1 0 0', '0 1 0'] }), has: ['trace.no-projection'], what: 'what.trace.no-projection.triangle' },
  { name: 'point just past the near plane on Direct3D, OpenGL projection', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), point: '0 0 4.3', api: 'directx' }), has: ['trace.whatif.depth-gl'] },
  { name: 'view matrix said to be column-major but is not', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), layout: 'column-major', point: '0 0 0' }), has: ['trace.layout-mismatch'] },
  { name: 'OpenGL projection traced on Direct3D', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), point: '0 0 4.3', api: 'directx' }), has: ['trace.depth-gl-on-zo', 'trace.outside.near'] },
  { name: '0…1 projection traced on OpenGL', run: () => explainTrace({ projection: rows(pZO), view: rows(viewBack5), point: '0 0 0', api: 'opengl' }), has: ['trace.depth-zo-on-gl'] },
  { name: 'combined matrix', run: () => explainTrace({ mvp: rows(m4mul(pGL, viewBack5)), point: '0 0 0', viewport: '800x600' }), has: ['trace.visible'] },
  { name: 'triangle facing the camera', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), triangle: ['-1 0 0', '1 0 0', '0 1 0'], api: 'opengl', cull: 'back' }), has: ['trace.visible.triangle', 'trace.triangle.front'], what: 'what.trace.visible.triangle' },
  { name: 'triangle facing away, culled', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), triangle: ['-1 0 0', '0 1 0', '1 0 0'], api: 'opengl', cull: 'back' }), has: ['trace.triangle.culled'], what: 'what.trace.culled.triangle', verdict: 'error' },
  { name: 'triangle facing away, not culled', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), triangle: ['-1 0 0', '0 1 0', '1 0 0'], api: 'opengl' }), has: ['trace.triangle.back'] },
  { name: 'triangle culled because the model mirrors', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), model: rows(m4scaling(-1, 1, 1)), triangle: ['-1 0 0', '1 0 0', '0 1 0'], api: 'opengl', cull: 'back' }), has: ['trace.triangle.culled'] },
  { name: 'triangle with no front face given', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), triangle: ['-1 0 0', '1 0 0', '0 1 0'] }), has: ['trace.triangle.winding'] },
  { name: 'triangle edge-on', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), triangle: ['-1 0 0', '0 0 0', '1 0 0'] }), has: ['trace.triangle.edge-on'] },
  { name: 'triangle partly on screen', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), triangle: ['-30 0 0', '1 0 0', '0 30 0'] }), has: ['trace.triangle.partly'], what: 'what.trace.partly.triangle' },
  { name: 'triangle wholly off to one side', run: () => explainTrace({ projection: rows(pGL), view: rows(viewBack5), triangle: ['-30 0 0', '-28 0 0', '-29 1 0'] }), has: ['trace.outside.left'], what: 'what.trace.hidden.triangle' },
  { name: 'combined matrix in the right order', run: () => explainTrace({ mvp: rows(m4chain(P, V, composeTRS([0, 0.5, 0], spin, [1, 1, 1]))), projection: rows(P), view: rows(V), model: rows(composeTRS([0, 0.5, 0], spin, [1, 1, 1])), point: '0 0 0' }), has: ['trace.product.ok'] },
  { name: 'combined matrix multiplied backwards', run: () => explainTrace({ mvp: rows(m4chain(composeTRS([0, 0.5, 0], spin, [1, 1, 1]), V, P)), projection: rows(P), view: rows(V), model: rows(composeTRS([0, 0.5, 0], spin, [1, 1, 1])), point: '0 0 0', layout: 'row-major' }), has: ['trace.product.reversed'] },
  { name: 'combined matrix transposed', run: () => explainTrace({ mvp: rows(m4transpose(m4chain(P, V, composeTRS([0, 0.5, 0], spin, [1, 1, 1])))), projection: rows(P), view: rows(V), model: rows(composeTRS([0, 0.5, 0], spin, [1, 1, 1])), point: '0 0 0', layout: 'row-major' }), has: ['trace.product.transposed'] },
  { name: 'combined matrix that is some other product', run: () => explainTrace({ mvp: rows(m4chain(V, P, composeTRS([0, 0.5, 0], spin, [1, 1, 1]))), projection: rows(P), view: rows(V), model: rows(composeTRS([0, 0.5, 0], spin, [1, 1, 1])), point: '0 0 0', layout: 'row-major' }), has: ['trace.product.other'] },
  { name: 'combined matrix that is not a product of the parts', run: () => explainTrace({ mvp: rows(m4mul(pGL, viewBack5)), projection: rows(P), view: rows(V), point: '0 0 0' }), has: ['trace.product.none'] },
];

export { W as cameraWorld, V as cameraView, P as cameraProjection };
