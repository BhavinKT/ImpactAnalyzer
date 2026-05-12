import { writeFile } from "node:fs/promises";
import {
  buildGuidedCoverageAssessment,
  buildGuidedImpactSummary,
  buildGuidedFallbackTestCases,
  buildQaPromptGuidance,
  isWeakQaScenario,
} from "./lib/qa-testcase-guidance.js";
import { resolveRequirementContext } from "./lib/requirement-context.js";

const githubToken = process.env.GITHUB_TOKEN ?? process.env.GH_PAT ?? "";
const openAiKey = process.env.OPENAI_API_KEY ?? "";
const openAiModel = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

const organization = process.env.ANALYZER_ORG ?? "";
const repository = process.env.ANALYZER_REPO ?? "";
const baseBranch = process.env.ANALYZER_BASE_BRANCH ?? "";
const featureBranch = process.env.ANALYZER_FEATURE_BRANCH ?? "";
const requirementContextInput = process.env.ANALYZER_CONTEXT ?? "";
const outputFile = process.env.ANALYZER_OUTPUT_FILE ?? "analysis-result.json";

if (!githubToken) {
  throw new Error("Missing GITHUB_TOKEN or GH_PAT environment variable.");
}

if (!organization || !repository || !baseBranch || !featureBranch || !requirementContextInput) {
  throw new Error(
    "Missing required workflow inputs. Set ANALYZER_ORG, ANALYZER_REPO, ANALYZER_BASE_BRANCH, ANALYZER_FEATURE_BRANCH, and ANALYZER_CONTEXT.",
  );
}

function hasMeaningfulRequirementContext(requirementContext) {
  const normalized = (requirementContext?.requirementText ?? "").trim().toLowerCase();

  if (!normalized || normalized.length < 12) {
    return false;
  }

  if (/^(don'?t have much context|no context|n\/a|na|none|just check diff)$/i.test(normalized)) {
    return false;
  }

  return true;
}

function buildZeroDiffResult(requirementContext) {
  const hasMeaningfulContext = hasMeaningfulRequirementContext(requirementContext);

  return {
    repositoryId: repository,
    organization,
    baseBranch,
    featureBranch,
    requirementContext,
    coverageAssessment: {
      status: hasMeaningfulContext ? "possibly_incomplete" : "insufficient_evidence",
      summary: hasMeaningfulContext
        ? "Requirement context suggests expected code changes, but no supporting changes were found in the selected branch. This is likely a missing fix that QA should raise."
        : "No requirement coverage assessment was generated because there are no code changes between the selected branches.",
      coveredAreas: [],
      potentialGaps: hasMeaningfulContext
        ? [
            `No code changes were found for the stated requirement: "${requirementContext.requirementText}". Raise this as a likely missing fix or incorrect branch selection.`,
          ]
        : [],
    },
    filesChanged: 0,
    dependentFiles: 0,
    impactedModules: 0,
    riskScore: "Low",
    riskReason:
      "No changed files were detected between the selected base and feature branch, so branch-specific impact analysis was skipped.",
    changedFiles: [],
    impactedScreens: [],
    impactedApis: [],
    impactedServices: [],
    regressionScope: {
      mandatory: [],
      optional: [],
    },
    testCases: [],
  };
}

async function githubRequest(pathname) {
  const response = await fetch(`https://api.github.com${pathname}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${githubToken}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`GitHub API request failed (${response.status}): ${body}`);
  }

  return response.json();
}

async function resolveWorkflowCompareRef(branchName) {
  try {
    const pullRequests = await githubRequest(
      `/repos/${organization}/${repository}/pulls?state=open&sort=updated&direction=desc&per_page=100&page=1`,
    );
    const matchingPullRequest = (pullRequests ?? []).find(
      (pullRequest) => pullRequest?.head?.ref === branchName,
    );

    return matchingPullRequest?.head?.label ?? branchName;
  } catch {
    return branchName;
  }
}

function inferChangeType(filePath) {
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

function calculateRiskScore(filesChanged) {
  if (filesChanged <= 2) {
    return "Low";
  }

  if (filesChanged <= 5) {
    return "Medium";
  }

  return "High";
}

function defaultRiskReason(filesChanged, riskScore) {
  if (riskScore === "High") {
    return `High risk because ${filesChanged} files changed across the selected branch comparison, which increases regression surface area.`;
  }

  if (riskScore === "Medium") {
    return `Medium risk because ${filesChanged} files changed and the update likely touches multiple connected flows.`;
  }

  return `Low risk because only ${filesChanged} files changed in the selected comparison.`;
}

function mergeTestCases(primary, fallback, limit = 5) {
  const merged = [];
  const seen = new Set();

  for (const testCase of [...primary, ...fallback]) {
    const scenario = testCase?.scenario?.trim() ?? "";
    const normalizedScenario = scenario.toLowerCase();

    if (!normalizedScenario || seen.has(normalizedScenario)) {
      continue;
    }

    seen.add(normalizedScenario);
    merged.push({
      id: testCase.id,
      scenario,
      priority: testCase.priority,
    });

    if (merged.length >= limit) {
      break;
    }
  }

  return merged;
}

function buildFallback(changedFiles, filesChanged, riskScore, requirementText) {
  const impactedModules = new Set(
    changedFiles.map((file) => file.filePath.split("/").filter(Boolean)[0]).filter(Boolean),
  );
  const guidedImpactSummary = buildGuidedImpactSummary(organization, repository, changedFiles);
  const coverageAssessment = buildGuidedCoverageAssessment(
    organization,
    repository,
    requirementText,
    changedFiles,
  );

  return {
    coverageAssessment,
    dependentFiles: Math.max(filesChanged, Math.ceil(filesChanged * 1.5)),
    impactedModules: impactedModules.size,
    riskReason: defaultRiskReason(filesChanged, riskScore),
    impactedScreens: guidedImpactSummary.impactedScreens,
    impactedApis: guidedImpactSummary.impactedApis,
    impactedServices: guidedImpactSummary.impactedServices,
    regressionScope: {
      mandatory: changedFiles
        .slice(0, 4)
        .map((file) => `Regression check for ${file.fileName}`),
      optional: ["Smoke-test surrounding flows impacted by the changed modules."],
    },
    testCases: buildGuidedFallbackTestCases(
      organization,
      repository,
      changedFiles,
      requirementText,
      5,
    ),
  };
}

async function requestAiAnalysis(files, requirementContext) {
  if (!openAiKey) {
    return null;
  }

  const summarizedFiles = files.slice(0, 25).map((file) => ({
    filePath: file.filename,
    status: file.status,
    additions: file.additions,
    deletions: file.deletions,
    patch: file.patch?.slice(0, 1200) ?? "",
  }));
  const qaPromptGuidance = buildQaPromptGuidance(organization, repository);

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${openAiKey}`,
    },
    body: JSON.stringify({
      model: openAiModel,
      response_format: {
        type: "json_object",
      },
      messages: [
        {
          role: "system",
          content:
            "You are an expert QA impact analyzer. Return strictly valid JSON only. Write QA-executable, user-observable scenarios that testers can run in the product. Do not return file-name-based placeholders. Prefer business flows, state transitions, data correctness, caching, session behavior, and reconnect behavior over code terminology.",
        },
        {
          role: "user",
          content: JSON.stringify({
            organization,
            repository,
            baseBranch,
            featureBranch,
            requirementContext,
            changedFiles: summarizedFiles,
            repositoryQaGuidance: qaPromptGuidance,
            testcaseRequirements: [
              "Write clear executable QA scenarios.",
              "Describe observable app behavior and validation points.",
              "Avoid mentioning source files, classes, controllers, or symbols unless required for traceability.",
              "Prefer domain terms from repository guidance when available.",
              "Include important regression checks such as navigation, refresh, session changes, caching, and background-to-foreground recovery when relevant.",
              "Assess whether the code diff appears sufficient for the stated requirement and explicitly call out likely gaps.",
            ],
            expectedShape: {
              coverageAssessment: {
                status: "aligned | possibly_incomplete | insufficient_evidence",
                summary: "string",
                coveredAreas: ["string"],
                potentialGaps: ["string"],
              },
              dependentFiles: "number",
              impactedModules: "number",
              riskReason: "string",
              impactedScreens: ["string"],
              impactedApis: ["string"],
              impactedServices: ["string"],
              regressionScope: {
                mandatory: ["string"],
                optional: ["string"],
              },
              testCases: [
                {
                  id: "string",
                  scenario: "string",
                  priority: "High | Medium | Low",
                },
              ],
            },
          }),
        },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`OpenAI request failed (${response.status}): ${body}`);
  }

  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;

  return content ? JSON.parse(content) : null;
}

const featureBranchCompareRef = await resolveWorkflowCompareRef(featureBranch);
let compareResponse;

try {
  compareResponse = await githubRequest(
    `/repos/${organization}/${repository}/compare/${encodeURIComponent(baseBranch)}...${encodeURIComponent(featureBranchCompareRef)}`,
  );
} catch (error) {
  const fallbackHead = featureBranchCompareRef.includes(":")
    ? featureBranchCompareRef.split(":").at(-1) ?? featureBranchCompareRef
    : null;

  if (
    fallbackHead &&
    fallbackHead !== featureBranchCompareRef &&
    error instanceof Error &&
    /GitHub API request failed \(404\)/.test(error.message)
  ) {
    compareResponse = await githubRequest(
      `/repos/${organization}/${repository}/compare/${encodeURIComponent(baseBranch)}...${encodeURIComponent(fallbackHead)}`,
    );
  } else {
    throw error;
  }
}
const rawFiles = compareResponse.files ?? [];
const changedFiles = rawFiles.map((file) => ({
  fileName: file.filename.split("/").pop() ?? file.filename,
  filePath: file.filename,
  changeType: inferChangeType(file.filename),
}));
const requirementContext = await resolveRequirementContext(requirementContextInput);

const filesChanged = changedFiles.length;

if (filesChanged === 0) {
  const result = buildZeroDiffResult(requirementContext);
  await writeFile(outputFile, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  console.log(
    `Analysis complete for ${organization}/${repository}: ${baseBranch}...${featureBranch}. Result saved to ${outputFile}.`,
  );
  process.exit(0);
}

const riskScore = calculateRiskScore(filesChanged);
const fallback = buildFallback(
  changedFiles,
  filesChanged,
  riskScore,
  requirementContext.requirementText,
);

let aiAnalysis = null;
try {
  aiAnalysis = await requestAiAnalysis(rawFiles, requirementContext);
} catch (error) {
  console.warn(
    error instanceof Error
      ? error.message
      : "AI analysis failed. Falling back to rules-based summary.",
  );
}

const result = {
  repositoryId: repository,
  organization,
  baseBranch,
  featureBranch,
  requirementContext,
  coverageAssessment: {
    status: aiAnalysis?.coverageAssessment?.status ?? fallback.coverageAssessment.status,
    summary: aiAnalysis?.coverageAssessment?.summary ?? fallback.coverageAssessment.summary,
    coveredAreas: aiAnalysis?.coverageAssessment?.coveredAreas ?? fallback.coverageAssessment.coveredAreas,
    potentialGaps:
      aiAnalysis?.coverageAssessment?.potentialGaps ?? fallback.coverageAssessment.potentialGaps,
  },
  filesChanged,
  dependentFiles: aiAnalysis?.dependentFiles ?? fallback.dependentFiles,
  impactedModules: aiAnalysis?.impactedModules ?? fallback.impactedModules,
  riskScore,
  riskReason: aiAnalysis?.riskReason ?? fallback.riskReason,
  changedFiles,
  impactedScreens: aiAnalysis?.impactedScreens ?? fallback.impactedScreens,
  impactedApis: aiAnalysis?.impactedApis ?? fallback.impactedApis,
  impactedServices: aiAnalysis?.impactedServices ?? fallback.impactedServices,
  regressionScope: {
    mandatory: aiAnalysis?.regressionScope?.mandatory ?? fallback.regressionScope.mandatory,
    optional: aiAnalysis?.regressionScope?.optional ?? fallback.regressionScope.optional,
  },
  testCases: mergeTestCases(
    (aiAnalysis?.testCases ?? []).filter(
      (testCase) => testCase?.scenario && !isWeakQaScenario(testCase.scenario),
    ),
    fallback.testCases,
  ),
};

await writeFile(outputFile, `${JSON.stringify(result, null, 2)}\n`, "utf8");

console.log(
  `Analysis complete for ${organization}/${repository}: ${baseBranch}...${featureBranch}. Result saved to ${outputFile}.`,
);
