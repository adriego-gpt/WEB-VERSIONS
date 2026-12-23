import { requestJson } from "./httpClient.js";
import { cachedRequest, invalidateCachedRequest } from "./smartCache.js";
import { createUuid } from "../utils/uid.js";
import { isUnansweredRequest } from "../domain/orders/cartAvailability.js";

const SERVER_CACHE_KEYS = {
  catalogPublic: "server:catalog-state:public",
  catalogAdmin: "server:catalog-state:admin",
  orders: "server:orders-list",
  security: "server:security-metrics",
  realtimePublic: "server:realtime-sync:public",
  realtimePrivate: "server:realtime-sync:private",
};

let latestCatalogVersion = 0;

function adoptCatalogVersion(version) {
  const normalizedVersion = Number(version);
  if (Number.isInteger(normalizedVersion) && normalizedVersion >= 0) {
    latestCatalogVersion = Math.max(latestCatalogVersion, normalizedVersion);
  }
}

function rememberCatalogVersion(response) {
  const version = Number(response?.data?.catalogVersion);
  if (Number.isInteger(version) && version >= 0) {
    latestCatalogVersion = Math.max(latestCatalogVersion, version);
  }
  return response;
}

function postJson(endpoint, payload) {
  return requestJson(endpoint, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

function getCatalogState(options = {}) {
  const {
    admin = false,
    catalogVersion = latestCatalogVersion,
    force = false,
    preferCache = true,
    maxAgeMs = 25000,
    fresh = false,
  } = options;
  const normalizedVersion = Number.isInteger(Number(catalogVersion)) && Number(catalogVersion) > 0
    ? Math.floor(Number(catalogVersion))
    : 0;
  const endpoint = admin
    ? "/api/catalog-state?action=get"
    : `/api/catalog-state?action=get-public${fresh ? `&fresh=1&check=${createUuid()}` : (normalizedVersion ? `&v=${normalizedVersion}` : "")}`;
  return cachedRequest(
    admin ? SERVER_CACHE_KEYS.catalogAdmin : SERVER_CACHE_KEYS.catalogPublic,
    () => requestJson(endpoint, {
      method: "GET",
      // Same-site cookies carry the hosting's proof that this visitor passed its
      // security check. Without them the page opens but its data is refused.
      credentials: "same-origin",
    }),
    {
      force: force || fresh,
      preferCache: preferCache && !fresh,
      maxAgeMs,
      persist: !admin,
      allowStaleOnError: !force && !fresh,
    },
  ).then(rememberCatalogVersion);
}

function syncCatalogState(data, options = {}) {
  const requestedVersion = Number(options.baseCatalogVersion);
  const baseCatalogVersion = Number.isInteger(requestedVersion) && requestedVersion >= 0
    ? requestedVersion
    : latestCatalogVersion;
  return postJson("/api/catalog-state?action=sync", {
    data,
    baseCatalogVersion,
    writeProtocol: 2,
    ...(options.updateMaintenanceSettings === true ? { updateMaintenanceSettings: true } : {}),
  }).then((response) => {
    if (response?.ok) {
      rememberCatalogVersion(response);
      invalidateCachedRequest([
        SERVER_CACHE_KEYS.catalogPublic,
        SERVER_CACHE_KEYS.catalogAdmin,
        SERVER_CACHE_KEYS.orders,
        SERVER_CACHE_KEYS.security,
        SERVER_CACHE_KEYS.realtimePublic,
        SERVER_CACHE_KEYS.realtimePrivate,
      ]);
    }
    return response;
  });
}

function syncMaintenanceState(maintenanceSettings) {
  return postJson("/api/catalog-state?action=sync-maintenance", { maintenanceSettings }).then((response) => {
    if (response?.ok) {
      rememberCatalogVersion(response);
      invalidateCachedRequest([SERVER_CACHE_KEYS.catalogPublic, SERVER_CACHE_KEYS.catalogAdmin, SERVER_CACHE_KEYS.realtimePublic, SERVER_CACHE_KEYS.realtimePrivate]);
    }
    return response;
  });
}

function syncContactState(contactSettings, storeSettings) {
  return postJson("/api/catalog-state?action=sync-contact", {
    contactSettings,
    storeSettings,
  }).then((response) => {
    if (response?.ok) {
      rememberCatalogVersion(response);
      invalidateCachedRequest([
        SERVER_CACHE_KEYS.catalogPublic,
        SERVER_CACHE_KEYS.catalogAdmin,
        SERVER_CACHE_KEYS.realtimePublic,
        SERVER_CACHE_KEYS.realtimePrivate,
      ]);
    }
    return response;
  });
}

// The payment proof travels in this request, so a slow phone needs more time.
const ORDER_TIMEOUT_MS = 45000;
const ORDER_RETRY_DELAYS = [1500, 4000];

// If the answer is lost, the order may already exist. Its key makes the server
// return that same order, so asking again never creates a second one.
async function sendCheckoutOrder(requestPayload) {
  const send = () => requestJson("/api/checkout-order", { method: "POST", body: JSON.stringify(requestPayload), timeoutMs: ORDER_TIMEOUT_MS });
  let response = await send();
  let lost = null;
  for (const delay of ORDER_RETRY_DELAYS) {
    // "Too many" after a lost answer says nothing about the order that was sent.
    if (response.status === 429) return lost || response;
    if (!isUnansweredRequest(response)) return response;
    lost = response;
    await new Promise((resolve) => { setTimeout(resolve, delay); });
    response = await send();
  }
  return response.status === 429 ? lost : response;
}

function createServerCheckoutOrder(payload) {
  const requestPayload = {
    ...payload,
    idempotencyKey: payload?.idempotencyKey || createUuid(),
  };
  return sendCheckoutOrder(requestPayload).then((response) => {
    if (response?.ok) {
      invalidateCachedRequest([
        SERVER_CACHE_KEYS.catalogPublic,
        SERVER_CACHE_KEYS.catalogAdmin,
        SERVER_CACHE_KEYS.orders,
        SERVER_CACHE_KEYS.security,
        SERVER_CACHE_KEYS.realtimePublic,
        SERVER_CACHE_KEYS.realtimePrivate,
      ]);
    }
    return response;
  });
}

function previewCouponApplication(payload) {
  return postJson("/api/coupon-preview", payload);
}

function listServerOrders(options = {}) {
  const {
    force = false,
    preferCache = true,
    maxAgeMs = 12000,
  } = options;
  return cachedRequest(
    SERVER_CACHE_KEYS.orders,
    () => requestJson("/api/orders?action=list", {
      method: "GET",
    }),
    {
      force,
      preferCache,
      maxAgeMs,
      persist: true,
      allowStaleOnError: !force,
    },
  );
}

function updateServerOrder(payload) {
  return postJson("/api/orders?action=update", payload).then((response) => {
    if (response?.ok) {
      invalidateCachedRequest([
        SERVER_CACHE_KEYS.orders,
        SERVER_CACHE_KEYS.security,
        SERVER_CACHE_KEYS.realtimePrivate,
      ]);
    }
    return response;
  });
}

function requestOrderDeletion(action, payload) {
  return postJson(`/api/orders?action=${action}`, payload).then((response) => {
    if (response?.ok) {
      invalidateCachedRequest([
        SERVER_CACHE_KEYS.catalogPublic,
        SERVER_CACHE_KEYS.catalogAdmin,
        SERVER_CACHE_KEYS.realtimePublic,
        SERVER_CACHE_KEYS.orders,
        SERVER_CACHE_KEYS.security,
        SERVER_CACHE_KEYS.realtimePrivate,
      ]);
    }
    return response;
  });
}

const RESERVATION_STORAGE_KEY = "adriego:checkout-reservation:v1";
let memoryReservationId = "";
// Kept after closing the browser: otherwise the shopper's own five-minute hold
// comes back looking like somebody else took the last unit.
function readSavedReservation() {
  try {
    const saved = JSON.parse(localStorage.getItem(RESERVATION_STORAGE_KEY) || "null");
    return saved?.id && Number(saved.until) > Date.now() ? String(saved.id) : "";
  } catch { return ""; }
}
export function getCheckoutReservationId() {
  try { memoryReservationId = sessionStorage.getItem(RESERVATION_STORAGE_KEY) || memoryReservationId; } catch { /* Storage may be disabled. */ }
  if (!memoryReservationId) memoryReservationId = readSavedReservation();
  return memoryReservationId;
}
export function clearCheckoutReservation() {
  memoryReservationId = "";
  try { sessionStorage.removeItem(RESERVATION_STORAGE_KEY); } catch { /* Storage may be disabled. */ }
  try { localStorage.removeItem(RESERVATION_STORAGE_KEY); } catch { /* Storage may be disabled. */ }
}
function saveCheckoutReservation({ reservationId, expiresAt, serverNow }) {
  memoryReservationId = reservationId;
  try { sessionStorage.setItem(RESERVATION_STORAGE_KEY, reservationId); } catch { /* The id also stays in memory. */ }
  const remaining = Number(expiresAt) - Number(serverNow);
  if (!(remaining > 0)) return;
  try { localStorage.setItem(RESERVATION_STORAGE_KEY, JSON.stringify({ id: reservationId, until: Date.now() + remaining })); } catch { /* Storage may be disabled. */ }
}
export async function checkServerCheckoutReservation(cart, { reserve = false, allowCartChanges = false } = {}) {
  const reservationId = getCheckoutReservationId();
  if (!reserve && !reservationId) return { ok: false, code: "RESERVATION_REQUIRED", message: "Revisa el carrito y confirma la entrega para reservar las prendas antes de pagar." };
  const result = await postJson(`/api/checkout-order?action=${reserve ? "reserve" : "reservation-status"}`, { cart, reservationId, allowCartChanges });
  if (result.ok && result.reservationId) {
    saveCheckoutReservation(result);
    if (reserve) invalidateCachedRequest([SERVER_CACHE_KEYS.catalogPublic, SERVER_CACHE_KEYS.catalogAdmin, SERVER_CACHE_KEYS.realtimePublic, SERVER_CACHE_KEYS.realtimePrivate]);
  }
  return result;
}

export async function adjustServerCheckoutReservation(cart) {
  const reservationId = getCheckoutReservationId();
  if (!reservationId) return { ok: true };
  const result = await postJson("/api/checkout-order?action=adjust-reservation", { cart, reservationId });
  if (result.ok) {
    if (!result.remainingReservationId && getCheckoutReservationId() === reservationId) clearCheckoutReservation();
    invalidateCachedRequest([SERVER_CACHE_KEYS.catalogPublic, SERVER_CACHE_KEYS.catalogAdmin, SERVER_CACHE_KEYS.realtimePublic, SERVER_CACHE_KEYS.realtimePrivate]);
  }
  return result;
}

function deleteServerOrder(payload) {
  return requestOrderDeletion("delete", payload);
}

function deleteServerOrders(payload) {
  return requestOrderDeletion("delete-many", payload);
}

function getSecurityMetricsSnapshot(options = {}) {
  const {
    force = false,
    preferCache = true,
    maxAgeMs = 30000,
  } = options;
  return cachedRequest(
    SERVER_CACHE_KEYS.security,
    () => requestJson("/api/security-metrics?action=snapshot", {
      method: "GET",
    }),
    {
      force,
      preferCache,
      maxAgeMs,
      persist: true,
    },
  );
}

function resetSecurityMetricsSnapshot() {
  return postJson("/api/security-metrics?action=reset", {}).then((response) => {
    if (response?.ok) {
      invalidateCachedRequest(SERVER_CACHE_KEYS.security);
    }
    return response;
  });
}

function getRealtimeSyncStatus(options = {}) {
  const {
    privateStatus = false,
    force = false,
    preferCache = true,
    maxAgeMs = 3000,
  } = options;
  return cachedRequest(
    privateStatus ? SERVER_CACHE_KEYS.realtimePrivate : SERVER_CACHE_KEYS.realtimePublic,
    () => requestJson(`/api/realtime-sync?action=${privateStatus ? "status" : "public-status"}${force && !privateStatus ? `&live=1&check=${createUuid()}` : ""}`, {
      method: "GET",
      credentials: "same-origin",
    }),
    {
      force,
      preferCache,
      maxAgeMs,
      persist: false,
      allowStaleOnError: !force,
    },
  );
}

export {
  adoptCatalogVersion,
  getCatalogState,
  syncCatalogState,
  syncContactState,
  syncMaintenanceState,
  createServerCheckoutOrder,
  previewCouponApplication,
  listServerOrders,
  updateServerOrder,
  deleteServerOrder,
  deleteServerOrders,
  getSecurityMetricsSnapshot,
  resetSecurityMetricsSnapshot,
  getRealtimeSyncStatus,
};
