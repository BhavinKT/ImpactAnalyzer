import { NextResponse } from "next/server";

import { listBranches } from "@/lib/github";
import { isAllowedOrganization } from "@/lib/runtime-config";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const organization = searchParams.get("org") ?? "";
  const repository = searchParams.get("repo") ?? "";

  if (!isAllowedOrganization(organization) || !repository) {
    return NextResponse.json(
      { error: "Select a supported organization and repository first." },
      { status: 400 },
    );
  }

  try {
    const branches = await listBranches(organization, repository);
    return NextResponse.json({ branches });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unable to fetch branches from GitHub.",
      },
      { status: 500 },
    );
  }
}
