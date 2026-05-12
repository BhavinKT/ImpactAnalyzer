# AI Change Impact Analyzer

Internal Next.js dashboard for QA users to compare Git branches across approved repos and generate AI-assisted impact analysis and regression test cases.

## Stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- GitHub REST API
- OpenAI `gpt-4o-mini` / ChatGPT mini compatible model

## Runtime Model

This app is now designed for secure internal hosting, not static GitHub Pages.

- UI stays in the browser
- GitHub and OpenAI credentials stay on the server
- Server-side API routes fetch repositories, PR authors, and branch comparison data
- The `Branch Diff Impact Analyzer AI` workflow can also be run manually from GitHub Actions

## Required Environment Variables

Set these in the internal hosting environment:

```bash
GITHUB_TOKEN=<read-only PAT with access to approved repos>
OPENAI_API_KEY=<openai api key>
OPENAI_MODEL=gpt-4o-mini
ATLASSIAN_BASE_URL=<optional, e.g. https://your-company.atlassian.net>
ATLASSIAN_EMAIL=<optional Atlassian user email for Jira/Confluence lookup>
ATLASSIAN_API_TOKEN=<optional Atlassian API token>
```

The GitHub Actions workflow expects:

```bash
GH_PAT=<read-only PAT with access to approved repos>
OPENAI_API_KEY=<openai api key>
ATLASSIAN_BASE_URL=<optional Atlassian site URL>
ATLASSIAN_EMAIL=<optional Atlassian user email>
ATLASSIAN_API_TOKEN=<optional Atlassian API token>
```

## Local Run

```bash
npm install
GITHUB_TOKEN=your_token OPENAI_API_KEY=your_key npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and use the dashboard normally.

## Base Branch Mapping

Repository-to-base-branch mapping lives in `lib/runtime-config.ts`.

Update the `baseBranchMapping` object to reflect actual repo conventions such as:

- `develop`
- `release_master`
- `main`

If a repo is missing from the map, the app falls back to the repository default branch.

## Current Data Sources

- `Organization`: fixed allowlist from `lib/runtime-config.ts`
- `Repository`: live from GitHub org repos
- `Feature Branch`: live repository branches enriched with open PR metadata when available
- `Requirement Context`: one required input that accepts Jira, Confluence, or manual requirement text
- `Comparison Result`: live GitHub compare API + AI summarization + requirement coverage assessment

## Writing Better Requirement Context

The analyzer produces the best QA testcases when the input includes both requirement intent and
product behavior. A raw branch diff or a bare Jira/Confluence link is usually not enough.

### Recommended Format

```text
Feature/PRD:
Changed behavior:
Where:
Validation:
Negative cases:
```

### Good Input Example

```text
Feature/PRD: US Stock Futures category layer
Changed behavior: Market Switcher should show dynamic sub-categories from backend config instead of fixed tabs.
Where: US Stock Futures market screen > Market Switcher
Validation: category order, default category, switching category updates list, refresh keeps the selected category, empty config fallback.
Negative cases: app relaunch, tab switch, poor network, stale cache, unauthorized response.
```

### What To Avoid

- Only pasting `PRD link`
- Generic notes such as `UI change` or `fix this`
- Requirement text with no screen, flow, or validation detail

### Jira And Confluence Tips

- Best: paste the Jira/Confluence link plus a short summary of the expected user-visible change
- If Atlassian lookup is not configured or the document cannot be fetched, the analyzer falls back
  to the raw pasted text
- A fetched Confluence/Jira document should show a resolved context source in the UI instead of
  `reference (not fetched)`

## Manual Fallbacks

The dashboard supports manual entry for:

- `Base Branch`
- `Feature Branch`
- `Requirement Context`

This helps QA continue even if branch metadata is incomplete or external requirement sources are unavailable.
