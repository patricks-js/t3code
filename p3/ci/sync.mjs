// The git side of .github/workflows/p3-sync-and-release.yml. It runs on a checkout of `p3`:
//
//   sync.mjs prepare   merges T3 Code's release locally and decides the next tag; pushes nothing of it
//   sync.mjs publish   pushes main, p3 and the tag at once, after the checks passed
//   sync.mjs report    the checks failed after a merge: leaves the p3-sync/ branch the app reads
import * as NodeFS from "node:fs";

import { isUpstreamTag } from "../../packages/shared/src/p3/version.ts";
import { fetchUpstreamTag, git, isAncestor, lines, remoteTags, succeeds } from "./git.mjs";
import { planSync } from "./plan.mjs";

const SKIPS_CI = /\[(skip ci|ci skip|no ci|skip actions|actions skip)\]|^skip-checks: *true/im;
const { env } = process;
const pushUrl = env.PUSH_URL ?? "origin";

const append = (file, text) => {
  if (file) NodeFS.appendFileSync(file, `${text}\n`);
};
const output = (name, value) => append(env.GITHUB_OUTPUT, `${name}=${value}`);
const summary = (text) => {
  append(env.GITHUB_STEP_SUMMARY, text);
  console.log(text);
};
const remoteHead = (branch) =>
  git("ls-remote", "--heads", "origin", `refs/heads/${branch}`).split("\t")[0];

/** `main` mirrors the newest official release. An older one asked for by hand never moves it back. */
function mirrorRefspecs(release) {
  const main = remoteHead("main");
  if (main === release) return [];
  if (env.TARGET_IS_LATEST !== "true") return [];
  return [`--force-with-lease=refs/heads/main:${main}`, `${release}:refs/heads/main`];
}

/** Leaves the release on its own branch, for the app and for whoever solves it. `p3` is untouched. */
function leaveMarker({ target, release, parent, kind, files }) {
  const message = [
    `chore: ${target} needs a hand`,
    "",
    `p3-upstream-commit: ${release}`,
    `p3-sync-problem: ${kind}`,
    `p3-sync-run: ${env.RUN_URL ?? ""}`,
    ...(files.length === 0 ? [] : ["", "Files:", ...files.map((file) => `- ${file}`)]),
  ].join("\n");
  const commit = git("commit-tree", `${parent}^{tree}`, "-p", parent, "-m", message);
  const branch = `refs/heads/p3-sync/${target}`;
  git("push", "--quiet", "--atomic", pushUrl, ...mirrorRefspecs(release), `+${commit}:${branch}`);
  const title = kind === "merge" ? "conflicts with this fork" : "merged, but the checks failed";
  console.log(`::error::T3 Code ${target} ${title}. p3 was not changed.`);
  summary(
    [
      `## T3 Code ${target} ${title}`,
      "",
      "`p3` was not changed and nothing was released.",
      ...(files.length === 0 ? [] : ["", ...files.map((file) => `- \`${file}\``)]),
      "",
      "Merge it by hand with `p3/KEEP.md` at your side, or press **Solve in a chat** in the app.",
    ].join("\n"),
  );
}

function prepare() {
  const mode = env.MODE || "sync_and_release";
  const scheduled = env.GITHUB_EVENT_NAME === "schedule";
  const target = env.TARGET_TAG;
  if (!isUpstreamTag(target)) throw new Error(`Not a stable T3 Code tag: ${target}`);

  const head = git("rev-parse", "HEAD");
  const release = fetchUpstreamTag(target);
  const plan = planSync({
    mode,
    scheduled,
    target,
    targetMerged: isAncestor(release, head),
    tags: remoteTags(),
    commitsSince: (tag) => {
      git("fetch", "--quiet", "--no-tags", "origin", `refs/tags/${tag}`);
      return Number(git("rev-list", "--count", `FETCH_HEAD..${head}`));
    },
  });

  if (plan.merge) {
    const marker = remoteHead(`p3-sync/${target}`);
    if (scheduled && marker !== "") {
      git("fetch", "--quiet", "--no-tags", "origin", marker);
      // The same p3 would fail the same way every six hours, and mail its owner each time.
      if (isAncestor(head, marker)) {
        output("changed", "false");
        return summary(`T3 Code ${target} still waits for a hand, on \`p3-sync/${target}\`.`);
      }
    }
    if (!succeeds("merge", "--no-ff", "-m", `chore: sync upstream ${target}`, release)) {
      const files = lines(git("diff", "--name-only", "--diff-filter=U"));
      if (files.length === 0) throw new Error(`git could not merge ${target}`);
      git("merge", "--abort");
      leaveMarker({ target, release, parent: head, kind: "merge", files });
      process.exitCode = 1;
      return;
    }
  }

  if (plan.tag !== null && SKIPS_CI.test(git("log", "-1", "--pretty=%B"))) {
    throw new Error(`The last commit asks to skip CI, which would also skip building ${plan.tag}.`);
  }
  const changed = plan.merge || plan.tag !== null;
  output("changed", changed);
  output("merged", plan.merge);
  output("tag", plan.tag ?? "");
  output("release", release);
  if (!changed) {
    const mirror = mirrorRefspecs(release);
    if (mirror.length > 0) git("push", "--quiet", pushUrl, ...mirror);
    summary(`Nothing to do: \`p3\` already contains T3 Code ${target}.`);
  }
}

function publish() {
  const { TARGET_TAG: target, TAG: tag, RELEASE: release } = env;
  const refs = [...mirrorRefspecs(release), "HEAD:refs/heads/p3"];
  if (tag) refs.push(`HEAD:refs/tags/${tag}`);
  if (isAncestor(release, "HEAD") && remoteHead(`p3-sync/${target}`) !== "") {
    refs.push(`:refs/heads/p3-sync/${target}`);
  }
  git("push", "--quiet", "--atomic", pushUrl, ...refs);
  summary(`\`p3\` contains T3 Code ${target}. New release: ${tag || "none"}.`);
}

function report() {
  leaveMarker({
    target: env.TARGET_TAG,
    release: env.RELEASE,
    parent: git("rev-parse", "HEAD"),
    kind: "verification",
    files: [],
  });
}

const command = { prepare, publish, report }[process.argv[2]];
if (command === undefined) throw new Error("Usage: sync.mjs prepare|publish|report");
command();
