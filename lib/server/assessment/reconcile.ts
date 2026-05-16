import type {
  DocumentFactExtraction,
  ExtractedClaimFactField,
  FactConflict,
  FactEvidence,
  FactReconciliation,
} from "@/lib/domain/types";

const claimFactFields: ExtractedClaimFactField[] = [
  "policyId",
  "memberId",
  "memberName",
  "claimType",
  "diagnosis",
  "procedure",
  "admissionDate",
  "dischargeDate",
  "treatmentDate",
  "submittedAmount",
  "hospitalName",
];

const criticalFields: ExtractedClaimFactField[] = [
  "policyId",
  "claimType",
  "diagnosis",
  "procedure",
  "treatmentDate",
  "submittedAmount",
];

const fieldPriority: Record<ExtractedClaimFactField, Record<string, number>> = {
  policyId: { CLAIM_FORM: 1, DISCHARGE_SUMMARY: 2, ITEMIZED_INVOICE: 3, UNKNOWN: 4 },
  memberId: { CLAIM_FORM: 1, DISCHARGE_SUMMARY: 2, ITEMIZED_INVOICE: 3, UNKNOWN: 4 },
  memberName: { CLAIM_FORM: 1, DISCHARGE_SUMMARY: 2, ITEMIZED_INVOICE: 3, UNKNOWN: 4 },
  claimType: { CLAIM_FORM: 1, DISCHARGE_SUMMARY: 2, ITEMIZED_INVOICE: 3, UNKNOWN: 4 },
  diagnosis: { DISCHARGE_SUMMARY: 1, CLAIM_FORM: 2, ITEMIZED_INVOICE: 3, UNKNOWN: 4 },
  procedure: { DISCHARGE_SUMMARY: 1, CLAIM_FORM: 2, ITEMIZED_INVOICE: 3, UNKNOWN: 4 },
  admissionDate: { DISCHARGE_SUMMARY: 1, CLAIM_FORM: 2, ITEMIZED_INVOICE: 3, UNKNOWN: 4 },
  dischargeDate: { DISCHARGE_SUMMARY: 1, CLAIM_FORM: 2, ITEMIZED_INVOICE: 3, UNKNOWN: 4 },
  treatmentDate: { CLAIM_FORM: 1, DISCHARGE_SUMMARY: 2, ITEMIZED_INVOICE: 3, UNKNOWN: 4 },
  submittedAmount: { ITEMIZED_INVOICE: 1, CLAIM_FORM: 2, DISCHARGE_SUMMARY: 3, UNKNOWN: 4 },
  hospitalName: { CLAIM_FORM: 1, DISCHARGE_SUMMARY: 2, ITEMIZED_INVOICE: 3, UNKNOWN: 4 },
};

function canonicalValue(field: ExtractedClaimFactField, value: string | number) {
  if (field === "submittedAmount") {
    return Number(value).toFixed(2);
  }
  return String(value).trim().toLowerCase().replace(/\s+/g, " ");
}

function chooseEvidence(field: ExtractedClaimFactField, evidence: FactEvidence[]) {
  return [...evidence].sort((left, right) => {
    const leftPriority = fieldPriority[field][left.documentType] ?? 99;
    const rightPriority = fieldPriority[field][right.documentType] ?? 99;
    if (leftPriority !== rightPriority) {
      return leftPriority - rightPriority;
    }
    return left.filename.localeCompare(right.filename);
  })[0];
}

function extractFieldEvidence(
  extractions: DocumentFactExtraction[],
  field: ExtractedClaimFactField,
) {
  return extractions.flatMap((extraction) =>
    extraction.evidence.filter((evidence) => evidence.field === field),
  );
}

export function reconcileClaimFacts(extractions: DocumentFactExtraction[]): FactReconciliation {
  const selectedFactEvidence: FactReconciliation["selectedFactEvidence"] = {};
  const conflicts: FactConflict[] = [];
  const facts: FactReconciliation["facts"] = {};

  for (const field of claimFactFields) {
    const evidence = extractFieldEvidence(extractions, field);
    if (evidence.length === 0) {
      continue;
    }

    const grouped = new Map<string, FactEvidence[]>();
    for (const item of evidence) {
      const key = canonicalValue(field, item.value);
      grouped.set(key, [...(grouped.get(key) ?? []), item]);
    }

    if (grouped.size > 1) {
      conflicts.push({
        field,
        values: [...grouped.values()].map((items) => chooseEvidence(field, items)),
      });
    }

    const chosen = chooseEvidence(field, evidence);
    selectedFactEvidence[field] = chosen;
    facts[field] = chosen.value as never;
  }

  const missingCriticalFields = criticalFields.filter((field) => facts[field] === undefined);

  return {
    facts,
    selectedFactEvidence,
    conflicts,
    missingCriticalFields,
  };
}

