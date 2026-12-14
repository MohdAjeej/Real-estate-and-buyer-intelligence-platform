# Architecture and API

```mermaid
flowchart LR
  Visitor -->|Search and intake| HTTP
  Staff -->|Session cookie| HTTP
  HTTP --> Domain
  Domain --> Store[(SQLite or PostgreSQL)]
  Worker -->|Reviews and permitted feeds| Store
  HTTP -->|Selected fields only| AI[Optional AI provider]
  Demo -->|Local rules| Browser[(Browser storage)]
```

The browser and server share public/domain.js and public/csv.js. Server commands always revalidate input. Browser-only demo records are isolated from the API. The shared UI uses same-origin JSON. All POST requests require a matching Origin, Content-Type application/json and X-Harbour set to 1. Request bodies are limited to 512,000 bytes. Sessions use HttpOnly, SameSite Strict cookies with Secure when PUBLIC_ORIGIN is HTTPS.

| Path | Access | Purpose |
| --- | --- | --- |
| GET /api/v1/health/ready | Public | Storage readiness |
| GET /api/session | Public | Active user or null, AI availability and WhatsApp configuration |
| GET /api/public | Public | Active listings, published resources and market signals |
| POST /api/chat | Public | Local criteria extraction from text |
| POST /api/inquiries | Public | Enquiry capture with reply permission |
| POST /api/login | Public | Email, password and optional authenticator code |
| POST /api/logout | Session | Revoke the current cookie |
| GET /api/workspace | Staff | Role-filtered state and revision |
| POST /api/commands | Staff | Transactional workspace updates |
| POST /api/analyse | Authorized staff | Suggest next action by buyer id |
| POST /api/draft | Editors | Article draft for an area |
| POST /api/refresh | Owner | Refresh market or inventory by kind |
| GET /api/export.xlsx | Admin or owner | Buyer, property, task, market and source sheets |

## Commands

Read the current workspace before editing. Send the action, current revision and data in one object.

```json
{
  "revision": 3,
  "action": "stage",
  "data": { "id": "buyer-id-from-workspace", "stage": "Qualification" }
}
```

The response includes the updated db and, for a new buyer, id. On 409 preserve unsaved work, fetch the latest state and reapply changes. A 401 requires sign-in. A 403 indicates an origin or role problem. A 429 indicates a temporary rate limit.

Actions include create, edit, import, delete, stage, review, consent, note, task, toggle, shortlist, listing, availability, configure, post and publish. See public/domain.js for required fields and allowed values. Public intake requires a valid email and explicit consent. New public submissions cannot self-verify or assign a staff member. Repeated enquiries create an event without replacing the existing profile. Contact changes reset verification and permissions.

## Qualification

The default 100-point score includes purchase intent (25), GTA preference (15), budget disclosed (15), independently verified contact (15), timeline (15), home type (5), financing readiness (5) and a recent enquiry (5). Settings lets administrators change weights while keeping the sum at 100. Hot starts at 80, Warm at 60 and Needs qualification at 40. Lower scores are Low priority.

A review snapshots the hot prediction and the reviewer's verdict. The precision displayed in Reports is the proportion of reviewed hot predictions labelled qualified. There is no external validation dataset. For meaningful measurement independently label a representative sample, track sample size and false positives and audit potential bias.

Property matching separately checks budget, area, type, beds, baths, size, parking and individual comma-separated amenities. Missing buyer criteria are skipped. No stated criteria yields no score. Alternatives show unmet conditions. Recheck availability with the attributed source before sharing any property.

