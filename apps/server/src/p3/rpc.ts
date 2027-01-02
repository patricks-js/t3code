import { P3_RPCS, P3_WS_METHODS } from "@t3tools/contracts/p3/rpc";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as RpcGroup from "effect/rpc/RpcGroup";

import * as ProcessRunner from "../processRunner.ts";
import * as P3Database from "./persistence/P3Database.ts";
import * as P3ReleaseService from "./release/P3ReleaseService.ts";

/** Every service of this fork. New ones join here, so upstream's server.ts keeps one line of ours. */
export const P3ServerLive = P3ReleaseService.layer.pipe(
  Layer.provide(Layer.merge(P3Database.layer, ProcessRunner.layer)),
);

/** Handlers for every method in `P3_WS_METHODS`. The socket's shared middleware authorizes them. */
export const createP3RpcHandlers = Effect.gen(function* () {
  const release = yield* P3ReleaseService.P3ReleaseService;
  return RpcGroup.make(...P3_RPCS).of({
    [P3_WS_METHODS.p3ReleaseGetStatus]: (input) => release.getStatus(input),
    [P3_WS_METHODS.p3ReleaseTrigger]: (input) => release.trigger(input),
  });
});
