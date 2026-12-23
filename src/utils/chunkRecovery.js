// Si un archivo se pidió durante una publicación, el navegador pudo guardar una
// respuesta equivocada con caché de un año. "reload" la reemplaza por la correcta.
export function reloadWithFreshAssets(browser = globalThis.window) {
  const reload = () => browser.location.reload();
  const nodes = browser.document?.querySelectorAll?.('script[type="module"][src], link[rel="modulepreload"], link[rel="stylesheet"]') || [];
  const urls = [...new Set([...nodes].map((node) => node.src || node.href))]
    .filter((url) => url.startsWith(`${browser.location.origin}/assets/`));
  if (!urls.length || typeof browser.fetch !== "function") {
    reload();
    return;
  }
  const refreshed = Promise.allSettled(urls.map((url) => browser.fetch(url, { cache: "reload" })));
  const timeout = new Promise((resolve) => { browser.setTimeout(resolve, 4000); });
  Promise.race([refreshed, timeout]).then(reload);
}

export function tryReloadStaleChunk(browser = globalThis.window) {
  if (!browser) return false;
  try {
    if (browser.sessionStorage.getItem("adriego_chunk_reload") === "true") return false;
    browser.sessionStorage.setItem("adriego_chunk_reload", "true");
    reloadWithFreshAssets(browser);
    return true;
  } catch {
    // Restricted storage must not cause an automatic refresh loop.
    return false;
  }
}
