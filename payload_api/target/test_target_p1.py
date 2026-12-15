#!/usr/bin/env python3
"""Target track smoke/contract script for Browser/Desktop sessions."""
from __future__ import annotations
import argparse, json, urllib.error, urllib.request
from dataclasses import dataclass

@dataclass
class R:
    status: int
    body: dict
    text: str

class C:
    def __init__(self, base: str):
        self.base = base.rstrip('/')
        self.cookie = ''
    def req(self, method: str, path: str, body: dict | None = None):
        data = json.dumps(body).encode() if body is not None else None
        headers = {'Accept': 'application/json'}
        if body is not None: headers['Content-Type'] = 'application/json'
        if self.cookie: headers['Cookie'] = self.cookie
        r = urllib.request.Request(self.base + path, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(r, timeout=20) as resp:
                raw = resp.read().decode('utf-8', errors='replace')
                c = resp.headers.get('Set-Cookie')
                if c: self.cookie = c.split(';',1)[0]
                try: b = json.loads(raw) if raw else {}
                except Exception: b = {'raw': raw}
                return R(resp.status, b, raw)
        except urllib.error.HTTPError as e:
            raw = e.read().decode('utf-8', errors='replace')
            try: b = json.loads(raw) if raw else {}
            except Exception: b = {'raw': raw}
            return R(e.code, b, raw)

def ok(name, cond, detail=''):
    print(('PASS' if cond else 'FAIL') + f' {name}' + (f' - {detail}' if detail else ''))
    return bool(cond)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base-url', default='http://localhost:8787')
    args = ap.parse_args()
    c = C(args.base_url)
    fails = 0
    r = c.req('POST', '/v1/auth/dev-session', {})
    fails += 0 if ok('dev session', r.status in (200,201), f'status={r.status}') else 1
    r = c.req('POST', '/v1/browser/sessions', {'title': 'Target browser smoke', 'url': 'https://example.com'})
    bid = (r.body.get('session') or {}).get('id')
    fails += 0 if ok('create browser session', r.status == 201 and isinstance(bid,str), f'status={r.status} id={bid}') else 1
    r = c.req('GET', '/v1/browser/sessions')
    fails += 0 if ok('list browser sessions', r.status == 200 and any(s.get('id')==bid for s in r.body.get('sessions',[])), f'status={r.status}') else 1
    r = c.req('GET', f'/v1/browser/sessions/{bid}')
    fails += 0 if ok('get browser session', r.status == 200 and (r.body.get('session') or {}).get('mode')=='browser', f'status={r.status}') else 1
    r = c.req('POST', f'/v1/browser/sessions/{bid}/navigate', {'url':'https://news.ycombinator.com'})
    fails += 0 if ok('navigate browser session', r.status == 200 and (r.body.get('session') or {}).get('url')=='https://news.ycombinator.com', f'status={r.status}') else 1
    r = c.req('POST', f'/v1/browser/sessions/{bid}/control', {'action':'take_control'})
    fails += 0 if ok('browser take control', r.status == 200 and (r.body.get('session') or {}).get('controlState')=='human', f'status={r.status}') else 1
    r = c.req('POST', f'/v1/browser/sessions/{bid}/control', {'action':'return_to_agent'})
    fails += 0 if ok('browser return to agent', r.status == 200 and (r.body.get('session') or {}).get('controlState')=='agent', f'status={r.status}') else 1
    r = c.req('GET', f'/v1/browser/sessions/{bid}/screenshot')
    # P2 runtime: 200 image/png when worker configured; P1 scaffold: 501
    fails += 0 if ok('browser screenshot 200 or 501', r.status in (200,501), f'status={r.status}') else 1
    r = c.req('POST', '/v1/computer/sessions', {'title': 'Target desktop smoke', 'url': 'https://example.com'})
    did = (r.body.get('session') or {}).get('id')
    fails += 0 if ok('create desktop session', r.status == 201 and (r.body.get('session') or {}).get('provider')=='kde-desktop', f'status={r.status} id={did}') else 1
    r = c.req('GET', f'/v1/computer/sessions/{did}/observe')
    fails += 0 if ok('desktop observe 200 or 501', r.status in (200,501), f'status={r.status}') else 1
    r = c.req('POST', f'/v1/computer/sessions/{did}/action', {'type':'open_url','url':'https://example.com'})
    fails += 0 if ok('desktop action 200 or 501', r.status in (200,501), f'status={r.status}') else 1
    r = c.req('POST', f'/v1/computer/sessions/{did}/control', {'action':'take_control'})
    fails += 0 if ok('desktop take control', r.status == 200 and (r.body.get('session') or {}).get('controlState')=='human', f'status={r.status}') else 1
    c2 = C(args.base_url)
    r2 = c2.req('POST', '/v1/auth/dev-session', {})
    fails += 0 if ok('second dev session', r2.status in (200,201), f'status={r2.status}') else 1
    r2 = c2.req('GET', f'/v1/browser/sessions/{bid}')
    fails += 0 if ok('owner-scope browser session', r2.status == 404, f'status={r2.status}') else 1
    print(f'{"PASS" if fails==0 else "FAIL"} target_p1_contract failures={fails}')
    return 0 if fails == 0 else 1

if __name__ == '__main__':
    raise SystemExit(main())
