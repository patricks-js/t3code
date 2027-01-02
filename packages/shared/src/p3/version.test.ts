import { expect, it } from "vite-plus/test";

import {
  compareUpstreamVersions,
  latestForkTag,
  nextForkTag,
  parseForkVersion,
  upstreamVersionOf,
} from "./version.ts";

const TAGS = ["v0.1.9-p3.4", "v0.1.18-p3.2", "v0.1.18-p3.10", "v0.1.19", "v0.1.20-fork.1"];

it("orders versions by number, so p3.10 follows p3.2 and 0.1.18 follows 0.1.9", () => {
  expect(latestForkTag(TAGS)).toBe("v0.1.18-p3.10");
  expect(compareUpstreamVersions("v0.1.9", "0.1.18")).toBeLessThan(0);
});

it("counts revisions per upstream release and restarts at 1 on a new one", () => {
  expect(nextForkTag(TAGS, "v0.1.18")).toBe("v0.1.18-p3.11");
  expect(nextForkTag(TAGS, "v0.1.19")).toBe("v0.1.19-p3.1");
});

it("reads only this fork's versions", () => {
  expect(parseForkVersion("v0.1.18-p3.2")).toEqual({ upstream: "0.1.18", revision: 2 });
  expect(parseForkVersion("0.1.18-nightly.20270101.1")).toBeNull();
  expect(upstreamVersionOf("0.1.18-p3.2")).toBe("0.1.18");
  expect(upstreamVersionOf("0.1.18-nightly.20270101.1")).toBe("0.1.18-nightly.20270101.1");
});
