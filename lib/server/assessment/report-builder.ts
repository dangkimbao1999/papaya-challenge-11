import type {
  AssessmentOutcome,
  AssessmentReport,
  BenefitCalculationResult,
  Citation,
  DocumentFactExtraction,
  ExtractedClaimFacts,
  FactReconciliation,
  LookupPolicyResult,
  MedicalNecessityResult,
  RecommendationReason,
  VerifiedDocument,
} from "@/lib/domain/types";
import { dedupeCitations } from "@/lib/server/assessment/utils";

interface ReportInput {
  assessmentId: string;
  source: "SEEDED_CASE" | "UPLOAD";
  seededCaseId?: string;
  verifiedDocuments: VerifiedDocument[];
  documentFactExtractions: DocumentFactExtraction[];
  reconciliation?: FactReconciliation;
  extractedClaimFacts: ExtractedClaimFacts;
  policyResult: LookupPolicyResult;
  medicalNecessityResult: MedicalNecessityResult;
  benefitCalculation?: BenefitCalculationResult;
}

const materialConflictFields = new Set([
  "policyId",
  "memberId",
  "claimType",
  "diagnosis",
  "procedure",
  "treatmentDate",
  "submittedAmount",
]);

function buildReasons(input: ReportInput): { outcome: AssessmentOutcome; reasons: RecommendationReason[] } {
  const { verifiedDocuments, policyResult, medicalNecessityResult, benefitCalculation, reconciliation } = input;
  const policyTerms = policyResult.productTerms;
  const claimType = input.extractedClaimFacts.claimType;
  const reasons: RecommendationReason[] = [];
  const materialConflicts =
    reconciliation?.conflicts.filter((conflict) => materialConflictFields.has(conflict.field)) ?? [];

  if (materialConflicts.length > 0) {
    reasons.push({
      code: "CONTRADICTING_EVIDENCE",
      message: `The submitted packet contains conflicting evidence for: ${materialConflicts
        .map((conflict) => conflict.field)
        .join(", ")}.`,
      citations: policyTerms?.moreInfoRules ?? [],
    });
    return { outcome: "REQUEST_MORE_INFO", reasons };
  }

  if (reconciliation && reconciliation.missingCriticalFields.length > 0) {
    reasons.push({
      code: "INSUFFICIENT_FACTS",
      message: `Core claim facts could not be consistently verified: ${reconciliation.missingCriticalFields.join(", ")}.`,
      citations: policyTerms?.moreInfoRules ?? [],
    });
    return { outcome: "REQUEST_MORE_INFO", reasons };
  }

  if (policyTerms && claimType) {
    const requiredDocs = policyTerms.requiredDocuments[claimType].documentTypes;
    const missingDocs = requiredDocs.filter((requiredDoc) => {
      return !verifiedDocuments.some((doc) => doc.detectedType === requiredDoc && doc.status === "COMPLETE");
    });

    const unreadableOrBadDocs = verifiedDocuments.filter(
      (doc) => doc.status !== "COMPLETE" || doc.detectedType === "UNKNOWN",
    );

    if (missingDocs.length > 0 || unreadableOrBadDocs.length > 0) {
      reasons.push({
        code: "MISSING_DOCUMENTS",
        message: missingDocs.length
          ? `Required documents need follow-up: ${missingDocs.join(", ")}.`
          : "At least one submitted document is unreadable, incomplete, or mismatched.",
        citations: [policyTerms.requiredDocuments[claimType].citation, ...policyTerms.moreInfoRules],
      });
      return { outcome: "REQUEST_MORE_INFO", reasons };
    }
  } else {
    reasons.push({
      code: "MISSING_DOCUMENTS",
      message: "The claim packet does not contain enough verified information to determine required claim data.",
      citations: policyTerms ? policyTerms.moreInfoRules : [],
    });
    return { outcome: "REQUEST_MORE_INFO", reasons };
  }

  if (!policyResult.policyFound || !policyResult.isActiveOnTreatmentDate) {
    reasons.push({
      code: "POLICY_INACTIVE",
      message: "The treatment date falls outside the member coverage period or the policy could not be verified.",
      citations: policyResult.citations,
    });
    return { outcome: "REJECT", reasons };
  }

  if (!policyResult.isClaimTypeCovered) {
    reasons.push({
      code: "CLAIM_TYPE_NOT_COVERED",
      message: "The policy terms do not include this claim type as a covered benefit.",
      citations: policyResult.citations,
    });
    return { outcome: "REJECT", reasons };
  }

  if (!policyResult.waitingPeriodSatisfied) {
    reasons.push({
      code: "WAITING_PERIOD",
      message: "The claim occurred before the applicable waiting period elapsed.",
      citations: policyResult.citations,
    });
    return { outcome: "REJECT", reasons };
  }

  if (policyResult.exclusionMatch) {
    reasons.push({
      code: "EXCLUSION",
      message: policyResult.exclusionMatch.reason,
      citations: policyResult.exclusionMatch.citations,
    });
    return { outcome: "REJECT", reasons };
  }

  if (!medicalNecessityResult.isMedicallyNecessary) {
    reasons.push({
      code: "NOT_MEDICALLY_NECESSARY",
      message: "The diagnosis and procedure combination was not supported by the medical necessity guidelines.",
      citations: medicalNecessityResult.matchedRule ? [medicalNecessityResult.matchedRule] : [],
    });
    return { outcome: "REJECT", reasons };
  }

  if (!benefitCalculation || benefitCalculation.eligibleAmount <= 0 || benefitCalculation.coveredAmount <= 0) {
    reasons.push({
      code: "LIMIT_EXHAUSTED",
      message: "No payable covered amount remains after applying deterministic benefit limits and copay.",
      citations: benefitCalculation?.citations ?? [],
    });
    return { outcome: "REJECT", reasons };
  }

  reasons.push({
    code: "APPROVAL_READY",
    message: `All required documents were verified, the claim is covered, medical necessity is supported, and the deterministic payable amount is USD ${benefitCalculation.coveredAmount.toFixed(2)}.`,
    citations: [...policyResult.citations, medicalNecessityResult.matchedRule, ...benefitCalculation.citations].filter(
      Boolean,
    ) as Citation[],
  });

  return { outcome: "APPROVE", reasons };
}

export function buildAssessmentReport(input: ReportInput): AssessmentReport {
  const recommendation = buildReasons(input);
  const policyCitations = dedupeCitations(
    recommendation.reasons.flatMap((reason) => reason.citations).filter(Boolean) as Citation[],
  );

  return {
    assessmentId: input.assessmentId,
    generatedAt: new Date().toISOString(),
    source: input.source,
    seededCaseId: input.seededCaseId,
    outcome: recommendation.outcome,
    documentReview: input.verifiedDocuments,
    documentFactExtractions: input.documentFactExtractions,
    reconciliation: input.reconciliation ?? {
      facts: input.extractedClaimFacts,
      selectedFactEvidence: {},
      conflicts: [],
      missingCriticalFields: [],
    },
    policyVerification: input.policyResult,
    medicalNecessity: input.medicalNecessityResult,
    benefitCalculation: input.benefitCalculation,
    recommendation,
    extractedClaimFacts: input.extractedClaimFacts,
    policyCitations,
  };
}
