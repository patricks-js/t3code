import {
  P3ReleaseError,
  type P3ReleaseConflict,
  type P3ReleaseStatus,
  type P3ReleaseTriggerInput,
} from "@t3tools/contracts/p3/release";
import { P3_BRANCH, P3_REPOSITORY, P3_UPSTREAM_REPOSITORY } from "@t3tools/shared/p3/identity";
import { latestForkTag } from "@t3tools/shared/p3/version";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";

import packageJson from "../../../package.json" with { type: "json" };
import * as ProcessRunner from "../../processRunner.ts";
import * as P3Database from "../persistence/P3Database.ts";
import {
  parseSyncMarker,
  pendingSyncTag,
  resolveRun,
  resolveStatus,
  SYNC_BRANCH_PREFIX,
  WorkflowRun,
} from "./releaseStatus.ts";

const SYNC_WORKFLOW = "p3-sync-and-release.yml";
const RELEASE_WORKFLOW = "p3-release.yml";
const IDLE_CACHE_MS = 10 * 60_000;
const ACTIVE_CACHE_MS = 20_000;
/** A finished sync starts the release build a moment later, so a recent run is checked more often. */
const RECENT_RUN_MS = 45 * 60_000;
const RECENT_CACHE_MS = 60_000;
const SHOWN_COMMITS = 5;

const decodeStrings = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Array(Schema.String)),
);
const decodeString = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.String));
const decodeRun = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.NullOr(WorkflowRun)));
const decodeCommits = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Struct({ count: Schema.Int, titles: Schema.Array(Schema.String) })),
);
const decodeBoolean = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Boolean));

export class P3ReleaseService extends Context.Service<
  P3ReleaseService,
  {
    /** Answers from memory while the last check is recent, unless `refresh` asks GitHub again. */
    readonly getStatus: (input: {
      readonly refresh?: boolean;
    }) => Effect.Effect<P3ReleaseStatus, P3ReleaseError>;
    readonly trigger: (
      input: P3ReleaseTriggerInput,
    ) => Effect.Effect<P3ReleaseStatus, P3ReleaseError>;
  }
>()("t3/p3/release/P3ReleaseService") {}

const requestFailed = (detail: string) =>
  new P3ReleaseError({ reason: "request-failed", detail: detail.slice(0, 300) });

const make = Effect.gen(function* () {
  const runner = yield* ProcessRunner.ProcessRunner;
  const database = yield* P3Database.P3Database;
  const lock = yield* Semaphore.make(1);
  let cached: { readonly status: P3ReleaseStatus; readonly at: number } | null = null;
  let requestedAt: number | null = null;

  const gh = Effect.fn("P3ReleaseService.gh")(function* (args: ReadonlyArray<string>) {
    const result = yield* runner
      .run({
        command: "gh",
        args,
        timeout: "30 seconds",
        env: { ...process.env, GH_PROMPT_DISABLED: "1", NO_COLOR: "1" },
      })
      .pipe(
        Effect.mapError((error) =>
          error._tag === "ProcessSpawnError"
            ? new P3ReleaseError({ reason: "gh-unavailable", detail: "" })
            : requestFailed(error.message),
        ),
      );
    if (result.code === 0) return result.stdout.trim();
    const detail = result.stderr.trim();
    // gh exits with 4 when it needs a sign-in.
    return yield* result.code === 4 || detail.includes("gh auth login")
      ? new P3ReleaseError({ reason: "gh-unavailable", detail: "" })
      : requestFailed(detail);
  });

  const read = <A, E>(
    path: string,
    jq: string,
    decode: (text: string) => Effect.Effect<A, E>,
  ): Effect.Effect<A, P3ReleaseError> =>
    gh(["api", path, "--jq", `${jq} | tojson`]).pipe(
      Effect.flatMap((text) =>
        decode(text).pipe(Effect.mapError(() => requestFailed(`unexpected answer from ${path}`))),
      ),
    );

  const fork = `repos/${P3_REPOSITORY}`;

  /** A workflow nobody has pushed yet answers 404, which only means it has no runs. */
  const latestRun = (workflow: string) =>
    read(
      `${fork}/actions/workflows/${workflow}/runs?per_page=1`,
      ".workflow_runs[0] | if . then {status, conclusion, url: .html_url, createdAt: .created_at} else null end",
      decodeRun,
    ).pipe(
      Effect.catchIf(
        (error) => error.detail.includes("HTTP 404"),
        () => Effect.succeed(null),
      ),
    );

  const readPendingSync = Effect.fn("P3ReleaseService.readPendingSync")(function* (
    forkTags: ReadonlyArray<string>,
  ) {
    const branches = yield* read(
      `${fork}/git/matching-refs/heads/${SYNC_BRANCH_PREFIX}`,
      `[.[].ref | sub("^refs/heads/"; "")]`,
      decodeStrings,
    );
    const targetTag = pendingSyncTag(branches, forkTags);
    if (targetTag === null) return { conflict: null, mergedTag: null };
    const message = yield* read(
      `${fork}/commits/${encodeURIComponent(SYNC_BRANCH_PREFIX + targetTag)}`,
      ".commit.message",
      decodeString,
    );
    const marker = parseSyncMarker(message);
    if (marker === null) return { conflict: null, mergedTag: null };
    // The branch stays until the next release, but the merge may already be pushed by hand.
    const merged = yield* read(
      `${fork}/compare/${marker.upstreamCommit}...${P3_BRANCH}?per_page=1`,
      ".behind_by == 0",
      decodeBoolean,
    );
    if (merged) return { conflict: null, mergedTag: targetTag };
    const { kind, files, runUrl } = marker;
    const conflict: P3ReleaseConflict = { targetTag, kind, files, runUrl };
    return { conflict, mergedTag: null };
  });

  const check = Effect.fn("P3ReleaseService.check")(function* () {
    const [latestUpstreamRelease, forkTags, sync, release] = yield* Effect.all(
      [
        read(`repos/${P3_UPSTREAM_REPOSITORY}/releases/latest`, ".tag_name", decodeString),
        read(
          `${fork}/git/matching-refs/tags/v`,
          `[.[].ref | sub("^refs/tags/"; "")]`,
          decodeStrings,
        ),
        latestRun(SYNC_WORKFLOW),
        latestRun(RELEASE_WORKFLOW),
      ],
      { concurrency: "unbounded" },
    );
    const shipped = latestForkTag(forkTags);
    const [unreleased, { conflict, mergedTag }] = yield* Effect.all(
      [
        shipped === null
          ? Effect.succeed({ count: 0, titles: [] })
          : read(
              `${fork}/compare/${shipped}...${P3_BRANCH}`,
              `{count: .ahead_by, titles: [.commits[].commit.message | split("\\n")[0]] | reverse | .[:${SHOWN_COMMITS}]}`,
              decodeCommits,
            ),
        readPendingSync(forkTags),
      ],
      { concurrency: "unbounded" },
    );
    const now = yield* Clock.currentTimeMillis;
    return resolveStatus({
      installedVersion: packageJson.version,
      latestUpstreamRelease,
      forkTags,
      unreleased,
      conflict,
      mergedTag,
      run: resolveRun({
        runs: [sync, release].filter((run) => run !== null),
        conflict,
        requestedAt,
        now,
      }),
      checkedAt: DateTime.formatIso(DateTime.makeUnsafe(now)),
    });
  });

  const cacheMs = ({ activeRun }: P3ReleaseStatus, now: number) => {
    if (activeRun === null) return IDLE_CACHE_MS;
    if (activeRun.state === "queued" || activeRun.state === "in_progress") return ACTIVE_CACHE_MS;
    return now - Date.parse(activeRun.startedAt) < RECENT_RUN_MS ? RECENT_CACHE_MS : IDLE_CACHE_MS;
  };

  const readStatus = Effect.fn("P3ReleaseService.readStatus")(function* (refresh: boolean) {
    const now = yield* Clock.currentTimeMillis;
    if (!refresh && cached !== null) {
      const age = now - cached.at;
      if (age >= 0 && age < cacheMs(cached.status, now)) {
        return cached.status;
      }
    }
    const status = yield* check();
    cached = { status, at: now };
    return status;
  });

  // Kept on disk so a restart during the wait for GitHub still shows the release as queued.
  const recordTrigger = Effect.fn("P3ReleaseService.recordTrigger")(
    function* (input: P3ReleaseTriggerInput, at: number) {
      const sql = yield* database.client;
      yield* sql`
        INSERT INTO release_triggers (mode, upstream_tag, requested_at)
        VALUES (${input.mode}, ${input.upstreamTag ?? null}, ${at})
      `;
    },
    Effect.catch((error) =>
      Effect.logWarning("could not record a release request", { errorTag: error._tag }),
    ),
  );

  const lastTrigger = yield* Effect.cached(
    Effect.gen(function* () {
      const sql = yield* database.client;
      const rows = yield* sql<{
        readonly at: number;
      }>`SELECT requested_at AS "at" FROM release_triggers ORDER BY id DESC LIMIT 1`;
      requestedAt ??= rows[0]?.at ?? null;
    }).pipe(
      Effect.catch((error) =>
        Effect.logWarning("could not read past release requests", { errorTag: error._tag }),
      ),
    ),
  );

  return P3ReleaseService.of({
    getStatus: Effect.fn("P3ReleaseService.getStatus")(function* ({ refresh }) {
      yield* lastTrigger;
      return yield* readStatus(refresh === true);
    }, lock.withPermits(1)),
    trigger: Effect.fn("P3ReleaseService.trigger")(function* (input) {
      yield* gh([
        "workflow",
        "run",
        SYNC_WORKFLOW,
        "-R",
        P3_REPOSITORY,
        "--ref",
        P3_BRANCH,
        "-f",
        `mode=${input.mode}`,
        ...(input.upstreamTag === undefined ? [] : ["-f", `upstream_tag=${input.upstreamTag}`]),
      ]);
      const now = yield* Clock.currentTimeMillis;
      requestedAt = now;
      yield* recordTrigger(input, now);
      return yield* readStatus(true);
    }, lock.withPermits(1)),
  });
});

export const layer = Layer.effect(P3ReleaseService, make);
