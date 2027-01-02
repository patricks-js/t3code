// Checks that this fork is whole. CI runs it before every tag; run it after every merge.
//
//   node p3/verify.mjs             markers, guardrails and themes (a second, no dependencies needed)
//   node p3/verify.mjs --markers   markers and themes only, for a checkout without history
//   node p3/verify.mjs --full      all of it, plus this fork's catalogs, its tests and check:changed
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

const root = NodePath.resolve(import.meta.dirname, "..");
const flags = new Set(process.argv.slice(2));
/** Upstream files this fork may touch before the run warns. Raise it on purpose, not by accident. */
const UPSTREAM_FILE_BUDGET = 40;
/** Keep in step with p3/KEEP.md: a merge that drops rows would otherwise pass. */
const MINIMUM_ROWS = 39;

const problems = [];
const warnings = [];
const read = (file) => NodeFS.readFileSync(NodePath.join(root, file), "utf8");
const exists = (file) => NodeFS.existsSync(NodePath.join(root, file));
const git = (...args) => {
  const result = NodeChildProcess.spawnSync("git", args, { cwd: root, encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : null;
};

function checkMarkers() {
  const rows = read("p3/KEEP.md")
    .split("\n")
    .filter((line) => line.startsWith("| ") && line.includes("`"))
    .map((line) =>
      line
        .split(/(?<!\\)\|/)
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );
  if (rows.length < MINIMUM_ROWS) {
    problems.push(`p3/KEEP.md lists ${rows.length} customizations, expected ${MINIMUM_ROWS}.`);
  }
  for (const [name, , fileCell, markerCell, testCell] of rows) {
    const file = /^`(.+)`$/.exec(fileCell ?? "")?.[1];
    const marker = /^`(.+)`$/.exec(markerCell ?? "")?.[1];
    if (file === undefined || marker === undefined) {
      problems.push(`p3/KEEP.md: "${name}" needs a file and a marker in backticks.`);
    } else if (!exists(file) || !read(file).includes(marker)) {
      problems.push(`Lost: ${name} (${file} no longer contains ${marker})`);
    }
    const test = /^`(.+)`$/.exec(testCell ?? "")?.[1];
    if (test !== undefined && !exists(test)) problems.push(`Lost: the test of ${name} (${test})`);
  }
  return rows.length;
}

const OURS =
  /^(p3\/|\.github\/README\.md$|\.github\/workflows\/p3-|apps\/web\/gt\.p3\.config\.json$|(apps|packages)\/[^/]+\/src\/p3\/)/;

function checkGuardrails() {
  const base = ["origin/main", "main"]
    .map((ref) => git("merge-base", "HEAD", ref))
    .find((commit) => commit !== null);
  if (base === undefined) {
    problems.push("No `main` to compare with. Fetch it: git fetch origin main");
    return null;
  }
  const changed = [
    git("diff", "--name-only", "--no-renames", base),
    git("ls-files", "--others", "--exclude-standard"),
  ]
    .flatMap((text) => (text ? text.split("\n") : []))
    .filter((file) => !OURS.test(file));
  for (const file of changed) {
    if (/^apps\/[^/]+\/src\/i18n\/translations\//.test(file)) {
      problems.push(`${file}: an official catalog. Put texts in apps/web/src/p3/i18n instead.`);
    }
    if (/^apps\/server\/src\/persistence\/Migrations/.test(file)) {
      problems.push(`${file}: T3 Code's migrations. Ours go in apps/server/src/p3/persistence.`);
    }
    if (file.startsWith(".repos/")) problems.push(`${file}: vendored, never edited here.`);
  }
  const source = changed.filter((file) => !/\.test\.tsx?$/.test(file));
  if (source.length > UPSTREAM_FILE_BUDGET) {
    warnings.push(
      `This fork touches ${source.length} upstream files, over its budget of ${UPSTREAM_FILE_BUDGET}.`,
    );
  }
  return source.length;
}

function checkThemes() {
  for (const directory of ["p3/themes", "p3/settings"]) {
    for (const name of NodeFS.readdirSync(NodePath.join(root, directory))) {
      if (!name.endsWith(".json")) continue;
      const file = `${directory}/${name}`;
      try {
        const value = JSON.parse(read(file));
        if (directory === "p3/themes" && (!value.name || !value.appearance || !value.colors)) {
          problems.push(`${file}: a theme needs a name, an appearance and colors.`);
        }
      } catch (error) {
        problems.push(`${file}: ${error.message}`);
      }
    }
  }
}

function run(title, command, args, cwd = root) {
  console.log(`\n▶ ${title}`);
  const bin = NodePath.join(root, "node_modules/.bin");
  const { status } = NodeChildProcess.spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, PATH: `${bin}${NodePath.delimiter}${process.env.PATH}` },
  });
  if (status !== 0) problems.push(`${title} failed.`);
}

const rows = checkMarkers();
checkThemes();
const touched = flags.has("--markers") ? null : checkGuardrails();

if (flags.has("--full") && problems.length === 0) {
  run(
    "This fork's translations",
    "node",
    ["node_modules/gt/bin/main.js", "generate", "--check", "--config", "gt.p3.config.json"],
    NodePath.join(root, "apps/web"),
  );
  run("This fork's tests", "vp", [
    "test",
    "run",
    "p3",
    "apps/server/src/p3",
    "apps/web/src/p3",
    "packages/shared/src/p3",
  ]);
  run("Checks of the changed files", "vp", ["run", "check:changed", "--compact"]);
}

for (const warning of warnings) console.warn(`WARNING: ${warning}`);
for (const problem of problems) console.error(`FAILED: ${problem}`);
console.log(
  `\n${rows} customizations listed${touched === null ? "" : `, ${touched} upstream files touched`}, ${problems.length} problems.`,
);
process.exit(problems.length === 0 ? 0 : 1);
