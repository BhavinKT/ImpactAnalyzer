import { NextResponse } from "next/server";

import { buildPrdTestResult } from "@/lib/analysis";

type GeneratePayload = {
  requirementContextInput?: string;
};

export async function POST(request: Request) {
  const payload = (await request.json()) as GeneratePayload;
  const requirementContextInput = payload.requirementContextInput?.trim() ?? "";

  if (!requirementContextInput) {
    return NextResponse.json(
      { error: "Requirement context is required to generate test cases." },
      { status: 400 },
    );
  }

  try {
    const result = await buildPrdTestResult({ requirementContextInput });

    return NextResponse.json({ result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to generate test cases.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
