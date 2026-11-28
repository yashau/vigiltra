# Vigiltra

A single-tenant Microsoft Entra credential-expiry monitor. Every day Vigiltra reads the secrets and certificates on your app registrations and enterprise apps from Microsoft Graph, caches them in Cloudflare D1, and emails (or Telegrams) your team before any of them expire — with a direct link to where each one is renewed in Entra.

It runs as a SvelteKit app on a Cloudflare Worker behind Cloudflare Access: no servers to patch, no cron box, no database to back up.

## What it tracks

- **App registration client secrets** (`passwordCredentials`) and **certificates** (`keyCredentials`).
- **Enterprise app credentials** (`servicePrincipals`): SAML signing certificates and any secret or certificate on a service principal your tenant owns. Microsoft's first-party service principals are skipped. A service principal is merged into its app registration by `appId`, and the preferred SAML signing certificate is marked in the UI.
- **Superseded credentials**: when a newer credential of the same kind exists on an app (a rotation, or a provider that adds a new certificate without deleting the old one), the older one is marked superseded and no longer reminded about. See [Superseded credentials](#superseded-credentials).

Vigiltra's own Graph reader secret is an app registration in the same tenant, so it is monitored like any other.

## What gets sent, and when

A daily run at **04:00 UTC** (09:00 in Malé) refreshes the cache from Graph and then works out what to send.

- **Reminder days.** Each credential follows a threshold template. The built-in **Default** reminds 30 and 14 days before expiry, then every day from 7 days out, and every day after it has expired until it is replaced. **Aggressive** adds 60 days; **Minimal** starts at 7. You can make your own under **Templates** and choose the default under **Settings**.
- **One digest per channel.** On a day when at least one of a channel's credentials reaches a reminder day, that channel gets one message listing **everything** that has expired or expires within the next 30 days, soonest first — so nothing in that window is ever left out of the email.
- **Missed days are caught up.** If a run is missed or fails, the next run also covers reminder days crossed since the last completed run (up to 7 days back).
- **Problems are never silent.** If the Graph refresh fails, a credential reaches a reminder day with no channel to go to, or a channel fails to send, Vigiltra sends a **"Vigiltra's daily check ran into a problem"** alert (to the global channels, or to every channel if none is global), marks the run failed, and the cron invocation shows as failed in the Cloudflare dashboard. The last 14 runs and their errors are under **Settings → Recent daily runs**, and every page shows a red banner while no channel is assigned.

### The email

A friendly heads-up written for whoever rotates the credentials:

- **Subject** names the credential when there is one (`[Vigiltra] Client secret for document-management-system expires in 2 days`) or summarises several (`[Vigiltra] 4 Entra credentials need attention — 1 expired, next: document-management-system in 2 days`).
- **Body**: a short intro, counts (expired / within 7 days / within 30 days), the credentials grouped by urgency — app, credential name, the secret's first characters or the certificate's thumbprint, the expiry date and time in `DISPLAY_TIMEZONE`, and a **Manage in Entra** link to the app's _Certificates & secrets_ (or an enterprise app's _Single sign-on_) page — then how to renew and a button to the dashboard.
- HTML with a plain-text alternative; light and dark mode; laid out with tables so Outlook on Windows renders it. Telegram gets the same content as a compact message with links.

Templates are [React Email](https://react.email) components in [src/lib/server/emails/](src/lib/server/emails/), styled after Ilma's emails and rendered in the Worker when sent. Preview them with `pnpm email:dev`.

## Architecture

| Layer      | Tech                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------- |
| Runtime    | Cloudflare Workers (Workers Paid plan, for D1 and cron triggers)                                                    |
| Framework  | SvelteKit 3 + Svelte 5 (runes) + `@sveltejs/adapter-cloudflare` 9, shadcn-svelte UI                                 |
| Database   | Cloudflare D1 (SQLite) via Drizzle ORM                                                                              |
| Auth       | Cloudflare Access (Entra IdP); the Access JWT is verified on every request                                          |
| Email      | Cloudflare `send_email` binding; templates in React Email                                                           |
| Telegram   | Bot HTTP API                                                                                                        |
| Graph auth | Client-credentials flow with a separate Entra app holding `Application.Read.All`                                    |
| Cron       | Workers Cron Trigger → `scheduled` handler → `/__cron`                                                              |
| Toolchain  | [mise](https://mise.jdx.dev) (Node 26, pnpm 12) + [Vite+](https://viteplus.dev) (`vp`: Vite, Vitest, Oxlint, Oxfmt) |

## Prerequisites

- A Cloudflare account on the **Workers Paid** plan.
- A domain on Cloudflare for the app (Access can only protect a custom domain; `*.workers.dev` cannot be protected) and **Email Routing** (or Email Sending) enabled on the domain you send from.
- A Microsoft Entra tenant where you can create app registrations and grant admin consent.
- [mise](https://mise.jdx.dev): `mise install` provides the Node and pnpm pinned in [mise.toml](mise.toml).

## Setup

### 1. Clone and install

```sh
git clone <this repo>
cd vigiltra
mise install
pnpm install
```

### 2. Create the D1 database

```sh
pnpm wrangler d1 create vigiltra-db
```

Copy the returned `database_id` for the next step.

### 3. Create `wrangler.jsonc`

`wrangler.jsonc` is gitignored because it pins your account and database IDs. Create it from this template.

> ⚠ Keep `workers_dev` and `preview_urls` `false`. Cloudflare Access only protects your custom domain; the `<worker>.<account>.workers.dev` hostname and preview URLs would expose the app without authentication. If you ever deployed with them on, also turn them off in the dashboard: **Workers & Pages** → the worker → **Settings** → **Domains & Routes**.

```jsonc
{
	"$schema": "./node_modules/wrangler/config-schema.json",
	"name": "vigiltra",
	"account_id": "<YOUR_CLOUDFLARE_ACCOUNT_ID>",
	"compatibility_date": "2026-04-20",
	"compatibility_flags": ["nodejs_als"],
	// No "main" or "assets.directory": the adapter generates the Worker config at build
	// time, and `pnpm build` adds the cron entry (scripts/add-scheduled.mjs).
	"assets": { "binding": "ASSETS" },
	"workers_dev": false,
	"preview_urls": false,
	"d1_databases": [
		{
			"binding": "DB",
			"database_name": "vigiltra-db",
			"database_id": "<FROM_STEP_2>",
			"migrations_dir": "./drizzle"
		}
	],
	"vars": {
		// Base URL of this instance, for links in notifications
		"APP_URL": "https://vigiltra.example.com",
		// IANA time zone for dates in notifications (default UTC)
		"DISPLAY_TIMEZONE": "Indian/Maldives"
	},
	"send_email": [{ "name": "SEND_EMAIL" }],
	"triggers": {
		// Daily at 04:00 UTC (09:00 Malé): refresh the Graph cache, then send notifications
		"crons": ["0 4 * * *"]
	}
}
```

### 4. Apply database migrations

```sh
pnpm db:migrate:remote
```

### 5. Create the Microsoft Graph reader app

In the Entra admin center → **App registrations** → **New registration**: name it `Vigiltra Graph Reader`, single tenant, no redirect URI. Then:

1. **API permissions** → **Add a permission** → **Microsoft Graph** → **Application permissions** → **`Application.Read.All`**. Remove the default delegated `User.Read`, then **Grant admin consent**.
2. **Certificates & secrets** → **New client secret** (up to 24 months). Copy the **Value**, not the Secret ID — it is shown only once.
3. **Overview** → copy the **Directory (tenant) ID** and **Application (client) ID**.

### 6. Create the Cloudflare Access application

1. Add a route or custom domain for the Worker (e.g. `vigiltra.example.com`).
2. **Zero Trust** → **Access** → **Applications** → **Add an application** → **Self-hosted**, on that domain.
3. Identity provider: **Entra ID (OIDC)**, using a second app registration with delegated `openid profile email` (separate from the Graph reader).
4. Add an Access policy that allows your team.
5. Note the application's **AUD tag** and your **team domain** (both below).

### 7. Set the Worker secrets

Vigiltra reads six secrets, each set with `pnpm wrangler secret put <NAME>` (prompted, stored encrypted, never bundled).

| Secret                | What it is                                                                        | Where to find it                                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `GRAPH_TENANT_ID`     | Entra tenant (directory) ID                                                       | Graph reader app → **Overview** → Directory (tenant) ID                                                                          |
| `GRAPH_CLIENT_ID`     | Graph reader's client ID                                                          | Graph reader app → **Overview** → Application (client) ID                                                                        |
| `GRAPH_CLIENT_SECRET` | Graph reader's client secret                                                      | Step 5.2                                                                                                                         |
| `ACCESS_AUD`          | 64-hex Access application audience; the JWT's `aud` must match                    | **Zero Trust** → **Access** → **Applications** → your app → **Additional settings** → **AUD tag** (not the Entra application ID) |
| `ACCESS_TEAM_DOMAIN`  | Team domain used to fetch Access's signing keys, e.g. `acme.cloudflareaccess.com` | **Zero Trust** → **Settings** → **Team domain** (no scheme, no trailing slash)                                                   |
| `CRON_SECRET`         | Shared secret the `scheduled` handler sends to `/__cron`                          | Generate one: `openssl rand -hex 32`. Nothing else needs it.                                                                     |

`pnpm wrangler secret list` should show all six. To rotate one, `put` it again.

### 8. Deploy

```sh
pnpm run deploy
```

(`pnpm deploy` alone runs pnpm's own command; use `pnpm run deploy`.)

### 9. Turn notifications on

Nothing is sent until a channel is assigned.

1. Open the app and click **Refresh now** to fill the cache.
2. **Channels** → **New channel**: an email address (with a `from` address on your Email Routing domain) or a Telegram bot token and chat ID. Press **Send test** and check it arrives.
3. **Settings** → **Global notification channels**: switch the channel on and **Save defaults**. The red banner disappears once a channel is assigned.

## Local development

1. Copy `.dev.vars.example` to `.dev.vars` and fill in the same secrets, then `pnpm gen` (the build checks that the generated Worker types match your config and `.dev.vars`).
2. `pnpm db:migrate:local`
3. `pnpm dev` — Cloudflare Access is bypassed and a synthetic `Dev User` is signed in.

To run the daily job against the built Worker, `pnpm preview`, then
`curl "http://localhost:4173/cdn-cgi/handler/scheduled?cron=0+4+*+*+*"`. Emails sent locally are written to files whose paths appear in the log. (The adapter's Worker is unbundled, so wrangler's older `/__scheduled` route is not available.)

Preview the email templates with `pnpm email:dev` (http://localhost:3030); the first run installs React Email's preview server.

## Commands

| Command                  | What it does                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------ |
| `pnpm dev`               | Dev server with HMR                                                                  |
| `pnpm build`             | Build the Worker and add its `scheduled` entry                                       |
| `pnpm run deploy`        | Build and deploy to Cloudflare                                                       |
| `pnpm preview`           | Build and run the Worker locally in workerd                                          |
| `pnpm check`             | Worker types, svelte-check, and `vp check` (format + lint)                           |
| `pnpm lint` / `format`   | `vp check` / `vp fmt`                                                                |
| `pnpm test`              | Unit tests (Vitest via `vp test`)                                                    |
| `pnpm email:dev`         | React Email preview server on :3030                                                  |
| `pnpm db:generate`       | Generate a SQL migration from [schema.ts](src/lib/server/db/schema.ts)               |
| `pnpm db:migrate:local`  | Apply migrations to the local D1                                                     |
| `pnpm db:migrate:remote` | Apply migrations to the production D1 (run before deploying a release that adds one) |
| `pnpm db:studio`         | Drizzle Studio                                                                       |

## How it works

### The daily run

The `scheduled` handler (added to the adapter's Worker by [scripts/add-scheduled.mjs](scripts/add-scheduled.mjs)) POSTs to [`/__cron`](src/routes/__cron/+server.ts) with the `x-cron-secret` header. The endpoint:

1. **Refreshes** the cache ([refresh.ts](src/lib/server/graph/refresh.ts)): fetches `/applications` and tenant-owned `/servicePrincipals` with credentials, merges them by `appId`, marks superseded credentials, and replaces the cache in one D1 `batch()`. Apps deleted in Entra drop out here, along with their per-app settings. If Graph fails, the previous cache is kept and used.
2. **Sends the digest** ([digest.ts](src/lib/server/notifications/digest.ts)): works out each credential's reminder day from its template ([schedule.ts](src/lib/server/notifications/schedule.ts)), groups by channel, renders ([render.ts](src/lib/server/notifications/render.ts)) and sends. `notification_runs` records one row per day, so a completed day is never sent twice.
3. **Alerts** ([alerts.ts](src/lib/server/notifications/alerts.ts)) on any problem from either step, and responds `500`.

### Threshold templates

A template is `{ fires: number[], notify_past_expiry: boolean }`: the days-before-expiry on which to remind, and whether to keep reminding daily after expiry. A credential is due when it crosses one of those days since the last completed run.

### Per-app settings

On the **Apps** page any app can use its own template or channels, or have monitoring switched off. These settings survive the daily refresh and are removed only when the app is deleted in Entra.

### Channels

- **Email** — sent with Cloudflare's `send_email` binding. The `from` address must be on a domain with Email Routing (or Email Sending) enabled; with Email Routing, the `to` address must be a verified destination address.
- **Telegram** — a bot token and chat ID. Bot tokens are never sent back to the browser.

### Superseded credentials

For each app and credential kind (secret / certificate), any credential that expires before the newest one is marked superseded: it is left out of notifications, struck through in the UI, and excluded from the Expiring and Expired filters. This is what makes rotation work (add the new credential and the reminders stop), and it keeps apps that never delete old signing certificates from reminding forever. It also means a second, older secret that is still in use elsewhere is not reminded about.

## Schema

Defined in [src/lib/server/db/schema.ts](src/lib/server/db/schema.ts); migrations in [drizzle/](drizzle/).

| Table                   | Purpose                                                                                       |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| `app_registrations`     | Graph cache: one row per app (app registrations merged with their service principals)         |
| `credentials`           | Graph cache: secrets and certificates, primary key `(app_object_id, key_id)`                  |
| `app_reg_overrides`     | Per-app template, channels and monitoring switch (no foreign key, so a refresh can't wipe it) |
| `threshold_templates`   | Reminder schedules (built-in and custom)                                                      |
| `notification_channels` | Email and Telegram destinations                                                               |
| `global_config`         | Singleton: default template and global channels                                               |
| `notification_runs`     | One row per daily run: status and summary (also what makes a day's digest send once)          |
| `refresh_status`        | Singleton: last Graph refresh                                                                 |

## Security

- **Cloudflare Access** protects every request; the Access JWT is verified against the team domain's signing keys.
- **Graph credentials** are Worker secrets, never bundled or logged. Error messages shown in the UI have long hex strings and GUIDs redacted.
- **Telegram bot tokens** never leave the server; channels are returned to the browser through `toPublicChannel`.
- **`/__cron`** requires `x-cron-secret`, compared in constant time.

## Troubleshooting

- **No emails at all** — look for the red banner and **Settings → Recent daily runs**. A run that sent nothing on a quiet day is normal: mail goes out only on reminder days. Use **Send test** on the Channels page to check delivery.
- **"Vigiltra's daily check ran into a problem"** — the alert lists what failed; the same errors are under **Settings → Recent daily runs**.
- **Refresh fails with `AADSTS7000215` / `invalid_client`** — the Graph reader's secret expired or is wrong. Create a new one and `pnpm wrangler secret put GRAPH_CLIENT_SECRET`.
- **Refresh fails with a Graph 403** — `Application.Read.All` is missing admin consent.
- **`500 Cloudflare Access is not configured`** — `ACCESS_AUD` or `ACCESS_TEAM_DOMAIN` is not set.
- **Build fails with "Types at worker-configuration.d.ts are out of date"** — run `pnpm gen` after changing `wrangler.jsonc` or `.dev.vars`.
