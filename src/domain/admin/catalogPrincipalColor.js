export function setCatalogPrincipalColor(product, requestedColor) {
  const color = String(requestedColor || "").trim();
  const colors = Array.isArray(product?.colors) ? product.colors : [];
  // ASVS V2.2: accept only a color that belongs to this product.
  if (!color || !colors.includes(color)) {
    throw new Error("Selecciona un color válido de este producto.");
  }
  return { ...product, catalogColor: color };
}

export async function saveCatalogPrincipalColor({
  productId,
  color,
  products,
  normalizeId,
  normalizeProduct,
  commitServerState,
  syncProducts,
}) {
  const normalizedProductId = normalizeId(productId);
  const target = products.find((product) => normalizeId(product.id) === normalizedProductId);
  if (!target) return { ok: false, message: "Producto no encontrado." };

  let updated;
  try {
    updated = normalizeProduct(setCatalogPrincipalColor(target, color));
  } catch (error) {
    return { ok: false, message: error.message };
  }
  if (updated.catalogColor === target.catalogColor) return { ok: true, unchanged: true };

  const nextProducts = products.map((product) =>
    normalizeId(product.id) === normalizedProductId ? updated : product);
  let result;
  try {
    result = await syncProducts(nextProducts);
  } catch {
    result = { ok: false, message: "Falló la conexión al guardar el color principal." };
  }
  if (!result?.ok) {
    return { ok: false, message: result.message || "No se pudo guardar el color principal." };
  }
  // The server response is authoritative: don't display an optimistic color that
  // a concurrent refresh or server-side validation can immediately undo.
  const savedProducts = result.data?.products;
  const savedProduct = Array.isArray(savedProducts)
    ? savedProducts.find((product) => normalizeId(product.id) === normalizedProductId)
    : null;
  if (savedProduct?.catalogColor !== updated.catalogColor) {
    return { ok: false, message: "El servidor no confirmó el color principal. Recarga el catálogo e inténtalo de nuevo." };
  }
  commitServerState(result.data);
  return { ok: true, updated: normalizeProduct(savedProduct), target };
}
