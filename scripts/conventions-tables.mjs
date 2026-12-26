// @ts-check
// The two tables in docs/CONVENTIONS.md, built from the same data the program uses
// (src/spaces.js), so the document cannot drift from the code without a test noticing.
//
//   node scripts/conventions-tables.mjs          print both tables
//   node scripts/conventions-tables.mjs --write  put them into docs/CONVENTIONS.md
//
// test/docs.test.js checks that the document holds exactly these tables.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SPACES, APIS } from '../src/spaces.js';

/** '+y' → '+Y', '-z' → '−Z' */
const axis = (/** @type {string} */ a) => (a[0] === '+' ? '+' : '−') + a[1].toUpperCase();

/** @param {string[][]} rows */
const table = (rows) => [
  `| ${rows[0].join(' | ')} |`,
  `|${rows[0].map(() => '---').join('|')}|`,
  ...rows.slice(1).map((r) => `| ${r.join(' | ')} |`),
].join('\n');

export function engineTable() {
  const rows = [['Engine', '`--from`', 'Handed', 'Up', 'A model faces', 'A camera looks along its own', '1 unit', 'Quaternion', 'Three angles', 'Vectors', 'Translation, as printed']];
  for (const s of Object.values(SPACES)) {
    rows.push([
      s.name,
      `\`${s.id}\``,
      s.hand,
      axis(s.up),
      axis(s.front),
      axis(s.camera.look),
      s.unitName === 'unit' ? 'not fixed' : s.meters === 1 ? '1 m' : `${s.meters} m (${s.unitName})`,
      s.quat.split('').join(', '),
      s.euler ? `${s.euler.native} · ${s.euler.unit === 'deg' ? 'degrees' : 'radians'}` : '—',
      s.vectors,
      s.printed === 'as-written' ? 'numbers 4, 8, 12' : 'numbers 13, 14, 15',
    ]);
  }
  return table(rows);
}

export function apiTable() {
  const rows = [['API', '`--api`', 'Depth in clip space', '+Y in clip space is the', 'Front face by default', 'Culling by default']];
  for (const a of Object.values(APIS)) {
    rows.push([
      a.name,
      `\`${a.id}\``,
      (a.depth === 'gl' ? '−w … w' : '0 … w') + (a.reversed ? ', reversed (near = 1)' : ''),
      a.ndcY === 'up' ? 'top of the picture' : 'bottom of the picture',
      a.frontFace === 'ccw' ? 'counter-clockwise' : a.frontFace === 'cw' ? 'clockwise' : 'none: you have to set it',
      a.cull,
    ]);
  }
  return table(rows);
}

/** The text between `<!-- name:start -->` and `<!-- name:end -->`. */
export function section(/** @type {string} */ doc, /** @type {string} */ name) {
  const m = new RegExp(`<!-- ${name}:start -->\\n([\\s\\S]*?)\\n<!-- ${name}:end -->`).exec(doc);
  return m ? m[1] : null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--write')) {
    const file = new URL('../docs/CONVENTIONS.md', import.meta.url);
    let doc = readFileSync(file, 'utf8');
    for (const [name, text] of /** @type {[string, string][]} */ ([['engines', engineTable()], ['apis', apiTable()]])) {
      if (section(doc, name) === null) throw new Error(`docs/CONVENTIONS.md has no <!-- ${name}:start --> … <!-- ${name}:end --> block`);
      doc = doc.replace(new RegExp(`(<!-- ${name}:start -->\\n)[\\s\\S]*?(\\n<!-- ${name}:end -->)`), (_, a, b) => a + text + b);
    }
    writeFileSync(file, doc);
    console.log('docs/CONVENTIONS.md updated');
  } else {
    console.log(engineTable());
    console.log();
    console.log(apiTable());
  }
}
