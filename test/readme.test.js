// @ts-check
// The READMEs show what the program prints and say what it can do. These tests run the commands
// the READMEs show and compare, so that a README cannot keep saying something the program has
// stopped doing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { main, parseArgs } from '../src/cli.js';
import { explain, convert, toText } from '../src/index.js';
import { SPACES, APIS } from '../src/spaces.js';
import { EXAMPLES } from '../web/examples.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const READMES = /** @type {const} */ ([['README.md', 'en'], ['README.ko.md', 'ko']]);
const read = (/** @type {string} */ name) => readFileSync(ROOT + name, 'utf8');

/** The fenced blocks of a document, in order. @param {string} doc */
function blocks(doc) {
  /** @type {{ lang: string, body: string }[]} */
  const out = [];
  for (const m of doc.matchAll(/^```([a-z]*)\n([\s\S]*?)\n```$/gm)) out.push({ lang: m[1], body: m[2] });
  return out;
}

/** A shell line split the way a shell would: double quotes keep spaces, a backslash joins lines. @param {string} line */
function words(line) {
  /** @type {string[]} */
  const out = [];
  for (const m of line.replace(/\\\n\s*/g, ' ').matchAll(/"([^"]*)"|(\S+)/g)) out.push(m[1] !== undefined ? m[1] : m[2]);
  return out;
}

/** Run the command with nothing real behind it. @param {string[]} argv @param {string} lang */
async function run(argv, lang) {
  let out = '';
  const code = await main([...argv, '--lang', lang, '--no-color', '--width', '92'], {
    out: (s) => { out += s; }, err: (s) => { out += s; }, stdin: () => null, env: {}, tty: false, columns: 92,
    readFile: () => { throw new Error('no such file'); }, clipboard: () => null,
  });
  return { code, out };
}

for (const [name, lang] of READMES) {
  test(`${name}: the output shown under a command is what the command prints`, async () => {
    const all = blocks(read(name));
    let compared = 0;
    for (let i = 0; i + 1 < all.length; i++) {
      if (all[i].lang !== 'bash' || all[i + 1].lang !== 'text') continue;
      const argv = words(all[i].body);
      assert.deepEqual(argv.slice(0, 2), ['npx', 'matlens'], `the command above an output block is a matlens command: ${all[i].body}`);
      const { code, out } = await run(argv.slice(2), lang);
      assert.equal(code, 0, out);
      assert.ok(out.includes(all[i + 1].body), `${name}: the output shown for\n  ${all[i].body}\nis not what the command prints now. It prints:\n${out}`);
      compared++;
    }
    assert.equal(compared, 4, 'the quick start, the quaternion, the trace and the conversion');
  });

  test(`${name}: every command and option it mentions exists`, async () => {
    const doc = read(name);
    // each line of each bash block that runs matlens is accepted by the command's own reader
    let lines = 0;
    for (const b of blocks(doc).filter((x) => x.lang === 'bash')) {
      for (const line of b.body.replace(/\\\n\s*/g, ' ').split('\n')) {
        const argv = words(line.replace(/\s+#.*$/, ''));
        const at = argv.indexOf('matlens');
        if (argv[0] !== 'npx' || at < 0) continue;
        assert.doesNotThrow(() => parseArgs(argv.slice(at + 1)), `${name}: ${line}`);
        lines++;
      }
    }
    assert.ok(lines >= 10, `${lines} command lines were checked`);
    // each option named anywhere is one the command knows
    const named = new Set([...doc.matchAll(/(?<![\w-])--([a-z][a-z-]*)/g)].map((m) => m[1]));
    for (const special of ['shots', 'silent']) named.delete(special);   // options of npm and of the project's own scripts
    for (const opt of named) {
      const takesValue = !['json', 'math', 'paste', 'check', 'ascii', 'no-color', 'no-open', 'code'].includes(opt);
      const argv = opt === 'triangle' ? ['trace', '--triangle', '0 0 0', '1 0 0', '0 1 0'] : takesValue ? [`--${opt}`, 'x'] : [`--${opt}`];
      assert.doesNotThrow(() => parseArgs(argv), `${name} mentions --${opt}`);
    }
    // and every option of the command is in the README
    for (const opt of ['from', 'to', 'api', 'as', 'layout', 'unit', 'quat-order', 'euler-order', 'viewport', 'mode', 'front-face', 'cull', 'math', 'code', 'json', 'check', 'lang', 'no-color', 'ascii', 'width', 'port', 'no-open', 'paste', 'mvp', 'model', 'view', 'projection', 'point', 'triangle']) {
      assert.ok(named.has(opt), `${name} does not mention --${opt}`);
    }
    // the engines and APIs offered are the ones that exist
    for (const id of Object.keys(SPACES)) assert.ok(doc.includes(`\`${id}\``), `${name} lists the engine ${id}`);
    for (const id of Object.keys(APIS).filter((a) => !(a in SPACES))) assert.ok(doc.includes(`\`${id}\``), `${name} lists the API ${id}`);
    for (const m of doc.matchAll(/--(?:from|to) ([a-z]+)/g)) assert.ok(m[1] in SPACES || m[1] in APIS, `${name}: --from/--to ${m[1]}`);
  });

  test(`${name}: the numbers it states are the program's`, async () => {
    const doc = read(name);
    // the library example
    const report = explain('0.1830, 0.6830, 0.1830, 0.7230', { from: 'unity' });
    assert.deepEqual(report.findings.map((f) => [f.level, f.id]), [['warn', 'quat.not-unit']]);
    assert.ok(doc.includes("// [['warn', 'quat.not-unit']]"));
    assert.equal(Number(/** @type {any} */ (report.data).quat.length.toFixed(6)), 1.027714);
    assert.ok(doc.includes('// 1.027714'));
    assert.deepEqual(/** @type {any} */ (convert('1 2 3', { from: 'blender', to: 'unity' }).data).converted.position, [-1, 3, -2]);
    assert.ok(doc.includes('// [-1, 3, -2]'));
    assert.match(toText(report, { lang, color: false }), lang === 'en' ? /Its length is 1\.027714, not 1/ : /길이가 1 이 아니라 1\.027714/);
    // how many examples the page has, and how many engines there are
    assert.equal(EXAMPLES.length, 18);
    assert.ok(doc.includes(lang === 'en' ? 'eighteen worked examples' : '예제가 18개'));
    assert.equal(Object.keys(SPACES).length, 9);
    assert.ok(doc.includes(lang === 'en' ? 'all nine engines' : '아홉 엔진'));
    // the MCP tools
    const { TOOLS } = await import('../src/mcp.js');
    for (const tool of TOOLS) assert.ok(doc.includes(`\`${tool.name}\``), `${name} names the tool ${tool.name}`);
    assert.equal(TOOLS.length, 4);
  });

  test(`${name}: the table of conventions agrees with the program`, () => {
    const doc = read(name);
    const word = lang === 'en'
      ? { left: 'left', right: 'right', deg: 'degrees', rad: 'radians', row: 'numbers 4, 8, 12', column: 'numbers 13, 14, 15' }
      : { left: '왼손', right: '오른손', deg: '도(°)', rad: '라디안', row: '4·8·12번째', column: '13·14·15번째' };
    const rows = [...doc.matchAll(/^\| (Unity|Unreal Engine|Blender|three\.js|Godot) \| (.+) \|$/gm)];
    assert.equal(rows.length, 5);
    for (const [, engine, rest] of rows) {
      const s = Object.values(SPACES).find((x) => x.name === engine);
      assert.ok(s && s.euler, engine);
      const [hand, up, quat, angles, printed] = rest.split(' | ');
      assert.equal(hand, word[/** @type {'left' | 'right'} */ (s.hand)], `${engine}: handedness`);
      assert.equal(up, s.up.toUpperCase(), `${engine}: up`);
      assert.equal(quat, s.quat.split('').join(', '), `${engine}: quaternion`);
      assert.equal(angles, `${s.id === 'unreal' ? 'Pitch, Yaw, Roll' : s.euler.native} · ${word[/** @type {'deg' | 'rad'} */ (s.euler.unit)]}`, `${engine}: angles`);
      assert.equal(printed, s.printed === 'as-written' ? word.row : word.column, `${engine}: printed layout`);
    }
  });

  test(`${name}: its links lead somewhere`, () => {
    const doc = read(name);
    for (const m of doc.matchAll(/<img src="([^"]+)"/g)) assert.ok(existsSync(ROOT + m[1]), `${name} shows ${m[1]}, which does not exist`);
    for (const m of doc.matchAll(/<img [^>]*>/g)) assert.match(m[0], / alt="[^"]{10,}"/, `${name}: a picture without a description`);
    for (const m of doc.matchAll(/\]\(([^)#\s]+)(#[^)\s]*)?\)/g)) {
      if (/^https?:/.test(m[1])) continue;
      assert.ok(existsSync(ROOT + m[1]), `${name} links to ${m[1]}, which does not exist`);
      if (m[2] && m[1].endsWith('.md')) {
        const anchors = [...read(m[1]).matchAll(/^#+ (.+)$/gm)].map((h) => '#' + h[1].toLowerCase().replace(/[^\w\- ]/g, '').replace(/ /g, '-'));
        assert.ok(anchors.includes(m[2]), `${name} links to ${m[1]}${m[2]}, and there is no such heading`);
      }
    }
  });
}

test('the two READMEs have the same sections, commands and pictures', () => {
  const [en, ko] = READMES.map(([name]) => read(name));
  const shape = (/** @type {string} */ doc) => doc.split('\n').filter((l) => /^#{1,3} /.test(l)).map((l) => l.match(/^#+/)?.[0]).join(' ');
  assert.equal(shape(ko), shape(en), 'headings');
  const commands = (/** @type {string} */ doc) => blocks(doc).filter((b) => b.lang === 'bash').map((b) => b.body.replace(/\s+#.*$/gm, '').replace(/"<[^"]*>"/g, '"<…>"'));
  assert.deepEqual(commands(ko), commands(en), 'commands');
  assert.deepEqual(blocks(ko).map((b) => b.lang), blocks(en).map((b) => b.lang), 'code blocks');
  assert.ok(en.includes('](docs/demo.gif)') && ko.includes('](docs/demo.ko.gif)'));
  const pictures = (/** @type {string} */ doc) => [...doc.matchAll(/(?:\]\(|<img src=")(docs\/[\w.]+\.(?:png|gif))/g)].map((m) => m[1].replace('.ko.', '.'));
  assert.deepEqual(pictures(ko), pictures(en), 'pictures');
  assert.ok(en.startsWith('# matlens\n\n**English** · [한국어](README.ko.md)\n') && ko.startsWith('# matlens\n\n[English](README.md) · **한국어**\n'));
});
