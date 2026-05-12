"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  GitBranch,
  LoaderCircle,
  Plus,
  SearchCheck,
  Upload,
  X,
} from "lucide-react";

import { Card, CardHeader } from "@/components/ui/card";
import type {
  ComparisonResult,
  ImportedTestCase,
  PrdTestResult,
  RepositoryOption,
  SelectOption,
} from "@/lib/dashboard-types";
import { allowedOrganizations } from "@/lib/runtime-config";

import { ExportDropdown, StatTile } from "../shared/display";
import type { ExportFormat } from "../shared/display";
import { ContextSourceBuilder, SearchableSelectField } from "../shared/fields";
import {
  addRecentBranch,
  buildCsvFromTestCases,
  buildJsonFromTestCases,
  buildUnifiedTestCaseRows,
  buildZephyrExcelFromTestCases,
  createEntry,
  parseCsvTestCases,
  parseJsonTestCases,
  readJsonOrThrow,
} from "../shared/helpers";
import { CollapsibleRepoResult, ComparisonEntryRow, ContextPreviewCard } from "../shared/panels";
import { TestCaseTable, UnifiedTestCaseSummary } from "../shared/tables";
import type { ComparisonEntry, ResolvedContext } from "../shared/types";

export function DashboardV2() {
  const defaultOrganization = allowedOrganizations[0] ?? "";

  const [activeTab, setActiveTab] = useState<"generate" | "compare">("generate");

  /* ---- Tab 1: PRD Generation ---- */
  const [prdContextInput, setPrdContextInput] = useState("");
  const [prdResult, setPrdResult] = useState<PrdTestResult | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generateAttempted, setGenerateAttempted] = useState(false);
  const [prdResolvedContext, setPrdResolvedContext] = useState<ResolvedContext | null>(null);
  const [isPrdResolvingContext, setIsPrdResolvingContext] = useState(false);
  const [prdResolveContextError, setPrdResolveContextError] = useState<string | null>(null);

  /* ---- Tab 2: Branch Comparison ---- */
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
  const [importedTestCases, setImportedTestCases] = useState<ImportedTestCase[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const organizationOptions = useMemo<SelectOption[]>(() => allowedOrganizations.map((o) => ({ value: o, label: o })), []);
  const repositoryOptions = useMemo<SelectOption[]>(() => availableRepositories.map((r) => ({ value: r.value, label: r.label })), [availableRepositories]);

  const canCompare = selectedOrganization !== "" && requirementContextInput.trim() !== "" && entries.every((e) => e.repositoryId !== "" && e.baseBranch.trim() !== "" && e.featureBranch !== "");
  const organizationInvalid = compareAttempted && selectedOrganization === "";
  const requirementContextInvalid = compareAttempted && requirementContextInput.trim() === "";
  const prdContextInvalid = generateAttempted && prdContextInput.trim() === "";

  const updateEntry = useCallback((id: string, patch: Partial<ComparisonEntry>) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }, []);

  /* ---- Handlers ---- */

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

  const handlePrdVerifyContext = async () => {
    const trimmed = prdContextInput.trim();
    if (!trimmed) return;
    setIsPrdResolvingContext(true);
    setPrdResolvedContext(null);
    setPrdResolveContextError(null);
    try {
      const response = await fetch("/api/resolve-context", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requirementContextInput: trimmed }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Unable to resolve context.");
      setPrdResolvedContext(payload.resolved as ResolvedContext);
    } catch (error) {
      setPrdResolveContextError(error instanceof Error ? error.message : "Unable to resolve context.");
    } finally {
      setIsPrdResolvingContext(false);
    }
  };

  const handleGenerate = async () => {
    setGenerateAttempted(true);
    setGenerateError(null);
    if (!prdContextInput.trim()) return;
    setIsGenerating(true);
    setPrdResult(null);
    try {
      const response = await fetch("/api/generate-testcases", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requirementContextInput: prdContextInput.trim() }) });
      const payload = await readJsonOrThrow<{ result: PrdTestResult }>(response);
      setPrdResult(payload.result);
      setGenerateAttempted(false);
    } catch (error) {
      setPrdResult(null);
      setGenerateError(error instanceof Error ? error.message : "Unable to generate test cases.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    try {
      const parsed = file.name.endsWith(".json") ? parseJsonTestCases(text) : parseCsvTestCases(text);
      if (parsed.length === 0) throw new Error("No valid test cases found in the file.");
      setImportedTestCases(parsed);
    } catch (err) {
      setCompareError(`Import failed: ${err instanceof Error ? err.message : "Invalid file format."}`);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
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
        if (importedTestCases.length > 0) body.importedTestCases = importedTestCases;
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
      for (const entry of entries) {
        if (entry.featureBranch) addRecentBranch(selectedOrganization, entry.repositoryId, entry.featureBranch);
      }
      if (errors.length > 0) setCompareError(errors.join(" | "));
      setCompareAttempted(false);
    } catch (error) {
      setActiveComparisons([]);
      setCompareError(error instanceof Error ? error.message : "Unable to compare the selected branches.");
    } finally {
      setIsComparing(false);
    }
  };


  const totalFilesChanged = activeComparisons.reduce((sum, r) => sum + r.filesChanged, 0);
  const totalTestCases = activeComparisons.reduce((sum, r) => sum + r.testCases.length, 0);
  const overallRisk = activeComparisons.some((r) => r.riskScore === "High") ? "High" : activeComparisons.some((r) => r.riskScore === "Medium") ? "Medium" : "Low";
  const unifiedRows = useMemo(() => buildUnifiedTestCaseRows(activeComparisons, importedTestCases), [activeComparisons, importedTestCases]);

  const tabs = [
    { id: "generate" as const, label: "Generate Test Cases", icon: ClipboardList },
    { id: "compare" as const, label: "Branch Impact Analysis", icon: GitBranch },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Tab Navigation */}
      <div className="flex gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        {tabs.map((tab) => (
          <button
            key={tab.id} type="button" onClick={() => setActiveTab(tab.id)}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${activeTab === tab.id ? "bg-slate-950 text-white shadow-md dark:bg-sky-600" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200"}`}
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Generate Test Cases */}
      {activeTab === "generate" ? (
        <>
          <Card className="border-slate-200/90 bg-white/95 shadow-[0_18px_48px_rgba(15,23,42,0.08)] dark:border-slate-700/90 dark:bg-slate-800/95">
            <CardHeader eyebrow="PRD-Based Generation" title="Generate Test Cases from Requirement" description="Paste a Jira ticket, Confluence page, or requirement description. AI will generate comprehensive test cases across Functional, UI, Negative, Positive, E2E, and Security categories." />
            <div className="px-6 pb-6 pt-2">
              <ContextSourceBuilder value={prdContextInput} onChange={(v) => { setPrdContextInput(v); setPrdResult(null); setGenerateError(null); setPrdResolvedContext(null); setPrdResolveContextError(null); }} invalid={prdContextInvalid} helperText={prdContextInvalid ? "At least one context source is required" : "Add one or more sources. Combining Jira + Confluence + grooming notes yields the best test cases."} />
              <div className="mt-3 flex items-center gap-3">
                <button type="button" onClick={handlePrdVerifyContext} disabled={prdContextInput.trim() === "" || isPrdResolvingContext} className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-sky-800 dark:bg-sky-900/30 dark:text-sky-400 dark:hover:bg-sky-900/50">{isPrdResolvingContext ? "Verifying..." : "Verify Context"}</button>
                <span className="text-xs text-slate-500 dark:text-slate-400">Preview what the tool reads from your link before generating.</span>
              </div>
              {prdResolveContextError ? <p className="mt-2 text-sm text-rose-600 dark:text-rose-400">{prdResolveContextError}</p> : null}
              <ContextPreviewCard resolved={prdResolvedContext} isLoading={isPrdResolvingContext} />
            </div>
            <div className="px-6 pb-6">
              {generateError ? <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">{generateError}</div> : null}
              <button type="button" onClick={handleGenerate} disabled={isGenerating} aria-disabled={!prdContextInput.trim()} className={`inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold text-white transition xl:w-72 ${isGenerating ? "cursor-not-allowed bg-slate-400 dark:bg-slate-600" : prdContextInput.trim() ? "bg-slate-950 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500" : "bg-slate-400 hover:bg-slate-500 dark:bg-slate-600 dark:hover:bg-slate-500"}`}>
                {isGenerating ? (<><LoaderCircle className="h-4 w-4 animate-spin" />Generating test cases...</>) : (<><ClipboardList className="h-4 w-4" />Generate Test Cases</>)}
              </button>
            </div>
          </Card>

          {isGenerating ? (
            <Card>
              <div className="flex flex-col items-center justify-center gap-5 px-6 py-16 text-center">
                <div className="rounded-full bg-sky-100 p-4 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400"><LoaderCircle className="h-8 w-8 animate-spin" /></div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Generating comprehensive test cases</h2>
                  <p className="max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Analyzing the requirement context and generating test cases across Functional, UI, Negative, Positive, E2E, and Security categories.</p>
                </div>
              </div>
            </Card>
          ) : prdResult ? (
            <Card>
              <CardHeader
                eyebrow="Generated Test Cases"
                title={`${prdResult.testCases.length} test cases generated`}
                description={`Source: ${prdResult.requirementContext.displayLabel}`}
                action={
                  <ExportDropdown formats={[
                    { label: "CSV", fileName: "prd-test-cases.csv", mimeType: "text/csv;charset=utf-8", content: () => buildCsvFromTestCases(prdResult.testCases) },
                    { label: "JSON", fileName: "prd-test-cases.json", mimeType: "application/json;charset=utf-8", content: () => buildJsonFromTestCases(prdResult.testCases) },
                    { label: "Zephyr Scale", fileName: "prd-test-cases-zephyr.xls", mimeType: "application/vnd.ms-excel;charset=utf-8", content: () => { const jk = prdContextInput.match(/[A-Z][A-Z0-9]+-\d+/); return buildZephyrExcelFromTestCases(prdResult.testCases, jk?.[0]); } },
                  ] satisfies ExportFormat[]} />
                }
              />
              <div className="mx-6 mb-4">
                <div className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${prdResult.analysisSource.engine === "ai" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"}`}>
                  <span className={`inline-block h-2 w-2 rounded-full ${prdResult.analysisSource.engine === "ai" ? "bg-emerald-500" : "bg-amber-500"}`} />
                  {prdResult.analysisSource.engine === "ai" ? "Powered by AI" : "Rule-based Fallback"}
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{prdResult.analysisSource.reason}</p>
              </div>
              {prdResult.requirementContext.warnings.length > 0 ? (
                <div className="mx-6 mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">{prdResult.requirementContext.warnings.join(" ")}</div>
              ) : null}
              <TestCaseTable testCases={prdResult.testCases} emptyMessage="No test cases were generated. Try providing more detailed requirements." />
            </Card>
          ) : (
            <Card>
              <div className="flex flex-col items-center justify-center gap-5 px-6 py-16 text-center">
                <div className="rounded-full bg-slate-100 p-4 text-slate-700 dark:bg-slate-700 dark:text-slate-300"><ClipboardList className="h-8 w-8" /></div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">No test cases generated yet</h2>
                  <p className="max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Paste your Jira ticket, Confluence page, or requirement description above and click <span className="font-semibold">Generate Test Cases</span> to create comprehensive QA coverage.</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">After reviewing, export to CSV/JSON and import in the Branch Impact Analysis tab to verify coverage against code changes.</p>
                </div>
              </div>
            </Card>
          )}
        </>
      ) : null}

      {/* Tab 2: Branch Impact Analysis */}
      {activeTab === "compare" ? (
        <>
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
              <ContextSourceBuilder value={requirementContextInput} onChange={handleRequirementContextChange} invalid={requirementContextInvalid} helperText={requirementContextInvalid ? "At least one context source is required" : "Add Jira tickets, Confluence pages, or grooming notes. Click Verify to preview."} />
              <div className="mt-3 flex items-center gap-3">
                <button type="button" onClick={handleVerifyContext} disabled={requirementContextInput.trim() === "" || isResolvingContext} className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-sky-800 dark:bg-sky-900/30 dark:text-sky-400 dark:hover:bg-sky-900/50">{isResolvingContext ? "Verifying..." : "Verify Context"}</button>
                <span className="text-xs text-slate-500 dark:text-slate-400">Check what the tool reads from your Jira/Confluence link before comparing.</span>
              </div>
              {resolveContextError ? <p className="mt-2 text-sm text-rose-600 dark:text-rose-400">{resolveContextError}</p> : null}
              <ContextPreviewCard resolved={resolvedContext} isLoading={isResolvingContext} />
            </div>

            {/* Import Test Cases Section */}
            <div className="border-t border-slate-100 px-6 pb-6 pt-4 dark:border-slate-700">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:bg-slate-700 dark:text-slate-400">
                  <Upload className="h-3.5 w-3.5" />Import Test Cases (Optional)
                </span>
                {importedTestCases.length > 0 ? (
                  <div className="flex items-center gap-2">
                    <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      {importedTestCases.length} test case{importedTestCases.length !== 1 ? "s" : ""} imported
                    </div>
                    <button type="button" onClick={() => setImportedTestCases([])} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-300">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : null}
              </div>
              {importedTestCases.length === 0 ? (
                <div className="mt-3">
                  <input ref={fileInputRef} type="file" accept=".csv,.json" onChange={handleFileImport} className="hidden" />
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-slate-400 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:bg-slate-700">
                    <Upload className="h-4 w-4" />Import CSV or JSON
                  </button>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Import test cases exported from the Generate tab. AI will verify which are covered by the code changes.</p>
                </div>
              ) : null}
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
                  <p className="max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Comparing {entries.length} repositor{entries.length > 1 ? "ies" : "y"} in parallel, identifying dependent modules, and generating suggested QA coverage.{importedTestCases.length > 0 ? ` Also verifying ${importedTestCases.length} imported test case${importedTestCases.length > 1 ? "s" : ""}.` : ""}</p>
                </div>
              </div>
            </Card>
          ) : activeComparisons.length > 0 ? (
            <>
              {activeComparisons.length > 1 ? (
                <Card>
                  <CardHeader eyebrow="Combined Summary" title={`${activeComparisons.length} repositories analyzed`} description="Aggregate overview across all selected repositories."
                    action={
                      <ExportDropdown formats={(() => { const jiraMatch = requirementContextInput.match(/[A-Z][A-Z0-9]+-\d+/); const jiraKey = jiraMatch ? jiraMatch[0] : undefined; const getAllTc = () => unifiedRows.length > 0 ? unifiedRows.map((r) => ({ id: r.id, scenario: r.scenario, priority: r.priority, category: r.category, source: (r.source === "QA Uploaded" ? "PRD" : "AI Suggested") as const })) : activeComparisons.flatMap((r) => r.testCases); return [
                        { label: "CSV", fileName: "test-cases-all.csv", mimeType: "text/csv;charset=utf-8", content: () => buildCsvFromTestCases(getAllTc()) },
                        { label: "JSON", fileName: "test-cases-all.json", mimeType: "application/json;charset=utf-8", content: () => buildJsonFromTestCases(getAllTc()) },
                        { label: "Zephyr Scale", fileName: "test-cases-zephyr.xls", mimeType: "application/vnd.ms-excel;charset=utf-8", content: () => buildZephyrExcelFromTestCases(getAllTc(), jiraKey) },
                      ] satisfies ExportFormat[]; })()} />
                    }
                  />
                  <div className="grid gap-4 px-6 py-6 sm:grid-cols-2 xl:grid-cols-4">
                    <StatTile label="Repositories" value={activeComparisons.length} />
                    <StatTile label="Total Files Changed" value={totalFilesChanged} />
                    <StatTile label="Total Test Cases" value={unifiedRows.length > 0 ? unifiedRows.length : totalTestCases} />
                    <StatTile label="Overall Risk" value={overallRisk} tone="risk" />
                  </div>
                </Card>
              ) : null}

              {unifiedRows.length > 0 ? <UnifiedTestCaseSummary rows={unifiedRows} jiraKey={requirementContextInput.match(/[A-Z][A-Z0-9]+-\d+/)?.[0]} /> : null}

              {activeComparisons.map((result, index) => (
                <CollapsibleRepoResult key={result.repositoryId} result={result} defaultOpen={activeComparisons.length === 1 || index === 0} hideTestCases={unifiedRows.length > 0} />
              ))}
            </>
          ) : (
            <Card>
              <div className="flex flex-col items-center justify-center gap-5 px-6 py-16 text-center">
                <div className="rounded-full bg-slate-100 p-4 text-slate-700 dark:bg-slate-700 dark:text-slate-300"><SearchCheck className="h-8 w-8" /></div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">No comparison results yet</h2>
                  <p className="max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Select an organization, add repositories with their branches, provide requirement context, then click <span className="font-semibold">Compare Changes</span>.</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Optionally import test cases from the Generate tab to verify their coverage against code changes.</p>
                </div>
              </div>
            </Card>
          )}
        </>
      ) : null}
    </div>
  );
}
