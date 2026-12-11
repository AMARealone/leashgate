// Runs the compiled node with a stand-in for n8n's execution context and a fake Leashgate decision.
const assert = require("assert");
const { Leashgate } = require("../dist/nodes/Leashgate/Leashgate.node.js");
const D = { issue_refund: { decision: "approval_required", approval_id: "ap_9", reason: "Above $500" }, drop_db: { decision: "block", rule: "no-prod-deletes" } };
function ctx(action, opts = {}, fail = false) {
  const sent = [];
  return { sent, getInputData: () => [{ json: { amount: 900 } }], getCredentials: async () => ({ apiKey: "k", baseUrl: "https://gw.example/v1/" }),
    getNodeParameter: (n, i, d) => ({ agent: "wf", action, params: '{"amount":900}', options: opts })[n] ?? d,
    continueOnFail: () => false, getNode: () => ({ name: "Leashgate", type: "leashgate" }),
    helpers: { httpRequestWithAuthentication: async function (c, o) { sent.push([c, o]); if (fail) throw new Error("down"); return D[o.body.action] || { decision: "allow" }; } } };
}
(async () => {
  const n = new Leashgate();
  let c = ctx("send_email"); let r = await n.execute.call(c);
  assert.equal(r[0].length, 1); assert.equal(c.sent[0][1].url, "https://gw.example/v1/actions/check"); assert.deepEqual(c.sent[0][1].body, { agent: "wf", action: "send_email", params: { amount: 900 } });
  r = await n.execute.call(ctx("issue_refund")); assert.equal(r[1].length, 1); assert.equal(r[1][0].json.leashgate.approvalId, "ap_9"); assert.equal(r[1][0].json.amount, 900);
  r = await n.execute.call(ctx("drop_db")); assert.equal(r[2].length, 1); assert.equal(r[2][0].json.leashgate.rule, "no-prod-deletes");
  r = await n.execute.call(ctx("x", { unreachable: "allow" }, true)); assert.equal(r[0].length, 1);
  await assert.rejects(n.execute.call(ctx("x", {}, true)));
  console.log("n8n node: 5 checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
