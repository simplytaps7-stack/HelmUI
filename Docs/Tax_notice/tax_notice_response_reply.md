# Helm — AI Tax Notice Response Workflow Implementation

This is the implementation workflow only. No frontend, backend, database or architecture planning.

The objective is to implement a reliable AI-assisted process that takes a government tax notice from receipt to final response and submission.

## 1. Master workflow

```mermaid
flowchart TD
    A[Receive Tax Notice] --> B[Extract Notice Information]
    B --> C[Verify Notice and Client]
    C --> D[Classify Notice]
    D --> E[Extract Questions and Allegations]
    E --> F[Identify Required Documents]
    F --> G[Retrieve Existing Client Documents]
    G --> H{All Evidence Available?}
    H -- No --> I[Request Missing Documents]
    I --> J[Receive and Verify Documents]
    J --> G
    H -- Yes --> K[Investigate Each Issue]
    K --> L[Financial Reconciliation]
    L --> M[Legal Research]
    M --> N[Prepare Response Strategy]
    N --> O[Generate Point-wise Reply]
    O --> P[Generate Annexures]
    P --> Q[Validate Complete Response]
    Q --> R{Validation Passed?}
    R -- No --> S[Resolve Issues and Revise]
    S --> K
    R -- Yes --> T[CA Review]
    T --> U{Approved?}
    U -- No --> S
    U -- Yes --> V[Prepare Final Submission]
    V --> W[Authorised Portal Submission]
    W --> X[Save Acknowledgement]
    X --> Y[Monitor Subsequent Proceedings]
    Y --> Z[Close or Reopen Case]
```

## 2. Detailed implementation steps

### WU-01: Notice intake and understanding

**Trigger:** A tax notice is received.

AI actions:

1. Read the complete notice.
2. Extract notice number and DIN.
3. Identify taxpayer and PAN/GSTIN.
4. Identify issuing department and authority.
5. Extract relevant section and Act.
6. Extract assessment year or financial year.
7. Extract notice date and response deadline.
8. Identify requested information.
9. Identify every allegation and question.
10. Generate a concise notice summary.

**Output:**

- Structured notice information.
- Original document references.
- List of questions.
- Deadline and verification flags.

**Human checkpoint:** Confirm taxpayer identity, notice authenticity and critical dates.

### WU-02: Notice classification

Classify the notice by:

- Tax department.
- Applicable legislation.
- Notice section.
- Notice category.
- Assessment period.
- Nature of issue.
- Required response.
- Urgency.

Determine the appropriate notice-specific workflow template.

**Output:** Notice classification and applicable workflow.

### WU-03: Question decomposition

Convert the notice into individual issues.

Example:

| Issue | Department's request         |
| ----- | ---------------------------- |
| Q1    | Explain business expenditure |
| Q2    | Submit supporting invoices   |
| Q3    | Explain bank deposits        |
| Q4    | Reconcile reported income    |

For each question identify:

- Exact original text.
- Page and paragraph reference.
- Amount involved.
- Information requested.
- Relevant tax period.
- Expected evidence.

**Output:** Issue-wise investigation checklist.

### WU-04: Document requirement identification

For every issue, determine the required evidence.

Example:

| Question             | Documents needed                                     |
| -------------------- | ---------------------------------------------------- |
| Business expenditure | Expense ledger, invoices, payment proofs             |
| Bank deposits        | Bank statements, cash book, transaction explanations |
| Income mismatch      | ITR, AIS, TIS, Form 26AS                             |
| GST ITC mismatch     | GSTR-2B, GSTR-3B, purchase register, invoices        |

AI should generate a document request list based on the actual notice, not use the same checklist for every notice.

**Output:** Issue-wise document requirements.

### WU-05: Evidence retrieval and collection

Implement the following sequence:

1. Search existing client documents.
2. Search relevant financial-year records.
3. Retrieve previous tax filings.
4. Retrieve previous notices and replies.
5. Match documents with individual issues.
6. Identify missing documents.
7. Identify duplicate documents.
8. Identify expired or irrelevant records.
9. Generate a missing-document report.
10. Request missing records from the client.

When new documents arrive, repeat extraction and evidence matching.

**Output:** Complete evidence register.

### WU-06: Evidence verification

Before investigation, verify the extracted information.

Check:

- Correct taxpayer.
- Correct financial year.
- Correct document period.
- Document completeness.
- Readability.
- Amount extraction.
- Duplicate transactions.
- Conflicting information.
- Original page references.

Assign one of these evidence states:

- Verified.
- Extracted, not verified.
- Incomplete.
- Conflicting.
- Missing.
- Not applicable.

**Output:** Verified evidence available for investigation.

### WU-07: Issue-wise investigation

This is the main reasoning stage.

For each question:

1. Read the department's allegation.
2. Identify the factual information needed.
3. Retrieve relevant evidence.
4. Extract financial figures.
5. Compare records.
6. Identify discrepancies.
7. Identify possible explanations.
8. Check whether explanations are supported.
9. Identify unresolved matters.
10. Prepare an investigation finding.

**Output for each issue:**

- Department's position.
- Taxpayer's available records.
- Evidence supporting the taxpayer.
- Evidence contradicting the taxpayer.
- Financial difference.
- Missing information.
- Preliminary findings.
- Questions requiring CA input.

### WU-08: Financial reconciliation

Execute only when relevant to the notice.

Examples:

**Income reconciliation**

- ITR vs AIS.
- ITR vs Form 26AS.
- Books vs reported income.

**Bank reconciliation**

- Bank deposits vs sales.
- Bank withdrawals vs expenses.
- Own-account transfers vs external receipts.

**Expense reconciliation**

- Ledger vs invoices.
- Ledger vs bank payments.
- Expense classification vs tax treatment.

**GST reconciliation**

- GSTR-3B vs GSTR-2B.
- Purchase register vs invoices.
- ITC claimed vs eligible ITC.

Every reconciliation must show:

- Source A.
- Source B.
- Amount A.
- Amount B.
- Difference.
- Matched transactions.
- Unmatched transactions.
- Explanation.
- Supporting documents.

**Output:** Reconciliation working paper.

### WU-09: Legal research

For each issue:

1. Identify applicable legislation.
2. Identify the relevant statutory provision.
3. Verify the law applicable to the assessment period.
4. Retrieve relevant rules.
5. Retrieve applicable circulars and notifications.
6. Search relevant judicial decisions.
7. Check jurisdiction and precedential status.
8. Verify every citation against its source.
9. Identify potential legal implications.
10. Prepare an issue-wise legal research note.

Prioritise official government sources and primary judgments.

**Output:** Legal research memorandum.

**Mandatory control:** Unverified legal references must never be presented as verified authorities.

### WU-10: Response strategy

Before drafting, prepare a response strategy for each issue.

| Question | Finding                | Response approach                            |
| -------- | ---------------------- | -------------------------------------------- |
| Q1       | Expenses supported     | Explain and provide evidence                 |
| Q2       | Some invoices missing  | Request documents and flag unresolved amount |
| Q3       | Bank transfers matched | Provide transaction reconciliation           |
| Q4       | Income difference      | Investigate and explain discrepancy          |

For every issue, decide whether the proposed response is:

- Fully supported.
- Partially supported.
- Requires further evidence.
- Requires legal interpretation.
- Requires taxpayer clarification.
- Requires CA decision.

**Human checkpoint:** CA validates the response position.

### WU-11: AI response drafting

Generate the reply using:

- Original notice.
- Extracted questions.
- Investigation findings.
- Verified financial reconciliations.
- Supporting documents.
- Verified legal research.
- CA-approved response strategy.

Draft structure:

1. Recipient and subject.
2. Taxpayer details.
3. Notice reference.
4. Preliminary submission.
5. Background facts.
6. Point-wise answers.
7. Financial explanations.
8. Legal submissions.
9. Annexure references.
10. Conclusion and requested relief, where applicable.
11. Authorisation and verification.

**Output:** Complete first draft.

The AI must not fill factual gaps using assumptions.

### WU-12: Annexure generation

For every document cited in the reply:

1. Identify the original source.
2. Select relevant pages.
3. Assign annexure number.
4. Give the annexure a descriptive title.
5. Preserve document authenticity.
6. Generate an index.
7. Check that every cited annexure exists.

Example:

| Annexure | Document                 |
| -------- | ------------------------ |
| A        | ITR acknowledgement      |
| B        | Computation of income    |
| C        | Bank statements          |
| D        | Expense ledger           |
| E        | Supporting invoices      |
| F        | Reconciliation statement |

**Output:** Organised supporting document package.

### WU-13: Response validation

Run a complete quality check.

**Notice coverage**

- Every question answered?
- Every allegation addressed?
- Every requested document considered?

**Factual validation**

- Correct taxpayer?
- Correct assessment year?
- Correct amounts?
- Figures consistent across documents?

**Evidence validation**

- Every factual claim supported?
- Annexures available?
- Page references correct?

**Legal validation**

- Correct Act?
- Correct section?
- Correct effective date?
- Legal citations verified?

**Submission validation**

- Required declarations included?
- Required attachments present?
- Portal-specific requirements checked?

If material issues remain, return the draft to investigation or drafting.

**Output:** Validation report and draft-ready status.

### WU-14: CA review and approval

Present the CA with:

1. Original notice.
2. Issue-wise findings.
3. Financial reconciliations.
4. Evidence.
5. Legal research.
6. Complete draft.
7. Annexures.
8. Validation report.

CA actions:

- Approve.
- Request revision.
- Request more documents.
- Change response strategy.
- Reject draft.

Any material change after approval must invalidate the previous approval.

**CA decision loop (agreed 2026-12-21):**

```mermaid
flowchart TD
    A[Draft passes validation] --> B[CA review]
    B --> C{CA decision}
    C -- Approve --> D[Version accepted and locked]
    D --> E[WU-15 Final submission]
    C -- Not approved --> F[CA gives the task to AI in the case chat]
    F --> G{Kind of task}
    G -- Re-verify --> H[AI rechecks evidence, reconciliation and law]
    H --> I[AI redrafts]
    G -- Redraft --> I
    I --> J[Rule check and rebuild]
    J --> K[New version returns to CA review with what changed]
    K --> B
```

1. **Approve:** the version is accepted and locked. Only this exact version can go to WU-15.
2. **Not approved:** the CA writes the task for the AI in the case chat (what is wrong, what to do). The task is recorded with the version, actor, time and reason.
3. **AI does the task:**
   - **Re-verify:** facts, figures or evidence are in doubt; the AI goes back to WU-06..WU-09 (evidence, reconciliation, legal), then redrafts.
   - **Redraft:** facts are fine, the reply needs rework; the AI redrafts (WU-11..WU-12) following the CA's task.
   - Anything the AI cannot resolve (missing document, CA decision needed) is reported back in the chat instead of guessed.
4. **Back to the CA:** the new version runs through WU-13 validation and returns to CA review, showing what changed and how the task was handled.
5. **Repeat** until approved. Every round is kept as a version (draft, CA task, AI result, checks).
6. **Loop guard:** after 3 unapproved rounds the case is flagged for the CA to take over manually.

**Output:** Approved response version.

### WU-15: Final submission

1. Generate approved final response.
2. Generate supporting annexures.
3. Validate portal-specific submission requirements.
4. Prepare submission checklist.
5. Authorised person logs into the official portal.
6. Submit the response.
7. Save acknowledgement and reference number.
8. Record submission date.
9. Preserve exact submitted files.

**Output:** Submission record.

### WU-16: Follow-up and case closure

After submission:

1. Monitor subsequent communications.
2. Register additional notices.
3. Identify hearing dates and new deadlines.
4. Retrieve previous submissions.
5. Prepare supplementary replies where required.
6. Track orders and outcomes.
7. Record final case status.

Possible outcomes:

- Response submitted, awaiting department action.
- Further information requested.
- Hearing scheduled.
- Assessment completed.
- Demand raised.
- Relief granted.
- Appeal required.
- Case closed.

## 3. Example execution scenarios

### Scenario A — Section 142(1): Information request

Investigation workflow

**Notice:** Explain expenditure and submit supporting records.

| Step | Helm action                                        |
| ---- | -------------------------------------------------- |
| 1    | Extract notice and questions                       |
| 2    | Identify expense ledger, invoices and bank records |
| 3    | Retrieve client records                            |
| 4    | Match expenses against invoices                    |
| 5    | Reconcile payments against bank statements         |
| 6    | Identify unsupported expenses                      |
| 7    | Request missing invoices                           |
| 8    | Prepare investigation report                       |
| 9    | Research applicable provisions                     |
| 10   | Draft point-wise reply                             |
| 11   | Generate annexures                                 |
| 12   | CA approval                                        |
| 13   | Prepare submission                                 |

### Scenario B — Section 143(1)(a): Proposed adjustment

Tax computation verification

**Notice:** Proposed adjustment to deduction claimed.

| Step | Helm action                          |
| ---- | ------------------------------------ |
| 1    | Extract proposed adjustment          |
| 2    | Identify deduction and amount        |
| 3    | Retrieve ITR and computation         |
| 4    | Retrieve supporting certificates     |
| 5    | Verify applicable eligibility        |
| 6    | Compare claimed amount with evidence |
| 7    | Identify discrepancy                 |
| 8    | Determine response options           |
| 9    | Draft agree/disagree response        |
| 10   | CA review and approval               |
| 11   | Submission preparation               |

### Scenario C — GST ITC mismatch

Reconciliation workflow

**Notice:** Difference between ITC claimed and available records.

| Step | Helm action                      |
| ---- | -------------------------------- |
| 1    | Extract notice allegation        |
| 2    | Retrieve GSTR-2B and GSTR-3B     |
| 3    | Retrieve purchase register       |
| 4    | Match invoice numbers and GSTINs |
| 5    | Identify unmatched transactions  |
| 6    | Check supporting invoices        |
| 7    | Verify applicable ITC conditions |
| 8    | Prepare reconciliation           |
| 9    | Draft point-wise explanation     |
| 10   | Generate annexures               |
| 11   | CA approval                      |
| 12   | Submission preparation           |

## 4. Workflow execution rules

These rules should apply to every notice playbook.

| Condition                 | Required behaviour               |
| ------------------------- | -------------------------------- |
| Missing document          | Pause and request it             |
| Unreadable document       | Request a clearer copy           |
| Incorrect client match    | Stop and ask for correction      |
| Deadline uncertain        | Require verification             |
| Financial mismatch        | Create investigation task        |
| Conflicting evidence      | Escalate to CA                   |
| Legal citation unverified | Flag and block verified status   |
| Unsupported factual claim | Remove or request evidence       |
| Draft incomplete          | Return to drafting               |
| CA rejects                | Revise and resubmit for approval |
| Approved draft changed    | Require fresh approval           |
| Submission unconfirmed    | Do not mark submitted            |

## 5. Implementation sequence

Build and test in this order:

| Work unit | Implementation target    |
| --------- | ------------------------ |
| WU-01     | Notice intake            |
| WU-02     | Classification           |
| WU-03     | Question extraction      |
| WU-04     | Document requirements    |
| WU-05     | Evidence retrieval       |
| WU-06     | Evidence verification    |
| WU-07     | Issue investigation      |
| WU-08     | Financial reconciliation |
| WU-09     | Legal research           |
| WU-10     | Response strategy        |
| WU-11     | Draft generation         |
| WU-12     | Annexure preparation     |
| WU-13     | Validation               |
| WU-14     | CA review              |
| WU-15     | Submission               |
| WU-16     | Follow-up and closure    |

**Recommendation:** Implement WU-01 through WU-13 as the first complete working journey using one realistic Section 142(1) notice. Then implement approval and submission. Once that works reliably, reuse the common lifecycle for GST and other Income Tax notice categories.
