#!/usr/bin/env python3
"""Sandbar-style desktop control API for debian-kde (X11/:1).

Bearer SANDBAR_TOKEN/KDE_CONTROL_TOKEN required for control endpoints (except /health).
"""
import base64, hashlib, hmac, json, mimetypes, os, re, signal, subprocess, threading, time, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse
from pathlib import Path as _Path

DISPLAY = os.environ.get("DISPLAY", ":1")
MAX_BODY = 1024 * 1024
MAX_OUTPUT = 100 * 1024
KEY_RE = re.compile(r"^[A-Za-z0-9_+\-]+$")
SHOT = "/tmp/.kde-shot.png"
SHOT_LOCK = threading.Lock()
SHOT_CACHE = {"ts": 0.0, "png": None}
SHOT_CACHE_TTL = float(os.environ.get("KDE_SCREENSHOT_CACHE_TTL", "2.0"))
def _pick_workflows_dir():
    candidates = []
    env_dir = os.environ.get("KDE_WORKFLOWS_DIR")
    if env_dir:
        candidates.append(env_dir)
    candidates += ["/config/workflows", "/tmp/helm-workflows", os.path.join("/tmp", "helm-workflows")]
    for d in candidates:
        try:
            os.makedirs(d, exist_ok=True)
            probe = os.path.join(d, ".write-test")
            with open(probe, "w", encoding="utf-8") as f:
                f.write("ok")
            os.remove(probe)
            return d
        except Exception:
            continue
    return "/tmp/helm-workflows"

WORKFLOWS_DIR = _pick_workflows_dir()
REC_LOCK = threading.Lock()
AGENT_DESKTOP_BIN = os.environ.get("AGENT_DESKTOP_BIN", "/usr/local/bin/agent-desktop")
AGENT_DESKTOP_TIMEOUT = int(os.environ.get("AGENT_DESKTOP_TIMEOUT", "45"))
CAPS = ["screenshot","click","type","key","scroll","bash","mouse","move","drag","windows","active_window","focus_window","launch","clipboard","wait","wait_for","observe","workflow","agent_desktop"]


class APIError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


def env():
    e = os.environ.copy()
    e["DISPLAY"] = DISPLAY
    return e

def _idem_path():
    return os.path.join(WORKFLOWS_DIR, "idempotency.json")

_IDEM_LOCK = threading.Lock()
_IDEM = None

def _load_idem():
    global _IDEM
    if _IDEM is not None:
        return _IDEM
    try:
        with open(_idem_path(), "r", encoding="utf-8") as f:
            raw = json.load(f)
        now = time.time()
        _IDEM = {k: v for k, v in (raw or {}).items() if isinstance(v, dict) and now - float(v.get("at", 0)) < 3600}
    except Exception:
        _IDEM = {}
    return _IDEM

def _save_idem():
    try:
        os.makedirs(WORKFLOWS_DIR, exist_ok=True)
        tmp = _idem_path() + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(_IDEM or {}, f)
        os.replace(tmp, _idem_path())
    except Exception:
        pass

def _idem_get(key):
    if not key:
        return None
    with _IDEM_LOCK:
        store = _load_idem()
        row = store.get(key)
        if not row:
            return None
        if time.time() - float(row.get("at", 0)) > 3600:
            store.pop(key, None)
            _save_idem()
            return None
        return row.get("body")

def _idem_set(key, body):
    if not key:
        return
    with _IDEM_LOCK:
        store = _load_idem()
        store[key] = {"at": time.time(), "body": body}
        # prune
        now = time.time()
        for k in list(store.keys()):
            if now - float(store[k].get("at", 0)) > 3600:
                store.pop(k, None)
        _save_idem()



def _read_environ(pid):
    try:
        with open(f"/proc/{pid}/environ", "rb") as f:
            raw = f.read().split(b"\x00")
    except Exception:
        return {}
    out = {}
    for item in raw:
        if not item or b"=" not in item:
            continue
        k, v = item.split(b"=", 1)
        out[k.decode(errors="ignore")] = v.decode(errors="ignore")
    return out


def _desktop_env():
    e = env()
    candidates = []
    try:
        out = subprocess.run(["pgrep", "-u", "abc", "-af", "plasmashell|kwin_x11|startplasma-x11"],
                             stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=5)
        for line in (out.stdout or "").splitlines():
            m = re.match(r"\s*(\d+)\s+", line)
            if m:
                candidates.append(int(m.group(1)))
    except Exception:
        pass
    for pid in candidates:
        penv = _read_environ(pid)
        for k in ("DISPLAY", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS", "XAUTHORITY", "HOME", "WAYLAND_DISPLAY", "XDG_SESSION_TYPE"):
            if penv.get(k):
                e[k] = penv[k]
        if e.get("DBUS_SESSION_BUS_ADDRESS"):
            break
    e.setdefault("HOME", "/config")
    e.setdefault("XDG_RUNTIME_DIR", "/config/.XDG")
    e.setdefault("QT_LINUX_ACCESSIBILITY_ALWAYS_ON", "1")
    e.setdefault("QT_ACCESSIBILITY", "1")
    if not e.get("AT_SPI_BUS_ADDRESS") and e.get("DBUS_SESSION_BUS_ADDRESS"):
        try:
            r = subprocess.run(["dbus-send", "--bus=" + e["DBUS_SESSION_BUS_ADDRESS"], "--print-reply",
                                "--dest=org.a11y.Bus", "/org/a11y/bus", "org.a11y.Bus.GetAddress"],
                               env=e, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=5)
            m = re.search(r'string "([^"]+)"', r.stdout or "")
            if r.returncode == 0 and m:
                e["AT_SPI_BUS_ADDRESS"] = m.group(1)
        except Exception:
            pass
    if not e.get("AT_SPI_BUS_ADDRESS"):
        sock = "/config/.XDG/at-spi/bus_1"
        if os.path.exists(sock):
            e["AT_SPI_BUS_ADDRESS"] = f"unix:path={sock}"
    return e


def _json_or_text(text):
    t = (text or "").strip()
    if not t:
        return None
    try:
        return json.loads(t)
    except Exception:
        # dbus-run-session / at-spi can prefix logs before JSON; extract last JSON object/array.
        for i in range(len(t) - 1, -1, -1):
            if t[i] in '{[':
                cand = t[i:]
                try:
                    return json.loads(cand)
                except Exception:
                    continue
        # line-wise fallback
        for line in reversed(t.splitlines()):
            line = line.strip()
            if not line or line[0] not in '{[':
                continue
            try:
                return json.loads(line)
            except Exception:
                continue
        return t


def agent_desktop(args, timeout=None, mode="auto"):
    # Run agent-desktop CLI. mode: auto|session|fresh.
    timeout = AGENT_DESKTOP_TIMEOUT if timeout is None else max(1, min(120, int(timeout)))
    if not isinstance(args, list) or not all(isinstance(x, (str, int, float)) for x in args):
        raise APIError(400, '"args" must be an array of strings/numbers')
    argv = [AGENT_DESKTOP_BIN] + [str(x) for x in args]
    denv = _desktop_env()

    def run(cmd, run_env):
        return subprocess.run(cmd, env=run_env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                              stderr=subprocess.PIPE, text=True, timeout=timeout, check=False)

    def pack(proc, used_mode, used_env):
        out = _json_or_text(proc.stdout)
        err = _json_or_text(proc.stderr)
        meta = {"exit_code": proc.returncode, "mode": used_mode,
                "dbus_session_bus_address": used_env.get("DBUS_SESSION_BUS_ADDRESS"),
                "at_spi_bus_address": used_env.get("AT_SPI_BUS_ADDRESS")}
        if isinstance(out, dict):
            return {**meta, "result": out, "stderr": err}
        return {**meta, "stdout": trunc(proc.stdout).strip(), "stderr": err}

    try:
        if mode in ("auto", "session"):
            p = run(argv, denv)
            packed = pack(p, "session", denv)
            if mode == "session":
                return packed
            res = packed.get("result") if isinstance(packed, dict) else None
            ok = isinstance(res, dict) and res.get("ok") is True
            err = ((res or {}).get("error") or {}) if isinstance(res, dict) else {}
            msg = " ".join([str(err.get("message") or ""), str(err.get("platform_detail") or ""), str(packed.get("stderr") or "")]).lower()
            data = (res or {}).get("data") if isinstance(res, dict) else {}
            perms = (data or {}).get("permissions") if isinstance(data, dict) else {}
            a11y = ((perms or {}).get("accessibility") or {}) if isinstance(perms, dict) else {}
            a11y_state = str(a11y.get("state") or "").lower()
            needs_fresh = (not denv.get("DBUS_SESSION_BUS_ADDRESS")) or any(t in msg for t in [
                "guid mismatch", "no d-bus session bus", "not reachable", "failed to connect to socket",
                "accessibility bus returned an unexpected error", "could not connect",
                "no such file or directory", "accessibility bus is not available",
                "accessibility bus daemon's socket is missing", "platform_not_supported"
            ])
            # Deterministic fallback: session bus attached but accessibility unavailable.
            if ok and a11y_state and a11y_state != "granted":
                needs_fresh = True
            if ok and not needs_fresh:
                return packed
            if not needs_fresh:
                return packed
            fresh_env = denv.copy()
            fresh_env.pop("DBUS_SESSION_BUS_ADDRESS", None)
            fresh_env.pop("AT_SPI_BUS_ADDRESS", None)
            p2 = run(["dbus-run-session", "--", *argv], fresh_env)
            packed2 = pack(p2, "fresh-dbus-run-session", fresh_env)
            packed2["fallback_from"] = "session"
            packed2["session_error"] = err or packed.get("stderr") or a11y
            return packed2
        if mode == "fresh":
            fresh_env = denv.copy()
            fresh_env.pop("DBUS_SESSION_BUS_ADDRESS", None)
            fresh_env.pop("AT_SPI_BUS_ADDRESS", None)
            p = run(["dbus-run-session", "--", *argv], fresh_env)
            return pack(p, "fresh-dbus-run-session", fresh_env)
        raise APIError(400, "mode must be auto|session|fresh")
    except subprocess.TimeoutExpired as e:
        raise APIError(504, "agent-desktop command timed out.") from e
    except OSError as e:
        raise APIError(500, f"agent-desktop could not start: {e}") from e


def trunc(v):
    if v is None:
        return ""
    if isinstance(v, bytes):
        v = v.decode("utf-8", errors="replace")
    b = v.encode("utf-8")
    return v if len(b) <= MAX_OUTPUT else b[:MAX_OUTPUT].decode("utf-8", errors="ignore") + "\n[truncated]"


def gui(argv, timeout=15):
    proc = None
    try:
        proc = subprocess.Popen(argv, env=env(), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                               stderr=subprocess.PIPE, text=True, start_new_session=True)
        out, err = proc.communicate(timeout=timeout)
        p = subprocess.CompletedProcess(argv, proc.returncode, out, err)
    except subprocess.TimeoutExpired as e:
        if proc:
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
            try:
                proc.communicate(timeout=2)
            except Exception:
                pass
        # best-effort cleanup for stuck screenshot capture
        try:
            cmd0 = argv[0] if argv else ""
            if isinstance(cmd0, str) and ("scrot" in cmd0 or "ffmpeg" in cmd0):
                subprocess.run(["pkill", "-9", "-f", "scrot|ffmpeg.*x11grab"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=2)
        except Exception:
            pass
        raise APIError(504, "Desktop command timed out.") from e
    except OSError as e:
        if proc:
            try:
                proc.kill()
            except Exception:
                pass
        raise APIError(500, f"Desktop command could not start: {e}") from e
    if p.returncode != 0:
        detail = trunc(p.stderr).strip()
        raise APIError(500, f"Desktop command failed.{(' ' + detail) if detail else ''}")
    return p


def req_int(body, name, minimum=None, maximum=None):
    v = body.get(name)
    if isinstance(v, bool) or not isinstance(v, int):
        raise APIError(400, f'"{name}" must be an integer.')
    if minimum is not None and v < minimum:
        raise APIError(400, f'"{name}" must be at least {minimum}.')
    if maximum is not None and v > maximum:
        raise APIError(400, f'"{name}" must be at most {maximum}.')
    return v


def req_str(body, name):
    v = body.get(name)
    if not isinstance(v, str):
        raise APIError(400, f'"{name}" must be a string.')
    return v



def now_iso():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

def screen_hash():
    try:
        img = capture_png_bytes()
        return hashlib.sha1(img).hexdigest()
    except Exception:
        return None

def _clamp(v, lo, hi):
    return max(lo, min(hi, v))

def _draw_markers(path, marks):
    if not marks:
        return
    vf = []
    for m in marks:
        x = int(m.get("x", 0)); y = int(m.get("y", 0))
        style = str(m.get("style", "click"))
        color = "red" if style == "click" else "yellow" if style == "drag" else "lime"
        r = 18 if style == "click" else 14
        vf.append(f"drawbox=x={_clamp(x-r,0,100000)}:y={_clamp(y-r,0,100000)}:w={r*2}:h={r*2}:color={color}@0.9:t=3")
        vf.append(f"drawbox=x={_clamp(x-r-6,0,100000)}:y={_clamp(y-1,0,100000)}:w={r*2+12}:h=3:color={color}@0.9:t=fill")
        vf.append(f"drawbox=x={_clamp(x-1,0,100000)}:y={_clamp(y-r-6,0,100000)}:w=3:h={r*2+12}:color={color}@0.9:t=fill")
    out = path + ".marked.png"
    cmd = ["ffmpeg","-y","-loglevel","error","-i",path,"-vf",",".join(vf),"-frames:v","1",out]
    try:
        p2 = subprocess.run(cmd, env=env(), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=8)
        if p2.returncode == 0 and os.path.exists(out) and os.path.getsize(out) > 0:
            os.replace(out, path)
        elif os.path.exists(out):
            os.remove(out)
    except Exception:
        try:
            subprocess.run(["pkill", "-9", "-f", "ffmpeg.*marked.png"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=2)
        except Exception:
            pass
        try:
            if os.path.exists(out): os.remove(out)
        except Exception:
            pass

def capture_png_bytes(pointer=False, marks=None):
    with SHOT_LOCK:
        now = time.time()
        png = SHOT_CACHE.get("png")
        ts = float(SHOT_CACHE.get("ts") or 0.0)
        if png and (now - ts) < SHOT_CACHE_TTL:
            return png
        marks = list(marks or [])
        # xwd+ffmpeg is reliable on this Xvfb/KDE image; scrot can hang.
        xwd = SHOT + ".xwd"
        p = subprocess.run(["xwd", "-root", "-display", DISPLAY, "-silent", "-out", xwd],
                           env=env(), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                           text=True, timeout=10)
        if p.returncode != 0 or not os.path.exists(xwd):
            # fallback to scrot (best effort)
            cmd = ["scrot", "-o", SHOT]
            gui(cmd, timeout=10)
        else:
            p2 = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", xwd, "-frames:v", "1", SHOT],
                                env=env(), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                text=True, timeout=20)
            try:
                if os.path.exists(xwd):
                    os.remove(xwd)
            except Exception:
                pass
            if p2.returncode != 0 or not os.path.exists(SHOT):
                detail = trunc(p2.stderr).strip()
                try:
                    cmd = ["scrot", "-o", SHOT]
                    gui(cmd, timeout=10)
                except Exception as e:
                    raise APIError(500, f"Desktop screenshot failed.{(' ' + detail) if detail else ''}") from e

        # Pointer/mark overlays are best-effort; skip to avoid hangs on some ffmpeg builds.
        if False and marks:
            _draw_markers(SHOT, marks)
        with open(SHOT, "rb") as f:
            png = f.read()
        SHOT_CACHE["png"] = png
        SHOT_CACHE["ts"] = time.time()
        return png

def observe_state():
    geo = gui(["xdotool","getdisplaygeometry"]).stdout.strip().split()
    mouse_out = gui(["xdotool","getmouselocation","--shell"]).stdout
    mv = {}
    for line in mouse_out.splitlines():
        if "=" in line:
            k,v = line.split("=",1)
            if k in ("X","Y"): mv[k.lower()] = int(v)
    try:
        wid = gui(["xdotool","getactivewindow"]).stdout.strip()
        name = gui(["xdotool","getwindowname",wid]).stdout.rstrip("\n")
        pid = gui(["xdotool","getwindowpid",wid]).stdout.strip()
        active = {"id":wid,"name":name,"pid":int(pid)}
    except Exception:
        active = None
    return {"display":DISPLAY,"resolution":{"width":int(geo[0]),"height":int(geo[1])},"mouse":{"x":mv.get("x",0),"y":mv.get("y",0)},"active_window":active}

def sanitize(obj, depth=0):
    if depth>6: return "[depth]"
    if isinstance(obj, dict):
        out={}
        for k,v in obj.items():
            lk=str(k).lower()
            if any(s in lk for s in ("token","password","secret","authorization","cookie")):
                out[k]="[redacted]"
            else:
                out[k]=sanitize(v, depth+1)
        return out
    if isinstance(obj, list): return [sanitize(v, depth+1) for v in obj[:50]]
    if isinstance(obj, str): return obj if len(obj)<=2000 else obj[:2000]+"...[truncated]"
    if isinstance(obj,(int,float,bool)) or obj is None: return obj
    return str(obj)

class WorkflowRecorder:
    def __init__(self):
        self.active=None
        self.proc=None
    def status(self):
        with REC_LOCK:
            if not self.active: return {"recording": False}
            r=dict(self.active)
            r["recording"]=True
            r["video_alive"]=bool(self.proc and self.proc.poll() is None)
            r.pop("dir",None); r.pop("logf",None)
            return r
    def _dir(self, run_id): return os.path.join(WORKFLOWS_DIR, run_id)
    def _write_json(self, path, obj):
        tmp=path+".tmp"
        with open(tmp,"w",encoding="utf-8") as f: json.dump(obj,f,ensure_ascii=False,separators=(",",":"))
        os.replace(tmp,path)
    def _append(self, event):
        with REC_LOCK:
            if not self.active: return
            event["run_id"]=self.active["id"]
            event["seq"]=self.active["seq"]+1
            self.active["seq"]=event["seq"]
            p=os.path.join(self._dir(self.active["id"]), "events.jsonl")
            with open(p,"a",encoding="utf-8") as f: f.write(json.dumps(event,ensure_ascii=False,separators=(",",":"))+"\n")
    def _shot(self, label, pointer=False, marks=None):
        with REC_LOCK:
            if not self.active: return None
            run_id=self.active["id"]; seq=self.active["seq"]+1
        try:
            img=capture_png_bytes(pointer=pointer, marks=marks)
            shots=os.path.join(self._dir(run_id),"shots"); os.makedirs(shots, exist_ok=True)
            name=f"{seq:04d}-{label}-{int(time.time()*1000)}.png"
            with open(os.path.join(shots,name),"wb") as f: f.write(img)
            return f"shots/{name}"
        except Exception: return None
    def start(self, body):
        run_dir = None
        try:
            with REC_LOCK:
                if self.active: raise APIError(409, "Workflow recording already active.")
                run_id=time.strftime("%Y%m%dT%H%M%SZ",time.gmtime())+"-"+uuid.uuid4().hex[:8]
                run_dir=self._dir(run_id); os.makedirs(os.path.join(run_dir,"shots"), exist_ok=True)
                name=body.get("name") if isinstance(body.get("name"),str) and body.get("name").strip() else run_id
                want_video=bool(body.get("video", False))
                fps=body.get("fps",10)
                fps = fps if isinstance(fps,int) and 1<=fps<=30 else 10
                self.active={"id":run_id,"name":name,"started_at":now_iso(),"ended_at":None,"status":"recording","video":want_video,"fps":fps,"seq":0,"dir":run_dir,"video_file":None,"video_error":None}
                self.proc=None
                self._write_json(os.path.join(run_dir,"run.json"), {k:v for k,v in self.active.items() if k!="dir"})
            vinfo={"enabled":False}
            if want_video: vinfo=self._start_video(run_id,fps)
            with REC_LOCK:
                if self.active and self.active["id"]==run_id:
                    self.active["video_file"]=vinfo.get("file"); self.active["video_error"]=vinfo.get("error")
                    self._write_json(os.path.join(self._dir(run_id),"run.json"), {k:v for k,v in self.active.items() if k not in ("dir","logf")})
            self._append({"ts":now_iso(),"type":"workflow_start","name":name,"video":vinfo})
            return self.status()
        except APIError:
            raise
        except Exception as e:
            with REC_LOCK:
                if self.active and (not run_dir or self.active.get("dir")==run_dir):
                    self.active=None; self.proc=None
            raise APIError(500, f"Workflow start failed: {e}")
    def _start_video(self, run_id, fps):
        import shutil
        ffmpeg=shutil.which("ffmpeg")
        if not ffmpeg: return {"enabled":False,"error":"ffmpeg not installed"}
        try:
            geo=gui(["xdotool","getdisplaygeometry"]).stdout.strip().split()
            size=f"{geo[0]}x{geo[1]}"
            out=os.path.join(self._dir(run_id),"flow.mp4")
            logf=open(os.path.join(self._dir(run_id),"ffmpeg.log"),"ab")
            cmd=[ffmpeg,"-y","-f","x11grab","-draw_mouse","1","-framerate",str(fps),"-video_size",size,"-i",DISPLAY,"-an","-c:v","libx264","-preset","ultrafast","-crf","23","-pix_fmt","yuv420p","-movflags","+faststart",out]
            proc=subprocess.Popen(cmd, env=env(), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=logf)
            time.sleep(0.5)
            if proc.poll() is not None:
                logf.close(); return {"enabled":False,"error":f"ffmpeg exited early ({proc.returncode})"}
            with REC_LOCK:
                self.proc=proc
                if self.active: self.active["logf"]=logf
            return {"enabled":True,"file":"flow.mp4","pid":proc.pid}
        except Exception as e: return {"enabled":False,"error":str(e)}
    def stop(self):
        with REC_LOCK:
            if not self.active: return {"recording":False,"status":"idle"}
            run=dict(self.active); proc=self.proc; logf=self.active.get("logf")
        video={"enabled":bool(run.get("video_file"))}
        if proc and proc.poll() is None:
            try:
                proc.send_signal(signal.SIGINT); proc.wait(timeout=10)
            except Exception:
                try: proc.terminate(); proc.wait(timeout=5)
                except Exception:
                    try: proc.kill()
                    except Exception: pass
            video["exit_code"]=proc.returncode
        vpath=os.path.join(self._dir(run["id"]),"flow.mp4")
        if os.path.exists(vpath): video["file"]="flow.mp4"; video["bytes"]=os.path.getsize(vpath)
        try:
            if logf: logf.close()
        except Exception: pass
        self._append({"ts":now_iso(),"type":"workflow_stop","video":video})
        with REC_LOCK:
            if self.active:
                self.active["ended_at"]=now_iso(); self.active["status"]="stopped"
                meta={k:v for k,v in self.active.items() if k not in ("dir","logf")}
                try: self._write_json(os.path.join(self._dir(self.active["id"]),"run.json"), meta)
                except Exception: pass
                out=dict(meta); out["recording"]=False; out["video_result"]=video
                self.active=None; self.proc=None
                return out
        return {"recording":False}
    def record_action(self, path, body, result, ok, err, duration_ms):
        with REC_LOCK:
            active=bool(self.active)
        if not active: return
        try:
            marks = []
            if path == "/click" and isinstance(body, dict) and "x" in body and "y" in body:
                try: marks.append({"x":int(body["x"]), "y":int(body["y"]), "style":"click"})
                except Exception: pass
            elif path == "/move" and isinstance(body, dict) and "x" in body and "y" in body:
                try: marks.append({"x":int(body["x"]), "y":int(body["y"]), "style":"move"})
                except Exception: pass
            elif path == "/drag" and isinstance(body, dict):
                try:
                    marks.append({"x":int(body["from_x"]), "y":int(body["from_y"]), "style":"drag"})
                    marks.append({"x":int(body["to_x"]), "y":int(body["to_y"]), "style":"click"})
                except Exception: pass
            shot=self._shot("after", pointer=True, marks=marks)
            state=observe_state()
            self._append({"ts":now_iso(),"type":"action","path":path,"ok":ok,"duration_ms":duration_ms,"request":sanitize(body),"response":sanitize(result),"error":err,"screenshot":shot,"mouse":state.get("mouse"),"active_window":state.get("active_window"),"resolution":state.get("resolution"),"marks":marks})
        except Exception: pass
    def record_step(self, body):
        with REC_LOCK:
            if not self.active: raise APIError(409,"No active workflow recording.")
        label=body.get("label") if isinstance(body.get("label"),str) else "step"
        note=body.get("note") if isinstance(body.get("note"),str) else ""
        shot=self._shot("step")
        try: state=observe_state()
        except Exception: state={}
        self._append({"ts":now_iso(),"type":"step","label":label,"note":note,"screenshot":shot,"mouse":state.get("mouse"),"active_window":state.get("active_window")})
        return {"status":"ok","label":label,"screenshot":shot}

RECORDER = WorkflowRecorder()

class Handler(BaseHTTPRequestHandler):
    server_version = "KDEControl/1.0"
    def log_message(self, *_): return

    def send_json(self, status, payload):
        data = json.dumps(payload, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def err(self, status, message):
        self.send_json(status, {"error": message})

    def path_only(self):
        return urlparse(self.path).path

    def auth(self):
        token = os.environ.get("SANDBAR_TOKEN") or os.environ.get("KDE_CONTROL_TOKEN")
        if not token:
            self.err(403, "Control API disabled. Set SANDBAR_TOKEN or KDE_CONTROL_TOKEN.")
            return False
        auth = self.headers.get("Authorization", "")
        supplied = auth[7:] if auth.startswith("Bearer ") else ""
        if not supplied or not hmac.compare_digest(supplied, token):
            self.send_response(401)
            self.send_header("WWW-Authenticate", 'Bearer realm="kde-control"')
            body = b'{"error":"Unauthorized."}'
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return False
        return True

    def body(self):
        n = self.headers.get("Content-Length")
        if n is None:
            raise APIError(411, "Content-Length required.")
        try:
            n = int(n)
        except ValueError as e:
            raise APIError(400, "Invalid Content-Length.") from e
        if n < 0 or n > MAX_BODY:
            raise APIError(413, "Body too large.")
        raw = self.rfile.read(n)
        try:
            obj = json.loads(raw.decode("utf-8"))
        except Exception as e:
            raise APIError(400, "Invalid JSON body.") from e
        if not isinstance(obj, dict):
            raise APIError(400, "Body must be JSON object.")
        return obj

    def do_GET(self):
        p = self.path_only()
        qs = parse_qs(urlparse(self.path).query)
        if p == "/health":
            return self.send_json(200, {"status": "ok"})
        if not self.auth():
            return
        try:
            if p == "/info":
                geo = gui(["xdotool", "getdisplaygeometry"]).stdout.strip().split()
                self.send_json(200, {"display": DISPLAY, "resolution": {"width": int(geo[0]), "height": int(geo[1])}, "capabilities": CAPS})
            elif p == "/screenshot":
                q = parse_qs(urlparse(self.path).query)
                pointer = q.get("pointer", ["0"])[0] in ("1","true","yes")
                marks = []
                if "mark_x" in q and "mark_y" in q:
                    try:
                        mx = int(float(q.get("mark_x",["0"])[0]))
                        my = int(float(q.get("mark_y",["0"])[0]))
                        ms = q.get("mark_style",["click"])[0]
                        marks.append({"x":mx,"y":my,"style":ms})
                    except Exception:
                        pass
                img = capture_png_bytes(pointer=pointer, marks=marks)
                self.send_json(200, {"image": base64.b64encode(img).decode(), "format": "png", "pointer": pointer, "marks": marks})
            elif p == "/mouse":
                out = gui(["xdotool", "getmouselocation", "--shell"]).stdout
                vals = {}
                for line in out.splitlines():
                    if "=" in line:
                        k, v = line.split("=", 1)
                        if k in ("X","Y"):
                            vals[k.lower()] = int(v)
                self.send_json(200, {"x": vals.get("x",0), "y": vals.get("y",0)})
            elif p == "/window/active":
                wid = gui(["xdotool", "getactivewindow"]).stdout.strip()
                name = gui(["xdotool", "getwindowname", wid]).stdout.rstrip("\n")
                pid = gui(["xdotool", "getwindowpid", wid]).stdout.strip()
                geo = gui(["xdotool", "getwindowgeometry", "--shell", wid]).stdout
                g = {}
                for line in geo.splitlines():
                    if "=" in line:
                        k,v = line.split("=",1)
                        g[k] = int(v) if v.lstrip("-").isdigit() else v
                self.send_json(200, {"id": wid, "name": name, "pid": int(pid), "geometry": g})
            elif p == "/windows":
                p1 = subprocess.run(["bash","-lc","xdotool search --onlyvisible --name '' 2>/dev/null | head -50"], env=env(), capture_output=True, text=True)
                wins = []
                for wid in p1.stdout.splitlines():
                    wid = wid.strip()
                    if not wid.isdigit():
                        continue
                    try:
                        name = gui(["xdotool","getwindowname",wid]).stdout.rstrip("\n")
                        pid = gui(["xdotool","getwindowpid",wid]).stdout.strip()
                        wins.append({"id": wid, "name": name, "pid": int(pid)})
                    except Exception:
                        pass
                self.send_json(200, {"windows": wins})
            elif p == "/clipboard":
                p1 = subprocess.run(["bash","-lc","xclip -selection clipboard -o 2>/dev/null || xsel --clipboard --output 2>/dev/null || true"], env=env(), capture_output=True, text=True)
                self.send_json(200, {"text": trunc(p1.stdout)})
            elif p == "/observe":
                self.send_json(200, observe_state())
            elif p == "/agent-desktop/status":
                mode = (qs.get("mode") or ["auto"])[0]
                self.send_json(200, agent_desktop(["status"], mode=mode))
            elif p == "/agent-desktop/list-apps":
                mode = (qs.get("mode") or ["auto"])[0]
                self.send_json(200, agent_desktop(["list-apps"], mode=mode))
            elif p == "/agent-desktop/list-windows":
                mode = (qs.get("mode") or ["auto"])[0]
                app = (qs.get("app") or [None])[0]
                args = ["list-windows"]
                if app: args += ["--app", app]
                self.send_json(200, agent_desktop(args, mode=mode))
            elif p == "/agent-desktop/snapshot":
                mode = (qs.get("mode") or ["auto"])[0]
                args = ["snapshot"]
                app = (qs.get("app") or [None])[0]
                window_id = (qs.get("window_id") or [None])[0]
                root = (qs.get("root") or [None])[0]
                if app: args += ["--app", app]
                if window_id: args += ["--window-id", window_id]
                if root: args += ["--root", root]
                if (qs.get("interactive") or ["0"])[0] in ("1","true","yes"): args += ["-i"]
                if (qs.get("compact") or ["0"])[0] in ("1","true","yes"): args += ["--compact"]
                self.send_json(200, agent_desktop(args, mode=mode))
            elif p == "/workflow/status":
                self.send_json(200, RECORDER.status())
            elif p == "/workflows":
                os.makedirs(WORKFLOWS_DIR, exist_ok=True)
                runs=[]
                for name in sorted(os.listdir(WORKFLOWS_DIR), reverse=True):
                    rp=os.path.join(WORKFLOWS_DIR,name,"run.json")
                    if os.path.isfile(rp):
                        try:
                            with open(rp,"r",encoding="utf-8") as f: runs.append(json.load(f))
                        except Exception: pass
                self.send_json(200, {"workflows": runs[:100]})
            elif p.startswith("/workflows/"):
                parts=[x for x in p.split("/") if x]
                base=os.path.realpath(WORKFLOWS_DIR)
                if len(parts)==2:
                    target=os.path.realpath(os.path.join(WORKFLOWS_DIR,parts[1]))
                    if not target.startswith(base+os.sep): raise APIError(404,"Not found.")
                    rp=os.path.join(target,"run.json"); ep=os.path.join(target,"events.jsonl")
                    if not os.path.isfile(rp): raise APIError(404,"Not found.")
                    with open(rp,"r",encoding="utf-8") as f: run=json.load(f)
                    events=[]
                    if os.path.isfile(ep):
                        with open(ep,"r",encoding="utf-8") as f:
                            for line in f:
                                line=line.strip()
                                if line:
                                    try: events.append(json.loads(line))
                                    except Exception: pass
                    self.send_json(200, {"run":run,"events":events[-2000:]})
                elif len(parts)>=4 and parts[2]=="artifact":
                    target=os.path.realpath(os.path.join(WORKFLOWS_DIR,parts[1],"/".join(parts[3:])))
                    if not target.startswith(base+os.sep) or not os.path.isfile(target): raise APIError(404,"Not found.")
                    ctype=mimetypes.guess_type(target)[0] or "application/octet-stream"
                    with open(target,"rb") as f: data=f.read()
                    self.send_response(200)
                    self.send_header("Content-Type", ctype)
                    self.send_header("Content-Length", str(len(data)))
                    self.send_header("Cache-Control","no-store")
                    self.end_headers(); self.wfile.write(data); return
                else:
                    raise APIError(404,"Not found.")
            else:
                raise APIError(404, "Not found.")
        except APIError as e:
            self.err(e.status, e.message)

    def _wait_for(self, body):
        timeout_ms=body.get("timeout_ms",10000); poll_ms=body.get("poll_ms",200)
        if not isinstance(timeout_ms,int) or not (100<=timeout_ms<=60000): raise APIError(400,'"timeout_ms" must be 100..60000.')
        if not isinstance(poll_ms,int) or not (50<=poll_ms<=5000): raise APIError(400,'"poll_ms" must be 50..5000.')
        cond=body.get("condition")
        if not isinstance(cond,dict): raise APIError(400,'"condition" must be an object.')
        deadline=time.time()+timeout_ms/1000.0; last=None
        while time.time()<deadline:
            state=observe_state(); ok=True
            if "window_name_contains" in cond:
                wn=((state.get("active_window") or {}).get("name") or "")
                ok = ok and str(cond["window_name_contains"]).lower() in wn.lower()
            if "active_window_id" in cond:
                ok = ok and str((state.get("active_window") or {}).get("id")) == str(cond["active_window_id"])
            if "screen_hash_changed_from" in cond:
                ok = ok and screen_hash() != cond["screen_hash_changed_from"]
            if ok and cond: return {"status":"ok","matched":True,"state":state}
            last=state; time.sleep(poll_ms/1000.0)
        return {"status":"timeout","matched":False,"state":last}

    def _handle_post(self, body, p):
            idem_key = (body.get("idempotencyKey") or body.get("idempotency_key") or "").strip() if isinstance(body, dict) else ""
            mutating = p in ("/click","/move","/drag","/type","/key","/scroll","/window/focus","/launch","/clipboard","/bash","/wait","/wait_for","/workflow/start","/workflow/stop","/workflow/step","/agent-desktop/cmd")
            if idem_key and mutating:
                cached = _idem_get(f"{p}:{idem_key}")
                if isinstance(cached, dict):
                    out = dict(cached); out["idempotent"] = True; return out
            def _ret(payload):
                if idem_key and mutating and isinstance(payload, dict):
                    _idem_set(f"{p}:{idem_key}", payload)
                return payload
            if p == "/click":
                x,y = req_int(body,"x"), req_int(body,"y")
                button = body.get("button","left")
                buttons = {"left":"1","right":"3","middle":"2","double":"1"}
                if button not in buttons: raise APIError(400,'button invalid')
                gui(["xdotool","mousemove",str(x),str(y)])
                gui(["xdotool","click","--repeat","2" if button=="double" else "1",buttons[button]])
                resp = {"status":"ok","x":x,"y":y,"button":button}
                if body.get("screenshot"):
                    marks=[{"x":x,"y":y,"style":"click"}]
                    img=capture_png_bytes(pointer=True, marks=marks)
                    resp["screenshot"]={"image":base64.b64encode(img).decode(),"format":"png","pointer":True,"marks":marks}
                return _ret(resp)
            elif p == "/move":
                x,y = req_int(body,"x"), req_int(body,"y")
                gui(["xdotool","mousemove",str(x),str(y)])
                resp = {"status":"ok","x":x,"y":y}
                if body.get("screenshot"):
                    marks=[{"x":x,"y":y,"style":"move"}]
                    img=capture_png_bytes(pointer=True, marks=marks)
                    resp["screenshot"]={"image":base64.b64encode(img).decode(),"format":"png","pointer":True,"marks":marks}
                return _ret(resp)
            elif p == "/drag":
                fx,fy,tx,ty = req_int(body,"from_x"), req_int(body,"from_y"), req_int(body,"to_x"), req_int(body,"to_y")
                bname = body.get("button","left")
                b = {"left":"1","middle":"2","right":"3"}.get(bname,"1")
                gui(["xdotool","mousemove",str(fx),str(fy),"mousedown",b,"mousemove",str(tx),str(ty),"mouseup",b])
                resp = {"status":"ok","from_x":fx,"from_y":fy,"to_x":tx,"to_y":ty,"button":bname}
                if body.get("screenshot"):
                    marks=[{"x":fx,"y":fy,"style":"drag"},{"x":tx,"y":ty,"style":"click"}]
                    img=capture_png_bytes(pointer=True, marks=marks)
                    resp["screenshot"]={"image":base64.b64encode(img).decode(),"format":"png","pointer":True,"marks":marks}
                return _ret(resp)
            elif p == "/type":
                text = req_str(body,"text")
                gui(["xdotool","type","--delay","12","--",text])
                return _ret({"status":"ok"})
            elif p == "/key":
                key = req_str(body,"key")
                if not KEY_RE.fullmatch(key): raise APIError(400,'"key" invalid')
                gui(["xdotool","key","--",key])
                return _ret({"status":"ok"})
            elif p == "/scroll":
                x,y = req_int(body,"x"), req_int(body,"y")
                amount = req_int(body,"amount",1,20)
                direction = body.get("direction")
                btn = {"up":"4","down":"5","left":"6","right":"7"}.get(direction)
                if not btn: raise APIError(400,'direction invalid')
                gui(["xdotool","mousemove",str(x),str(y)])
                gui(["xdotool","click","--repeat",str(amount),btn])
                return _ret({"status":"ok"})
            elif p == "/window/focus":
                wid = body.get("id")
                name = body.get("name")
                if wid:
                    gui(["xdotool","windowactivate","--sync",str(wid)])
                    return _ret({"status":"ok","id":str(wid)})
                elif name:
                    out = gui(["xdotool","search","--name","--onlyvisible",str(name)]).stdout.splitlines()[0].strip()
                    gui(["xdotool","windowactivate","--sync",out])
                    return _ret({"status":"ok","id":out,"name":name})
                else:
                    raise APIError(400,'id or name required')
            elif p == "/launch":
                cmd = req_str(body,"command")
                p1 = subprocess.run(["bash","-lc", f"nohup bash -lc {json.dumps(cmd)} >/tmp/kde-launch.log 2>&1 & echo $!"], env=env(), capture_output=True, text=True)
                return _ret({"status":"launched","command":cmd,"pid":p1.stdout.strip()})
            elif p == "/clipboard":
                text = req_str(body,"text")
                # xclip stays in the background to serve the clipboard; capturing its output would wait for it forever.
                p1 = subprocess.run(["bash","-lc","xclip -selection clipboard"], env=env(), input=text, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, text=True)
                if p1.returncode != 0:
                    subprocess.run(["bash","-lc","xsel --clipboard --input"], env=env(), input=text, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, text=True)
                return _ret({"status":"ok"})
            elif p == "/bash":
                cmd = req_str(body,"command")
                timeout = req_int(body,"timeout",1,120)
                try:
                    p2 = subprocess.run(["bash","-lc",cmd], env=env(), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=timeout, check=False)
                    return _ret({"stdout":trunc(p2.stdout),"stderr":trunc(p2.stderr),"exit_code":p2.returncode})
                except subprocess.TimeoutExpired as e:
                    return _ret({"stdout":trunc(e.stdout),"stderr":trunc(e.stderr)+"\nTimed out.","exit_code":124})
            elif p == "/wait":
                s = float(body.get("seconds",1))
                s = max(0.0, min(s, 30.0))
                time.sleep(s)
                return _ret({"status":"ok","waited":s})
            elif p == "/wait_for":
                return _ret(self._wait_for(body))
            elif p == "/workflow/start":
                return _ret(RECORDER.start(body))
            elif p == "/workflow/stop":
                return _ret(RECORDER.stop())
            elif p == "/workflow/step":
                return _ret(RECORDER.record_step(body))
            elif p == "/agent-desktop/cmd":
                args = body.get("args")
                if not isinstance(args, list) or not all(isinstance(x, (str, int, float)) for x in args):
                    raise APIError(400, '"args" must be an array of strings/numbers.')
                if len(args) > 60:
                    raise APIError(400, '"args" too long.')
                timeout = body.get("timeout")
                mode = body.get("mode") or "auto"
                return _ret(agent_desktop([str(x) for x in args], timeout=timeout, mode=mode))
            else:
                raise APIError(404,"Not found.")

    def do_POST(self):
        if not self.auth():
            return
        start=time.time(); body={}; p=self.path_only()
        try:
            body=self.body()
            result=self._handle_post(body,p)
            RECORDER.record_action(p, body, result, True, None, int((time.time()-start)*1000))
            self.send_json(200, result)
        except APIError as e:
            RECORDER.record_action(p, body, None, False, e.message, int((time.time()-start)*1000))
            self.err(e.status,e.message)
        except Exception as e:
            RECORDER.record_action(p, body, None, False, str(e), int((time.time()-start)*1000))
            self.err(500, f"Internal error: {e}")


if __name__ == "__main__":
    port = int(os.environ.get("CONTROL_PORT","8080"))
    ThreadingHTTPServer(("0.0.0.0",port), Handler).serve_forever()





