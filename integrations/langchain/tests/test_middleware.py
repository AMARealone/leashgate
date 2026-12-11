import asyncio
import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from types import SimpleNamespace

from langchain_core.messages import ToolMessage

from langchain_leashgate import LeashgateMiddleware

DECISIONS = {"refund": {"decision": "approval_required", "approval_id": "ap_1", "reason": "Above $500."},
             "drop_table": {"decision": "block", "rule": "no-prod-deletes", "reason": "Production."}}
SEEN = []


class H(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        SEEN.append((self.headers["Authorization"], body))
        out = json.dumps(DECISIONS.get(body["action"], {"decision": "allow"})).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(out)

    def log_message(self, *a):
        pass


class T(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = HTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.url = f"http://127.0.0.1:{cls.srv.server_address[1]}/v1"

    def mw(self, **kw):
        return LeashgateMiddleware(api_key="lg_test", base_url=self.url, agent="bot", **kw)

    def req(self, name, args):
        return SimpleNamespace(tool_call={"name": name, "args": args, "id": "c1"})

    def run_tool(self, r):
        return ToolMessage(content="ran", tool_call_id="c1")

    def test_allow_runs_tool_and_sends_args(self):
        out = self.mw().wrap_tool_call(self.req("search", {"q": "x"}), self.run_tool)
        self.assertEqual(out.content, "ran")
        self.assertEqual(SEEN[-1], ("Bearer lg_test", {"agent": "bot", "action": "search", "params": {"q": "x"}}))

    def test_approval_does_not_run(self):
        out = self.mw().wrap_tool_call(self.req("refund", {"amount": 900}), self.run_tool)
        self.assertEqual(out.status, "error")
        self.assertIn("ap_1", out.content)
        self.assertIn("approve", out.content)

    def test_block_does_not_run(self):
        out = self.mw().wrap_tool_call(self.req("drop_table", {}), self.run_tool)
        self.assertIn("no-prod-deletes", out.content)

    def test_skip_is_not_checked(self):
        n = len(SEEN)
        self.mw(skip=["drop_table"]).wrap_tool_call(self.req("drop_table", {}), self.run_tool)
        self.assertEqual(len(SEEN), n)

    def test_unreachable_fails_closed_then_open(self):
        dead = dict(api_key="k", base_url="http://127.0.0.1:9/v1", timeout=1)
        self.assertEqual(LeashgateMiddleware(**dead).wrap_tool_call(self.req("x", {}), self.run_tool).status, "error")
        self.assertEqual(LeashgateMiddleware(fail_open=True, **dead).wrap_tool_call(self.req("x", {}), self.run_tool).content, "ran")

    def test_async(self):
        async def h(r):
            return ToolMessage(content="ran", tool_call_id="c1")
        out = asyncio.run(self.mw().awrap_tool_call(self.req("refund", {}), h))
        self.assertEqual(out.status, "error")

    def test_real_agent(self):
        # End to end with LangChain's own agent loop and a fake model that calls two tools.
        from langchain.agents import create_agent
        from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
        from langchain_core.messages import AIMessage
        from langchain_core.tools import tool

        ran = []

        @tool
        def refund(amount: int) -> str:
            """Refund a customer."""
            ran.append(amount); return "refunded"

        class M(GenericFakeChatModel):
            def bind_tools(self, tools, **kw):
                return self

        model = M(messages=iter([AIMessage(content="", tool_calls=[{"name": "refund", "args": {"amount": 900}, "id": "t1"}]), AIMessage(content="done")]))
        agent = create_agent(model=model, tools=[refund], middleware=[self.mw()])
        res = agent.invoke({"messages": [{"role": "user", "content": "refund 900"}]})
        self.assertEqual(ran, [])
        self.assertTrue(any(isinstance(m, ToolMessage) and "approve" in m.content for m in res["messages"]))


if __name__ == "__main__":
    unittest.main()
