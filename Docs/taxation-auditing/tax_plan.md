# Helm — Tax Notice Response Workflow

End-to-end operational workflow for the Tax Notice Response module: from the moment a CA receives a government notice until the final reply is submitted and the case is closed.

## 1. Complete notice lifecycle

### 1. Notice received
CA uploads a notice PDF, scanned document or email attachment.

Output: Original notice registered against the client.

### 2. Notice understanding
AI extracts department, notice number, section, assessment year, DIN, dates, deadline, allegations and questions.

Output: Notice summary and extracted fields.
Human verification.

### 3. Notice classification
Identify notice category, legal provision, response type, urgency and information requested.

Output: Classified notice and action checklist.

### 4. Question decomposition
Convert the notice into individual questions or allegations.

Output: Issue 1, Issue 2, Issue 3, etc.

### 5. Document requirement identification
AI determines which documents are required to answer each question.

Output: Issue-wise document checklist.

### 6. Client document retrieval
Search existing client documents, tax records and previous submissions.

Output: Available evidence and missing documents.

### 7. Missing document collection
Prepare a client document request. Staff sends it through email or WhatsApp. Uploaded documents are added to the case.
Human input when required.

### 8. Evidence investigation
Read documents, extract figures, match transactions, compare records and identify discrepancies.

Output: Evidence-backed findings.

### 9. Financial reconciliation
Compare ITR, AIS, Form 26AS, bank statements, ledgers, invoices and relevant tax records.

Output: Reconciliation working papers.

### 10. Legal research
Identify applicable law, rules, circulars and relevant judgments. Verify source, effective date and applicability.

Output: Issue-wise legal research note.

### 11. Response strategy preparation
For each question, determine the factual position, available evidence, missing evidence, applicable law and proposed response approach.
CA decision.

### 12. AI response drafting
Generate a complete point-by-point reply with supporting evidence and legal references.

Output: Editable response draft.

### 13. Annexure preparation
Arrange supporting documents, reconciliation statements, indexes and page references.

Output: Complete reply package.

### 14. Response validation
Check unanswered questions, unsupported statements, inconsistent figures, missing annexures and unverified legal references.

Output: Validation report.

### 15. CA review and approval
CA edits, requests changes or approves the final draft.
Mandatory approval.

### 16. Final document generation
Generate final DOCX/PDF and annexure package. Preserve the approved version.

### 17. Government portal submission
Authorised person submits the response through the appropriate portal.

Output: Submission reference and acknowledgement.

### 18. Post-submission monitoring
Monitor subsequent notices, additional queries, orders, hearings and deadlines.

### 19. Case closure
Record final outcome, submitted documents, acknowledgements and case history.

## 2. Documents required at each stage

| Workflow stage | Required documents |
|---|---|
| Notice understanding | Original notice, attachments |
| Client verification | PAN, GSTIN, taxpayer profile |
| Income analysis | ITR, computation, Form 16 |
| Income reconciliation | AIS, TIS, Form 26AS |
| Bank investigation | Bank statements, cash book |
| Business investigation | Ledger, trial balance, P&L, balance sheet |
| Expense verification | Invoices, payment proofs, vendor details |
| GST investigation | GSTR-1, GSTR-3B, GSTR-2B, purchase register |
| Legal research | Applicable Acts, rules, circulars, judgments |
| Drafting | Notice, investigation findings, verified evidence, legal note |
| Submission | Approved reply, annexures, authorisation where required |

## 3. Example: One complete notice handled by Helm

Example case: ABC Technologies

Investigation

INCOME TAX · SECTION 142(1) · AY 2025–26

### Notice received
Department requests an explanation of business expenses, bank transactions and supporting invoices.

### AI extracts three questions
1. Explain business expenditure of ₹18,50,000.
2. Provide supporting invoices.
3. Reconcile selected bank transactions.

### Document investigation

| Document | Status |
|---|---|
| ITR | Found |
| Expense ledger | Found |
| Bank statements | Found |
| Vendor invoices | Partial |
| Vendor confirmations | Missing |

### AI investigation result
- ₹14 lakh supported by available invoices.
- ₹2 lakh needs further reconciliation.
- ₹2.5 lakh requires supporting evidence.

### Next action
Request missing invoices and payment explanations from the client. Re-run investigation after receiving them.

### Draft preparation
AI prepares a separate answer for each of the three questions, links annexures and flags unresolved issues.

### CA approval
CA reviews facts, evidence and legal references, edits and approves.

### Submission
Authorised person files the final response and uploads the acknowledgement into Helm.

## 4. Workflow branches you must support

Not every notice follows the same straight-line process.

| Situation | Workflow behaviour |
|---|---|
| All documents available | Continue investigation |
| Documents missing | Pause and request documents |
| Financial mismatch found | Create reconciliation task |
| Legal reference uncertain | Pause for CA verification |
| Notice deadline urgent | Escalate priority |
| AI finds contradictory evidence | Flag for human investigation |
| Draft rejected | Return to drafting |
| CA requests changes | Generate revised version |
| New notice received for same case | Link to existing case and assess relationship |
| Additional query after submission | Reopen case with new response cycle |
| No response required | CA records reason and closes or monitors |

## 5. Reusable workflow templates

Initially, create these notice-specific playbooks:

1. Income Tax — Section 142(1) information request.
2. Income Tax — Section 143(1)(a) proposed adjustment.
3. Income Tax — Section 143(2) scrutiny.
4. Income Tax — Section 148A reassessment-related proceedings.
5. Income Tax — Section 156 demand-related handling.
6. GST — ASMT-10 scrutiny.
7. GST — DRC-01 show-cause notice.
8. GST — ITC mismatch response.

Each playbook follows the same lifecycle but has different document requirements, investigation rules, legal research and response structures.

## 6. Definition of done

Your workflow is complete when a CA can:

- Upload any supported notice.
- Understand what the department is asking.
- See every question separately.
- See exactly which documents are needed.
- Retrieve existing client records.
- Request missing documents.
- Investigate each issue.
- See financial discrepancies and supporting evidence.
- Review applicable legal provisions.
- Generate a complete reply.
- Review and approve it.
- Prepare annexures.
- Record final submission and acknowledgement.
- Track subsequent proceedings.

## Design rule

**Every notice issue must be traceable from the original question to its required documents, investigation findings, legal analysis, reply paragraph and final annexure.**

That traceability is the actual value of Helm's notice-response workflow.
