Now I understand your actual vision. This is a fundamentally different product from a conventional AI job-search and auto-apply agent.

**You want Helm to operate as an autonomous AI recruitment coordinator working on behalf of the candidate.**

The candidate should not spend their days searching job portals, filling application forms, writing emails, contacting HR, following up or scheduling interviews.

The candidate's primary responsibility should be to prepare for interviews, attend them and make career decisions.

Helm handles the operational journey, from understanding the candidate's CV to securing an employment offer.

# **1. The actual product: AI Job Acquisition Agent**

# **From CV to Job Offer**

An autonomous AI recruitment representative for job seekers.

[Interview Management Platform - Case Study | Chromosis](https://images.openai.com/static-rsc-4/VeopxR7jAeapHZoo2OKzv4iLjezh0nEyt3k4FWsdplTmFxs5MT18IP_LM8DqChAv3iE8CzOS8JUvtkz5P_lciCJT69kLjboOwOvHeY_8UgePnHfUXh7EzuFA4LfYOeHjcYfA_y9RtbHFJq08ds68EBLVeLIj9Ee5wSE_tU3W3zY?purpose=inline)

[chromosis.com](https://chromosis.com/case-study/custom-web-application/interview-automation?utm_source=chatgpt.com)

**Candidate**

Uploads CV · Sets preferences · Grants permissions · Attends interviews

**Helm AI Recruitment Agent**

- Builds candidate intelligence.
- Finds genuine vacancies.
- Contacts companies and HR.
- Confirms vacancy availability.
- Checks candidate eligibility.
- Coordinates applications.
- Follows up with recruiters.
- Schedules interviews.
- Prepares the candidate.
- Tracks the hiring decision.
- Manages offer communication.

# **Employment offer**

**The candidate participates in interviews and makes final employment decisions.**

The central difference:

| Traditional job agent    | Your proposed Helm agent                           |
| ------------------------ | -------------------------------------------------- |
| Finds vacancies          | Finds and verifies real vacancies                  |
| Scores job descriptions  | Checks requirements against candidate evidence     |
| Applies to many jobs     | Pursues qualified opportunities selectively        |
| Sends applications       | Builds a relationship with the hiring organization |
| Waits for responses      | Actively follows up with HR                        |
| Tracks applications      | Coordinates the recruitment process                |
| Notifies interview dates | Arranges and confirms interviews                   |
| Helps with preparation   | Continuously prepares the candidate                |
| Stops after application  | Continues until an employment outcome              |

This is closer to an **AI-powered candidate representation and recruitment coordination service** than an ordinary job-search application.

# **2. The most important concept: Job acquisition, not mass application**

Your proposed model has three parties:

**Candidate**

Provides qualifications and authorization

**Helm Agent**

Coordinates and executes recruitment operations

**Employer**

Confirms vacancy and evaluates candidate

**The agent acts as the authorized representative of the candidate, not as the employer's hiring decision-maker.**

There is one important distinction I would build into your product:

When you say a job is locked for the candidate, there are actually two different conditions.

1. **Candidate pursuit lock:** Helm has selected this vacancy as an active opportunity and temporarily prioritizes it for the candidate.
2. **Employer reservation:** The company explicitly agrees to hold the vacancy or reserve an interview slot.

Helm can enforce the first condition internally. It must never claim the second unless HR has explicitly confirmed it.

Similarly, an HR-confirmed vacancy is not necessarily an exclusive job offer. The employer retains control of its recruitment process.

This distinction will make the product credible.

# **3. Complete end-to-end recruitment workflow**

This is the workflow I would now use as the foundation of `Domain-Plan-07-AI_Job_search_Agent-Workspace`.

[Best AI Recruiting Platform in 2026: Features That Actually Matter | Curately](https://images.openai.com/static-rsc-4/QA_HtKNwMlx_ZJ2zi618Cvcl-cWip4Ji-EGIwbeWQ0uo1QaMpb25hXS-trD9igmB_LfE_7iyO8nl23smK9CiEZxK6KlYrdr80AHT407KHfTxMNiEh7yqvZ7k7WZUHjtbokfkYchhSwwu3xDXiAMgP9ptHetQKw_dex2rOiIcEC8?purpose=inline)

[curately.ai](https://www.curately.ai/blog/best-ai-recruiting-platform-features?utm_source=chatgpt.com)

## **Phase 01 – Candidate onboarding and CV intelligence**

**Goal: Understand the candidate deeply enough to represent them professionally.**

Candidate uploads:

- Primary CV.
- Previous CV versions, if available.
- Educational certificates.
- Professional certificates.
- Project portfolio.
- GitHub and portfolio URLs.
- LinkedIn profile or authorized export.
- Employment history.

Helm performs:

1. CV parsing.
2. Employment extraction.
3. Skill identification.
4. Experience analysis.
5. Project analysis.
6. Education verification where supporting documents or authorized sources exist.
7. Achievement extraction.
8. Career gap identification.
9. Professional profile enrichment.
10. Duplicate and conflicting information detection.
11. Candidate knowledge graph creation.
12. Profile verification with candidate.

The output is a comprehensive candidate representation.

**Important:** Every qualification needs a source. Helm must distinguish between self-reported, document-supported and independently verified information.

## **Phase 02 – Candidate authorization and recruitment mandate**

This is a new and essential phase for your vision.

The candidate authorizes Helm to act on their behalf under clearly defined conditions.

For example:

| Authorization                    | Candidate policy                   |
| -------------------------------- | ---------------------------------- |
| Share CV with relevant employers | Pre-approved                       |
| Contact HR                       | Pre-approved                       |
| Contact department heads         | Pre-approved within defined limits |
| Discuss qualifications           | Pre-approved                       |
| Submit job applications          | Pre-approved within policy         |
| Follow up with HR                | Pre-approved                       |
| Schedule interviews              | Pre-approved within availability   |
| Accept interview invitations     | Within approved scheduling policy  |
| Share salary expectations        | Only within specified range        |
| Accept an offer                  | Candidate decision                 |
| Sign employment contracts        | Candidate decision                 |

The candidate also sets:

- Target job titles.
- Minimum salary.
- Preferred countries.
- Relocation willingness.
- Work authorization.
- Notice period.
- Availability.
- Industries.
- Company preferences.
- Excluded companies.
- Maximum acceptable working arrangements.

### **The autonomous permission model**

I recommend three permission levels:

Level 1

**Autonomous execution**

Discover jobs, verify vacancies, research companies, enrich candidate profiles, prepare documents and track recruitment activity.

Level 2

**Pre-authorized external actions**

Contact HR, send approved CV versions, submit applications, follow up and coordinate interviews within the candidate's mandate.

Level 3

**Candidate decision required**

Change career preferences, disclose information outside the mandate, negotiate outside the salary policy, accept an offer, reject an offer or sign a contract.

This means the candidate does not need to approve every individual email or routine follow-up.

They grant a recruitment mandate once, and Helm executes within that mandate.

## **Phase 03 – Multi-source job intelligence and discovery**

**Goal: Find real opportunities, not simply collect job listings.**

This is where your JustHireMe reference becomes useful: the discovery layer should aggregate information from multiple sources instead of relying on one job board.

[Talent CRM by SniperAI | AI-Powered Talent Intelligence for Enterprise Hiring](https://images.openai.com/static-rsc-4/DKNM3NjcbEJkuhOID5m__78741jF_vxgS_CGnhaOTS9njn5fH-QpVfcHxEdWq4EQNcPjcTNGnRcsa0GmQSW9qgA2k3YJbvPNSjn6UMU6_RAepA8T5qPv3QRW3NDFgM_bgCna4i1OgbLiTAVzeY0yLoy0egNLqT7WuVG8i3K1mNg?purpose=inline)

[recruitmentsmart.com](https://recruitmentsmart.com/sniperai/talent-crm?utm_source=chatgpt.com)

### **Discovery sources**

| Source                                 | What Helm collects                                 |
| -------------------------------------- | -------------------------------------------------- |
| JustHireMe-inspired source aggregation | Job discovery strategies and source coverage       |
| Greenhouse                             | Company vacancies                                  |
| Lever                                  | Company vacancies                                  |
| Ashby                                  | Company vacancies                                  |
| Company career pages                   | Direct vacancies                                   |
| LinkedIn                               | Authorized professional and public job information |
| Indeed                                 | Permitted job listings and feeds                   |
| Wellfound                              | Startup vacancies                                  |
| Company announcements                  | New hiring information                             |
| Recruiter postings                     | Direct hiring opportunities                        |
| Professional networks                  | Public hiring signals                              |
| Existing Helm connections              | Authorized company and recruiter information       |

Do not assume that every platform permits automated collection or applications. Build source adapters around permitted APIs, feeds, integrations and public information.

### **Discovery process**

1. Read the candidate's recruitment mandate.
2. Generate role variations.
3. Search multiple configured sources.
4. Search companies directly.
5. Search for newly announced hiring requirements.
6. Extract job descriptions.
7. Identify the original employer.
8. Normalize job information.
9. Detect duplicates.
10. Identify the actual hiring department.
11. Find the original application channel.
12. Create an opportunity record.

### **Additional capability: Discover jobs before they appear on job boards**

This could be a meaningful differentiator.

Helm can monitor:

- Company announcements about expansion.
- Public hiring campaigns.
- New department openings.
- Recruiter announcements.
- Official career-page changes.
- Publicly announced vacancies.

However, an expansion announcement is only a hiring signal, not proof of an open vacancy.

**Output:** `potential_job_opportunity`

## **Phase 04 – Employer and vacancy verification**

Core product differentiator

Your biggest product promise should be that Helm prioritizes genuine, employer-confirmed opportunities.

A listing on a job board is not sufficient evidence.

[Hirestream - Hiring and Recruitment Dashboard by Dipa Product for Dipa Inhouse on Dribbble](https://images.openai.com/static-rsc-4/zH1D4kE_aUSrW0LMg712T-KY9BhEv4aS6d6HpMMkv0NqjsPH_LR91FDyZPsVYk2uj6xmU7JxWgnR6wksVNSPK2CmEtoN6C4b5VB87lilL1gd9b99ffKMegJGCiXeukZxBZ_qJ98Hm389o0DDQlbR_nb3tkrLoU_t-Hv4FPJ8W_I?purpose=inline)

[dribbble.com](https://dribbble.com/shots/23788486-Hirestream-Hiring-and-Recruitment-Dashboard?utm_source=chatgpt.com)

### **Verification workflow**

For each opportunity:

**Step 1 – Verify the employer**

- Official company website.
- Official company domain.
- Company identity.
- Company career page.
- Relevant department.

**Step 2 – Verify the vacancy**

- Does the vacancy exist?
- Is it currently open?
- Is it accepting candidates?
- Is the position filled?
- Is the description current?
- Is there a legitimate application route?

**Step 3 – Verify the hiring contact**

- HR department.
- Talent acquisition.
- Relevant recruiter.
- Department hiring manager.
- Official company contact.

**Step 4 – Contact the organization**

Where appropriate, Helm sends an authorized inquiry.

Hello [HR / Recruiter's Name],

I am contacting you on behalf of a candidate interested in opportunities at [Company].

We identified the AI Product Manager position advertised through [Source].

Before proceeding with an application, could you please confirm:

1. Is this position currently open and accepting applications?
2. Is the hiring process active?
3. Is the role within the [Department]?
4. Are candidates with [relevant experience] being considered?
5. What is the appropriate application or recruitment contact?

I can share the candidate's professional profile and resume with your permission and subject to the candidate's authorization.

Thank you for your time.

Best regards,\
Helm AI Recruitment Assistant\
Authorized representative of [Candidate Name]

Helm must clearly disclose that it is an AI assistant acting with the candidate's authorization. It must not pretend to be a human recruiter.

### **Verification outcomes**

| Result                                               | Action                  |
| ---------------------------------------------------- | ----------------------- |
| HR confirms active                                   | Proceed                 |
| Official career page confirms active, HR unavailable | Provisional opportunity |
| HR says position filled                              | Close opportunity       |
| HR says hiring paused                                | Place on hold           |
| HR cannot confirm                                    | Remain unverified       |
| No legitimate employer evidence                      | Reject opportunity      |
| Suspicious vacancy                                   | Block and flag          |

**My recommendation:** Make employer confirmation a separate verification status, not just another numerical job score.

A job can be genuinely active without HR replying to Helm. Keep those cases separate from employer-confirmed jobs.

## **Phase 05 – Candidate qualification verification with HR**

This is the most important part of your proposed model.

The agent must not simply decide that someone is qualified because an LLM gives them a 90% match.

It must establish two things:

1. The candidate meets the documented requirements.
2. The employer or authorized hiring representative considers the candidate eligible to proceed.

[Saiba como selecionar funcionários para empresa que vai abrir - Sebrae](https://images.openai.com/static-rsc-4/kemy2MOuM0a5O5ApWcVqcUBZ7t-SoHKVPIsOMpMXVfEqWVF4uafYfNeonzGPdyujYxpXoPSqwJZNmpQG-3w6NZj9Dbu6IeZelZnKbZprXlYITddt3Nk1ZSb--771Km_iU_EdUoStU-tEMjGeBRziHyhKckpE7u_qOilKLW-qZ4s?purpose=inline)

[sebrae.com.br](https://sebrae.com.br/sites/PortalSebrae/ufs/ms/sebraeaz/saiba-como-selecionar-funcionarios-para-empresa-que-vai-abrir%2C7063c77d7694e710VgnVCM100000d701210aRCRD?utm_source=chatgpt.com)

### **Qualification workflow**

1. Retrieve the confirmed vacancy.
2. Retrieve the candidate's verified profile.
3. Extract mandatory requirements.
4. Extract preferred requirements.
5. Check education.
6. Check relevant experience.
7. Check technical skills.
8. Check industry experience.
9. Check certifications.
10. Check location and work authorization.
11. Identify gaps.
12. Prepare a qualification summary.
13. Contact HR with the candidate's authorized profile.
14. Request confirmation of eligibility.
15. Record HR's response and evidence.
16. Update the candidate's opportunity status.

### **Example qualification report**

**AI Product Manager – Example Company**

Illustrative HR confirmation

# **Qualified to proceed**

| Requirement         | Assessment             |
| ------------------- | ---------------------- |
| AI experience       | Meets                  |
| Banking domain      | Meets                  |
| Backend engineering | Meets                  |
| Product ownership   | Requires clarification |
| Education           | Meets                  |
| Location            | Meets                  |
| Work authorization  | Confirmed by candidate |

**HR response**

"The candidate's background appears relevant. We are happy to proceed with an initial interview."

Example only. An HR response authorizing an interview is not a job offer or guarantee of selection.

### **Qualification statuses**

- `profile_match`
- `eligibility_unknown`
- `hr_review_requested`
- `hr_qualified_to_proceed`
- `hr_needs_information`
- `hr_disqualified`
- `employer_rejected`
- `interview_invited`

This creates a much stronger recruitment workflow than conventional job matching.

## **Phase 06 – Opportunity lock and release mechanism**

Your distinctive workflow

I understand your idea here: Helm should not overwhelm the candidate with hundreds of job listings and dozens of simultaneous applications.

It should maintain a controlled pipeline of qualified opportunities.

[Clickable Prototype | Axon](https://images.openai.com/static-rsc-4/prUJq6-USyW-MQl29zz93o9Fe_P9ZgYH_rn1FPEq3W0vTYkQg5GrRWAVOGlJbkPauXQSelJD6sxGOf2l7wza6eKHgiNM3f3_8Nt8N6jJDeA4qq9rEWp2M-MZsbwEZXbZID3BoiAKrBEvof4BwOxx3p-s7zNbSuq6zLY9Zxmy3YY?purpose=inline)

[axon.dev](https://www.axon.dev/clickable-prototype?utm_source=chatgpt.com)

### **How the lock system works**

**Opportunity A**

Active pursuit

**AI Product Manager – Company A**

- Employer vacancy confirmed.
- Candidate qualification assessed.
- HR contacted.
- Candidate profile shared with permission.
- Awaiting interview decision.

**Opportunity B**

Queued

Waiting for the active opportunity to reach a decision or for the candidate's concurrency policy to allow another pursuit.

### **Opportunity state machine**

\#chatgpt-mermaid-\_r_41l\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_41l\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_41l\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_41l\_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-\_r_41l\_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_41l\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_41l\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_41l\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_41l\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_41l\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_41l\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_41l\_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_41l\_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_41l\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_41l\_ p{margin:0;}#chatgpt-mermaid-\_r_41l\_ defs [id$="-barbEnd"]{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_41l\_ g.stateGroup text{fill:rgb(83, 154, 248);stroke:none;font-size:10px;}#chatgpt-mermaid-\_r_41l\_ g.stateGroup text{fill:rgb(13, 13, 13);stroke:none;font-size:10px;}#chatgpt-mermaid-\_r_41l\_ g.stateGroup .state-title{font-weight:bolder;fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_41l\_ g.stateGroup rect{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);}#chatgpt-mermaid-\_r_41l\_ g.stateGroup line{stroke:rgb(143, 143, 143);stroke-width:1;}#chatgpt-mermaid-\_r_41l\_ .transition{stroke:rgb(143, 143, 143);stroke-width:1;fill:none;}#chatgpt-mermaid-\_r_41l\_ .stateGroup .composit{fill:transparent;border-bottom:1px;}#chatgpt-mermaid-\_r_41l\_ .stateGroup .alt-composit{fill:#e0e0e0;border-bottom:1px;}#chatgpt-mermaid-\_r_41l\_ .state-note{stroke:rgb(107, 198, 127);fill:rgb(243, 243, 243);}#chatgpt-mermaid-\_r_41l\_ .state-note text{fill:rgb(13, 13, 13);stroke:none;font-size:10px;}#chatgpt-mermaid-\_r_41l\_ .stateLabel .box{stroke:none;stroke-width:0;fill:rgb(222, 234, 251);opacity:0.5;}#chatgpt-mermaid-\_r_41l\_ .edgeLabel .label rect{fill:rgb(222, 234, 251);opacity:0.5;}#chatgpt-mermaid-\_r_41l\_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-\_r_41l\_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-\_r_41l\_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-\_r_41l\_ .edgeLabel .label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_41l\_ .label div .edgeLabel{color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_41l\_ .stateLabel text{fill:rgb(13, 13, 13);font-size:10px;font-weight:bold;}#chatgpt-mermaid-\_r_41l\_ .node circle.state-start{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_41l\_ .node .fork-join{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_41l\_ .node circle.state-end{fill:rgb(83, 154, 248);stroke:transparent;stroke-width:1.5;}#chatgpt-mermaid-\_r_41l\_ .end-state-inner{fill:transparent;stroke-width:1.5;}#chatgpt-mermaid-\_r_41l\_ .node rect{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-\_r_41l\_ .node polygon{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-\_r_41l\_ [id$="-barbEnd"]{fill:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_41l\_ .statediagram-cluster rect{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-\_r_41l\_ .cluster-label,#chatgpt-mermaid-\_r_41l\_ .nodeLabel{color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_41l\_ .statediagram-cluster rect.outer{rx:5px;ry:5px;}#chatgpt-mermaid-\_r_41l\_ .statediagram-state .divider{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-\_r_41l\_ .statediagram-state .title-state{rx:5px;ry:5px;}#chatgpt-mermaid-\_r_41l\_ .statediagram-cluster.statediagram-cluster .inner{fill:transparent;}#chatgpt-mermaid-\_r_41l\_ .statediagram-cluster.statediagram-cluster-alt .inner{fill:rgb(243, 243, 243);}#chatgpt-mermaid-\_r_41l\_ .statediagram-cluster .inner{rx:0;ry:0;}#chatgpt-mermaid-\_r_41l\_ .statediagram-state rect.basic{rx:5px;ry:5px;}#chatgpt-mermaid-\_r_41l\_ .statediagram-state rect.divider{stroke-dasharray:10,10;fill:rgb(243, 243, 243);}#chatgpt-mermaid-\_r_41l\_ .note-edge{stroke-dasharray:5;}#chatgpt-mermaid-\_r_41l\_ .statediagram-note rect{fill:rgb(243, 243, 243);stroke:rgb(107, 198, 127);stroke-width:1px;rx:0;ry:0;}#chatgpt-mermaid-\_r_41l\_ .statediagram-note rect{fill:rgb(243, 243, 243);stroke:rgb(107, 198, 127);stroke-width:1px;rx:0;ry:0;}#chatgpt-mermaid-\_r_41l\_ .statediagram-note text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_41l\_ .statediagram-note .nodeLabel{color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_41l\_ .statediagram .edgeLabel{color:red;}#chatgpt-mermaid-\_r_41l\_ [id$="-dependencyStart"],#chatgpt-mermaid-\_r_41l\_ [id$="-dependencyEnd"]{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);stroke-width:1;}#chatgpt-mermaid-\_r_41l\_ .statediagramTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].statediagram-cluster rect{fill:rgb(222, 234, 251);stroke:url(#chatgpt-mermaid-\_r_41l\_-gradient);stroke-width:1;}#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].statediagram-cluster rect.outer{rx:5px;ry:5px;filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_41l\_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_41l\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_41l\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_41l\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_41l\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_41l\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_41l\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_41l\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}DiscoveredVerifiedQualificationHR_ContactQualifiedClarificationDisqualifiedActivePursuitInterviewScheduledRejectedWithdrawnInterviewCompletedOfferHiredDeclinedReleasedNextOpportunityHR confirmsMore informationHR rejects

### **Release conditions**

An opportunity is released when:

- HR confirms the candidate does not meet requirements.
- The employer rejects the candidate.
- The vacancy is filled.
- The employer cancels the recruitment.
- The candidate withdraws.
- The candidate declines the offer.
- The opportunity becomes inactive.

The agent then updates the active pursuit and activates the next suitable opportunity.

### **One important improvement**

I would allow a small configurable number of active opportunities rather than strictly one.

For example:

- One priority interview-track opportunity.
- One secondary opportunity awaiting HR response.
- Additional verified opportunities in the queue.

This avoids losing valuable time while waiting for a recruiter who may never respond.

The candidate can still have a focused experience rather than being flooded with applications.

## **Phase 07 – Candidate representation and application submission**

Once HR confirms that the candidate can proceed, Helm takes responsibility for preparing the actual application.

[The Candidature | Jobs that fit you. Not your resume.](https://images.openai.com/static-rsc-4/KZqtnPSEW_LasTaQVFYA1jzfB_F9BAzf7x7831fSc2JuEv6Y1F4mAZLdF8SuwoH8vNTUuyP-0S0WLEtLjVskNhyBljkJYJIFVk83wblLz9nyE1nW_2pzeE6l095qV-pf7jIZIFlWHhQfk-yuKnzfGEy9KHO8m_kAOp_8bH4L1b0?purpose=inline)

[thecandidature.com](https://www.thecandidature.com/?utm_source=chatgpt.com)

### **Execution sequence**

1. Select the original verified vacancy.
2. Retrieve the candidate's verified profile.
3. Generate a role-specific CV.
4. Generate a role-specific cover letter.
5. Prepare relevant project references.
6. Prepare application question answers.
7. Validate every factual claim.
8. Identify the employer's preferred submission channel.
9. Submit through the authorized ATS, official portal or email.
10. Record submission evidence.
11. Confirm the application was received.
12. Update the recruitment pipeline.

### **The candidate should not repeatedly upload documents**

Store approved candidate documents in a secure document vault.

For every new vacancy, Helm generates a new version without altering the original.

### **Approval policy**

You can let the candidate authorize this entire class of activity in advance:

> Helm is authorized to prepare and submit my application documents to employers when the opportunity is verified, I meet the agreed criteria and the application falls within my recruitment mandate.

If the employer asks for new sensitive information, an unusual declaration or a commitment outside the approved policy, Helm pauses.

## **Phase 08 – Direct HR and department communication**

This is where your product becomes more than a job-board aggregator.

The agent should maintain a relationship with the hiring organization.

[pramitihr.ai](https://pramitihr.ai/blogs/ai-recruiter-burnout-solution?utm_source=chatgpt.com)

### **Who should Helm contact?**

Contact priority:

1. Recruiter assigned to the vacancy.
2. Talent acquisition specialist.
3. HR manager.
4. Department hiring manager.
5. Department head, when appropriate.
6. Official recruitment contact.

Avoid contacting multiple employees at the same company with duplicate messages.

### **Communication workflow**

1. Identify the appropriate hiring contact.
2. Verify their company affiliation.
3. Verify the relevance of their role.
4. Prepare a contextual introduction.
5. Share the candidate's approved CV.
6. Ask for the next recruitment step.
7. Record the message and delivery status.
8. Monitor responses.
9. Classify the response.
10. Prepare the next communication.

### **The agent should understand the conversation**

For example:

HR:

> We are interested in the candidate. Please share their updated resume and availability for an initial discussion.

Helm:

1. Generates the correct resume.
2. Retrieves the candidate's pre-approved availability.
3. Sends the document.
4. Replies with appropriate availability.
5. Requests confirmation.
6. Updates the interview workflow.

The candidate should receive a notification, not have to manage this conversation manually.

### **Follow-up policy**

| Event                            | Agent action                                |
| -------------------------------- | ------------------------------------------- |
| No reply                         | Wait according to contact policy            |
| HR requests CV                   | Share approved version                      |
| HR requests details              | Respond using verified information          |
| HR requests availability         | Offer approved time slots                   |
| HR invites interview             | Start scheduling                            |
| HR rejects                       | Record and release opportunity              |
| HR requests additional documents | Prepare and request authorization if needed |

All communications should respect the recipient's preferences, applicable laws and reasonable contact frequency.

## **Phase 09 – Interview scheduling and Google Meet coordination**

Major differentiator

The candidate should not have to exchange ten emails to arrange an interview.

[How to schedule a Google Meet meeting in Google Calendar | Android Central](https://images.openai.com/static-rsc-4/tnw8P0nh_aWebxrP3Q4mFn7opfzeBtIUhomjpOLOnRmpmugl7RYBE1AC09GhFY-ab4-h-iTHAMOGkXI156bBJ6kH3MJdJeHG3syQrWxf2yWEuS8OlPG1INZF7PI_i7xsFTL8TgDOAWwlbT_4_OG4g1knZJz9BVvWY404J3-DwUQ?purpose=inline)

[androidcentral.com](https://www.androidcentral.com/how-schedule-google-meet-meeting-google-calendar?utm_source=chatgpt.com)

### **Complete scheduling workflow**

1. HR proposes an interview.
2. Helm detects the invitation or response.
3. Helm extracts date, time and time zone.
4. Helm checks the candidate's connected calendar.
5. Helm checks the pre-approved availability window.
6. Helm proposes suitable alternatives if necessary.
7. Helm responds to HR.
8. HR confirms the appointment.
9. Helm creates the calendar event.
10. Helm creates or records the Google Meet link where authorized.
11. Helm adds the candidate and relevant HR participants.
12. Helm sends confirmation.
13. Helm schedules reminders.
14. Helm updates the interview dashboard.

### **Google Meet integration**

Use:

- Google Calendar API.
- OAuth authorization.
- Calendar event creation.
- Google Meet conference data.
- Event invitation and update handling.

The agent must not invent a Meet link. The link must come from the confirmed meeting event or HR's actual invitation.

### **Example interview card**

**Interview confirmed**

Scheduled

# **AI Product Manager**

**Example Company**

12 January 2027

11:00 AM IST

HR + Department Hiring Manager

Google Meet

**Agent preparation**

- Company research completed.
- Interviewer background researched where public.
- Job requirements analyzed.
- Candidate experience mapped.
- Mock interview prepared.

  Illustrative interview record, not a real scheduled event.

## **Phase 10 – Candidate interview preparation**

At this point, the candidate's main responsibility begins: preparing for the interview.

Helm should become a personal interview coach.

[Treina Entrevista — Simulação de Entrevistas com IA | Prototyp3](https://images.openai.com/static-rsc-4/vtwE8VsZpPgxbYF8UtjkK9RW3tjT3tSiZN2l4qIWYpv0jYxCnpGWf5yx-RF1tmhoP4OXT3JVWAgWzYHmSFnb4XNwbXM2cuBiEkGHsWSP0u3vuBq3xQS46RzmvSzdhj12L7R5gWeXPJfzYsqXmTD5Yj0nvQ6ePpqBtpZpYPHU6O8?purpose=inline)

[prototyp3.com.br](https://www.prototyp3.com.br/treina-entrevista.html?utm_source=chatgpt.com)

### **Preparation workflow**

1. Understand the company's business.
2. Understand its products and services.
3. Research the hiring department.
4. Analyze the job description.
5. Research publicly available interviewer information.
6. Identify likely interview topics.
7. Map the candidate's experience to the requirements.
8. Prepare project explanations.
9. Prepare behavioral questions.
10. Prepare technical questions.
11. Prepare product or case-study questions.
12. Run voice-based mock interviews.
13. Evaluate answers.
14. Identify weaknesses.
15. Generate an individual preparation plan.
16. Send reminders.

### **Example preparation**

For an AI Product Manager position:

- AI product lifecycle.
- Customer problem discovery.
- Product prioritization.
- Metrics and product analytics.
- AI evaluation.
- Model limitations.
- Stakeholder management.
- Banking domain knowledge.
- Technical-to-business communication.

### **Interview feedback loop**

After the interview:

1. Ask the candidate how it went.
2. Capture their feedback through voice or chat.
3. Record questions asked.
4. Identify areas where answers were weak.
5. Prepare for the next interview round.
6. Update the interview history.

The candidate participates in the interview. Helm handles everything surrounding it.

## **Phase 11 – Post-interview HR follow-up**

This is often overlooked by job-search products.

Helm should continue coordinating after the interview.

### **Workflow**

1. Record interview completion.
2. Wait for the employer's stated decision timeline.
3. Check authorized inbox.
4. Monitor HR communication.
5. Contact HR when an appropriate follow-up is due.
6. Request an update.
7. Record the response.
8. Notify the candidate.
9. Schedule the next round if selected.
10. Release the opportunity if rejected or withdrawn.

Example communication:

Hello [Recruiter's Name],

I hope you are doing well.

I am following up on behalf of [Candidate Name] regarding the recent interview for the AI Product Manager position.

Could you kindly share whether there is an update on the recruitment process or any further steps expected?

Thank you for your time.

Best regards,\
Helm AI Recruitment Assistant

The agent should use the employer's stated timeline first rather than sending unnecessary follow-ups.

## **Phase 12 – Multiple interview rounds**

If the candidate passes the first round, Helm continues the same workflow.

| Round              | Agent responsibility                           |
| ------------------ | ---------------------------------------------- |
| HR screening       | Prepare background and compensation discussion |
| Technical          | Prepare technical subjects                     |
| Department manager | Prepare role-specific scenarios                |
| Product case       | Prepare case studies                           |
| Leadership         | Prepare strategic and behavioral responses     |
| Final HR           | Prepare compensation and joining discussions   |

Helm tracks each round separately and schedules the next one.

## **Phase 13 – Offer and negotiation coordination**

[Take full control of your job search.](https://images.openai.com/static-rsc-4/RQwxtyJSioyrbsdKktmUojB0-7RY_npLSnn0Y5RsHJlhCksHNwG1HU8jgk68MBB8p4oWxrP9uVwsn-aeCAhxSGjwb4UjD23bhVWLJv4V81tVVlpkYJ_q1n8T-ZYYOvsalDSzesTaw3ykA57qSsPiLg9G02xiZ6Yni27fIPIf9es?purpose=inline)

[jobsearchgenius.ai](https://jobsearchgenius.ai/?utm_source=chatgpt.com)

When HR issues an offer:

1. Detect the offer.
2. Retrieve the original offer document.
3. Extract compensation.
4. Extract job title.
5. Extract joining date.
6. Extract work location.
7. Extract benefits.
8. Extract employment conditions.
9. Check the offer against candidate preferences.
10. Identify missing or unclear conditions.
11. Prepare negotiation suggestions.
12. Contact HR with a candidate-approved negotiation position.
13. Track the revised offer.
14. Notify the candidate.

The candidate must personally make the final decision.

Helm must not accept, decline or sign an offer on their behalf.

## **Phase 14 – Successful hiring and closure**

Final outcome

The workflow is not complete when an interview is scheduled or even when an offer is generated.

It is complete when the candidate confirms the employment outcome.

Final activities:

- Verify the final offer.
- Confirm candidate acceptance.
- Record joining date.
- Store employment outcome.
- Close the recruitment pursuit.
- Archive the relevant application and communication history.
- Update career analytics.
- Stop unnecessary follow-ups.

# **Candidate hired**

**Helm's recruitment mission completed.**

The candidate reached an employment outcome through a coordinated, evidence-backed recruitment journey.

# **4. How the agent should operate autonomously**

I recommend a continuous state-driven agent rather than a chatbot that starts a new process every time.

The central agent should maintain a recruitment mission for each candidate.

\#chatgpt-mermaid-\_r_42j\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_42j\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_42j\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_42j\_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-\_r_42j\_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_42j\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_42j\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_42j\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_42j\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_42j\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_42j\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_42j\_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_42j\_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_42j\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_42j\_ p{margin:0;}#chatgpt-mermaid-\_r_42j\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_42j\_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_42j\_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_42j\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_42j\_ .label text,#chatgpt-mermaid-\_r_42j\_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_42j\_ .node rect,#chatgpt-mermaid-\_r_42j\_ .node circle,#chatgpt-mermaid-\_r_42j\_ .node ellipse,#chatgpt-mermaid-\_r_42j\_ .node polygon,#chatgpt-mermaid-\_r_42j\_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-\_r_42j\_ .rough-node .label text,#chatgpt-mermaid-\_r_42j\_ .node .label text,#chatgpt-mermaid-\_r_42j\_ .image-shape .label,#chatgpt-mermaid-\_r_42j\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_42j\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_42j\_ .rough-node .label,#chatgpt-mermaid-\_r_42j\_ .node .label,#chatgpt-mermaid-\_r_42j\_ .image-shape .label,#chatgpt-mermaid-\_r_42j\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_42j\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_42j\_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_42j\_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_42j\_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-\_r_42j\_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-\_r_42j\_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-\_r_42j\_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-\_r_42j\_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-\_r_42j\_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-\_r_42j\_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_42j\_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_42j\_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_42j\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_42j\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_42j\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_42j\_ .icon-shape,#chatgpt-mermaid-\_r_42j\_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-\_r_42j\_ .icon-shape p,#chatgpt-mermaid-\_r_42j\_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-\_r_42j\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_42j\_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-\_r_42j\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_42j\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_42j\_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-\_r_42j\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_42j\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_42j\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_42j\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_42j\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_42j\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_42j\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_42j\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_42j\_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-\_r_42j\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_42j\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_42j\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_42j\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_42j\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_42j\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_42j\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_42j\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(0, 79, 153);}#chatgpt-mermaid-\_r_42j\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(0, 79, 153);}#chatgpt-mermaid-\_r_42j\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_42j\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_42j\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(245, 250, 255);stroke:rgb(206, 219, 229);stroke-width:1px;}#chatgpt-mermaid-\_r_42j\_ .node rect,#chatgpt-mermaid-\_r_42j\_ .node circle,#chatgpt-mermaid-\_r_42j\_ .node ellipse,#chatgpt-mermaid-\_r_42j\_ .node polygon,#chatgpt-mermaid-\_r_42j\_ .node path{fill:rgb(229, 243, 255);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_42j\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_42j\_ .mermaid-decision .label-container{fill:rgb(245, 250, 255);stroke:rgb(206, 219, 229);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_42j\_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_42j\_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_42j\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}Candidate RecruitmentMandateCandidate IntelligenceMulti-source Job DiscoveryEmployer and VacancyVerificationGenuine Opportunity?Reject and RecordCandidate QualificationContact HR / DepartmentEmployer ResponseClarify and RespondRelease OpportunityLock Active PursuitPrepare CV and ApplicationSubmit and VerifyHR Follow-upSchedule InterviewPrepare CandidateAttend InterviewHiring DecisionOffer AnalysisCandidate DecisionConfirm HiringNoYesMore InformationNot QualifiedQualified to ProceedNext RoundRejectedOfferAcceptDecline

The agent should persist its current state even when the candidate is offline.

## **5. The most important implementation difference: recruitment mission**

Instead of making the main database revolve around applications, I would make it revolve around recruitment missions and opportunities.

Recommended core entities:

| Entity                         | Purpose                                |
| ------------------------------ | -------------------------------------- |
| `js_candidate_profiles`        | Candidate identity                     |
| `js_candidate_evidence`        | Qualification evidence                 |
| `js_recruitment_mandates`      | Permissions and candidate instructions |
| `js_job_sources`               | Discovery sources                      |
| `js_opportunities`             | Potential jobs                         |
| `js_employer_verifications`    | Employer and vacancy evidence          |
| `js_hr_contacts`               | HR and hiring contacts                 |
| `js_hr_conversations`          | Communication history                  |
| `js_qualification_assessments` | Candidate suitability                  |
| `js_opportunity_pursuits`      | Active pursuit and lock                |
| `js_application_packages`      | CV and documents                       |
| `js_applications`              | Actual submissions                     |
| `js_interviews`                | Interview rounds                       |
| `js_calendar_events`           | Confirmed scheduling                   |
| `js_followup_tasks`            | Communication scheduling               |
| `js_offers`                    | Offer information                      |
| `js_recruitment_events`        | Complete audit trail                   |

### **The most important state distinction**

Don't combine these three concepts:

- `opportunity_status`: Is the job genuinely open?
- `qualification_status`: Does the employer consider the candidate eligible to proceed?
- `pursuit_status`: Is Helm actively representing the candidate for this opportunity?

They represent different facts and must be tracked independently.

# **6. Implementation roadmap for Helm**

I would change the previous ten work units to the following.

## **New implementation work units**

First release – Core recruitment engine

**WU-01 – Candidate Intelligence**

\- CV upload, parsing, enrichment, evidence and verification.

**WU-02 – Recruitment Mandate**

\- Permissions, career goals, salary, location and communication policies.

**WU-03 – Multi-source Job Intelligence**

\- Aggregate job information from JustHireMe-inspired sources, ATS feeds and company pages.

**WU-04 – Employer Verification**

\- Verify employer identity, vacancy and application channel.

**WU-05 – HR and Department Intelligence**

\- Find appropriate hiring contacts and verify their relevance.

**WU-06 – Candidate Qualification**

\- Compare evidence with mandatory requirements and obtain HR feedback.

**WU-07 – Opportunity Lock and Pursuit**

\- Manage active, queued, rejected, released and completed opportunities.

**WU-08 – Application Preparation and Submission**

\- Tailored CV, cover letter, application forms and verified submission.

Second release – Recruitment coordination

**WU-09 – Autonomous HR Communication**

\- Email, replies, follow-ups and conversation management.

**WU-10 – Interview Scheduling**

\- Availability, Google Calendar and Google Meet.

**WU-11 – Interview Preparation**

\- Company intelligence, mock interviews and voice coaching.

**WU-12 – Interview Lifecycle**

\- Multiple rounds, feedback and next-round scheduling.

**WU-13 – Offer Management**

\- Offer extraction, negotiation and candidate decisions.

Third release – Continuous intelligence

**WU-14 – Recruitment Monitoring**

\- Continuous discovery, HR response detection and opportunity recovery.

**WU-15 – Career Intelligence**

\- Improve search strategy using actual recruitment outcomes.

# **7. What makes this commercially different?**

There is a meaningful difference between selling a job-search tool and selling a candidate-side recruitment service.

| Ordinary job-search SaaS    | Your proposed product                       |
| --------------------------- | ------------------------------------------- |
| Helps find vacancies        | Identifies employer-confirmed opportunities |
| Sells job recommendations   | Provides recruitment coordination           |
| Helps create resumes        | Represents candidate qualifications         |
| Automates application forms | Manages employer communication              |
| Tracks applications         | Coordinates hiring progression              |
| Provides interview tips     | Arranges and prepares for interviews        |
| Ends after application      | Continues until employment outcome          |

I would position it as:

**Helm – Your Autonomous AI Career Representative**

One important commercial and operational consideration: Helm can promise verified processes, authorized representation and persistent follow-up. It cannot promise that employers will respond, reserve a vacancy, invite the candidate or issue an offer. Those decisions remain with employers.

You will also need clear candidate consent, AI identity disclosure, personal-data safeguards and controls on how many opportunities the agent pursues simultaneously.

# **8. My final recommendation**

I would make three things the foundation of this product:

1. **Genuine opportunity intelligence:** No fabricated jobs, no blindly trusting job boards, and no treating an old vacancy as active.
2. **Employer relationship execution:** Helm contacts the actual hiring organization, communicates professionally, obtains responses and coordinates the recruitment process.
3. **Candidate-first autonomy:** The candidate establishes a recruitment mandate once. Helm handles permitted operations and only interrupts when a genuine human decision or missing information is required.

The most valuable feature is not automatic CV submission. It is the ability to move from discovering a vacancy to establishing a real recruitment conversation with the employer.

**One final architecture recommendation:** Keep this inside your existing Helm agent, workflow engine, approval system, browser and connector infrastructure. Build a specialized recruitment domain, not another independent agent platform.&#x20;

I would now replace the previous `Domain-Plan-07-AI_Job_search_Agent-Workspace` workflow with this recruitment-mission architecture before beginning implementation. That is the right foundation for the product you are describing.