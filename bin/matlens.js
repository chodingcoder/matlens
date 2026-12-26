#!/usr/bin/env node
// @ts-check
import { main } from '../src/cli.js';

main(process.argv.slice(2)).then(
  (code) => { process.exitCode = code; },
  (err) => {
    process.stderr.write(`matlens: ${err && err.stack ? err.stack : err}\n`);
    process.exitCode = 70;
  },
);
