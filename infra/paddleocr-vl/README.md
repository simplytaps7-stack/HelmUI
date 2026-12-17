# Helm PaddleOCR-VL (Local CPU Docker)

Isolated local OCR service for Helm DDM. Runs PaddleOCR-VL full pipeline (layout + VLM recognition) on CPU only and exposes a small adapter API matching Helm's existing OCR contract (`helm-ocr-v1`).

## What this is

- CPU-only Docker image (no NVIDIA/CUDA/GPU passthrough).
- Official PaddlePaddle CPU install path + official PaddleOCR `doc-parser` package.
- Helm-compatible adapter endpoints:
  - `POST /v1/ocr/jobs`
  - `GET /v1/ocr/jobs/by-submission/{ocrSubmissionId}`
  - `GET /v1/ocr/jobs/{remoteJobId}`
  - `GET /v1/ocr/jobs/{remoteJobId}/result`
  - `GET /health`
- Adapter fetches Helm signed artifact URL, validates hash/size, runs PaddleOCR-VL, returns normalized Helm result schema.

## Safety / constraints

- No `--gpus`. No CUDA image. No GPU runtime.
- No Tesseract fallback.
- No secrets printed/logged.
- Localhost bind only (`127.0.0.1:${PADDLEOCR_VL_HOST_PORT:-8866}`).
- Bounded resources (`cpus`, `mem_limit`, single OCR concurrency by default).
- Persistent model cache volume (`paddleocr_models`) so restart does not re-download models after first warmup.

## Prerequisites

- Docker Desktop with WSL2/Linux containers.
- Helm API running (Windows host) on port 8787.
- Enough disk for image + model cache (several GB; measure on first run).
- Enough RAM for CPU inference (measure; 32GB host / ~12GB Docker VM is tight).

## Setup

1. Create local env file (do not commit real values):

```powershell
cd infra/paddleocr-vl
Copy-Item .env.example .env
# Generate a strong random token and set PADDLEOCR_VL_SERVICE_TOKEN in .env
```

2. Build/start:

```powershell
docker compose --env-file .env up -d --build
```

3. Check health:

```powershell
curl http://127.0.0.1:8866/health
```

First startup may take long while PaddleOCR-VL models download/load.

## Helm config (names only)

Set in `apps/api/.env` (do not commit secrets):

- `PADDLEOCR_VL_ENABLED=true`
- `PADDLEOCR_VL_URL=http://127.0.0.1:8866` (Helm on Windows host -> mapped localhost port)
- `PADDLEOCR_VL_SERVICE_TOKEN=<same token as infra/paddleocr-vl/.env>`
- `HELM_OCR_ARTIFACT_SECRET=<local random secret>` (optional but recommended; defaults to SESSION_SECRET)
- `API_INTERNAL_URL=http://host.docker.internal:8787` (container fetches signed artifact from Helm on host)
- `PADDLEOCR_VL_TIMEOUT_MS=1800000` (CPU cold start can be slow)
- `PADDLEOCR_VL_MAX_PAGES=10` (start small)
- `PADDLEOCR_VL_MAX_CONCURRENCY=1`

Restart Helm API after env changes.

## Networking notes

- Helm (Windows host) calls OCR via `http://127.0.0.1:8866`.
- OCR container calls Helm artifact endpoint via `API_INTERNAL_URL` (`http://host.docker.internal:8787`).
- Do not use `localhost` inside container to reach Helm host.

## Troubleshooting

```powershell
docker compose --env-file .env ps
docker compose --env-file .env logs -f --tail=200
docker stats helm-paddleocr-vl --no-stream
```

Common issues:
- **401 from adapter**: service token mismatch (Helm vs OCR env).
- **Artifact fetch fails**: `API_INTERNAL_URL` not reachable from container; check `host.docker.internal`.
- **Timeout / OOM**: CPU model too large/slow for Docker VM memory; reduce pages, keep concurrency 1, increase timeout, measure, report.
- **Model download slow/fails**: first run needs network; check container logs.

## Stop

```powershell
docker compose --env-file .env down
```

Keep `paddleocr_models` volume to preserve downloaded models.
