import { initializeGT } from "gt-react";

import { loadOptionalChunk } from "../lib/chunkReloadGuard";
import {
  loadP3Translations,
  mergeP3Translations,
  P3_SOURCE_LOCALE,
} from "../p3/i18n/loadP3Translations";
import { SUPPORTED_LOCALES } from "./locales";

async function loadTranslations(locale: string): Promise<unknown> {
  if (locale === P3_SOURCE_LOCALE) return {};
  const [module, ours]: [{ default: Record<string, unknown> }, Record<string, unknown>] =
    await Promise.all([
      loadOptionalChunk(() => import(`./translations/${locale}.json`)),
      loadP3Translations(locale),
    ]);
  return mergeP3Translations(module.default, ours);
}

initializeGT({
  defaultLocale: P3_SOURCE_LOCALE,
  locales: [...SUPPORTED_LOCALES],
  loadTranslations,
});
