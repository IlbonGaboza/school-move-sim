# 근거리 학생 모델

단면이나 층별 보기에서 카메라와 회전 중심의 거리가 16m 미만일 때, 화면 안 14m 이내의 학생 중 최대 6명만 상세 모델로 표시한다. 위치와 방향은 Crowd가 계산하고 보행 자세는 시뮬레이션 시각으로 결정한다. 분석 모드, 주 입력이 터치인 기기, 논리 코어 4개 이하, 로딩 실패 시 기존 인스턴스를 사용한다.

## 다시 만들기

[원본과 Blender 제작 과정](https://github.com/IlbonGaboza/school-move-sim/tree/e83d3499772e7fb7edde82b493941462b1eca152/assets/blender)은 MPFB 2.0.18, [MakeHuman CC0](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html), [KinemIQ CC0 Walk_forwards](https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0)를 사용한다. 저장소 루트에서 gltfpack 1.3으로 실행한다. 원본 커밋이 로컬에 없으면 먼저 `git fetch origin refs/pull/8/head`를 실행한다.

```sh
git show e83d3499772e7fb7edde82b493941462b1eca152:frontend/public/models/walker.glb > /tmp/walker.glb
gltfpack -i /tmp/walker.glb -o frontend/public/models/walker.glb -cc -kn -km -vpf -tc -tl 512 -tq 7
```

## 교체 후 검사

```sh
node <<'JS'
const assert = require('node:assert/strict')
const buf = require('node:fs').readFileSync('frontend/public/models/walker.glb')
const model = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)))
assert(model.extensionsRequired.includes('EXT_meshopt_compression'))
assert(model.extensionsRequired.includes('KHR_texture_basisu'))
assert.equal(model.skins[0].joints.length, 12)
assert.equal(model.animations.length, 1)
assert.equal(model.images.length, 9)
JS
```

기본 예시를 14초에 멈추고 1층 복도를 확대한다. 개발자 도구에서 확대 전에는 walker와 basis_transcoder 요청이 없는지 확인한다. 14.25초로 이동했다가 14초로 돌아오면 같은 자세가 보여야 한다. 분석 모드를 켜거나 모델 요청을 차단하고 새로고침해도 학생이 사라지지 않아야 한다.
