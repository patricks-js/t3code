import { AuthDiagnosticsReadScope } from "@t3tools/contracts/auth";
import { P3_WS_METHODS } from "@t3tools/contracts/p3/rpc";

/** The scopes of the methods clients do not guard. The rest are in P3_CLIENT_GUARDED_RPC_SCOPES. */
export const P3_RPC_REQUIRED_SCOPES = {
  [P3_WS_METHODS.p3ReleaseGetStatus]: AuthDiagnosticsReadScope,
} as const;

export const P3_RPC_TELEMETRY = {
  [P3_WS_METHODS.p3ReleaseGetStatus]: "server",
  [P3_WS_METHODS.p3ReleaseTrigger]: "server",
} as const;
