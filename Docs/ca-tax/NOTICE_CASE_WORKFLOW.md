# CA Case Workflow States (implementation reference)

## Case states
notice_received, extraction_in_progress, verification_required, case_assigned, notice_under_analysis, requirements_prepared, awaiting_client_information, evidence_collection_in_progress, evidence_validation, reconciliation_in_progress, professional_position_pending, draft_in_progress, ready_for_review, under_professional_review, changes_requested, awaiting_final_approval, approved, ready_for_submission, submission_pending, submitted, acknowledgement_recorded, awaiting_authority_response, further_action_required, outcome_received, closure_review, closed, on_hold, escalated, withdrawn_cancelled.

## Critical gates
- Intake -> Active: client + notice verified.
- Analysis -> Collection: requirements confirmed.
- Collection -> Reconciliation: sufficient evidence or documented exception.
- Reconciliation -> Draft: facts/calculations reviewed.
- Draft -> Review: required sections complete.
- Review -> Approval: blocking comments resolved.
- Approval -> Submission: exact approved version frozen.
- Submission -> Submitted: submission evidence recorded.
- Monitoring -> Closure: outcome + closure requirements verified.

## Mandatory controls
- AI extraction/draft/proposal = provisional until human verification.
- Approval invalid if response or approved attachment changes after approval.
- Submission blocked without approval + frozen package.
- "Submitted" status only with confirmation/ack evidence.
- Every state change is audited with actor/time/reason/version refs.
