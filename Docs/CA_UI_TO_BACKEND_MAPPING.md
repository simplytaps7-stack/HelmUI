# CA UI to Backend Mapping (complete frontend replacement)

All routes are existing backend contracts unless marked "additive (future)". Frontend must not require backend rewrites.

## Core
| CA UI | Backend | Notes |
|---|---|---|
| Login (Google/dev), logout, session | `GET/POST /v1/auth/*` | Cookie session; no token in localStorage. |
| Current user/profile/preferences | `GET/PATCH /v1/me`, `GET/PATCH /v1/agent/identity` | Role/workspace preference from existing user/preferences. |
| Workspace summary/counts | `GET /v1/workspace/summary` | Badges for pending approvals/tasks/notifications. |
| Global search | `GET /v1/search*` (existing search routes) | Search cases/files/messages as supported. |

## Notice cases
| CA UI | Backend | Notes |
|---|---|---|
| Notices list/detail/create/update | `GET/POST/PATCH /v1/tasks*`, `GET /v1/tasks/:id/events` | Case = task `kind=notice_case`; metadata holds notice fields. |
| Case chat thread | `GET/POST /v1/threads*`, messages endpoints | One main case thread per notice case. |
| Case AI run / draft / analysis | `POST /v1/chat/runs` (SSE), `/v1/chat/*` | Case context passed as prompt + linked task/thread/file IDs. |
| Case activity/audit timeline | `GET /v1/activity*`, task events, action audits | Render unified timeline in UI. |

## Documents / evidence
| CA UI | Backend | Notes |
|---|---|---|
| Upload notice/evidence/ack | `POST /v1/files/upload` (+ existing file endpoints) | Metadata: caseId, issueId, evidenceStatus, version, annexureNo. |
| List/download/preview file | `GET /v1/files/*` | Use signed/content endpoints as implemented. |
| OCR/extraction/document processing | existing OCR/document job routes/workers | Show job status; extracted fields editable in case metadata. |
| Evidence search | existing search/evidence endpoints | Link evidence to issues/response paragraphs. |

## Review / approval / submission
| CA UI | Backend | Notes |
|---|---|---|
| Approval queue/detail/approve/deny | `GET/POST /v1/actions*`, approve/deny endpoints | Mandatory gate; hash/expiry/idempotent/audit preserved. |
| Workflow approvals | workflow run/approval endpoints | Step-level approval for external side effects. |
| Submission/ack record | action result + file upload + activity/task metadata | "Submitted" only when confirmation reference/file exists. |
| Audit export/view | activity/action audit/workflow events | Read-only UI. |

## Workflows / harness / ops
| CA UI | Backend | Notes |
|---|---|---|
| Workflows/playbooks/run history | `/v1/playbooks*`, `/v1/workflow-runs*`, recordings | Reuse existing engine; CA catalog content only. |
| Skills/procedure skills/Harness2 | `/v1/skills*`, `/v1/procedure-skills*`, jobs/runs | Admin/ops surface; preserve behavior. |
| Browser sessions | `/v1/browser/sessions*` + browser worker | Evidence capture/portal assist; no secrets to client. |
| Desktop sessions | `/v1/computer/sessions*` + KDE control | Controlled desktop actions. |
| Connections (Gmail/Calendar/Composio) | `/v1/connections*`, mail/calendar routes | Existing OAuth/connect/sync flows. |
| Notifications | `/v1/notifications*`, push subscription endpoints | In-app + web push. |
| Calendar | `/v1/calendar*` | Deadlines/hearings/internal milestones. |
| Jobs/admin | `/v1/jobs*` where exposed | Ops visibility only. |

## CA-specific fields (stored in existing extensible fields)
- Case: noticeId, DIN/reference, taxCategory, authority, taxpayerName, GSTIN/PAN, noticeType, section/rule, period, issue/service/deadline dates, amount, status, owner/reviewer/assignee.
- Issue: issueId, observation, facts, infoRequested, evidenceRequired, owner, dueDate, status.
- Evidence: fileId, issueId, category, receivedFrom, validationStatus, version, annexureNo.
- Approval package: actionId, responseVersion, fileIds, hash, approver, approvedAt, comments.
- Submission: channel, reference, submittedBy, submittedAt, ackFileId, status.

## Requirement template pack (urgent scrutiny checklist)
| CA UI | Backend | Notes |
|---|---|---|
| Apply template / auto-create requirements | POST/PATCH /v1/tasks* (case task plan/state) | Instantiate Docs/ca-tax/ADDITIONAL_WORKFLOW_URGENT_NOTICE.md rows as issue/requirement items with owner, due date, evidence slots, review status. |
| Mark NA with reason | case task state/metadata | "Not Applicable" requires explicit reason; blocks completion if missing. |
| Reconciliation working papers | files + task state + approvals | Items #10/#14/#16 require CA-validated reconciliation evidence before approval/submission. |
| Evidence completeness gate | tasks/actions/activity | No final approval/submission while mandatory items unresolved or unjustified NA. |


No new backend required for P0 if case data uses task/thread/file/action/workflow metadata consistently. New tables/endpoints are additive only when P0 metadata becomes insufficient.
