// @ts-check
// The examples on the page: the mistakes that eat an afternoon, each as numbers you can load.
// Plain data, no DOM — the tests run every one and check that matlens says what `expect` says.

const P = '1.206285, 0, 0, 0, 0, 2.144507, 0, 0, 0, 0, -1.002002, -1, 0, 0, -0.2002002, 0';   // three.js: 50°, 16:9, 0.1 … 100
const V = '0.8944272, -0.09759001, 0.4364358, 0, 0, 0.9759001, 0.2182179, 0, -0.4472136, -0.19518, 0.8728716, 0, 0, -0.48795, -6.982972, 1';   // camera at (3, 2, 6) looking at (0, 0.5, 0)
const W = '0.8944272, 0, -0.4472136, 0, -0.09759001, 0.9759001, -0.19518, 0, 0.4364358, 0.2182179, 0.8728716, 0, 3, 2, 6, 1';   // the same camera's world matrix

/**
 * @typedef {object} Example
 * @property {string} id
 * @property {'explain' | 'trace' | 'convert'} tab
 * @property {{ en: string, ko: string }} title
 * @property {{ en: string, ko: string }} blurb
 * @property {Record<string, string>} state   what goes into the form (see app.js)
 * @property {string[]} expect               finding ids matlens must report for it
 * @property {string} [what]                 the id of the headline it must give
 * @property {boolean} [noPicture]           there is nothing to draw for it (the answer is that it cannot be drawn yet)
 */

/** @type {Example[]} */
export const EXAMPLES = [
  {
    id: 'healthy-model', tab: 'explain',
    title: { en: 'A healthy model matrix', ko: '멀쩡한 모델 행렬' },
    blurb: { en: 'three.js matrix.elements: moved and turned, nothing wrong.', ko: 'three.js 의 matrix.elements. 옮기고 돌렸을 뿐 문제는 없습니다.' },
    state: { q: '0.819152, 0.1961747, -0.5389855, 0, 0, 0.9396926, 0.3420201, 0, 0.5735764, -0.2801665, 0.7697511, 0, 2, 1, -4, 1', from: 'three' },
    expect: ['affine.ok'], what: 'what.affine.rigid',
  },
  {
    id: 'transposed', tab: 'explain',
    title: { en: 'Written the wrong way round', ko: '거꾸로 적은 행렬' },
    blurb: { en: 'Typed the way it looks on paper, then handed to three.js, which reads columns first.', ko: '종이에 쓰는 모양대로 입력했는데, three.js 는 열부터 읽습니다.' },
    state: { q: '0.819152  0  0.5735764  2\n0.1961747  0.9396926  -0.2801665  1\n-0.5389855  0.3420201  0.7697511  -4\n0  0  0  1', from: 'three' },
    expect: ['layout.mismatch'],
  },
  {
    id: 'degrees', tab: 'explain',
    title: { en: 'Degrees where radians belong', ko: '라디안 자리에 도(°)를 넣음' },
    blurb: { en: 'perspective(45, …) on a function that wants radians. The picture is zoomed wrong.', ko: '라디안을 받는 함수에 perspective(45, …). 화면 배율이 이상해집니다.' },
    state: { q: '1.008332, 0, 0, 0, 0, 1.792591, 0, 0, 0, 0, -1.002002, -1, 0, 0, -0.2002002, 0', from: 'opengl' },
    expect: ['proj.fov-degrees'],
  },
  {
    id: 'tiny-near', tab: 'explain',
    title: { en: 'Flickering far surfaces', ko: '멀리 있는 면이 깜빡임' },
    blurb: { en: 'near 0.01, far 10000: the depth buffer has run out of steps.', ko: 'near 0.01, far 10000. 깊이 버퍼의 칸이 모자랍니다.' },
    state: { q: '0.9742786, 0, 0, 0, 0, 1.732051, 0, 0, 0, 0, -1.000002, -1, 0, 0, -0.02000002, 0', from: 'three', api: 'opengl' },
    expect: ['proj.depth-precision'],
  },
  {
    id: 'gl-on-d3d', tab: 'explain',
    title: { en: 'An OpenGL projection on Direct3D', ko: 'Direct3D 에서 쓴 OpenGL 투영' },
    blurb: { en: 'Made for depth −1…1, used where only 0…1 is kept: the near part is cut off.', ko: '깊이 −1…1 용 행렬을 0…1 만 남기는 곳에서 써서 가까운 부분이 잘립니다.' },
    state: { q: P, api: 'directx' },
    expect: ['proj.gl-on-zo'],
  },
  {
    id: 'sheared', tab: 'explain',
    title: { en: 'A parent stretched, a child turned', ko: '부모는 늘이고 자식은 돌림' },
    blurb: { en: 'Uneven scale applied after a rotation: the axes are no longer at right angles.', ko: '회전한 뒤에 한쪽으로만 늘여서, 축들이 더는 직각이 아닙니다.' },
    state: { q: '1.732051  -1  0  1\n0.5  0.8660254  0  0.5\n0  0  1  0\n0  0  0  1' },
    expect: ['affine.scale-after-rotation'], what: 'what.affine.sheared',
  },
  {
    id: 'mirrored', tab: 'explain',
    title: { en: 'Inside out', ko: '안팎이 뒤집힘' },
    blurb: { en: 'A negative scale mirrors the model, and every triangle now winds the other way.', ko: '음수 크기는 모델을 거울상으로 만들고, 모든 삼각형의 감는 방향이 반대가 됩니다.' },
    state: { q: '-0.7660444  0  0.6427876  0\n0  1  0  1\n0.6427876  0  0.7660444  0\n0  0  0  1' },
    expect: ['affine.mirrored'],
  },
  {
    id: 'quat-drift', tab: 'explain',
    title: { en: 'A quaternion that drifted', ko: '길이가 틀어진 쿼터니언' },
    blurb: { en: 'Multiplied together many times without normalising: no longer a pure rotation.', ko: '정규화 없이 계속 곱했더니 순수한 회전이 아니게 됐습니다.' },
    state: { q: '0.1830, 0.6830, 0.1830, 0.7230', from: 'unity' },
    expect: ['quat.not-unit'],
  },
  {
    id: 'unity-dump', tab: 'explain',
    title: { en: 'Unity Debug.Log of a Matrix4x4', ko: 'Unity 의 Matrix4x4 를 Debug.Log 로 찍은 것' },
    blurb: { en: 'Pasted as Unity prints it, tabs and all.', ko: 'Unity 가 찍은 그대로, 탭까지 붙여 넣었습니다.' },
    state: { q: '0.70711\t0.00000\t0.70711\t3.00000\n0.00000\t1.00000\t0.00000\t1.50000\n-0.70711\t0.00000\t0.70711\t-2.00000\n0.00000\t0.00000\t0.00000\t1.00000' },
    expect: ['affine.ok'],
  },
  {
    id: 'whole-camera', tab: 'explain',
    title: { en: 'A whole camera in 16 numbers', ko: '숫자 16개에 담긴 카메라 전체' },
    blurb: { en: 'projection × view from three.js: position, direction, lens and depth range come back out.', ko: 'three.js 의 투영 × 뷰. 위치·방향·시야각·깊이 범위를 도로 꺼냅니다.' },
    state: { q: '1.078934, -0.2092824, -0.4373095, -0.4364358, 0, 2.092824, -0.2186548, -0.2182179, -0.5394671, -0.4185649, -0.8746191, -0.8728716, 0, -1.046412, 6.796752, 6.982972', from: 'three' },
    expect: ['cam.ok'], what: 'what.viewprojection',
  },
  {
    id: 'euler', tab: 'explain',
    title: { en: 'Three angles, five meanings', ko: '각도 세 개, 뜻은 다섯 가지' },
    blurb: { en: '30, 45, 60 is a different rotation in every engine.', ko: '30, 45, 60 은 엔진마다 다른 회전입니다.' },
    state: { q: '30 45 60', as: 'euler' },
    expect: ['euler.engine-needed'],
    noPicture: true,   // which rotation it is depends on the engine: that is the point
  },
  {
    id: 'world-as-view', tab: 'trace',
    title: { en: 'Nothing on screen', ko: '화면에 아무것도 안 나옴' },
    blurb: { en: 'The camera\'s own matrix was passed as the view matrix. It needs inverting.', ko: '카메라 자신의 행렬을 뷰 행렬로 넘겼습니다. 역행렬이어야 합니다.' },
    state: { projection: P, view: W, point: '0 0.5 0', viewport: '1280x720', from: 'three' },
    expect: ['trace.outside.behind', 'trace.whatif.invert-view'],
  },
  {
    id: 'far-plane', tab: 'trace',
    title: { en: 'Disappears when far away', ko: '멀어지면 사라짐' },
    blurb: { en: 'The object is 62 units away and the far plane is at 50.', ko: '물체는 62 만큼 떨어져 있는데 far 평면이 50 입니다.' },
    state: { projection: '1.206285, 0, 0, 0, 0, 2.144507, 0, 0, 0, 0, -1.004008, -1, 0, 0, -0.2004008, 0', view: '1, 0, 0, 0, 0, 0.9701425, 0.2425356, 0, 0, -0.2425356, 0.9701425, 0, 0, 0, -8.246211, 1', point: '0 0 -54', viewport: '1280x720', from: 'three' },
    expect: ['trace.outside.far'],
  },
  {
    id: 'culled', tab: 'trace',
    title: { en: 'A triangle that is there but not drawn', ko: '있는데 그려지지 않는 삼각형' },
    blurb: { en: 'In view, but a mirrored model matrix flipped its winding and back-face culling removed it.', ko: '시야 안에 있지만, 거울상 모델 행렬이 감는 방향을 뒤집어 뒷면 컬링에 걸렸습니다.' },
    state: { projection: P, view: V, model: '-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1', shape: 'triangle', t1: '-1 0 0', t2: '1 0 0', t3: '0 1.5 0', viewport: '1280x720', from: 'three', cull: 'back' },
    expect: ['trace.triangle.culled'],
  },
  {
    id: 'on-screen', tab: 'trace',
    title: { en: 'Where exactly does it land?', ko: '정확히 어느 픽셀에 찍히나' },
    blurb: { en: 'A point followed through model, view and projection to a pixel.', ko: '점 하나를 모델·뷰·투영을 거쳐 픽셀까지 따라갑니다.' },
    state: { projection: P, view: V, point: '1 1 0', viewport: '1920x1080', from: 'three' },
    expect: ['trace.visible'],
  },
  {
    id: 'blender-unity', tab: 'convert',
    title: { en: 'Blender → Unity', ko: 'Blender → Unity' },
    blurb: { en: 'Z up and right-handed to Y up and left-handed.', ko: 'Z 가 위인 오른손 좌표계에서 Y 가 위인 왼손 좌표계로.' },
    state: { q: '1 2 3', from: 'blender', to: 'unity' },
    expect: ['convert.ok'],
  },
  {
    id: 'unity-unreal', tab: 'convert',
    title: { en: 'A rotation from Unity to Unreal', ko: 'Unity 의 회전을 Unreal 로' },
    blurb: { en: 'Both left-handed, but with different up axes and metres against centimetres.', ko: '둘 다 왼손 좌표계지만 위 방향이 다르고, 미터와 센티미터 차이도 있습니다.' },
    state: { q: '0 0.3826834 0 0.9238795', from: 'unity', to: 'unreal', as: 'quaternion' },
    expect: ['convert.ok'],
  },
  {
    id: 'gl-vulkan', tab: 'convert',
    title: { en: 'An OpenGL projection for Vulkan', ko: 'OpenGL 투영을 Vulkan 용으로' },
    blurb: { en: 'Depth 0…1 and Y pointing down: the matrix to multiply by, and the result.', ko: '깊이 0…1, Y 는 아래 방향. 곱해야 할 행렬과 그 결과입니다.' },
    state: { q: P, from: 'opengl', to: 'vulkan', as: 'projection' },
    expect: ['convert.projection-ok'],
  },
];
