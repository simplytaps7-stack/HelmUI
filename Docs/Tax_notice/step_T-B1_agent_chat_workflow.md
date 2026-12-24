# Step T-B1 (+ first part of T-B3/T-B4): chat and workflows control the tax case

Plan: `agent_workspace_implementation_plan.md` §3 T-B1, T-B3, T-B4. Approved by the user 2026-12-24 ("start on implementing", "no restriction on approval").

## Scope done
- **Real-estate tools off.** `lead_*`, `deal_*`, `viewing_*`, `report_ai_vs_human`, `report_source_roi` are removed from the agent registry (`routes/agent-tools.ts`). Chat no longer runs lead commands or installs the lead playbook catalog (`routes/chat-v1.ts`).
- **Tax agent tools** (`TAX_TOOLS` in `routes/tax-notices.ts`, registered in the agent registry). They run the same case steps as the case screen, under the caller's firm role, and write every step to the case timeline as "<user> · via Helm agent":
  - `tax_list_notices` (filter, due within N days), `tax_case_status` (facts, gaps, draft state, recent activity, next step)
  - `tax_find_evidence` (WU-04/05), `tax_investigate` (WU-07..09), `tax_draft_reply` (WU-11..13, still blocked until the strategy is validated)
  - `tax_validate_strategy`: only with an approved `workflow.approval` action; otherwise 403 `approval_required`. Chat cannot call it on its own.
  - CA decisions (approve & lock, return, verify law, submission) stay on the case screen only.
- **"Tax notice reply" playbook** installed per user (on the Workflow page and on chat `run …`): find evidence → investigate → **CA approval step** (Activity) → strategy validated → AI draft with rule check. Run it from chat: `run Tax notice reply NTC-2026-0148`.
- **Sidebar:** Assistant group starts with ◉ Chat, ◷ Activity (count of approvals waiting), ⌘ Workflow.

## Not done yet (next slices)
- T-B1 rest: per-firm tool allow-list table, token/cost per case, memory injected into agent tool choice.
- T-B2/T-F3: activity feed API per case (today the case timeline holds the agent's steps); T-F4: Workflow tab inside a case.
- §9 restaurant items, Section 40A(3), reconciliation tables; T-B5..T-B8 and T-F5..T-F7.
