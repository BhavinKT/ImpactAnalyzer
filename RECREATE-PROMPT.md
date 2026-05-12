# AI Change Impact Analyzer — Recreation Prompt

Use this prompt with any AI coding assistant (Cursor, Copilot, Windsurf, etc.) to recreate the tool from scratch. Copy the entire prompt below and paste it as your first message. Then follow the phased instructions the AI produces.

---

## THE PROMPT

```
I want you to build a complete, production-ready internal QA tool called "AI Change Impact Analyzer". This is a Next.js App Router application with TypeScript and Tailwind CSS v4. It has NO external UI libraries (no shadcn, no Radix, no Material UI) — all components are custom-built with Tailwind utility classes.

The tool is for QA engineers and has TWO tabs:

=== TAB 1: GENERATE TEST CASES ===

Purpose: Given a requirement source (Jira ticket, Confluence page, or free-text), generate comprehensive QA test cases using an LLM.

UI:
- A "Context Source Builder" component that lets the user add multiple input rows, each row being one of: "Jira Ticket" (text input for a Jira key like PROJ-123), "Confluence Page" (text input for a URL), or "Free Text / Grooming Notes" (textarea). The user can add/remove rows. All values are serialized into a single newline-separated string.
- A "Verify Context" button that calls POST /api/resolve-context to preview what the tool reads from the user's links. The resolved context (title, text, warnings) is shown in a preview card.
- A "Generate Test Cases" button that calls POST /api/generate-testcases.
- Results shown in a table with columns: ID, Test Scenario, Category, Priority, Source.
- An "Export" dropdown with options: CSV, JSON, Zephyr Scale (tab-separated format with Zephyr column headers: Name, Status, Precondition, Objective, Folder, Priority, Labels, Owner, Coverage, automation flags, Step, Test Data, Expected Result).

Server logic for /api/generate-testcases:
1. Resolve the requirement context (detect Jira keys, Confluence URLs, free text; fetch from Atlassian REST APIs if configured).
2. Run 6 PARALLEL LLM calls — one per test case category: Functional, UI, Negative, Positive, E2E, Security.
3. Each call gets a system prompt saying "You are an expert QA test-case writer specializing in {CATEGORY} testing" plus the resolved requirement text, and asks for JSON output with { testCases: [{ id, scenario, priority, category, source }] }.
4. Merge all results, deduplicate by scenario text (case-insensitive), assign sequential IDs (TC-PRD-001, TC-PRD-002, ...), normalize categories.
5. Return { result: { requirementContext, testCases, analysisSource: { engine: "ai" | "fallback", reason } } }.

=== TAB 2: BRANCH IMPACT ANALYSIS ===

Purpose: Compare a feature branch against a base branch, analyze the code diff against requirement context, generate risk assessment and test cases, and optionally verify imported QA test cases against the diff.

UI:
- Organization dropdown (from a configurable allowlist).
- One or more "repository rows" (user can add/remove). Each row has:
  - Repository dropdown (fetched from GitHub org via GET /api/repositories).
  - Developer filter dropdown (populated from open PR authors on that repo).
  - Base Branch combobox (auto-filled from config, supports free typing).
  - Feature Branch dropdown (fetched via GET /api/branches, filterable by developer, shows "Recent" group for previously used branches stored in localStorage). Has a "manual mode" toggle to type a custom branch name.
  - Branch metadata card showing PR number, author, last updated, source.
- Requirement Context builder (same ContextSourceBuilder as Tab 1).
- Verify Context button + preview card.
- "Import Test Cases (Optional)" section: a file input that accepts .csv or .json. The CSV parser is header-aware — it reads the header row and matches columns by name (not position), supporting aliases like "test scenario"/"scenario"/"description" for the scenario column, "test case id"/"id" for the ID column, etc. A single-column CSV with just "Test Scenario" header works fine. JSON expects an array of { scenario, id?, priority?, category? } objects. Defaults: ID auto-generated, Priority "Medium", Category "Functional", Source "PRD".
- "Compare Changes" button.
- Results section:
  - If multiple repos: combined summary card with total files changed, total test cases, overall risk.
  - If imported test cases: a "Unified Test Case Summary" table that merges imported cases with AI coverage status across all repos, plus any additional AI-suggested cases. Shows stats ribbon (QA uploaded, covered, partial, not covered, AI suggested).
  - Per-repo collapsible result cards showing: branch identity, stat tiles (files changed, dependent files, impacted modules, risk score), AI risk summary, requirement coverage assessment (status: aligned/possibly_incomplete/insufficient_evidence, covered areas, potential gaps), changed files table, impacted screens/APIs/services lists, and test case table with export dropdown.

Server logic for POST /api/compare:
1. Fetch the diff via GitHub Compare API: GET /repos/{org}/{repo}/compare/{base}...{head}.
2. Resolve requirement context (same as Tab 1).
3. If zero files changed, return a structured "no diff" result.
4. Build the main LLM prompt:
   - System prompt with role, requirement text (wrapped in === REQUIREMENT === delimiters), instructions to read code patches, rules for test case generation.
   - If imported test cases exist, add a === QA TEST CASES TO VERIFY === section listing each case, and instruct the AI to: (A) evaluate each imported case as covered/not_covered/partially_covered, (B) find gaps vs requirement, (C) find gaps vs code diff.
   - User message is a JSON payload with: task description, org/repo/branches, changedFiles (filePath, status, additions, deletions, patch — limited to 25 files, 1500 chars per patch, 8000 total patch chars), testcaseRequirements (categories + formats), expectedShape of the JSON response.
   - Expected response shape: { coverageAssessment: { status, summary, coveredAreas, potentialGaps }, dependentFiles, impactedModules, riskReason, impactedScreens, impactedApis, impactedServices, regressionScope: { mandatory, optional }, testCases: [{ id, scenario, priority, category, source }], importedTestCoverage?: [{ testCaseId, status, note }] }.
5. Run the main LLM call with retry logic: on content-filter errors, retry with shorter requirement text and stripped patches, then with minimal prompt.
6. Run 4 PARALLEL supplement LLM calls for categories: Negative, UI, E2E, Security. Merge unique scenarios into the main result.
7. If AI fails entirely, fall back to rule-based analysis (heuristic risk scoring, file-pattern-based impact detection).
8. Map imported test case coverage from AI response back to the imported cases array.
9. Return { result: ComparisonResult }.

=== GITHUB INTEGRATION (lib/github.ts) ===

- All requests use Bearer token auth (env: GITHUB_TOKEN or GH_PAT), API version 2022-11-28.
- Individual requests have a 30-second timeout (AbortSignal.timeout).
- In-memory cache with 2-minute TTL for repositories and branches. Deduplication of in-flight requests via a pending-promise cache.
- listRepositories: paginate /orgs/{org}/repos, map to { value, label, defaultBranch, baseBranch }.
- listBranches: parallel fetch of git/matching-refs/heads/ + open PRs (100, sorted by updated). Union branch names from both sources. Resolve author display names via /users/{login} (cached). Each BranchOption includes: value, label, createdAt, updatedAt, pullRequestNumber, source, authorName, authorLogin, compareRef (PR head label or branch name).
- compareBranches: /repos/{org}/{repo}/compare/{base}...{head}. On 404, retry with just the branch name portion if head contains ":".
- getBranchCommitDetails: /repos/{org}/{repo}/branches/{branch} for commit metadata.

=== JIRA/CONFLUENCE INTEGRATION (lib/requirement-context.js) ===

- Plain JavaScript (not TypeScript) with fetch and Basic auth.
- Jira: GET /rest/api/3/issue/{key}?fields=summary,description,issuetype,status,comment. Parse description from Atlassian Document Format (ADF) to plain text recursively. For bug tickets, include last 5 comments. Extract linked Confluence URLs from description.
- Confluence: GET /wiki/rest/api/content/{pageId}?expand=body.storage. Strip HTML to plain text.
- Multi-source: detect multiple Jira keys + Confluence URLs in input, fetch all in parallel with Promise.allSettled, merge with === Source N: label === delimiters. Combined text capped at 12000 chars (multi) or 7000 chars (single).
- If Atlassian not configured, return raw input text with "not fetched" warnings.

=== LLM CONFIGURATION ===

- Provider: OpenAI-compatible Chat Completions API (POST {baseUrl}/chat/completions).
- Env vars: OPENAI_API_KEY (required), OPENAI_MODEL (default: gpt-4o-mini), OPENAI_BASE_URL (default: https://api.openai.com/v1).
- All calls use: temperature 0.3, response_format: { type: "json_object" }, messages: [system, user].
- No max_tokens set. JSON mode enforced.

=== RUNTIME CONFIGURATION (lib/runtime-config.ts) ===

- toolUser: { name, role } displayed in the header.
- allowedOrganizations: string array of GitHub org names the tool can access.
- baseBranchMapping: Record<string, string> mapping "org/repo" to preferred base branch name.
- isAllowedOrganization() and getConfiguredBaseBranch() helper functions.

=== STYLING AND DESIGN ===

- Tailwind CSS v4 via @import "tailwindcss" in globals.css. No tailwind.config file.
- Dark mode: class-based (.dark on <html>), toggled via localStorage + system preference. Inline script in layout.tsx prevents FOUC.
- Color palette: Slate (neutral), Sky (primary/info), Emerald (success/covered), Rose (error), Amber (warning/partial), Violet (branch accents).
- Fonts: Geist Sans + Geist Mono via next/font/google.
- All components are pill-labeled, rounded (rounded-2xl cards, rounded-xl buttons/inputs), with subtle shadows and transitions.
- Responsive grid layouts (md:grid-cols-2, xl:grid-cols-4 for stat tiles).
- No component library — everything built from scratch with Tailwind utilities.

=== SHARED TYPE SYSTEM (lib/dashboard-types.ts) ===

type RiskScore = "High" | "Medium" | "Low"
type Priority = "High" | "Medium" | "Low"
type TestCaseCategory = "Functional" | "UI" | "Negative" | "Positive" | "E2E" | "Security"
type TestCaseSource = "PRD" | "AI Suggested"
type TestCase = { id: string, scenario: string, priority: Priority, category: TestCaseCategory, source: TestCaseSource }
type ImportedTestCase = TestCase & { coverageStatus?: "covered" | "not_covered" | "partially_covered", coverageNote?: string }
type ChangedFile = { fileName: string, filePath: string, changeType: string }
type ComparisonResult = { organization, repositoryId, baseBranch, featureBranch, filesChanged: number, dependentFiles: number, impactedModules: number, riskScore: RiskScore, riskReason: string, requirementContext: { sourceType, displayLabel, requirementText, warnings: string[] }, coverageAssessment: { status: "aligned" | "possibly_incomplete" | "insufficient_evidence", summary, coveredAreas: string[], potentialGaps: string[] }, changedFiles: ChangedFile[], impactedScreens: string[], impactedApis: string[], impactedServices: string[], regressionScope: { mandatory: string[], optional: string[] }, testCases: TestCase[], importedTestCoverage?: ImportedTestCase[], analysisSource: { engine: "ai" | "fallback", reason: string } }
type PrdTestResult = { requirementContext: { sourceType, displayLabel, requirementText, warnings }, testCases: TestCase[], analysisSource: { engine, reason } }
type RepositoryOption = { value: string, label: string, defaultBranch: string, baseBranch: string }
type BranchOption = { value: string, label: string, createdAt: string | null, updatedAt: string | null, pullRequestNumber: number | null, source: string, authorName: string | null, authorLogin: string | null, compareRef: string }
type SelectOption = { value: string, label: string }

=== KEY UI COMPONENTS TO BUILD ===

1. SearchableSelectField: Label pill + dropdown trigger button. Opens a panel with search input + scrollable option list. Supports loading state, locked state, grouped options (with group headers), invalid state with helper text.
2. ComboBoxField: Free-text input with dropdown suggestions filtered by typed value.
3. FlexibleSelectionField: Toggles between SearchableSelectField and TextInputField (manual mode) with a link button to switch.
4. ContextSourceBuilder: Multi-row builder where each row is a type selector (Jira/Confluence/Free Text) + input field. Add/remove rows. Serializes all values into one newline-separated string.
5. ExportDropdown: "Export" button that opens a menu with per-format Copy and Download actions.
6. StatTile: Metric card with label and large value. Risk variant uses gradient background + Badge.
7. Badge: Pill badge with tone-based colors (risk: High=rose, Medium=amber, Low=emerald; priority similar).
8. Card + CardHeader: Section container with optional eyebrow text, title, description, and action slot.
9. TestCaseTable: Sortable table with columns ID, Scenario, Category, Priority, Source. Category and Source rendered as colored badges.
10. UnifiedTestCaseSummary: Cross-repo summary with stats ribbon + table showing each test case's coverage status across repositories, plus AI notes. Includes export dropdown.
11. CollapsibleRepoResult: Expandable card per repository showing full analysis results.
12. BranchMetaCard: Shows PR metadata (number, author, dates, source) for a selected branch.
13. ContextPreviewCard: Shows resolved context with success/warning styling.

=== IMPORTANT IMPLEMENTATION DETAILS ===

- Client-side branch loading has a 45-second timeout. If the fetch times out, it shows an error message and resets the loading state instead of hanging forever.
- GitHub API requests have a 30-second per-request timeout via AbortSignal.timeout.
- The branch loading useEffect has proper cleanup with AbortController. On timeout-triggered abort, it explicitly resets isLoadingBranches to false with an error message.
- Recent branches are stored in localStorage (max 10, keyed by org+repo+branch).
- The Zephyr export parses scenario text into precondition/objective/steps using heuristics (looks for "given", "verify", "validate" prefixes, "expected:" markers).
- Bug ticket detection: if Jira issue type includes "bug" or display label contains "(Bug)", the prompt switches to bug/regression analysis mode.
- Risk score calculation: High if >15 files or >5 modules or patterns like "auth/security/payment", Medium if >5 files or >2 modules or UI patterns, Low otherwise.

=== BUILD ORDER ===

Please build this in the following order:
1. Initialize Next.js project with TypeScript, Tailwind CSS v4, lucide-react. No other dependencies.
2. Create lib/dashboard-types.ts with all shared types.
3. Create lib/runtime-config.ts with configurable org allowlist, base branch mapping, tool user.
4. Create lib/github.ts with full GitHub REST client (caching, pagination, branch listing with PR enrichment, compare).
5. Create lib/requirement-context.js with Jira/Confluence resolution.
6. Create lib/analysis.ts with the complete LLM prompting pipeline (PRD generation + branch analysis + retries + fallbacks).
7. Create all API routes.
8. Create UI primitives: Card, Badge.
9. Create shared components: fields, display, tables, panels, helpers.
10. Create the main DashboardV2 component with both tabs.
11. Create AppShell with header, theme toggle, and mount DashboardV2.
12. Wire everything in app/page.tsx and app/layout.tsx.
13. Add globals.css with Tailwind v4 setup, dark mode, and base styles.

After building, I will configure these environment variables:
- GITHUB_TOKEN (GitHub PAT with repo read access)
- OPENAI_API_KEY (OpenAI or compatible provider key)
- OPENAI_MODEL (optional, defaults to gpt-4o-mini)
- OPENAI_BASE_URL (optional, defaults to OpenAI)
- ATLASSIAN_BASE_URL, ATLASSIAN_EMAIL, ATLASSIAN_API_TOKEN (optional, for Jira/Confluence)
```

---

## USAGE NOTES

1. **Copy everything between the triple backticks above** (the entire block starting with "I want you to build..." and ending with "...for Jira/Confluence)").

2. **Paste it as your first message** to any AI coding assistant.

3. **The AI will likely ask clarifying questions or propose a plan.** Confirm and let it build phase by phase.

4. **After the initial build**, you may need follow-up prompts for:
   - Fine-tuning the UI (spacing, colors, responsive behavior)
   - Adjusting the LLM prompts for better test case quality
   - Adding repo-specific QA guidance
   - Customizing the Zephyr export format for your org's fields

5. **To customize for your company**, update:
   - `runtime-config.ts`: your GitHub org names, repo-to-base-branch mappings, your name/role
   - `.env.local`: your API tokens
   - `requirement-context.js`: your Atlassian instance URL
   - `qa-testcase-guidance.js`: repo-specific testing patterns (optional)

6. **What this prompt covers that took many iterations to get right:**
   - The header-aware CSV import parser (matches columns by name, not position)
   - The multi-source context builder UI
   - The retry strategy for LLM content filters
   - The parallel supplement calls for better category coverage
   - The unified cross-repo test case merging with coverage status
   - The branch loading timeout to prevent UI hangs
   - The developer filter on branch selection
   - The recent branches feature
   - The Zephyr Scale export with step parsing
   - Dark mode without FOUC
   - The flexible branch selection (dropdown + manual entry toggle)
