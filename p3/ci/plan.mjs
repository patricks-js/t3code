import {
  compareUpstreamVersions,
  latestForkTag,
  nextForkTag,
  parseForkVersion,
} from "../../packages/shared/src/p3/version.ts";

/**
 * Decides what one sync run does. The workflow's `mode` input lists the modes. A scheduled run never
 * publishes this fork's own commits: those wait for a person.
 */
export function planSync({ mode, scheduled, target, targetMerged, tags, commitsSince }) {
  const shipped = latestForkTag(tags);
  const shippedUpstream = shipped === null ? null : `v${parseForkVersion(shipped).upstream}`;
  const isNewer = shippedUpstream === null || compareUpstreamVersions(target, shippedUpstream) > 0;

  if (!targetMerged && mode !== "release_fork") {
    return {
      merge: true,
      tag: mode === "sync_only" || !isNewer ? null : nextForkTag(tags, target),
    };
  }
  if (mode === "sync_only") return { merge: false, tag: null };
  if (targetMerged && isNewer) return { merge: false, tag: nextForkTag(tags, target) };
  if (shipped === null || scheduled || commitsSince(shipped) === 0) {
    return { merge: false, tag: null };
  }
  return { merge: false, tag: nextForkTag(tags, shippedUpstream) };
}
