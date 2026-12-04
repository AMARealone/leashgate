"""Leashgate for Python: check every AI agent action against your rules before it runs. No dependencies."""
from __future__ import annotations

import functools
import json
import os
import time
import urllib.error
import urllib.request
from typing import Any, Callable, Dict, Optional

__all__ = ["Leashgate", "ActionBlocked", "ApprovalRequired", "LeashgateError"]
__version__ = "0.1.0"


class LeashgateError(Exception):
    def __init__(self, message: str, result: Dict[str, Any]):
        super().__init__(message)
        self.result = result


class ActionBlocked(LeashgateError):
    pass


class ApprovalRequired(LeashgateError):
    @property
    def approval_id(self) -> Optional[str]:
        return self.result.get("approval_id")


class Leashgate:
    def __init__(self, api_key: Optional[str] = None, base_url: Optional[str] = None, agent: str = "default", timeout: float = 10.0):
        self.api_key = api_key or os.environ.get("LEASHGATE_API_KEY", "")
        self.base_url = (base_url or os.environ.get("LEASHGATE_BASE_URL", "https://gw.leashgate.com/v1")).rstrip("/")
        self.agent = agent
        self.timeout = timeout
        if not self.api_key:
            raise ValueError("Leashgate: pass api_key or set LEASHGATE_API_KEY.")

    def check(self, action: str, params: Optional[Dict[str, Any]] = None, agent: Optional[str] = None) -> Dict[str, Any]:
        """Asks Leashgate whether an action may run. Returns {decision, rule, reason, approval_id}."""
        agent = agent or self.agent
        body = json.dumps({"agent": agent, "action": action, "params": params or {}}, default=str).encode()
        req = urllib.request.Request(self.base_url + "/actions/check", data=body, method="POST", headers={
            "Authorization": "Bearer " + self.api_key, "Content-Type": "application/json", "x-leash-agent": agent,
            "User-Agent": "leashgate-python/" + __version__,
        })
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")[:300]
            raise RuntimeError(f"Leashgate {e.code}: {detail}") from None

    def enforce(self, action: str, params: Optional[Dict[str, Any]] = None, agent: Optional[str] = None, wait: float = 0, poll: float = 10) -> Dict[str, Any]:
        """Raises ActionBlocked or ApprovalRequired unless allowed. With wait (seconds), waits for a human decision."""
        until, poll = time.time() + wait, max(5.0, poll)
        while True:
            r = self.check(action, params, agent)
            if r.get("decision") == "allow":
                return r
            if r.get("decision") != "approval_required":
                raise ActionBlocked(f"Leashgate blocked this action: {r.get('reason') or r.get('rule')}", r)
            if time.time() + poll > until:
                raise ApprovalRequired(f"Leashgate: human approval required ({r.get('approval_id')}): {r.get('reason')}", r)
            time.sleep(poll)

    def guard(self, action: str, agent: Optional[str] = None, wait: float = 0) -> Callable:
        """Decorator: the function only runs when Leashgate allows it. Keyword arguments are sent as params."""
        def deco(fn: Callable) -> Callable:
            @functools.wraps(fn)
            def run(*args: Any, **kwargs: Any) -> Any:
                params = dict(kwargs) if kwargs else {"args": list(args)}
                self.enforce(action, params, agent, wait)
                return fn(*args, **kwargs)
            return run
        return deco
