# Harbour operations

## Runtime and accounts

Use Node.js 24 LTS. Run the application, worker and management commands with the same user and database settings. SQLite defaults to data/harbour.sqlite. HARBOUR_DATA overrides the directory. DATABASE_URL selects PostgreSQL and the server creates the schema from schema.sql. Set environment variables in the process or use Node's --env-file flag consistently, including for management commands. No server configuration belongs in public/.

```sh
node manage.js owner you@example.com --totp
node manage.js admin administrator@example.com --totp
node manage.js agent colleague@example.com
node manage.js marketing editor@example.com
node manage.js analyst reviewer@example.com
node manage.js list
node manage.js reset colleague@example.com --totp
node manage.js remove colleague@example.com
```

Run only the commands you need. The generated password and optional time-based setup key appear once. Keep terminal output private. Register the key in an authenticator app using 6 digits and a 30-second period. Reset revokes sessions and replaces credentials. Reset without --totp disables the previous authenticator. Enable MFA for privileged users and synchronize the host clock.

Owner and admin manage buyer records, permissions, configuration, exports, content and listings. Only the owner can initiate external source collection from Reports. Agents can access their own assigned leads and create new records. Assign leads by entering the agent's exact account email. Marketing can publish resources. Analysts and marketing see aggregate totals, inventory, content and source history without personal buyer records. Host operators manage accounts. Sessions expire after eight hours.

## Docker Compose

```sh
docker compose up -d --build
docker compose exec app node manage.js owner you@example.com --totp
docker compose ps
docker compose exec app npm run backup
```

Visit http://127.0.0.1:3000/admin. Compose binds to loopback and keeps records and snapshots in separate volumes. Preserve those volumes during upgrades. Copy .env.example to .env for optional settings. If using a separate PostgreSQL server, configure a secure connection to a private database. Inside Compose, localhost refers to the application container.

## Optional connections

- AI_PROVIDER accepts openai, claude or deepseek. Set the corresponding OPENAI_API_KEY, ANTHROPIC_API_KEY or DEEPSEEK_API_KEY and optionally AI_MODEL. Restart the application. The Generate AI draft button appears on open files with verified contact and permission. A draft request sends selected area, property type, bedrooms, stage, timeline, financing category and full-match count. It excludes names, email, phone, exact budget and notes. Resource generation sends a selected area. Provider charges and retention policies may apply. Review the legal basis separately and check every output before use. Provider failures fall back to local rules.
- MARKET_SYNC=daily enables daily Bank of Canada Valet V39079 observations (target for the overnight rate). These observations are kept separate from leads. Review [Valet terms](https://www.bankofcanada.ca/valet/terms/) and source availability.
- LISTING_FEED must point to a trusted HTTPS endpoint you have permission to use. Set FEED_APPROVED=yes only after confirming display and import rights. INVENTORY_SYNC=daily enables scheduled refresh. The response must be a complete JSON array of up to 500 properties and at most 2 MB. Required fields are feedId (stable unique string), address, reference (public attribution), price, beds, baths, area and type. Use exact options from the property form. Optional fields are size, parking and amenities. Missing feed IDs become inactive after a valid refresh. An empty array archives all feed properties. Manual listings are preserved. No redirects, scraping or access-control workarounds are used. Do not put secrets in public attribution fields.
- WHATSAPP_NUMBER accepts an international business phone number with 8–15 digits, no plus sign. The visitor chooses whether to open WhatsApp. No automatic messages are sent.

Source refresh can also be started from Reports by the owner. The service checks for due jobs hourly. Run npm run worker for an immediate check. New enquiries get a review task due within 24 hours. Weekly review tasks are created for idle, outreach-ready files with no open tasks. Change weekly review behaviour in Settings.

## Privacy, deployment and recovery

1. Before real intake, add the brokerage's legal identity, privacy contact, consent wording and retention policy. Have the intended Ontario use reviewed for privacy, advertising, accessibility and anti-spam obligations. Keep listing permissions current. Record withdrawal promptly. Property and priority scores are aids for human review and never determine housing eligibility.
2. Use TLS and a reverse proxy with edge rate limiting. Set PUBLIC_ORIGIN to the exact browser origin including scheme and nonstandard port, without a trailing slash. Do not expose the database. The in-memory request limit sees the socket peer, which can be a shared proxy. A generic static server must never serve this repository root.
3. Keep credentials in a secret manager. Encrypt the host disk, database and backups. SQLite and PostgreSQL store TOTP secrets and buyer data. Regularly review access. Clearing a profile removes linked tasks and events. A suppression email remains after permission withdrawal to prevent accidental reactivation. Review retention of suppression records, snapshots and logs separately.
4. Run npm run backup. The private backups folder receives a JSON snapshot excluding login sessions. Secure the snapshot elsewhere under your control. Restore into an empty database with node manage.js restore PATH_TO_SNAPSHOT. Test recovery on a separate host before replacing any data.
5. Run npm test, check /api/v1/health/ready and verify login, intake, suppression and backup recovery. The system stores the workspace as a single versioned document and rewrites it within a transaction. Move to normalized tables, external queues, monitoring, pagination and distributed rate limits before high-volume deployment.

