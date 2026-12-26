// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, main } from '../src/cli.js';
import { VERSION } from '../src/index.js';
import { el, threeCamera } from './helpers/cases.js';

const BIN = fileURLToPath(new URL('../bin/matlens.js', import.meta.url));
const MODEL = '1 0 0 0  0 1 0 0  0 0 1 0  5 2 -3 1';
const VP = el(threeCamera.projectionMatrix.clone().multiply(threeCamera.matrixWorldInverse));
// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[/;

/**
 * Run the command with nothing real behind it: no terminal, no clipboard, no files, English.
 * @param {string[]} argv @param {Partial<import('../src/cli.js').IO>} [io]
 */
async function run(argv, io = {}) {
  let out = '', err = '';
  const code = await main(argv, { out: (s) => { out += s; }, err: (s) => { err += s; }, stdin: () => null, env: { MATLENS_LANG: 'en' }, tty: false, columns: 100, readFile: () => { throw new Error('no such file'); }, clipboard: () => null, ...io });
  return { code, out, err };
}

test('numbers that start with a minus sign are numbers, not options', () => {
  assert.deepEqual(parseArgs(['-1', '0', '-.5']).words, ['-1', '0', '-.5']);
  assert.deepEqual(parseArgs(['-1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1']).words.length, 1);
  assert.deepEqual(parseArgs(['convert', '-1', '2', '3', '--from', 'unity', '--to', 'unreal']).words, ['-1', '2', '3']);
  assert.throws(() => parseArgs(['-x']), /Unknown option -x/);
  assert.throws(() => parseArgs(['--nope']), /Unknown option --nope/);
  assert.throws(() => parseArgs(['-quiet']), /Unknown option/);
});

test('commands, options and flags are told apart', () => {
  const a = parseArgs(['trace', '--mvp', MODEL, '--point=0 1 0', '--viewport', '1920x1080', '--json', '-m']);
  assert.equal(a.command, 'trace');
  assert.deepEqual(a.opts, { mvp: MODEL, point: '0 1 0', viewport: '1920x1080' });
  assert.deepEqual([...a.flags].sort(), ['json', 'math']);
  // a command word is only a command in first place
  assert.equal(parseArgs([MODEL, 'trace']).command, 'explain');
  assert.equal(parseArgs(['TRACE']).command, 'trace');
  assert.equal(parseArgs([]).command, 'explain');
  // everything after "--" is text
  assert.deepEqual(parseArgs(['--', '--from', 'x']).words, ['--from', 'x']);
  assert.throws(() => parseArgs(['--from']), /--from needs a value/);
  assert.equal(parseArgs(['--FROM', 'unity']).opts.from, 'unity');
});

test('--triangle takes three corners, --code an optional engine', () => {
  assert.deepEqual(parseArgs(['trace', '--triangle', '0 0 0', '1 0 0', '0 1 0']).triangle, ['0 0 0', '1 0 0', '0 1 0']);
  assert.deepEqual(parseArgs(['trace', '--triangle=0 0 0; 1 0 0; 0 1 0']).triangle, ['0 0 0', '1 0 0', '0 1 0']);
  assert.throws(() => parseArgs(['trace', '--triangle', '0 0 0', '1 0 0']), /three corners/);
  assert.throws(() => parseArgs(['trace', '--triangle', '0 0 0', '1 0 0', '--json']), /three corners/);
  assert.equal(parseArgs([MODEL]).code, null);
  assert.equal(parseArgs([MODEL, '--code']).code, '');
  assert.equal(parseArgs(['--code', 'unity', MODEL]).code, 'unity');
  assert.equal(parseArgs(['--code', 'ALL', MODEL]).code, 'all');
  assert.equal(parseArgs(['--code=unreal', MODEL]).code, 'unreal');
  // several engines with commas, and the other names an engine goes by
  assert.equal(parseArgs(['--code', 'unity,unreal', MODEL]).code, 'unity,unreal');
  assert.equal(parseArgs(['--code', 'UE5', MODEL]).code, 'ue5');
  assert.deepEqual(parseArgs(['--code', 'unity,unreal', MODEL]).words, [MODEL]);
  // a word that is not an engine stays with the numbers
  assert.equal(parseArgs(['--code', 'unity,nope', MODEL]).code, '');
  // the numbers right after --code are the numbers, not an engine
  const a = parseArgs(['--code', MODEL]);
  assert.equal(a.code, '');
  assert.deepEqual(a.words, [MODEL]);
});

test('explains a matrix in plain words', async () => {
  const r = await run([MODEL, '--from', 'three']);
  assert.equal(r.code, 0);
  assert.equal(r.err, '');
  assert.match(r.out, /A transform that only moves things/);
  assert.match(r.out, /position\s+\(5, 2, -3\)/);
  assert.match(r.out, /Nothing wrong was found/);
  assert.doesNotMatch(r.out, ANSI);
  assert.ok(r.out.split('\n').every((line) => line.length <= 100), 'wraps to the width of the terminal');
});

test('the same in Korean, chosen by option or by the system locale', async () => {
  const byOption = await run([MODEL, '--from', 'three', '--lang', 'ko']);
  assert.match(byOption.out, /위치\s+\(5, 2, -3\)/);
  const byLocale = await run([MODEL, '--from', 'three'], { env: { LANG: 'ko_KR.UTF-8' } });
  assert.equal(byLocale.out, byOption.out);
  const overridden = await run([MODEL, '--from', 'three'], { env: { LANG: 'ko_KR.UTF-8', MATLENS_LANG: 'en' } });
  assert.match(overridden.out, /position/);
  const bad = await run([MODEL, '--lang', 'fr']);
  assert.equal(bad.code, 2);
  assert.match(bad.err, /--lang is en or ko/);
});

test('--json gives the whole report as data', async () => {
  const r = await run(['0 0.7071 0 0.7071', '--from', 'unity', '--json']);
  assert.equal(r.code, 0);
  const j = JSON.parse(r.out);
  assert.equal(j.kind, 'rotation');
  assert.equal(j.verdict, 'ok');
  assert.ok(Array.isArray(j.blocks) && Array.isArray(j.findings));
  assert.match(j.what, /quaternion/i);
});

test('numbers can be piped in, read from a file, or taken from the clipboard', async () => {
  const piped = await run([], { stdin: () => '0 0.7071 0 0.7071\n' });
  assert.equal(piped.code, 0);
  assert.match(piped.out, /quaternion/i);
  const dash = await run(['-', '--from', 'three'], { stdin: () => MODEL });
  assert.match(dash.out, /position\s+\(5, 2, -3\)/);
  /** @type {string[]} */
  const asked = [];
  const file = await run(['@m.txt', '--from', 'three'], { readFile: (p) => { asked.push(p); return MODEL; } });
  assert.deepEqual(asked, ['m.txt']);
  assert.match(file.out, /position\s+\(5, 2, -3\)/);
  const missing = await run(['@nope.txt']);
  assert.equal(missing.code, 2);
  assert.match(missing.err, /Cannot read the file nope\.txt/);
  const pasted = await run(['--paste', '--from', 'three'], { clipboard: () => MODEL });
  assert.match(pasted.out, /position\s+\(5, 2, -3\)/);
  const noClip = await run(['--paste']);
  assert.equal(noClip.code, 2);
  assert.match(noClip.err, /clipboard/);
});

test('with nothing to read it shows the help', async () => {
  const bare = await run([]);
  assert.equal(bare.code, 0);
  assert.match(bare.out, /matlens trace/);
  const convert = await run(['convert']);
  assert.equal(convert.code, 2);
  assert.match(convert.out, /matlens convert/);
  const help = await run(['--help']);
  assert.equal(help.code, 0);
  assert.equal(help.out, bare.out);
  assert.match((await run(['help', '--lang', 'ko'])).out, /왜 안 보일까/);
  assert.equal((await run(['--version'])).out, `${VERSION}\n`);
  assert.equal((await run(['-v'])).out, `${VERSION}\n`);
});

test('--check turns a problem into exit status 1', async () => {
  // a matrix written out row by row, said to come from three.js, which stores columns
  const rowMajor = '1 0 0 5  0 1 0 2  0 0 1 -3  0 0 0 1';
  const bad = await run([rowMajor, '--from', 'three', '--check']);
  assert.equal(bad.code, 1);
  assert.match(bad.out, /✖/);
  assert.equal((await run([rowMajor, '--from', 'three'])).code, 0, 'without --check a report is a success');
  assert.equal((await run([MODEL, '--from', 'three', '--check'])).code, 0);
});

test('colour and glyphs follow the terminal and the flags', async () => {
  assert.doesNotMatch((await run([MODEL])).out, ANSI);
  assert.match((await run([MODEL], { tty: true, env: { MATLENS_LANG: 'en', TERM: 'xterm' } })).out, ANSI);
  assert.doesNotMatch((await run([MODEL], { tty: true, env: { MATLENS_LANG: 'en', TERM: 'xterm', NO_COLOR: '1' } })).out, ANSI);
  assert.doesNotMatch((await run([MODEL, '--no-color'], { tty: true, env: { MATLENS_LANG: 'en', TERM: 'xterm' } })).out, ANSI);
  assert.match((await run([MODEL, '--color'])).out, ANSI);
  assert.match((await run([MODEL], { env: { MATLENS_LANG: 'en', FORCE_COLOR: '1' } })).out, ANSI);
  const ascii = await run([MODEL, '--ascii']);
  assert.doesNotMatch(ascii.out, /[✔✖⚠•]/);
  assert.match(ascii.out, /\[ok\]|OK/i);
});

test('--math and --code add the working and the code; --width sets the wrap', async () => {
  const plain = await run([MODEL, '--from', 'three']);
  const math = await run([MODEL, '--from', 'three', '--math']);
  assert.ok(math.out.length > plain.out.length);
  assert.match(math.out, /∵/);
  assert.doesNotMatch(plain.out, /∵/);
  const code = await run([MODEL, '--from', 'three', '--code', 'unity']);
  assert.match(code.out, /Matrix4x4|Vector3/);
  assert.doesNotMatch(plain.out, /Matrix4x4|Vector3/);
  const narrow = await run([MODEL, '--from', 'three', '--width', '60']);
  assert.ok(narrow.out.split('\n').every((line) => line.length <= 60));
  const silly = await run([MODEL, '--width', '12']);
  assert.equal(silly.code, 2);
  assert.match(silly.err, /--width/);
});

test('--code writes for the engines asked for, in the order asked', async () => {
  const two = await run(['0 0.3826834 0 0.9238795', '--from', 'unity', '--code', 'unreal,three']);
  assert.equal(two.code, 0);
  const at = (/** @type {string} */ name) => two.out.indexOf(`  ${name}\n`);
  assert.ok(at('Unreal (C++)') > 0 && at('three.js') > at('Unreal (C++)'), two.out);
  assert.ok(!two.out.includes('Unity (C#)'), 'only the engines asked for');
  assert.match(two.out, /FQuat Q\(0\.0, 0\.382683416, 0\.0, 0\.923879539\)/);
  const bad = await run(['0 0 0 1', '--code=unity,nope']);
  assert.equal(bad.code, 2);
  assert.match(bad.err, /Unknown engine "nope"/);
});

test('--viewport checks a projection against the shape of the picture', async () => {
  const P = el(threeCamera.projectionMatrix);   // made for 16:9
  const square = await run([P, '--from', 'three', '--viewport', '1000x1000']);
  assert.equal(square.code, 0);
  assert.match(square.out, /⚠/);
  assert.match(square.out, /1000×1000/);
  const wide = await run([P, '--from', 'three', '--viewport', '1920x1080']);
  assert.doesNotMatch(wide.out, /1920×1080/, 'the right shape draws no remark');
  const bad = await run([P, '--viewport', 'huge']);
  assert.equal(bad.code, 2);
  assert.match(bad.err, /should look like 1920x1080/);
});

test('trace follows a point to its pixel', async () => {
  const r = await run(['trace', '--mvp', VP, '--point', '0 0.5 0', '--viewport', '1920x1080', '--from', 'three']);
  assert.equal(r.code, 0);
  assert.match(r.out, /on screen/i);
  assert.match(r.out, /\(960, 540\)/, 'the camera looks at this point, so it lands in the middle');
  const tri = await run(['trace', '--mvp', VP, '--triangle', '-1 0 0', '1 0 0', '0 1.5 0', '--from', 'three', '--json']);
  assert.equal(JSON.parse(tri.out).data.trace.points.length, 3);
  const behind = await run(['trace', '--mvp', VP, '--point', '30 20 60', '--from', 'three', '--check']);
  assert.equal(behind.code, 1);
  assert.match(behind.out, /behind the camera/i);
  const bad = await run(['trace', '--mvp', VP, '--viewport', 'big']);
  assert.equal(bad.code, 2);
  assert.match(bad.err, /should look like 1920x1080/);
  const short = await run(['trace', '--mvp', '1 2 3']);
  assert.equal(short.code, 2);
  assert.match(short.err, /needs 16 numbers/);
});

test('convert carries numbers from one engine to another', async () => {
  const r = await run(['convert', '1 2 3', '--from', 'blender', '--to', 'unity']);
  assert.equal(r.code, 0);
  assert.match(r.out, /Blender → Unity/);
  assert.match(r.out, /position\s+\(-1, 3, -2\)/);
  const look = await run(['convert', '1', '2', '3', '--from', 'blender', '--to', 'unity', '--mode', 'look']);
  assert.match(look.out, /position\s+\(1, 3, 2\)/);
  const missing = await run(['convert', '1 2 3', '--from', 'blender']);
  assert.equal(missing.code, 2);
  assert.match(missing.err, /convert needs --to/);
});

test('engines prints the table of conventions', async () => {
  const r = await run(['engines']);
  assert.equal(r.code, 0);
  for (const name of ['unity', 'unreal', 'blender', 'three', 'gltf', 'godot', 'roblox', 'Vulkan', 'WebGPU']) assert.match(r.out, new RegExp(name));
  const lines = r.out.split('\n').filter((l) => l.startsWith('  '));
  assert.ok(lines.length >= 16);
  const ko = await run(['engines', '--lang', 'ko']);
  assert.match(ko.out, /왼손/);
  const j = JSON.parse((await run(['engines', '--json'])).out);
  assert.equal(j.engines.find((/** @type {any} */ e) => e.id === 'unity').handedness, 'left');
  assert.ok(j.graphicsApis.some((/** @type {any} */ a) => a.id === 'vulkan'));
});

test('the installed command runs: arguments, a pipe, exit status', () => {
  const env = { ...process.env, MATLENS_LANG: 'en', NO_COLOR: '1' };
  const version = spawnSync(process.execPath, [BIN, '--version'], { encoding: 'utf8', env });
  assert.equal(version.status, 0);
  assert.equal(version.stdout.trim(), VERSION);
  const piped = spawnSync(process.execPath, [BIN, '--from', 'three'], { encoding: 'utf8', env, input: MODEL });
  assert.equal(piped.status, 0);
  assert.match(piped.stdout, /position\s+\(5, 2, -3\)/);
  const bad = spawnSync(process.execPath, [BIN, '--nope'], { encoding: 'utf8', env });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /Unknown option --nope/);
  assert.equal(bad.stdout, '');
});
