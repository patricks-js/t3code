import { P3_WS_METHODS } from "@t3tools/contracts/p3/rpc";
import type * as Atom from "effect/reactivity/Atom";

import type * as EnvironmentRegistry from "../connection/registry.ts";
import {
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
} from "../state/runtime.ts";

/** Reads and commands for this fork's own server methods. */
export function createP3ServerAtoms<R, E>(
  runtime: Atom.AtomRuntime<EnvironmentRegistry.EnvironmentRegistry | R, E>,
) {
  return {
    /** The server decides how often GitHub is really asked, so a short interval costs little. */
    releaseStatus: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:p3:release-status",
      tag: P3_WS_METHODS.p3ReleaseGetStatus,
      staleTimeMs: 15_000,
      refreshIntervalMs: 25_000,
    }),
    refreshReleaseStatus: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:p3:refresh-release-status",
      tag: P3_WS_METHODS.p3ReleaseGetStatus,
    }),
    triggerRelease: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:p3:trigger-release",
      tag: P3_WS_METHODS.p3ReleaseTrigger,
    }),
  };
}
