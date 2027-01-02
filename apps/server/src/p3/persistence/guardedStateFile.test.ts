import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { openGuardedStateFile } from "./guardedStateFile.ts";

it.layer(NodeServices.layer)("openGuardedStateFile", (it) => {
  it.effect("keeps a copy of a file it could not read before saving over it", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped();
      const filePath = path.join(directory, "notes.json");
      yield* fs.writeFileString(filePath, "{ damaged");
      const file = yield* openGuardedStateFile({
        filePath,
        empty: "",
        decode: () => Effect.fail("unreadable"),
      });

      yield* file.save("{}");
      yield* file.save("{}");

      const copies = (yield* fs.readDirectory(directory)).filter((name) => name.endsWith(".bak"));
      expect(copies).toHaveLength(1);
      expect(yield* fs.readFileString(path.join(directory, copies[0]!))).toBe("{ damaged");
      expect(yield* fs.readFileString(filePath)).toBe("{}");
    }).pipe(Effect.scoped),
  );
});
