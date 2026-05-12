"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import type { ImportedTestCase, TestCase, TestCaseCategory, TestCaseSource } from "@/lib/dashboard-types";

import { ExportDropdown } from "./display";
import type { ExportFormat } from "./display";
import { buildCsvFromTestCases, buildJsonFromTestCases, buildZephyrExcelFromTestCases } from "./helpers";
import type { UnifiedTestCaseRow } from "./helpers";

const TC_SOURCE_STYLES: Record<TestCaseSource, string> = {
  PRD: "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400",
  "AI Suggested": "bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400",
};

function TestCaseSourceBadge({ source }: { source: TestCaseSource }) {
  return (
    <span className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold ${TC_SOURCE_STYLES[source]}`}>
      {source}
    </span>
  );
}

const CATEGORY_STYLES: Record<TestCaseCategory, string> = {
  Functional: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  UI: "bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
  Negative: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400",
  Positive: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  E2E: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  Security: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300",
};

export function CategoryBadge({ category }: { category: TestCaseCategory }) {
  return (
    <span className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold ${CATEGORY_STYLES[category]}`}>
      {category}
    </span>
  );
}

const COVERAGE_STATUS_STYLES: Record<string, { classes: string; label: string }> = {
  covered: { classes: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400", label: "Covered" },
  partially_covered: { classes: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400", label: "Partial" },
  not_covered: { classes: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400", label: "Not Covered" },
};

export function CoverageStatusBadge({ status }: { status: string }) {
  const style = COVERAGE_STATUS_STYLES[status] ?? COVERAGE_STATUS_STYLES.not_covered;
  return (
    <span className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold ${style.classes}`}>
      {style.label}
    </span>
  );
}

export function TestCaseTable({ testCases, emptyMessage }: { testCases: TestCase[]; emptyMessage?: string }) {
  if (testCases.length === 0) {
    return (
      <div className="px-4 py-6">
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
          {emptyMessage ?? "No confident test cases were generated."}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto px-2 pb-4">
      <table className="min-w-full border-separate border-spacing-y-2 px-4">
        <thead>
          <tr className="text-left text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
            <th className="px-4 py-2">ID</th>
            <th className="px-4 py-2">Test Scenario</th>
            <th className="px-4 py-2">Category</th>
            <th className="px-4 py-2">Priority</th>
            <th className="px-4 py-2">Source</th>
          </tr>
        </thead>
        <tbody>
          {testCases.map((tc) => (
            <tr key={tc.id} className="rounded-2xl bg-slate-50 dark:bg-slate-800/50">
              <td className="rounded-l-2xl px-4 py-4 text-sm font-semibold text-slate-900 dark:text-slate-100">{tc.id}</td>
              <td className="px-4 py-4 text-sm text-slate-600 dark:text-slate-300">{tc.scenario}</td>
              <td className="px-4 py-4"><CategoryBadge category={tc.category} /></td>
              <td className="px-4 py-4"><Badge tone={tc.priority}>{tc.priority}</Badge></td>
              <td className="rounded-r-2xl px-4 py-4"><TestCaseSourceBadge source={tc.source} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ImportedTestCoverageTable({ testCases }: { testCases: ImportedTestCase[] }) {
  if (testCases.length === 0) return null;
  const covered = testCases.filter((tc) => tc.coverageStatus === "covered").length;
  const partial = testCases.filter((tc) => tc.coverageStatus === "partially_covered").length;
  const notCovered = testCases.filter((tc) => tc.coverageStatus === "not_covered").length;

  return (
    <Card>
      <CardHeader
        eyebrow="Imported Test Case Coverage"
        title={`${covered} covered, ${partial} partial, ${notCovered} not covered out of ${testCases.length}`}
        description="Coverage assessment of your pre-written test cases against the code changes."
      />
      <div className="overflow-x-auto px-2 pb-4">
        <table className="min-w-full border-separate border-spacing-y-2 px-4">
          <thead>
            <tr className="text-left text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              <th className="px-4 py-2">ID</th>
              <th className="px-4 py-2">Test Scenario</th>
              <th className="px-4 py-2">Category</th>
              <th className="px-4 py-2">Coverage</th>
              <th className="px-4 py-2">AI Note</th>
            </tr>
          </thead>
          <tbody>
            {testCases.map((tc) => (
              <tr key={tc.id} className="rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                <td className="rounded-l-2xl px-4 py-4 text-sm font-semibold text-slate-900 dark:text-slate-100">{tc.id}</td>
                <td className="max-w-md px-4 py-4 text-sm text-slate-600 dark:text-slate-300">{tc.scenario}</td>
                <td className="px-4 py-4"><CategoryBadge category={tc.category} /></td>
                <td className="px-4 py-4"><CoverageStatusBadge status={tc.coverageStatus ?? "not_covered"} /></td>
                <td className="rounded-r-2xl px-4 py-4 text-sm text-slate-500 dark:text-slate-400">{tc.coverageNote || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ---- Unified Cross-Repo Test Case Summary ---- */

const SOURCE_STYLES: Record<string, string> = {
  "QA Uploaded": "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400",
  "AI Suggested": "bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400",
};

function SourceBadge({ source }: { source: string }) {
  return (
    <span className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold ${SOURCE_STYLES[source] ?? SOURCE_STYLES["AI Suggested"]}`}>
      {source}
    </span>
  );
}

function unifiedRowsToTestCases(rows: UnifiedTestCaseRow[]): TestCase[] {
  return rows.map((r) => ({
    id: r.id,
    scenario: r.scenario,
    priority: r.priority,
    category: r.category,
    source: (r.source === "QA Uploaded" ? "PRD" : "AI Suggested") as TestCaseSource,
  }));
}

export function UnifiedTestCaseSummary({ rows, jiraKey }: { rows: UnifiedTestCaseRow[]; jiraKey?: string }) {
  if (rows.length === 0) return null;

  const qaRows = rows.filter((r) => r.source === "QA Uploaded");
  const aiRows = rows.filter((r) => r.source === "AI Suggested");
  const qaCovered = qaRows.filter((r) => r.coverageStatus === "covered").length;
  const qaPartial = qaRows.filter((r) => r.coverageStatus === "partially_covered").length;
  const qaNotCovered = qaRows.filter((r) => r.coverageStatus === "not_covered").length;

  const exportFormats: ExportFormat[] = [
    { label: "CSV", fileName: "unified-test-cases.csv", mimeType: "text/csv;charset=utf-8", content: () => buildCsvFromTestCases(unifiedRowsToTestCases(rows)) },
    { label: "JSON", fileName: "unified-test-cases.json", mimeType: "application/json;charset=utf-8", content: () => buildJsonFromTestCases(unifiedRowsToTestCases(rows)) },
    { label: "Zephyr Scale", fileName: "unified-test-cases-zephyr.xls", mimeType: "application/vnd.ms-excel;charset=utf-8", content: () => buildZephyrExcelFromTestCases(unifiedRowsToTestCases(rows), jiraKey) },
  ];

  return (
    <Card>
      <CardHeader
        eyebrow="Unified Test Case Summary"
        title="Cross-Repository Test Case Coverage"
        description="Combined analysis across all repositories. QA uploaded test cases show merged coverage; AI suggestions show additional scenarios to consider."
        action={<ExportDropdown formats={exportFormats} />}
      />

      {/* Stats ribbon */}
      <div className="flex flex-wrap gap-3 px-6 pb-4">
        <div className="inline-flex items-center gap-2 rounded-xl bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400">
          QA Uploaded: {qaRows.length}
        </div>
        {qaRows.length > 0 ? (
          <>
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />Covered: {qaCovered}
            </div>
            {qaPartial > 0 ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />Partial: {qaPartial}
              </div>
            ) : null}
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-900/30 dark:text-rose-400">
              <span className="inline-block h-2 w-2 rounded-full bg-rose-500" />Not Covered: {qaNotCovered}
            </div>
          </>
        ) : null}
        <div className="inline-flex items-center gap-2 rounded-xl bg-cyan-50 px-3 py-2 text-xs font-semibold text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400">
          AI Suggested: {aiRows.length}
        </div>
      </div>

      <div className="overflow-x-auto px-2 pb-4">
        <table className="min-w-full border-separate border-spacing-y-2 px-4">
          <thead>
            <tr className="text-left text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              <th className="px-4 py-2">ID</th>
              <th className="px-4 py-2">Test Scenario</th>
              <th className="px-4 py-2">Category</th>
              <th className="px-4 py-2">Priority</th>
              <th className="px-4 py-2">Source</th>
              <th className="px-4 py-2">Coverage</th>
              <th className="px-4 py-2">Repo(s)</th>
              <th className="px-4 py-2">Note</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={`${row.source}-${row.id}-${idx}`} className="rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                <td className="rounded-l-2xl px-4 py-4 text-sm font-semibold text-slate-900 dark:text-slate-100">{row.id}</td>
                <td className="max-w-sm px-4 py-4 text-sm text-slate-600 dark:text-slate-300">{row.scenario}</td>
                <td className="px-4 py-4"><CategoryBadge category={row.category} /></td>
                <td className="px-4 py-4"><Badge tone={row.priority}>{row.priority}</Badge></td>
                <td className="px-4 py-4"><SourceBadge source={row.source} /></td>
                <td className="px-4 py-4"><CoverageStatusBadge status={row.coverageStatus} /></td>
                <td className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400">{row.repositories.join(", ")}</td>
                <td className="rounded-r-2xl px-4 py-4 text-xs text-slate-500 dark:text-slate-400">{row.coverageNote || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
