# langchain-leashgate

Middleware for LangChain agents. Before any tool runs, the call and its arguments are checked
against your [Leashgate](https://leashgate.com) rules:

- **allow**: the tool runs as usual.
- **approval_required**: the tool does not run; a person approves or denies it from the Leashgate console or their phone.
- **block**: the tool does not run.

When a call is held or blocked, the agent receives a tool message that explains why, so it can
tell the user instead of crashing or looking for a workaround. Every decision is logged.

## Install

```bash
pip install langchain-leashgate
```

Get a key at [leashgate.com](https://leashgate.com) (free plan, no card), then:

```bash
export LEASHGATE_API_KEY=lg_...
```

## Use

```python
from langchain.agents import create_agent
from langchain_leashgate import LeashgateMiddleware

agent = create_agent(
    model="openai:gpt-5",
    tools=[issue_refund, delete_customer, search_orders],
    middleware=[LeashgateMiddleware(agent="support-bot", skip=["search_orders"])],
)
```

Rules live in Leashgate, not in your prompt: for example "refunds above $500 need approval",
"no deletes in production", "nothing sent to an address that is not on the list". Change them in
the console without redeploying.

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `api_key` | `LEASHGATE_API_KEY` | Your Leashgate key |
| `agent` | `"langchain-agent"` | Name shown in the console and used by agent-specific rules |
| `tools` | all tools | Only check these tool names |
| `skip` | none | Never check these tool names (read-only tools) |
| `fail_open` | `False` | If Leashgate cannot be reached: `False` stops the call, `True` lets it run |
| `timeout` | `10` | Seconds to wait for a decision |

Works with `invoke` and `ainvoke` / `astream`.

## License

MIT
