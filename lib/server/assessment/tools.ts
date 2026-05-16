import { addDays, isDateWithinRange, roundCurrency, toLowerTokens } from "@/lib/server/assessment/utils";
import { createPolicyCitationFromEndorsement, loadProductTerms, retrieveMedicalNecessityClauses, retrieveProductClauses } from "@/lib/domain/knowledge-base";
import { getPolicy } from "@/lib/domain/seed-data";
import type {
  BenefitCalculationResult,
  Citation,
  ClaimType,
  ExtractedClaimFacts,
  LookupPolicyResult,
  MedicalNecessityResult,
  PolicyRecord,
  UploadedDocument,
  VerifiedDocument,
} from "@/lib/domain/types";
import { assessCompleteness, detectDocumentType, extractPdfText } from "@/lib/server/pdf/extract-text";
import type { TraceCollector } from "@/lib/server/assessment/trace";

export async function verifyDocument(
  document: UploadedDocument,
  trace: TraceCollector,
): Promise<VerifiedDocument> {
  const extractedText = await extractPdfText(document.bytes);
  const detectedType = detectDocumentType(document.filename, extractedText);
  const completeness = assessCompleteness(detectedType, extractedText);
  const issues = [...completeness.issues];

  if (document.declaredType && document.declaredType !== detectedType && detectedType !== "UNKNOWN") {
    issues.push(`Declared type ${document.declaredType} does not match detected type ${detectedType}.`);
  }

  const status =
    document.declaredType && document.declaredType !== detectedType && detectedType !== "UNKNOWN"
      ? "MISMATCHED_TYPE"
      : completeness.status;

  const verified: VerifiedDocument = {
    id: document.id,
    filename: document.filename,
    detectedType,
    declaredType: document.declaredType,
    status,
    issues,
    extractedText,
    completenessSignals: completeness.completenessSignals,
  };

  trace.add(
    "tool.verifyDocument",
    "TOOL",
    { documentId: document.id, filename: document.filename },
    { detectedType, status, issues },
  );

  return verified;
}

export function lookupPolicy(
  policyId: string | undefined,
  facts: ExtractedClaimFacts,
  trace: TraceCollector,
): LookupPolicyResult {
  if (!policyId) {
    const missing: LookupPolicyResult = {
      policyFound: false,
      isActiveOnTreatmentDate: false,
      isClaimTypeCovered: false,
      waitingPeriodSatisfied: false,
      citations: [],
      issues: ["Policy ID could not be verified from the claim packet."],
    };
    trace.add("tool.lookupPolicy", "TOOL", { policyId }, missing);
    return missing;
  }

  const policy = getPolicy(policyId);
  if (!policy) {
    const missing: LookupPolicyResult = {
      policyFound: false,
      isActiveOnTreatmentDate: false,
      isClaimTypeCovered: false,
      waitingPeriodSatisfied: false,
      citations: [],
      issues: [`Policy ${policyId} was not found in the in-memory policy store.`],
    };
    trace.add("tool.lookupPolicy", "TOOL", { policyId }, missing);
    return missing;
  }

  const productTerms = loadProductTerms(policy.productId);
  const claimType = facts.claimType;
  const treatmentDate = facts.treatmentDate ?? facts.admissionDate ?? "";

  const citations: Citation[] = [];
  const issues: string[] = [];
  const isClaimTypeCovered = Boolean(claimType && productTerms.coveredClaimTypes[claimType]);
  if (claimType && productTerms.coveredClaimTypes[claimType]) {
    citations.push(productTerms.coveredClaimTypes[claimType]);
  } else {
    issues.push("Claim type could not be confirmed as a covered product benefit.");
  }

  const isActiveOnTreatmentDate = Boolean(
    treatmentDate && isDateWithinRange(treatmentDate, policy.effectiveDate, policy.endDate),
  );
  citations.push(
    ...retrieveProductClauses(policy.productId, "active coverage treatment date policy effective end date", 1).map(
      (clause) => ({
        clauseId: clause.clauseId,
        sourceTitle: clause.sourceTitle,
        snippet: clause.snippet,
      }),
    ),
  );
  if (!isActiveOnTreatmentDate) {
    issues.push("Treatment date is outside the member coverage period.");
  }

  const waitingPeriodRule = claimType ? productTerms.waitingPeriods[claimType] : undefined;
  const waitingPeriodSatisfied = waitingPeriodRule
    ? addDays(policy.effectiveDate, waitingPeriodRule.days) <= treatmentDate
    : false;
  if (waitingPeriodRule) {
    citations.push(waitingPeriodRule.citation);
  }
  if (waitingPeriodRule && !waitingPeriodSatisfied) {
    issues.push("Waiting period has not been satisfied for this claim type.");
  }

  let exclusionMatch: LookupPolicyResult["exclusionMatch"];
  const diagnosisTokens = toLowerTokens(facts.diagnosis ?? "");
  const procedureTokens = toLowerTokens(facts.procedure ?? "");

  for (const generalExclusion of productTerms.generalExclusions) {
    if (
      diagnosisTokens.includes(generalExclusion.keyword) ||
      procedureTokens.includes(generalExclusion.keyword)
    ) {
      exclusionMatch = {
        source: "PRODUCT",
        reason: `Claim matches general exclusion keyword "${generalExclusion.keyword}".`,
        citations: [generalExclusion.citation],
      };
      break;
    }
  }

  if (!exclusionMatch) {
    for (const endorsement of policy.endorsements) {
      const keyword = endorsement.keyword.toLowerCase();
      if (diagnosisTokens.includes(keyword) || procedureTokens.includes(keyword)) {
        exclusionMatch = {
          source: "POLICY_ENDORSEMENT",
          reason: endorsement.description,
          citations: [createPolicyCitationFromEndorsement(endorsement)],
        };
        break;
      }
    }
  }

  if (exclusionMatch) {
    citations.push(...exclusionMatch.citations);
  }

  const result: LookupPolicyResult = {
    policyFound: true,
    policy,
    productTerms,
    isActiveOnTreatmentDate,
    isClaimTypeCovered,
    waitingPeriodSatisfied,
    exclusionMatch,
    citations,
    issues,
  };

  trace.add("tool.lookupPolicy", "TOOL", { policyId, claimType, treatmentDate }, result);
  return result;
}

export function checkMedicalNecessity(
  diagnosis: string | undefined,
  procedure: string | undefined,
  trace: TraceCollector,
): MedicalNecessityResult {
  const query = `${diagnosis ?? ""} ${procedure ?? ""}`.trim();
  const matches = retrieveMedicalNecessityClauses(query, 2);
  const positiveMatch = matches.find((match) => match.kind === "NECESSARY");

  const result: MedicalNecessityResult = positiveMatch
    ? {
        isMedicallyNecessary: true,
        matchedRule: {
          clauseId: positiveMatch.clauseId,
          sourceTitle: positiveMatch.sourceTitle,
          snippet: positiveMatch.snippet,
        },
        issues: [],
      }
    : {
        isMedicallyNecessary: false,
        issues: ["No medical necessity rule matched the diagnosis and procedure combination."],
      };

  trace.add("tool.checkMedicalNecessity", "TOOL", { diagnosis, procedure }, result);
  return result;
}

function getRemainingLimit(policy: PolicyRecord, claimType: ClaimType, annualLimit: number) {
  const used = policy.benefitUsage[claimType] ?? 0;
  return Math.max(0, annualLimit - used);
}

export function calculateBenefit(
  policyResult: LookupPolicyResult | undefined,
  claimType: ClaimType | undefined,
  submittedAmount: number | undefined,
  trace: TraceCollector,
): BenefitCalculationResult | undefined {
  if (!policyResult || !policyResult.policy || !policyResult.productTerms || !claimType || submittedAmount === undefined) {
    trace.add(
      "tool.calculateBenefit",
      "TOOL",
      { claimType, submittedAmount },
      { skipped: true, reason: "Missing prerequisite policy or claim data." },
    );
    return undefined;
  }

  const policy = policyResult.policy;
  const productTerms = policyResult.productTerms;
  const benefitLimit = productTerms.benefitLimits[claimType];
  const copayTier = productTerms.copayTiers[policy.copayTier];
  const remainingLimit = getRemainingLimit(policy, claimType, benefitLimit.annualLimit);
  const eligibleAmount = Math.min(submittedAmount, remainingLimit);
  const copayAmount = roundCurrency(eligibleAmount * copayTier.rate);
  const coveredAmount = roundCurrency(Math.max(0, eligibleAmount - copayAmount));
  const memberResponsibility = roundCurrency(submittedAmount - coveredAmount);
  const remainingLimitAfterClaim = roundCurrency(Math.max(0, remainingLimit - eligibleAmount));

  const result: BenefitCalculationResult = {
    submittedAmount: roundCurrency(submittedAmount),
    eligibleAmount,
    coveredAmount,
    copayAmount,
    memberResponsibility,
    remainingLimitAfterClaim,
    citations: [benefitLimit.citation, copayTier.citation],
    issues: eligibleAmount <= 0 ? ["No remaining benefit limit is available for this claim type."] : [],
  };

  trace.add("tool.calculateBenefit", "TOOL", { claimType, submittedAmount, remainingLimit }, result);
  return result;
}
