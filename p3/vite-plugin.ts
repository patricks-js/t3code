// oxlint-disable effecttsgo/node-builtin-import -- Vite plugins resolve paths before an Effect runtime exists.
import * as NodePath from "node:path";

import type { Plugin } from "vite-plus";

import { P3_APP_NAME } from "../packages/shared/src/p3/identity";

const webSource = NodePath.resolve(import.meta.dirname, "../apps/web/src");
const ENTRY = NodePath.join(webSource, "main.tsx");
const INTERFACE_ICONS = NodePath.join(webSource, "p3/icons/interfaceIcons.ts");
const LUCIDE_BYPASS_IMPORTERS = new Set([
  INTERFACE_ICONS,
  NodePath.join(webSource, "lib/lucideIconByName.ts"),
]);

/**
 * Whole modules this fork replaces, as `[upstream module, ours]` relative to apps/web/src. Ours must
 * export the same names, and may import the original. Reach for this before editing a leaf component.
 */
const MODULE_OVERRIDES = [["components/T3Wordmark.tsx", "p3/brand/P3Wordmark.tsx"]] as const;

/** Bare packages to swap for another one, such as an icon set: `{ "lucide-react": "..." }`. */
const PACKAGE_ALIASES: Readonly<Record<string, string>> = {};

const overrides = new Map(
  MODULE_OVERRIDES.map(([from, to]) => [
    NodePath.join(webSource, from),
    NodePath.join(webSource, to),
  ]),
);
const overriddenNames = new Set(
  MODULE_OVERRIDES.map(([from]) => NodePath.basename(from, NodePath.extname(from))),
);

/** Everything this fork changes in the web app at build time, without editing upstream's files. */
export function p3VitePlugin(): Plugin {
  return {
    name: "p3code",
    enforce: "pre",
    config: () => ({ resolve: { alias: { ...PACKAGE_ALIASES } } }),
    async resolveId(source, importer, options) {
      if (importer === undefined) return null;
      const cleanImporter = NodePath.resolve(importer.split("?")[0] ?? importer);
      if (source === "lucide-react") {
        if (
          !cleanImporter.startsWith(`${webSource}${NodePath.sep}`) ||
          LUCIDE_BYPASS_IMPORTERS.has(cleanImporter)
        ) {
          return null;
        }
        return INTERFACE_ICONS;
      }
      const name = NodePath.basename(source).replace(/\.tsx?$/, "");
      if (!overriddenNames.has(name)) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      const ours = resolved === null ? undefined : overrides.get(resolved.id);
      return ours === undefined || cleanImporter === ours ? null : ours;
    },
    transform(code, id) {
      // At the end, so it loads after index.css and wins over it.
      return id === ENTRY ? { code: `${code}\nimport "./p3/p3.css";\n`, map: null } : null;
    },
    transformIndexHtml: {
      order: "post",
      handler: (html) =>
        html.replace(/<title>[^<]*<\/title>/, (title) => title.replace("T3 Code", P3_APP_NAME)),
    },
  };
}
