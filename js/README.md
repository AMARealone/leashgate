# leashgate

The firewall for AI agents. Check every agent action against your rules before it runs.

```bash
npm install leashgate
```

```ts
import { Leashgate, ApprovalRequired } from "leashgate";

const lg = new Leashgate({ apiKey: process.env.LEASHGATE_API_KEY, agent: "billing-bot" });

// Wrap any tool: it only runs when your rules allow it.
const refund = lg.guard("refund", async ({ amount, order }: { amount: number; order: string }) => {
  return stripe.refunds.create({ amount, payment_intent: order });
});

try {
  await refund({ amount: 4800, order: "pi_123" });
} catch (e) {
  if (e instanceof ApprovalRequired) console.log("Waiting for a human:", e.approvalId);
}
```

Wait for the human decision instead of failing: `lg.guard("refund", fn, { waitMs: 15 * 60_000 })`.
Just ask: `await lg.check("delete_rows", { table: "customers" })` returns `{ decision, rule, reason, approval_id }`.

Docs: https://leashgate.com/docs/
