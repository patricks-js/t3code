import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import * as TestClock from "effect/testing/TestClock";

import * as ServerConfig from "../../config.ts";
import * as ProcessRunner from "../../processRunner.ts";
import * as P3Database from "../persistence/P3Database.ts";
import * as P3ReleaseService from "./P3ReleaseService.ts";

const NOW = Date.parse("2027-01-02T12:00:00.000Z");
const MARKER = [
  "chore: v0.1.19 needs a hand",
  "",
  "p3-upstream-commit: abc",
  "p3-sync-problem: merge",
  "p3-sync-run: https://example.test/run/7",
  "",
  "Files:",
  "- apps/server/src/ws.ts",
].join("\n");

const GITHUB = {
  "repos/pingdotgg/t3code/releases/latest": "v0.1.19",
  "git/matching-refs/tags/v": ["v0.1.18-p3.1", "v0.1.18-p3.2"],
  "git/matching-refs/heads/p3-sync/": [] as ReadonlyArray<string>,
  "p3-sync-and-release.yml/runs": null as unknown,
  "p3-release.yml/runs": null as unknown,
  "compare/v0.1.18-p3.2...p3": { count: 2, titles: ["feat: b", "fix: a"] },
  "compare/abc...p3": false,
  "commits/p3-sync%2Fv0.1.19": MARKER,
};

/** Answers each `gh` call from `GITHUB`, by the part of its path that names it. */
const makeGh = Effect.fnUntraced(function* (answers: Partial<typeof GITHUB> = {}) {
  const calls = yield* Ref.make<ReadonlyArray<string>>([]);
  const table = Object.entries({ ...GITHUB, ...answers });
  const layer = Layer.succeed(ProcessRunner.ProcessRunner, {
    run: ({ args }) => {
      const line = args.join(" ");
      const answer = table.find(([path]) => line.includes(path))?.[1];
      return Ref.update(calls, (past) => [...past, line]).pipe(
        Effect.as({
          stdout: JSON.stringify(answer ?? null),
          stderr: "",
          code: ChildProcessSpawner.ExitCode(0),
          timedOut: false,
          stdoutTruncated: false,
          stderrTruncated: false,
          stdoutInvalidUtf8: false,
          stderrInvalidUtf8: false,
        }),
      );
    },
  });
  return { calls: Ref.get(calls), layer };
});

const live = (runner: Layer.Layer<ProcessRunner.ProcessRunner>) =>
  P3ReleaseService.layer.pipe(
    Layer.provide(Layer.merge(P3Database.layer, runner)),
    Layer.provide(ServerConfig.layerTest(process.cwd(), { prefix: "p3-release-" })),
  );

const run = (state: { status: string; conclusion: string | null; createdAt: string }) => ({
  ...state,
  url: "https://example.test/run/7",
});

it.layer(NodeServices.layer)("P3ReleaseService", (it) => {
  it.effect("asks GitHub once while the answer is recent, and again on demand", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const gh = yield* makeGh();
      yield* Effect.gen(function* () {
        const release = yield* P3ReleaseService.P3ReleaseService;
        const status = yield* release.getStatus({});
        expect(status).toMatchObject({
          upstreamUpdateAvailable: true,
          latestForkTag: "v0.1.18-p3.2",
          nextForkTag: "v0.1.18-p3.3",
          unreleasedForkCommits: { count: 2, titles: ["feat: b", "fix: a"] },
          activeRun: null,
          conflictInfo: null,
        });
        const first = (yield* gh.calls).length;
        yield* release.getStatus({});
        expect((yield* gh.calls).length).toBe(first);
        yield* release.getStatus({ refresh: true });
        expect((yield* gh.calls).length).toBe(first * 2);
      }).pipe(Effect.provide(live(gh.layer)));
    }),
  );

  it.effect("reports a conflict until its release is merged, then offers that release", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const stopped = {
        "git/matching-refs/heads/p3-sync/": ["p3-sync/v0.1.19"],
        "p3-sync-and-release.yml/runs": run({
          status: "completed",
          conclusion: "failure",
          createdAt: "2027-01-02T11:00:00Z",
        }),
      };
      const read = (answers: Partial<typeof GITHUB>) =>
        Effect.gen(function* () {
          const gh = yield* makeGh(answers);
          return yield* P3ReleaseService.P3ReleaseService.use((release) =>
            release.getStatus({}),
          ).pipe(Effect.provide(live(gh.layer)));
        });
      const conflicted = yield* read(stopped);
      expect(conflicted.activeRun?.state).toBe("conflict");
      expect(conflicted.conflictInfo).toEqual({
        targetTag: "v0.1.19",
        kind: "merge",
        files: ["apps/server/src/ws.ts"],
        runUrl: "https://example.test/run/7",
      });
      const merged = yield* read({ ...stopped, "compare/abc...p3": true });
      expect(merged.conflictInfo).toBeNull();
      expect(merged.nextForkTag).toBe("v0.1.19-p3.1");
    }),
  );

  it.effect("starts the workflow and shows it queued before GitHub lists it", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const gh = yield* makeGh();
      yield* Effect.gen(function* () {
        const release = yield* P3ReleaseService.P3ReleaseService;
        const status = yield* release.trigger({ mode: "release_fork" });
        expect(status.activeRun).toMatchObject({ state: "queued", url: null });
        expect((yield* gh.calls)[0]).toBe(
          "workflow run p3-sync-and-release.yml -R patricks-js/p3code --ref p3 -f mode=release_fork",
        );
        yield* TestClock.adjust("3 minutes");
        expect((yield* release.getStatus({})).activeRun).toBeNull();
      }).pipe(Effect.provide(live(gh.layer)));
    }),
  );
});
