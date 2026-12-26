// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CASES } from './helpers/cases.js';
import { LANGUAGES, translator, idsIn, josa, koreanEnding, pickLanguage, spell } from '../src/i18n.js';

const { en, ko } = LANGUAGES;
const holes = (/** @type {string} */ s) => [...s.matchAll(/\{(\w+)(?::[^}]+)?\}/g)].map((m) => m[1]).sort();
const bodyOf = (/** @type {{ title: string, body: string | string[], math?: string }} */ f) => [f.title, ...(Array.isArray(f.body) ? f.body : [f.body]), f.math || ''].join('\n');

// Findings that no finite matrix can produce: they are safety nets, kept in case the reasoning
// that rules them out has a hole. (A perspective matrix whose near plane is in front of the camera
// always has its far plane beyond it; three independent rows always meet in one point.)
const DEFENSIVE = new Set(['proj.far-not-beyond-near', 'cam.no-position']);

test('English and Korean have the same messages, with the same blanks', () => {
  assert.deepEqual(Object.keys(ko.messages).sort(), Object.keys(en.messages).sort());
  assert.deepEqual(Object.keys(ko.findings).sort(), Object.keys(en.findings).sort());
  assert.deepEqual(Object.keys(ko.ui).sort(), Object.keys(en.ui).sort());
  for (const id of Object.keys(en.messages)) assert.deepEqual([...new Set(holes(ko.messages[id]))], [...new Set(holes(en.messages[id]))], `message ${id}`);
  for (const id of Object.keys(en.findings)) {
    assert.deepEqual([...new Set(holes(bodyOf(ko.findings[id])))], [...new Set(holes(bodyOf(en.findings[id])))], `finding ${id}`);
    assert.equal(!!ko.findings[id].math, !!en.findings[id].math, `finding ${id}: math in both or neither`);
  }
});

test('every id written in the source exists in the language files', () => {
  const src = readdirSync(new URL('../src/', import.meta.url)).filter((f) => f.endsWith('.js'));
  for (const file of src) {
    const text = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    for (const m of text.matchAll(/\bmsg\(\s*'([^']+)'/g)) assert.ok(m[1] in en.messages, `${file}: message ${m[1]}`);
    for (const m of text.matchAll(/\bfinding\(\s*'([^']+)'/g)) assert.ok(m[1] in en.findings, `${file}: finding ${m[1]}`);
    for (const m of text.matchAll(/\brow\(\s*'([^']+)'/g)) assert.ok(m[1] in en.messages, `${file}: row label ${m[1]}`);
    for (const m of text.matchAll(/\bblock\(\s*(?:'[^']*'|`[^`]*`)\s*,\s*'([^']+)'/g)) assert.ok(m[1] in en.messages, `${file}: block title ${m[1]}`);
  }
});

const reports = CASES.map((c) => ({ name: c.name, report: c.run() }));

test('every sentence the diagnoses need is there, in both languages, with every blank filled', () => {
  for (const { name, report } of reports) {
    const ids = idsIn(report);
    for (const id of ids.messages) { assert.ok(id in en.messages, `${name}: message ${id} (en)`); assert.ok(id in ko.messages, `${name}: message ${id} (ko)`); }
    for (const f of report.findings) {
      assert.ok(f.id in en.findings, `${name}: finding ${f.id}`);
      for (const key of holes(bodyOf(en.findings[f.id]))) assert.ok(key in f.p, `${name}: finding ${f.id} is not given {${key}}`);
    }
    for (const lang of ['en', 'ko']) {
      const out = JSON.stringify(spell(report, lang));
      assert.ok(!/\{\w+(?::[^}]+)?\}/.test(out.replace(/"data":.*$/s, '').replace(/"(?:fix|code)":\[.*?\]/gs, '')), `${name} (${lang}): a blank was left unfilled`);
      assert.ok(!/undefined|\[object Object\]/.test(out.replace(/"data":.*$/s, '')), `${name} (${lang}): a value was not written out`);
    }
  }
});

test('every finding in the language files is produced by some input', () => {
  const made = new Set(reports.flatMap((r) => r.report.findings.map((f) => f.id)));
  const never = Object.keys(en.findings).filter((id) => !made.has(id) && !DEFENSIVE.has(id));
  assert.deepEqual(never, [], 'findings no test input produces');
});

test('no message in the language files is unused', () => {
  const src = ['../src/', '../web/'].flatMap((dir) => readdirSync(new URL(dir, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => readFileSync(new URL(dir + f, import.meta.url), 'utf8'))).join('\n');
  const used = new Set(reports.flatMap((r) => [...idsIn(r.report).messages]));
  const unused = Object.keys(en.messages).filter((id) => !used.has(id) && !src.includes(`'${id}'`) && !src.includes(`${id.slice(0, id.lastIndexOf('.') + 1)}\${`));
  assert.deepEqual(unused, []);
});

test('Korean particles follow the sound of the value', () => {
  assert.equal(josa('45', '을'), '를');     // 사십오를
  assert.equal(josa('100', '을'), '을');    // 백을
  assert.equal(josa('0.1', '이'), '이');    // 영 점 일이
  assert.equal(josa('2', '이'), '가');      // 이가
  assert.equal(josa('(2, 2, 2)', '이'), '가');
  assert.equal(josa('NaN', '으로'), '으로'); // 난으로
  assert.equal(josa('∞', '으로'), '로');
  assert.equal(josa('7', '으로'), '로');     // 칠로
  assert.equal(josa('3', '으로'), '으로');   // 삼으로
  assert.equal(josa('−1 … 1 (OpenGL 방식)', '으로'), '으로');
  assert.equal(josa('Unreal Engine', '은'), '은');
  assert.equal(josa('Unity', '은'), '는');
  assert.equal(josa('Metal', '으로'), '로');
  assert.equal(josa('뒷면 제거', '이라서'), '라서');
  assert.equal(josa('꺼짐', '이라서'), '이라서');
  assert.equal(koreanEnding('58.31°'), '');
  const t = translator('ko');
  assert.match(t.finding({ id: 'proj.fov-degrees', level: 'error', p: { deg: '45', got: '58.31°', flipped: null }, code: [] }).body[0], /45를 라디안으로/);
  assert.match(t.finding({ id: 'proj.fov-degrees', level: 'error', p: { deg: '60', got: '120°', flipped: null }, code: [] }).body[0], /60을 라디안으로/);
});

test('the language follows the locale', () => {
  assert.equal(pickLanguage('ko-KR'), 'ko');
  assert.equal(pickLanguage('ko_KR.UTF-8'), 'ko');
  assert.equal(pickLanguage('en-US'), 'en');
  assert.equal(pickLanguage(undefined), 'en');
  assert.equal(translator('xx').lang, 'en');
  assert.equal(translator('ko').ui('checks'), '점검 결과');
});
