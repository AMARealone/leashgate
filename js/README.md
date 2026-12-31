# leashgate

The firewall for AI agents. Check every agent action against your rules before it runs.

## Protect Claude Code and Cursor in one command

```bash
npx leashgate guard
```

Every command your coding agent runs goes through Leashgate first. Deletes outside the project, database wipes
(`DROP`, `prisma migrate reset`, `migrate:fresh`), cloud teardown (`railway volume delete`, `terraform destroy`),
force pushes and secrets sent out are blocked or wait for a tap on your phone. It reads what the command does,
not how it is spelled: `DIR=~ && rm -rf $DIR` is caught too. Works with `--dangerously-skip-permissions`.

```bash
npx leashgate guard test     # see what gets stopped, nothing is recorded
npx leashgate guard status   # what is installed
npx leashgate guard off      # remove it
```

**If the guard itself breaks, the action is blocked.** A crash, a missing hook file, an unreadable tool call or a timeout stops the command instead of letting it run (`onFailure: "block"` in Claude Code, `failClosed` in Cursor). Installed with 0.4.4 or earlier? Run `npx leashgate guard` again. If Leashgate's server cannot be reached, only catastrophic commands are refused and the rest runs.

Only the command line, the tool name and the paths are sent; never file contents. If Leashgate cannot be reached,
normal commands run and only the catastrophic ones (`rm -rf ~`, `DROP DATABASE`, disk overwrite) are refused.

## Scan a codebase for what its agents can do

```bash
npx leashgate scan
```

Reads the repository on your machine and lists the tools your AI agents can call that move money, delete, send, run commands, read secrets or fetch URLs, API keys written in code, and the rules in `CLAUDE.md` or `AGENTS.md` that the model reads but nothing enforces. Nothing is sent.

```bash
npx leashgate scan --open           # the same result as a page in your browser, one drafted rule per risky tool; nothing is sent
npx leashgate scan --propose        # sends one rule draft per risky tool to your console; nothing applies until you approve
npx leashgate scan --json           # for CI
npx leashgate scan --fail-on-risk   # exit code 2 when an unguarded risky tool or a key in code is found
```

## Use it in your own agents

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
