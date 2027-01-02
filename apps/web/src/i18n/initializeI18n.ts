import { initializeGT } from "gt-react";

import { loadOptionalChunk } from "../lib/chunkReloadGuard";
import { loadP3Translations } from "../p3/i18n/loadP3Translations";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "./locales";

// English is the source text, so it never loads a chunk.
async function loadTranslations(locale: string): Promise<unknown> {
  if (locale === DEFAULT_LOCALE) return {};
  const [module, ours]: [{ default: object }, object] = await Promise.all([
    loadOptionalChunk(() => import(`./translations/${locale}.json`)),
    loadP3Translations(locale),
  ]);
  return { ...module.default, ...ours };
}

initializeGT({
  defaultLocale: DEFAULT_LOCALE,
  locales: [...SUPPORTED_LOCALES],
  loadTranslations,
});
