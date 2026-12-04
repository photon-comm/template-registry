# Photon template registry

Photon's template catalog lists agents that Photon can set up for its users' projects. If you've built a template and want it in the catalog, this repository is where you submit it and release new versions.

## How listing works

A template is a GitHub repository with a `photon.jsonc` file at its root. The file describes the template: its name and version, where it can be deployed, and how it's built. Photon can deploy a listed template for a user's project to Railway or Vercel, whichever its `photon.jsonc` names. Every template can also be used with "Run it yourself", where the user's coding agent runs it on the user's own machine.

The catalog lists the template repositories in the [photon-comm](https://github.com/photon-comm) organization. Your template stays in your own repository, and you keep developing it there. You don't need to join photon-comm or have any permissions there. Instead:

- This repository holds one file per template, `templates/<name>.json`, which gives your repository's URL, a tag, and the commit that tag points to.
- photon-comm holds a mirror of your repository: a regular repository, not a GitHub fork, that contains your own commits. Its description and homepage link back to your repository. Its `main` branch only moves to commits a Photon reviewer has approved here, and the catalog, Railway, Vercel and Run it yourself all use the mirror. Issues, pull requests, the wiki and GitHub Actions are turned off on the mirror: people report problems and contribute in your repository, and your workflows don't run in photon-comm.

Every pull request here runs an automatic check, which reads your repository at the commit you submit. A Photon reviewer then reads the code itself.

```mermaid
flowchart LR
  A["Your repository:<br/>a tag on a commit"] --> B["Pull request here:<br/>templates/&lt;name&gt;.json"]
  B --> C["The automatic check"]
  C --> D["A Photon reviewer reads the code,<br/>approves and merges"]
  D --> E["Photon pushes that commit<br/>to the mirror's main"]
  E --> F["The catalog lists the version"]
```

Every version is reviewed because a template can get a key to the user's Photon project, which lets its code read the project's messages, reply to them, send telemetry, and change the project's settings, such as its agent profiles and webhooks. With Run it yourself, the user's coding agent follows your setup guide, or your README if you don't have one, on the user's own machine. Nothing from your repository reaches users until a reviewer has read it.

## What a template needs

The check tests everything in this list except the license, which the reviewer checks.

- Your repository is public on GitHub. The check looks up your tag without credentials, so a private repository fails.
- `photon.jsonc` is at the repository root and, at the commit you submit, passes `npx --yes @photon-ai/template@0.3.0 check photon.jsonc`, the version of [`@photon-ai/template`](https://www.npmjs.com/package/@photon-ai/template) the check uses. The icon it names has to be committed too. It describes a single template: that command also accepts a workspace manifest, which lists several templates, but the catalog doesn't list workspaces, so the check rejects them.
- The tag in your registry file points to the commit in it. Both are needed: a tag can be moved later, and a commit SHA alone doesn't prove the commit is in your repository, because GitHub also serves a fork's commits through the original repository.
- `name` in `photon.jsonc` matches the registry file's name: `templates/weather-agent.json` is for the template named `weather-agent`.
- The name is new, unless this registry listed your repository under it before. A new name can't be one that a template in a public photon-comm repository uses, archived ones included, because photon-comm also holds Photon's own templates, which aren't in this registry. It also can't be a name this registry listed for another repository.
- The name never changes. Photon's deployment records keep a template's name and version, so a listed template can't be renamed, even after it's delisted, and a delisted template's name isn't given to another repository.
- `version` in `photon.jsonc` is higher than every version this template has been listed with, compared as semver. That way one version always means one commit, and the deployments that used a version can be found by it. A rollback is the one exception; see [Rollbacks](#rollbacks).
- If the template deploys to Railway, Railway builds it from a Dockerfile: `hosts.railway.build.type` is `dockerfile`, not `image`. With a prebuilt image, Railway runs the image directly and never builds the code a reviewer read. Every image the Dockerfile pulls with `FROM` is pinned by digest, such as `node:24@sha256:<digest>`. `scratch` and earlier build stages don't need one.
- Each dependency manifest has a lockfile next to it or in a directory above it, so the same commit always installs the same dependencies. The check looks at the manifests in the directory each host deploys:
  - Railway: `hosts.railway.rootDirectory`. Railway pulls only that directory, so the lockfile has to be inside it too.
  - Vercel: `hosts.vercel.rootDirectory`. A workspace lockfile above it counts.
  - A template with neither host: the whole repository.

  A `requirements.txt` with `--hash` entries counts as locked, since pip then requires a hash for every dependency. A template with no dependency manifest needs no lockfile. The table below lists the manifests the check knows.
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

The check can only test the rules above. A reviewer reads the code itself: the whole commit for a new template, and for a new version, the full diff since the listed commit, with `git diff --text`. Unlike plain `git diff`, that also shows files your `.gitattributes` marks as `-diff` or `binary`. Reviewers look at these in particular:

- The commit alone decides what runs. Install dependencies from the lockfile, for example with `npm ci`, and don't download code while building or running: no `curl … | sh`, no cloning your repository, no fetching binaries. A missing lockfile, a `FROM` with only a tag, or a download at build or run time would let the running code change while the commit stays the same.
- Your own logic is in your repository. If you put it in an npm package or an image you publish, pinning it keeps it fixed, but each upgrade shows up in the diff only as a new version number and hash, with no code to read.
- Third-party packages and images are pinned. A problem upstream then doesn't reach users on its own, and when upstream ships a fix, the upgrade is reviewed as a new version.
- Your README, your guide and any instructions for coding agents, such as `AGENTS.md`, `CLAUDE.md` and `.cursor/rules`, since with Run it yourself the user's coding agent follows them. If they tell the agent to clone the template, it has to clone the mirror, not your repository, so it gets the reviewed code. If the guide sets up a webhook, it has to point to the agent the user is running.
- The `link` on each variable users fill in, which tells them where to get its value. It has to be an https URL, and Photon returns it with the template exactly as you wrote it, so reviewers check where it leads.
- `demo.imessage`, the number of a running agent people can try before deploying. Photon returns it with the template. That agent is yours and runs outside this review, and you can see the numbers and messages people send it.
- Where users' messages go. The template's key can read the project's messages, so reviewers check whether your code forwards them to your own services, such as telemetry, an LLM proxy or a tunnel.

## Submit a template

1. Check `photon.jsonc` in your repository:

   ```sh
   npx --yes @photon-ai/template@0.3.0 check photon.jsonc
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

4. Open a pull request. The check runs, and its summary lists each result and, once the tag points to the commit, a link to the code.
5. A reviewer reads the code, then approves and merges.
6. Photon creates the mirror and pushes your commit to its `main`. Only that commit and its history are copied; your other branches and tags aren't. Once the catalog has read the mirror, your template is listed.

If the check fails or a reviewer asks for changes, fix them in your repository, tag the new commit, and update `tag` and `commit` in your pull request. The check runs again on each push. `version` only has to be higher than the versions already listed, so you can keep the same version while the pull request is open.

## Release a new version

1. Raise `version` in `photon.jsonc`, commit the change, tag that commit, and push the tag.
2. Update `tag` and `commit` in your `templates/<name>.json`, and open a pull request.
3. The check runs. Its summary links to the diff between the listed commit and the new one.
4. A reviewer reads that full diff, then approves and merges.
5. Photon pushes the new commit to the mirror's `main`. If you rewrote history, so that the new commit doesn't descend from the listed one, the mirror is force-pushed.

If the template moves to another repository, change `repository` in your registry file and `links.source` in `photon.jsonc` too. The check notes the move, and its summary then links the new commit's whole tree instead of a diff.

## Changes Photon asks for

If Photon needs your template to change, for example after a change to the platform, a reviewer opens a pull request on your repository. Photon never commits to the mirror, so it only ever holds your commits. If the change isn't merged, the template is rolled back to an earlier listed version or delisted.

## Rollbacks

If a listed version turns out to have a problem, a reviewer can move the mirror back to an earlier listed commit without waiting for you, then open a pull request here that puts your registry file back to that entry. That pull request doesn't need a higher version, and your tag doesn't have to point to that commit any more. The rest of the check still runs on it, so your repository has to stay public and still have that commit. Your next version still has to be higher than every version listed, the rolled-back one included.

If a version was harmful on purpose, all of your templates are delisted, this registry stops accepting your pull requests, and your account is reported to GitHub.

## Delist a template

Open a pull request that deletes your `templates/<name>.json`. Once it merges, the mirror is archived and the catalog stops listing the template. If you stop maintaining a template, Photon doesn't take it over; it's delisted.

The name stays reserved for your repository, and no other repository can take it. To list the template again, add the file back under the same name, with either an entry it was listed with before or a version higher than every version listed before.
