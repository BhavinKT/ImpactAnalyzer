export const toolUser = {
  name: "Bhavin Thakkar",
  role: "QA",
};

export const allowedOrganizations = ["coindcx-app", "coindcx-okto"] as const;
export type AllowedOrganization = (typeof allowedOrganizations)[number];

// Maintain the preferred QA comparison base branch per repository here.
// Keys follow the "org/repo" format.
export const baseBranchMapping: Record<string, string> = {
  "coindcx-app/coindcx_app-production": "develop",
  "coindcx-app/coindcx_backend": "develop",
  "coindcx-app/trading-engine": "main",
  "coindcx-okto/wallet-service": "release_master",
  "coindcx-okto/market-data-service": "develop",
  "coindcx-okto/QE-AutomationHub": "main",
};

export function isAllowedOrganization(value: string): value is AllowedOrganization {
  return allowedOrganizations.includes(value as AllowedOrganization);
}

export function getConfiguredBaseBranch(org: string, repo: string) {
  return baseBranchMapping[`${org}/${repo}`] ?? null;
}
