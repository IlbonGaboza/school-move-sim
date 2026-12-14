#!/usr/bin/env bash
# 학교 서버(Ubuntu) 준비 + 시뮬레이터(API + 화면) 실행. 여러 번 실행해도 안전함 (다시 실행하면 최신 코드로 갱신).
# 사용법 (서버에 SSH 로 접속한 뒤):
#   curl -fsSL https://raw.githubusercontent.com/IlbonGaboza/school-move-sim/main/deploy/setup-server.sh | bash
set -euo pipefail

REPO_URL="https://github.com/IlbonGaboza/school-move-sim.git"
APP_DIR="$HOME/school-move-sim"
PORT="${PORT:-80}"
PUBLIC_URL="${PUBLIC_URL:-http://service.gsmsv.site:22144}"  # 학교 포트포워딩: 80 → 22144

say() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }

say "1/4 기본 도구 설치 (git, curl)"
sudo apt-get update -qq
sudo apt-get install -y -qq git curl ca-certificates >/dev/null

say "2/4 Docker 설치"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
else
  echo "이미 설치됨: $(docker --version)"
fi
sudo usermod -aG docker "$USER" || true
sudo systemctl enable --now docker >/dev/null 2>&1 || true

say "3/4 코드 내려받기 / 갱신"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone "$REPO_URL" "$APP_DIR"
fi

say "4/4 시뮬레이터 실행: API(FastAPI) + 화면(React) — 처음에는 빌드에 몇 분 걸립니다"
sudo docker rm -f sms-web >/dev/null 2>&1 || true   # 예전 단일 페이지 컨테이너 정리
cd "$APP_DIR"
sudo PORT="$PORT" docker compose up -d --build
sudo docker image prune -f >/dev/null 2>&1 || true

for i in $(seq 1 30); do
  if curl -fsS "http://localhost:$PORT/api/health" >/dev/null 2>&1; then
    IP=$(hostname -I | awk '{print $1}')
    say "완료! 브라우저에서 $PUBLIC_URL 를 열어 보세요. (예전 화면: $PUBLIC_URL/classic/ · 서버 안: http://$IP)"
    exit 0
  fi
  sleep 2
done
echo "서버가 응답하지 않습니다. 아래 로그를 Claude 에게 보내 주세요:"
sudo docker compose logs --tail 40
exit 1
