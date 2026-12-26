// @ts-check
// docs/CONVENTIONS.md makes claims about the program. These tests hold it to them.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { explain, parseText } from '../src/index.js';
import { engineTable, apiTable, section } from '../scripts/conventions-tables.mjs';

const doc = readFileSync(new URL('../docs/CONVENTIONS.md', import.meta.url), 'utf8');
const read = (/** @type {string} */ p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('the two tables are the ones the program runs on', () => {
  assert.equal(section(doc, 'engines'), engineTable(), 'run: node scripts/conventions-tables.mjs --write');
  assert.equal(section(doc, 'apis'), apiTable(), 'run: node scripts/conventions-tables.mjs --write');
});

test('every example of printed text is recognised as the format it is filed under', () => {
  const blocks = [...doc.matchAll(/```text ([a-z0-9-]+)\n([\s\S]*?)\n```/g)];
  assert.ok(blocks.length >= 26, `only ${blocks.length} examples`);
  const seen = new Set();
  for (const [, format, text] of blocks) {
    assert.ok(!seen.has(format), `${format} is shown twice`);
    seen.add(format);
    const parsed = parseText(text);
    assert.equal(parsed.format, format, text);
    assert.deepEqual(parsed.problems, [], format);
    // and each one gets a real answer, not an error card
    const report = explain(text);
    assert.notEqual(report.kind, 'unknown', format);
    assert.ok(!report.findings.some((f) => f.level === 'error'), `${format}: ${report.findings.map((f) => f.id).join(', ')}`);
  }
  // the examples that carry a position all carry the same one, so a wrong layout would show
  for (const format of ['unity-matrix', 'unity-fields', 'blender-matrix', 'three-elements', 'gltf-matrix', 'godot-transform3d', 'glm-to-string', 'glsl-mat4', 'directx-fields', 'hlsl-float4x4', 'numpy', 'css-matrix3d']) {
    const text = /** @type {RegExpMatchArray} */ (blocks.find((b) => b[1] === format))[2];
    const m = /** @type {number[]} */ (explain(text).data.matrix);
    assert.deepEqual([m[3], m[7], m[11]], [5, 2, -3], format);
  }
  const unreal = /** @type {number[]} */ (explain(/** @type {RegExpMatchArray} */ (blocks.find((b) => b[1] === 'unreal-matrix'))[2]).data.matrix);
  assert.deepEqual([unreal[3], unreal[7], unreal[11]], [500, 200, -300]);
});

// ── the table of angle formulas ────────────────────────────────────────────────────────────────
const rot = {
  x: (/** @type {number} */ a) => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)],
  y: (/** @type {number} */ a) => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)],
  z: (/** @type {number} */ a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1],
};
const mul = (/** @type {number[]} */ a, /** @type {number[]} */ b) => {
  const out = new Array(9).fill(0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) out[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
  return out;
};

test('the angle formulas in the document are what the program computes', () => {
  const start = doc.indexOf('| Engine | You have |');
  assert.ok(start > 0);
  const rows = doc.slice(start).split('\n\n')[0].split('\n').slice(2).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  assert.equal(rows.length, 7);
  /** @type {Record<string, { from: string, names: string[], eulerOrder?: string }>} */
  const how = {
    'Unity': { from: 'unity', names: ['x', 'y', 'z'] },
    'Unreal Engine': { from: 'unreal', names: ['Pitch', 'Yaw', 'Roll'] },
    'Blender': { from: 'blender', names: ['x', 'y', 'z'] },
    'three.js': { from: 'three', names: ['x', 'y', 'z'] },
    'Godot': { from: 'godot', names: ['x', 'y', 'z'] },
    'Roblox Angles': { from: 'roblox', names: ['rx', 'ry', 'rz'] },
    'Roblox fromOrientation': { from: 'roblox', names: ['rx', 'ry', 'rz'], eulerOrder: 'YXZ' },
  };
  const given = [25, -40, 70];   // three different angles, so no two orders can agree by accident
  for (const [engine, have, formula, unit] of rows) {
    const key = engine === 'Roblox' ? (have.includes('fromOrientation') ? 'Roblox fromOrientation' : 'Roblox Angles') : engine;
    const h = how[key];
    assert.ok(h, key);
    const toRad = unit === 'degrees' ? Math.PI / 180 : 1;
    const numbers = unit === 'degrees' ? given : given.map((d) => d * Math.PI / 180);
    const value = Object.fromEntries(h.names.map((n, i) => [n, numbers[i] * toRad]));
    const terms = [...formula.matchAll(/R([xyz])\((−?)([A-Za-z]+)\)/g)];
    assert.equal(terms.length, 3, formula);
    let expected = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    for (const [, ax, minus, name] of terms) {
      assert.ok(name in value, `${key}: ${name}`);
      expected = mul(expected, rot[/** @type {'x' | 'y' | 'z'} */ (ax)]((minus ? -1 : 1) * value[name]));
    }
    const report = explain(numbers.join(' '), { from: h.from, as: 'euler', ...(h.eulerOrder ? { eulerOrder: h.eulerOrder } : {}) });
    const got = /** @type {number[]} */ (report.data.rotation);
    assert.equal(got.length, 9, key);
    for (let i = 0; i < 9; i++) assert.ok(Math.abs(got[i] - expected[i]) < 1e-9, `${key}: entry ${i} is ${got[i]}, the formula gives ${expected[i]}`);
  }
});

test('the versions the document names are the ones installed and used', () => {
  const pkg = JSON.parse(read('../package.json'));
  const installed = (/** @type {string} */ name) => JSON.parse(read(`../node_modules/${name}/package.json`)).version;
  const three = /Version (\d+\.\d+\.\d+) is a development dependency/.exec(doc);
  assert.ok(three);
  assert.equal(three[1], installed('three'));
  assert.ok(pkg.devDependencies.three.includes(three[1]));
  const gl = /gl-matrix (\d+\.\d+\.\d+) is a development dependency/.exec(doc);
  assert.ok(gl);
  assert.equal(gl[1], installed('gl-matrix'));
  const fixture = JSON.parse(read('./fixtures/scipy-rotations.json'));
  const sci = /wrote (\d+) rotations with SciPy (\d+\.\d+\.\d+) and NumPy (\d+\.\d+\.\d+)/.exec(doc);
  assert.ok(sci);
  assert.equal(Number(sci[1]), fixture.cases.length);
  assert.equal(sci[2], fixture.made_with.scipy);
  assert.equal(sci[3], fixture.made_with.numpy);
});

test('the document is honest about what was run', () => {
  // only these are imported by any test; if that changes, the "Run / Read" labels must change too
  const tests = ['affine', 'cli', 'convert', 'explain', 'parse', 'projection', 'rotation', 'scene', 'trace', 'web', 'mcp', 'serve', 'i18n', 'render-text'].map((n) => read(`./${n}.test.js`)).join('\n');
  const imported = new Set([...tests.matchAll(/from '([^'.][^']*)'/g)].map((m) => m[1]).filter((n) => !n.startsWith('node:')));
  assert.deepEqual([...imported].sort(), ['gl-matrix', 'three']);
  for (const engine of ['Unity', 'Unreal Engine', 'Blender', 'glTF', 'Godot', 'DirectX', 'Roblox']) assert.match(doc, new RegExp(`### ${engine} — read, not run`), engine);
  assert.match(doc, /### three\.js — run\n/);
  assert.match(doc, /### SciPy — run\n/);
});
