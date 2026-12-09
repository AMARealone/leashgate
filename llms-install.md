# Installing the Leashgate MCP server

Leashgate is a remote MCP server. Nothing has to be cloned, built or installed.

- Server address: `https://gw.leashgate.com/mcp`
- Transport: Streamable HTTP
- Sign-in: OAuth. The first time a tool is called, the user signs in to Leashgate in the browser and clicks Allow. No API key needs to be copied.

## Cline

Add this to `cline_mcp_settings.json`:

```json
{
  "mcpServers": {
    "leashgate": {
      "type": "streamableHttp",
      "url": "https://gw.leashgate.com/mcp"
    }
  }
}
```

If the client cannot complete the OAuth sign-in, ask the user to create a workspace API key in the Leashgate console (https://leashgate.com/console/, page Connect), then use the address `https://gw.leashgate.com/mcp/k/<API_KEY>` instead. Never write the key into a file that is committed to git.

## Check that it works

Call the `workspace_status` tool. It returns the workspace name, the agents connected and the last actions.

## What to do next

- To put an agent behind Leashgate, call `connect_guide`, change only the base URL of the AI client it gives, then call `workspace_status` to confirm the first call arrived.
- To protect a codebase: scan it for agents and risky actions, register the agents with `import_agents`, read `list_rules`, then call `propose_rules` with one rule per risk and the destinations the agents legitimately send to. Proposed rules apply only after the user approves them on the Policies page of the console.
- Before any risky action, call `check_action`. When it answers `block` or `approval_required`, do not look for another way to do the same thing.
