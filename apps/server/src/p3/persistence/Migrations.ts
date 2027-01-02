import * as Effect from "effect/Effect";
import * as Migrator from "effect/sql/Migrator";

import ReleaseTriggers from "./Migrations/001_ReleaseTriggers.ts";

/** Append only. These number this fork's own database and never meet upstream's migrations. */
const migrations = [[1, "ReleaseTriggers", ReleaseTriggers]] as const;

const loader = Effect.succeed(
  migrations.map(([id, name, migration]) => [id, name, Effect.succeed(migration)] as const),
);

export const runP3Migrations = Migrator.make({})({ loader, table: "p3_migrations" });
