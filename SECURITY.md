# Security

Please report vulnerabilities privately to **security@leashgate.com**. Include steps to reproduce and the version you used. We reply within 3 business days.

These libraries only send the action name, the agent name and the parameters you pass to `https://gw.leashgate.com/v1/actions/check`, authenticated with your API key. They never read environment variables other than `LEASHGATE_API_KEY` and `LEASHGATE_BASE_URL`.
