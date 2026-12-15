# `photon.jsonc` Reference

`photon.jsonc` sits at the root of your template repository and tells Photon what channels your agent supports, how messages arrive, which Photon values to inject, what variables users fill in, and where it can run.

It is JSON with `//` and `/* */` comments and trailing commas, up to **64 KiB**. Photon reads the file on the repository's default branch (for a listed template, the `photon-comm` mirror's `main`).

Validate locally with the latest `@photon-ai/template` checker:

```sh
npx --yes @photon-ai/template@latest check photon.jsonc
```

Add `--normalized` to print the manifest with all defaults applied. Exit codes: `0` valid (warnings print without failing), `1` validation error or feature needing a newer Photon, `2` file could not be read. The JSON Schema ships in the same package at `@photon-ai/template/schema/v1.json`.

**Unknown fields are errors** so typos fail fast. Prefix custom metadata or tooling fields with `x-` (ignored by Photon); `x-` fields are allowed at the top level and inside `links`, each channel, `delivery`, an object-form binding, each variable, `hosts`, `hosts.vercel`, `hosts.railway`, and `selfRun`.

## Contents

- [Field overview](#field-overview)
- [Complete examples](#complete-examples)
- [Format version and compatibility](#format-version-and-compatibility)
- [Name, title, and artwork](#name-title-and-artwork)
- [Template metadata](#template-metadata)
- [Channels](#channels)
- [Starter message](#starter-message)
- [Delivery](#delivery)
- [Bindings](#bindings)
- [Variables](#variables)
- [Hosts](#hosts)
- [Run it yourself](#run-it-yourself)
- [Error and warning codes](#error-and-warning-codes)

## Field overview

| Field | Required | Purpose |
| --- | --- | --- |
| `specVersion` | yes | File format version (`1`). |
| `compatibilityDate` | yes | Photon behavior date (`"2026-10-13"`). |
| `name` | yes | Permanent template ID. |
| `version` | yes | Template semver version. |
| `title` | yes | Display name shown in the dashboard. |
| `description` | yes | Short summary used for catalog search. |
| `channels` | yes | Messaging channels the agent supports. |
| `delivery` | yes | How messages reach the agent (`webhook` or `stream`). |
| `icon`, `cover` | no | Icon and card artwork files in your repo. |
| `starterMessage` | no | Message the person starts the conversation with, typed in for them during setup (`0.6.0+`; wait until the registry's pinned checker is `0.6.0` or later). |
| `categories` | no | Search keywords (up to 5). |
| `bindings` | no | Photon-provided values injected as env vars. |
| `vars` | no | Values users fill in at deploy time, or Photon generates. |
| `hosts` | no | Cloud hosts Photon can deploy to (`vercel`, `railway`, or both for webhooks). |
| `selfRun` | no | Local **Run it yourself** guide path and env file name. |
| `license` | for registry | Open-source SPDX license (checked by reviewers). |
| `links` | no | Optional URLs (`source`, `docs`, `support`). |
| `author` | no | Author metadata (accepted, not shown by Photon yet). |
| `$schema`, `kind`, `compatibilityFlags` | no | Optional tooling/format fields; omit `kind` and `compatibilityFlags`. |

## Complete examples

### Webhook template (Vercel + Railway)

A webhook template can target **Vercel**, **Railway**, or **both** (listed in preferred order; the first is the default):

```jsonc
{
  "$schema": "https://photon.codes/schema/template/v1.json",
  "specVersion": 1,
  "compatibilityDate": "2026-10-13",

  "name": "weather-agent",
  "version": "1.0.0",
  "title": "Weather Agent",
  "description": "Texts back the forecast for any city you name.",
  "icon": "./icon.png",
  "categories": ["weather"],
  "author": { "name": "Alice", "url": "https://github.com/alice" },
  "license": "MIT",
  "links": { "source": "https://github.com/alice/weather-agent" },

  "channels": [
    { "type": "imessage", "lines": ["shared", "dedicated"], "defaultLine": "shared" }
  ],
  "delivery": { "type": "webhook", "path": "/api/photon", "signature": "standard-webhooks" },

  // Photon injects these before the first build.
  "bindings": {
    "PHOTON_PROJECT_ID": "photon.project.id",
    "PHOTON_API_KEY": "photon.project.secret",
    "PHOTON_WEBHOOK_SECRET": "photon.webhook.secret"
  },

  // Users fill WEATHER_API_KEY and UNITS during deploy; Photon generates SESSION_SECRET.
  "vars": {
    "WEATHER_API_KEY": {
      "type": "secret",
      "title": "Weather API key",
      "description": "Looks up weather forecasts.",
      "link": "https://example.com/weather-api/keys"
    },
    "UNITS": {
      "type": "enum",
      "title": "Units",
      "options": [
        { "value": "metric", "label": "Celsius" },
        { "value": "imperial", "label": "Fahrenheit" }
      ],
      "default": "metric"
    },
    "SESSION_SECRET": {
      "type": "secret",
      "title": "Session secret",
      "generate": { "type": "random" }
    }
  },

  "hosts": {
    "vercel": { "environments": ["production"] },
    "railway": { "build": { "type": "dockerfile" } }
  },
  "selfRun": { "guide": "./README.md#run-it-yourself" }
}
```

### Stream template (Railway)

Stream agents hold an outbound Socket.IO connection to Photon and need no public URL or webhook secret:

```jsonc
{
  "$schema": "https://photon.codes/schema/template/v1.json",
  "specVersion": 1,
  "compatibilityDate": "2026-10-13",

  "name": "weather-worker",
  "version": "1.0.0",
  "title": "Weather Worker",
  "description": "Long-running iMessage weather assistant.",
  "categories": ["weather"],
  "author": { "name": "Alice", "url": "https://github.com/alice" },
  "license": "MIT",
  "links": { "source": "https://github.com/alice/weather-worker" },

  "channels": [
    { "type": "imessage", "lines": ["shared", "dedicated"], "defaultLine": "shared" }
  ],
  "delivery": { "type": "stream" },

  "bindings": {
    "PHOTON_PROJECT_ID": "photon.project.id",
    "PHOTON_API_KEY": "photon.project.secret",
    "PHOTON_ALLOWED_USERS": "photon.owner.phones"
  },

  "vars": {
    "WEATHER_API_KEY": {
      "type": "secret",
      "title": "Weather API key",
      "description": "Looks up weather forecasts.",
      "link": "https://example.com/weather-api/keys"
    }
  },

  "hosts": {
    "railway": {
      "build": { "type": "dockerfile", "path": "Dockerfile" },
      "volumes": [{ "mountPath": "/data", "sizeMB": 512 }],
      "restartPolicy": "on-failure"
    }
  },
  "selfRun": { "guide": "./README.md#run-it-yourself", "envFile": ".env" }
}
```

### Thin Railway image template (no cloned source code)

When an upstream open-source image **already integrates with Photon** (connects to the event stream or serves `delivery.path` and reads your `bindings` env vars), your template repository only needs `photon.jsonc` and a `README.md` (with `docker run` instructions for **Run it yourself**). If the upstream image does not speak Photon yet (for example stock OpenClaw), wrap it in a thin `Dockerfile` that installs the Photon plugin or adapter instead (see [`openclaw-photon`](https://github.com/photon-comm/openclaw-photon)):

```jsonc
{
  "$schema": "https://photon.codes/schema/template/v1.json",
  "specVersion": 1,
  "compatibilityDate": "2026-10-13",

  "name": "my-image-agent",
  "version": "1.0.0",
  "title": "My Image Agent",
  "description": "Deploys a Photon-ready auditable upstream agent image on Railway over iMessage.",
  "license": "MIT",
  // Optional: omit, point to this template repo, or credit the upstream open-source repo.
  "links": { "source": "https://github.com/example/my-photon-agent" },

  "channels": [{ "type": "imessage", "lines": ["shared", "dedicated"], "defaultLine": "shared" }],
  "delivery": { "type": "stream" },

  "bindings": {
    "PHOTON_PROJECT_ID": "photon.project.id",
    "PHOTON_API_KEY": "photon.project.secret",
    "PHOTON_ALLOWED_USERS": "photon.owner.phones"
  },

  "hosts": {
    "railway": {
      "build": {
        "type": "image",
        "image": "ghcr.io/example/my-photon-agent:1.0.0@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
      },
      "volumes": [{ "mountPath": "/data", "sizeMB": 512 }]
    }
  },
  "selfRun": { "guide": "./README.md#run-it-yourself", "envFile": ".env" }
}
```

### Run it yourself only (no cloud host)

Omit `hosts` when the agent is meant to run only on the user's machine:

```jsonc
{
  "$schema": "https://photon.codes/schema/template/v1.json",
  "specVersion": 1,
  "compatibilityDate": "2026-10-13",

  "name": "local-notes-agent",
  "version": "1.0.0",
  "title": "Local Notes Agent",
  "description": "Searches and edits local Markdown notes over iMessage.",
  "license": "MIT",
  "links": { "source": "https://github.com/alice/local-notes-agent" },

  "channels": [{ "type": "imessage" }],
  "delivery": { "type": "stream" },

  "bindings": {
    "PHOTON_PROJECT_ID": "photon.project.id",
    "PHOTON_API_KEY": "photon.project.secret"
  },
  "selfRun": { "guide": "./README.md#run-it-yourself", "envFile": ".env" }
}
```

## Format version and compatibility

- `specVersion` *(required)*: `1`. Higher numbers fail with `E_SPEC_TOO_NEW`.
- `compatibilityDate` *(required)*: `YYYY-MM-DD` date of the Photon behavior your template targets. Use `"2026-10-13"` (both the earliest date and the latest one the current checker recognizes). Future or later dates fail the checker.
- `compatibilityFlags`: omit it. Photon defines no flags yet; any value fails with `E_FLAG_UNKNOWN`.
- `kind`: omit it (defaults to `"template"`). The registry rejects `"workspace"`.
- `$schema`: ignored by Photon; enables editor autocomplete.

## Name, title, and artwork

- `name` *(required)*: 3–63 characters, lowercase letters and digits separated by single hyphens (`^[a-z0-9]+(?:-[a-z0-9]+)*$`). Permanent once listed; used in `/project/new?template=<name>`, the Railway service name, and the Vercel project and cloned repo name.
- `version` *(required)*: semver such as `1.0.0` or `1.2.0-beta.1` (no `+build` metadata). Recorded on every deployment; each new release in the registry must be strictly higher.
- `title` *(required)*: 1–64 characters. Shown on the template card, setup steps, suggested project name (e.g. `"Acme's Weather Agent"`), and generated API key names (e.g. `"Weather Agent on Railway"`).
- `description` *(required)*: 1–240 characters. Matched by catalog search; not displayed on the template card.
- `categories`: up to 5 unique lowercase slugs (`^[a-z0-9]+(?:-[a-z0-9]+)*$`, max 32 chars each). Matched by catalog search; not displayed on the card.
- `icon`: `./` path inside your repo with no spaces or `..`, ending in `.png` or `.svg`. Must exist (`E_ICON_MISSING`).
  - Rendered on a **white square** on the template card and a **white circle** in the wide-screen preview (fallback: generic chat icon).
  - Design tips: use a **1:1 square** with safe padding so the circular preview doesn't clip edges, avoid pure white artwork on a transparent background (invisible on the white backdrop), and make SVGs self-contained (embed fonts/images).
- `cover`: `./` path like `icon`, ending in `.png`, `.webp`, or `.svg` (formats that support transparency; `.jpg`/`.jpeg` are not accepted). Must exist (`E_COVER_MISSING`).
  - Recommended guidelines (not checked automatically):
    - **Transparent background with decorative elements** — do not use a solid white or solid-color background. The card background and overlaid title/subtitle automatically switch between light and dark themes.
    - **Theme-safe colors:** Because the card renders `cover` as an `<img>` (which does not inherit page CSS colors), avoid pure black (`#000`) or pure white (`#FFF`) elements. Use neutral grays or semi-transparent / muted accents that read cleanly on both light and dark cards without competing with text.
    - **Layout safe zone:** Keep artwork focused on the **right and lower-right side** and leave the left side clear for the top-left icon and bottom-left title/subtitle. Cards range from ~2.5:1 on desktop to ~5:1 on narrow single-column screens with centered cover cropping.
    - **Size & format:** 3:1 aspect ratio, at least 1200 × 400 px, best **1500 × 500 px** (SVG `viewBox` 3:1), under **500 KB**, and self-contained if SVG (embed any fonts and images).

## Template metadata

- `license`: open-source SPDX identifier (max 64 chars, e.g. `"MIT"`, `"Apache-2.0"`). Required by the registry (checked by reviewers).
- `links`:
  - `source`: optional `https://` URL (your template repository or an upstream open-source project you wrap). Checked by reviewers when it differs from `templates/<name>.json`; not shown by Photon yet.
  - `docs`, `support`: `https://` URL or `./` path with optional `#anchor`. Accepted by the schema; not shown by Photon yet.
- `author`: `{ "name": "...", "url": "https://...", "email": "..." }` (`name` required if `author` is present, max 64 chars). Accepted; not shown by Photon yet.

## Channels

`channels` *(required)* lists 1–6 unique channel types (`E_CHANNEL_DUPLICATE`). Setup asks which channel to configure first in your listed order, defaulting to the first entry.

- **`imessage`** and **`whatsapp_personal`** accept:
  - `lines`: `["shared"]`, `["dedicated"]` (also set `"defaultLine": "dedicated"`, since `defaultLine` defaults to `"shared"`), or `["shared", "dedicated"]` (default).
  - `defaultLine`: `"shared"` (default) or `"dedicated"`. Must be in `lines` (`E_DEFAULT_LINE`). When both are listed, a project that already has a dedicated line starts on `dedicated`, and non-owner/non-admin members start on `shared`.
  - Note: `whatsapp_personal` is not enabled for every project yet.
- **`whatsapp_business`**, **`telegram`**, **`sms`**, and **`email`** take no extra fields. The New project page sets them up before deploy (connects a bot/account/domain or buys an SMS number).

## Starter message

- `starterMessage`: 1–160 characters, not only whitespace, one message for every channel. During setup on `imessage`, `whatsapp_personal`, and `sms`, the code to scan and the **Send message** button open the person's messaging app with this message typed in, ready to edit and send as their first text to your agent; without it, the dashboard types in `Hi, please introduce yourself`. Other channels type nothing in. Setup waits for your agent's reply, so pick a message it answers well.
  - **Availability note (`0.6.0+`):** Accepted by `@photon-ai/template@0.6.0`; older checkers, including the one [`.github/check/package.json`](../.github/check/package.json) pins today, reject it with `E_SCHEMA`. Don't set `starterMessage` until the registry bumps its pinned checker to `0.6.0` or later (the dashboard also still types in its own message until it reads this field).
  - Keep it short: a longer message makes a denser code to scan.

## Delivery

`delivery` *(required)* specifies how messages reach your agent and determines which cloud hosts are compatible.

### Webhook (Vercel and Railway)

```jsonc
"delivery": { "type": "webhook", "path": "/api/photon", "signature": "standard-webhooks" }
```

- `path` *(required)*: route starting with `/`, up to 256 characters (`^/[A-Za-z0-9._~/-]*$`). Photon POSTs to this path on the Vercel production domain or Railway `*.up.railway.app` domain.
- `signature` *(required)*: **always use `"standard-webhooks"`**. Photon 2.0 signs deliveries with Standard Webhooks headers (`webhook-id`, `webhook-timestamp`, `webhook-signature`) using `photon.webhook.secret`. `"spectrum-v0"` is a deprecated legacy value — online-check `webhook.ping` requests never send `x-spectrum-*` headers, so code requiring them fails deployment.
- `events`: `["message.received"]` (default and only value; ignored by Photon).
- **Online check:** After Vercel builds or Railway starts your service, Photon sends a signed `webhook.ping` every 15 seconds for up to 10 minutes. Verify the signature and return `2xx` within **5 seconds** with **no redirects**.
- **Railway server requirement:** Bind to `0.0.0.0` and read `PORT` from the environment (Railway injects `PORT` automatically; do not declare `PORT` in `bindings` or `vars`).

### Stream (Railway)

```jsonc
"delivery": { "type": "stream" }
```

The agent opens an outbound Socket.IO WebSocket connection to Photon — no public HTTP endpoint needed. On Railway, the deployment counts as online once the agent connects with the key from `photon.project.secret` within 10 minutes of startup.

## Bindings

`bindings` (up to 32 entries) maps your app's environment variable names to Photon-provided values. Photon writes them before the agent starts (as service variables on Railway, or into `hosts.vercel.environments` on Vercel — where `photon.project.secret` and `photon.webhook.secret` are marked **sensitive** so nobody can read them back, and the rest are **encrypted**).

Write each entry as a source string or `{ "from": "<source>", "format": "csv" | "json" }`:

| Source | Value Photon writes |
| --- | --- |
| `photon.project.id` | Project ID (`pho_prj_…`). |
| `photon.project.secret` | Fresh project API key (`project:read`, `project:write`, `insights:write`). Required for **stream** online detection; checker warns (`W_NO_PROJECT_SECRET`) if omitted. Earlier offline deploys' keys are revoked when a new deploy starts. |
| `photon.api.url` | Photon API root origin **without `/v1`** (e.g. `https://api.photon.codes`). |
| `photon.webhook.secret` | Webhook signing secret. **Required by all webhook templates** (both Vercel and Railway) — Photon only creates the deployment's webhook when this is bound. Webhook delivery only (`E_BINDING_NEEDS_WEBHOOK`). |
| `photon.owner.phones` | Shared line: paired phone numbers/addresses (deploy fails if nobody is paired). Dedicated line or lineless channel: empty (`""` in `csv`, `[]` in `json`), since Photon does not pair an owner handle beforehand. General-purpose assistants may treat empty as answering everyone; privileged or personal agents (e.g., local/container execution) should instead use runtime pairing or require explicit local owner configuration rather than silently dropping messages. |
| `photon.line.number` | Dedicated line number, or the shared line number of the first pairing. Refuses deploy with `LINE_PENDING` while a dedicated line is still provisioning; fails on lineless channels. |
| `photon.deployment.id` | Deployment ID (`pho_dpl_…`). |

Binding rules & caveats:

- `format` (`"csv"` default, or `"json"`) applies only to `photon.owner.phones`.
  - **Run it yourself caveat:** Local setup instructions pass a plain handle (not a JSON array) for allowed users, and do not supply `photon.api.url`, `photon.line.number`, or `photon.deployment.id`. Default `photon.api.url` to `https://api.photon.codes`, treat `photon.deployment.id` / `photon.line.number` as optional locally (or document them), and accept CSV/single handles alongside JSON if you use `format: "json"`.
- Binding the same source under multiple names writes the same value to each (keys and webhooks are created once).
- **Env var naming rules** (shared by `bindings` and `vars`):
  - 1–128 chars matching `^[A-Z_][A-Z0-9_]{0,127}$`.
  - Reserved names/prefixes (`E_ENV_RESERVED`): `HOME`, `PATH`, `PORT`, `PWD`, `SHELL`, or prefixes `PHOTON_INTERNAL_`, `VERCEL_`, `RAILWAY_`, `CF_`, `NOW_`.
  - Cannot appear in both `bindings` and `vars` (`E_ENV_COLLISION`).

## Variables

`vars` (up to 32 entries; deploy values up to 4,096 chars each) defines values users enter at deploy time or Photon generates automatically.

| Type | Valid value | Dashboard control |
| --- | --- | --- |
| `string` *(default)* | any text | text box |
| `secret` | any text | password box |
| `url` | `http://` or `https://` URL | text box |
| `email` | email address | text box |
| `phone` | E.164 number (e.g. `+14155550123`) | text box |
| `enum` | one of `options` | dropdown |
| `boolean` | `true` or `false` | switch |
| `integer` | whole number | numeric text box |

Variable fields:

- `title` *(required)*: field label, 1–64 chars.
- `description`: field hint, up to 280 chars.
- `link`: `https://` URL rendered as a "Get one" link in the hint (inspected by reviewers).
- `required`: defaults to `true` unless `default` or `generate` is set (`W_REQUIRED_WITH_DEFAULT` if both `required: true` and `default` are set).
- `default`: fallback when left empty. Must match `type`, `options` (for `enum`), and `pattern` (`E_VAR_DEFAULT`; use unquoted JSON literals for `boolean` and `integer`, such as `false` or `30`, even though hosts inject env vars as strings). Not allowed on `secret` or generated variables.
- `placeholder`: up to 128 chars. Not allowed on generated variables. Keep key placeholders short so they don't trigger `E_SECRET_LITERAL` (e.g. `"sk-or-v1-…"`).
- `pattern`: regex up to 256 chars. Matches anywhere in the string unless anchored with `^…$`. Catastrophic-backtracking regexes fail (`E_VAR_PATTERN_UNSAFE`).
- `options` *(required for `enum`; ignored on other types)*: 1–50 strings or `{ "value", "label" }` objects (`label` max 64 chars).
- `advanced`: `true` places the field in a collapsible **Advanced** section (opens automatically if no shown field is required).
- `generate`: `{ "type": "random", "bytes": 32, "encoding": "hex" }` (`bytes` 16–64, default `32`; `encoding` `"hex"` or `"base64url"`). Must set `"type": "secret"` with no `default` or `placeholder`. Hidden from the user; freshly generated per deploy.

Where values are collected:

- **Railway:** Collected on the New project page before deploy starts, validated, and written straight to the Railway service (never stored by Photon).
- **Vercel:** Bindings, defaults, and generated secrets are written once Vercel creates the project. If there are user-filled variables, the user enters them on the New project page before Vercel builds (never stored by Photon). All `secret` variables (including generated ones) are written as **sensitive** variables on Vercel; others are **encrypted**.
- **Run it yourself:** The page collects required non-secret fields and puts them in the coding-agent instructions, leaving secrets for the user to add locally. **Generated variables are not included** in those instructions — document how to generate them in your setup guide (e.g. `openssl rand -hex 32`).

## Hosts

| Host | Supported `delivery.type` | Notes |
| --- | --- | --- |
| `vercel` | `webhook` | Clones the mirror into the user's GitHub account. |
| `railway` | `webhook`, `stream` | Builds from your committed `Dockerfile` or runs a digest-pinned image. |
| **Run it yourself** | `webhook`, `stream` | Always offered last (omit `hosts` for local-only). |

The New project page lists your declared hosts **in the order their keys appear in `hosts`**, using the first as the default, followed by **Run it yourself**. A webhook template can declare both `vercel` and `railway`.

### `hosts.vercel`

- `rootDirectory`: `"."` (default) or `./…` (e.g. `"./apps/agent"`).
- `environments`: non-empty array of `"production"` (default), `"preview"`, or `"development"`. Photon only tracks production builds.

### `hosts.railway`

- `build`: defaults to `{ "type": "dockerfile", "path": "Dockerfile" }`.
  - `{ "type": "dockerfile", "path": "Dockerfile" }`: `path` is relative to `rootDirectory`; every pulled `FROM` must be pinned by digest.
  - `{ "type": "image", "image": "<image>@sha256:<64-hex>" }`: runs a prebuilt, Photon-ready multi-arch image pinned by lowercase SHA-256 digest (no `Dockerfile` or cloned source code needed; reviewers confirm the image comes from a public, auditable source/build).
- `rootDirectory`: `"."` (default) or `./…`.
- `start`: optional start command override, up to 512 chars.
- `volumes`: at most one volume, `[{ "mountPath": "/data", "sizeMB": 512 }]` (`mountPath` absolute path; optional `sizeMB` ≥ 128, applied when first created).
- `restartPolicy`: `"on-failure"` (default), `"always"`, or `"never"`.
- `replicas`: only `1` is allowed (ignored by Photon).

## Run it yourself

- `selfRun.guide`: `./` file path inside your repository with optional `#anchor` (e.g. `"./README.md#run-it-yourself"` for a standalone template, or a dedicated file like `"./docs/photon-setup.md"` when wrapping or forking a large upstream repo so coding agents reading the full file aren't sidetracked by upstream `Quick Start` instructions). The schema also accepts `https://`, **but this registry requires a local `./` file**. Defaults to your repository's `README.md`.
- `selfRun.envFile`: filename with no directory separator, `".env"` by default.

## Error and warning codes

Errors fail the check (exit `1`); warnings print without failing. Codes marked *needs a newer Photon* mean the manifest uses a feature this version of `@photon-ai/template` doesn't support yet.

| Code | Meaning |
| --- | --- |
| `E_TOO_LARGE` | File exceeds 64 KiB. |
| `E_PARSE`, `E_NOT_OBJECT` | Invalid JSONC, or top-level value isn't an object. |
| `E_SCHEMA` | Missing required field, wrong type/shape, or unknown field (use `x-` for extensions). |
| `E_UNKNOWN_VALUE` | Unrecognized closed enum value (channel, delivery, binding, var type, etc.). *Needs a newer Photon.* |
| `E_SPEC_TOO_NEW` | `specVersion` > 1. *Needs a newer Photon.* |
| `E_DATE_INVALID` | `compatibilityDate` is not a valid calendar date. |
| `E_DATE_TOO_OLD`, `E_DATE_TOO_NEW`, `E_DATE_IN_FUTURE` | `compatibilityDate` is before `2026-10-13`, after the newest date this version knows (*needs a newer Photon*), or in the future. |
| `E_FLAG_UNKNOWN` | Unrecognized compatibility flag. *Needs a newer Photon.* |
| `E_CHANNEL_DUPLICATE` | Same channel `type` listed more than once. |
| `E_DEFAULT_LINE` | `defaultLine` is not in `lines`. |
| `E_ENV_RESERVED` | Binding or variable uses a reserved name or prefix. |
| `E_ENV_COLLISION` | Same name appears in both `bindings` and `vars`. |
| `E_BINDING_NEEDS_WEBHOOK` | `photon.webhook.secret` bound without `delivery.type: "webhook"`. |
| `W_NO_PROJECT_SECRET` | Warning: no binding uses `photon.project.secret`. |
| `E_VAR_PATTERN_UNSAFE` | Variable `pattern` risks catastrophic backtracking. |
| `E_VAR_DEFAULT` | Variable `default` does not match its `type`, `options`, or `pattern`. |
| `W_REQUIRED_WITH_DEFAULT` | Warning: variable has both `required: true` and `default`. |
| `E_HOST_DELIVERY` | Declared host does not support `delivery.type`. |
| `E_ICON_MISSING`, `E_COVER_MISSING` | Referenced `icon` or `cover` file does not exist in the repo. |
| `E_SECRET_LITERAL` | A string (anywhere except `$schema`, including `x-` fields and descriptions) looks like a real credential (`pho_sk_`, `whsec_`, `sk-`, `ghp_`, `xox…-`). |
| `W_PATH_MISSING` | Warning (workspace manifests only): listed template directory does not exist. |
