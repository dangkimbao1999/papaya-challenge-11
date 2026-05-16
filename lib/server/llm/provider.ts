import { z } from "zod";

import type {
  DocumentFactExtraction,
  DocumentType,
  ExtractedClaimFacts,
  ExtractedClaimFactField,
  FactEvidence,
  VerifiedDocument,
} from "@/lib/domain/types";

const ClaimFactsResponseSchema = z.object({
  policyId: z.string().nullable(),
  memberId: z.string().nullable(),
  memberName: z.string().nullable(),
  claimType: z.enum(["INPATIENT_SURGERY", "INPATIENT_MEDICAL"]).nullable(),
  diagnosis: z.string().nullable(),
  procedure: z.string().nullable(),
  admissionDate: z.string().nullable(),
  dischargeDate: z.string().nullable(),
  treatmentDate: z.string().nullable(),
  submittedAmount: z.number().nullable(),
  hospitalName: z.string().nullable(),
});

const allowedFieldsByDocumentType: Record<DocumentType, ExtractedClaimFactField[]> = {
  CLAIM_FORM: [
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
  ],
  DISCHARGE_SUMMARY: [
    "memberName",
    "diagnosis",
    "procedure",
    "admissionDate",
    "dischargeDate",
    "hospitalName",
  ],
  ITEMIZED_INVOICE: [
    "memberName",
    "submittedAmount",
  ],
  UNKNOWN: [],
};

function normalizeClaimFacts(
  parsed: z.infer<typeof ClaimFactsResponseSchema>,
): ExtractedClaimFacts {
  return {
    policyId: parsed.policyId ?? undefined,
    memberId: parsed.memberId ?? undefined,
    memberName: parsed.memberName ?? undefined,
    claimType: parsed.claimType ?? undefined,
    diagnosis: parsed.diagnosis ?? undefined,
    procedure: parsed.procedure ?? undefined,
    admissionDate: parsed.admissionDate ?? undefined,
    dischargeDate: parsed.dischargeDate ?? undefined,
    treatmentDate: parsed.treatmentDate ?? undefined,
    submittedAmount: parsed.submittedAmount ?? undefined,
    hospitalName: parsed.hospitalName ?? undefined,
  };
}

function filterFactsForDocumentType(
  documentType: DocumentType,
  facts: ExtractedClaimFacts,
): ExtractedClaimFacts {
  const allowedFields = new Set(allowedFieldsByDocumentType[documentType] ?? []);
  const filtered: ExtractedClaimFacts = {};

  for (const [field, value] of Object.entries(facts) as Array<[ExtractedClaimFactField, ExtractedClaimFacts[ExtractedClaimFactField]]>) {
    if (!allowedFields.has(field)) {
      continue;
    }
    if (value !== undefined) {
      filtered[field] = value as never;
    }
  }

  return filtered;
}

export interface ClaimExtractionProvider {
  name: string;
  extractDocumentFacts(document: VerifiedDocument): Promise<DocumentFactExtraction>;
}

function compactWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function regexExtract(documents: VerifiedDocument[]): ExtractedClaimFacts {
  const text = compactWhitespace(documents.map((doc) => doc.extractedText).join("\n"));

  const match = (pattern: RegExp) => text.match(pattern)?.[1]?.trim();
  const stopAfterName =
    "(?= Claim Type:| Diagnosis:| Procedure:| Admission Date:| Discharge Date:| Treatment Date:| Submitted Amount:| Hospital:| Line Item:| Attending Physician:| Clinical Course:|$)";
  const stopAfterHospital = "(?= Attending Physician:| Clinical Course:|$)";
  const amountRaw = match(/Submitted Amount:\s*([0-9]+(?:\.[0-9]{1,2})?)/i) ?? match(/Total Amount:\s*([0-9]+(?:\.[0-9]{1,2})?)/i);

  return {
    policyId: match(/Policy ID:\s*([A-Z0-9-]+)/i),
    memberId: match(/Member ID:\s*([A-Z0-9-]+)/i),
    memberName:
      match(new RegExp(`Member Name:\\s*(.+?)${stopAfterName}`, "i")) ??
      match(new RegExp(`Patient:\\s*(.+?)${stopAfterName}`, "i")),
    claimType: match(/Claim Type:\s*(INPATIENT_[A-Z_]+)/i) as ExtractedClaimFacts["claimType"],
    diagnosis: match(/Diagnosis:\s*([^:]+?)\s*(?:Procedure:|Admission Date:|Discharge Date:|Treatment Date:|Hospital:|$)/i),
    procedure: match(/Procedure:\s*([^:]+?)\s*(?:Admission Date:|Discharge Date:|Treatment Date:|Submitted Amount:|Hospital:|Clinical Course:|$)/i),
    admissionDate: match(/Admission Date:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i),
    dischargeDate: match(/Discharge Date:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i),
    treatmentDate: match(/Treatment Date:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i),
    submittedAmount: amountRaw ? Number(amountRaw) : undefined,
    hospitalName: match(new RegExp(`Hospital:\\s*(.+?)${stopAfterHospital}`, "i")),
  };
}

class RuleBasedExtractionProvider implements ClaimExtractionProvider {
  name = "rule-based-fallback";

  async extractDocumentFacts(document: VerifiedDocument) {
    const facts = filterFactsForDocumentType(document.detectedType, regexExtract([document]));
    return {
      documentId: document.id,
      filename: document.filename,
      documentType: document.detectedType,
      documentStatus: document.status,
      extractionMethod: this.name,
      facts,
      evidence: buildEvidence(document, facts),
    };
  }
}

interface CustomProviderConfig {
  providerName: string;
  apiKey: string;
  model: string;
  baseURL?: string;
  onError: "FALLBACK_TO_RULE_BASED" | "THROW";
}

function extractJsonObject(raw: string) {
  const fencedMatch = raw.match(/```json\s*([\s\S]*?)\s*```/i) ?? raw.match(/```\s*([\s\S]*?)\s*```/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1];
  }

  const firstBrace = raw.indexOf("{");
  const lastBrace = raw.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return raw.slice(firstBrace, lastBrace + 1);
  }

  return raw;
}

function buildSnippet(text: string, field: ExtractedClaimFactField, value: string | number) {
  const normalizedText = compactWhitespace(text);
  const valueString = String(value).trim();
  const escapedValue = valueString.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const labelPatterns: Partial<Record<ExtractedClaimFactField, RegExp[]>> = {
    policyId: [/Policy ID:\s*([A-Z0-9-]+)/i],
    memberId: [/Member ID:\s*([A-Z0-9-]+)/i],
    memberName: [
      /Member Name:\s*(.+?)(?= Claim Type:| Diagnosis:| Procedure:| Admission Date:| Discharge Date:| Treatment Date:| Submitted Amount:| Hospital:| Line Item:| Attending Physician:| Clinical Course:|$)/i,
      /Patient:\s*(.+?)(?= Claim Type:| Diagnosis:| Procedure:| Admission Date:| Discharge Date:| Treatment Date:| Submitted Amount:| Hospital:| Line Item:| Attending Physician:| Clinical Course:|$)/i,
    ],
    claimType: [/Claim Type:\s*(INPATIENT_[A-Z_]+)/i],
    diagnosis: [/Diagnosis:\s*(.+?)(?:Procedure:|Admission Date:|Discharge Date:|Treatment Date:|Hospital:|$)/i],
    procedure: [/Procedure:\s*(.+?)(?:Admission Date:|Discharge Date:|Treatment Date:|Submitted Amount:|Hospital:|Clinical Course:|$)/i],
    admissionDate: [/Admission Date:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i],
    dischargeDate: [/Discharge Date:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i],
    treatmentDate: [/Treatment Date:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i],
    submittedAmount: [/Submitted Amount:\s*([0-9]+(?:\.[0-9]{1,2})?)/i, /Total Amount:\s*([0-9]+(?:\.[0-9]{1,2})?)/i],
    hospitalName: [/Hospital:\s*(.+?)(?= Attending Physician:| Clinical Course:|$)/i],
  };

  for (const pattern of labelPatterns[field] ?? []) {
    const match = normalizedText.match(pattern);
    if (match?.[0]) {
      return match[0].trim();
    }
  }

  const index = normalizedText.search(new RegExp(escapedValue, "i"));
  if (index >= 0) {
    const start = Math.max(0, index - 40);
    const end = Math.min(normalizedText.length, index + valueString.length + 40);
    return normalizedText.slice(start, end).trim();
  }

  return valueString;
}

function buildEvidence(document: VerifiedDocument, facts: ExtractedClaimFacts): FactEvidence[] {
  const fields = Object.entries(facts).filter((entry): entry is [ExtractedClaimFactField, string | number] => {
    const value = entry[1];
    return value !== undefined && value !== null;
  });

  return fields.map(([field, value]) => ({
    field,
    value,
    documentId: document.id,
    filename: document.filename,
    documentType: document.detectedType,
    snippet: buildSnippet(document.extractedText, field, value),
  }));
}

class OpenAICompatibleClaimExtractionProvider implements ClaimExtractionProvider {
  name: string;
  private model: string;
  private baseURL?: string;
  private apiKey: string;
  private onError: CustomProviderConfig["onError"];

  constructor(config: CustomProviderConfig) {
    this.name = `${config.providerName}-raw-chat-completions`;
    this.model = config.model;
    this.baseURL = config.baseURL;
    this.apiKey = config.apiKey;
    this.onError = config.onError;
  }

  private getSystemInstruction() {
    return [
      "Extract only the explicitly stated insurance claim facts.",
      "Do not infer missing facts.",
      "Return valid JSON only.",
      "Every field must be present.",
      "Use null when a field is not explicitly supported by the document text.",
    ].join(" ");
  }

  private async extractWithRawChatJsonMode(document: VerifiedDocument, excerpts: string) {
    const response = await fetch(`${this.baseURL ?? "https://api.openai.com/v1"}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0,
        response_format: {
          type: "json_object",
        },
        messages: [
          {
            role: "system",
            content: `${this.getSystemInstruction()} Use exactly these keys: policyId, memberId, memberName, claimType, diagnosis, procedure, admissionDate, dischargeDate, treatmentDate, submittedAmount, hospitalName.`,
          },
          {
            role: "user",
            content: excerpts,
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorBody}`);
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const text = payload?.choices?.[0]?.message?.content ?? "";
    const parsed = ClaimFactsResponseSchema.parse(JSON.parse(extractJsonObject(text)));
    return filterFactsForDocumentType(document.detectedType, normalizeClaimFacts(parsed));
  }

  async extractDocumentFacts(document: VerifiedDocument) {
    const excerpts = `Document: ${document.filename}\nType: ${document.detectedType}\nExcerpt:\n${document.extractedText.slice(0, 1800)}`;

    try {
      const facts = await this.extractWithRawChatJsonMode(document, excerpts);
      return {
        documentId: document.id,
        filename: document.filename,
        documentType: document.detectedType,
        documentStatus: document.status,
        extractionMethod: this.name,
        facts,
        evidence: buildEvidence(document, facts),
      };
    } catch (error) {
      const providerMessage =
        error instanceof Error ? error.message : "Unknown custom provider error";
      if (this.onError === "FALLBACK_TO_RULE_BASED") {
        const facts = filterFactsForDocumentType(document.detectedType, regexExtract([document]));
        return {
          documentId: document.id,
          filename: document.filename,
          documentType: document.detectedType,
          documentStatus: document.status,
          extractionMethod: "rule-based-fallback-after-provider-error",
          facts,
          evidence: buildEvidence(document, facts),
        };
      }

      throw new Error(
        `Custom provider extraction failed for document "${document.filename}" using model "${this.model}" at "${this.baseURL ?? "default base URL"}": ${providerMessage}`,
      );
    }
  }
}

export function createClaimExtractionProvider(): ClaimExtractionProvider {
  const providerMode = process.env.LLM_PROVIDER_MODE ?? "RULE_BASED";
  const apiKey = process.env.LLM_PROVIDER_API_KEY;
  const model = process.env.LLM_PROVIDER_MODEL ?? "gpt-5.2";
  const providerName = process.env.LLM_PROVIDER_NAME ?? "custom-openai-compatible";
  const baseURL = process.env.LLM_PROVIDER_BASE_URL;
  const onError =
    process.env.LLM_PROVIDER_ON_ERROR === "THROW"
      ? "THROW"
      : "FALLBACK_TO_RULE_BASED";

  if (providerMode !== "CUSTOM_OPENAI_COMPATIBLE" || !apiKey) {
    return new RuleBasedExtractionProvider();
  }

  return new OpenAICompatibleClaimExtractionProvider({
    providerName,
    apiKey,
    model,
    baseURL,
    onError,
  });
}

export { regexExtract };
