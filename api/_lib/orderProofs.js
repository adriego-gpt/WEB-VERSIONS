import crypto from "node:crypto";
import { Buffer } from "node:buffer";

// A payment proof weighs up to 200 KB. Kept inside the orders, every sale made
// the whole store heavier until neither the list nor a new order could be sent.
// Each photo is stored on its own and the order only keeps a reference to it.
const REFERENCE_PREFIX = "stored-proof:";
const REFERENCE_PATTERN = /^stored-proof:([a-f0-9]{64})$/;
const INLINE_PATTERN = /^data:image\//i;
const IMAGE_PATTERN = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/]+={0,2})$/i;
const DAY_MS = 24 * 60 * 60 * 1000;

export function getProofId(value = "") {
  return REFERENCE_PATTERN.exec(String(value || ""))?.[1] || "";
}

/** The reference an order keeps for its proof. Links and empty values stay as they are. */
export function getProofReference(order = {}) {
  const proof = String(order?.paymentProof || "");
  if (!INLINE_PATTERN.test(proof)) return proof;
  return `${REFERENCE_PREFIX}${crypto.createHash("sha256").update(`${order.id}\n${proof}`).digest("hex")}`;
}

/** Takes the photos out of the orders. Returns what has to be saved and erased with them. */
export function detachOrderProofs(nextOrders = [], previousOrders = []) {
  const save = [];
  const orders = nextOrders.map((order) => {
    const reference = getProofReference(order);
    if (!order || reference === String(order.paymentProof || "")) return order;
    save.push({ id: getProofId(reference), image: order.paymentProof });
    return { ...order, paymentProof: reference };
  });
  const inUse = new Set(orders.map((order) => getProofId(order?.paymentProof)).filter(Boolean));
  const erase = [...new Set(previousOrders.map((order) => getProofId(order?.paymentProof)))]
    .filter((id) => id && !inUse.has(id));
  return { orders, save, erase };
}

function signProof(id, expiresAt) {
  const secret = String(process.env.USER_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET || "").trim();
  if (!secret) return "";
  return crypto.createHmac("sha256", secret).update(`order-proof:${id}:${expiresAt}`).digest("hex");
}

function getRequestOrigin(req) {
  const host = String(req?.headers?.["x-forwarded-host"] || req?.headers?.host || "").split(",")[0].trim();
  if (!host) return "";
  const local = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
  return `${local ? "http" : "https"}://${host}`;
}

/**
 * Replaces each reference by a private link that only the owner of the order and
 * the store receive. It changes once a day, so the photo is not requested again
 * on every refresh, and stops working one or two days later.
 */
export function withProofLinks(orders, req, now = Date.now()) {
  if (!Array.isArray(orders)) return [];
  const expiresAt = (Math.floor(now / DAY_MS) + 2) * DAY_MS;
  return orders.map((order) => {
    const id = getProofId(order?.paymentProof);
    if (!id) return order;
    const signature = signProof(id, expiresAt);
    return {
      ...order,
      paymentProof: signature
        ? `${getRequestOrigin(req)}/api/orders?action=proof&id=${id}&exp=${expiresAt}&sig=${signature}`
        : "",
    };
  });
}

/** Links are only for looking: an order must never store one as its proof. */
export function isProofLink(value = "") {
  return /\/api\/orders\?action=proof&/.test(String(value || "")) || Boolean(getProofId(value));
}

export function readProofRequest(query = {}, now = Date.now()) {
  const id = String(query?.id || "");
  const expiresAt = Number(query?.exp);
  const signature = String(query?.sig || "");
  if (!/^[a-f0-9]{64}$/.test(id) || !/^[a-f0-9]{64}$/.test(signature)) return "";
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) return "";
  const expected = signProof(id, expiresAt);
  if (!expected || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return "";
  return id;
}

export function decodeProofImage(value = "") {
  const match = IMAGE_PATTERN.exec(String(value || ""));
  return match ? { contentType: match[1].toLowerCase(), bytes: Buffer.from(match[2], "base64") } : null;
}
