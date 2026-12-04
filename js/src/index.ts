// Leashgate for Node.js, Deno, Bun and edge runtimes. Zero dependencies: uses fetch.
export type Decision = "allow" | "approval_required" | "block" | "quarantine";
export interface CheckResult { decision: Decision; rule: string | null; reason: string | null; approval_id: string | null; observed?: boolean; code?: string }
export interface Options { apiKey?: string; baseUrl?: string; agent?: string; timeoutMs?: number }
export interface GuardOptions { agent?: string; /** Wait for a human decision instead of failing right away. */ waitMs?: number; pollMs?: number }

export class LeashgateError extends Error {
  constructor(message: string, public result: CheckResult) { super(message); this.name = "LeashgateError"; }
}
export class ActionBlocked extends LeashgateError { constructor(r: CheckResult) { super(`Leashgate blocked this action: ${r.reason || r.rule || r.decision}`, r); this.name = "ActionBlocked"; } }
export class ApprovalRequired extends LeashgateError {
  constructor(r: CheckResult) { super(`Leashgate: human approval required (${r.approval_id}): ${r.reason || r.rule}`, r); this.name = "ApprovalRequired"; }
  get approvalId() { return this.result.approval_id; }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Leashgate {
  private key: string; private base: string; private agent: string; private timeout: number;
  constructor(o: Options = {}) {
    const env = (globalThis as any).process?.env || {};
    this.key = o.apiKey || env.LEASHGATE_API_KEY || "";
    this.base = (o.baseUrl || env.LEASHGATE_BASE_URL || "https://gw.leashgate.com/v1").replace(/\/$/, "");
    this.agent = o.agent || "default";
    this.timeout = o.timeoutMs || 10_000;
    if (!this.key) throw new Error("Leashgate: set apiKey or the LEASHGATE_API_KEY environment variable.");
  }

  /** Asks Leashgate whether an action may run. Never throws on a decision, only on network errors. */
  async check(action: string, params: Record<string, unknown> = {}, agent = this.agent): Promise<CheckResult> {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), this.timeout);
    try {
      const r = await fetch(this.base + "/actions/check", {
        method: "POST", signal: ctrl.signal,
        headers: { authorization: "Bearer " + this.key, "content-type": "application/json", "x-leash-agent": agent },
        body: JSON.stringify({ agent, action, params }),
      });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`Leashgate ${r.status}: ${j.message || j.error || "request failed"}`);
      return j as CheckResult;
    } finally { clearTimeout(t); }
  }

  /** Throws ActionBlocked or ApprovalRequired unless the action is allowed. With waitMs, waits for a human decision. */
  async enforce(action: string, params: Record<string, unknown> = {}, o: GuardOptions = {}): Promise<CheckResult> {
    const agent = o.agent || this.agent, until = Date.now() + (o.waitMs || 0), poll = Math.max(5_000, o.pollMs || 10_000);
    for (;;) {
      const r = await this.check(action, params, agent);
      if (r.decision === "allow") return r;
      if (r.decision !== "approval_required") throw new ActionBlocked(r);
      if (Date.now() + poll > until) throw new ApprovalRequired(r);
      await sleep(poll);
    }
  }

  /** Wraps a function: it only runs when Leashgate allows it. The first argument object is sent as params. */
  guard<A extends unknown[], R>(action: string, fn: (...args: A) => R | Promise<R>, o: GuardOptions = {}) {
    return async (...args: A): Promise<R> => {
      const first = args[0];
      const params = first && typeof first === "object" && !Array.isArray(first) ? (first as Record<string, unknown>) : { args };
      await this.enforce(action, params, o);
      return fn(...args);
    };
  }
}
export default Leashgate;
