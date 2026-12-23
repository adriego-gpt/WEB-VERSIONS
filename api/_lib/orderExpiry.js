// Web orders hold stock before anyone has checked the payment. Those still
// pending after the deadline are cancelled and their units go back on sale.
// Only orders stamped with paymentExpiresAt at checkout can expire, so orders
// created before this rule and in-store sales are never touched.
export const ORDER_PAYMENT_TTL_MS = 24 * 60 * 60 * 1000;

const normalizeVariant = (value) => String(value || "").trim().replace(/\s+/g, " ").toLowerCase();

export function isAwaitingPayment(order) {
  return Number(order?.paymentExpiresAt) > 0
    && (order.status || "Pendiente") === "Pendiente"
    && order.stockReservation?.state !== "released";
}

export function hasExpiredOrders(store, now = Date.now()) {
  return (store?.orders || []).some((order) => isAwaitingPayment(order) && Number(order.paymentExpiresAt) <= now);
}

function restoreStock(draft, items) {
  draft.products = (draft.products || []).map((product) => {
    const related = items.filter((item) => String(item.id) === String(product.id));
    if (!related.length) return product;
    const variants = (product.variants || []).map((variant) => {
      const quantity = related
        .filter((item) => normalizeVariant(item.color) === normalizeVariant(variant.color)
          && normalizeVariant(item.size) === normalizeVariant(variant.size))
        .reduce((sum, item) => sum + Math.max(0, Math.floor(Number(item.quantity) || 0)), 0);
      return quantity ? { ...variant, stock: Math.max(0, Number(variant.stock) || 0) + quantity } : variant;
    });
    const stockBySize = Object.fromEntries((product.sizes || []).map((size) => [
      size,
      variants
        .filter((variant) => normalizeVariant(variant.size) === normalizeVariant(size))
        .reduce((sum, variant) => sum + Math.max(0, Number(variant.stock) || 0), 0),
    ]));
    return { ...product, variants, stockBySize };
  });
}

export function expirePendingOrders(draft, now = Date.now()) {
  if (!hasExpiredOrders(draft, now)) return false;
  const nowIso = new Date(now).toISOString();
  draft.orders = draft.orders.map((order) => {
    if (!isAwaitingPayment(order) || Number(order.paymentExpiresAt) > now) return order;
    restoreStock(draft, Array.isArray(order.items) ? order.items : []);
    return {
      ...order,
      status: "Cancelado",
      stockReservation: {
        ...order.stockReservation,
        state: "released",
        releasedAt: nowIso,
        lastSyncAt: nowIso,
        lastAction: "payment-expired",
        version: Math.max(0, Number(order.stockReservation?.version) || 0) + 1,
      },
    };
  });
  return true;
}

// Lets the lightweight realtime check notice a deadline without reading the store.
export function syncOrderDeadline(draft) {
  const deadlines = (draft.orders || []).filter(isAwaitingPayment).map((order) => Number(order.paymentExpiresAt));
  draft.meta.realtime.orderExpiresAt = deadlines.reduce((min, value) => (min === 0 || value < min ? value : min), 0);
}
