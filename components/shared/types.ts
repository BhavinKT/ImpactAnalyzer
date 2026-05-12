import type { BranchOption } from "@/lib/dashboard-types";

export type ResolvedContext = {
  sourceType: "jira" | "confluence" | "manual";
  displayLabel: string;
  requirementText: string;
  warnings: string[];
};

export type ComparisonEntry = {
  id: string;
  repositoryId: string;
  baseBranch: string;
  featureBranch: string;
  featureBranchManualMode: boolean;
  selectedDeveloper: string;
  availableBranches: BranchOption[];
  isLoadingBranches: boolean;
  branchError: string | null;
};

export type RecentBranch = {
  org: string;
  repo: string;
  branch: string;
  timestamp: number;
};
