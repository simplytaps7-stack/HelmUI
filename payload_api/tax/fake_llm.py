# Minimal OpenAI-compatible stub for tests: records each chat request to $FAKE_LLM_LOG and answers "ok".
import json, os, time
from http.server import BaseHTTPRequestHandler, HTTPServer
LOG = os.environ.get("FAKE_LLM_LOG", "fake_llm_requests.jsonl")
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        with open(LOG, "a") as f: f.write(json.dumps(body) + "\n")
        msg = {"role": "assistant", "content": "ok"}
        if body.get("stream"):
            self.send_response(200); self.send_header("Content-Type", "text/event-stream"); self.end_headers()
            for d in ({"role": "assistant", "content": "ok"}, {}):
                self.wfile.write(f"data: {json.dumps({'id':'x','object':'chat.completion.chunk','created':int(time.time()),'model':'fake','choices':[{'index':0,'delta':d,'finish_reason':None if d else 'stop'}]})}\n\n".encode())
            self.wfile.write(b"data: [DONE]\n\n"); return
        out = json.dumps({"id": "x", "object": "chat.completion", "created": int(time.time()), "model": "fake", "choices": [{"index": 0, "message": msg, "finish_reason": "stop"}], "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2}}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(out))); self.end_headers(); self.wfile.write(out)
HTTPServer(("127.0.0.1", int(os.environ.get("FAKE_LLM_PORT", "9911"))), H).serve_forever()
