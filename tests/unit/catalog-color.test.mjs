import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { getFallbackSelection, getSelectionForColor } from "../../src/domain/products/variants.js";
import { getProductColorSwatch, normalizeProductColorHex } from "../../src/utils/productColor.js";
import { sanitizeProducts } from "../../api/_lib/storeSanitizers.js";

const product = {
  colors: ["Negro", "Rojo"],
  catalogColor: "Rojo",
  sizes: ["S", "M"],
  variants: [
    { color: "Negro", size: "S", stock: 3 },
    { color: "Rojo", size: "M", stock: 2 },
  ],
  imagesByColor: { Negro: ["black.jpg"], Rojo: ["red.jpg"] },
};

test("catalog color is the default color for catalog selections", () => {
  assert.equal(getSelectionForColor(product).color, "Rojo");
  assert.equal(getFallbackSelection(product).color, "Rojo");
});

test("invalid catalog color keeps backwards-compatible first-color behavior", () => {
  const legacyProduct = { ...product, catalogColor: "No existe" };
  assert.equal(getSelectionForColor(legacyProduct).color, "Negro");
});

test("changing the principal catalog color also updates the admin preview immediately", async () => {
  const source = await fs.readFile(new URL("../../src/App.jsx", import.meta.url), "utf8");
  const start = source.indexOf("const handleProductFieldChange =");
  const end = source.indexOf("const addManagedProductType =", start);
  const handler = source.slice(start, end);

  assert.match(handler, /field === ["']catalogColor["']/);
  assert.match(handler, /setPreviewColor\(nextValue\)/);
  assert.match(handler, /setPreviewImageIndex\(0\)/);
});

test("custom swatch tone takes priority over a color name", () => {
  assert.equal(getProductColorSwatch("Verde oliva", "#527a43"), "#527a43");
  assert.equal(getProductColorSwatch("Negro", "#c8c4bc"), "#171717");
  assert.equal(normalizeProductColorHex("#A3CDEF"), "#a3cdef");
  assert.equal(normalizeProductColorHex("verde"), "");
});

test("color names already used by the live catalog have useful inferred tones", () => {
  assert.equal(getProductColorSwatch("Blanca"), "#f8f7f3");
  assert.equal(getProductColorSwatch("Menta"), "#8fcbb2");
  assert.equal(getProductColorSwatch("Verde Menta"), "#8fcbb2");
  assert.equal(getProductColorSwatch("Lila"), "#b8a2d5");
});

test("catalog color tones survive server sanitization", () => {
  const [savedProduct] = sanitizeProducts([{
    id: "dress-1",
    name: "Vestido",
    price: 40,
    colors: ["Verde oliva"],
    sizes: ["M"],
    variants: [{ color: "Verde oliva", size: "M", stock: 2 }],
    imagesByColor: { "Verde oliva": ["https://example.com/dress.jpg"] },
    colorSwatches: { "Verde oliva": "#527A43" },
  }]);
  assert.equal(savedProduct.colorSwatches["Verde oliva"], "#527a43");
});

test("legacy catalog colors are inferred by name instead of being overwritten with a pale fallback", () => {
  const [savedProduct] = sanitizeProducts([{
    id: "legacy-dress",
    name: "Vestido clásico",
    price: 45,
    colors: ["Negro", "Rojo", "Azul marino"],
    sizes: ["M"],
    variants: [
      { color: "Negro", size: "M", stock: 2 },
      { color: "Rojo", size: "M", stock: 2 },
      { color: "Azul marino", size: "M", stock: 2 },
    ],
    imagesByColor: {
      Negro: ["https://example.com/black.jpg"],
      Rojo: ["https://example.com/red.jpg"],
      "Azul marino": ["https://example.com/navy.jpg"],
    },
    colorSwatches: {
      Negro: "#c8c4bc",
      Rojo: "#c8c4bc",
      "Azul marino": "#c8c4bc",
    },
  }]);

  assert.deepEqual(savedProduct.colorSwatches, {
    Negro: "#171717",
    Rojo: "#ad3835",
    "Azul marino": "#315b86",
  });
});

test("the server keeps every color, swatch and principal color when variants repeat colors per size", () => {
  const colors = ["Rojo", "Negro", "Azul", "Tinto", "Beige", "Verde"];
  const sizes = ["S", "M", "L", "XL", "2XL", "3XL"];
  const [saved] = sanitizeProducts([{
    id: "many-colors", name: "Prenda", price: 10, colors, sizes, catalogColor: "Verde",
    colorSwatches: { Verde: "#123456" },
    variants: colors.flatMap((color) => sizes.map((size) => ({ color, size, stock: 1 }))),
  }]);
  assert.deepEqual(saved.colors, colors);
  assert.deepEqual(saved.sizes, sizes);
  assert.equal(saved.catalogColor, "Verde");
  assert.equal(saved.colorSwatches.Verde, "#123456");
});

test("a color without photos never receives an unrelated stock photo when the product has real ones", () => {
  const variants = ["Rojo", "Mostaza"].map((color) => ({ color, size: "M", stock: 1 }));
  const base = { id: "missing-photo", name: "Prenda", price: 10, variants };
  const [saved] = sanitizeProducts([{ ...base, imagesByColor: { Rojo: ["https://ik.imagekit.io/demo/rojo.webp"] } }]);
  assert.deepEqual(Object.keys(saved.imagesByColor), ["Rojo"]);
  assert.equal(saved.variants.length, 2);
  const [withoutPhotos] = sanitizeProducts([base]);
  assert.deepEqual(Object.keys(withoutPhotos.imagesByColor), ["Rojo", "Mostaza"]);
});

test("a product keeps up to 20 colors with their photos", () => {
  const build = (count) => {
    const colors = Array.from({ length: count }, (_, index) => `Color ${index + 1}`);
    return {
      id: "color-limit", name: "Prenda", price: 10, catalogColor: colors.at(-1),
      variants: colors.flatMap((color) => ["S", "M", "L"].map((size) => ({ color, size, stock: 1 }))),
      imagesByColor: Object.fromEntries(colors.map((color, index) => [color, [`https://ik.imagekit.io/demo/${index}.webp`]])),
    };
  };
  for (const count of [15, 20]) {
    const [saved] = sanitizeProducts([build(count)]);
    assert.equal(saved.colors.length, count);
    assert.equal(Object.keys(saved.imagesByColor).length, count);
    assert.equal(saved.catalogColor, `Color ${count}`);
  }
  assert.equal(sanitizeProducts([build(21)])[0].colors.length, 20);
});
