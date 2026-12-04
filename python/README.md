# leashgate

The firewall for AI agents. Check every agent action against your rules before it runs.

```bash
pip install leashgate
```

```python
from leashgate import Leashgate, ApprovalRequired

lg = Leashgate(agent="billing-bot")  # reads LEASHGATE_API_KEY

@lg.guard("refund")
def refund(amount: float, order: str):
    ...

try:
    refund(amount=4800, order="A-2291")
except ApprovalRequired as e:
    print("Waiting for a human:", e.approval_id)
```

Wait for the decision instead: `@lg.guard("refund", wait=900)`.
Just ask: `lg.check("delete_rows", {"table": "customers"})`.

Docs: https://leashgate.com/docs/
