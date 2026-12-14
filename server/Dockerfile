# Python 엔진 + FastAPI. 빌드 컨텍스트는 저장소 루트.
FROM python:3.12-slim
WORKDIR /app
COPY server/requirements.txt server/requirements.txt
RUN pip install --no-cache-dir -r server/requirements.txt
COPY python/school_move_sim python/school_move_sim
COPY server server
ENV ENGINE_DIR=/app/python/school_move_sim PYTHONDONTWRITEBYTECODE=1
WORKDIR /app/server
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
