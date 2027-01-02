import type {
  P3ReleaseConflict,
  P3ReleaseRun,
  P3ReleaseStatus,
} from "@t3tools/contracts/p3/release";
import { P3_REPOSITORY } from "@t3tools/shared/p3/identity";

export type ReleaseNotice =
  | { readonly kind: "building"; readonly run: P3ReleaseRun }
  | { readonly kind: "conflict"; readonly conflict: P3ReleaseConflict }
  | { readonly kind: "upstream"; readonly tag: string };

/** What the sidebar says, if anything. This fork's own unreleased commits only show in Settings. */
export function resolveReleaseNotice(status: P3ReleaseStatus): ReleaseNotice | null {
  const { activeRun, conflictInfo, latestUpstreamRelease } = status;
  if (activeRun?.state === "queued" || activeRun?.state === "in_progress") {
    return { kind: "building", run: activeRun };
  }
  if (conflictInfo !== null) return { kind: "conflict", conflict: conflictInfo };
  if (status.upstreamUpdateAvailable && latestUpstreamRelease !== null) {
    return { kind: "upstream", tag: latestUpstreamRelease };
  }
  return null;
}

/**
 * Names the finished run that should make the app look for its update, or null. A sync also ends in
 * success shortly before the release build it started, so each run counts once.
 */
export function finishedReleaseKey(status: P3ReleaseStatus): string | null {
  const { activeRun, latestForkTag, installedVersion } = status;
  if (activeRun?.state !== "success" || latestForkTag === null) return null;
  return latestForkTag === `v${installedVersion}`
    ? null
    : `${latestForkTag} ${activeRun.url ?? activeRun.startedAt}`;
}

/** Whether a project is a checkout of this fork, where its conflicts are solved. */
export function isForkRepository(
  identity: { readonly canonicalKey: string } | null | undefined,
): boolean {
  return identity?.canonicalKey.toLowerCase().endsWith(`/${P3_REPOSITORY}`) ?? false;
}
