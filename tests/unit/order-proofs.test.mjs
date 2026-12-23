import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeProofImage, detachOrderProofs, getProofId, isProofLink, readProofRequest, withProofLinks,
} from "../../api/_lib/orderProofs.js";
import { getOrderErasureChanges } from "../../api/_lib/orderErasure.js";
import { sanitizeOrderPatch } from "../../api/_lib/storeSanitizers.js";

process.env.USER_SESSION_SECRET ||= "order-proofs-test-secret";
const PHOTO = "data:image/png;base64,dGVzdA==";
const OTHER = "data:image/webp;base64,b3Rybw==";
const req = { headers: { host: "www.adriego.shop" } };
const query = (link) => Object.fromEntries(new URL(link).searchParams);

test("los pedidos guardan una referencia y la foto se guarda aparte una sola vez", () => {
  const source = [{ id: "a", paymentProof: PHOTO, status: "Pendiente" }, { id: "b", paymentProof: "" }, { id: "c", paymentProof: "https://example.test/x.png" }];
  const first = detachOrderProofs(source, []);
  assert.equal(first.save.length, 1);
  assert.equal(first.save[0].image, PHOTO);
  assert.equal(getProofId(first.orders[0].paymentProof), first.save[0].id);
  assert.equal(first.orders[0].status, "Pendiente");
  assert.deepEqual(first.orders.slice(1), source.slice(1), "los pedidos sin foto propia no cambian");
  assert.equal(source[0].paymentProof, PHOTO, "no modifica el pedido recibido");

  const again = detachOrderProofs(first.orders, first.orders);
  assert.deepEqual([again.save, again.erase], [[], []]);
});

test("borrar el pedido, quitar la foto o cambiarla borra la anterior", () => {
  const { orders } = detachOrderProofs([{ id: "a", paymentProof: PHOTO }, { id: "b", paymentProof: PHOTO }], []);
  const [idA, idB] = orders.map((order) => getProofId(order.paymentProof));
  assert.notEqual(idA, idB, "la misma foto en dos pedidos se guarda por separado");
  assert.deepEqual(detachOrderProofs([orders[1]], orders).erase, [idA]);
  assert.deepEqual(detachOrderProofs([{ ...orders[0], paymentProof: "" }, orders[1]], orders).erase, [idA]);
  const changed = detachOrderProofs([{ ...orders[0], paymentProof: OTHER }, orders[1]], orders);
  assert.deepEqual([changed.erase, changed.save[0].image], [[idA], OTHER]);
});

test("sacar la foto de un pedido antiguo no se confunde con quitar el comprobante", () => {
  const before = { orders: [{ id: "a", paymentProof: PHOTO }] };
  const after = { orders: detachOrderProofs(before.orders, []).orders };
  assert.equal(getOrderErasureChanges(before, after).clearedProofOrderIds.size, 0);
  assert.deepEqual([...getOrderErasureChanges(after, { orders: [{ id: "a", paymentProof: OTHER }] }).clearedProofOrderIds], ["a"]);
});

test("el enlace es privado, estable durante el día y vence", () => {
  const { orders, save } = detachOrderProofs([{ id: "a", paymentProof: PHOTO }], []);
  const now = Date.UTC(2026, 11, 23, 10);
  const link = withProofLinks(orders, req, now)[0].paymentProof;
  assert.match(link, /^https:\/\/www\.adriego\.shop\/api\/orders\?action=proof&/);
  assert.equal(withProofLinks(orders, req, now + 10 * 60 * 60 * 1000)[0].paymentProof, link);
  assert.equal(readProofRequest(query(link), now), save[0].id);
  assert.equal(readProofRequest(query(link), now + 48 * 60 * 60 * 1000), "", "vence");

  const forged = { ...query(link), id: "f".repeat(64) };
  assert.equal(readProofRequest(forged, now), "", "no sirve para otra foto");
  assert.equal(readProofRequest({ ...query(link), exp: String(Number(query(link).exp) + 1000) }, now), "", "no se puede alargar");
  assert.equal(readProofRequest({ ...query(link), sig: "é".repeat(64) }, now), "");
  assert.equal(readProofRequest({}, now), "");
});

test("un enlace nunca reemplaza la foto guardada", () => {
  const { orders } = detachOrderProofs([{ id: "a", paymentProof: PHOTO }], []);
  const link = withProofLinks(orders, req)[0].paymentProof;
  assert.equal(isProofLink(link), true);
  assert.deepEqual(sanitizeOrderPatch({ paymentProof: link, internalNote: "Hola" }), { internalNote: "Hola" });
  assert.deepEqual(sanitizeOrderPatch({ paymentProof: orders[0].paymentProof }), {});
  assert.equal(sanitizeOrderPatch({ paymentProof: "" }).paymentProof, "");
  assert.equal(sanitizeOrderPatch({ paymentProof: PHOTO }).paymentProof, PHOTO);
});

test("solo se entregan imágenes", () => {
  assert.deepEqual(decodeProofImage(PHOTO), { contentType: "image/png", bytes: Buffer.from("test") });
  assert.equal(decodeProofImage("data:text/html;base64,dGVzdA=="), null);
  assert.equal(decodeProofImage(""), null);
});
