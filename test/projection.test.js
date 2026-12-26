import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mat4 as glMat4 } from 'gl-matrix';
import { readPerspective, readOrthographic, makePerspective, makeOrthographic, depthAt, depthResolution, depthRange } from '../src/projection.js';
import { readCamera, frustumCorners, frustumPlanes, unprojectCorners } from '../src/camera.js';
import { m4mul, m4mulVec, m4chain, m4inverse, m4transpose, dot } from '../src/linalg.js';
import { composeTRS } from '../src/affine.js';
import { mat3FromEuler } from '../src/rotation.js';
import { rng, close, near, fromColumnMajor } from './helpers/util.js';

const DEG = Math.PI / 180;

test('three.js PerspectiveCamera is read back exactly', () => {
  const r = rng(11);
  for (let n = 0; n < 60; n++) {
    const fov = r.range(10, 120), aspect = r.range(0.4, 2.5), nearP = r.pick([0.01, 0.1, 0.3, 1, 0.05]), farP = r.pick([50, 100, 1000, 2000, 500]);
    const cam = new THREE.PerspectiveCamera(fov, aspect, nearP, farP);
    cam.updateProjectionMatrix();
    const p = readPerspective(fromColumnMajor(cam.projectionMatrix.elements));
    assert.ok(p);
    assert.equal(p.type, 'perspective');
    assert.equal(p.look, -1);
    near(p.fovY / DEG, fov, 1e-9, 'fov');
    near(p.aspect, aspect, 1e-9, 'aspect');
    assert.equal(p.depth.convention, 'gl');
    near(p.depth.near, nearP, 1e-9, 'near');
    near(p.depth.far, farP, 1e-6 * farP, 'far');
    assert.equal(p.offCenter, false);
    assert.equal(p.flipY, false);
    assert.deepEqual(p.issues, []);
    assert.equal(p.fovDegreesBug, null);
  }
});

test('three.js WebGPU coordinate system gives 0…1 depth, and it is recognised', () => {
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100);
  cam.coordinateSystem = THREE.WebGPUCoordinateSystem;
  cam.updateProjectionMatrix();
  const p = readPerspective(fromColumnMajor(cam.projectionMatrix.elements));
  assert.ok(p);
  assert.equal(p.depth.convention, 'zo');
  assert.equal(p.depth.confidence, 'likely');
  near(p.depth.near, 0.1, 1e-12);
  near(p.depth.far, 100, 1e-9);
  // the other reading exists and is offered: the same numbers as an OpenGL projection
  assert.equal(p.depth.alternatives.length, 1);
  assert.equal(p.depth.alternatives[0].convention, 'gl');
  near(p.depth.alternatives[0].near, (0.1 * 100) / (2 * 100 - 0.1), 1e-12, 'the same numbers as an OpenGL matrix: near ≈ n / 2');
});

test('gl-matrix: every perspective variant', () => {
  const cases = [
    { fn: 'perspectiveNO', args: [60 * DEG, 1.5, 0.1, 100], conv: 'gl', far: 100 },
    { fn: 'perspectiveNO', args: [60 * DEG, 1.5, 0.1, Infinity], conv: 'gl', far: Infinity },
    { fn: 'perspectiveZO', args: [45 * DEG, 2, 0.5, 2000], conv: 'zo', far: 2000 },
    { fn: 'perspectiveZO', args: [45 * DEG, 2, 0.5, Infinity], conv: null, far: Infinity },
  ];
  for (const c of cases) {
    const m = fromColumnMajor(Array.from(glMat4[c.fn](new Float64Array(16), ...c.args)));
    const p = readPerspective(m);
    assert.ok(p, c.fn);
    near(p.fovY, c.args[0], 1e-9, 'fov');
    near(p.aspect, c.args[1], 1e-9, 'aspect');
    if (c.far === Infinity) assert.equal(p.depth.far, Infinity, `${c.fn} far`); else near(p.depth.far, c.far, 1e-9 * c.far, `${c.fn} far`);
    if (c.conv) {
      assert.equal(p.depth.convention, c.conv, `${c.fn} convention`);
      near(p.depth.near, c.args[2], 1e-9, 'near');
    } else {
      // an infinite far plane hides the convention: near 0.5 with 0…1 depth is near 0.25 with −1…1 depth.
      // Both must be on offer, and telling the API settles it.
      const all = [p.depth, ...p.depth.alternatives].map((d) => `${d.convention}:${d.near}`).sort();
      assert.deepEqual(all, ['gl:0.25', 'zo:0.5']);
      assert.equal(p.depth.confidence, 'assumed');
      const told = readPerspective(m, { depth: 'zo' });
      assert.equal(told?.depth.convention, 'zo');
      assert.equal(told?.depth.confidence, 'told');
      near(told?.depth.near ?? 0, 0.5, 1e-12);
    }
  }
});

test('gl-matrix frustum: an off-centre projection', () => {
  const m = fromColumnMajor(Array.from(glMat4.frustum(new Float64Array(16), -0.2, 0.6, -0.1, 0.3, 0.5, 50)));
  const p = readPerspective(m);
  assert.ok(p);
  assert.equal(p.offCenter, true);
  near(p.left, -0.2, 1e-12); near(p.right, 0.6, 1e-12); near(p.bottom, -0.1, 1e-12); near(p.top, 0.3, 1e-12);
  near(p.depth.near, 0.5, 1e-12); near(p.depth.far, 50, 1e-9);
  // straight ahead lands left of centre and below it: the window is shifted right and up
  assert.ok(p.ox < 0 && p.oy < 0);
});

test('DirectXMath XMMatrixPerspectiveFovLH, written out from its source', () => {
  // row vectors: _11 = w, _22 = h, _33 = f/(f-n), _34 = 1, _43 = -n f/(f-n)
  const fov = 70 * DEG, aspect = 16 / 9, n = 0.1, f = 1000;
  const h = 1 / Math.tan(fov / 2), w = h / aspect, range = f / (f - n);
  const dx = [w, 0, 0, 0, 0, h, 0, 0, 0, 0, range, 1, 0, 0, -range * n, 0];
  const p = readPerspective(m4transpose(dx));
  assert.ok(p);
  assert.equal(p.look, 1);
  assert.equal(p.depth.convention, 'zo');
  near(p.fovY, fov, 1e-12); near(p.aspect, aspect, 1e-12); near(p.depth.near, n, 1e-12); near(p.depth.far, f, 1e-6);
  close(makePerspective({ fovY: fov, aspect, near: n, far: f, look: 1, depth: 'zo' }), m4transpose(dx), 1e-12, 'makePerspective builds the same');
});

test("Unreal's FReversedZPerspectiveMatrix, written out from its source", () => {
  const half = 45 * DEG, W = 1920, H = 1080;
  for (const [minZ, maxZ] of [[10, 10], [10, 100000]]) {
    const A = minZ === maxZ ? 0 : minZ / (minZ - maxZ), B = minZ === maxZ ? minZ : (-maxZ * minZ) / (minZ - maxZ);
    const ue = [1 / Math.tan(half), 0, 0, 0, 0, W / Math.tan(half) / H, 0, 0, 0, 0, A, 1, 0, 0, B, 0];
    const p = readPerspective(m4transpose(ue));
    assert.ok(p);
    assert.equal(p.look, 1);
    assert.equal(p.depth.convention, 'zo-rev');
    assert.equal(p.depth.reversed, true);
    near(p.depth.near, 10, 1e-9);
    if (minZ === maxZ) assert.equal(p.depth.far, Infinity); else near(p.depth.far, 100000, 1e-3);
    near(p.fovX, 2 * half, 1e-12, 'Unreal gives the HORIZONTAL half angle');
    near(p.aspect, W / H, 1e-12);
  }
});

test('build and read back: every convention, both directions, finite and infinite', () => {
  const r = rng(12);
  for (let n = 0; n < 200; n++) {
    const depth = r.pick(['gl', 'zo', 'zo-rev', 'gl-rev']);
    const look = r.pick([-1, 1]);
    const o = { fovY: r.range(15, 110) * DEG, aspect: r.range(0.5, 2.4), near: r.pick([0.01, 0.1, 0.25, 1, 2]), far: r.pick([Infinity, 100, 1000, 5000]), look, depth, flipY: r() < 0.3 };
    const m = makePerspective(o);
    const told = depth.startsWith('gl') ? 'gl' : 'zo';
    const p = readPerspective(m, { depth: told });
    assert.ok(p, JSON.stringify(o));
    assert.equal(p.look, look);
    assert.equal(p.depth.convention, depth);
    near(p.fovY, o.fovY, 1e-9, 'fov'); near(p.aspect, o.aspect, 1e-9, 'aspect');
    near(p.depth.near, o.near, 1e-9 * Math.max(1, o.near), 'near');
    if (o.far === Infinity) assert.equal(p.depth.far, Infinity, `far ${JSON.stringify(o)}`); else near(p.depth.far, o.far, 1e-6 * o.far, 'far');
    assert.equal(p.flipY, o.flipY);
    // depth really lands where the convention says
    const rg = depthRange(depth);
    near(depthAt(p, o.near), rg.near, 1e-9, 'depth at near');
    if (o.far !== Infinity) near(depthAt(p, o.far), rg.far, 1e-9, 'depth at far');
    // and a point pushed through the matrix agrees with depthAt
    const d = o.near * 3;
    const clip = m4mulVec(m, [0.2, -0.1, look * d, 1]);
    near(clip[3], d, 1e-12, 'w is the distance');
    near(clip[2] / clip[3], depthAt(p, d), 1e-12, 'depthAt');
  }
});

test('without being told, the finite conventions are still recognised from the round near plane', () => {
  for (const depth of ['gl', 'zo', 'zo-rev']) {
    for (const look of [-1, 1]) {
      const p = readPerspective(makePerspective({ fovY: 1, aspect: 1.6, near: 0.1, far: 500, look, depth }));
      assert.equal(p?.depth.convention, depth, `${depth} look ${look}`);
      assert.equal(p?.depth.confidence, 'likely');
    }
  }
  const inf = readPerspective(makePerspective({ fovY: 1, aspect: 1.6, near: 0.1, look: 1, depth: 'zo-rev' }));
  assert.equal(inf?.depth.convention, 'zo-rev');
  assert.equal(inf?.depth.far, Infinity);
  const glRevInf = readPerspective(makePerspective({ fovY: 1, aspect: 1.6, near: 0.1, look: -1, depth: 'gl-rev' }));
  assert.equal(glRevInf?.depth.convention, 'gl-rev');
  assert.equal(glRevInf?.depth.far, Infinity);
});

test('the degrees-for-radians slip is recognised', () => {
  // glm::perspective(60.0f, …) with a GLM that wants radians
  const m = fromColumnMajor(Array.from(glMat4.perspectiveNO(new Float64Array(16), 60, 16 / 9, 0.1, 100)));
  const p = readPerspective(m);
  assert.equal(p?.fovDegreesBug, 60);
  assert.equal(p?.flipY, true, 'tan(30 rad) is negative: the picture is upside down');
  const m45 = fromColumnMajor(Array.from(glMat4.perspectiveNO(new Float64Array(16), 45, 1, 0.1, 100)));
  assert.equal(readPerspective(m45)?.fovDegreesBug, 45);
  // an honest camera is not accused
  const ok = fromColumnMajor(Array.from(glMat4.perspectiveNO(new Float64Array(16), 58.3 * DEG, 1, 0.1, 100)));
  assert.equal(readPerspective(ok)?.fovDegreesBug, null);
});

test('things that are not perspective projections are turned away', () => {
  assert.equal(readPerspective([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), null);
  assert.equal(readPerspective(composeTRS([1, 2, 3], mat3FromEuler([0.1, 0.2, 0.3]), [1, 1, 1])), null);
  const p = makePerspective({ fovY: 1, aspect: 1, near: 0.1, far: 10 });
  assert.equal(readPerspective(p.map((x, i) => (i === 3 ? NaN : x))), null);
  // near and far swapped is a real technique: it is reversed depth, and is read as that
  const swapped = readPerspective(makePerspective({ fovY: 1, aspect: 1, near: 10, far: 1 }), { depth: 'gl' });
  assert.equal(swapped?.depth.convention, 'gl-rev');
  near(swapped?.depth.near ?? 0, 1, 1e-12); near(swapped?.depth.far ?? 0, 10, 1e-9);
  assert.deepEqual(swapped?.issues, []);
  // a near plane behind the camera is reported, not hidden
  const bad = readPerspective(makePerspective({ fovY: 1, aspect: 1, near: -1, far: 10 }), { depth: 'gl' });
  assert.ok(bad?.issues.includes('far-not-beyond-near') || bad?.issues.includes('near-not-positive'), JSON.stringify(bad?.depth));
});

test('orthographic: three.js, gl-matrix, and both depth ranges', () => {
  const cam = new THREE.OrthographicCamera(-4, 6, 3, -2, 0.1, 50);
  cam.updateProjectionMatrix();
  const p = readOrthographic(fromColumnMajor(cam.projectionMatrix.elements));
  assert.ok(p);
  assert.equal(p.type, 'orthographic');
  near(p.left, -4, 1e-12); near(p.right, 6, 1e-12); near(p.bottom, -2, 1e-12); near(p.top, 3, 1e-12);
  assert.equal(p.depth.convention, 'gl');
  near(p.depth.near, 0.1, 1e-12); near(p.depth.far, 50, 1e-9);
  assert.equal(p.look, -1);

  const zo = readOrthographic(fromColumnMajor(Array.from(glMat4.orthoZO(new Float64Array(16), -1, 1, -1, 1, 0.5, 20))));
  assert.equal(zo?.depth.convention, 'zo');
  near(zo?.depth.near ?? 0, 0.5, 1e-12); near(zo?.depth.far ?? 0, 20, 1e-9);

  for (const depth of ['gl', 'zo']) {
    for (const look of [-1, 1]) {
      const o = { left: -3, right: 5, bottom: -1, top: 2, near: 0.25, far: 80, look, depth };
      const q = readOrthographic(makeOrthographic(o), { depth, look });
      assert.ok(q);
      near(q.depth.near, 0.25, 1e-12); near(q.depth.far, 80, 1e-9);
      near(q.left, -3, 1e-12); near(q.top, 2, 1e-12);
    }
  }
  assert.equal(readOrthographic(makePerspective({ fovY: 1, aspect: 1, near: 0.1, far: 10 })), null);
});

test('depth precision: the far half of a standard depth buffer is coarse, reversed float depth is not', () => {
  const std = readPerspective(makePerspective({ fovY: 1, aspect: 1, near: 0.1, far: 1000, depth: 'zo', look: 1 }));
  const rev = readPerspective(makePerspective({ fovY: 1, aspect: 1, near: 0.1, far: 1000, depth: 'zo-rev', look: 1 }));
  assert.ok(std && rev);
  // 24 bits, 500 units away: d² / (near · 2²⁴) ≈ 0.149
  near(depthResolution(std, 500, 24), (500 * 500) / (0.1 * 1000 / 999.9) / (2 ** 24 - 1), 1e-9);
  assert.ok(depthResolution(std, 500, 24) > 0.1);
  assert.ok(depthResolution(std, 1, 24) < 1e-5);
  assert.ok(depthResolution(rev, 500, 32) < depthResolution(std, 500, 32) / 100, 'reversed float depth is far finer far away');
  // the −1…1 convention loses nothing by itself with an integer buffer
  const gl = readPerspective(makePerspective({ fovY: 1, aspect: 1, near: 0.1, far: 1000, depth: 'gl' }));
  assert.ok(gl);
  near(depthResolution(gl, 500, 24), depthResolution(std, 500, 24), 1e-9);
});

test('readCamera finds the three.js camera inside projection × view', () => {
  const r = rng(13);
  for (let n = 0; n < 60; n++) {
    const cam = new THREE.PerspectiveCamera(r.range(20, 100), r.range(0.5, 2.2), r.pick([0.1, 0.5, 1]), r.pick([100, 1000]));
    cam.position.set(r.range(-20, 20), r.range(-20, 20), r.range(-20, 20));
    cam.lookAt(r.range(-5, 5), r.range(-5, 5), r.range(-5, 5));
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const c = readCamera(fromColumnMajor(vp.elements));
    assert.ok(c);
    assert.equal(c.type, 'perspective');
    close(c.position, cam.position.toArray(), 1e-8, 'position');
    const dir = cam.getWorldDirection(new THREE.Vector3());
    close(c.forward, dir.toArray(), 1e-9, 'forward');
    near(c.fovY / DEG, cam.fov, 1e-8, 'fov');
    near(c.aspect, cam.aspect, 1e-8, 'aspect');
    near(c.unitScale, 1, 1e-9);
    assert.equal(c.parity, 'right');
    assert.equal(c.clean, true);
    assert.equal(c.depthAligned, true);
    assert.equal(c.depth?.convention, 'gl');
    near(c.depth?.near ?? 0, cam.near, 1e-7, 'near');
    near(c.depth?.far ?? 0, cam.far, 1e-4 * cam.far, 'far');
    // the camera's up and right, from its world matrix
    const e = cam.matrixWorld.elements;
    close(c.right, [e[0], e[1], e[2]], 1e-9, 'right');
    close(c.up, [e[4], e[5], e[6]], 1e-9, 'up');
  }
});

test('readCamera on a full MVP: the camera as seen from the object, with its scale', () => {
  const cam = new THREE.PerspectiveCamera(60, 1.5, 0.1, 100);
  cam.position.set(3, 4, 10);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const obj = new THREE.Object3D();
  obj.position.set(1, -2, 0.5); obj.rotation.set(0.4, 1.1, -0.3); obj.scale.setScalar(2.5);
  obj.updateMatrixWorld();
  const mvp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(obj.matrixWorld);
  const c = readCamera(fromColumnMajor(mvp.elements));
  assert.ok(c);
  near(c.unitScale, 2.5, 1e-9, 'one object unit is 2.5 world units');
  near(c.fovY / DEG, 60, 1e-8);
  const local = obj.worldToLocal(cam.position.clone());
  close(c.position, local.toArray(), 1e-8, 'camera in object space');
  near((c.depth?.near ?? 0) * c.unitScale, 0.1, 1e-8, 'near, back in world units');
});

test('frustum corners, planes and unprojection agree with each other and with three.js', () => {
  const cam = new THREE.PerspectiveCamera(50, 1.7, 0.5, 40);
  cam.position.set(-3, 2, 8); cam.lookAt(1, 0, -2);
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const vp = fromColumnMajor(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements);
  const c = readCamera(vp);
  assert.ok(c && c.depth);
  const corners = frustumCorners(c, c.depth.near, c.depth.far);
  assert.ok(corners);
  const undone = unprojectCorners(vp, -1, 1);
  assert.ok(undone);
  for (let i = 0; i < 8; i++) close(corners[i], undone[i], 1e-6, `corner ${i}`);
  // three.js unproject gives the same points
  const t = new THREE.Vector3(1, 1, -1).unproject(cam);
  close(corners[2], t.toArray(), 1e-7, 'near top right');
  // every corner lies on three planes and inside the others
  const planes = frustumPlanes(vp, 'gl');
  for (const p of corners) for (const pl of Object.values(planes)) assert.ok(pl[0] * p[0] + pl[1] * p[1] + pl[2] * p[2] + pl[3] > -1e-6);
  const centre = corners.reduce((a, p) => [a[0] + p[0] / 8, a[1] + p[1] / 8, a[2] + p[2] / 8], [0, 0, 0]);
  for (const pl of Object.values(planes)) assert.ok(dot(pl, centre) + pl[3] > 0.01, 'centre is inside');
  // three.js Frustum planes are the same six planes
  const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const mine = Object.values(planes).map((pl) => pl.map((x) => x.toFixed(6)).join(',')).sort();
  const theirs = fr.planes.map((pl) => [pl.normal.x, pl.normal.y, pl.normal.z, pl.constant].map((x) => x.toFixed(6)).join(',')).sort();
  assert.deepEqual(mine, theirs);
});

test('readCamera: orthographic view-projection and a left-handed camera', () => {
  const cam = new THREE.OrthographicCamera(-5, 5, 3, -3, 1, 30);
  cam.position.set(4, 6, 9); cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const vp = fromColumnMajor(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements);
  const c = readCamera(vp);
  assert.ok(c);
  assert.equal(c.type, 'orthographic');
  close(c.forward, cam.getWorldDirection(new THREE.Vector3()).toArray(), 1e-9, 'forward');
  near(2 / c.sx, 10, 1e-9, 'width'); near(2 / c.sy, 6, 1e-9, 'height');
  near((c.depth?.far ?? 0) - (c.depth?.near ?? 0), 29, 1e-8, 'depth of the box');
  const box = frustumCorners(c, 0, 0);
  const undone = unprojectCorners(vp, -1, 1);
  assert.ok(box && undone);
  for (let i = 0; i < 8; i++) close(box[i], undone[i], 1e-7, `box corner ${i}`);

  // a DirectX-style camera at the origin looking down +Z in a left-handed world
  const dx = makePerspective({ fovY: 1, aspect: 1.5, near: 0.1, far: 100, look: 1, depth: 'zo' });
  const lh = readCamera(dx);
  assert.ok(lh);
  assert.equal(lh.parity, 'left');
  close(lh.forward, [0, 0, 1], 1e-12);
  close(lh.position, [0, 0, 0], 1e-12);
  assert.equal(lh.depth?.convention, 'zo');
});

test('readCamera notices an oblique clip plane and a model with uneven scale', () => {
  const p = makePerspective({ fovY: 1, aspect: 1.5, near: 0.1, far: 100 });
  const oblique = p.slice(); oblique[8] = 0.3; oblique[9] = -0.2;
  assert.ok(readCamera(oblique)?.issues.includes('depth-unusual'));
  const stretched = m4mul(p, composeTRS([0, 0, -5], mat3FromEuler([0.3, 0.6, 0.2]), [1, 3, 1]));
  assert.ok(readCamera(stretched)?.issues.includes('skewed'));
  assert.equal(readCamera(p.map(() => NaN)), null);
  assert.ok(m4chain(p, m4inverse(p)).every((x, i) => Math.abs(x - (i % 5 === 0 ? 1 : 0)) < 1e-9));
});
