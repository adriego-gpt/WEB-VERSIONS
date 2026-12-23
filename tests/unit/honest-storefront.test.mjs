import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import { getPurchaseConditions, PURCHASE_CONDITIONS_NOTE } from "../../src/domain/products/purchasePolicy.js";
import { getDistinctiveLabels, getProductBadgeKinds } from "../../src/domain/products/catalogPresentation.js";

const read = (path) => fs.readFile(new URL(`../../${path}`, import.meta.url), "utf8");

test("purchase conditions match the exchange policy", async () => {
  const text = (options) => getPurchaseConditions(options).map(({ title, detail }) => `${title}: ${detail}`).join("\n");
  assert.match(text({ onSale: true }), /Oferta sin cambios: Es venta final/);
  assert.doesNotMatch(text({ onSale: true }), /7 días/);
  assert.match(text(), /7 días para cambiarla/);
  assert.match(PURCHASE_CONDITIONS_NOTE, /piezas únicas y las ofertas no tienen cambio/);
  assert.match(text(), /No devolvemos dinero/);
  const [policy, label] = await Promise.all([read("src/components/modals/LegalModal.jsx"), read("src/components/products/PurchaseConditions.jsx")]);
  assert.match(policy, /7 días calendario/);
  assert.match(label, /href="\/legal\/cambios"/);
});

test("the store shows no ratings that customers never gave", async () => {
  const [modal, app] = await Promise.all([read("src/components/products/ProductModal.jsx"), read("src/App.jsx")]);
  assert.doesNotMatch(modal, /rating|Garantía oficial/);
  assert.doesNotMatch(app, /Mejor valorados/);
});

test("labels shared by most of the catalog are not shown", () => {
  const products = [1, 2, 3, 4].map((id) => ({ id, featured: true, newArrival: id === 1 }));
  const labels = getDistinctiveLabels(products);
  assert.deepEqual(labels, { featured: false, newArrival: true });
  assert.deepEqual(getProductBadgeKinds(products[0], 0, labels), ["new"]);
  assert.deepEqual(getProductBadgeKinds({ offerEnabled: true, featured: true }, 20), ["offer", "featured"]);
  assert.equal(getDistinctiveLabels([...products, { id: 5, isPublic: false }]).featured, false);
});
