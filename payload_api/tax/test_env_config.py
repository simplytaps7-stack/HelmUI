"""Env loader: blank .env values count as unset, bad values give a readable error, missing keys are reported at boot."""
import os, subprocess, sys, tempfile, json
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
API = os.path.join(ROOT, "apps", "api")
TSX = os.path.join(API, "node_modules", ".bin", "tsx")
ENV_TS = os.path.join(API, "src", "config", "env.ts").replace("\\", "/")
BLANKS = {k: "" for k in ["PADDLEOCR_VL_TIMEOUT_MS", "PADDLEOCR_VL_MAX_PAGES", "PADDLEOCR_VL_MAX_CONCURRENCY", "PADDLEOCR_VL_ALLOW_SYNC", "PADDLEOCR_VL_ARTIFACT_TTL_MS", "AI_TIMEOUT_MS", "AI_MAX_RETRIES",
    # The API also reads apps/api/.env and the root .env; a blank real env var wins over those files, so local keys stay out of the test.
    "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "LLM_API_KEY", "OPENAI_API_KEY", "DATABASE_URL", "AUTH_COOKIE_SECURE", "PADDLEOCR_VL_ENABLED"]}
SCRIPT = f"import('file://{ENV_TS}').then(m => console.log(JSON.stringify({{env: m.env, missing: m.missingConfig()}})))"
passed = 0

def run(extra):
    base = {k: v for k, v in os.environ.items() if k in ("PATH", "HOME", "SYSTEMROOT", "APPDATA", "TEMP", "TMP")}
    with tempfile.TemporaryDirectory() as cwd:  # empty cwd: dotenv finds no .env
        return subprocess.run([TSX, "-e", SCRIPT], cwd=cwd, env={**base, "HELM_SKIP_ENV_FILES": "1", **extra}, capture_output=True, text=True, timeout=60)

def check(name, ok, detail=""):
    global passed
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f" :: {detail}"))
    if not ok: sys.exit(1)
    passed += 1

r = run(BLANKS)
check("blank PADDLEOCR_*/numeric/enum lines boot instead of crashing", r.returncode == 0, r.stderr[-400:])
out = json.loads(r.stdout.strip().splitlines()[-1])
check("blank numeric is treated as unset", "PADDLEOCR_VL_TIMEOUT_MS" not in out["env"] and out["env"]["PORT"] == 8787)
keys = " ".join(m["key"] for m in out["missing"])
check("missing keys are reported (LLM, Google, DB)", all(k in keys for k in ["LLM_API_KEY", "GOOGLE_CLIENT_ID", "DATABASE_URL"]), keys)

r = run({**BLANKS, "GOOGLE_CLIENT_ID": "x", "GOOGLE_CLIENT_SECRET": "y", "LLM_API_KEY": "k"})
keys = " ".join(m["key"] for m in json.loads(r.stdout.strip().splitlines()[-1])["missing"])
check("configured keys are not reported", "GOOGLE_CLIENT_ID" not in keys and "LLM_API_KEY (" not in keys, keys)

r = run({**BLANKS, "NODE_ENV": "production", "APP_WEB_URL": "http://localhost:5173"})
check("secure cookie on plain http is flagged", "AUTH_COOKIE_SECURE" in r.stdout, r.stdout[-300:])

r = run({**BLANKS, "PADDLEOCR_VL_MAX_PAGES": "abc"})
check("bad value fails with the key name and a fix hint", r.returncode != 0 and "PADDLEOCR_VL_MAX_PAGES" in r.stderr and "apps/api/.env" in r.stderr, r.stderr[-400:])

print(f"\n{passed}/{passed} env config checks passed")
