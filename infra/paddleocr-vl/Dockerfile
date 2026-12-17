# CPU-only PaddleOCR-VL adapter for Helm (Linux/WSL2 Docker Desktop).
# Official docs (checked 2026-12-15):
#   https://www.paddleocr.ai/latest/en/version3.x/pipeline_usage/PaddleOCR-VL.html
# CPU manual install path from docs:
#   python -m pip install paddlepaddle==3.2.1 -i https://www.paddlepaddle.org.cn/packages/stable/cpu/
#   python -m pip install -U "paddleocr[doc-parser]>=3.8.0,<3.9.0"
# No --gpus / no CUDA / no nvidia runtime.
FROM python:3.10-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PADDLE_PDX_CACHE_HOME=/models/paddlex \
    PADDLEX_HOME=/models/paddlex \
    PADDLEOCR_VL_HOST=0.0.0.0 \
    PADDLEOCR_VL_PORT=8080 \
    HOME=/models

# System libs required by OpenCV/PaddlePaddle on minimal Debian (per official docs).
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 libgomp1 libglib2.0-0 libsm6 libxext6 libxrender1 curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt /app/requirements.txt

# Pin versions for reproducibility. CPU wheel index is official PaddlePaddle source.
RUN python -m pip install --upgrade pip==24.3.1 setuptools==75.8.0 wheel==0.45.1 \
 && python -m pip install paddlepaddle==3.2.1 -i https://www.paddlepaddle.org.cn/packages/stable/cpu/ \
 && python -m pip install -r /app/requirements.txt \
 && python -m pip install "paddleocr[doc-parser]==3.8.0" "paddlex==3.8.0"

COPY app /app/app

RUN useradd -m -u 10001 ocruser \
 && mkdir -p /models/paddlex /tmp/helm-ocr \
 && chown -R ocruser:ocruser /app /models /tmp/helm-ocr \
 && chmod -R 777 /models /tmp/helm-ocr
USER ocruser

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=10s --start-period=600s --retries=10 \
  CMD curl -fsS http://127.0.0.1:8080/health || exit 1

CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080"]
