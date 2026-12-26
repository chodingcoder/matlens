#!/usr/bin/env node
// Runs the real page in a hidden Chrome or Edge on this computer and checks what the unit tests
// cannot: that it draws, that clicking and typing work, that a link brings the page back, that both
// languages and both themes work, that pasted markup stays text, and that the page asks no other
// site for anything.
//
//   node scripts/browser-check.mjs            check, and print what was looked at
//   node scripts/browser-check.mjs --shots    also write the pictures in docs/ that the READMEs show
//
// No window appears. Needs Chrome or Edge (set CHROME_PATH if it is somewhere unusual). No dependencies.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './lib/chrome.mjs';
import { startServer, resolveFile } from '../src/serve.js';
import { EXAMPLES } from '../web/examples.js';
import { TABS } from '../web/logic.js';
import { LANGUAGES } from '../src/i18n.js';
import { CODE_NAMES } from '../src/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.argv.includes('--shots');
const js = JSON.stringify;

// a check that hangs is a failed check
setTimeout(() => { console.error('\nFAILED: the check did not finish in four minutes'); process.exit(1); }, 240_000).unref();

let count = 0;
/** @param {unknown} condition @param {string} what @param {string} [detail] */
function must(condition, what, detail = '') {
  if (!condition) throw new Error(`FAILED: ${what}${detail ? `  (${detail})` : ''}`);
  count++;
  console.log(`  ok  ${what}${detail ? `  (${detail})` : ''}`);
}
const near = (/** @type {number} */ a, /** @type {number} */ b, eps = 1e-6) => Math.abs(a - b) <= eps;

/** @typedef {Awaited<ReturnType<Awaited<ReturnType<typeof launchBrowser>>['newPage']>>} Page */

// two frames, so that what was just asked for has been drawn (a page behind another one gets no frames: never wait for ever)
const frames = 'Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))), new Promise((r) => setTimeout(() => r(false), 1000))])';
/** Do something on the page and wait until the answer has been worked out and drawn again. @param {Page} page @param {string} expression */
async function act(page, expression) {
  const before = await page.eval('window.matlens.renders');
  await page.eval(`(() => { ${expression}; return true; })()`);
  await page.waitFor(`window.matlens.renders > ${before}`);
  await page.eval(frames);
}
const click = (/** @type {string} */ sel) => `(() => { const el = document.querySelector(${js(sel)}); if (!el) throw new Error('nothing matches ' + ${js(sel)}); el.click(); })()`;
const type = (/** @type {string} */ sel, /** @type {string} */ text) => `(() => { const el = document.querySelector(${js(sel)}); if (!el) throw new Error('nothing matches ' + ${js(sel)}); el.focus(); el.value = ${js(text)}; el.dispatchEvent(new Event('input', { bubbles: true })); })()`;
const choose = (/** @type {string} */ sel, /** @type {string} */ value) => `(() => { const el = document.querySelector(${js(sel)}); if (!el) throw new Error('nothing matches ' + ${js(sel)}); el.value = ${js(value)}; if (el.value !== ${js(value)}) throw new Error('no such choice: ' + ${js(value)}); el.dispatchEvent(new Event('change', { bubbles: true })); })()`;
/** Go to a tab (a click on the tab already open does nothing, so there would be nothing to wait for). @param {Page} page @param {string} id */
async function tabTo(page, id) {
  if (await page.eval('window.matlens.state.tab') !== id) await act(page, click(`#tab-${id}`));
}
/** @param {Page} page @param {string} address */
async function open(page, address) {
  await page.goto('about:blank');   // so that the address is loaded afresh even when only the part after "#" differs
  await page.goto(address);
  await page.waitFor('window.matlens && window.matlens.ready');
  await page.eval(frames);
}

/** What the page shows now. @param {Page} page */
const look = (page) => page.eval(`(() => {
  const r = document.getElementById('result');
  const head = r.querySelector('.headline');
  const words = r.cloneNode(true);
  for (const el of words.querySelectorAll('pre')) el.remove();   // code is allowed to say camera.position
  const canvas = r.querySelector('canvas.view');
  let colours = 0;
  if (canvas && canvas.width && canvas.height) {
    const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const seen = new Set();
    for (let i = 0; i < d.length && seen.size < 40; i += 4 * 5) if (d[i + 3] > 200) seen.add(((d[i] >> 5) << 6) | ((d[i + 1] >> 5) << 3) | (d[i + 2] >> 5));
    colours = seen.size;
  }
  const page = document.documentElement;
  return {
    state: r.querySelector('[data-state]') ? r.querySelector('[data-state]').dataset.state : null,
    what: head ? head.dataset.what : null, verdict: head ? head.dataset.verdict : null, title: head ? head.querySelector('h2').textContent : '',
    findings: [...r.querySelectorAll('[data-finding]')].map((e) => e.dataset.finding),
    canvas: canvas ? { width: canvas.width, height: canvas.height, colours, label: canvas.getAttribute('aria-label') } : null,
    screen: !!r.querySelector('.screen svg'),
    code: r.querySelector('[data-part="code"] .bar span') ? r.querySelector('[data-part="code"] .bar span').textContent : null,
    codeEngines: [...r.querySelectorAll('[data-part="code"] select option')].map((o) => o.value),
    words: words.textContent, chrome: document.querySelector('.pane.input').textContent + document.querySelector('.foot').textContent,
    overflow: page.scrollWidth - page.clientWidth,
    hash: location.hash, lang: page.lang, title2: document.title,
    current: [...document.querySelectorAll('.chip[aria-current="true"]')].map((c) => c.dataset.example),
  };
})()`);

// an id that reaches the screen means a sentence is missing from a language
const IDS = [...new Set(Object.values(LANGUAGES).flatMap((L) => [...Object.keys(L.messages), ...Object.keys(L.findings), ...Object.keys(L.ui)]))].filter((id) => id.includes('.'));
const rawId = new RegExp(`(?<![\\w.-])(?:${IDS.map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\w-])`);
/** @param {Awaited<ReturnType<typeof look>>} s @param {string} where */
function wordsAreWhole(s, where) {
  const all = `${s.words}\n${s.chrome}\n${s.title2}\n${s.canvas ? s.canvas.label : ''}`;
  const id = rawId.exec(all);
  if (id) throw new Error(`FAILED: ${where}: the id "${id[0]}" is on the screen instead of its sentence`);
  const junk = /undefined|\[object Object\]|\{[a-zA-Z][\w]*(?::[^}]*)?\}/.exec(all);
  if (junk) throw new Error(`FAILED: ${where}: "${junk[0]}" is on the screen  (…${all.slice(Math.max(0, junk.index - 60), junk.index + 40)}…)`);
}

const server = await startServer({ port: 0 });
const browser = await launchBrowser();
/** @type {Page[]} */
const pages = [];
const newPage = async (/** @type {Parameters<typeof browser.newPage>[0]} */ o) => { const p = await browser.newPage(o); pages.push(p); return p; };
/** @type {Record<string, Buffer>} */
const shots = {};
let subpath = null;
try {
  console.log(`matlens ${server.url}`);

  /* 1. first visit */
  const page = await newPage({ width: 1280, height: 860 });
  await open(page, `${server.url}#lang=en`);
  let s = await look(page);
  must(s.state === 'empty' && s.lang === 'en' && s.title2.startsWith('matlens'), 'the page opens on a note about what to paste');
  wordsAreWhole(s, 'first visit');
  must(await page.eval('!document.querySelector(".boot")'), 'the "starting" note is gone once the page runs');

  /* 2. every example, by clicking, in English */
  /** @type {Record<string, string[]>} */
  const engines = {};
  for (const tab of TABS) {
    await tabTo(page, tab);
    for (const e of EXAMPLES.filter((x) => x.tab === tab)) {
      await act(page, click(`[data-example="${e.id}"]`));
      s = await look(page);
      const where = `example ${e.id}`;
      if (e.what && s.what !== e.what) throw new Error(`FAILED: ${where}: says ${s.what}, expected ${e.what}`);
      for (const id of e.expect) if (!s.findings.includes(id)) throw new Error(`FAILED: ${where}: no ${id} among ${s.findings.join(', ')}`);
      if (!!s.canvas !== !e.noPicture) throw new Error(`FAILED: ${where}: ${e.noPicture ? 'has a picture' : 'has no picture'}`);
      if (s.canvas && (s.canvas.width < 200 || s.canvas.colours < 4)) throw new Error(`FAILED: ${where}: the picture is empty (${js(s.canvas)})`);
      if (s.hash !== `#ex=${e.id}`) throw new Error(`FAILED: ${where}: the address is ${s.hash}`);
      if (s.current.join() !== e.id) throw new Error(`FAILED: ${where}: the chosen example is not marked (${s.current.join()})`);
      if (s.overflow > 0) throw new Error(`FAILED: ${where}: the page is ${s.overflow}px wider than the window`);
      wordsAreWhole(s, where);
      engines[e.id] = s.codeEngines;
    }
  }
  must(true, `all ${EXAMPLES.length} examples give their answer, a picture and a short link`, 'English, 1280 px wide');

  /* 3. Korean, by address this time */
  await act(page, click('#lang-toggle'));
  must((await look(page)).lang === 'ko' && await page.eval('localStorage.getItem("matlens.lang")') === 'ko', 'the language button switches to Korean and remembers it');
  for (const e of EXAMPLES) {
    await act(page, `location.hash = ${js(`#ex=${e.id}`)}`);
    s = await look(page);
    const where = `example ${e.id} (ko)`;
    for (const id of e.expect) if (!s.findings.includes(id)) throw new Error(`FAILED: ${where}: no ${id} among ${s.findings.join(', ')}`);
    // a headline may be names alone ("Blender → Unity"); the answer under it is sentences
    if ((s.words.match(/[가-힣]/g) || []).length < 40) throw new Error(`FAILED: ${where}: not in Korean: ${s.title}`);
    if (s.overflow > 0) throw new Error(`FAILED: ${where}: the page is ${s.overflow}px wider than the window`);
    wordsAreWhole(s, where);
  }
  must(true, `all ${EXAMPLES.length} examples again in Korean, opened by their address`);
  await open(page, server.url);
  must((await look(page)).lang === 'ko', 'a later visit starts in the remembered language');
  await act(page, click('#lang-toggle'));

  /* 4. light and dark */
  await act(page, `location.hash = '#ex=whole-camera'`);
  const paint = `(() => { const c = document.querySelector('canvas.view'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 4 * 11) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; return { theme: document.documentElement.dataset.theme || null, bg: getComputedStyle(document.body).backgroundColor, ink: h }; })()`;
  const before = await page.eval(paint);
  await page.eval(click('#theme-toggle'));
  await page.eval(frames);
  const after = await page.eval(paint);
  must(after.theme && after.theme !== before.theme && after.bg !== before.bg && after.ink !== before.ink, 'the theme button repaints the page and the picture', `${before.bg} → ${after.bg}`);
  await open(page, `${server.url}#ex=whole-camera&lang=en`);
  must((await page.eval(paint)).bg === after.bg, 'the chosen theme is there again on the next visit');
  if (after.theme !== 'dark') { await page.eval(click('#theme-toggle')); await page.eval(frames); }

  /* 5. the picture turns */
  const view = () => page.eval('window.matlens.viewer().view()');
  const key = (/** @type {string} */ k) => page.eval(`(() => { const c = document.querySelector('canvas.view'); c.focus(); return !c.dispatchEvent(new KeyboardEvent('keydown', { key: ${js(k)}, bubbles: true, cancelable: true })); })()`);
  const home = await view();
  must(await key('ArrowRight') && near((await view()).yaw, home.yaw + 0.12) && await key('ArrowUp') && near((await view()).pitch, Math.min(1.5, home.pitch + 0.12)) && await key('+') && (await view()).zoom > home.zoom, 'arrow keys and + turn and enlarge the picture');
  must(await key('Home') && js(await view()) === js(home), 'Home puts it back');
  must(!(await key('a')), 'other keys are left to the browser');
  const wheel = `(() => { const c = document.querySelector('canvas.view'); return !c.dispatchEvent(new WheelEvent('wheel', { deltaY: -200, bubbles: true, cancelable: true })); })()`;
  await page.eval('document.activeElement && document.activeElement.blur()');
  must(!(await page.eval(wheel)) && near((await view()).zoom, home.zoom), 'the mouse wheel scrolls the page until the picture is clicked');
  await page.eval('document.querySelector("canvas.view").focus()');
  must(await page.eval(wheel) && (await view()).zoom > home.zoom, 'then it zooms');
  await page.eval(`(() => { const c = document.querySelector('canvas.view'); const o = { pointerId: 7, bubbles: true, clientX: 100, clientY: 100 }; c.dispatchEvent(new PointerEvent('pointerdown', o)); c.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: 150, clientY: 120 })); c.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: 150, clientY: 120 })); })()`);
  let v = await view();
  must(near(v.yaw, home.yaw + 0.4) && near(v.pitch, Math.max(-1.5, Math.min(1.5, home.pitch + 0.16))) && await page.eval('!document.querySelector("canvas.view").classList.contains("dragging")'), 'dragging turns it');
  await page.eval(click('.stage .reset'));
  must(js(await view()) === js(home), 'the reset button puts it back');

  /* 6. code for another engine */
  const many = EXAMPLES.find((e) => engines[e.id].length > 3);
  if (!many) throw new Error('FAILED: no example has code for several engines');
  await act(page, `location.hash = ${js(`#ex=${many.id}`)}`);
  await page.eval('window.matlens.viewer().setView({ yaw: 1.25, pitch: 0.4 })');
  for (const engine of ['unity', 'numpy']) {
    await act(page, choose('[data-part="code"] select', engine));
    s = await look(page);
    v = await view();
    must(s.code === CODE_NAMES[engine] && await page.eval('localStorage.getItem("matlens.code")') === engine && near(v.yaw, 1.25) && near(v.pitch, 0.4) && await page.eval('document.activeElement === document.querySelector(\'[data-part="code"] select\')'),
      `choosing ${CODE_NAMES[engine]} rewrites the code and leaves the picture and the keyboard where they were`);
  }
  must(/import numpy|np\./.test(await page.eval('document.querySelector(\'[data-part="code"] pre\').textContent')), 'the code shown is that engine\'s');
  await act(page, choose('[data-part="code"] select', 'three'));

  /* 7. typing, and the link that brings it back */
  await tabTo(page, 'explain');
  await act(page, click('.form-actions button'));
  s = await look(page);
  must(s.state === 'empty' && s.hash === '' && s.current.length === 0, 'Clear empties the form and the address, and no example is marked any more');
  const MATRIX = '1 0 0 0\n0 1 0 0\n0 0 1 0\n5 2 -3 1';
  await act(page, type('#form textarea', MATRIX));
  await act(page, choose('#form select', 'unity'));
  s = await look(page);
  must(s.what && s.hash.includes('q=') && s.hash.includes('from=unity') && s.current.length === 0, 'typed numbers are read after a short pause, and the address follows', s.what || '');
  const link = await page.eval('location.href');
  const second = await newPage({ width: 1280, height: 860 });
  await open(second, `${link}&lang=en`);
  const s2 = await look(second);
  must(s2.what === s.what && js(s2.findings) === js(s.findings) && await second.eval('document.querySelector("#form textarea").value') === MATRIX && await second.eval('document.querySelector("#form select").value') === 'unity', 'the link opens the same form and the same answer in another tab');
  await page.front();
  for (const [label, sel] of [['link', '.headline .tools button:nth-child(1)'], ['text', '.headline .tools button:nth-child(2)']]) {
    const was = await page.eval(`document.querySelector(${js(sel)}).textContent`);
    await page.eval(click(sel));
    await page.waitFor(`document.querySelector(${js(sel)}).textContent !== ${js(was)}`, 3000);
    const said = await page.eval(`document.querySelector(${js(sel)}).textContent`);
    if (![LANGUAGES.en.ui.copied, LANGUAGES.en.ui['copy.failed']].includes(said)) throw new Error(`FAILED: the copy ${label} button says "${said}"`);
    await page.waitFor(`document.querySelector(${js(sel)}).textContent === ${js(was)}`, 4000);
  }
  must(true, 'the two copy buttons answer and go back to their names');

  /* 8. input that cannot be read */
  await tabTo(page, 'trace');
  await act(page, click('.form-actions button'));
  await act(page, type('#form textarea', '1 2 3'));
  s = await look(page);
  must(s.state === 'problem' && s.words.includes(LANGUAGES.en.ui['problem.matrix16']), 'three numbers where a matrix belongs: the page says what it needs');
  await act(page, click('.seg button:nth-child(2)'));
  must((await look(page)).state === 'empty', '"one combined matrix" with nothing in it is simply empty');
  await act(page, click('.form-actions button'));

  /* 9. pasted markup stays text */
  await tabTo(page, 'explain');
  const NASTY = '<img src=x onerror="window.__pwned = 1"><script>window.__pwned = 2</script> 1 0 0 0  0 1 0 0  0 0 1 0  0 0 0 1';
  await act(page, type('#form textarea', NASTY));
  await act(page, `location.hash = ${js(`#q=${encodeURIComponent('<svg onload="window.__pwned = 3"> 0 0 0 1')}`)}`);
  await second.front();
  await open(second, `${server.url}#q=${encodeURIComponent('<iframe srcdoc="<script>parent.__pwned = 4</script>"></iframe> 0 0 0 1')}&from=${encodeURIComponent('"><img src=x onerror="window.__pwned = 5">')}&lang=en`);
  must(await page.eval('window.__pwned === undefined && !document.querySelector("#result img, #result script, #result svg[onload], #result iframe")') && await second.eval('window.__pwned === undefined && !document.querySelector("#result img, #result iframe, #form img")'), 'markup pasted into the form or put in a link is shown as text and never run');

  /* 10. a phone */
  const phone = await newPage({ width: 390, height: 844, scale: 2, mobile: true });
  await open(phone, `${server.url}#lang=en`);
  for (const lang of ['en', 'ko']) {
    for (const e of EXAMPLES) {
      await act(phone, `location.hash = ${js(`#ex=${e.id}&lang=${lang}`)}`);
      s = await look(phone);
      if (s.lang !== lang) throw new Error(`FAILED: phone: ${e.id} opened in ${s.lang}`);
      if (s.overflow > 0) throw new Error(`FAILED: phone: ${e.id} (${lang}) is ${s.overflow}px wider than the screen`);
      if (s.canvas && s.canvas.colours < 4) throw new Error(`FAILED: phone: ${e.id}: the picture is empty`);
    }
    for (const tab of TABS) {
      await tabTo(phone, tab);
      await act(phone, click('.form-actions button'));
      s = await look(phone);
      if (s.overflow > 0) throw new Error(`FAILED: phone: the empty ${tab} form (${lang}) is ${s.overflow}px wider than the screen`);
      wordsAreWhole(s, `phone, empty ${tab} (${lang})`);
    }
  }
  must(true, 'on a 390 px phone nothing runs off the side, in either language', `${EXAMPLES.length} examples and the three empty forms`);

  /* 11. under a folder, the way GitHub Pages serves it */
  subpath = createServer(async (req, res) => {
    const p = new URL(req.url || '/', 'http://localhost').pathname;
    const file = p.startsWith('/matlens/') ? resolveFile(p.slice('/matlens'.length)) : null;
    if (!file) { res.writeHead(404).end(); return; }
    const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream';
    res.writeHead(200, { 'content-type': type }).end(await readFile(file));
  });
  await new Promise((r) => subpath.listen(0, '127.0.0.1', () => r(null)));
  const under = `http://localhost:${/** @type {import('node:net').AddressInfo} */ (subpath.address()).port}/matlens/`;
  const pages2 = await newPage({ width: 1280, height: 860 });
  await open(pages2, `${under}#ex=on-screen&lang=en`);
  s = await look(pages2);
  must(s.what === 'what.trace.visible' && s.canvas && s.canvas.colours >= 4 && pages2.requests.every((u) => u.startsWith(under)), 'the page works from inside a folder (as on GitHub Pages)', under);

  /* 12. nothing leaves, nothing complains */
  const mine = [server.url, under, 'data:', 'about:'];
  const asked = pages.flatMap((p) => p.requests);
  const elsewhere = asked.filter((u) => !mine.some((m) => u.startsWith(m)));
  must(elsewhere.length === 0, 'the page asked no other site for anything', `${asked.length} requests, all to this computer${elsewhere.length ? `; but also ${elsewhere.join(', ')}` : ''}`);
  const files = [...new Set(asked.filter((u) => u.startsWith(server.url)).map((u) => new URL(u).pathname))].sort();
  must(files.every((f) => f === '/' || /^\/(web|src)\//.test(f)), 'and only for its own files', `${files.length} of them`);
  const complaints = pages.flatMap((p) => p.errors);
  must(complaints.length === 0, 'no errors or warnings in the console', complaints.join(' | '));

  /* 13. the browser enforces the page's promise (on a page of its own: these attempts are noisy) */
  const guard = await browser.newPage({ width: 800, height: 600 });
  await open(guard, `${server.url}#lang=en`);
  const tried = await guard.eval(`(async () => {
    const sent = await fetch('/index.html').then(() => 'sent', () => 'blocked');
    const s = document.createElement('script'); s.textContent = 'window.__inline = 1'; document.head.append(s);
    const d = document.createElement('div'); d.setAttribute('style', 'width: 123px'); document.body.append(d);
    const styled = getComputedStyle(d).width === '123px'; d.remove();
    const beacon = navigator.sendBeacon ? navigator.sendBeacon('/x', 'y') : false;
    return { sent, inline: window.__inline === 1, styled, beacon };
  })()`);
  must(tried.sent === 'blocked' && !tried.inline && !tried.styled, 'the browser refuses to let the page send anything or run injected code', js(tried));
  await new Promise((r) => setTimeout(r, 400));   // a beacon is sent a moment later, if at all
  must(!guard.requests.some((u) => u.endsWith('/x')), 'not even a beacon gets out');
  await guard.close();

  /* pictures for the READMEs */
  if (SHOTS) {
    const cam = await browser.newPage({ width: 1280, height: 800, scale: 2 });
    await open(cam, `${server.url}#lang=en`);
    if (await cam.eval('document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")') !== 'dark') { await cam.eval(click('#theme-toggle')); await cam.eval(frames); }
    for (const [name, hash] of /** @type {[string, string][]} */ ([
      ['hero', 'ex=world-as-view&lang=en'], ['hero.ko', 'ex=world-as-view&lang=ko'],
      ['explain', 'ex=whole-camera&lang=en'], ['explain.ko', 'ex=whole-camera&lang=ko'],
      ['convert', 'ex=blender-unity&lang=en'], ['convert.ko', 'ex=blender-unity&lang=ko'],
      ['broken', 'ex=transposed&lang=en'],
    ])) {
      await act(cam, `location.hash = ${js(`#${hash}`)}`);
      await cam.eval('window.scrollTo(0, 0)');
      shots[name] = await cam.screenshot();
    }
    await cam.eval(click('#theme-toggle'));
    await cam.eval(frames);
    await act(cam, `location.hash = '#ex=tiny-near&lang=en'`);
    shots.light = await cam.screenshot();
    await cam.eval(click('#theme-toggle'));
    await cam.close();
    // the picture a link to the repository shows on other sites: GitHub asks for 1280 × 640
    const card = await browser.newPage({ width: 1280, height: 640, scale: 1 });
    await open(card, `${server.url}#ex=world-as-view&lang=en`);
    if (await card.eval('document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")') !== 'dark') { await card.eval(click('#theme-toggle')); await card.eval(frames); }
    shots.social = await card.screenshot();
    await card.close();
    const small = await browser.newPage({ width: 390, height: 844, scale: 2, mobile: true });
    await open(small, `${server.url}#ex=on-screen&lang=en`);
    await small.eval('document.getElementById("result").scrollIntoView()');
    shots.phone = await small.screenshot();
    await small.close();
    await mkdir(path.join(ROOT, 'docs'), { recursive: true });
    for (const [name, png] of Object.entries(shots)) await writeFile(path.join(ROOT, 'docs', `${name}.png`), png);
    console.log(`  wrote docs/${Object.keys(shots).join('.png, docs/')}.png`);
  }

  console.log(`\n${count} checks passed.`);
} catch (err) {
  console.error(`\n${err instanceof Error ? err.message : err}`);
  const complaints = pages.flatMap((p) => p.errors);
  if (complaints.length) console.error(`console: ${complaints.join(' | ')}`);
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
  if (subpath) await new Promise((r) => subpath.close(() => r(null)));
}
