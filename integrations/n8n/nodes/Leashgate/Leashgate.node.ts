import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeType, INodeTypeDescription } from "n8n-workflow";
import { NodeApiError, NodeConnectionTypes } from "n8n-workflow";

/**
 * Put this node in front of a risky step. Leashgate checks the action and its parameters against
 * your rules and routes the item to one of three outputs: Allowed, Needs Approval, Blocked.
 * Only the Allowed output should lead to the step itself.
 */
export class Leashgate implements INodeType {
  description: INodeTypeDescription = {
    displayName: "Leashgate",
    name: "leashgate",
    icon: { light: "file:leashgate.svg", dark: "file:leashgate.dark.svg" },
    group: ["transform"],
    version: 1,
    subtitle: '={{"Check " + $parameter["action"]}}',
    description: "Check a risky step against your rules before it runs: allowed, held for human approval, or blocked",
    defaults: { name: "Leashgate" },
    usableAsTool: true,
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main, NodeConnectionTypes.Main, NodeConnectionTypes.Main],
    outputNames: ["Allowed", "Needs Approval", "Blocked"],
    credentials: [{ name: "leashgateApi", required: true }],
    properties: [
      { displayName: "Connect only the Allowed output to the step you want to protect. Held actions appear in the Leashgate console and on your phone.", name: "notice", type: "notice", default: "" },
      {
        displayName: "Operation", name: "operation", type: "options", noDataExpression: true, default: "checkAction",
        options: [{ name: "Check Action", value: "checkAction", action: "Check an action against your rules", description: "Ask Leashgate whether the next step may run" }],
      },
      { displayName: "Agent", name: "agent", type: "string", default: "n8n-workflow", required: true, description: "The name this workflow appears under in the Leashgate console. Rules can target it." },
      { displayName: "Action", name: "action", type: "string", default: "", required: true, placeholder: "e.g. issue_refund", description: "What the next step does. Rules match on this name." },
      { displayName: "Parameters (JSON)", name: "params", type: "json", required: true, default: "={{ JSON.stringify($json) }}", description: "The arguments Leashgate checks, such as amount, recipient or environment. Defaults to the incoming item." },
      {
        displayName: "Options", name: "options", type: "collection", placeholder: "Add Option", default: {},
        options: [
          { displayName: "If Leashgate Is Unreachable", name: "unreachable", type: "options", default: "block",
            options: [{ name: "Send to Blocked", value: "block" }, { name: "Send to Allowed", value: "allow" }],
            description: "Where the item goes if the decision cannot be fetched" },
        ],
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const out: INodeExecutionData[][] = [[], [], []];
    const creds = await this.getCredentials("leashgateApi");
    const base = String(creds.baseUrl || "https://gw.leashgate.com/v1").replace(/\/+$/, "");
    for (let i = 0; i < items.length; i++) {
      const agent = this.getNodeParameter("agent", i) as string;
      const action = this.getNodeParameter("action", i) as string;
      const raw = this.getNodeParameter("params", i, "{}") as string | IDataObject;
      const unreachable = (this.getNodeParameter("options", i, {}) as IDataObject).unreachable || "block";
      let params: IDataObject;
      try { params = typeof raw === "string" ? (raw.trim() ? JSON.parse(raw) : {}) : raw; } catch { params = { value: raw }; }
      let d: IDataObject;
      try {
        d = await this.helpers.httpRequestWithAuthentication.call(this, "leashgateApi", {
          method: "POST", url: base + "/actions/check", json: true,
          headers: { "x-leash-agent": agent, "User-Agent": "n8n-nodes-leashgate/0.1.2" },
          body: { agent, action, params },
        }) as IDataObject;
      } catch (e) {
        if (this.continueOnFail() || unreachable === "allow") {
          d = { decision: unreachable === "allow" ? "allow" : "block", reason: "Leashgate could not be reached" };
        } else {
          throw new NodeApiError(this.getNode(), e as never, { message: "Leashgate could not be reached, so the step was not allowed" });
        }
      }
      const json = { ...items[i].json, leashgate: { decision: d.decision, rule: d.rule ?? null, reason: d.reason ?? null, approvalId: d.approval_id ?? null } };
      const idx = d.decision === "allow" ? 0 : d.decision === "approval_required" ? 1 : 2;
      out[idx].push({ json, pairedItem: { item: i } });
    }
    return out;
  }
}
