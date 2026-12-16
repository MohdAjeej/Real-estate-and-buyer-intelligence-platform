# Harbour • Greater Toronto real estate

**Extract the ZIP into a new folder first.** The premium Next.js app is at the top level. Keep its files together. There is no extra directory to enter.

- **Just view the design** — Open `index.html` in your browser. The offline preview includes illustrative homes, search, photo controls, a session shortlist, and a mortgage calculator. No server or login is needed.
- **Use accounts, PostgreSQL and the CRM** — Install Node.js 24, start Docker Desktop, then double-click `Start-Harbour.cmd` on Windows. On macOS or Linux run `node start.mjs` from this folder. Wait for the app to start and open [localhost:3000](http://localhost:3000). Use an empty database for a new install. The launcher keeps any existing .env settings.

![Harbour homepage preview](docs/homepage.jpg)

The old illustrated Toronto app is archived separately under legacy in Git. Its database is incompatible. Never reuse a previous .env or database for a new demo.

[Download the repository ZIP](https://github.com/MohdAjeej/Real-estate-and-buyer-intelligence-platform/archive/refs/heads/main.zip) · [Implementation and test report](TASKS.md) · [Photo sources](PHOTOS.md)

## Manual Docker startup

Install Node.js 24 and Docker with the Compose v2 plugin. Extract the ZIP and open a terminal in the extracted repository.

```sh
node setup.mjs
docker compose up --build -d
docker compose ps
```

Once the app is healthy, visit [localhost:3000](http://localhost:3000). Use **Sign in** with `OWNER_EMAIL` and `OWNER_PASSWORD` from the newly generated local `.env` for the Super Admin dashboard. The authenticator field stays empty until enrolled. Use **Register** to try a separate buyer, seller, tenant or landlord account. Keep the file private. The setup script leaves an existing file untouched and the seed never replaces an existing password.

The demo creates 12 explicitly labelled examples, 14 area guides and an administrator. Demo records are excluded from market aggregates and sale comparisons. Use fictional information and keep external accounts disconnected during testing. `docker compose logs init app worker` shows start-up errors. `docker compose down` stops the stack and preserves its volumes.

## Run directly with PostgreSQL and Redis

Use a new PostgreSQL 17 database and Redis 7. Install Node.js 24 with npm. Copy `.env.example` to `.env`. Set `DATABASE_URL`, `REDIS_URL`, `AUTH_URL` (exact origin without trailing slash), `AUTH_SECRET` (at least 32 random bytes), `OWNER_EMAIL` and `OWNER_PASSWORD` (14–72 bytes). Use `DEMO_MODE=true` only on an isolated development database. Keep `BROKERAGE` stable and alphanumeric.

```sh
npm ci --ignore-scripts
npx prisma generate
npm run migrate
npm run seed
npm run build
npm start
```

In a second terminal in the same folder, run `npm run worker`. For development use `npm run dev` in place of the build and start commands. The app reads `.env` through Next.js. Prisma, the seed and worker also load this file. Compose substitutes internal URLs and uses `POSTGRES_PASSWORD`, which should be a random hex string. Do not commit credentials or use server secrets in NEXT_PUBLIC variables.

## Try the main workflows

- Open **Properties**, apply a filter and save the search. Choose a home, page through its gallery, save or compare it and request a viewing. Review Saved, Recent, Searches, Compare, Progress and Appointments in the customer dashboard. A submitted time is a request, subject to confirmation.
- Use **Buy**, **Sell**, **Rent**, **Invest**, **Pre-construction** or **Consultation**. A contact request requires permission to respond. Newsletter opt-in is separate. A valuation shows the median only when at least three authorized, non-demo comparable sales in the same city and property type fall within 15% of the size in the last 180 days. The reference date is the record update time. No estimate is an appraisal.
- Try “three-bedroom detached house in Toronto under $900,000” in the assistant. Zero matches is a valid result. The assistant searches the database and links to the relevant forms. It records questions and answers. Leave private information out of chat.
- Under **Team**, add an Agent. Under **Properties**, enter a unique reference, authorized photo URLs, property facts, a status and confirmation of publication rights. Staff can assign agents. Administrators can link a seller or landlord to see listing status. Published fields, including detail links and authorized sale prices, must be cleared for unrestricted public display. Store restricted inventory outside this database.
- Use **Leads** to inspect score factors, assign agents, record consent withdrawals, log activities or export CSV and Excel as a manager. Move leads by drag or stage selector in **Pipeline**. A new enquiry creates a review task. Stage totals and source conversions come from database records. Import only authorized contacts, up to 150 rows per batch, with headers `name,email,kind,consent` and optional `phone,city,min,max,timing,mortgage,campaign`. Supply `true` for documented consent. Every row must validate. Duplicate email and kind pairs share an activity timeline.
- **Content** supports drafts and publication by kind and slug. Use page slugs such as `about` or `terms` and area slugs such as `richmond-hill`. A Hero entry changes the headline and image. A published Hide entry disables the matching homepage section. Use **Settings** for the office name.
- **Campaigns** creates scheduled or event-triggered messages with a channel, segment and delay. The worker checks subscriptions before sending. Review skipped and failed sends. Accepted means the provider accepted the request. Stop a campaign to suppress future processing. The unsubscribe link is specific to one subscription. Review withdrawn consents and suppression requests before enabling any live campaigns.

## Configuration and boundaries

| Integration | Configuration and behaviour |
| --- | --- |
| Authentication | Auth.js credential sessions, optional TOTP on password accounts. Set `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` with redirect URI `AUTH_URL/api/auth/callback/google`. Email verification and recovery require Resend. Local registration can sign in without verification, so validate identity before sharing confidential information. |
| Email and messaging | Set `RESEND_API_KEY` and a verified `EMAIL_FROM`. Campaigns also require `SENDER_ADDRESS`, a running worker and Redis. Twilio uses `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` and/or `TWILIO_WHATSAPP` in E.164 format. `WHATSAPP_NUMBER` is the public digits-only contact. Configure sender approvals, approved templates, opt-outs and provider callbacks before live delivery. |
| Search and AI | Rule-based extraction, deterministic score factors and database matching run locally. Optional `OPENAI_API_KEY`, `OPENAI_MODEL` and `OPENAI_BASE_URL` enable short generated guidance. The configured provider receives the question after basic email and number masking. Evaluate privacy and model quality first. |
| Storage | Set `S3_BUCKET`, `AWS_REGION` and workload credentials or AWS keys. `S3_ENDPOINT` supports compatible providers. Block public access. The app accepts PDF signatures up to about 650 KB and issues 120-second private links. Add malware scanning before accepting real documents. |
| Maps and analytics | Supply domain-restricted `NEXT_PUBLIC_MAPS_KEY` for Google Maps Embed, otherwise there is a map link. `NEXT_PUBLIC_GA_ID` and `NEXT_PUBLIC_META_PIXEL` are optional and require opt-in. Rebuild after changing public variables. Set `SEARCH_CONSOLE_ID` for verification. |
| Licensed listings | Set `LISTING_FEED` to an authorized HTTPS JSON adapter, optionally `FEED_TOKEN`, then `FEED_APPROVED=yes`. Admin sync and hourly worker sync validate up to 500 rows per request against `listing` in [lib/rules.ts](lib/rules.ts). The unique reference is the upsert key. Send explicit status changes or Draft to withdraw a listing. Missing rows remain unchanged. Direct board-specific data feeds require separate licensing and mapping. |
| Authorized lead intake | `POST /api/v1/webhook` accepts a single validated lead with recorded consent and optional source. Set a random `LEAD_WEBHOOK_SECRET` of at least 32 characters. Send `x-harbour-time` as Unix seconds and `x-harbour-signature` as the hex HMAC-SHA256 of the timestamp, a period and the exact raw JSON body. Five-minute time tolerance. Connect approved vendor middleware with proper consent mapping. |

The OpenAPI route index and intake schemas are available at [api/v1/openapi](http://localhost:3000/api/v1/openapi). See the [handlers](app/api/v1/%5B...route%5D/route.ts) for full request shapes. Public queries include `GET /api/v1/properties?city=Toronto&beds=3&max=900000&page=1` and `GET /api/v1/suggest?q=Tor`. Browser writes require same-origin JSON and privileged requests use the Auth.js cookie. Role checks run on the server. Auth.js and account actions use their own routes.

## Verification

```sh
npm run lint
npm run typecheck
npm test
TEST_ORIGIN=http://localhost:3000 npm test
```

The HTTP suite requires a running server and writes one test chat. For browser coverage use a separate disposable database with `DEMO_MODE=true` and external provider keys unset. Install Python Playwright and Chromium, export the same demo settings as the running server and run `python tests/smoke.py`. Optionally set `CHROMIUM_PATH`. The script creates test records and temporarily changes the status of one demo listing. It refuses non-loopback targets. See [TASKS.md](TASKS.md) for coverage and limitations.

## Deployment on a Linux VPS

1. Use a fresh database, a private Redis service, a trusted domain and HTTPS. Review [the deployment gaps](TASKS.md) before collecting personal information. Configure `.env` privately with `DEMO_MODE=false` and `AUTH_URL=https://your-domain`. Generate separate high-entropy secrets for authentication, the database, owner and webhook. Restrict the file to the deployment account. Never expose ports 5432, 6379 or 3000 to the internet.
2. Install Docker Compose and nginx, provision a TLS certificate and adapt [deploy/nginx.conf](deploy/nginx.conf). Verify with `nginx -t`. Forward only the expected hostname and overwrite client IP headers. The sample binds port 3000 to loopback. Configure firewall, request limits and trusted hosts. Keep preview framing disabled in production.
3. Run `docker compose config -q`, then `docker compose up --build -d`. Inspect the init job, app and worker. Remove bootstrap owner settings after setup. Use a dedicated least-privilege database role for the web service in production. Rotate secrets using a managed secret store.
4. Verify `/robots.txt`, `/sitemap.xml`, authentication, permissions and delivery on staging. Monitor errors and queued jobs. Back up before every migration. An example is `docker compose exec -T db pg_dump -U harbour -d harbour -Fc > harbour.dump`. Encrypt backups outside the checkout. Rehearse `pg_restore --no-owner -d NEW_EMPTY_DATABASE harbour.dump` against an isolated database. Back up object storage and verify retention and restoration separately. Roll back with the prior image and a compatible schema or restored database.
5. Review Ontario tax parameters in [lib/rules.ts](lib/rules.ts), advertising permissions, broker disclosures, Canadian privacy, accessibility, marketing consent, data retention and all third-party processing with appropriate professionals. Update legal copy and replace illustrative assets before launch.
