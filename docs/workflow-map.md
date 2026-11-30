# WF02 migration map

The original graph has 49 nodes. Model and parser edges appear alongside data and failure edges below. The standalone engine uses modules, database transactions and durable jobs for these responsibilities.

| Source | Outgoing connection (type / branch → target) |
| --- | --- |
| 01 — Incoming Customer Support Request | main 0 → 02 — Workflow Configuration |
| 02 — Workflow Configuration | main 0 → 03 — Normalize & Validate Input |
| 03 — Normalize & Validate Input | main 0 → 04 — Input Valid? |
| 04 — Input Valid? | main 0 → 05 — Lookup Duplicate Tickets<br>main 1 → 04a — Respond: Validation Error (400) |
| 04a — Respond: Validation Error (400) | main 0 → 04b — Log Validation Failure |
| 04b — Log Validation Failure |  |
| 05 — Lookup Duplicate Tickets | main 0 → 05a — Detect Duplicate Ticket |
| 05a — Detect Duplicate Ticket | main 0 → 05b — Duplicate Ticket? |
| 05b — Duplicate Ticket? | main 0 → 05c — Update Duplicate Interaction<br>main 1 → 06 — Lookup Customer Record |
| 05c — Update Duplicate Interaction | main 0 → 05d — Respond: Duplicate (200) |
| 05d — Respond: Duplicate (200) | main 0 → 05e — Log Duplicate Event |
| 05e — Log Duplicate Event |  |
| 06 — Lookup Customer Record | main 0 → 06a — Lookup Customer Tickets |
| 06a — Lookup Customer Tickets | main 0 → 06b — Identify Customer |
| 06b — Identify Customer | main 0 → 07 — Prepare Classifier Input |
| 07 — Prepare Classifier Input | main 0 → 08 — AI Support Intent Classifier |
| 08 — AI Support Intent Classifier | main 0 → 09 — Validate Classification<br>main 1 → 08c — Classifier Fallback (Rules Only) |
| 08a — Classifier Chat Model | ai_languageModel 0 → 08 — AI Support Intent Classifier |
| 08b — Classifier Output Parser | ai_outputParser 0 → 08 — AI Support Intent Classifier |
| 08c — Classifier Fallback (Rules Only) | main 0 → 09 — Validate Classification |
| 09 — Validate Classification | main 0 → 10 — Knowledge Base Lookup |
| 10 — Knowledge Base Lookup | main 0 → 11 — Rank Knowledge Passages |
| 11 — Rank Knowledge Passages | main 0 → 12 — AI Support Response Generator |
| 12 — AI Support Response Generator | main 0 → 13 — Validate AI Response<br>main 1 → 12c — Response Fallback (Escalate) |
| 12a — Response Chat Model | ai_languageModel 0 → 12 — AI Support Response Generator |
| 12b — Response Output Parser | ai_outputParser 0 → 12 — AI Support Response Generator |
| 12c — Response Fallback (Escalate) | main 0 → 13 — Validate AI Response |
| 13 — Validate AI Response | main 0 → 14 — Escalation Decision |
| 14 — Escalation Decision | main 0 → 15 — Persist Ticket |
| 15 — Persist Ticket | main 0 → 16 — Upsert Customer Record (CRM Fallback)<br>main 1 → 30 — Respond: Processing Error (500) |
| 16 — Upsert Customer Record (CRM Fallback) | main 0 → 17 — Escalation Required? |
| 17 — Escalation Required? | main 0 → 18 — Compose Escalation Notice<br>main 1 → 22 — Prepare Customer Message |
| 18 — Compose Escalation Notice | main 0 → 19 — Escalation Notification Enabled? |
| 19 — Escalation Notification Enabled? | main 0 → 20 — Notify Human Support<br>main 1 → 22 — Prepare Customer Message |
| 20 — Notify Human Support | main 0 → 22 — Prepare Customer Message<br>main 1 → 21 — Flag Notification Failure |
| 21 — Flag Notification Failure | main 0 → 22 — Prepare Customer Message |
| 22 — Prepare Customer Message | main 0 → 23 — Customer Email Enabled? |
| 23 — Customer Email Enabled? | main 0 → 24 — Send Customer Email<br>main 1 → 27 — Build Final Result |
| 24 — Send Customer Email | main 0 → 26 — Update Ticket Email Status<br>main 1 → 25 — Flag Email Failure |
| 25 — Flag Email Failure | main 0 → 26 — Update Ticket Email Status |
| 26 — Update Ticket Email Status | main 0 → 27 — Build Final Result |
| 27 — Build Final Result | main 0 → 28 — Respond: Success / Escalation (200) |
| 28 — Respond: Success / Escalation (200) | main 0 → 29 — Log Analytics Event |
| 29 — Log Analytics Event |  |
| 30 — Respond: Processing Error (500) | main 0 → 31 — Log Processing Failure |
| 31 — Log Processing Failure | main 0 → 32 — Raise Error for Alerting |
| 32 — Raise Error for Alerting |  |
| Sticky Note — Overview |  |
| Sticky Note — AI Safety |  |
