"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronRight,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  LoaderCircle,
  Trash2,
  User,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import type { BranchOption, ComparisonResult, RepositoryOption, SelectOption } from "@/lib/dashboard-types";

import { BranchIdentityCard, BranchMetaCard, ExportDropdown, SectionList, StatTile } from "./display";
import type { ExportFormat } from "./display";
import { ComboBoxField, FlexibleSelectionField, SearchableSelectField } from "./fields";
import { buildBaseBranchSuggestions, buildCsvFromTestCases, buildJsonFromTestCases, buildZephyrExcelFromTestCases, formatCoverageStatus, getRecentBranches, readJsonOrThrow } from "./helpers";
import { TestCaseTable } from "./tables";
import type { ComparisonEntry, ResolvedContext } from "./types";

export function ContextPreviewCard({ resolved, isLoading }: { resolved: ResolvedContext | null; isLoading: boolean }) {
  if (isLoading) {
    return (
      <div className="mt-4 flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-4 dark:border-sky-800 dark:bg-sky-900/30">
        <LoaderCircle className="h-4 w-4 animate-spin text-sky-600 dark:text-sky-400" />
        <span className="text-sm font-medium text-sky-700 dark:text-sky-300">Resolving Jira / Confluence context...</span>
      </div>
    );
  }
  if (!resolved) return null;
  const isFetched = !resolved.displayLabel.includes("(not fetched)");
  return (
    <div className="mt-4 space-y-3">
      <div className={`rounded-2xl border px-4 py-4 ${isFetched ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20" : "border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20"}`}>
        <div className="flex items-center gap-2">
          <span className={`inline-block h-2 w-2 rounded-full ${isFetched ? "bg-emerald-500" : "bg-amber-500"}`} />
          <p className={`text-xs font-semibold uppercase tracking-[0.16em] ${isFetched ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>{isFetched ? "Context Resolved" : "Context Not Fetched"}</p>
        </div>
        <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{resolved.displayLabel}</p>
        <p className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-300">
          {resolved.requirementText.length > 1500 ? `${resolved.requirementText.slice(0, 1500)}...` : resolved.requirementText}
        </p>
      </div>
      {resolved.warnings.length > 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">{resolved.warnings.join(" ")}</div>
      ) : null}
    </div>
  );
}

export function ComparisonEntryRow({
  entry, entryIndex, totalEntries, organization, repositoryOptions, allRepositories,
  isLoadingRepositories, compareAttempted, onUpdate, onRemove,
}: {
  entry: ComparisonEntry; entryIndex: number; totalEntries: number; organization: string;
  repositoryOptions: SelectOption[]; allRepositories: RepositoryOption[];
  isLoadingRepositories: boolean; compareAttempted: boolean;
  onUpdate: (id: string, patch: Partial<ComparisonEntry>) => void;
  onRemove: (id: string) => void;
}) {
  const selectedRepository = useMemo(() => allRepositories.find((r) => r.value === entry.repositoryId) ?? null, [allRepositories, entry.repositoryId]);
  const selectedBranchOption = useMemo(() => entry.availableBranches.find((b) => b.value === entry.featureBranch) ?? null, [entry.availableBranches, entry.featureBranch]);
  const baseBranchSuggestions = useMemo(() => buildBaseBranchSuggestions(selectedRepository?.baseBranch, selectedRepository?.defaultBranch), [selectedRepository]);

  const developerOptions = useMemo<SelectOption[]>(() => {
    const devMap = new Map<string, string>();
    for (const b of entry.availableBranches) {
      if (b.authorLogin && !devMap.has(b.authorLogin)) {
        devMap.set(b.authorLogin, b.authorName ?? b.authorLogin);
      }
    }
    const sorted = [...devMap.entries()].sort((a, b) => a[1].localeCompare(b[1]));
    return [{ value: "", label: "All Developers" }, ...sorted.map(([login, name]) => ({ value: login, label: name !== login ? `${name} (${login})` : login }))];
  }, [entry.availableBranches]);

  const recentForRepo = useMemo(() => {
    if (!organization || !entry.repositoryId) return new Set<string>();
    return new Set(getRecentBranches().filter((r) => r.org === organization && r.repo === entry.repositoryId).map((r) => r.branch));
  }, [organization, entry.repositoryId]);

  const branchOptions = useMemo<(SelectOption & { group?: string })[]>(() => {
    let filtered = entry.availableBranches;
    if (entry.selectedDeveloper) {
      const login = entry.selectedDeveloper.toLowerCase();
      const prefix = login.split(/[-_\d]/)[0];
      const prefixes = prefix && prefix.length >= 2
        ? [`${prefix}-`, `${prefix}_`, `${prefix}/`]
        : [];
      filtered = entry.availableBranches.filter((b) => {
        if (b.authorLogin === entry.selectedDeveloper) return true;
        if (!b.authorLogin && prefixes.length > 0) {
          const lower = b.value.toLowerCase();
          return prefixes.some((p) => lower.startsWith(p));
        }
        return false;
      });
    }

    const recentItems: (SelectOption & { group?: string })[] = [];
    const otherItems: (SelectOption & { group?: string })[] = [];
    for (const b of filtered) {
      if (recentForRepo.has(b.value)) {
        recentItems.push({ value: b.value, label: b.label, group: "Recent" });
      } else {
        otherItems.push({ value: b.value, label: b.label });
      }
    }
    return [...recentItems, ...otherItems];
  }, [entry.availableBranches, entry.selectedDeveloper, recentForRepo]);

  const repoInvalid = compareAttempted && entry.repositoryId === "";
  const baseInvalid = compareAttempted && entry.baseBranch.trim() === "";
  const featureInvalid = compareAttempted && entry.featureBranch === "";

  useEffect(() => {
    if (!organization || !entry.repositoryId) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45_000);
    async function loadBranches() {
      onUpdate(entry.id, { isLoadingBranches: true, branchError: null });
      try {
        const response = await fetch(`/api/branches?org=${encodeURIComponent(organization)}&repo=${encodeURIComponent(entry.repositoryId)}`, { signal: controller.signal, cache: "no-store" });
        const payload = await readJsonOrThrow<{ branches: BranchOption[] }>(response);
        if (!controller.signal.aborted) onUpdate(entry.id, { availableBranches: payload.branches, isLoadingBranches: false });
      } catch (error) {
        if (controller.signal.aborted) {
          onUpdate(entry.id, { availableBranches: [], isLoadingBranches: false, branchError: "Branch loading timed out. Try selecting the repository again." });
        } else {
          onUpdate(entry.id, { availableBranches: [], isLoadingBranches: false, branchError: error instanceof Error ? error.message : "Unable to fetch branches." });
        }
      } finally {
        clearTimeout(timeout);
      }
    }
    loadBranches();
    return () => { clearTimeout(timeout); controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organization, entry.repositoryId]);

  useEffect(() => {
    if (!organization || !entry.repositoryId || !entry.featureBranch) return;
    const bo = entry.availableBranches.find((b) => b.value === entry.featureBranch);
    if (!bo || bo.updatedAt) return;
    const controller = new AbortController();
    async function enrichBranch() {
      try {
        const response = await fetch(`/api/branch-details?org=${encodeURIComponent(organization)}&repo=${encodeURIComponent(entry.repositoryId)}&branch=${encodeURIComponent(entry.featureBranch)}`, { signal: controller.signal, cache: "no-store" });
        const payload = await response.json();
        if (controller.signal.aborted || !payload.details) return;
        onUpdate(entry.id, { availableBranches: entry.availableBranches.map((b) => b.value === entry.featureBranch ? { ...b, updatedAt: payload.details.updatedAt ?? b.updatedAt, authorName: payload.details.authorName ?? b.authorName, authorLogin: payload.details.authorLogin ?? b.authorLogin } : b) });
      } catch { /* non-critical */ }
    }
    enrichBranch();
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organization, entry.repositoryId, entry.featureBranch, entry.availableBranches.length]);

  const handleRepoChange = (value: string) => {
    const repo = allRepositories.find((r) => r.value === value);
    onUpdate(entry.id, { repositoryId: value, baseBranch: repo?.baseBranch ?? "", featureBranch: "", featureBranchManualMode: false, selectedDeveloper: "", availableBranches: [], isLoadingBranches: value !== "", branchError: null });
  };

  const handleDeveloperChange = (value: string) => {
    onUpdate(entry.id, { selectedDeveloper: value, featureBranch: "" });
  };

  return (
    <div className="relative rounded-2xl border border-slate-200 bg-slate-50/50 px-4 py-4 dark:border-slate-700 dark:bg-slate-800/30">
      {totalEntries > 1 ? (
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Repository {entryIndex + 1}</span>
          <button type="button" onClick={() => onRemove(entry.id)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-900/20">
            <Trash2 className="h-3 w-3" />Remove
          </button>
        </div>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2">
        <SearchableSelectField label="Repository" value={entry.repositoryId} onChange={handleRepoChange} options={repositoryOptions} placeholder="Select repository" searchPlaceholder="Search repositories" icon={FolderGit2} isLoading={isLoadingRepositories} invalid={repoInvalid} helperText={repoInvalid ? "Repository is required" : undefined} />
        <SearchableSelectField label="Developer" value={entry.selectedDeveloper} onChange={handleDeveloperChange} options={developerOptions} placeholder="All Developers" searchPlaceholder="Search developer" icon={User} locked={!entry.repositoryId || entry.isLoadingBranches} helperText={!entry.repositoryId ? "Select a repository first" : entry.isLoadingBranches ? "Loading branches..." : developerOptions.length <= 1 ? "No developer info available (no open PRs)" : "Filter branches by developer (from open PRs)"} />
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <ComboBoxField label="Base Branch" value={entry.baseBranch} onChange={(v) => onUpdate(entry.id, { baseBranch: v })} suggestions={baseBranchSuggestions} placeholder="Select or type base branch" icon={GitCommitHorizontal} invalid={baseInvalid} helperText={baseInvalid ? "Base branch is required" : selectedRepository ? `Auto-filled. Pick a suggestion or type any branch name.` : "Select a repository first"} />
        <FlexibleSelectionField label="Feature Branch" value={entry.featureBranch} onChange={(v) => onUpdate(entry.id, { featureBranch: v })} options={branchOptions} placeholder={entry.selectedDeveloper ? `Branches by ${entry.selectedDeveloper}` : "Select feature branch"} searchPlaceholder="Search branches" icon={GitBranch} emptyText={entry.selectedDeveloper ? `No branches found for ${entry.selectedDeveloper}` : "No branches available"} locked={!entry.repositoryId} isLoading={entry.isLoadingBranches} invalid={featureInvalid} manualMode={entry.featureBranchManualMode} onManualModeChange={(v) => onUpdate(entry.id, { featureBranchManualMode: v })} manualPlaceholder="Enter branch name" toggleManualLabel="Branch not listed? Enter custom value" toggleSuggestedLabel="Use suggested branches" helperText={featureInvalid ? "Feature branch is required" : entry.branchError ? entry.branchError : !entry.repositoryId ? "Select a repository first" : undefined} groupedOptions={recentForRepo.size > 0} />
      </div>
      {entry.featureBranch ? (
        <div className="mt-4"><BranchMetaCard branch={selectedBranchOption} manualValue={entry.featureBranch} /></div>
      ) : null}
    </div>
  );
}

export function CollapsibleRepoResult({ result, defaultOpen, hideTestCases = false }: { result: ComparisonResult; defaultOpen: boolean; hideTestCases?: boolean }) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  return (
    <div className="space-y-4">
      <button type="button" onClick={() => setIsOpen((o) => !o)} className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-left transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700">
        <ChevronRight className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${isOpen ? "rotate-90" : ""}`} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{result.repositoryId}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{result.baseBranch} → {result.featureBranch} · {result.filesChanged} file{result.filesChanged !== 1 ? "s" : ""} changed · {result.testCases.length} test case{result.testCases.length !== 1 ? "s" : ""}</p>
        </div>
        <Badge tone={result.riskScore}>{result.riskScore}</Badge>
      </button>
      {isOpen ? (
        <div className="space-y-6 pl-2">
          <Card>
            <CardHeader eyebrow="Comparison Summary" title={`${result.repositoryId}: ${result.baseBranch} → ${result.featureBranch}`} description="Snapshot of the branch delta for QA prioritization." />
            <div className="space-y-5 px-6 py-6">
              <div className="grid gap-4 lg:grid-cols-2">
                <BranchIdentityCard label="Base Branch" value={result.baseBranch} icon={GitCommitHorizontal} accentClass="border-sky-100 bg-gradient-to-br from-sky-50 to-white dark:border-sky-800 dark:from-sky-900/20 dark:to-slate-800" />
                <BranchIdentityCard label="Feature Branch" value={result.featureBranch} icon={GitBranch} accentClass="border-violet-100 bg-gradient-to-br from-violet-50 to-white dark:border-violet-800 dark:from-violet-900/20 dark:to-slate-800" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatTile label="Files Changed" value={result.filesChanged} />
                <StatTile label="Dependent Files" value={result.dependentFiles} />
                <StatTile label="Impacted Modules" value={result.impactedModules} />
                <StatTile label="Risk Score" value={result.riskScore} tone="risk" />
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">AI risk summary:</span> {result.riskReason}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader eyebrow="Requirement Coverage" title="Requirement context and code sufficiency" description="Assessment based on the provided requirement context plus the branch diff." />
            <div className="space-y-5 px-6 py-6">
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 dark:border-slate-700 dark:bg-slate-800/50">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Context Source</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{result.requirementContext.displayLabel}</p>
                  <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{result.requirementContext.requirementText}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 dark:border-slate-700 dark:bg-slate-800/50">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Coverage Status</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{formatCoverageStatus(result.coverageAssessment.status)}</p>
                  <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{result.coverageAssessment.summary}</p>
                </div>
              </div>
              {result.requirementContext.warnings.length > 0 ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">{result.requirementContext.warnings.join(" ")}</div>
              ) : null}
              <div className="grid gap-6 xl:grid-cols-2">
                <SectionList title="Covered Requirement Areas" items={result.coverageAssessment.coveredAreas} emptyMessage="No requirement areas were evidenced by code changes." />
                <SectionList title="Potential Gaps" items={result.coverageAssessment.potentialGaps} emptyMessage="No obvious requirement gaps were inferred." />
              </div>
            </div>
          </Card>

          {result.changedFiles.length > 0 ? (
            <Card>
              <CardHeader eyebrow="Changed Files" title="Modified files" description="Categorized file-level changes from the branch diff." />
              <div className="overflow-x-auto px-2 pb-4">
                <table className="min-w-full border-separate border-spacing-y-2 px-4">
                  <thead><tr className="text-left text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400"><th className="px-4 py-2">File Name</th><th className="px-4 py-2">File Path</th><th className="px-4 py-2">Change Type</th></tr></thead>
                  <tbody>{result.changedFiles.map((f) => (<tr key={f.filePath} className="rounded-2xl bg-slate-50 dark:bg-slate-800/50"><td className="rounded-l-2xl px-4 py-4 text-sm font-semibold text-slate-900 dark:text-slate-100">{f.fileName}</td><td className="px-4 py-4 text-sm text-slate-600 dark:text-slate-300"><span className="break-all">{f.filePath}</span></td><td className="rounded-r-2xl px-4 py-4"><Badge tone="slate">{f.changeType}</Badge></td></tr>))}</tbody>
                </table>
              </div>
            </Card>
          ) : null}

          <div className="grid gap-6 xl:grid-cols-3">
            <SectionList title="Impacted Screens" items={result.impactedScreens} emptyMessage="No impacted screens detected." />
            <SectionList title="Impacted APIs" items={result.impactedApis} emptyMessage="No impacted APIs detected." />
            <SectionList title="Impacted Services" items={result.impactedServices} emptyMessage="No impacted services detected." />
          </div>

          {!hideTestCases ? (
            <Card>
              <CardHeader eyebrow="AI Generated Test Cases" title="Regression coverage recommendations" description="Test scenarios derived from the requirement context and changed files for this repository."
                action={
                  <ExportDropdown formats={[
                    { label: "CSV", fileName: `test-cases-${result.repositoryId}.csv`, mimeType: "text/csv;charset=utf-8", content: () => buildCsvFromTestCases(result.testCases) },
                    { label: "JSON", fileName: `test-cases-${result.repositoryId}.json`, mimeType: "application/json;charset=utf-8", content: () => buildJsonFromTestCases(result.testCases) },
                    { label: "Zephyr Scale", fileName: `test-cases-${result.repositoryId}-zephyr.xls`, mimeType: "application/vnd.ms-excel;charset=utf-8", content: () => buildZephyrExcelFromTestCases(result.testCases) },
                  ] satisfies ExportFormat[]} />
                }
              />
              <div className="mx-6 mb-4">
                <div className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${result.analysisSource.engine === "ai" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"}`}>
                  <span className={`inline-block h-2 w-2 rounded-full ${result.analysisSource.engine === "ai" ? "bg-emerald-500" : "bg-amber-500"}`} />
                  {result.analysisSource.engine === "ai" ? "Powered by AI" : "Unable to generate"}
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{result.analysisSource.reason}</p>
              </div>
              <TestCaseTable testCases={result.testCases} emptyMessage="No confident test cases were generated for this comparison." />
            </Card>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
