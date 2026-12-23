import assert from "node:assert/strict";
import test, { after, beforeEach } from "node:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

const originalCwd = process.cwd();
const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), "adriego-hold-limits-"));
process.chdir(sandbox);
Object.assign(process.env, { NODE_ENV: "test", VERCEL_ENV: "test", KV_REST_API_URL: "", KV_REST_API_TOKEN: "", USER_SESSION_SECRET: "hold-limits-secret", USER_ALLOWED_ORIGIN: "http://localhost:5173", SECURITY_LOG_ENABLED: "false", TELEGRAM_BOT_TOKEN: "", TELEGRAM_CHAT_ID: "", RESEND_API_KEY: "", SMTP_HOST: "" });
const { readStore, updateStore } = await import("../../api/_lib/store.js");
const { HOLD_LIMITS } = await import("../../api/_lib/holdLimits.js");
const { signPayload, createCsrfToken, CSRF_COOKIE_NAME } = await import("../../api/_lib/security.js");
const { default: checkout } = await import("../../api/checkout-order.js");
after(async () => { process.chdir(originalCwd); await fs.rm(sandbox, { recursive: true, force: true }); });

const csrf = createCsrfToken();
const guest = () => `adriego_guest_orders=${signPayload({ sub: `guest-${randomUUID()}`, purpose: "guest-orders", exp: Date.now() + 3600000 }, process.env.USER_SESSION_SECRET)}`;
const line = (quantity = 1, id = "p1") => ({ id, name: "Prenda", color: "Rojo", size: "M", price: 25, quantity });
let phones = 0;
let ips = 0;
const newIp = () => `203.0.113.${++ips}`;

async function call(body, { action, cookie, ip }) {
  // Request-rate limits have their own tests; here only the held units matter.
  globalThis.__ATELIER_RATE_LIMIT_STORE__?.clear();
  const headers = new Map();
  const res = { statusCode: 200, setHeader(key, value) { headers.set(key.toLowerCase(), value); }, getHeader(key) { return headers.get(key.toLowerCase()); }, status(code) { this.statusCode = code; return this; }, json(payload) { this.payload = payload; return this; }, end() { return this; } };
  await checkout({ method: "POST", query: { action }, body, headers: { origin: "http://localhost:5173", "content-type": "application/json", "x-requested-with": "XMLHttpRequest", "x-csrf-token": csrf, cookie: `${cookie}; ${CSRF_COOKIE_NAME}=${csrf}` }, socket: { remoteAddress: ip } }, res);
  return res;
}
const reserve = (cart, who) => call({ cart }, { ...who, action: "reserve" });
const order = (cart, who, reservationId) => call({ cart, reservationId, guestCheckout: true, idempotencyKey: randomUUID(), paymentMethod: "card_link", delivery: { type: "pickup", fullName: "Prueba", phone: `09912${String(++phones).padStart(5, "0")}` } }, who);
async function buy(cart, who) {
  const held = await reserve(cart, who);
  return held.statusCode === 200 ? order(cart, who, held.payload.reservationId) : held;
}
const stock = async () => (await readStore()).products.reduce((sum, product) => sum + product.variants[0].stock, 0);

beforeEach(() => updateStore((draft) => {
  draft.checkoutReservations = [];
  draft.orders = [];
  draft.users = [];
  draft.products = Array.from({ length: 6 }, (_, index) => ({ id: `p${index + 1}`, name: "Prenda", price: 25, isPublic: true, sizes: ["M"], variants: [{ uid: `v${index + 1}`, color: "Rojo", size: "M", stock: 100 }] }));
  draft.contactSettings = { ...draft.contactSettings, whatsappNumber: "0991234567" };
  return draft;
}));

test("a shopper is stopped before paying once their unpaid orders reach the cap", async () => {
  const who = { cookie: guest(), ip: newIp() };
  for (let index = 0; index < HOLD_LIMITS.customer.holds; index += 1) assert.equal((await buy([line()], who)).statusCode, 200);
  const before = await stock();
  const blocked = await reserve([line()], { ...who, ip: newIp() });
  assert.equal(blocked.statusCode, 409);
  assert.equal(blocked.payload.code, "HOLD_LIMIT");
  assert.match(blocked.payload.message, /esperando confirmación de pago/);
  assert.equal((await order([line()], who)).payload.code, "HOLD_LIMIT", "skipping the reservation must not skip the cap");
  assert.equal(await stock(), before);
  assert.equal((await buy([line()], { cookie: guest(), ip: newIp() })).statusCode, 200, "other shoppers keep buying");
});

test("confirming, cancelling or expiring an order frees its place", async () => {
  for (const release of [
    (entry) => ({ ...entry, status: "Confirmado" }),
    (entry) => ({ ...entry, status: "Cancelado", stockReservation: { ...entry.stockReservation, state: "released" } }),
    (entry) => ({ ...entry, paymentExpiresAt: Date.now() - 1 }),
  ]) {
    const who = { cookie: guest(), ip: newIp() };
    for (let index = 0; index < HOLD_LIMITS.customer.holds; index += 1) await buy([line()], who);
    assert.equal((await reserve([line()], who)).statusCode, 409);
    await updateStore((draft) => { draft.orders[0] = release(draft.orders[0]); return draft; });
    assert.equal((await reserve([line()], who)).statusCode, 200);
  }
});

test("new guest identities on one connection cannot keep holding stock", async () => {
  const ip = newIp();
  const results = [];
  for (let index = 0; index < 10; index += 1) results.push((await reserve([line()], { cookie: guest(), ip })).statusCode);
  assert.equal(results.filter((status) => status === 200).length, HOLD_LIMITS.connection.holds);
  assert.equal(await stock(), 600 - HOLD_LIMITS.connection.holds);
  assert.equal((await reserve([line()], { cookie: guest(), ip: newIp() })).statusCode, 200);
});

test("simultaneous requests from one connection respect the unit cap", async () => {
  const ip = newIp();
  const cart = [line(10, "p1"), line(10, "p2")];
  const results = await Promise.all(Array.from({ length: 5 }, () => reserve(cart, { cookie: guest(), ip })));
  assert.equal(results.filter((result) => result.statusCode === 200).length, Math.floor(HOLD_LIMITS.connection.units / 20));
});

test("a cart over the unit cap is refused and an existing reservation survives", async () => {
  const who = { cookie: guest(), ip: newIp() };
  const held = await reserve([line()], who);
  const huge = await reserve([line(10, "p1"), line(10, "p2"), line(10, "p3"), line(1, "p4")], who);
  assert.equal(huge.payload.code, "HOLD_LIMIT");
  assert.equal((await readStore()).checkoutReservations[0].id, held.payload.reservationId);
  assert.equal((await reserve([line(10, "p1"), line(10, "p2"), line(10, "p3")], who)).statusCode, 200, "exactly the cap is allowed");
});

test("a shopper holding a valid reservation can always finish, even if the connection fills up", async () => {
  const ip = newIp();
  const who = { cookie: guest(), ip };
  const held = await reserve([line()], who);
  for (let index = 0; index < 8; index += 1) await reserve([line()], { cookie: guest(), ip });
  const paid = await order([line()], who, held.payload.reservationId);
  assert.equal(paid.statusCode, 200);
  assert.equal(paid.payload.order.holdSource, undefined, "the fingerprint is never sent to customers");
  assert.ok(paid.payload.orderHistory.every((entry) => entry.holdSource === undefined));
  const stored = JSON.stringify(await readStore());
  assert.match((await readStore()).orders[0].holdSource, /^[0-9a-f]{32}$/);
  assert.ok(!stored.includes(ip), "the raw IP is never stored");
});
