import "server-only";

import type { BranchOption } from "@/lib/dashboard-types";
import { getConfiguredBaseBranch, isAllowedOrganization } from "@/lib/runtime-config";

type GitHubRepository = {
  name: string;
  default_branch: string;
};

type GitHubUser = {
  login: string;
  name?: string | null;
};

type GitHubPullRequest = {
  number: number;
  created_at: string;
  updated_at: string;
  head: {
    ref: string;
    label: string;
  };
  user: GitHubUser | null;
};

type GitHubBranch = {
  name?: string;
  ref?: string;
  commit?: {
    sha: string;
    url: string;
  };
  object?: {
    sha: string;
    type: string;
    url: string;
  };
};

export type CompareFile = {
  filename: string;
  status: string;
  patch?: string;
  additions: number;
  deletions: number;
  changes: number;
};

type GitHubCompareResponse = {
  files?: CompareFile[];
};

const GITHUB_API_URL = "https://api.github.com";
const CACHE_TTL_MS = 2 * 60 * 1000;
const memoryCache = new Map<string, { expiresAt: number; value: unknown }>();
const pendingCache = new Map<string, Promise<unknown>>();

function isGitHubTimeoutError(error: unknown) {
  return (
    error instanceof Error &&
    (/GitHub API request failed \((502|503|504)\)/.test(error.message) ||
      /couldn't respond to your request in time/i.test(error.message))
  );
}

function getGitHubToken() {
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_PAT ?? "";
  if (!token) {
    throw new Error(
      "Missing GitHub token. Set GITHUB_TOKEN or GH_PAT in the runtime environment.",
    );
  }

  return token;
}

async function githubRequest<T>(path: string) {
  const response = await fetch(`${GITHUB_API_URL}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${getGitHubToken()}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`GitHub API request failed (${response.status}): ${errorBody}`);
  }

  return (await response.json()) as T;
}

async function githubRequestAllPages<T>(pathWithoutPage: string) {
  const results: T[] = [];
  let page = 1;

  while (true) {
    const separator = pathWithoutPage.includes("?") ? "&" : "?";
    const pageResults = await githubRequest<T[]>(
      `${pathWithoutPage}${separator}per_page=100&page=${page}`,
    );

    results.push(...pageResults);

    if (pageResults.length < 100) {
      break;
    }

    page += 1;
  }

  return results;
}

async function getOrSetCached<T>(key: string, loader: () => Promise<T>) {
  const now = Date.now();
  const cached = memoryCache.get(key);

  if (cached && cached.expiresAt > now) {
    return cached.value as T;
  }

  const pending = pendingCache.get(key);
  if (pending) {
    return (await pending) as T;
  }

  const promise = loader()
    .then((value) => {
      memoryCache.set(key, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        value,
      });
      pendingCache.delete(key);
      return value;
    })
    .catch((error) => {
      pendingCache.delete(key);
      throw error;
    });

  pendingCache.set(key, promise as Promise<unknown>);
  return promise;
}

export async function listRepositories(org: string) {
  if (!isAllowedOrganization(org)) {
    throw new Error(`Unsupported organization: ${org}`);
  }

  return getOrSetCached(`repositories:${org}`, async () => {
    const repositories = await githubRequestAllPages<GitHubRepository>(
      `/orgs/${org}/repos?type=all&sort=full_name&direction=asc`,
    );

    return repositories
      .map((repository) => ({
        value: repository.name,
        label: repository.name,
        defaultBranch: repository.default_branch,
        baseBranch: getConfiguredBaseBranch(org, repository.name) ?? repository.default_branch,
      }))
      .sort((left, right) => left.label.localeCompare(right.label));
  });
}

async function fetchOpenPullRequests(org: string, repo: string) {
  return githubRequest<GitHubPullRequest[]>(
    `/repos/${org}/${repo}/pulls?state=open&sort=updated&direction=desc&per_page=100&page=1`,
  );
}

async function fetchBranchRefs(org: string, repo: string) {
  return githubRequest<GitHubBranch[]>(
    `/repos/${org}/${repo}/git/matching-refs/heads/`,
  );
}

const userNameCache = new Map<string, string>();

function humanizeLogin(login: string): string {
  const cleaned = login
    .replace(/[-_](?:dcx|coindcx|dev|cdx|okto)\b/gi, "")
    .replace(/\d+$/g, "")
    .replace(/[-_]/g, " ")
    .trim();
  if (!cleaned) return login;
  return cleaned
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

async function resolveUserDisplayNames(logins: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const toFetch: string[] = [];

  for (const login of logins) {
    const cached = userNameCache.get(login);
    if (cached) {
      result.set(login, cached);
    } else {
      toFetch.push(login);
    }
  }

  if (toFetch.length > 0) {
    const settled = await Promise.allSettled(
      toFetch.map((login) => githubRequest<{ login: string; name: string | null }>(`/users/${login}`)),
    );
    for (let i = 0; i < toFetch.length; i++) {
      const login = toFetch[i];
      const res = settled[i];
      const githubName = res.status === "fulfilled" && res.value.name ? res.value.name : null;
      const displayName = githubName ?? humanizeLogin(login);
      userNameCache.set(login, displayName);
      result.set(login, displayName);
    }
  }

  return result;
}

async function listBranchOptions(org: string, repo: string) {
  return getOrSetCached(`branches:${org}:${repo}`, async () => {
    const [branchesResult, pullRequestsResult] = await Promise.allSettled([
      fetchBranchRefs(org, repo),
      fetchOpenPullRequests(org, repo),
    ]);

    if (pullRequestsResult.status === "rejected") {
      throw pullRequestsResult.reason;
    }

    if (branchesResult.status === "rejected" && !isGitHubTimeoutError(branchesResult.reason)) {
      throw branchesResult.reason;
    }

    const branches = branchesResult.status === "fulfilled" ? branchesResult.value : [];
    const pullRequests = pullRequestsResult.value;
    const pullRequestMap = new Map<string, GitHubPullRequest>();

    for (const pullRequest of pullRequests) {
      pullRequestMap.set(pullRequest.head.ref, pullRequest);
    }

    const uniqueLogins = new Set<string>();
    for (const pr of pullRequests) {
      if (pr.user?.login) uniqueLogins.add(pr.user.login);
    }
    const displayNameMap = await resolveUserDisplayNames([...uniqueLogins]);

    const branchListingNames = new Set<string>(
      branches
        .map((branch) =>
          branch.name ??
          (branch.ref?.startsWith("refs/heads/") ? branch.ref.replace("refs/heads/", "") : branch.ref),
        )
        .filter((branchName): branchName is string => Boolean(branchName)),
    );
    const branchNames = new Set<string>(branchListingNames);

    for (const pullRequest of pullRequests) {
      branchNames.add(pullRequest.head.ref);
    }

    const branchOptions = [...branchNames].map((branchName) => {
      const openPullRequest = pullRequestMap.get(branchName);
      const authorLogin = openPullRequest?.user?.login ?? null;
      const authorName = authorLogin ? (displayNameMap.get(authorLogin) ?? authorLogin) : null;
      const hasBranchListing = branchListingNames.has(branchName);

      return {
        value: branchName,
        label: branchName,
        createdAt: openPullRequest?.created_at ?? null,
        updatedAt: openPullRequest?.updated_at ?? null,
        pullRequestNumber: openPullRequest?.number ?? null,
        source: openPullRequest
          ? "Open pull request"
          : hasBranchListing
            ? "Branch available without open pull request"
            : "Open pull request branch",
        authorName,
        authorLogin,
        compareRef: openPullRequest?.head.label ?? branchName,
      } satisfies BranchOption;
    });

    return branchOptions.sort((left, right) => {
      const leftDate = left.updatedAt ? new Date(left.updatedAt).getTime() : 0;
      const rightDate = right.updatedAt ? new Date(right.updatedAt).getTime() : 0;

      return rightDate - leftDate || left.label.localeCompare(right.label);
    });
  });
}

export async function listBranches(org: string, repo: string) {
  return listBranchOptions(org, repo);
}

export async function getBranchCommitDetails(org: string, repo: string, branch: string) {
  type BranchResponse = {
    commit: {
      sha: string;
      commit: {
        author: { name: string; date: string } | null;
        committer: { name: string; date: string } | null;
      };
      author: { login: string } | null;
    };
  };

  const data = await githubRequest<BranchResponse>(
    `/repos/${org}/${repo}/branches/${encodeURIComponent(branch)}`,
  );

  const commitDate = data.commit.commit.committer?.date ?? data.commit.commit.author?.date ?? null;
  const authorName = data.commit.commit.author?.name ?? null;
  const authorLogin = data.commit.author?.login ?? null;

  return {
    updatedAt: commitDate,
    authorName,
    authorLogin,
  };
}

export async function compareBranches(org: string, repo: string, base: string, head: string) {
  try {
    const comparison = await githubRequest<GitHubCompareResponse>(
      `/repos/${org}/${repo}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`,
    );

    return comparison.files ?? [];
  } catch (error) {
    const fallbackHead = head.includes(":") ? head.split(":").at(-1) ?? head : null;

    if (
      fallbackHead &&
      fallbackHead !== head &&
      error instanceof Error &&
      /GitHub API request failed \(404\)/.test(error.message)
    ) {
      const fallbackComparison = await githubRequest<GitHubCompareResponse>(
        `/repos/${org}/${repo}/compare/${encodeURIComponent(base)}...${encodeURIComponent(fallbackHead)}`,
      );

      return fallbackComparison.files ?? [];
    }

    throw error;
  }
}
