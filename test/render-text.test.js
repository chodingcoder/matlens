// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import { columns, wrap, gridLines, renderText } from '../src/render-text.js';
import { explain, trace, toText } from '../src/index.js';
import { CASES } from './helpers/cases.js';

// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;]*m/g;
const MODEL = '1 0 0 0  0 1 0 0  0 0 1 0  5 2 -3 1';

test('Korean characters count as two columns, colour codes as none', () => {
  assert.equal(columns('abc'), 3);
  assert.equal(columns('한글'), 4);
  assert.equal(columns('행렬 A'), 6);
  assert.equal(columns('\x1b[1m굵게\x1b[0m'), 4);
  assert.equal(columns('−1 … 1 × ∵'), 10);
  assert.equal(columns(''), 0);
  assert.equal(columns('日本語（全角）'), 14);
});

test('wrap breaks at spaces and never makes a line too wide', () => {
  assert.deepEqual(wrap('one two three four', 9), ['one two', 'three', 'four']);
  assert.deepEqual(wrap('가나다 라마바 사아자', 13), ['가나다 라마바', '사아자']);
  assert.deepEqual(wrap('first\nsecond line', 40), ['first', 'second line']);
  // a word longer than the line is left whole rather than cut in the middle of a number
  assert.deepEqual(wrap('a 0.123456789012345 b', 8), ['a', '0.123456789012345', 'b']);
  for (const width of [20, 37, 60]) {
    for (const line of wrap('The axes are at right angles, their lengths are what the scale says, and the bottom row is (0, 0, 0, 1).', width)) assert.ok(columns(line) <= width);
  }
});

test('a matrix is printed with its columns lined up', () => {
  const lines = gridLines({ size: 4, values: [1, 0, 0, 5, 0, 1, 0, 2, 0, 0, 1, -3.25, 0, 0, 0, 1] });
  assert.deepEqual(lines, ['[ 1  0  0      5 ]', '[ 0  1  0      2 ]', '[ 0  0  1  −3.25 ]', '[ 0  0  0      1 ]']);
  assert.equal(new Set(lines.map(columns)).size, 1);
  const odd = gridLines({ size: 3, values: [NaN, Infinity, -Infinity, 1e-20, 1, 2, 3, 4, 5] });
  assert.match(odd[0], /NaN\s+∞\s+−∞/);
  assert.match(odd[1], /^\[\s+0 /, 'rounding dust is written as 0');
});

test('plain text by default; colour, working and code only when asked', () => {
  const report = explain(MODEL, { from: 'three' });
  const plain = renderText(report);
  assert.doesNotMatch(plain, ANSI);
  assert.ok(plain.endsWith('\n') && !plain.endsWith('\n\n'));
  assert.doesNotMatch(plain, /∵/);
  assert.match(plain, /matlens … --math/, 'says how to see the working');
  const coloured = renderText(report, { color: true });
  assert.match(coloured, ANSI);
  assert.equal(coloured.replace(ANSI, ''), plain, 'colour changes nothing else');
  const math = renderText(report, { math: true });
  assert.match(math, /∵/);
  assert.doesNotMatch(math, /--math/);
  const code = renderText(report, { code: true });
  assert.match(code, /As code\n {2}three\.js\n/);
  assert.match(code, /obj\.position\.set\(5, 2, -3\)/);
  assert.match(renderText(report, { command: 'npx matlens' }), /npx matlens … --math/);
});

test('the fix for a problem is always shown, with the name of the engine', () => {
  const report = explain('1 0 0 5  0 1 0 2  0 0 1 -3  0 0 0 1', { from: 'three' });
  const text = renderText(report);
  assert.match(text, /✖ Problem/);
  assert.match(text, /Fix · three\.js/);
  const ascii = renderText(report, { ascii: true });
  assert.doesNotMatch(ascii, /[✖✔⚠]/);
  assert.match(ascii, /x Problem|\[x\] Problem|! Problem|X Problem/i);
});

test('code for several engines comes with the note that axes are not converted', () => {
  const several = renderText(explain(MODEL, { from: 'three', code: 'all' }), { code: true });
  assert.match(several.replace(/\s+/g, ' '), /Nothing is converted between coordinate systems/);
  for (const name of ['three.js', 'Unity (C#)', 'Unreal (C++)', 'Blender (Python)', 'Godot (GDScript)', 'OpenGL / GLM (C++)', 'DirectXMath (C++)', 'Roblox (Luau)', 'glTF (JSON)', 'NumPy (Python)']) {
    assert.equal(several.split(`\n  ${name}\n`).length, 2, `${name} is listed once`);
  }
  assert.doesNotMatch(renderText(explain(MODEL, { from: 'three' }), { code: true }), /Nothing is converted/);
});

test('code can be asked for by one name, by several, or for all', () => {
  const engines = (/** @type {any} */ code) => [...new Set(explain(MODEL, { from: 'three', code }).code.map((c) => c.engine))];
  assert.deepEqual(engines(undefined), ['three']);
  assert.deepEqual(engines('unity'), ['unity']);
  assert.deepEqual(engines('Unity, unreal'), ['unity', 'unreal']);
  assert.deepEqual(engines(['godot', 'godot', 'numpy']), ['godot', 'numpy']);
  assert.equal(engines('all').length, 10);
  assert.equal(engines(['all']).length, 10);
  assert.deepEqual(engines('threejs'), ['three'], 'the names --from understands work here too');
  assert.deepEqual([...new Set(explain(MODEL).code.map((c) => c.engine))], ['three', 'unity', 'opengl'], 'no engine named: three common ones');
  assert.throws(() => explain(MODEL, { code: 'fortran' }), /Unknown engine "fortran" to write code for/);
});

test('every report prints in both languages at any width without leaving a blank', () => {
  for (const c of CASES) {
    const report = c.run();
    for (const lang of ['en', 'ko']) {
      for (const width of [40, 100]) {
        const text = toText(report, { lang, width, math: true, code: true });
        assert.doesNotMatch(text, /\{\w+(?::[^}]+)?\}(?![^\n]*[;,)\]])|undefined|\[object Object\]/, `${c.name} (${lang})`);
        assert.doesNotMatch(text, /[ \t]+\n/, `${c.name} (${lang}): a line ends in spaces`);
        assert.doesNotMatch(text, /\n{3,}/, `${c.name} (${lang}): more than one empty line in a row`);
      }
    }
  }
});

test('narrow output keeps prose within the width (numbers and code may run over)', () => {
  const report = trace({ mvp: MODEL, point: '0 0 0', viewport: '1920x1080' });
  for (const lang of ['en', 'ko']) {
    const lines = toText(report, { lang, width: 60 }).split('\n');
    const prose = lines.filter((l) => /^ {4,}\S/.test(l) && !/[=(){}\[\]]/.test(l));
    assert.ok(prose.length > 0);
    for (const l of prose) assert.ok(columns(l) <= 60, `${columns(l)} columns: ${l}`);
  }
});
