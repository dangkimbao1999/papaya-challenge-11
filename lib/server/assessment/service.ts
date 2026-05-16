import { readFileSync } from "node:fs";
import path from "node:path";

import { getSeedCase } from "@/lib/domain/seed-data";
import type { UploadedDocument } from "@/lib/domain/types";
import { createAssessmentGraph } from "@/lib/server/assessment/graph";
import { TraceCollector } from "@/lib/server/assessment/trace";
import { createClaimExtractionProvider } from "@/lib/server/llm/provider";

export async function runSeededAssessment(seedCaseId: string) {
  const seedCase = getSeedCase(seedCaseId);
  if (!seedCase) {
    throw new Error(`Unknown seeded case: ${seedCaseId}`);
  }

  const seedPdfDir = path.join(process.cwd(), "seed-data", "pdfs");
  const documents: UploadedDocument[] = seedCase.seededDocuments.map((document) => ({
    id: document.id,
    filename: document.filename,
    declaredType: document.declaredType,
    bytes: readFileSync(path.join(seedPdfDir, path.basename(document.relativePath))),
  }));

  return runAssessment({
    source: "SEEDED_CASE",
    seededCaseId: seedCase.id,
    documents,
  });
}

export async function runUploadAssessment(files: File[]) {
  const documents: UploadedDocument[] = await Promise.all(
    files.map(async (file, index) => ({
      id: `upload-${index + 1}`,
      filename: file.name,
      bytes: Buffer.from(await file.arrayBuffer()),
    })),
  );

  return runAssessment({
    source: "UPLOAD",
    documents,
  });
}

async function runAssessment(input: {
  source: "SEEDED_CASE" | "UPLOAD";
  seededCaseId?: string;
  documents: UploadedDocument[];
}) {
  const trace = new TraceCollector();
  const graph = createAssessmentGraph({
    trace,
    extractionProvider: createClaimExtractionProvider(),
  });

  const result = await graph.invoke({
    source: input.source,
    seededCaseId: input.seededCaseId,
    uploadedDocuments: input.documents,
  });

  if (!result.report) {
    throw new Error("Assessment graph completed without a report.");
  }

  return {
    report: result.report,
    traces: trace.list(),
  };
}
