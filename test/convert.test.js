import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SPACES, APIS, findSpace, findApi, axisVector, axisName, eulerToCanonical, eulerFromCanonical, eulerConventionFor } from '../src/spaces.js';
import { axisMap, cameraAxisMap, frame, convertPoint, convertDirection, convertQuat, convertRotation, convertMatrix, convertScale, describeMap, mapLandmarks, clipFix, invertMap } from '../src/convert.js';
import { mat3FromEuler, eulerFromMat3, mat3FromQuat, quatFromMat3, quatNormalize, rotationError } from '../src/rotation.js';
import { composeTRS, decomposeAffine } from '../src/affine.js';
import { makePerspective, readPerspective } from '../src/projection.js';
import { m3col, m3det, m3mulVec, m4mul, m4mulVec, m4point } from '../src/linalg.js';
import { rng, close, near, sameRotationQuat, mat3FromColumnMajor } from './helpers/util.js';

const DEG = Math.PI / 180;
const S = SPACES;

test('every engine: the stored "right" is what its handedness, up and front imply', () => {
  for (const sp of Object.values(S)) {
    const f = frame(sp.hand, sp.up, sp.front);
    assert.equal(axisName(m3col(f, 0)), sp.right.toUpperCase(), `${sp.id} right`);
    // a right-handed frame of (right, up, forward) has determinant −1, a left-handed one +1
    assert.equal(m3det(f), sp.hand === 'right' ? -1 : 1, `${sp.id} handedness`);
    // camera axes are a valid frame too
    assert.equal(Math.abs(m3det(frame(sp.hand, sp.camera.up, sp.camera.look))), 1, `${sp.id} camera`);
  }
});

test('lookups and aliases', () => {
  assert.equal(findSpace('UE5')?.id, 'unreal');
  assert.equal(findSpace('three.js')?.id, 'three');
  assert.equal(findSpace('Unity3D')?.id, 'unity');
  assert.equal(findSpace('nope'), null);
  assert.equal(findApi('WebGL2')?.id, 'opengl');
  assert.equal(findApi('vk')?.id, 'vulkan');
  assert.deepEqual(axisVector('-y'), [0, -1, 0]);
  assert.equal(axisName([0, 0, -1]), '-Z');
  assert.equal(axisName([0.5, 0.5, 0]), null);
  assert.throws(() => axisVector('w'));
});

test("Unreal's FRotator matches FRotationTranslationMatrix, entry by entry", () => {
  // The matrix as Unreal's source writes it (row vectors: each row is where an axis goes).
  const r = rng(31);
  for (let n = 0; n < 200; n++) {
    const P = r.range(-89, 89), Y = r.range(-180, 180), R = r.range(-180, 180);
    const SP = Math.sin(P * DEG), CP = Math.cos(P * DEG), SY = Math.sin(Y * DEG), CY = Math.cos(Y * DEG), SR = Math.sin(R * DEG), CR = Math.cos(R * DEG);
    const rows = [
      [CP * CY, CP * SY, SP],
      [SR * SP * CY - CR * SY, SR * SP * SY + CR * CY, -SR * CP],
      [-(CR * SP * CY + SR * SY), CY * SR - CR * SP * SY, CR * CP],
    ];
    // in column-vector form those rows are the columns
    const expected = [rows[0][0], rows[1][0], rows[2][0], rows[0][1], rows[1][1], rows[2][1], rows[0][2], rows[1][2], rows[2][2]];
    const c = /** @type {any} */ (S.unreal.euler);
    const mine = mat3FromEuler(eulerToCanonical([P, Y, R], c), c.order);
    close(mine, expected, 1e-12, `P=${P} Y=${Y} R=${R}`);
    // and back to the same three numbers
    const back = eulerFromCanonical(eulerFromMat3(mine, c.order).angles, c);
    close(back, [P, Y, R], 1e-9, 'round trip');
  }
  // the engine's own description: yaw turns forward (+X) toward right (+Y); pitch lifts the nose (+Z)
  const c = /** @type {any} */ (S.unreal.euler);
  close(m3mulVec(mat3FromEuler(eulerToCanonical([0, 90, 0], c), c.order), [1, 0, 0]), [0, 1, 0], 1e-12, 'yaw 90');
  close(m3mulVec(mat3FromEuler(eulerToCanonical([90, 0, 0], c), c.order), [1, 0, 0]), [0, 0, 1], 1e-12, 'pitch 90');
});

test('Unity, Blender, Godot, Roblox and three.js Euler conventions, against their own definitions', () => {
  const r = rng(32);
  for (let n = 0; n < 50; n++) {
    const a = [r.range(-170, 170), r.range(-80, 80), r.range(-170, 170)];
    const rad = a.map((x) => x * DEG);
    const X = mat3FromEuler([rad[0], 0, 0], 'XYZ'), Y = mat3FromEuler([0, rad[1], 0], 'XYZ'), Z = mat3FromEuler([0, 0, rad[2]], 'XYZ');
    const mul = (p, q) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(p[i * 3] * q[j] + p[i * 3 + 1] * q[3 + j] + p[i * 3 + 2] * q[6 + j]); return o; };
    const build = (sp, native) => { const c = /** @type {any} */ (sp.euler); return mat3FromEuler(eulerToCanonical(native, c), c.order); };
    // Unity: "z degrees around the z axis, x degrees around the x axis, and y degrees around the y axis, in that order"
    close(build(S.unity, a), mul(Y, mul(X, Z)), 1e-12, 'unity');
    // Blender 'XYZ': X first, then Y, then Z
    close(build(S.blender, rad), mul(Z, mul(Y, X)), 1e-12, 'blender');
    // Godot default YXZ: ymat * xmat * zmat
    close(build(S.godot, rad), mul(Y, mul(X, Z)), 1e-12, 'godot');
    // Roblox CFrame.Angles = fromEulerAnglesXYZ: X · Y · Z
    close(build(S.roblox, rad), mul(X, mul(Y, Z)), 1e-12, 'roblox');
    // three.js, run for real
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad[0], rad[1], rad[2], 'XYZ')).elements;
    close(build(S.three, rad), mat3FromColumnMajor([e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]]), 1e-12, 'three');
    // named orders
    const t = eulerConventionFor(S.three, 'ZXY');
    const te = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad[0], rad[1], rad[2], 'ZXY')).elements;
    close(mat3FromEuler(eulerToCanonical(rad, /** @type {any} */ (t)), /** @type {any} */ (t).order), mat3FromColumnMajor([te[0], te[1], te[2], te[4], te[5], te[6], te[8], te[9], te[10]]), 1e-12, 'three ZXY');
    const b = eulerConventionFor(S.blender, 'ZXY'); // Blender 'ZXY': Z first, then X, then Y → Ry · Rx · Rz
    close(mat3FromEuler(eulerToCanonical(rad, /** @type {any} */ (b)), /** @type {any} */ (b).order), mul(Y, mul(X, Z)), 1e-12, 'blender ZXY');
  }
  // Unity's best known fact: a camera turned 90° about X looks straight down
  const c = /** @type {any} */ (S.unity.euler);
  close(m3mulVec(mat3FromEuler(eulerToCanonical([90, 0, 0], c), c.order), [0, 0, 1]), [0, -1, 0], 1e-12, 'unity x=90 looks down');
});

test('the documented axis swaps', () => {
  const f = (a, b, mode) => axisMap(S[a], S[b], mode).formula.join(',');
  assert.equal(f('blender', 'gltf'), 'x,z,-y', 'the Blender glTF exporter with +Y up');
  assert.equal(f('gltf', 'unity'), '-x,y,z');
  assert.equal(f('gltf', 'unity', 'look'), 'x,y,-z');
  assert.equal(f('blender', 'unity'), '-x,z,-y');
  assert.equal(f('blender', 'unity', 'look'), 'x,z,y');
  assert.equal(f('unity', 'unreal'), 'z,x,y');
  assert.equal(axisMap(S.unity, S.unreal).unit, 100);
  assert.equal(f('blender', 'unreal'), '-y,-x,z');
  assert.equal(f('three', 'gltf'), 'x,y,z');
  assert.equal(axisMap(S.three, S.gltf).identity, true);
  assert.equal(f('three', 'godot'), 'x,y,z');
  assert.equal(f('unity', 'directx'), 'x,y,z');
  assert.equal(f('three', 'roblox'), '-x,y,-z', 'a Roblox part faces −Z: half a turn about Y');
  assert.equal(f('three', 'roblox', 'look'), 'x,y,z');
  assert.equal(axisMap(S.blender, S.unity).det, -1);
  assert.equal(axisMap(S.blender, S.gltf).det, 1);
  assert.deepEqual(describeMap(axisMap(S.blender, S.unreal)), { axes: '(x, y, z) → (−y, −x, z)', unit: '× 100' });
  assert.deepEqual(mapLandmarks(axisMap(S.blender, S.unity)), { up: '+Y', front: '+Z', right: '+X' });
  assert.deepEqual(mapLandmarks(axisMap(S.unity, S.unreal)), { up: '+Z', front: '+X', right: '+Y' });
});

test('up stays up and front stays front for every pair of engines', () => {
  for (const a of Object.values(S)) {
    for (const b of Object.values(S)) {
      const m = axisMap(a, b, 'front');
      assert.deepEqual(convertDirection(axisVector(a.up), m), axisVector(b.up), `${a.id}→${b.id} up`);
      assert.deepEqual(convertDirection(axisVector(a.front), m), axisVector(b.front), `${a.id}→${b.id} front`);
      assert.deepEqual(convertDirection(axisVector(a.right), m), axisVector(b.right), `${a.id}→${b.id} right`);
      const l = axisMap(a, b, 'look');
      assert.deepEqual(convertDirection(axisVector(a.look), l), axisVector(b.look), `${a.id}→${b.id} look`);
      assert.equal(m.det, a.hand === b.hand ? 1 : -1);
      near(m.unit * axisMap(b, a).unit, 1, 1e-12, 'units invert');
    }
  }
});

test('a matrix, a quaternion and a point converted separately still agree', () => {
  const r = rng(33);
  const ids = Object.keys(S);
  for (let n = 0; n < 300; n++) {
    const a = S[r.pick(ids)], b = S[r.pick(ids)], mode = r.pick(['front', 'look']);
    const map = axisMap(a, b, mode);
    const q = quatNormalize([r.range(-1, 1), r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)]);
    const t = r.vec3(20), s = [r.range(0.5, 3), r.range(0.5, 3), r.range(0.5, 3)];
    const M = composeTRS(t, mat3FromQuat(q), s);
    const M2 = convertMatrix(M, map);
    // the converted matrix moves a converted point to the converted result
    const p = r.vec3(5);
    close(m4point(M2, convertPoint(p, map)).slice(0, 3), convertPoint(m4point(M, p), map), 1e-7, `${a.id}→${b.id} point through matrix`);
    // the quaternion formula gives the rotation inside the converted matrix
    const d = decomposeAffine(M2);
    assert.ok(d.quat);
    sameRotationQuat(d.quat, convertQuat(q, map), 1e-9, `${a.id}→${b.id} quaternion`);
    assert.equal(d.mirrored, false, 'a conversion never mirrors the object itself');
    close(d.scale, convertScale(s, map), 1e-9, 'scale');
    close(d.translation, convertPoint(t, map), 1e-7, 'translation');
    // and the way back undoes it
    close(convertMatrix(M2, axisMap(b, a, mode)), M, 1e-9, 'round trip');
    close(convertMatrix(M2, invertMap(map)), M, 1e-9, 'invertMap');
    assert.ok(rotationError(convertRotation(mat3FromQuat(q), map)).error < 1e-12);
  }
});

test('a camera keeps looking at the same thing', () => {
  const ids = Object.keys(S);
  const r = rng(34);
  for (let n = 0; n < 200; n++) {
    const a = S[r.pick(ids)], b = S[r.pick(ids)];
    const world = axisMap(a, b, 'front'), local = cameraAxisMap(a, b);
    const q = quatNormalize([r.range(-1, 1), r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)]);
    const R = mat3FromQuat(q);
    const lookA = m3mulVec(R, axisVector(a.camera.look)), upA = m3mulVec(R, axisVector(a.camera.up));
    const R2 = convertRotation(R, world, local);
    assert.ok(rotationError(R2).error < 1e-12, 'still a rotation');
    near(m3det(R2), 1, 1e-12, 'not mirrored');
    close(m3mulVec(R2, axisVector(b.camera.look)), convertDirection(lookA, world), 1e-12, `${a.id}→${b.id} look`);
    close(m3mulVec(R2, axisVector(b.camera.up)), convertDirection(upA, world), 1e-12, `${a.id}→${b.id} top`);
    sameRotationQuat(convertQuat(q, world, local), quatFromMat3(R2), 1e-12, 'quaternion route');
  }
  // the classic: a Blender camera with no rotation looks straight down (−Z). In Unity that is x = 90°.
  const world = axisMap(S.blender, S.unity), local = cameraAxisMap(S.blender, S.unity);
  const R = convertRotation([1, 0, 0, 0, 1, 0, 0, 0, 1], world, local);
  close(m3mulVec(R, [0, 0, 1]), [0, -1, 0], 1e-12, 'looks down in Unity');
  const c = /** @type {any} */ (S.unity.euler);
  const e = eulerFromCanonical(eulerFromMat3(R, c.order).angles, c);
  near(e[0], 90, 1e-9, 'Unity x = 90');
});

test('clip-space fix-ups between graphics APIs', () => {
  const gl = makePerspective({ fovY: 1, aspect: 1.5, near: 0.1, far: 100, depth: 'gl' });
  const zo = makePerspective({ fovY: 1, aspect: 1.5, near: 0.1, far: 100, depth: 'zo' });
  close(m4mul(clipFix(APIS.opengl, APIS.webgpu), gl), zo, 1e-12, 'OpenGL → WebGPU');
  close(m4mul(clipFix(APIS.webgpu, APIS.opengl), zo), gl, 1e-12, 'and back');
  const vk = m4mul(clipFix(APIS.opengl, APIS.vulkan), gl);
  const p = readPerspective(vk);
  assert.equal(p?.depth.convention, 'zo');
  assert.equal(p?.flipY, true);
  const pt = m4mulVec(vk, [0.3, 0.2, -5, 1]), ref = m4mulVec(gl, [0.3, 0.2, -5, 1]);
  near(pt[1], -ref[1], 1e-12, 'y flipped');
  near(pt[2] / pt[3], (ref[2] / ref[3] + 1) / 2, 1e-12, 'depth remapped');
  close(clipFix(APIS.metal, APIS.directx), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 0, 'same conventions: identity');
});
