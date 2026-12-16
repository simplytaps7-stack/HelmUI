# Helm Workflow Architecture Correction

You don't need to rebuild Helm. You need to correct **how workflows are defined, executed and recorded**.

Based on the repository inspection, these are the changes I would make.

## 1. Seven corrections needed

### 1. Separate Task, Workflow and Action (Critical)
Currently, these concepts are mixed.

Make them separate:
- **Task:** What the user wants done.
- **Workflow:** Reusable instructions for accomplishing it.
- **Action:** An individual operation, such as sending an email.
- **Workflow Run:** One actual execution of a workflow.

### 2. Separate React Flow from execution (Critical)
React Flow should define and display workflows. It should not be responsible for running them.

Create a separate execution runtime that reads the workflow definition and executes each step.

### 3. Implement real step execution (Critical)
Your inspected task-creation route creates predefined steps, but does not demonstrate actual execution of those steps.

Each step needs:
- Input
- Action/tool
- Output
- Status
- Error handling
- Execution timestamp

### 4. Fix approval and resume (Critical)
When Helm requests approval, execution must pause.

After approval:
- Resume from the pending step.
- Do not restart the workflow.
- Do not repeat completed actions.
- Record the approval decision.

### 5. Add persistent execution state (Important)
Store workflow progress in the database.

Suggested states:
`queued -> running -> waiting_approval -> running -> completed`

Also support `failed`, `cancelled` and `waiting_input`.

### 6. Separate memory from execution state (Important)
Memory should store user preferences, useful facts and relevant past context.

Execution state should store active workflow steps, tool results, approvals and recovery information.

Never load every historical workflow into the agent's context.

### 7. Add reusable workflow templates (Important)
A successful workflow should be saved as a reusable template or skill.

Future executions should use the saved steps and invoke the LLM only where reasoning is actually necessary.

## 2. The architecture I recommend

Keep one Helm agent. Separate its responsibilities like this:

- **Helm Agent** - Voice · Chat · Intent · Memory
- **Workflow Router** - Select an existing workflow or create a new execution plan
- **Workflow Definition** - React Flow editor · Steps · Conditions · Connections
- **Execution Runtime** - Run · Pause · Resume · Retry · Recover
- **Tool Executor** - Email, browser, files, desktop
- **Approval Service** - Human decisions and permissions
- **Execution Database & History** - Persistent state · Events · Evidence · Results

## 3. What technology should you use?

| Technology | Responsibility |
| --- | --- |
| React Flow | Workflow visual editor |
| Your existing agent | Understand and plan requests |
| Your existing tools | Execute individual operations |
| Temporal | Durable execution, retry, pause, resume and recovery |
| LangGraph | Optional stateful LLM reasoning |
| CopilotKit | Chat and interactive frontend experience |
| Database | Workflow definitions, runs, steps and events |

My recommendation: **React Flow + your existing agent/tools + Temporal + your existing database.**

Don't introduce another agent framework just to solve workflow execution.

## 4. The most important correction: how a workflow step works

Every step should have a defined contract.

For example:

**Step: Send follow-up email**

| Field | Example |
| --- | --- |
| Step ID | `send_email_04` |
| Type | Tool action |
| Tool | `send_email` |
| Input | Recipient, subject, body |
| Approval | Required |
| Success output | Provider message ID |
| Failure | Retry or report failure |
| Idempotency | Unique execution/action key |

**Execution behaviour**
1. Prepare the email.
2. Save the pending approval.
3. Pause execution.
4. User approves.
5. Execute the send action once.
6. Save the result and continue.

This contract is much more important than how attractive your workflow graph looks.

## 5. What I would tell Kilo Code to do first

Don't ask it to rewrite Helm. Give it this instruction:

```text
# Helm Workflow Architecture Correction

Audit the existing HelmUI codebase before making changes.

## Objective

Separate workflow definitions, user tasks, individual actions and workflow executions without replacing the existing Helm agent or rebuilding the application.

## Requirements

1. Identify existing implementations of AgentTask, ActionProposal, TaskStep, RunEvent, React Flow, tool execution, approval handling and database persistence.
2. Define separate entities:
   - WorkflowDefinition
   - WorkflowVersion
   - WorkflowRun
   - WorkflowStepRun
   - WorkflowEvent
   - ApprovalRequest
3. Keep React Flow as the workflow editor and visualisation layer. It must not be the execution runtime.
4. Implement a deterministic execution runtime that:
   - Reads a versioned workflow definition.
   - Executes steps in the defined order.
   - Supports conditional branches.
   - Stores step inputs and outputs.
   - Supports pause, resume, retry, cancellation and recovery.
   - Prevents duplicate execution of completed external actions.
5. Integrate the existing ActionProposal approval mechanism with workflow execution. An approval must pause the run and resume from the pending step after approval.
6. Persist workflow and execution state in the database. Do not rely on frontend state for execution correctness.
7. Keep user memory separate from workflow execution state.
8. Reuse the existing agent, tools, UI, database and components wherever possible.
9. Assess Temporal integration for durable long-running workflows. Do not add LangGraph or another agent framework without demonstrating a concrete requirement.
10. Add automated tests for:
- Successful workflow execution.
- Approval pause and resume.
- Failure and retry.
- Application restart and recovery.
- Duplicate-action prevention.
- Workflow version changes during active execution.

## Deliverables

First provide:
- Existing architecture map.
- Files that should remain unchanged.
- Files requiring modification.
- New files required.
- Database migration plan.
- Execution lifecycle diagram.
- Implementation plan in small, independently testable steps.

Do not modify code until this audit and implementation plan are reviewed.
```

**My advice:** implement corrections 1-5 first. Then test one real workflow end-to-end, including application restart during approval. Once that works reliably, expand the workflow catalogue. That will give Helm a proper foundation rather than just a visual workflow builder.

---

For Helm, I recommend implementing the missing capabilities in a controlled sequence. Each step should be completed, tested and reviewed before moving to the next.

**Important:** Preserve your existing DB + Worker, React Flow, tool registry, approvals and playbook system. We are extending Helm, not rebuilding it.

# **Helm implementation plan**



Existing architecture retained

Build in sequence



## **Step 0 — Establish the current baseline**

**Objective:** Confirm exactly what works before changing anything.

Instructions for Kilo Code:

# Step 0 — Helm Architecture Baseline Audit

Inspect the entire existing HelmUI repository.

Focus on:

- Chat-to-tool execution path.
- Agent tool registry and tool dispatch.
- DB + Worker architecture.
- Workflow run and step execution.
- Approval and pause/resume implementation.
- React Flow designer and execution visualization.
- Browser and desktop execution.
- Recording-to-playbook conversion.
- Memory and conversation persistence.

Tasks:

1. Trace the actual execution path from user message to tool execution.
2. Identify which components are implemented, partially implemented, planned or missing.
3. Identify duplicated services and overlapping execution responsibilities.
4. Identify existing APIs, database tables, workers and event models.
5. Identify existing tests and missing integration tests.

Do not modify code.

Deliver:

- Current architecture diagram.
- Existing component inventory.
- Missing capability inventory.
- Dependency map.
- Recommended implementation order.

Use the existing project documentation as the source of truth. Do not modify locked documents without approval.

**Completion condition:** You understand the actual code path, not just the documentation.

## **Step 1 — Make the existing execution engine reliable**

**Objective:** Ensure workflows survive worker crashes and retries without accidentally repeating external actions.

Build:

1. Worker heartbeat and job lease.
2. Stale-running-job detection.
3. Safe recovery of abandoned jobs.
4. Per-action idempotency for browser and desktop operations where supported.
5. Duplicate job prevention.
6. Concurrent execution protection.
7. Recovery and reconciliation after uncertain external outcomes.

Test these scenarios:

- Worker crashes before executing an action.
- Worker crashes after executing an action but before recording success.
- Worker restarts during a workflow.
- Same job is delivered twice.
- User approves an action while the worker restarts.

# Step 1 — Execution Reliability

Improve the existing Helm DB + Worker execution engine.

Do not replace it.

Implement:

- Worker heartbeat and job leases.
- Stale job recovery.
- Duplicate execution protection.
- Idempotency for external side effects.
- Safe retry and reconciliation.
- Concurrent run protection.
- Crash recovery for workflow steps.

Important:\
Never assume an external action failed merely because its result was not persisted. Support an unknown/reconciliation state when the outcome cannot be determined safely.

Preserve existing workflow APIs, approval behavior and execution history wherever possible.

Add automated tests for crashes, retries, duplicate jobs, concurrent workers and restart recovery.

Do not add Temporal or LangGraph.

Deliver a reliability report and test results before considering this step complete.

**Completion condition:** All recovery tests pass, including uncertain external outcomes.

## **Step 2 — Build the autonomous agent runtime**

Most important new feature

This is the main missing capability.

Your agent must be able to take an objective and decide what action to perform next.

User objective

Load relevant context and permissions

LLM decides next action

Existing tool registry and permission checks

Existing worker executes action

Observe result and update task state

**Decide the next action or finish**

Build the following:

- Agent runtime loop.
- Task state persistence.
- LLM tool selection.
- Tool execution and result observation.
- Maximum iteration and token limits.
- Timeout and cancellation.
- Error handling and recovery.
- Completion verification.

Do not make a separate tool registry or duplicate the existing worker.

# Step 2 — Autonomous Agent Runtime

Build a general-purpose autonomous execution loop on top of Helm's existing tool registry and DB + Worker infrastructure.

The runtime must support:

1. Receiving a user objective.
2. Loading relevant task context and permissions.
3. Asking the LLM to select the next action.
4. Validating the proposed action.
5. Dispatching it through existing tools and execution services.
6. Collecting the result.
7. Returning the result to the agent for its next decision.
8. Repeating until completed, failed, blocked or cancelled.

Requirements:

- Persist every reasoning cycle's actionable state, selected tool, inputs, result and status.
- Support restart recovery.
- Support pause, resume and cancellation.
- Apply iteration, time and token budgets.
- Prevent uncontrolled loops.
- Verify task completion rather than trusting the model's final message.
- Keep approval and security checks mandatory.
- Use existing tool schemas and execution adapters.
- Keep sensitive credentials outside model context.

Do not add LangGraph, Temporal or a second agent framework.

First design the runtime state machine and data model. Then implement in small tested stages.

Do not modify unrelated UI or workflow functionality.

**Completion condition:** Helm can complete a multi-step task without the user specifying every individual step.

## **Step 3 — Build unified approval and security**

Your existing approval functionality should be reused and extended.

Build:

- One approval policy service.
- Shared permission evaluation.
- Exact action and parameter binding.
- Approval expiration.
- Approve, reject, pause, resume and cancel.
- Audit records.
- Re-approval if approved parameters change.

Example:

| Agent action           | Expected behavior                                      |
| ---------------------- | ------------------------------------------------------ |
| Search websites        | Automatic                                              |
| Read permitted files   | Automatic                                              |
| Prepare email draft    | Automatic                                              |
| Send email             | Approval                                               |
| Delete important files | Approval                                               |
| Transfer money         | Block or require explicit high-assurance authorization |

# Step 3 — Unified Approval and Security

Inspect existing approval implementations before modifying them.

Extend the existing approval infrastructure so deterministic workflows and autonomous tasks use the same authorization service.

Requirements:

- Central permission policy evaluation.
- Tool-level and action-level risk classification.
- Exact parameter binding for approvals.
- Approval expiry and invalidation.
- Approve, reject, pause, resume and cancel.
- Immutable audit history.
- Re-approval whenever approved action parameters change.
- Deny-by-default for unknown or unauthorized actions.

Never allow the LLM to bypass approval or permission checks.

Reuse existing approval tables and APIs where appropriate. Avoid duplicate approval systems.

Add integration tests for both deterministic and autonomous execution.

**Completion condition:** Both execution types enforce identical security policies.

## **Step 4 — Build the execution router**

Now Helm needs to understand which execution model should handle a task.

| Example                                                    | Mode          |
| ---------------------------------------------------------- | ------------- |
| Follow a fixed five-step procedure                         | Deterministic |
| Research and prepare a report                              | Autonomous    |
| Research leads, then execute a predefined outreach process | Hybrid        |

Build:

- Execution mode definitions.
- Mode selection logic.
- Explicit user override.
- Policy-based restrictions.
- Workflow invocation from autonomous tasks.
- Autonomous handling of workflow exceptions.

# Step 4 — Execution Router

Create an execution router that supports three modes:

1. Deterministic.
2. Autonomous.
3. Hybrid.

The router should inspect the task objective, available workflows, tool capabilities, user instructions and security constraints.

Requirements:

- Allow the user to specify the execution mode.
- Provide a default mode-selection strategy.
- Let autonomous agents invoke existing deterministic playbooks.
- Allow hybrid execution to return to the autonomous agent after a workflow completes or fails.
- Persist the selected mode and execution transitions.
- Never allow mode selection to bypass authorization.
- Support fallback only when permitted by policy.

Do not duplicate the deterministic workflow engine.

First implement explicit mode selection. Add automatic mode selection only after testing.

**Completion condition:** One user task can invoke the correct execution model and transition safely between them.

## **Step 5 — Extend React Flow for autonomous execution**

Keep your existing workflow designer.

Add a separate live execution view for autonomous tasks.

It should show:

- Actual actions chosen by the agent.
- Current execution status.
- Tool names.
- Action inputs and outputs, with sensitive values redacted.
- Approval requests.
- Errors and retries.
- Workflow invocations.
- Final completion status.

Do not invent a predefined graph for an autonomous task.

# Step 5 — Autonomous Execution Visualization

Extend the existing React Flow functionality.

Preserve the current deterministic workflow designer.

Add a separate autonomous execution visualization that renders actual execution events from the backend.

Requirements:

- Show dynamically selected agent actions.
- Show completed, running, failed and skipped actions.
- Display approval states.
- Display workflow invocations.
- Show safe, redacted tool inputs and outputs.
- Support execution history and replay of recorded events.
- Update the view from persisted backend events.
- Recover the visual state after page refresh.

Do not make React Flow responsible for executing actions.

The backend remains the source of truth for execution state.

**Completion condition:** Users can observe what the autonomous agent actually did.

## **Step 6 — Build the reusable skills system**

You already have draft playbooks and recording conversion. Extend them rather than starting again.

Build:

1. Detect reusable successful procedures.
2. Extract steps and required inputs.
3. Create a draft skill.
4. Validate each step.
5. Test it in a controlled environment.
6. Require approval before publishing.
7. Version skills.
8. Reuse skills through the existing workflow engine.

Also distinguish a skill from a workflow:

- **Skill:** Reusable instructions, knowledge and tool-use procedure.
- **Workflow:** Executable, structured sequence with explicit steps and conditions.

# Step 6 — Agent Skills and Reuse

Extend Helm's existing playbook and recording system.

Build a reusable skills layer.

Requirements:

- Identify reusable procedures from successful task executions.
- Generate draft skills with descriptions, inputs, prerequisites and tool requirements.
- Validate generated skills.
- Test skills in a controlled environment.
- Require human approval before publishing.
- Support skill versioning, rollback and deactivation.
- Record provenance linking a skill to its source execution.
- Allow the agent to discover and reuse approved skills.
- Track success and failure rates.

Keep skills distinct from deterministic workflows. A skill can guide the agent; a workflow executes a defined sequence.

Do not automatically publish unverified procedures.

**Completion condition:** Helm can safely reuse a previously validated procedure instead of reasoning through everything again.

## **Step 7 — Integrate hybrid execution**

This is where the architecture becomes useful as one system.

Example:

User asks:

"Find 20 potential customers, research their companies, prepare personalized emails and send them after my approval."

1. **Autonomous agent**

   Finds and researches potential customers.
2. **Deterministic workflow**

   Validates and structures customer information.
3. **Autonomous agent**

   Creates personalized email drafts.
4. **Approval service**

   Requests permission to send.
5. **Deterministic workflow**

   Sends approved emails and records results.
6. **Autonomous agent**

   Summarizes the outcome and handles exceptions.

# Step 7 — Hybrid Execution Integration

Integrate the deterministic workflow engine, autonomous agent runtime, execution router, shared approval service and skills system.

Test complete tasks that move between autonomous and deterministic execution.

Requirements:

- Autonomous agent can invoke an approved deterministic workflow.
- Workflow results return to the agent as structured observations.
- Workflow failures can be handled by the agent within policy limits.
- Approval pauses and resumes the correct execution context.
- Cancellation propagates to active child executions where safe.
- All transitions are persisted and auditable.
- Restart recovery restores the complete task state.
- Prevent duplicate external side effects during transitions.

Create end-to-end tests for research, workflow invocation, approval, resume, failure and completion.

Do not introduce another orchestration engine unless the existing architecture demonstrably cannot meet these requirements.

**Completion condition:** A single task can safely move between autonomous and deterministic execution.

# **Final testing and release gate**

Do not consider Helm's autonomous architecture complete until these tests pass.

**Helm release checklist**

# **0/12**

A deterministic workflow survives a worker restart.

An autonomous task completes a multi-step objective.

The agent can inspect tool results and choose its next action.

Unauthorized actions are blocked.

Approval pauses and resumes execution correctly.

Changed action parameters invalidate previous approval.

A hybrid task invokes a deterministic workflow.

Workflow failures return to the autonomous agent safely.

Previously approved skills can be reused.

Execution history survives refresh and restart.

Duplicate external side effects are prevented or reconciled.

Task cancellation stops further actions.

# **What not to implement yet**

| Technology             | Decision         |
| ---------------------- | ---------------- |
| React Flow             | Keep             |
| Existing DB + Worker   | Keep and improve |
| Existing tool registry | Extend           |
| Existing approvals     | Extend           |
| LangGraph              | Don't add yet    |
| Temporal               | Don't add yet    |
| New workflow engine    | Don't build      |
| New tool registry      | Don't build      |

**My strongest recommendation:** Start with Step 0, then Step 1. Do not ask Kilo Code to implement all seven steps in one instruction. Each step should produce an architecture report, code changes, tests and a completion report before you approve the next step.

This approach protects the work you've already done and gives Helm a path toward a genuinely autonomous personal agent.

## DDM workflow status (future plan — not now)

DDM (digital document) workflow completion is deferred. Do not start/build these now unless explicitly approved; domain-branch work can continue independently.

| # | DDM workflow | Current status |
|---|---|---|
| 1 | Document Intake & Upload | Complete / signed off |
| 2 | Technical Document Detection | Complete / signed off |
| 3 | Information Extraction | Partial / in progress |
| 4 | Document Search & Retrieval | Not complete |
| 5 | Document Comparison | Not verified |
| 6 | Data Validation | Not verified |
| 7 | Data Reconciliation | Not verified |
| 8 | Research & Source Verification | Not verified |
| 9 | Exception Detection | Not verified |
| 10 | Evidence Collection & Audit Trail | Not verified |

**What is left (future):** finish WF3 real scanned-PDF E2E + remaining extraction; complete WF4 search/retrieval; implement/verify WF5 comparison, WF6 validation, WF7 reconciliation, WF8 research/source verification, WF9 exception detection, WF10 evidence collection/audit trail; record evidence and obtain required sign-off before marking complete.
