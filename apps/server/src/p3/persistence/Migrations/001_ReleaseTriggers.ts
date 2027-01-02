import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`
    CREATE TABLE release_triggers (
      id INTEGER PRIMARY KEY,
      mode TEXT NOT NULL,
      upstream_tag TEXT,
      requested_at INTEGER NOT NULL
    )
  `;
});
