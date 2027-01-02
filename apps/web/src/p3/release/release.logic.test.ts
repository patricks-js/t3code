import type { P3ReleaseStatus } from "@t3tools/contracts/p3/release";
import { expect, it } from "vite-plus/test";

import { finishedReleaseKey, resolveReleaseNotice } from "./release.logic";

const status: P3ReleaseStatus = {
  installedVersion: "0.1.18-p3.2",
  latestUpstreamRelease: "v0.1.19",
  latestForkTag: "v0.1.18-p3.2",
  upstreamUpdateAvailable: true,
  nextForkTag: "v0.1.18-p3.3",
  unreleasedForkCommits: { count: 0, titles: [] },
  activeRun: null,
  conflictInfo: null,
  checkedAt: "2027-01-02T00:00:00.000Z",
};
const run = { url: "https://example.test/run/1", startedAt: "2027-01-02T00:00:00.000Z" };
const conflictInfo = { targetTag: "v0.1.19", kind: "merge", files: [], runUrl: null } as const;

it("shows a running build over a conflict, and a conflict over an available release", () => {
  expect(resolveReleaseNotice(status)).toEqual({ kind: "upstream", tag: "v0.1.19" });
  expect(resolveReleaseNotice({ ...status, conflictInfo })?.kind).toBe("conflict");
  const activeRun = { ...run, state: "in_progress" } as const;
  expect(resolveReleaseNotice({ ...status, conflictInfo, activeRun })?.kind).toBe("building");
  expect(resolveReleaseNotice({ ...status, upstreamUpdateAvailable: false })).toBeNull();
});

it("asks for an app update only after a successful run that shipped another version", () => {
  const activeRun = { ...run, state: "success" } as const;
  const shipped = { ...status, latestForkTag: "v0.1.19-p3.1", activeRun };
  expect(finishedReleaseKey(shipped)).toContain("v0.1.19-p3.1");
  expect(finishedReleaseKey({ ...status, activeRun })).toBeNull();
  expect(finishedReleaseKey({ ...shipped, activeRun: { ...run, state: "failed" } })).toBeNull();
});
