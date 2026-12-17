import asyncio
import hashlib
import json
import logging
import os
import tempfile
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import requests
from fastapi import FastAPI, Header, Request
from fastapi.responses import JSONResponse

APP_VERSION = "helm-paddleocr-vl-adapter-1"
LOG_LEVEL = os.getenv("PADDLEOCR_VL_LOG_LEVEL", "INFO").upper()
logging.basicConfig(level=getattr(logging, LOG_LEVEL, logging.INFO), format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("helm-paddleocr-vl")

SERVICE_TOKEN = os.getenv("PADDLEOCR_VL_SERVICE_TOKEN", "")
MAX_CONCURRENCY = max(1, int(os.getenv("PADDLEOCR_VL_MAX_CONCURRENCY", "1")))
PAGE_TIMEOUT_SECONDS = max(30, int(os.getenv("PADDLEOCR_VL_PAGE_TIMEOUT_SECONDS", "900")))
CONFIGURED_MODEL_VERSION = os.getenv("PADDLEOCR_VL_DEFAULT_MODEL_VERSION", "PaddleOCR-VL-1.5")
CONFIGURED_PIPELINE_VERSION = os.getenv("PADDLEOCR_VL_DEFAULT_PIPELINE_VERSION", "PaddleOCR-VL-1.5")
# Actual runtime values are detected after pipeline load; defaults are config labels only.
DEFAULT_MODEL_VERSION = CONFIGURED_MODEL_VERSION
DEFAULT_PIPELINE_VERSION = CONFIGURED_PIPELINE_VERSION
PREWARM = os.getenv("PADDLEOCR_VL_PREWARM", "false").lower() == "true"
TMP_ROOT = Path(os.getenv("PADDLEOCR_VL_TMP", "/tmp/helm-ocr"))
TMP_ROOT.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Helm PaddleOCR-VL Adapter", version=APP_VERSION)
_jobs: dict[str, dict[str, Any]] = {}
_by_submission: dict[str, str] = {}
_lock = asyncio.Lock()
_sem = asyncio.Semaphore(MAX_CONCURRENCY)
_pipeline: Any = None
_pipeline_lock = asyncio.Lock()
_pipeline_info: dict[str, Any] = {
    "loaded": False,
    "loading": False,
    "configuredModelVersion": CONFIGURED_MODEL_VERSION,
    "configuredPipelineVersion": CONFIGURED_PIPELINE_VERSION,
    "modelVersion": None,
    "pipelineVersion": None,
    "paddleocrVersion": None,
    "paddlexVersion": None,
    "runtimeModelName": None,
    "loadSeconds": None,
    "error": None,
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def err(code: str, message: str, retryable: bool = False, status: int = 400, details: Any = None):
    payload = {"error": {"code": code, "message": message, "retryable": retryable}}
    if details is not None:
        payload["error"]["details"] = details
    return JSONResponse(status_code=status, content=payload)


def auth_ok(authorization: Optional[str]) -> bool:
    if not SERVICE_TOKEN:
        return False
    if not authorization or not authorization.startswith("Bearer "):
        return False
    token = authorization.split(" ", 1)[1].strip()
    return bool(token) and token == SERVICE_TOKEN


def require_auth(authorization: Optional[str]):
    if not SERVICE_TOKEN:
        return err("service_misconfigured", "service token not configured", False, 503)
    if not auth_ok(authorization):
        return err("unauthorized", "invalid bearer token", False, 401)
    return None


def canonicalize(value: Any) -> Any:
    if isinstance(value, list):
        return [canonicalize(v) for v in value]
    if isinstance(value, dict):
        return {k: canonicalize(value[k]) for k in sorted(value.keys())}
    return value


def canonical_json_hash(value: Any) -> str:
    return hashlib.sha256(json.dumps(canonicalize(value), separators=(",", ":"), ensure_ascii=False).encode("utf-8")).hexdigest()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def job_public(job: dict[str, Any]) -> dict[str, Any]:
    return {
        "jobId": job["jobId"],
        "ocrSubmissionId": job["ocrSubmissionId"],
        "status": job["status"],
        "submittedAt": job.get("submittedAt"),
        "updatedAt": job.get("updatedAt"),
        "error": job.get("error"),
    }


async def get_pipeline():
    global _pipeline
    async with _pipeline_lock:
        if _pipeline is not None:
            return _pipeline
        _pipeline_info["loading"] = True
        _pipeline_info["error"] = None

        def _load():
            from paddleocr import PaddleOCRVL  # type: ignore
            import paddleocr as _paddleocr  # type: ignore
            import paddlex as _paddlex  # type: ignore

            # Full PaddleOCR-VL pipeline (layout + VL recognition), CPU.
            pipeline = PaddleOCRVL()
            info: dict[str, Any] = {
                "paddleocrVersion": getattr(_paddleocr, "__version__", None),
                "paddlexVersion": getattr(_paddlex, "__version__", None),
                "runtimeModelName": None,
            }
            try:
                pp = getattr(pipeline, "paddlex_pipeline", None)
                name = getattr(pp, "pipeline_name", None) or getattr(pp, "_name", None)
                if isinstance(name, str) and name:
                    info["runtimeModelName"] = name
            except Exception:
                pass
            return pipeline, info

        logger.info("loading PaddleOCR-VL pipeline (CPU)")
        t0 = time.time()
        try:
            _pipeline, info = await asyncio.to_thread(_load)
            _pipeline_info["loaded"] = True
            _pipeline_info["loadSeconds"] = round(time.time() - t0, 3)
            _pipeline_info["paddleocrVersion"] = info.get("paddleocrVersion")
            _pipeline_info["paddlexVersion"] = info.get("paddlexVersion")
            _pipeline_info["runtimeModelName"] = info.get("runtimeModelName")
            # Do not guess model version; report configured label and detected runtime package/model info.
            _pipeline_info["modelVersion"] = _pipeline_info.get("runtimeModelName")  # None unless reliably detected
            _pipeline_info["pipelineVersion"] = _pipeline_info.get("pipelineVersion")
            logger.info("PaddleOCR-VL pipeline loaded in %.2fs", _pipeline_info["loadSeconds"])
            return _pipeline
        except Exception as e:
            _pipeline_info["error"] = str(e)[:500]
            logger.exception("failed to load PaddleOCR-VL pipeline")
            raise
        finally:
            _pipeline_info["loading"] = False


def _predict_sync(pipeline: Any, input_path: str):
    return list(pipeline.predict(input=input_path))


def _pick_text(value: Any) -> str:
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, dict):
        # PaddleOCR/PaddleX 3.8 MarkdownMixin.markdown() returns:
        # {"markdown_texts": "...", "markdown_images": {...}, "page_continuation_flags": ...}
        for k in ("markdown_texts", "markdown_text", "markdown", "md", "text", "content"):
            v = value.get(k)
            if isinstance(v, str) and v.strip():
                return v.strip()
        for k in ("res", "result"):
            v = value.get(k)
            if isinstance(v, (str, dict)):
                t = _pick_text(v)
                if t:
                    return t
    return ""


def _markdown_from_item(item: Any) -> str:
    # Prefer structured markdown result over plain text.
    for attr in ("markdown", "_to_markdown", "to_markdown", "md", "text"):
        try:
            v = getattr(item, attr, None)
            if callable(v):
                v = v()
        except Exception:
            continue
        t = _pick_text(v)
        if t:
            return t
    # Dict-like fallback (some pipeline results expose .res/.json).
    for attr in ("res", "json", "to_dict", "dict"):
        try:
            v = getattr(item, attr, None)
            if callable(v):
                v = v()
        except Exception:
            continue
        t = _pick_text(v)
        if t:
            return t
    if isinstance(item, dict):
        return _pick_text(item)
    return ""


def _page_count_from_pdf(path: Path) -> Optional[int]:
    try:
        from pypdf import PdfReader

        return len(PdfReader(str(path)).pages)
    except Exception:
        return None


def _normalize_pages(items: list[Any], file_id: str, requested_pages: Optional[list[int]], total_pages: Optional[int]) -> tuple[list[dict[str, Any]], list[str]]:
    pages: list[dict[str, Any]] = []
    warnings: list[str] = []
    for i, item in enumerate(items, start=1):
        page_no = None
        for attr in ("page_index", "page_no", "pageNo", "page"):
            try:
                v = getattr(item, attr, None)
            except Exception:
                v = None
            if isinstance(v, int):
                page_no = v
                break
            if isinstance(v, float) and v.is_integer():
                page_no = int(v)
                break
        if page_no is None and isinstance(item, dict):
            for k in ("page_index", "page_no", "pageNo", "page"):
                v = item.get(k)
                if isinstance(v, int):
                    page_no = v
                    break
        if page_no is None:
            page_no = i
        # PaddleOCR/PaddleX page_index is commonly 0-based.
        if page_no == i - 1 or (len(items) > 1 and page_no == 0 and i == 1):
            page_no = i
        if len(items) > 1 and 0 <= page_no < len(items) and any(getattr(it, "page_index", None) == i - 1 for it in [item]):
            page_no = i
        if page_no < 1:
            page_no = i
        md = _markdown_from_item(item)
        txt = md.strip()
        pages.append({
            "pageNo": page_no,
            "sourceRef": f"file:{file_id}#page={page_no}",
            "text": txt,
            "markdown": md,
            "blocks": ([{
                "blockId": f"p{page_no}_b1",
                "type": "text",
                "pageNo": page_no,
                "readingOrder": 1,
                "sourceRef": f"file:{file_id}#page={page_no}&block=1",
                "text": txt,
            }] if txt else []),
            "warnings": ([] if txt else ["ocr_no_text_detected"]),
        })

    pages.sort(key=lambda p: (int(p.get("pageNo", 0)),))
    # Deduplicate/canonicalize page numbers while preserving order.
    seen: set[int] = set()
    normalized: list[dict[str, Any]] = []
    for idx, p in enumerate(pages, start=1):
        pn = int(p.get("pageNo") or idx)
        if pn in seen:
            pn = idx
        seen.add(pn)
        p["pageNo"] = pn
        p["sourceRef"] = f"file:{file_id}#page={pn}"
        for b in p.get("blocks") or []:
            b["pageNo"] = pn
            b["sourceRef"] = f"file:{file_id}#page={pn}&block=1"
        normalized.append(p)
    pages = normalized

    if requested_pages is not None:
        requested = [int(x) for x in requested_pages]
        keep = set(requested)
        pages = [p for p in pages if int(p["pageNo"]) in keep]
        present = {int(p["pageNo"]) for p in pages}
        for n in requested:
            if n not in present:
                warnings.append(f"requested_page_missing_{n}")
                pages.append({
                    "pageNo": n,
                    "sourceRef": f"file:{file_id}#page={n}",
                    "text": "",
                    "markdown": "",
                    "blocks": [],
                    "warnings": ["requested_page_missing"],
                })
        pages.sort(key=lambda p: int(p.get("pageNo", 0)))

    if not pages:
        count = len(requested_pages) if requested_pages else (total_pages or 1)
        nums = requested_pages if requested_pages else list(range(1, count + 1))
        for pn in nums:
            pages.append({
                "pageNo": int(pn),
                "sourceRef": f"file:{file_id}#page={int(pn)}",
                "text": "",
                "markdown": "",
                "blocks": [],
                "warnings": ["ocr_no_text_detected"],
            })
        warnings.append("ocr_empty_pipeline_result")

    return pages, warnings


def _compute_result_hash(result: dict[str, Any]) -> str:
    copy = dict(result)
    for k in ("ocrResultHash", "metrics", "warnings", "error"):
        copy.pop(k, None)
    # Keep only contract-significant fields.
    payload = {
        "contractVersion": copy.get("contractVersion"),
        "ocrSubmissionId": copy.get("ocrSubmissionId"),
        "remoteJobId": copy.get("remoteJobId"),
        "status": copy.get("status"),
        "source": copy.get("source"),
        "model": {
            "name": (copy.get("model") or {}).get("name"),
            "version": (copy.get("model") or {}).get("version"),
            "pipelineVersion": (copy.get("model") or {}).get("pipelineVersion"),
        },
        "pages": copy.get("pages"),
    }
    return canonical_json_hash(payload)


def _fetch_artifact(url: str) -> bytes:
    headers = {"authorization": f"Bearer {SERVICE_TOKEN}"}
    with requests.get(url, headers=headers, stream=True, timeout=(15, 120)) as r:
        r.raise_for_status()
        return r.content


async def process_job(job_id: str):
    async with _sem:
        async with _lock:
            job = _jobs.get(job_id)
            if not job:
                return
            job["status"] = "running"
            job["updatedAt"] = now_iso()
        t0 = time.time()
        try:
            req = job["request"]
            src = req["source"]
            doc = req.get("document") or {}
            page_range = doc.get("pageRange") or {"mode": "all"}
            mode = page_range.get("mode") or "all"
            requested_pages = page_range.get("pages") if mode == "pages" else None
            if requested_pages is not None:
                if not isinstance(requested_pages, list) or not all(isinstance(x, int) and x > 0 for x in requested_pages):
                    raise ValueError("invalid_page_range")
                requested_pages = sorted(set(int(x) for x in requested_pages))
            artifact_url = str(src.get("artifactUrl") or "")
            if not artifact_url:
                raise ValueError("missing_artifact_url")

            data = await asyncio.to_thread(_fetch_artifact, artifact_url)
            actual_size = len(data)
            actual_hash = sha256_bytes(data)
            expected_size = int(src.get("sizeBytes", actual_size))
            expected_hash = str(src.get("sha256", actual_hash))
            if expected_size != actual_size:
                raise ValueError("source_size_mismatch")
            if expected_hash != actual_hash:
                raise ValueError("source_hash_mismatch")

            mime = str(src.get("mimeType", "")).lower()
            filename = str(src.get("filename") or "input")
            suffix = ".pdf" if mime == "application/pdf" or filename.lower().endswith(".pdf") else Path(filename).suffix or ".bin"
            with tempfile.TemporaryDirectory(dir=str(TMP_ROOT)) as td:
                input_path = Path(td) / f"input{suffix}"
                input_path.write_bytes(data)
                total_pages = _page_count_from_pdf(input_path) if suffix.lower() == ".pdf" else 1
                pipeline = await get_pipeline()
                predict_started = time.time()
                try:
                    results = await asyncio.wait_for(asyncio.to_thread(_predict_sync, pipeline, str(input_path)), timeout=PAGE_TIMEOUT_SECONDS)
                except asyncio.TimeoutError as e:
                    raise TimeoutError("paddleocr_predict_timeout") from e
                predict_seconds = round(time.time() - predict_started, 3)

            pages, warnings = _normalize_pages(results, str(src.get("fileId") or "file"), requested_pages, total_pages)
            # Keep configured label separate; report detected package runtime when available. Do not guess model ID.
            model_version = str(_pipeline_info.get("runtimeModelName") or (_pipeline_info.get("paddleocrVersion") and f"paddleocr-{_pipeline_info.get('paddleocrVersion')}-model-unverified") or CONFIGURED_MODEL_VERSION)
            pipeline_version = str(_pipeline_info.get("paddlexVersion") and f"paddlex-{_pipeline_info.get('paddlexVersion')}" or CONFIGURED_PIPELINE_VERSION)
            result = {
                "contractVersion": "helm-ocr-v1",
                "ocrSubmissionId": req.get("ocrSubmissionId"),
                "remoteJobId": job["jobId"],
                "status": "succeeded",
                "source": {
                    "fileId": src.get("fileId"),
                    "sha256": actual_hash,
                    "mimeType": src.get("mimeType"),
                    "sizeBytes": actual_size,
                },
                "model": {
                    "name": "PaddleOCR-VL",
                    "version": model_version,
                    "pipelineVersion": pipeline_version,
                    "runtime": "paddle-cpu-local",
                },
                "metrics": {
                    "durationMs": int((time.time() - t0) * 1000),
                    "pageCount": total_pages or len(pages),
                    "pagesOcred": len(pages),
                    "pagesSkipped": max(0, (total_pages or len(pages)) - len(pages)),
                    "predictSeconds": predict_seconds,
                },
                "ocrResultHash": "",
                "pages": pages,
                "warnings": warnings,
                "error": None,
            }
            result["ocrResultHash"] = _compute_result_hash(result)
            async with _lock:
                job["status"] = "succeeded"
                job["updatedAt"] = now_iso()
                job["result"] = result
                job["error"] = None
                job["metrics"] = result.get("metrics")
        except Exception as e:
            msg = str(e) or e.__class__.__name__
            code = "ocr_processing_failed"
            retryable = True
            if isinstance(e, ValueError):
                code = msg
                retryable = False
            if isinstance(e, TimeoutError):
                code = "ocr_timeout"
                retryable = True
            if "401" in msg or "403" in msg:
                code = "artifact_fetch_unauthorized"
                retryable = False
            if "404" in msg:
                code = "artifact_not_found"
                retryable = False
            logger.exception("ocr job failed jobId=%s code=%s", job_id, code)
            failure = {
                "contractVersion": "helm-ocr-v1",
                "ocrSubmissionId": job["request"].get("ocrSubmissionId"),
                "remoteJobId": job["jobId"],
                "status": "failed",
                "source": {
                    "fileId": job["request"].get("source", {}).get("fileId"),
                    "sha256": job["request"].get("source", {}).get("sha256"),
                    "mimeType": job["request"].get("source", {}).get("mimeType"),
                    "sizeBytes": job["request"].get("source", {}).get("sizeBytes"),
                },
                "model": {
                    "name": "PaddleOCR-VL",
                    "version": str(job["request"].get("processing", {}).get("modelVersion") or DEFAULT_MODEL_VERSION),
                    "pipelineVersion": str(job["request"].get("processing", {}).get("pipelineVersion") or DEFAULT_PIPELINE_VERSION),
                    "runtime": "paddle-cpu-local",
                },
                "metrics": {"durationMs": int((time.time() - t0) * 1000)},
                "ocrResultHash": "",
                "pages": [],
                "warnings": [],
                "error": {"code": code, "message": msg[:1000], "retryable": retryable},
            }
            failure["ocrResultHash"] = _compute_result_hash(failure)
            async with _lock:
                job["status"] = "failed"
                job["updatedAt"] = now_iso()
                job["error"] = failure["error"]
                job["result"] = failure


@app.get("/health")
async def health():
    return {
        "ok": True,
        "service": "helm-paddleocr-vl-adapter",
        "version": APP_VERSION,
        "pipelineLoaded": _pipeline_info.get("loaded", False),
        "pipelineLoading": _pipeline_info.get("loading", False),
        # configured* = env/default labels only; runtime* = detected after actual load
        "configuredModelVersion": _pipeline_info.get("configuredModelVersion"),
        "configuredPipelineVersion": _pipeline_info.get("configuredPipelineVersion"),
        "runtimeModelName": _pipeline_info.get("runtimeModelName"),
        "paddleocrVersion": _pipeline_info.get("paddleocrVersion"),
        "paddlexVersion": _pipeline_info.get("paddlexVersion"),
        "modelVersion": _pipeline_info.get("modelVersion"),
        "pipelineVersion": _pipeline_info.get("pipelineVersion"),
        "loadSeconds": _pipeline_info.get("loadSeconds"),
        "concurrency": MAX_CONCURRENCY,
        "error": _pipeline_info.get("error"),
    }


@app.post("/v1/ocr/jobs")
async def submit_job(request: Request, authorization: Optional[str] = Header(default=None)):
    auth_err = require_auth(authorization)
    if auth_err:
        return auth_err
    try:
        body = await request.json()
    except Exception:
        return err("invalid_json", "invalid JSON body", False, 400)

    for key in ("ocrSubmissionId", "source", "document", "processing"):
        if key not in body:
            return err("invalid_request", f"missing field: {key}", False, 400)
    submission_id = str(body.get("ocrSubmissionId") or "").strip()
    if not submission_id:
        return err("invalid_request", "ocrSubmissionId required", False, 400)
    source = body.get("source") or {}
    for key in ("fileId", "sha256", "artifactUrl", "mimeType", "sizeBytes"):
        if not source.get(key):
            return err("invalid_request", f"missing source.{key}", False, 400)

    async with _lock:
        existing_id = _by_submission.get(submission_id)
        if existing_id:
            job = _jobs.get(existing_id)
            if job:
                return JSONResponse(status_code=200, content={"job": job_public(job), "idempotent": True})
        job_id = f"ocrjob_{uuid.uuid4().hex[:24]}"
        job = {
            "jobId": job_id,
            "ocrSubmissionId": submission_id,
            "status": "queued",
            "submittedAt": now_iso(),
            "updatedAt": now_iso(),
            "request": body,
            "result": None,
            "error": None,
        }
        _jobs[job_id] = job
        _by_submission[submission_id] = job_id

    asyncio.create_task(process_job(job_id))
    return JSONResponse(status_code=202, content={"job": job_public(job), "idempotent": False})


@app.get("/v1/ocr/jobs/by-submission/{submission_id}")
async def get_by_submission(submission_id: str, authorization: Optional[str] = Header(default=None)):
    auth_err = require_auth(authorization)
    if auth_err:
        return auth_err
    async with _lock:
        job_id = _by_submission.get(submission_id)
        job = _jobs.get(job_id) if job_id else None
    if not job:
        return err("not_found", "submission not found", False, 404)
    return {"job": job_public(job)}


@app.get("/v1/ocr/jobs/{job_id}")
async def get_job(job_id: str, authorization: Optional[str] = Header(default=None)):
    auth_err = require_auth(authorization)
    if auth_err:
        return auth_err
    async with _lock:
        job = _jobs.get(job_id)
    if not job:
        return err("not_found", "job not found", False, 404)
    return {"job": job_public(job)}


@app.get("/v1/ocr/jobs/{job_id}/result")
async def get_job_result(job_id: str, authorization: Optional[str] = Header(default=None)):
    auth_err = require_auth(authorization)
    if auth_err:
        return auth_err
    async with _lock:
        job = _jobs.get(job_id)
        if not job:
            return err("not_found", "job not found", False, 404)
        status = job.get("status")
        result = job.get("result")
    if status in ("queued", "running"):
        return err("not_ready", "job not ready", True, 409, {"status": status})
    if not result:
        return err("not_found", "result not found", False, 404)
    return JSONResponse(status_code=200, content=result)


@app.on_event("startup")
async def startup():
    logger.info("helm paddleocr-vl adapter starting version=%s concurrency=%s", APP_VERSION, MAX_CONCURRENCY)
    if PREWARM:
        try:
            await get_pipeline()
        except Exception:
            logger.exception("prewarm failed (service will still start)")
