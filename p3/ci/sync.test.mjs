import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import { expect, it, onTestFinished } from "vite-plus/test";

import { planSync } from "./plan.mjs";

const base = {
  mode: "sync_and_release",
  scheduled: true,
  target: "v0.1.19",
  targetMerged: false,
  tags: ["v0.1.18-p3.1", "v0.1.18-p3.2"],
  commitsSince: () => 3,
};

it("plans merges and tags", () => {
  expect(planSync(base)).toEqual({ merge: true, tag: "v0.1.19-p3.1" });
  expect(planSync({ ...base, mode: "sync_only" })).toEqual({ merge: true, tag: null });
  // Merged by hand after a conflict: only the release is missing.
  expect(planSync({ ...base, targetMerged: true })).toEqual({ merge: false, tag: "v0.1.19-p3.1" });
  // Publishing the fork alone never pulls in the new release.
  expect(planSync({ ...base, mode: "release_fork", scheduled: false })).toEqual({
    merge: false,
    tag: "v0.1.18-p3.3",
  });
});

it("publishes the fork's own commits only when a person asks", () => {
  const upToDate = { ...base, target: "v0.1.18", targetMerged: true };
  expect(planSync(upToDate).tag).toBeNull();
  expect(planSync({ ...upToDate, scheduled: false }).tag).toBe("v0.1.18-p3.3");
  expect(planSync({ ...upToDate, scheduled: false, commitsSince: () => 0 }).tag).toBeNull();
  expect(planSync({ ...upToDate, tags: [] }).tag).toBe("v0.1.18-p3.1");
});

/** An upstream, a fork on GitHub's side and the CI checkout, each a real repository. */
function setup() {
  const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "p3-sync-"));
  onTestFinished(() => NodeFS.rmSync(root, { recursive: true }));
  const at = (name) => NodePath.join(root, name);
  const git = (cwd, ...args) =>
    NodeChildProcess.execFileSync("git", args, { cwd: at(cwd), encoding: "utf8" }).trim();
  const commit = (cwd, file, text) => {
    NodeFS.writeFileSync(NodePath.join(at(cwd), file), text);
    git(cwd, "add", ".");
    git(cwd, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", `${cwd} ${file}`);
    return git(cwd, "rev-parse", "HEAD");
  };
  NodeFS.mkdirSync(at("upstream"));
  git("upstream", "init", "-q", "-b", "main");
  commit("upstream", "shared.txt", "one\n");
  git("upstream", "tag", "v0.1.18");
  git(".", "clone", "-q", "--bare", "upstream", "fork.git");
  git("fork.git", "tag", "-d", "v0.1.18");
  git(".", "clone", "-q", "fork.git", "ci");
  git("ci", "config", "user.name", "t");
  git("ci", "config", "user.email", "t@t");
  git("ci", "checkout", "-qb", "p3");
  commit("ci", "ours.txt", "ours\n");
  git("ci", "tag", "v0.1.18-p3.1");
  git("ci", "push", "-q", "origin", "p3", "v0.1.18-p3.1");
  return {
    git,
    commit,
    remote: (ref) => git("ci", "ls-remote", "origin", ref).split("\t")[0] || null,
    sync: (command, env = {}) =>
      NodeChildProcess.spawnSync(
        "node",
        [NodePath.join(import.meta.dirname, "sync.mjs"), command],
        {
          cwd: at("ci"),
          encoding: "utf8",
          env: {
            ...process.env,
            // The workflow runs these tests with its own values set, and PUSH_URL is the real repository.
            PUSH_URL: "origin",
            MODE: "",
            GITHUB_EVENT_NAME: "workflow_dispatch",
            UPSTREAM_URL: at("upstream"),
            TARGET_TAG: "v0.1.19",
            TARGET_IS_LATEST: "true",
            RUN_URL: "https://example.test/run/1",
            GITHUB_OUTPUT: at("output"),
            GITHUB_STEP_SUMMARY: at("summary"),
            ...env,
          },
        },
      ),
    output: () => NodeFS.readFileSync(at("output"), "utf8"),
  };
}

it("pushes main, p3 and the tag together after a clean merge", () => {
  const repos = setup();
  const release = repos.commit("upstream", "new.txt", "new\n");
  repos.git("upstream", "tag", "v0.1.19");

  expect(repos.sync("prepare").status).toBe(0);
  expect(repos.output()).toContain("tag=v0.1.19-p3.1");
  expect(repos.remote("refs/heads/main")).not.toBe(release);

  expect(repos.sync("publish", { TAG: "v0.1.19-p3.1", RELEASE: release }).status).toBe(0);
  expect(repos.remote("refs/heads/main")).toBe(release);
  expect(repos.remote("refs/heads/p3")).toBe(repos.remote("refs/tags/v0.1.19-p3.1"));
});

it("leaves p3 and the tags alone on a conflict, and says which files on a branch of its own", () => {
  const repos = setup();
  repos.commit("ci", "shared.txt", "ours\n");
  repos.git("ci", "push", "-q", "origin", "p3");
  const before = repos.remote("refs/heads/p3");
  const release = repos.commit("upstream", "shared.txt", "theirs\n");
  repos.git("upstream", "tag", "v0.1.19");

  expect(repos.sync("prepare").status).toBe(1);
  expect(repos.remote("refs/heads/p3")).toBe(before);
  expect(repos.remote("refs/tags/v0.1.19-p3.1")).toBeNull();
  repos.git("ci", "fetch", "-q", "origin", "p3-sync/v0.1.19");
  const message = repos.git("ci", "log", "-1", "--format=%B", "FETCH_HEAD");
  expect(message).toContain(`p3-upstream-commit: ${release}`);
  expect(message).toContain("- shared.txt");

  // The next scheduled run does not fail again over the same p3.
  const again = repos.sync("prepare", { GITHUB_EVENT_NAME: "schedule" });
  expect(again.status).toBe(0);
  expect(repos.output()).toMatch(/changed=false\n$/);
});
