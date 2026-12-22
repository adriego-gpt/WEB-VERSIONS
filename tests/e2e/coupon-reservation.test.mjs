import assert from "node:assert/strict";
import test, { after } from "node:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

const originalCwd = process.cwd();
const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), "adriego-coupon-reservation-test-"));
process.chdir(sandbox);
Object.assign(process.env, { NODE_ENV: "test", VERCEL_ENV: "test", KV_REST_API_URL: "", KV_REST_API_TOKEN: "", USER_SESSION_SECRET: "coupon-reservation-test-secret", USER_ALLOWED_ORIGIN: "http://localhost:5173", SECURITY_LOG_ENABLED: "false" });
const { updateStore } = await import("../../api/_lib/store.js");
const { reserveCart } = await import("../../api/_lib/checkoutReservations.js");
const { signPayload, createCsrfToken, CSRF_COOKIE_NAME } = await import("../../api/_lib/security.js");
const { default: couponPreview } = await import("../../api/coupon-preview.js");
after(async () => { process.chdir(originalCwd); await fs.rm(sandbox, { recursive: true, force: true }); });

const csrf = createCsrfToken();
const secret = process.env.USER_SESSION_SECRET;
const exp = Date.now() + 3600000;
const guestSub = `guest-${randomUUID()}`;
const guestCookie = (sub) => `adriego_guest_orders=${signPayload({ sub, purpose: "guest-orders", exp }, secret)}`;
const userCookie = (sub, sessionVersion = 1) => `adriego_user_session=${signPayload({ sub, sessionVersion, exp }, secret)}`;
const cart = [{ id: "p1", color: "Rojo", size: "M", price: 25, quantity: 1 }];

async function reserveLastUnit(owner) {
  await updateStore((draft) => {
    draft.checkoutReservations = [];
    draft.users = [{ id: "u1", email: "u1@prueba.test", sessionVersion: 1 }];
    draft.coupons = [{ id: "c1", code: "PRUEBA10", active: true, discountType: "percentage", discountValue: 10 }];
    draft.products = [{ id: "p1", name: "Prenda", price: 25, isPublic: true, sizes: ["M"], variants: [{ uid: "v1", color: "Rojo", size: "M", stock: 1 }] }];
    assert.equal(reserveCart(draft, owner, cart).ok, true);
    return draft;
  });
}

async function preview(cookie, quantity = 1) {
  const headers = new Map();
  const res = { statusCode: 200, setHeader(key, value) { headers.set(key.toLowerCase(), value); }, getHeader(key) { return headers.get(key.toLowerCase()); }, status(code) { this.statusCode = code; return this; }, json(payload) { this.payload = payload; return this; }, end() {} };
  await couponPreview({ method: "POST", query: {}, body: { couponCode: "PRUEBA10", cart: [{ ...cart[0], quantity }] }, headers: { origin: "http://localhost:5173", "content-type": "application/json", "x-requested-with": "XMLHttpRequest", "x-csrf-token": csrf, cookie: `${cookie}; ${CSRF_COOKIE_NAME}=${csrf}` }, socket: { remoteAddress: "127.0.0.1" } }, res);
  return res;
}

test("a guest can apply a coupon to units they already reserved", async () => {
  await reserveLastUnit(guestSub);
  const response = await preview(guestCookie(guestSub));
  assert.equal(response.statusCode, 200);
  assert.equal(response.payload.couponState.ok, true);
  assert.equal(response.payload.couponState.discountAmount, 2.5);
  assert.equal((await preview(guestCookie(guestSub), 2)).statusCode, 400);
});

test("a signed-in shopper can apply a coupon to units they already reserved", async () => {
  await reserveLastUnit("u1");
  assert.equal((await preview(userCookie("u1"))).statusCode, 200);
  assert.equal((await preview(userCookie("u1", 2))).statusCode, 400);
});

test("another shopper cannot use somebody else's reserved stock", async () => {
  await reserveLastUnit(guestSub);
  assert.equal((await preview(guestCookie(`guest-${randomUUID()}`))).statusCode, 400);
  assert.equal((await preview("")).statusCode, 400);
});
