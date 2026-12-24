# Tiny OpenAI-compatible server for local tests: python mock_llm.py 8793, then start the API with LLM_BASE_URL=http://127.0.0.1:8793/v1 LLM_API_KEY=mock.
import json, re, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
        last = str(body.get("messages", [{}])[-1].get("content"))[:80]
        if str(body.get("model")).startswith("fail"): self.send_response(500); self.send_header("Content-Length", "0"); self.end_headers(); return  # tests the backup provider
        # "CALL tool {json}" lines in the newest user message become tool calls, one per round, so tests can drive the real agent loop. $SESSION is the open session id.
        msgs = body.get("messages") or []; at = max([i for i, m in enumerate(msgs) if m.get("role") == "user"], default=0); done = len([m for m in msgs[at:] if m.get("role") == "tool"])
        calls = re.findall(r"^CALL (\w+) (\{.*\})\s*$", str(msgs[at].get("content")) if msgs else "", re.M); open_ = re.search(r"session: (\w+)", str(msgs[0].get("content")) if msgs else "")
        if done < len(calls) and body.get("tools"):
            name, args = calls[done]; offered = name in [t["function"]["name"] for t in body["tools"]]
            msg = {"role": "assistant", "content": None, "tool_calls": [{"id": f"call_{done}", "type": "function", "function": {"name": name, "arguments": args.replace("$SESSION", open_.group(1) if open_ else "")}}]} if offered else {"role": "assistant", "content": f"Tool {name} was not offered"}
            out = json.dumps({"id": "mock", "object": "chat.completion", "created": 0, "model": body.get("model"), "choices": [{"index": 0, "finish_reason": "stop", "message": msg}], "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2}}).encode()
            self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(out))); self.end_headers(); self.wfile.write(out); return
        if calls: last = str(msgs[-1].get("content"))[:3000]
        out = json.dumps({"id": "mock", "object": "chat.completion", "created": 0, "model": body.get("model"), "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": f"Mock reply to {last} [{body.get('model')}]"}}], "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15}}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(out))); self.end_headers(); self.wfile.write(out)
HTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8793), H).serve_forever()
