// p3/ci/sync.mjs imports this file straight into Node before anything is installed: keep it free of
// imports and of TypeScript syntax that Node cannot strip.

export interface ForkVersion {
  readonly upstream: string;
  readonly revision: number;
}

const FORK_VERSION = /^v?(\d+\.\d+\.\d+)-p3\.(\d+)$/;
const UPSTREAM_TAG = /^v\d+\.\d+\.\d+$/;

export const isUpstreamTag = (tag: string): boolean => UPSTREAM_TAG.test(tag);

/** Reads `0.1.18-p3.2` or `v0.1.18-p3.2`. */
export function parseForkVersion(version: string): ForkVersion | null {
  const match = FORK_VERSION.exec(version);
  return match === null ? null : { upstream: match[1]!, revision: Number(match[2]) };
}

/** The official release a fork build is based on. Any other version is returned as it is. */
export const upstreamVersionOf = (version: string): string =>
  parseForkVersion(version)?.upstream ?? version;

/** Orders `v0.1.9` before `v0.1.18`. Both must be plain `X.Y.Z`, with or without the `v`. */
export function compareUpstreamVersions(left: string, right: string): number {
  const numbers = (version: string) => version.replace(/^v/, "").split(".").map(Number);
  const a = numbers(left);
  const b = numbers(right);
  return a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!;
}

function compareForkTags(left: string, right: string): number {
  const a = parseForkVersion(left)!;
  const b = parseForkVersion(right)!;
  return compareUpstreamVersions(a.upstream, b.upstream) || a.revision - b.revision;
}

/** The newest `vX.Y.Z-p3.N`, ignoring every other tag. */
export const latestForkTag = (tags: ReadonlyArray<string>): string | null =>
  tags
    .filter((tag) => parseForkVersion(tag) !== null)
    .sort(compareForkTags)
    .at(-1) ?? null;

/** The tag after the newest one on `upstreamTag`, or its first. */
export function nextForkTag(tags: ReadonlyArray<string>, upstreamTag: string): string {
  const upstream = upstreamTag.replace(/^v/, "");
  const revisions = tags.flatMap((tag) => {
    const version = parseForkVersion(tag);
    return version?.upstream === upstream ? [version.revision] : [];
  });
  return `v${upstream}-p3.${Math.max(0, ...revisions) + 1}`;
}
