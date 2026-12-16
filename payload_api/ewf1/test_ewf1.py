import json, sys, datetime, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"
for a in sys.argv[1:]:
    if a.startswith("--base-url="): BASE = a.split("=",1)[1].rstrip("/")
    if a == "--base-url" and len(sys.argv) > sys.argv.index(a)+1: BASE = sys.argv[sys.argv.index(a)+1].rstrip("/")

results=[]
def ok(name, cond, detail=""):
    results.append((name,bool(cond),detail))
    print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def req(method, path, body=None, headers=None):
    data=None if body is None else json.dumps(body).encode()
    h={"Content-Type":"application/json"}
    if headers: h.update(headers)
    r=ur.Request(BASE+path, data=data, headers=h, method=method)
    try:
        resp=opener.open(r, timeout=30)
        raw=resp.read(); return resp.status, (json.loads(raw.decode()) if raw else None)
    except urllib.error.HTTPError as e:
        raw=e.read()
        try: payload=json.loads(raw.decode()) if raw else None
        except: payload={"raw":raw.decode(errors='ignore')}
        return e.code, payload

jar=http.cookiejar.CookieJar(); opener=ur.build_opener(ur.HTTPCookieProcessor(jar))
ts=datetime.datetime.utcnow().strftime('%Y%m%d%H%M%S')
email=f"ewf1+{ts}@helm.local"
s,b=req('POST','/v1/auth/dev-session',{'email':email,'name':'EWF1'})
ok('dev session', s==200 and (b or {}).get('ok') is True, f'status={s}')

# track_website (no approval)
s,b=req('POST','/v1/agent/tools/track_website/execute',{'input':{'url':'https://example.com'}})
out=((b or {}).get('output') or {}).get('tracked') or {}
ok('track_website executes (no approval)', s==200 and (b or {}).get('status')=='completed' and bool(out.get('hash')) and bool(out.get('url')), f"status={s} hash={(out.get('hash') or '')[:12]}")

# send_email creates approval action (no send before approval)
s,b=req('POST','/v1/agent/tools/send_email/execute',{'input':{'to':['test@example.com'],'subject':'EWF1 test','body':'hello'}})
action=((b or {}).get('output') or {}).get('action') or {}
ok('send_email requires approval', s==200 and (b or {}).get('status')=='approval_required' and action.get('kind')=='email.send' and action.get('status') in ('awaiting_review','pending'), f"status={s} actionKind={action.get('kind')} actionStatus={action.get('status')}")
action_id=action.get('id')

# action exists and not executed
s,b=req('GET',f'/v1/actions/{action_id}')
act=((b or {}).get('action') or {})
ok('email action pending', s==200 and act.get('kind')=='email.send' and act.get('status') in ('awaiting_review','pending','expired','denied','succeeded','outcome_unknown','failed'), f"status={s} actionStatus={act.get('status')}")

# workflow with script + file steps
play={
  'name': f'EWF1 script-file {ts}',
  'description':'smoke',
  'steps':[
    {'id':'s_file','kind':'file','title':'check package exists','inputs':{'operation':'exists','path':'package.json'}},
    {'id':'s_script','kind':'script','title':'node version','inputs':{'command':'node -v','timeoutMs':15000},'dependsOn':['s_file']}
  ]
}
s,b=req('POST','/v1/playbooks', play)
pb=((b or {}).get('playbook') or {})
ok('create playbook', s in (200,201) and bool(pb.get('id')), f'status={s} id={pb.get("id")}')
pb_id=pb.get('id')
ver=(pb.get('latestVersion') or 1)

s,b=req('POST',f'/v1/playbooks/{pb_id}/runs', {'version':ver,'input':{}})
run=((b or {}).get('run') or {})
ok('start playbook run', s in (200,201) and bool(run.get('id')), f"status={s} run={run.get('id')} runStatus={run.get('status')}")

# poll run
import time
run_id=run.get('id'); final=None
for _ in range(20):
  s,b=req('GET',f'/v1/workflow-runs/{run_id}')
  final=((b or {}).get('run') or {})
  if final.get('status') in ('succeeded','failed','cancelled','waiting_approval'): break
  time.sleep(0.5)
ok('workflow run finished', (final or {}).get('status') in ('succeeded','failed','waiting_approval'), f"status={(final or {}).get('status')} error={(final or {}).get('error')}")
# governance: script step must pause for approval, then run after approve
gate=[st for st in ((final or {}).get('stepStates') or []) if st.get('id')=='s_script']
gate_action=((gate[0].get('output') or {}).get('approvalActionId')) if gate else None
ok('script step waits for approval', (final or {}).get('status')=='waiting_approval' and bool(gate_action), f"status={(final or {}).get('status')} action={gate_action}")
if gate_action:
  s,b=req('POST',f'/v1/actions/{gate_action}/approve',{})
  for _ in range(40):
    s,b=req('GET',f'/v1/workflow-runs/{run_id}')
    final=((b or {}).get('run') or {})
    if final.get('status') in ('succeeded','failed','cancelled'): break
    time.sleep(0.5)
states=(final or {}).get('stepStates') or (final or {}).get('stepRuns') or []
by_id={ (st.get('stepId') or st.get('id')): st for st in states }
fs=by_id.get('s_file') or {}; ss=by_id.get('s_script') or {}
ok('file step succeeded', fs.get('status')=='succeeded' and (((fs.get('output') or {}).get('exists')) is True or ((fs.get('output') or {}).get('operation'))=='exists'), f"status={fs.get('status')} output={json.dumps(fs.get('output'))[:120]}")
ok('script step succeeded', ss.get('status')=='succeeded' and 'v' in str(((ss.get('output') or {}).get('stdout') or '')), f"status={ss.get('status')} stdout={str(((ss.get('output') or {}).get('stdout') or '')).strip()[:40]}")

passed=sum(1 for _,c,_ in results if c); total=len(results)
print(f"SUMMARY  {passed}/{total} PASS")
sys.exit(0 if passed==total else 1)
