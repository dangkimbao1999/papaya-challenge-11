import type { DocumentType, VerifiedDocument } from "@/lib/domain/types";

function normalizeWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

async function extractViaPdfJs(bytes: Buffer) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await pdfjs.getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: true,
  }).promise;

  const pages: string[] = [];
  for (let pageIndex = 1; pageIndex <= document.numPages; pageIndex += 1) {
    const page = await document.getPage(pageIndex);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    pages.push(pageText);
  }

  return normalizeWhitespace(pages.join("\n"));
}

function extractViaRawPdf(bytes: Buffer) {
  const raw = bytes.toString("latin1");
  const matches = [...raw.matchAll(/\((.*?)\)\s*Tj/g)];
  const text = matches
    .map((match) => match[1].replace(/\\\(/g, "(").replace(/\\\)/g, ")").replace(/\\n/g, "\n"))
    .join(" ");

  return normalizeWhitespace(text);
}

export async function extractPdfText(bytes: Buffer) {
  try {
    const text = await extractViaPdfJs(bytes);
    if (text.length >= 20) {
      return text;
    }
  } catch {
    // Fall through to raw stream extraction for simple text-based PDFs.
  }

  return extractViaRawPdf(bytes);
}

export function detectDocumentType(filename: string, extractedText: string): DocumentType {
  const haystack = `${filename} ${extractedText}`.toLowerCase();

  if (haystack.includes("claim form")) {
    return "CLAIM_FORM";
  }
  if (haystack.includes("discharge summary")) {
    return "DISCHARGE_SUMMARY";
  }
  if (haystack.includes("itemized invoice") || haystack.includes("invoice number")) {
    return "ITEMIZED_INVOICE";
  }
  return "UNKNOWN";
}

export function assessCompleteness(
  type: DocumentType,
  text: string,
): Pick<VerifiedDocument, "status" | "issues" | "completenessSignals"> {
  const haystack = text.toLowerCase();
  if (text.length < 20) {
    return {
      status: "UNREADABLE",
      issues: ["Insufficient extractable text from PDF."],
      completenessSignals: [],
    };
  }

  const requiredSignals: Record<DocumentType, string[]> = {
    CLAIM_FORM: ["policy id", "member id", "diagnosis", "procedure", "submitted amount"],
    DISCHARGE_SUMMARY: ["diagnosis", "procedure", "admission date", "discharge date"],
    ITEMIZED_INVOICE: ["invoice number", "total amount"],
    UNKNOWN: [],
  };

  const signals = requiredSignals[type];
  const found = signals.filter((signal) => haystack.includes(signal));
  const missing = signals.filter((signal) => !haystack.includes(signal));

  if (type === "UNKNOWN") {
    return {
      status: "MISMATCHED_TYPE",
      issues: ["Could not determine the document type from extracted text."],
      completenessSignals: [],
    };
  }

  if (missing.length > 0) {
    return {
      status: "INCOMPLETE",
      issues: [`Missing required fields: ${missing.join(", ")}.`],
      completenessSignals: found,
    };
  }

  return {
    status: "COMPLETE",
    issues: [],
    completenessSignals: found,
  };
}
