// @ts-check
// Node only. The `matlens` command.

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { explain, trace, convert, toText, toJSON, engines, graphicsApis, verdict, pickLanguage, findSpace, VERSION, CODE_ENGINES } from './index.js';
import { columns } from './render-text.js';

/**
 * @typedef {object} IO
 * @property {(text: string) => void} out
 * @property {(text: string) => void} err
 * @property {() => string | null} stdin   what was piped in, or null when nothing was
 * @property {Record<string, string | undefined>} env
 * @property {boolean} tty                 stdout is a terminal
 * @property {number} [columns]
 * @property {(path: string) => string} readFile
 * @property {() => string | null} clipboard
 */

/** @returns {IO} */
function realIO() {
  return {
    out: (s) => { process.stdout.write(s); },
    err: (s) => { process.stderr.write(s); },
    stdin: () => {
      if (process.stdin.isTTY) return null;
      try { return readFileSync(0, 'utf8'); } catch { return null; }
    },
    env: process.env,
    tty: !!process.stdout.isTTY,
    columns: process.stdout.columns,
    readFile: (p) => readFileSync(p, 'utf8'),
    clipboard: readClipboard,
  };
}

/** The text on the clipboard, or null when it cannot be read. @returns {string | null} */
function readClipboard() {
  /** @type {[string, string[]][]} */
  const ways = process.platform === 'win32' ? [['powershell', ['-NoProfile', '-NonInteractive', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw']]]
    : process.platform === 'darwin' ? [['pbpaste', []]]
      : [['wl-paste', ['--no-newline']], ['xclip', ['-selection', 'clipboard', '-o']], ['xsel', ['--clipboard', '--output']]];
  for (const [cmd, args] of ways) {
    const r = spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true, timeout: 5000 });
    if (!r.error && r.status === 0 && typeof r.stdout === 'string') return r.stdout;
  }
  return null;
}

const VALUE = new Set(['from', 'to', 'api', 'as', 'layout', 'unit', 'quat-order', 'euler-order', 'viewport', 'lang', 'width', 'mode', 'mvp', 'model', 'view', 'projection', 'point', 'front-face', 'cull', 'port']);
const FLAG = new Set(['json', 'math', 'paste', 'check', 'ascii', 'color', 'no-color', 'no-open', 'help', 'version']);

/** `--code` may be followed by the engines to write for: one name, several with commas, or all. */
const isCodeList = (/** @type {string} */ word) => word.split(',').every((part) => {
  const name = part.trim().toLowerCase();
  const space = name ? findSpace(name) : null;
  return name === 'all' || CODE_ENGINES.includes(name) || (!!space && CODE_ENGINES.includes(space.id));
});
const SHORT = { h: 'help', v: 'version', V: 'version', j: 'json', m: 'math', p: 'paste' };
const COMMANDS = new Set(['explain', 'trace', 'convert', 'open', 'mcp', 'engines', 'help']);
// "-1" and "-.5" are numbers, not options
const isNumberLike = (/** @type {string} */ s) => /^[-+]?(\d|\.\d|inf|nan)/i.test(s);

/**
 * @param {string[]} argv
 * @returns {{ command: string, words: string[], opts: Record<string, string>, flags: Set<string>, triangle: string[] | null, code: string | null }}
 */
export function parseArgs(argv) {
  /** @type {string[]} */
  const words = [];
  /** @type {Record<string, string>} */
  const opts = {};
  const flags = new Set();
  /** @type {string[] | null} */
  let triangle = null;
  /** @type {string | null} */
  let code = null;
  let command = '';
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { words.push(...argv.slice(i + 1)); break; }
    if (a.startsWith('--') && a.length > 2) {
      const eq = a.indexOf('=');
      const name = (eq < 0 ? a.slice(2) : a.slice(2, eq)).toLowerCase();
      const inline = eq < 0 ? null : a.slice(eq + 1);
      if (name === 'triangle') {
        triangle = inline !== null ? inline.split(/[;|/]/).map((s) => s.trim()) : argv.slice(i + 1, i + 4);
        if (inline === null) i += 3;
        if (triangle.length !== 3 || triangle.some((s) => !s || (s.startsWith('--')))) throw new RangeError('--triangle takes three corners: --triangle "0 0 0" "1 0 0" "0 1 0"');
      } else if (name === 'code') {
        const next = argv[i + 1];
        if (inline !== null) code = inline.toLowerCase();
        else if (next && isCodeList(next)) { code = next.toLowerCase(); i++; } else code = '';
      } else if (VALUE.has(name)) {
        const v = inline !== null ? inline : argv[++i];
        if (v === undefined) throw new RangeError(`--${name} needs a value.`);
        opts[name] = v;
      } else if (FLAG.has(name)) flags.add(name);
      else throw new RangeError(`Unknown option --${name}. Try: matlens --help`);
    } else if (/^-[a-zA-Z]$/.test(a)) {
      const name = SHORT[/** @type {keyof typeof SHORT} */ (a[1])];
      if (!name) throw new RangeError(`Unknown option ${a}. Try: matlens --help`);
      flags.add(name);
    } else if (!command && !words.length && COMMANDS.has(a.toLowerCase())) command = a.toLowerCase();
    else if (a.startsWith('-') && !isNumberLike(a) && a !== '-') throw new RangeError(`Unknown option ${a}. Try: matlens --help`);
    else words.push(a);
  }
  return { command: command || 'explain', words, opts, flags, triangle, code };
}

const HELP = {
  en: `matlens ${VERSION} — what the numbers in a 3D program mean, and what is wrong with them

  matlens "<numbers>"            say what a matrix, quaternion or set of angles is
  matlens --paste                the same, for whatever is on the clipboard
  matlens trace ...              follow a point to the screen: why is it not visible?
  matlens convert ...            carry numbers from one engine to another
  matlens open ["<numbers>"]     the same in a web page, with a 3D picture
  matlens mcp                    serve an AI assistant (Model Context Protocol, stdio)
  matlens engines                the conventions matlens uses for each engine

Explain
  matlens "1 0 0 0  0 1 0 0  0 0 1 0  5 2 -3 1" --from three
  matlens "0 0.7071 0 0.7071" --from unity
  matlens "30 45 0" --from unreal --as euler
  pbpaste | matlens              numbers can also be piped in, or read from a file with @file.txt

  --from <engine>     unity, unreal, blender, three, gltf, godot, opengl, directx, roblox
  --api <api>         opengl (webgl), directx, vulkan, metal, webgpu
  --as <what>         model, view, projection, mvp, quaternion, euler, point, direction
  --layout <how>      row (translation in numbers 4 8 12) or column (13 14 15)
  --unit deg|rad      for angles          --quat-order xyzw|wxyz
  --euler-order XYZ   the order as the engine names it

Trace
  matlens trace --mvp "<16 numbers>" --point "0 0 0" --viewport 1920x1080
  matlens trace --projection @p.txt --view @v.txt --model @m.txt --point "0 1 0" --api directx
  matlens trace --mvp "..." --triangle "0 0 0" "1 0 0" "0 1 0"

  --front-face ccw|cw   --cull back|front|none

Convert
  matlens convert "1 2 3" --from blender --to unity
  matlens convert "0 0 0.7071 0.7071" --from unity --to unreal
  matlens convert "<16 numbers>" --from opengl --to vulkan --as projection

  --as point|direction|quaternion|euler|camera|light|projection
  --mode front|look   front (default) keeps a model facing forward; look keeps the view of the scene

Output
  --math              show the working            --code [engines|all]  the numbers as code (unity,unreal)
  --json              the report as JSON          --lang en|ko
  --check             exit with status 1 when a problem is found
  --no-color  --ascii  --width <columns>
`,
  ko: `matlens ${VERSION} — 3D 프로그램의 숫자가 무슨 뜻인지, 어디가 잘못됐는지 알려 줍니다

  matlens "<숫자들>"             행렬·쿼터니언·각도가 무엇인지 풀이
  matlens --paste                클립보드에 있는 숫자를 풀이
  matlens trace ...              점 하나를 화면까지 따라가기: 왜 안 보일까?
  matlens convert ...            한 엔진의 숫자를 다른 엔진용으로 변환
  matlens open ["<숫자들>"]      같은 내용을 웹 페이지에서 3D 그림과 함께
  matlens mcp                    AI 비서에게 연결 (Model Context Protocol, stdio)
  matlens engines                엔진마다 matlens 가 쓰는 규칙

풀이
  matlens "1 0 0 0  0 1 0 0  0 0 1 0  5 2 -3 1" --from three
  matlens "0 0.7071 0 0.7071" --from unity
  matlens "30 45 0" --from unreal --as euler
  숫자는 파이프로 넘기거나 @파일.txt 로 파일에서 읽을 수도 있습니다

  --from <엔진>       unity, unreal, blender, three, gltf, godot, opengl, directx, roblox
  --api <API>         opengl (webgl), directx, vulkan, metal, webgpu
  --as <종류>         model, view, projection, mvp, quaternion, euler, point, direction
  --layout <순서>     row (이동값이 4·8·12번째) 또는 column (13·14·15번째)
  --unit deg|rad      각도 단위          --quat-order xyzw|wxyz
  --euler-order XYZ   엔진이 부르는 이름 그대로의 회전 순서

추적
  matlens trace --mvp "<숫자 16개>" --point "0 0 0" --viewport 1920x1080
  matlens trace --projection @p.txt --view @v.txt --model @m.txt --point "0 1 0" --api directx
  matlens trace --mvp "..." --triangle "0 0 0" "1 0 0" "0 1 0"

  --front-face ccw|cw   --cull back|front|none

변환
  matlens convert "1 2 3" --from blender --to unity
  matlens convert "0 0 0.7071 0.7071" --from unity --to unreal
  matlens convert "<숫자 16개>" --from opengl --to vulkan --as projection

  --as point|direction|quaternion|euler|camera|light|projection
  --mode front|look   front(기본)는 모델이 앞을 보게 유지, look 은 장면을 보는 모습을 유지

출력
  --math              계산 과정 보기              --code [엔진들|all]  숫자를 코드로 (unity,unreal)
  --json              결과를 JSON 으로            --lang en|ko
  --check             문제가 있으면 종료 코드 1
  --no-color  --ascii  --width <칸 수>
`,
};

/**
 * @param {string[]} argv
 * @param {Partial<IO>} [io]
 * @returns {Promise<number>}  the exit status: 0 fine · 1 a problem was found and --check was given · 2 the command was not understood
 */
export async function main(argv, io = {}) {
  /** @type {IO} */
  const sys = { ...realIO(), ...io };
  const env = sys.env;
  const localeLang = pickLanguage(env.MATLENS_LANG || env.LC_ALL || env.LC_MESSAGES || env.LANG || systemLocale());
  let args;
  try {
    args = parseArgs(argv);
  } catch (e) {
    sys.err(`matlens: ${e instanceof Error ? e.message : e}\n`);
    return 2;
  }
  const { command, words, opts, flags } = args;
  const lang = opts.lang ? pickLanguage(opts.lang) : localeLang;
  if (opts.lang && !/^(en|ko)/i.test(opts.lang)) { sys.err(`matlens: --lang is en or ko.\n`); return 2; }

  if (flags.has('version')) { sys.out(`${VERSION}\n`); return 0; }
  if (flags.has('help') || command === 'help') { sys.out(HELP[lang]); return 0; }

  /** A value given on the command line: itself, the file after "@", or what was piped in for "-". @param {string | undefined} v */
  const value = (v) => {
    if (v === undefined) return undefined;
    if (v === '-') return sys.stdin() ?? '';
    if (v.startsWith('@') && v.length > 1) {
      try { return sys.readFile(v.slice(1)); } catch { throw new RangeError(`Cannot read the file ${v.slice(1)}.`); }
    }
    return v;
  };

  try {
    if (command === 'mcp') {
      const { serveStdio } = await import('./mcp.js');
      await serveStdio();
      return 0;
    }
    if (command === 'engines') {
      sys.out(flags.has('json') ? `${JSON.stringify({ engines: engines(), graphicsApis: graphicsApis() }, null, 2)}\n` : enginesTable(lang));
      return 0;
    }
    if (command === 'open') {
      const { startServer, openInBrowser, hashFor } = await import('./serve.js');
      const text = words.length ? words.map((w) => value(w)).join(' ') : flags.has('paste') ? sys.clipboard() || '' : '';
      const port = opts.port !== undefined ? Number(opts.port) : undefined;
      if (port !== undefined && !(Number.isInteger(port) && port >= 0 && port < 65536)) throw new RangeError('--port is a number from 0 to 65535.');
      const server = await startServer({ port });
      const url = server.url + hashFor({ q: text, from: opts.from, api: opts.api, as: opts.as, layout: opts.layout, lang: opts.lang ? lang : undefined });
      sys.out(lang === 'ko' ? `matlens 페이지: ${url}\n끝내려면 Ctrl+C 를 누르세요.\n` : `matlens is at ${url}\nPress Ctrl+C to stop.\n`);
      if (!flags.has('no-open') && !(await openInBrowser(url))) sys.out(lang === 'ko' ? '브라우저를 열지 못했습니다. 위 주소를 직접 여세요.\n' : 'Could not open a browser. Open the address above yourself.\n');
      await new Promise((resolve) => { process.once('SIGINT', resolve); process.once('SIGTERM', resolve); });
      await server.close();
      return 0;
    }

    /** @type {import('./report.js').Report} */
    let report;
    if (command === 'trace') {
      const o = { mvp: value(opts.mvp), projection: value(opts.projection), view: value(opts.view), model: value(opts.model) };
      if (!o.mvp && !o.projection && !o.view && !o.model && words.length) o.mvp = words.map((w) => value(w)).join(' ');
      report = trace({
        ...o, point: args.triangle ? undefined : value(opts.point) ?? (o.mvp && words.length && opts.mvp ? words.join(' ') : undefined), triangle: args.triangle ? args.triangle.map((t) => String(value(t))) : undefined,
        viewport: opts.viewport, from: opts.from, api: opts.api, layout: opts.layout,
        frontFace: opts['front-face'] === undefined ? undefined : /** @type {any} */ (opts['front-face'].toLowerCase()), cull: /** @type {any} */ (opts.cull ? opts.cull.toLowerCase() : undefined),
      });
    } else {
      let text = words.map((w) => value(w)).join(' ');
      if (!text.trim() && flags.has('paste')) {
        const clip = sys.clipboard();
        if (clip === null) throw new RangeError(lang === 'ko' ? '클립보드를 읽지 못했습니다. 숫자를 따옴표 안에 직접 넣어 주세요.' : 'Could not read the clipboard. Give the numbers in quotes instead.');
        text = clip;
      }
      if (!text.trim()) text = sys.stdin() ?? '';
      if (!text.trim()) { sys.out(HELP[lang]); return command === 'explain' && !argv.length ? 0 : 2; }
      const codeOpt = args.code === null ? undefined : args.code === '' ? undefined : args.code;
      report = command === 'convert'
        ? convert(text, { from: opts.from, to: opts.to, as: opts.as, mode: /** @type {any} */ (opts.mode), layout: opts.layout, unit: /** @type {any} */ (opts.unit), quatOrder: /** @type {any} */ (opts['quat-order']), eulerOrder: opts['euler-order'] })
        : explain(text, { from: opts.from, api: opts.api, as: opts.as, layout: opts.layout, unit: /** @type {any} */ (opts.unit), quatOrder: /** @type {any} */ (opts['quat-order']), eulerOrder: opts['euler-order'], viewport: opts.viewport, code: codeOpt });
    }

    if (flags.has('json')) sys.out(`${JSON.stringify(toJSON(report, lang), null, 2)}\n`);
    else {
      const color = flags.has('no-color') || env.NO_COLOR ? false : flags.has('color') || (env.FORCE_COLOR && env.FORCE_COLOR !== '0') ? true : sys.tty && env.TERM !== 'dumb';
      const width = opts.width ? Number(opts.width) : sys.columns ? Math.min(sys.columns - 1, 110) : 96;
      if (opts.width && !(width >= 40 && width <= 400)) throw new RangeError('--width is a number of columns from 40 to 400.');
      // the old Windows console has no ✔ ✖ ⚠ in its fonts
      const ascii = flags.has('ascii') || (process.platform === 'win32' && sys.tty && !env.WT_SESSION && !env.TERM_PROGRAM && !env.ConEmuANSI && !env.TERM);
      sys.out(toText(report, { lang, color, math: flags.has('math'), code: args.code !== null, width, ascii, command: 'matlens' }));
    }
    return flags.has('check') && verdict(report) === 'error' ? 1 : 0;
  } catch (e) {
    if (e instanceof RangeError || e instanceof TypeError && /matlens/.test(String(e.message))) {
      sys.err(`matlens: ${e.message}\n`);
      return 2;
    }
    throw e;
  }
}

/** The locale the system is set to, when the environment does not say. */
function systemLocale() {
  try { return Intl.DateTimeFormat().resolvedOptions().locale; } catch { return 'en'; }
}

/** @param {'en' | 'ko'} lang */
function enginesTable(lang) {
  const ko = lang === 'ko';
  const rows = engines().map((e) => [e.id, e.name, ko ? (e.handedness === 'left' ? '왼손' : '오른손') : `${e.handedness}-handed`, e.up.toUpperCase(), e.forward.toUpperCase(), e.unit, e.quaternionOrder, e.eulerOrder ? `${e.eulerOrder} (${e.eulerUnit})` : '—', ko ? (e.vectors === 'row' ? '행 벡터' : '열 벡터') : `${e.vectors} vectors`]);
  const head = ko ? ['이름', '엔진', '좌표계', '위', '앞', '단위', '쿼터니언', '오일러 순서', '행렬'] : ['id', 'engine', 'handedness', 'up', 'front', 'unit', 'quaternion', 'Euler order', 'matrices'];
  const apis = graphicsApis().map((a) => [a.id, a.name, a.depth.replace('..', ' … '), ko ? (a.ndcY === 'down' ? '아래' : '위') : a.ndcY, a.frontFace ? a.frontFace.toUpperCase() : '—']);
  const apiHead = ko ? ['이름', 'API', '깊이 범위', '화면 +Y', '앞면'] : ['id', 'API', 'depth range', 'screen +Y', 'front face'];
  const wide = columns;
  /** @param {string[]} h @param {string[][]} body */
  const table = (h, body) => {
    const w = h.map((x, i) => Math.max(wide(x), ...body.map((r) => wide(r[i]))));
    const line = (/** @type {string[]} */ r) => `  ${r.map((x, i) => x + ' '.repeat(w[i] - wide(x))).join('  ').trimEnd()}\n`;
    return line(h) + line(w.map((n) => '─'.repeat(n))) + body.map(line).join('');
  };
  return `${table(head, rows)}\n${table(apiHead, apis)}\n${ko ? '각 항목은 2026-12-22 에 해당 프로젝트의 문서나 소스로 확인했습니다. 실제로 실행해서 확인한 것은 three.js 뿐입니다.' : 'Each entry was checked against the project\'s documentation or source on 2026-12-22. Only three.js was also checked by running it.'}\n`;
}
