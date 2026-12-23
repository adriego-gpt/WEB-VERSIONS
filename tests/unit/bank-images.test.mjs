import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import { migrateLegacyCatalogImages } from "../../src/domain/admin/legacyImageMigration.js";
import { getProofImageSource, isUploadedProof } from "../../src/domain/orders/paymentProof.js";
import { dataUrlToBlob } from "../../src/services/blobImageService.js";

const LOGO = "data:image/png;base64,bG9nbw==";
const QR = "data:image/png;base64,cXI=";

test("los logos y QR se suben sin modificar un solo byte", async () => {
  const blob = dataUrlToBlob(QR);
  assert.equal(blob.type, "image/png");
  assert.equal(Buffer.from(await blob.arrayBuffer()).toString("base64"), QR.split(",")[1]);
});

test("si una imagen no se puede subir se conserva y las demás continúan", async () => {
  const { images, failures } = await migrateLegacyCatalogImages([LOGO, QR], {
    uploadOne: async (source) => { if (source === QR) throw new Error("sin conexión"); return "https://ik.imagekit.io/x/logo.png"; },
  });
  assert.deepEqual(images, ["https://ik.imagekit.io/x/logo.png", QR]);
  assert.equal(failures.length, 1);
});

test("guardar las cuentas sube las imágenes antes de enviarlas y pide el QR original", async () => {
  const app = await fs.readFile(new URL("../../src/App.jsx", import.meta.url), "utf8");
  const save = app.slice(app.indexOf("const saveContactConfiguration = async"), app.indexOf("const saveBrandSeoConfiguration = async"));
  const move = save.indexOf("await moveInlineImages(");
  assert.ok(move >= 0 && move < save.indexOf("contactSettingsRef.current = nextContactSettings;"));
  assert.match(save, /\{ original: true \}/);
  assert.match(app, /searchParams\.set\("tr", "orig-true"\);\s*await confirmImageOpens/);
});

test("si el QR no carga, el cliente ve los datos de la cuenta y puede reintentar", async () => {
  const cart = await fs.readFile(new URL("../../src/components/cart/CartSummaryModal.jsx", import.meta.url), "utf8");
  assert.match(cart, /El QR no cargó\. Puedes transferir con los datos de la cuenta\./);
  assert.match(cart, /className="checkout-bank-qr"[^>]*onError=/);
  const logo = await fs.readFile(new URL("../../src/components/cart/BankLogo.jsx", import.meta.url), "utf8");
  assert.match(logo, /onError=/);
  assert.equal((cart.match(/<BankLogo /g) || []).length, 2, "both logos fall back to the bank icon");
});

test("la tarjeta con comisión nunca queda elegida sin que el cliente la pida", async () => {
  const cart = await fs.readFile(new URL("../../src/components/cart/CartSummaryModal.jsx", import.meta.url), "utf8");
  assert.match(cart, /const \[paymentMethod, setPaymentMethod\] = useState\(""\);/);
  assert.match(cart, /transferReady \? \(paymentMethod \|\| PAYMENT_METHODS\.transfer\) : PAYMENT_METHODS\.cardLink;/);
});

test("la foto de un comprobante se pide a la misma web y un enlace externo se conserva", () => {
  const link = "https://www.adriego.shop/api/orders?action=proof&id=1&exp=2&sig=3";
  assert.equal(getProofImageSource(link), "/api/orders?action=proof&id=1&exp=2&sig=3");
  assert.equal(getProofImageSource("https://example.com/foto.png"), "https://example.com/foto.png");
  assert.equal(getProofImageSource("javascript:alert(1)"), "");
  assert.equal(getProofImageSource(""), "");
  assert.deepEqual([link, QR, "https://example.com/foto.png", ""].map(isUploadedProof), [true, true, false, false]);
});
