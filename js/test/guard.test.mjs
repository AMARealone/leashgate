// The guard must block when it breaks: run the real CLI in a throwaway home folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const run = (cmd, args, { home, base, input = "", shell = false }) => new Promise((res) => {
  const p = spawn(cmd, args, { shell, env: { ...process.env, HOME: home, USERPROFILE: home, LEASHGATE_API_KEY: "lg_test", LEASHGATE_BASE_URL: base } });
  let out = "", err = "";
  p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
  p.on("close", (code) => res({ code, out, err }));
  p.stdin.end(input);
});
async function server(reply) {
  const s = createServer((req, res) => { res.setHeader("content-type", "application/json"); res.end(reply); });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${s.address().port}`, close: () => s.close() };
}
const call = (command) => JSON.stringify({ tool_name: "Bash", tool_input: { command } });
const home = () => mkdtempSync(join(tmpdir(), "lg-"));

test("unreadable tool call: blocked", async () => {
  for (const input of ["not json", "", "null"]) {
    const r = await run("node", [CLI, "hook", "claude"], { home: home(), base: "http://127.0.0.1:1", input });
    assert.equal(r.code, 2, input); assert.match(r.err, /NOT run/);
  }
});
test("allow, block and unknown decision", async () => {
  for (const [reply, code, out] of [['{"decision":"allow"}', 0, /^$/], ['{"decision":"block","rule":"G-01"}', 0, /"deny"/], ['{"decision":"??"}', 2, /^$/]]) {
    const s = await server(reply);
    const r = await run("node", [CLI, "hook", "claude"], { home: home(), base: s.base, input: call("ls") });
    s.close(); assert.equal(r.code, code, reply); assert.match(r.out, out, reply);
  }
});
test("Leashgate unreachable: unchanged (catastrophic refused, the rest passes)", async () => {
  const base = "http://127.0.0.1:1";
  assert.match((await run("node", [CLI, "hook", "claude"], { home: home(), base, input: call("rm -rf ~") })).out, /"deny"/);
  assert.equal((await run("node", [CLI, "hook", "claude"], { home: home(), base, input: call("ls") })).out, "");
});
test("install: fail-closed settings, reinstall does not duplicate, broken hook file blocks", async () => {
  const h = home(), s = await server('{"decision":"allow","rules":[]}');
  mkdirSync(join(h, ".claude")); mkdirSync(join(h, ".cursor"));
  writeFileSync(join(h, ".claude", "settings.json"), JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ type: "command", command: `node "${join(h, ".leashgate", "hook.mjs")}" claude`, timeout: 1800 }] }] } }));
  for (let i = 0; i < 2; i++) assert.equal((await run("node", [CLI, "guard"], { home: h, base: s.base })).code, 0);
  const pre = JSON.parse(readFileSync(join(h, ".claude", "settings.json"))).hooks.PreToolUse;
  assert.equal(pre.length, 1);
  assert.equal(pre[0].hooks[0].onFailure, "block");
  const cursor = JSON.parse(readFileSync(join(h, ".cursor", "hooks.json"))).hooks;
  for (const ev of ["beforeShellExecution", "beforeMCPExecution"]) { assert.equal(cursor[ev].length, 1); assert.equal(cursor[ev][0].failClosed, true); }
  if (process.platform !== "win32") {
    const command = pre[0].hooks[0].command;
    assert.equal((await run(command, [], { home: h, base: s.base, input: call("ls"), shell: true })).code, 0);
    writeFileSync(join(h, ".leashgate", "hook.mjs"), "this is not javascript {");
    assert.equal((await run(command, [], { home: h, base: s.base, input: call("ls"), shell: true })).code, 2);
    rmSync(join(h, ".leashgate", "hook.mjs"));
    assert.equal((await run(command, [], { home: h, base: s.base, input: call("ls"), shell: true })).code, 2);
  }
  s.close();
});
