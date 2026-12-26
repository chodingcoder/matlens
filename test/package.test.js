// @ts-check
// What gets published has to be whole: every file the package points at exists, the page loads
// nothing from outside the package, and the type declarations cover what the library exports.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as api from '../src/index.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const at = (/** @type {string} */ p) => path.join(root, p);
const read = (/** @type {string} */ p) => readFileSync(at(p), 'utf8');
const pkg = JSON.parse(read('package.json'));

/** Is this path inside something listed in package.json "files"? */
const published = (/** @type {string} */ rel) => {
  const p = rel.split(path.sep).join('/');
  return pkg.files.some((/** @type {string} */ f) => p === f || p.startsWith(`${f}/`));
};

/** Every relative import in a JavaScript file, static or dynamic. */
const importsOf = (/** @type {string} */ file) => {
  const text = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return [
    ...text.matchAll(/^\s*(?:import|export)\s[^'";]*?\bfrom\s*['"]([^'"]+)['"]/gm),   // import … from, export … from
    ...text.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm),                              // import './x.js'
    ...text.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g),                       // import('./x.js')
  ].map((m) => m[1]);
};

test('package.json points at files that exist', () => {
  assert.equal(pkg.version, api.VERSION);
  assert.equal(pkg.dependencies, undefined, 'the published package installs nothing else');
  assert.equal(pkg.type, 'module');
  for (const f of pkg.files) assert.ok(existsSync(at(f)), `"files" lists ${f}`);
  for (const [name, file] of Object.entries(pkg.bin)) {
    assert.ok(existsSync(at(file)), name);
    assert.ok(read(file).startsWith('#!/usr/bin/env node\n'), `${file} starts with the node line`);
    assert.ok(published(file), `${file} is published`);
  }
  const entry = pkg.exports['.'];
  for (const file of [entry.default, entry.types, pkg.types]) {
    assert.ok(existsSync(at(file)), file);
    assert.ok(published(file.replace(/^\.\//, '')), `${file} is published`);
  }
  assert.match(pkg.engines.node, />=\s*22/);
});

test('the type declarations cover everything the library exports', () => {
  const dts = read('types/index.d.ts');
  for (const name of Object.keys(api)) assert.match(dts, new RegExp(`\\b${name}\\b`), `types/index.d.ts does not mention ${name}: run npm run types`);
  // and they are not older than the source they describe: every src module has a declaration
  for (const f of readdirSync(at('src')).filter((n) => n.endsWith('.js') && !['cli.js', 'mcp.js', 'serve.js'].includes(n))) {
    assert.ok(existsSync(at(`types/${f.replace(/\.js$/, '.d.ts')}`)), `types/${f.replace(/\.js$/, '.d.ts')} is missing: run npm run types`);
  }
});

test('every import resolves to a published file', () => {
  const start = ['bin/matlens.js', 'src/index.js', 'src/cli.js', 'src/mcp.js', 'src/serve.js', 'web/app.js'];
  const seen = new Set();
  const queue = [...start];
  while (queue.length) {
    const file = /** @type {string} */ (queue.pop());
    if (seen.has(file)) continue;
    seen.add(file);
    assert.ok(published(file), `${file} is imported but not published`);
    for (const spec of importsOf(file)) {
      if (spec.startsWith('node:')) continue;
      assert.ok(spec.startsWith('.'), `${file} imports the package "${spec}", and nothing is installed with matlens`);
      const target = path.relative(root, path.resolve(path.dirname(at(file)), spec)).split(path.sep).join('/');
      assert.ok(existsSync(at(target)) && statSync(at(target)).isFile(), `${file} imports ${spec}, which is not there`);
      queue.push(target);
    }
  }
  assert.ok(seen.size > 25, `only ${seen.size} files were reached`);
});

test('the web page runs on browser code only, and loads only its own files', () => {
  // everything reachable from the page: no Node built-ins allowed
  const seen = new Set();
  const queue = ['web/app.js'];
  while (queue.length) {
    const file = /** @type {string} */ (queue.pop());
    if (seen.has(file)) continue;
    seen.add(file);
    for (const spec of importsOf(file)) {
      assert.ok(!spec.startsWith('node:'), `${file} is loaded by the page and imports ${spec}`);
      queue.push(path.relative(root, path.resolve(path.dirname(at(file)), spec)).split(path.sep).join('/'));
    }
    assert.ok(!/\bprocess\.(argv|env|stdout|platform)\b/.test(read(file)), `${file} is loaded by the page and uses process`);
  }
  assert.ok(seen.has('src/index.js') || seen.has('src/explain.js'), 'the page uses the same core as the command');
  assert.ok(!seen.has('src/cli.js') && !seen.has('src/serve.js') && !seen.has('src/mcp.js'));

  const html = read('index.html');
  const refs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((r) => !r.startsWith('#'));
  const local = refs.filter((r) => !/^https?:/.test(r));
  assert.ok(local.length >= 4);
  for (const r of local) {
    assert.ok(r.startsWith('./'), `${r} would break under https://…/matlens/ on GitHub Pages`);
    const rel = r.slice(2);
    assert.ok(existsSync(at(rel)), r);
    assert.ok(published(rel), `${r} is used by the page but not published`);
  }
  // links that leave the page go to the project only
  for (const r of refs.filter((x) => /^https?:/.test(x))) assert.match(r, /^https:\/\/github\.com\/chodingcoder\/matlens/);
});

test('npm would publish the program and nothing else', () => {
  const out = execSync('npm pack --dry-run --json --ignore-scripts', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const files = /** @type {string[]} */ (JSON.parse(out)[0].files.map((/** @type {{ path: string }} */ f) => f.path));
  for (const must of ['package.json', 'index.html', 'bin/matlens.js', 'src/index.js', 'src/lang/en.js', 'src/lang/ko.js', 'web/app.js', 'web/style.css', 'web/favicon.svg', 'types/index.d.ts', 'README.md', 'README.ko.md', 'LICENSE']) {
    assert.ok(files.includes(must), `${must} is not in the package`);
  }
  for (const f of files) assert.ok(!/^(test|scripts|docs|node_modules|\.github)\//.test(f), `${f} should not be published`);
  assert.ok(files.length < 90, `${files.length} files`);
});
