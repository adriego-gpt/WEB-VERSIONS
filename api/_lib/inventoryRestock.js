import { createHash, randomUUID } from 'node:crypto';
import { normalizeLine } from './security.js';
import { recordQuickReceipt } from './inventoryDocuments.js';

const DAY = 86400000;
const keyOf = line => JSON.stringify([line.productId, line.color.toLowerCase(), line.size.toLowerCase()]);
export function sanitizeRestock(body = {}) {
  if (body.writeProtocol !== 2 || !Array.isArray(body.items) || !body.items.length || body.items.length > 100 || typeof body.idempotencyKey !== 'string' || !/^restock-\d{13}-[a-z0-9]{10,32}$/.test(body.idempotencyKey)) return { error: { status: 400, code: 'INVALID_RESTOCK', message: 'Revisa la reposición: de 1 a 100 variantes y un identificador válido.' } };
  const items = new Map();
  for (const raw of body.items) {
    if (!raw || typeof raw.productId !== 'string' || typeof raw.color !== 'string' || typeof raw.size !== 'string') return { error: { status: 400, code: 'INVALID_RESTOCK', message: 'Revisa prenda, color y talla.' } };
    const line = { productId: raw.productId.trim(), color: normalizeLine(raw.color), size: normalizeLine(raw.size), quantity: raw.quantity };
    if (!line.productId || line.productId.length > 200 || !line.color || line.color.length > 30 || !line.size || line.size.length > 20 || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 999) return { error: { status: 400, code: 'INVALID_RESTOCK', message: 'Usa cantidades enteras de 1 a 999 por talla/color.' } };
    const key = keyOf(line); line.quantity += items.get(key)?.quantity || 0;
    if (line.quantity > 999) return { error: { status: 400, code: 'INVALID_RESTOCK', message: 'Máximo 999 unidades por talla/color en esta reposición.' } };
    items.set(key, line);
  }
  if (typeof body.reason !== 'string' || !normalizeLine(body.reason) || body.reason.length > 200) return { error: { status: 400, code: 'INVALID_RESTOCK', message: 'Indica un motivo de hasta 200 caracteres.' } };
  return { value: { items: [...items.values()], reason: normalizeLine(body.reason), idempotencyKey: body.idempotencyKey } };
}

// Security guidance V2.2/V2.3/V15.4: validate ALL lines under the store lock,
// apply positive deltas to current stock, and deduplicate the complete request.
// Detailed local ASVS references are unavailable; no requirement IDs invented.
export function commitRestock(draft, request, actor = '', now = Date.now()) {
  const ledger = Array.isArray(draft.meta?.inventoryRestocks) ? draft.meta.inventoryRestocks : [];
  const fingerprint = createHash('sha256').update(JSON.stringify({ reason: request.reason, items: request.items.map(line => ({ ...line, color: line.color.toLowerCase(), size: line.size.toLowerCase() })).sort((a, b) => keyOf(a).localeCompare(keyOf(b))) })).digest('hex');
  const prior = ledger.find(entry => entry.key === request.idempotencyKey);
  if (prior) {
    if (prior.fingerprint !== fingerprint) return { error: { status: 409, code: 'RESTOCK_IDEMPOTENCY_CONFLICT', message: 'Este identificador ya pertenece a otra reposición. Comprueba la entrada original antes de continuar.' } };
    return { batch: prior.batch, events: [], replayed: true };
  }
  const keyTime = Number(request.idempotencyKey.split('-')[1]);
  if (keyTime > now + 300000 || now - keyTime > 14 * DAY) return { error: { status: 409, code: 'RESTOCK_EXPIRED', message: 'Esta reposición es demasiado antigua para reintentarse con seguridad. Revisa el historial antes de crear otra.' } };
  // Keep receipts longer than a new request is accepted, so pruning never
  // makes an old retry look like a new write. Never evict an active receipt.
  const retained = ledger.filter(entry => now - Date.parse(entry.batch?.createdAt || '') < 15 * DAY);
  if (retained.length >= 1000) return { error: { status: 503, code: 'RESTOCK_HISTORY_FULL', message: 'No se puede registrar otra reposición con seguridad por ahora.' } };
  const resolved = [];
  for (const line of request.items) {
    const product = (draft.products || []).find(p => String(p.id) === line.productId);
    const variant = product?.variants?.find(v => normalizeLine(v.color).toLowerCase() === line.color.toLowerCase() && normalizeLine(v.size).toLowerCase() === line.size.toLowerCase());
    if (!product || !variant) return { error: { status: 404, code: 'VARIANT_NOT_FOUND', message: 'Una talla o color ya no existe. Revisa la reposición; no se guardó ninguna entrada.' } };
    const stock = Number(variant.stock);
    if (!Number.isSafeInteger(stock) || stock < 0 || !Number.isSafeInteger(stock + line.quantity) || stock + line.quantity > 999) return { error: { status: 400, code: 'INVALID_STOCK', message: `Revisa ${product.name}: el catálogo admite hasta 999 unidades por talla/color.` } };
    resolved.push({ product, variant, line, stock });
  }
  const batch = { id: `restock-${randomUUID()}`, key: request.idempotencyKey, createdAt: new Date(now).toISOString(), reason: request.reason, totalUnits: resolved.reduce((sum, r) => sum + r.line.quantity, 0), lineCount: resolved.length, productCount: new Set(resolved.map(r => r.product.id)).size };
  const events = resolved.map(({ product, variant, line, stock }) => {
    return { id: `restock-event-${randomUUID()}`, batchId: batch.id, productId: String(product.id), productName: product.name, color: variant.color, size: variant.size, delta: line.quantity, previousStock: stock, nextStock: stock + line.quantity, reason: request.reason, source: 'admin', actor: normalizeLine(actor).slice(0, 120), status: 'active', createdAt: batch.createdAt };
  });
  recordQuickReceipt(draft, request, batch, events, normalizeLine(actor).slice(0, 120) || 'Administrador');
  for (const { variant, stock, line } of resolved) variant.stock = stock + line.quantity;
  for (const product of new Set(resolved.map(r => r.product))) {
    product.stockBySize = Object.fromEntries([...new Set(product.variants.map(v => v.size))].map(size => [size, product.variants.filter(v => v.size === size).reduce((sum, v) => sum + (Number(v.stock) || 0), 0)]));
  }
  draft.physicalStockEvents = [...events, ...(draft.physicalStockEvents || [])].slice(0, 80);
  draft.meta = { ...draft.meta, inventoryRestocks: [...retained, { key: request.idempotencyKey, fingerprint, batch }] };
  return { batch, events, replayed: false };
}
