---
name: lead-voice-qualification
description: Call script and qualification capture for phone calls made by a person.
version: 1.0.0
tags: [real-estate, lead, voice]
---

# lead-voice-qualification

Workflow: **voice** · Used by: Agent / voice

Call script and qualification capture for phone calls made by a person.

## Run
`run A2 for <lead> (after the call, record answers on the lead)`

## Steps (registry tools, in order)
1. lead_missing_questions (the call script = the missing questions)
2. lead_qualify with the call notes as message
3. lead_set_next_action

## Output
Qualification fields filled from the call notes. Helm does not place calls itself (no voice provider).

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
