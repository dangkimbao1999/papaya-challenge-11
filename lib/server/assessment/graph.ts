import { Annotation, END, START, StateGraph } from "@langchain/langgraph";

import type {
  AssessmentReport,
  BenefitCalculationResult,
  DocumentFactExtraction,
  ExtractedClaimFacts,
  FactReconciliation,
  LookupPolicyResult,
  MedicalNecessityResult,
  UploadedDocument,
  VerifiedDocument,
} from "@/lib/domain/types";
import { buildAssessmentReport } from "@/lib/server/assessment/report-builder";
import { reconcileClaimFacts } from "@/lib/server/assessment/reconcile";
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
  documentFactExtractions: Annotation<DocumentFactExtraction[]>({
    reducer: (_current, incoming) => incoming,
    default: () => [],
  }),
  reconciliation: Annotation<FactReconciliation | undefined>({
    reducer: (_current, incoming) => incoming,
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

  const extractFactsPerDocumentNode = async (state: typeof AssessmentState.State) => {
    const documentFactExtractions: DocumentFactExtraction[] = [];
    for (const document of state.verifiedDocuments.filter((item) => item.status !== "UNREADABLE")) {
      documentFactExtractions.push(await deps.extractionProvider.extractDocumentFacts(document));
    }

    deps.trace.add(
      "llm.extractFactsPerDocument",
      "LLM",
      { provider: deps.extractionProvider.name, verifiedCount: state.verifiedDocuments.length },
      documentFactExtractions.map((extraction) => ({
        documentId: extraction.documentId,
        filename: extraction.filename,
        facts: extraction.facts,
        extractionMethod: extraction.extractionMethod,
      })),
    );
    return { documentFactExtractions };
  };

  const reconcileFactsNode = async (state: typeof AssessmentState.State) => {
    const reconciliation = reconcileClaimFacts(state.documentFactExtractions);
    deps.trace.add(
      "node.reconcileFacts",
      "NODE",
      { extractionCount: state.documentFactExtractions.length },
      {
        facts: reconciliation.facts,
        conflicts: reconciliation.conflicts.map((conflict) => ({
          field: conflict.field,
          values: conflict.values.map((value) => ({
            value: value.value,
            filename: value.filename,
          })),
        })),
        missingCriticalFields: reconciliation.missingCriticalFields,
      },
    );
    return {
      reconciliation,
      extractedClaimFacts: reconciliation.facts,
    };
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
    if (!state.policyResult || !state.medicalNecessityResult || !state.reconciliation) {
      throw new Error("Assessment prerequisites are missing before report generation.");
    }

    const report = buildAssessmentReport({
      assessmentId: `assessment-${Date.now()}`,
      source: state.source,
      seededCaseId: state.seededCaseId,
      verifiedDocuments: state.verifiedDocuments,
      documentFactExtractions: state.documentFactExtractions,
      reconciliation: state.reconciliation,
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
    .addNode("extractFactsPerDocument", extractFactsPerDocumentNode)
    .addNode("reconcileFacts", reconcileFactsNode)
    .addNode("lookupPolicy", lookupPolicyNode)
    .addNode("checkMedicalNecessity", medicalNecessityNode)
    .addNode("calculateBenefit", calculateBenefitNode)
    .addNode("buildReport", buildReportNode)
    .addEdge(START, "verifyDocuments")
    .addEdge("verifyDocuments", "extractFactsPerDocument")
    .addEdge("extractFactsPerDocument", "reconcileFacts")
    .addEdge("reconcileFacts", "lookupPolicy")
    .addEdge("lookupPolicy", "checkMedicalNecessity")
    .addEdge("checkMedicalNecessity", "calculateBenefit")
    .addEdge("calculateBenefit", "buildReport")
    .addEdge("buildReport", END)
    .compile();
}
