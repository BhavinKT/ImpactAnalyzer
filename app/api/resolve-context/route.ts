import { NextResponse } from "next/server";

import { resolveRequirementContext } from "@/lib/requirement-context";

type ResolvePayload = {
  requirementContextInput?: string;
};

export async function POST(request: Request) {
  const payload = (await request.json()) as ResolvePayload;
  const input = payload.requirementContextInput?.trim() ?? "";

  if (!input) {
    return NextResponse.json(
      { error: "Requirement context input is required." },
      { status: 400 },
    );
  }

  try {
    const resolved = await resolveRequirementContext(input);

    return NextResponse.json({ resolved });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to resolve requirement context.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
