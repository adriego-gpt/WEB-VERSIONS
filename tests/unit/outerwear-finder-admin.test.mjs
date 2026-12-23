import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

test("admin exposes every editable outerwear finder field and saves it with store settings", async () => {
  const [app, admin] = await Promise.all([
    fs.readFile(new URL("../../src/App.jsx", import.meta.url), "utf8"),
    fs.readFile(new URL("../../src/components/admin/AdminPanelModal.jsx", import.meta.url), "utf8"),
  ]);

  assert.match(app, /outerwearFinder: normalizeOuterwearFinder\(rawSettings\.outerwearFinder\)/);
  assert.match(app, /handleOuterwearFinderImageUpload[\s\S]*fileToDataUrl\(file\)/);
  assert.match(app, /syncCatalogSnapshot\(\{[\s\S]*storeSettings: nextStoreSettings/);
  assert.match(admin, /Selector de abrigos/);
  for (const field of ["title", "description", "imageAlt", "primaryCta", "secondaryCta", "label", "query"]) {
    assert.match(admin, new RegExp(`outerwearFinder[\\s\\S]*${field}`));
  }
  assert.match(admin, /accept="image\/\*" onChange=\{handleOuterwearFinderImageUpload\}/);
  assert.match(admin, /type="url" maxLength=\{2048\}/);
  assert.match(admin, /Búsqueda aplicada/);
});

test("hero and finder uploads retain validated inline images through normalization", async () => {
  const app = await fs.readFile(new URL("../../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /function normalizeStoreImageSource[\s\S]*normalizeImageSource\(raw\)/);
  assert.match(app, /image: normalizeStoreImageSource\(slide\.image/);
  assert.match(app, /image: normalizeStoreImageSource\(source\.image/);
});

test("saving moves the finder photo out of the settings without blocking the other changes", async () => {
  const [app, admin, component] = await Promise.all([
    fs.readFile(new URL("../../src/App.jsx", import.meta.url), "utf8"),
    fs.readFile(new URL("../../src/components/admin/AdminPanelModal.jsx", import.meta.url), "utf8"),
    fs.readFile(new URL("../../src/components/catalog/OuterwearFinder.jsx", import.meta.url), "utf8"),
  ]);
  const save = app.slice(app.indexOf("const saveStoreConfiguration = async"), app.indexOf("const saveMaintenanceConfiguration = async"));
  const upload = save.indexOf("await uploadPreparedCatalogImage(dataUrlToBlob(finderImage))");

  assert.ok(upload > save.indexOf("isLegacyInlineCatalogImage(finderImage)"));
  assert.ok(upload < save.indexOf("await syncCatalogSnapshot("), "the photo is uploaded before the settings are sent");
  assert.match(save, /catch \{[^}]*finderImagePending = true;/, "a failed upload keeps the photo and lets the settings go on");
  assert.match(admin, /!hasStoreDraftChanges && !outerwearFinderImageIsInline/, "an old photo can be moved without other edits");
  assert.match(component, /getResponsiveImageSources\(image, \[480, 640, 960\]\)/);
  assert.match(component, /onError=\{\(event\) => applyImageFallback/);
});
