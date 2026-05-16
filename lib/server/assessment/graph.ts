import { Annotation, END, START, StateGraph } from "@langchain/langgraph";

import type {
  AssessmentReport,
  BenefitCalculationResult,
  ExtractedClaimFacts,
  LookupPolicyResult,
  MedicalNecessityResult,
  UploadedDocument,
  VerifiedDocument,
} from "@/lib/domain/types";
import { buildAssessmentReport } from "@/lib/server/assessment/report-builder";
import type { TraceCollector } from "@/lib/server/assessment/trace";
import { calculateBenefit, checkMedicalNecessity, lookupPolicy, verifyDocument } from "@/lib/server/assessment/tools";
import type { ClaimExtractionProvider } from "@/lib/server/llm/provider";

const AssessmentState = Annotation.Root({
  source: Annotation<"SEEDED_CASE" | "UPLOAD">,
  seededCaseId: Annotation<string | undefined>,
  uploadedDocuments: Annotation<UploadedDocument[]>,
  verifiedDocuments: Annotation<VerifiedDocument[]>({
    reducer: (_current, incoming) => incoming,
    default: () => [],
  }),
  extractedClaimFacts: Annotation<ExtractedClaimFacts>({
    reducer: (_current, incoming) => incoming,
    default: () => ({}),
  }),
  policyResult: Annotation<LookupPolicyResult | undefined>({
    reducer: (_current, incoming) => incoming,
  }),
  medicalNecessityResult: Annotation<MedicalNecessityResult | undefined>({
    reducer: (_current, incoming) => incoming,
  }),
  benefitCalculation: Annotation<BenefitCalculationResult | undefined>({
    reducer: (_current, incoming) => incoming,
  }),
  report: Annotation<AssessmentReport | undefined>({
    reducer: (_current, incoming) => incoming,
  }),
});

interface GraphDependencies {
  trace: TraceCollector;
  extractionProvider: ClaimExtractionProvider;
}

export function createAssessmentGraph(deps: GraphDependencies) {
  const verifyDocumentsNode = async (state: typeof AssessmentState.State) => {
    const verifiedDocuments = [];
    for (const document of state.uploadedDocuments) {
      verifiedDocuments.push(await verifyDocument(document, deps.trace));
    }

    deps.trace.add(
      "node.verifyDocuments",
      "NODE",
      { documentCount: state.uploadedDocuments.length },
      verifiedDocuments.map((document) => ({
        filename: document.filename,
        status: document.status,
        detectedType: document.detectedType,
      })),
    );

    return { verifiedDocuments };
  };

  const extractFactsNode = async (state: typeof AssessmentState.State) => {
    const extractedClaimFacts = await deps.extractionProvider.extractClaimFacts(state.verifiedDocuments);
    deps.trace.add(
      "llm.extractClaimFacts",
      "LLM",
      { provider: deps.extractionProvider.name, verifiedCount: state.verifiedDocuments.length },
      extractedClaimFacts,
    );
    return { extractedClaimFacts };
  };

  const lookupPolicyNode = async (state: typeof AssessmentState.State) => {
    return {
      policyResult: lookupPolicy(state.extractedClaimFacts.policyId, state.extractedClaimFacts, deps.trace),
    };
  };

  const medicalNecessityNode = async (state: typeof AssessmentState.State) => {
    return {
      medicalNecessityResult: checkMedicalNecessity(
        state.extractedClaimFacts.diagnosis,
        state.extractedClaimFacts.procedure,
        deps.trace,
      ),
    };
  };

  const calculateBenefitNode = async (state: typeof AssessmentState.State) => {
    return {
      benefitCalculation: calculateBenefit(
        state.policyResult,
        state.extractedClaimFacts.claimType,
        state.extractedClaimFacts.submittedAmount,
        deps.trace,
      ),
    };
  };

  const buildReportNode = async (state: typeof AssessmentState.State) => {
    if (!state.policyResult || !state.medicalNecessityResult) {
      throw new Error("Assessment prerequisites are missing before report generation.");
    }

    const report = buildAssessmentReport({
      assessmentId: `assessment-${Date.now()}`,
      source: state.source,
      seededCaseId: state.seededCaseId,
      verifiedDocuments: state.verifiedDocuments,
      extractedClaimFacts: state.extractedClaimFacts,
      policyResult: state.policyResult,
      medicalNecessityResult: state.medicalNecessityResult,
      benefitCalculation: state.benefitCalculation,
    });

    deps.trace.add(
      "node.buildReport",
      "DECISION",
      { verifiedDocuments: state.verifiedDocuments.length },
      { outcome: report.outcome, reasons: report.recommendation.reasons },
    );

    return { report };
  };

  return new StateGraph(AssessmentState)
    .addNode("verifyDocuments", verifyDocumentsNode)
    .addNode("extractFacts", extractFactsNode)
    .addNode("lookupPolicy", lookupPolicyNode)
    .addNode("checkMedicalNecessity", medicalNecessityNode)
    .addNode("calculateBenefit", calculateBenefitNode)
    .addNode("buildReport", buildReportNode)
    .addEdge(START, "verifyDocuments")
    .addEdge("verifyDocuments", "extractFacts")
    .addEdge("extractFacts", "lookupPolicy")
    .addEdge("lookupPolicy", "checkMedicalNecessity")
    .addEdge("checkMedicalNecessity", "calculateBenefit")
    .addEdge("calculateBenefit", "buildReport")
    .addEdge("buildReport", END)
    .compile();
}

