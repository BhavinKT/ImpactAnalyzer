export type RiskScore = "Low" | "Medium" | "High";
export type ChangeType = "UI change" | "Logic change" | "API change";
export type Priority = "High" | "Medium" | "Low";
export type TestCaseCategory = "Functional" | "UI" | "Negative" | "Positive" | "E2E" | "Security";

export type ChangedFile = {
  fileName: string;
  filePath: string;
  changeType: ChangeType;
};

export type TestCaseSource = "PRD" | "AI Suggested";

export type TestCase = {
  id: string;
  scenario: string;
  priority: Priority;
  category: TestCaseCategory;
  source: TestCaseSource;
};

export type PrdTestResult = {
  requirementContext: ComparisonResult["requirementContext"];
  testCases: TestCase[];
  analysisSource: ComparisonResult["analysisSource"];
};

export type ImportedTestCase = TestCase & {
  coverageStatus?: "covered" | "not_covered" | "partially_covered";
  coverageNote?: string;
};

export type ComparisonResult = {
  repositoryId: string;
  baseBranch: string;
  featureBranch: string;
  requirementContext: {
    sourceType: "jira" | "confluence" | "manual";
    displayLabel: string;
    requirementText: string;
    warnings: string[];
  };
  coverageAssessment: {
    status: "aligned" | "possibly_incomplete" | "insufficient_evidence";
    summary: string;
    coveredAreas: string[];
    potentialGaps: string[];
  };
  filesChanged: number;
  dependentFiles: number;
  impactedModules: number;
  riskScore: RiskScore;
  riskReason: string;
  changedFiles: ChangedFile[];
  impactedScreens: string[];
  impactedApis: string[];
  impactedServices: string[];
  regressionScope: {
    mandatory: string[];
    optional: string[];
  };
  testCases: TestCase[];
  importedTestCoverage?: ImportedTestCase[];
  analysisSource: {
    engine: "ai" | "fallback";
    reason: string;
  };
};

export type RepositoryOption = {
  value: string;
  label: string;
  baseBranch: string;
  defaultBranch: string;
};

export type SelectOption = {
  value: string;
  label: string;
};

export type BranchOption = SelectOption & {
  createdAt: string | null;
  updatedAt: string | null;
  pullRequestNumber: number | null;
  source: string;
  authorName: string | null;
  authorLogin: string | null;
  compareRef: string;
};
