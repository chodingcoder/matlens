# matlens

**English** · [한국어](README.ko.md)

Paste the numbers from your debugger — a 4×4 matrix, a quaternion, three angles — and matlens tells you what they are, what is wrong with them, and why your object is not on screen. For people who write 3D code in three.js, Unity, Unreal, Blender, Godot, OpenGL, DirectX or Roblox.

[![CI](https://github.com/chodingcoder/matlens/actions/workflows/ci.yml/badge.svg)](https://github.com/chodingcoder/matlens/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

![matlens in a browser: a view matrix and a projection matrix are pasted in, the page says the point is behind the camera, shows the camera and the point in a 3D picture that turns, and says that inverting the view matrix would put the point at pixel 640, 360](docs/demo.gif)

## Quick start

With Node.js 22 or later:

```bash
npx matlens "1.008332, 0, 0, 0, 0, 1.792591, 0, 0, 0, 0, -1.002002, -1, 0, 0, -0.2002002, 0" --from opengl
```

> Not on npm yet: `npx github:chodingcoder/matlens "…"` runs the same command straight from this repository.

Those sixteen numbers are a projection matrix that looks fine and draws a strangely stretched picture. This is the whole answer:

```text
A perspective projection matrix
✖ Something is wrong with these numbers.

  · Read with the translation in the last four numbers (13, 14 and 15): column by column as
    OpenGL and three.js store a matrix, or row by row as DirectX and Unreal write one — that
    is how OpenGL / GLM writes a matrix.
  · The numbers are written to a limited number of digits, so each is taken as accurate to
    ±5e-7.

The matrix, as it multiplies a column vector
  [ 1.0083       0       0        0 ]
  [      0  1.7926       0        0 ]
  [      0       0  −1.002  −0.2002 ]
  [      0       0      −1        0 ]

The projection
  field of view, vertical    58.31°
  field of view, horizontal  89.52°
  aspect ratio               1.778   (16:9)
  near plane                 0.1
  far plane                  100
  depth range                −1 … 1 (OpenGL style)
  camera looks down          −Z (right-handed style: OpenGL, three.js, Blender)

Depth precision, 24-bit depth buffer
  at distance 1    surfaces closer together than 6e-7 look the same
  at distance 10   surfaces closer together than 0.00006 look the same
  at distance 100  surfaces closer together than 0.006 look the same

Checks
  ✖ Problem  The field of view was given in degrees to a function that wants radians
      This matrix is exactly what comes out when 45 is passed as radians. 45 radians is many
      times round the circle; what is left over gives a field of view of 58.31°.
      Convert the angle to radians where the matrix is built.
      Fix · OpenGL / GLM (C++)
        glm::perspective(glm::radians(45.0f), aspect, zNear, zFar);
  • Note  The depth range is a judgement call
      Read as −1 … 1 (OpenGL style). The same numbers are also a valid projection for 0 … 1
      (Direct3D, Vulkan, Metal, WebGPU), with near 0.1998 and far 100. matlens picks the
      reading whose near plane is a round number. Name the graphics API (--api) to settle
      it.

The working behind this:  matlens … --math
The same numbers as code:  matlens … --code
```

Prefer a page with a 3D picture? `npx matlens open` shows the same answer in your browser, or use the hosted page: **<https://chodingcoder.github.io/matlens/>**. Nothing you type there leaves your browser.

## What it does

### 1. Says what the numbers are

```bash
npx matlens "0.1830, 0.6830, 0.1830, 0.7230" --from unity
```

A 4×4, 3×4 or 3×3 matrix, a quaternion, three Euler angles or a point. matlens works out whether a matrix is a model matrix, a view matrix, a projection or a whole camera, and takes it apart: position, rotation, scale, field of view, near and far plane, where the camera is and what it looks at. Then it checks it. For the quaternion above:

```text
Checks
  ⚠ Warning  Its length is 1.027714, not 1
      Off by 0.028. A rotation quaternion must have length 1. One that does not makes
      objects grow or shrink (by the square of the length) in code that does not
      renormalize. Small errors build up when quaternions are multiplied or blended every
      frame: normalize afterwards.
      Fix · Unity (C#)
        q = Quaternion.Normalize(q);   // or q.Normalize();
```

You do not have to tidy the text first. Paste what `Debug.Log`, `console.log`, `print()` or a debugger window gave you: tabs, brackets, labels and all. From the shape of the text matlens can usually tell which engine it came from and how the numbers are laid out. [The full list of forms it recognises](docs/CONVENTIONS.md#text-matlens-recognises) has an example of each.

Some of the things it catches:

- a matrix written row by row and handed to an API that reads columns, or the reverse
- degrees passed where radians are expected, in a field of view or in rotation angles
- a quaternion that is no longer unit length, or with `w` in the wrong place
- a rotation that has drifted, shear from a stretched parent, a mirrored matrix that turns the model inside out
- uneven scale that needs a separate matrix for normals
- an OpenGL projection used on Direct3D, Vulkan, Metal or WebGPU, and Vulkan's upside-down picture
- a near plane so small that far surfaces flicker, with the depth precision in numbers
- an aspect ratio that does not match the viewport
- three angles that mean a different rotation in every engine

In all it knows about a hundred different findings, each with an explanation and, where there is one, a fix in your engine's code.

### 2. Follows a point to the screen

"Nothing is drawn" has a short list of causes, and all of them are in the matrices. Give matlens the matrices and one point that should be visible:

```bash
npx matlens trace --from three --viewport 1280x720 --point "0 0.5 0" \
  --projection "1.206285, 0, 0, 0, 0, 2.144507, 0, 0, 0, 0, -1.002002, -1, 0, 0, -0.2002002, 0" \
  --view "0.8944272, 0, -0.4472136, 0, -0.09759001, 0.9759001, -0.19518, 0, 0.4364358, 0.2182179, 0.8728716, 0, 3, 2, 6, 1"
```

```text
The point is not on screen
✖ Something is wrong with these numbers.

  · view matrix: read with the translation in numbers 13, 14 and 15 (the last four) (as
    told).
  · projection matrix: read with the translation in numbers 13, 14 and 15 (the last four)
    (as told).
  · No graphics API was named, so depth is clipped to −1 … 1 (OpenGL style): the range the
    projection itself was made for.

Where the point goes
  in the world             (0, 0.5, 0, 1)
  in the camera's space    (2.9512, 2.488, 5.9024, 1)   (× view)
  clip space (x, y, z, w)  (3.56, 5.3354, -6.1144, -5.9024)   (× projection)
  seen from the camera     5.902 behind, 2.951 to the right, 2.488 up

Checks
  ✖ Problem  The point is behind the camera
      It is on the wrong side of the camera by 5.902, so it cannot be drawn.
      If it should be in front: the view matrix may be the camera's own world matrix rather
      than its inverse, or the projection looks down the opposite Z axis from the view
      matrix (a right-handed projection with a left-handed view, or the reverse).
  ⚠ Warning  It would be on screen if the view matrix were inverted
      With that one change the point is on screen at pixel (640, 360). What was passed as
      the view matrix looks like the camera's own position and rotation in the world. The
      view matrix is the inverse of that: it moves the world the opposite way.
      Fix · three.js
        // the view matrix is the INVERSE of the camera's world matrix
        camera.updateMatrixWorld();
        const view = camera.matrixWorldInverse;   // not camera.matrixWorld
  ⚠ Warning  It would be on screen if the projection looked down the other Z axis
      With that one change the point is on screen at pixel (1026, 34.58). The view matrix
      puts the scene on one side of the camera and the projection looks at the other: a
      right-handed view matrix (camera looks down −Z) with a left-handed projection (+Z), or
      the reverse. Use the pair that belongs together: lookAtRH with perspectiveRH, or
      lookAtLH with perspectiveLH.

The working behind this:  matlens … --math
```

matlens does not only report where the point went. It tries the usual mistakes for you — a matrix transposed, a view matrix that was never inverted, a projection for the other handedness, the wrong depth range — and tells you which single change would bring the point back, and to which pixel.

`--mvp` takes one combined matrix. `--model` adds a model matrix. `--triangle "0 0 0" "1 0 0" "0 1 0"` follows three corners and says whether back-face culling removes the triangle. When you give the separate matrices *and* the combined one, matlens checks that the product was multiplied in the right order.

### 3. Carries numbers between engines

```bash
npx matlens convert "1 2 3" --from blender --to unity
```

```text
Blender → Unity
✔ Nothing wrong was found.

  · Converted so that models keep facing forward: each engine's front, up and right land on
    the other's.

In Unity
  position  (-1, 3, -2)

The other way: keeping the view into the scene  (Other reading)
  position  (1, 3, 2)
  axes      (x, y, z) → (x, z, y)

How the axes were swapped
  axes        (x, y, z) → (−x, z, −y)
  check       up +Z → +Y · front −Y → +Z · right −X → +X
  handedness  changes: right-handed → left-handed
```

The output continues with the checks. Points, directions, quaternions, Euler angles, whole matrices, cameras and lights, between any two of the nine engines; and projection matrices between graphics APIs (`--from opengl --to vulkan --as projection`). Axes, handedness and units are handled together, and when there are two correct ways to convert, both are shown.

## Four ways to use it

All four are the same code underneath, so they give the same answer.

### In a browser

```bash
npx matlens open
```

or <https://chodingcoder.github.io/matlens/>. Three tabs — Explain, Trace, Convert — with eighteen worked examples to click, and a 3D picture of the answer that you can turn with the mouse or the arrow keys. The page:

- sends nothing anywhere. Once it has loaded it makes no requests at all: its content-security policy forbids them, and a check in a real browser confirms that the policy holds.
- keeps what you typed in the address, after the `#`. Copy the address and the link shows the same answer to someone else. That part of an address is not sent to the server.
- works in a light and a dark theme, on a phone, and in English and Korean.

![The Explain tab: sixteen numbers recognised as a whole camera, projection × view, with the camera drawn in 3D and its position, field of view and near and far planes listed](docs/explain.png)

<p>
  <img src="docs/light.png" width="66%" alt="The light theme, showing a projection whose near plane is too small, with the depth precision in numbers">
  <img src="docs/phone.png" width="24%" alt="The same page on a phone-sized screen">
</p>

### In a terminal

```bash
npx matlens "<numbers>"                      # explain
npx matlens --paste                          # explain what is on the clipboard
some-program | npx matlens                   # numbers from a pipe
npx matlens @matrix.txt --from unreal        # numbers from a file
npx matlens trace --mvp "<16 numbers>" --point "0 0 0" --viewport 1920x1080
npx matlens convert "0 0.3826834 0 0.9238795" --from unity --to unreal
npx matlens engines                          # the conventions matlens uses
```

Add `--math` to see the working, `--code unity,unreal` to get the numbers written as code, and `--json` for the whole report as data. `--check` makes the command exit with status 1 when a problem is found, for use in a script or in CI.

### In your own code

```bash
npm install matlens
```

```js
import { explain, trace, convert, toText } from 'matlens';

const report = explain('0.1830, 0.6830, 0.1830, 0.7230', { from: 'unity' });

report.findings.map((f) => [f.level, f.id]);   // [['warn', 'quat.not-unit']]
report.data.quat.length;                       // 1.027714
console.log(toText(report));                   // the same text the command prints

convert('1 2 3', { from: 'blender', to: 'unity' }).data.converted.position;   // [-1, 3, -2]
```

A report is plain data: what the numbers are, the values taken out of them, and the findings, each with an id, a level and the numbers behind it. Sentences are written out only when you ask (`toText`, `toJSON`), in English or Korean. The arithmetic is exported too — `decomposeAffine`, `readPerspective`, `convertMatrix`, `rotation`, `linalg` — and TypeScript declarations are included. Nothing else is installed with it.

### From an AI assistant

Language models are unreliable at matrix arithmetic. `matlens mcp` is a Model Context Protocol server that lets an assistant ask instead of guessing:

```bash
claude mcp add matlens -- npx -y matlens mcp     # Claude Code
codex mcp add matlens -- npx -y matlens mcp      # Codex
```

For Claude Desktop, Cursor and other apps that take a JSON entry:

```json
{
  "mcpServers": {
    "matlens": { "command": "npx", "args": ["-y", "matlens", "mcp"] }
  }
}
```

It offers four tools: `explain_numbers`, `trace_point`, `convert_between_engines` and `list_conventions`. Then you can paste a matrix into the chat and ask "why is my mesh invisible?"

## Options

| Option | What it does |
|---|---|
| `--from <engine>` | where the numbers come from: `unity`, `unreal`, `blender`, `three`, `gltf`, `godot`, `opengl`, `directx`, `roblox` |
| `--to <engine>` | for `convert`: where they are going. A graphics API when converting a projection |
| `--api <api>` | the graphics API a projection is used with: `opengl` (also WebGL), `directx`, `vulkan`, `metal`, `webgpu` |
| `--as <kind>` | what the numbers are, when you know: `model`, `view`, `projection`, `mvp`, `quaternion`, `euler`, `point`, `direction`. For `convert` also `camera` and `light` |
| `--layout row\|column` | `row`: the translation is numbers 4, 8, 12. `column`: it is numbers 13, 14, 15 |
| `--unit deg\|rad` | the unit of angles |
| `--quat-order xyzw\|wxyz` | which number of a quaternion is `w` |
| `--euler-order XYZ` | the order of three angles, by the engine's own name for it |
| `--viewport 1920x1080` | the size of the picture: gives pixels in a trace, and checks a projection's aspect ratio |
| `--mode front\|look` | for `convert`: keep models facing forward (default), or keep the view into the scene |
| `--front-face ccw\|cw`, `--cull back\|front\|none` | for `trace --triangle`: the culling set-up, when it is not the API's default |
| `--math` | show the working behind each value |
| `--code [engines\|all]` | write the numbers as code: `--code`, `--code unity,unreal`, `--code all` |
| `--json` | the report as JSON |
| `--check` | exit with status 1 when a problem is found |
| `--lang en\|ko` | the language of the answer. Default: your system's |
| `--no-color`, `--ascii`, `--width <n>` | plain output for logs and narrow terminals |
| `--port <n>`, `--no-open` | for `open`: the port to serve on, and do not open a browser |

Most of the time none of them is needed. When matlens has to guess — is this row-major? which of the four numbers is `w`? — it says so, says how sure it is, and shows the other reading.

## Which convention does each engine use?

| Engine | Handed | Up | Quaternion | Three angles | Translation, as printed |
|---|---|---|---|---|---|
| Unity | left | +Y | x, y, z, w | ZXY · degrees | numbers 4, 8, 12 |
| Unreal Engine | left | +Z | x, y, z, w | Pitch, Yaw, Roll · degrees | numbers 13, 14, 15 |
| Blender | right | +Z | w, x, y, z | XYZ · radians | numbers 4, 8, 12 |
| three.js | right | +Y | x, y, z, w | XYZ · radians | numbers 13, 14, 15 |
| Godot | right | +Y | x, y, z, w | YXZ · radians | numbers 13, 14, 15 |

[docs/CONVENTIONS.md](docs/CONVENTIONS.md) has all nine engines and the graphics APIs, the rotation formula each engine uses, and a link to the documentation or source file behind every entry. It is also plain about how each entry was checked: three.js was run, the others were read.

## What has been tested

- **298 automated tests** pass, run on Windows here. The arithmetic is compared number by number with **three.js**, **gl-matrix** and **SciPy** (288 rotations covering every Euler order).
- The tests hold the documentation to the program. The convention tables, the rotation formulas and every example of printed text in `docs/CONVENTIONS.md` are checked against what the code does, and the output shown in this README is compared with what the commands print.
- **The web page was driven in a real, hidden Chrome**: all eighteen examples in both languages, the 3D picture with keyboard, wheel and drag, links that reproduce an answer, a phone-sized screen, and that no request goes to any other computer. 32 checks.
- The package was packed, installed into an empty folder and used from there, including from a TypeScript program.
- **A real AI assistant used it.** Codex, given that installed package as an MCP server, called `trace_point`, `explain_numbers` and `convert_between_engines` by itself and answered correctly. For the trace above it said: use `camera.matrixWorldInverse`, and the point then appears at pixel (640, 360).

What has **not** been checked:

- **Unity, Unreal, Blender, Godot and Roblox were never run.** Their conventions were read from their documentation and source code, not confirmed inside the engines. If matlens reads your engine's numbers wrongly, that is the most likely reason, and a bug report with the engine's version and the printed numbers will fix it.
- macOS and Linux have not been tried by hand. The CI workflow runs the tests on Linux and Windows once the repository is on GitHub; macOS is a manual run.
- The web page was tried in Chrome only, not in Firefox or Safari, and not on a real phone (a phone-sized window in desktop Chrome).
- Of AI apps, only Codex was tried. Claude Desktop, Claude Code and Cursor were not; for them the MCP server is covered only by a test program that speaks the protocol.
- Copy buttons were checked for reacting, not for what lands on the clipboard: a hidden browser has none.

## How it works

Every number is put into one internal form first: a 4×4 matrix written row by row that multiplies column vectors, a quaternion as (x, y, z, w), angles in radians. The reader (`src/parse.js`) recognises the text; `src/spaces.js` holds what each engine means by its numbers; the rest is ordinary linear algebra in plain JavaScript with no dependencies. A report is built as data — ids and numbers, not sentences — and turned into English or Korean at the very end, which is why the command, the page, the library and the MCP server cannot disagree.

Numbers copied from a debugger are rounded, so matlens estimates how many digits it was given and scales its tolerances to that. A matrix printed to five decimals is not reported as "not orthogonal" because of the sixth.

## Development

```bash
git clone https://github.com/chodingcoder/matlens.git
cd matlens
npm install
npm run check
```

`npm run check` type-checks the code and runs all tests. `npm run check:browser` drives the page in a hidden Chrome or Edge (set `CHROME_PATH` if it is somewhere unusual) and, with `-- --shots`, takes the pictures in `docs/` again. The moving picture at the top is recorded the same way, by `node scripts/make-demo.mjs` and `scripts/make-gif.py`. There is no build step: the page loads the files in `src/` as they are. After changing a function's signature, run `npm run types` to refresh the declarations in `types/`.

[CONTRIBUTING.md](CONTRIBUTING.md) has the layout of the code and how to add an engine, a printed format or a check. If you have Unity, Unreal, Blender, Godot or Roblox open, the most useful contribution is a transform you know, printed by the engine: see the top of that file.

## License

[MIT](LICENSE)
