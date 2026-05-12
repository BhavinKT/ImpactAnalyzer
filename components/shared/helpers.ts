import type {
  ComparisonResult,
  ImportedTestCase,
  TestCase,
  TestCaseCategory,
} from "@/lib/dashboard-types";

import type { ComparisonEntry, RecentBranch } from "./types";

const RECENT_BRANCHES_KEY = "aica-recent-branches";
const MAX_RECENT_BRANCHES = 10;

export function createEntry(): ComparisonEntry {
  return {
    id: crypto.randomUUID(),
    repositoryId: "",
    baseBranch: "",
    featureBranch: "",
    featureBranchManualMode: false,
    selectedDeveloper: "",
    availableBranches: [],
    isLoadingBranches: false,
    branchError: null,
  };
}

export function getRecentBranches(): RecentBranch[] {
  try {
    const raw = localStorage.getItem(RECENT_BRANCHES_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as RecentBranch[];
  } catch { return []; }
}

export function addRecentBranch(org: string, repo: string, branch: string) {
  const existing = getRecentBranches().filter((r) => !(r.org === org && r.repo === repo && r.branch === branch));
  const updated: RecentBranch[] = [{ org, repo, branch, timestamp: Date.now() }, ...existing].slice(0, MAX_RECENT_BRANCHES);
  try { localStorage.setItem(RECENT_BRANCHES_KEY, JSON.stringify(updated)); } catch { /* quota exceeded */ }
}

export function downloadContent(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export async function copyToClipboard(content: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(content);
    return true;
  } catch {
    return false;
  }
}

export function buildCsvFromTestCases(testCases: TestCase[]) {
  return [
    ["Test Case ID", "Test Scenario", "Priority", "Category", "Source"].join(","),
    ...testCases.map((tc) =>
      [tc.id, `"${tc.scenario.replaceAll('"', '""')}"`, tc.priority, tc.category, tc.source].join(","),
    ),
  ].join("\n");
}

export function buildJsonFromTestCases(testCases: TestCase[]) {
  return JSON.stringify(
    testCases.map((tc) => ({ id: tc.id, scenario: tc.scenario, priority: tc.priority, category: tc.category, source: tc.source })),
    null,
    2,
  );
}

function esc(val: string) {
  return `"${val.replaceAll('"', '""')}"`;
}

function parseScenarioIntoSteps(scenario: string): { precondition: string; objective: string; steps: Array<{ step: string; testData: string; expected: string }> } {
  const parts = scenario.split(/\.\s+/).filter(Boolean);
  let precondition = "";
  let objective = "";
  const steps: Array<{ step: string; testData: string; expected: string }> = [];

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (!precondition && (lower.startsWith("given") || lower.startsWith("precondition") || lower.startsWith("prerequisite") || lower.includes("is logged in") || lower.includes("navigate to") || lower.includes("ensure"))) {
      precondition = part.trim().replace(/\.$/, "");
      continue;
    }
    if (!objective && (lower.startsWith("verify") || lower.startsWith("validate") || lower.startsWith("confirm") || lower.startsWith("check") || lower.startsWith("ensure that"))) {
      objective = part.trim().replace(/\.$/, "");
      continue;
    }

    const expectedMatch = part.match(/[—–-]\s*expected:?\s*(.*)/i) ?? part.match(/should\s+(.*)/i) ?? part.match(/expect(?:ed)?:?\s*(.*)/i);
    if (expectedMatch) {
      steps.push({ step: part.replace(expectedMatch[0], "").trim().replace(/\.$/, "") || part.trim().replace(/\.$/, ""), testData: "", expected: expectedMatch[1]?.trim().replace(/\.$/, "") || part.trim().replace(/\.$/, "") });
    } else {
      steps.push({ step: part.trim().replace(/\.$/, ""), testData: "", expected: "" });
    }
  }

  if (steps.length === 0) {
    steps.push({ step: scenario.trim().replace(/\.$/, ""), testData: "", expected: "" });
  }

  if (!objective && steps.length > 0) {
    objective = scenario.length > 120 ? scenario.slice(0, 120) + "..." : scenario;
  }

  return { precondition, objective, steps };
}

const ZEPHYR_HEADERS = [
  "Name", "Status", "Precondition", "Objective", "Folder", "Priority", "Labels",
  "Owner", "Coverage (Issues)", "can_be_automated_in_app", "can_be_automated_in_web",
  "is_automated_in_app", "is_automated_in_web", "can_be_automated_in_api",
  "is_automated_in_api", "Test Script (Step-by-Step) - Step",
  "Test Script (Step-by-Step) - Test Data", "Test Script (Step-by-Step) - Expected Result",
];

export function buildZephyrCsvFromTestCases(testCases: TestCase[], jiraKey?: string) {
  const header = ZEPHYR_HEADERS.join("\t");

  const rows = testCases.flatMap((tc) => {
    const parsed = parseScenarioIntoSteps(tc.scenario);
    const folder = `/${tc.category}`;
    const coverage = jiraKey ?? "";

    return parsed.steps.map((step, stepIdx) => [
      stepIdx === 0 ? esc(tc.scenario) : "",
      stepIdx === 0 ? "Draft" : "",
      stepIdx === 0 ? esc(parsed.precondition) : "",
      stepIdx === 0 ? esc(parsed.objective) : "",
      stepIdx === 0 ? folder : "",
      stepIdx === 0 ? tc.priority : "",
      stepIdx === 0 ? `${tc.category}, ${tc.source}` : "",
      "", // Owner
      stepIdx === 0 ? coverage : "",
      "", "", "", "", "", "", // automation flags
      esc(step.step),
      esc(step.testData),
      esc(step.expected),
    ].join("\t"));
  });

  return [header, ...rows].join("\n");
}

export function buildZephyrExcelFromTestCases(testCases: TestCase[], jiraKey?: string) {
  return buildZephyrCsvFromTestCases(testCases, jiraKey);
}

function splitCsvFields(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') { inQuotes = !inQuotes; continue; }
    if (ch === "," && !inQuotes) { fields.push(current.trim()); current = ""; continue; }
    current += ch;
  }
  fields.push(current.trim());
  return fields;
}

const SCENARIO_ALIASES = new Set(["test scenario", "scenario", "description", "test description"]);
const ID_ALIASES = new Set(["test case id", "id", "testcaseid", "tc id"]);
const PRIORITY_ALIASES = new Set(["priority"]);
const CATEGORY_ALIASES = new Set(["category", "type"]);

function resolveColumnIndex(headerFields: string[], aliases: Set<string>): number | undefined {
  const idx = headerFields.findIndex((h) => aliases.has(h));
  return idx >= 0 ? idx : undefined;
}

export function parseCsvTestCases(csvText: string): ImportedTestCase[] {
  const lines = csvText.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];

  const headerFields = splitCsvFields(lines[0]).map((h) => h.toLowerCase());

  const scenarioIdx = resolveColumnIndex(headerFields, SCENARIO_ALIASES);
  const idIdx = resolveColumnIndex(headerFields, ID_ALIASES);
  const priorityIdx = resolveColumnIndex(headerFields, PRIORITY_ALIASES);
  const categoryIdx = resolveColumnIndex(headerFields, CATEGORY_ALIASES);

  if (scenarioIdx === undefined) return [];

  return lines.slice(1).map((line, i) => {
    const fields = splitCsvFields(line);
    return {
      id: (idIdx !== undefined ? fields[idIdx] : "") || `TC-IMP-${String(i + 1).padStart(3, "0")}`,
      scenario: fields[scenarioIdx] || "",
      priority: ((priorityIdx !== undefined ? fields[priorityIdx] : "") as TestCase["priority"]) || "Medium",
      category: ((categoryIdx !== undefined ? fields[categoryIdx] : "") as TestCaseCategory) || "Functional",
      source: "PRD" as const,
    };
  }).filter((tc) => tc.scenario.length > 0);
}

export function parseJsonTestCases(jsonText: string): ImportedTestCase[] {
  const parsed = JSON.parse(jsonText);
  const arr = Array.isArray(parsed) ? parsed : [];
  return arr
    .filter((item: Record<string, unknown>) => typeof item.scenario === "string" && (item.scenario as string).trim().length > 0)
    .map((item: Record<string, unknown>, i: number) => ({
      id: (item.id as string) || `TC-IMP-${String(i + 1).padStart(3, "0")}`,
      scenario: (item.scenario as string).trim(),
      priority: ((item.priority as string) || "Medium") as TestCase["priority"],
      category: ((item.category as string) || "Functional") as TestCaseCategory,
      source: "PRD" as const,
    }));
}

export function formatDateTime(value: string | null) {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatCoverageStatus(status: ComparisonResult["coverageAssessment"]["status"]) {
  if (status === "aligned") return "Aligned";
  if (status === "possibly_incomplete") return "Possibly Incomplete";
  return "Insufficient Evidence";
}

export async function readJsonOrThrow<T>(response: Response) {
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "Request failed.");
  return payload;
}

/* ---- Unified cross-repo test case merging ---- */

export type UnifiedTestCaseRow = {
  id: string;
  scenario: string;
  category: TestCaseCategory;
  priority: TestCase["priority"];
  source: "QA Uploaded" | "AI Suggested";
  coverageStatus: "covered" | "not_covered" | "partially_covered";
  coverageNote: string;
  repositories: string[];
};

const COVERAGE_RANK: Record<string, number> = { covered: 3, partially_covered: 2, not_covered: 1 };

function bestCoverage(a: string, b: string): "covered" | "not_covered" | "partially_covered" {
  return (COVERAGE_RANK[a] ?? 0) >= (COVERAGE_RANK[b] ?? 0) ? (a as "covered") : (b as "covered");
}

export function buildUnifiedTestCaseRows(
  comparisons: ComparisonResult[],
  importedTestCases: ImportedTestCase[],
): UnifiedTestCaseRow[] {
  const rows: UnifiedTestCaseRow[] = [];

  if (importedTestCases.length > 0) {
    for (const tc of importedTestCases) {
      let mergedStatus: "covered" | "not_covered" | "partially_covered" = "not_covered";
      const notes: string[] = [];
      const repos: string[] = [];

      for (const result of comparisons) {
        const match = result.importedTestCoverage?.find((c) => c.id === tc.id);
        if (match) {
          const status = match.coverageStatus ?? "not_covered";
          mergedStatus = bestCoverage(mergedStatus, status);
          repos.push(result.repositoryId);
          if (match.coverageNote) notes.push(`${result.repositoryId}: ${match.coverageNote}`);
        }
      }

      rows.push({
        id: tc.id,
        scenario: tc.scenario,
        category: tc.category,
        priority: tc.priority,
        source: "QA Uploaded",
        coverageStatus: mergedStatus,
        coverageNote: notes.join(" | ") || (mergedStatus === "not_covered" ? "Not implemented in any analyzed repository." : ""),
        repositories: repos.length > 0 ? repos : comparisons.map((r) => r.repositoryId),
      });
    }
  }

  const seenScenarios = new Set(rows.map((r) => r.scenario.toLowerCase().trim()));
  let aiIndex = 0;
  for (const result of comparisons) {
    for (const tc of result.testCases) {
      const key = tc.scenario.toLowerCase().trim();
      if (seenScenarios.has(key)) continue;
      seenScenarios.add(key);
      aiIndex += 1;
      rows.push({
        id: `AI-${String(aiIndex).padStart(3, "0")}`,
        scenario: tc.scenario,
        category: tc.category,
        priority: tc.priority,
        source: "AI Suggested",
        coverageStatus: "covered",
        coverageNote: `Code changes in ${result.repositoryId} implement this scenario.`,
        repositories: [result.repositoryId],
      });
    }
  }

  return rows;
}

const WELL_KNOWN_BASE_BRANCHES = ["main", "master", "develop", "release", "release_master", "production", "staging"];

export function buildBaseBranchSuggestions(configuredBase: string | undefined, defaultBranch: string | undefined): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  const push = (v: string | undefined) => {
    if (v && !seen.has(v)) { seen.add(v); list.push(v); }
  };
  push(configuredBase);
  push(defaultBranch);
  for (const name of WELL_KNOWN_BASE_BRANCHES) push(name);
  return list;
}
