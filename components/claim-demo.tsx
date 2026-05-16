"use client";

import { useMemo, useState } from "react";

import type { AssessmentReport, AssessmentOutcome, TraceEntry } from "@/lib/domain/types";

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
              <p>The report below is built from deterministic tools, citations, and LangGraph trace steps.</p>
            </div>

            {result ? (
              <>
                <div className="badge-row">
                  <span className={`badge outcome ${result.report.outcome}`}>{result.report.outcome}</span>
                  <span className="badge mono">{result.report.assessmentId}</span>
                  <span className="badge">{result.report.source}</span>
                </div>

                <div className="split">
                  <div className="section-card stack">
                    <h3>Extracted facts</h3>
                    <pre className="pre">{JSON.stringify(result.report.extractedClaimFacts, null, 2)}</pre>
                  </div>
                  <div className="section-card stack">
                    <h3>Benefit calculation</h3>
                    <pre className="pre">{JSON.stringify(result.report.benefitCalculation ?? null, null, 2)}</pre>
                  </div>
                </div>

                <div className="section-card stack">
                  <h3>Recommendation</h3>
                  {result.report.recommendation.reasons.map((reason) => (
                    <div className="reason-row" key={reason.code}>
                      <div className="badge-row">
                        <span className="badge mono">{reason.code}</span>
                      </div>
                      <p>{reason.message}</p>
                    </div>
                  ))}
                </div>

                <div className="section-card stack">
                  <h3>Document review</h3>
                  {result.report.documentReview.map((document) => (
                    <div className="doc-row" key={document.id}>
                      <div className="badge-row">
                        <span className="badge mono">{document.filename}</span>
                        <span className="badge">{document.detectedType}</span>
                        <span className={`badge outcome ${result.report.outcome}`}>{document.status}</span>
                      </div>
                      <p>{document.issues.length > 0 ? document.issues.join(" ") : "No issues found."}</p>
                    </div>
                  ))}
                </div>

                <div className="section-card stack">
                  <h3>Policy citations</h3>
                  <CitationList citations={result.report.policyCitations} />
                </div>
              </>
            ) : (
              <div className="section-card">
                <p>No run yet. Start with a seeded case to see the full report and trace logs.</p>
              </div>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-inner">
            <div className="stack">
              <h2>Tool logs</h2>
              <p>Every verification, policy lookup, necessity check, and benefit calculation step is captured here.</p>
            </div>
            {result ? (
              <div className="stack">
                {result.traces.map((trace) => (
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
            ) : (
              <div className="section-card">
                <p>Trace logs will appear after an assessment run.</p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

