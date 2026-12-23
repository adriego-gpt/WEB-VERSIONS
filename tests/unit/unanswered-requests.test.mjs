import assert from "node:assert/strict";
import test from "node:test";
import { isUnansweredRequest, unverifiedAvailability, CHECKING_AVAILABILITY } from "../../src/domain/orders/cartAvailability.js";
import { describeCartProblem } from "../../src/domain/orders/cartProblem.js";
import { bootstrapCatalog } from "../../src/domain/sync/bootstrapCatalog.js";
import { askUntilAnswered, retryBriefly } from "../../src/domain/sync/askUntilAnswered.js";
import { requestJson } from "../../src/services/httpClient.js";
import { calculateFreeShippingProgress } from "../../src/domain/orders/shippingSettings.js";

const json = (payload, init = {}) => new Response(JSON.stringify(payload), { status: 200, ...init, headers: { "content-type": "application/json", ...init.headers } });
async function withFetch(fetcher, run) {
  const original = globalThis.fetch;
  globalThis.fetch = fetcher;
  try { return await run(); } finally { globalThis.fetch = original; }
}
function memoryStorage() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key) };
}

test("no answer and an answer of 'no' are told apart", () => {
  for (const lost of [undefined, { ok: false, status: 0 }, { ok: false, status: 429 }, { ok: false, status: 500 }, { ok: false, status: 403, reason: "invalid-response" }]) assert.equal(isUnansweredRequest(lost), true);
  for (const answered of [{ ok: true }, { ok: false, status: 409, code: "RESERVATION_EXPIRED" }, { ok: false, status: 429, code: "HOLD_LIMIT" }, { ok: false, status: 503, message: "La tienda está en mantenimiento." }, { ok: false, status: 401, message: "Tu sesión expiró." }]) assert.equal(isUnansweredRequest(answered), false);
});

test("shoppers read what happened in Spanish, never a technical code", async () => {
  const cases = [
    [() => { throw new TypeError("fetch failed"); }, "network-error"],
    [() => new Response("<html>Security Checkpoint</html>", { status: 403, headers: { "content-type": "text/html" } }), "invalid-response"],
    [() => json({ ok: false, message: "Too many requests" }, { status: 429, headers: { "retry-after": "12" } }), "too-many-requests"],
  ];
  for (const [answer, reason] of cases) {
    const result = await withFetch(async () => answer(), () => requestJson("/api/x"));
    assert.equal(result.ok, false);
    assert.equal(result.reason, reason);
    assert.match(result.message, /[a-záéíóú]+ .*\.$/i);
    assert.doesNotMatch(result.message, /error|request|response|too many/i);
    if (reason === "too-many-requests") assert.equal(result.retryAfterMs, 12000);
  }
  const own = await withFetch(async () => json({ ok: false, message: "Ya usaste este cupón." }, { status: 429 }), () => requestJson("/api/x"));
  assert.equal(own.message, "Ya usaste este cupón.", "the store's own explanations are kept");
});

test("public reads carry the same-site cookie that the hosting security check needs", async () => {
  const { getCatalogState, getRealtimeSyncStatus } = await import("../../src/services/serverStateService.js?test=cookies");
  const seen = [];
  await withFetch(async (url, options) => { seen.push([url, options.credentials]); return json({ ok: true, data: { products: [] }, versions: {} }); }, async () => {
    await getCatalogState({ force: true });
    await getRealtimeSyncStatus({ force: true });
  });
  assert.equal(seen.length, 2);
  for (const [url, credentials] of seen) assert.equal(credentials, "same-origin", url);
});

test("the first load recovers by itself: a brief failure stays silent, a long one explains and keeps trying", async () => {
  const run = async (failures) => {
    const ready = [], errors = [], waits = [], applied = [];
    let calls = 0;
    await bootstrapCatalog({
      getCatalogState: async () => (++calls <= failures ? { ok: false, status: 429 } : { ok: true, data: { products: [{ id: "p1" }] } }),
      applyCatalogState: (data) => applied.push(data), setCatalogReady: (value) => ready.push(value), setCatalogError: (value) => errors.push(value),
      wait: async (delay) => { waits.push(delay); }, retryDelays: [1, 4, 8],
    });
    return { ready, errors, waits, applied };
  };
  const brief = await run(1);
  assert.deepEqual(brief.errors, [""]);
  assert.deepEqual(brief.waits, [1]);
  assert.equal(brief.applied.length, 1);
  const long = await run(5);
  assert.deepEqual(long.waits, [1, 4, 8, 8, 8]);
  assert.match(long.errors[0], /No pudimos cargar/);
  assert.equal(long.errors.at(-1), "", "the notice leaves as soon as the garments arrive");
  assert.equal(long.applied.length, 1);
});

test("leaving the page stops the retries", async () => {
  let cancelled = false, calls = 0;
  await bootstrapCatalog({ getCatalogState: async () => { calls += 1; return { ok: false }; }, applyCatalogState() {}, setCatalogReady() {}, setCatalogError() {},
    isCancelled: () => cancelled, wait: async () => { cancelled = true; }, retryDelays: [1] });
  assert.equal(calls, 1);
});

test("the cart says one short thing, calm when it only lost the connection", () => {
  const line = { key: "k1", name: "Clásica Fibra YD", color: "Negro", size: "S", available: 0 };
  assert.equal(describeCartProblem({ availability: { ok: true } }), null);
  assert.equal(describeCartProblem({ availability: CHECKING_AVAILABILITY }), null);
  assert.deepEqual(describeCartProblem({ availability: { ok: false }, unavailable: [line] }), { tone: "blocked", text: "Clásica Fibra YD (Negro / S) se agotó.", removeKey: "k1" });
  assert.match(describeCartProblem({ unavailable: [{ ...line, available: 1 }] }).text, /^Solo queda 1 de .*Baja la cantidad/);
  assert.match(describeCartProblem({ unavailable: [line, { ...line, key: "k2" }] }).text, /^2 prendas se agotaron/);
  for (const code of ["UNVERIFIED", "OFFLINE", "RESERVE_UNANSWERED"]) {
    const problem = describeCartProblem({ availability: unverifiedAvailability({ code }) });
    assert.equal(problem.tone, "calm");
    assert.equal(problem.retry, true);
    assert.doesNotMatch(problem.text, /agot|no realices el pago/i);
  }
  assert.equal(describeCartProblem({ availability: { ok: false, code: "RESERVATION_EXPIRED", message: "x" } }).tone, "blocked");
});

test("taking a garment out lowers the amount shown for free shipping", () => {
  const shippingSettings = { freeShippingThreshold: 100 };
  const two = calculateFreeShippingProgress({ subtotal: 67.98, shippingSettings });
  const one = calculateFreeShippingProgress({ subtotal: 33.99, shippingSettings });
  assert.equal(two.threshold, 100);
  assert.ok(one.progressPercent < two.progressPercent);
});

test("closing the browser keeps the shopper's own hold until its deadline, and no longer", async () => {
  const saved = ["localStorage", "sessionStorage"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const local = memoryStorage();
  const openBrowser = (tag) => {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: local });
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: memoryStorage() });
    return import(`../../src/services/serverStateService.js?test=${tag}`);
  };
  const now = Date.now;
  try {
    const first = await openBrowser("hold-1");
    await withFetch(async (url) => json(url === "/api/csrf-token" ? { ok: true, token: "t" } : { ok: true, reservationId: "hold-9", serverNow: 5000, expiresAt: 305000 }),
      () => first.checkServerCheckoutReservation([{ id: "p1" }], { reserve: true }));
    assert.equal((await openBrowser("hold-2")).getCheckoutReservationId(), "hold-9");
    const third = await openBrowser("hold-3");
    Date.now = () => now() + 301000;
    assert.equal(third.getCheckoutReservationId(), "");
    Date.now = now;
    const fourth = await openBrowser("hold-4");
    fourth.clearCheckoutReservation();
    assert.equal((await openBrowser("hold-5")).getCheckoutReservationId(), "");
  } finally {
    Date.now = now;
    for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
  }
});

test("an order whose answer was lost is asked again with the same key, so it is never duplicated", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { createServerCheckoutOrder } = await import("../../src/services/serverStateService.js?test=order-retry");
  const keys = [];
  const send = (answers) => withFetch(async (url, options) => {
    if (url === "/api/csrf-token") return json({ ok: true, token: "t" });
    keys.push(JSON.parse(options.body).idempotencyKey);
    return answers.shift()();
  }, async () => {
    let done = false;
    const pending = createServerCheckoutOrder({ cart: [] }).finally(() => { done = true; });
    while (!done) { await new Promise((resolve) => setImmediate(resolve)); t.mock.timers.tick(4000); }
    return pending;
  });
  const lost = () => { throw new TypeError("fetch failed"); };
  assert.equal((await send([lost, () => json({ ok: true, order: { id: "o1" } })])).order.id, "o1");
  assert.equal(keys.length, 2);
  assert.equal(new Set(keys).size, 1);
  keys.length = 0;
  assert.equal((await send([() => json({ ok: false, code: "RESERVATION_EXPIRED", message: "La reserva terminó." }, { status: 409 })])).code, "RESERVATION_EXPIRED");
  assert.equal(keys.length, 1, "a real answer is not asked again");
  const limited = () => json({ ok: false, message: "Has realizado varios pedidos recientemente." }, { status: 429 });
  assert.equal((await send([limited])).status, 429, "a limit before sending anything is a real answer");
  assert.equal((await send([lost, limited])).reason, "network-error", "a limit after a lost answer does not deny the order");
});

test("a dropped connection is asked again and never taken for a 'no'", async () => {
  const answers = [{ ok: false, status: 0 }, { ok: false, status: 429, retryAfterMs: 5000 }, new Error("lost"), { ok: true, authenticated: true }, { ok: true, never: true }];
  const waits = [], unanswered = [];
  const answer = await new Promise((resolve) => {
    askUntilAnswered(async () => { const next = answers.shift(); if (next instanceof Error) throw next; return next; }, {
      onAnswer: resolve, onUnanswered: (result, attempt) => unanswered.push(attempt), delays: [10, 20],
      retryPause: { pause: async (delay) => { waits.push(delay); }, stop() {} },
    });
  });
  assert.deepEqual(answer, { ok: true, authenticated: true });
  assert.deepEqual(unanswered, [0, 1, 2]);
  assert.deepEqual(waits, [10, 5000, 20], "the server's own waiting time is respected");
  assert.equal(answers.length, 1, "it stops once there is an answer");
});

test("a pressed button gets past a brief cut, and does not insist when there is no use", async () => {
  const run = async (answers) => {
    const waits = []; let calls = 0;
    const result = await retryBriefly(async () => answers[Math.min(calls++, answers.length - 1)], { pause: async (delay) => { waits.push(delay); } });
    return { result, calls, waits };
  };
  const lost = { ok: false, unverified: true };
  assert.deepEqual(await run([lost, { ok: true }]), { result: { ok: true }, calls: 2, waits: [1200] });
  assert.equal((await run([lost])).calls, 3);
  assert.equal((await run([{ ok: false, code: "OUT_OF_STOCK" }])).calls, 1, "a real 'no' is final");
  assert.equal((await run([{ ...lost, retryAfterMs: 60000 }])).calls, 1, "the server asked for a longer wait");
});

test("leaving the screen stops asking and ignores a late answer", async () => {
  let release, calls = 0, answered = 0, stops = 0;
  const stop = askUntilAnswered(() => { calls += 1; return new Promise((resolve) => { release = resolve; }); }, {
    onAnswer: () => { answered += 1; }, retryPause: { pause: async () => {}, stop() { stops += 1; } },
  });
  stop();
  release({ ok: false, status: 0 });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual([calls, answered, stops], [1, 0, 1]);
});

test("a failed load keeps favorites, session, orders and direct links", async () => {
  const { readFile } = await import("node:fs/promises");
  const app = await readFile(new URL("../../src/App.jsx", import.meta.url), "utf8");
  const orders = await readFile(new URL("../../src/components/orders/OrdersModal.jsx", import.meta.url), "utf8");
  assert.match(app, /if \(isAdmin \|\| !catalogLoaded\) return;\s*setFavorites/);
  assert.match(app, /routeNotFound = catalogReady[\s\S]{0,140}catalogLoaded && !routedProduct/);
  assert.match(app, /if \(!unanswered\) setGuestOrderId/);
  assert.match(orders, /!safeOrders\.length && loadState !== "ready"/);
});
