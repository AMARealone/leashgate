import type { IAuthenticateGeneric, ICredentialTestRequest, ICredentialType, INodeProperties, Icon } from "n8n-workflow";

export class LeashgateApi implements ICredentialType {
  name = "leashgateApi";
  displayName = "Leashgate API";
  icon: Icon = { light: "file:leashgate.svg", dark: "file:leashgate.dark.svg" };
  documentationUrl = "https://leashgate.com/docs/";
  properties: INodeProperties[] = [
    { displayName: "API Key", name: "apiKey", type: "string", typeOptions: { password: true }, default: "", required: true, description: "Your Leashgate key (Settings → API keys in the Leashgate console)" },
    { displayName: "Base URL", name: "baseUrl", type: "string", default: "https://gw.leashgate.com/v1", description: "Leave as is unless you run your own gateway" },
  ];
  authenticate: IAuthenticateGeneric = { type: "generic", properties: { headers: { Authorization: "=Bearer {{$credentials.apiKey}}" } } };
  test: ICredentialTestRequest = {
    request: { baseURL: "={{$credentials.baseUrl}}", url: "/actions/check", method: "POST", body: { agent: "n8n-credential-test", action: "leashgate.credential_test", params: {} } },
  };
}
