---
name: lead-nurture-90day
description: Keep not-ready leads warm with stage-aware check-ins for 90 days, then recycle.
version: 1.0.0
tags: [real-estate, lead, a9]
---

# lead-nurture-90day

Workflow: **A9** · Used by: Agent / system

Keep not-ready leads warm with stage-aware check-ins for 90 days, then recycle.

## Run
`run A9 for <lead>`

## Steps (registry tools, in order)
1. lead_nurture_enroll
2. lead_followups_run (worker runs it every minute)
3. lead_recycle_eligible (B8) after 90 days dormant

## Output
Lead in nurturing with the next check-in date; dormant after day 90; recycled after 90 more days.

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
