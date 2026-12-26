import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { trace, matchProduct } from '../src/trace.js';
import { makePerspective, makeOrthographic } from '../src/projection.js';
import { composeTRS } from '../src/affine.js';
import { mat3FromEuler } from '../src/rotation.js';
import { m4mul, m4chain, m4transpose, m4inverse } from '../src/linalg.js';
import { rng, close, near, fromColumnMajor } from './helpers/util.js';

const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

function threeSetup(r) {
  const cam = new THREE.PerspectiveCamera(r ? r.range(30, 90) : 60, 16 / 9, 0.1, 100);
  cam.position.set(...(r ? r.vec3(10) : [0, 2, 8]));
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  return cam;
}

test('pixels and depth agree with three.js Vector3.project for random scenes', () => {
  const r = rng(41);
  let inside = 0, outside = 0;
  for (let n = 0; n < 300; n++) {
    const cam = threeSetup(r);
    const obj = new THREE.Object3D();
    obj.position.set(...r.vec3(4)); obj.rotation.set(r.range(-3, 3), r.range(-3, 3), r.range(-3, 3)); obj.scale.setScalar(r.range(0.5, 2));
    obj.updateMatrixWorld();
    const p = r.vec3(6);
    const t = trace({
      model: fromColumnMajor(obj.matrixWorld.elements), view: fromColumnMajor(cam.matrixWorldInverse.elements), projection: fromColumnMajor(cam.projectionMatrix.elements),
      points: [p], viewport: { width: 1920, height: 1080 },
    });
    const world = obj.localToWorld(new THREE.Vector3(...p));
    const ndc = world.clone().project(cam);
    const pt = t.points[0];
    close(pt.steps.find((s) => s.space === 'world').value.slice(0, 3), world.toArray(), 1e-9, 'world');
    const viewPos = world.clone().applyMatrix4(cam.matrixWorldInverse);
    const ahead = -viewPos.z;
    if (ahead > 1e-6) {
      close(pt.steps.find((s) => s.space === 'ndc').value, ndc.toArray(), 1e-7, 'ndc');
      near(pt.pixel[0], (ndc.x * 0.5 + 0.5) * 1920, 1e-4, 'pixel x');
      near(pt.pixel[1], (1 - (ndc.y * 0.5 + 0.5)) * 1080, 1e-4, 'pixel y, from the top');
      near(pt.depth, (ndc.z + 1) / 2, 1e-9, 'depth buffer value');
    }
    near(pt.relative.ahead, ahead, 1e-9, 'distance in front');
    const expectInside = ahead > 0 && Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1 && Math.abs(ndc.z) <= 1;
    assert.equal(pt.inside, expectInside, `inside (n=${n})`);
    assert.equal(t.visible, expectInside);
    // three.js's own frustum test agrees
    const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    assert.equal(fr.containsPoint(world), expectInside, 'three.js Frustum');
    expectInside ? inside++ : outside++;
    assert.equal(t.setup.depth, 'gl');
    assert.equal(t.setup.depthAssumed, true);
  }
  assert.ok(inside > 30 && outside > 30, `both cases exercised (${inside} in, ${outside} out)`);
});

test('each way of being off screen is named, with how far', () => {
  const projection = makePerspective({ fovY: Math.PI / 2, aspect: 1, near: 1, far: 100 }); // 90°: the edges are at 45°
  const run = (p) => trace({ projection, points: [p], viewport: { width: 800, height: 800 } }).points[0];
  assert.deepEqual(run([0, 0, -10]).outside, []);
  const ids = (p) => run(p).outside.map((o) => o.id).join();
  assert.equal(ids([0, 0, 5]), 'behind');
  near(run([0, 0, 5]).outside[0].by, 5, 1e-12, 'five units behind');
  assert.equal(ids([-15, 0, -10]), 'left');
  near(run([-15, 0, -10]).outside[0].by, 0.25, 1e-12, 'a quarter of the screen width beyond the left edge');
  assert.equal(ids([15, 0, -10]), 'right');
  assert.equal(ids([0, 15, -10]), 'top');
  assert.equal(ids([0, -15, -10]), 'bottom');
  assert.equal(ids([0, 0, -0.5]), 'near');
  near(run([0, 0, -0.5]).outside[0].by, 0.5, 1e-9, 'half a unit short of the near plane');
  assert.equal(ids([0, 0, -150]), 'far');
  near(run([0, 0, -150]).outside[0].by, 50, 1e-6, '50 beyond the far plane');
  assert.equal(ids([-30, 30, -10]), 'left,top');
  assert.equal(ids([NaN, 0, -10]), 'not-finite');
  assert.equal(ids([0, 0, 0]), 'w-zero');
  // pixel position: straight ahead is the middle; up is toward the top
  close(run([0, 0, -10]).pixel, [400, 400], 1e-9, 'centre');
  close(run([0, 5, -10]).pixel, [400, 200], 1e-9, 'above centre');
  assert.deepEqual(run([3, 4, -10]).relative, { ahead: 10, right: 3, up: 4 });
});

test('depth conventions: 0…1, reversed, and Vulkan with Y down', () => {
  const zo = makePerspective({ fovY: 1, aspect: 1, near: 1, far: 100, look: 1, depth: 'zo' });
  const t = trace({ projection: zo, points: [[0, 0, 1], [0, 0, 100], [0, 0, 0.5], [0, 0, 200]] });
  assert.equal(t.setup.depth, 'zo'); assert.equal(t.setup.look, 1);
  near(t.points[0].depth, 0, 1e-12); near(t.points[1].depth, 1, 1e-9);
  assert.equal(t.points[2].outside[0].id, 'near'); assert.equal(t.points[3].outside[0].id, 'far');
  assert.equal(t.inside, 'some');
  const rev = makePerspective({ fovY: 1, aspect: 1, near: 1, far: 100, look: 1, depth: 'zo-rev' });
  const tr = trace({ projection: rev, points: [[0, 0, 1], [0, 0, 100], [0, 0, 0.5], [0, 0, 200]] });
  assert.equal(tr.setup.reversed, true);
  near(tr.points[0].depth, 1, 1e-12, 'near plane is depth 1'); near(tr.points[1].depth, 0, 1e-9, 'far plane is depth 0');
  assert.equal(tr.points[2].outside[0].id, 'near', 'named by meaning, not by which side of the depth range');
  assert.equal(tr.points[3].outside[0].id, 'far');
  // Vulkan: +Y in NDC is the bottom of the image
  const gl = makePerspective({ fovY: Math.PI / 2, aspect: 1, near: 1, far: 100, depth: 'zo' });
  const up = trace({ projection: gl, points: [[0, 5, -10]], viewport: { width: 100, height: 100 }, ndcY: 'down' }).points[0];
  close(up.pixel, [50, 75], 1e-9, 'lands below centre: the picture is upside down unless the projection flips Y');
  assert.equal(trace({ projection: gl, points: [[0, 15, -10]], ndcY: 'down' }).points[0].outside[0].id, 'bottom');
});

test('an OpenGL projection used with a 0…1 API loses the front of the scene, and says so', () => {
  const gl = makePerspective({ fovY: 1, aspect: 1, near: 0.1, far: 100, depth: 'gl' });
  const t = trace({ projection: gl, points: [[0, 0, -0.15]], depth: 'zo' });
  assert.ok(t.notes.includes('depth-mismatch-gl-on-zo'));
  assert.equal(t.points[0].inside, false, 'between the near plane and about twice that, depth is negative: clipped');
  assert.equal(t.whatIf.some((w) => w.id === 'depth-gl'), true);
  assert.equal(trace({ projection: gl, points: [[0, 0, -0.15]] }).points[0].inside, true, 'fine with the depth range it was made for');
});

test('what-if finds the classic mistakes', () => {
  const cam = threeSetup(null);
  const view = fromColumnMajor(cam.matrixWorldInverse.elements), world = fromColumnMajor(cam.matrixWorld.elements), projection = fromColumnMajor(cam.projectionMatrix.elements);
  const vp = { width: 1280, height: 720 };
  const ok = trace({ view, projection, points: [[0, 0, 0]], viewport: vp });
  assert.equal(ok.visible, true);
  close(ok.points[0].pixel, [640, 360], 1e-6, 'the camera looks at the origin: dead centre');
  assert.deepEqual(ok.whatIf, []);
  const ids = (t) => t.whatIf.map((w) => w.id);

  // 1. the camera's world matrix passed as the view matrix
  const a = trace({ view: world, projection, points: [[0, 0, 0]], viewport: vp });
  assert.equal(a.visible, false);
  assert.ok(ids(a).includes('invert-view'), ids(a).join());
  close(a.whatIf.find((w) => w.id === 'invert-view').pixels[0], [640, 360], 1e-6);

  // 2. a transposed view matrix (row-major data handed to a column-major API)
  const b = trace({ view: m4transpose(view), projection, points: [[0, 0, 0]], viewport: vp });
  assert.equal(b.visible, false);
  assert.ok(ids(b).includes('transpose-view'), ids(b).join());

  // 3. a transposed projection
  const c = trace({ view, projection: m4transpose(projection), points: [[0, 0, 0]], viewport: vp });
  assert.equal(c.visible, false);
  assert.ok(ids(c).includes('transpose-projection'), ids(c).join());

  // 4. a left-handed (+Z) projection with a right-handed view matrix: everything is "behind"
  const lh = makePerspective({ fovY: 1, aspect: 16 / 9, near: 0.1, far: 100, look: 1, depth: 'zo' });
  const d = trace({ view, projection: lh, points: [[0, 0, 0]], viewport: vp });
  assert.equal(d.points[0].outside[0].id, 'behind');
  assert.ok(ids(d).includes('flip-look'), ids(d).join());

  // 5. a transposed combined matrix
  const combined = m4mul(projection, view);
  // (the origin itself would not do: a transposed matrix sends it to its own bottom row, which happens to be on screen)
  const e = trace({ combined: m4transpose(combined), points: [[1, 0.5, -1]], viewport: vp });
  assert.equal(e.visible, false);
  assert.ok(ids(e).includes('transpose-combined'), ids(e).join());
  assert.equal(trace({ combined, points: [[1, 0.5, -1]], viewport: vp }).visible, true);
  const f = trace({ combined, points: [[0, 0, 0]], viewport: vp });
  assert.equal(f.visible, true);
  near(f.points[0].relative.ahead, Math.hypot(2, 8), 1e-9, 'distance found from the combined matrix alone');
  assert.equal(f.points[0].steps[0].space, 'input');
});

test('a triangle: winding as seen, front or back, culled or not', () => {
  const projection = makePerspective({ fovY: 1, aspect: 1, near: 0.1, far: 100 });
  const tri = [[-1, -1, -5], [1, -1, -5], [0, 1, -5]]; // counter-clockwise seen from the camera
  const gl = trace({ projection, points: tri, frontFace: 'ccw', cull: 'back' });
  assert.deepEqual(gl.facing, { winding: 'ccw', front: true, culled: false, mirrored: false });
  assert.equal(gl.visible, true);
  // Direct3D's default: clockwise is the front, back faces are culled — the same triangle vanishes
  const d3d = trace({ projection, points: tri, frontFace: 'cw', cull: 'back' });
  assert.equal(d3d.facing.front, false); assert.equal(d3d.facing.culled, true); assert.equal(d3d.visible, false);
  // a mirrored model matrix reverses it
  const mirror = composeTRS([0, 0, 0], I3, [-1, 1, 1]);
  const m = trace({ model: mirror, projection, points: tri, frontFace: 'ccw', cull: 'back' });
  assert.equal(m.facing.winding, 'cw'); assert.equal(m.facing.culled, true); assert.equal(m.facing.mirrored, true);
  assert.ok(m.notes.includes('mirrored'));
  // Y down (Vulkan) reverses what is seen, with the same numbers
  assert.equal(trace({ projection, points: tri, ndcY: 'down' }).facing.winding, 'cw');
  // no front face given: the winding is reported, nothing is culled
  const none = trace({ projection, points: tri });
  assert.equal(none.facing.front, null); assert.equal(none.facing.culled, false);
  // edge-on
  assert.equal(trace({ projection, points: [[-1, 0, -5], [1, 0, -5], [0, 0, -5]] }).facing.winding, 'edge-on');
  // one corner behind the camera: still the right answer (the same triangle, tilted through the eye plane)
  const through = trace({ projection, points: [[-1, -1, -5], [1, -1, -5], [0, 1, 2]], frontFace: 'ccw', cull: 'back' });
  assert.equal(through.facing.winding, 'ccw');
  assert.equal(through.inside, 'some');
  // three.js agrees about which way round a triangle is (its normal faces the camera when counter-clockwise)
  const n = new THREE.Triangle(...tri.map((p) => new THREE.Vector3(...p))).getNormal(new THREE.Vector3());
  assert.ok(n.z > 0, 'normal toward the camera at +Z');
  // all three corners off the same side: surely not visible
  const off = trace({ projection, points: tri.map((p) => [p[0] + 50, p[1], p[2]]) });
  assert.deepEqual(off.sharedOutside, ['right']); assert.equal(off.visible, false);
});

test('orthographic: no "behind", and no projection at all is noted', () => {
  const projection = makeOrthographic({ left: -5, right: 5, bottom: -5, top: 5, near: 0, far: 10 });
  const t = trace({ projection, points: [[0, 0, -5], [0, 0, 5], [7, 0, -5]] });
  assert.equal(t.setup.perspective, false);
  assert.equal(t.points[0].inside, true);
  assert.equal(t.points[1].outside[0].id, 'near');
  assert.equal(t.points[2].outside[0].id, 'right');
  const none = trace({ model: composeTRS([1, 2, 3], I3, [1, 1, 1]), points: [[0, 0, 0]] });
  assert.ok(none.notes.includes('no-projection'));
  assert.equal(none.visible, false);
  close(none.points[0].steps[1].value, [1, 2, 3, 1], 0);
});

test('matchProduct tells the right order from the reversed one', () => {
  const model = composeTRS([1, 2, 3], mat3FromEuler([0.3, 0.5, 0.2]), [1, 1, 1]);
  const view = m4inverse(composeTRS([0, 2, 8], mat3FromEuler([-0.2, 0.1, 0]), [1, 1, 1]));
  const projection = makePerspective({ fovY: 1, aspect: 1.5, near: 0.1, far: 100 });
  const parts = { model, view, projection };
  const right = matchProduct(m4chain(projection, view, model), parts);
  assert.equal(right[0].verdict, 'pipeline');
  assert.deepEqual(right[0].order, ['projection', 'view', 'model']);
  const reversed = matchProduct(m4chain(model, view, projection), parts);
  assert.equal(reversed[0].verdict, 'reversed');
  const transposed = matchProduct(m4transpose(m4chain(projection, view, model)), parts);
  assert.equal(transposed[0].verdict, 'pipeline-transposed');
  const odd = matchProduct(m4chain(projection, m4transpose(view), model), parts);
  assert.equal(odd[0].verdict, 'other');
  assert.deepEqual(odd[0].transposed, ['view']);
  assert.deepEqual(matchProduct(m4chain(view, projection, model), parts)[0].order, ['view', 'projection', 'model']);
  assert.deepEqual(matchProduct(projection.map((x) => x + 1), parts), []);
  assert.equal(matchProduct(m4mul(projection, view), { view, projection })[0].verdict, 'pipeline');
  assert.throws(() => matchProduct(model, { model }));
});
