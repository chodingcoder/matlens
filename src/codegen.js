// @ts-check
// The same numbers written the way each engine's code wants them.
//
// Every snippet uses one constructor or setter per value, chosen because its argument order is
// documented and unambiguous:
//   three.js   Matrix4.set() takes rows; Quaternion(x, y, z, w); Euler(x, y, z, order) in radians
//   Unity      Matrix4x4(column0, column1, column2, column3); Quaternion(x, y, z, w); Quaternion.Euler in degrees
//   Unreal     FMatrix(FPlane row0…row3) with row vectors (translation in the last row); FQuat(X, Y, Z, W); FRotator(Pitch, Yaw, Roll)
//   Blender    Matrix((row0, …)); Quaternion((w, x, y, z)); Euler((x, y, z), 'XYZ') in radians
//   Godot      Transform3D(Basis(x_axis, y_axis, z_axis), origin); Projection(x_axis, …, w_axis); Quaternion(x, y, z, w)
//   GLM/GLSL   mat4(16 numbers, column by column); quat(w, x, y, z)
//   DirectX    XMMatrixSet(16 numbers, row by row, row vectors); XMVectorSet(x, y, z, w)
//   Roblox     CFrame.new(x, y, z, R00, R01, R02, R10, R11, R12, R20, R21, R22)
//   glTF       "matrix": 16 numbers column by column; "rotation": [x, y, z, w]
//   numpy      rows, for column vectors (M @ v)

import { m4transpose } from './linalg.js';
import { eulerFromMat3 } from './rotation.js';
import { eulerFromCanonical } from './spaces.js';

/** @typedef {import('./linalg.js').Mat4} Mat4 */
/** @typedef {{ engine: string, language: string, text: string }} Code */

export const CODE_ENGINES = ['three', 'unity', 'unreal', 'blender', 'godot', 'opengl', 'directx', 'roblox', 'gltf', 'numpy'];
/** What to call each of them in front of people. */
export const CODE_NAMES = Object.freeze({ three: 'three.js', unity: 'Unity (C#)', unreal: 'Unreal (C++)', blender: 'Blender (Python)', godot: 'Godot (GDScript)', opengl: 'OpenGL / GLM (C++)', directx: 'DirectXMath (C++)', roblox: 'Roblox (Luau)', gltf: 'glTF (JSON)', numpy: 'NumPy (Python)' });

/**
 * Snippets gathered per engine, in the order the engines first appear: one entry to show per engine.
 * @param {Code[]} list
 * @returns {{ engine: string, name: string, language: string, text: string }[]}
 */
export function byEngine(list) {
  /** @type {Map<string, Code[]>} */
  const groups = new Map();
  for (const c of list) groups.set(c.engine, [...(groups.get(c.engine) || []), c]);
  return [...groups].map(([engine, items]) => ({ engine, name: CODE_NAMES[/** @type {keyof typeof CODE_NAMES} */ (engine)] || engine, language: items[0].language, text: items.map((c) => c.text).join('\n\n') }));
}

/** Shortest text that reads back as the same float, at most `sig` significant digits. @param {number} x @param {number} [sig] */
function plain(x, sig = 9) {
  if (Object.is(x, -0) || Math.abs(x) < 1e-300) return '0';
  if (!Number.isFinite(x)) return String(x);
  let s = String(Number(x.toPrecision(sig)));
  if (s.includes('e')) s = Number(x.toPrecision(sig)).toExponential().replace('e+', 'e');
  return s;
}
/** A C / C# float literal: 1 → 1.0f */
const f32 = (/** @type {number} */ x) => { const s = plain(x); return (/[.e]/.test(s) ? s : `${s}.0`) + 'f'; };
/** A literal with a decimal point: 1 → 1.0 */
const dbl = (/** @type {number} */ x) => { const s = plain(x); return /[.e]/.test(s) ? s : `${s}.0`; };
const list = (/** @type {ArrayLike<number>} */ v, /** @type {(x: number) => string} */ n = plain) => Array.from(v, (x) => n(x)).join(', ');

/**
 * Four lines of four, lined up.
 * @param {ArrayLike<number>} values 16 numbers in the order they should be written
 * @param {(x: number) => string} n
 * @param {string} indent
 */
function grid(values, n, indent) {
  const cells = Array.from(values, (x) => n(x));
  const w = [0, 1, 2, 3].map((c) => Math.max(...cells.filter((_, i) => i % 4 === c).map((s) => s.length)));
  const lines = [];
  for (let r = 0; r < 4; r++) lines.push(indent + cells.slice(r * 4, r * 4 + 4).map((s, c) => s.padStart(w[c])).join(', '));
  return lines.join(',\n');
}

/**
 * A 4×4 (in matlens's form) as code.
 * @param {Mat4} m @param {string} engine
 * @returns {Code | null}
 */
export function matrixCode(m, engine) {
  const cols = m4transpose(m); // column by column
  const col = (/** @type {number} */ j) => [m[j], m[4 + j], m[8 + j], m[12 + j]];
  const row = (/** @type {number} */ i) => [m[i * 4], m[i * 4 + 1], m[i * 4 + 2], m[i * 4 + 3]];
  switch (engine) {
    case 'three':
      return { engine, language: 'js', text: `// Matrix4.set() takes the numbers row by row\nconst m = new THREE.Matrix4().set(\n${grid(m, plain, '  ')}\n);` };
    case 'unity':
      return { engine, language: 'csharp', text: `// Matrix4x4(column0, column1, column2, column3)\nvar m = new Matrix4x4(\n${[0, 1, 2, 3].map((j) => `    new Vector4(${list(col(j), f32)})`).join(',\n')}\n);` };
    case 'unreal':
      return { engine, language: 'cpp', text: `// Unreal multiplies row vectors: each FPlane is a row, translation in the last one\nconst FMatrix M(\n${[0, 1, 2, 3].map((j) => `    FPlane(${list(col(j), dbl)})`).join(',\n')}\n);` };
    case 'blender':
      return { engine, language: 'python', text: `from mathutils import Matrix\nm = Matrix((\n${[0, 1, 2, 3].map((i) => `    (${list(row(i), dbl)}),`).join('\n')}\n))` };
    case 'godot': {
      const affine = m[12] === 0 && m[13] === 0 && m[14] === 0 && m[15] === 1;
      if (affine) return { engine, language: 'gdscript', text: `# Basis(x_axis, y_axis, z_axis), then the origin\nvar t := Transform3D(\n\tBasis(Vector3(${list(col(0).slice(0, 3), dbl)}), Vector3(${list(col(1).slice(0, 3), dbl)}), Vector3(${list(col(2).slice(0, 3), dbl)})),\n\tVector3(${list(col(3).slice(0, 3), dbl)})\n)` };
      return { engine, language: 'gdscript', text: `# Projection(x_axis, y_axis, z_axis, w_axis): the four columns\nvar p := Projection(\n${[0, 1, 2, 3].map((j) => `\tVector4(${list(col(j), dbl)})`).join(',\n')}\n)` };
    }
    case 'opengl':
      return { engine, language: 'cpp', text: `// glm::mat4 (and GLSL mat4) take the numbers column by column\nglm::mat4 m(\n${grid(cols, f32, '    ')}\n);` };
    case 'directx':
      return { engine, language: 'cpp', text: `// DirectXMath multiplies row vectors: translation is the last row\nXMMATRIX m = XMMatrixSet(\n${grid(cols, f32, '    ')}\n);` };
    case 'roblox': {
      const affine = m[12] === 0 && m[13] === 0 && m[14] === 0 && m[15] === 1;
      if (!affine) return null;
      // a CFrame is position and rotation only: write the axes at length 1
      const len = [0, 1, 2].map((j) => Math.hypot(m[j], m[4 + j], m[8 + j]) || 1);
      const scaled = len.some((l) => Math.abs(l - 1) > 1e-6);
      const r = (/** @type {number} */ i) => [m[i * 4] / len[0], m[i * 4 + 1] / len[1], m[i * 4 + 2] / len[2]].map((x) => Number(x.toPrecision(9)));
      return { engine, language: 'lua', text: `-- CFrame.new(x, y, z, then the rotation row by row)${scaled ? `\n-- a CFrame holds no scale: the axes are written at length 1 (scale was ${list(len.map((l) => Number(l.toPrecision(6))))})` : ''}\nlocal cf = CFrame.new(\n\t${list([m[3], m[7], m[11]])},\n\t${list(r(0))},\n\t${list(r(1))},\n\t${list(r(2))}\n)` };
    }
    case 'gltf':
      return { engine, language: 'json', text: `"matrix": [\n${grid(cols, plain, '  ')}\n]` };
    case 'numpy':
      return { engine, language: 'python', text: `import numpy as np\nm = np.array([\n${[0, 1, 2, 3].map((i) => `    [${list(row(i), dbl)}],`).join('\n')}\n])  # for column vectors: m @ v` };
    default:
      return null;
  }
}

/**
 * Position, rotation and scale as code that sets them on an object.
 * @param {{ position: ArrayLike<number>, quat: ArrayLike<number>, scale: ArrayLike<number>, rotation?: import('./linalg.js').Mat3 | null }} t  quat is [x, y, z, w]
 * @param {import('./spaces.js').Space} space
 * @returns {Code | null}
 */
export function transformCode(t, space) {
  const p = t.position, q = t.quat, s = t.scale;
  const uniform = Math.abs(s[0] - s[1]) < 1e-12 && Math.abs(s[1] - s[2]) < 1e-12;
  const one = uniform && Math.abs(s[0] - 1) < 1e-12;
  switch (space.id) {
    case 'three':
      return { engine: 'three', language: 'js', text: `obj.position.set(${list(p)});\nobj.quaternion.set(${list(q)}); // x, y, z, w${one ? '' : `\nobj.scale.set(${list(s)});`}` };
    case 'unity':
      return { engine: 'unity', language: 'csharp', text: `transform.SetPositionAndRotation(\n    new Vector3(${list(p, f32)}),\n    new Quaternion(${list(q, f32)})); // x, y, z, w${one ? '' : `\ntransform.localScale = new Vector3(${list(s, f32)});`}` };
    case 'unreal':
      return { engine: 'unreal', language: 'cpp', text: `const FTransform T(\n    FQuat(${list(q, dbl)}),   // X, Y, Z, W\n    FVector(${list(p, dbl)}),\n    FVector(${list(s, dbl)}));\nActor->SetActorTransform(T);` };
    case 'blender':
      return { engine: 'blender', language: 'python', text: `obj.location = (${list(p, dbl)})\nobj.rotation_mode = 'QUATERNION'\nobj.rotation_quaternion = (${list([q[3], q[0], q[1], q[2]], dbl)})  # w, x, y, z${one ? '' : `\nobj.scale = (${list(s, dbl)})`}` };
    case 'godot':
      return { engine: 'godot', language: 'gdscript', text: `node.position = Vector3(${list(p, dbl)})\nnode.quaternion = Quaternion(${list(q, dbl)})  # x, y, z, w${one ? '' : `\nnode.scale = Vector3(${list(s, dbl)})`}` };
    case 'opengl':
      return { engine: 'opengl', language: 'cpp', text: `// glm::quat takes w first: (w, x, y, z)\nglm::mat4 m = glm::translate(glm::mat4(1.0f), glm::vec3(${list(p, f32)}))\n            * glm::mat4_cast(glm::quat(${list([q[3], q[0], q[1], q[2]], f32)}))${one ? '' : `\n            * glm::scale(glm::mat4(1.0f), glm::vec3(${list(s, f32)}))`};` };
    case 'directx':
      return { engine: 'directx', language: 'cpp', text: `XMMATRIX m = XMMatrixScaling(${list(s, f32)})\n           * XMMatrixRotationQuaternion(XMVectorSet(${list(q, f32)}))  // x, y, z, w\n           * XMMatrixTranslation(${list(p, f32)});` };
    case 'roblox':
      return { engine: 'roblox', language: 'lua', text: `-- CFrame.new(x, y, z, qX, qY, qZ, qW)\npart.CFrame = CFrame.new(${list(p)}, ${list(q)})${one ? '' : `\n-- a CFrame holds no scale: set part.Size (× ${list(s)}) instead`}` };
    case 'gltf':
      return { engine: 'gltf', language: 'json', text: `"translation": [${list(p)}],\n"rotation": [${list(q)}],\n"scale": [${list(s)}]` };
    default:
      return null;
  }
}

/**
 * A quaternion [x, y, z, w] written in the engine's own order.
 * @param {ArrayLike<number>} q @param {string} engine
 * @returns {Code | null}
 */
export function quatCode(q, engine) {
  const t = Array.from(q, (x) => Number(x.toPrecision(9)));
  const wFirst = [t[3], t[0], t[1], t[2]];
  switch (engine) {
    case 'three': return { engine, language: 'js', text: `const q = new THREE.Quaternion(${list(t)}); // x, y, z, w` };
    case 'unity': return { engine, language: 'csharp', text: `var q = new Quaternion(${list(t, f32)}); // x, y, z, w` };
    case 'unreal': return { engine, language: 'cpp', text: `const FQuat Q(${list(t, dbl)}); // X, Y, Z, W` };
    case 'blender': return { engine, language: 'python', text: `from mathutils import Quaternion\nq = Quaternion((${list(wFirst, dbl)}))  # w, x, y, z` };
    case 'godot': return { engine, language: 'gdscript', text: `var q := Quaternion(${list(t, dbl)})  # x, y, z, w` };
    case 'opengl': return { engine, language: 'cpp', text: `glm::quat q(${list(wFirst, f32)}); // w, x, y, z` };
    case 'directx': return { engine, language: 'cpp', text: `XMVECTOR q = XMVectorSet(${list(t, f32)}); // x, y, z, w` };
    case 'roblox': return { engine, language: 'lua', text: `local cf = CFrame.new(0, 0, 0, ${list(t)}) -- position, then qX, qY, qZ, qW` };
    case 'gltf': return { engine, language: 'json', text: `"rotation": [${list(t)}]` };
    case 'numpy': return { engine, language: 'python', text: `from scipy.spatial.transform import Rotation\nr = Rotation.from_quat([${list(t, dbl)}])  # x, y, z, w` };
    default: return null;
  }
}

/**
 * A rotation as the engine's own Euler-angle call, when it has one.
 * @param {import('./linalg.js').Mat3} R @param {import('./spaces.js').Space} space
 * @returns {Code | null}
 */
export function eulerCode(R, space) {
  if (!space.euler) return null;
  const c = space.euler;
  const e = eulerFromCanonical(eulerFromMat3(R, c.order).angles, c);
  const tidy = (/** @type {number} */ x) => Number(x.toPrecision(7));
  const v = e.map(tidy);
  switch (space.id) {
    case 'three': return { engine: 'three', language: 'js', text: `obj.rotation.set(${list(v)}, 'XYZ'); // radians` };
    case 'unity': return { engine: 'unity', language: 'csharp', text: `transform.rotation = Quaternion.Euler(${list(v, f32)}); // degrees` };
    case 'unreal': return { engine: 'unreal', language: 'cpp', text: `Actor->SetActorRotation(FRotator(${list(v, dbl)})); // Pitch, Yaw, Roll in degrees` };
    case 'blender': return { engine: 'blender', language: 'python', text: `obj.rotation_mode = 'XYZ'\nobj.rotation_euler = (${list(v, dbl)})  # radians` };
    case 'godot': return { engine: 'godot', language: 'gdscript', text: `node.rotation = Vector3(${list(v, dbl)})  # radians, applied in YXZ order` };
    case 'roblox': return { engine: 'roblox', language: 'lua', text: `local rotation = CFrame.Angles(${list(v)}) -- radians` };
    default: return null;
  }
}

/**
 * Short fixes for the mistakes matlens reports, in the engine's own words.
 * @param {string} id  'transpose' | 'normalize-quat' | 'orthonormalize' | 'radians' | 'flip-winding' | 'invert-view' | 'depth-zo' | 'normal-matrix'
 * @param {string | null} engine
 * @param {{ degrees?: number }} [values]  the numbers found in the report, so the fix shows them and not an example
 * @returns {Code[]}
 */
export function fixCode(id, engine, values) {
  const deg = values && Number.isFinite(values.degrees) ? /** @type {number} */ (values.degrees) : 60;
  const d = plain(deg, 6), dd = dbl(Number(deg.toPrecision(6)));
  /** @type {Record<string, Record<string, [string, string]>>} */
  const table = {
    transpose: {
      three: ['js', 'm.transpose();\n// or build it with m.set(…), which takes rows, instead of writing into m.elements'],
      opengl: ['cpp', 'm = glm::transpose(m);\n// or, when uploading: glUniformMatrix4fv(location, 1, GL_TRUE, data);  // GL_TRUE = transpose (not allowed in WebGL 1 / ES 2)'],
      unity: ['csharp', 'm = m.transpose;'],
      unreal: ['cpp', 'M = M.GetTransposed();'],
      directx: ['cpp', 'm = XMMatrixTranspose(m);\n// HLSL: mul(v, M) treats v as a row, mul(M, v) as a column — swapping them is the same as transposing'],
      blender: ['python', 'm = m.transposed()'],
      numpy: ['python', 'm = m.T'],
    },
    'normalize-quat': {
      three: ['js', 'q.normalize();'],
      unity: ['csharp', 'q = Quaternion.Normalize(q);   // or q.Normalize();'],
      unreal: ['cpp', 'Q.Normalize();'],
      opengl: ['cpp', 'q = glm::normalize(q);'],
      directx: ['cpp', 'q = XMQuaternionNormalize(q);'],
      godot: ['gdscript', 'q = q.normalized()'],
      blender: ['python', 'q.normalize()'],
      roblox: ['lua', '-- CFrame.new(x, y, z, qX, qY, qZ, qW) normalizes for you;\n-- for your own numbers: divide all four by math.sqrt(qX^2 + qY^2 + qZ^2 + qW^2)'],
    },
    orthonormalize: {
      three: ['js', '// take the matrix apart and put it back together: the rotation comes back clean\nconst p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();\nm.decompose(p, q, s);\nm.compose(p, q.normalize(), s);'],
      unity: ['csharp', '// rebuild from a normalized rotation\nvar q = Quaternion.Normalize(m.rotation);\nm = Matrix4x4.TRS(m.GetPosition(), q, m.lossyScale);'],
      unreal: ['cpp', 'FTransform T(M);              // extracts translation, rotation, scale\nT.NormalizeRotation();\nM = T.ToMatrixWithScale();'],
      opengl: ['cpp', '// Gram-Schmidt on the three axes (columns)\nglm::vec3 x = glm::normalize(glm::vec3(m[0]));\nglm::vec3 y = glm::normalize(glm::vec3(m[1]) - x * glm::dot(x, glm::vec3(m[1])));\nglm::vec3 z = glm::cross(x, y);\nm[0] = glm::vec4(x, 0.0f); m[1] = glm::vec4(y, 0.0f); m[2] = glm::vec4(z, 0.0f);'],
      godot: ['gdscript', 't.basis = t.basis.orthonormalized()'],
      blender: ['python', 'loc, rot, scale = m.decompose()\nm = Matrix.LocRotScale(loc, rot.normalized(), scale)'],
      roblox: ['lua', 'cf = cf:Orthonormalize()'],
    },
    radians: {
      three: ['js', `THREE.MathUtils.degToRad(${d})   // three.js rotations are in radians (camera.fov is the exception: degrees)`],
      opengl: ['cpp', `glm::perspective(glm::radians(${dd}f), aspect, zNear, zFar);`],
      directx: ['cpp', `XMMatrixPerspectiveFovLH(XMConvertToRadians(${dd}f), aspect, zNear, zFar);`],
      godot: ['gdscript', `deg_to_rad(${dd})   # or use rotation_degrees`],
      blender: ['python', `import math\nmath.radians(${dd})`],
      roblox: ['lua', `math.rad(${d})`],
      unity: ['csharp', '// Unity\'s own calls take degrees; Mathf.Sin / Cos / Tan take radians\nfloat radians = degrees * Mathf.Deg2Rad;'],
      unreal: ['cpp', `FMath::DegreesToRadians(${dd}f)`],
      numpy: ['python', `np.radians(${dd})`],
    },
    'flip-winding': {
      three: ['js', '// three.js does this by itself for a mirrored object; in your own WebGL code:\ngl.frontFace(mirrored ? gl.CW : gl.CCW);'],
      opengl: ['cpp', 'glFrontFace(mirrored ? GL_CW : GL_CCW);   // or draw it double-sided: glDisable(GL_CULL_FACE);'],
      directx: ['cpp', 'rasterizerDesc.FrontCounterClockwise = mirrored ? TRUE : FALSE;   // D3D11_RASTERIZER_DESC'],
      unity: ['csharp', '// in the shader: Cull Off  (or Cull Front for mirrored objects)\nGL.invertCulling = mirrored;'],
      godot: ['gdscript', '# in the material: cull_mode = CULL_DISABLED (or CULL_FRONT for the mirrored copy)'],
      unreal: ['cpp', '// Unreal handles negative scale itself; in a custom material, turn on "Two Sided"'],
    },
    'invert-view': {
      three: ['js', '// the view matrix is the INVERSE of the camera\'s world matrix\ncamera.updateMatrixWorld();\nconst view = camera.matrixWorldInverse;   // not camera.matrixWorld'],
      opengl: ['cpp', 'glm::mat4 view = glm::inverse(cameraWorld);   // or glm::lookAt(eye, target, up)'],
      unity: ['csharp', 'Matrix4x4 view = cam.worldToCameraMatrix;   // not cam.transform.localToWorldMatrix'],
      unreal: ['cpp', 'const FMatrix View = CameraWorld.Inverse();'],
      directx: ['cpp', 'XMMATRIX view = XMMatrixInverse(nullptr, cameraWorld);   // or XMMatrixLookAtLH(eye, target, up)'],
      godot: ['gdscript', 'var view := camera.global_transform.affine_inverse()'],
      blender: ['python', 'view = camera.matrix_world.inverted()'],
      numpy: ['python', 'view = np.linalg.inv(camera_world)'],
    },
    'depth-zo': {
      opengl: ['cpp', '#define GLM_FORCE_DEPTH_ZERO_TO_ONE   // before including glm: perspective() then makes 0…1 depth\n// or keep the matrix and call glClipControl(GL_LOWER_LEFT, GL_ZERO_TO_ONE) (OpenGL 4.5)'],
      three: ['js', '// WebGPURenderer sets this itself; by hand:\ncamera.coordinateSystem = THREE.WebGPUCoordinateSystem;\ncamera.updateProjectionMatrix();'],
      unity: ['csharp', '// converts Unity\'s OpenGL-style projection to what the current graphics API wants\nvar p = GL.GetGPUProjectionMatrix(cam.projectionMatrix, renderIntoTexture);'],
      numpy: ['python', '# clip-space fix: z\' = (z + w) / 2\nfix = np.array([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0.5, 0.5], [0, 0, 0, 1]])\nprojection = fix @ projection'],
    },
    'normal-matrix': {
      three: ['js', '// three.js gives shaders `normalMatrix` already. By hand:\nconst n = new THREE.Matrix3().getNormalMatrix(modelViewMatrix);'],
      opengl: ['cpp', 'glm::mat3 normalMatrix = glm::transpose(glm::inverse(glm::mat3(model)));'],
      unity: ['csharp', '// in a shader: UnityObjectToWorldNormal(v.normal)\nVector3 n = m.inverse.transpose.MultiplyVector(normal).normalized;'],
      directx: ['cpp', 'XMMATRIX normalMatrix = XMMatrixTranspose(XMMatrixInverse(nullptr, world));'],
      godot: ['gdscript', '# in a shader, NORMAL is already transformed for you; by hand:\nvar n := (t.basis.inverse().transposed() * normal).normalized()'],
      unreal: ['cpp', 'const FVector N = M.Inverse().GetTransposed().TransformVector(Normal).GetSafeNormal();'],
      numpy: ['python', 'normal_matrix = np.linalg.inv(m[:3, :3]).T'],
    },
  };
  const group = table[id];
  if (!group) return [];
  const pick = engine && group[engine] ? [engine] : ['three', 'opengl', 'unity'].filter((e) => group[e]).slice(0, 3);
  return pick.map((e) => ({ engine: e, language: group[e][0], text: group[e][1] }));
}
