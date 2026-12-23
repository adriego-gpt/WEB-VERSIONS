import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import { getPurchaseConditions } from "../../src/domain/products/purchasePolicy.js";
import { getDistinctiveLabels, getProductBadgeKinds } from "../../src/domain/products/catalogPresentation.js";

const read = (path) => fs.readFile(new URL(`../../${path}`, import.meta.url), "utf8");

test("purchase conditions match the exchange policy", async () => {
  const sale = getPurchaseConditions({ onSale: true }).exchange;
  const regular = getPurchaseConditions().exchange;
  assert.match(sale.title, /Venta final/);
  assert.match(sale.detail, /sin cambio/);
  assert.doesNotMatch(sale.title + sale.detail, /7 días/);
  assert.match(regular.title, /7 días/);
  assert.match(regular.detail, /salvo piezas únicas/);
  const { delivery, pickup } = getPurchaseConditions({ address: "Centro Comercial El Tejar, Pasillo 1A", mapsLink: "https://maps.app.goo.gl/abc" });
  assert.equal(`${delivery} ${pickup.place}`, "Envíos a todo Ecuador o retiro en Centro Comercial El Tejar");
  assert.equal(pickup.mapsLink, "https://maps.app.goo.gl/abc");
  assert.match(getPurchaseConditions({ address: "Centro Comercial El Tejar" }).pickup.mapsLink, /^https:\/\/www\.google\.com\/maps\/search/);
  assert.deepEqual(getPurchaseConditions().pickup, { place: "el local", mapsLink: "" });
  const [policy, label] = await Promise.all([read("src/components/legal/LegalPage.jsx"), read("src/components/products/PurchaseConditions.jsx")]);
  assert.match(policy, /7 días calendario/);
  assert.match(label, /href="\/legal\/cambios"/);
});

test("only products active in Ofertas are final sale", async () => {
  const modal = await read("src/components/products/ProductModal.jsx");
  assert.match(modal, /onSale=\{Boolean\(product\.offerEnabled\)\}/);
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
