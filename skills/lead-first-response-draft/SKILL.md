---
name: lead-first-response-draft
description: Write a channel-safe first response from the lead's context.
version: 1.0.0
tags: [real-estate, lead, a1]
---

# lead-first-response-draft

Workflow: **A1** · Used by: Agent

Write a channel-safe first response from the lead's context.

## Run
`run A1 ...  (step: First response)`

## Steps (registry tools, in order)
1. lead_resolve or lead_capture
2. lead_missing_questions (ask what is missing)
3. lead_send_message (guardrailed; includes the AI disclosure line)

## Output
One short message: thanks, one relevant option or question, how to opt out.

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
