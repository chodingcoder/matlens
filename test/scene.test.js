// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, viewMapFor, sideView, niceStep, toViewer } from '../src/scene.js';
import { explain, trace, convert, engines, linalg } from '../src/index.js';
import { LANGUAGES } from '../src/i18n.js';
import { CASES, el, threeCamera } from './helpers/cases.js';

const TONES = new Set(['x', 'y', 'z', 'grid', 'muted', 'ghost', 'object', 'camera', 'frustum', 'good', 'bad', 'accent']);
const VP = el(threeCamera.projectionMatrix.clone().multiply(threeCamera.matrixWorldInverse));
const finite3 = (/** @type {any} */ v) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x));

/** Every point a scene mentions. @param {import('../src/scene.js').Scene} scene */
function pointsOf(scene) {
  return scene.items.flatMap((it) => (it.type === 'line' ? [it.a, it.b] : it.type === 'face' ? it.points : [it.at]));
}

test('every report gives a drawable picture or none: finite numbers, known tones, a caption that exists', () => {
  /** @type {Record<string, number>} */
  const kinds = {};
  for (const c of CASES) {
    const report = c.run();
    const scene = buildScene(report);
    if (!scene) { kinds.none = (kinds.none || 0) + 1; continue; }
    kinds[scene.caption.id] = (kinds[scene.caption.id] || 0) + 1;
    assert.ok(scene.items.length > 0, c.name);
    for (const p of pointsOf(scene)) assert.ok(finite3(p), `${c.name}: a point is ${JSON.stringify(p)}`);
    for (const it of scene.items) {
      assert.ok(TONES.has(it.tone), `${c.name}: tone ${it.tone}`);
      const label = it.type === 'point' ? it.label : it.type === 'label' ? it.text : null;
      if (label && typeof label === 'object') assert.ok(label.id in LANGUAGES.en.messages, `${c.name}: label ${label.id}`);
    }
    assert.ok(finite3(scene.center) && scene.radius > 0 && Number.isFinite(scene.radius), `${c.name}: centre and radius`);
    assert.ok(scene.caption.id in LANGUAGES.en.messages && scene.caption.id in LANGUAGES.ko.messages, `${c.name}: caption ${scene.caption.id}`);
    assert.match(String(scene.caption.p && scene.caption.p.step), /^[0-9.e+-]+$/, `${c.name}: the size of a floor square is stated`);
    assert.equal(scene.toView.length, 9);
    if (scene.home) assert.ok(Number.isFinite(scene.home.yaw) && Math.abs(scene.home.pitch) < Math.PI / 2, c.name);
    // everything that matters is within reach of the camera the viewer sets up (floor lines may run further)
    const far = Math.max(...scene.items.filter((it) => it.tone !== 'grid').flatMap((it) => (it.type === 'line' ? [it.a, it.b] : it.type === 'face' ? it.points : [it.at])).map((p) => linalg.len(linalg.sub(p, scene.center))));
    assert.ok(far <= scene.radius * 1.75 + 1e-9, `${c.name}: something is ${far} from the centre, radius ${scene.radius}`);
  }
  // each kind of picture is exercised by at least one input
  for (const id of ['scene.caption.transform', 'scene.caption.view', 'scene.caption.projection-cut', 'scene.caption.orthographic', 'scene.caption.camera-cut', 'scene.caption.rotation', 'scene.caption.point', 'scene.caption.trace', 'scene.caption.trace-no-camera']) assert.ok(kinds[id] > 0, `no input draws ${id}: ${JSON.stringify(kinds)}`);
  assert.ok(kinds.none > 0, 'some reports have nothing to draw');
});

test('each engine is drawn the way it shows itself: its up is up, its handedness kept', () => {
  for (const e of engines()) {
    const C = viewMapFor(e.id);
    // a signed permutation: every row and column has exactly one ±1
    for (let i = 0; i < 3; i++) {
      assert.deepEqual([C[i * 3], C[i * 3 + 1], C[i * 3 + 2]].map(Math.abs).sort(), [0, 0, 1], `${e.id} row ${i}`);
      assert.deepEqual([C[i], C[3 + i], C[6 + i]].map(Math.abs).sort(), [0, 0, 1], `${e.id} column ${i}`);
    }
    assert.equal(linalg.m3det(C), e.handedness === 'left' ? -1 : 1, `${e.id}: a left-handed engine is mirrored into the right-handed viewer, once`);
    const axis = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[e.up.replace('+', '').replace('-', '')];
    const up = toViewer(C, /** @type {any} */ (axis).map((/** @type {number} */ x) => (e.up.startsWith('-') ? -x : x)));
    assert.deepEqual(up.map((x) => Math.round(x)), [0, 1, 0], `${e.id}: up goes up`);
  }
  assert.deepEqual(viewMapFor(null), [1, 0, 0, 0, 1, 0, 0, 0, 1]);
  assert.deepEqual(viewMapFor('three'), [1, 0, 0, 0, 1, 0, 0, 0, 1]);
});

test('a picture with a camera starts from the side, the camera looking from left to right', () => {
  for (const f of /** @type {[number, number, number][]} */ ([[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0.6, -0.3, -0.74], [-0.2, 0.5, 0.84]])) {
    const { yaw, pitch } = sideView(f);
    const right = [Math.cos(yaw), 0, Math.sin(yaw)];
    const toEye = [-Math.sin(yaw), 0, Math.cos(yaw)];
    const h = Math.hypot(f[0], f[2]);
    assert.ok((f[0] * right[0] + f[2] * right[2]) / h > 0.3, `${f}: looks towards the right of the screen`);
    assert.ok(Math.abs((f[0] * toEye[0] + f[2] * toEye[2]) / h) < 0.95, `${f}: not seen end-on`);
    assert.ok(pitch > 0.2 && pitch < 0.6);
  }
  assert.ok(sideView([0, -1, 0]).pitch > 0.6, 'a camera looking straight down is seen from above');
  assert.ok(sideView([0, 1, 0]).pitch < 0, 'and one looking straight up from below');
  const scene = /** @type {import('../src/scene.js').Scene} */ (buildScene(explain(VP, { from: 'three' })));
  assert.ok(scene.home, 'a camera matrix sets the starting angle');
  assert.equal(buildScene(explain('1 0 0 0  0 1 0 0  0 0 1 0  5 2 -3 1', { from: 'three' }))?.home, null, 'a plain transform uses the usual one');
});

test('the floor grid uses round numbers', () => {
  assert.equal(niceStep(0.03), 0.05);
  assert.equal(niceStep(0.7), 1);
  assert.equal(niceStep(1), 1);
  assert.equal(niceStep(3.3), 5);
  assert.equal(niceStep(7), 10);
  assert.equal(niceStep(12000), 20000);
  assert.equal(niceStep(0), 1);
  assert.equal(niceStep(NaN), 1);
  for (const x of [1e-6, 0.004, 0.9, 42, 6.02e8]) {
    const s = niceStep(x);
    assert.ok(s >= x * (1 - 1e-12) && s < x * 2.6, `${x} → ${s}`);
    assert.ok([1, 2, 5].some((d) => Math.abs(s / 10 ** Math.floor(Math.log10(s)) - d) < 1e-9));
  }
});

test('what the pictures show', () => {
  // a camera matrix: the camera where it is, and the pyramid of what it sees
  const cam = /** @type {import('../src/scene.js').Scene} */ (buildScene(explain(VP, { from: 'three' })));
  const eye = cam.items.find((it) => it.type === 'point' && it.tone === 'camera');
  assert.ok(eye && eye.type === 'point');
  assert.deepEqual(eye.at.map((x) => Math.round(x * 1000) / 1000), [3, 2, 6]);
  assert.ok(cam.items.some((it) => it.type === 'face' && it.tone === 'frustum'));
  assert.equal(cam.caption.id, 'scene.caption.camera-cut', 'far is 1000 times near: the far end is drawn cut short');

  // a traced point: green on screen, red off it
  const on = /** @type {import('../src/scene.js').Scene} */ (buildScene(trace({ mvp: VP, point: '0 0.5 0', from: 'three' })));
  assert.ok(on.items.some((it) => it.type === 'point' && it.tone === 'good'));
  assert.ok(!on.items.some((it) => it.type === 'point' && it.tone === 'bad'));
  const off = /** @type {import('../src/scene.js').Scene} */ (buildScene(trace({ mvp: VP, point: '30 20 60', from: 'three' })));
  assert.ok(off.items.some((it) => it.type === 'point' && it.tone === 'bad'));

  // a triangle is drawn as a face with three numbered corners
  const tri = /** @type {import('../src/scene.js').Scene} */ (buildScene(trace({ mvp: VP, triangle: ['-1 0 0', '1 0 0', '0 1.5 0'], from: 'three' })));
  assert.ok(tri.items.some((it) => it.type === 'face' && it.points.length === 3));
  assert.deepEqual(tri.items.filter((it) => it.type === 'point' && typeof it.label === 'string').map((it) => /** @type {any} */ (it).label).sort(), ['1', '2', '3']);

  // a transform: the cube before (dashed) and after (solid)
  const moved = /** @type {import('../src/scene.js').Scene} */ (buildScene(explain('1 0 0 0  0 1 0 0  0 0 1 0  5 2 -3 1', { from: 'three' })));
  assert.equal(moved.items.filter((it) => it.type === 'line' && it.tone === 'ghost' && it.dash).length, 12);
  assert.equal(moved.items.filter((it) => it.type === 'line' && it.tone === 'object').length, 12);
  assert.ok(moved.radius > 4, 'the picture reaches the moved cube');

  // a converted point is drawn in the engine it was converted to
  const conv = /** @type {import('../src/scene.js').Scene} */ (buildScene(convert('1 2 3', { from: 'blender', to: 'unity' })));
  assert.equal(conv.space, 'unity');
  assert.equal(conv.caption.p?.space, 'Unity');

  // nothing to draw
  assert.equal(buildScene(explain('hello')), null);
  assert.equal(buildScene(explain('1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 nan')), null);
});
