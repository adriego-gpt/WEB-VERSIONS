import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { getNotificationPlacement } from "../../src/domain/notifications/placement.js";
import { getNotificationPresentation } from "../../src/domain/notifications/presentation.js";

test("routine notices omit redundant headings without hiding their message", () => {
  for (const title of ["Listo", "Te acompañamos", "Información"]) {
    assert.equal(getNotificationPresentation({ title, message: "Cantidad actualizada." }).title, "");
    assert.equal(getNotificationPresentation({ title }).title, title);
  }
});

test("specific cart and error headings are preserved", () => {
  for (const title of ["Añadido al carrito", "Carrito actualizado", "No se pudo guardar"]) {
    assert.equal(getNotificationPresentation({ title, message: "Prenda" }).title, title);
  }
});

test("cart action only appears outside the cart and only when explicitly requested", () => {
  assert.equal(getNotificationPresentation({ action: "cart" }).hasAction, true);
  assert.equal(getNotificationPresentation({ action: "cart" }, { cartOpen: true }).hasAction, false);
  assert.equal(getNotificationPresentation({ message: "Cantidad actualizada." }).hasAction, false);
  assert.equal(getNotificationPresentation(null).hasAction, false);
});

test("warnings and errors provide at least seven seconds to read", () => {
  for (const tone of ["warning", "error"]) {
    assert.equal(getNotificationPresentation({ tone }).duration, 7000);
    assert.equal(getNotificationPresentation({ tone }, { durationMs: 9000 }).duration, 9000);
  }
  assert.equal(getNotificationPresentation({ tone: "success" }).duration, 3600);
  assert.equal(getNotificationPresentation({ tone: "info" }).duration, 3600);
});

test("notification interaction pauses only its own timer and cleans it up", async () => {
  const component = await fs.readFile(new URL("../../src/components/common/StoreNotification.jsx", import.meta.url), "utf8");
  assert.match(component, /hoveredNotification === notification \|\| focusedNotification === notification/);
  assert.match(component, /window\.clearTimeout\(timer\)/);
  assert.match(component, /aria-live=/);
  assert.match(component, /className=\{`toast-stack/);
  assert.doesNotMatch(component, /framer-motion/);
  assert.match(component, /onDismiss\(\); onOpenCart\(\)/);
});

test("notices use the free space of each screen", () => {
  const rect = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left });
  const header = rect(0, 0, 1430, 89);
  const content = rect(75, 14, 1355, 75);
  // Store page: under the header, aligned with the cart icon.
  assert.deepEqual(getNotificationPlacement({ width: 1430, height: 900, header, content }), { top: 101, right: 75, width: 400, align: "end" });
  // Photos: lower part, above their page dots.
  assert.deepEqual(getNotificationPlacement({ width: 1430, height: 900, header, content, photo: rect(160, 70, 720, 830), photoOffset: 56 }), { bottom: 126, left: 176, width: 400, align: "start" });
  const phone = { width: 375, height: 812, header: rect(0, 0, 375, 77) };
  // Phone: at the foot, in line with the bottom bar and above it. Never over the photo in the middle.
  assert.deepEqual(getNotificationPlacement({ ...phone, nav: rect(8, 738, 367, 800), photo: rect(9, 95, 366, 388) }), { bottom: 82, left: 8, width: 359, align: "foot" });
  assert.deepEqual(getNotificationPlacement({ ...phone, photo: rect(0, 64, 375, 649), photoOffset: 56 }), { bottom: "max(16px, env(safe-area-inset-bottom))", left: 12, width: 351, align: "foot" });
  // Product page in two columns: under the button that was pressed, over the delivery lines.
  const product = { width: 1161, height: 665, header, content, photo: rect(20, 33, 581, 632), photoOffset: 56, column: rect(581, 33, 1141, 632), note: rect(609, 528, 1103, 574) };
  assert.deepEqual(getNotificationPlacement({ ...product, buy: rect(609, 452, 1103, 510) }), { top: 520, left: 605, width: 502, minHeight: 54, align: "inline" });
  // Button out of sight, or no room below it: back to the photo.
  assert.equal(getNotificationPlacement({ ...product, buy: rect(609, -40, 1103, 18) }).align, "start");
  assert.equal(getNotificationPlacement({ ...product, buy: rect(609, 540, 1103, 598) }).align, "start");
  // Phone with the button on screen: also right under it. Without room or out of sight, at the foot.
  assert.deepEqual(getNotificationPlacement({ ...phone, buy: rect(0, 500, 375, 579), note: rect(16, 597, 359, 684) }), { top: 589, left: 12, width: 351, minHeight: 95, align: "inline" });
  assert.deepEqual(getNotificationPlacement({ ...phone, buy: rect(0, 733, 375, 812) }), { bottom: 87, left: 12, width: 351, align: "foot" });
  assert.equal(getNotificationPlacement({ ...phone, buy: rect(0, 1041, 375, 1120) }).align, "foot");
  // Bars: before the button and after the title when it fits.
  const cart = { bar: rect(0, 0, 1024, 768), barEnd: rect(929, 18, 973, 62), barTitle: rect(36, 23, 272, 58) };
  assert.deepEqual(getNotificationPlacement({ width: 1024, height: 768, ...cart }), { top: 14, right: 105, width: 400, align: "end" });
  const phoneCart = { bar: rect(0, 0, 320, 640), barEnd: rect(262, 14, 306, 58), barTitle: rect(14, 21, 221, 51) };
  assert.deepEqual(getNotificationPlacement({ width: 320, height: 640, ...phoneCart }), { top: 10, right: 68, width: 240, align: "stretch" });
});

test("notices keep accessible controls and the brand colors", async () => {
  const css = (await fs.readFile(new URL("../../src/App.css", import.meta.url), "utf8")).replace(/\r\n/g, "\n");
  const region = css.match(/\.notification-region \{([^}]+)\}/)[1];
  assert.match(region, /position: fixed/);
  assert.match(region, /pointer-events: none/);
  assert.match(css, /\.toast-close,\s*\.toast-action\s*\{[^}]*min-height: 44px/);
  assert.match(css, /\.toast-stack \{[^}]*background: #fff;\n\s*color: var\(--text-strong\)/);
  assert.doesNotMatch(css, /order-toast-pulse|#fffdf9;\n\s*color: #242622/);
});

test("product detail uses the same top notice without a second inline confirmation", async () => {
  const [modal, app, css] = await Promise.all([
    fs.readFile(new URL("../../src/components/products/ProductModal.jsx", import.meta.url), "utf8"),
    fs.readFile(new URL("../../src/App.jsx", import.meta.url), "utf8"),
    fs.readFile(new URL("../../src/App.css", import.meta.url), "utf8"),
  ]);
  assert.doesNotMatch(modal, /cartFeedback|inlineFeedback|product-modal-cart-feedback/);
  assert.doesNotMatch(app, /inlineFeedback/);
  assert.doesNotMatch(css, /product-modal-cart-feedback/);
  assert.match(modal, /onAddToCart\(product, \{ sourceElement: event\.currentTarget, image: activeImage \}, \{ \.\.\.resolvedSelection, quantity: requestedQuantity \}\)/);
  assert.match(app, /onOpenCart=\{openCartPage\}/);
  assert.doesNotMatch(app, /if \(selectedProduct\) closeProductModal\(\);\s*openCartPage\(\)/);
  assert.match(modal, /Guardar cambios/);
  assert.match(modal, /notificationActions = imagePreviewOpen \? \[\] : document\.querySelectorAll\("\.notification-region button"\)/);
});
