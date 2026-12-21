# Simulated Telegram Bot API for the demo video. Records sendMessage calls; GET /sent lists them (CORS) for the on-screen phone. Nothing reaches Telegram.
import json
from http.server import BaseHTTPRequestHandler, HTTPServer
SENT = []
class M(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def out(self, code, obj):
        raw = json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("Access-Control-Allow-Origin", "*"); self.end_headers(); self.wfile.write(raw)
    def do_GET(self):
        if self.path.startswith("/sent"): return self.out(200, SENT)
        return self.out(200, {"ok": True, "result": []})
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        if self.path.endswith("/sendMessage"): SENT.append({"chat": body.get("chat_id"), "text": body.get("text", "")}); return self.out(200, {"ok": True, "result": {"message_id": len(SENT)}})
        return self.out(200, {"ok": True, "result": True})
HTTPServer(("127.0.0.1", 8798), M).serve_forever()
