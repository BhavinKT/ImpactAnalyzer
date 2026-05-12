"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownToLine, Check, ChevronDown, Copy, Share2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { BranchOption, ComparisonResult } from "@/lib/dashboard-types";

import { copyToClipboard, downloadContent, formatDateTime } from "./helpers";

export type ExportFormat = {
  label: string;
  fileName: string;
  mimeType: string;
  content: () => string;
};

export function ExportDropdown({ formats }: { formats: ExportFormat[] }) {
  const [open, setOpen] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const handleCopy = useCallback(async (idx: number) => {
    const ok = await copyToClipboard(formats[idx].content());
    if (ok) {
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    }
  }, [formats]);

  const handleDownload = useCallback((idx: number) => {
    const f = formats[idx];
    downloadContent(f.content(), f.fileName, f.mimeType);
  }, [formats]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-slate-300"
      >
        <Share2 className="h-4 w-4" />
        Export
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
          {formats.map((f, idx) => (
            <div key={f.label} className="flex items-center justify-between px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-700/50">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{f.label}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleCopy(idx)}
                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-600 dark:hover:text-slate-200"
                  title={`Copy as ${f.label}`}
                >
                  {copiedIdx === idx ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(idx)}
                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-600 dark:hover:text-slate-200"
                  title={`Download as ${f.label}`}
                >
                  <ArrowDownToLine className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function StatTile({ label, value, tone }: { label: string; value: string | number; tone?: "default" | "risk" }) {
  const riskStyles: Record<string, string> = {
    Low: "border-emerald-100 bg-gradient-to-br from-emerald-50 to-white dark:border-emerald-800 dark:from-emerald-900/30 dark:to-slate-800",
    Medium: "border-amber-100 bg-gradient-to-br from-amber-50 to-white dark:border-amber-800 dark:from-amber-900/30 dark:to-slate-800",
    High: "border-rose-100 bg-gradient-to-br from-rose-50 to-white dark:border-rose-800 dark:from-rose-900/30 dark:to-slate-800",
  };
  return (
    <div className={`rounded-2xl border px-4 py-4 shadow-[0_8px_22px_rgba(15,23,42,0.04)] dark:shadow-[0_8px_22px_rgba(0,0,0,0.15)] ${tone === "risk" && typeof value === "string" ? riskStyles[value] ?? "border-slate-200/80 bg-slate-50 dark:border-slate-700 dark:bg-slate-800" : "border-slate-200/80 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">{label}</p>
      {tone === "risk" && typeof value === "string" ? (
        <div className="mt-3"><Badge tone={value as ComparisonResult["riskScore"]}>{value}</Badge></div>
      ) : (
        <div className="mt-2"><p className={`font-semibold text-slate-900 dark:text-slate-100 ${typeof value === "string" ? "break-all text-lg leading-6 xl:text-xl" : "text-2xl"}`}>{value}</p></div>
      )}
    </div>
  );
}

export function BranchIdentityCard({ label, value, icon: Icon, accentClass }: { label: string; value: string; icon: LucideIcon; accentClass: string }) {
  return (
    <div className={`rounded-2xl border px-5 py-5 shadow-[0_10px_28px_rgba(15,23,42,0.05)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.15)] ${accentClass}`}>
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-white/80 p-2 text-slate-600 shadow-sm dark:bg-slate-700/80 dark:text-slate-300"><Icon className="h-4 w-4" /></div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-1 break-all text-xl font-semibold text-slate-900 dark:text-slate-100">{value}</p>
        </div>
      </div>
    </div>
  );
}

export function BranchMetaCard({ branch, manualValue }: { branch: BranchOption | null; manualValue: string }) {
  const isManualOnly = manualValue.trim().length > 0 && !branch;
  const isPrBranch = !!branch && branch.source === "Open pull request";
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 dark:border-slate-700 dark:bg-slate-800/50">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Branch Details</p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{branch?.label || manualValue || "No branch selected"}</p>
        </div>
        {branch?.pullRequestNumber ? <Badge tone="slate">{`PR #${branch.pullRequestNumber}`}</Badge> : null}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {isPrBranch ? (
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">PR Created</p>
            <p className="mt-2 text-sm font-medium text-slate-900 dark:text-slate-100">{formatDateTime(branch?.createdAt ?? null)}</p>
          </div>
        ) : null}
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-800">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">{isPrBranch ? "PR Updated" : "Last Commit"}</p>
          <p className="mt-2 text-sm font-medium text-slate-900 dark:text-slate-100">{formatDateTime(branch?.updatedAt ?? null)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-800">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Source</p>
          <p className="mt-2 text-sm font-medium text-slate-900 dark:text-slate-100">{isManualOnly ? "Manual input" : branch?.source || "Not available"}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-800">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Latest Author</p>
          <p className="mt-2 text-sm font-medium text-slate-900 dark:text-slate-100">{branch?.authorName || branch?.authorLogin || "Not available"}</p>
        </div>
      </div>
      {isManualOnly ? <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Branch details are shown when the branch can be resolved from GitHub.</p> : null}
    </div>
  );
}

export function SectionList({ title, items, emptyMessage }: { title: string; items: string[]; emptyMessage?: string }) {
  return (
    <Card className="h-full">
      <div className="border-b border-slate-100 px-6 py-5 dark:border-slate-700">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      </div>
      <div className="space-y-3 px-6 py-5">
        {items.length > 0 ? (
          items.map((item) => (
            <div key={item} className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/50">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-slate-300 dark:bg-slate-600" />
              <span className="text-sm text-slate-700 dark:text-slate-300">{item}</span>
            </div>
          ))
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
            {emptyMessage ?? `No impacted items detected for ${title.toLowerCase()}.`}
          </div>
        )}
      </div>
    </Card>
  );
}

export function LoadingSkeletonList({ lines = 3, compact = false }: { lines?: number; compact?: boolean }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: lines }).map((_, index) => (
        <div key={`skeleton-${index}`} className={`animate-pulse rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800 ${compact ? "px-4 py-3" : "px-4 py-4"}`}>
          <div className="h-2.5 w-24 rounded-full bg-slate-200 dark:bg-slate-700" />
          <div className={`mt-3 rounded-full bg-slate-200 dark:bg-slate-700 ${index % 2 === 0 ? "w-10/12" : "w-8/12"} ${compact ? "h-3.5" : "h-4"}`} />
        </div>
      ))}
    </div>
  );
}
