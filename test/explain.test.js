// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CASES, threeCamera, el, rows, fromThree } from './helpers/cases.js';
import { explain } from '../src/explain.js';
import { explainTrace } from '../src/explain-trace.js';
import { explainConvert } from '../src/explain-convert.js';
import { verdict } from '../src/report.js';
import { renderText as toText } from '../src/render-text.js';
import { rng, close } from './helpers/util.js';
import { m4mul } from '../src/linalg.js';

for (const c of CASES) {
  test(`diagnosis: ${c.name}`, () => {
    const r = c.run();
    const ids = r.findings.map((f) => f.id);
    for (const id of c.has || []) assert.ok(ids.includes(id), `expected finding ${id}; got ${ids.join(', ') || 'none'}`);
    for (const id of c.not || []) assert.ok(!ids.includes(id), `finding ${id} should not be there; got ${ids.join(', ')}`);
    if (c.what) assert.equal(r.what.id, c.what);
    if (c.verdict) assert.equal(verdict(r), c.verdict, `findings: ${r.findings.map((f) => `${f.level}:${f.id}`).join(', ')}`);
    // problems come first
    const order = { error: 0, warn: 1, ok: 2, info: 3 };
    for (let i = 1; i < r.findings.length; i++) assert.ok(order[r.findings[i - 1].level] <= order[r.findings[i].level], 'findings are sorted by seriousness');
    // a report is plain data: nothing in it is lost on the way through JSON (NaN in a broken matrix aside)
    const plain = { what: r.what, notes: r.notes, blocks: r.blocks.map((b) => ({ ...b, grid: null })), findings: r.findings };
    assert.deepEqual(JSON.parse(JSON.stringify(plain)), JSON.parse(JSON.stringify(plain, (k, v) => (v === undefined ? null : v)).replace(/:null/g, ':null')));
    assert.ok(!JSON.stringify(plain).includes('undefined'));
  });
}

/** @param {import('../src/report.js').Report} r @param {string} block @param {string} label */
const value = (r, block, label) => {
  const b = r.blocks.find((x) => x.id === block);
  assert.ok(b, `block ${block} is there (have ${r.blocks.map((x) => x.id).join(', ')})`);
  const row = b.rows.find((x) => x.label.id === label);
  assert.ok(row, `row ${label} is there (have ${b.rows.map((x) => x.label.id).join(', ')})`);
  return typeof row.value === 'string' ? row.value : JSON.stringify(row.value);
};

test('a three.js camera is recovered from projection × view, in numbers and in words', () => {
  const r = explain(rows(m4mul(fromThree(threeCamera.projectionMatrix), fromThree(threeCamera.matrixWorldInverse))));
  const cam = r.data.camera;
  close(cam.position, [3, 2, 6], 1e-9);
  assert.equal(value(r, 'camera', 'label.camera-position'), '(3, 2, 6)');
  assert.equal(value(r, 'camera', 'label.fov-vertical'), '50°');
  assert.equal(value(r, 'camera', 'label.near'), '0.1');
  assert.equal(value(r, 'camera', 'label.far'), '100');
});

test('a view matrix gives back the camera three.js was given', () => {
  const r = explain(el(threeCamera.matrixWorldInverse), { as: 'view', from: 'three' });
  close(r.data.viewCamera.position, [3, 2, 6], 1e-9);
  const dir = new THREE.Vector3();
  threeCamera.getWorldDirection(dir);
  close(r.data.viewCamera.toward, dir.toArray(), 1e-9);
  assert.equal(r.blocks[1].id, 'view');
  assert.equal(r.blocks[1].alternative, false);
});

test('the same sixteen numbers, pasted row by row or column by column, give the same reading', () => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(4, -1, 2.5), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, -0.9, 0.2)), new THREE.Vector3(2, 2, 2));
  const a = explain(el(m)), b = explain(rows(fromThree(m)));
  assert.equal(a.data.layout.layout, 'transposed');
  assert.equal(b.data.layout.layout, 'as-written');
  close(a.data.matrix, b.data.matrix, 1e-12);
  close(a.data.affine.translation, [4, -1, 2.5], 1e-12);
  close(a.data.affine.scale, [2, 2, 2], 1e-9);
});

test('number arrays and typed arrays are accepted as they are', () => {
  const r = explain(threeCamera.projectionMatrix.elements);
  assert.equal(r.what.id, 'what.perspective');
  const f32 = explain(new Float32Array(threeCamera.projectionMatrix.elements));
  assert.equal(f32.what.id, 'what.perspective');
  assert.ok(Math.abs(f32.data.projection.depth.near - 0.1) < 1e-6);
  // a float that is not exactly 1 means a far plane, however far
  const far = explain(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1.0000002384185791, -1, 0, 0, -0.2, 0]));
  assert.ok(Number.isFinite(far.data.projection.depth.far));
  assert.equal(far.data.projection.depth.rough, true);
});

test('formats that name their engine set the engine', () => {
  const unity = explain('0.70711\t0.00000\t0.70711\t3.00000\n0.00000\t1.00000\t0.00000\t1.50000\n-0.70711\t0.00000\t0.70711\t-2.00000\n0.00000\t0.00000\t0.00000\t1.00000');
  assert.equal(unity.data.input.engine, 'unity');
  assert.match(value(unity, 'transform', 'label.rotation').replace(/\\/g, ''), /45°/);
  const unreal = explain('[1 0 0 0] [0 1 0 0] [0 0 1 0] [100 200 300 1]', { from: 'unreal' });
  close(unreal.data.affine.translation, [100, 200, 300], 1e-12);
  assert.ok(!unreal.findings.some((f) => f.id === 'layout.mismatch'));
});

test('options are checked', () => {
  assert.throws(() => explain('1 2 3', { from: 'cryengine' }), /Unknown engine/);
  assert.throws(() => explain('1 2 3', { api: 'glide' }), /Unknown graphics API/);
  assert.throws(() => explain('1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1', { layout: 'diagonal' }), /Unknown layout/);
  assert.throws(() => explainTrace({}), /at least one matrix/);
  assert.throws(() => explainTrace({ mvp: '1 2 3' }), /16 numbers/);
  assert.throws(() => explainTrace({ mvp: '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1', viewport: 'big' }), /1920x1080/);
  assert.throws(() => explainConvert('1 2 3', { from: 'unity', to: 'nowhere' }), /--to/);
  assert.throws(() => explainConvert('1 2', { from: 'unity', to: 'unreal' }), /convert understands/);
});

test('code is written for the engine that was named', () => {
  const r = explain('1 0 0 5 0 1 0 2 0 0 1 -3 0 0 0 1', { from: 'unity' });
  assert.ok(r.code.length > 0);
  assert.ok(r.code.every((c) => c.engine === 'unity'));
  assert.match(r.code.map((c) => c.text).join('\n'), /Vector3|Matrix4x4/);
  const all = explain('1 0 0 5 0 1 0 2 0 0 1 -3 0 0 0 1', { code: 'all' });
  assert.ok(new Set(all.code.map((c) => c.engine)).size >= 8);
});

test('what a trace says agrees with three.js for random scenes', () => {
  const r = rng(77);
  for (let i = 0; i < 60; i++) {
    const cam = new THREE.PerspectiveCamera(r.range(25, 90), r.range(0.6, 2.2), 0.1, 80);
    cam.position.set(r.range(-6, 6), r.range(-6, 6), r.range(-6, 6));
    cam.lookAt(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1));
    cam.updateMatrixWorld(true);
    const p = new THREE.Vector3(r.range(-8, 8), r.range(-8, 8), r.range(-8, 8));
    const inside = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).containsPoint(p);
    const report = explainTrace({ projection: el(cam.projectionMatrix), view: el(cam.matrixWorldInverse), point: p.toArray().join(' '), viewport: '1000x500', api: 'opengl' });
    assert.equal(report.what.id === 'what.trace.visible', inside, `scene ${i}`);
    if (inside) {
      const ndc = p.clone().project(cam);
      close(report.data.trace.points[0].pixel, [(ndc.x * 0.5 + 0.5) * 1000, (1 - (ndc.y * 0.5 + 0.5)) * 500], 1e-6);
    } else assert.ok(report.findings.some((f) => f.id.startsWith('trace.outside.')));
  }
});

test('converting to another engine and back returns the numbers', () => {
  const there = explainConvert('1.5 -2 3.25', { from: 'blender', to: 'unreal' });
  close(there.data.converted.position, [200, -150, 325], 1e-9);
  const back = explainConvert(there.data.converted.position.join(' '), { from: 'unreal', to: 'blender' });
  close(back.data.converted.position, [1.5, -2, 3.25], 1e-9);
});

test('the picture size is read from the usual ways of writing it', async () => {
  const { readViewport } = await import('../src/explain-common.js');
  for (const text of ['1920x1080', '1920X1080', '1920 × 1080', '1920*1080', '1920, 1080', '1920 1080', ' 1920x1080px ']) assert.deepEqual(readViewport(text), { width: 1920, height: 1080 }, text);
  assert.deepEqual(readViewport('812.5x375'), { width: 812.5, height: 375 });
  assert.deepEqual(readViewport({ width: 640, height: 480 }), { width: 640, height: 480 });
  for (const none of [undefined, null, '', { width: 0, height: 480 }]) assert.equal(readViewport(/** @type {any} */ (none)), null);
  for (const bad of ['big', '1920', '1920x', 'x1080', '0x1080', '1920x0', '19201080', '1920x1080x3', '-1920x1080', '1e3x1e3']) assert.throws(() => readViewport(bad), /should look like 1920x1080/, bad);
});

test('a language is chosen from any locale name, and an unknown one means English', async () => {
  const { translator } = await import('../src/i18n.js');
  for (const name of ['ko', 'KO', 'ko-KR', 'ko_KR.UTF-8']) assert.equal(translator(name).lang, 'ko', name);
  for (const name of ['en', 'en-US', 'fr', 'kok', '', undefined]) assert.equal(translator(name).lang, 'en', String(name));
  assert.equal(translator('ko').ui('no.such.key'), 'no.such.key', 'a missing word shows its name rather than nothing');
});

test("a Godot Basis is the rotation Godot means, not its opposite", () => {
  const r = explain('[X: (0, 0, -1), Y: (0, 1, 0), Z: (1, 0, 0)]');
  assert.equal(r.what.id, 'what.mat3.rotation');
  assert.deepEqual(r.notes.map((n) => n.id), ['note.layout.godot-basis']);
  assert.deepEqual(r.findings.map((f) => f.id), ['mat3.ok']);
  const text = toText(r, { color: false });
  assert.match(text, /90° about the axis \(0, 1, 0\)/);
  assert.doesNotMatch(text, /bottom row|translation in/);
  // written as code it is the same rotation, whichever constructor was used
  for (const code of ['Basis(Vector3(0, 0, -1), Vector3(0, 1, 0), Vector3(1, 0, 0))', 'Basis(0, 0, 1, 0, 1, 0, -1, 0, 0)']) assert.match(toText(explain(code), { color: false }), /90° about the axis \(0, 1, 0\)/, code);
  assert.match(toText(explain('Basis(0, 0, 1, 0, 1, 0, -1, 0, 0)'), { color: false }), /Read row by row — /);
  assert.match(toText(explain('mat3(0, 0, -1, 0, 1, 0, 1, 0, 0)'), { color: false }), /Read column by column — /);
  // the same nine numbers without Godot's labels are read row by row, and the page says that is a guess
  const bare = explain('0 0 -1  0 1 0  1 0 0');
  assert.deepEqual(bare.notes.map((n) => n.id), ['note.layout.assumed-3x3']);
});

test("a Godot Projection is read by its labelled columns", () => {
  const r = explain('[X: (1.206285, 0, 0, 0), Y: (0, 2.144507, 0, 0), Z: (0, 0, -1.002002, -1), W: (0, 0, -0.2002002, 0)]');
  assert.equal(r.what.id, 'what.perspective');
  assert.equal(r.notes[0].id, 'note.layout.godot-projection');
  assert.ok(Math.abs(r.data.projection.fovY - 50 * Math.PI / 180) < 1e-4);
  assert.ok(!r.findings.some((f) => f.id === 'layout.mismatch'));
  // a Transform3D says the same about its four columns
  assert.equal(explain('[X: (1, 0, 0), Y: (0, 0, -1), Z: (0, 1, 0), O: (5, 6, 7)]').notes[0].id, 'note.layout.godot-transform3d');
});

test('the same three angles are a different rotation in Blender and in three.js', () => {
  // Blender's XYZ turns about X first (R = Rz·Ry·Rx); three.js's XYZ is R = Rx·Ry·Rz
  const blender = explain("<Euler (x=0.5236, y=0.0000, z=0.7854), order='XYZ'>");
  const three = explain("Euler {isEuler: true, _x: 0.5236, _y: 0, _z: 0.7854, _order: 'XYZ'}");
  const bm = /** @type {number[]} */ (blender.data.rotation), tm = /** @type {number[]} */ (three.data.rotation);
  const e = new THREE.Euler(0.5236, 0, 0.7854, 'XYZ');
  const threeSays = new THREE.Matrix4().makeRotationFromEuler(e).transpose().elements;       // row order
  const blenderSays = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.5236, 0, 0.7854, 'ZYX')).transpose().elements;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    assert.ok(Math.abs(tm[r * 3 + c] - threeSays[r * 4 + c]) < 1e-9, 'three');
    assert.ok(Math.abs(bm[r * 3 + c] - blenderSays[r * 4 + c]) < 1e-9, 'blender');
  }
  assert.ok(Math.abs(bm[2] - tm[2]) > 0.3, 'and the two are not the same matrix');
  // Blender's two ways of showing it agree
  const repr = explain("Euler((0.5236, 0.0, 0.7854), 'XYZ')");
  assert.deepEqual(repr.data.rotation, blender.data.rotation);
  assert.equal(bm.length, 9);
});

test('a named rotation order is used where the engine has one, and refused out loud where it does not', () => {
  // Roblox: CFrame.fromOrientation is the order YXZ, documented as Y · X · Z
  const text = (/** @type {import('../src/report.js').Report} */ r) => toText(r, { color: false });
  const angles = new THREE.Euler(0.3, 0.4, 0.5, 'YXZ');
  const want = new THREE.Matrix4().makeRotationFromEuler(angles).transpose().elements;
  const roblox = explain('0.3 0.4 0.5', { from: 'roblox', as: 'euler', eulerOrder: 'YXZ' });
  const got = /** @type {number[]} */ (roblox.data.rotation);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) assert.ok(Math.abs(got[r * 3 + c] - want[r * 4 + c]) < 1e-9);
  assert.match(text(roblox), /Roblox applies them in its order YXZ\./);
  assert.ok(!roblox.notes.some((n) => n.id === 'note.euler.order-fixed'));

  // Unity has one order. Asking for another changes nothing, and the answer says so.
  const plain = explain('30 45 10', { from: 'unity', as: 'euler' });
  const asked = explain('30 45 10', { from: 'unity', as: 'euler', eulerOrder: 'XYZ' });
  assert.deepEqual(asked.data.rotation, plain.data.rotation);
  assert.match(text(asked), /Unity has only that one order, so the order you gave \(XYZ\) was not used\./);
  assert.ok(!plain.notes.some((n) => n.id === 'note.euler.order-fixed'));
  // naming the order Unity already uses is not worth a remark
  assert.ok(!explain('30 45 10', { from: 'unity', as: 'euler', eulerOrder: 'zxy' }).notes.some((n) => n.id === 'note.euler.order-fixed'));
  // Unreal's order has no three-letter name at all
  assert.match(text(explain('30 45 10', { from: 'unreal', as: 'euler', eulerOrder: 'ZYX' })), /Unreal Engine has only that one order/);
  assert.match(toText(asked, { color: false, lang: 'ko' }), /지정하신 순서\(XYZ\)는 쓰지 않았습니다/);
  // and the converter says the same
  const conv = explainConvert('30 45 10', { from: 'unity', to: 'blender', as: 'euler', eulerOrder: 'XYZ' });
  assert.ok(conv.notes.some((n) => n.id === 'note.euler.order-fixed'));
});

test('a fix shows the number that was found, not an example', () => {
  // glm::perspective(45.0f, …): 45 was meant as degrees and taken as radians
  const fov = 45 - 14 * Math.PI, f = 1 / Math.tan(fov / 2), n = 0.1, far = 100;
  const bad = [f / (16 / 9), 0, 0, 0, 0, f, 0, 0, 0, 0, (far + n) / (n - far), -1, 0, 0, 2 * far * n / (n - far), 0];
  const report = explain(bad, { from: 'opengl' });
  const hit = report.findings.find((x) => x.id === 'proj.fov-degrees');
  assert.ok(hit, report.findings.map((x) => x.id).join(', '));
  assert.equal(hit.p.deg, '45');
  assert.deepEqual(hit.code.map((c) => c.text), ['glm::perspective(glm::radians(45.0f), aspect, zNear, zFar);']);
  // three angles typed in degrees for an engine that takes radians
  const euler = explain('30 45 0', { from: 'three', as: 'euler' });
  const warn = euler.findings.find((x) => x.id === 'euler.degrees-in-radians');
  assert.ok(warn);
  assert.match(warn.code[0].text, /^THREE\.MathUtils\.degToRad\(30\)/);
  assert.match(explain('0 22.5 0', { from: 'godot', as: 'euler' }).findings[0].code[0].text, /^deg_to_rad\(22\.5\)/);
});

test('a combined matrix is read the same way round as the matrices given with it', () => {
  const P = threeCamera.projectionMatrix, V = threeCamera.matrixWorldInverse;
  const text = (/** @type {THREE.Matrix4} */ m) => Array.from(m.elements).join(' ');   // as three.js stores them: columns first
  const rowsOf = (/** @type {THREE.Matrix4} */ m) => Array.from(m.clone().transpose().elements).join(' ');
  const ids = (/** @type {import('../src/report.js').Report} */ r) => r.findings.map((f) => f.id);
  const base = { projection: text(P), view: text(V), point: '0 0 0' };

  // the right product
  const good = explainTrace({ ...base, mvp: text(P.clone().multiply(V)) });
  assert.ok(ids(good).includes('trace.product.ok'), ids(good).join(', '));

  // multiplied the wrong way round: on its own this matrix looks like nothing in particular,
  // so only its neighbours can say how it is laid out
  const reversed = explainTrace({ ...base, mvp: text(V.clone().multiply(P)) });
  assert.ok(ids(reversed).includes('trace.product.reversed'), ids(reversed).join(', '));
  assert.match(toText(reversed, { color: false, width: 400 }), /combined matrix: read .* \(the same way as the other matrices\)/);
  assert.match(toText(reversed, { color: false }), /multiplied in the reverse order/);
  assert.match(toText(reversed, { color: false, lang: 'ko', width: 400 }), /다른 행렬과 같은 방식으로/);

  // the right product, but written rows first while its parts are columns first
  const flipped = explainTrace({ ...base, mvp: rowsOf(P.clone().multiply(V)) });
  assert.ok(ids(flipped).includes('trace.product.transposed') || ids(flipped).includes('trace.product.ok'), ids(flipped).join(', '));

  // the same three, all written rows first, agree with each other just as well
  const rows = explainTrace({ projection: rowsOf(P), view: rowsOf(V), point: '0 0 0', mvp: rowsOf(V.clone().multiply(P)) });
  assert.ok(ids(rows).includes('trace.product.reversed'), ids(rows).join(', '));

  // saying the layout outright still wins
  const told = explainTrace({ ...base, mvp: text(V.clone().multiply(P)), layout: 'column' });
  assert.ok(ids(told).includes('trace.product.reversed'), ids(told).join(', '));
});
