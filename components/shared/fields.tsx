"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { BookOpen, ChevronDown, FileText, Link2, LoaderCircle, Pen, Plus, Search, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { SelectOption } from "@/lib/dashboard-types";

function LoadingSkeletonList({ lines = 3, compact = false }: { lines?: number; compact?: boolean }) {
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

export function SearchableSelectField({
  label, value, onChange, options, placeholder, searchPlaceholder, icon: Icon,
  emptyText = "No options available", locked = false, isLoading = false,
  helperText, loadingText, shouldFocus = false, invalid = false, onLockedInteract,
  groupedOptions = false,
}: {
  label: string; value: string; onChange: (value: string) => void; options: (SelectOption & { group?: string })[];
  placeholder: string; searchPlaceholder: string; icon: LucideIcon; emptyText?: string;
  locked?: boolean; isLoading?: boolean; helperText?: string; loadingText?: string;
  shouldFocus?: boolean; invalid?: boolean; onLockedInteract?: () => void;
  groupedOptions?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const selectedOption = useMemo(() => options.find((o) => o.value === value) ?? null, [options, value]);
  const filteredOptions = useMemo(() => {
    if (!searchTerm.trim()) return options;
    const query = searchTerm.trim().toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(query) || o.value.toLowerCase().includes(query));
  }, [options, searchTerm]);

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => { if (shouldFocus && !locked && !isLoading) triggerRef.current?.focus(); }, [locked, isLoading, shouldFocus]);
  useEffect(() => { if (isOpen) searchInputRef.current?.focus(); }, [isOpen]);

  let lastGroup: string | undefined;

  return (
    <div className="space-y-2.5" ref={containerRef}>
      <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${invalid ? "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400" : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400"}`}>
        <Icon className="h-3.5 w-3.5" />{label}
      </span>
      <div className="relative">
        <button
          type="button" ref={triggerRef} aria-disabled={locked || isLoading}
          onClick={() => { if (isLoading) return; if (locked) { onLockedInteract?.(); return; } setIsOpen((o) => !o); }}
          className={`flex h-14 w-full items-center justify-between rounded-2xl border bg-white px-4 text-left shadow-[0_10px_28px_rgba(15,23,42,0.06)] outline-none transition dark:bg-slate-800 dark:shadow-[0_10px_28px_rgba(0,0,0,0.2)] ${invalid ? "border-rose-300 focus:border-rose-500 focus:ring-4 focus:ring-rose-100 hover:border-rose-400 dark:border-rose-700 dark:focus:ring-rose-900/40" : locked || isLoading ? "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400" : "border-slate-200 hover:border-slate-300 focus:border-sky-500 focus:ring-4 focus:ring-sky-100 dark:border-slate-700 dark:hover:border-slate-600 dark:focus:ring-sky-900/40"}`}
        >
          <span className={`truncate pr-3 text-sm font-medium ${value ? "text-slate-900 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"}`}>
            {isLoading ? "Loading..." : selectedOption?.label || (options.length > 0 ? placeholder : emptyText)}
          </span>
          <span className="ml-3 text-slate-400">
            {isLoading ? <LoaderCircle className="h-4 w-4 animate-spin text-sky-600" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>
        {isOpen && !locked && !isLoading ? (
          <div className="absolute z-20 mt-2 w-full rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_20px_45px_rgba(15,23,42,0.12)] dark:border-slate-700 dark:bg-slate-800 dark:shadow-[0_20px_45px_rgba(0,0,0,0.4)]">
            <div className="relative">
              <input ref={searchInputRef} value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder={searchPlaceholder} className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-10 pr-3 text-sm font-medium text-slate-900 outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-sky-900/40" />
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400"><Search className="h-4 w-4" /></div>
            </div>
            <div className="mt-3 max-h-56 space-y-1 overflow-y-auto">
              {filteredOptions.length > 0 ? filteredOptions.map((o) => {
                const grp = (o as { group?: string }).group;
                const showHeader = groupedOptions && grp && grp !== lastGroup;
                if (showHeader) lastGroup = grp;
                return (
                  <div key={o.value}>
                    {showHeader ? (
                      <div className="mb-1 mt-2 flex items-center gap-2 px-3 first:mt-0">
                        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-600 dark:text-sky-400">{grp}</span>
                        <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                      </div>
                    ) : groupedOptions && lastGroup && !grp && lastGroup !== "__all__" ? (() => { lastGroup = "__all__"; return (
                      <div className="mb-1 mt-2 flex items-center gap-2 px-3">
                        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">All Branches</span>
                        <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                      </div>
                    ); })() : null}
                    <button type="button" onClick={() => { onChange(o.value); setSearchTerm(""); setIsOpen(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition ${value === o.value ? "bg-sky-50 font-semibold text-sky-700 dark:bg-sky-900/30 dark:text-sky-400" : "text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
                      <span className="truncate">{o.label}</span>
                    </button>
                  </div>
                );
              }) : (
                <div className="rounded-xl bg-slate-50 px-3 py-3 text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400">{emptyText}</div>
              )}
            </div>
          </div>
        ) : null}
      </div>
      {isLoading ? <LoadingSkeletonList /> : null}
      {isLoading && loadingText ? <p className="text-xs text-slate-500 dark:text-slate-400">{loadingText}</p> : null}
      {helperText ? <p className={`text-xs ${invalid ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-slate-400"}`}>{helperText}</p> : null}
    </div>
  );
}

export function TextInputField({
  label, value, onChange, placeholder, icon: Icon, locked = false, invalid = false,
  helperText, onLockedInteract, shouldFocus = false,
}: {
  label: string; value: string; onChange: (value: string) => void; placeholder: string;
  icon: LucideIcon; locked?: boolean; invalid?: boolean; helperText?: string;
  onLockedInteract?: () => void; shouldFocus?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => { if (shouldFocus && !locked) inputRef.current?.focus(); }, [locked, shouldFocus]);

  return (
    <div className="space-y-2.5">
      <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${invalid ? "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400" : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400"}`}>
        <Icon className="h-3.5 w-3.5" />{label}
      </span>
      <div className="relative">
        <input ref={inputRef} value={value} onChange={(e) => onChange(e.target.value)} onClick={() => { if (locked) onLockedInteract?.(); }} placeholder={placeholder} readOnly={locked} className={`h-14 w-full rounded-2xl border bg-white px-4 text-sm font-medium text-slate-900 shadow-[0_10px_28px_rgba(15,23,42,0.06)] outline-none transition placeholder:text-slate-500 dark:bg-slate-800 dark:text-slate-100 dark:shadow-[0_10px_28px_rgba(0,0,0,0.2)] dark:placeholder:text-slate-500 ${invalid ? "border-rose-300 focus:border-rose-500 focus:ring-4 focus:ring-rose-100 dark:border-rose-700 dark:focus:ring-rose-900/40" : locked ? "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400" : "border-slate-200 focus:border-sky-500 focus:ring-4 focus:ring-sky-100 dark:border-slate-700 dark:focus:ring-sky-900/40"}`} />
      </div>
      {helperText ? <p className={`text-xs ${invalid ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-slate-400"}`}>{helperText}</p> : null}
    </div>
  );
}

export function ComboBoxField({
  label, value, onChange, suggestions, placeholder, icon: Icon, invalid = false, helperText,
}: {
  label: string; value: string; onChange: (value: string) => void; suggestions: string[];
  placeholder: string; icon: LucideIcon; invalid?: boolean; helperText?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    if (!value.trim()) return suggestions;
    const q = value.trim().toLowerCase();
    return suggestions.filter((s) => s.toLowerCase().includes(q));
  }, [suggestions, value]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div className="space-y-2.5" ref={containerRef}>
      <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${invalid ? "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400" : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400"}`}>
        <Icon className="h-3.5 w-3.5" />{label}
      </span>
      <div className="relative">
        <input
          ref={inputRef} value={value}
          onChange={(e) => { onChange(e.target.value); setIsOpen(true); }}
          onFocus={() => setIsOpen(true)} placeholder={placeholder}
          className={`h-14 w-full rounded-2xl border bg-white px-4 pr-10 text-sm font-medium text-slate-900 shadow-[0_10px_28px_rgba(15,23,42,0.06)] outline-none transition placeholder:text-slate-500 dark:bg-slate-800 dark:text-slate-100 dark:shadow-[0_10px_28px_rgba(0,0,0,0.2)] dark:placeholder:text-slate-500 ${invalid ? "border-rose-300 focus:border-rose-500 focus:ring-4 focus:ring-rose-100 dark:border-rose-700 dark:focus:ring-rose-900/40" : "border-slate-200 focus:border-sky-500 focus:ring-4 focus:ring-sky-100 dark:border-slate-700 dark:focus:ring-sky-900/40"}`}
        />
        <button type="button" onClick={() => { setIsOpen((o) => !o); inputRef.current?.focus(); }} className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
          <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
        </button>
        {isOpen && filtered.length > 0 ? (
          <div className="absolute z-20 mt-2 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_20px_45px_rgba(15,23,42,0.12)] dark:border-slate-700 dark:bg-slate-800 dark:shadow-[0_20px_45px_rgba(0,0,0,0.4)]">
            <div className="max-h-48 space-y-1 overflow-y-auto">
              {filtered.map((s) => (
                <button key={s} type="button" onClick={() => { onChange(s); setIsOpen(false); }} className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-sm transition ${value === s ? "bg-sky-50 font-semibold text-sky-700 dark:bg-sky-900/30 dark:text-sky-400" : "text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      {helperText ? <p className={`text-xs ${invalid ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-slate-400"}`}>{helperText}</p> : null}
    </div>
  );
}

export function TextareaField({
  label, value, onChange, placeholder, icon: Icon, invalid = false, helperText,
}: {
  label: string; value: string; onChange: (value: string) => void; placeholder: string;
  icon: LucideIcon; invalid?: boolean; helperText?: string;
}) {
  return (
    <div className="space-y-2.5">
      <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${invalid ? "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400" : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400"}`}>
        <Icon className="h-3.5 w-3.5" />{label}
      </span>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={4} className={`w-full resize-y rounded-2xl border bg-white px-4 py-3 text-sm font-medium text-slate-900 shadow-[0_10px_28px_rgba(15,23,42,0.06)] outline-none transition placeholder:text-slate-500 dark:bg-slate-800 dark:text-slate-100 dark:shadow-[0_10px_28px_rgba(0,0,0,0.2)] dark:placeholder:text-slate-500 ${invalid ? "border-rose-300 focus:border-rose-500 focus:ring-4 focus:ring-rose-100 dark:border-rose-700 dark:focus:ring-rose-900/40" : "border-slate-200 focus:border-sky-500 focus:ring-4 focus:ring-sky-100 dark:border-slate-700 dark:focus:ring-sky-900/40"}`} />
      {helperText ? <p className={`text-xs ${invalid ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-slate-400"}`}>{helperText}</p> : null}
    </div>
  );
}

export function FlexibleSelectionField({
  manualMode, onManualModeChange, manualPlaceholder, toggleManualLabel, toggleSuggestedLabel, groupedOptions, ...props
}: ComponentProps<typeof SearchableSelectField> & {
  manualMode: boolean; onManualModeChange: (v: boolean) => void;
  manualPlaceholder: string; toggleManualLabel: string; toggleSuggestedLabel: string;
  groupedOptions?: boolean;
}) {
  return (
    <div>
      {manualMode ? (
        <TextInputField label={props.label} value={props.value} onChange={props.onChange} placeholder={manualPlaceholder} icon={props.icon} locked={props.locked} invalid={props.invalid} helperText={props.helperText} onLockedInteract={props.onLockedInteract} shouldFocus={props.shouldFocus} />
      ) : (
        <SearchableSelectField {...props} groupedOptions={groupedOptions} />
      )}
      <button type="button" onClick={() => onManualModeChange(!manualMode)} className="mt-2 text-xs font-semibold text-sky-700 transition hover:text-sky-600 dark:text-sky-400 dark:hover:text-sky-300">
        {manualMode ? toggleSuggestedLabel : toggleManualLabel}
      </button>
    </div>
  );
}

/* ---- Context Source Builder ---- */

type SourceType = "jira" | "confluence" | "freetext";
type ContextSource = { id: string; type: SourceType; value: string };

const SOURCE_CONFIG: Record<SourceType, { label: string; icon: LucideIcon; placeholder: string; badgeBg: string; badgeText: string; darkBadgeBg: string; darkBadgeText: string }> = {
  jira: {
    label: "Jira Ticket",
    icon: Link2,
    placeholder: "Enter Jira ticket key or URL (e.g., WEB3-103 or https://...atlassian.net/browse/WEB3-103)",
    badgeBg: "bg-sky-50", badgeText: "text-sky-700",
    darkBadgeBg: "dark:bg-sky-900/30", darkBadgeText: "dark:text-sky-400",
  },
  confluence: {
    label: "Confluence Page",
    icon: BookOpen,
    placeholder: "Paste Confluence page URL (e.g., https://...atlassian.net/wiki/spaces/.../pages/...)",
    badgeBg: "bg-emerald-50", badgeText: "text-emerald-700",
    darkBadgeBg: "dark:bg-emerald-900/30", darkBadgeText: "dark:text-emerald-400",
  },
  freetext: {
    label: "Grooming Summary / Notes",
    icon: Pen,
    placeholder: "Describe the requirement, grooming discussion summary, or any additional context...",
    badgeBg: "bg-amber-50", badgeText: "text-amber-700",
    darkBadgeBg: "dark:bg-amber-900/30", darkBadgeText: "dark:text-amber-400",
  },
};

function serializeSources(sources: ContextSource[]): string {
  return sources.map((s) => s.value.trim()).filter(Boolean).join("\n");
}

export function ContextSourceBuilder({
  value, onChange, invalid = false, helperText,
}: {
  value: string;
  onChange: (combined: string) => void;
  invalid?: boolean;
  helperText?: string;
}) {
  const [sources, setSources] = useState<ContextSource[]>([]);
  const isInitialized = useRef(false);

  useEffect(() => {
    if (isInitialized.current) return;
    isInitialized.current = true;
    if (!value.trim()) return;
    setSources([{ id: crypto.randomUUID(), type: "freetext", value }]);
  }, [value]);

  const emitChange = useCallback(
    (next: ContextSource[]) => {
      setSources(next);
      onChange(serializeSources(next));
    },
    [onChange],
  );

  const addSource = (type: SourceType) => {
    emitChange([...sources, { id: crypto.randomUUID(), type, value: "" }]);
  };

  const updateSource = (id: string, newValue: string) => {
    const next = sources.map((s) => (s.id === id ? { ...s, value: newValue } : s));
    setSources(next);
    onChange(serializeSources(next));
  };

  const removeSource = (id: string) => {
    emitChange(sources.filter((s) => s.id !== id));
  };

  const isEmpty = sources.length === 0;

  return (
    <div className="space-y-3">
      <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${invalid ? "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400" : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400"}`}>
        <FileText className="h-3.5 w-3.5" />Requirement Context
      </span>

      {/* Add-source buttons */}
      <div className="flex flex-wrap gap-2">
        {(Object.entries(SOURCE_CONFIG) as [SourceType, (typeof SOURCE_CONFIG)[SourceType]][]).map(
          ([type, cfg]) => (
            <button
              key={type}
              type="button"
              onClick={() => addSource(type)}
              className={`inline-flex items-center gap-1.5 rounded-xl border border-dashed px-3 py-2 text-xs font-semibold transition ${cfg.badgeBg} ${cfg.badgeText} ${cfg.darkBadgeBg} ${cfg.darkBadgeText} border-current/20 hover:opacity-80`}
            >
              <Plus className="h-3 w-3" />
              {cfg.label}
            </button>
          ),
        )}
      </div>

      {/* Empty state */}
      {isEmpty ? (
        <div className={`rounded-2xl border-2 border-dashed px-5 py-8 text-center ${invalid ? "border-rose-300 dark:border-rose-700" : "border-slate-200 dark:border-slate-700"}`}>
          <FileText className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-500 dark:text-slate-400">No context sources added yet</p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Click one of the buttons above to add a Jira ticket, Confluence page, or free-text description.</p>
        </div>
      ) : null}

      {/* Source rows */}
      {sources.map((source) => {
        const cfg = SOURCE_CONFIG[source.type];
        const Icon = cfg.icon;
        return (
          <div key={source.id} className="group rounded-2xl border border-slate-200 bg-white shadow-[0_4px_16px_rgba(15,23,42,0.04)] transition dark:border-slate-700 dark:bg-slate-800">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 dark:border-slate-700/60">
              <span className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] ${cfg.badgeBg} ${cfg.badgeText} ${cfg.darkBadgeBg} ${cfg.darkBadgeText}`}>
                <Icon className="h-3 w-3" />{cfg.label}
              </span>
              <div className="flex-1" />
              <button
                type="button"
                onClick={() => removeSource(source.id)}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-900/20 dark:hover:text-rose-400"
                aria-label="Remove source"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="px-4 py-3">
              {source.type === "freetext" ? (
                <textarea
                  value={source.value}
                  onChange={(e) => updateSource(source.id, e.target.value)}
                  placeholder={cfg.placeholder}
                  rows={3}
                  className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-4 focus:ring-sky-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-sky-900/40"
                />
              ) : (
                <input
                  value={source.value}
                  onChange={(e) => updateSource(source.id, e.target.value)}
                  placeholder={cfg.placeholder}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-4 focus:ring-sky-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-sky-900/40"
                />
              )}
            </div>
          </div>
        );
      })}

      {helperText ? <p className={`text-xs ${invalid ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-slate-400"}`}>{helperText}</p> : null}
    </div>
  );
}
