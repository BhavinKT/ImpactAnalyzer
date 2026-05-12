const genericGuidance = {
  repositorySummary:
    "Generate QA scenarios using observable user behavior, data correctness, state transitions, and regression impact.",
  styleRules: [
    "Write executable QA scenarios, not file-level coverage statements.",
    "Prefer user-visible behavior, validations, and expected outcomes.",
    "Avoid mentioning source file names, classes, or controllers unless necessary for traceability.",
    "Include state changes such as navigation, refresh, cache reuse, session change, reconnect, and background-to-foreground transitions where relevant.",
  ],
  scenarioExamples: [
    "Verify the impacted user flow still shows correct data after refresh and navigation.",
    "Validate login, logout, and account-switch behavior for the changed module.",
    "Confirm loading, empty, success, and error states remain consistent after the change.",
  ],
  flows: [
    {
      title: "Core flow smoke validation",
      priority: "High",
      keywords: [],
      scenario:
        "Validate the primary impacted user journey end to end, including entry point navigation, successful data load, and expected UI state after the selected branch changes.",
    },
    {
      title: "Navigation and state retention",
      priority: "High",
      keywords: ["screen", "component", "widget", "navigation", "tab", "search"],
      scenario:
        "Verify navigation across the impacted module keeps data, selection state, and visible summaries accurate without stale or inconsistent UI values.",
    },
    {
      title: "Session and refresh handling",
      priority: "Medium",
      keywords: ["login", "logout", "session", "auth", "token", "cache"],
      scenario:
        "Validate refresh, relaunch, and session changes so the impacted flow always shows data for the correct user and does not reuse stale state.",
    },
    {
      title: "Realtime and recovery behavior",
      priority: "Medium",
      keywords: ["socket", "stream", "reconnect", "foreground", "background", "poll"],
      scenario:
        "Confirm realtime updates continue correctly after app resume, reconnect, or retry, and that the impacted module recovers without duplicate or missing data.",
    },
  ],
  impactAreas: {
    screens: [
      {
        label: "Primary impacted screen flow",
        keywords: ["screen", "component", "widget", "view", "tab"],
      },
    ],
    apis: [
      {
        label: "Backend API integration flow",
        keywords: ["/api/", "client", "repository", "remote", "network", "http"],
      },
    ],
    services: [
      {
        label: "Session and data service flow",
        keywords: ["service", "auth", "session", "cache", "socket"],
      },
    ],
  },
};

const repositoryGuidance = {
  "coindcx-app/coindcx_app-production": {
    repositorySummary:
      "This repository includes trading and wallet-related user journeys. Prefer QA scenarios around bottom strip data, wallet bottom sheet behavior, tab navigation, search and market navigation, red dot visibility, session correctness, caching, and realtime socket updates.",
    styleRules: [
      ...genericGuidance.styleRules,
      "Use product language such as bottom strip, wallet bottom sheet, market navigation, red dot, socket updates, and background-to-foreground recovery when relevant.",
      "Focus on scenarios a QA engineer can execute directly in the app without reading code.",
    ],
    scenarioExamples: [
      "Verify that the data on the bottom strip and wallet bottom sheet updates correctly after the selected change.",
      "Ensure tab navigation keeps bottom strip and wallet bottom sheet data accurate and consistent.",
      "Validate login and logout scenarios so the displayed data always belongs to the correct user.",
      "Verify red dot visibility changes correctly when the related position state opens or closes.",
      "Check market navigation so data is not cached incorrectly and reflects the latest backend or socket updates.",
      "Validate socket connectivity by confirming updates are received after the app moves from background to foreground.",
    ],
    flows: [
      {
        title: "Bottom strip and wallet bottom sheet",
        priority: "High",
        keywords: ["bottom_strip", "wallet", "sheet", "perps_bottom_strip", "strip"],
        scenario:
          "Verify that the bottom strip and wallet bottom sheet show the latest values after refresh, reopen, and return navigation, with no stale or mismatched data.",
      },
      {
        title: "Tab navigation consistency",
        priority: "High",
        keywords: ["future_tab", "amt_future_tab_items", "tab_navigation"],
        scenario:
          "Ensure switching tabs preserves correct summaries, selections, and bottom strip details, and does not introduce inconsistent values after returning to the impacted tab.",
      },
      {
        title: "User session correctness",
        priority: "High",
        keywords: ["login", "logout", "auth", "session", "okto_auth_service", "user_switch"],
        scenario:
          "Validate login, logout, and user-switch scenarios so wallet and trading data always map to the active user and no previous-session data remains visible.",
      },
      {
        title: "Red dot state behavior",
        priority: "Medium",
        keywords: ["red_dot", "indicator", "position_open", "position_close"],
        scenario:
          "Verify red dot visibility updates correctly when the related position state changes, including open, close, and reset transitions.",
      },
      {
        title: "Market navigation and caching",
        priority: "Medium",
        keywords: ["search", "market", "cache", "search_provider_delegate", "navigation"],
        scenario:
          "Check market search and navigation flows to ensure data is not cached incorrectly and the impacted screens show the latest market state after repeated navigation.",
      },
      {
        title: "Market switcher category layer",
        priority: "High",
        keywords: [
          "category",
          "categories",
          "sub-category",
          "sub_category",
          "subcategories",
          "market switcher",
          "market_switcher",
          "stocks",
          "indices",
          "commodities",
          "pre-ipo",
          "category layer",
        ],
        scenario:
          "Verify the US Stock Futures market switcher shows the correct dynamic category list, order, and default selection, and that changing category refreshes the visible contracts without stale tabs or mismatched data.",
      },
      {
        title: "Backend-driven category configuration",
        priority: "High",
        keywords: [
          "config",
          "configuration",
          "mapping",
          "backend",
          "sub_category",
          "subcategories",
          "market_switcher",
          "category",
        ],
        scenario:
          "Validate config-driven category behavior by checking backend-to-UI mapping, empty or partial config fallback, and stable rendering after refresh, relaunch, and repeated navigation.",
      },
      {
        title: "Socket and app lifecycle recovery",
        priority: "High",
        keywords: ["socket", "stream", "foreground", "background", "reconnect"],
        scenario:
          "Validate socket-driven updates when the app moves from background to foreground, including reconnect behavior, resumed data updates, and no duplicate or missed refreshes.",
      },
      {
        title: "Options chain list interaction",
        priority: "High",
        keywords: [
          "dcx_options",
          "options_chains",
          "chain_list",
          "chain_list_view",
          "options",
          "chain",
          "contract",
          "strike",
        ],
        scenario:
          "Validate the options chain list flow by checking contract list rendering, contract selection, and visible chain details after refresh, scroll, and repeat navigation.",
      },
      {
        title: "Perps history and summary UI",
        priority: "High",
        keywords: [
          "history_screen",
          "overview_section",
          "header_controller",
          "laverage",
          "leverage",
          "history",
          "overview",
          "summary",
          "header",
        ],
        scenario:
          "Verify the US Perps history and summary UI shows the correct values, labels, and leverage-related details across header, overview, and history views.",
      },
      {
        title: "Localization and copy validation",
        priority: "Medium",
        keywords: [
          "messages_",
          "intl_",
          "l10n",
          ".arb",
          "constants",
          "label",
          "labels",
          "copy",
          "localized",
          "localization",
          "translation",
          "text",
          "string",
        ],
        scenario:
          "Validate updated labels, translations, and copy on the impacted screens, including English and localized text rendering, truncation, and fallback behavior.",
      },
      {
        title: "App launch and prefetch stability",
        priority: "Medium",
        keywords: ["prefetch", "app_launch", "advertising_id_prefetch"],
        scenario:
          "Check app launch and prefetch behavior to ensure the impacted screen loads without delay, missing data, or incorrect preloaded state after a cold start.",
      },
    ],
    impactAreas: {
      screens: [
        {
          label: "US Perps bottom strip",
          keywords: ["bottom_strip", "us_perps_bottom_strip", "strip"],
        },
        {
          label: "Wallet bottom sheet",
          keywords: ["wallet", "sheet", "calculator", "dcx_bs"],
        },
        {
          label: "Futures tab and main trading screen",
          keywords: ["future_tab", "amt_future_tab_items", "main_screen", "perps"],
        },
        {
          label: "Market search and navigation",
          keywords: ["search", "market", "navigation"],
        },
        {
          label: "US Stock Futures market switcher",
          keywords: [
            "category",
            "categories",
            "sub-category",
            "sub_category",
            "subcategories",
            "market switcher",
            "market_switcher",
            "stocks",
            "indices",
            "commodities",
            "pre-ipo",
          ],
        },
      ],
      apis: [
        {
          label: "None expected for frontend-only branch unless API contract usage changed",
          keywords: ["client", "/api/", "remote", "network", "http", "graphql"],
        },
      ],
      services: [
        {
          label: "Authentication and session handling",
          keywords: ["auth", "login", "logout", "okto_auth_service", "session"],
        },
        {
          label: "Realtime socket update handling",
          keywords: ["socket", "stream", "foreground", "background"],
        },
        {
          label: "Wallet and perps state management",
          keywords: ["wallet", "datastore", "base_controller", "perps"],
        },
        {
          label: "Market switcher state and category mapping",
          keywords: [
            "category",
            "categories",
            "sub_category",
            "subcategories",
            "market switcher",
            "market_switcher",
            "mapping",
            "config",
          ],
        },
      ],
    },
  },
};

function buildRepoKey(org, repo) {
  return `${org}/${repo}`;
}

function getGuidance(org, repo) {
  return repositoryGuidance[buildRepoKey(org, repo)] ?? genericGuidance;
}

function buildSearchText(changedFiles) {
  return changedFiles
    .map((file) => `${file.fileName ?? ""} ${file.filePath ?? ""} ${file.changeType ?? ""}`)
    .join(" ")
    .toLowerCase();
}

function scoreFlow(flow, searchText) {
  if (!flow.keywords || flow.keywords.length === 0) {
    return 0;
  }

  return flow.keywords.reduce(
    (score, keyword) => (searchText.includes(keyword.toLowerCase()) ? score + 2 : score),
    0,
  );
}

function extractKeyRequirements(text, maxItems = 8) {
  const sentences = text
    .replace(/\n+/g, ". ")
    .split(/[.;!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15 && s.length < 300);

  const actionPatterns = [
    /\b(should|must|shall|need to|has to|will|allow|enable|display|show|hide|validate|verify|ensure|support|add|remove|update|create|delete|fix|change|modify|configure|load|fetch|render|redirect|navigate|handle|trigger|block|prevent|restrict)\b/i,
  ];
  const actionSentences = sentences.filter((s) =>
    actionPatterns.some((pattern) => pattern.test(s)),
  );

  const results = actionSentences.length > 0 ? actionSentences : sentences;
  const unique = [...new Set(results)];
  return unique.slice(0, maxItems);
}

function buildRequirementDrivenTestCases(requirementText, limit = 5) {
  const trimmed = requirementText.trim();
  if (!trimmed || trimmed.length < 20) {
    return [];
  }

  const keyRequirements = extractKeyRequirements(trimmed, limit + 2);

  if (keyRequirements.length === 0) {
    return [];
  }

  const cases = [];
  const seen = new Set();

  const categoryRotation = ["Functional", "Functional", "Negative", "E2E", "Security", "UI", "Positive"];

  for (const requirement of keyRequirements) {
    if (cases.length >= limit) {
      break;
    }

    const cleaned = requirement.replace(/^\s*[-*•]\s*/, "").trim();
    if (!cleaned || cleaned.length < 15) {
      continue;
    }

    const scenario = `Verify that: ${cleaned.charAt(0).toUpperCase()}${cleaned.slice(1)}${cleaned.endsWith(".") ? "" : "."} Confirm the expected behavior is visible in the product after the change.`;
    const normalizedKey = scenario.toLowerCase();

    if (seen.has(normalizedKey)) {
      continue;
    }

    seen.add(normalizedKey);
    cases.push({
      id: `TC-AICA-${String(cases.length + 1).padStart(3, "0")}`,
      scenario,
      priority: cases.length < 3 ? "High" : "Medium",
      category: categoryRotation[cases.length % categoryRotation.length],
    });
  }

  return cases;
}

function expectsNoCodeChanges(requirementText) {
  const normalized = requirementText.trim().toLowerCase();

  if (!normalized) {
    return false;
  }

  return (
    /(^|\b)(no|zero)\s+(code\s+)?changes?(\s+(made|expected|required|needed|in\s+this\s+branch))?(\b|$)/.test(
      normalized,
    ) ||
    /(^|\b)(branch|pr|change)\s+should\s+(have\s+)?no\s+changes?(\b|$)/.test(normalized) ||
    /(^|\b)nothing\s+should\s+change(\b|$)/.test(normalized)
  );
}

function scoreArea(area, searchText) {
  if (!area.keywords || area.keywords.length === 0) {
    return 0;
  }

  return area.keywords.reduce(
    (score, keyword) => (searchText.includes(keyword.toLowerCase()) ? score + 2 : score),
    0,
  );
}

export function buildQaPromptGuidance(org, repo) {
  const guidance = getGuidance(org, repo);

  return {
    repositorySummary: guidance.repositorySummary,
    styleRules: guidance.styleRules,
    scenarioExamples: guidance.scenarioExamples,
    domainFlows: guidance.flows.map((flow) => ({
      title: flow.title,
      priority: flow.priority,
      scenario: flow.scenario,
    })),
    impactAreas: guidance.impactAreas,
  };
}

export function buildGuidedFallbackTestCases(org, repo, changedFiles, requirementText = "", limit = 5) {
  const guidance = getGuidance(org, repo);
  const searchText = buildSearchText(changedFiles);
  const normalizedRequirementText = requirementText.toLowerCase();
  const requirementDrivenCases = buildRequirementDrivenTestCases(requirementText, limit);

  const rankedFlows = guidance.flows
    .map((flow) => ({
      flow,
      diffScore: scoreFlow(flow, searchText),
      requirementScore: scoreFlow(flow, normalizedRequirementText),
    }))
    .map((entry) => ({
      ...entry,
      score: entry.diffScore * 2 + entry.requirementScore * 3,
    }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score || left.flow.title.localeCompare(right.flow.title));

  const selectedFlows = rankedFlows.map((entry) => entry.flow);

  const flowCategoryRotation = ["Functional", "E2E", "Negative", "UI", "Security", "Positive", "Functional"];
  const flowCases = selectedFlows.slice(0, limit).map((flow, index) => ({
    id: `TC-AICA-${String(index + 1).padStart(3, "0")}`,
    scenario: flow.scenario,
    priority: flow.priority,
    category: flowCategoryRotation[index % flowCategoryRotation.length],
  }));

  const mergedCases = [];
  const seen = new Set();

  for (const testCase of [...requirementDrivenCases, ...flowCases]) {
    const normalizedScenario = testCase.scenario.trim().toLowerCase();
    if (!normalizedScenario || seen.has(normalizedScenario)) {
      continue;
    }

    seen.add(normalizedScenario);
    mergedCases.push({
      id: `TC-AICA-${String(mergedCases.length + 1).padStart(3, "0")}`,
      scenario: testCase.scenario,
      priority: testCase.priority,
      category: testCase.category || "Functional",
    });

    if (mergedCases.length >= limit) {
      break;
    }
  }

  return mergedCases.slice(0, limit);
}

export function buildGuidedCoverageAssessment(org, repo, requirementText, changedFiles) {
  const guidance = getGuidance(org, repo);
  const normalizedRequirementText = requirementText.trim().toLowerCase();
  const changedFilesText = buildSearchText(changedFiles);

  if (expectsNoCodeChanges(requirementText)) {
    if ((changedFiles ?? []).length === 0) {
      return {
        status: "aligned",
        summary:
          "The provided context indicates that no code changes were expected, and the selected branch comparison also shows no changed files.",
        coveredAreas: [],
        potentialGaps: [],
      };
    }

    const changedFilePreview = (changedFiles ?? [])
      .slice(0, 3)
      .map((file) => file.fileName ?? file.filePath)
      .filter(Boolean);
    const changedFileSummary =
      changedFilePreview.length > 0
        ? `Changed files detected: ${changedFilePreview.join(", ")}.`
        : "Changed files were still detected in the selected branch.";

    return {
      status: "possibly_incomplete",
      summary:
        "The provided context indicates there should be no code changes in this branch, but the selected comparison still contains file changes.",
      coveredAreas: [],
      potentialGaps: [
        `Requirement context says "${requirementText.trim()}", but ${changedFiles.length} file(s) changed in the selected branch. ${changedFileSummary} Confirm whether the branch selection is wrong or unexpected code was pushed.`,
      ],
    };
  }

  if (normalizedRequirementText.length < 20) {
    return {
      status: "insufficient_evidence",
      summary:
        "The provided context is too limited to confidently assess whether the code changes fully cover the requirement.",
      coveredAreas: [],
      potentialGaps: [],
    };
  }

  const contextMatchedFlows = guidance.flows.filter(
    (flow) => scoreFlow(flow, normalizedRequirementText) > 0,
  );
  const changedMatchedFlows = guidance.flows.filter((flow) => scoreFlow(flow, changedFilesText) > 0);
  const coveredAreas = contextMatchedFlows
    .filter((flow) => changedMatchedFlows.some((candidate) => candidate.title === flow.title))
    .map((flow) => flow.title);
  const potentialGaps = contextMatchedFlows
    .filter((flow) => !changedMatchedFlows.some((candidate) => candidate.title === flow.title))
    .map((flow) => flow.title);

  if (coveredAreas.length === 0 && contextMatchedFlows.length === 0) {
    return {
      status: "insufficient_evidence",
      summary:
        "The requirement context could not be mapped confidently to known product flows, so coverage needs manual review.",
      coveredAreas: [],
      potentialGaps: [],
    };
  }

  if (coveredAreas.length > 0 && potentialGaps.length === 0) {
    return {
      status: "aligned",
      summary:
        "The changed files appear to align with the requirement areas identified from the provided context.",
      coveredAreas,
      potentialGaps: [],
    };
  }

  return {
    status: "possibly_incomplete",
    summary:
      "Some requirement areas are reflected in the code diff, but a few expected flows were not strongly evident from the changed files.",
    coveredAreas,
    potentialGaps,
  };
}

export function isWeakQaScenario(scenario) {
  const normalized = scenario.trim().toLowerCase();

  if (!normalized) {
    return true;
  }

  return (
    normalized.startsWith("verify regression coverage for ") ||
    normalized.includes("after comparing the selected branches") ||
    /^[a-z0-9_./-]+\.(dart|ts|tsx|js|jsx)$/.test(normalized) ||
    normalized.length < 35
  );
}

export function buildGuidedImpactSummary(org, repo, changedFiles) {
  const guidance = getGuidance(org, repo);
  const searchText = buildSearchText(changedFiles);

  function selectAreas(areas, limit = 5) {
    return (areas ?? [])
      .map((area) => ({
        ...area,
        score: scoreArea(area, searchText),
      }))
      .filter((area) => area.score > 0)
      .sort((left, right) => right.score - left.score || left.label.localeCompare(right.label))
      .slice(0, limit)
      .map((area) => area.label);
  }

  const impactedScreens = selectAreas(guidance.impactAreas?.screens, 5);
  const impactedApis = selectAreas(guidance.impactAreas?.apis, 5).filter(
    (label) => label !== "None expected for frontend-only branch unless API contract usage changed",
  );
  const impactedServices = selectAreas(guidance.impactAreas?.services, 5);

  return {
    impactedScreens,
    impactedApis,
    impactedServices,
  };
}
