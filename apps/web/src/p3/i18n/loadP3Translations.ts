import { loadOptionalChunk } from "../../lib/chunkReloadGuard";

export { mergeP3Translations, P3_SOURCE_LOCALE } from "./rebrandTranslations";

/** This fork's own texts. They win over the official catalog, so they can also reword T3 Code's. */
export async function loadP3Translations(locale: string): Promise<Record<string, unknown>> {
  const module: { default: Record<string, unknown> } = await loadOptionalChunk(
    () => import(`./translations/${locale}.json`),
  );
  return module.default;
}
