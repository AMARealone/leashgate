# n8n-nodes-leashgate

An [n8n](https://n8n.io) community node for [Leashgate](https://leashgate.com), the firewall for AI agents.

Put the **Leashgate** node in front of a risky step: a refund, a delete, an email to customers, a
deploy. Leashgate checks the action and its parameters against your rules and sends the item to one
of three outputs:

- **Allowed**: connect this one to the step you want to protect.
- **Needs Approval**: the action is held. A person approves or denies it from the Leashgate console or their phone.
- **Blocked**: a rule forbids it.

Each item keeps its data and gets a `leashgate` field with the decision, the rule, the reason and the approval id.
Every decision is logged in Leashgate.

## Install

In n8n: **Settings → Community nodes → Install**, then enter `n8n-nodes-leashgate`.

## Set up

1. Create a free account at [leashgate.com](https://leashgate.com) and copy an API key.
2. In n8n, add a **Leashgate API** credential with that key.
3. Add the Leashgate node before the step to protect. Set **Action** to what the step does (for example `issue_refund`).
   **Parameters** defaults to the incoming item, so rules such as "refunds above $500 need approval" can read the amount.

## Options

- **If Leashgate Is Unreachable**: send the item to Blocked (default) or to Allowed.

The node can also be used as a tool by n8n AI Agents (`usableAsTool`).

## License

MIT
