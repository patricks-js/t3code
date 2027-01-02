import { P3_RPCS, P3_WS_METHODS } from "@t3tools/contracts/p3/rpc";
import { WS_METHODS, WsRpcGroup } from "@t3tools/contracts/rpc";
import { expect, it } from "@effect/vitest";

import { requiredScopeForRpcMethod } from "../auth/RpcAuthorization.ts";

it("asks every method for its scope", () => {
  expect(
    Object.fromEntries(
      Object.values(P3_WS_METHODS).map((method) => [method, requiredScopeForRpcMethod(method)]),
    ),
  ).toEqual({
    "p3.release.getStatus": "diagnostics:read",
    "p3.release.trigger": "environment:maintain",
  });
});

it("keeps every method under p3. and out of upstream's names, whose entry would silently replace ours", () => {
  for (const method of Object.values(P3_WS_METHODS)) expect(method).toMatch(/^p3\./);
  expect(WS_METHODS).toMatchObject(P3_WS_METHODS);
  for (const rpc of P3_RPCS)
    expect(WsRpcGroup.requests.get(rpc._tag)?.successSchema).toBe(rpc.successSchema);
  const upstreamOnes = Object.entries(WS_METHODS).filter(([key]) => !(key in P3_WS_METHODS));
  expect(upstreamOnes.filter(([, method]) => method.startsWith("p3."))).toEqual([]);
});
