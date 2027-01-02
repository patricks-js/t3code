import { writeFileStringAtomically } from "@t3tools/shared/atomicWrite";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

/**
 * Opens a file holding something the user wrote. When it cannot be read whole, the first save
 * copies it to `<file>.<time>.bak` first, and saves nothing if that copy fails.
 */
export const openGuardedStateFile = Effect.fn("openGuardedStateFile")(function* <A, E>(input: {
  readonly filePath: string;
  readonly empty: A;
  readonly decode: (
    contents: string,
  ) => Effect.Effect<{ readonly value: A; readonly whole: boolean }, E>;
}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { filePath } = input;

  const opened = yield* Effect.gen(function* () {
    if (!(yield* fileSystem.exists(filePath))) return { value: input.empty, whole: true };
    return yield* input.decode(yield* fileSystem.readFileString(filePath));
  }).pipe(Effect.orElseSucceed(() => ({ value: input.empty, whole: false })));

  let damaged = !opened.whole;
  if (damaged) {
    yield* Effect.logWarning(
      "a saved file could not be read whole; the next save copies it first",
      {
        file: path.basename(filePath),
      },
    );
  }

  const save = Effect.fn("GuardedStateFile.save")(
    function* (contents: string) {
      if (damaged) {
        const now = yield* Clock.currentTimeMillis;
        yield* fileSystem.copyFile(filePath, `${filePath}.${now}.bak`);
        damaged = false;
      }
      yield* writeFileStringAtomically({ filePath, contents });
    },
    Effect.provideService(FileSystem.FileSystem, fileSystem),
    Effect.provideService(Path.Path, path),
  );

  return { initial: opened.value, save };
});
