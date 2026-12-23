
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fetchWithTimeout } from "./network.js";
import { getOrderErasureChanges, sanitizeOrderBackup } from "./orderErasure.js";
import { expireReservations } from "./checkoutReservations.js";
import { expirePendingOrders, hasExpiredOrders, syncOrderDeadline } from "./orderExpiry.js";
import { detachOrderProofs, getProofId } from "./orderProofs.js";

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "store.json");
const PROOFS_DIR = path.join(DATA_DIR, "proofs");
const STORE_KEY = String(process.env.STORE_STATE_KEY || "adriego:store:v1").trim();
const STORE_REALTIME_KEY = `${STORE_KEY}:realtime`;
const STORE_LOCK_KEY = `${STORE_KEY}:lock`;
const getProofKey = (id) => `${STORE_KEY}:proof:${id}`;
const STORE_LOCK_TTL_SECONDS = Math.max(4, Number(process.env.STORE_LOCK_TTL_SECONDS) || 8);
const STORE_LOCK_MAX_WAIT_MS = Math.max(400, Number(process.env.STORE_LOCK_MAX_WAIT_MS) || 2600);
const STORE_LOCK_RETRY_MS = Math.max(40, Number(process.env.STORE_LOCK_RETRY_MS) || 110);
const RENEW_LOCK_SCRIPT = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("pexpire", KEYS[1], ARGV[2]) else return 0 end';
const RELEASE_LOCK_SCRIPT = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

const DEFAULT_STORE = {
  users: [],
  products: [],
  coupons: [],
  orders: [],
  checkoutReservations: [],
  physicalStockEvents: [],
  contactSettings: null,
  storeSettings: null,
  productTypes: [],
  filterTags: [],
  meta: {
    orderSequence: 10000,
    realtime: {
      globalVersion: 0,
      catalogVersion: 0,
      ordersVersion: 0,
      usersVersion: 0,
      userStateVersion: 0,
      updatedAt: "",
    },
  },
};

const REALTIME_SCOPE_TO_KEY = {
  catalog: "catalogVersion",
  orders: "ordersVersion",
  users: "usersVersion",
  "user-state": "userStateVersion",
};

let writeQueue = Promise.resolve();

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function isKvConfigured() {
  return Boolean(
    String(process.env.KV_REST_API_URL || "").trim()
      && String(process.env.KV_REST_API_TOKEN || "").trim(),
  );
}

function requiresPersistentStore() {
  return String(process.env.NODE_ENV || "").trim().toLowerCase() === "production"
    || String(process.env.VERCEL_ENV || "").trim().toLowerCase() === "production";
}

function assertStoreConfigured() {
  if (!requiresPersistentStore() || isKvConfigured()) return;
  const error = new Error("persistent-store-required");
  error.code = "PERSISTENT_STORE_REQUIRED";
  throw error;
}

function getStoreBackend() {
  if (isKvConfigured()) return "kv-rest";
  return requiresPersistentStore() ? "unconfigured" : "local-file";
}

async function wait(ms = 0) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(ms) || 0)));
}

async function runKvCommand(command, ...args) {
  const baseUrl = String(process.env.KV_REST_API_URL || "").trim().replace(/\/+$/, "");
  const token = String(process.env.KV_REST_API_TOKEN || "").trim();
  if (!baseUrl || !token) {
    throw new Error("kv-not-configured");
  }

  const response = await fetchWithTimeout(baseUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([String(command || "").toUpperCase(), ...args.map((item) => String(item))]),
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`kv-http-${response.status}${details ? `:${details.slice(0, 200)}` : ""}`);
  }

  const payload = await response.json().catch(() => null);
  if (payload && typeof payload === "object" && payload.error) {
    throw new Error(`kv-error:${String(payload.error)}`);
  }
  return payload?.result;
}

async function runKvPipeline(commands = []) {
  const baseUrl = String(process.env.KV_REST_API_URL || "").trim().replace(/\/+$/, "");
  const token = String(process.env.KV_REST_API_TOKEN || "").trim();
  const normalizedCommands = (Array.isArray(commands) ? commands : [])
    .filter((command) => Array.isArray(command) && command.length)
    .map(([command, ...args]) => [
      String(command || "").toUpperCase(),
      ...args.map((item) => String(item)),
    ]);
  if (!baseUrl || !token) throw new Error("kv-not-configured");
  if (!normalizedCommands.length) return [];

  const response = await fetchWithTimeout(`${baseUrl}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(normalizedCommands),
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`kv-pipeline-http-${response.status}${details ? `:${details.slice(0, 200)}` : ""}`);
  }

  const payload = await response.json().catch(() => null);
  if (!Array.isArray(payload)) throw new Error("kv-pipeline-invalid-response");
  return payload.map((entry) => {
    if (entry && typeof entry === "object" && entry.error) {
      throw new Error(`kv-pipeline-error:${String(entry.error)}`);
    }
    return entry?.result;
  });
}

async function runKvTransaction(commands = []) {
  const baseUrl = String(process.env.KV_REST_API_URL || "").trim().replace(/\/+$/, "");
  const token = String(process.env.KV_REST_API_TOKEN || "").trim();
  const normalizedCommands = (Array.isArray(commands) ? commands : [])
    .filter((command) => Array.isArray(command) && command.length)
    .map(([command, ...args]) => [
      String(command || "").toUpperCase(),
      ...args.map((item) => String(item)),
    ]);
  if (!baseUrl || !token) throw new Error("kv-not-configured");
  if (!normalizedCommands.length) return [];

  const response = await fetchWithTimeout(`${baseUrl}/multi-exec`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(normalizedCommands),
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`kv-transaction-http-${response.status}${details ? `:${details.slice(0, 200)}` : ""}`);
  }

  const payload = await response.json().catch(() => null);
  if (payload && !Array.isArray(payload) && payload.error) {
    throw new Error(`kv-transaction-error:${String(payload.error)}`);
  }
  if (!Array.isArray(payload)) throw new Error("kv-transaction-invalid-response");
  return payload.map((entry) => {
    if (entry && typeof entry === "object" && entry.error) {
      throw new Error(`kv-transaction-command-error:${String(entry.error)}`);
    }
    return entry?.result;
  });
}

async function readKvStore() {
  const serialized = await runKvCommand("GET", STORE_KEY);
  if (!serialized) return clone(DEFAULT_STORE);
  if (typeof serialized !== "string") {
    return normalizeStore(serialized);
  }
  try {
    return normalizeStore(JSON.parse(serialized));
  } catch {
    throw new Error("store-corrupt-refusing-empty-fallback");
  }
}

async function prepareOrderBackupCleanup(store, previousStore) {
  const changes = getOrderErasureChanges(previousStore, store);
  if (!changes.deletedOrderIds.size && !changes.clearedProofOrderIds.size) return { changes, commands: [] };
  const backupKeys = Array.from({ length: 3 }, (_, index) => `${STORE_KEY}:backup:${index}`);
  const backups = await runKvPipeline(backupKeys.map((key) => ["GET", key]));
  if (backups.length !== backupKeys.length) throw new Error("order-backup-cleanup-invalid-response");
  const commands = [];
  backups.forEach((serialized, index) => {
    if (serialized == null) return;
    let snapshot;
    try {
      snapshot = typeof serialized === "string" ? JSON.parse(serialized) : serialized;
      if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) throw new Error("invalid-backup");
    } catch {
      // Never destroy a corrupt catalog backup just to report a successful deletion.
      throw new Error("order-backup-corrupt-refusing-erasure");
    }
    const cleaned = sanitizeOrderBackup(snapshot, changes);
    if (JSON.stringify(cleaned) !== JSON.stringify(snapshot)) {
      commands.push(["SET", backupKeys[index], JSON.stringify(cleaned)]);
    }
  });
  return { changes, commands };
}

async function writeKvStore(store, previousStore = null, cleanup = null, proofs = null) {
  const realtime = store?.meta?.realtime && typeof store.meta.realtime === "object"
    ? store.meta.realtime
    : DEFAULT_STORE.meta.realtime;
  await runKvTransaction([
    ...(cleanup?.commands || []),
    // The photo and the order that refers to it are saved or erased together.
    ...(proofs?.save || []).map(({ id, image }) => ["SET", getProofKey(id), image]),
    ...(proofs?.erase || []).map((id) => ["DEL", getProofKey(id)]),
    ...(previousStore && previousStore.meta.realtime.catalogVersion !== store.meta.realtime.catalogVersion
      ? [["SET", `${STORE_KEY}:backup:${previousStore.meta.realtime.catalogVersion % 3}`,
        JSON.stringify(cleanup ? sanitizeOrderBackup(previousStore, cleanup.changes) : previousStore)]]
      : []),
    ["SET", STORE_KEY, JSON.stringify(store)],
    ["SET", STORE_REALTIME_KEY, JSON.stringify(realtime)],
  ]);
}

async function acquireKvLock() {
  const startedAt = Date.now();
  const lockToken = crypto.randomUUID();

  while (Date.now() - startedAt < STORE_LOCK_MAX_WAIT_MS) {
    const lockResult = await runKvCommand(
      "SET",
      STORE_LOCK_KEY,
      lockToken,
      "NX",
      "EX",
      String(STORE_LOCK_TTL_SECONDS),
    );

    if (lockResult === "OK") {
      return lockToken;
    }
    await wait(STORE_LOCK_RETRY_MS);
  }

  throw new Error("kv-lock-timeout");
}

async function releaseKvLock(lockToken = "") {
  if (!lockToken) return;
  await runKvCommand("EVAL", RELEASE_LOCK_SCRIPT, "1", STORE_LOCK_KEY, lockToken).catch(() => null);
}

async function renewKvLock(lockToken = "") {
  if (!lockToken) return false;
  const renewed = await runKvCommand(
    "EVAL",
    RENEW_LOCK_SCRIPT,
    "1",
    STORE_LOCK_KEY,
    lockToken,
    String(STORE_LOCK_TTL_SECONDS * 1000),
  );
  return Number(renewed) === 1;
}

function getMemoryStore() {
  if (!globalThis.__ADRIEGO_MEMORY_STORE__) {
    globalThis.__ADRIEGO_MEMORY_STORE__ = globalThis.__ATELIER_MEMORY_STORE__ || clone(DEFAULT_STORE);
  }
  return globalThis.__ADRIEGO_MEMORY_STORE__;
}

function normalizeStore(raw = {}) {
  const safe = raw && typeof raw === "object" ? raw : {};
  const safeMeta = safe.meta && typeof safe.meta === "object" ? safe.meta : {};
  const safeRealtime = safeMeta.realtime && typeof safeMeta.realtime === "object"
    ? safeMeta.realtime
    : {};

  const normalizeVersion = (value, fallback = 0) => {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) return fallback;
    return Math.floor(numeric);
  };

  return {
    users: Array.isArray(safe.users) ? safe.users : [],
    products: Array.isArray(safe.products) ? safe.products : [],
    coupons: Array.isArray(safe.coupons) ? safe.coupons : [],
    orders: Array.isArray(safe.orders) ? safe.orders : [],
    checkoutReservations: Array.isArray(safe.checkoutReservations) ? safe.checkoutReservations : [],
    physicalStockEvents: Array.isArray(safe.physicalStockEvents)
      ? safe.physicalStockEvents.filter((event) => event && typeof event === "object").slice(-80)
      : [],
    contactSettings: safe.contactSettings ?? DEFAULT_STORE.contactSettings,
    storeSettings: safe.storeSettings ?? DEFAULT_STORE.storeSettings,
    productTypes: Array.isArray(safe.productTypes) ? safe.productTypes : [],
    filterTags: Array.isArray(safe.filterTags) ? safe.filterTags : [],
    meta: {
      ...DEFAULT_STORE.meta,
      ...safeMeta,
      realtime: {
        ...DEFAULT_STORE.meta.realtime,
        ...safeRealtime,
        globalVersion: normalizeVersion(safeRealtime.globalVersion, DEFAULT_STORE.meta.realtime.globalVersion),
        catalogVersion: normalizeVersion(safeRealtime.catalogVersion, DEFAULT_STORE.meta.realtime.catalogVersion),
        ordersVersion: normalizeVersion(safeRealtime.ordersVersion, DEFAULT_STORE.meta.realtime.ordersVersion),
        usersVersion: normalizeVersion(safeRealtime.usersVersion, DEFAULT_STORE.meta.realtime.usersVersion),
        userStateVersion: normalizeVersion(safeRealtime.userStateVersion, DEFAULT_STORE.meta.realtime.userStateVersion),
        updatedAt: String(safeRealtime.updatedAt || ""),
      },
    },
  };
}

function bumpRealtimeMeta(draft = {}, scopes = []) {
  if (!draft || typeof draft !== "object") return draft;
  const normalizedScopes = (Array.isArray(scopes) ? scopes : [scopes])
    .map((scope) => String(scope || "").trim().toLowerCase())
    .filter(Boolean);
  if (!normalizedScopes.length) return draft;

  const currentMeta = draft.meta && typeof draft.meta === "object" ? draft.meta : {};
  const currentRealtime = currentMeta.realtime && typeof currentMeta.realtime === "object"
    ? currentMeta.realtime
    : {};
  const nextRealtime = {
    ...DEFAULT_STORE.meta.realtime,
    ...currentRealtime,
    globalVersion: Math.max(0, Number(currentRealtime.globalVersion) || 0) + 1,
    catalogVersion: Math.max(0, Number(currentRealtime.catalogVersion) || 0),
    ordersVersion: Math.max(0, Number(currentRealtime.ordersVersion) || 0),
    usersVersion: Math.max(0, Number(currentRealtime.usersVersion) || 0),
    userStateVersion: Math.max(0, Number(currentRealtime.userStateVersion) || 0),
    updatedAt: new Date().toISOString(),
  };

  normalizedScopes.forEach((scope) => {
    const key = REALTIME_SCOPE_TO_KEY[scope];
    if (!key) return;
    nextRealtime[key] += 1;
  });

  draft.meta = {
    ...DEFAULT_STORE.meta,
    ...currentMeta,
    realtime: nextRealtime,
  };
  return draft;
}

async function readFileStore() {
  const content = await fs.readFile(DATA_FILE, "utf8");
  const parsed = JSON.parse(content);
  return normalizeStore(parsed);
}

async function writeFileStore(store) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
}

/** The photo behind the reference of an order, or the value itself when it is not a reference. */
async function readOrderProof(value = "") {
  const id = getProofId(value);
  if (!id) return String(value || "");
  assertStoreConfigured();
  if (isKvConfigured()) return String(await runKvCommand("GET", getProofKey(id)) || "");
  return fs.readFile(path.join(PROOFS_DIR, id), "utf8").catch(() => "");
}

async function readRawStore() {
  assertStoreConfigured();
  if (isKvConfigured()) {
    return readKvStore();
  }

  try {
    return await readFileStore();
  } catch {
    return clone(getMemoryStore());
  }
}

function expireStaleHolds(draft) {
  if (expireReservations(draft)) bumpRealtimeMeta(draft, ["catalog"]);
  if (expirePendingOrders(draft)) bumpRealtimeMeta(draft, ["catalog", "orders"]);
}

async function readStore() {
  const current = await readRawStore();
  if ((current.checkoutReservations || []).some(r => r.expiresAt <= Date.now()) || hasExpiredOrders(current)) return updateStore(draft => draft);
  return current;
}

async function readRealtimeMeta() {
  assertStoreConfigured();
  if (isKvConfigured()) {
    const serialized = await runKvCommand("GET", STORE_REALTIME_KEY);
    if (serialized) {
      try {
        const parsed = typeof serialized === "string" ? JSON.parse(serialized) : serialized;
        const normalized = normalizeStore({ meta: { realtime: parsed } });
        const { reservationExpiresAt, orderExpiresAt } = normalized.meta.realtime;
        if ([reservationExpiresAt, orderExpiresAt].some((at) => at > 0 && at <= Date.now())) return (await readStore()).meta.realtime;
        return normalized.meta.realtime;
      } catch {
        // Fall through to the main store for one-time backwards compatibility.
      }
    }

    const store = await readStore();
    const realtime = store.meta.realtime;
    await runKvCommand("SET", STORE_REALTIME_KEY, JSON.stringify(realtime)).catch(() => null);
    return realtime;
  }

  const store = await readStore();
  return store.meta.realtime;
}

async function persistFileStore(nextStore, previousStore) {
  const { orders, save, erase } = detachOrderProofs(nextStore.orders, previousStore.orders);
  const detached = { ...nextStore, orders };
  try {
    if (save.length) await fs.mkdir(PROOFS_DIR, { recursive: true });
    await Promise.all(save.map(({ id, image }) => fs.writeFile(path.join(PROOFS_DIR, id), image, "utf8")));
    await writeFileStore(detached);
    await Promise.all(erase.map((id) => fs.rm(path.join(PROOFS_DIR, id), { force: true })));
    return detached;
  } catch {
    globalThis.__ADRIEGO_MEMORY_STORE__ = clone(nextStore);
    return nextStore;
  }
}

async function updateStore(mutator) {
  assertStoreConfigured();
  if (isKvConfigured()) {
    const lockToken = await acquireKvLock();
    try {
      const current = await readKvStore();
      const draft = clone(current);
      expireStaleHolds(draft);
      const mutated = await mutator(draft);
      const next = normalizeStore(mutated ?? draft);
      syncOrderDeadline(next);
      const { orders, ...proofs } = detachOrderProofs(next.orders, current.orders);
      next.orders = orders;
      const cleanup = await prepareOrderBackupCleanup(next, current);
      if (!await renewKvLock(lockToken)) {
        throw new Error("kv-lock-lost");
      }
      await writeKvStore(next, current, cleanup, proofs);
      return next;
    } finally {
      await releaseKvLock(lockToken);
    }
  }

  writeQueue = writeQueue
    .catch(() => undefined)
    .then(async () => {
      const current = await readRawStore();
      const draft = clone(current);
      expireStaleHolds(draft);
      const mutated = await mutator(draft);
      const next = normalizeStore(mutated ?? draft);
      syncOrderDeadline(next);
      return persistFileStore(next, current);
    });
  return writeQueue;
}

export {
  bumpRealtimeMeta,
  getStoreBackend,
  isKvConfigured,
  requiresPersistentStore,
  readOrderProof,
  readStore,
  readRealtimeMeta,
  runKvCommand,
  runKvPipeline,
  runKvTransaction,
  updateStore,
};
