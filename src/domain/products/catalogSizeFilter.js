const STANDARD_SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL", "5XL"];
const sizeCollator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

export function getAvailableCatalogSizes(products = []) {
  const sizes = new Set();
  for (const product of products) {
    if (product?.isPublic === false) continue;
    for (const variant of product?.variants || []) {
      if (variant?.size && Number(variant.stock) > 0) sizes.add(variant.size);
    }
  }
  return [...sizes].sort((a, b) => {
    const first = STANDARD_SIZE_ORDER.indexOf(String(a).toUpperCase());
    const second = STANDARD_SIZE_ORDER.indexOf(String(b).toUpperCase());
    if (first !== -1 && second !== -1) return first - second;
    if (first !== -1) return -1;
    if (second !== -1) return 1;
    return sizeCollator.compare(a, b);
  });
}

export function matchesCatalogSize(product, size) {
  if (!size) return true;
  return (product?.variants || []).some((variant) => variant.size === size && Number(variant.stock) > 0);
}

export function getCatalogSizeSelection(product, preferredSelection, size) {
  if (!size) return preferredSelection;
  const available = (product?.variants || []).filter((variant) => variant.size === size && Number(variant.stock) > 0);
  if (!available.length) return preferredSelection;
  const preferredColor = preferredSelection?.color;
  const catalogColor = product?.catalogColor;
  const variant = available.find((item) => item.color === preferredColor)
    || available.find((item) => item.color === catalogColor)
    || available[0];
  return { color: variant.color, size };
}
