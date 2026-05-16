# System Prompt And Tool Design

## Architecture

This demo is a single Next.js full-stack application with three main layers:

1. Web UI
- Lets the user choose seeded cases or upload text-based PDF packets
- Sends files to the backend through `POST /api/assessments`
- Renders the structured assessment report and trace logs

2. Assessment engine
- Runs on the server inside the Next.js app
- Uses LangGraph to orchestrate a fixed, explicit sequence of assessment steps
- Produces a deterministic final outcome: `APPROVE`, `REJECT`, or `REQUEST_MORE_INFO`

3. Knowledge and policy layer
- Product terms live in markdown files under `knowledge-base/products`
- Medical necessity guidance lives in markdown under `knowledge-base/medical-necessity`
- Member policies and seeded cases live in in-memory TypeScript objects

The design intentionally avoids a database and avoids using an LLM for decisioning. The only non-deterministic component is a tightly-scoped extraction step that can be backed by a custom OpenAI-compatible provider.
**Note**: LLM is very useful for handling unstructured data, but applying LLM in structured data bring on additional risks that the insurtech application should not take, so I decided to follow the safe way, only apply LLM where necessary.

### Product vs policy separation

The system separates:

- Product
  Common insurance terms shared by all members on that plan
  Examples: covered claim types, annual limits, copay tables, waiting periods, required documents, general exclusions

- Policy
  Member-specific instance of a product
  Examples: member identity, effective dates, selected copay tier, prior usage, endorsements

This matters because:

- product clauses are retrieved from markdown and cited in the report
- member-specific exceptions such as endorsements are stored with the policy record
- a claim decision can combine both shared plan rules and member-specific adjustments

### Deterministic decision ownership

The final outcome is never decided by the LLM.

Instead:

- document sufficiency is decided by deterministic checks
- policy coverage checks are deterministic
- medical necessity matching is deterministic against markdown rules
- financial math is deterministic
- final recommendation is deterministic in a fixed decision tree

This is the main anti-hallucination design choice in the app.

## End-To-End Flow

### 1. Upload or seeded selection

The frontend either:

- sends a selected seeded case id, or
- uploads one or more PDF files through `FormData`

The backend converts these inputs into an in-memory list of `UploadedDocument` objects.

### 2. LangGraph orchestration

The server creates a LangGraph workflow with these nodes:

1. `verifyDocuments`
2. `extractFacts`
3. `lookupPolicy`
4. `checkMedicalNecessity`
5. `calculateBenefit`
6. `buildReport`

This order is intentional and matches the challenge requirement that tools be called in a logical sequence.

### 3. Document verification

Each PDF is processed individually:

- extract text from the PDF
- detect likely document type
- check completeness signals
- assign a status such as `COMPLETE`, `INCOMPLETE`, `UNREADABLE`, or `MISMATCHED_TYPE`

All documents are checked. None are skipped.

### 4. Claim fact extraction

After document verification, the system extracts structured claim facts such as:

- `policyId`
- `memberId`
- `claimType`
- `diagnosis`
- `procedure`
- `treatmentDate`
- `submittedAmount`

This step can use:

- `OpenAICompatibleClaimExtractionProvider`
- or `RuleBasedExtractionProvider` as fallback

The extraction step is deliberately narrow: it only turns text into structured facts. It does not interpret coverage or decide outcomes.

### 5. Policy lookup

Using the extracted `policyId`, the engine:

- loads the member policy from the in-memory policy store
- loads the referenced product plan from markdown
- checks whether the treatment date is inside the active coverage window
- checks whether the claim type is covered
- checks waiting periods
- checks product exclusions and member-specific endorsements

Relevant clauses are attached as citations.

### 6. Medical necessity

Using the extracted diagnosis and procedure, the engine queries the medical necessity markdown rules.

This is implemented as lightweight lexical retrieval rather than embeddings/vector search because:

- the knowledge base is small
- the rules are explicit
- lexical matching is simpler to trace
- the challenge does not require semantic retrieval infrastructure

### 7. Benefit calculation

If the prerequisite data exists, the engine calculates:

- submitted amount
- eligible amount
- covered amount
- copay amount
- member responsibility
- remaining limit after claim

This math is fully deterministic and rounded to two decimals.

### 8. Final report construction

The report builder applies a deterministic decision tree:

- `REQUEST_MORE_INFO` if required documents are missing, unreadable, incomplete, mismatched, or key claim data cannot be verified
- `REJECT` if policy, coverage, exclusion, waiting period, necessity, or limit rules fail after documents are sufficient
- `APPROVE` only if everything passes and a payable covered amount remains

The response returned to the frontend contains:

- structured report
- extracted facts
- document review
- citations
- benefit calculation
- full tool and node trace logs

## System Prompt Design

### Role of the prompt

The prompt is not a general “insurance assessor agent” prompt.

It is a constrained extraction prompt whose only job is:

- read already-verified document excerpts
- extract explicitly stated claim facts
- return JSON only
- leave unsupported fields as `null`

The prompt explicitly forbids:

- inferring missing facts
- applying policy logic
- recommending approve or reject

This keeps the model in a small, low-risk lane.

### Why not give the model the whole assessment task

The challenge asks for traceability, policy citations, and deterministic financial math. If the model were allowed to reason over the entire claim:

- coverage logic could drift
- exclusions could be hallucinated
- calculations could become inconsistent
- decisions could stop being reproducible

So the prompt is intentionally narrow and operational, not agentic in the broad sense.

## Tool Design Decisions

### `verifyDocument(document)`

Responsibilities:

- extract text from text-based PDFs
- detect document type from filename plus extracted text
- determine whether the document is complete enough to use
- surface issues such as unreadable or mismatched files

Design rationale:

- the engine should not trust uploaded filenames alone
- the document sufficiency check should happen before policy and benefit logic
- unreadable PDFs must be explicitly surfaced as `UNREADABLE` instead of silently failing

### `lookupPolicy(policyId)`

Responsibilities:

- retrieve the member policy instance from the in-memory store
- retrieve the product terms from markdown
- evaluate coverage period, claim type coverage, waiting period, and exclusions
- return citations that can later support the recommendation

Design rationale:

- prevents hallucinated policy clauses
- keeps product rules reusable across many policies
- makes recommendation text traceable to exact clauses

### `checkMedicalNecessity(diagnosis, procedure)`

Responsibilities:

- query the medical guideline markdown
- match diagnosis and procedure to a supported rule
- return a deterministic boolean result plus matched citation when available

Design rationale:

- medical necessity is a separate concept from coverage
- making it its own tool keeps the report structure aligned with real claims review

### `calculateBenefit(policyId, claimType, amount)`

Responsibilities:

- apply plan limit and prior utilization
- apply member copay tier
- compute covered amount and member responsibility

Design rationale:

- benefit math should be isolated from extraction and policy lookup
- deterministic calculations are easy to test and audit

### `buildReport`

Responsibilities:

- assemble the final structured report
- apply deterministic recommendation ordering
- aggregate supporting citations

Design rationale:

- one place owns the final recommendation logic
- keeps the LangGraph nodes composable and easy to inspect

## Why LangGraph Was Used

LangGraph is used here as an explicit workflow orchestrator rather than a free-form agent framework.

That choice gives:

- a visible fixed sequence of nodes
- easier trace logging
- simpler debugging
- a cleaner boundary between extraction and deterministic decision logic

The graph is intentionally linear because the business flow is linear. This keeps the system easier to review than a more open-ended tool-calling agent loop.

## Why Markdown KB Instead Of a Database or Vector Store

Markdown was chosen because it is: sufficient for a small RAG-like demo

The app simulates RAG by:

- parsing markdown clauses into structured records
- retrieving relevant clauses with lexical scoring
- citing those clauses in the final report

This is intentionally lightweight but still demonstrates the right separation of concerns.

## Error Handling and Fallback Strategy

For extraction:

- custom provider mode uses a raw OpenAI-compatible `chat/completions` request with `response_format: { type: "json_object" }`
- if the custom provider fails and `LLM_PROVIDER_ON_ERROR=FALLBACK_TO_RULE_BASED`, the app falls back to deterministic regex extraction
- if `LLM_PROVIDER_ON_ERROR=THROW`, the request fails loudly for debugging

This choice was made because OpenAI-compatible gateways often vary in how much of the official API surface they support.

## Key Trade-Offs

### Trade-off 1: constrained LLM use vs convenience

Using the model only for extraction is safer and more reproducible, but it means the deterministic rules must be modeled carefully in code.

### Trade-off 2: lexical retrieval vs semantic retrieval

Lexical retrieval is simpler and more transparent, but less flexible than embedding-based search for large or messy knowledge bases.

### Trade-off 3: in-memory policy store vs database

In-memory storage is fine for a local demo and makes behavior deterministic, but it is not suitable for multi-user persistence or production workloads.

### Trade-off 4: text-based PDF only

Skipping OCR keeps the system simpler and aligned with the challenge scope, but it means scanned PDFs are intentionally unsupported and must fail as unreadable.
