// A cleanup job guarded by Leashgate. In the console, add a rule such as:
// "Never drop or truncate a table in production." Then run: node cleanup.mjs
import { Leashgate, ActionBlocked, ApprovalRequired } from "leashgate";

const lg = new Leashgate({ agent: "cleanup-job" });

const dropTable = lg.guard("drop_table", async ({ table, env }) => {
  // Your real database code goes here.
  return `dropped ${table} in ${env}`;
});

for (const args of [{ table: "tmp_import", env: "staging" }, { table: "customers", env: "production" }]) {
  try {
    console.log(await dropTable(args));
  } catch (e) {
    if (e instanceof ApprovalRequired) console.log(`${args.table}: waiting for a human (${e.approvalId})`);
    else if (e instanceof ActionBlocked) console.log(`${args.table}: blocked. ${e.message}`);
    else throw e;
  }
}
