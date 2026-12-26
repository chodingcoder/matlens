import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { decomposeAffine, composeTRS, cameraOfView, normalMatrix } from '../src/affine.js';
import { readMat4, readMat3x4, structure } from '../src/reading.js';
import { mat3FromEuler, mat3FromQuat, quatNormalize, rotationError } from '../src/rotation.js';
import { m4transpose, m4mul, m4inverse, m3mulVec, m3det, dot } from '../src/linalg.js';
import { makePerspective } from '../src/projection.js';
import { rng, close, near, fromColumnMajor, sameRotationQuat } from './helpers/util.js';

const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

test('every kind of transform is named', () => {
  const R = mat3FromEuler([0.3, 0.5, -1.1], 'YXZ');
  const kind = (m, o) => decomposeAffine(m, o).kind;
  assert.equal(kind(composeTRS([0, 0, 0], I3, [1, 1, 1])), 'identity');
  assert.equal(kind(composeTRS([5, 2, -3], I3, [1, 1, 1])), 'translation');
  assert.equal(kind(composeTRS([0, 0, 0], R, [1, 1, 1])), 'rotation');
  assert.equal(kind(composeTRS([1, 2, 3], R, [1, 1, 1])), 'rigid');
  assert.equal(kind(composeTRS([0, 0, 0], I3, [2, 2, 2])), 'scale');
  assert.equal(kind(composeTRS([1, 2, 3], R, [2, 2, 2])), 'similarity');
  assert.equal(kind(composeTRS([1, 2, 3], R, [2, 3, 4])), 'trs');
  assert.equal(kind(composeTRS([0, 0, 0], R, [1, 0, 1])), 'singular');
  assert.equal(kind([1, 0.5, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 'sheared');
});

test('position, rotation and scale agree with three.js decompose', () => {
  const r = rng(21);
  for (let n = 0; n < 100; n++) {
    const q = quatNormalize([r.range(-1, 1), r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)]);
    const t = r.vec3(50), s = [r.range(0.2, 5), r.range(0.2, 5), r.range(0.2, 5)];
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...t), new THREE.Quaternion(...q), new THREE.Vector3(...s));
    const a = decomposeAffine(fromColumnMajor(m.elements));
    const p = new THREE.Vector3(), tq = new THREE.Quaternion(), ts = new THREE.Vector3();
    m.decompose(p, tq, ts);
    close(a.translation, p.toArray(), 1e-12, 'position');
    close(a.scale, ts.toArray(), 1e-9, 'scale');
    assert.ok(a.quat);
    sameRotationQuat(a.quat, [tq.x, tq.y, tq.z, tq.w], 1e-9, 'rotation');
    assert.equal(a.kind, 'trs');
    assert.equal(a.mirrored, false);
    // and it builds the same matrix again
    close(composeTRS(a.translation, a.rotation, a.scale), fromColumnMajor(m.elements), 1e-9, 'rebuild');
  }
});

test('a mirror is put on the axis that leaves the smallest turn', () => {
  const z = decomposeAffine(composeTRS([0, 0, 0], I3, [1, 1, -1]));
  assert.deepEqual(z.scale, [1, 1, -1]);
  assert.equal(z.mirrored, true);
  assert.equal(z.hasRotation, false);
  const R = mat3FromEuler([0.2, -0.4, 0.9], 'XYZ');
  const m = decomposeAffine(composeTRS([1, 2, 3], R, [2, -3, 4]));
  assert.equal(m.mirrored, true);
  close(m.scale, [2, -3, 4], 1e-9, 'scale with the sign on Y');
  close(m.rotation, R, 1e-9, 'rotation');
  near(m3det(m.rotation), 1, 1e-12, 'the rotation itself is not mirrored');
  close(composeTRS(m.translation, m.rotation, m.scale), composeTRS([1, 2, 3], R, [2, -3, 4]), 1e-9, 'rebuild');
});

test('scale applied after rotation is told apart from a real shear', () => {
  const R = mat3FromEuler([0.3, 0.5, -1.1], 'YXZ');
  const SR = [2 * R[0], 2 * R[1], 2 * R[2], 0, 3 * R[3], 3 * R[4], 3 * R[5], 0, 4 * R[6], 4 * R[7], 4 * R[8], 0, 0, 0, 0, 1];
  const a = decomposeAffine(SR);
  assert.equal(a.kind, 'sheared');
  assert.equal(a.columnsOrthogonal, false);
  assert.equal(a.rowsOrthogonal, true, 'rows at right angles: S·R');
  const shear = decomposeAffine([1, 0.5, 0.2, 0, 0, 1, 0.3, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  assert.equal(shear.rowsOrthogonal, false);
  assert.equal(shear.columnsOrthogonal, false);
  near(shear.shear?.xy ?? 0, 0.5, 1e-12);
});

test('drift is noticed and repaired; rounding to three decimals is not called drift', () => {
  const R = mat3FromEuler([0.3, 0.5, -1.1], 'YXZ');
  const exact = composeTRS([0, 0, 0], R, [1, 1, 1]);
  const drifted = exact.map((x, i) => (i < 11 && i % 4 !== 3 ? x + ((i % 3) - 1) * 3e-4 : x));
  const a = decomposeAffine(drifted);
  assert.equal(a.kind, 'rotation');
  assert.ok(a.drift > 1e-4 && a.drift < 1e-3);
  assert.ok(a.repaired && rotationError(a.repaired).error < 1e-12);
  assert.deepEqual(a.scale, [1, 1, 1]);
  const rounded = decomposeAffine(exact.map((x) => Math.round(x * 1000) / 1000), { noise: 0.5e-3 });
  assert.equal(rounded.kind, 'rotation');
  assert.equal(rounded.drift, 0);
  assert.deepEqual(rounded.scale, [1, 1, 1]);
  // without being told about the rounding, the same numbers do look drifted
  assert.ok(decomposeAffine(exact.map((x) => Math.round(x * 1000) / 1000)).drift > 0);
});

test('the same matrix as a view matrix: where the camera is', () => {
  const r = rng(22);
  for (let n = 0; n < 40; n++) {
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(...r.vec3(30));
    cam.lookAt(...r.vec3(10));
    cam.updateMatrixWorld();
    const view = fromColumnMajor(cam.matrixWorldInverse.elements);
    const c = cameraOfView(decomposeAffine(view));
    assert.ok(c);
    close(c.position, cam.position.toArray(), 1e-9, 'position');
    const dir = cam.getWorldDirection(new THREE.Vector3()).toArray();
    close(c.back, dir.map((x) => -x), 1e-9, 'a three.js camera looks along −back');
    assert.ok(Math.abs(dot(c.right, c.up)) < 1e-12);
  }
  assert.equal(cameraOfView(decomposeAffine(composeTRS([0, 0, 0], I3, [1, 0, 1]))), null);
});

test('normal matrix: normals stay at right angles to a stretched surface', () => {
  const L = [2, 0, 0, 0, 1, 0, 0, 0, 1];
  const nm = normalMatrix(L);
  assert.ok(nm);
  // the plane x = y has tangent (1, 1, 0) and normal (1, −1, 0)
  const tangent = m3mulVec(L, [1, 1, 0]), normal = m3mulVec(nm, [1, -1, 0]);
  near(dot(tangent, normal), 0, 1e-12);
  assert.equal(normalMatrix([1, 0, 0, 0, 0, 0, 0, 0, 1]), null);
});

test('layout: the numbers say which way round they were written', () => {
  const R = mat3FromEuler([0.3, 0.5, -1.1], 'YXZ');
  const m = composeTRS([5, 2, -3], R, [1, 1, 1]);
  const a = readMat4(m);
  assert.equal(a.layout, 'as-written'); assert.equal(a.confidence, 'certain'); assert.equal(a.evidence, 'affine-row');
  const t = readMat4(m4transpose(m));
  assert.equal(t.layout, 'transposed'); assert.equal(t.confidence, 'certain');
  close(t.m, m, 0, 'transposed back');
  // identity and pure scale read the same either way
  assert.equal(readMat4([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]).confidence, 'same');
  assert.equal(readMat4([2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1]).confidence, 'same');
  // a rotation with no translation cannot say: the transpose is the opposite rotation
  const rot = readMat4(composeTRS([0, 0, 0], R, [1, 1, 1]));
  assert.equal(rot.confidence, 'assumed'); assert.equal(rot.detected, null);
  // …unless told
  const told = readMat4(composeTRS([0, 0, 0], R, [1, 1, 1]), { layout: 'transposed' });
  assert.equal(told.confidence, 'told'); assert.equal(told.layout, 'transposed'); assert.equal(told.mismatch, false);
});

test('layout: projections and view-projections', () => {
  const p = makePerspective({ fovY: 1, aspect: 1.5, near: 0.1, far: 100 });
  assert.equal(readMat4(p).layout, 'as-written');
  assert.equal(readMat4(m4transpose(p)).layout, 'transposed');
  assert.equal(readMat4(m4transpose(p)).confidence, 'certain');
  const view = m4inverse(composeTRS([3, 4, 10], mat3FromEuler([0.2, 0.4, 0.1]), [1, 1, 1]));
  assert.ok(view);
  const vp = m4mul(p, view);
  assert.equal(structure(vp, 1e-9).why, 'camera-unit');
  assert.equal(readMat4(vp).layout, 'as-written');
  assert.equal(readMat4(vp).confidence, 'likely');
  assert.equal(readMat4(m4transpose(vp)).layout, 'transposed');
  // with a scaled model folded in, the w row is no longer of length 1: still a camera's rows
  const mvp = m4mul(vp, composeTRS([1, 0, 2], mat3FromEuler([0.3, 0, 0.2]), [2.5, 2.5, 2.5]));
  assert.equal(structure(mvp, 1e-9).why, 'camera-rows');
  // A camera on the Z axis looking straight down it has zeros in the same places either way round.
  // Only the right way round has a w row of length 1.
  const straight = m4mul(p, m4inverse(composeTRS([0, 0, 5], mat3FromEuler([0, 0, 0]), [1, 1, 1])) || []);
  assert.equal(readMat4(straight).layout, 'as-written');
  assert.equal(readMat4(m4transpose(straight)).layout, 'transposed');
  assert.equal(readMat4(m4transpose(straight)).evidence, 'camera-unit');
});

test('layout: being told the opposite of what the numbers show is flagged', () => {
  const m = composeTRS([5, 2, -3], I3, [1, 1, 1]);
  // translation down the last column, but the caller says these are three.js elements (column order)
  const r = readMat4(m, { layout: 'transposed' });
  assert.equal(r.layout, 'transposed');
  assert.equal(r.mismatch, true);
  assert.equal(r.detected, 'as-written');
  close(r.other, m, 0, 'the other reading is kept');
  assert.equal(readMat4(m, { layout: 'as-written' }).mismatch, false);
  assert.throws(() => readMat4([1, 2, 3]), RangeError);
});

test('twelve numbers: rows of four, axes then origin, or a Roblox CFrame', () => {
  const R = mat3FromEuler([0.3, 0.5, -1.1], 'YXZ');
  const m = composeTRS([5, 2, -3], R, [1, 1, 1]);
  const rows = m.slice(0, 12);
  const axes = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8], 5, 2, -3];
  const cframe = [5, 2, -3, ...R];
  for (const [name, list] of [['rows-3x4', rows], ['axes-4x3', axes], ['cframe', cframe]]) {
    const got = readMat3x4(list);
    assert.equal(got.layout, name);
    assert.equal(got.confidence, 'certain');
    close(got.m, m, 1e-12, name);
  }
  // even the identity says which it is: the zeros fall in different places
  assert.equal(readMat3x4([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]).layout, 'rows-3x4');
  assert.equal(readMat3x4([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]).layout, 'axes-4x3');
  assert.equal(readMat3x4([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]).layout, 'cframe');
  // a stretched transform is still recognised
  const S = composeTRS([5, 2, -3], R, [2, 3, 4]);
  assert.equal(readMat3x4(S.slice(0, 12)).layout, 'rows-3x4');
  close(readMat3x4([S[0], S[4], S[8], S[1], S[5], S[9], S[2], S[6], S[10], 5, 2, -3]).m, S, 1e-12, 'stretched, axes form');
  // numbers that fit nothing fall back to rows of four, marked as a guess
  const junk = readMat3x4([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13]);
  assert.equal(junk.layout, 'rows-3x4'); assert.equal(junk.confidence, 'assumed'); assert.deepEqual(junk.candidates, []);
  assert.equal(readMat3x4(cframe, { format: 'roblox-cframe' }).confidence, 'told');
  assert.equal(readMat3x4(rows, { shape: [4, 3] }).layout, 'axes-4x3');
});

test('a quaternion scaled matrix is not mistaken for a rotation', () => {
  const a = decomposeAffine(composeTRS([0, 0, 0], mat3FromQuat([0, 0.8, 0, 0.8]), [1, 1, 1]));
  assert.equal(a.kind, 'similarity');
  near(a.scale[0], 1.28, 1e-12);
});
