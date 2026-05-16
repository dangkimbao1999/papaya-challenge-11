# Business Logic

## Deterministic decision order

1. Verify every submitted PDF.
2. Extract only explicit claim facts from readable documents.
3. Load the member policy instance from the in-memory store.
4. Load product terms from markdown and retrieve relevant clauses as citations.
5. Check coverage period, covered claim type, waiting period, and exclusions.
6. Check medical necessity from the medical-guideline markdown.
7. Calculate benefits with deterministic financial math.
8. Build the final report with a deterministic decision tree.

## Decision tree

### Request more info

Return `REQUEST_MORE_INFO` if any of the following is true:

- A required document is missing
- A required document is unreadable
- A submitted document is incomplete
- A submitted document appears to be the wrong type
- Core claim facts like policy ID or submitted amount cannot be verified

### Reject

Return `REJECT` only after document sufficiency is satisfied, and one of the following is true:

- Policy is not found or not active on treatment date
- Claim type is not covered by the product
- Waiting period is not satisfied
- Product exclusion applies
- Policy endorsement exclusion applies
- Medical necessity is not supported
- Remaining benefit limit is zero

### Approve

Return `APPROVE` only when:

- All required documents are complete and readable
- Policy is active
- Claim type is covered
- Waiting period is satisfied
- No exclusion applies
- Medical necessity is supported
- Covered amount after copay is greater than zero

## Financial math

- `remainingLimit = annualLimit - priorUsage`
- `eligibleAmount = min(submittedAmount, remainingLimit)`
- `copayAmount = eligibleAmount * copayRate`
- `coveredAmount = eligibleAmount - copayAmount`
- `memberResponsibility = submittedAmount - coveredAmount`

All arithmetic is rounded to 2 decimal places.

## Product vs policy separation

- Product markdown defines common terms: covered claim types, limits, copay tier rules, waiting periods, claim submission rules, and generic exclusions.
- Policy JSON defines member-specific facts: coverage window, chosen copay tier, prior benefit usage, and endorsements like a diabetes exclusion.

