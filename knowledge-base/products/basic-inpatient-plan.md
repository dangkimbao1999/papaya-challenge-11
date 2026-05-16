# Basic Inpatient Plan

## Eligibility and Coverage

- [BIP-ELIG-001] COVERED_CLAIM_TYPE | claimType=INPATIENT_SURGERY | Basic Inpatient Plan covers medically necessary inpatient surgery performed during an active coverage period.
- [BIP-ELIG-002] COVERED_CLAIM_TYPE | claimType=INPATIENT_MEDICAL | Basic Inpatient Plan covers medically necessary inpatient medical treatment performed during an active coverage period.
- [BIP-ELIG-003] ACTIVE_COVERAGE_RULE | Coverage applies only when the treatment date falls between the policy effective date and policy end date.

## Benefit Limits

- [BIP-BEN-001] BENEFIT_LIMIT | claimType=INPATIENT_SURGERY | currency=USD | limit=12000 | The annual limit for inpatient surgery is USD 12,000 per member.
- [BIP-BEN-002] BENEFIT_LIMIT | claimType=INPATIENT_MEDICAL | currency=USD | limit=6000 | The annual limit for inpatient medical treatment is USD 6,000 per member.

## Copay

- [BIP-COPAY-001] COPAY_TIER | tier=GOLD | rate=0.15 | Gold tier members pay 15% copay on covered inpatient benefits.
- [BIP-COPAY-002] COPAY_TIER | tier=SILVER | rate=0.25 | Silver tier members pay 25% copay on covered inpatient benefits.

## Waiting Periods

- [BIP-WAIT-001] WAITING_PERIOD | claimType=INPATIENT_SURGERY | days=60 | Inpatient surgery benefits are available after a 60-day waiting period from policy effective date.
- [BIP-WAIT-002] WAITING_PERIOD | claimType=INPATIENT_MEDICAL | days=30 | Inpatient medical benefits are available after a 30-day waiting period from policy effective date.

## General Exclusions

- [BIP-EXCL-001] GENERAL_EXCLUSION | keyword=cosmetic surgery | Cosmetic or elective appearance-enhancement procedures are excluded.
- [BIP-EXCL-002] GENERAL_EXCLUSION | keyword=fertility treatment | Fertility treatment and assisted reproduction procedures are excluded.

## Claim Submission Requirements

- [BIP-DOC-001] REQUIRED_DOCUMENTS | claimType=INPATIENT_SURGERY | documents=CLAIM_FORM,DISCHARGE_SUMMARY,ITEMIZED_INVOICE | Inpatient surgery claims require a signed claim form, discharge summary, and itemized invoice.
- [BIP-DOC-002] REQUIRED_DOCUMENTS | claimType=INPATIENT_MEDICAL | documents=CLAIM_FORM,DISCHARGE_SUMMARY,ITEMIZED_INVOICE | Inpatient medical claims require a signed claim form, discharge summary, and itemized invoice.
- [BIP-DOC-003] MORE_INFO_RULE | If any required document is missing, unreadable, incomplete, or inconsistent with the expected document type, the assessor must request more information before benefit approval.
- [BIP-DOC-004] MORE_INFO_RULE | If diagnosis, dates of service, or billed amount cannot be verified from the submitted packet, the assessor must request more information.

