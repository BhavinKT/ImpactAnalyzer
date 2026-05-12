# AI Change Impact Analyzer — Project Documentation

## Overview

A Next.js (App Router) web dashboard for QA engineers that provides two core capabilities:

1. **Generate Test Cases** — Given a Jira ticket, Confluence page, or free-text requirement description, the tool generates comprehensive QA test cases across six categories (Functional, UI, Negative, Positive, E2E, Security) using an LLM.
2. **Branch Impact Analysis** — Given a GitHub organization, repository, base branch, feature branch, and requirement context, the tool fetches the code diff via GitHub's Compare API, sends it along with the requirement context to an LLM, and produces: risk assessment, impacted screens/APIs/services, requirement coverage analysis, and AI-generated test cases. Optionally, users can import their own test cases (CSV/JSON) and the AI will verify which are covered by the code changes.

The tool is designed for internal hosting (not static export) because it requires server-side secrets for GitHub, OpenAI, and optionally Atlassian APIs.

---

## Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | Next.js (App Router) | 16.1.6 |
| Language | TypeScript | ^5 |
| UI Library | React | 19.2.3 |
| Styling | Tailwind CSS v4 | ^4 |
| Icons | lucide-react | ^0.577.0 |
| LLM Provider | OpenAI-compatible API | Any (default: `gpt-4o-mini`) |
| VCS Integration | GitHub REST API v3 | 2022-11-28 |
| Issue Tracker | Atlassian REST API (Jira + Confluence) | Optional |
| Fonts | Geist + Geist Mono (Google Fonts via next/font) | — |

**No additional npm dependencies** — the project uses only Next.js, React, Tailwind, lucide-react, and their dev counterparts. All API integrations (GitHub, OpenAI, Atlassian) use the native `fetch` API directly without SDK wrappers.

---

## Environment Variables

| Variable | Required | Used In | Purpose |
|----------|----------|---------|---------|
| `GITHUB_TOKEN` / `GH_PAT` | Yes | `lib/github.ts` | GitHub REST API authentication (read-only PAT) |
| `OPENAI_API_KEY` | Yes | `lib/analysis.ts` | LLM API key (OpenAI or compatible provider) |
| `OPENAI_MODEL` | No | `lib/analysis.ts` | Model name (default: `gpt-4o-mini`) |
| `OPENAI_BASE_URL` | No | `lib/analysis.ts` | API base URL (default: `https://api.openai.com/v1`). Can point to Azure, local models, etc. |
| `ATLASSIAN_BASE_URL` | No | `lib/requirement-context.js` | e.g. `https://your-company.atlassian.net` |
| `ATLASSIAN_EMAIL` | No | `lib/requirement-context.js` | Atlassian user email for Basic auth |
| `ATLASSIAN_API_TOKEN` | No | `lib/requirement-context.js` | Atlassian API token for Basic auth |
| `STATIC_EXPORT` | No | `next.config.ts` | Set to `"true"` for GitHub Pages static build |
| `GITHUB_REPOSITORY` | No | `next.config.ts` | Auto-set in GitHub Actions; used for `basePath` in static export |

---

## Project Structure

```
ai-change-impact-analyzer/
├── app/
│   ├── layout.tsx                  # Root layout: fonts, metadata, dark-mode FOUC script
│   ├── page.tsx                    # Home route: renders Dashboard
│   ├── globals.css                 # Tailwind v4 entry, CSS variables, dark mode
│   ├── favicon.ico
│   └── api/
│       ├── repositories/route.ts   # GET: list GitHub org repos
│       ├── branches/route.ts       # GET: list branches + PR metadata for a repo
│       ├── branch-details/route.ts # GET: commit/author info for a single branch
│       ├── compare/route.ts        # POST: branch diff + AI analysis + test cases
│       ├── generate-testcases/route.ts  # POST: PRD-based test case generation
│       └── resolve-context/route.ts     # POST: preview resolved Jira/Confluence context
│
├── components/
│   ├── dashboard.tsx               # Thin alias: re-exports AppShell as Dashboard
│   ├── app-shell.tsx               # Shell: header, theme toggle, user info, mounts DashboardV2
│   ├── versions/
│   │   ├── v2-prd-branch-tabs.tsx  # Main UI: two-tab dashboard (Generate + Branch Analysis)
│   │   └── v1-branch-analyzer.tsx  # Legacy single-flow branch analyzer (not mounted)
│   ├── shared/
│   │   ├── fields.tsx              # Form components: SearchableSelectField, ComboBoxField,
│   │   │                           #   FlexibleSelectionField, ContextSourceBuilder, etc.
│   │   ├── display.tsx             # ExportDropdown, StatTile, BranchMetaCard, SectionList
│   │   ├── panels.tsx              # ComparisonEntryRow, CollapsibleRepoResult, ContextPreviewCard
│   │   ├── tables.tsx              # TestCaseTable, UnifiedTestCaseSummary, coverage badges
│   │   ├── helpers.ts              # CSV/JSON/Zephyr export builders, import parsers,
│   │   │                           #   unified cross-repo row merging, recent branches
│   │   └── types.ts                # Client-side types: ComparisonEntry, ResolvedContext
│   └── ui/
│       ├── card.tsx                # Card + CardHeader primitives
│       └── badge.tsx               # Badge with risk/priority tone mapping
│
├── lib/
│   ├── analysis.ts                 # Server-only: OpenAI calls, prompt construction,
│   │                               #   retry logic, fallback analysis, PRD + branch pipelines
│   ├── github.ts                   # Server-only: GitHub REST client, caching, repos/branches/compare
│   ├── requirement-context.js      # Jira/Confluence resolution: ADF parsing, HTML stripping
│   ├── qa-testcase-guidance.js     # Repo-specific QA guidance, fallback heuristics
│   ├── dashboard-types.ts          # Shared TypeScript types for all result shapes
│   └── runtime-config.ts           # Allowed orgs, base branch mapping, tool user display
│
├── public/                         # Static assets (SVGs)
├── package.json                    # Dependencies and scripts
├── next.config.ts                  # Static export toggle, basePath
├── tsconfig.json                   # TypeScript config with @/* paths
├── postcss.config.mjs              # Tailwind PostCSS plugin
├── eslint.config.mjs               # ESLint with next/core-web-vitals + typescript
├── start.sh                        # Local dev launcher script
├── run-impact-analysis.mjs         # CLI script for GitHub Actions workflow
└── README.md                       # Setup and usage instructions
```

---

## Component Hierarchy

```
app/page.tsx
  └── Dashboard (components/dashboard.tsx)
        └── AppShell (components/app-shell.tsx)
              ├── Header (theme toggle, user chip)
              └── DashboardV2 (components/versions/v2-prd-branch-tabs.tsx)
                    ├── Tab: "Generate Test Cases"
                    │     ├── ContextSourceBuilder (fields.tsx)
                    │     ├── ContextPreviewCard (panels.tsx)
                    │     ├── TestCaseTable (tables.tsx)
                    │     └── ExportDropdown (display.tsx)
                    │
                    └── Tab: "Branch Impact Analysis"
                          ├── SearchableSelectField — Organization (fields.tsx)
                          ├── ComparisonEntryRow[] (panels.tsx)
                          │     ├── SearchableSelectField — Repository
                          │     ├── SearchableSelectField — Developer filter
                          │     ├── ComboBoxField — Base Branch
                          │     ├── FlexibleSelectionField — Feature Branch
                          │     └── BranchMetaCard (display.tsx)
                          ├── ContextSourceBuilder — Requirement Context
                          ├── ContextPreviewCard
                          ├── Import Test Cases (CSV/JSON file input)
                          ├── Compare Changes button
                          ├── StatTile[] — summary metrics (display.tsx)
                          ├── UnifiedTestCaseSummary (tables.tsx)
                          └── CollapsibleRepoResult[] (panels.tsx)
                                ├── Branch identity + stats
                                ├── Coverage assessment
                                ├── Changed files table
                                ├── Impacted screens/APIs/services
                                └── TestCaseTable + ExportDropdown
```

---

## API Routes

### GET `/api/repositories?org={org}`
Lists all repositories for a GitHub organization.
- Validates org against allowlist in `runtime-config.ts`
- Uses `lib/github.ts` → `listRepositories()` with 2-minute in-memory cache
- Paginates GitHub's `/orgs/{org}/repos` endpoint (100 per page)
- Response: `{ repositories: [{ value, label, defaultBranch, baseBranch }] }`

### GET `/api/branches?org={org}&repo={repo}`
Lists branches for a repository, enriched with open PR metadata and author display names.
- Parallel fetch: `git/matching-refs/heads/` + open PRs
- Resolves author display names via `/users/{login}` (cached in memory)
- Response: `{ branches: [{ value, label, createdAt, updatedAt, pullRequestNumber, source, authorName, authorLogin, compareRef }] }`

### GET `/api/branch-details?org={org}&repo={repo}&branch={branch}`
Fetches commit metadata for a specific branch tip.
- Response: `{ details: { updatedAt, authorName, authorLogin } }`

### POST `/api/resolve-context`
Previews resolved requirement context without running analysis.
- Input: `{ requirementContextInput: string }`
- Detects Jira keys, Confluence URLs, free text
- Fetches from Atlassian REST if configured
- Response: `{ resolved: { sourceType, displayLabel, requirementText, warnings } }`

### POST `/api/generate-testcases`
Generates test cases from requirement context (PRD tab).
- Input: `{ requirementContextInput: string }`
- Resolves context, then runs 6 parallel LLM calls (one per category)
- Response: `{ result: PrdTestResult }` with `testCases`, `requirementContext`, `analysisSource`

### POST `/api/compare`
Runs full branch impact analysis (Branch Analysis tab).
- Input: `{ organization, repository, baseBranch, featureBranch, featureBranchCompareRef?, requirementContextInput, importedTestCases? }`
- Fetches diff via GitHub Compare API
- Resolves requirement context
- Runs main LLM analysis + 4 parallel supplement calls (Negative, UI, E2E, Security)
- If imported test cases provided, AI evaluates coverage status for each
- Response: `{ result: ComparisonResult }` with risk, coverage, changed files, impacted areas, test cases, imported coverage

---

## LLM Integration Details

### Provider and Model
- **API**: OpenAI Chat Completions (`POST {baseUrl}/chat/completions`)
- **Default model**: `gpt-4o-mini` (configurable via `OPENAI_MODEL`)
- **Base URL**: `https://api.openai.com/v1` (configurable via `OPENAI_BASE_URL` — supports Azure, local models, etc.)
- **Temperature**: 0.3
- **Response format**: `{ type: "json_object" }` (structured JSON output)

### Prompting Strategy

#### Branch Analysis (main call)
1. **System prompt** built from sections:
   - Role: "expert QA test-case writer" (or "bug analysis" specialist for bug tickets)
   - `=== REQUIREMENT ===` block with resolved requirement text (or `=== BUG REPORT ===`)
   - `=== QA TEST CASES TO VERIFY ===` block (if imported test cases exist)
   - `=== CODE DIFF ===` instructions (when patches are present)
   - Rules: trace to requirement, executable scenarios, no file names in scenarios, category constraints, strict JSON
2. **User message**: JSON object with `task`, org/repo/branches, `changedFiles` (with patches), `testcaseRequirements`, `expectedShape`, and optional `repositoryQaGuidance`

#### Branch Analysis (supplement calls)
- 4 parallel calls for Negative, UI, E2E, Security categories
- Simpler prompt: "specializing in {CATEGORY} testing"
- Unique scenarios merged into main result

#### PRD Generation
- 6 parallel calls (Functional, UI, Negative, Positive, E2E, Security)
- Each focuses on one category with the requirement context
- Results concatenated and deduplicated

### Retry and Fallback Strategy
1. **Full prompt** with patches and guidance (requirement length: 2500 chars)
2. **On content filter error**: retry with stripped patches (1200 chars)
3. **On second failure**: minimal prompt without file details (600 chars)
4. **If AI returns null/errors**: fall back to rule-based analysis using `qa-testcase-guidance.js`

### Diff Budget (Token Management)
- Max 25 files included in the prompt
- Per-file patch limit: 1500 characters
- Total patch budget: 8000 characters across all files
- Truncation markers appended when limits hit

---

## Data Flow

### Generate Test Cases (Tab 1)

```
User enters context (Jira/Confluence/text)
  → [Optional] POST /api/resolve-context → Preview in ContextPreviewCard
  → POST /api/generate-testcases
    → Server: resolveRequirementContext()
    → Server: 6 parallel OpenAI calls (one per category)
    → Server: normalize IDs, deduplicate, merge
  → Response: PrdTestResult
  → UI: TestCaseTable + ExportDropdown (CSV/JSON/Zephyr)
```

### Branch Impact Analysis (Tab 2)

```
User selects org → GET /api/repositories
User selects repo → GET /api/branches → populate branch dropdowns
User selects branches, enters context, [optional] imports CSV/JSON test cases
  → POST /api/compare (per repository, in parallel)
    → Server: GitHub Compare API → file diffs
    → Server: resolveRequirementContext()
    → Server: Main OpenAI call (risk, coverage, test cases, imported coverage)
    → Server: 4 supplement OpenAI calls (Negative, UI, E2E, Security)
    → Server: Merge results, map imported coverage, apply fallbacks
  → Response: ComparisonResult per repo
  → UI: Stats tiles, UnifiedTestCaseSummary (if imports), CollapsibleRepoResult per repo
  → Export: CSV/JSON/Zephyr
```

---

## Jira / Confluence Integration

Implemented in `lib/requirement-context.js` (pure fetch, no SDK):

- **Jira**: `GET /rest/api/3/issue/{key}` → extracts summary, description (ADF → plain text), issue type, status, comments (for bugs), linked Confluence URLs
- **Confluence**: `GET /wiki/rest/api/content/{pageId}?expand=body.storage` → HTML stripped to plain text
- **Multi-source**: supports multiple Jira keys + Confluence URLs in a single input, fetched in parallel
- **Graceful degradation**: if Atlassian credentials not configured, returns raw input text with "not fetched" warning

---

## Export Formats

| Format | Function | Output |
|--------|----------|--------|
| CSV | `buildCsvFromTestCases()` | `Test Case ID,Test Scenario,Priority,Category,Source` |
| JSON | `buildJsonFromTestCases()` | Array of `{ id, scenario, priority, category, source }` |
| Zephyr Scale | `buildZephyrCsvFromTestCases()` | Tab-separated with Zephyr headers (Name, Status, Precondition, Objective, Folder, Priority, Labels, Coverage, Steps...) saved as `.xls` |

---

## Import Format (CSV/JSON)

**CSV**: Header-aware parser matches columns by name (not position). Supports:
- Single column: `Test Scenario` (all other fields auto-generated)
- Full format: `Test Case ID, Test Scenario, Priority, Category`
- Aliases recognized: `scenario`, `description`, `id`, `priority`, `category`, `type`

**JSON**: Array of objects with at minimum `{ scenario: "..." }`. Optional: `id`, `priority`, `category`.

Defaults: ID auto-generated (`TC-IMP-001`), Priority = `Medium`, Category = `Functional`, Source always = `PRD`.

---

## Styling and Design

- **Tailwind CSS v4** via `@import "tailwindcss"` (no `tailwind.config` file)
- **Dark mode**: class-based (`.dark` on `<html>`), toggled via localStorage, FOUC-free with inline script
- **Color palette**: Slate (neutral), Sky (primary accents), Emerald (success), Rose (error), Amber (warning), Violet (branch accents)
- **Typography**: Geist Sans + Geist Mono (Google Fonts)
- **Layout**: Responsive grid-based, rounded cards with shadows, pill-style labels
- **No component library** (no shadcn, Radix, etc.) — all components are custom-built with Tailwind utilities

---

## CI/CD (GitHub Actions)

| Workflow | Trigger | What it does |
|----------|---------|-------------|
| `ai-change-impact-analyzer-ui.yml` | PR/push to main/develop touching app paths | `npm ci` → `npm run lint` → `npm run build` |
| `ai-change-impact-analyzer-pages.yml` | `workflow_dispatch` only | Prints message that static Pages is disabled (requires server) |
| `branch-diff-impact-analyzer-ai.yml` | `workflow_dispatch` with inputs | Runs `node run-impact-analysis.mjs` CLI, uploads JSON artifact, writes job summary |

---

## Key TypeScript Types (`lib/dashboard-types.ts`)

```typescript
type RiskScore = "High" | "Medium" | "Low";
type Priority = "High" | "Medium" | "Low";
type TestCaseCategory = "Functional" | "UI" | "Negative" | "Positive" | "E2E" | "Security";
type TestCaseSource = "PRD" | "AI Suggested";

type TestCase = { id, scenario, priority, category, source };
type ImportedTestCase = TestCase & { coverageStatus?, coverageNote? };

type ComparisonResult = {
  organization, repositoryId, baseBranch, featureBranch,
  filesChanged, dependentFiles, impactedModules,
  riskScore, riskReason,
  requirementContext: { sourceType, displayLabel, requirementText, warnings },
  coverageAssessment: { status, summary, coveredAreas, potentialGaps },
  changedFiles, impactedScreens, impactedApis, impactedServices,
  regressionScope: { mandatory, optional },
  testCases, importedTestCoverage?,
  analysisSource: { engine, reason }
};

type PrdTestResult = {
  requirementContext, testCases, analysisSource
};
```
