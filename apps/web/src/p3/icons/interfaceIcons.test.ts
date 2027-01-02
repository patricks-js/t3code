// oxlint-disable effecttsgo/node-builtin-import -- a plain test that scans the source tree once.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

import { CheckIcon as InterceptedCheckIcon } from "lucide-react";
import { expect, it } from "vite-plus/test";

import * as interfaceIcons from "./interfaceIcons";

const webSource = NodePath.resolve(import.meta.dirname, "../..");
const LUCIDE_VALUE_IMPORT = /import\s+\{([^}]*)\}\s+from\s+["']lucide-react["']/gs;

function collectImportedLucideSymbols(): ReadonlyArray<string> {
  const symbols = new Set<string>();
  const files = NodeFS.readdirSync(webSource, { recursive: true, encoding: "utf8" });
  for (const relativePath of files) {
    if (!/\.(tsx?)$/.test(relativePath) || relativePath.includes(".test.")) continue;
    if (
      relativePath.endsWith("p3/icons/interfaceIcons.ts") ||
      relativePath.endsWith("lib/lucideIconByName.ts")
    ) {
      continue;
    }
    const content = NodeFS.readFileSync(NodePath.join(webSource, relativePath), "utf8");
    for (const match of content.matchAll(LUCIDE_VALUE_IMPORT)) {
      const body = match[1] ?? "";
      for (const rawItem of body.split(",")) {
        const item = rawItem.trim();
        if (!item || item.startsWith("type ")) continue;
        const original = item.split(/\s+as\s+/)[0]?.trim();
        if (original) symbols.add(original);
      }
    }
  }
  return [...symbols].toSorted();
}

const exportedIcons: Readonly<Record<string, unknown>> = interfaceIcons;

it("routes lucide-react imports in apps/web/src through interfaceIcons", () => {
  expect(InterceptedCheckIcon).toBe(interfaceIcons.CheckIcon);
});

it("exports a valid component or function for every lucide-react symbol used in apps/web/src", () => {
  const imported = collectImportedLucideSymbols();
  expect(imported.length).toBeGreaterThan(0);

  const missing: string[] = [];
  for (const symbol of imported) {
    const value = exportedIcons[symbol];
    const isValid = typeof value === "function" || (typeof value === "object" && value !== null);
    if (!isValid) missing.push(symbol);
  }
  expect(missing).toEqual([]);
});
