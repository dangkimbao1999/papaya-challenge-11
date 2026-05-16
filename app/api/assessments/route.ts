import { NextResponse } from "next/server";

import { runSeededAssessment, runUploadAssessment } from "@/lib/server/assessment/service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const mode = String(formData.get("mode") ?? "");

    if (mode === "SEEDED") {
      const seedCaseId = String(formData.get("seedCaseId") ?? "");
      if (!seedCaseId) {
        return NextResponse.json({ error: "seedCaseId is required for seeded assessments." }, { status: 400 });
      }

      return NextResponse.json(await runSeededAssessment(seedCaseId));
    }

    if (mode === "UPLOAD") {
      const files = formData
        .getAll("files")
        .filter((value): value is File => value instanceof File && value.type === "application/pdf");

      if (files.length === 0) {
        return NextResponse.json({ error: "At least one PDF is required for upload assessment." }, { status: 400 });
      }

      return NextResponse.json(await runUploadAssessment(files));
    }

    return NextResponse.json({ error: "Unsupported assessment mode." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

