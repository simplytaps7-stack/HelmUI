# Create Workflow (Playbook)

Use this to create a workflow in HelmUI (Playbooks screen). React Flow is for definition/view only; runs execute in the backend DB+worker.

## Option A — Create manually (React Flow)
1. Open **Workflows** (Playbooks).
2. Click **New**.
3. Fill **Name** and **Description**.
4. Add steps (nodes):
   - Click **Add node**.
   - For each node set **kind**, **title**, and **inputs**.
   - Kinds: `desktop`, `browser`, `api`, `script`, `file`, `condition`, `approval`.
5. Connect flow:
   - Drag node edges in React Flow. **Connect = dependency**.
   - Order should make the execution path clear (start -> ... -> end).
6. Save:
   - New playbook: click **Create playbook**.
   - Existing playbook graph change: click **Save graph as new draft** (creates a new draft version; never auto-publishes).
   - Form/version save: click **Save version** when editing an existing playbook.
7. Publish (only when ready): select version -> click **Publish vN**.
8. Run:
   - Select **Run session** for `desktop`/`browser` steps (or keep "No session" for API-only).
   - Click **Run**.
   - Watch **Run history / Run timeline** for step status, output/error, evidence, and approval state.

## Option B — Record demo to draft
1. In **Record demo -> draft playbook**.
2. Pick session or click **New desktop session** / **New browser session**.
3. (Optional) enter **Recording name**.
4. Click **Start recording**.
5. Perform the actions in the live session.
6. Click **Stop recording**.
7. Click **Generate draft**.
8. Open the generated draft playbook, review/edit steps, then **Publish vN** only when approved.

## Step input examples
Use JSON in step `inputs`.

### 1) API step (deterministic tool call)
```json
{"tool":"list_goals","input":{}}
```

### 2) Condition step
```json
{"expression":"true"}
```

### 3) Approval step
```json
{"reason":"Approve before continuing"}
```
Set `requiresApproval: true` (or use approval step kind as configured).

### 4) Browser step (visual, needs browser session)
```json
{"action":"navigate","url":"https://news.ycombinator.com"}
```
Other actions: `click`, `type`, `key`, `scroll`, `wait`, `screenshot`, etc. (with required fields like `x/y/text/key/ms`).

### 5) Desktop step (visual, needs desktop session)
```json
{"action":"open_url","url":"https://example.com"}
```
Other actions: `click`, `type`, `key`, `wait`, `wait_for`, `launch`, `bash` (only when intentionally configured).

## Example workflow (start to end)
**Name:** Open HN and capture
1. `browser` — "Open Hacker News"  
   `{"action":"navigate","url":"https://news.ycombinator.com"}`
2. `browser` — "Wait for load"  
   `{"action":"wait","ms":1000}`
3. `browser` — "Screenshot"  
   `{"action":"screenshot"}`
4. `approval` — "Approve summary"  
   `{"reason":"Approve captured page"}`
5. `api` — "List goals"  
   `{"tool":"list_goals","input":{}}`

Connect: 1->2->3->4->5. Save draft, then Run with a browser session selected.

## Run behavior (important)
- Execution is backend DB+worker (deterministic), not React Flow.
- Each step records: input, tool/action, output, status, error, started/finished time, idempotency key.
- Approval pauses run (`waiting_approval`); approve resumes same run at same pending step.
- Deny/cancel stops the run; completed steps are not rerun.
- Retry/restart reuses step idempotency key to avoid duplicate side effects.
- Successful runs can be saved as draft playbooks; publish is explicit.
