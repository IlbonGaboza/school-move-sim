# React 빌드 → nginx 로 제공. /api 는 api 컨테이너로 넘기고, /classic 에 예전 단일 페이지(v0.3)를 둔다.
FROM node:22-alpine AS build
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM nginx:1.27-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
COPY web/index.html /usr/share/nginx/html/classic/index.html
EXPOSE 80
