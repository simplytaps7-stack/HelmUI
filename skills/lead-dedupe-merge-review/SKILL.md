---
name: lead-dedupe-merge-review
description: Find duplicates and merge them softly with an undo.
version: 1.0.0
tags: [real-estate, lead, b15]
---

# lead-dedupe-merge-review

Workflow: **B15** · Used by: Broker

Find duplicates and merge them softly with an undo.

## Run
`run B15, then merge <id> into <id>; undo with unmerge <id>`

## Steps (registry tools, in order)
1. lead_duplicates_scan (same email, phone or name; merges nothing)
2. lead_merge (copies missing fields, closes the duplicate as merged; owner only)
3. lead_unmerge

## Output
Merge plans with the exact command; merged lead keeps a snapshot for undo.

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
