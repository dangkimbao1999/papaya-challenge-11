"use client";

import { useMemo, useState } from "react";

import type {
  AssessmentReport,
  AssessmentOutcome,
  Citation,
  FactEvidence,
  TraceEntry,
} from "@/lib/domain/types";

interface SeedCaseSummary {
  id: string;
  title: string;
  expectedOutcome: AssessmentOutcome;
  notes: string;
}

interface AssessmentResponse {
  report: AssessmentReport;
  traces: TraceEntry[];
}

function formatCurrency(value: number | undefined) {
  if (value === undefined) {
    return "N/A";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value);
}

function formatDate(value: string | undefined) {
  return value ?? "N/A";
}

function formatBoolean(value: boolean | undefined) {
  return value ? "Yes" : "No";
}

function SummaryPill({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "good" | "bad" | "warn";
}) {
  return (
    <div className={`summary-pill ${tone}`}>
      <span className="summary-pill-label">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function CitationInline({ citations }: { citations: Citation[] }) {
  if (citations.length === 0) {
    return <p className="hint">No citation attached.</p>;
  }

  return (
    <div className="badge-row">
      {citations.map((citation) => (
        <span className="badge mono" key={`${citation.clauseId}-${citation.sourceTitle}`}>
          {citation.clauseId}
        </span>
      ))}
    </div>
  );
}

function CitationList({ citations }: { citations: AssessmentReport["policyCitations"] }) {
  if (citations.length === 0) {
    return <p className="hint">No citations recorded.</p>;
  }

  return (
    <div className="stack">
      {citations.map((citation) => (
        <div className="section-card" key={citation.clauseId}>
          <div className="badge-row">
            <span className="badge mono">{citation.clauseId}</span>
            <span className="badge">{citation.sourceTitle}</span>
          </div>
          <p>{citation.snippet}</p>
        </div>
      ))}
    </div>
  );
}

function EvidenceList({ evidence }: { evidence: FactEvidence[] }) {
  if (evidence.length === 0) {
    return <p className="hint">No supporting evidence recorded.</p>;
  }

  return (
    <div className="stack">
      {evidence.map((item) => (
        <div className="evidence-row" key={`${item.documentId}-${item.field}-${String(item.value)}`}>
          <div className="badge-row">
            <span className="badge mono">{item.field}</span>
            <span className="badge">{item.filename}</span>
            <span className="badge">{item.documentType}</span>
          </div>
          <p className="evidence-value">{String(item.value)}</p>
          <p>{item.snippet}</p>
        </div>
      ))}
    </div>
  );
}

export function ClaimDemo({ seedCases }: { seedCases: SeedCaseSummary[] }) {
  const [selectedCase, setSelectedCase] = useState(seedCases[0]?.id ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AssessmentResponse | null>(null);

  const selectedSummary = useMemo(
    () => seedCases.find((seedCase) => seedCase.id === selectedCase),
    [seedCases, selectedCase],
  );
  const report = result?.report;
  const selectedEvidence = Object.values(report?.reconciliation.selectedFactEvidence ?? {}).filter(
    (item): item is FactEvidence => Boolean(item),
  );
  const conflictEvidence = report?.reconciliation.conflicts.flatMap((conflict) => conflict.values) ?? [];

  async function submitAssessment(mode: "SEEDED" | "UPLOAD") {
    setLoading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.set("mode", mode);
      if (mode === "SEEDED") {
        formData.set("seedCaseId", selectedCase);
      } else {
        files.forEach((file) => formData.append("files", file));
      }

      const response = await fetch("/api/assessments", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Assessment request failed.");
      }

      const payload = (await response.json()) as AssessmentResponse;
      setResult(payload);
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid two-col">
      <aside className="panel">
        <div className="panel-inner">
          <div className="stack">
            <h2>Run demo</h2>
            <p>Choose one seeded packet or upload your own text-based PDFs. The final decision stays deterministic.</p>
          </div>

          <div className="section-card stack">
            <div className="field">
              <label className="label" htmlFor="seed-case">
                Seeded case
              </label>
              <select
                className="select"
                id="seed-case"
                value={selectedCase}
                onChange={(event) => setSelectedCase(event.target.value)}
              >
                {seedCases.map((seedCase) => (
                  <option key={seedCase.id} value={seedCase.id}>
                    {seedCase.title}
                  </option>
                ))}
              </select>
            </div>
            {selectedSummary ? (
              <div className="stack">
                <div className="badge-row">
                  <span className="badge">Expected</span>
                  <span className={`badge outcome ${selectedSummary.expectedOutcome}`}>
                    {selectedSummary.expectedOutcome}
                  </span>
                </div>
                <p>{selectedSummary.notes}</p>
              </div>
            ) : null}
            <button className="button" disabled={loading || !selectedCase} onClick={() => submitAssessment("SEEDED")}>
              {loading ? "Running..." : "Run seeded assessment"}
            </button>
          </div>

          <div className="section-card stack">
            <div className="field">
              <label className="label" htmlFor="pdf-upload">
                Upload packet PDFs
              </label>
              <input
                className="input"
                id="pdf-upload"
                type="file"
                multiple
                accept="application/pdf"
                onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
              />
            </div>
            <p className="hint">
              Upload flow expects text-based PDFs containing policy/member/claim details. Missing or unreadable required documents trigger
              <span className="mono"> REQUEST_MORE_INFO</span>.
            </p>
            <div className="badge-row">
              {files.map((file) => (
                <span className="badge mono" key={file.name}>
                  {file.name}
                </span>
              ))}
            </div>
            <button className="button secondary" disabled={loading || files.length === 0} onClick={() => submitAssessment("UPLOAD")}>
              {loading ? "Running..." : "Assess uploaded PDFs"}
            </button>
          </div>

          {error ? (
            <div className="section-card">
              <p className="outcome REJECT">{error}</p>
            </div>
          ) : null}
        </div>
      </aside>

      <section className="grid">
        <div className="panel">
          <div className="panel-inner">
            <div className="stack">
              <h2>Assessment report</h2>
              <p>Key adjudication findings are surfaced first for a human assessor. Technical diagnostics are grouped at the bottom.</p>
            </div>

            {report ? (
              <>
                <div className="badge-row">
                  <span className={`badge outcome ${report.outcome}`}>{report.outcome}</span>
                  <span className="badge mono">{report.assessmentId}</span>
                  <span className="badge">{report.source}</span>
                </div>

                <div className="section-card stack">
                  <h3>Quick assessment</h3>
                  <div className="summary-grid">
                    <SummaryPill label="Member" value={report.extractedClaimFacts.memberName ?? "N/A"} />
                    <SummaryPill label="Policy ID" value={report.extractedClaimFacts.policyId ?? "N/A"} />
                    <SummaryPill
                      label="Product"
                      value={report.policyVerification.policy?.productName ?? report.policyVerification.productTerms?.productName ?? "N/A"}
                    />
                    <SummaryPill label="Claim type" value={report.extractedClaimFacts.claimType ?? "N/A"} />
                    <SummaryPill label="Treatment date" value={formatDate(report.extractedClaimFacts.treatmentDate)} />
                    <SummaryPill label="Submitted amount" value={formatCurrency(report.extractedClaimFacts.submittedAmount)} />
                  </div>
                  <div className="summary-grid">
                    <SummaryPill
                      label="Policy active"
                      value={formatBoolean(report.policyVerification.isActiveOnTreatmentDate)}
                      tone={report.policyVerification.isActiveOnTreatmentDate ? "good" : "bad"}
                    />
                    <SummaryPill
                      label="Claim type covered"
                      value={formatBoolean(report.policyVerification.isClaimTypeCovered)}
                      tone={report.policyVerification.isClaimTypeCovered ? "good" : "bad"}
                    />
                    <SummaryPill
                      label="Waiting period met"
                      value={formatBoolean(report.policyVerification.waitingPeriodSatisfied)}
                      tone={report.policyVerification.waitingPeriodSatisfied ? "good" : "bad"}
                    />
                    <SummaryPill
                      label="Medically necessary"
                      value={formatBoolean(report.medicalNecessity.isMedicallyNecessary)}
                      tone={report.medicalNecessity.isMedicallyNecessary ? "good" : "bad"}
                    />
                  </div>
                </div>

                <div className="section-card stack">
                  <h3>Document review</h3>
                  <p>All submitted documents are listed with status, issues, and the evidence actually used in the final reconciliation.</p>
                  {report.documentReview.map((document) => {
                    const extraction = report.documentFactExtractions.find((item) => item.documentId === document.id);
                    const usedEvidence = selectedEvidence.filter((item) => item.documentId === document.id);
                    return (
                      <div className="doc-card" key={document.id}>
                        <div className="badge-row">
                          <span className="badge mono">{document.filename}</span>
                          <span className="badge">{document.detectedType}</span>
                          <span className={`badge outcome ${document.status}`}>{document.status}</span>
                        </div>
                        <p>{document.issues.length > 0 ? document.issues.join(" ") : "No document issues found."}</p>
                        {usedEvidence.length > 0 ? (
                          <div className="evidence-block">
                            <h4>Evidence used in final assessment</h4>
                            <EvidenceList evidence={usedEvidence} />
                          </div>
                        ) : null}
                        {extraction ? (
                          <div className="badge-row">
                            <span className="badge mono">{extraction.extractionMethod}</span>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                <div className="section-card stack">
                  <h3>Policy verification</h3>
                  <div className="review-grid">
                    <div className="review-item">
                      <span className="label">Policy found</span>
                      <strong>{formatBoolean(report.policyVerification.policyFound)}</strong>
                    </div>
                    <div className="review-item">
                      <span className="label">Member covered</span>
                      <strong>{report.policyVerification.policy?.memberName ?? "N/A"}</strong>
                    </div>
                    <div className="review-item">
                      <span className="label">Coverage period</span>
                      <strong>
                        {report.policyVerification.policy
                          ? `${report.policyVerification.policy.effectiveDate} to ${report.policyVerification.policy.endDate}`
                          : "N/A"}
                      </strong>
                    </div>
                    <div className="review-item">
                      <span className="label">Copay tier</span>
                      <strong>{report.policyVerification.policy?.copayTier ?? "N/A"}</strong>
                    </div>
                  </div>
                  {report.policyVerification.exclusionMatch ? (
                    <div className="review-note danger">
                      <strong>Exclusion matched</strong>
                      <p>{report.policyVerification.exclusionMatch.reason}</p>
                      <CitationInline citations={report.policyVerification.exclusionMatch.citations} />
                    </div>
                  ) : null}
                  {report.policyVerification.issues.length > 0 ? (
                    <div className="review-note warn">
                      <strong>Policy issues</strong>
                      <p>{report.policyVerification.issues.join(" ")}</p>
                    </div>
                  ) : (
                    <div className="review-note success">
                      <strong>Policy checks passed</strong>
                      <p>The policy lookup step did not surface any blocking issues.</p>
                    </div>
                  )}
                </div>

                <div className="section-card stack">
                  <h3>Medical necessity</h3>
                  <div className="summary-grid">
                    <SummaryPill
                      label="Appropriate for diagnosis"
                      value={formatBoolean(report.medicalNecessity.isMedicallyNecessary)}
                      tone={report.medicalNecessity.isMedicallyNecessary ? "good" : "bad"}
                    />
                    <SummaryPill label="Diagnosis" value={report.extractedClaimFacts.diagnosis ?? "N/A"} />
                    <SummaryPill label="Procedure" value={report.extractedClaimFacts.procedure ?? "N/A"} />
                  </div>
                  {report.medicalNecessity.matchedRule ? (
                    <div className="review-note success">
                      <strong>Matched guideline</strong>
                      <p>{report.medicalNecessity.matchedRule.snippet}</p>
                      <CitationInline citations={[report.medicalNecessity.matchedRule]} />
                    </div>
                  ) : null}
                  {report.medicalNecessity.issues.length > 0 ? (
                    <div className="review-note warn">
                      <strong>Medical necessity issues</strong>
                      <p>{report.medicalNecessity.issues.join(" ")}</p>
                    </div>
                  ) : null}
                </div>

                <div className="section-card stack">
                  <h3>Benefit calculation</h3>
                  <div className="summary-grid">
                    <SummaryPill label="Submitted" value={formatCurrency(report.benefitCalculation?.submittedAmount)} />
                    <SummaryPill label="Eligible" value={formatCurrency(report.benefitCalculation?.eligibleAmount)} />
                    <SummaryPill label="Covered" value={formatCurrency(report.benefitCalculation?.coveredAmount)} tone="good" />
                    <SummaryPill label="Copay" value={formatCurrency(report.benefitCalculation?.copayAmount)} tone="warn" />
                    <SummaryPill
                      label="Member responsibility"
                      value={formatCurrency(report.benefitCalculation?.memberResponsibility)}
                    />
                    <SummaryPill
                      label="Remaining limit after claim"
                      value={formatCurrency(report.benefitCalculation?.remainingLimitAfterClaim)}
                    />
                  </div>
                  {report.benefitCalculation?.issues.length ? (
                    <div className="review-note warn">
                      <strong>Benefit issues</strong>
                      <p>{report.benefitCalculation.issues.join(" ")}</p>
                    </div>
                  ) : null}
                  <CitationInline citations={report.benefitCalculation?.citations ?? []} />
                </div>

                <div className="section-card stack">
                  <h3>Recommendation</h3>
                  <div className="summary-header">
                    <span className={`recommendation-banner ${report.outcome}`}>{report.outcome}</span>
                    <p>{report.recommendation.reasons[0]?.message ?? "No recommendation reason recorded."}</p>
                  </div>
                  {report.recommendation.reasons.map((reason) => (
                    <div className="reason-row" key={reason.code}>
                      <div className="badge-row">
                        <span className="badge mono">{reason.code}</span>
                      </div>
                      <p>{reason.message}</p>
                      <CitationInline citations={reason.citations} />
                    </div>
                  ))}
                </div>

                <div className="section-card stack">
                  <h3>Policy citations</h3>
                  <CitationList citations={report.policyCitations} />
                </div>

                <div className="section-card stack technical-zone">
                  <h3>Technical details</h3>
                  <p>These sections are useful for debugging and audit work, but they are secondary to the assessor view above.</p>

                  <details className="technical-disclosure">
                    <summary>Reconciled facts and contradiction checks</summary>
                    <pre className="pre">{JSON.stringify(report.reconciliation, null, 2)}</pre>
                    {conflictEvidence.length > 0 ? (
                      <div className="evidence-block">
                        <h4>Conflicting evidence</h4>
                        <EvidenceList evidence={conflictEvidence} />
                      </div>
                    ) : null}
                  </details>

                  <details className="technical-disclosure">
                    <summary>Per-document extracted facts</summary>
                    {report.documentFactExtractions.map((extraction) => (
                      <div className="doc-row" key={extraction.documentId}>
                        <div className="badge-row">
                          <span className="badge mono">{extraction.filename}</span>
                          <span className="badge">{extraction.documentType}</span>
                          <span className="badge mono">{extraction.extractionMethod}</span>
                        </div>
                        <pre className="pre">{JSON.stringify(extraction, null, 2)}</pre>
                      </div>
                    ))}
                  </details>

                  <details className="technical-disclosure">
                    <summary>Tool and node logs</summary>
                    <div className="stack">
                      {result?.traces.map((trace) => (
                        <div className="section-card trace-row" key={trace.id}>
                          <div className="badge-row">
                            <span className="badge mono">{trace.step}</span>
                            <span className="badge">{trace.kind}</span>
                            <span className="badge mono">{trace.at}</span>
                          </div>
                          <pre className="pre">{JSON.stringify({ input: trace.input, output: trace.output }, null, 2)}</pre>
                        </div>
                      ))}
                    </div>
                  </details>
                </div>
              </>
            ) : (
              <div className="section-card">
                <p>No run yet. Start with a seeded case to see the full report and trace logs.</p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
