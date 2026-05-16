# Executive Elite Plan

## Eligibility and Coverage

- [EEP-ELIG-001] COVERED_CLAIM_TYPE | claimType=INPATIENT_SURGERY | Executive Elite Plan covers medically necessary inpatient surgery performed during an active coverage period.
- [EEP-ELIG-002] COVERED_CLAIM_TYPE | claimType=INPATIENT_MEDICAL | Executive Elite Plan covers medically necessary inpatient medical treatment performed during an active coverage period.
- [EEP-ELIG-003] ACTIVE_COVERAGE_RULE | Coverage applies only when the treatment date falls between the policy effective date and policy end date.

## Benefit Limits

- [EEP-BEN-001] BENEFIT_LIMIT | claimType=INPATIENT_SURGERY | currency=USD | limit=50000 | The annual limit for inpatient surgery is USD 50,000 per member.
- [EEP-BEN-002] BENEFIT_LIMIT | claimType=INPATIENT_MEDICAL | currency=USD | limit=25000 | The annual limit for inpatient medical treatment is USD 25,000 per member.

## Copay

- [EEP-COPAY-001] COPAY_TIER | tier=GOLD | rate=0.00 | Gold tier members pay no copay on covered inpatient benefits.
- [EEP-COPAY-002] COPAY_TIER | tier=SILVER | rate=0.10 | Silver tier members pay 10% copay on covered inpatient benefits.

## Waiting Periods

- [EEP-WAIT-001] WAITING_PERIOD | claimType=INPATIENT_SURGERY | days=15 | Inpatient surgery benefits are available after a 15-day waiting period from policy effective date.
- [EEP-WAIT-002] WAITING_PERIOD | claimType=INPATIENT_MEDICAL | days=0 | Inpatient medical benefits are available immediately from policy effective date.

## General Exclusions

- [EEP-EXCL-001] GENERAL_EXCLUSION | keyword=cosmetic surgery | Cosmetic or elective appearance-enhancement procedures are excluded.
- [EEP-EXCL-002] GENERAL_EXCLUSION | keyword=wellness retreat | Wellness retreat or non-medical residential stay is excluded.

## Claim Submission Requirements

- [EEP-DOC-001] REQUIRED_DOCUMENTS | claimType=INPATIENT_SURGERY | documents=CLAIM_FORM,DISCHARGE_SUMMARY,ITEMIZED_INVOICE | Inpatient surgery claims require a signed claim form, discharge summary, and itemized invoice.
- [EEP-DOC-002] REQUIRED_DOCUMENTS | claimType=INPATIENT_MEDICAL | documents=CLAIM_FORM,DISCHARGE_SUMMARY,ITEMIZED_INVOICE | Inpatient medical claims require a signed claim form, discharge summary, and itemized invoice.
- [EEP-DOC-003] MORE_INFO_RULE | If any required document is missing, unreadable, incomplete, or inconsistent with the expected document type, the assessor must request more information before benefit approval.
- [EEP-DOC-004] MORE_INFO_RULE | If diagnosis, dates of service, or billed amount cannot be verified from the submitted packet, the assessor must request more information.

