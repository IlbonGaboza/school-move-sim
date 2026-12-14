# 학생 모델 / 生徒モデル

## 재생성 / 再生成

저장소 루트에서 Blender 5.3.1로 실행합니다. 마지막 PNG 경로를 생략하면 GLB만 생성합니다.
リポジトリのルートで Blender 5.3.1 を使って実行します。最後の PNG パスを省くと GLB だけを生成します。

```sh
throt run -- blender --background --factory-startup --python-exit-code 1 \
  --python assets/blender/student.py -- frontend/public/models/student.glb /tmp/student.png
```

[학교 공식 하복 사진 / 学校公式の夏服写真](https://www.metro.ed.jp/kagakugijyutu-h/school_life/symbols.html)

세 모델 모두 반소매 셔츠와 줄무늬 넥타이, 바지 차림입니다. 반별 가슴 표식은 시뮬레이션용입니다.
3種類とも半袖シャツ、ストライプのネクタイ、スラックス姿です。胸の色分けはシミュレーション用です。

## 근접용 학생 / 近景用の生徒

```sh
throt run -- blender --background --factory-startup --python-exit-code 1 \
  --python assets/blender/student.py -- frontend/public/models/student-detail.glb /tmp/uniform.png --detail
```

`uniform.py`에서 근접용 형태를 만듭니다. 카메라와 회전 중심 사이가 12m 미만이고 그리는 학생이 128명 이하일 때만 근접 모델을 사용합니다. 불러오지 못하면 870삼각형 기본 모델을 유지합니다. 교복은 시각화용 예시입니다.

近景の形状は `uniform.py` で生成します。カメラと回転中心の距離が12m未満で、描画する生徒が128人以下の場合のみ近景モデルを使用します。読み込みに失敗した場合は870三角形の基本モデルを維持します。制服は表示用の一例です。

## 좌표와 편집

- 1 unit = 1 m. Blender X는 CSV x, Y는 CSV y, Z는 층 높이 h입니다. glTF의 +Y Up으로 내보내면 three.js 좌표는 (x, h, -y)입니다.
- 발바닥 중앙을 원점에 놓고 키 약 1.6 m, 정면은 Blender -Y로 맞춥니다. 내보낸 모델의 +Z가 진행 방향입니다.
- Blender에서 GLB를 불러와 다듬은 뒤 하나의 메시로 합치고 모든 변환을 적용하세요. 재질은 흰색 하나, 1,000삼각형 이하로 유지하고 텍스처와 애니메이션은 제외하세요. 머리와 피부, 바지는 정점 색으로 표현합니다. 앱은 밝은 가슴 표식에 반별 색을 적용합니다(선형 RGB에서 R ≥ 0.9, B ≥ 0.8).
- 선택한 메시만 같은 경로의 `student.glb`로 다시 내보내면 됩니다. 원본은 `student.py`이므로 수작업 변경도 스크립트에 반영해야 재생성할 때 유지됩니다. .blend와 미리보기 PNG는 커밋하지 않습니다.

## 座標と編集

- 1 unit = 1 m。Blender の X は CSV の x、Y は CSV の y、Z は階の高さ h です。glTF の +Y Up で書き出すと three.js の座標は (x, h, -y) になります。
- 両足の裏の中心を原点に置き、身長は約 1.6 m、正面は Blender の -Y に合わせます。書き出したモデルの +Z が進行方向です。
- Blender に GLB を読み込んで調整し、メッシュを一つに結合してすべてのトランスフォームを適用します。白いマテリアル一つ、三角形 1,000 枚以内とし、テクスチャとアニメーションは含めません。髪、肌、ズボンは頂点カラーで表現します。胸の明るい目印にはアプリがクラスの色を適用します（線形 RGB で R ≥ 0.9、B ≥ 0.8）。
- 選択したメッシュだけを同じ場所に `student.glb` として再度書き出します。再生成しても編集内容が残るように、元の `student.py` にも変更を反映してください。.blend とプレビュー PNG はコミットしません。

## 매점 판매대 / パン販売台

```sh
throt run -- blender --background --factory-startup --python-exit-code 1 \
  --python assets/blender/bakery.py -- frontend/public/models/props/bakery.glb /tmp/bakery-preview.png
```

[점심 판매와 결제 수단 / 昼のパン販売と支払い方法](https://school-data.tokyo/kagakugijyutu/life.html) · [문화제 배치도 / 四葉祭配置図](https://www.metro.ed.jp/kagakugijyutu-h/assets/2025文化祭パンフweb.pdf#page=6)

현금, 터치 결제, 교통계 IC, PayPay 안내는 학교 정보를 정리한 2차 자료를 참고했습니다. 평일 위치, 단말기 형태, 상품과 포장은 예시입니다.
支払い方法の表示は学校情報をまとめた二次資料に基づきます。平日の販売場所、端末の形状、商品、包装はイメージです。

매점 도착 지점을 원점으로 두고 Blender +Y 쪽에 판매대를 둡니다. 장면에서 중정 방향에 맞춰 회전합니다. 3단 진열대와 상품은 추정 표현입니다. 매점 근접 시에만 정밀 모델을 불러오며, 판매대의 Maple 재질에 목재 사진을 적용합니다. 상품 이름과 결제 표시는 bakery.js에서 겹쳐 그리므로 표지판 위치를 바꾸면 함께 수정하세요.

売り場の到着地点が原点で、台を Blender の +Y 側に置きます。表示時に中庭の方向に合わせて回転します。三段の陳列台と商品はイメージです。売り場の近景でのみ詳細モデルを読み込み、Maple に木目の写真を適用します。商品名と決済表示は bakery.js で追加するため、札の位置を変える場合は同時に調整してください。

## 사이언스 스퀘어 / サイエンススクエア

```sh
throt run -- blender --background --factory-startup --python-exit-code 1 \
  --python assets/blender/square.py -- frontend/public/models/props/square.glb /tmp/square-preview.png
```

매점의 목재 차양과 기둥, 남색 노렌은 디자인 제안입니다. 차양은 square.py에서 생성하며 앞 간판과 노렌은 bakery.js에서 같은 위치에 배치합니다. 목재는 campus-textures.md의 PBR 텍스처를 사용합니다.
売り場の木製のひさしと柱、紺ののれんはデザイン案です。ひさしは square.py で生成し、前面の看板とのれんは bakery.js で同じ位置に配置します。木部には campus-textures.md に記載の PBR テクスチャを使います。

[학교 시설 사진 / 学校の施設写真](https://www.metro.ed.jp/kagakugijyutu-h/img_sub/facility_img14.jpg)

먼저 위 명령으로 `bakery.glb`를 생성하세요. 판매대를 배치하고 복도와 사이언스 스퀘어의 조명을 함께 계산합니다. 판매대는 앱에서 별도로 로드합니다. 두 모델은 같은 로컬 원점을 사용합니다. 좌석과 경사로, 스크린, 창의 치수와 방향은 사진을 참고한 추정입니다. 정적인 실내의 직접광과 간접광은 Blender Cycles에서 3072×3072 텍스처로 구워 GLB에 포함합니다. 실내에서는 이 텍스처를 그대로 쓰고, 복도 바닥에서는 테라조 재질의 조명 맵으로 사용합니다. 구조나 조명이 바뀌면 다시 생성하세요. 학생과 매점 판매대는 실시간 조명을 사용합니다.

先に上のコマンドで `bakery.glb` を生成してください。販売台を配置して廊下と室内の光を一緒に計算します。アプリでは販売台を別に読み込み、同じローカル原点を使います。座席、スロープ、スクリーン、窓の寸法と向きは写真から推定しています。室内の直接光と間接光を Blender Cycles で 3072×3072 のテクスチャに焼き込み、GLB に含めます。室内は焼き込みテクスチャをそのまま使い、廊下はテラゾー床のライトマップに使います。形状や照明の変更時には再生成してください。生徒と売り台にはリアルタイム照明を使います。

## 근접 보행 모델 / 近距離用の歩行モデル

[MPFB 2.0.18](https://github.com/makehumancommunity/mpfb2/tree/v2.0.18)의 얼굴 두 종류에 [MakeHuman CC0](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html)의 피부, 눈, 눈썹, 머리카락을 조합합니다. [KinemIQ CC0](https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0)의 Walk_forwards를 교복 골격에 맞춥니다. 이동 거리는 시뮬레이션에서 결정하며 클립은 자세만 바꿉니다. 저장소 루트에서 실행하면 임시 폴더에 여섯 가지 미리보기가 생성됩니다.

MPFB の顔 2 種類に MakeHuman の肌、目、眉、髪を組み合わせ、KinemIQ の Walk_forwards を制服モデルの骨格に合わせます。移動距離はシミュレーションで決まり、クリップは姿勢だけを変えます。リポジトリのルートで実行すると一時フォルダに 6 パターンのプレビューが生成されます。

```sh
work=$(mktemp -d)
git clone --depth 1 --branch v2.0.18 https://github.com/makehumancommunity/mpfb2.git "$work/mpfb"
mkdir -p "$work/profile/extensions/user_default"
ln -s "$work/mpfb/src/mpfb" "$work/profile/extensions/user_default/mpfb"
curl -fLsS https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip -o "$work/system.zip"
curl -fLsS https://github.com/Kinemiq/free-game-animations/releases/download/v1.0/KinemIQ_Free_Animations_CC0_GLB.zip -o "$work/clips.zip"
(cd "$work" && printf '%s\n' 'b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107  system.zip' '64ca5ab4a92c9da079c5e88ca509391b0a58a24ccf2a1307b16e2f0fc6b23ffc  clips.zip' | shasum -a 256 -c -)
unzip -q "$work/system.zip" 'eyes/*' 'hair/short0*/*' 'hair/bob02/*' 'eyebrows/eyebrow001/*' 'skins/young_asian*/*' -d "$work/assets"
unzip -q "$work/clips.zip" GLB/Walk_forwards.glb -d "$work"
BLENDER_USER_RESOURCES="$work/profile" throt run -- blender --background --factory-startup --python-exit-code 1 --python assets/blender/walker.py -- "$work/assets" "$work/GLB/Walk_forwards.glb" frontend/public/models/walker.glb "$work"
```

직접 수정할 때는 오브젝트 이름과 골격, 보행 클립을 유지해 같은 이름으로 내보내세요. 원거리용 student.glb는 별도로 유지합니다.

手作業で調整する場合はオブジェクト名、骨格、歩行クリップを維持し、同じファイル名で書き出してください。遠距離用の student.glb は別に残します。
