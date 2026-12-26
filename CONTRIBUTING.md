# Contributing to matlens

Thanks for helping. matlens has one promise: **paste the numbers, and get a true answer in plain words**. The changes that help most are the ones that make an answer truer: a report from inside a real engine, a printed format it does not recognise yet, a mistake it does not catch yet.

## The most useful thing you can send

matlens's knowledge of Unity, Unreal, Blender, Godot and Roblox was **read** from their documentation and source code; only three.js, gl-matrix and SciPy were actually run (see [docs/CONVENTIONS.md](docs/CONVENTIONS.md)). If you have one of those engines open:

1. Print a transform you know: an object at (5, 2, −3), turned 30° about its up axis.
2. Paste what the engine printed into matlens.
3. If the answer is wrong, or the text is not recognised, [open an issue](https://github.com/chodingcoder/matlens/issues/new/choose) with the engine version and the printed text. If the answer is right, an issue saying so, with the printed text, is welcome too: it becomes a test.

## Setup

```bash
git clone https://github.com/chodingcoder/matlens.git
cd matlens
npm install
npm run check
```

`npm run check` type-checks the code (JSDoc types, checked by TypeScript) and runs all tests. `npm run check:browser` drives the page in a hidden Chrome or Edge. There is no build step.

```bash
node bin/matlens.js "1 0 0 0  0 1 0 0  0 0 1 0  5 2 -3 1"
node bin/matlens.js open
```

## Project layout

| Path | What it does |
|---|---|
| `src/parse.js` | Reads pasted text: which numbers, and what the shape of the text says about where it came from |
| `src/reading.js` | Decides which way round sixteen numbers were written |
| `src/spaces.js` | **What each engine and graphics API means by its numbers.** The one place conventions live |
| `src/linalg.js`, `src/rotation.js`, `src/affine.js`, `src/projection.js`, `src/camera.js` | The arithmetic: plain arrays, no dependencies |
| `src/trace.js`, `src/convert.js` | Following a point to a pixel; moving numbers between engines |
| `src/explain*.js` | Turn the arithmetic into a report: what it is, values, findings |
| `src/report.js` | The shape of a report. Reports hold ids and numbers, never sentences |
| `src/lang/en.js`, `src/lang/ko.js` | Every sentence, in English and Korean |
| `src/codegen.js` | The same numbers, and the fixes, as code for each engine |
| `src/render-text.js`, `src/scene.js` | A report as terminal text; a report as a 3D picture |
| `src/cli.js`, `src/mcp.js`, `src/serve.js` | Node only: the command, the MCP server, the local page server |
| `web/` | The page: plain HTML, CSS and JavaScript that import `src/` as it is |
| `types/` | TypeScript declarations, generated from the JSDoc by `npm run types` and committed |
| `docs/CONVENTIONS.md` | Every convention, with its source. Its tables are generated from `src/spaces.js` |

Inside matlens everything is in one form: a 4×4 matrix is sixteen numbers written row by row that multiplies column vectors, a quaternion is (x, y, z, w), angles are radians. Conversion to and from an engine's own form happens at the edges, in `src/spaces.js` and the explainers.

## Adding things

**A printed format.** Add the recognition to `src/parse.js`, an example of the printed text to the "Text matlens recognises" section of `docs/CONVENTIONS.md` (as a fenced block whose tag is the format's name), and a case to `test/parse.test.js`. `test/docs.test.js` then checks that the example in the document is recognised as that format.

**An engine or a convention.** Edit `src/spaces.js`, run `node scripts/conventions-tables.mjs --write` to refresh the tables in the document, and add the source (a link to the engine's documentation, or the path of the source file) to "Where each answer came from". Say honestly whether you ran it or read it.

**A finding** (something matlens notices). Emit it from the explainer with an id, a level and the numbers behind it; add its title and body to **both** `src/lang/en.js` and `src/lang/ko.js` (a test fails if one is missing); add a fix to `src/codegen.js` if there is one; add a test with numbers that trigger it and numbers that must not.

**An example on the page.** Add it to `web/examples.js` with the finding ids it must produce; the tests and the browser check then run it.

## The pictures in docs/

They are recorded from the real page, not drawn.

```bash
npm run check:browser -- --shots                              # the still pictures
node scripts/make-demo.mjs                                    # frames for the moving one
python scripts/make-gif.py docs/.demo-frames/en docs/demo.gif
python scripts/make-gif.py docs/.demo-frames/ko docs/demo.ko.gif
```

The gif needs Python with Pillow (`pip install pillow`). The frames are kept in `docs/.demo-frames`, which is not committed.

## Pull requests

- Run `npm run check` before you push, and `npm run types` if you changed what a function takes or returns.
- No runtime dependencies, and no build step for the page.
- A convention needs a source. "I ran it in version X and it printed this" is the best source there is.
- When matlens has to guess, it must say that it guessed, how sure it is, and what the other reading would be.
- Sentences are for someone in the middle of debugging: what the numbers are, what is wrong, what to change. Plain words, in both languages.
- If the README shows output that your change alters, the README tests will tell you; paste the new output in.
