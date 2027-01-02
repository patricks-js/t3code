import * as Schema from "effect/Schema";

export const P3ReleaseMode = Schema.Literals(["sync_and_release", "release_fork"]);
export type P3ReleaseMode = typeof P3ReleaseMode.Type;

export const P3ReleaseRun = Schema.Struct({
  state: Schema.Literals(["queued", "in_progress", "success", "conflict", "failed"]),
  /** Null while GitHub has not listed a run that was just asked for. */
  url: Schema.NullOr(Schema.String),
  startedAt: Schema.String,
});
export type P3ReleaseRun = typeof P3ReleaseRun.Type;

/** An upstream release the sync could not bring in by itself. */
export const P3ReleaseConflict = Schema.Struct({
  targetTag: Schema.String,
  /** `verification`: it merged cleanly, but the checks failed afterwards. */
  kind: Schema.Literals(["merge", "verification"]),
  files: Schema.Array(Schema.String),
  runUrl: Schema.NullOr(Schema.String),
});
export type P3ReleaseConflict = typeof P3ReleaseConflict.Type;

export const P3ReleaseStatus = Schema.Struct({
  installedVersion: Schema.String,
  latestUpstreamRelease: Schema.NullOr(Schema.String),
  latestForkTag: Schema.NullOr(Schema.String),
  /** Whether `latestUpstreamRelease` is newer than the one under `latestForkTag`. */
  upstreamUpdateAvailable: Schema.Boolean,
  /** The tag the next release of this fork's own commits gets. */
  nextForkTag: Schema.NullOr(Schema.String),
  unreleasedForkCommits: Schema.Struct({
    count: Schema.Int,
    /** Newest first, and only the first few. */
    titles: Schema.Array(Schema.String),
  }),
  activeRun: Schema.NullOr(P3ReleaseRun),
  conflictInfo: Schema.NullOr(P3ReleaseConflict),
  checkedAt: Schema.String,
});
export type P3ReleaseStatus = typeof P3ReleaseStatus.Type;

export const P3ReleaseTriggerInput = Schema.Struct({
  mode: P3ReleaseMode,
  upstreamTag: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^v\d+\.\d+\.\d+$/))),
});
export type P3ReleaseTriggerInput = typeof P3ReleaseTriggerInput.Type;

export class P3ReleaseError extends Schema.TaggedError<P3ReleaseError>()("P3ReleaseError", {
  /** `gh-unavailable`: the GitHub CLI is missing or signed out on the server's machine. */
  reason: Schema.Literals(["gh-unavailable", "request-failed"]),
  detail: Schema.String,
}) {
  override get message(): string {
    return this.reason === "gh-unavailable"
      ? "The GitHub CLI is missing or signed out. Run `gh auth login` on this computer."
      : `GitHub did not accept the request: ${this.detail}`;
  }
}
