import "server-only";

import type {
  ChangeType,
  ChangedFile,
  ComparisonResult,
  ImportedTestCase,
  PrdTestResult,
  Priority,
  RiskScore,
  TestCase,
  TestCaseCategory,
} from "@/lib/dashboard-types";
import type { CompareFile } from "@/lib/github";
import {
  buildGuidedCoverageAssessment,
  buildGuidedImpactSummary,
  buildGuidedFallbackTestCases,
  buildQaPromptGuidance,
  isWeakQaScenario,
} from "@/lib/qa-testcase-guidance";
import { resolveRequirementContext } from "@/lib/requirement-context";

type AiAnalysisResponse = {
  coverageAssessment?: {
    status?: "aligned" | "possibly_incomplete" | "insufficient_evidence";
    summary?: string;
    coveredAreas?: string[];
    potentialGaps?: string[];
  };
  dependentFiles?: number;
  impactedModules?: number;
  riskReason?: string;
  impactedScreens?: string[];
  impactedApis?: string[];
  impactedServices?: string[];
  regressionScope?: {
    mandatory?: string[];
    optional?: string[];
  };
  testCases?: Array<{
    id?: string;
    scenario?: string;
    priority?: Priority;
    category?: TestCaseCategory;
    source?: string;
  }>;
  importedTestCoverage?: Array<{
    testCaseId?: string;
    status?: "covered" | "not_covered" | "partially_covered";
    note?: string;
  }>;
};

type PrdAiResponse = {
  testCases?: Array<{
    id?: string;
    scenario?: string;
    priority?: Priority;
    category?: TestCaseCategory;
    source?: string;
  }>;
};

type FallbackAnalysis = {
  coverageAssessment: {
    status: "aligned" | "possibly_incomplete" | "insufficient_evidence";
    summary: string;
    coveredAreas: string[];
    potentialGaps: string[];
  };
  dependentFiles: number;
  impactedModules: number;
  riskReason: string;
  impactedScreens: string[];
  impactedApis: string[];
  impactedServices: string[];
  regressionScope: {
    mandatory: string[];
    optional: string[];
  };
  testCases: TestCase[];
};

type RequirementContextResult = {
  sourceType: "jira" | "confluence" | "manual";
  displayLabel: string;
  requirementText: string;
  warnings: string[];
};

function hasMeaningfulRequirementContext(requirementContext: RequirementContextResult) {
  const normalized = requirementContext.requirementText.trim().toLowerCase();

  if (!normalized || normalized.length < 12) {
    return false;
  }

  if (/^(don'?t have much context|no context|n\/a|na|none|just check diff)$/i.test(normalized)) {
    return false;
  }

  return true;
}

function buildZeroDiffResult(input: {
  repository: string;
  baseBranch: string;
  featureBranch: string;
  requirementContext: RequirementContextResult;
}): ComparisonResult {
  const hasMeaningfulContext = hasMeaningfulRequirementContext(input.requirementContext);

  return {
    repositoryId: input.repository,
    baseBranch: input.baseBranch,
    featureBranch: input.featureBranch,
    requirementContext: input.requirementContext,
    coverageAssessment: {
      status: hasMeaningfulContext ? "possibly_incomplete" : "insufficient_evidence",
      summary: hasMeaningfulContext
        ? "Requirement context suggests expected code changes, but no supporting changes were found in the selected branch. This is likely a missing fix that QA should raise."
        : "No requirement coverage assessment was generated because there are no code changes between the selected branches.",
      coveredAreas: [],
      potentialGaps: hasMeaningfulContext
        ? [
            `No code changes were found for the stated requirement: "${input.requirementContext.requirementText}". Raise this as a likely missing fix or incorrect branch selection.`,
          ]
        : [],
    },
    filesChanged: 0,
    dependentFiles: 0,
    impactedModules: 0,
    riskScore: "Low",
    riskReason:
      hasMeaningfulContext
        ? "No changed files were detected between the selected base and feature branch, even though requirement context was provided. This likely indicates the fix is missing or the wrong branch was selected."
        : "No changed files were detected between the selected base and feature branch, so branch-specific impact analysis was skipped.",
    changedFiles: [],
    impactedScreens: [],
    impactedApis: [],
    impactedServices: [],
    regressionScope: {
      mandatory: [],
      optional: [],
    },
    testCases: [],
    analysisSource: {
      engine: "fallback",
      reason: "No code changes detected between branches. AI analysis was skipped.",
    },
  };
}

function inferChangeType(filePath: string): ChangeType {
  const normalizedPath = filePath.toLowerCase();

  if (
    normalizedPath.includes("/api") ||
    normalizedPath.includes("service") ||
    normalizedPath.includes("client") ||
    normalizedPath.includes("repository") ||
    normalizedPath.includes("remote")
  ) {
    return "API change";
  }

  if (
    normalizedPath.endsWith(".tsx") ||
    normalizedPath.endsWith(".jsx") ||
    normalizedPath.endsWith(".dart") ||
    normalizedPath.includes("screen") ||
    normalizedPath.includes("component") ||
    normalizedPath.includes("widget")
  ) {
    return "UI change";
  }

  return "Logic change";
}

function calculateRiskScore(filesChanged: number): RiskScore {
  if (filesChanged <= 2) {
    return "Low";
  }

  if (filesChanged <= 5) {
    return "Medium";
  }

  return "High";
}

function buildDefaultRiskReason(filesChanged: number, riskScore: RiskScore) {
  if (riskScore === "High") {
    return `High risk because ${filesChanged} files changed across the selected branch comparison, which increases regression surface area.`;
  }

  if (riskScore === "Medium") {
    return `Medium risk because ${filesChanged} files changed and the update likely touches multiple connected flows.`;
  }

  return `Low risk because only ${filesChanged} files changed in the selected comparison.`;
}

function sanitizeArray(items: string[] | undefined, fallback: string[]) {
  const cleaned = (items ?? [])
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return cleaned.length > 0 ? cleaned : fallback;
}

const FALLBACK_CATEGORY_ROTATION: TestCaseCategory[] = ["Functional", "Functional", "Negative", "E2E", "Security", "UI", "Positive"];

function assignFallbackCategories(testCases: TestCase[]): TestCase[] {
  return testCases.map((tc, i) => ({
    ...tc,
    category: tc.category || FALLBACK_CATEGORY_ROTATION[i % FALLBACK_CATEGORY_ROTATION.length],
  }));
}

function buildFallbackTestCases(
  org: string,
  repo: string,
  changedFiles: ChangedFile[],
  requirementText: string,
): TestCase[] {
  const guidedCases = buildGuidedFallbackTestCases(
    org,
    repo,
    changedFiles,
    requirementText,
    5,
  ) as TestCase[];

  if (guidedCases.length > 0) {
    return guidedCases;
  }

  return [];
}

function mergeTestCases(primary: TestCase[], fallback: TestCase[], limit = 5) {
  const merged: TestCase[] = [];
  const seen = new Set<string>();

  for (const testCase of [...primary, ...fallback]) {
    const normalizedScenario = testCase.scenario.trim().toLowerCase();

    if (!normalizedScenario || seen.has(normalizedScenario)) {
      continue;
    }

    seen.add(normalizedScenario);
    merged.push(testCase);

    if (merged.length >= limit) {
      break;
    }
  }

  return merged;
}

function buildFallbackAnalysis(
  org: string,
  repo: string,
  requirementText: string,
  files: ChangedFile[],
  filesChanged: number,
  riskScore: RiskScore,
): FallbackAnalysis {
  const impactedModules = new Set(
    files.map((file) => file.filePath.split("/").filter(Boolean)[0]).filter(Boolean),
  );
  const guidedImpactSummary = buildGuidedImpactSummary(org, repo, files);
  const rawCoverageAssessment = buildGuidedCoverageAssessment(
    org,
    repo,
    requirementText,
    files,
  );
  const coverageAssessment: FallbackAnalysis["coverageAssessment"] = {
    status: rawCoverageAssessment.status as FallbackAnalysis["coverageAssessment"]["status"],
    summary: rawCoverageAssessment.summary,
    coveredAreas: rawCoverageAssessment.coveredAreas as string[],
    potentialGaps: rawCoverageAssessment.potentialGaps as string[],
  };

  return {
    coverageAssessment,
    dependentFiles: Math.max(filesChanged, Math.ceil(filesChanged * 1.5)),
    impactedModules: impactedModules.size,
    riskReason: buildDefaultRiskReason(filesChanged, riskScore),
    impactedScreens: guidedImpactSummary.impactedScreens,
    impactedApis: guidedImpactSummary.impactedApis,
    impactedServices: guidedImpactSummary.impactedServices,
    regressionScope: {
      mandatory: files.slice(0, 4).map((file) => `Regression check for ${file.fileName}`),
      optional: ["Smoke-test surrounding flows impacted by the changed modules."],
    },
    testCases: buildFallbackTestCases(org, repo, files, requirementText),
  };
}

function isContentFilterError(status: number, body: string): boolean {
  if (status !== 400) return false;
  const lower = body.toLowerCase();
  return lower.includes("content_management_policy") ||
    lower.includes("content management policy") ||
    lower.includes("content_filter") ||
    lower.includes("content filter") ||
    lower.includes("response was filtered");
}

function buildAiRequestBody(
  org: string,
  repo: string,
  baseBranch: string,
  featureBranch: string,
  requirementContext: { displayLabel: string; requirementText: string },
  summarizedFiles: Array<{ filePath: string; status: string; additions: number; deletions: number; patch?: string }>,
  options: { includeGuidance: boolean; maxRequirementLength: number; stripPatches?: boolean; stripFileDetails?: boolean; importedTestCases?: ImportedTestCase[] },
) {
  const rawRequirementSummary = requirementContext.requirementText.slice(0, options.maxRequirementLength);
  const requirementSummary = options.stripFileDetails
    ? rawRequirementSummary.replace(/[^\w\s.,;:!?()\-/'"@#$%&+=[\]{}]/g, " ").replace(/\s{2,}/g, " ")
    : rawRequirementSummary;
  const isBugTicket = requirementSummary.includes("=== BUG REPORT ===") || /\(Bug\)/i.test(requirementContext.displayLabel);

  const systemLines = options.stripFileDetails
    ? [
        "You are a QA test-case writer. Generate test cases for a software code change.",
        "The user message contains a list of changed file paths and their statuses. Based on the file names and change types, infer what the change is about and generate relevant QA test cases.",
        requirementSummary ? `Context: ${requirementSummary}` : "",
      ].filter(Boolean)
    : isBugTicket
      ? [
          "You are an expert QA engineer specializing in bug analysis and regression testing.",
          "A BUG/DEFECT has been reported. Your job is to:",
          "  1) Understand the BUG PATTERN: What is broken? What is the expected vs actual behavior? Which product area is affected?",
          "  2) Identify which code changes in the diff are the FIX for this bug.",
          "  3) Generate test cases that VERIFY THE FIX works correctly.",
          "  4) Generate REGRESSION test cases for related scenarios that could break due to the fix.",
          "  5) Generate NEGATIVE test cases that probe edge cases around the bug (boundary values, race conditions, related flows).",
          "",
          "=== BUG REPORT (from Jira) ===",
          requirementSummary,
          "=== END BUG REPORT ===",
        ]
      : [
          "You are an expert QA test-case writer. Your PRIMARY job is to generate test cases that validate whether the code changes correctly implement the REQUIREMENT described below.",
          "",
          "=== REQUIREMENT (from Jira/Confluence/manual) ===",
          requirementSummary,
          "=== END REQUIREMENT ===",
        ];

  const hasImportedCases = options.importedTestCases && options.importedTestCases.length > 0;

  if (hasImportedCases) {
    systemLines.push(
      "",
      "=== QA TEST CASES TO VERIFY ===",
      "The QA team has pre-written the following test cases based on the PRD/Jira requirements above.",
      "You MUST do THREE things with these test cases:",
      "  A) For EACH test case below, check if the CODE DIFF implements the functionality it describes. Mark as covered/not_covered/partially_covered.",
      "  B) Cross-reference the REQUIREMENT above with these test cases. If the requirement describes features or acceptance criteria that NONE of the QA test cases cover, generate NEW test cases for those missing requirement areas.",
      "  C) Cross-reference the CODE DIFF with these test cases. If the code changes touch areas that NONE of the QA test cases cover, generate NEW test cases for those uncovered code changes.",
      "",
      ...options.importedTestCases!.map((tc) => `- [${tc.id}] (${tc.category}, ${tc.priority}) ${tc.scenario}`),
      "=== END QA TEST CASES ===",
    );
  }

  const hasPatchContent = !options.stripPatches && summarizedFiles.some((f) => f.patch);
  if (hasPatchContent) {
    systemLines.push(
      "",
      "=== CODE DIFF (actual changes made by the developer) ===",
      "The changedFiles in the user message include a 'patch' field with the actual code diff for each file.",
      "READ THE PATCH CAREFULLY. It shows exactly what lines were added (+) and removed (-).",
      "Use this to understand WHAT the developer changed, WHAT logic was added/removed/modified, and generate SPECIFIC test cases for those changes.",
      "Do NOT write generic test cases. Every test case must map to something visible in the code diff or the requirement.",
      "=== END CODE DIFF INSTRUCTIONS ===",
    );
  }

  const baseRules = [
    "1. Every test case MUST directly validate something described in the REQUIREMENT/BUG above or something clearly impacted by the code changes. Do NOT invent test cases about features not mentioned.",
    "2. Write executable QA scenarios that a tester can run in the product. Each scenario must describe: what to do, where to do it, and what the expected result is.",
    "3. Do NOT mention source file names, classes, or code symbols. Use product/feature terms only.",
    `4. Each test case MUST include a "category" field with one of: Functional, UI, Negative, Positive, E2E, Security.`,
    `5. Each test case MUST include a "source" field: "PRD" if it directly tests a requirement/acceptance criterion from the PRD/Jira, or "AI Suggested" if it is an inferred edge case, security check, or regression scenario.`,
    "6. Return strictly valid JSON only.",
  ];

  const bugRules = isBugTicket
    ? [
        "7. MUST include test cases that reproduce the original bug and verify the fix resolves it.",
        "8. MUST include regression test cases for adjacent features/flows that could be affected by the fix.",
        "9. In coverageAssessment, explain whether the code fix fully addresses the reported bug. In potentialGaps, list any aspect of the bug that the code does NOT fix.",
        "10. In riskReason, explain how the fix could introduce side effects and what areas need regression testing.",
      ]
    : [
        "7. Cover positive flows, negative/edge cases, and regression checks for the requirement.",
      ];

  const importedRules = hasImportedCases
    ? [
        `${baseRules.length + bugRules.length + 1}. In coverageAssessment.potentialGaps, list any requirement/bug aspect NOT covered by the QA test cases AND NOT implemented in the code.`,
        `${baseRules.length + bugRules.length + 2}. In the new testCases array, include test cases for areas missing from the QA-provided list.`,
      ]
    : [];

  if (options.stripFileDetails) {
    systemLines.push("", "Rules:", "1. Generate QA test cases based on the changed files. 2. Return strictly valid JSON. 3. Each test case needs id, scenario, priority (High/Medium/Low), category (Functional/UI/Negative/Positive/E2E/Security), source (PRD or AI Suggested).");
  } else {
    systemLines.push("", "Rules:", ...baseRules, ...bugRules, ...importedRules);
  }

  const systemPrompt = systemLines.join("\n");

  const expectedTestCaseShape: Record<string, unknown> = {
    id: "string",
    scenario: "string (must reference the requirement, not source files)",
    priority: "High | Medium | Low",
    category: "Functional | UI | Negative | Positive | E2E | Security",
    source: "PRD | AI Suggested",
  };

  const expectedShape: Record<string, unknown> = {
    coverageAssessment: { status: "aligned | possibly_incomplete | insufficient_evidence", summary: "string", coveredAreas: ["string"], potentialGaps: ["string"] },
    dependentFiles: "number",
    impactedModules: "number",
    riskReason: "string",
    impactedScreens: ["string"],
    impactedApis: ["string"],
    impactedServices: ["string"],
    regressionScope: { mandatory: ["string"], optional: ["string"] },
    testCases: [expectedTestCaseShape],
  };

  if (hasImportedCases) {
    expectedShape.importedTestCoverage = [{ testCaseId: "string", status: "covered | not_covered | partially_covered", note: "string" }];
  }

  const userPayload: Record<string, unknown> = {
    task: options.stripFileDetails
      ? "Based on the changed file paths listed below, infer what features are affected and generate QA test cases. Return valid JSON."
      : isBugTicket
        ? hasImportedCases
          ? "This is a BUG FIX analysis. (1) Understand the bug pattern from the report. (2) Verify which QA test cases are covered by the fix. (3) Generate test cases that verify the fix, regression scenarios, and edge cases around the bug. (4) Identify if the fix is complete or if aspects of the bug remain unaddressed."
          : "This is a BUG FIX analysis. Understand the bug pattern from the report. Identify which code changes fix the bug. Generate test cases that: (a) verify the fix works, (b) test regression in related areas, (c) probe edge cases around the bug. Assess whether the fix fully resolves the issue."
        : hasImportedCases
          ? "Perform a THREE-WAY analysis: (1) For each QA-provided test case, verify if the code diff implements it. (2) Compare the PRD/Jira requirement against the QA test cases and generate NEW test cases for any requirement areas the QA team missed. (3) Compare the code diff against the QA test cases and generate NEW test cases for any code changes not covered by QA. Focus on the requirement, not generic code quality."
          : "Generate QA test cases that validate whether the code diff below correctly implements the requirement described in the system prompt. Focus on the requirement, not on generic code quality.",
    organization: org,
    repository: repo,
    baseBranch,
    featureBranch,
    requirementSource: requirementContext.displayLabel,
    changedFiles: options.stripFileDetails
      ? summarizedFiles.map((f) => ({ filePath: f.filePath.replace(/[^\w/.\\-]/g, "_"), status: f.status }))
      : options.stripPatches
        ? summarizedFiles.map(({ patch: _p, ...rest }) => rest)
        : summarizedFiles,
    testcaseRequirements: options.stripFileDetails
      ? ["Generate test cases with id, scenario, priority, category. Return valid JSON."]
      : [
          "Each test case MUST trace back to a specific part of the requirement or bug report.",
          "Describe the exact screen/page, user action, and expected outcome.",
          "Include edge cases (error states, empty data, boundary values).",
          "Include regression checks: does the feature still work after refresh, navigation away and back, session change?",
          `Assign each test case a category from: Functional, UI, Negative, Positive, E2E, Security.`,
          ...(isBugTicket
            ? [
                "CRITICAL: Include a test case that reproduces the EXACT bug scenario described in the report, then verifies the fix resolves it.",
                "Include test cases for SIMILAR patterns — if the bug is about X failing under condition Y, test X under conditions Y1, Y2, Y3.",
                "Include regression tests for flows adjacent to the bug area that could break due to the fix.",
              ]
            : [
                "If the requirement mentions specific UI elements, validations, or flows, write test cases for each one.",
                "Assess whether the code diff fully covers the requirement. Call out any requirement that has no matching code change.",
              ]),
          ...(hasImportedCases
            ? [
                "IMPORTANT: Read the requirement/bug report CAREFULLY. Generate new test cases for areas the QA team's uploaded test cases do NOT cover.",
                "The new test cases you generate should COMPLEMENT the QA team's list — do not duplicate what they already have.",
              ]
            : []),
        ],
    expectedShape,
  };

  if (options.includeGuidance) {
    userPayload.repositoryQaGuidance = buildQaPromptGuidance(org, repo);
  }

  return {
    model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
    temperature: 0.3,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: JSON.stringify(userPayload) },
    ],
  };
}

function buildBranchCategoryRequestBody(
  requirementContext: { displayLabel: string; requirementText: string },
  summarizedFiles: Array<{ filePath: string; status: string; additions: number; deletions: number; patch?: string }>,
  category: TestCaseCategory,
  options: { maxRequirementLength: number; stripPatches?: boolean; stripFileDetails?: boolean },
) {
  const requirementSummary = requirementContext.requirementText.slice(0, options.maxRequirementLength);
  const hasPatch = !options.stripPatches && summarizedFiles.some((f) => f.patch);

  const systemPrompt = [
    `You are an expert QA test-case writer specializing in ${category.toUpperCase()} testing for code changes.`,
    `Generate ONLY ${category.toUpperCase()} test cases for the code changes described below.`,
    "",
    `=== CATEGORY: ${category.toUpperCase()} ===`,
    CATEGORY_DESCRIPTIONS[category],
    "",
    "=== REQUIREMENT ===",
    requirementSummary || "(No specific requirement provided — infer from the code changes below.)",
    "=== END REQUIREMENT ===",
    ...(hasPatch
      ? ["", "The changedFiles include a 'patch' field with actual code diffs. Use them to generate SPECIFIC test cases."]
      : []),
    "",
    "Rules:",
    `1. Generate 8-12 test cases, ALL with category "${category}".`,
    "2. Each test case must be SPECIFIC to the code changes and/or requirement — no generic scenarios.",
    "3. Write executable QA scenarios: precondition, action, expected result.",
    `4. Each test case MUST include a "source" field: "PRD" if it directly tests a requirement from the PRD/Jira, or "AI Suggested" if it is an inferred edge case, security check, or regression scenario.`,
    "5. Return strictly valid JSON.",
  ].join("\n");

  const changedFiles = options.stripFileDetails
    ? summarizedFiles.map((f) => ({ filePath: f.filePath, status: f.status }))
    : options.stripPatches
      ? summarizedFiles.map(({ patch: _p, ...rest }) => rest)
      : summarizedFiles;

  return {
    model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
    temperature: 0.3,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: JSON.stringify({
        task: `Generate ${category} test cases for these code changes.`,
        changedFiles,
        expectedShape: { testCases: [{ id: "string", scenario: "string", priority: "High | Medium | Low", category, source: "PRD | AI Suggested" }] },
      }) },
    ],
  };
}

const VALID_CATEGORIES = new Set<TestCaseCategory>(["Functional", "UI", "Negative", "Positive", "E2E", "Security"]);

function normalizeCategory(raw: string | undefined): TestCaseCategory {
  if (!raw) return "Functional";
  const trimmed = raw.trim();
  if (VALID_CATEGORIES.has(trimmed as TestCaseCategory)) return trimmed as TestCaseCategory;
  const lower = trimmed.toLowerCase();
  if (lower === "e2e" || lower === "end to end" || lower === "end-to-end") return "E2E";
  if (lower.includes("negative") || lower.includes("edge")) return "Negative";
  if (lower.includes("positive") || lower.includes("happy")) return "Positive";
  if (lower.includes("ui") || lower.includes("visual")) return "UI";
  if (lower.includes("security") || lower.includes("auth")) return "Security";
  return "Functional";
}

const CATEGORY_DESCRIPTIONS: Record<TestCaseCategory, string> = {
  Functional: "Core feature behavior: verify that every functional requirement works as specified. Cover CRUD operations, business rules, calculations, state transitions, data validation, workflows, and feature interactions.",
  UI: "Visual and interaction testing: verify layout, responsiveness, element visibility, form behavior, loading states, empty states, error message display, tooltips, modals, navigation, and accessibility.",
  Negative: "Error handling and edge cases: test with invalid inputs, empty fields, boundary values, special characters, SQL injection attempts, extremely long text, concurrent operations, network failures, timeouts, and unexpected user flows.",
  Positive: "Happy path confirmations: verify all standard user flows work correctly from start to finish. Cover typical usage patterns, default values, expected data formats, and successful operation confirmations.",
  E2E: "Multi-step end-to-end flows: test complete user journeys that span multiple screens/features. Cover onboarding flows, purchase flows, settings changes with side effects, cross-feature interactions, and data consistency across the application.",
  Security: "Authentication, authorization, and data protection: test role-based access, session management, token handling, password policies, data encryption, XSS prevention, CSRF protection, API security, and sensitive data masking.",
};

function buildPrdCategoryRequestBody(
  requirementContext: { displayLabel: string; requirementText: string },
  category: TestCaseCategory,
  options: { maxRequirementLength: number },
) {
  const requirementSummary = requirementContext.requirementText.slice(0, options.maxRequirementLength);

  const systemPrompt = [
    `You are an expert QA test-case writer specializing in ${category.toUpperCase()} testing.`,
    `Your ONLY job is to generate ${category.toUpperCase()} test cases. Do NOT generate test cases for other categories.`,
    "",
    `=== CATEGORY: ${category.toUpperCase()} ===`,
    CATEGORY_DESCRIPTIONS[category],
    "",
    "=== REQUIREMENT / PRD ===",
    requirementSummary,
    "=== END REQUIREMENT ===",
    "",
    "Rules:",
    `1. Generate 8-15 test cases, ALL in the "${category}" category. Be THOROUGH — cover every aspect of the requirement that falls under ${category} testing.`,
    "2. Every test case MUST directly validate something described in the REQUIREMENT above.",
    "3. Write executable QA scenarios a tester can run. Each must describe: the precondition, the exact action, and the expected result.",
    "4. Use product/feature terms only. No source code references.",
    `5. Each test case MUST have category set to "${category}".`,
    `6. Each test case MUST include a "source" field: "PRD" if it directly tests a requirement/acceptance criterion from the PRD/Jira, or "AI Suggested" if it is an inferred edge case, security check, or regression scenario.`,
    "7. Return strictly valid JSON only.",
    "8. Do NOT write vague or generic test cases. Every scenario must be SPECIFIC to the requirement.",
    "9. Include both common scenarios AND edge cases within this category.",
  ].join("\n");

  const userPayload = {
    task: `Generate ${category} test cases from the PRD/requirement. Be thorough — cover every ${category.toLowerCase()}-relevant aspect.`,
    requirementSource: requirementContext.displayLabel,
    category,
    expectedShape: {
      testCases: [{ id: `TC-${category.toUpperCase().slice(0, 4)}-001`, scenario: "string", priority: "High | Medium | Low", category, source: "PRD | AI Suggested" }],
    },
  };

  return {
    model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
    temperature: 0.3,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: JSON.stringify(userPayload) },
    ],
  };
}

async function callAiWithRetry<T>(buildBody: (opts: { includeGuidance: boolean; maxRequirementLength: number; stripPatches?: boolean; stripFileDetails?: boolean }) => Record<string, unknown>): Promise<T | null> {
  const apiKey = process.env.OPENAI_API_KEY ?? "";
  if (!apiKey) return null;

  const baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` };

  const fullBody = buildBody({ includeGuidance: true, maxRequirementLength: 2500 });

  let response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify(fullBody),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    if (isContentFilterError(response.status, errorBody)) {
      console.log("[AI Retry] Attempt 1 hit content filter — retrying with stripped patches...");
      const strippedBody = buildBody({ includeGuidance: false, maxRequirementLength: 1200, stripPatches: true });
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify(strippedBody),
      });
      if (!response.ok) {
        const retryBody = await response.text();
        if (isContentFilterError(response.status, retryBody)) {
          console.log("[AI Retry] Attempt 2 hit content filter — retrying with minimal prompt...");
          const minimalBody = buildBody({ includeGuidance: false, maxRequirementLength: 600, stripPatches: true, stripFileDetails: true });
          response = await fetch(`${baseUrl}/chat/completions`, {
            method: "POST",
            headers,
            body: JSON.stringify(minimalBody),
          });
          if (!response.ok) {
            const finalError = await response.text();
            console.log("[AI Retry] Attempt 3 also failed:", finalError.slice(0, 200));
            throw new Error(`OpenAI request failed (${response.status}): ${finalError}`);
          } else {
            console.log("[AI Retry] Attempt 3 (minimal) succeeded.");
          }
        } else {
          throw new Error(`OpenAI request failed (${response.status}): ${retryBody}`);
        }
      } else {
        console.log("[AI Retry] Attempt 2 (stripped patches) succeeded.");
      }
    } else {
      throw new Error(`OpenAI request failed (${response.status}): ${errorBody}`);
    }
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = payload.choices?.[0]?.message?.content;
  if (!content) return null;

  return JSON.parse(content) as T;
}

async function requestAiAnalysis(
  org: string,
  repo: string,
  baseBranch: string,
  featureBranch: string,
  requirementContext: {
    sourceType: "jira" | "confluence" | "manual";
    displayLabel: string;
    requirementText: string;
    warnings: string[];
  },
  files: CompareFile[],
  importedTestCases?: ImportedTestCase[],
) {
  const MAX_PATCH_PER_FILE = 1500;
  const MAX_TOTAL_PATCH = 8000;
  let totalPatchLength = 0;

  const summarizedFiles = files.slice(0, 25).map((file) => {
    let patch: string | undefined;
    if (file.patch && totalPatchLength < MAX_TOTAL_PATCH) {
      const remaining = MAX_TOTAL_PATCH - totalPatchLength;
      patch = file.patch.length <= MAX_PATCH_PER_FILE
        ? file.patch
        : `${file.patch.slice(0, MAX_PATCH_PER_FILE)}\n... (truncated)`;
      if (patch.length > remaining) {
        patch = `${patch.slice(0, remaining)}\n... (truncated)`;
      }
      totalPatchLength += patch.length;
    }
    return {
      filePath: file.filename,
      status: file.status,
      additions: file.additions,
      deletions: file.deletions,
      patch,
    };
  });

  const supplementCategories: TestCaseCategory[] = ["Negative", "UI", "E2E", "Security"];

  const [mainResult, ...supplementResults] = await Promise.all([
    callAiWithRetry<AiAnalysisResponse>((opts) =>
      buildAiRequestBody(org, repo, baseBranch, featureBranch, requirementContext, summarizedFiles, {
        ...opts,
        importedTestCases,
      }),
    ),
    ...supplementCategories.map((category) =>
      callAiWithRetry<PrdAiResponse>((opts) =>
        buildBranchCategoryRequestBody(requirementContext, summarizedFiles, category, {
          maxRequirementLength: opts.maxRequirementLength,
          stripPatches: opts.stripPatches,
          stripFileDetails: opts.stripFileDetails,
        }),
      ).catch(() => null),
    ),
  ]);

  if (mainResult) {
    const existingIds = new Set((mainResult.testCases ?? []).map((tc) => tc.scenario?.trim().toLowerCase()));
    for (let i = 0; i < supplementResults.length; i++) {
      const extra = supplementResults[i];
      if (extra?.testCases?.length) {
        console.log(`[Branch] +${extra.testCases.length} ${supplementCategories[i]} test cases from supplement call`);
        for (const tc of extra.testCases) {
          const key = tc.scenario?.trim().toLowerCase();
          if (key && !existingIds.has(key)) {
            mainResult.testCases = mainResult.testCases ?? [];
            mainResult.testCases.push(tc);
            existingIds.add(key);
          }
        }
      }
    }
  }

  return mainResult;
}

async function requestPrdTestCaseGeneration(
  requirementContext: { displayLabel: string; requirementText: string },
): Promise<PrdAiResponse | null> {
  const categories: TestCaseCategory[] = ["Functional", "UI", "Negative", "Positive", "E2E", "Security"];

  console.log(`[PRD Gen] Starting parallel generation for ${categories.length} categories...`);
  const results = await Promise.allSettled(
    categories.map((category) =>
      callAiWithRetry<PrdAiResponse>((opts) =>
        buildPrdCategoryRequestBody(requirementContext, category, { maxRequirementLength: opts.maxRequirementLength }),
      ),
    ),
  );

  const allTestCases: NonNullable<PrdAiResponse["testCases"]> = [];
  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const cat = categories[i];
    if (result.status === "fulfilled" && result.value?.testCases?.length) {
      console.log(`[PRD Gen] ${cat}: ${result.value.testCases.length} test cases`);
      allTestCases.push(...result.value.testCases);
    } else {
      console.log(`[PRD Gen] ${cat}: ${result.status === "rejected" ? `failed — ${result.reason}` : "empty response"}`);
    }
  }

  console.log(`[PRD Gen] Total: ${allTestCases.length} test cases across all categories`);
  return allTestCases.length > 0 ? { testCases: allTestCases } : null;
}

export async function buildPrdTestResult(input: {
  requirementContextInput: string;
}): Promise<PrdTestResult> {
  const rawRequirementContext = await resolveRequirementContext(input.requirementContextInput);
  const requirementContext: RequirementContextResult = {
    sourceType: rawRequirementContext.sourceType as RequirementContextResult["sourceType"],
    displayLabel: rawRequirementContext.displayLabel,
    requirementText: rawRequirementContext.requirementText as string,
    warnings: rawRequirementContext.warnings as string[],
  };

  let analysisSource: PrdTestResult["analysisSource"] = {
    engine: "fallback",
    reason: "AI analysis was not attempted.",
  };

  let testCases: TestCase[] = [];

  try {
    const aiResult = await requestPrdTestCaseGeneration(requirementContext);
    if (aiResult?.testCases && aiResult.testCases.length > 0) {
      const seen = new Set<string>();
      testCases = aiResult.testCases.reduce<TestCase[]>((acc, tc) => {
        const scenario = tc.scenario?.trim() ?? "";
        if (!scenario || isWeakQaScenario(scenario)) return acc;
        const dedupKey = scenario.toLowerCase();
        if (seen.has(dedupKey)) return acc;
        seen.add(dedupKey);
        const cat = normalizeCategory(tc.category);
        const src = tc.source === "PRD" ? "PRD" as const : "AI Suggested" as const;
        acc.push({
          id: `TC-${cat.toUpperCase().slice(0, 4)}-${String(acc.filter((t) => t.category === cat).length + 1).padStart(3, "0")}`,
          scenario,
          priority: tc.priority ?? "Medium",
          category: cat,
          source: src,
        });
        return acc;
      }, []);
      analysisSource = { engine: "ai", reason: `AI generated ${testCases.length} test cases across ${new Set(testCases.map((t) => t.category)).size} categories (parallel per-category generation).` };
    } else {
      analysisSource = { engine: "fallback", reason: "AI returned an empty response. Unable to generate test cases." };
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    analysisSource = { engine: "fallback", reason: `AI call failed: ${msg.slice(0, 200)}. Unable to generate test cases.` };
  }

  return { requirementContext, testCases, analysisSource };
}

export async function buildComparisonResult(input: {
  organization: string;
  repository: string;
  baseBranch: string;
  featureBranch: string;
  requirementContextInput: string;
  files: CompareFile[];
  importedTestCases?: ImportedTestCase[];
}): Promise<ComparisonResult> {
  const rawRequirementContext = await resolveRequirementContext(input.requirementContextInput);
  const requirementContext: RequirementContextResult = {
    sourceType: rawRequirementContext.sourceType as RequirementContextResult["sourceType"],
    displayLabel: rawRequirementContext.displayLabel,
    requirementText: rawRequirementContext.requirementText as string,
    warnings: rawRequirementContext.warnings as string[],
  };
  const changedFiles: ChangedFile[] = input.files.map((file) => ({
    fileName: file.filename.split("/").pop() ?? file.filename,
    filePath: file.filename,
    changeType: inferChangeType(file.filename),
  }));

  const filesChanged = changedFiles.length;

  if (filesChanged === 0) {
    return buildZeroDiffResult({
      repository: input.repository,
      baseBranch: input.baseBranch,
      featureBranch: input.featureBranch,
      requirementContext,
    });
  }

  const riskScore = calculateRiskScore(filesChanged);
  const fallback = buildFallbackAnalysis(
    input.organization,
    input.repository,
    requirementContext.requirementText,
    changedFiles,
    filesChanged,
    riskScore,
  );
  let aiAnalysis: AiAnalysisResponse | null = null;
  let analysisSource: { engine: "ai" | "fallback"; reason: string } = {
    engine: "fallback",
    reason: "AI analysis was not attempted.",
  };

  try {
    aiAnalysis = await requestAiAnalysis(
      input.organization,
      input.repository,
      input.baseBranch,
      input.featureBranch,
      requirementContext,
      input.files,
      input.importedTestCases,
    );
    if (aiAnalysis) {
      const tcCount = aiAnalysis.testCases?.length ?? 0;
      analysisSource = { engine: "ai", reason: `AI generated ${tcCount} test cases using parallel per-category analysis.` };
    } else {
      analysisSource = { engine: "fallback", reason: "AI returned an empty response. Unable to generate test cases." };
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    analysisSource = { engine: "fallback", reason: `AI call failed: ${msg.slice(0, 200)}. Unable to generate test cases.` };
    aiAnalysis = null;
  }

  const seenScenarios = new Set<string>();
  const resolvedTestCases = (aiAnalysis?.testCases ?? []).reduce<TestCase[]>(
    (collection, testCase) => {
      const scenario = testCase.scenario?.trim() ?? "";

      if (!scenario || isWeakQaScenario(scenario)) {
        return collection;
      }

      const dedupKey = scenario.toLowerCase();
      if (seenScenarios.has(dedupKey)) return collection;
      seenScenarios.add(dedupKey);

      const cat = normalizeCategory(testCase.category);
      const src = testCase.source === "PRD" ? "PRD" as const : "AI Suggested" as const;
      collection.push({
        id: `TC-${cat.toUpperCase().slice(0, 4)}-${String(collection.filter((t) => t.category === cat).length + 1).padStart(3, "0")}`,
        scenario,
        priority: testCase.priority ?? "Medium",
        category: cat,
        source: src,
      });

      return collection;
    },
    [],
  );
  const testCases = resolvedTestCases;

  let importedTestCoverage: ImportedTestCase[] | undefined;
  if (input.importedTestCases?.length && aiAnalysis?.importedTestCoverage) {
    const coverageMap = new Map(
      aiAnalysis.importedTestCoverage
        .filter((c) => c.testCaseId)
        .map((c) => [c.testCaseId!, { status: c.status, note: c.note }]),
    );
    importedTestCoverage = input.importedTestCases.map((tc) => {
      const cov = coverageMap.get(tc.id);
      return {
        ...tc,
        coverageStatus: cov?.status ?? "not_covered",
        coverageNote: cov?.note ?? "",
      };
    });
  } else if (input.importedTestCases?.length) {
    importedTestCoverage = input.importedTestCases.map((tc) => ({
      ...tc,
      coverageStatus: "not_covered" as const,
      coverageNote: "AI did not return coverage data for this test case.",
    }));
  }

  return {
    repositoryId: input.repository,
    baseBranch: input.baseBranch,
    featureBranch: input.featureBranch,
    requirementContext,
    coverageAssessment: {
      status: aiAnalysis?.coverageAssessment?.status ?? fallback.coverageAssessment.status,
      summary: aiAnalysis?.coverageAssessment?.summary?.trim() ?? fallback.coverageAssessment.summary,
      coveredAreas: sanitizeArray(
        aiAnalysis?.coverageAssessment?.coveredAreas,
        fallback.coverageAssessment.coveredAreas,
      ),
      potentialGaps: sanitizeArray(
        aiAnalysis?.coverageAssessment?.potentialGaps,
        fallback.coverageAssessment.potentialGaps,
      ),
    },
    filesChanged,
    dependentFiles: aiAnalysis?.dependentFiles ?? fallback.dependentFiles ?? filesChanged,
    impactedModules: aiAnalysis?.impactedModules ?? fallback.impactedModules ?? 0,
    riskScore,
    riskReason:
      aiAnalysis?.riskReason?.trim() ||
      fallback.riskReason ||
      buildDefaultRiskReason(filesChanged, riskScore),
    changedFiles,
    impactedScreens: sanitizeArray(aiAnalysis?.impactedScreens, fallback.impactedScreens ?? []),
    impactedApis: sanitizeArray(aiAnalysis?.impactedApis, fallback.impactedApis ?? []),
    impactedServices: sanitizeArray(aiAnalysis?.impactedServices, fallback.impactedServices ?? []),
    regressionScope: {
      mandatory: sanitizeArray(
        aiAnalysis?.regressionScope?.mandatory,
        fallback.regressionScope?.mandatory ?? [],
      ),
      optional: sanitizeArray(
        aiAnalysis?.regressionScope?.optional,
        fallback.regressionScope?.optional ?? [],
      ),
    },
    testCases,
    importedTestCoverage,
    analysisSource,
  };
}
