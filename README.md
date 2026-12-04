# Leashgate SDKs

**The model can be fooled. The rule can't.**

Leashgate is a firewall for AI agents. Before your agent refunds a customer, deletes a table or sends an email, it asks Leashgate. Your rules answer: **allow**, **ask a human**, or **block**. Every decision lands in a tamper-evident audit log.

This repository holds the open-source client libraries (MIT). They have **no dependencies** and fit in one file each, so you can read exactly what they send.

- Website: https://leashgate.com
- Docs: https://leashgate.com/docs/
- Why this exists: [9 public incidents where AI agents acted on their own](https://leashgate.com/research/ai-agent-incidents/)

## Install

```bash
pip install leashgate      # Python 3.8+
npm install leashgate      # Node 18+, Deno, Bun, edge runtimes
```

Get a free API key at https://leashgate.com/console/?signup (10,000 actions a month free), then set it once:

```bash
export LEASHGATE_API_KEY=lg_...
```

## Python

```python
from leashgate import Leashgate, ActionBlocked, ApprovalRequired

lg = Leashgate(agent="refunds-bot")

@lg.guard("refund_customer")
def refund_customer(order_id: str, amount: float):
    ...  # your real code, unchanged

try:
    refund_customer(order_id="A-1042", amount=4800)
except ApprovalRequired as e:
    print("Waiting for a human:", e.approval_id)
except ActionBlocked as e:
    print("Blocked:", e)
```

## JavaScript / TypeScript

```ts
import { Leashgate } from "leashgate";

const lg = new Leashgate({ agent: "cleanup-job" });

const dropTable = lg.guard("drop_table", async (args: { table: string }) => {
  // your real code, unchanged
});

await dropTable({ table: "customers" }); // throws ActionBlocked if a rule says no
```

## What a check returns

| decision | meaning | SDK behaviour |
|---|---|---|
| `allow` | No rule objects | Your function runs |
| `approval_required` | A rule wants a human | Raises `ApprovalRequired` (or waits, with `wait=`) |
| `block` | A rule forbids it | Raises `ActionBlocked` |
| `quarantine` | Agent quarantined, or the workspace emergency stop is on | Raises `ActionBlocked` |

If you only want to see what would happen first, switch the workspace to **observe mode** in the console: every check returns `allow` and the decision you *would* have got is logged.

## No SDK at all: the AI-call firewall

You don't need this library to protect model calls. Point your existing OpenAI, Anthropic, Gemini, Vertex, Azure, Mistral or other client at Leashgate by changing one address; your provider keys stay where they are. See https://leashgate.com/docs/providers/.

## Examples

- [`examples/python/refund_agent.py`](examples/python/refund_agent.py): a refund tool that needs approval above $100
- [`examples/node/cleanup.mjs`](examples/node/cleanup.mjs): a cleanup job that cannot delete production tables

## Tests

```bash
python -m unittest discover -s tests
```

## Security

Found a vulnerability? Email security@leashgate.com rather than opening an issue. See [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
