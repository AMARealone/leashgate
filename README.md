# Leashgate

**The model can be fooled. The rule can't.**

Leashgate is a firewall for AI agents. Before your agent refunds a customer, deletes a table or sends an email, it asks Leashgate. Your rules answer: **allow**, **ask a human**, or **block**. Every decision lands in a tamper-evident audit log.

This repository holds the open-source client libraries (MIT). They have **no dependencies** and fit in one file each, so you can read exactly what they send.

- Website: https://leashgate.com
- Demo video (54 s): https://www.youtube.com/watch?v=fDpUN8CZdao
- Docs: https://leashgate.com/docs/
- Why this exists: [9 public incidents where AI agents acted on their own](https://leashgate.com/research/ai-agent-incidents/)

## MCP server: let your coding agent do the setup

Add the Leashgate MCP server and ask in plain words: *"Put my agents behind Leashgate"* or *"Audit my agents and propose Leashgate rules"*. You sign in once, no key to copy. Rules your agent proposes apply only after you approve them.

[![Add to Cursor](https://img.shields.io/badge/Add_to-Cursor-000000?style=for-the-badge&logo=cursor&logoColor=white)](https://cursor.com/en/install-mcp?name=leashgate&config=eyJ1cmwiOiAiaHR0cHM6Ly9ndy5sZWFzaGdhdGUuY29tL21jcCJ9) [![Add to VS Code](https://img.shields.io/badge/Add_to-VS_Code-0078d4?style=for-the-badge&logo=visualstudiocode&logoColor=white)](https://insiders.vscode.dev/redirect/mcp/install?name=leashgate&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A//gw.leashgate.com/mcp%22%7D) [![Add to Claude](https://img.shields.io/badge/Add_to-Claude-D97757?style=for-the-badge&logo=claude&logoColor=white)](https://claude.ai/directory/connectors/leashgate)

```bash
# Server address, for Claude, ChatGPT and any MCP client
https://gw.leashgate.com/mcp

claude mcp add --transport http leashgate https://gw.leashgate.com/mcp        # Claude Code
codex mcp add leashgate --url https://gw.leashgate.com/mcp                     # OpenAI Codex
gemini extensions install https://github.com/AMARealone/leashgate         # Gemini CLI
```

Windsurf (`~/.codeium/windsurf/mcp_config.json`): `{ "mcpServers": { "leashgate": { "serverUrl": "https://gw.leashgate.com/mcp" } } }`

[![Leashgate MCP connector](https://glama.ai/mcp/connectors/io.github.AMARealone/leashgate/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.AMARealone/leashgate)
[![Leashgate MCP server](https://mcprush.com/badge/leashgate-mcp/card.svg)](https://mcprush.com/to/leashgate-mcp?ref=badge)

Listed in the official MCP Registry as `io.github.AMARealone/leashgate`. Setup guides: [Claude Code](https://leashgate.com/integrations/claude-code/) · [Cursor](https://leashgate.com/integrations/cursor/) · [VS Code](https://leashgate.com/integrations/vscode/) · [Codex](https://leashgate.com/integrations/codex/) · [Gemini CLI](https://leashgate.com/integrations/gemini-cli/) · [Windsurf](https://leashgate.com/integrations/windsurf/)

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

## Framework integrations

- **LangChain**: `pip install langchain-leashgate`, then `create_agent(..., middleware=[LeashgateMiddleware()])`. Every tool call is checked before it runs. See [integrations/langchain](integrations/langchain).
- **n8n**: community node `n8n-nodes-leashgate`, with Allowed / Needs Approval / Blocked outputs to put in front of a risky step. See [integrations/n8n](integrations/n8n).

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
