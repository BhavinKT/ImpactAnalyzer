"use client";

import { useEffect, useState } from "react";
import { Moon, Sun, UserCircle2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { toolUser } from "@/lib/runtime-config";

import { DashboardV2 } from "./versions/v2-prd-branch-tabs";

function useTheme() {
  const [dark, setDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setDark(isDark);
    setMounted(true);
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  };

  return { dark, toggle, mounted };
}

export function AppShell() {
  const theme = useTheme();

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.08),_transparent_32%),linear-gradient(180deg,#f8fafc_0%,#eef2ff_100%)] dark:bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.06),_transparent_32%),linear-gradient(180deg,#0f172a_0%,#1e1b4b_100%)]">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="rounded-3xl border border-slate-200/80 bg-slate-950 px-6 py-6 text-slate-50 shadow-[0_20px_45px_rgba(15,23,42,0.28)] dark:border-slate-700/80 dark:bg-slate-900 dark:shadow-[0_20px_45px_rgba(0,0,0,0.4)]">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3">
              <Badge tone="slate">Internal QA Dashboard</Badge>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">AI Change Impact Analyzer</h1>
                <p className="mt-2 max-w-2xl text-sm text-slate-300 sm:text-base">
                  Generate comprehensive test cases from PRD, compare Git branches, and verify code coverage against your QA scenarios.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                <div className="flex items-center gap-2 text-slate-300"><UserCircle2 className="h-4 w-4" /><span className="text-xs uppercase tracking-[0.16em]">User</span></div>
                <p className="mt-2 break-words text-sm font-semibold leading-5">{toolUser.name}</p>
                <p className="text-xs text-slate-400">{toolUser.role}</p>
              </div>
              {theme.mounted ? (
                <button
                  type="button"
                  onClick={theme.toggle}
                  className="rounded-2xl border border-white/10 bg-white/5 p-3 text-slate-300 transition hover:bg-white/10 hover:text-white"
                  aria-label={theme.dark ? "Switch to light mode" : "Switch to dark mode"}
                >
                  {theme.dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                </button>
              ) : null}
            </div>
          </div>
        </header>

        <DashboardV2 />
      </div>
    </div>
  );
}
