import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

interface PdfSpec {
  filename: string;
  lines: string[];
}

const outputDir = path.join(process.cwd(), "seed-data", "pdfs");

function escapePdfText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function createSimplePdf(lines: string[]) {
  const contentStream = [
    "BT",
    "/F1 12 Tf",
    "50 760 Td",
    "14 TL",
    ...lines.map((line, index) => `${index === 0 ? "" : "T* " }(${escapePdfText(line)}) Tj`.trim()),
    "ET",
  ].join("\n");

  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj",
    "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    `5 0 obj << /Length ${contentStream.length} >> stream\n${contentStream}\nendstream endobj`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(pdf.length);
    pdf += `${object}\n`;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let index = 1; index < offsets.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, "utf8");
}

const pdfs: PdfSpec[] = [
  {
    filename: "case1-claim-form.pdf",
    lines: [
      "HEALTH INSURANCE CLAIM FORM",
      "Policy ID: POL-1001",
      "Member ID: MEM-1001",
      "Member Name: Maria Tran",
      "Claim Type: INPATIENT_SURGERY",
      "Diagnosis: Acute appendicitis",
      "Procedure: Laparoscopic appendectomy",
      "Admission Date: 2026-03-10",
      "Discharge Date: 2026-03-12",
      "Treatment Date: 2026-03-11",
      "Submitted Amount: 4800.00",
      "Hospital: CityCare Hospital",
    ],
  },
  {
    filename: "case1-discharge-summary.pdf",
    lines: [
      "DISCHARGE SUMMARY",
      "Patient: Maria Tran",
      "Diagnosis: Acute appendicitis",
      "Procedure: Laparoscopic appendectomy",
      "Admission Date: 2026-03-10",
      "Discharge Date: 2026-03-12",
      "Attending Physician: Dr. An Pham",
      "Clinical Course: Patient admitted with classic appendicitis and underwent uncomplicated surgery.",
    ],
  },
  {
    filename: "case1-itemized-invoice.pdf",
    lines: [
      "ITEMIZED INVOICE",
      "Invoice Number: INV-1001",
      "Patient: Maria Tran",
      "Line Item: Laparoscopic appendectomy - 4800.00",
      "Total Amount: 4800.00",
    ],
  },
  {
    filename: "case2-claim-form.pdf",
    lines: [
      "HEALTH INSURANCE CLAIM FORM",
      "Policy ID: POL-2002",
      "Member ID: MEM-2002",
      "Member Name: Linh Nguyen",
      "Claim Type: INPATIENT_MEDICAL",
      "Diagnosis: Uncontrolled type 2 diabetes mellitus",
      "Procedure: Insulin pump initiation",
      "Admission Date: 2026-04-07",
      "Discharge Date: 2026-04-09",
      "Treatment Date: 2026-04-08",
      "Submitted Amount: 3200.00",
      "Hospital: Riverside Medical Center",
    ],
  },
  {
    filename: "case2-discharge-summary.pdf",
    lines: [
      "DISCHARGE SUMMARY",
      "Patient: Linh Nguyen",
      "Diagnosis: Uncontrolled type 2 diabetes mellitus",
      "Procedure: Insulin pump initiation",
      "Admission Date: 2026-04-07",
      "Discharge Date: 2026-04-09",
      "Attending Physician: Dr. Minh Vu",
      "Clinical Course: Inpatient monitoring performed during transition to insulin pump therapy.",
    ],
  },
  {
    filename: "case2-itemized-invoice.pdf",
    lines: [
      "ITEMIZED INVOICE",
      "Invoice Number: INV-2002",
      "Patient: Linh Nguyen",
      "Line Item: Insulin pump initiation package - 3200.00",
      "Total Amount: 3200.00",
    ],
  },
  {
    filename: "case3-claim-form.pdf",
    lines: [
      "HEALTH INSURANCE CLAIM FORM",
      "Policy ID: POL-3003",
      "Member ID: MEM-3003",
      "Member Name: Quang Le",
      "Claim Type: INPATIENT_MEDICAL",
      "Diagnosis: Community acquired pneumonia",
      "Procedure: Inpatient antibiotic therapy",
      "Admission Date: 2026-02-17",
      "Discharge Date: 2026-02-19",
      "Treatment Date: 2026-02-18",
      "Submitted Amount: 2100.00",
      "Hospital: Sunrise General Hospital",
    ],
  },
  {
    filename: "case3-discharge-summary.pdf",
    lines: [
      "DISCHARGE SUMMARY",
      "Patient: Quang Le",
      "Diagnosis: Community acquired pneumonia",
      "Procedure: Inpatient antibiotic therapy",
      "Admission Date: 2026-02-17",
      "Discharge Date: 2026-02-19",
      "Attending Physician: Dr. Nhi Tran",
      "Clinical Course: Admitted for IV antibiotics and observation with good response to treatment.",
    ],
  },
  {
    filename: "case4-claim-form.pdf",
    lines: [
      "HEALTH INSURANCE CLAIM FORM",
      "Policy ID: POL-4004",
      "Member ID: MEM-4004",
      "Member Name: Bao Ho",
      "Claim Type: INPATIENT_SURGERY",
      "Diagnosis: Acute appendicitis",
      "Procedure: Laparoscopic appendectomy",
      "Admission Date: 2026-01-09",
      "Discharge Date: 2026-01-11",
      "Treatment Date: 2026-01-10",
      "Submitted Amount: 4200.00",
      "Hospital: Green Valley Hospital",
    ],
  },
  {
    filename: "case4-discharge-summary.pdf",
    lines: [
      "DISCHARGE SUMMARY",
      "Patient: Bao Ho",
      "Diagnosis: Acute appendicitis",
      "Procedure: Laparoscopic appendectomy",
      "Admission Date: 2026-01-09",
      "Discharge Date: 2026-01-11",
      "Attending Physician: Dr. Khoa Le",
      "Clinical Course: Emergency appendectomy performed after admission for right lower quadrant pain.",
    ],
  },
  {
    filename: "case4-itemized-invoice.pdf",
    lines: [
      "ITEMIZED INVOICE",
      "Invoice Number: INV-4004",
      "Patient: Bao Ho",
      "Line Item: Laparoscopic appendectomy - 4200.00",
      "Total Amount: 4200.00",
    ],
  },
  {
    filename: "case5-claim-form.pdf",
    lines: [
      "HEALTH INSURANCE CLAIM FORM",
      "Policy ID: POL-5005",
      "Member ID: MEM-5005",
      "Member Name: Trang Pham",
      "Claim Type: INPATIENT_MEDICAL",
      "Diagnosis: Community acquired pneumonia",
      "Procedure: Inpatient antibiotic therapy",
      "Admission Date: 2026-05-02",
      "Discharge Date: 2026-05-04",
      "Treatment Date: 2026-05-03",
      "Submitted Amount: 1900.00",
      "Hospital: Harbor General Hospital",
    ],
  },
  {
    filename: "case5-discharge-summary.pdf",
    lines: [
      "DISCHARGE SUMMARY",
      "Patient: Trang Pham",
      "Diagnosis: Community acquired pneumonia",
      "Procedure: Inpatient antibiotic therapy",
      "Admission Date: 2026-05-02",
      "Discharge Date: 2026-05-04",
      "Attending Physician: Dr. Vuong Tran",
      "Clinical Course: Treated with IV antibiotics and discharged after clinical improvement.",
    ],
  },
  {
    filename: "case5-itemized-invoice.pdf",
    lines: [
      "ITEMIZED INVOICE",
      "Patient: Trang Pham",
      "Scanned copy partially visible",
    ],
  },
  {
    filename: "case6-claim-form.pdf",
    lines: [
      "HEALTH INSURANCE CLAIM FORM",
      "Policy ID: POL-6006",
      "Member ID: MEM-6006",
      "Member Name: An Do",
      "Claim Type: INPATIENT_SURGERY",
      "Diagnosis: Normal appearance",
      "Procedure: Elective rhinoplasty",
      "Admission Date: 2026-06-14",
      "Discharge Date: 2026-06-15",
      "Treatment Date: 2026-06-14",
      "Submitted Amount: 6500.00",
      "Hospital: Central Cosmetic Hospital",
    ],
  },
  {
    filename: "case6-discharge-summary.pdf",
    lines: [
      "DISCHARGE SUMMARY",
      "Patient: An Do",
      "Diagnosis: Normal appearance",
      "Procedure: Elective rhinoplasty",
      "Admission Date: 2026-06-14",
      "Discharge Date: 2026-06-15",
      "Attending Physician: Dr. Tuan Bui",
      "Clinical Course: Elective rhinoplasty performed for cosmetic contour change.",
    ],
  },
  {
    filename: "case6-itemized-invoice.pdf",
    lines: [
      "ITEMIZED INVOICE",
      "Invoice Number: INV-6006",
      "Patient: An Do",
      "Line Item: Elective rhinoplasty - 6500.00",
      "Total Amount: 6500.00",
    ],
  },
  {
    filename: "case7-claim-form.pdf",
    lines: [
      "HEALTH INSURANCE CLAIM FORM",
      "Policy ID: POL-7007",
      "Member ID: MEM-7007",
      "Member Name: Hai Vu",
      "Claim Type: INPATIENT_SURGERY",
      "Diagnosis: Acute appendicitis",
      "Procedure: Laparoscopic appendectomy",
      "Admission Date: 2026-02-09",
      "Discharge Date: 2026-02-11",
      "Treatment Date: 2026-02-10",
      "Submitted Amount: 3900.00",
      "Hospital: Delta Regional Hospital",
    ],
  },
  {
    filename: "case7-discharge-summary.pdf",
    lines: [
      "DISCHARGE SUMMARY",
      "Patient: Hai Vu",
      "Diagnosis: Acute appendicitis",
      "Procedure: Laparoscopic appendectomy",
      "Admission Date: 2026-02-09",
      "Discharge Date: 2026-02-11",
      "Attending Physician: Dr. Hieu Nguyen",
      "Clinical Course: Laparoscopic appendectomy performed after emergency admission.",
    ],
  },
  {
    filename: "case7-itemized-invoice.pdf",
    lines: [
      "ITEMIZED INVOICE",
      "Invoice Number: INV-7007",
      "Patient: Hai Vu",
      "Line Item: Laparoscopic appendectomy - 3900.00",
      "Total Amount: 3900.00",
    ],
  },
  {
    filename: "case8-claim-form.pdf",
    lines: [
      "HEALTH INSURANCE CLAIM FORM",
      "Policy ID: POL-8008",
      "Member ID: MEM-8008",
      "Member Name: Ngan Phan",
      "Claim Type: INPATIENT_MEDICAL",
      "Diagnosis: Community acquired pneumonia",
      "Procedure: Inpatient antibiotic therapy",
      "Admission Date: 2026-03-04",
      "Discharge Date: 2026-03-07",
      "Treatment Date: 2026-03-05",
      "Submitted Amount: 5400.00",
      "Hospital: Family Care Hospital",
    ],
  },
  {
    filename: "case8-discharge-summary.pdf",
    lines: [
      "DISCHARGE SUMMARY",
      "Patient: Ngan Phan",
      "Diagnosis: Community acquired pneumonia",
      "Procedure: Inpatient antibiotic therapy",
      "Admission Date: 2026-03-04",
      "Discharge Date: 2026-03-07",
      "Attending Physician: Dr. Lam Phan",
      "Clinical Course: Required inpatient IV antibiotics and oxygen support with good recovery.",
    ],
  },
  {
    filename: "case8-itemized-invoice.pdf",
    lines: [
      "ITEMIZED INVOICE",
      "Invoice Number: INV-8008",
      "Patient: Ngan Phan",
      "Line Item: Inpatient antibiotic therapy - 5400.00",
      "Total Amount: 5400.00",
    ],
  },
  {
    filename: "case9-claim-form.pdf",
    lines: [
      "HEALTH INSURANCE CLAIM FORM",
      "Policy ID: POL-9009",
      "Member ID: MEM-9009",
      "Member Name: Duc Tran",
      "Claim Type: INPATIENT_MEDICAL",
      "Diagnosis: Community acquired pneumonia",
      "Procedure: Inpatient antibiotic therapy",
      "Admission Date: 2026-01-04",
      "Discharge Date: 2026-01-06",
      "Treatment Date: 2026-01-05",
      "Submitted Amount: 9800.00",
      "Hospital: Executive Medical Center",
    ],
  },
  {
    filename: "case9-discharge-summary.pdf",
    lines: [
      "DISCHARGE SUMMARY",
      "Patient: Duc Tran",
      "Diagnosis: Community acquired pneumonia",
      "Procedure: Inpatient antibiotic therapy",
      "Admission Date: 2026-01-04",
      "Discharge Date: 2026-01-06",
      "Attending Physician: Dr. Quynh Le",
      "Clinical Course: Admitted for intensive inpatient monitoring, IV antibiotics, and respiratory support.",
    ],
  },
  {
    filename: "case9-itemized-invoice.pdf",
    lines: [
      "ITEMIZED INVOICE",
      "Invoice Number: INV-9009",
      "Patient: Duc Tran",
      "Line Item: Inpatient antibiotic therapy - 9800.00",
      "Total Amount: 9800.00",
    ],
  },
];

mkdirSync(outputDir, { recursive: true });

for (const pdf of pdfs) {
  const targetPath = path.join(outputDir, pdf.filename);
  if (existsSync(targetPath)) {
    continue;
  }
  writeFileSync(targetPath, createSimplePdf(pdf.lines));
}

console.log(`Generated ${pdfs.length} sample PDFs in ${outputDir}`);
