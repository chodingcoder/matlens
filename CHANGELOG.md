# Changelog

## 0.1.0 — 2026-12-23

First release.

- `matlens "<numbers>"` says what a 4×4, 3×4 or 3×3 matrix, a quaternion, three Euler angles or a point is: a model, view or projection matrix or a whole camera, taken apart into position, rotation, scale, field of view, near and far plane. It lists what is wrong with the numbers, with a fix in the engine's own code.
- `matlens trace` follows a point or a triangle through the model, view and projection matrices to its pixel, and says why it is not on screen: behind the camera, outside an edge, past the far plane, culled. It tries the common mistakes for you (a matrix transposed, a view matrix not inverted, a projection for the other handedness, the wrong depth range) and says which single change would bring the point back.
- `matlens convert` carries a point, a direction, a rotation, a matrix, a camera or a projection between Unity, Unreal Engine, Blender, three.js, glTF, Godot, OpenGL, DirectX and Roblox, and between graphics APIs. When there are two correct ways to convert, it shows both.
- Reads what debuggers and consoles print, without tidying: Unity's `Debug.Log`, Unreal's `ToString`, Blender's and NumPy's `print`, three.js objects from the browser console, Godot's `[X: …, Y: …, Z: …, O: …]`, `glm::to_string`, GLSL and HLSL constructors, a Roblox `CFrame`, glTF JSON. The shape of the text tells it the engine and the layout.
- `matlens open` shows the same answers in a web page with a 3D picture you can turn. The page works without a network, sends nothing anywhere, and keeps your numbers in the address so a link reproduces the answer.
- `matlens mcp` is a Model Context Protocol server, so an AI assistant can ask instead of doing matrix arithmetic in its head.
- `import { explain, trace, convert } from 'matlens'` gives the same reports as data, with TypeScript declarations.
- English and Korean. Plain sentences first; `--math` shows the working and `--code` writes the numbers as code for ten engines and libraries.
- The conventions of every engine are written down, with sources, in `docs/CONVENTIONS.md`. three.js, gl-matrix and SciPy were run to check the arithmetic; the other engines were read, not run.
- No runtime dependencies.
