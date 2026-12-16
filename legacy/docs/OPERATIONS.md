# Harbour operations

## PostgreSQL configuration

Harbour uses PostgreSQL for all shared application data. The server, CLI and worker load `.env` from the current working directory. Shell variables take precedence. The app uses `DATABASE_URL` first. Alternatively set `PGHOST`, `PGDATABASE` and `PGUSER`, with `PGPASSWORD` and `PGPORT` as appropriate. If neither configuration is present, startup fails. Use a private connection with certificate verification when connecting over a network. Percent-encode reserved characters in connection URLs.

Use Node.js 24 LTS. Point all processes at the same dedicated database. Give the app role connection rights plus USAGE and CREATE on its schema. On startup the app automatically applies `schema.sql` in a transaction. An advisory lock serializes first-time startup. Existing Harbour PostgreSQL installations retain the `harbour_v1` JSONB table. A row lock protects concurrent writes. Run only one scheduled worker per database.

Run `npm test` to check the local rules. For the complete test suite, set `TEST_DATABASE_URL` to a separate PostgreSQL test database with permission to create schemas. Tests create unique temporary schemas, then drop only those schemas. The PostgreSQL integration tests are skipped when this setting is absent. Never use production credentials for testing.

## Moving an existing workspace

Stop the old application and all worker processes before transferring data. Preserve the old database and a private backup until you have verified the move. If using Docker, keep the original `records` volume. The new PostgreSQL volume is separate. Do not use `docker compose down -v` during migration.

- **Existing PostgreSQL** — retain your previous connection URL when running Node directly. The schema remains compatible. Compose uses its own bundled PostgreSQL database, so use the snapshot method below if switching to Compose.
- **Existing SQLite file** — for direct Node installs, point the new version at an empty PostgreSQL database and run `node manage.js import-sqlite /path/to/harbour.sqlite`. Use the original directory with any SQLite sidecar files intact. The importer opens the database read-only.
- **Existing backup or Docker install** — create a private JSON snapshot using the old version's `node manage.js backup` command. For Docker, run it with `docker compose exec app` and copy the snapshot out with `docker compose cp app:/app/backups/FILENAME ./snapshot.json` from a private folder outside the repository. On the new installation, use `node manage.js restore /path/to/snapshot.json`. With Compose, copy the snapshot to the new app's backups directory first, then run `docker compose exec app node manage.js restore /app/backups/FILENAME`.

Import and restore reject nonempty targets. Run the migration before provisioning an owner. Account hashes, MFA settings and CRM records are carried over. Existing login sessions are discarded. Check `node manage.js list`, sign in again, and verify representative buyers and tasks before retiring the old copy.

## Runtime and accounts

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

Before the first start, copy `.env.example` to `.env`. Generate separate strong passwords for `POSTGRES_PASSWORD` (database administrator) and `HARBOUR_DB_PASSWORD` (application login). For example, run `openssl rand -hex 32` twice and store the results privately. The administrator password is only passed to the database container. The PostgreSQL port is not published on the host.

```sh
docker compose up -d --build
docker compose exec app node manage.js owner you@example.com --totp
docker compose ps
docker compose exec app npm run backup
```

Visit http://127.0.0.1:3000/admin. Compose binds the app to loopback. Preserve the pgdata and snapshots volumes during upgrades. The initialization script creates the harbour role only on an empty PostgreSQL volume. Changing passwords in .env alone does not change existing PostgreSQL roles. Rotate them in the database and update the matching configuration together. Use the direct Node setup for a separately managed PostgreSQL instance.

## Optional connections

- AI_PROVIDER accepts openai, claude or deepseek. Set the corresponding OPENAI_API_KEY, ANTHROPIC_API_KEY or DEEPSEEK_API_KEY and optionally AI_MODEL. Restart the application. The Generate AI draft button appears on open files with verified contact and permission. A draft request sends selected area, property type, bedrooms, stage, timeline, financing category and full-match count. It excludes names, email, phone, exact budget and notes. Resource generation sends a selected area. Provider charges and retention policies may apply. Review the legal basis separately and check every output before use. Provider failures fall back to local rules.
- MARKET_SYNC=daily enables daily Bank of Canada Valet V39079 observations (target for the overnight rate). These observations are kept separate from leads. Review [Valet terms](https://www.bankofcanada.ca/valet/terms/) and source availability.
- LISTING_FEED must point to a trusted HTTPS endpoint you have permission to use. Set FEED_APPROVED=yes only after confirming display and import rights. INVENTORY_SYNC=daily enables scheduled refresh. The response must be a complete JSON array of up to 500 properties and at most 2 MB. Required fields are feedId (stable unique string), address, reference (public attribution), price, beds, baths, area and type. Use exact options from the property form. Optional fields are size, parking and amenities. Missing feed IDs become inactive after a valid refresh. An empty array archives all feed properties. Manual listings are preserved. No redirects, scraping or access-control workarounds are used. Do not put secrets in public attribution fields.
- WHATSAPP_NUMBER accepts an international business phone number with 8–15 digits, no plus sign. The visitor chooses whether to open WhatsApp. No automatic messages are sent.

Source refresh can also be started from Reports by the owner. The service checks for due jobs hourly. Run npm run worker for an immediate check. New enquiries get a review task due within 24 hours. Weekly review tasks are created for idle, outreach-ready files with no open tasks. Change weekly review behaviour in Settings.

## Privacy, deployment and recovery

1. Before real intake, add the brokerage's legal identity, privacy contact, consent wording and retention policy. Have the intended Ontario use reviewed for privacy, advertising, accessibility and anti-spam obligations. Keep listing permissions current. Record withdrawal promptly. Property and priority scores are aids for human review and never determine housing eligibility.
2. Use TLS and a reverse proxy with edge rate limiting. Set PUBLIC_ORIGIN to the exact browser origin including scheme and nonstandard port, without a trailing slash. Do not expose the database. The in-memory request limit sees the socket peer, which can be a shared proxy. A generic static server must never serve this repository root.
3. Keep credentials in a secret manager. Encrypt the host disk, database and backups. PostgreSQL stores TOTP secrets and buyer data. Regularly review access. Clearing a profile removes linked tasks and events. A suppression email remains after permission withdrawal to prevent accidental reactivation. Review retention of suppression records, snapshots and logs separately.
4. Run npm run backup. The private backups folder receives a JSON snapshot excluding login sessions. Secure the snapshot elsewhere under your control. Restore into an empty database with node manage.js restore PATH_TO_SNAPSHOT. Test recovery on a separate host before replacing any data.
5. Run npm test, check /api/v1/health/ready and verify login, intake, suppression and backup recovery. The system stores the workspace as a single versioned document and rewrites it within a transaction. Move to normalized tables, external queues, monitoring, pagination and distributed rate limits before high-volume deployment.
