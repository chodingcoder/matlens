// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveFile, startServer, hashFor } from '../src/serve.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('only the page and the folders it needs can be asked for', () => {
  assert.equal(resolveFile('/'), path.join(ROOT, 'index.html'));
  assert.equal(resolveFile(''), path.join(ROOT, 'index.html'));
  assert.equal(resolveFile('/index.html'), path.join(ROOT, 'index.html'));
  assert.equal(resolveFile('/web/app.js'), path.join(ROOT, 'web', 'app.js'));
  assert.equal(resolveFile('/web/style.css'), path.join(ROOT, 'web', 'style.css'));
  assert.equal(resolveFile('/src/lang/ko.js'), path.join(ROOT, 'src', 'lang', 'ko.js'));
  assert.equal(resolveFile('/docs/hero.png'), path.join(ROOT, 'docs', 'hero.png'));
  for (const no of [
    '/package.json', '/README.md', '/LICENSE', '/bin/matlens.js', '/test/cli.test.js', '/node_modules/three/build/three.module.js',
    '/.git/config', '/web/.env', '/.gitignore', '/web/../package.json', '/web/%2e%2e/package.json', '/web/..%2fpackage.json', '/src/%2e%2e%2f%2e%2e%2fsecret.js',
    '/web\\..\\package.json', '/web/%5c..%5cpackage.json', '//etc/passwd', '/C:/Windows/win.ini', '/web/app.js%00.png', '/web/app', '/web/program.exe', '/web/notes.txt', '/web/%zz',
  ]) assert.equal(resolveFile(no), null, no);
});

test('serves the page to this machine only, with careful headers', async () => {
  const server = await startServer({ port: 0 });
  try {
    assert.match(server.url, /^http:\/\/localhost:\d+\/$/);
    const page = await fetch(server.url);
    assert.equal(page.status, 200);
    assert.match(String(page.headers.get('content-type')), /^text\/html/);
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
    assert.match(await page.text(), /<title>matlens/);
    const js = await fetch(`${server.url}web/app.js`);
    assert.match(String(js.headers.get('content-type')), /^text\/javascript/);
    assert.match(String((await fetch(`${server.url}web/style.css`)).headers.get('content-type')), /^text\/css/);
    assert.match(String((await fetch(`${server.url}web/favicon.svg`)).headers.get('content-type')), /^image\/svg\+xml/);
    assert.equal((await fetch(`${server.url}src/index.js?v=1`)).status, 200, 'a query string is ignored');
    for (const no of ['package.json', 'node_modules/three/package.json', '.git/config', 'web/nothing.js', 'test/cli.test.js', 'web/%2e%2e/package.json']) assert.equal((await fetch(server.url + no)).status, 404, no);
    const head = await fetch(server.url, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    const post = await fetch(server.url, { method: 'POST', body: 'x' });
    assert.equal(post.status, 405);
    assert.equal(post.headers.get('allow'), 'GET, HEAD');
  } finally {
    await server.close();
  }
  await assert.rejects(fetch(server.url), 'closed means closed');
});

test('everything the page loads is in the package, and none of it needs Node', async () => {
  const server = await startServer({ port: 0 });
  try {
    const html = await (await fetch(server.url)).text();
    /** @type {string[]} */
    const queue = [...html.matchAll(/(?:src|href)="(\.[^"]+)"/g)].map((m) => new URL(m[1], server.url).href);
    assert.ok(queue.some((u) => u.endsWith('/web/app.js')));
    const seen = new Set();
    while (queue.length) {
      const url = /** @type {string} */ (queue.pop());
      if (seen.has(url)) continue;
      seen.add(url);
      const res = await fetch(url);
      assert.equal(res.status, 200, url);
      if (!url.endsWith('.js')) continue;
      const text = await res.text();
      for (const m of text.matchAll(/^\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/gm)) {
        assert.ok(m[1].startsWith('.'), `${url} imports "${m[1]}", which a browser cannot load`);
        queue.push(new URL(m[1], url).href);
      }
      assert.doesNotMatch(text, /\bimport\(\s*['"](?!\.)/, `${url}: a dynamic import of a package`);
      assert.doesNotMatch(text, /\bprocess\.(?:env|platform|argv|stdout)\b/, `${url} uses Node's process`);
    }
    assert.ok(seen.size > 20, `followed ${seen.size} files`);
    assert.ok([...seen].every((u) => u.startsWith(server.url)), 'nothing comes from another site');
  } finally {
    await server.close();
  }
});

test('a port that is taken is an error when it was asked for by number', async () => {
  const first = await startServer({ port: 0 });
  try {
    await assert.rejects(startServer({ port: first.port }), /EADDRINUSE/);
    // with no port named it takes the usual one, or any free one
    const second = await startServer();
    assert.notEqual(second.port, first.port);
    assert.equal((await fetch(second.url)).status, 200);
    await second.close();
  } finally {
    await first.close();
  }
});

test('the address after # carries the form', () => {
  assert.equal(hashFor({}), '');
  assert.equal(hashFor({ q: '', from: undefined, api: null }), '');
  assert.equal(hashFor({ q: '1 0 0', from: 'unity' }), '#q=1+0+0&from=unity');
  const back = new URLSearchParams(hashFor({ q: '1,2;3 & "x" #y\n4', lang: 'ko' }).slice(1));
  assert.equal(back.get('q'), '1,2;3 & "x" #y\n4');
  assert.equal(back.get('lang'), 'ko');
});
