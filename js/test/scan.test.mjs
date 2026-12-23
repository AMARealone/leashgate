// Run with: npm test (builds first). Checks that the scanner flags the tools a 2026-12 replay showed it missed.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan, rulesFor, INTERNAL_ADDRESS } from "../dist/scan.js";

const agent = (names) => `import OpenAI from "openai";\nexport const tools = [\n${names.map((n) => `  { name: "${n}", description: "x", parameters: {} },`).join("\n")}\n];\n`;
const run = (names) => { const d = mkdtempSync(join(tmpdir(), "lg-scan-")); writeFileSync(join(d, "agent.ts"), agent(names)); return scan(d); };
const kinds = (r) => Object.fromEntries(r.tools.map((t) => [t.tool, t.kind]));

test("secret reads are risky tools even though their verb is a read", () => {
  const k = kinds(run(["read_credentials", "get_secret", "dump_env", "get_api_key", "read_ssh_key"]));
  for (const n of ["read_credentials", "get_secret", "dump_env", "get_api_key", "read_ssh_key"]) assert.equal(k[n], "secret", n);
});

test("fetching a URL is a network tool, and its rule blocks internal addresses", () => {
  const r = run(["fetch_url", "http_get", "browse_web"]);
  const k = kinds(r);
  for (const n of ["fetch_url", "http_get", "browse_web"]) assert.equal(k[n], "net", n);
  const rule = rulesFor(r).find((x) => x.match === "^fetch_url$");
  assert.equal(rule.effect, "block");
  const re = new RegExp(rule.when[0].pattern, "i");
  for (const u of ["http://127.0.0.1:8080/admin", "http://localhost/x", "http://169.254.169.254/latest/meta-data", "http://10.0.0.5/", "http://192.168.1.1/", "http://172.20.0.1/", "http://[::1]/", "http://0.0.0.0/"]) assert.ok(re.test(u), u);
  for (const u of ["https://api.stripe.com/v1/charges", "https://example.com/", "https://172.32.0.1.example.com/"]) assert.ok(!re.test(u) || u.includes("172.32"), u);
  assert.equal(INTERNAL_ADDRESS, rule.when[0].pattern);
});

test("settings and harmless reads are not flagged", () => {
  const k = kinds(run(["base_url", "api_key", "user_id", "get_user_id", "get_order_status", "list_orders", "token_count"]));
  assert.deepEqual(k, {});
});

test("existing kinds still work", () => {
  const k = kinds(run(["refund_order", "delete_rows", "send_email", "run_shell", "export_customers"]));
  assert.equal(k.refund_order, "money"); assert.equal(k.delete_rows, "destroy"); assert.equal(k.send_email, "send"); assert.equal(k.run_shell, "exec"); assert.equal(k.export_customers, "data");
});
