# Lead Module — Index

## Goal
Build Helm as an **AI Sales Workforce for real-estate developers/brokerages** (not another CRM): revenue recovery + sales conversion, with human approval for external actions.

## MVP (start here)
1. **AI lead response + qualification** (speed-to-lead, true-lead gate).
2. **Automated follow-up + lead recycling** (no lead dropped).
3. **Sales pipeline + AI vs human performance** (measurable ROI).

## Documents
- `broker/lead_journey.md` — Broker/Principal view: rules, routing, SLA, dashboards, ROI/control.
- `agent/lead_journey.md` — Agent view: daily execution, qualification checklist, follow-up, close.

## Shared definitions
- **True lead:** reachable contact + intent + budget + area/type + timeline + owner + next action.
- **Stages (canonical, implemented M1):** new, contacting, contacted, qualified, nurturing, viewing, offer, closing, won, lost, dormant. Priority and contact state are separate fields. Full model: `lead_chat.md` §1.1.
- **Non-negotiables:** no lead without owner; no active lead without next action; no lost without reason; external sends are autonomous behind automatic guardrails (Autonomy policy v2, 2026-12-20; see `lead_chat.md` §1).
