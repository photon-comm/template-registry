# Photon template registry

[Photon](https://photon.codes) puts AI agents on messaging apps such as iMessage: people text the agent, and it replies. Photon's template catalog lists agents that any Photon user can set up for their own project in a few steps. If you've built such an agent and want it in the catalog, this repository is where you submit it and release new versions.

This README covers what a template is, how it gets listed, what happens when someone deploys it, and every setting in a template's `photon.jsonc`.

## Before you start

These terms come up throughout this README:

- **Project**: what a Photon user sets up in Photon's dashboard: its channels, the messages people send it, and its settings.
- **Channel**: a messaging app the agent talks on, such as iMessage, WhatsApp or Telegram.
- **Line**: the phone number people text on iMessage or WhatsApp Personal. A shared line is a Photon number that many projects use: people pair the phone they text from with a project, so their messages reach that project. A dedicated line is a number only one project uses.
- **Agent**: the program your template runs. Photon delivers the messages people send, and the agent replies through Photon.
- **Template**: a public GitHub repository with a `photon.jsonc` file at its root, which describes an agent that users can deploy for their own projects.
- **Catalog**: the list of templates on the New project page of Photon's dashboard.
- **Host**: a cloud platform Photon deploys the agent to, in the user's own account: Railway or Vercel.
- **Run it yourself**: the option, offered for every template, of running the agent on the user's own machine. The user's coding agent, an AI coding tool such as Claude Code or Cursor, sets it up.
- **Registry check**: the automatic check that runs on every pull request in this repository.
- **Checker**: the `@photon-ai/template check` command, which tests a `photon.jsonc` file. The registry check applies the same tests.

## How listing works

You keep your template in your own repository and keep developing it there. Photon lists it from a mirror in the [photon-comm](https://github.com/photon-comm) organization, and this registry decides what the mirror holds. You don't need to join photon-comm or have any permissions there.

- Each listed template has one file here, `templates/<name>.json`, its registry file. It gives your repository's URL, a tag, and the commit that tag points to.
- The mirror is a regular repository in photon-comm, not a GitHub fork, and contains your own commits. Its `main` branch only moves to commits a Photon reviewer has approved here. The catalog, both hosts and **Run it yourself** all use the mirror, so users only get reviewed code.
- The mirror's description and homepage link back to your repository. Issues, pull requests, the wiki and GitHub Actions are turned off on it: people report problems and contribute in your repository, and your workflows don't run in photon-comm.

Every pull request here runs the registry check, which reads your repository at the commit you submit. A Photon reviewer then reads the code itself.

```mermaid
flowchart LR
  A["Your repository:<br/>a tag on a commit"] --> B["Pull request here:<br/>templates/&lt;name&gt;.json"]
  B --> C["The registry check"]
  C --> D["A Photon reviewer reads the code,<br/>approves and merges"]
  D --> E["Photon pushes that commit<br/>to the mirror's main"]
  E --> F["The catalog lists the version"]
```

Every version is reviewed because the agent gets the messages people send the user's project, and its API key for that project can also send telemetry and change the project's settings, such as its webhooks. With **Run it yourself**, the user's coding agent also follows your setup guide, or your README if you don't have one, on the user's own machine. Nothing from your repository reaches users until a reviewer has read it.

## What happens when someone uses your template

1. The user picks your template on the New project page. The page's address with `?template=<name>`, `/project/new?template=<name>`, opens it directly.
2. They choose which of your channels to set up first. On iMessage and WhatsApp Personal, they also choose a shared or a dedicated line. Telegram, WhatsApp Business, SMS and email are set up on the same page: it connects a Telegram bot, a WhatsApp Business account or an email domain, or buys an SMS number.
3. They choose where the agent runs: on your template's host, if it has one, or with **Run it yourself**.
   - **Railway**: the page asks for your variables. Photon checks the values, then makes a Railway project in the user's Railway workspace with one service named after your template, or reuses the project a failed deploy left there. Railway builds the service from the mirror with your Dockerfile, and Photon writes your bindings (values Photon provides, such as the agent's API key) and the variables to it before it runs.
   - **Vercel**: the user goes through Vercel's clone flow, which copies the mirror into a new repository in their GitHub account and makes a Vercel project with Photon's integration. Once Vercel has made the project, Photon writes your bindings to it, with the variables' defaults and generated values. If the template has variables the user fills in, the browser then comes back to the New project page, which asks for them. Photon writes them to the project and sends the browser back to Vercel, which builds with them.
   - **Run it yourself**: the page gives the user instructions for their coding agent. The instructions name the mirror, your setup guide and your env file, and say how to get a key for the project and set up a webhook with [Photon's CLI](https://photon.codes/docs/cli/installation).
4. On Railway and Vercel, Photon then waits for the agent to come online:
   - With stream delivery, which Railway uses, the agent is online once it connects to Photon with the key from the `photon.project.secret` binding. It has 10 minutes from when Railway starts it.
   - With webhook delivery, which Vercel uses, Photon sends your webhook a signed `webhook.ping` event every 15 seconds, for up to 10 minutes after Vercel finishes the build. The agent is online once it answers one with a 2xx status within 5 seconds. Photon doesn't follow redirects.

   If the agent isn't online in time, the deploy fails, and the user can retry it.
5. The page then shows where to text the agent on the channel, and waits for the agent's first reply.

## What a template needs

The registry check tests everything in this list except the license, which the reviewer checks.

- Your repository is public on GitHub. The registry check looks up your tag without credentials, so a private repository fails.
- `photon.jsonc` is at the repository root and passes `npx --yes @photon-ai/template@0.4.0 check photon.jsonc` at the commit you submit. 0.4.0 is the version of [`@photon-ai/template`](https://www.npmjs.com/package/@photon-ai/template) the registry check uses. The files it names, such as the icon and the cover, are committed. It describes a single template: `kind` isn't `workspace`.
- The tag in your registry file points to the commit in the same file. Both are needed: a tag can be moved later, and a commit SHA alone doesn't prove the commit is in your repository, because GitHub also serves a fork's commits through the original repository.
- `name` in `photon.jsonc` matches the registry file's name: `templates/weather-agent.json` is for the template named `weather-agent`.
- The name is free. No template in a public photon-comm repository uses it, archived ones included, since photon-comm also holds Photon's own templates, which aren't in this registry. And this registry has never listed it for another repository. A name this registry listed for your repository before is yours to use again.
- The name is permanent. Photon's deployment records keep each deployment's template name and version, so a listed template can't be renamed, even after it's delisted, and its name is never given to another repository.
- `version` in `photon.jsonc` is higher than every version this template has been listed with, compared as semver. That way one version always means one commit, and the deployments that used a version can be found by it. A rollback is the one exception; see [Rollbacks](#rollbacks).
- If the template deploys to Railway, Railway builds it from a Dockerfile in your repository: `hosts.railway.build` is a `dockerfile` build, which is the default, not an `image` one, and the Dockerfile is at its `path` inside `hosts.railway.rootDirectory`. With a prebuilt image, Railway would run the image directly and never build the code a reviewer read. Every image the Dockerfile pulls with `FROM` is pinned by digest, such as `node:24@sha256:<digest>`. `scratch` and earlier build stages don't need one.
- Each dependency manifest has a lockfile next to it or in a directory above it, so the same commit always installs the same dependencies. The registry check looks at the manifests in the directory each host deploys:
  - Railway: `hosts.railway.rootDirectory`. Railway pulls only that directory, so the lockfile has to be inside it too.
  - Vercel: `hosts.vercel.rootDirectory`. A workspace lockfile above it counts.
  - A template without a host: the whole repository.

  A `requirements.txt` with `--hash` entries counts as locked, since pip then requires a hash for every dependency. A template with no dependency manifest needs no lockfile. The table below lists the manifests the registry check knows.
- If you set `selfRun.guide`, it points to a file in your repository, such as `./README.md#run`, not an https link. The guide is then reviewed with your code and can't change afterwards.
- `links.source` is your repository's URL, the same one as in your registry file.
- `license` is an open source license, written as an SPDX identifier such as `MIT` or `Apache-2.0`, because the mirror republishes your code.

<details>
<summary>Dependency manifests and the lockfiles that count for them</summary>

| Manifest | Lockfiles |
| --- | --- |
| `package.json` | `package-lock.json`, `npm-shrinkwrap.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lock`, `bun.lockb` |
| `deno.json`, `deno.jsonc` | `deno.lock` |
| `pyproject.toml`, `requirements.txt` | `uv.lock`, `poetry.lock`, `pdm.lock` |
| `Pipfile` | `Pipfile.lock` |
| `Cargo.toml` | `Cargo.lock` |
| `go.mod` | `go.sum` |
| `Gemfile` | `Gemfile.lock` |
| `composer.json` | `composer.lock` |
| `mix.exs` | `mix.lock` |

</details>

## What reviewers look at

The registry check can only test the rules above. A reviewer reads the code itself: the whole commit for a new template, and for a new version, the full diff since the listed commit, with `git diff --text`. Unlike plain `git diff`, that also shows files your `.gitattributes` marks as `-diff` or `binary`. Reviewers look at these in particular:

- Where the running code comes from. It has to come from the commit alone: install dependencies from the lockfile, for example with `npm ci`, and don't download code while building or running, so no `curl … | sh`, no cloning your repository and no fetching binaries. A missing lockfile, a `FROM` with only a tag, or a download at build or run time would let the running code change while the commit stays the same.
- Where your own logic lives. Keep it in your repository. If you put it in an npm package or an image you publish, pinning it keeps it fixed, but each upgrade shows up in the diff only as a new version number and hash, with no code to read.
- Third-party packages and images. Pin them, so that a problem upstream doesn't reach users on its own, and an upstream fix reaches them as a new version that's reviewed.
- Instructions for coding agents: your README, your guide, and files such as `AGENTS.md`, `CLAUDE.md` and `.cursor/rules`, which the user's coding agent follows with **Run it yourself**. They shouldn't tell it to clone your repository: Photon's instructions already name the mirror, which holds the reviewed code. If your guide sets up a webhook, it points the webhook to the agent the user is running.
- The `link` on each variable users fill in. The New project page shows it in the field's hint, exactly as you wrote it, so reviewers check where it leads.
- Your `demo.imessage` number. Photon's API returns it with the template, and the agent behind it runs outside this review: you see the numbers and messages people send it.
- Where users' messages go. The agent gets the project's messages, so reviewers check whether your code forwards them to your own services, such as telemetry, an LLM proxy or a tunnel.

## Submit a template

1. Check `photon.jsonc` in your repository with the checker:

   ```sh
   npx --yes @photon-ai/template@0.4.0 check photon.jsonc
   ```

2. Tag the commit you want listed, push the tag, and get the commit's full SHA:

   ```sh
   git tag v1.0.0
   git push origin v1.0.0
   git rev-parse 'v1.0.0^{commit}'
   ```

3. Fork this repository and add `templates/<name>.json`, where `<name>` is the `name` in your `photon.jsonc`:

   ```json
   {
     "repository": "https://github.com/alice/weather-agent",
     "tag": "v1.0.0",
     "commit": "<the full 40-character commit SHA>"
   }
   ```

   The file is plain JSON, without comments, and has only these three fields. Write `repository` as `https://github.com/<owner>/<repo>`, without `.git` or a trailing slash.

4. Open a pull request. The registry check runs and writes a summary that lists each result and, once the tag points to the commit, links to the code.
5. A reviewer reads the code, then approves and merges.
6. Photon creates the mirror and pushes your commit to its `main`. Only that commit and its history are copied; your other branches and tags aren't. Once the catalog has read the mirror, your template is listed.

If the registry check fails or a reviewer asks for changes, fix them in your repository, tag the new commit, push the tag, and update `tag` and `commit` in your pull request. The registry check runs again on each push. `version` only has to be higher than the versions already listed, so you can keep the same version while the pull request is open.

## Maintaining a listed template

### Release a new version

1. Increase `version` in `photon.jsonc`, commit the change, tag that commit, and push the tag.
2. Update `tag` and `commit` in your `templates/<name>.json`, and open a pull request.
3. The registry check runs. Its summary links to the diff between the listed commit and the new one.
4. A reviewer reads that full diff, then approves and merges.
5. Photon pushes the new commit to the mirror's `main`. If you rewrote history, so that the new commit doesn't descend from the listed one, the mirror is force-pushed.

If the template moves to another repository, change `repository` in your registry file and `links.source` in `photon.jsonc` too. The registry check notes the move, and its summary then links to the whole tree at the new commit instead of a diff.

### Changes Photon asks for

If Photon needs your template to change, for example after a change to the platform, a reviewer opens a pull request on your repository. Photon never commits to the mirror, so it only ever holds your commits. If the change isn't merged, the template is rolled back to an earlier listed version or delisted.

### Rollbacks

If a listed version turns out to have a problem, a reviewer can move the mirror back to an earlier listed commit without waiting for you, then open a pull request here that changes your registry file back to that entry. That pull request doesn't need a higher version, and your tag doesn't have to point to that commit any more. The rest of the registry check still runs on it, so your repository has to stay public and still have that commit. Your next version still has to be higher than every version listed, the rolled-back one included.

If a version was harmful on purpose, all of your templates are delisted, this registry stops accepting your pull requests, and your account is reported to GitHub.

### Delisting

Open a pull request that deletes your `templates/<name>.json`. Once it merges, the mirror is archived and the catalog stops listing the template. If you stop maintaining a template, Photon doesn't take it over; it's delisted.

The name stays reserved for your repository, and no other repository can take it. To list the template again, add the file back under the same name, with either an entry it was listed with before or a version higher than every version listed before.

## photon.jsonc reference

`photon.jsonc` is JSON that may contain `//` and `/* */` comments and trailing commas, up to 64 KiB. Photon reads the one at the root of the repository, at the latest commit of the default branch, which for a listed template is the mirror's `main`.

Check the file with `npx --yes @photon-ai/template@0.4.0 check photon.jsonc`. The checker exits with code 1 when the file has an error, and with code 2 when it can't read the file. Warnings are printed but don't fail it. The JSON Schema is in the same package, as `@photon-ai/template/schema/v1.json`.

Unknown fields are errors, so a misspelled field fails the checker instead of being ignored. For your own notes or tools, add fields whose names start with `x-`; Photon ignores them. They're allowed at the top level and in `links`, each channel, `delivery`, a binding written as an object, each variable, `hosts`, `hosts.vercel`, `hosts.railway`, `selfRun` and `checks`.

Some fields are accepted but not used by Photon yet. This reference says so where that's the case; you can leave those out.

| Field | Required | What it's for |
| --- | --- | --- |
| `specVersion` | yes | The file format's version, `1` |
| `compatibilityDate` | yes | The Photon behavior the template was written against |
| `name` | yes | The template's id |
| `version` | yes | The template's version |
| `title` | yes | The template's name on the New project page |
| `description` | yes | What the template does, for search |
| `channels` | yes | The messaging apps the agent works on |
| `delivery` | yes | How messages reach the agent |
| `icon`, `cover` | no | The template's icon, and the picture on its card |
| `categories` | no | Words people can search for it by |
| `bindings` | no | Values Photon gives the agent, such as its key |
| `vars` | no | Values the user fills in when deploying, or that Photon generates |
| `hosts` | no | The host Photon can deploy the agent to, and how |
| `selfRun` | no | How **Run it yourself** sets the agent up |
| `license`, `links` | for this registry | The license, and links such as your repository |
| `author`, `demo` | no | Who made the template, and a number to try it on |
| `checks` | no | Not used yet |
| `$schema`, `kind`, `compatibilityFlags` | no | Not needed for a listed template |

### A complete example

A webhook template for Vercel, on iMessage:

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
  "cover": "./cover.png",
  "categories": ["weather"],
  "author": { "name": "Alice", "url": "https://github.com/alice" },
  "license": "MIT",
  "links": { "source": "https://github.com/alice/weather-agent" },

  "channels": [{ "type": "imessage", "lines": ["shared", "dedicated"], "defaultLine": "shared" }],
  "delivery": { "type": "webhook", "path": "/api/photon", "signature": "standard-webhooks" },

  // Photon writes these before the first build.
  "bindings": {
    "PHOTON_PROJECT_ID": "photon.project.id",
    "PHOTON_API_KEY": "photon.project.secret",
    "PHOTON_WEBHOOK_SECRET": "photon.webhook.secret"
  },

  // The user fills this in during the deploy.
  "vars": {
    "WEATHER_API_KEY": {
      "type": "secret",
      "title": "Weather API key",
      "description": "The agent looks up forecasts with it.",
      "link": "https://example.com/weather-api/keys"
    }
  },

  "hosts": {
    "vercel": { "environments": ["production"] }
  },
  "selfRun": { "guide": "./README.md#run-it-yourself" }
}
```

For Railway, the same template would use stream delivery, no `photon.webhook.secret`, and a Railway host:

```jsonc
"delivery": { "type": "stream" },
"bindings": {
  "PHOTON_PROJECT_ID": "photon.project.id",
  "PHOTON_API_KEY": "photon.project.secret"
},
"hosts": {
  "railway": { "build": { "type": "dockerfile" } }
}
```

### Format version and compatibility

- `specVersion` (required): `1`. A file with a higher number needs a newer Photon, so the checker fails it.
- `compatibilityDate` (required): the date of the Photon behavior your template was written against, in `YYYY-MM-DD` form. Use `2026-10-13` for now: it's both Photon's first compatibility date and the newest one the checker knows, and the checker also rejects dates in the future.
- `compatibilityFlags`: leave it out. Photon defines no flags yet, so any flag fails the checker as needing a newer Photon.
- `kind`: leave it out, or write `template`, the default. This registry doesn't accept `workspace` files, which list several templates, each in its own directory.
- `$schema`: Photon ignores it. Editors can use it to find the schema.

### Name, title and pictures

- `name` (required): 3 to 63 characters, lowercase letters and digits with single hyphens between them, such as `weather-agent`. It's the template's id. The New project page's address uses it, and a deploy names the Railway service, or the Vercel project and its repository, after it. In photon-comm, the first repository to use a name keeps it. Once listed, the name never changes.
- `version` (required): the template's version, in semver form such as `1.2.0` or `1.2.0-beta.1`, without a `+build` part. Photon records it on every deployment. Each release in this registry needs a higher version.
- `title` (required): up to 64 characters. The name people see: on the template's card, in the setup's steps, in the project name the page suggests (such as "Acme's Weather Agent"), and in the names of the keys Photon makes for the agent (such as "Weather Agent on Railway").
- `description` (required): up to 240 characters. The New project page's search matches it, but the page doesn't show it.
- `icon`: a PNG or SVG file in your repository, written as a path from the folder that holds `photon.jsonc`, starting with `./`, such as `./icon.png`. The path can't contain spaces or `..`. The template's card shows the icon on a white square, and the project preview at the side of the New project page, shown on wide screens, has it on a white circle. Without an icon, the card shows a generic chat icon. The file has to exist, or the checker fails.
- `cover`: a PNG, JPEG, WebP or SVG file, written the same way as `icon`. It's the picture on the template's card. Without one, the card shows art Photon draws from the template's name. The file has to exist, or the checker fails. Nothing checks the rest, but the picture should be:
  - 3:1, at least 1200 × 400 px, and best 1500 × 500 px. An SVG's `viewBox` should be 3:1.
  - Opaque. The card's background follows the page's light or dark theme, and your picture doesn't.
  - Self-contained, if it's an SVG: the page shows it as an image, which loads nothing it links to, so embed its fonts and images.
  - Under 500 KB.
- `categories`: up to 5 different words, each up to 32 characters of lowercase letters and digits with single hyphens between them, such as `["weather", "travel"]`. The New project page's search matches them, but the page doesn't show them.

### Details about the template

- `license`: an SPDX identifier, up to 64 characters. This registry needs one, and it has to be an open source license. Photon doesn't use it otherwise.
- `links`: `source` (an https URL), and `docs` and `support` (an https URL or a `./` path, with an optional `#anchor`). This registry needs `source`, set to your repository's URL. Photon doesn't use them yet.
- `author`: `name` (required in `author`, up to 64 characters), `url` (an https URL) and `email`. Photon doesn't use it yet.
- `demo`: an object with `imessage`, the phone number of an agent running from this template that people can text before deploying, in international format, such as `+14155550123`. Photon's API returns it with the template, but the New project page doesn't show it yet.

### Channels

`channels` (required) lists the messaging apps the agent works on: at least one, with each `type` at most once. The setup asks which one to set up first and offers them in your order; the first is the default.

- `{ "type": "imessage" }` and `{ "type": "whatsapp_personal" }` take two more fields:
  - `lines`: the kinds of line the template works on, `["shared"]`, `["dedicated"]` or both, which is the default. The setup only offers these.
  - `defaultLine`: the kind of line the setup starts on, `shared` by default. It has to be one of `lines`, or the checker fails, so a template with `"lines": ["dedicated"]` needs `"defaultLine": "dedicated"`. When the template offers both, a project that already has a dedicated line starts on `dedicated`, and a user who isn't an owner or admin of the organization starts on `shared`, even when `defaultLine` is `dedicated`.
- `{ "type": "whatsapp_business" }`, `{ "type": "telegram" }`, `{ "type": "sms" }` and `{ "type": "email" }` take no other fields. The New project page sets these channels up before the deploy: it connects a Telegram bot, a WhatsApp Business account or an email domain, or buys an SMS number.

WhatsApp Personal isn't offered to every project yet.

### Delivery

`delivery` (required) says how messages reach the agent, and with that, which host it can run on.

Webhook delivery, for Vercel: Photon POSTs each message to your deployment.

```jsonc
"delivery": { "type": "webhook", "path": "/api/photon", "signature": "standard-webhooks" }
```

- `path` (required): where on the deployment Photon POSTs messages, starting with `/`, up to 256 characters. Photon sends them to that path on the Vercel project's production domain.
- `signature` (required): the signing scheme your code checks, `standard-webhooks` or `spectrum-v0`. Photon doesn't read this field. Use `standard-webhooks`: every delivery carries the Standard Webhooks headers (`webhook-id`, `webhook-timestamp` and `webhook-signature`), signed with the secret the `photon.webhook.secret` binding gives your code. Don't rely on the `spectrum-v0` headers (`x-spectrum-signature` and `x-spectrum-timestamp`): the `webhook.ping` that checks whether the agent is online never has them, so code that requires them answers it with an error, and the agent never comes online.
- `events`: `["message.received"]`, the default and the only value. Photon doesn't read it: your webhook gets the project's `message.received` events. To see whether the agent is online, Photon also sends it `webhook.ping` events, which your code has to answer with a 2xx status, as it does every delivery.

Stream delivery, for Railway: the agent keeps a connection to Photon open, so it needs no public address.

```jsonc
"delivery": { "type": "stream" }
```

### Bindings

`bindings` gives your code values Photon provides, under the environment variable names it already reads. Photon writes them before the agent runs: as variables on the Railway service, or as encrypted environment variables on the Vercel project, in the environments `hosts.vercel.environments` names.

Write a binding as the name of its source, or as an object with `from` and `format`:

```jsonc
"bindings": {
  "PHOTON_PROJECT_ID": "photon.project.id",
  "PHOTON_API_KEY": "photon.project.secret",
  "ALLOWED_USERS": { "from": "photon.owner.phones", "format": "json" }
}
```

| Source | What Photon writes |
| --- | --- |
| `photon.project.id` | The project's id, `pho_prj_…`. |
| `photon.project.secret` | A new API key for this deployment, for the agent's calls to Photon. It can also send telemetry and change the project's settings, such as its webhooks. When a new deploy of the project starts, Photon revokes the keys of its earlier deployments that never came online. With stream delivery, Photon counts the agent as online once it connects with this key, so a Railway template needs this binding. The checker warns when no binding uses it. |
| `photon.api.url` | The address of Photon's API. |
| `photon.webhook.secret` | The secret Photon signs your webhook's deliveries with. Photon only creates the webhook for a deployment through this binding, so a Vercel template needs it. It works only with webhook delivery. |
| `photon.owner.phones` | On a shared line, the phone numbers and addresses paired with the project's line. With nobody paired, the deploy fails and asks the user to pair their phone. On a dedicated line, or a channel without lines, an empty list: an empty string in `csv`, `[]` in `json`. |
| `photon.line.number` | The project's dedicated line number, or else the shared line number of its first pairing. While the project's dedicated line is still waiting for its number, Photon refuses the deploy with `LINE_PENDING`; deploy again once the number is assigned. On a channel without lines, or with neither, the deploy fails. |
| `photon.deployment.id` | The deployment's id, `pho_dpl_…`. |

- `format` sets how a list is written: `csv` (comma-separated, the default) or `json` (a JSON array). Only `photon.owner.phones` is a list, so other sources ignore it.
- A name is 1 to 128 capital letters, digits and underscores, and doesn't start with a digit. It can't be `HOME`, `PATH`, `PORT`, `PWD` or `SHELL`, start with `PHOTON_INTERNAL_`, `VERCEL_`, `RAILWAY_`, `CF_` or `NOW_`, or also be the name of a variable.
- A source bound under several names gets the same value under all of them.

### Variables

`vars` lists values the user fills in when they deploy, or that Photon generates. Each key is the environment variable's name, under the same rules as a binding's name.

```jsonc
"vars": {
  "WEATHER_API_KEY": {
    "type": "secret",
    "title": "Weather API key",
    "description": "The agent looks up forecasts with it.",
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
  "SESSION_SECRET": { "type": "secret", "title": "Session secret", "generate": { "type": "random" } }
}
```

- `title` (required): the field's label, up to 64 characters.
- `type`: what kind of value it is. Photon checks it, and the New project page shows a field to match:

  | Type | The value | The field |
  | --- | --- | --- |
  | `string` (the default) | any text | a text box |
  | `secret` | any text | a password box |
  | `url` | an http or https URL | a text box |
  | `email` | an email address | a text box |
  | `phone` | a phone number in international format, such as `+14155550123` | a text box |
  | `enum` | one of the `options` | a dropdown |
  | `boolean` | `true` or `false` | a switch |
  | `integer` | a whole number | a text box for numbers |

- `description`: a hint shown with the field, up to 280 characters.
- `link`: an https URL for where to get the value, shown as a "Get one" link in the field's hint.
- `required`: whether the user has to fill it in. It defaults to `true`, unless the variable has a `default` or is generated. A field left empty takes the default. The checker warns when a variable is `required` and also has a default.
- `default`: the value when the field is left empty. It has to fit the type (a boolean for `boolean`, a whole number for `integer`, text otherwise), be one of `options` for `enum`, and match `pattern`. A `secret` can't have a default.
- `placeholder`: text shown in the empty field, up to 128 characters.
- `pattern`: a regular expression the value has to match, up to 256 characters. Photon looks for a match anywhere in the value, so start it with `^` and end it with `$` to match the whole value. The checker rejects patterns that can take very long to run.
- `options` (required for `enum`): the choices, 1 to 50 of them, each either text or an object with `value` and `label`, as above. Photon ignores `options` on other types.
- `advanced`: `true` puts the field under a folded **Advanced** section. The section starts open when none of the fields the page shows is required, Advanced ones included.
- `generate`: `{ "type": "random" }` has Photon generate the value; the user never sees it. `bytes` sets how many random bytes, from 16 to 64, 32 by default, and `encoding` how they're written, `hex` (the default) or `base64url`. A generated variable has to be a `secret`, and can't have a `default` or a `placeholder`. Each deploy gets a new value. A retry keeps it, except a Vercel retry of a deploy that failed while Photon set the project up, which writes everything again with a new value.

When Photon asks for the values depends on where the agent runs:

- **Railway**: on the New project page, before the deploy starts. Photon checks the values, then writes them to the Railway service along with the bindings.
- **Vercel**: once Vercel has made the project and before it builds. The browser comes back to the New project page, which asks for them. Photon checks the values, writes them to the Vercel project's environments in `hosts.vercel.environments`, and sends the browser back to Vercel, which then builds with them. The user has an hour from when Photon set the project up. After that, the deploy stops, and they have to start a new one. Once they've given the values, Vercel has another hour to start building, or the deploy fails and the user can retry it.
- **Run it yourself**: the New project page shows the fields that aren't secrets. Its instructions for the coding agent include the values typed into them, and leave the secrets, and any required value left empty, for the user to fill in. Generated variables aren't part of these instructions, so your guide should say how to fill them in.

On Railway and Vercel, Photon passes the values straight to the host and never stores them. A deploy takes at most 32 values, each up to 4,096 characters.

### Hosts

`hosts` names the host Photon can deploy the template to, and how. Each host needs its own kind of delivery, or the checker fails: Vercel needs webhook delivery, and Railway needs stream delivery. So a template has one host at most. The New project page offers it first, as the default, and **Run it yourself** after it. A template without `hosts` is offered only as **Run it yourself**.

`hosts.vercel`:

- `rootDirectory`: the directory in your repository that Vercel's clone makes the project from: `.` (the default), or a path starting with `./`, such as `./apps/agent`.
- `environments`: the Vercel environments Photon writes the bindings and variables to, any of `production` (the default), `preview` and `development`. Photon only follows production builds.

`hosts.railway`:

- `build`: how Railway builds the service. Without it, Railway builds with the `Dockerfile` in `rootDirectory`.
  - `{ "type": "dockerfile", "path": "Dockerfile" }` builds with your Dockerfile. `path` is the Dockerfile's path inside `rootDirectory`, `Dockerfile` by default.
  - `{ "type": "image", "image": "<image>@sha256:<digest>" }` runs a prebuilt image, pinned by digest, instead. This registry only accepts `dockerfile`.
- `rootDirectory`: the directory in your repository that Railway builds: `.` (the default), or a path starting with `./`, such as `./apps/agent`.
- `start`: a command Railway starts the service with, instead of the image's own, up to 512 characters.
- `volumes`: at most one volume, with `mountPath`, an absolute path in the container, and optionally `sizeMB`, at least 128. With `sizeMB`, Photon sets the volume's size when it first makes it.
- `restartPolicy`: when Railway restarts the service: `on-failure` (the default), `always` or `never`.
- `replicas`: only `1` is allowed. Photon doesn't read it.

### Run it yourself

`selfRun` configures **Run it yourself**, which Photon offers for every template: the user's coding agent runs the template on their own machine.

- `guide`: the setup guide the coding agent follows, written as a `./` path in your repository with an optional `#anchor`, such as `./README.md#run-it-yourself`. `photon.jsonc` also accepts an https URL, but this registry requires a path. Without a guide, the coding agent follows your README.
- `envFile`: the file the coding agent writes the project's values to: a file name without a directory, `.env` by default.

### Checks

Photon doesn't read `checks` yet. `checks.online` and `checks.done` are meant to say when the agent counts as online and what the last setup step waits for. Today Photon always works as described in [What happens when someone uses your template](#what-happens-when-someone-uses-your-template).

### Error and warning codes

The checker reports these codes. An error fails the file; a warning doesn't. The errors marked "needs a newer Photon" mean the file uses something this version of Photon can't read.

| Code | What it means |
| --- | --- |
| `E_TOO_LARGE` | The file is over 64 KiB. |
| `E_PARSE`, `E_NOT_OBJECT` | The file isn't JSON with comments, or isn't an object. |
| `E_SCHEMA` | A field is missing, has the wrong shape, or isn't one the format knows. |
| `E_UNKNOWN_VALUE` | A value from a fixed list, such as a channel or variable type, isn't one this version knows. Needs a newer Photon. |
| `E_SPEC_TOO_NEW` | `specVersion` is above 1. Needs a newer Photon. |
| `E_DATE_INVALID` | `compatibilityDate` isn't a real date. |
| `E_DATE_TOO_OLD`, `E_DATE_TOO_NEW`, `E_DATE_IN_FUTURE` | `compatibilityDate` is before `2026-10-13`, after the newest date this version knows (needs a newer Photon), or in the future. |
| `E_FLAG_UNKNOWN` | A compatibility flag this version doesn't know. Needs a newer Photon. |
| `E_CHANNEL_DUPLICATE` | A channel type is listed more than once. |
| `E_DEFAULT_LINE` | `defaultLine` isn't one of `lines`. |
| `E_ENV_RESERVED` | A binding or variable uses a reserved name. |
| `E_ENV_COLLISION` | A name is both a binding and a variable. |
| `E_BINDING_NEEDS_WEBHOOK` | `photon.webhook.secret` is bound without webhook delivery. |
| `W_NO_PROJECT_SECRET` | Warning: no binding uses `photon.project.secret`. |
| `E_VAR_PATTERN_UNSAFE` | A variable's `pattern` can take very long to run. |
| `E_VAR_DEFAULT` | A variable's `default` doesn't fit its type, its `options` or its `pattern`. |
| `W_REQUIRED_WITH_DEFAULT` | Warning: a variable is `required` and also has a default. |
| `E_HOST_DELIVERY` | A host doesn't match `delivery`. |
| `E_ICON_MISSING`, `E_COVER_MISSING` | The icon or cover file doesn't exist. |
| `E_SECRET_LITERAL` | A value looks like a real credential, such as a Photon key, a webhook secret, an `sk-` key, a GitHub token or a Slack token. This covers every string in the file except `$schema`, `x-` fields and descriptions included. |
