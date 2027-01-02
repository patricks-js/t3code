import * as Schema from "effect/Schema";
import * as Rpc from "effect/rpc/Rpc";

import { AuthEnvironmentMaintainScope, EnvironmentAuthorizationError } from "../auth.ts";
import { P3ReleaseError, P3ReleaseStatus, P3ReleaseTriggerInput } from "./release.ts";

/** This fork's own RPC methods. `WS_METHODS` and `WsRpcGroup` include them. */
export const P3_WS_METHODS = {
  p3ReleaseGetStatus: "p3.release.getStatus",
  p3ReleaseTrigger: "p3.release.trigger",
} as const;

/** The scopes clients check before they offer one of these calls. */
export const P3_CLIENT_GUARDED_RPC_SCOPES = {
  // Ends in an update of the installed app, as an update request does.
  [P3_WS_METHODS.p3ReleaseTrigger]: AuthEnvironmentMaintainScope,
} as const;

const WsP3ReleaseGetStatusRpc = Rpc.make(P3_WS_METHODS.p3ReleaseGetStatus, {
  payload: Schema.Struct({
    /** Asks GitHub again even when the last answer is recent. */
    refresh: Schema.optionalKey(Schema.Boolean),
  }),
  success: P3ReleaseStatus,
  error: Schema.Union([EnvironmentAuthorizationError, P3ReleaseError]),
});

const WsP3ReleaseTriggerRpc = Rpc.make(P3_WS_METHODS.p3ReleaseTrigger, {
  payload: P3ReleaseTriggerInput,
  success: P3ReleaseStatus,
  error: Schema.Union([EnvironmentAuthorizationError, P3ReleaseError]),
});

export const P3_RPCS = [WsP3ReleaseGetStatusRpc, WsP3ReleaseTriggerRpc] as const;
