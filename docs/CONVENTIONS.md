# The conventions matlens uses

Every 3D program answers the same handful of questions differently: which way is up, which way a
model faces, whether a matrix is written row by row or column by column, whether a quaternion
starts with `w`. matlens can only explain your numbers if it gets those answers right, so this
page writes down every answer it uses and where the answer came from.

**How each answer was checked**

- **Run** — the engine's own code was executed in this project's tests and its output compared with
  matlens, number by number. That is true of **three.js**, **gl-matrix** and **SciPy** only.
- **Read** — the answer was taken from the project's official documentation or source code.
  That is true of **Unity, Unreal Engine, Blender, Godot, Roblox, DirectXMath, GLM** and of the
  graphics APIs. None of them was run. Nobody opened Unity or Blender to confirm a number.

The reading was done on 22 and 23 December 2026. If your engine disagrees with this page,
the page is what is wrong: please open an issue with the engine's version and the numbers it printed.

## Words used on this page

- **Column vectors / row vectors.** A matrix "multiplies column vectors" when a point is transformed
  as `M · p`, and "row vectors" when it is `p · M`. The two are transposes of each other, which is
  why the same sixteen numbers can mean two different things.
- **Translation, as printed.** Count the sixteen numbers in the order the engine prints or stores
  them. If the position sits at numbers 4, 8 and 12, the engine shows a column-vector matrix row by
  row. If it sits at numbers 13, 14 and 15, it shows either a column-vector matrix column by column
  (OpenGL, three.js) or a row-vector matrix row by row (DirectX, Unreal). Those last two are the
  same sixteen numbers, and matlens reads them the same way.
- **A model faces.** The direction a character's nose points before it has been rotated.
- **A camera looks along its own.** The direction a camera or light object points before it has
  been rotated. It is often *not* the direction models face.

## Engines

<!-- engines:start -->
| Engine | `--from` | Handed | Up | A model faces | A camera looks along its own | 1 unit | Quaternion | Three angles | Vectors | Translation, as printed |
|---|---|---|---|---|---|---|---|---|---|---|
| Unity | `unity` | left | +Y | +Z | +Z | 1 m | x, y, z, w | ZXY · degrees | column | numbers 4, 8, 12 |
| Unreal Engine | `unreal` | left | +Z | +X | +X | 0.01 m (cm) | x, y, z, w | Pitch, Yaw, Roll · degrees | row | numbers 13, 14, 15 |
| Blender | `blender` | right | +Z | −Y | −Z | 1 m | w, x, y, z | XYZ · radians | column | numbers 4, 8, 12 |
| three.js | `three` | right | +Y | +Z | −Z | not fixed | x, y, z, w | XYZ · radians | column | numbers 13, 14, 15 |
| glTF | `gltf` | right | +Y | +Z | −Z | 1 m | x, y, z, w | — | column | numbers 13, 14, 15 |
| Godot | `godot` | right | +Y | +Z | −Z | 1 m | x, y, z, w | YXZ · radians | column | numbers 13, 14, 15 |
| OpenGL / GLM | `opengl` | right | +Y | +Z | −Z | not fixed | w, x, y, z | — | column | numbers 13, 14, 15 |
| DirectX (DirectXMath) | `directx` | left | +Y | +Z | +Z | not fixed | x, y, z, w | — | row | numbers 13, 14, 15 |
| Roblox | `roblox` | right | +Y | −Z | −Z | 0.28 m (stud) | x, y, z, w | XYZ (CFrame.Angles) · radians | column | numbers 4, 8, 12 |
<!-- engines:end -->

This table is generated from the data the program runs on (`src/spaces.js`), and a test fails if
the two ever differ. Print it yourself with `npx matlens engines`.

Things the table cannot say in one cell:

- **Unity** — a camera *object* looks along its +Z, but the view matrix Unity hands to scripts
  (`Camera.worldToCameraMatrix`) follows OpenGL and looks along −Z. matlens treats a Unity view
  matrix that way.
- **Unreal Engine** — a `FRotator` prints as `P= Y= R=` but its constructor takes Pitch, Yaw, Roll,
  and they turn about Y, Z and X in that order. Pitch and Roll are counted the opposite way round
  from the usual right-hand rule; see the formula below.
- **Blender** — the default *front view* looks along +Y, so a model that faces the viewer faces −Y.
  A camera object looks along its own −Z, as in OpenGL.
- **three.js and OpenGL** — there is no fixed unit. matlens treats one of their units as one metre,
  and shows the factor whenever a conversion changes the scale (three.js → Unreal is × 100).
- **glTF** — the specification says the front of an asset faces +Z. Many tools that write glTF came
  from a −Z-forward world, so real files do not all agree.
- **Godot** — imported models face +Z, while a `Camera3D` and `Node3D.look_at` point −Z.
- **OpenGL / GLM** — the quaternion order shown is how `glm::quat(w, x, y, z)` is *constructed*
  and how `glm::to_string` prints it. GLM's memory layout is a separate matter and depends on the
  version and on `GLM_FORCE_QUAT_DATA_XYZW`.
- **DirectX** — this row is DirectXMath, the C++ library. HLSL shaders default to column-major
  storage, so a matrix copied out of a shader debugger may be laid out the other way.
- **Roblox** — nothing official says "right-handed". It follows from +X right, +Y up and a
  `LookVector` that is −Z. The 28 cm stud is Roblox's own figure for physics.

## Three angles: which rotation they are

"XYZ" does not mean the same rotation everywhere. Written as one formula for a column vector
(`v' = R · v`, so the rightmost turn happens first):

| Engine | You have | The rotation is | Unit |
|---|---|---|---|
| Unity | `transform.eulerAngles` = (x, y, z) | R = Ry(y) · Rx(x) · Rz(z) | degrees |
| Unreal Engine | `FRotator(Pitch, Yaw, Roll)` | R = Rz(Yaw) · Ry(−Pitch) · Rx(−Roll) | degrees |
| Blender | `rotation_euler` = (x, y, z), mode `XYZ` | R = Rz(z) · Ry(y) · Rx(x) | radians |
| three.js | `rotation` = (x, y, z), order `'XYZ'` | R = Rx(x) · Ry(y) · Rz(z) | radians |
| Godot | `rotation` = (x, y, z), order YXZ | R = Ry(y) · Rx(x) · Rz(z) | radians |
| Roblox | `CFrame.Angles(rx, ry, rz)` | R = Rx(rx) · Ry(ry) · Rz(rz) | radians |
| Roblox | `CFrame.fromOrientation(rx, ry, rz)` | R = Ry(ry) · Rx(rx) · Rz(rz) | radians |

Two traps are worth spelling out.

- **Blender's `XYZ` and three.js's `'XYZ'` are opposite.** Blender names the order the turns are
  applied in (X first). three.js names the order of the matrix product (X leftmost, so Z first).
  The same three numbers give two different rotations. matlens tells the two printed forms apart
  (see below) and reads each the way its engine does.
- **Unreal's Pitch and Roll run "backwards".** The formula above reproduces, entry for entry, the
  matrix in Unreal's `FRotationTranslationMatrix`, converted from Unreal's row vectors to the
  column vectors this page uses.

three.js, Blender, Godot and Roblox let you choose another order. Pass it with the engine's own
name for it, for example `--from roblox --euler-order YXZ` for `CFrame.fromOrientation`, and
matlens reads the name the way that engine means it. Unity and Unreal have one order only; if you
name another for them, matlens keeps theirs and tells you it did.

The rotation maths itself — all twelve orders, in both directions, plus quaternions — is compared
with SciPy over 288 cases, and with three.js and gl-matrix, in `test/rotation.test.js`.

## Text matlens recognises

You can paste what a debugger or console printed, without tidying it up. When the text has a
recognisable shape, matlens also learns which engine it came from and how the numbers are laid out,
so you do not need `--from` or `--layout`.

Each block below is one such shape. A test feeds every block to the reader and checks that it is
recognised as the format named in its first line.

**Unity** — `Debug.Log(matrix)` prints four tab-separated lines, row by row. The second block is
the Inspector's debug view and the `m00 … m33` fields.

```text unity-matrix
1.00000	0.00000	0.00000	5.00000
0.00000	1.00000	0.00000	2.00000
0.00000	0.00000	1.00000	-3.00000
0.00000	0.00000	0.00000	1.00000
```

```text unity-fields
m00: 1 m01: 0 m02: 0 m03: 5 m10: 0 m11: 1 m12: 0 m13: 2 m20: 0 m21: 0 m22: 1 m23: -3 m30: 0 m31: 0 m32: 0 m33: 1
```

**Unreal Engine** — `FMatrix::ToString()`, `FRotator::ToString()`, `FQuat::ToString()` and
`FVector::ToString()`.

```text unreal-matrix
[1 0 0 0] [0 1 0 0] [0 0 1 0] [500 200 -300 1]
```

```text unreal-rotator
P=30.000000 Y=45.000000 R=0.000000
```

```text unreal-quat
X=0.000000000 Y=0.000000000 Z=0.382683432 W=0.923879533
```

```text unreal-vector
X=500.000 Y=200.000 Z=-300.000
```

**Blender** — `print()` of a `Matrix`, a `Quaternion` and an `Euler`. The Python console's own
forms, `Matrix(((…), …))`, `Quaternion((w, x, y, z))` and `Euler((x, y, z), 'XYZ')`, are read too.

```text blender-matrix
<Matrix 4x4 (1.0000, 0.0000, 0.0000,  5.0000)
            (0.0000, 1.0000, 0.0000,  2.0000)
            (0.0000, 0.0000, 1.0000, -3.0000)
            (0.0000, 0.0000, 0.0000,  1.0000)>
```

```text blender-quaternion
<Quaternion (w=0.9239, x=0.0000, y=0.0000, z=0.3827)>
```

```text blender-euler
<Euler (x=0.5236, y=0.0000, z=0.7854), order='XYZ'>
```

**three.js** — what the browser console shows for `matrix.elements`, a `Quaternion` and an `Euler`.

```text three-elements
elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 2, -3, 1]
```

```text three-quaternion
Quaternion {_x: 0, _y: 0.3826834, _z: 0, _w: 0.9238795}
```

```text three-euler
Euler {_x: 0.5236, _y: 0.7854, _z: 0, _order: 'XYZ'}
```

**glTF** — a node from the JSON, either as a matrix or as translation, rotation and scale.

```text gltf-matrix
"matrix": [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 2, -3, 1]
```

```text gltf-node
"translation": [5, 2, -3], "rotation": [0, 0.3826834, 0, 0.9238795], "scale": [1, 1, 1]
```

**Godot** — `print()` of a `Transform3D`, a `Basis` and a `Projection`. X, Y, Z (and O or W) are
the *columns*. The constructors `Transform3D(…)`, `Basis(Vector3, Vector3, Vector3)` and
`Projection(Vector4, …)` are read the same way. Godot 4.4 and later print `1.0` where earlier
versions print `1`; both are fine.

```text godot-transform3d
[X: (1.0, 0.0, 0.0), Y: (0.0, 1.0, 0.0), Z: (0.0, 0.0, 1.0), O: (5.0, 2.0, -3.0)]
```

```text godot-basis
[X: (0.0, 0.0, -1.0), Y: (0.0, 1.0, 0.0), Z: (1.0, 0.0, 0.0)]
```

```text godot-projection
[X: (1.299038, 0.0, 0.0, 0.0), Y: (0.0, 1.732051, 0.0, 0.0), Z: (0.0, 0.0, -1.0002, -1.0), W: (0.0, 0.0, -0.10001, 0.0)]
```

**OpenGL** — `glm::to_string` of a matrix and of a quaternion, and GLSL constructors. All of them
list columns.

```text glm-to-string
mat4x4((1.000000, 0.000000, 0.000000, 0.000000), (0.000000, 1.000000, 0.000000, 0.000000), (0.000000, 0.000000, 1.000000, 0.000000), (5.000000, 2.000000, -3.000000, 1.000000))
```

```text glm-quat
quat(0.923880, {0.000000, 0.382683, 0.000000})
```

```text glsl-mat4
mat4(1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 5.0, 2.0, -3.0, 1.0)
```

```text glsl-mat3
mat3(0.0, 0.0, -1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0)
```

**DirectX** — the `_11 … _44` fields of an `XMFLOAT4X4`, and an HLSL constructor. For the HLSL
form matlens does not assume a layout, because HLSL's depends on a compiler setting; it works the
layout out from the numbers and tells you which it chose.

```text directx-fields
_11: 1 _12: 0 _13: 0 _14: 0 _21: 0 _22: 1 _23: 0 _24: 0 _31: 0 _32: 0 _33: 1 _34: 0 _41: 5 _42: 2 _43: -3 _44: 1
```

```text hlsl-float4x4
float4x4(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 2, -3, 1)
```

**Roblox** — the twelve numbers of a `CFrame`: the position, then the rotation row by row.

```text roblox-cframe
CFrame.new(5, 2, -3, 1, 0, 0, 0, 1, 0, 0, 0, 1)
```

**Others** — a NumPy array, a CSS transform, and a quaternion whose four numbers are named.

```text numpy
array([[ 1.,  0.,  0.,  5.],
       [ 0.,  1.,  0.,  2.],
       [ 0.,  0.,  1., -3.],
       [ 0.,  0.,  0.,  1.]])
```

```text css-matrix3d
matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 2, -3, 1)
```

```text named-quat
x: 0, y: 0.3826834, z: 0, w: 0.9238795
```

Bare numbers work as well — sixteen, twelve, nine, four or three of them, separated by spaces,
commas, line breaks or brackets. Then there is nothing in the text to say where they came from, so
matlens works out the layout from the numbers themselves, says how sure it is, and shows the other
reading when there is a real doubt. `--from`, `--layout`, `--as`, `--unit` and `--quat-order`
settle it.

## Graphics APIs

After the projection matrix, a point is in *clip space*. What happens next depends on the graphics
API, not on the engine, and it decides whether a correct-looking matrix draws anything at all.

<!-- apis:start -->
| API | `--api` | Depth in clip space | +Y in clip space is the | Front face by default | Culling by default |
|---|---|---|---|---|---|
| OpenGL / WebGL | `opengl` | −w … w | top of the picture | counter-clockwise | none |
| Direct3D | `directx` | 0 … w | top of the picture | clockwise | back |
| Vulkan | `vulkan` | 0 … w | bottom of the picture | none: you have to set it | none |
| Metal | `metal` | 0 … w | top of the picture | clockwise | none |
| WebGPU | `webgpu` | 0 … w | top of the picture | counter-clockwise | none |
| Unreal Engine | `unreal` | 0 … w, reversed (near = 1) | top of the picture | clockwise | back |
<!-- apis:end -->

Notes:

- **OpenGL** — `glClipControl` can switch OpenGL to 0 … w and to an upper-left origin. matlens
  assumes the default. three.js draws through WebGL and uses the OpenGL row, and it enables
  back-face culling itself (`side: FrontSide`).
- **Vulkan** — +Y pointing *down* is the difference that turns a working OpenGL scene upside down.
  A projection made for OpenGL needs its Y flipped and its depth remapped;
  `matlens convert … --from opengl --to vulkan --as projection` does both.
- **Unreal Engine** is listed here, though it is not an API, because its projection matrices have a
  convention of their own: depth runs from 1 at the near plane to 0 far away.
- **Unity** — script-side matrices (`Camera.projectionMatrix`) follow OpenGL on every platform.
  `GL.GetGPUProjectionMatrix` then rewrites the matrix for the platform it runs on, and may flip Y
  and reverse depth. If your numbers came out of that function or out of a shader, tell matlens the
  real API with `--api`.
- **Godot** — `Projection.create_perspective` builds an OpenGL-style matrix. From Godot 4.3 the
  renderer reverses the depth afterwards. A `Projection` you print in a script is the OpenGL-style
  one.

## Converting between engines

A conversion is one signed swap of axes, `C`, and one ratio of units, `u`:

| What | Formula |
|---|---|
| point | p′ = u · C · p |
| direction | d′ = C · d |
| matrix | M′ = S · M · S⁻¹, with S = u · C |
| quaternion (x, y, z, w) | (x, y, z)′ = det(C) · C · (x, y, z), w′ = w |

There are two honest choices of `C`, because engines disagree both about which way a model faces
and about which way you look into the scene:

- `--mode front` (the default) — a model that faces forward in one engine faces forward in the
  other. Up goes to up, front to front, right to right. This is what you want for assets.
- `--mode look` — what was "into the screen" stays into the screen. Up goes to up, and the default
  viewing direction goes to the default viewing direction.

For some pairs the two agree; when they differ, matlens shows both and says which one it used.
Use one of them for *everything* that has to line up.

Cameras and lights are a special case. The object itself points along a different axis in each
engine (+Z in Unity, −Z in Blender and three.js, +X in Unreal), so `--as camera` and `--as light`
also swap the object's own axes, and the camera ends up looking at the same thing.

The conversion code is checked against three.js in `test/convert.test.js`: a converted matrix,
applied to converted points, must give the converted result of the original. What cannot be checked
without the engines is the table of axes above, which is why its sources are listed below.

## Where each answer came from

Quotations are kept short; follow the link for the full text.

### Unity — read, not run

- Angles: the scripting reference for `Quaternion.Euler` says the turns are z, then x, then y —
  "applied in ZXY order".
  <https://docs.unity3d.com/ScriptReference/Quaternion.Euler.html>
- Matrices: the reference for `Matrix4x4` says they are column major with the position in the last
  column. `Matrix4x4.ToString` formats four tab-separated lines starting `m00, m01, m02, m03`
  (file `Runtime/Export/Math/Matrix4x4.cs`).
  <https://docs.unity3d.com/ScriptReference/Matrix4x4.html> ·
  <https://github.com/Unity-Technologies/UnityCsReference/blob/master/Runtime/Export/Math/Matrix4x4.cs>
- View matrix: camera space follows OpenGL, so the camera's forward is −Z.
  <https://docs.unity3d.com/ScriptReference/Camera-worldToCameraMatrix.html>
- Projection: `GL.GetGPUProjectionMatrix` and the platform differences page.
  <https://docs.unity3d.com/ScriptReference/GL.GetGPUProjectionMatrix.html> ·
  <https://docs.unity3d.com/Manual/SL-PlatformDifferences.html>
- Quaternion fields are `x, y, z, w` and print in that order (file `Runtime/Export/Math/Quaternion.cs`).
  <https://github.com/Unity-Technologies/UnityCsReference/blob/master/Runtime/Export/Math/Quaternion.cs>

### Unreal Engine — read, not run

Epic's source repository needs a signed-in account, so the engine files below are named by their
path inside the engine source rather than linked.

- Left-handed, Z up, X forward; centimetres.
  <https://dev.epicgames.com/documentation/en-us/unreal-engine/coordinate-system-and-spaces-in-unreal-engine> ·
  <https://dev.epicgames.com/documentation/en-us/unreal-engine/units-of-measurement-in-unreal-engine>
- Row vectors, translation in the fourth row: `Engine/Source/Runtime/Core/Public/Math/Matrix.inl`
  (`GetOrigin` returns `M[3][0..2]`).
- The rotator matrix, all nine entries:
  `Engine/Source/Runtime/Core/Public/Math/RotationTranslationMatrix.h`.
- Printed forms: `Matrix.h` (`[%g %g %g %g]` four times), `Rotator.h` (`P=%f Y=%f R=%f`),
  `Quat.h` (`X=%.9f Y=%.9f Z=%.9f W=%.9f`), `Vector.h` (`X=%3.3f Y=%3.3f Z=%3.3f`).
- Reversed depth: `PerspectiveMatrix.h`, and the API reference for `GetFrustumNearPlane`, which
  says near is depth 1 and far is depth 0.
  <https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Core/TMatrix/GetFrustumNearPlane>

### Blender — read, not run

Blender's manual refused automated reading, so these come from its source.

- Matrices print row by row and multiply column vectors; `.translation` is the last column:
  `source/blender/python/mathutils/mathutils_Matrix.cc`.
  <https://github.com/blender/blender/blob/main/source/blender/python/mathutils/mathutils_Matrix.cc>
- Euler `XYZ` expands to Rz · Ry · Rx: `eulO_to_mat3` in
  `source/blender/blenlib/intern/math_rotation_c.cc`.
  <https://github.com/blender/blender/blob/main/source/blender/blenlib/intern/math_rotation_c.cc>
- A quaternion is `(w, x, y, z)`: `source/blender/python/mathutils/mathutils_Quaternion.cc`.
  <https://github.com/blender/blender/blob/main/source/blender/python/mathutils/mathutils_Quaternion.cc>
- The camera looks along −Z with +Y up: `scripts/modules/bpy_extras/object_utils.py`.
- "Right-handed" is not stated in anything that was read. It follows from the glTF exporter, which
  maps `(x, y, z)` to `(x, z, −y)` without mirroring.

### three.js — run

Version 0.188.0 is a development dependency, and the tests call it directly: `PerspectiveCamera`
and `OrthographicCamera` (in the WebGL and the WebGPU depth conventions), `Matrix4.compose` and
`decompose`, `lookAt`, `Euler`, `Quaternion`, `Vector3.project`, `Frustum` and `Triangle`.

- `elements` is column-major; `set()` takes rows. <https://threejs.org/docs/#api/en/math/Matrix4>
- `Euler.DEFAULT_ORDER` is `'XYZ'`, in radians. <https://threejs.org/docs/#api/en/math/Euler>
- A mirrored object (negative determinant) makes three.js flip the front face.

### glTF — read, not run

- Right-handed, +Y up, the front of an asset faces +Z, metres, radians; matrices are column-major;
  a rotation is a unit quaternion `(x, y, z, w)`; a camera looks along −Z.
  <https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html>

### Godot — read, not run

- Euler order YXZ, expanding to `ymat * xmat * zmat`: `core/math/basis.cpp`.
  <https://github.com/godotengine/godot/blob/master/core/math/basis.cpp>
- What `print()` shows — `[X: …, Y: …, Z: …]`, with `O` or `W` for a `Transform3D` or a
  `Projection`, all of them columns: `basis.cpp`, `transform_3d.cpp`, `projection.cpp`.
  <https://github.com/godotengine/godot/blob/master/core/math/transform_3d.cpp> ·
  <https://github.com/godotengine/godot/blob/master/core/math/projection.cpp>
- Right-handed, +Y up, the camera looks along −Z; one unit is one metre.
  <https://docs.godotengine.org/en/stable/classes/class_basis.html> ·
  <https://docs.godotengine.org/en/stable/tutorials/3d/introduction_to_3d.html>
- Reversed depth since 4.3, applied by the renderer.
  <https://godotengine.org/article/introducing-reverse-z/>

### OpenGL and GLM — gl-matrix run, GLM read

gl-matrix 3.4.4 is a development dependency; the tests compare its `perspectiveNO`,
`perspectiveZO`, `frustum`, `orthoZO`, `mat3.fromQuat` and quaternion product with matlens. GLM
itself, a C++ library, was read.

- Clip space defaults, and `glClipControl`. <https://registry.khronos.org/OpenGL-Refpages/gl4/html/glClipControl.xhtml>
- Front face defaults to counter-clockwise. <https://registry.khronos.org/OpenGL-Refpages/gl4/html/glFrontFace.xhtml>
- GLM: `to_string` prints one group per column (`glm/gtx/string_cast.inl`); the quaternion
  constructor is `(w, x, y, z)` (`glm/detail/type_quat.hpp`); angles are radians.
  <https://github.com/g-truc/glm>

### DirectX — read, not run

- DirectXMath uses row vectors and row-major matrices.
  <https://learn.microsoft.com/en-us/windows/win32/dxmath/pg-xnamath-getting-started>
- `XMMatrixPerspectiveFovLH`: left-handed, depth 0 … 1.
  <https://learn.microsoft.com/en-us/windows/win32/api/directxmath/nf-directxmath-xmmatrixperspectivefovlh>
- Rasterizer defaults: clockwise front faces, back-face culling.
  <https://learn.microsoft.com/en-us/windows/win32/api/d3d11/ns-d3d11-d3d11_rasterizer_desc>

### Roblox — read, not run

- A `CFrame`'s twelve numbers are the position and then the rotation row by row; the columns are
  RightVector, UpVector and −LookVector; `CFrame.Angles` is X · Y · Z and `fromOrientation` is
  Y · X · Z, both in radians.
  <https://create.roblox.com/docs/reference/engine/datatypes/CFrame>
- One stud is 28 cm. <https://create.roblox.com/docs/physics/units>
- Roblox's pages describe the order of turns in two ways. `BasePart.Orientation` gives the order of
  the matrix product ("Y, X, Z"), and the paragraph after it gives `CFrame.Angles` in the order the
  turns reach a vector ("Z, Y, X"). The formulas above are the matrix product.

### Vulkan, Metal, WebGPU — read, not run

- Vulkan: depth 0 … w, and a viewport transform whose origin is the upper-left corner.
  <https://registry.khronos.org/vulkan/specs/latest/html/vkspec.html#vertexpostproc>
- Metal: clockwise front faces and no culling by default; depth 0 … 1.
  <https://developer.apple.com/documentation/metal/mtlrendercommandencoder/setfrontfacing(_:)>
- WebGPU: depth 0 … 1, `frontFace` defaults to `"ccw"`, `cullMode` to `"none"`.
  <https://www.w3.org/TR/webgpu/>

### SciPy — run

`scripts/make-scipy-fixture.py` wrote 288 rotations with SciPy 1.18.1 and NumPy 2.5.1: every one of
the twelve Euler orders, as matrices, quaternions and angles read back. They are stored in
`test/fixtures/scipy-rotations.json` and compared on every test run, so the tests need no Python.

## What this page cannot promise

- That an engine has not changed since December 2026.
- That a plug-in, an importer or a project setting has not changed the convention in *your*
  project. Importers in particular rotate and rescale things on the way in.
- That the documentation of an engine matches the engine. Where source code was available it was
  preferred, but the engines themselves were not run.

matlens says which convention it used every time it answers. If the answer looks wrong, that line
is the first thing to check.
