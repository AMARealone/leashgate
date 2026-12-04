import json
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "python"))
from leashgate import Leashgate, ActionBlocked, ApprovalRequired  # noqa: E402


class Reply:
    def __init__(self, data):
        self.data = json.dumps(data).encode()

    def read(self):
        return self.data

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def answer(decision, **extra):
    return mock.patch("urllib.request.urlopen", return_value=Reply({"decision": decision, "rule": "P-01", "reason": "test", "approval_id": None, **extra}))


class ClientTest(unittest.TestCase):
    def setUp(self):
        self.lg = Leashgate(api_key="lg_test", agent="bot")

    def test_allow_runs_function(self):
        @self.lg.guard("refund")
        def refund(amount):
            return amount * 2
        with answer("allow"):
            self.assertEqual(refund(amount=5), 10)

    def test_block_raises(self):
        with answer("block"), self.assertRaises(ActionBlocked):
            self.lg.enforce("drop_table", {"table": "customers"})

    def test_emergency_stop_raises(self):
        with answer("quarantine", code="emergency_stop"), self.assertRaises(ActionBlocked):
            self.lg.enforce("refund", {"amount": 1})

    def test_approval_raises_with_id(self):
        with answer("approval_required", approval_id="apr_12345678"), self.assertRaises(ApprovalRequired) as ctx:
            self.lg.enforce("refund", {"amount": 4800})
        self.assertEqual(ctx.exception.approval_id, "apr_12345678")

    def test_request_body(self):
        with answer("allow") as m:
            self.lg.check("send_email", {"to": "a@b.com"})
        req = m.call_args[0][0]
        self.assertEqual(req.full_url, "https://gw.leashgate.com/v1/actions/check")
        self.assertEqual(json.loads(req.data), {"agent": "bot", "action": "send_email", "params": {"to": "a@b.com"}})
        self.assertEqual(req.get_header("Authorization"), "Bearer lg_test")

    def test_missing_key(self):
        with mock.patch.dict(os.environ, {}, clear=True), self.assertRaises(ValueError):
            Leashgate()


if __name__ == "__main__":
    unittest.main()
