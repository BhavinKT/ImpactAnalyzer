"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  FileText,
  GitBranch,
  LoaderCircle,
  Plus,
  SearchCheck,
} from "lucide-react";

import { Card, CardHeader } from "@/components/ui/card";
import type { ComparisonResult, RepositoryOption, SelectOption } from "@/lib/dashboard-types";
import { allowedOrganizations } from "@/lib/runtime-config";

import { ExportDropdown, StatTile } from "../shared/display";
import type { ExportFormat } from "../shared/display";
import { SearchableSelectField, TextareaField } from "../shared/fields";
import { buildCsvFromTestCases, buildJsonFromTestCases, buildZephyrExcelFromTestCases, createEntry, readJsonOrThrow } from "../shared/helpers";
import { CollapsibleRepoResult, ComparisonEntryRow, ContextPreviewCard } from "../shared/panels";
import type { ComparisonEntry, ResolvedContext } from "../shared/types";

export function DashboardV1() {
  const defaultOrganization = allowedOrganizations[0] ?? "";

  const [selectedOrganization, setSelectedOrganization] = useState("");
  const [entries, setEntries] = useState<ComparisonEntry[]>([createEntry()]);
  const [requirementContextInput, setRequirementContextInput] = useState("");
  const [availableRepositories, setAvailableRepositories] = useState<RepositoryOption[]>([]);
  const [activeComparisons, setActiveComparisons] = useState<ComparisonResult[]>([]);
  const [compareAttempted, setCompareAttempted] = useState(false);
  const [isLoadingRepositories, setIsLoadingRepositories] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [repositoryError, setRepositoryError] = useState<string | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [resolvedContext, setResolvedContext] = useState<ResolvedContext | null>(null);
  const [isResolvingContext, setIsResolvingContext] = useState(false);
  const [resolveContextError, setResolveContextError] = useState<string | null>(null);

  const organizationOptions = useMemo<SelectOption[]>(() => allowedOrganizations.map((o) => ({ value: o, label: o })), []);
  const repositoryOptions = useMemo<SelectOption[]>(() => availableRepositories.map((r) => ({ value: r.value, label: r.label })), [availableRepositories]);

  const canCompare = selectedOrganization !== "" && requirementContextInput.trim() !== "" && entries.every((e) => e.repositoryId !== "" && e.baseBranch.trim() !== "" && e.featureBranch !== "");
  const organizationInvalid = compareAttempted && selectedOrganization === "";
  const requirementContextInvalid = compareAttempted && requirementContextInput.trim() === "";

  const updateEntry = useCallback((id: string, patch: Partial<ComparisonEntry>) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }, []);

  const handleOrganizationChange = (value: string) => {
    setRepositoryError(null);
    setCompareError(null);
    setIsLoadingRepositories(value !== "");
    setSelectedOrganization(value);
    setEntries([createEntry()]);
    setRequirementContextInput("");
    setAvailableRepositories([]);
    setActiveComparisons([]);
    setResolvedContext(null);
    setResolveContextError(null);
  };

  const handleRequirementContextChange = (value: string) => {
    setCompareError(null);
    setRequirementContextInput(value);
    setActiveComparisons([]);
    setResolvedContext(null);
    setResolveContextError(null);
  };

  const handleVerifyContext = async () => {
    const trimmed = requirementContextInput.trim();
    if (!trimmed) return;
    setIsResolvingContext(true);
    setResolvedContext(null);
    setResolveContextError(null);
    try {
      const response = await fetch("/api/resolve-context", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requirementContextInput: trimmed }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Unable to resolve context.");
      setResolvedContext(payload.resolved as ResolvedContext);
    } catch (error) {
      setResolveContextError(error instanceof Error ? error.message : "Unable to resolve context.");
    } finally {
      setIsResolvingContext(false);
    }
  };

  const addEntry = () => { setEntries((prev) => [...prev, createEntry()]); setActiveComparisons([]); };
  const removeEntry = (id: string) => { setEntries((prev) => { const next = prev.filter((e) => e.id !== id); return next.length === 0 ? [createEntry()] : next; }); setActiveComparisons([]); };

  useEffect(() => {
    if (selectedOrganization || !defaultOrganization) return;
    setIsLoadingRepositories(true);
    setSelectedOrganization(defaultOrganization);
  }, [defaultOrganization, selectedOrganization]);

  useEffect(() => {
    if (!selectedOrganization) return;
    const controller = new AbortController();
    async function loadRepositories() {
      setIsLoadingRepositories(true);
      setRepositoryError(null);
      try {
        const response = await fetch(`/api/repositories?org=${encodeURIComponent(selectedOrganization)}`, { signal: controller.signal, cache: "no-store" });
        const payload = await readJsonOrThrow<{ repositories: RepositoryOption[] }>(response);
        setAvailableRepositories(payload.repositories);
      } catch (error) {
        if (controller.signal.aborted) return;
        setAvailableRepositories([]);
        setRepositoryError(error instanceof Error ? error.message : "Unable to fetch repositories.");
      } finally {
        if (!controller.signal.aborted) setIsLoadingRepositories(false);
      }
    }
    loadRepositories();
    return () => controller.abort();
  }, [selectedOrganization]);

  const handleCompare = async () => {
    setCompareAttempted(true);
    setCompareError(null);
    if (!canCompare) return;
    setIsComparing(true);
    setActiveComparisons([]);
    try {
      const promises = entries.map(async (entry) => {
        const bo = entry.availableBranches.find((b) => b.value === entry.featureBranch);
        const body: Record<string, unknown> = {
          organization: selectedOrganization,
          repository: entry.repositoryId,
          baseBranch: entry.baseBranch.trim(),
          featureBranch: entry.featureBranch.trim(),
          featureBranchCompareRef: bo?.compareRef ?? entry.featureBranch.trim(),
          requirementContextInput: requirementContextInput.trim(),
        };
        const response = await fetch("/api/compare", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        return (await readJsonOrThrow<{ result: ComparisonResult }>(response)).result;
      });
      const results = await Promise.allSettled(promises);
      const successful: ComparisonResult[] = [];
      const errors: string[] = [];
      for (let i = 0; i < results.length; i++) {
        const r = results[i];
        if (r.status === "fulfilled") successful.push(r.value);
        else errors.push(`${entries[i].repositoryId}: ${r.reason instanceof Error ? r.reason.message : "Failed"}`);
      }
      setActiveComparisons(successful);
      if (errors.length > 0) setCompareError(errors.join(" | "));
      setCompareAttempted(false);
    } catch (error) {
      setActiveComparisons([]);
      setCompareError(error instanceof Error ? error.message : "Unable to compare the selected branches.");
    } finally {
      setIsComparing(false);
    }
  };

  const allTestCases = useMemo(() => activeComparisons.flatMap((r) => r.testCases), [activeComparisons]);

  const totalFilesChanged = activeComparisons.reduce((sum, r) => sum + r.filesChanged, 0);
  const totalTestCases = activeComparisons.reduce((sum, r) => sum + r.testCases.length, 0);
  const overallRisk = activeComparisons.some((r) => r.riskScore === "High") ? "High" : activeComparisons.some((r) => r.riskScore === "Medium") ? "Medium" : "Low";

  return (
    <div className="flex flex-col gap-6">
      <Card className="border-slate-200/90 bg-white/95 shadow-[0_18px_48px_rgba(15,23,42,0.08)] dark:border-slate-700/90 dark:bg-slate-800/95">
        <CardHeader eyebrow="Branch Selection" title="Repository Selection Panel" description="Select an organization, then add one or more repositories to compare." />

        <div className="px-6 py-4">
          <SearchableSelectField label="Organization" value={selectedOrganization} onChange={handleOrganizationChange} options={organizationOptions} placeholder="Select organization" searchPlaceholder="Search organizations" icon={Building2} invalid={organizationInvalid} helperText={organizationInvalid ? "Organization is required" : repositoryError ? repositoryError : undefined} />
        </div>

        <div className="space-y-4 px-6 py-2">
          {entries.map((entry, index) => (
            <ComparisonEntryRow
              key={entry.id} entry={entry} entryIndex={index} totalEntries={entries.length}
              organization={selectedOrganization} repositoryOptions={repositoryOptions}
              allRepositories={availableRepositories} isLoadingRepositories={isLoadingRepositories}
              compareAttempted={compareAttempted} onUpdate={updateEntry} onRemove={removeEntry}
            />
          ))}
          <button type="button" onClick={addEntry} disabled={!selectedOrganization} className="inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:bg-slate-700">
            <Plus className="h-4 w-4" />Add Repository
          </button>
        </div>

        <div className="px-6 pb-6 pt-4">
          <TextareaField label="Requirement Context" value={requirementContextInput} onChange={handleRequirementContextChange} placeholder="Paste a Jira ticket link, Confluence page link, or describe the requirement." icon={FileText} invalid={requirementContextInvalid} helperText={requirementContextInvalid ? "Requirement context is required" : "Paste a Jira/Confluence link and click Verify to preview what the tool reads."} />
          <div className="mt-3 flex items-center gap-3">
            <button type="button" onClick={handleVerifyContext} disabled={requirementContextInput.trim() === "" || isResolvingContext} className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-sky-800 dark:bg-sky-900/30 dark:text-sky-400 dark:hover:bg-sky-900/50">{isResolvingContext ? "Verifying..." : "Verify Context"}</button>
            <span className="text-xs text-slate-500 dark:text-slate-400">Check what the tool reads from your Jira/Confluence link before comparing.</span>
          </div>
          {resolveContextError ? <p className="mt-2 text-sm text-rose-600 dark:text-rose-400">{resolveContextError}</p> : null}
          <ContextPreviewCard resolved={resolvedContext} isLoading={isResolvingContext} />
        </div>

        <div className="px-6 pb-6">
          {compareError ? <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">{compareError}</div> : null}
          <button type="button" onClick={handleCompare} disabled={isComparing} aria-disabled={!canCompare} className={`inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold text-white transition xl:w-72 ${isComparing ? "cursor-not-allowed bg-slate-400 dark:bg-slate-600" : canCompare ? "bg-slate-950 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500" : "bg-slate-400 hover:bg-slate-500 dark:bg-slate-600 dark:hover:bg-slate-500"}`}>
            {isComparing ? (<><LoaderCircle className="h-4 w-4 animate-spin" />Analyzing {entries.length} repo{entries.length > 1 ? "s" : ""}...</>) : (<><GitBranch className="h-4 w-4" />Compare Changes</>)}
          </button>
        </div>
      </Card>

      {isComparing ? (
        <Card>
          <div className="flex flex-col items-center justify-center gap-5 px-6 py-16 text-center">
            <div className="rounded-full bg-sky-100 p-4 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400"><LoaderCircle className="h-8 w-8 animate-spin" /></div>
            <div className="space-y-2">
              <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">AI impact analysis in progress</h2>
              <p className="max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Comparing {entries.length} repositor{entries.length > 1 ? "ies" : "y"} in parallel, identifying dependent modules, and generating suggested QA coverage.</p>
            </div>
          </div>
        </Card>
      ) : activeComparisons.length > 0 ? (
        <>
          {activeComparisons.length > 1 ? (
            <Card>
              <CardHeader eyebrow="Combined Summary" title={`${activeComparisons.length} repositories analyzed`} description="Aggregate overview across all selected repositories."
                action={
                  <ExportDropdown formats={[
                    { label: "CSV", fileName: "test-cases-all.csv", mimeType: "text/csv;charset=utf-8", content: () => buildCsvFromTestCases(allTestCases) },
                    { label: "JSON", fileName: "test-cases-all.json", mimeType: "application/json;charset=utf-8", content: () => buildJsonFromTestCases(allTestCases) },
                    { label: "Zephyr Scale", fileName: "test-cases-zephyr.xls", mimeType: "application/vnd.ms-excel;charset=utf-8", content: () => buildZephyrExcelFromTestCases(allTestCases) },
                  ] satisfies ExportFormat[]} />
                }
              />
              <div className="grid gap-4 px-6 py-6 sm:grid-cols-2 xl:grid-cols-4">
                <StatTile label="Repositories" value={activeComparisons.length} />
                <StatTile label="Total Files Changed" value={totalFilesChanged} />
                <StatTile label="Total Test Cases" value={totalTestCases} />
                <StatTile label="Overall Risk" value={overallRisk} tone="risk" />
              </div>
            </Card>
          ) : null}

          {activeComparisons.map((result, index) => (
            <CollapsibleRepoResult key={result.repositoryId} result={result} defaultOpen={activeComparisons.length === 1 || index === 0} />
          ))}
        </>
      ) : (
        <Card>
          <div className="flex flex-col items-center justify-center gap-5 px-6 py-16 text-center">
            <div className="rounded-full bg-slate-100 p-4 text-slate-700 dark:bg-slate-700 dark:text-slate-300"><SearchCheck className="h-8 w-8" /></div>
            <div className="space-y-2">
              <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">No comparison results yet</h2>
              <p className="max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Select an organization, add repositories with their branches, provide requirement context, then click <span className="font-semibold">Compare Changes</span>.</p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
