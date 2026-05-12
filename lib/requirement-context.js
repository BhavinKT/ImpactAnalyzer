function inferAtlassianBaseUrl(input) {
  if (!input) {
    return "";
  }

  const match = input.match(/https?:\/\/[^/\s?#]+/i);
  return match ? match[0].replace(/\/$/, "") : "";
}

function getAtlassianConfig(input = "") {
  return {
    baseUrl:
      (process.env.ATLASSIAN_BASE_URL ?? "").trim().replace(/\/$/, "") ||
      inferAtlassianBaseUrl(input),
    email: (process.env.ATLASSIAN_EMAIL ?? "").trim(),
    apiToken: (process.env.ATLASSIAN_API_TOKEN ?? "").trim(),
  };
}

function hasAtlassianConfig(input = "") {
  const config = getAtlassianConfig(input);
  return Boolean(config.baseUrl && config.email && config.apiToken);
}

function buildBasicAuthHeader(input = "") {
  const { email, apiToken } = getAtlassianConfig(input);
  return `Basic ${Buffer.from(`${email}:${apiToken}`).toString("base64")}`;
}

async function atlassianRequest(path, input = "") {
  const { baseUrl } = getAtlassianConfig(input);
  const response = await fetch(`${baseUrl}${path}`, {
    headers: {
      Accept: "application/json",
      Authorization: buildBasicAuthHeader(input),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Atlassian request failed (${response.status}): ${body}`);
  }

  return response.json();
}

function stripHtml(input) {
  return input
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTextFromAdf(node) {
  if (!node) {
    return "";
  }

  if (Array.isArray(node)) {
    return node.map((item) => extractTextFromAdf(item)).filter(Boolean).join(" ");
  }

  if (typeof node === "string") {
    return node;
  }

  const directText = typeof node.text === "string" ? node.text : "";
  const nestedText = extractTextFromAdf(node.content);
  return [directText, nestedText].filter(Boolean).join(" ").trim();
}

function extractUrlsFromAdf(node) {
  const urls = new Set();

  function walk(n) {
    if (!n) return;

    if (Array.isArray(n)) {
      for (const item of n) walk(item);
      return;
    }

    if (typeof n !== "object") return;

    if (n.type === "inlineCard" && n.attrs?.url) {
      urls.add(n.attrs.url);
    }

    if (Array.isArray(n.marks)) {
      for (const mark of n.marks) {
        if (mark.type === "link" && mark.attrs?.href) {
          urls.add(mark.attrs.href);
        }
      }
    }

    if (typeof n.text === "string") {
      const urlMatches = n.text.match(/https?:\/\/[^\s<>"']+/gi);
      if (urlMatches) {
        for (const u of urlMatches) urls.add(u);
      }
    }

    if (n.content) walk(n.content);
  }

  walk(node);
  return [...urls];
}

function extractAllConfluencePageIds(urls, maxCount = 6) {
  const seen = new Set();
  const ids = [];

  for (const url of urls) {
    if (ids.length >= maxCount) break;
    if (!/confluence|\/wiki\//i.test(url)) continue;

    const pageId = detectConfluencePageId(url);
    if (pageId && !seen.has(pageId)) {
      seen.add(pageId);
      ids.push({ pageId, url });
    }
  }

  return ids;
}

function categorizeUrls(urls) {
  const confluence = [];
  const other = [];

  for (const url of urls) {
    if (/confluence|\/wiki\//i.test(url)) {
      confluence.push(url);
    } else if (/^https?:\/\//i.test(url)) {
      other.push(url);
    }
  }

  return { confluence, other };
}

function describeExternalUrl(url) {
  if (/docs\.google\.com/i.test(url)) return "Google Doc";
  if (/drive\.google\.com/i.test(url)) return "Google Drive file";
  if (/sheets\.google\.com/i.test(url)) return "Google Sheet";
  if (/figma\.com/i.test(url)) return "Figma design";
  if (/miro\.com/i.test(url)) return "Miro board";
  if (/notion\.so/i.test(url)) return "Notion page";
  return "External link";
}

function summarizeText(text, limit = 3500) {
  const normalized = text.replace(/\s+/g, " ").trim();
  return normalized.length <= limit ? normalized : `${normalized.slice(0, limit)}...`;
}

function detectJiraKey(input) {
  const match = input.match(/\b[A-Z][A-Z0-9]+-\d+\b/);
  return match ? match[0] : null;
}

function detectConfluencePageId(input) {
  const pageMatch = input.match(/\/pages\/(\d+)(?:\/|$)/i);
  if (pageMatch) {
    return pageMatch[1];
  }

  const editV2Match = input.match(/\/pages\/edit-v2\/(\d+)/i);
  if (editV2Match) {
    return editV2Match[1];
  }

  const editMatch = input.match(/\/pages\/edit\/(\d+)/i);
  if (editMatch) {
    return editMatch[1];
  }

  const viewPageMatch = input.match(/\/pages\/viewpage\.action\?.*pageId=(\d+)/i);
  if (viewPageMatch) {
    return viewPageMatch[1];
  }

  const queryMatch = input.match(/[?&]pageId=(\d+)/i);
  if (queryMatch) {
    return queryMatch[1];
  }

  const contentIdMatch = input.match(/[?&](?:contentId|id)=(\d+)/i);
  return contentIdMatch ? contentIdMatch[1] : null;
}

function detectConfluenceShortLink(input) {
  const match = input.match(/\/wiki\/x\/([A-Za-z0-9_-]+)/i) ?? input.match(/\/x\/([A-Za-z0-9_-]+)/i);
  return match ? match[1] : null;
}

function detectContextType(input) {
  if (detectJiraKey(input)) {
    return "jira";
  }

  if (detectConfluencePageId(input) || /confluence|\/wiki\//i.test(input)) {
    return "confluence";
  }

  return "manual";
}

function looksLikeReferenceOnly(input, sourceType) {
  if (sourceType === "jira") {
    const jiraKey = detectJiraKey(input);
    return Boolean(jiraKey && input.trim() === jiraKey);
  }

  if (sourceType === "confluence") {
    return Boolean(detectConfluencePageId(input) || /^https?:\/\/\S+$/i.test(input.trim()));
  }

  return false;
}

async function resolveConfluencePage(pageId, warnings, sourceInput = "") {
  const page = await atlassianRequest(
    `/wiki/rest/api/content/${encodeURIComponent(pageId)}?expand=body.storage`,
    sourceInput,
  );
  const pageTitle = page.title ?? `Confluence page ${pageId}`;
  const pageBody = stripHtml(page.body?.storage?.value ?? "");

  return {
    displayLabel: `Confluence ${pageTitle}`,
    requirementText: summarizeText([pageTitle, pageBody].filter(Boolean).join("\n\n")),
    warnings,
  };
}

async function resolveJiraIssue(issueKey, warnings) {
  const issue = await atlassianRequest(
    `/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=summary,description,issuetype,status,priority,components,labels,environment,fixVersions,customfield_10014,comment`,
  );
  const summary = issue.fields?.summary ?? issueKey;
  const issueTypeName = (issue.fields?.issuetype?.name ?? "").toLowerCase();
  const isBug = issueTypeName === "bug" || issueTypeName === "defect";
  const description = summarizeText(extractTextFromAdf(issue.fields?.description));

  const details = [
    issue.fields?.issuetype?.name ? `Issue Type: ${issue.fields.issuetype.name}` : "",
    issue.fields?.status?.name ? `Status: ${issue.fields.status.name}` : "",
    issue.fields?.priority?.name ? `Priority: ${issue.fields.priority.name}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const extraSections = [];

  const components = (issue.fields?.components ?? []).map((c) => c.name).filter(Boolean);
  if (components.length > 0) {
    extraSections.push(`Components: ${components.join(", ")}`);
  }

  const labels = issue.fields?.labels ?? [];
  if (labels.length > 0) {
    extraSections.push(`Labels: ${labels.join(", ")}`);
  }

  const environment = typeof issue.fields?.environment === "string"
    ? issue.fields.environment.trim()
    : extractTextFromAdf(issue.fields?.environment).trim();
  if (environment) {
    extraSections.push(`Environment: ${environment}`);
  }

  const fixVersions = (issue.fields?.fixVersions ?? []).map((v) => v.name).filter(Boolean);
  if (fixVersions.length > 0) {
    extraSections.push(`Fix Versions: ${fixVersions.join(", ")}`);
  }

  const epicSummary = issue.fields?.customfield_10014;
  if (typeof epicSummary === "string" && epicSummary.trim()) {
    extraSections.push(`Epic: ${epicSummary.trim()}`);
  }

  if (isBug) {
    const commentBodies = (issue.fields?.comment?.comments ?? [])
      .slice(-5)
      .map((c) => extractTextFromAdf(c.body))
      .filter((t) => t.length > 10);
    if (commentBodies.length > 0) {
      extraSections.push(
        `Recent Comments (last ${commentBodies.length}):\n${commentBodies.map((c) => `- ${summarizeText(c, 400)}`).join("\n")}`,
      );
    }
  }

  const allUrls = extractUrlsFromAdf(issue.fields?.description);
  const { confluence: confluenceUrls, other: otherUrls } = categorizeUrls(allUrls);
  const confluencePages = extractAllConfluencePageIds(confluenceUrls);

  const bugPreamble = isBug
    ? "=== BUG REPORT ===\nThis is a Bug/Defect ticket. Analyze the bug pattern: understand what is broken, what the expected behavior should be, and what areas of the product are affected.\n"
    : "";

  let requirementText = summarizeText(
    [bugPreamble, summary, details, extraSections.join("\n"), description].filter(Boolean).join("\n\n"),
    4500,
  );

  if (confluencePages.length > 0) {
    const results = await Promise.allSettled(
      confluencePages.map(({ pageId }) => resolveConfluencePage(pageId, [], "")),
    );

    const fetchedDocs = [];
    let failedCount = 0;

    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      if (result.status === "fulfilled") {
        fetchedDocs.push(result.value);
      } else {
        failedCount++;
      }
    }

    if (fetchedDocs.length > 0) {
      const linkedSections = fetchedDocs
        .map((doc) => `--- ${doc.displayLabel} ---\n${doc.requirementText}`)
        .join("\n\n");

      requirementText = summarizeText(
        `${requirementText}\n\n=== Linked Confluence Documents (${fetchedDocs.length}) ===\n${linkedSections}`,
        7000,
      );

      warnings.push(
        `Read ${fetchedDocs.length} linked Confluence doc${fetchedDocs.length > 1 ? "s" : ""} from the Jira ticket: ${fetchedDocs.map((d) => d.displayLabel).join(", ")}.`,
      );
    }

    if (failedCount > 0) {
      warnings.push(
        `${failedCount} linked Confluence doc${failedCount > 1 ? "s" : ""} could not be fetched.`,
      );
    }
  }

  if (otherUrls.length > 0) {
    const descriptions = [...new Set(otherUrls.map((u) => describeExternalUrl(u)))];
    warnings.push(
      `Also linked in the ticket: ${descriptions.join(", ")}. These cannot be read automatically -- paste key content manually if needed.`,
    );
  }

  return {
    displayLabel: `Jira ${issueKey}${isBug ? " (Bug)" : ""}`,
    requirementText,
    warnings,
    isBug,
  };
}

function detectAllJiraKeys(input) {
  const matches = input.match(/\b[A-Z][A-Z0-9]+-\d+\b/g);
  return matches ? [...new Set(matches)] : [];
}

function detectAllConfluencePageIds(input) {
  const urls = input.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
  const seen = new Set();
  const result = [];
  for (const url of urls) {
    if (!/confluence|\/wiki\//i.test(url)) continue;
    const pageId = detectConfluencePageId(url);
    if (pageId && !seen.has(pageId)) {
      seen.add(pageId);
      result.push({ pageId, url });
    }
  }
  return result;
}

export async function resolveRequirementContext(rawInput) {
  const input = rawInput.trim();
  const warnings = [];

  if (!input) {
    return {
      sourceType: "manual",
      displayLabel: "Manual context",
      requirementText: "",
      warnings: ["No requirement context was provided."],
    };
  }

  const jiraKeys = detectAllJiraKeys(input);
  const confluenceRefs = detectAllConfluencePageIds(input);
  const hasMultipleSources = jiraKeys.length + confluenceRefs.length > 1;

  const sourceType = jiraKeys.length > 0 ? "jira" : confluenceRefs.length > 0 ? "confluence" : "manual";

  if ((sourceType === "jira" || sourceType === "confluence") && !hasAtlassianConfig(input)) {
    if (looksLikeReferenceOnly(input, sourceType)) {
      warnings.push(
        sourceType === "confluence"
          ? "Confluence link was detected, but the document could not be fetched because Atlassian integration is not configured in the runtime. Paste a short PRD summary together with the link, or configure ATLASSIAN_EMAIL and ATLASSIAN_API_TOKEN so the tool can read the page."
          : "Jira reference was detected, but the issue could not be fetched because Atlassian integration is not configured in the runtime. Paste a short requirement summary together with the Jira reference, or configure ATLASSIAN_EMAIL and ATLASSIAN_API_TOKEN.",
      );
    }
    return {
      sourceType,
      displayLabel:
        sourceType === "jira" ? "Jira reference (not fetched)" : "Confluence reference (not fetched)",
      requirementText: input,
      warnings,
    };
  }

  if (jiraKeys.length === 0 && confluenceRefs.length === 0) {
    return {
      sourceType: "manual",
      displayLabel: "Manual context",
      requirementText: input,
      warnings,
    };
  }

  const resolvedSections = [];
  const displayLabels = [];

  if (jiraKeys.length > 0) {
    const jiraResults = await Promise.allSettled(
      jiraKeys.map((key) => resolveJiraIssue(key, [])),
    );
    for (let i = 0; i < jiraResults.length; i++) {
      const result = jiraResults[i];
      if (result.status === "fulfilled") {
        displayLabels.push(result.value.displayLabel);
        resolvedSections.push(result.value.requirementText);
        if (result.value.warnings?.length > 0) {
          warnings.push(...result.value.warnings);
        }
      } else {
        warnings.push(`Failed to fetch Jira ${jiraKeys[i]}: ${result.reason instanceof Error ? result.reason.message : "Unknown error"}`);
      }
    }
  }

  if (confluenceRefs.length > 0) {
    const confResults = await Promise.allSettled(
      confluenceRefs.map(({ pageId, url }) => resolveConfluencePage(pageId, [], url)),
    );
    for (let i = 0; i < confResults.length; i++) {
      const result = confResults[i];
      if (result.status === "fulfilled") {
        displayLabels.push(result.value.displayLabel);
        resolvedSections.push(result.value.requirementText);
      } else {
        warnings.push(`Failed to fetch Confluence page ${confluenceRefs[i].pageId}: ${confResults[i].reason instanceof Error ? confResults[i].reason.message : "Unknown error"}`);
      }
    }
  }

  // Extract remaining free text that isn't a Jira key or Confluence URL
  let remainingText = input;
  for (const key of jiraKeys) {
    remainingText = remainingText.replace(new RegExp(`https?://[^\\s]*${key.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}[^\\s]*`, "gi"), "");
    remainingText = remainingText.replace(new RegExp(`\\b${key.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, "g"), "");
  }
  for (const ref of confluenceRefs) {
    remainingText = remainingText.replace(ref.url, "");
  }
  remainingText = remainingText.replace(/https?:\/\/[^\s]+atlassian\.net[^\s]*/gi, "").trim();
  remainingText = remainingText.replace(/\n{3,}/g, "\n\n").trim();

  if (remainingText.length > 20) {
    displayLabels.push("QA Notes");
    resolvedSections.push(remainingText);
  }

  if (resolvedSections.length === 0) {
    return {
      sourceType: "manual",
      displayLabel: "Manual context",
      requirementText: input,
      warnings,
    };
  }

  const totalSources = resolvedSections.length;
  const combinedText = totalSources > 1
    ? resolvedSections.map((s, i) => `=== Source ${i + 1}: ${displayLabels[i]} ===\n${s}`).join("\n\n")
    : resolvedSections[0];

  const maxLen = totalSources > 1 ? 12000 : 7000;

  return {
    sourceType,
    displayLabel: displayLabels.join(" + "),
    requirementText: summarizeText(combinedText, maxLen),
    warnings,
  };
}
