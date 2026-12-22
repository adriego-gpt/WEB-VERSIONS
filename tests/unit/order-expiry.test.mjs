import assert from "node:assert/strict";
import test from "node:test";
import { expirePendingOrders, syncOrderDeadline } from "../../api/_lib/orderExpiry.js";

const NOW = Date.parse("2026-03-10T12:00:00.000Z");

function buildStore(order) {
  return {
    meta: { realtime: {} },
    products: [{
      id: "p1",
      sizes: ["M"],
      stockBySize: { M: 1 },
      variants: [{ color: "Negro", size: "M", stock: 1 }],
    }],
    orders: [{
      id: "o1",
      status: "Pendiente",
      paymentExpiresAt: NOW - 1,
      stockReservation: { state: "reserved", version: 1 },
      items: [{ id: "p1", color: "Negro", size: "M", quantity: 2 }],
      ...order,
    }],
  };
}

test("un pedido pendiente vencido se cancela y devuelve el stock una sola vez", () => {
  const store = buildStore();
  assert.equal(expirePendingOrders(store, NOW), true);
  assert.equal(expirePendingOrders(store, NOW), false);
  assert.equal(store.orders[0].status, "Cancelado");
  assert.equal(store.orders[0].stockReservation.state, "released");
  assert.equal(store.products[0].variants[0].stock, 3);
  assert.equal(store.products[0].stockBySize.M, 3);
});

test("no toca pedidos vigentes, confirmados ni anteriores a la regla", () => {
  for (const order of [
    { paymentExpiresAt: NOW + 1 },
    { status: "Confirmado" },
    { paymentExpiresAt: undefined },
    { stockReservation: { state: "released" } },
  ]) {
    const store = buildStore(order);
    assert.equal(expirePendingOrders(store, NOW), false);
    assert.equal(store.products[0].variants[0].stock, 1);
  }
});

test("guarda el proximo vencimiento pendiente", () => {
  const store = buildStore({ paymentExpiresAt: NOW + 500 });
  syncOrderDeadline(store);
  assert.equal(store.meta.realtime.orderExpiresAt, NOW + 500);
  store.orders[0].status = "Confirmado";
  syncOrderDeadline(store);
  assert.equal(store.meta.realtime.orderExpiresAt, 0);
});
