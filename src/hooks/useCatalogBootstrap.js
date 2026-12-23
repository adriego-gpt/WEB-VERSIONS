import { useEffect } from "react";
import { getCatalogState } from "../services/serverStateService.js";
import { bootstrapCatalog } from "../domain/sync/bootstrapCatalog.js";
import { createRetryPause, RETRY_DELAYS } from "../domain/sync/askUntilAnswered.js";

/**
 * Loads cached catalog state first and then revalidates it when needed.
 * The caller owns state normalization so this hook stays transport-focused.
 */
export function useCatalogBootstrap({ applyCatalogState, setCatalogReady, setCatalogError, admin = false }) {
  useEffect(() => {
    let cancelled = false;
    const { pause, stop } = createRetryPause();
    void bootstrapCatalog({ getCatalogState, applyCatalogState, setCatalogReady, setCatalogError, admin,
      isCancelled: () => cancelled, wait: pause, retryDelays: RETRY_DELAYS });
    return () => {
      cancelled = true;
      stop();
    };
  }, [admin, applyCatalogState, setCatalogReady, setCatalogError]);
}
