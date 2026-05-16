import { z } from "zod";

import type { ExtractedClaimFacts, VerifiedDocument } from "@/lib/domain/types";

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

export interface ClaimExtractionProvider {
  name: string;
  extractClaimFacts(documents: VerifiedDocument[]): Promise<ExtractedClaimFacts>;
}

function compactWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function regexExtract(documents: VerifiedDocument[]): ExtractedClaimFacts {
  const text = compactWhitespace(documents.map((doc) => doc.extractedText).join("\n"));

  const match = (pattern: RegExp) => text.match(pattern)?.[1]?.trim();
  const amountRaw = match(/Submitted Amount:\s*([0-9]+(?:\.[0-9]{1,2})?)/i) ?? match(/Total Amount:\s*([0-9]+(?:\.[0-9]{1,2})?)/i);

  return {
    policyId: match(/Policy ID:\s*([A-Z0-9-]+)/i),
    memberId: match(/Member ID:\s*([A-Z0-9-]+)/i),
    memberName: match(/Member Name:\s*([A-Za-z ]+)/i) ?? match(/Patient:\s*([A-Za-z ]+)/i),
    claimType: match(/Claim Type:\s*(INPATIENT_[A-Z_]+)/i) as ExtractedClaimFacts["claimType"],
    diagnosis: match(/Diagnosis:\s*([^:]+?)\s*(?:Procedure:|Admission Date:|Discharge Date:|Treatment Date:|Hospital:|$)/i),
    procedure: match(/Procedure:\s*([^:]+?)\s*(?:Admission Date:|Discharge Date:|Treatment Date:|Submitted Amount:|Hospital:|Clinical Course:|$)/i),
    admissionDate: match(/Admission Date:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i),
    dischargeDate: match(/Discharge Date:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i),
    treatmentDate: match(/Treatment Date:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i),
    submittedAmount: amountRaw ? Number(amountRaw) : undefined,
    hospitalName: match(/Hospital:\s*([A-Za-z ]+)/i),
  };
}

class RuleBasedExtractionProvider implements ClaimExtractionProvider {
  name = "rule-based-fallback";

  async extractClaimFacts(documents: VerifiedDocument[]) {
    return regexExtract(documents);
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

  private async extractWithRawChatJsonMode(excerpts: string) {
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
    return normalizeClaimFacts(parsed);
  }

  async extractClaimFacts(documents: VerifiedDocument[]) {
    const excerpts = documents
      .filter((doc) => doc.status !== "UNREADABLE")
      .slice(0, 3)
      .map((doc) => `Document: ${doc.filename}\nType: ${doc.detectedType}\nExcerpt:\n${doc.extractedText.slice(0, 1800)}`)
      .join("\n\n---\n\n");

    try {
      return await this.extractWithRawChatJsonMode(excerpts);
    } catch (error) {
      const providerMessage =
        error instanceof Error ? error.message : "Unknown custom provider error";
      if (this.onError === "FALLBACK_TO_RULE_BASED") {
        return regexExtract(documents);
      }

      throw new Error(
        `Custom provider extraction failed for model "${this.model}" at "${this.baseURL ?? "default base URL"}": ${providerMessage}`,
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
