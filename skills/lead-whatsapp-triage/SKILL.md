---
name: lead-whatsapp-triage
description: Classify an inbound reply and answer or hand off.
version: 1.0.0
tags: [real-estate, lead, inbound]
---

# lead-whatsapp-triage

Workflow: **inbound** · Used by: Agent

Classify an inbound reply and answer or hand off.

## Run
`automatic on inbound WhatsApp/email replies`

## Steps (registry tools, in order)
1. recordInbound: STOP -> opt-out
2. intent: handoff, bought_elsewhere, not_interested, viewing, info, other
3. lead_send_message in reply mode (10 replies / 24h loop cap)
4. automation rules on reply_intent

## Output
Reply sent or handed to a person; stage updated for bought elsewhere / not interested. WhatsApp sending is off until the provider is configured.

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
