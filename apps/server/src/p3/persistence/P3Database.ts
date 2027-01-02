import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";

import * as ServerConfig from "../../config.ts";
import { runP3Migrations } from "./Migrations.ts";

export class P3DatabaseError extends Schema.TaggedError<P3DatabaseError>()("P3DatabaseError", {
  path: Schema.String,
  cause: Schema.Defect(),
}) {
  override get message(): string {
    return `Could not open this fork's database at ${this.path}.`;
  }
}

/**
 * This fork's own SQLite file, `userdata/p3/p3.sqlite`. It is a separate service, never `SqlClient`,
 * so nothing of ours can reach upstream's `statev2.sqlite` by mistake.
 */
export class P3Database extends Context.Service<
  P3Database,
  {
    /** Opens and migrates the file on first use. A damaged file never stops the server. */
    readonly client: Effect.Effect<SqlClient.SqlClient, P3DatabaseError>;
  }
>()("t3/p3/persistence/P3Database") {}

const make = Effect.gen(function* () {
  const { stateDir } = yield* ServerConfig.ServerConfig;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const scope = yield* Effect.scope;
  const filename = path.join(stateDir, "p3", "p3.sqlite");

  const client = yield* Effect.cached(
    Effect.gen(function* () {
      yield* fs.makeDirectory(path.dirname(filename), { recursive: true });
      const context = yield* Layer.buildWithScope(NodeSqliteClient.layer({ filename }), scope);
      const sql = Context.get(context, SqlClient.SqlClient);
      yield* sql`PRAGMA busy_timeout = 5000;`;
      yield* sql`PRAGMA journal_mode = WAL;`;
      yield* runP3Migrations.pipe(Effect.provideService(SqlClient.SqlClient, sql));
      return sql;
    }).pipe(
      Effect.mapError((cause) => new P3DatabaseError({ path: filename, cause })),
      Effect.withSpan("P3Database.open"),
    ),
  );
  return P3Database.of({ client });
});

export const layer = Layer.effect(P3Database, make);
