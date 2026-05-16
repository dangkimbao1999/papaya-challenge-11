import { ClaimDemo } from "@/components/claim-demo";
import { seededClaimCases } from "@/lib/domain/seed-data";

export default function HomePage() {
  return (
    <main className="page-shell">
      <section className="hero">
        <span className="eyebrow">AI Insurance Claim Assessment Agent</span>
        <h1>Deterministic claim assessment with LangGraph, traceable tools, and small-context LLM extraction.</h1>
        <p>
          This demo separates product terms from member policies, parses text-based PDF claim packets, queries markdown knowledge bases
          like a lightweight RAG system, and keeps final approval or rejection entirely in deterministic business logic.
        </p>
        <div className="badge-row">
          <span className="badge">Next.js full-stack</span>
          <span className="badge">In-memory store</span>
          <span className="badge">LangGraph orchestration</span>
          <span className="badge">Deterministic math</span>
        </div>
      </section>

      <ClaimDemo
        seedCases={seededClaimCases.map((seedCase) => ({
          id: seedCase.id,
          title: seedCase.title,
          expectedOutcome: seedCase.expectedOutcome,
          notes: seedCase.notes,
        }))}
      />
    </main>
  );
}

