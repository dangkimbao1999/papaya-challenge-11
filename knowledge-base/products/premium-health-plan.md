# Premium Health Plan

## Eligibility and Coverage

- [PHP-ELIG-001] COVERED_CLAIM_TYPE | claimType=INPATIENT_SURGERY | Premium Health Plan covers medically necessary inpatient surgery performed during an active coverage period.
- [PHP-ELIG-002] COVERED_CLAIM_TYPE | claimType=INPATIENT_MEDICAL | Premium Health Plan covers medically necessary inpatient medical treatment performed during an active coverage period.
- [PHP-ELIG-003] ACTIVE_COVERAGE_RULE | Coverage applies only when the treatment date falls between the policy effective date and policy end date.

## Benefit Limits

- [PHP-BEN-001] BENEFIT_LIMIT | claimType=INPATIENT_SURGERY | currency=USD | limit=20000 | The annual limit for inpatient surgery is USD 20,000 per member.
- [PHP-BEN-002] BENEFIT_LIMIT | claimType=INPATIENT_MEDICAL | currency=USD | limit=10000 | The annual limit for inpatient medical treatment is USD 10,000 per member.

## Copay

- [PHP-COPAY-001] COPAY_TIER | tier=GOLD | rate=0.10 | Gold tier members pay 10% copay on covered inpatient benefits.
- [PHP-COPAY-002] COPAY_TIER | tier=SILVER | rate=0.20 | Silver tier members pay 20% copay on covered inpatient benefits.

## Waiting Periods

- [PHP-WAIT-001] WAITING_PERIOD | claimType=INPATIENT_SURGERY | days=30 | Inpatient surgery benefits are available after a 30-day waiting period from policy effective date.
- [PHP-WAIT-002] WAITING_PERIOD | claimType=INPATIENT_MEDICAL | days=30 | Inpatient medical benefits are available after a 30-day waiting period from policy effective date.

## General Exclusions

- [PHP-EXCL-001] GENERAL_EXCLUSION | keyword=cosmetic surgery | Cosmetic or elective appearance-enhancement procedures are excluded.

## Claim Submission Requirements

- [PHP-DOC-001] REQUIRED_DOCUMENTS | claimType=INPATIENT_SURGERY | documents=CLAIM_FORM,DISCHARGE_SUMMARY,ITEMIZED_INVOICE | Inpatient surgery claims require a signed claim form, discharge summary, and itemized invoice.
- [PHP-DOC-002] REQUIRED_DOCUMENTS | claimType=INPATIENT_MEDICAL | documents=CLAIM_FORM,DISCHARGE_SUMMARY,ITEMIZED_INVOICE | Inpatient medical claims require a signed claim form, discharge summary, and itemized invoice.
- [PHP-DOC-003] MORE_INFO_RULE | If any required document is missing, unreadable, incomplete, or inconsistent with the expected document type, the assessor must request more information before benefit approval.
- [PHP-DOC-004] MORE_INFO_RULE | If diagnosis, dates of service, or billed amount cannot be verified from the submitted packet, the assessor must request more information.

