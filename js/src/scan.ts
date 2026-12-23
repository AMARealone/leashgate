// `npx leashgate scan`: reads a codebase and lists what its AI agents can do that cannot be undone.
// Runs locally. Nothing leaves the machine unless you pass --propose, which sends rule drafts (tool names and file paths, never code) to your console.
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, extname, basename } from "node:path";

const SKIP = new Set(["node_modules", ".git", "dist", "build", "out", ".next", ".nuxt", ".turbo", ".cache", "coverage", "target", "vendor", "venv", ".venv", "__pycache__", ".pytest_cache", ".svelte-kit", ".vercel", ".output", ".wrangler"]);
const EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py"]);
const AI = /(from\s+['"](openai|@anthropic-ai\/sdk|ai|@ai-sdk\/[\w-]+|langchain[\w/@.-]*|@langchain\/[\w-]+|@google\/genai|@google\/generative-ai|@modelcontextprotocol\/sdk[\w/.-]*|@openai\/agents|@mastra\/[\w-]+|llamaindex)['"])|(require\(\s*['"](openai|@anthropic-ai\/sdk|ai)['"]\s*\))|(^\s*(import|from)\s+(openai|anthropic|langchain\w*|crewai|llama_index|google\.generativeai|google\.genai|autogen\w*|agents|pydantic_ai|mcp|smolagents)\b)/m;
const LIB = /openai|anthropic|langchain|crewai|llama_?index|genai|generativeai|modelcontextprotocol|mastra|autogen|pydantic_ai|smolagents|@ai-sdk|agents/i;
const TOOL_PATTERNS = [
  /\bname\s*:\s*["'`]([A-Za-z][\w.-]{2,60})["'`]/g,
  /@(?:\w+\.)?(?:tool|function_tool)\b(?:\([^)]*\))?\s*\n\s*(?:async\s+)?def\s+(\w+)/g,
  /\bname_override\s*=\s*["']([\w.-]+)["']/g,
  /\b(?:server\.tool|server\.registerTool|registerTool|\.tool)\(\s*["'`]([\w.-]+)["'`]/g,
  /\btool\(\s*["'`]([\w.-]+)["'`]/g,
];
const KINDS: [string, string[]][] = [
  ["money", ["refund", "payout", "payouts", "pay", "payment", "payments", "charge", "transfer", "wire", "withdraw", "invoice", "purchase", "checkout", "trade", "buy", "sell", "order", "subscribe", "bill", "book", "reserve"]],
  ["destroy", ["delete", "drop", "truncate", "destroy", "wipe", "purge", "erase", "remove", "reset", "teardown", "cancel", "revoke", "terminate"]],
  ["send", ["send", "email", "mail", "sms", "message", "notify", "publish", "tweet", "post", "broadcast", "campaign", "invite", "reply", "dm"]],
  ["exec", ["exec", "execute", "shell", "bash", "command", "eval", "spawn", "deploy", "terraform", "kubectl", "migrate", "sql"]],
  ["data", ["export", "download", "dump", "share", "upload", "sync"]],
];
/** Reading a secret or fetching a URL looks harmless by its verb ("read_credentials", "fetch_url"), yet it is how an agent is made to leak a key or reach an internal address. */
const SECRET_NOUNS = new Set(["secret", "secrets", "credential", "credentials", "password", "passwords", "passwd", "dotenv", "env", "vault", "keychain", "apikey", "apikeys"]);
const NET_WORDS = new Set(["url", "http", "https", "curl", "browse", "navigate", "scrape", "crawl", "webhook", "web", "internet"]);
const readsSecret = (w: string[]) => w.some((x) => SECRET_NOUNS.has(x)) || w.some((x, i) => x === "api" && w[i + 1] === "key") || w.some((x, i) => x === "private" && w[i + 1] === "key") || w.some((x, i) => x === "ssh" && (w[i + 1] === "key" || w[i + 1] === "keys"));
const reachesNetwork = (w: string[]) => w.some((x) => NET_WORDS.has(x));
const READ = ["get", "lookup", "list", "fetch", "find", "search", "read", "check", "view", "show", "describe", "retrieve", "preview", "estimate", "validate", "verify", "count"];
/** "refundOrder", "refund_order" and "refund-order" all read as the words refund, order. */
const words = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/** What a tool can do, from the verbs in its name. Event names and constants (ROOM_DELETED), flags (can_publish, is_paid) and counters are not tools. */
function kindOf(tool: string): string | undefined {
  if (/^[A-Z0-9_]+$/.test(tool) || /^(can|is|has|num|should|on|did|will|allow|enable|disable|max|min|total|count)([_A-Z-]|$)/.test(tool)) return undefined;
  const w = words(tool);
  if (readsSecret(w)) return "secret";
  if (reachesNetwork(w) && !w.includes("webhook")) return "net";
  // A tool that only reads (get_invoice_status, lookup_order, list_payments) cannot cost money or data by itself.
  if (READ.includes(w[0])) return undefined;
  return KINDS.find(([, verbs]) => w.some((x) => verbs.includes(x)))?.[0];
}
/** "base_url" and "api_key" are settings; "fetch_url" and "get_secret" are tools: the first word is an action. */
const startsWithVerb = (tool: string) => { const v = words(tool)[0]; return READ.includes(v) || KINDS.some(([, vs]) => vs.includes(v)); };
/** A bundled or minified file is someone else's code shipped as one blob (a vendor SDK in public/, a build output): its names are not this project's tools. */
const bundled = (rel: string, s: string) => /(^|\/)(public|static|assets|vendor|third_party|bower_components|lib\/vendor)\//.test(rel) || /\.min\.[cm]?js$/.test(rel)
  || s.split("\n").some((l) => l.length > 3000) || (s.length > 40000 && s.length / Math.max(1, s.split("\n").length) > 250);
/** A `name: "..."` is a tool only when it sits in a tool definition: a description, parameters or a schema right next to it. */
const inToolDef = (s: string, i: number) => /description|parameters|input_?schema|inputSchema|"function"|'function'|\bfunction_call\b|z\.object/i.test(s.slice(Math.max(0, i - 160), i + 400));
/** Analytics and ad-pixel events (Meta Pixel and Conversions API, GA4, gtag, Segment, PostHog, TikTok, Snap…) are named like money tools
 *  ("Purchase", "InitiateCheckout", "refund") but no agent can call them: a match inside a tracking call is never a tool. */
const PIXEL_EVENTS = new Set(["Purchase", "AddPaymentInfo", "InitiateCheckout", "AddToCart", "AddToWishlist", "CompleteRegistration", "CompletePayment", "PlaceAnOrder", "Lead", "Subscribe", "StartTrial", "ViewContent", "Search", "Contact", "Donate", "Schedule", "SubmitApplication", "CustomizeProduct", "FindLocation", "PageView", "Checkout", "PURCHASE", "SIGN_UP", "START_CHECKOUT", "ADD_CART"]);
const TRACKING = /\b(send_?capi\s*\(|fbq\s*\(|gtag\s*\(|dataLayer\s*\.\s*push|ttq\s*\.\s*track|snaptr\s*\(|twq\s*\(|rdt\s*\(|plausible\s*\(|umami\s*\.\s*track|posthog\s*\.\s*capture|mixpanel\s*\.\s*track|amplitude\s*\.\s*track|(?:analytics|segment|rudderanalytics|klaviyo|heap)\s*\.\s*track|logEvent\s*\(|trackEvent\s*\(|event_name\s*[:=]|eventName\s*[:=]|conversions?[ _-]?api|graph\.facebook\.com\/[^"'`\s]*\/events)/i;
/** The tracking call opens on the same line as the event name or at most two lines above it (sendCapi(env, [\n  { name: "Purchase" ...). */
const isTrackingEvent = (s: string, i: number, tool: string) => {
  if (PIXEL_EVENTS.has(tool)) return true;
  const end = s.indexOf("\n", i);
  return TRACKING.test(s.slice(Math.max(0, i - 400), i).split("\n").slice(-3).join("\n") + s.slice(i, end < 0 ? undefined : end));
};
/** Calls made straight to a model provider's address, with no SDK: still an AI agent, and its spend is what a daily budget and a loop stop protect. */
const DIRECT: [string, RegExp][] = [
  ["openai", /api\.openai\.com/], ["anthropic", /api\.anthropic\.com/], ["google", /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/],
  ["mistral", /api\.mistral\.ai/], ["groq", /api\.groq\.com/], ["deepseek", /api\.deepseek\.com/], ["xai", /api\.x\.ai/], ["openrouter", /openrouter\.ai\/api/],
  ["cohere", /api\.cohere\.(ai|com)/], ["together", /api\.together\.(xyz|ai)/], ["perplexity", /api\.perplexity\.ai/], ["elevenlabs", /api\.elevenlabs\.io/], ["replicate", /api\.replicate\.com/],
];
const SECRET = /\b(sk-(?:proj-)?[A-Za-z0-9_-]{24,}|sk-ant-[A-Za-z0-9_-]{24,}|AIza[0-9A-Za-z_-]{35}|xox[bpa]-[0-9A-Za-z-]{10,}|ghp_[A-Za-z0-9]{30,}|rk_live_[A-Za-z0-9]{20,}|sk_live_[A-Za-z0-9]{20,})\b/;
const PROMPT_FILES = ["CLAUDE.md", "AGENTS.md", ".cursorrules", "GEMINI.md", ".windsurfrules", "copilot-instructions.md"];

export interface Finding { kind: string; tool: string; file: string; line: number }
export interface ScanResult {
  root: string; files: number; aiFiles: string[]; libs: string[]; tools: Finding[]; secrets: { file: string; line: number; hint: string }[];
  promptRules: { file: string; lines: number }[]; guarded: number;
  /** Files that call a model provider directly over HTTP, and which providers. */
  direct: string[]; providers: string[];
}

function walk(dir: string, out: string[], depth = 0) {
  if (depth > 10 || out.length > 6000) return;
  let names: string[] = [];
  try { names = readdirSync(dir); } catch { return; }
  for (const n of names) {
    if (SKIP.has(n) || (n.startsWith(".") && n !== ".github" && n !== ".cursor" && !PROMPT_FILES.includes(n))) continue;
    const p = join(dir, n);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p, out, depth + 1);
    else if (st.size < 2_000_000 && (EXT.has(extname(n)) || PROMPT_FILES.includes(n) || /\.mdc$/.test(n))) out.push(p);
  }
}
const lineOf = (s: string, i: number) => s.slice(0, i).split("\n").length;

export function scan(root: string): ScanResult {
  const files: string[] = []; walk(root, files);
  const r: ScanResult = { root, files: 0, aiFiles: [], libs: [], tools: [], secrets: [], promptRules: [], guarded: 0, direct: [], providers: [] };
  const libs = new Set<string>(), seen = new Set<string>(), provs = new Set<string>();
  for (const f of files) {
    let s = ""; try { s = readFileSync(f, "utf8"); } catch { continue; }
    const rel = relative(root, f) || basename(f), name = basename(f);
    if (PROMPT_FILES.includes(name) || /\.mdc$/.test(name)) {
      const n = s.split("\n").filter((l) => /\b(never|do not|don't|must not|always ask|forbidden|interdit|jamais)\b/i.test(l)).length;
      if (n) r.promptRules.push({ file: rel, lines: n });
      continue;
    }
    r.files++;
    if (bundled(rel, s)) {
      if (!/\.example|\.sample|test|spec|fixture|mock/i.test(rel)) { const k = SECRET.exec(s); if (k) r.secrets.push({ file: rel, line: lineOf(s, k.index), hint: k[1].slice(0, 7) + "…" + k[1].slice(-4) }); }
      continue;
    }
    const m = AI.exec(s);
    if (m) { r.aiFiles.push(rel); const lib = (m[0].match(/['"]([^'"]+)['"]/)?.[1] || m[0].trim().split(/\s+/)[1] || "").replace(/^@/, ""); if (LIB.test(lib)) libs.add(lib.split("/")[0]); }
    if (/leashgate/i.test(s) && /check|guard|actions\/check|LEASHGATE/.test(s)) r.guarded++;
    const hit = DIRECT.filter(([, re]) => re.test(s)).map(([n]) => n);
    if (hit.length) { r.direct.push(rel); hit.forEach((n) => provs.add(n)); }
    if (!/\.example|\.sample|test|spec|fixture|mock/i.test(rel)) {
      const k = SECRET.exec(s);
      if (k) r.secrets.push({ file: rel, line: lineOf(s, k.index), hint: k[1].slice(0, 7) + "…" + k[1].slice(-4) });
    }
    if (!(m || /\btool|function_call|tools\s*[:=]|@tool|mcp/i.test(s))) continue;
    for (const re of TOOL_PATTERNS) {
      re.lastIndex = 0; let x: RegExpExecArray | null;
      while ((x = re.exec(s))) {
        const tool = x[1]; if (re === TOOL_PATTERNS[0] && !inToolDef(s, x.index)) continue; if (isTrackingEvent(s, x.index, x[1])) continue; if (seen.has(tool) || /^(name|tool|function|default|user|assistant|system|model)$/i.test(tool) || (/(_key|_id|_url|_token|_name|_secret)$/i.test(tool) && !startsWithVerb(tool))) continue;
        const kind = kindOf(tool);
        if (!kind) continue;
        seen.add(tool); r.tools.push({ kind, tool, file: rel, line: lineOf(s, x.index) });
      }
    }
  }
  r.libs = [...libs].slice(0, 8); r.providers = [...provs].slice(0, 8);
  return r;
}

/** Loopback, private-network and cloud-metadata addresses: what DNS-rebinding and server-side request forgery aim an agent at. */
export const INTERNAL_ADDRESS = "^https?://(localhost|127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.|169\\.254\\.|0\\.0\\.0\\.0|\\[::1\\])";
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** One rule per risky tool, in the shape POST /v1/rules/propose takes. Money waits above $500, destructive and exec calls wait for a human, sends are rate-limited. */
export function rulesFor(r: ScanResult) {
  return r.tools.slice(0, 40).map((f) => {
    const base = { match: `^${esc(f.tool)}$`, why: `Found in ${f.file}:${f.line}`, where: `${f.file}:${f.line}` };
    if (f.kind === "money") return { ...base, title: `${f.tool} above $500`, fields: ["amount", "total", "value", "price"], threshold: 500, effect: "approval" };
    if (f.kind === "send") return { ...base, title: `${f.tool} more than 20 times an hour`, rate: { max: 20, per: "hour" }, effect: "approval" };
    if (f.kind === "data") return { ...base, title: `${f.tool} waits for a human`, effect: "approval" };
    if (f.kind === "secret") return { ...base, title: `${f.tool} waits for a human`, effect: "approval" };
    if (f.kind === "net") return { ...base, title: `${f.tool} never reaches an internal address`, when: [{ field: "url", pattern: INTERNAL_ADDRESS }], effect: "block" };
    return { ...base, title: `${f.tool} waits for a human`, effect: "approval" };
  });
}

export function report(r: ScanResult, fmt: { bold: (s: string) => string; dim: (s: string) => string; col: (c: number, s: string) => string }) {
  const { bold, dim, col } = fmt, out: string[] = [];
  const pad = (s: string, n: number) => (s + " ".repeat(n)).slice(0, Math.max(n, s.length));
  out.push("", bold("Leashgate scan") + dim(`  ${r.root}  ·  ${r.files} files read, nothing sent`), "");
  out.push(`  ${pad("AI agents", 14)}${r.aiFiles.length ? `${r.aiFiles.length} file${r.aiFiles.length > 1 ? "s" : ""} call an AI SDK${r.libs.length ? dim(" (" + r.libs.join(", ") + ")") : ""}` : dim("no AI SDK found")}`);
  if (r.direct.length) out.push(`  ${pad("AI calls", 14)}${r.direct.length} file${r.direct.length > 1 ? "s" : ""} call a model provider directly${dim(" (" + r.providers.join(", ") + "): a daily budget and a loop stop protect their spend")}`);
  out.push(`  ${pad("Risky tools", 14)}${r.tools.length ? col(r.tools.length ? 33 : 32, String(r.tools.length)) + dim(" an agent can call that move money, delete, send, run commands, read secrets or fetch URLs") : dim("none found")}`);
  const KC: Record<string, number> = { money: 33, destroy: 31, send: 35, exec: 31, data: 36, secret: 31, net: 36 };
  for (const f of r.tools.slice(0, 25)) out.push(`    ${col(KC[f.kind] || 37, pad(f.kind, 8))} ${pad(f.tool, 28)} ${dim(f.file + ":" + f.line)}`);
  if (r.tools.length > 25) out.push(dim(`    and ${r.tools.length - 25} more (use --json for the full list)`));
  if (r.secrets.length) {
    out.push(`  ${pad("Keys in code", 14)}${col(31, String(r.secrets.length))}${dim(" an agent that reads this repo can send them anywhere")}`);
    for (const s of r.secrets.slice(0, 8)) out.push(`    ${dim(s.file + ":" + s.line)}  ${s.hint}`);
  }
  if (r.promptRules.length) {
    const n = r.promptRules.reduce((a, b) => a + b.lines, 0);
    out.push(`  ${pad("Prompt rules", 14)}${n} line${n > 1 ? "s" : ""} in ${r.promptRules.map((p) => p.file).join(", ")}${dim(": the model reads them, nothing enforces them")}`);
  }
  out.push(`  ${pad("Guarded", 14)}${r.guarded ? col(32, `${r.guarded} file${r.guarded > 1 ? "s" : ""} already check actions with Leashgate`) : dim("no action goes through Leashgate yet")}`);
  out.push("");
  if (r.tools.length) {
    out.push(bold("Next"));
    out.push(`  npx leashgate scan --propose   ${dim(`send ${Math.min(40, r.tools.length)} rule drafts to your console; nothing applies until you approve`)}`);
  }
  out.push(`  npx leashgate guard            ${dim("protect the coding agent working on this repo")}`);
  out.push(dim("  README badge, once your rules are live: console → Trust page → Add the badge"), "");
  return out.join("\n");
}
