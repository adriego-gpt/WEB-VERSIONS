import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { saveCatalogPrincipalColor, setCatalogPrincipalColor } from "../../src/domain/admin/catalogPrincipalColor.js";
import { sanitizeProducts } from "../../api/_lib/storeSanitizers.js";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const product = {
  id: "modelo-1",
  name: "Modelo",
  price: 25,
  colors: ["Negro", "Rojo"],
  sizes: ["M"],
  catalogColor: "Negro",
  variants: [
    { color: "Negro", size: "M", stock: 2 },
    { color: "Rojo", size: "M", stock: 3 },
  ],
  imagesByColor: {
    Negro: ["https://example.com/negro.jpg"],
    Rojo: ["https://example.com/rojo.jpg"],
  },
};

test("the chosen inventory color survives catalog storage normalization", () => {
  const changed = setCatalogPrincipalColor(product, "Rojo");
  assert.equal(changed.catalogColor, "Rojo");
  assert.equal(sanitizeProducts([changed])[0].catalogColor, "Rojo");
  assert.equal(product.catalogColor, "Negro");
});

test("an unknown color cannot silently reset the principal color", () => {
  assert.throws(() => setCatalogPrincipalColor(product, "Azul"), /color/i);
});

test("a delayed catalog refresh cannot return the selected color to the old one", async () => {
  let currentProducts = [product];
  let completeSync;
  const syncResult = new Promise((resolve) => { completeSync = resolve; });
  const save = saveCatalogPrincipalColor({
    productId: product.id,
    color: "Rojo",
    products: currentProducts,
    normalizeId: String,
    normalizeProduct: (value) => value,
    commitServerState: (data) => { currentProducts = data.products; },
    syncProducts: async () => syncResult,
  });

  // A poll started before the write returns the previously saved catalog.
  currentProducts = [{ ...product }];
  completeSync({ ok: true, data: { products: [{ ...product, catalogColor: "Rojo" }] } });
  assert.equal((await save).ok, true);
  assert.equal(currentProducts[0].catalogColor, "Rojo");
});

test("failed color saves do not briefly display an unsaved color", async () => {
  const shownColors = [];
  const result = await saveCatalogPrincipalColor({
    productId: product.id,
    color: "Rojo",
    products: [product],
    normalizeId: String,
    normalizeProduct: (value) => value,
    commitServerState: (data) => { shownColors.push(data.products[0].catalogColor); },
    syncProducts: async () => ({ ok: false, message: "Conflicto de versión" }),
  });
  assert.equal(result.ok, false);
  assert.deepEqual(shownColors, []);
});

test("a response that did not persist the requested color is not reported as success", async () => {
  let committed = false;
  const result = await saveCatalogPrincipalColor({
    productId: product.id,
    color: "Rojo",
    products: [product],
    normalizeId: String,
    normalizeProduct: (value) => value,
    commitServerState: () => { committed = true; },
    syncProducts: async () => ({ ok: true, data: { products: [product] } }),
  });
  assert.equal(result.ok, false);
  assert.equal(committed, false);
});

test("the app accepts its confirmed color save but rejects later snapshots at the same version", async () => {
  const source = await readFile(new URL("../../src/App.jsx", import.meta.url), "utf8");
  assert.match(source, /shouldApplyCatalogSnapshot\(\{/);
  assert.match(source, /hasAppliedSnapshot:\s*hasAppliedCatalogSnapshotRef\.current/);
  assert.match(source, /commitServerState:\s*\(data\) => applyCatalogStateFromServer\(data, \{ source: "confirmed-write" \}\)/);
});

test("inventory editing controls are beside the selected product and variant", async () => {
  // React's CommonJS entry points must use Node's loader in this Vite SSR fixture.
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, ssr: { external: ["react", "react/jsx-dev-runtime", "lucide-react"] }, server: { middlewareMode: true }, appType: "custom" });
  try {
    const { InventoryMatrixPanel } = await server.ssrLoadModule("/src/components/admin/InventoryMatrixPanel.jsx");
    const markup = renderToStaticMarkup(React.createElement(InventoryMatrixPanel, {
      products: [product],
      selectedProductId: product.id,
      selectedVariant: ["Rojo", "M"],
      onSelectVariant() {},
      onEditProduct() {},
      onSetPrincipalColor() {},
      adjustment: { delta: "2", reason: "Reposición", busy: false, feedback: null, onDeltaChange() {}, onReasonChange() {}, onSubmit() {} },
    }));
    assert.match(markup, /Editar producto/);
    assert.match(markup, /Usar como principal/);
    assert.match(markup, /Modelo · Rojo \/ M/);
    assert.match(markup, /class="inventory-edit-row"/);
    assert.match(markup, /Guardar movimiento/);
  } finally {
    await server.close();
  }
});
