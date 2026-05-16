import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import type {
  BenefitLimit,
  Citation,
  ClaimType,
  CopayTier,
  DocumentType,
  ProductTerms,
  WaitingPeriodRule,
} from "@/lib/domain/types";

interface ClauseRecord {
  clauseId: string;
  kind: string;
  sourceTitle: string;
  snippet: string;
  attributes: Record<string, string>;
}

interface RetrievedClause extends ClauseRecord {
  score: number;
}

interface ProductDocument {
  title: string;
  clauses: ClauseRecord[];
}

const repoRoot = process.cwd();
const productsDir = path.join(repoRoot, "knowledge-base", "products");
const medicalDir = path.join(repoRoot, "knowledge-base", "medical-necessity");

function parseMarkdownProductDocument(filePath: string): ProductDocument {
  const sourceTitle = path.basename(filePath);
  const text = readFileSync(filePath, "utf8");
  const lines = text.split(/\r?\n/);
  const clauses: ClauseRecord[] = [];
  const titleLine = lines.find((line) => line.trim().startsWith("# "));
  const title = titleLine ? titleLine.replace(/^#\s+/, "").trim() : path.basename(filePath, ".md");

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("- [")) {
      continue;
    }

    const match = trimmed.match(/^- \[([^\]]+)\] ([A-Z_]+) \| (.+)$/);
    if (!match) {
      continue;
    }

    const [, clauseId, kind, body] = match;
    const parts = body.split(" | ").map((part) => part.trim());
    const attributes: Record<string, string> = {};
    let snippet = parts[parts.length - 1] ?? "";

    for (const part of parts.slice(0, -1)) {
      const [rawKey, ...rawValue] = part.split("=");
      if (!rawKey || rawValue.length === 0) {
        continue;
      }
      attributes[rawKey] = rawValue.join("=").trim();
    }

    clauses.push({
      clauseId,
      kind,
      sourceTitle,
      snippet,
      attributes,
    });
  }

  return {
    title,
    clauses,
  };
}

function toCitation(clause: ClauseRecord): Citation {
  return {
    clauseId: clause.clauseId,
    sourceTitle: clause.sourceTitle,
    snippet: clause.snippet,
  };
}

const productClauseCache = new Map<string, ProductDocument>();
const medicalClauses = readdirSync(medicalDir).flatMap((file) =>
  parseMarkdownProductDocument(path.join(medicalDir, file)).clauses,
);

function loadProductDocument(productId: string) {
  if (productClauseCache.has(productId)) {
    return productClauseCache.get(productId)!;
  }

  const filePath = path.join(productsDir, `${productId}.md`);
  const document = parseMarkdownProductDocument(filePath);
  productClauseCache.set(productId, document);
  return document;
}

function keywordScore(query: string, clause: ClauseRecord) {
  const haystack = `${clause.kind} ${Object.values(clause.attributes).join(" ")} ${clause.snippet}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .reduce((score, token) => (haystack.includes(token) ? score + 1 : score), 0);
}

export function retrieveProductClauses(productId: string, query: string, limit = 5): RetrievedClause[] {
  return loadProductDocument(productId)
    .clauses
    .map((clause) => ({
      ...clause,
      score: keywordScore(query, clause),
    }))
    .filter((clause) => clause.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function retrieveMedicalNecessityClauses(query: string, limit = 3): RetrievedClause[] {
  return medicalClauses
    .map((clause) => ({
      ...clause,
      score: keywordScore(query, clause),
    }))
    .filter((clause) => clause.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

function pickRequiredDocuments(
  clauses: ClauseRecord[],
  claimType: ClaimType,
): { documentTypes: DocumentType[]; citation: Citation } {
  const clause = clauses.find(
    (entry) => entry.kind === "REQUIRED_DOCUMENTS" && entry.attributes.claimType === claimType,
  );

  if (!clause) {
    throw new Error(`Missing required document clause for ${claimType}`);
  }

  return {
    documentTypes: (clause.attributes.documents ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean) as DocumentType[],
    citation: toCitation(clause),
  };
}

export function loadProductTerms(productId: string): ProductTerms {
  const productDocument = loadProductDocument(productId);
  const clauses = productDocument.clauses;
  const productName = productDocument.title;

  const coveredClaimTypes = Object.fromEntries(
    clauses
      .filter((entry) => entry.kind === "COVERED_CLAIM_TYPE")
      .map((entry) => [entry.attributes.claimType, toCitation(entry)]),
  ) as Record<ClaimType, Citation>;

  const benefitLimits = Object.fromEntries(
    clauses
      .filter((entry) => entry.kind === "BENEFIT_LIMIT")
      .map((entry) => {
        const claimType = entry.attributes.claimType as ClaimType;
        const benefit: BenefitLimit = {
          claimType,
          currency: "USD",
          annualLimit: Number(entry.attributes.limit),
          citation: toCitation(entry),
        };

        return [claimType, benefit];
      }),
  ) as Record<ClaimType, BenefitLimit>;

  const copayTiers = Object.fromEntries(
    clauses
      .filter((entry) => entry.kind === "COPAY_TIER")
      .map((entry) => {
        const tier = entry.attributes.tier as "GOLD" | "SILVER";
        const copay: CopayTier = {
          tier,
          rate: Number(entry.attributes.rate),
          citation: toCitation(entry),
        };

        return [tier, copay];
      }),
  ) as Record<"GOLD" | "SILVER", CopayTier>;

  const waitingPeriods = Object.fromEntries(
    clauses
      .filter((entry) => entry.kind === "WAITING_PERIOD")
      .map((entry) => {
        const claimType = entry.attributes.claimType as ClaimType;
        const rule: WaitingPeriodRule = {
          claimType,
          days: Number(entry.attributes.days),
          citation: toCitation(entry),
        };

        return [claimType, rule];
      }),
  ) as Record<ClaimType, WaitingPeriodRule>;

  return {
    productId,
    productName,
    coveredClaimTypes,
    benefitLimits,
    copayTiers,
    waitingPeriods,
    requiredDocuments: {
      INPATIENT_SURGERY: pickRequiredDocuments(clauses, "INPATIENT_SURGERY"),
      INPATIENT_MEDICAL: pickRequiredDocuments(clauses, "INPATIENT_MEDICAL"),
    },
    moreInfoRules: clauses
      .filter((entry) => entry.kind === "MORE_INFO_RULE")
      .map((entry) => toCitation(entry)),
    generalExclusions: clauses
      .filter((entry) => entry.kind === "GENERAL_EXCLUSION")
      .map((entry) => ({
        keyword: entry.attributes.keyword,
        citation: toCitation(entry),
      })),
  };
}

export function createPolicyCitationFromEndorsement(endorsement: {
  id: string;
  title: string;
  description: string;
}): Citation {
  return {
    clauseId: endorsement.id,
    sourceTitle: "policy-endorsement",
    snippet: `${endorsement.title}: ${endorsement.description}`,
  };
}
