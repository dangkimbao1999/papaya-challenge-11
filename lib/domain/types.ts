export type AssessmentOutcome = "APPROVE" | "REJECT" | "REQUEST_MORE_INFO";

export type ClaimType = "INPATIENT_SURGERY" | "INPATIENT_MEDICAL";

export type DocumentType =
  | "CLAIM_FORM"
  | "DISCHARGE_SUMMARY"
  | "ITEMIZED_INVOICE"
  | "UNKNOWN";

export type DocumentStatus =
  | "COMPLETE"
  | "INCOMPLETE"
  | "MISSING"
  | "UNREADABLE"
  | "MISMATCHED_TYPE";

export interface Citation {
  clauseId: string;
  sourceTitle: string;
  snippet: string;
}

export interface BenefitLimit {
  claimType: ClaimType;
  currency: "USD";
  annualLimit: number;
  citation: Citation;
}

export interface CopayTier {
  tier: "GOLD" | "SILVER";
  rate: number;
  citation: Citation;
}

export interface WaitingPeriodRule {
  claimType: ClaimType;
  days: number;
  citation: Citation;
}

export interface ProductTerms {
  productId: string;
  productName: string;
  coveredClaimTypes: Record<ClaimType, Citation>;
  benefitLimits: Record<ClaimType, BenefitLimit>;
  copayTiers: Record<"GOLD" | "SILVER", CopayTier>;
  waitingPeriods: Record<ClaimType, WaitingPeriodRule>;
  requiredDocuments: Record<ClaimType, { documentTypes: DocumentType[]; citation: Citation }>;
  moreInfoRules: Citation[];
  generalExclusions: Array<{ keyword: string; citation: Citation }>;
}

export interface PolicyEndorsement {
  id: string;
  kind: "EXCLUSION";
  title: string;
  keyword: string;
  description: string;
}

export interface PolicyRecord {
  policyId: string;
  memberId: string;
  memberName: string;
  productId: string;
  productName: string;
  effectiveDate: string;
  endDate: string;
  copayTier: "GOLD" | "SILVER";
  endorsements: PolicyEndorsement[];
  benefitUsage: Partial<Record<ClaimType, number>>;
}

export interface SeedDocumentDefinition {
  id: string;
  filename: string;
  declaredType: DocumentType;
  relativePath: string;
}

export interface SeedClaimCase {
  id: string;
  title: string;
  expectedOutcome: AssessmentOutcome;
  policyId: string;
  memberId: string;
  claimType: ClaimType;
  diagnosis: string;
  procedure: string;
  submittedAmount: number;
  treatmentDate: string;
  seededDocuments: SeedDocumentDefinition[];
  notes: string;
}

export interface UploadedDocument {
  id: string;
  filename: string;
  declaredType?: DocumentType;
  bytes: Buffer;
}

export interface VerifiedDocument {
  id: string;
  filename: string;
  detectedType: DocumentType;
  declaredType?: DocumentType;
  status: DocumentStatus;
  issues: string[];
  extractedText: string;
  completenessSignals: string[];
}

export interface ExtractedClaimFacts {
  policyId?: string;
  memberId?: string;
  memberName?: string;
  claimType?: ClaimType;
  diagnosis?: string;
  procedure?: string;
  admissionDate?: string;
  dischargeDate?: string;
  treatmentDate?: string;
  submittedAmount?: number;
  hospitalName?: string;
}

export type ExtractedClaimFactField = keyof ExtractedClaimFacts;

export interface FactEvidence {
  field: ExtractedClaimFactField;
  value: string | number;
  documentId: string;
  filename: string;
  documentType: DocumentType;
  snippet: string;
}

export interface DocumentFactExtraction {
  documentId: string;
  filename: string;
  documentType: DocumentType;
  documentStatus: DocumentStatus;
  extractionMethod: string;
  facts: ExtractedClaimFacts;
  evidence: FactEvidence[];
}

export interface FactConflict {
  field: ExtractedClaimFactField;
  values: FactEvidence[];
}

export interface FactReconciliation {
  facts: ExtractedClaimFacts;
  selectedFactEvidence: Partial<Record<ExtractedClaimFactField, FactEvidence>>;
  conflicts: FactConflict[];
  missingCriticalFields: ExtractedClaimFactField[];
}

export interface LookupPolicyResult {
  policyFound: boolean;
  policy?: PolicyRecord;
  productTerms?: ProductTerms;
  isActiveOnTreatmentDate: boolean;
  isClaimTypeCovered: boolean;
  waitingPeriodSatisfied: boolean;
  exclusionMatch?: {
    source: "PRODUCT" | "POLICY_ENDORSEMENT";
    reason: string;
    citations: Citation[];
  };
  citations: Citation[];
  issues: string[];
}

export interface MedicalNecessityResult {
  isMedicallyNecessary: boolean;
  matchedRule?: Citation;
  issues: string[];
}

export interface BenefitCalculationResult {
  submittedAmount: number;
  eligibleAmount: number;
  coveredAmount: number;
  copayAmount: number;
  memberResponsibility: number;
  remainingLimitAfterClaim: number;
  citations: Citation[];
  issues: string[];
}

export interface RecommendationReason {
  code:
    | "MISSING_DOCUMENTS"
    | "CONTRADICTING_EVIDENCE"
    | "INSUFFICIENT_FACTS"
    | "POLICY_INACTIVE"
    | "CLAIM_TYPE_NOT_COVERED"
    | "WAITING_PERIOD"
    | "EXCLUSION"
    | "NOT_MEDICALLY_NECESSARY"
    | "LIMIT_EXHAUSTED"
    | "APPROVAL_READY";
  message: string;
  citations: Citation[];
}

export interface TraceEntry {
  id: string;
  at: string;
  step: string;
  kind: "NODE" | "TOOL" | "LLM" | "DECISION";
  input: string;
  output: string;
}

export interface AssessmentReport {
  assessmentId: string;
  generatedAt: string;
  source: "SEEDED_CASE" | "UPLOAD";
  seededCaseId?: string;
  outcome: AssessmentOutcome;
  documentReview: VerifiedDocument[];
  documentFactExtractions: DocumentFactExtraction[];
  reconciliation: FactReconciliation;
  policyVerification: LookupPolicyResult;
  medicalNecessity: MedicalNecessityResult;
  benefitCalculation?: BenefitCalculationResult;
  recommendation: {
    outcome: AssessmentOutcome;
    reasons: RecommendationReason[];
  };
  extractedClaimFacts: ExtractedClaimFacts;
  policyCitations: Citation[];
}
