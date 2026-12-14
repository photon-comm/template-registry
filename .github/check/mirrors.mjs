// Checks that each outside template's mirror in photon-comm is at the commit
// its templates/<name>.json lists, and that no mirror is left unarchived after
// its template was delisted. Photon's catalog serves the head of the default
// branch of every public, unarchived photon-comm repository, so a mirror that
// wasn't pushed after a merge keeps serving the version before it. Photon's
// own templates live in photon-comm and have no mirror.
//
// It reads public data only, through GitHub's API.

import { appendFileSync, readdirSync, readFileSync } from "node:fs";

const ORGANIZATION = "photon-comm";
// What a mirror's description starts with, as reviewers create them.
const MIRROR_DESCRIPTION = /^Read-only mirror of /;

const github = async (path, accept = "application/vnd.github+json") => {
  const token = process.env.GITHUB_TOKEN;
  const response = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: accept,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "User-Agent": "photon-template-registry",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`GitHub answered ${response.status} for ${path}`);
  }
  return accept === "application/vnd.github.sha"
    ? (await response.text()).trim()
    : response.json();
};

// Workflow commands read %, CR and LF specially.
const escapeData = (text) =>
  text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");

const sameUrl = (a, b) =>
  (a ?? "").trim().replace(/\/+$/, "").toLowerCase() ===
  b.trim().replace(/\/+$/, "").toLowerCase();

const repositories = [];
for (let page = 1; ; page += 1) {
  const batch = await github(
    `/orgs/${ORGANIZATION}/repos?type=public&per_page=100&page=${page}`
  );
  repositories.push(...batch);
  if (batch.length < 100) {
    break;
  }
}
const active = repositories.filter((repository) => !repository.archived);

const entries = readdirSync("templates")
  .filter((file) => file.endsWith(".json"))
  .sort()
  .map((file) => ({
    name: file.slice(0, -".json".length),
    ...JSON.parse(readFileSync(`templates/${file}`, "utf8")),
  }));

const rows = [];
const problems = [];
const listed = new Set();
for (const entry of entries) {
  const owner = new URL(entry.repository).pathname.split("/")[1];
  if (owner.toLowerCase() === ORGANIZATION) {
    continue;
  }
  // Reviewers point a mirror's homepage at the repository it mirrors.
  const mirror =
    active.find((repository) => sameUrl(repository.homepage, entry.repository)) ??
    active.find((repository) => repository.name === entry.name);
  if (!mirror) {
    rows.push(`| ${entry.name} | none | \`${entry.commit.slice(0, 8)}\` | | ❌ |`);
    problems.push(
      `templates/${entry.name}.json: no unarchived repository in ${ORGANIZATION} mirrors ${entry.repository}.`
    );
    continue;
  }
  listed.add(mirror.id);
  const head = await github(
    `/repos/${mirror.full_name}/commits/${encodeURIComponent(mirror.default_branch)}`,
    "application/vnd.github.sha"
  );
  const current = head === entry.commit;
  rows.push(
    `| ${entry.name} | [${mirror.full_name}](${mirror.html_url}) | \`${entry.commit.slice(0, 8)}\` | \`${head.slice(0, 8)}\` | ${current ? "✅" : "❌"} |`
  );
  if (!current) {
    problems.push(
      `templates/${entry.name}.json lists ${entry.commit}, but ${mirror.full_name}'s ${mirror.default_branch} is at ${head}.`
    );
  }
}
for (const repository of active) {
  if (listed.has(repository.id) || !MIRROR_DESCRIPTION.test(repository.description ?? "")) {
    continue;
  }
  rows.push(`| none | [${repository.full_name}](${repository.html_url}) | | | ❌ |`);
  problems.push(
    `${repository.full_name} is a mirror that no entry under templates/ lists; a delisted template's mirror is archived.`
  );
}

const summary = [
  "# Mirrors",
  "",
  "| Template | Mirror | Listed commit | Mirror's `main` | |",
  "| --- | --- | --- | --- | --- |",
  ...rows,
  "",
].join("\n");
console.log(summary);
for (const problem of problems) {
  console.log(`::error title=Mirrors::${escapeData(problem)}`);
}
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
}
if (problems.length > 0) {
  process.exitCode = 1;
}
