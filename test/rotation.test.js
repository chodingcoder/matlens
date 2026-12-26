import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { mat3 as glMat3, quat as glQuat } from 'gl-matrix';
import {
  EULER_ORDERS, rotX, rotY, rotZ, mat3FromEuler, eulerFromMat3, mat3FromQuat, quatFromMat3, quatMul, quatConjugate,
  quatFromAxisAngle, axisAngleFromQuat, quatRotate, rotationError, nearestOrthonormal, lookRotation, quatNormalize, rotationAngleBetween,
} from '../src/rotation.js';
import { m3mul, m3mulVec, m3det, m3transpose } from '../src/linalg.js';
import { rng, close, near, sameRotationQuat, upper3FromColumnMajor4, mat3FromColumnMajor } from './helpers/util.js';

const scipy = JSON.parse(readFileSync(new URL('./fixtures/scipy-rotations.json', import.meta.url), 'utf8'));

test('basic axis rotations turn the way the right-hand rule says', () => {
  close(m3mulVec(rotZ(Math.PI / 2), [1, 0, 0]), [0, 1, 0], 1e-15, 'Z: x → y');
  close(m3mulVec(rotX(Math.PI / 2), [0, 1, 0]), [0, 0, 1], 1e-15, 'X: y → z');
  close(m3mulVec(rotY(Math.PI / 2), [0, 0, 1]), [1, 0, 0], 1e-15, 'Y: z → x');
});

test('Euler → matrix agrees with SciPy for all six orders', () => {
  assert.equal(scipy.cases.length, 288);
  for (const c of scipy.cases) close(mat3FromEuler(c.angles, c.order), c.matrix, 1e-12, `scipy ${c.order}`);
});

test('matrix → Euler agrees with SciPy for all six orders', () => {
  for (const c of scipy.cases) {
    const { angles, gimbal } = eulerFromMat3(c.matrix, c.order);
    assert.equal(gimbal, false);
    close(angles, c.euler_back, 1e-10, `scipy back ${c.order}`);
  }
});

test('matrix → quaternion and axis-angle agree with SciPy', () => {
  for (const c of scipy.cases) {
    const q = quatFromMat3(c.matrix);
    sameRotationQuat(q, c.quat, 1e-12, 'quat');
    const { axis, angle } = axisAngleFromQuat(q);
    // SciPy's rotation vector is axis * angle with the angle in 0…π
    close([axis[0] * angle, axis[1] * angle, axis[2] * angle], c.rotvec, 1e-10, 'rotvec');
  }
});

test('Euler → matrix agrees with three.js for all six orders', () => {
  const r = rng(1);
  for (let n = 0; n < 60; n++) {
    for (const order of EULER_ORDERS) {
      const a = [r.range(-3.1, 3.1), r.range(-1.5, 1.5), r.range(-3.1, 3.1)];
      // three.js's Euler holds x, y, z by NAME; matlens takes the angles in the order of the letters
      const byName = { [order[0]]: a[0], [order[1]]: a[1], [order[2]]: a[2] };
      const e = new THREE.Euler(byName.X, byName.Y, byName.Z, order);
      const m = new THREE.Matrix4().makeRotationFromEuler(e);
      close(mat3FromEuler(a, order), upper3FromColumnMajor4(m.elements), 1e-12, `three ${order}`);
      const q = new THREE.Quaternion().setFromEuler(e);
      sameRotationQuat(quatFromMat3(mat3FromEuler(a, order)), [q.x, q.y, q.z, q.w], 1e-12, `three quat ${order}`);
    }
  }
});

test('matrix → Euler agrees with three.js, also at gimbal lock', () => {
  const r = rng(2);
  for (let n = 0; n < 40; n++) {
    for (const order of EULER_ORDERS) {
      const lock = n % 4 === 0;
      const a = [r.range(-3, 3), lock ? (n % 8 === 0 ? 1 : -1) * Math.PI / 2 : r.range(-1.5, 1.5), r.range(-3, 3)];
      const m = mat3FromEuler(a, order);
      const { angles, gimbal } = eulerFromMat3(m, order);
      assert.equal(gimbal, lock, `${order} lock flag`);
      // whatever angles come out, they must rebuild the same matrix
      close(mat3FromEuler(angles, order), m, 1e-9, `${order} rebuild`);
      if (!lock) {
        const m4 = new THREE.Matrix4().set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
        const e = new THREE.Euler().setFromRotationMatrix(m4, order);
        const byName = { X: e.x, Y: e.y, Z: e.z };
        close(angles, [byName[order[0]], byName[order[1]], byName[order[2]]], 1e-10, `three back ${order}`);
      }
    }
  }
});

test('quaternion → matrix agrees with gl-matrix and three.js', () => {
  const r = rng(3);
  for (let n = 0; n < 100; n++) {
    const q = quatNormalize([r.range(-1, 1), r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)]);
    const mine = mat3FromQuat(q);
    close(mine, mat3FromColumnMajor(glMat3.fromQuat(glMat3.create(), q)), 1e-6, 'gl-matrix'); // gl-matrix works in float32
    const m4 = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(q[0], q[1], q[2], q[3]));
    close(mine, upper3FromColumnMajor4(m4.elements), 1e-12, 'three');
    sameRotationQuat(quatFromMat3(mine), q, 1e-12, 'round trip');
    near(m3det(mine), 1, 1e-12, 'det');
  }
});

test('quaternion product means "b first, then a", like the matrices', () => {
  const r = rng(4);
  for (let n = 0; n < 50; n++) {
    const a = quatNormalize([r.range(-1, 1), r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)]);
    const b = quatNormalize([r.range(-1, 1), r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)]);
    close(mat3FromQuat(quatMul(a, b)), m3mul(mat3FromQuat(a), mat3FromQuat(b)), 1e-12, 'product');
    const g = glQuat.multiply(glQuat.create(), a, b);
    close(quatMul(a, b), Array.from(g), 1e-6, 'gl-matrix product');
    close(mat3FromQuat(quatConjugate(a)), m3transpose(mat3FromQuat(a)), 1e-12, 'conjugate is the inverse');
    const v = r.vec3(3);
    close(quatRotate(a, v), m3mulVec(mat3FromQuat(a), v), 1e-12, 'rotate');
  }
});

test('a quaternion that is not unit length gives a scaled matrix', () => {
  const q = [0, 0, 0, 2];
  close(mat3FromQuat(q), [4, 0, 0, 0, 4, 0, 0, 0, 4], 0, 'w = 2 scales by 4');
});

test('axis and angle round trip, and no rotation is reported as "any axis"', () => {
  const r = rng(5);
  for (let n = 0; n < 50; n++) {
    const axis = r.unit3(), angle = r.range(0.01, Math.PI - 0.01);
    const got = axisAngleFromQuat(quatFromAxisAngle(axis, angle));
    close(got.axis, axis, 1e-10, 'axis');
    near(got.angle, angle, 1e-10, 'angle');
  }
  const none = axisAngleFromQuat([0, 0, 0, 1]);
  assert.equal(none.any, true);
  assert.equal(none.angle, 0);
  // q and −q are the same rotation and must give the same answer
  const q = quatFromAxisAngle([0, 1, 0], 1);
  const neg = q.map((x) => -x);
  close(axisAngleFromQuat(neg).axis, axisAngleFromQuat(q).axis, 1e-12, 'double cover axis');
});

test('rotationError and nearestOrthonormal repair a drifted matrix', () => {
  const r = rng(6);
  const good = mat3FromEuler([0.3, -0.7, 1.9], 'ZYX');
  assert.ok(rotationError(good).error < 1e-14);
  const drifted = good.map((x) => x + r.range(-1e-3, 1e-3));
  assert.ok(rotationError(drifted).error > 1e-4);
  const fixed = nearestOrthonormal(drifted);
  assert.ok(fixed);
  assert.ok(rotationError(fixed).error < 1e-12);
  assert.ok(rotationAngleBetween(fixed, good) < 3e-3);
  assert.equal(nearestOrthonormal([1, 0, 0, 0, 1, 0, 0, 0, 0]), null);
  // a mirror stays a mirror
  const mirror = nearestOrthonormal([-1.01, 0, 0, 0, 0.99, 0, 0, 0, 1]);
  assert.ok(mirror && m3det(mirror) < 0);
});

test('lookRotation matches three.js lookAt for a camera', () => {
  const r = rng(7);
  for (let n = 0; n < 40; n++) {
    const eye = r.vec3(10), target = r.vec3(10);
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(eye[0], eye[1], eye[2]);
    cam.up.set(0, 1, 0);
    cam.lookAt(target[0], target[1], target[2]);
    cam.updateMatrixWorld();
    const mine = lookRotation(eye, target, [0, 1, 0]);
    assert.ok(mine);
    close(mine, upper3FromColumnMajor4(cam.matrixWorld.elements), 1e-9, 'lookAt');
  }
  assert.equal(lookRotation([1, 2, 3], [1, 2, 3], [0, 1, 0]), null);
  assert.equal(lookRotation([0, 0, 0], [0, 5, 0], [0, 1, 0]), null);
});
