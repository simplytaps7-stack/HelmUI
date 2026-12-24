# Tiny OpenAI-compatible server for local tests: python mock_llm.py 8793, then start the API with LLM_BASE_URL=http://127.0.0.1:8793/v1 LLM_API_KEY=mock.
import json, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
        last = str(body.get("messages", [{}])[-1].get("content"))[:80]
        if str(body.get("model")).startswith("fail"): self.send_response(500); self.send_header("Content-Length", "0"); self.end_headers(); return  # tests the backup provider
        out = json.dumps({"id": "mock", "object": "chat.completion", "created": 0, "model": body.get("model"), "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": f"Mock reply to {last} [{body.get('model')}]"}}], "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15}}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(out))); self.end_headers(); self.wfile.write(out)
HTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8793), H).serve_forever()
