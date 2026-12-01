// Checks each file a pull request adds or changes under templates/ against
// the author's repository it names: the tag points to the commit, and
// photon.jsonc at that commit is a template Photon can list and a reviewer
// can trust to run what the commit holds.
//
// It reads the pull request and the author's repository only as data, through
// GitHub's API and git ls-remote, and never runs code from either.

import { execFile } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { readTemplate } from "@photon-ai/template";
import templatePackage from "@photon-ai/template/package.json" with {
  type: "json",
};
import { parse } from "jsonc-parser";

const run = promisify(execFile);

const ORGANIZATION = "photon-comm";
const ENTRY_FILE = /^templates\/([a-z0-9]+(?:-[a-z0-9]+)*)\.json$/;
const REPOSITORY =
  /^https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100})$/;
const TAG = /^(?!.*\.\.)[A-Za-z0-9][A-Za-z0-9._/+-]{0,127}$/;
const COMMIT = /^[0-9a-f]{40}$/;
const PINNED = /@sha256:[0-9a-f]{64}$/;
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

/**
 * Dependency manifests, each with the lockfiles that pin what it declares, so
 * one commit always installs the same dependencies.
 */
const MANIFESTS = new Map([
  [
    "package.json",
    [
      "package-lock.json",
      "npm-shrinkwrap.json",
      "pnpm-lock.yaml",
      "yarn.lock",
      "bun.lock",
      "bun.lockb",
    ],
  ],
  ["deno.json", ["deno.lock"]],
  ["deno.jsonc", ["deno.lock"]],
  ["pyproject.toml", ["uv.lock", "poetry.lock", "pdm.lock"]],
  ["requirements.txt", ["uv.lock", "poetry.lock", "pdm.lock"]],
  ["Pipfile", ["Pipfile.lock"]],
  ["Cargo.toml", ["Cargo.lock"]],
  ["go.mod", ["go.sum"]],
  ["Gemfile", ["Gemfile.lock"]],
  ["composer.json", ["composer.lock"]],
  ["mix.exs", ["mix.lock"]],
]);

const pass = (text) => ({ ok: true, text });
const fail = (text) => ({ ok: false, text });
const note = (text) => ({ ok: null, text });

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
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`GitHub answered ${response.status} for ${path}`);
  }
  return accept.endsWith(".raw") ? response.text() : response.json();
};

const contents = (repository, path, ref) =>
  github(
    `/repos/${repository}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(ref)}`,
    "application/vnd.github.raw"
  );

/** The commit a tag points to, or null when the repository has no such tag. */
const tagCommit = async (repository, tag) => {
  const ref = `refs/tags/${tag}`;
  // No stored credentials, so a repository only counts when it's public.
  const { stdout } = await run(
    "git",
    [
      "-c",
      "credential.helper=",
      "ls-remote",
      `https://github.com/${repository}.git`,
      ref,
      `${ref}^{}`,
    ],
    { env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }, timeout: 60_000 }
  );
  const refs = new Map(
    stdout
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split("\t").reverse())
  );
  // An annotated tag points to a tag object; ^{} is the commit under it.
  return refs.get(`${ref}^{}`) ?? refs.get(ref) ?? null;
};

/** Every file and directory at a commit, or null when GitHub can't list them all. */
const treeAt = async (repository, commit) => {
  const tree = await github(
    `/repos/${repository}/git/trees/${commit}?recursive=1`
  );
  if (!tree || tree.truncated) {
    return null;
  }
  const files = new Set();
  const directories = new Set();
  for (const item of tree.tree) {
    if (item.type === "blob") {
      files.add(item.path);
    } else if (item.type === "tree") {
      directories.add(item.path);
    }
  }
  return { directories, files };
};

/** A path photon.jsonc gives, such as "./apps/web", as a path from the root. */
const fromRoot = (path) => {
  const normalized = posix
    .normalize(path)
    .replace(/^(\.\/)+/, "")
    .replace(/\/+$/, "");
  return normalized === "" ? "." : normalized;
};

const isUnder = (path, directory) =>
  directory === "." || path === directory || path.startsWith(`${directory}/`);

const parseVersion = (version) => {
  const match = VERSION.exec(version);
  return {
    core: match.slice(1, 4).map(BigInt),
    pre: match[4] ? match[4].split(".") : [],
  };
};

/** Semver precedence: negative when a comes first, positive when b does. */
const compareVersions = (a, b) => {
  const x = parseVersion(a);
  const y = parseVersion(b);
  for (let i = 0; i < 3; i += 1) {
    if (x.core[i] !== y.core[i]) {
      return x.core[i] < y.core[i] ? -1 : 1;
    }
  }
  // A pre-release comes before its release.
  if (x.pre.length === 0 || y.pre.length === 0) {
    return y.pre.length - x.pre.length;
  }
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i += 1) {
    const [p, q] = [x.pre[i], y.pre[i]];
    if (p === undefined || q === undefined) {
      return p === undefined ? -1 : 1;
    }
    if (p !== q) {
      const [pn, qn] = [/^\d+$/.test(p), /^\d+$/.test(q)];
      if (pn && qn) {
        return BigInt(p) < BigInt(q) ? -1 : 1;
      }
      if (pn !== qn) {
        return pn ? -1 : 1;
      }
      return p < q ? -1 : 1;
    }
  }
  return 0;
};

/** Each image a Dockerfile builds FROM without pinning it by digest. */
const unpinnedImages = (dockerfile) => {
  const stages = new Set();
  const unpinned = [];
  for (const line of dockerfile.replace(/\\\r?\n/g, " ").split(/\r?\n/)) {
    const words = line.trim().split(/\s+/);
    if (words[0]?.toUpperCase() !== "FROM") {
      continue;
    }
    const [image, as, stage] = words
      .slice(1)
      .filter((word) => !word.startsWith("--"));
    // scratch and earlier stages aren't pulled from anywhere.
    const pulled =
      image &&
      image.toLowerCase() !== "scratch" &&
      !stages.has(image.toLowerCase());
    if (pulled && !PINNED.test(image)) {
      unpinned.push(image);
    }
    if (as?.toUpperCase() === "AS" && stage) {
      stages.add(stage.toLowerCase());
    }
  }
  return unpinned;
};

/**
 * The version a listed photon.jsonc gives. It was read with the rules of its
 * day, which today's may not take, so only its version is read.
 */
const listedVersion = (text) => {
  const version = parse(text ?? "", [], { allowTrailingComma: true })?.version;
  return typeof version === "string" && VERSION.test(version) ? version : null;
};

const sameRepository = (a, b) => {
  const plain = (url) =>
    url.trim().toLowerCase().replace(/\/+$/, "").replace(/\.git$/, "");
  return plain(a) === plain(b);
};

/** Whether two registry entries name the same repository, tag and commit. */
const sameEntry = (a, b) =>
  sameRepository(a.repository, b.repository) &&
  a.tag === b.tag &&
  a.commit === b.commit;

let organizationNames;

/**
 * The name each public template in photon-comm has, mapped to its repository.
 * An archived one was delisted, and its name stays taken.
 */
const takenNames = async () => {
  if (!organizationNames) {
    organizationNames = new Map();
    for (let page = 1; ; page += 1) {
      const repositories = await github(
        `/orgs/${ORGANIZATION}/repos?type=public&per_page=100&page=${page}`
      );
      for (const repository of repositories) {
        const text = await contents(
          repository.full_name,
          "photon.jsonc",
          repository.default_branch
        );
        if (text === null) {
          continue;
        }
        const read = readTemplate(text);
        const name = read.status === "listed" ? read.manifest.name : read.name;
        if (name) {
          organizationNames.set(name, repository.full_name);
        }
      }
      if (repositories.length < 100) {
        return organizationNames;
      }
    }
  }
  return organizationNames;
};

/** A registry file's fields, or why it isn't one. */
const parseEntry = (text) => {
  let entry;
  try {
    entry = JSON.parse(text);
  } catch (error) {
    return { error: `It isn't JSON: ${error.message}` };
  }
  const keys =
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? Object.keys(entry).sort().join()
      : "";
  if (keys !== "commit,repository,tag") {
    return {
      error:
        'It has to be an object with exactly "repository", "tag" and "commit".',
    };
  }
  const { commit, repository, tag } = entry;
  if (
    typeof repository !== "string" ||
    !REPOSITORY.test(repository) ||
    repository.endsWith(".git")
  ) {
    return {
      error:
        '"repository" has to be a GitHub repository URL, such as https://github.com/alice/weather-agent.',
    };
  }
  if (typeof tag !== "string" || !TAG.test(tag)) {
    return { error: '"tag" has to be the name of a tag, such as v1.3.0.' };
  }
  if (typeof commit !== "string" || !COMMIT.test(commit)) {
    return { error: '"commit" has to be a full 40-character commit SHA.' };
  }
  const [, owner, name] = REPOSITORY.exec(repository);
  return { commit, repository, slug: `${owner}/${name}`, tag };
};

/**
 * Every entry the registry has listed on main, newest first, with the file it
 * was in and the registry commit that listed it.
 */
const registryHistory = async () => {
  const { stdout } = await run(
    "git",
    ["log", "--diff-filter=AMR", "--format=%H", "--name-only", "--", "templates/"],
    { timeout: 60_000 }
  );
  const history = [];
  let at;
  for (const line of stdout.split("\n").filter(Boolean)) {
    if (COMMIT.test(line)) {
      at = line;
    } else if (ENTRY_FILE.test(line)) {
      const { stdout: text } = await run("git", ["show", `${at}:${line}`], {
        timeout: 60_000,
      });
      const entry = parseEntry(text);
      if (!entry.error) {
        history.push({ ...entry, at, file: line });
      }
    }
  }
  return history;
};

/**
 * Checks one template at the commit its registry file names, once the tag is
 * known to point there. `previous` is its entry on main, if it has one, and
 * `newName` says whether the name is new to the registry. `listings` are the
 * entries the template was listed with on main, and `relisted` is the one
 * this entry matches, if a rollback restores it.
 */
export const checkCommit = async ({
  entry,
  listings = [],
  name,
  newName,
  previous,
  relisted,
}) => {
  const results = [];
  const tree = await treeAt(entry.slug, entry.commit);
  if (!tree) {
    return [fail(`GitHub can't list every file at ${entry.commit}.`)];
  }
  if (!tree.files.has("photon.jsonc")) {
    return [fail("The repository has no photon.jsonc at its root.")];
  }
  const inRepository = (path) => {
    const relative = fromRoot(path);
    return (
      relative === "." ||
      tree.files.has(relative) ||
      tree.directories.has(relative)
    );
  };

  const read = readTemplate(
    (await contents(entry.slug, "photon.jsonc", entry.commit)) ?? "",
    { fileExists: inRepository }
  );
  if (read.status !== "listed") {
    const why =
      read.status === "needs_newer_photon"
        ? [read.message]
        : read.errors;
    return [
      fail(
        `photon.jsonc doesn't pass @photon-ai/template ${templatePackage.version}: ${why.join(" ")}`
      ),
    ];
  }
  const manifest = read.manifest;
  results.push(
    pass(`photon.jsonc passes @photon-ai/template ${templatePackage.version}.`)
  );

  results.push(
    manifest.name === name
      ? pass(`The template is named ${name}, like its file.`)
      : fail(
          `photon.jsonc names the template ${manifest.name}, but its file is templates/${name}.json.`
        )
  );
  // Deployments record a template's name and version, so a listed template
  // keeps its name, and a delisted one's name isn't given to another.
  const file = `templates/${name}.json`;
  const renamed = listings.find((listing) => listing.file !== file);
  if (renamed) {
    results.push(
      fail(
        `This template was listed as ${renamed.file}; a template keeps the name it was listed with.`
      )
    );
  } else if (newName) {
    // Every listing is this file's, newest first.
    const [last] = listings;
    if (last && !sameRepository(last.repository, entry.repository)) {
      results.push(
        fail(
          `${file} was listed for ${last.repository}; a delisted template's name isn't given to another one.`
        )
      );
    } else if (last) {
      results.push(pass(`The name ${name} was listed for this repository before.`));
    } else {
      const taken = (await takenNames()).get(manifest.name);
      results.push(
        taken
          ? fail(`The name ${manifest.name} is taken by ${taken}.`)
          : pass(`The name ${manifest.name} isn't taken in ${ORGANIZATION}.`)
      );
    }
  }

  if (previous && !sameRepository(previous.repository, entry.repository)) {
    results.push(
      note(
        `The repository changes from ${previous.repository} to ${entry.repository}.`
      )
    );
  }
  // One version number for one commit, so deployments can be traced by version.
  if (relisted) {
    results.push(
      note(
        `This entry was listed at registry commit ${relisted.at.slice(0, 7)}, so its version doesn't have to be higher.`
      )
    );
  } else if (listings.length > 0) {
    // Each listing had to be higher than every one before it, and a rollback
    // repeats an earlier one, so the latest listing that repeats none holds
    // the highest version.
    const highest = listings.find(
      (listing, i) =>
        !listings.slice(i + 1).some((earlier) => sameEntry(earlier, listing))
    );
    const listed = listedVersion(
      await contents(highest.slug, "photon.jsonc", highest.commit)
    );
    const at = highest.at.slice(0, 7);
    if (listed === null) {
      results.push(
        fail(`The photon.jsonc listed at registry commit ${at} has no version to compare with.`)
      );
    } else {
      results.push(
        compareVersions(manifest.version, listed) > 0
          ? pass(`Version ${manifest.version} is higher than ${listed}, the highest listed before.`)
          : fail(
              `Version ${manifest.version} has to be higher than ${listed}, listed at registry commit ${at}.`
            )
      );
    }
  }

  const { railway, vercel } = manifest.hosts;
  if (railway?.build.type === "image") {
    results.push(
      fail(
        `Railway runs the image ${railway.build.image} instead of building the repository; use a Dockerfile build, so what runs is the reviewed code.`
      )
    );
  } else if (railway) {
    // Railway reads only the root directory, and the Dockerfile path from it.
    const root = fromRoot(railway.rootDirectory);
    const dockerfile = fromRoot(
      posix.join(root, railway.build.path.replace(/^\/+/, ""))
    );
    if (tree.files.has(dockerfile)) {
      const unpinned = unpinnedImages(
        (await contents(entry.slug, dockerfile, entry.commit)) ?? ""
      );
      results.push(
        unpinned.length === 0
          ? pass(`Railway builds ${dockerfile}, and every FROM in it is pinned by digest.`)
          : fail(
              `${dockerfile} builds FROM ${unpinned.join(", ")} without a digest; pin each, such as node:24@sha256:<digest>.`
            )
      );
    } else {
      results.push(fail(`Railway builds ${dockerfile}, which isn't in the repository.`));
    }
  }

  /** Whether a lockfile next to a manifest or above it, within `limit`, pins it. */
  const isLocked = async (path, limit) => {
    const lockfiles = MANIFESTS.get(posix.basename(path));
    for (let directory = posix.dirname(path); isUnder(directory, limit); ) {
      const prefix = directory === "." ? "" : `${directory}/`;
      if (lockfiles.some((lockfile) => tree.files.has(`${prefix}${lockfile}`))) {
        return true;
      }
      if (directory === ".") {
        break;
      }
      directory = posix.dirname(directory);
    }
    // Once a requirements.txt has a hash, pip checks every dependency against
    // one. A hash in a comment doesn't count, and pip takes only these three.
    return (
      posix.basename(path) === "requirements.txt" &&
      /--hash[=\s]+sha(?:256|384|512):/.test(
        ((await contents(entry.slug, path, entry.commit)) ?? "").replace(
          /(^|\s)#.*$/gm,
          ""
        )
      )
    );
  };
  // Railway pulls only its root directory, so the lockfile has to be in it;
  // Vercel also installs from a workspace's lockfile above its root.
  const scopes = [];
  if (railway) {
    const root = fromRoot(railway.rootDirectory);
    scopes.push({ limit: root, root });
  }
  if (vercel) {
    scopes.push({ limit: ".", root: fromRoot(vercel.rootDirectory) });
  }
  if (scopes.length === 0) {
    scopes.push({ limit: ".", root: "." });
  }
  for (const { limit, root } of scopes) {
    const where = root === "." ? "the repository" : root;
    const manifests = [...tree.files].filter(
      (path) => MANIFESTS.has(posix.basename(path)) && isUnder(path, root)
    );
    if (manifests.length === 0) {
      results.push(
        note(
          `There's no dependency manifest in ${where}, such as package.json or pyproject.toml, so no lockfile is needed.`
        )
      );
      continue;
    }
    const unlocked = [];
    for (const path of manifests) {
      if (!(await isLocked(path, limit))) {
        unlocked.push(path);
      }
    }
    if (unlocked.length === 0) {
      results.push(
        pass(`Each dependency manifest in ${where} has a lockfile: ${manifests.join(", ")}.`)
      );
    }
    for (const path of unlocked) {
      const [lockfile] = MANIFESTS.get(posix.basename(path));
      results.push(
        fail(
          `${path} has no lockfile next to it or above it${limit === "." ? "" : ` within ${limit}`}, such as ${lockfile}${posix.basename(path) === "requirements.txt" ? ", and doesn't pin its dependencies with --hash" : ""}.`
        )
      );
    }
  }

  const { guide } = manifest.selfRun;
  if (guide?.startsWith("https://")) {
    results.push(
      fail(
        `selfRun.guide links to ${guide}; it has to be a file in the repository, so it's part of what's reviewed.`
      )
    );
  } else if (guide) {
    const file = fromRoot(guide.replace(/#.*$/, ""));
    results.push(
      tree.files.has(file)
        ? pass(`selfRun.guide is ${guide}, in the repository.`)
        : fail(`selfRun.guide is ${guide}, which isn't in the repository.`)
    );
  }

  const source = manifest.links.source;
  if (!source) {
    results.push(fail(`photon.jsonc has no links.source; set it to ${entry.repository}.`));
  } else {
    results.push(
      sameRepository(source, entry.repository)
        ? pass(`links.source is ${entry.repository}.`)
        : fail(`links.source is ${source}, not ${entry.repository}.`)
    );
  }
  return results;
};

/**
 * Checks one registry file a pull request adds or changes. `before` is the
 * file's path on main, `previousText` the entry it replaces there, if any,
 * and `newName` says whether the template's name is new to the registry.
 * `history` is every entry the registry has listed on main.
 */
export const checkEntry = async ({
  before,
  history = [],
  name,
  newName,
  previousText,
  text,
}) => {
  const entry = parseEntry(text);
  if (entry.error) {
    return { results: [fail(entry.error)] };
  }
  const listed = previousText === null ? null : parseEntry(previousText);
  const previous = listed?.error ? null : listed;
  // The entries this template was listed with: its file's, and those of any
  // file naming its repository, which a rename leaves behind. A repository
  // holds one template, at its root.
  const listings = history.filter(
    (listing) =>
      listing.file === before ||
      sameRepository(listing.repository, entry.repository)
  );
  // An entry listed before, as a rollback restores, had its tag checked then.
  const relisted = listings.find((listing) => sameEntry(listing, entry));

  let tagged;
  try {
    tagged = await tagCommit(entry.slug, entry.tag);
  } catch {
    return {
      results: [fail(`${entry.repository} can't be read; it has to be a public repository.`)],
    };
  }
  const results = [];
  if (tagged === entry.commit) {
    results.push(pass(`Tag ${entry.tag} points to ${entry.commit}.`));
  } else if (relisted) {
    results.push(
      note(
        `Tag ${entry.tag} no longer points to ${entry.commit}, but it did when registry commit ${relisted.at.slice(0, 7)} listed it.`
      )
    );
  } else {
    return {
      results: [
        fail(
          tagged
            ? `Tag ${entry.tag} points to ${tagged}, not ${entry.commit}.`
            : `${entry.repository} has no tag ${entry.tag}.`
        ),
        note("The other checks run once the tag points to the commit."),
      ],
    };
  }
  results.push(
    ...(await checkCommit({ entry, listings, name, newName, previous, relisted }))
  );
  // Two dots: the diff from the listed commit itself, not from where the two
  // histories meet, which differ once the author rewrites history.
  const review =
    previous && sameRepository(previous.repository, entry.repository)
      ? `https://github.com/${entry.slug}/compare/${previous.commit}..${entry.commit}`
      : `https://github.com/${entry.slug}/tree/${entry.commit}`;
  return { results, review };
};

const pullRequestFiles = async (repository, number) => {
  const files = [];
  for (let page = 1; ; page += 1) {
    const batch = await github(
      `/repos/${repository}/pulls/${number}/files?per_page=100&page=${page}`
    );
    files.push(...batch);
    if (batch.length < 100) {
      return files;
    }
  }
};

/** GitHub's workflow commands escape these in a message and a property. */
const escapeData = (value) =>
  value.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const escapeProperty = (value) =>
  escapeData(value).replace(/:/g, "%3A").replace(/,/g, "%2C");

const main = async () => {
  const repository = process.env.GITHUB_REPOSITORY;
  const head = process.env.HEAD_SHA;
  const files = await pullRequestFiles(repository, process.env.PULL_REQUEST);

  const reports = [];
  const outside = [];
  let history;
  for (const file of files) {
    const path = file.filename;
    if (!path.startsWith("templates/")) {
      outside.push(path);
      continue;
    }
    if (file.status === "removed") {
      reports.push({ path, results: [note("Removed: the template leaves the registry.")] });
      continue;
    }
    const match = ENTRY_FILE.exec(path);
    if (!match) {
      reports.push({
        path,
        results: [fail("templates/ holds one <name>.json per template, named after it.")],
      });
      continue;
    }
    // main, checked out here with its history, holds the entry as it's listed
    // now and every entry it was listed with before.
    const before = file.status === "renamed" ? file.previous_filename : path;
    const previousText =
      ENTRY_FILE.test(before) && existsSync(before)
        ? readFileSync(before, "utf8")
        : null;
    try {
      history ??= await registryHistory();
      const text = await contents(repository, path, head);
      reports.push({
        path,
        ...(await checkEntry({
          before,
          history,
          name: match[1],
          newName: previousText === null || before !== path,
          previousText,
          text,
        })),
      });
    } catch (error) {
      reports.push({ path, results: [fail(`The check couldn't finish: ${error.message}`)] });
    }
  }

  const lines = ["# Registry check", ""];
  if (outside.length > 0) {
    lines.push(
      `This pull request also changes files outside templates/: ${outside.map((path) => `\`${path}\``).join(", ")}.`,
      ""
    );
  }
  if (reports.length === 0) {
    lines.push("No file under templates/ changes.");
  }
  let failed = false;
  for (const { path, results, review } of reports) {
    lines.push(`## ${path}`, "");
    for (const { ok, text } of results) {
      lines.push(`- ${ok === true ? "✅" : ok === false ? "❌" : "ℹ️"} ${text}`);
      if (ok === false) {
        failed = true;
        console.log(
          `::error file=${escapeProperty(path)},title=Registry check::${escapeData(text)}`
        );
      }
    }
    if (review) {
      lines.push("", `Review the code: ${review}`);
    }
    lines.push("");
  }
  const summary = lines.join("\n");
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  }
  if (failed) {
    process.exitCode = 1;
  }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
