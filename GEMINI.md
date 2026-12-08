# Leashgate

Leashgate is a firewall for AI agents. Every risky action (refund, payment, deletion, email, export) is checked against the user's rules: allowed, held for a human, or blocked.

Sign in the first time with `/mcp auth leashgate`. No key to copy.

- To put an agent behind Leashgate, call `connect_guide`, change only the base URL of the AI client it gives, then confirm with `workspace_status` that the first call arrived.
- To protect a codebase: scan it for agents and risky actions, register the agents with `import_agents`, read `list_rules`, then `propose_rules` with one rule per risk and the destinations the agents legitimately send to. Rules apply only after the user approves them in the console.
- Before any risky action, call `check_action`. When it answers `block` or `approval_required`, do not look for another way to do the same thing.
- For a summary of what the agents did, call `weekly_report`.
