import type {
  P3ReleaseConflict,
  P3ReleaseRun,
  P3ReleaseStatus,
} from "@t3tools/contracts/p3/release";
import {
  compareUpstreamVersions,
  isUpstreamTag,
  latestForkTag,
  nextForkTag,
  parseForkVersion,
} from "@t3tools/shared/p3/version";
import * as DateTime from "effect/DateTime";
import * as Schema from "effect/Schema";

/** GitHub takes a few seconds to list a run it accepted. Until then the request stands in for it. */
const UNLISTED_RUN_MS = 2 * 60_000;

export const WorkflowRun = Schema.Struct({
  status: Schema.String,
  conclusion: Schema.NullOr(Schema.String),
  url: Schema.String,
  createdAt: Schema.String,
});
export type WorkflowRun = typeof WorkflowRun.Type;

export const SYNC_BRANCH_PREFIX = "p3-sync/";

/** The commit p3/ci/sync.mjs leaves on `p3-sync/vX.Y.Z` when that release needs a person. */
export function parseSyncMarker(message: string) {
  const field = (name: string) => new RegExp(`^${name}: (.+)$`, "m").exec(message)?.[1] ?? null;
  const upstreamCommit = field("p3-upstream-commit");
  const kind = field("p3-sync-problem");
  if (upstreamCommit === null || (kind !== "merge" && kind !== "verification")) return null;
  return {
    upstreamCommit,
    kind: kind as P3ReleaseConflict["kind"],
    runUrl: field("p3-sync-run"),
    files: [...message.matchAll(/^- (.+)$/gm)].map((match) => match[1]!),
  };
}

/** The newest release still waiting on a `p3-sync/` branch, if it is newer than the last one shipped. */
export function pendingSyncTag(branches: ReadonlyArray<string>, forkTags: ReadonlyArray<string>) {
  const shipped = latestForkTag(forkTags);
  const base = shipped === null ? null : parseForkVersion(shipped)!.upstream;
  return (
    branches
      .map((branch) => branch.slice(SYNC_BRANCH_PREFIX.length))
      .filter(isUpstreamTag)
      .filter((tag) => base === null || compareUpstreamVersions(tag, base) > 0)
      .toSorted(compareUpstreamVersions)
      .at(-1) ?? null
  );
}

export function resolveRun(input: {
  readonly runs: ReadonlyArray<WorkflowRun>;
  readonly conflict: P3ReleaseConflict | null;
  readonly requestedAt: number | null;
  readonly now: number;
}): P3ReleaseRun | null {
  const newestFirst = input.runs.toSorted(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
  const run = newestFirst.find(({ status }) => status !== "completed") ?? newestFirst[0];
  if (
    input.requestedAt !== null &&
    input.now - input.requestedAt < UNLISTED_RUN_MS &&
    // GitHub's times have whole seconds, so a run can look slightly older than its request.
    (run === undefined || Date.parse(run.createdAt) < input.requestedAt - 1000)
  ) {
    return {
      state: "queued",
      url: null,
      startedAt: DateTime.formatIso(DateTime.makeUnsafe(input.requestedAt)),
    };
  }
  if (run === undefined) return null;
  const at = { url: run.url, startedAt: run.createdAt };
  if (run.status === "in_progress") return { ...at, state: "in_progress" };
  if (run.status !== "completed") return { ...at, state: "queued" };
  if (run.conclusion === "success") return { ...at, state: "success" };
  if (run.conclusion === "cancelled" || run.conclusion === "skipped") return null;
  return { ...at, state: input.conflict === null ? "failed" : "conflict" };
}

export function resolveStatus(input: {
  readonly installedVersion: string;
  readonly latestUpstreamRelease: string | null;
  readonly forkTags: ReadonlyArray<string>;
  readonly unreleased: P3ReleaseStatus["unreleasedForkCommits"];
  readonly run: P3ReleaseRun | null;
  readonly conflict: P3ReleaseConflict | null;
  /** An upstream release merged by hand after its sync stopped, and not shipped yet. */
  readonly mergedTag: string | null;
  readonly checkedAt: string;
}): P3ReleaseStatus {
  const shipped = latestForkTag(input.forkTags);
  const base = shipped === null ? null : parseForkVersion(shipped)!.upstream;
  const upstream = input.latestUpstreamRelease;
  const baseTag = input.mergedTag ?? base ?? upstream;
  return {
    installedVersion: input.installedVersion,
    latestUpstreamRelease: upstream,
    latestForkTag: shipped,
    upstreamUpdateAvailable:
      upstream !== null &&
      isUpstreamTag(upstream) &&
      (base === null || compareUpstreamVersions(upstream, base) > 0),
    nextForkTag: baseTag === null ? null : nextForkTag(input.forkTags, baseTag),
    unreleasedForkCommits: input.unreleased,
    activeRun: input.run,
    conflictInfo: input.conflict,
    checkedAt: input.checkedAt,
  };
}
