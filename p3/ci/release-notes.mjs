// Prints the notes of the release tagged at HEAD: release-notes.mjs v0.1.18-p3.2
import { latestForkTag, parseForkVersion } from "../../packages/shared/src/p3/version.ts";
import { fetchUpstreamTag, git, lines, remoteTags } from "./git.mjs";

const SHOWN = 50;
const tag = process.argv[2];
const upstream = `v${parseForkVersion(tag).upstream}`;
const previous = latestForkTag(remoteTags().filter((other) => other !== tag));
const excluded = [fetchUpstreamTag(upstream)];
if (previous !== null) {
  git("fetch", "--quiet", "--no-tags", "origin", `refs/tags/${previous}`);
  excluded.push(git("rev-parse", "FETCH_HEAD^{commit}"));
}
const commits = lines(
  git("log", "--no-merges", "--format=- %s (%h)", "HEAD", ...excluded.map((base) => `^${base}`)),
);

console.log(
  [
    "P3 Code is a personal, **unofficial** fork of T3 Code. It is not affiliated with, endorsed by, or maintained by T3 Tools, Inc.",
    "",
    `Based on [T3 Code ${upstream}](https://github.com/pingdotgg/t3code/releases/tag/${upstream}).`,
    "",
    `### Changes in this fork since ${previous ?? "that release"}`,
    "",
    ...(commits.length === 0 ? ["None: this release only brings in T3 Code's."] : []),
    ...commits.slice(0, SHOWN),
    ...(commits.length > SHOWN ? [`- and ${commits.length - SHOWN} more`] : []),
  ].join("\n"),
);
