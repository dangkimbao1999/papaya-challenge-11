# System Prompt And Tool Design

## Architecture

The app is a single Next.js full-stack demo with four cooperating parts:

1. UI layer
- upload text-based PDFs or choose seeded cases
- render an assessor-first structured assessment report
- render node/tool traces, per-document extracted facts, and reconciliation output

2. Orchestration layer
- LangGraph controls the claim workflow as an explicit sequence of deterministic steps
- no open-ended tool loop is used
- every important intermediate result is traceable

3. Domain layer
- policy instances live in an in-memory store
- product terms live in markdown files under `knowledge-base/products`
- medical necessity guidance lives in markdown under `knowledge-base/medical-necessity`

4. Extraction layer
- a custom OpenAI-compatible provider can convert document text into structured facts
- this is the only place where an LLM is allowed to participate
- all adjudication remains deterministic

## Product vs Policy Modeling

The system separates:

- Product
  Shared insurance plan rules such as covered claim types, annual limits, copay rules, waiting periods, required documents, and general exclusions.

- Policy
  A member-specific instance of a product with member id, coverage period, selected copay tier, endorsements, and prior benefit usage.

This separation matters because:

- product knowledge is reusable across many members
- policy-specific endorsements can override or narrow coverage
- reports can cite shared plan clauses separately from member-specific conditions

## Deterministic Decision Ownership

The final outcome is never chosen by the LLM.

The system uses deterministic logic for:

- document completeness
- document type checks
- policy lookup
- coverage period checks
- waiting period checks
- exclusion checks
- medical necessity matching
- benefit calculation
- recommendation precedence

The LLM is limited to extracting facts from semi-structured document text.

## End-To-End Flow

### 1. Input ingestion

The frontend either:

- sends a seeded case id, or
- uploads multiple PDF files through `FormData`

The backend converts them into in-memory `UploadedDocument` objects.

### 2. LangGraph nodes

The assessment engine runs these nodes in order:

1. `verifyDocuments`
2. `extractFactsPerDocument`
3. `reconcileFacts`
4. `lookupPolicy`
5. `checkMedicalNecessity`
6. `calculateBenefit`
7. `buildReport`

This is intentionally explicit so reviewers can inspect the workflow step by step.

### 3. `verifyDocuments`

Each submitted PDF is processed individually:

- extract text from the PDF
- detect likely document type
- evaluate completeness signals
- mark the document as `COMPLETE`, `INCOMPLETE`, `UNREADABLE`, or `MISMATCHED_TYPE`

All submitted documents are checked. None are skipped.

### 4. `extractFactsPerDocument`

Each readable document is passed through the extraction provider independently.

The output is not a single packet-level fact object. Instead, the engine stores:

- extracted facts per document
- the extraction method used
- provenance evidence for each extracted field

Each evidence item includes:

- field name
- value
- source document id
- source filename
- source document type
- supporting snippet

This is a meaningful architecture upgrade because it makes the system auditable at the fact level rather than only at the final report level.

### 5. `reconcileFacts`

After per-document extraction, the system reconciles the packet into one canonical claim fact set.

This reconciliation step:

- selects preferred evidence per field based on document-type priority
- detects contradictions across documents
- records missing critical fields

Examples of contradictions:

- different amounts between claim form and invoice
- different diagnosis values across documents
- different treatment dates across sources

If contradictions exist, the engine still records the best available selected fact per field, but the final decision tree can deterministically downgrade the packet to `REQUEST_MORE_INFO`.

This is the main anti-hallucination and anti-silent-failure safeguard added in the upgraded architecture.

### 5a. deterministic extraction guardrails

To prevent LLM extraction from introducing unstable or misleading facts, the engine applies two deterministic guardrails after extraction:

- document-type field filtering
  Each document type is only allowed to contribute fields that make business sense.
  Example:
  - claim forms may contribute full claim facts
  - discharge summaries may contribute clinical and stay-related facts
  - itemized invoices may contribute member name and billed amount only

- material conflict filtering
  Not every disagreement should trigger `REQUEST_MORE_INFO`.
  Only conflicts on material fields are treated as decision-blocking:
  - `policyId`
  - `memberId`
  - `claimType`
  - `diagnosis`
  - `procedure`
  - `treatmentDate`
  - `submittedAmount`

This prevents low-value differences such as non-critical formatting variance from overriding an otherwise correct deterministic decision.

### 6. `lookupPolicy`

Using the reconciled `policyId`, the engine:

- loads the policy instance from the in-memory store
- loads the referenced product terms from markdown
- checks active coverage on treatment date
- checks whether the claim type is covered
- checks waiting periods
- checks product exclusions and policy endorsements
- gathers citations for all relevant clauses

### 7. `checkMedicalNecessity`

Using reconciled diagnosis and procedure values, the engine queries the medical necessity markdown rules.

This uses lightweight lexical retrieval instead of embeddings because:

- the knowledge base is small
- the rules are explicit
- lexical matching is transparent
- the challenge benefits more from traceability than from retrieval complexity

### 8. `calculateBenefit`

If sufficient data is available, the engine calculates:

- submitted amount
- eligible amount
- covered amount
- copay amount
- member responsibility
- remaining limit after claim

This step is fully deterministic and uses fixed rounding rules.

### 9. `buildReport`

The report builder applies a deterministic decision precedence:

1. request more info for material contradictions or missing critical facts
2. request more info for missing, unreadable, incomplete, or mismatched required documents
3. reject for inactive policy, uncovered claim type, waiting period failure, exclusion, medical necessity failure, or exhausted limit
4. approve only if all checks pass and a payable amount remains

The returned report includes:

- document review
- per-document fact extractions
- reconciliation output
- policy verification
- medical necessity result
- benefit calculation
- recommendation and citations
- trace logs

## System Prompt Design

### Role of the prompt

The prompt is deliberately narrow.

It is not a general "insurance assessor" prompt. It is only an extraction prompt that tells the model to:

- read one verified document excerpt
- extract only explicitly stated claim facts
- return JSON only
- use `null` for unsupported fields
- avoid all inference

The prompt explicitly disallows:

- applying policy logic
- deciding approve or reject
- guessing missing values

### Why the prompt is constrained

This challenge is about architecture, orchestration, and domain reasoning. Letting the model perform adjudication would weaken:

- determinism
- reproducibility
- auditability
- clause traceability

So the system prompt intentionally keeps the LLM in a small, low-risk role.

## Tool Design Decisions

### `verifyDocument(document)`

Responsibilities:

- extract text from text-based PDFs
- classify the document type
- check whether the document is readable and sufficiently complete

Why it exists:

- the engine should not trust filenames alone
- document sufficiency must be evaluated before adjudication
- unreadable evidence must surface clearly, not fail silently

### `extractDocumentFacts(document)`

Responsibilities:

- transform one verified document into a structured fact object
- return field-level provenance evidence

Why it exists:

- extraction is more reliable and more traceable per document than across the entire packet at once
- provenance becomes explicit
- contradictions can be detected later in a deterministic reconciliation step
- post-extraction field filtering can deterministically reject implausible fields for that document type

### `reconcileFacts(extractions)`

Responsibilities:

- build packet-level canonical facts from multiple document-level fact sets
- pick the preferred source per field
- detect conflicting evidence
- identify missing critical fields

Why it exists:

- this is the core architecture upgrade that turns the system from a simple pipeline into a fact-aware adjudication engine
- it improves domain robustness without delegating judgment to an LLM

### `lookupPolicy(policyId)`

Responsibilities:

- retrieve policy instance
- load product terms
- check coverage, claim type, waiting period, and exclusions
- attach citations

Why it exists:

- policy rules must come from authoritative stored data, not model memory
- product clauses and policy endorsements must remain separate and inspectable

### `checkMedicalNecessity(diagnosis, procedure)`

Responsibilities:

- query medical guideline markdown
- return a deterministic yes or no with matched citation if available

Why it exists:

- medical necessity is a separate adjudication dimension from financial coverage
- keeping it isolated makes the report structure clearer

### `calculateBenefit(policyId, claimType, amount)`

Responsibilities:

- apply remaining limit and copay
- compute covered amount and member responsibility

Why it exists:

- financial math should never be model-generated
- deterministic arithmetic is easier to test, verify, and audit

### `buildReport(...)`

Responsibilities:

- combine all prior outputs
- apply final deterministic precedence rules
- assemble the final report and citations

Why it exists:

- one place should own the final recommendation logic
- it keeps the workflow debuggable and reproducible

## LLM Provider Design

The app uses two extraction implementations:

- `OpenAICompatibleClaimExtractionProvider`
- `RuleBasedExtractionProvider`

The custom provider path uses a raw OpenAI-compatible `POST /chat/completions` request with:

- `temperature: 0`
- `response_format: { type: "json_object" }`

This was chosen because OpenAI-compatible routers vary in support for newer or helper-driven SDK surfaces.

If the custom provider fails:

- `LLM_PROVIDER_ON_ERROR=FALLBACK_TO_RULE_BASED` falls back to regex extraction
- `LLM_PROVIDER_ON_ERROR=THROW` fails loudly for debugging

The fallback exists for operational robustness, but the intended primary path in custom-provider mode is still LLM-based extraction.

## Anti-Hallucination Safeguards

The upgraded architecture reduces hallucination risk through several boundaries:

1. The LLM only extracts facts from document text.
2. The LLM works per document, not over the whole adjudication.
3. Every chosen fact can carry source provenance.
4. Extracted fields are filtered deterministically by document type.
5. Only material contradictions can override the normal decision path.
6. Policy and necessity checks are rule-based.
7. Final decisioning is deterministic.

## Key Trade-Offs

### Trade-off 1: constrained LLM use vs convenience

Using the model only for extraction is safer and more reviewable, but it requires more explicit domain logic in code.

### Trade-off 2: lexical retrieval vs embeddings

Lexical retrieval is simpler and easier to inspect, but less flexible than semantic retrieval for very large or noisy knowledge bases.

### Trade-off 3: in-memory policy store vs database

The in-memory store is excellent for a local deterministic demo, but not a production persistence model.

### Trade-off 4: text-based PDFs only

Skipping OCR keeps the system focused and deterministic, but intentionally excludes scanned-document support.

### Trade-off 5: document-level extraction complexity

Per-document extraction plus reconciliation is more work than a single packet-level extraction call, but it is a real upgrade because it supports provenance, contradiction handling, and safer domain reasoning.
