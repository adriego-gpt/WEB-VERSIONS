import { shouldRevalidateCatalogCache } from "./syncCalculations.js";

const LOAD_ERROR = "No pudimos cargar el catálogo. Revisa tu conexión y vuelve a intentarlo.";
const REFRESH_ERROR = "No pudimos actualizar la disponibilidad. Mostramos la última versión cargada; vuelve a intentarlo antes de comprar.";

/**
 * Loads the catalog and, while the store has no confirmed copy, keeps trying on
 * its own. `wait(ms)` pauses between tries; without `retryDelays` it tries once.
 */
export async function bootstrapCatalog({ getCatalogState, applyCatalogState, setCatalogReady, setCatalogError, admin = false, isCancelled = () => false, wait, retryDelays = [] }) {
  let hasCatalog = false;
  const load = async (options) => {
    let result;
    try { result = await getCatalogState({ admin: Boolean(admin), ...options }); } catch { /* Counts as a failed try. */ }
    if (isCancelled() || !result?.ok || !Array.isArray(result.data?.products)) return { loaded: false };
    applyCatalogState(result.data);
    hasCatalog = true;
    return { loaded: true, confirmed: !result.cache?.fallback, cached: shouldRevalidateCatalogCache(result) };
  };

  let outcome = await load({ preferCache: !admin, force: Boolean(admin) });
  if (isCancelled()) return;
  if (outcome.loaded) setCatalogReady(true);
  if (outcome.cached) outcome = await load({ preferCache: false, force: true });

  for (let attempt = 0; !isCancelled(); attempt += 1) {
    if (outcome.confirmed) {
      setCatalogError?.("");
      setCatalogReady(true);
      return;
    }
    const delay = retryDelays[Math.min(attempt, retryDelays.length - 1)];
    // Most failures last a moment: the first retry goes without alarming anyone.
    if (attempt > 0 || delay === undefined) {
      setCatalogError?.(hasCatalog ? REFRESH_ERROR : LOAD_ERROR);
      setCatalogReady(true);
    }
    if (delay === undefined) return;
    await wait(delay);
    if (isCancelled()) return;
    outcome = await load({ preferCache: false, force: true });
  }
}
