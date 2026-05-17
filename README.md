# AI Insurance Claim Assessment Agent Demo

Next.js full-stack demo for deterministic health insurance claim assessment from text-based PDF packets.

## What this demo does

- Parses uploaded or seeded PDF packets with no OCR dependency
- Verifies every submitted document and marks unreadable PDFs as `UNREADABLE`
- Separates product terms from member policy instances
- Uses markdown knowledge bases plus lightweight lexical retrieval to simulate RAG
- Orchestrates the workflow with LangGraph
- Uses deterministic rules for the final outcome and financial math
- Keeps tool and trace logs for each step

## Available health plans

- `premium-health-plan`
- `basic-inpatient-plan`
- `family-plus-plan`
- `executive-elite-plan`

## Stack

- Next.js App Router
- TypeScript
- LangGraph.js
- OpenAI-compatible custom provider configuration for the constrained extraction step
- In-memory seeded policy store

## Run locally

1. Install dependencies: `npm install`
2. Generate sample PDFs: `npm run generate:pdfs`
3. Verify seeded cases: `npm run verify`
4. Start the app: `npm run dev`
5. Open [http://localhost:3000](http://localhost:3000)

If `LLM_PROVIDER_MODE` is left as `RULE_BASED`, the app uses a deterministic regex extraction provider and does not call any external LLM. If you want a hosted model, switch to `CUSTOM_OPENAI_COMPATIBLE` and fill in the provider base URL, API key, and model. By default, custom-provider failures fall back to the deterministic extractor via `LLM_PROVIDER_ON_ERROR=FALLBACK_TO_RULE_BASED`, which keeps seeded demos running even if the gateway rejects structured requests.

## Seeded outcomes

- `case-approve-appendectomy` -> `APPROVE`
- `case-reject-diabetes-endorsement` -> `REJECT`
- `case-request-more-info-missing-invoice` -> `REQUEST_MORE_INFO`
- `case-reject-basic-plan-waiting-period` -> `REJECT`
- `case-approve-family-plus-pneumonia` -> `APPROVE`
- `case-approve-executive-elite-zero-copay` -> `APPROVE`

## Additional upload test packets

The PDF generator also creates three extra upload-only packets in `seed-data/pdfs`:

- `case4-*` -> expected `REJECT` because `POL-4004` is expired on the treatment date
- `case5-*` -> expected `REQUEST_MORE_INFO` because the itemized invoice is incomplete
- `case6-*` -> expected `REJECT` because elective rhinoplasty is excluded and not medically necessary

## Key files

- [app/page.tsx](/C:/Users/dangk/Documents/code-challenge-11/app/page.tsx)
- [app/api/assessments/route.ts](/C:/Users/dangk/Documents/code-challenge-11/app/api/assessments/route.ts)
- [lib/server/assessment/graph.ts](/C:/Users/dangk/Documents/code-challenge-11/lib/server/assessment/graph.ts)
- [lib/server/assessment/tools.ts](/C:/Users/dangk/Documents/code-challenge-11/lib/server/assessment/tools.ts)
- [BUSINESS_LOGIC.md](/C:/Users/dangk/Documents/code-challenge-11/BUSINESS_LOGIC.md)
- [SYSTEM_PROMPT_AND_TOOL_DESIGN.md](/C:/Users/dangk/Documents/code-challenge-11/SYSTEM_PROMPT_AND_TOOL_DESIGN.md)

## Debate
- In my opinion, LLM is the best for unstructured and semi-structure datatype, so I think with my perceive on this challenge (since there's so many unclear things), the only section that is actually useful when applying LLM/agentic is to extract the fact from the document into structured data. Other parts of the challenge is already (or should be) a structured/deterministic data already
- But since this challenge is to see Agent architecture, tool orchestration, domain reasoning skill, I made another version `master-v2` here to demonstrate it 
- I am assuming foundation model is not having enough knowledge to decide on medical decision, so I made RAG-like and a knowledge base for such info.  
- I am assuming PDF are text-based one and semi-structured, which means label and context have enough and straightforward information to extract. If the document is totally arbitrary and take several thinking step to extract the information then not supported yet 
- Some cases are unclear, like mismatch information between documentations within a submission, then what is the report's result here ?
- I am not so sure about the policy terms and format here, so I am treating it as structured data 