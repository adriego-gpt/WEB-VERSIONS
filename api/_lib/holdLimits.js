import crypto from "node:crypto";
import { isAwaitingPayment } from "./orderExpiry.js";
import { getClientIp } from "./security.js";

// Unpaid purchases keep units off sale (5 minutes in checkout, 24 hours as an
// order). These caps stop one shopper from emptying the store without paying.
// The connection cap is wider because a household or mobile network shares it.
export const HOLD_LIMITS = Object.freeze({
  customer: Object.freeze({ holds: 3, units: 30 }),
  connection: Object.freeze({ holds: 6, units: 45 }),
});

const countUnits = (items) => (Array.isArray(items) ? items : [])
  .reduce((sum, item) => sum + Math.max(0, Math.floor(Number(item?.quantity) || 0)), 0);

/** Keyed fingerprint: orders can be compared by connection without storing the IP. */
export function getHoldSource(req) {
  const ip = getClientIp(req);
  const secret = String(process.env.USER_SESSION_SECRET || "").trim();
  if (!ip || ip === "unknown" || !secret) return "";
  return crypto.createHmac("sha256", secret).update(`hold-source:${ip}`).digest("hex").slice(0, 32);
}

/** Returns null when the purchase fits, or the response that explains the limit. */
export function checkHoldLimits(draft, { owner, source, items }) {
  const requested = countUnits(items);
  const orders = (draft.orders || []).filter(isAwaitingPayment);
  const reservations = (draft.checkoutReservations || []).filter((entry) => entry.owner !== owner);
  const exceeds = (holds, limit) => holds.length >= limit.holds
    || holds.reduce((sum, hold) => sum + countUnits(hold.items), 0) + requested > limit.units;
  const blocked = (message) => ({ ok: false, status: 409, code: "HOLD_LIMIT", message });

  if (requested > HOLD_LIMITS.customer.units) {
    return blocked(`Cada compra en la web admite hasta ${HOLD_LIMITS.customer.units} unidades. Reduce el carrito o escríbenos para una compra mayor.`);
  }
  if (exceeds(orders.filter((order) => String(order.customerId || "") === String(owner)), HOLD_LIMITS.customer)) {
    return blocked("Ya tienes pedidos esperando confirmación de pago. Espera a que los confirmemos o escríbenos para ayudarte.");
  }
  if (source && exceeds([...orders, ...reservations].filter((hold) => hold.holdSource === source), HOLD_LIMITS.connection)) {
    return blocked("Hay varias compras sin confirmar desde esta conexión. Inténtalo más tarde o escríbenos para ayudarte.");
  }
  return null;
}
