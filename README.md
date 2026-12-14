# 교내 학생 이동 시뮬레이터 / 校内移動シミュレーター

쉬는 시간에 반별 이동 그룹이 학교 안 어디에서 서로 마주치는지(합류 후보) 보여주는 시뮬레이터입니다. 한일 공동연구(수학적 모델을 이용한 교내 학생 이동 행동의 모델링 및 예측)의 개발 요청을 바탕으로 만들었습니다.

休み時間にクラスごとの移動グループが校内のどこで出会うか（合流候補）を示すシミュレーターです。日韓共同研究の開発依頼に基づいて作成しました。

> 합류 후보는 실제 혼잡을 뜻하지 않습니다. / 合流候補は実際の混雑を意味しません。
> 현재 데이터는 모두 예시용 가정값입니다. / 現在のデータはすべて例示用の仮の値です。

## 구성 / 構成

| 폴더 | 내용 |
|---|---|
| `web/` | 브라우저 시뮬레이터. `index.html` 하나로 동작 (한국어/日本語, 쉬운 보기/연구자 보기) |
| `python/school_move_sim/` | Python 시뮬레이터 (NetworkX). 실행법은 그 폴더의 README |
| `python/tests/` | 자동 테스트: 기준 결과 비교, 웹·Python 일치, 입력 검증, 합류 판정 |
| `tools/` | 예시 데이터 생성, 웹 페이지 빌드, 웹 엔진 Node 실행, 기준 결과 갱신 |

## 빠른 시작 / クイックスタート

```bash
# Web: web/index.html 을 브라우저로 열기 / ブラウザで開く

# Python
cd python/school_move_sim
pip install -r requirements.txt
python run.py --animate

# 웹 페이지 다시 빌드 (web/index.src.html + sim-engine.js + 예시 데이터 → web/index.html)
python tools/build_web.py
```

## 테스트 / テスト

웹 엔진(`web/sim-engine.js`)과 Python 엔진(`python/school_move_sim/core/`)은 같은 규칙으로 계산하며, 같은 입력이면 같은 CSV를 냅니다. 이 일치는 자동 테스트로 확인합니다.

```bash
pip install -r python/requirements-dev.txt
python -m pytest python/tests -q
```

## 다음 단계 / 次のステップ

1. ~~Python 엔진 정리: 모듈 분리, 입력 검증, 합류 판정 두 방식, 자동 테스트~~ (model 0.2.0)
2. 자동 진행형 화면 + 이벤트 타임라인
3. 3D "개미굴" 보기
4. 실제 평면도·시간표 반영, 일본 연구팀 검토
