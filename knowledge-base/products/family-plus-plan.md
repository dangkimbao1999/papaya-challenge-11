# Family Plus Plan

## Eligibility and Coverage

- [FPP-ELIG-001] COVERED_CLAIM_TYPE | claimType=INPATIENT_SURGERY | Family Plus Plan covers medically necessary inpatient surgery performed during an active coverage period.
- [FPP-ELIG-002] COVERED_CLAIM_TYPE | claimType=INPATIENT_MEDICAL | Family Plus Plan covers medically necessary inpatient medical treatment performed during an active coverage period.
- [FPP-ELIG-003] ACTIVE_COVERAGE_RULE | Coverage applies only when the treatment date falls between the policy effective date and policy end date.

## Benefit Limits

- [FPP-BEN-001] BENEFIT_LIMIT | claimType=INPATIENT_SURGERY | currency=USD | limit=30000 | The annual limit for inpatient surgery is USD 30,000 per member.
- [FPP-BEN-002] BENEFIT_LIMIT | claimType=INPATIENT_MEDICAL | currency=USD | limit=15000 | The annual limit for inpatient medical treatment is USD 15,000 per member.

## Copay

- [FPP-COPAY-001] COPAY_TIER | tier=GOLD | rate=0.05 | Gold tier members pay 5% copay on covered inpatient benefits.
- [FPP-COPAY-002] COPAY_TIER | tier=SILVER | rate=0.15 | Silver tier members pay 15% copay on covered inpatient benefits.

## Waiting Periods

- [FPP-WAIT-001] WAITING_PERIOD | claimType=INPATIENT_SURGERY | days=30 | Inpatient surgery benefits are available after a 30-day waiting period from policy effective date.
- [FPP-WAIT-002] WAITING_PERIOD | claimType=INPATIENT_MEDICAL | days=15 | Inpatient medical benefits are available after a 15-day waiting period from policy effective date.

## General Exclusions

- [FPP-EXCL-001] GENERAL_EXCLUSION | keyword=cosmetic surgery | Cosmetic or elective appearance-enhancement procedures are excluded.
- [FPP-EXCL-002] GENERAL_EXCLUSION | keyword=experimental treatment | Experimental treatment without accepted clinical evidence is excluded.

## Claim Submission Requirements

- [FPP-DOC-001] REQUIRED_DOCUMENTS | claimType=INPATIENT_SURGERY | documents=CLAIM_FORM,DISCHARGE_SUMMARY,ITEMIZED_INVOICE | Inpatient surgery claims require a signed claim form, discharge summary, and itemized invoice.
- [FPP-DOC-002] REQUIRED_DOCUMENTS | claimType=INPATIENT_MEDICAL | documents=CLAIM_FORM,DISCHARGE_SUMMARY,ITEMIZED_INVOICE | Inpatient medical claims require a signed claim form, discharge summary, and itemized invoice.
- [FPP-DOC-003] MORE_INFO_RULE | If any required document is missing, unreadable, incomplete, or inconsistent with the expected document type, the assessor must request more information before benefit approval.
- [FPP-DOC-004] MORE_INFO_RULE | If diagnosis, dates of service, or billed amount cannot be verified from the submitted packet, the assessor must request more information.

