import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), "adriego-mobile-auth-"));
process.chdir(sandbox);
process.env.NODE_ENV = "test";
process.env.SECURITY_LOG_ENABLED = "false";
process.env.ADMIN_ALLOWED_ORIGIN = "http://localhost:5173";
process.env.USER_ALLOWED_ORIGIN = "http://localhost:5173";
process.env.ADMIN_SESSION_SECRET = "test-admin-secret";
process.env.ADMIN_SESSION_HOURS = "6";
process.env.ADMIN_MOBILE_SESSION_HOURS = "720";
process.env.ADMIN_USERNAME = "admin";
process.env.ADMIN_EMAIL = "admin@example.test";
process.env.ADMIN_PASSWORD_ALGORITHM = "scrypt";
process.env.ADMIN_PASSWORD_SALT = crypto.randomBytes(16).toString("base64url");
process.env.ADMIN_PASSWORD_HASH = crypto.scryptSync("TestPassword123", process.env.ADMIN_PASSWORD_SALT, 64).toString("hex");

const load = (name) => import(pathToFileURL(path.join(root, name)).href);
const [{ default: adminSession }, { default: catalog }, { default: orders }, { default: realtime }, { readStore, updateStore }, { default: csrfEndpoint }] = await Promise.all([
  load("api/admin-session.js"),
  load("api/catalog-state.js"),
  load("api/orders.js"),
  load("api/realtime-sync.js"),
  load("api/_lib/store.js"),
  load("api/csrf-token.js"),
]);

async function call(handler, { method = "GET", action, body, headers = {} } = {}) {
  const result = { statusCode: 200, headers: {}, data: null };
  const response = {
    setHeader(name, value) { result.headers[String(name).toLowerCase()] = value; },
    getHeader(name) { return result.headers[String(name).toLowerCase()]; },
    status(code) { result.statusCode = code; return this; },
    json(data) { result.data = data; return this; },
    end() { return this; },
  };
  await handler({
    method,
    query: action ? { action } : {},
    headers: { origin: "http://localhost:5173", ...(body ? { "content-type": "application/json" } : {}), ...headers },
    body: body ? JSON.stringify(body) : "",
    socket: { remoteAddress: "127.0.0.1" },
  }, response);
  return result;
}

function cookieValue(setCookie, name) {
  const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
  const item = cookies.find((line) => String(line || "").startsWith(`${name}=`));
  return item ? String(item).split(";")[0].slice(name.length + 1) : "";
}

test("mobile Bearer sessions remain isolated from browser cookies", async () => {
  await updateStore((draft) => {
    draft.products = [{ id: "hidden", name: "Hidden coat", isPublic: false, price: 20, colors: ["Black"], sizes: ["M"], variants: [{ uid: "v1", color: "Black", size: "M", stock: 2 }] }];
    draft.orders = [{ id: "order-mobile", status: "Pendiente", items: [] }];
    return draft;
  });

  const credentials = { identifier: "admin", password: "TestPassword123" };
  const mobileHeader = { "x-client-type": "adriego-admin-android" };
  const noCsrfBrowser = await call(adminSession, { method: "POST", action: "login", body: credentials });
  assert.equal(noCsrfBrowser.statusCode, 403);

  const wrongPassword = await call(adminSession, { method: "POST", action: "login", body: { ...credentials, password: "incorrect" }, headers: mobileHeader });
  assert.equal(wrongPassword.statusCode, 401);

  const login = await call(adminSession, { method: "POST", action: "login", body: credentials, headers: mobileHeader });
  assert.equal(login.statusCode, 200);
  assert.match(login.data.mobileToken, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(login.data.tokenType, "Bearer");
  assert.equal(
    login.data.session.expiresAt - login.data.session.issuedAt,
    720 * 60 * 60 * 1000,
    "La sesión móvil debe conservarse 30 días sin extender la sesión web"
  );
  assert.equal(cookieValue(login.headers["set-cookie"], "adriego_admin_session"), "");
  const firstToken = login.data.mobileToken;
  const storedSessions = (await readStore()).meta.adminMobileSessions;
  assert.equal(storedSessions.length, 1);
  assert.notEqual(storedSessions[0].hash, firstToken);
  assert.equal(storedSessions[0].hash, crypto.createHash("sha256").update(firstToken).digest("hex"));
  const bearer = { authorization: `Bearer ${firstToken}` };

  assert.equal((await call(adminSession, { action: "status", headers: bearer })).data.isAdmin, true);
  const privateCatalog = await call(catalog, { action: "get", headers: bearer });
  assert.equal(privateCatalog.data.data.products.length, 1);
  assert.ok(Array.isArray(privateCatalog.data.data.coupons));
  assert.equal((await call(catalog, { action: "get" })).data.data.products.length, 0);
  assert.equal((await call(orders, { action: "list", headers: bearer })).data.orderHistory.length, 1);
  assert.equal((await call(realtime, { action: "status", headers: bearer })).data.isAdmin, true);

  const updatedOrder = await call(orders, {
    method: "POST", action: "update", headers: bearer,
    body: { orderId: "order-mobile", status: "Confirmado" },
  });
  assert.equal(updatedOrder.statusCode, 200);
  assert.equal(updatedOrder.data.orderHistory[0].status, "Confirmado");

  const snapshot = (await call(catalog, { action: "get", headers: bearer })).data.data;
  const savedProduct = { ...snapshot.products[0], name: "Mobile coat" };
  const savedCatalog = await call(catalog, {
    method: "POST", action: "sync", headers: bearer,
    body: {
      writeProtocol: 2,
      baseCatalogVersion: snapshot.catalogVersion,
      data: { ...snapshot, products: [savedProduct] },
    },
  });
  assert.equal(savedCatalog.statusCode, 200);
  assert.equal(savedCatalog.data.data.products[0].name, "Mobile coat");

  const maintenance = await call(catalog, {
    method: "POST", action: "sync-maintenance", headers: bearer,
    body: { maintenanceSettings: { enabled: true } },
  });
  assert.equal(maintenance.statusCode, 200);
  assert.equal((await readStore()).storeSettings.maintenanceSettings.enabled, true);

  const staleSync = await call(catalog, {
    method: "POST", action: "sync", headers: bearer,
    body: { writeProtocol: 2, baseCatalogVersion: 0, data: {} },
  });
  assert.equal(staleSync.statusCode, 409);
  assert.equal(staleSync.data.code, "CATALOG_VERSION_CONFLICT");

  const badBearer = { authorization: "Bearer invalid", cookie: "adriego_admin_session=fake" };
  assert.equal((await call(adminSession, { action: "status", headers: badBearer })).data.isAdmin, false);
  assert.equal((await call(catalog, { method: "POST", action: "sync-maintenance", headers: badBearer, body: { maintenanceSettings: { enabled: false } } })).statusCode, 403);
  assert.equal((await call(orders, { action: "list", headers: badBearer })).statusCode, 401);

  const csrf = await call(csrfEndpoint);
  const csrfToken = csrf.data.token;
  const cookieHeader = `adriego_csrf_token=${csrfToken}`;
  const webLogin = await call(adminSession, {
    method: "POST", action: "login", body: credentials,
    headers: { cookie: cookieHeader, "x-csrf-token": csrfToken, "x-requested-with": "XMLHttpRequest" },
  });
  assert.equal(webLogin.statusCode, 200);
  assert.equal(
    webLogin.data.session.expiresAt - webLogin.data.session.issuedAt,
    6 * 60 * 60 * 1000,
    "La cookie web debe mantener su propia duración corta"
  );
  const webCookie = cookieValue(webLogin.headers["set-cookie"], "adriego_admin_session");
  assert.ok(webCookie);
  assert.equal(webLogin.data.mobileToken, undefined);
  assert.equal((await call(adminSession, { action: "status", headers: { cookie: `${cookieHeader}; adriego_admin_session=${webCookie}` } })).data.isAdmin, true);
  const webHeaders = { cookie: `${cookieHeader}; adriego_admin_session=${webCookie}` };
  assert.equal((await call(catalog, { action: "get", headers: webHeaders })).data.data.products[0].name, "Mobile coat");
  assert.equal((await call(orders, { action: "list", headers: webHeaders })).data.orderHistory[0].status, "Confirmado");
  const webMutation = await call(catalog, {
    method: "POST", action: "sync-maintenance", body: { maintenanceSettings: { enabled: false } },
    headers: { ...webHeaders, "x-csrf-token": csrfToken, "x-requested-with": "XMLHttpRequest" },
  });
  assert.equal(webMutation.statusCode, 200);
  assert.equal((await call(catalog, { action: "get", headers: bearer })).data.data.storeSettings.maintenanceSettings.enabled, false);
  assert.equal((await call(adminSession, { action: "status", headers: { ...badBearer, cookie: `${cookieHeader}; adriego_admin_session=${webCookie}` } })).data.isAdmin, false);
  assert.equal((await call(catalog, { method: "POST", action: "sync-maintenance", body: { maintenanceSettings: { enabled: false } }, headers: { cookie: `${cookieHeader}; adriego_admin_session=${webCookie}` } })).statusCode, 403);

  const touch = await call(adminSession, { method: "POST", action: "touch", headers: bearer });
  assert.equal(touch.statusCode, 200);
  assert.notEqual(touch.data.mobileToken, firstToken);
  assert.equal((await call(adminSession, { action: "status", headers: bearer })).data.isAdmin, false);
  const nextBearer = { authorization: `Bearer ${touch.data.mobileToken}` };
  assert.equal((await call(adminSession, { action: "status", headers: nextBearer })).data.isAdmin, true);
  assert.equal((await call(adminSession, { method: "POST", action: "logout", headers: nextBearer })).statusCode, 200);
  assert.equal((await call(adminSession, { action: "status", headers: nextBearer })).data.isAdmin, false);

  const expiringLogin = await call(adminSession, { method: "POST", action: "login", body: credentials, headers: mobileHeader });
  assert.equal(expiringLogin.statusCode, 200);
  const expiringBearer = { authorization: `Bearer ${expiringLogin.data.mobileToken}` };
  await updateStore((draft) => {
    draft.meta.adminMobileSessions = draft.meta.adminMobileSessions.map((session) => ({ ...session, expiresAt: Date.now() - 1 }));
    return draft;
  });
  assert.equal((await call(adminSession, { action: "status", headers: expiringBearer })).data.isAdmin, false);
});
