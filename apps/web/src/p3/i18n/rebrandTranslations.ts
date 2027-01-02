import { P3_APP_NAME } from "@t3tools/shared/p3/identity";

/**
 * Private-use BCP 47 language tag passed as `gt-react`'s `defaultLocale` so `"en"` is loaded
 * through `loadTranslations("en")` and rebranded rather than short-circuited as raw source text.
 */
export const P3_SOURCE_LOCALE = "qaa";

const UPSTREAM_APP_NAME = "T3 Code";
const UPSTREAM_APP_NAME_PATTERN = /(?<![A-Za-z0-9_])T3 Code(?![A-Za-z0-9_])/g;
const GT_METADATA_KEYS = new Set(["t", "v"]);

export function rebrandText(text: string): string {
  if (!text.includes(UPSTREAM_APP_NAME)) return text;
  return text.replace(UPSTREAM_APP_NAME_PATTERN, P3_APP_NAME);
}

function rebrandValue(value: unknown): unknown {
  if (typeof value === "string") return rebrandText(value);
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((item) => {
      const updated = rebrandValue(item);
      if (updated !== item) changed = true;
      return updated;
    });
    return changed ? next : value;
  }
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    let changed = false;
    const next: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(record)) {
      const updated = GT_METADATA_KEYS.has(key) ? entry : rebrandValue(entry);
      if (updated !== entry) changed = true;
      next[key] = updated;
    }
    return changed ? next : value;
  }
  return value;
}

export function rebrandTranslations<T extends Record<string, unknown>>(catalog: T): T {
  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(catalog)) {
    const updated = rebrandValue(value);
    if (updated !== value) changed = true;
    next[key] = updated;
  }
  return changed ? (next as T) : catalog;
}

/** Rebrands official catalog entries while keeping this fork's own catalog entries untouched. */
export function mergeP3Translations(
  official: Record<string, unknown>,
  ours: Record<string, unknown>,
): Record<string, unknown> {
  return { ...rebrandTranslations(official), ...ours };
}
