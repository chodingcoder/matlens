# matlens

[English](README.md) · **한국어**

디버거에 찍힌 숫자(4×4 행렬, 쿼터니언, 각도 세 개)를 붙여 넣으면, 그 숫자가 무엇인지, 어디가 잘못됐는지, 왜 물체가 화면에 안 나오는지 알려 줍니다. three.js, Unity, Unreal, Blender, Godot, OpenGL, DirectX, Roblox 로 3D 코드를 짜는 사람을 위한 도구입니다.

[![CI](https://github.com/chodingcoder/matlens/actions/workflows/ci.yml/badge.svg)](https://github.com/chodingcoder/matlens/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

![브라우저에서 본 matlens: 뷰 행렬과 투영 행렬을 붙여 넣으면 점이 카메라 뒤에 있다고 알려 주고, 카메라와 점을 돌려 볼 수 있는 3D 그림으로 보여 주며, 뷰 행렬을 역행렬로 바꾸면 점이 픽셀 640, 360 에 찍힌다고 알려 줍니다](docs/demo.ko.gif)

## 빠른 시작

Node.js 22 이상이 있는 컴퓨터에서 실행합니다.

```bash
npx matlens "1.008332, 0, 0, 0, 0, 1.792591, 0, 0, 0, 0, -1.002002, -1, 0, 0, -0.2002002, 0" --from opengl
```

> npm에 아직 올라가기 전이라면, 이 저장소에서 바로 같은 명령을 쓸 수 있습니다: `npx github:chodingcoder/matlens "…"`

이 숫자 16개는 겉보기엔 멀쩡한데 그림이 이상하게 늘어나는 투영 행렬입니다. 아래가 답 전체입니다.

```text
원근 투영 행렬
✖ 이 숫자들에 문제가 있습니다.

  · 이동값이 마지막 네 숫자(13·14·15번째)에 오는 순서(OpenGL·three.js 가 저장하는 열 순서,
    또는 DirectX·Unreal 이 적는 행 순서) 기준으로 읽었습니다 — OpenGL / GLM에서 행렬을
    그렇게 적습니다.
  · 숫자가 정해진 자릿수까지만 적혀 있어서, 각 숫자를 ±5e-7까지 정확한 값으로 봅니다.

행렬 (열 벡터에 곱하는 모양으로)
  [ 1.0083       0       0        0 ]
  [      0  1.7926       0        0 ]
  [      0       0  −1.002  −0.2002 ]
  [      0       0      −1        0 ]

투영
  세로 시야각       58.31°
  가로 시야각       89.52°
  종횡비            1.778   (16:9)
  near 평면         0.1
  far 평면          100
  깊이 범위         −1 … 1 (OpenGL 방식)
  카메라가 보는 축  −Z (오른손 방식: OpenGL, three.js, Blender)

깊이 정밀도 (24비트 깊이 버퍼)
  거리 1에서    6e-7보다 가까이 붙은 두 면은 구별되지 않음
  거리 10에서   0.00006보다 가까이 붙은 두 면은 구별되지 않음
  거리 100에서  0.006보다 가까이 붙은 두 면은 구별되지 않음

점검 결과
  ✖ 문제  라디안을 받는 함수에 시야각을 도(°) 단위로 넣었습니다
      이 행렬은 45를 라디안으로 넘겼을 때 나오는 결과와 정확히 같습니다. 45 라디안은 원을
      여러 바퀴 돈 값이고, 남은 부분이 시야각 58.31°를 만들었습니다.
      행렬을 만드는 곳에서 각도를 라디안으로 바꿔 주세요.
      고치는 법 · OpenGL / GLM (C++)
        glm::perspective(glm::radians(45.0f), aspect, zNear, zFar);
  • 참고  깊이 범위는 판단으로 골랐습니다
      −1 … 1 (OpenGL 방식)으로 읽었습니다. 같은 숫자가 0 … 1 (Direct3D, Vulkan, Metal,
      WebGPU) 용 투영으로도 성립하며, 그때는 near 0.1998, far 100입니다. matlens 는 near
      평면이 딱 떨어지는 수가 되는 쪽을 고릅니다. 그래픽 API 를 알려 주면(--api) 확정됩니다.

계산 과정 보기:  matlens … --math
같은 숫자를 코드로 보기:  matlens … --code
```

3D 그림과 함께 보고 싶다면 `npx matlens open` 으로 같은 답을 브라우저에서 볼 수 있습니다. 올려 둔 페이지를 써도 됩니다: **<https://chodingcoder.github.io/matlens/>**. 거기에 입력한 내용은 브라우저 밖으로 나가지 않습니다.

## 하는 일

### 1. 숫자가 무엇인지 알려 줍니다

```bash
npx matlens "0.1830, 0.6830, 0.1830, 0.7230" --from unity
```

4×4, 3×4, 3×3 행렬, 쿼터니언, 오일러 각도 세 개, 점 하나를 읽습니다. 행렬이면 모델 행렬인지, 뷰 행렬인지, 투영 행렬인지, 카메라 전체인지 가려내고 풀어 줍니다. 위치, 회전, 크기, 시야각, near·far 평면, 카메라가 어디에서 무엇을 보는지까지입니다. 그런 다음 점검합니다. 위 쿼터니언의 점검 결과는 이렇습니다.

```text
점검 결과
  ⚠ 주의  길이가 1 이 아니라 1.027714입니다
      0.028만큼 벗어나 있습니다. 회전 쿼터니언은 길이가 1 이어야 합니다. 그렇지 않으면, 다시
      정규화하지 않는 코드에서 물체가 (길이의 제곱만큼) 커지거나 작아집니다. 쿼터니언을 매
      프레임 곱하거나 섞으면 작은 오차가 쌓이니, 그 뒤에 정규화하세요.
      고치는 법 · Unity (C#)
        q = Quaternion.Normalize(q);   // or q.Normalize();
```

붙여 넣기 전에 다듬을 필요가 없습니다. `Debug.Log`, `console.log`, `print()`, 디버거 창에 나온 글을 탭·괄호·이름표째 그대로 넣으면 됩니다. 글의 모양을 보고 어느 엔진에서 왔는지, 숫자가 어떤 순서로 적혔는지 대개 알아냅니다. [알아보는 모양 전체 목록](docs/CONVENTIONS.md#text-matlens-recognises)(영어)에 모양마다 예시가 있습니다.

잡아내는 것들의 예:

- 행 순서로 적은 행렬을 열 순서로 읽는 API 에 넘긴 경우, 또는 그 반대
- 시야각이나 회전 각도에서 라디안 자리에 도(°)를 넣은 경우
- 길이가 1 에서 벗어난 쿼터니언, `w` 자리가 틀린 쿼터니언
- 오차가 쌓여 틀어진 회전, 늘어난 부모 때문에 생긴 기울어짐, 모델 안팎을 뒤집는 거울상 행렬
- 축마다 다른 크기(법선용 행렬이 따로 필요함)
- OpenGL 용 투영을 Direct3D·Vulkan·Metal·WebGPU 에 쓴 경우, Vulkan 에서 그림이 뒤집히는 경우
- near 평면이 너무 작아 먼 면이 깜빡이는 경우(깊이 정밀도를 숫자로 보여 줌)
- 종횡비가 화면 크기와 안 맞는 경우
- 엔진마다 다른 회전이 되는 각도 세 개

모두 합쳐 백 가지쯤을 알아보고, 하나하나 설명과 함께 (있으면) 쓰는 엔진의 코드로 고치는 법을 보여 줍니다.

### 2. 점 하나를 화면까지 따라갑니다

"아무것도 안 그려진다"의 원인은 몇 가지뿐이고, 전부 행렬 안에 있습니다. 행렬과, 보여야 하는 점 하나를 넣어 주세요.

```bash
npx matlens trace --from three --viewport 1280x720 --point "0 0.5 0" \
  --projection "1.206285, 0, 0, 0, 0, 2.144507, 0, 0, 0, 0, -1.002002, -1, 0, 0, -0.2002002, 0" \
  --view "0.8944272, 0, -0.4472136, 0, -0.09759001, 0.9759001, -0.19518, 0, 0.4364358, 0.2182179, 0.8728716, 0, 3, 2, 6, 1"
```

```text
점이 화면에 없습니다
✖ 이 숫자들에 문제가 있습니다.

  · 뷰 행렬: 이동값이 13·14·15번째 숫자(마지막 네 개)에 있는 순서로 읽음 (알려 주신 대로).
  · 투영 행렬: 이동값이 13·14·15번째 숫자(마지막 네 개)에 있는 순서로 읽음 (알려 주신 대로).
  · 그래픽 API 를 지정하지 않아서, 깊이는 투영 행렬이 만들어진 범위인 −1 … 1 (OpenGL
    방식)으로 잘라 냅니다.

점이 가는 길
  월드에서                (0, 0.5, 0, 1)
  카메라 공간에서         (2.9512, 2.488, 5.9024, 1)   (× 뷰)
  클립 공간 (x, y, z, w)  (3.56, 5.3354, -6.1144, -5.9024)   (× 투영)
  카메라에서 보면         뒤쪽으로 5.902, 오른쪽으로 2.951, 위로 2.488

점검 결과
  ✖ 문제  점이 카메라 뒤에 있습니다
      카메라의 반대편에 있어서 그릴 수 없습니다 (차이 5.902).
      앞에 있어야 하는 것이라면: 뷰 행렬 자리에 카메라의 월드 행렬을 그대로 넣었을 수
      있습니다(역행렬을 넣어야 합니다). 또는 투영 행렬이 뷰 행렬과 반대쪽 Z 축을 보고 있을
      수 있습니다(왼손 뷰에 오른손 투영, 또는 그 반대).
  ⚠ 주의  뷰 행렬을 역행렬로 바꾸면 화면에 나옵니다
      그 하나만 바꾸면 점이 화면 안에 들어옵니다. 위치: 픽셀 (640, 360). 뷰 행렬로 넘긴 것이
      카메라 자신의 월드 위치·회전으로 보입니다. 뷰 행렬은 그것의 역행렬입니다. 월드를
      반대로 옮기는 행렬입니다.
      고치는 법 · three.js
        // the view matrix is the INVERSE of the camera's world matrix
        camera.updateMatrixWorld();
        const view = camera.matrixWorldInverse;   // not camera.matrixWorld
  ⚠ 주의  투영 행렬이 반대쪽 Z 축을 보면 화면에 나옵니다
      그 하나만 바꾸면 점이 화면 안에 들어옵니다. 위치: 픽셀 (1026, 34.58). 뷰 행렬은 장면을
      카메라의 한쪽에 두는데 투영 행렬은 반대쪽을 봅니다. 오른손 뷰 행렬(카메라가 −Z 를
      봄)에 왼손 투영(+Z)을 썼거나 그 반대입니다. 짝이 맞는 것을 쓰세요: lookAtRH 에는
      perspectiveRH, lookAtLH 에는 perspectiveLH.

계산 과정 보기:  matlens … --math
```

점이 어디로 갔는지만 알려 주는 것이 아닙니다. 흔한 실수를 대신 하나씩 넣어 봅니다. 행렬을 거꾸로 적었는지, 뷰 행렬을 역행렬로 안 바꿨는지, 손 방향이 반대인 투영을 썼는지, 깊이 범위가 틀렸는지. 그리고 무엇 하나를 바꾸면 점이 돌아오는지, 어느 픽셀에 찍히는지 알려 줍니다.

`--mvp` 는 합쳐진 행렬 하나를 받습니다. `--model` 로 모델 행렬을 더할 수 있습니다. `--triangle "0 0 0" "1 0 0" "0 1 0"` 은 꼭짓점 세 개를 따라가서 뒷면 컬링에 걸려 사라지는지 알려 줍니다. 낱개 행렬과 합쳐진 행렬을 같이 주면, 곱하는 순서가 맞는지도 확인합니다.

### 3. 엔진 사이로 숫자를 옮깁니다

```bash
npx matlens convert "1 2 3" --from blender --to unity
```

```text
Blender → Unity
✔ 잘못된 곳을 찾지 못했습니다.

  · 모델이 계속 앞을 보도록 변환했습니다: 한 엔진의 앞·위·오른쪽이 다른 엔진의
    앞·위·오른쪽으로 갑니다.

Unity 기준
  위치  (-1, 3, -2)

다른 방법: 장면을 바라보는 모습 유지  (다른 해석)
  위치  (1, 3, 2)
  축    (x, y, z) → (x, z, y)

축을 어떻게 바꿨나
  축       (x, y, z) → (−x, z, −y)
  확인     위 +Z → +Y · 앞 −Y → +Z · 오른쪽 −X → +X
  손 방향  바뀜: 오른손 좌표계 → 왼손 좌표계
```

출력은 점검 결과로 이어집니다. 점, 방향, 쿼터니언, 오일러 각도, 행렬 전체, 카메라와 조명을 아홉 엔진 사이 어느 쌍으로든 옮깁니다. 투영 행렬은 그래픽 API 사이로 옮깁니다(`--from opengl --to vulkan --as projection`). 축, 손 방향, 단위를 한꺼번에 처리하고, 올바른 변환 방법이 두 가지일 때는 둘 다 보여 줍니다.

## 쓰는 방법 네 가지

넷 다 속은 같은 코드라서 답이 같습니다.

### 브라우저에서

```bash
npx matlens open
```

또는 <https://chodingcoder.github.io/matlens/>. 탭은 풀이·추적·변환 세 개이고, 눌러 볼 수 있는 예제가 18개 있습니다. 답은 3D 그림으로도 나오고, 마우스나 화살표 키로 돌려 볼 수 있습니다. 이 페이지는:

- 입력한 것을 어디로도 보내지 않습니다. 한번 열린 뒤에는 요청 자체를 하지 않습니다. 페이지의 보안 정책(CSP)이 막고 있고, 진짜 브라우저에서 그 정책이 지켜지는지 확인합니다.
- 입력한 내용을 주소의 `#` 뒤에 담아 둡니다. 주소를 복사해 보내면 받은 사람도 같은 답을 봅니다. 주소의 그 부분은 서버로 전송되지 않습니다.
- 밝은 화면·어두운 화면, 폰 크기 화면, 한국어·영어에서 동작합니다.

![풀이 탭: 숫자 16개를 카메라 전체(투영 × 뷰)로 알아보고, 카메라를 3D 로 그리고, 위치·시야각·near·far 평면을 나열한 화면](docs/explain.ko.png)

<p>
  <img src="docs/light.png" width="66%" alt="밝은 화면. near 평면이 너무 작은 투영 행렬과 깊이 정밀도 숫자를 보여 줍니다">
  <img src="docs/phone.png" width="24%" alt="같은 페이지를 폰 크기 화면에서 본 모습">
</p>

### 터미널에서

```bash
npx matlens "<숫자들>"                       # 풀이
npx matlens --paste                          # 클립보드에 있는 숫자를 풀이
some-program | npx matlens                   # 파이프로 받은 숫자
npx matlens @matrix.txt --from unreal        # 파일에 있는 숫자
npx matlens trace --mvp "<숫자 16개>" --point "0 0 0" --viewport 1920x1080
npx matlens convert "0 0.3826834 0 0.9238795" --from unity --to unreal
npx matlens engines                          # matlens 가 쓰는 엔진별 규칙
```

`--math` 를 붙이면 계산 과정이 나오고, `--code unity,unreal` 은 숫자를 코드로 적어 주고, `--json` 은 결과 전체를 데이터로 줍니다. `--check` 를 붙이면 문제가 있을 때 종료 코드 1 로 끝나서 스크립트나 CI 에 쓸 수 있습니다.

### 내 코드에서

```bash
npm install matlens
```

```js
import { explain, trace, convert, toText } from 'matlens';

const report = explain('0.1830, 0.6830, 0.1830, 0.7230', { from: 'unity' });

report.findings.map((f) => [f.level, f.id]);   // [['warn', 'quat.not-unit']]
report.data.quat.length;                       // 1.027714
console.log(toText(report, { lang: 'ko' }));   // 명령이 출력하는 것과 같은 글

convert('1 2 3', { from: 'blender', to: 'unity' }).data.converted.position;   // [-1, 3, -2]
```

결과는 그냥 데이터입니다. 숫자가 무엇인지, 거기서 뽑아낸 값들, 그리고 발견한 것들이 들어 있고, 발견한 것마다 id 와 수준과 근거가 된 숫자가 붙어 있습니다. 문장은 요청할 때만(`toText`, `toJSON`) 한국어나 영어로 만들어집니다. 속에 있는 계산 함수(`decomposeAffine`, `readPerspective`, `convertMatrix`, `rotation`, `linalg`)도 꺼내 쓸 수 있고, TypeScript 선언이 들어 있습니다. 함께 설치되는 다른 패키지는 없습니다.

### AI 비서에게 연결해서

언어 모델은 행렬 계산을 자주 틀립니다. `matlens mcp` 는 Model Context Protocol 서버라서, AI 가 어림짐작하는 대신 matlens 에 물어보게 할 수 있습니다.

```bash
claude mcp add matlens -- npx -y matlens mcp     # Claude Code
codex mcp add matlens -- npx -y matlens mcp      # Codex
```

Claude Desktop, Cursor 처럼 JSON 항목을 받는 앱에는 이렇게 넣습니다.

```json
{
  "mcpServers": {
    "matlens": { "command": "npx", "args": ["-y", "matlens", "mcp"] }
  }
}
```

도구는 네 개입니다: `explain_numbers`, `trace_point`, `convert_between_engines`, `list_conventions`. 연결한 뒤에는 대화창에 행렬을 붙여 넣고 "내 메시가 왜 안 보여?"라고 물으면 됩니다.

## 옵션

| 옵션 | 하는 일 |
|---|---|
| `--from <엔진>` | 숫자가 나온 곳: `unity`, `unreal`, `blender`, `three`, `gltf`, `godot`, `opengl`, `directx`, `roblox` |
| `--to <엔진>` | `convert` 에서 숫자가 갈 곳. 투영 행렬을 바꿀 때는 그래픽 API |
| `--api <API>` | 투영 행렬을 쓰는 그래픽 API: `opengl`(WebGL 포함), `directx`, `vulkan`, `metal`, `webgpu` |
| `--as <종류>` | 숫자가 무엇인지 알 때: `model`, `view`, `projection`, `mvp`, `quaternion`, `euler`, `point`, `direction`. `convert` 에서는 `camera`, `light` 도 됨 |
| `--layout row\|column` | `row`: 이동값이 4·8·12번째 숫자. `column`: 13·14·15번째 숫자 |
| `--unit deg\|rad` | 각도 단위 |
| `--quat-order xyzw\|wxyz` | 쿼터니언에서 `w` 의 자리 |
| `--euler-order XYZ` | 각도 세 개의 회전 순서(엔진이 부르는 이름 그대로) |
| `--viewport 1920x1080` | 화면 크기. 추적에서 픽셀 위치를 내고, 투영 행렬의 종횡비를 확인함 |
| `--mode front\|look` | `convert` 에서: 모델이 앞을 보게 유지(기본), 또는 장면을 바라보는 모습을 유지 |
| `--front-face ccw\|cw`, `--cull back\|front\|none` | `trace --triangle` 에서: API 기본값과 다를 때의 컬링 설정 |
| `--math` | 값마다 계산 과정을 보여 줌 |
| `--code [엔진들\|all]` | 숫자를 코드로 적어 줌: `--code`, `--code unity,unreal`, `--code all` |
| `--json` | 결과를 JSON 으로 |
| `--check` | 문제가 있으면 종료 코드 1 |
| `--lang en\|ko` | 답의 언어. 기본값은 컴퓨터의 언어 |
| `--no-color`, `--ascii`, `--width <칸 수>` | 로그나 좁은 터미널을 위한 단순한 출력 |
| `--port <번호>`, `--no-open` | `open` 에서: 쓸 포트, 브라우저를 열지 않기 |

대부분은 옵션 없이도 됩니다. matlens 가 짐작해야 할 때(행 순서인가? 네 숫자 중 어느 것이 `w` 인가?)는 짐작했다고 밝히고, 얼마나 확실한지 말하고, 다른 해석도 같이 보여 줍니다.

## 엔진마다 규칙이 어떻게 다른가

| 엔진 | 손 방향 | 위 | 쿼터니언 | 각도 세 개 | 출력했을 때 이동값의 자리 |
|---|---|---|---|---|---|
| Unity | 왼손 | +Y | x, y, z, w | ZXY · 도(°) | 4·8·12번째 |
| Unreal Engine | 왼손 | +Z | x, y, z, w | Pitch, Yaw, Roll · 도(°) | 13·14·15번째 |
| Blender | 오른손 | +Z | w, x, y, z | XYZ · 라디안 | 4·8·12번째 |
| three.js | 오른손 | +Y | x, y, z, w | XYZ · 라디안 | 13·14·15번째 |
| Godot | 오른손 | +Y | x, y, z, w | YXZ · 라디안 | 13·14·15번째 |

[docs/CONVENTIONS.md](docs/CONVENTIONS.md)(영어)에 아홉 엔진과 그래픽 API 전부, 엔진마다 쓰는 회전 공식, 그리고 항목마다 근거가 된 문서나 소스 파일의 링크가 있습니다. 항목을 어떻게 확인했는지도 그대로 적었습니다. three.js 는 실제로 실행해 봤고, 나머지는 문서와 소스를 읽었습니다.

## 어디까지 확인했나

- **자동 시험 298개**가 통과합니다. 이 컴퓨터(윈도)에서 돌렸습니다. 계산은 **three.js**, **gl-matrix**, **SciPy**(모든 오일러 순서를 덮는 회전 288개)와 숫자 하나하나 맞춰 봤습니다.
- 시험이 문서를 프로그램에 묶어 둡니다. `docs/CONVENTIONS.md` 의 규칙 표, 회전 공식, 출력 예시 전부를 코드가 실제로 하는 일과 대조하고, 이 README 에 실은 출력도 명령이 실제로 내는 것과 같은지 비교합니다.
- **웹 페이지는 숨은 진짜 크롬에서 돌려 봤습니다.** 예제 18개를 두 언어로, 3D 그림을 키보드·휠·끌기로, 답을 다시 보여 주는 링크, 폰 크기 화면, 다른 컴퓨터로 나가는 요청이 없는지까지 32가지를 확인했습니다.
- 패키지를 묶어서 빈 폴더에 설치하고 거기서 써 봤습니다. TypeScript 프로그램에서도 써 봤습니다.
- **진짜 AI 가 써 봤습니다.** 그렇게 설치한 패키지를 Codex 에 MCP 서버로 붙였더니, Codex 가 스스로 `trace_point`, `explain_numbers`, `convert_between_engines` 를 불러 쓰고 맞는 답을 냈습니다. 위 추적 예제에는 "`camera.matrixWorldInverse` 를 쓰면 점이 픽셀 (640, 360) 에 나온다"고 답했습니다.

**확인하지 못한 것**:

- **Unity, Unreal, Blender, Godot, Roblox 는 한 번도 실행해 보지 않았습니다.** 이 엔진들의 규칙은 문서와 소스 코드를 읽어서 넣었고, 엔진 안에서 확인하지 않았습니다. matlens 가 어떤 엔진의 숫자를 틀리게 읽는다면 이것이 가장 그럴듯한 이유입니다. 엔진 버전과 출력된 숫자를 적어 이슈로 알려 주시면 고치겠습니다.
- 맥과 리눅스에서는 직접 돌려 보지 않았습니다. 저장소가 GitHub 에 올라가면 CI 가 리눅스와 윈도에서 시험을 돌립니다. 맥은 수동 실행입니다.
- 웹 페이지는 크롬에서만 봤습니다. 파이어폭스·사파리, 실제 폰에서는 보지 않았습니다(데스크톱 크롬의 폰 크기 창으로만 확인).
- AI 앱 가운데서는 Codex 만 써 봤습니다. Claude Desktop, Claude Code, Cursor 는 써 보지 않았고, 이쪽은 프로토콜을 흉내 내는 시험 프로그램으로만 확인했습니다.
- 복사 버튼은 눌렀을 때 반응하는지만 확인했습니다. 숨은 브라우저에는 클립보드가 없어서, 실제로 무엇이 복사되는지는 보지 못했습니다.

## 동작 원리

모든 숫자를 먼저 한 가지 내부 형식으로 바꿉니다. 행렬은 행 순서로 적고 열 벡터에 곱하는 4×4, 쿼터니언은 (x, y, z, w), 각도는 라디안입니다. 읽는 부분(`src/parse.js`)이 글을 알아보고, `src/spaces.js` 에 엔진마다 숫자가 뜻하는 바가 들어 있습니다. 나머지는 의존성 없는 순수 JavaScript 로 짠 평범한 선형대수입니다. 결과는 문장이 아니라 데이터(id 와 숫자)로 만들고, 맨 마지막에 한국어나 영어 문장으로 바꿉니다. 그래서 명령, 웹 페이지, 라이브러리, MCP 서버가 서로 다른 답을 낼 수 없습니다.

디버거에서 복사한 숫자는 반올림돼 있습니다. matlens 는 숫자가 몇 자리까지 적혔는지 보고 허용 오차를 거기에 맞춥니다. 소수 다섯 자리로 출력된 행렬을 여섯째 자리 때문에 "직교가 아니다"라고 하지 않습니다.

## 개발

```bash
git clone https://github.com/chodingcoder/matlens.git
cd matlens
npm install
npm run check
```

`npm run check` 는 타입 검사와 모든 시험을 돌립니다. `npm run check:browser` 는 숨은 크롬이나 엣지에서 웹 페이지를 돌려 보고(브라우저가 특이한 곳에 있으면 `CHROME_PATH` 로 알려 줍니다), `-- --shots` 를 붙이면 `docs/` 의 그림을 다시 찍습니다. 맨 위의 움직이는 그림도 같은 방식으로 `node scripts/make-demo.mjs` 와 `scripts/make-gif.py` 가 찍습니다. 빌드 단계는 없습니다. 웹 페이지는 `src/` 의 파일을 그대로 읽습니다. 함수의 인자나 반환 모양을 바꿨다면 `npm run types` 로 `types/` 의 선언을 새로 만듭니다.

코드 구조와 엔진·출력 모양·점검 항목을 더하는 방법은 [CONTRIBUTING.md](CONTRIBUTING.md)(영어)에 있습니다. Unity, Unreal, Blender, Godot, Roblox 를 쓰고 있다면, 값을 아는 트랜스폼을 엔진에서 출력해 보내 주는 것이 가장 큰 도움입니다. 그 파일 맨 위에 방법이 있습니다.

## 라이선스

[MIT](LICENSE)
