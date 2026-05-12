import { NextResponse } from "next/server";

import { getBranchCommitDetails } from "@/lib/github";
import { isAllowedOrganization } from "@/lib/runtime-config";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const org = searchParams.get("org");
  const repo = searchParams.get("repo");
  const branch = searchParams.get("branch");

  if (!org || !repo || !branch || !isAllowedOrganization(org)) {
    return NextResponse.json(
      { error: "org, repo, and branch query parameters are required." },
      { status: 400 },
    );
  }

  try {
    const details = await getBranchCommitDetails(org, repo, branch);

    return NextResponse.json({ details });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to fetch branch details.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
