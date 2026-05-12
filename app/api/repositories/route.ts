import { NextResponse } from "next/server";

import { listRepositories } from "@/lib/github";
import { isAllowedOrganization } from "@/lib/runtime-config";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const organization = searchParams.get("org") ?? "";

  if (!isAllowedOrganization(organization)) {
    return NextResponse.json(
      { error: "Select a supported organization to load repositories." },
      { status: 400 },
    );
  }

  try {
    const repositories = await listRepositories(organization);
    return NextResponse.json({ repositories });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to fetch repositories from GitHub.",
      },
      { status: 500 },
    );
  }
}
