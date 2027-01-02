import * as NodeChildProcess from "node:child_process";

export function git(...args) {
  return NodeChildProcess.execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

export function succeeds(...args) {
  return NodeChildProcess.spawnSync("git", args, { stdio: "ignore" }).status === 0;
}

export const lines = (text) => (text === "" ? [] : text.split("\n"));
export const isAncestor = (commit, of) => succeeds("merge-base", "--is-ancestor", commit, of);

/** Every tag of the remote, without fetching one. */
export const remoteTags = () =>
  lines(git("ls-remote", "--tags", "--refs", "origin")).map((line) =>
    line.split("\t")[1].slice("refs/tags/".length),
  );

/** Fetches an official release by commit. Its tag never enters this repository. */
export function fetchUpstreamTag(tag) {
  const url = process.env.UPSTREAM_URL ?? "https://github.com/pingdotgg/t3code.git";
  git("fetch", "--quiet", "--no-tags", url, `refs/tags/${tag}`);
  return git("rev-parse", "FETCH_HEAD^{commit}");
}
