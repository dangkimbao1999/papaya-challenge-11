import { seededClaimCases } from "@/lib/domain/seed-data";
import { runSeededAssessment } from "@/lib/server/assessment/service";

async function main() {
  const results = [];

  for (const seedCase of seededClaimCases) {
    const run = await runSeededAssessment(seedCase.id);
    results.push({
      caseId: seedCase.id,
      expected: seedCase.expectedOutcome,
      actual: run.report.outcome,
      matched: seedCase.expectedOutcome === run.report.outcome,
    });
  }

  console.table(results);

  const failed = results.filter((result) => !result.matched);
  if (failed.length > 0) {
    throw new Error(`Seed verification failed for: ${failed.map((item) => item.caseId).join(", ")}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

