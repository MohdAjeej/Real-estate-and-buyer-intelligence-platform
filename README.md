# Harbour · Toronto real estate and buyer intelligence

**[Open the premium Next.js website and setup guide](premium/README.md)** · [Browse the new source](premium/) · [Implementation and test status](premium/TASKS.md)

The new website lives in `premium/`. Run its commands there. The instructions below cover the earlier standalone Harbour app. Keep their databases separate.

[Download the complete source ZIP](https://github.com/MohdAjeej/Real-estate-and-buyer-intelligence-platform/archive/refs/heads/main.zip) · [Operations](docs/OPERATIONS.md) · [API and architecture](docs/API.md)

Harbour is a working small-team rebuild with a Toronto home search, permission-based enquiry capture, a CRM and optional AI drafting. It starts with no buyers, accounts or property listings.

## Try the demo without a password

1. Extract the whole ZIP. Keep the **public** folder beside **index.html**.
2. Open **index.html** in a modern browser and click **Open demo**. If your browser blocks local files, start the app below and visit [the demo](http://127.0.0.1:3000/demo).
3. Click **Start my search** on the public page to submit a test enquiry. Open the buyer in the demo. Try the permissions dialog, property entry and matching, then move the file on the pipeline.

Only use test details in the demo. It keeps changes in your browser where supported. Clear demo removes the records. It never signs you into the server or imports demo records into a live workspace.

## Run the full application with PostgreSQL

The server, account commands and background worker require PostgreSQL. The standalone demo is separate and stores only browser data.

### Docker Compose

1. Copy `.env.example` to `.env`. Set `POSTGRES_PASSWORD` and `HARBOUR_DB_PASSWORD` to different, long random values. Keep this file private.
2. Run the commands below from the project directory. Replace the example email with your own. **Upgrading from SQLite?** [Import your old workspace](docs/OPERATIONS.md#moving-an-existing-workspace) before creating any accounts.

```sh
docker compose up -d --build
docker compose exec app node manage.js owner you@example.com
```

Compose starts PostgreSQL 17 on its internal network and stores the database in a persistent volume. The app uses a separate, non-superuser role.

### Existing PostgreSQL server

Install Node.js 24 LTS and provide `DATABASE_URL` in a private `.env` file or the shell environment. Use a dedicated database and a role allowed to create tables in its schema. A typical connection string takes the form `postgresql://USER:PASSWORD@HOST:5432/harbour`. See [connection and test settings](docs/OPERATIONS.md#postgresql-configuration).

```sh
npm ci
node manage.js owner you@example.com
npm start
```

Save the generated password shown in the terminal. Visit [the website](http://127.0.0.1:3000/) or [the agent workspace](http://127.0.0.1:3000/admin). Leave the authenticator field blank unless you set up two-factor authentication. No password is included in this repository. The server listens locally by default.

## Included

- Original Toronto illustration, searchable inventory, saved-home comparison, local keyword assistant, mortgage calculator, buyer guide, consultation and viewing requests.
- Intake with campaign tracking, consent history, duplicate detection, suppression, contact verification and purpose-specific access. Appointment requests require agent confirmation.
- Five staff roles, optional TOTP, password hashing, server-side sessions, owner account tools, activity logs and backups.
- Buyer directory, lead assignment, stage history, 12-stage drag-and-drop pipeline, notes, tasks, review reminders and property shortlists.
- Configurable buyer priority, manual validation, measured precision on reviewed high-scoring files and property matching with explicit trade-offs.
- CSV import and export, Excel workbook, campaign and area reports, approved JSON inventory feed, Bank of Canada rate observations and optional WhatsApp contact link.
- Local recommendations, optional OpenAI / Claude / DeepSeek drafts, and a review step before articles appear in the public guide.
- PostgreSQL persistence, Docker configuration and a scheduled worker. The shared application needs a running Node server. GitHub hosts the source.

## Scope

This version targets a single team. It does not provide a licensed MLS subscription, general-purpose web scraping, social account synchronization, outbound marketing, generated videos, live calendar confirmations or an interactive demand map. The search assistant extracts keywords locally. No AI request is made unless a configured provider is invoked. There is no claim of independently validated 80% precision. See [deployment and privacy checks](docs/OPERATIONS.md) before collecting real personal information.
