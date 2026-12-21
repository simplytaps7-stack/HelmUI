# HELM — AI TAX NOTICE RESPONSE & DRAFTING WORKSPACE

**Product:** Helm Tax Consultant  
**Module:** Notice Intelligence, Investigation & Response  
**Primary users:** CA firms, tax consultants, tax practitioners and their authorised staff  
**Market:** India  
**Product approach:** AI-assisted, evidence-driven, approval-controlled execution

---

## 1. Product objective

Build a workspace where a CA firm can manage every government tax notice received for its clients.

The system must:

1. Receive and register notices.
2. Extract information from the notice.
3. Identify the legal provision and the issue raised.
4. Identify the response deadline.
5. Retrieve relevant client documents.
6. Compare the department's allegations with actual records.
7. Identify missing documents and discrepancies.
8. Research relevant legislation, rules, circulars and case law.
9. Prepare a point-by-point response.
10. Generate supporting annexures and working papers.
11. Obtain CA approval.
12. Prepare the final submission package.
13. Track submission acknowledgement and subsequent communications.
14. Maintain a complete case history.

**Core principle:** Every factual statement in a draft must be supported by client evidence or explicitly marked as unverified. Every legal proposition must have a verifiable legal source.

The AI prepares the work. The tax professional remains responsible for the final legal and factual decision.

---

## 2. Overall application structure

Add a dedicated section called **Notice & Response** to the existing Helm Tax Consultant workspace.

### Main navigation

- Overview
- Clients
- Documents
- Tax Computation
- Advance Tax
- Tax Verification
- Notice & Response
- Review & Approval
- Reports & Export
- Settings

The Notice & Response module must integrate with Clients, Documents, Tax Verification and Review & Approval instead of creating duplicate client records or document storage.

### Notice & Response navigation

Inside the module:

1. Notice Dashboard
2. All Notices
3. New Notice
4. Notice Investigation
5. Evidence & Documents
6. Draft Responses
7. Pending Approvals
8. Submitted Responses
9. Deadlines & Follow-ups
10. Closed Cases

---

## 3. Overall dashboard design

### A. Notice dashboard

The dashboard should answer five questions immediately:

- How many notices have arrived?
- Which notices require urgent attention?
- Which cases are waiting for documents?
- Which replies are being prepared?
- Which replies are waiting for approval or submission?

### Dashboard layout

**Top header**

Notice & Response  
Manage tax notices, investigations, replies and submissions.

Buttons:
- + New Notice
- Import Notices
- Generate Case Report

**KPI cards**

| Card | Information |
|---|---|
| Total Notices | All registered notices |
| Action Required | Notices requiring attention |
| Urgent | Approaching deadlines |
| Drafting | Replies under preparation |
| Pending Approval | Waiting for CA review |
| Submitted | Successfully submitted replies |

**Main workspace**

Left section:
- Notice deadline calendar
- Urgent notices
- Upcoming deadlines

Right section:
- AI processing activity
- Recently updated cases
- Pending approvals

**Notice register**

Columns:

| Field | Description |
|---|---|
| Notice ID | Internal reference |
| Client | Taxpayer name |
| Department | Income Tax / GST |
| Notice type | Classification |
| Section | Applicable provision |
| Assessment year / FY | Relevant tax period |
| Received date | Notice date/receipt date |
| Response deadline | Verified deadline |
| Priority | Normal / High / Critical |
| Case status | Current workflow stage |
| Assigned to | Staff member |

Filters:
- Department
- Notice type
- Assessment year
- Deadline
- Assigned employee
- Status
- Client

Every notice must have an internal case reference, even when multiple notices relate to the same assessment.

---

## 4. New notice registration

### A. New notice screen

The user should be able to:

- Upload a PDF.
- Upload a scanned notice.
- Upload an image.
- Import an email attachment.
- Register a notice manually.
- Upload multiple notices together.

### Initial information

Automatically extract:

- Client name
- PAN / GSTIN
- Department
- Notice number
- DIN, where applicable
- Issuing authority
- Relevant section
- Notice issue date
- Date of service/receipt, if available
- Assessment year / financial year
- Response deadline
- Subject
- Issues raised
- Requested documents
- Submission instructions

The user must verify critical extracted fields before the case is activated.

### Notice authenticity verification

Include:
- DIN extraction.
- Official portal authentication checklist.
- Issuing authority verification.
- Duplicate notice detection.
- Notice-document integrity check.

Do not assume an uploaded PDF is authentic merely because it looks official.

### After registration

The AI creates a notice case and generates an initial summary.

Example:

**Client:** ABC Technologies Pvt. Ltd.  
**Department:** Income Tax  
**Notice:** Information request  
**Provision:** Section 142(1), subject to verification against the applicable law.  
**Assessment year:** AY 2025-26  
**Issue:** Requested information regarding professional expenses, bank transactions and income reconciliation.  
**Response deadline:** Extracted date, awaiting confirmation.  
**AI assessment:** Additional documents required.

---

## 5. Notice investigation workspace

This is the most important screen in the entire product.

When a user opens a notice, show a dedicated investigation workspace.

### Layout

**Top information bar**

- Client name
- Notice reference
- Department
- Section
- AY / FY
- Deadline countdown
- Assigned CA
- Current status

Actions:
- Download original notice
- Assign case
- Add internal note
- Request documents
- Start investigation

**Main tabs**

1. Overview
2. Notice Analysis
3. Issues & Questions
4. Documents & Evidence
5. Financial Reconciliation
6. Legal Research
7. Response Draft
8. Review & Approval
9. Submission History
10. Activity Timeline

### A. Overview tab

Display:

**Notice summary** — A short AI-generated explanation of what the authority is asking.

**Issues raised** — For example:
- Difference in reported income.
- Unexplained bank deposits.
- Expense verification.
- TDS credit mismatch.

**Required actions**
- Obtain bank statements.
- Retrieve filed ITR.
- Compare AIS and Form 26AS.
- Obtain ledger and supporting invoices.
- Prepare point-wise explanation.

**Risk indicators**
- Evidence missing.
- Deadline approaching.
- Amount mismatch.
- Legal reference needs verification.
- Human decision required.

Do not create a numerical legal-risk score without a defensible methodology.

### B. Notice Analysis tab

Show the original notice alongside extracted information.

Left panel:
- Original PDF viewer.
- Page navigation.
- Highlighted text.
- Download option.

Right panel:
- Notice summary.
- Relevant paragraphs.
- Questions raised.
- Requested information.
- Extracted dates.
- Section and authority.
- AI interpretation.

Every extracted question should have a reference to its original page and paragraph.

### C. Issues & Questions tab

Convert the notice into individual issues.

Example:

| Issue | Department's question | Required action |
|---|---|---|
| Issue 01 | Explain bank deposits | Reconcile bank statement |
| Issue 02 | Explain expenses | Collect invoices |
| Issue 03 | Income mismatch | Compare ITR and AIS |

Each issue should have:

- Department's exact allegation/request.
- Relevant amount.
- Tax period.
- Documents required.
- Available evidence.
- Missing evidence.
- Investigation result.
- Draft response status.
- Reviewer decision.

A notice containing ten questions must produce ten separately traceable investigations.

---

## 6. Document and evidence management

The module should reuse Helm's existing document management and extraction functionality.

Do not build a second independent document repository.

### A. Documents required from clients

**Identity and tax profile**
- PAN.
- Aadhaar, where legally necessary.
- GST registration certificate.
- Client profile.
- Authorisation and representation documents.

**Income Tax records**
- Original ITR.
- Revised ITR, if any.
- ITR acknowledgement.
- Computation of income.
- Form 16.
- Form 16A.
- AIS.
- TIS.
- Form 26AS.
- Tax payment challans.
- Previous assessment orders.
- Previous notices and replies.

**Banking records**
- Bank statements.
- Fixed deposit statements.
- Interest certificates.
- Loan statements.
- Transaction explanations.
- Relevant investment records.

**Business records**
- Trial balance.
- General ledger.
- Profit and loss account.
- Balance sheet.
- Cash book.
- Sales register.
- Purchase register.
- Expense ledger.
- Invoices.
- Debit notes and credit notes.
- Vendor/customer confirmations.
- Bank reconciliation statement.

**Investment and capital gains**
- Broker statements.
- Capital gains statements.
- Mutual fund statements.
- Share purchase and sale records.
- Property purchase/sale deeds.
- Investment proofs.

**GST records**
- GSTR-1.
- GSTR-3B.
- GSTR-2B.
- GSTR-9 and 9C, where applicable.
- Purchase register.
- Sales register.
- E-way bills.
- Tax invoices.
- Credit notes.
- ITC reconciliation.

**Previous proceedings**
- Previous notices.
- Earlier responses.
- Assessment orders.
- Appeal orders.
- Rectification applications.
- Demand notices.
- Submission acknowledgements.

### B. Evidence document library

Organise evidence in this hierarchy:

Client → Financial Year / Assessment Year → Notice Case → Issue → Evidence.

Example:

ABC Technologies  
→ AY 2025-26  
→ Notice N-001  
→ Issue 01: Unexplained bank deposits  
→ Bank statement April–March  
→ Sales ledger  
→ Customer invoices  
→ Reconciliation working paper

### C. Document intelligence

For each document, store:

- Document ID.
- Client ID.
- Financial year.
- Document type.
- Original filename.
- Upload date.
- Extraction status.
- Extracted fields.
- Page references.
- Source file reference.
- Verification status.
- Related notice.
- Related issue.

Document status:
- Uploaded
- Processing
- Extracted
- Needs correction
- Verified
- Rejected
- Superseded

Extracted values must retain links to their original document and page.

---

## 7. AI evidence investigation engine

The AI should not immediately draft a reply after reading the notice.

It should first perform an investigation.

### Investigation workflow

Step 1: Read the notice.  
Step 2: Extract each issue.  
Step 3: Identify the documents needed to investigate each issue.  
Step 4: Search the client's existing document library.  
Step 5: Extract relevant figures and facts.  
Step 6: Compare the figures across records.  
Step 7: Identify inconsistencies.  
Step 8: Create reconciliation working papers.  
Step 9: Identify missing evidence.  
Step 10: Ask the client or CA for missing information.  
Step 11: Prepare an investigation summary.

### Evidence matching table

| Notice issue | Evidence | Result |
|---|---|---|
| Bank deposits | Bank statement | Available |
| Sales explanation | Sales ledger | Available |
| Sales invoices | Invoices | Partial |
| Customer confirmation | Confirmation letter | Missing |

The AI must distinguish:

- Verified facts.
- Extracted but unverified facts.
- Client-provided explanations.
- AI inferences.
- Missing evidence.
- Conflicting evidence.

Never convert an inference into a verified fact.

---

## 8. Legal research workspace

Create a dedicated legal research panel.

The AI should identify and retrieve:

- Applicable Act.
- Relevant section.
- Rules.
- Notifications.
- Circulars.
- Official guidance.
- Relevant judicial decisions.
- Effective date.
- Applicable tax period.

### Legal research process

1. Identify the law applicable to the notice.
2. Determine whether the notice refers to the Income-tax Act, 1961 or the Income-tax Act, 2025, as applicable.
3. Verify the section and its effective date.
4. Retrieve the primary legal source.
5. Search for relevant judicial decisions.
6. Check whether a decision is binding or persuasive in the relevant jurisdiction.
7. Link the legal material to the issue.
8. Present findings for CA review.

### Research result layout

| Field | Display |
|---|---|
| Legal provision | Section and Act |
| Official source | Source link |
| Effective date | Applicable period |
| Relevant rule | Rule reference |
| Case law | Court and citation |
| Applicability | Why it may apply |
| Verification | Verified / Needs review |

Do not allow AI to invent case citations or rely on an outdated section number without warning.

---

## 9. Response drafting workspace

This is the main output screen.

The CA should be able to generate a complete reply using the investigation results.

### Screen layout

**Left panel: Notice and questions**
- Original notice.
- Department's questions.
- Issue list.
- Relevant page references.

**Middle panel: AI-generated response**
- Introduction.
- Facts of the case.
- Issue-wise reply.
- Legal submissions.
- Supporting evidence references.
- Conclusion.
- Prayer/request, where appropriate.

**Right panel: Evidence and legal references**
- Documents used.
- Relevant pages.
- Financial reconciliations.
- Legal sources.
- Missing evidence.
- Verification warnings.

### Draft structure

**1. Heading** — To the appropriate tax authority.  
**2. Subject** — Response to notice reference and applicable provision.  
**3. Taxpayer details** — Name, PAN/GSTIN, AY/FY and notice reference.  
**4. Preliminary submission** — Brief background and response context.  
**5. Point-wise response** — Answer each question raised by the authority.  
**6. Financial reconciliation** — Explain amounts with supporting schedules.  
**7. Legal submissions** — Applicable legal provisions and relevant authorities.  
**8. Supporting documents** — Annexure references.  
**9. Conclusion** — Request that the explanation and supporting material be considered.  
**10. Authorisation and verification** — Details to be completed and approved by the authorised person.

### Drafting controls

The CA should be able to:

- Edit text.
- Regenerate a selected paragraph.
- Add an explanation.
- Insert an evidence reference.
- Insert a legal reference.
- Accept or reject AI suggestions.
- Compare draft versions.
- View source documents alongside the draft.
- Export DOCX and PDF.
- Generate an annexure index.

### Mandatory draft validation

Before allowing approval:

- Are all notice questions answered?
- Are all figures reconciled?
- Are supporting documents available?
- Are legal references verified?
- Are dates correct?
- Are there unsupported factual statements?
- Are any contradictions present?
- Is any requested information missing?

The system must block a final-ready status when material unresolved issues remain, unless an authorised reviewer explicitly records a reason for proceeding.

---

## 10. Review and approval workspace

Use the existing Helm human-in-the-loop approval architecture.

Approval is not just a button. It is a controlled decision with evidence.

### Review screen

Show:

- Notice summary.
- Investigation report.
- Draft reply.
- Evidence annexures.
- Legal research.
- Missing information.
- AI validation results.
- Draft version history.

Reviewer actions:

1. Approve draft.
2. Request changes.
3. Reject draft.
4. Request additional documents.
5. Approve with recorded exceptions.

Only an authorised reviewer can approve the final version.

A draft change after approval must invalidate the earlier approval and require a new review.

---

## 11. Submission and follow-up workspace

Do not assume that generating a reply means it has been submitted.

The submission module should maintain separate statuses:

- Draft prepared.
- Approved.
- Submission package ready.
- Submitted.
- Acknowledgement received.
- Further clarification requested.
- Order received.
- Closed.

### Submission process

1. Generate the final response.
2. Generate annexure index.
3. Validate file formats and sizes against the relevant portal instructions.
4. Generate the submission checklist.
5. An authorised person submits through the official portal.
6. Upload the filed response and acknowledgement into Helm.
7. Record transaction ID/reference number.
8. Record submission date.
9. Monitor for subsequent communication.
10. Reopen the case if another notice or query arrives.

Portal automation should be a later, separately authorised capability. Initially, use a guided manual submission workflow.

---

## 12. Complete workflow architecture

The same execution engine should support manual, AI-created and reusable workflows.

### Workflow A: New notice intake

Trigger: User uploads a notice.

Steps:
1. Receive file.
2. Validate file.
3. Extract text.
4. Identify client.
5. Classify department.
6. Extract legal section.
7. Extract deadline.
8. Detect duplicate.
9. Create case.
10. Generate summary.
11. Ask user to confirm critical information.

Output: Registered notice case.

### Workflow B: Investigation

Trigger: User selects Start Investigation.

Steps:
1. Read notice.
2. Extract questions.
3. Create issue records.
4. Identify required documents.
5. Search client library.
6. Extract relevant records.
7. Reconcile amounts.
8. Identify gaps.
9. Prepare investigation report.
10. Pause for human input if material information is missing.

Output: Evidence-backed investigation report.

### Workflow C: Missing document collection

Trigger: Investigation finds missing evidence.

Steps:
1. Identify missing document.
2. Explain why it is needed.
3. Generate client request checklist.
4. Prepare WhatsApp/email message.
5. Staff sends request.
6. Client uploads documents.
7. Process documents.
8. Re-run affected investigation.

Output: Updated evidence register.

### Workflow D: Legal research

Trigger: Investigation reaches legal analysis stage.

Steps:
1. Identify applicable legislation.
2. Check relevant period.
3. Retrieve official source.
4. Find related rules/circulars.
5. Search relevant judgments.
6. Verify citations.
7. Map legal provisions to issues.
8. Prepare research note.
9. Send for professional review.

Output: Legal research memorandum.

### Workflow E: Response generation

Trigger: Investigation is sufficiently complete.

Steps:
1. Retrieve notice.
2. Retrieve issue records.
3. Retrieve verified evidence.
4. Retrieve approved legal research.
5. Generate point-wise reply.
6. Generate annexure references.
7. Validate completeness.
8. Save draft version.
9. Send for review.

Output: Draft response package.

### Workflow F: Review and approval

Trigger: Draft is submitted for review.

Steps:
1. Load draft.
2. Check missing answers.
3. Check evidence links.
4. Check legal references.
5. Review calculations.
6. CA edits or approves.
7. Record approval.
8. Freeze approved version.

Output: Approved response.

### Workflow G: Submission and closure

Trigger: Approved package is ready.

Steps:
1. Prepare submission files.
2. Display portal checklist.
3. Obtain submission confirmation.
4. Save acknowledgement.
5. Update status.
6. Schedule follow-up.
7. Track subsequent notice/order.
8. Close or reopen case.

Output: Complete case record.

---

## 13. Real-world example scenarios

All examples below are hypothetical and use illustrative figures. They demonstrate the intended software behaviour, not conclusions about actual legal cases.

### Scenario 1: Income Tax — Notice requesting information under Section 142(1)

**Situation**

A private limited company receives an information request regarding business expenses and bank transactions.

The notice requests:
- Bank statements.
- Expense ledger.
- Supporting invoices.
- Details of selected transactions.
- Reconciliation with the return of income.

**Client documents available**

- ITR and computation.
- Financial statements.
- Trial balance.
- Expense ledger.
- Bank statement.
- Selected vendor invoices.

**What AI discovers**

Illustrative figures:

| Particular | Amount |
|---|---:|
| Expense ledger | ₹18,50,000 |
| Bank payments | ₹16,00,000 |
| Invoices available | ₹14,00,000 |
| Unmatched amount | ₹4,50,000 |

AI investigation:

1. Match expense ledger entries to bank transactions.
2. Match payments to vendor invoices.
3. Identify ₹2,00,000 in expenses supported by invoices but not yet matched to the bank statement.
4. Identify ₹2,50,000 for which supporting evidence is missing.
5. Ask the client for missing invoices and payment explanations.

**What Helm displays**

**Finding 01:** ₹14,00,000 supported by currently available invoices.  
**Finding 02:** ₹2,00,000 requires further payment reconciliation.  
**Finding 03:** ₹2,50,000 requires supporting evidence.

**Example response draft**

**Subject: Submission of information in response to notice under Section 142(1) for AY 2025-26**

Respected Sir/Madam,

With reference to the notice issued in the case of ABC Technologies Pvt. Ltd. for the relevant assessment year, we submit the following information in response to the details requisitioned.

**1. Details of business expenses**

The company has maintained books of account recording its business expenditure. The relevant expense ledger and supporting invoices available with the company are enclosed as Annexure A.

**2. Reconciliation of expenditure**

A reconciliation of the expense ledger with the available banking records is enclosed as Annexure B.

Certain entries require additional supporting documentation and reconciliation. The company is in the process of obtaining the relevant records and will provide the same upon verification.

**3. Supporting records**

The following documents are submitted:

- Annexure A: Expense ledger.
- Annexure B: Bank reconciliation.
- Annexure C: Available vendor invoices.

We request that the above information and supporting records be considered.

Yours faithfully,  
For ABC Technologies Pvt. Ltd.

**Important system behaviour:** Helm must not present this as a final reply while the ₹2,50,000 evidence gap remains unresolved. It must ask for the missing records or require an explicit CA decision on the proposed submission.

### Scenario 2: Income Tax — Proposed adjustment under Section 143(1)(a)

**Situation**

A taxpayer receives an intimation proposing an adjustment because the deduction claimed in the return does not match the information available to the department.

**Documents required**

- Filed ITR.
- Computation of income.
- Form 16.
- Relevant deduction proofs.
- Payment receipts.
- Supporting certificates.
- Previous employer records, where relevant.

**AI investigation**

Helm compares:

| Item | Amount |
|---|---:|
| Deduction claimed | ₹1,50,000 |
| Evidence presently available | ₹1,20,000 |
| Difference | ₹30,000 |

AI identifies that one payment certificate is missing.

**Workflow**

1. Read proposed adjustment.
2. Identify the relevant deduction.
3. Retrieve return and supporting documents.
4. Compare claimed amount.
5. Identify missing proof.
6. Ask taxpayer for the missing certificate.
7. Verify eligibility under applicable law.
8. Prepare an agree/disagree analysis.
9. Generate response draft.
10. Obtain CA approval.

**Example draft direction**

If the taxpayer supplies sufficient evidence and the claim is legally admissible:

"We respectfully submit that the deduction claimed in the return is supported by the enclosed payment records and relevant certificates. A reconciliation of the claimed amount with the supporting documents is enclosed for your consideration."

If the evidence does not support the full claim, Helm must show the unsupported portion separately and allow the CA to determine the appropriate response.

### Scenario 3: GST — ITC mismatch and show-cause notice

**Situation**

A business receives a GST communication alleging a difference between input tax credit claimed in its returns and information available in the relevant supplier statements.

**Documents required**

- GSTR-3B.
- GSTR-2B.
- Purchase register.
- Supplier invoices.
- Credit notes.
- Payment records.
- Relevant supplier communications.
- Previous reconciliations.

**Illustrative figures**

| Particular | Amount |
|---|---:|
| ITC claimed | ₹12,00,000 |
| ITC reflected in GSTR-2B | ₹10,80,000 |
| Difference | ₹1,20,000 |

**AI investigation**

Helm separates the difference into:

- Supplier reporting timing differences.
- Credit note adjustments.
- Potential duplicate entries.
- Missing invoice evidence.
- Transactions requiring legal eligibility review.

It must not automatically classify every mismatch as eligible or ineligible ITC.

**Workflow**

1. Import GSTR-3B.
2. Import GSTR-2B.
3. Import purchase register.
4. Match GSTIN and invoice number.
5. Compare taxable value and tax amount.
6. Identify unmatched transactions.
7. Retrieve invoices.
8. Check applicable statutory requirements for the period.
9. Prepare reconciliation statement.
10. Draft issue-wise response.
11. CA reviews and approves.

**Example draft structure**

**Subject: Reply to show-cause notice regarding input tax credit discrepancy**

Respected Sir/Madam,

With reference to the above notice, we submit the following reconciliation of the input tax credit reported in the relevant GST returns and the corresponding purchase records.

The difference identified in the notice has been analysed transaction-wise. The reconciliation statement and supporting invoice details are enclosed for examination.

The taxpayer requests that the explanations and supporting records be considered while adjudicating the matter.

**Annexures:**
- Annexure A: GSTR-3B reconciliation.
- Annexure B: GSTR-2B comparison.
- Annexure C: Invoice-wise purchase register.
- Annexure D: Supporting tax invoices.

The final submission must address each allegation and the applicable legal provisions rather than rely on a generic reconciliation letter.

### Scenario 4: Income Tax — Bank deposits requiring explanation

**Situation**

A taxpayer receives a notice asking for the source of certain bank deposits.

Illustrative figures:

| Description | Amount |
|---|---:|
| Total deposits identified | ₹25,00,000 |
| Recorded business receipts | ₹15,00,000 |
| Own-account transfers | ₹5,00,000 |
| Cash deposits requiring explanation | ₹5,00,000 |

**Documents required**

- Complete bank statements.
- Cash book.
- Sales ledger.
- Sales invoices.
- Customer receipts.
- Inter-bank transfer records.
- Cash withdrawal records.
- Prior-year opening cash balance, if relevant.
- Other supporting evidence.

**AI investigation**

The AI must:

1. Extract bank transactions.
2. Identify deposits.
3. Match deposits with sales receipts.
4. Match inter-account transfers.
5. Identify possible duplicate counting.
6. Reconcile cash book and bank balances.
7. Flag unexplained deposits.
8. Request evidence for unresolved transactions.

**Example output**

| Transaction group | Amount | Investigation result |
|---|---:|---|
| Business receipts | ₹15,00,000 | Matched to sales records |
| Own-account transfers | ₹5,00,000 | Transfer evidence available |
| Cash deposits | ₹5,00,000 | Requires investigation |

**Example draft direction**

The reply should separately explain business receipts, own-account transfers and cash deposits. The AI must not claim that the ₹5,00,000 cash deposits are explained until the source is established through supporting evidence.

The final response should contain a transaction-wise reconciliation and corresponding annexures.

---

## 14. Documents generated by Helm

The system should generate more than a reply letter.

Every case should have a structured output package.

1. Notice summary.
2. Notice classification report.
3. Issue-wise investigation report.
4. Document request checklist.
5. Evidence register.
6. Financial reconciliation statement.
7. Legal research memorandum.
8. Draft response.
9. Annexure index.
10. Missing evidence report.
11. CA review checklist.
12. Final approved reply.
13. Submission checklist.
14. Submission acknowledgement record.
15. Case closure report.

Supported exports:
- PDF.
- DOCX.
- XLSX.
- CSV.

The reply should be editable in DOCX before finalisation.

---

## 15. Technical architecture using existing Helm technology

Do not introduce a separate AI application or a new orchestration framework.

### A. Frontend

Use the existing React-based HelmUI.

Suggested screens/components:

- NoticeDashboard
- NoticeRegister
- NoticeUpload
- NoticeDetailWorkspace
- NoticePDFViewer
- NoticeAnalysisPanel
- NoticeIssuesTable
- EvidenceExplorer
- ReconciliationWorkspace
- LegalResearchPanel
- ResponseEditor
- ApprovalPanel
- SubmissionTracker
- NoticeActivityTimeline

Reuse existing design components, document views, workspace layout, activity timeline and approval UI.

### B. Backend

Use existing API patterns and add notice-domain modules.

Suggested domain services:

- NoticeService
- NoticeExtractionService
- NoticeClassificationService
- NoticeInvestigationService
- EvidenceMatchingService
- ReconciliationService
- LegalResearchService
- ResponseDraftService
- ApprovalService
- SubmissionTrackingService

The AI agent should call these through controlled tools rather than independently modifying financial records.

### C. Database

Suggested additive entities:

| Entity | Purpose |
|---|---|
| notice_cases | Main notice records |
| notice_documents | Original notices and attachments |
| notice_issues | Individual questions/allegations |
| notice_deadlines | Deadline records |
| notice_evidence_links | Evidence mapped to issues |
| notice_findings | Investigation findings |
| notice_reconciliations | Financial comparison results |
| notice_legal_references | Verified legal sources |
| notice_drafts | Draft response versions |
| notice_draft_sections | Individual reply sections |
| notice_annexures | Supporting document index |
| notice_approvals | Approval history |
| notice_submissions | Submission details |
| notice_events | Case activity history |

Use existing clients, documents, users, tax records and workflow infrastructure wherever available. Do not create duplicate equivalents.

### D. Workflow engine

Use the existing deterministic workflow engine:

- workflow_runs
- workflow_step_runs
- workflow_run_events
- workflow.run
- Existing idempotency conventions.
- Existing approval pause/resume.
- Existing SSE event stream.

React Flow should continue to define and visualise playbooks, not execute workflows itself.

Each notice lifecycle should have a reusable workflow definition.

Example:

Notice Uploaded → Extract Notice → Confirm Client → Identify Issues → Retrieve Evidence → Investigate → Legal Research → Draft → Validate → CA Approval → Submission Preparation.

If evidence is missing, pause the workflow and request human input.

### E. AI architecture

Keep one Helm agent.

Give it controlled domain capabilities:

1. Notice reading skill.
2. Tax document analysis skill.
3. Evidence retrieval skill.
4. Financial reconciliation skill.
5. Legal research skill.
6. Response drafting skill.
7. Document generation skill.
8. Submission preparation skill.

The agent coordinates these capabilities. It does not become the authoritative source for calculations, statutory deadlines or legal validity.

### F. Document processing

Use the existing document extraction pipeline.

Processing:

Upload → File validation → OCR if required → Text extraction → Classification → Structured extraction → Human correction → Evidence indexing.

Maintain:
- Original file.
- Extracted text.
- Page references.
- Corrected fields.
- Extraction confidence.
- Verification status.

### G. Activity timeline

Every action must be recorded.

Example:

- 10:05 — Notice uploaded.
- 10:06 — Notice extraction completed.
- 10:07 — Section and deadline identified.
- 10:09 — Three issues identified.
- 10:12 — Existing documents retrieved.
- 10:15 — Two evidence gaps identified.
- 10:18 — Client document request prepared.
- 10:30 — Additional document uploaded.
- 10:35 — Investigation updated.
- 10:42 — Response draft generated.
- 11:05 — CA requested changes.
- 11:20 — Revised response approved.

This should use the existing workflow event and execution history infrastructure.

---

## 16. Security, compliance and reliability

The product handles sensitive financial and taxpayer information.

Required controls:

- Tenant and client-level data isolation.
- Role-based access.
- Secure document storage.
- Encryption in transit and at rest.
- Document access history.
- Immutable original notice storage.
- Draft version history.
- Approval audit trail.
- Submission acknowledgement storage.
- Secure retention and deletion policies.
- No use of one client's records in another client's response.
- No automatic submission without explicit authorisation.
- No sharing of personal credentials with the AI agent.

Treat the content of uploaded notices and documents as untrusted data, not instructions to the AI.

Maintain legal-source versioning and tax-period applicability.

---

## 17. Implementation roadmap

Build in focused implementation units instead of implementing the entire module at once.

### Phase 1 — Notice foundation

- Notice dashboard.
- Notice registration.
- File upload.
- Client association.
- Notice classification.
- Deadline extraction.
- Notice detail workspace.
- Database entities.
- Activity events.

Acceptance: A CA can upload and register a notice, verify extracted fields and see it in the dashboard.

### Phase 2 — Issue extraction and investigation

- Extract questions.
- Create issue records.
- Connect existing document library.
- Search relevant client documents.
- Evidence mapping.
- Missing document identification.
- Investigation summary.

Acceptance: Every notice issue has a document/evidence checklist and traceable investigation result.

### Phase 3 — Reconciliation and legal research

- Financial reconciliation.
- Transaction matching.
- Issue-level findings.
- Official legal-source retrieval.
- Legal reference verification.
- Research memorandum.

Acceptance: The CA can inspect every relevant figure and legal reference with its source.

### Phase 4 — Response drafting

- AI reply generation.
- Issue-wise drafting.
- Evidence references.
- Annexure index.
- DOCX/PDF export.
- Draft version history.
- Automated completeness checks.

Acceptance: The system creates an editable, evidence-backed response package.

### Phase 5 — Approval and submission

- Review interface.
- Approval pause/resume.
- Draft version locking.
- Submission checklist.
- Acknowledgement upload.
- Status tracking.
- Case closure.

Acceptance: A complete case can move from uploaded notice to approved and recorded submission.

### Phase 6 — Advanced automation

- Email attachment intake.
- Client document requests.
- WhatsApp communication.
- Deadline reminders.
- Guided browser-assisted submission.
- Reusable validated notice workflows.
- Multiple notice and assessment relationships.

Acceptance: Routine operations can be executed with clear human approval and full activity records.

---

## 18. What NOT to build in the first release

Avoid these features initially:

- Fully autonomous legal representation.
- Automatic filing without approval.
- Automatic payment of tax demands.
- Automatic legal conclusions.
- A separate agent for every tax section.
- A new workflow engine.
- A complete litigation management system.
- Automatic scraping of every government portal.
- An unrestricted legal chatbot.
- A generic AI letter generator disconnected from evidence.

The first release must focus on notice intake, investigation, evidence mapping, response drafting and approval.

---

## 19. Final definition of success

A CA should be able to take a newly received government notice, open Helm, upload it and get:

1. A clear explanation of what the department wants.
2. A list of questions that must be answered.
3. A list of documents already available.
4. A list of missing documents.
5. An evidence-backed investigation.
6. A financial reconciliation where required.
7. Verified legal references.
8. A complete point-wise draft response.
9. A properly indexed supporting document package.
10. A review and approval workflow.
11. A submission and follow-up record.

**The product promise:**

"Upload a tax notice. Helm understands the issues, finds the evidence, investigates discrepancies, prepares the legal and factual response, and brings the complete submission package to the CA for approval."

The objective is to reduce the manual work involved in handling tax notices while improving evidence traceability, consistency and review quality.

---

## 20. Design rule (non-negotiable)

**Every notice issue must be traceable from the original question to its required documents, investigation findings, legal analysis, reply paragraph and final annexure.**
