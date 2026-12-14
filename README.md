# 교내 학생 이동 시뮬레이터 / 校内移動シミュレーター

쉬는 시간에 반별 이동 그룹이 학교 안 어디에서 서로 마주치는지(합류 후보) 보여주는 시뮬레이터입니다. 한일 공동연구(수학적 모델을 이용한 교내 학생 이동 행동의 모델링 및 예측)의 개발 요청을 바탕으로 만들었습니다.

休み時間にクラスごとの移動グループが校内のどこで出会うか（合流候補）を示すシミュレーターです。日韓共同研究の開発依頼に基づいて作成しました。

> 합류 후보는 실제 혼잡을 뜻하지 않습니다. / 合流候補は実際の混雑を意味しません。
> 현재 데이터는 모두 예시용 가정값입니다. / 現在のデータはすべて例示用の仮の値です。

## 구성 / 構成

| 폴더 | 내용 |
|---|---|
| `frontend/` | React 화면 (자동 진행형 2D 지도 + 3D 개미굴(Three.js), 한국어/日本語, 쉬운 보기/연구자 보기) |
| `server/` | FastAPI 서버. 계산은 Python 엔진을 그대로 부름 |
| `python/school_move_sim/` | Python 시뮬레이션 엔진 (CLI 로도 실행 가능). 실행법은 그 폴더의 README |
| `python/tests/`, `server/tests/` | 자동 테스트 |
| `web/` | 예전 단일 페이지(v0.3). 배포에서는 `/classic/` 에 있음 |
| `deploy/` | 학교 서버 준비·실행 스크립트 |
| `tools/` | 예시 데이터 생성, 예전 웹 빌드, 웹 엔진 Node 실행, 기준 결과 갱신 |

## 학교 서버에 배포 / 学校サーバーへの配置

서버에 SSH 로 접속한 뒤 한 줄. 다시 실행하면 최신 코드로 갱신됩니다.

```bash
curl -fsSL https://raw.githubusercontent.com/IlbonGaboza/school-move-sim/main/deploy/setup-server.sh | bash
```

`docker compose` 로 `api`(FastAPI, 8000) 와 `web`(nginx, 80) 두 컨테이너가 뜨고, nginx 가 `/api` 를 api 로 넘깁니다.

## 개발 / 開発

```bash
# 1) API
pip install -r server/requirements.txt
cd server && uvicorn app:app --reload --port 8000
# 2) 화면 (다른 터미널)
cd frontend && npm install && npm run dev     # http://localhost:5173 , /api 는 8000 으로 프록시
```

## API

| Method | Path | 내용 |
|---|---|---|
| GET | `/api/health` | 상태, 엔진 버전 |
| GET | `/api/sample` | 예시 데이터와 설정, 계단 목록 |
| POST | `/api/validate` | 입력 데이터 검증 결과 |
| POST | `/api/simulate` | 실행 결과 (건물, 그룹 경로, 시각별 위치, 합류 이벤트·만남 두 방식) |
| POST | `/api/export` | 결과 CSV 묶음 (ZIP) |

`simulate`/`export` 본문: `{"data"?: {nodes, edges, groups, floors?}, "config"?: {...}, "scenario"?: {speed_factor, departure, closed_stairs, split, break_seconds}, "scenario_name"?: "..."}`. `data` 가 없으면 예시 데이터를 씁니다.

## 테스트 / テスト

웹 엔진(`web/sim-engine.js`)과 Python 엔진(`python/school_move_sim/core/`)은 같은 규칙으로 계산하며, 같은 입력이면 같은 CSV를 냅니다. 이 일치는 자동 테스트로 확인합니다.

```bash
pip install -r python/requirements-dev.txt
python -m pytest python/tests server/tests -q
```

## 다음 단계 / 次のステップ

1. ~~Python 엔진 정리: 모듈 분리, 입력 검증, 합류 판정 두 방식, 자동 테스트~~ (model 0.2.0)
2. ~~FastAPI 서버 + React 자동 진행형 2D 화면, 반 안에서 나눠 나가기~~ (app 0.4.0)
3. ~~3D "개미굴" 보기 (Three.js, 같은 재생 시계)~~ (app 0.5.0)
4. 실제 평면도·시간표 반영, 일본 연구팀 검토
