#!/usr/bin/env node
// Records the moving picture at the top of the READMEs: the real page, in a hidden Chrome or Edge,
// doing what a person would do. Nothing is drawn by hand; every frame is a screenshot.
//
//   node scripts/make-demo.mjs                      frames for both languages, in docs/.demo-frames/
//   python scripts/make-gif.py docs/.demo-frames/en docs/demo.gif
//   python scripts/make-gif.py docs/.demo-frames/ko docs/demo.ko.gif
//
// No window appears. Needs Chrome or Edge (set CHROME_PATH if it is somewhere unusual). No dependencies.
import { writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './lib/chrome.mjs';
import { startServer } from '../src/serve.js';
import { EXAMPLES } from '../web/examples.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', '.demo-frames');
const js = JSON.stringify;

setTimeout(() => { console.error('FAILED: the recording did not finish in three minutes'); process.exit(1); }, 180_000).unref();

// The numbers are the page's own example "Nothing on screen", and its repaired twin.
const broken = EXAMPLES.find((e) => e.id === 'world-as-view');
const fixed = EXAMPLES.find((e) => e.id === 'on-screen');
if (!broken || !fixed) throw new Error('the examples this demo uses are gone');

const CAPTIONS = {
  en: {
    start: 'Nothing is drawn. Paste the matrices from your debugger.',
    projection: 'The projection matrix…',
    view: '…and the view matrix, and one point that should be visible.',
    turn: 'The picture turns: the point is behind the camera.',
    why: 'matlens tries the usual mistakes for you, and names the one change that would fix it.',
    fixed: 'Invert the view matrix, as it said, and the point is in front of the camera.',
    landed: 'It lands where matlens said it would: pixel (640, 360).',
  },
  ko: {
    start: '아무것도 안 그려질 때, 디버거에 찍힌 행렬을 붙여 넣습니다.',
    projection: '투영 행렬…',
    view: '…뷰 행렬, 그리고 보여야 하는 점 하나.',
    turn: '그림을 돌려 봅니다. 점이 카메라 뒤에 있습니다.',
    why: '흔한 실수를 대신 넣어 보고, 무엇 하나를 바꾸면 되는지 알려 줍니다.',
    fixed: '알려 준 대로 뷰 행렬을 역행렬로 바꾸면, 점이 카메라 앞에 옵니다.',
    landed: 'matlens 가 말한 그 자리, 픽셀 (640, 360) 에 찍힙니다.',
  },
};

const frames = 'Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))), new Promise((r) => setTimeout(() => r(false), 1000))])';

const server = await startServer({ root: ROOT, port: 0 });
const browser = await launchBrowser();
try {
  for (const lang of /** @type {const} */ (['en', 'ko'])) {
    const cap = CAPTIONS[lang];
    const page = await browser.newPage({ width: 1040, height: 650, scale: 1.25 });
    await page.goto(`${server.url}#lang=${lang}`);
    await page.waitFor('window.matlens && window.matlens.ready');
    if (await page.eval('document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")') !== 'dark') await page.eval('document.querySelector("#theme-toggle").click()');

    /** Do something and wait until the answer has been worked out and drawn again. @param {string} expression */
    const act = async (expression) => {
      const before = await page.eval('window.matlens.renders');
      await page.eval(`(() => { ${expression}; return true; })()`);
      await page.waitFor(`window.matlens.renders > ${before}`);
      await page.eval(frames);
    };
    /** Type into the n-th box of a kind, as a paste does. @param {string} kind @param {number} n @param {string} text */
    const fill = (kind, n, text) => act(`const el = document.querySelectorAll('#form ${kind}')[${n}]; el.focus(); el.value = ${js(text)}; el.dispatchEvent(new Event('input', { bubbles: true }))`);
    /** @param {string} value */
    const from = (value) => act(`const el = [...document.querySelectorAll('#form select')].find((s) => [...s.options].some((o) => o.value === ${js(value)}) && [...s.options].some((o) => o.value === 'unity')); el.value = ${js(value)}; el.dispatchEvent(new Event('change', { bubbles: true }))`);

    /** Back to the top, as a person who has just pasted would be looking at the boxes they filled. */
    const top = () => page.eval(`(() => { document.activeElement && document.activeElement.blur(); scrollTo(0, 0); for (const el of document.querySelectorAll('.pane')) el.scrollTop = 0; for (const el of document.querySelectorAll('#form textarea, #form input')) { el.scrollLeft = 0; el.setSelectionRange && el.setSelectionRange(0, 0); } return true; })()`);

    const dir = path.join(OUT, lang);
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    /** @type {{ file: string, ms: number, caption: string }[]} */
    const list = [];
    /** @param {number} ms @param {string} caption */
    const shot = async (ms, caption) => {
      const file = `f${String(list.length).padStart(4, '0')}.png`;
      await writeFile(path.join(dir, file), await page.screenshot());
      list.push({ file, ms, caption });
    };

    // 1. the empty Trace tab
    await act('document.querySelector("#tab-trace").click()');
    await top();
    await shot(2000, cap.start);

    // 2. paste the matrices, as they came out of the debugger
    await fill('textarea', 0, broken.state.projection);
    await top();
    await shot(900, cap.projection);
    await fill('textarea', 1, broken.state.view);
    await fill('input', 0, broken.state.point);
    await fill('input', 1, broken.state.viewport);
    await from(broken.state.from);
    await top();
    await page.eval(frames);
    await shot(2600, cap.view);

    // 3. turn the picture
    const home = await page.eval('window.matlens.viewer().view()');
    const steps = 16;
    for (let i = 1; i <= steps; i++) {
      const k = (1 - Math.cos((i / steps) * Math.PI)) / 2;   // ease in and out
      await page.eval(`window.matlens.viewer().setView({ yaw: ${home.yaw + 1.9 * k}, pitch: ${home.pitch + 0.12 * k} })`);
      await page.eval(frames);
      await shot(i === steps ? 1800 : 70, cap.turn);
    }

    // 4. why, and the one change that fixes it
    await page.eval(`(() => { const el = document.querySelector('[data-finding="trace.whatif.invert-view"]'); const y = el.getBoundingClientRect().top + scrollY - 150; scrollTo(0, y); })()`);
    await page.eval(frames);
    await shot(5200, cap.why);

    // 5. make that change
    await fill('textarea', 1, fixed.state.view);
    await top();
    await page.eval('window.matlens.viewer().reset()');
    await page.eval(frames);
    await shot(2400, cap.fixed);
    // …and look at where it lands
    await page.eval(`(() => { const el = document.querySelector('[data-part="picture"] .screen'); const y = el.getBoundingClientRect().bottom + scrollY - innerHeight + 24; scrollTo(0, Math.max(0, y)); return true; })()`);
    await page.eval(frames);
    await shot(4200, cap.landed);

    await writeFile(path.join(dir, 'frames.json'), JSON.stringify({ lang, frames: list }, null, 2));
    console.log(`${lang}: ${list.length} frames, ${(list.reduce((s, f) => s + f.ms, 0) / 1000).toFixed(1)} s  →  ${path.relative(ROOT, dir)}`);
    if (page.errors.length) throw new Error(`the page reported: ${page.errors.join(' | ')}`);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
