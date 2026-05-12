import { NextResponse } from "next/server";

import { buildComparisonResult } from "@/lib/analysis";
import type { ImportedTestCase } from "@/lib/dashboard-types";
import { compareBranches } from "@/lib/github";
import { isAllowedOrganization } from "@/lib/runtime-config";

type ComparePayload = {
  organization?: string;
  repository?: string;
  baseBranch?: string;
  featureBranch?: string;
  featureBranchCompareRef?: string;
  requirementContextInput?: string;
  importedTestCases?: ImportedTestCase[];
};

export async function POST(request: Request) {
  const payload = (await request.json()) as ComparePayload;
  const organization = payload.organization?.trim() ?? "";
  const repository = payload.repository?.trim() ?? "";
  const baseBranch = payload.baseBranch?.trim() ?? "";
  const featureBranch = payload.featureBranch?.trim() ?? "";
  const featureBranchCompareRef = payload.featureBranchCompareRef?.trim() ?? featureBranch;
  const requirementContextInput = payload.requirementContextInput?.trim() ?? "";
  const importedTestCases = Array.isArray(payload.importedTestCases) ? payload.importedTestCases : undefined;

  if (
    !isAllowedOrganization(organization) ||
    !repository ||
    !baseBranch ||
    !featureBranch ||
    !requirementContextInput
  ) {
    return NextResponse.json(
      {
        error:
          "Organization, repository, base branch, feature branch, and requirement context are required.",
      },
      { status: 400 },
    );
  }

  try {
    const files = await compareBranches(
      organization,
      repository,
      baseBranch,
      featureBranchCompareRef,
    );

    const result = await buildComparisonResult({
      organization,
      repository,
      baseBranch,
      featureBranch,
      requirementContextInput,
      files,
      importedTestCases,
    });

    return NextResponse.json({ result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to compare the selected branches.";

    return NextResponse.json(
      {
        error: /GitHub API request failed \(404\)/.test(message)
          ? "GitHub could not compare the selected base and feature branches. If this repository uses a different base branch than the suggested one, override the base branch manually and try again."
          : message,
      },
      { status: 500 },
    );
  }
}
