import test from "node:test";
import assert from "node:assert/strict";
import {
  getAvailableCatalogSizes,
  getCatalogSizeSelection,
  matchesCatalogSize,
} from "../../src/domain/products/catalogSizeFilter.js";

const jacket = {
  colors: ["Negro", "Vino"],
  catalogColor: "Negro",
  variants: [
    { color: "Negro", size: "S", stock: 0 },
    { color: "Negro", size: "M", stock: 2 },
    { color: "Vino", size: "S", stock: 3 },
    { color: "Vino", size: "XL", stock: 1 },
  ],
};

test("size options include only stocked sizes from public products in clothing order", () => {
  const hidden = { isPublic: false, variants: [{ color: "Blanco", size: "XXL", stock: 1 }] };
  assert.deepEqual(getAvailableCatalogSizes([jacket, hidden]), ["S", "M", "XL"]);
  assert.deepEqual(getAvailableCatalogSizes([]), []);
});

test("size filter excludes sold-out variants and products without that size", () => {
  assert.equal(matchesCatalogSize(jacket, "S"), true);
  assert.equal(matchesCatalogSize(jacket, "M"), true);
  assert.equal(matchesCatalogSize(jacket, "L"), false);
  assert.equal(matchesCatalogSize({ variants: [{ color: "Negro", size: "S", stock: 0 }] }, "S"), false);
  assert.equal(matchesCatalogSize(jacket, ""), true);
});

test("filtered card chooses a stocked matching color and preserves an eligible color choice", () => {
  assert.deepEqual(getCatalogSizeSelection(jacket, { color: "Negro", size: "M" }, "S"), { color: "Vino", size: "S" });
  assert.deepEqual(getCatalogSizeSelection(jacket, { color: "Vino", size: "XL" }, "M"), { color: "Negro", size: "M" });
  assert.deepEqual(getCatalogSizeSelection(jacket, { color: "Vino", size: "XL" }, "S"), { color: "Vino", size: "S" });
  assert.deepEqual(getCatalogSizeSelection(jacket, { color: "Negro", size: "M" }, ""), { color: "Negro", size: "M" });
});
