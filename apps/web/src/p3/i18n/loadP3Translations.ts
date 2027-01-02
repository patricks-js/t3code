import { loadOptionalChunk } from "../../lib/chunkReloadGuard";

/** This fork's own texts. They win over the official catalog, so they can also reword T3 Code's. */
export async function loadP3Translations(locale: string): Promise<object> {
  const module: { default: object } = await loadOptionalChunk(
    () => import(`./translations/${locale}.json`),
  );
  return module.default;
}
