"""Step 20 smoke: Playwright browser session live stream + input (SSE/CDP)."""
from __future__ import annotations
import json, os, sys, time, urllib.request, urllib.error, http.cookiejar
from typing import Any, Dict, Optional, Tuple

BASE = (sys.argv[sys.argv.index('--base-url') + 1] if '--base-url' in sys.argv else os.environ.get('HELM_API_BASE_URL') or 'http://127.0.0.1:8787').rstrip('/')

class SmokeError(RuntimeError):
    def __init__(self, code: str, message: str, *, status: int = 0, details: Any = None):
        super().__init__(message); self.code = code; self.status = status; self.details = details

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

def call(method: str, path: str, body: Any = None, headers: Optional[Dict[str,str]] = None, timeout: float = 30.0) -> Tuple[int, Dict[str,str], Any, str]:
    data = None if body is None else json.dumps(body).encode('utf-8')
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header('Accept', 'application/json')
    if body is not None: req.add_header('Content-Type', 'application/json')
    for k,v in (headers or {}).items(): req.add_header(k, v)
    try:
        with opener.open(req, timeout=timeout) as resp:
            raw = resp.read().decode('utf-8', errors='replace')
            try: parsed = json.loads(raw) if raw else None
            except Exception: parsed = None
            return resp.status, dict(resp.headers.items()), parsed, raw
    except urllib.error.HTTPError as e:
        raw = e.read().decode('utf-8', errors='replace')
        try: parsed = json.loads(raw) if raw else None
        except Exception: parsed = None
        return e.code, dict(e.headers.items()), parsed, raw

def expect_status(status: int, expected: int, raw: str, parsed: Any):
    if status != expected: raise SmokeError('unexpected_status', f'expected {expected} got {status}', status=status, details=parsed or raw[:400])

def run():
    s, _, p, r = call('POST', '/v1/auth/dev-session', {'email':'step20-smoke@example.com','name':'Step20 Smoke'})
    expect_status(s, 200, r, p)
    s, _, p, r = call('POST', '/v1/browser/sessions', {'title':'step20 smoke'})
    if s != 201:
        raise SmokeError('create_failed', f'create browser session failed: {s}', status=s, details=p or r[:400])
    bid = (p.get('session') or p.get('browserSession') or {}).get('id')
    # a blank page paints nothing, so open a real one before waiting for frames
    s, _, p, r = call('POST', f'/v1/browser/sessions/{bid}/navigate', {'url': os.environ.get('SMOKE_URL', 'https://example.com'), 'actor':'agent'})
    expect_status(s, 200, r, p)
    req = urllib.request.Request(BASE + f'/v1/browser/sessions/{bid}/live', method='GET')
    req.add_header('Accept', 'text/event-stream')
    # copy cookies
    opener.addheaders = []
    jar.add_cookie_header(req)
    got_ready = False; got_frame = False
    with opener.open(req, timeout=30) as resp:
        if resp.status != 200: raise SmokeError('live_status', f'live status {resp.status}', status=resp.status)
        start = time.time(); buf = b''
        while time.time() - start < 15:
            chunk = resp.read1(4096)
            if not chunk: break
            buf += chunk
            text = buf.decode('utf-8', errors='ignore')
            if 'event: ready' in text: got_ready = True
            if 'event: frame' in text and '"data":"' in text: got_frame = True
            if got_ready and got_frame: break
    if not got_ready: raise SmokeError('no_ready', 'did not receive ready event from live stream')
    if not got_frame: raise SmokeError('no_frame', 'did not receive frame event from live stream')
    s, _, p, r = call('POST', f'/v1/browser/sessions/{bid}/input', {'type':'scroll','deltaY':120,'actor':'human'})
    expect_status(s, 200, r, p)
    s, _, p, r = call('POST', f'/v1/browser/sessions/{bid}/input', {'type':'text','text':'hello','actor':'human'})
    expect_status(s, 200, r, p)
    # unauth: plain request without cookies
    req2 = urllib.request.Request(BASE + f'/v1/browser/sessions/{bid}/live', method='GET')
    req2.add_header('Accept', 'text/event-stream')
    try:
        with urllib.request.urlopen(req2, timeout=10) as resp:
            us = resp.status
    except urllib.error.HTTPError as e:
        us = e.code
    if us not in (401, 403): raise SmokeError('auth_expected', f'expected 401/403 unauth live, got {us}', status=us)
    return {'base': BASE, 'browserSessionId': bid, 'live': {'ready': got_ready, 'frame': got_frame}, 'input': 'ok', 'unauth': us}

if __name__ == '__main__':
    try:
        out = run(); print(json.dumps({'ok': True, **out}, ensure_ascii=False))
    except SmokeError as e:
        print(json.dumps({'ok': False, 'code': e.code, 'message': str(e), 'status': e.status, 'details': e.details}, ensure_ascii=False)); sys.exit(1)
    except Exception as e:
        print(json.dumps({'ok': False, 'code': 'unexpected', 'message': str(e)}, ensure_ascii=False)); sys.exit(1)
