"""LangChain agent middleware that sends each tool call to Leashgate before the tool runs.

Leashgate answers allow, approval_required or block. Allowed calls run as usual. Held or blocked
calls are not run: the agent gets a tool message that says why, so it can tell the user or try
something else instead of failing.
"""
from __future__ import annotations

import asyncio
import json
import os
import urllib.error
import urllib.request
from typing import Any, Awaitable, Callable, Iterable, Optional

from langchain.agents.middleware import AgentMiddleware
from langchain_core.messages import ToolMessage

__version__ = "0.1.0"
DEFAULT_URL = "https://gw.leashgate.com/v1"


class LeashgateMiddleware(AgentMiddleware):
    """Checks every tool call with Leashgate before it runs.

    Args:
        api_key: Your Leashgate key. Defaults to the LEASHGATE_API_KEY environment variable.
        agent: The name this agent appears under in the Leashgate console.
        tools: Only check these tool names. Default: every tool.
        skip: Never check these tool names (read-only tools, for example).
        fail_open: What to do when Leashgate cannot be reached. False (default) stops the call;
            True lets it run.
        base_url: Leashgate API URL. Defaults to LEASHGATE_BASE_URL or the hosted gateway.
        timeout: Seconds to wait for a decision.
    """

    def __init__(
        self,
        api_key: Optional[str] = None,
        agent: str = "langchain-agent",
        tools: Optional[Iterable[str]] = None,
        skip: Optional[Iterable[str]] = None,
        fail_open: bool = False,
        base_url: Optional[str] = None,
        timeout: float = 10.0,
    ) -> None:
        super().__init__()
        self.api_key = api_key or os.environ.get("LEASHGATE_API_KEY", "")
        if not self.api_key:
            raise ValueError("LeashgateMiddleware: pass api_key or set LEASHGATE_API_KEY. Get a key at https://leashgate.com")
        self.agent = agent
        self.only = set(tools) if tools is not None else None
        self.skip = set(skip or ())
        self.fail_open = fail_open
        self.base_url = (base_url or os.environ.get("LEASHGATE_BASE_URL", DEFAULT_URL)).rstrip("/")
        self.timeout = timeout

    # ---- decision -------------------------------------------------------
    def _wanted(self, name: str) -> bool:
        return name not in self.skip and (self.only is None or name in self.only)

    def check(self, action: str, params: dict) -> dict:
        """Asks Leashgate about one action. Returns {decision, rule, reason, approval_id}."""
        body = json.dumps({"agent": self.agent, "action": action, "params": params or {}}, default=str).encode()
        req = urllib.request.Request(self.base_url + "/actions/check", data=body, method="POST", headers={
            "Authorization": "Bearer " + self.api_key, "Content-Type": "application/json",
            "x-leash-agent": self.agent, "User-Agent": "langchain-leashgate/" + __version__,
        })
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                return json.loads(r.read().decode())
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
            if self.fail_open:
                return {"decision": "allow", "reason": "Leashgate unreachable, fail_open=True"}
            return {"decision": "block", "reason": f"Leashgate could not be reached ({type(e).__name__}), so the call was stopped."}

    @staticmethod
    def _refusal(call: dict, d: dict) -> ToolMessage:
        if d.get("decision") == "approval_required":
            text = (f"Not run: this action is waiting for a human to approve it in Leashgate"
                    f"{' (approval id ' + d['approval_id'] + ')' if d.get('approval_id') else ''}. "
                    f"{d.get('reason') or ''} Tell the user it needs approval; do not retry it another way.")
        else:
            text = (f"Not run: Leashgate blocked this action"
                    f"{' under the rule ' + repr(d['rule']) if d.get('rule') else ''}. {d.get('reason') or ''} "
                    f"Do not try to do the same thing another way.")
        return ToolMessage(content=" ".join(text.split()), tool_call_id=call.get("id") or "", name=call.get("name"), status="error")

    # ---- middleware hooks -----------------------------------------------
    def wrap_tool_call(self, request: Any, handler: Callable[[Any], Any]) -> Any:
        call = request.tool_call
        if not self._wanted(call["name"]):
            return handler(request)
        d = self.check(call["name"], call.get("args") or {})
        return handler(request) if d.get("decision") == "allow" else self._refusal(call, d)

    async def awrap_tool_call(self, request: Any, handler: Callable[[Any], Awaitable[Any]]) -> Any:
        call = request.tool_call
        if not self._wanted(call["name"]):
            return await handler(request)
        d = await asyncio.to_thread(self.check, call["name"], call.get("args") or {})
        return await handler(request) if d.get("decision") == "allow" else self._refusal(call, d)
