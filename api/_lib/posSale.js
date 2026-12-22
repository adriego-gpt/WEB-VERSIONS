import crypto from 'node:crypto';
import { normalizeLine } from './security.js';

const variantKey = line => JSON.stringify([line.productId, line.color.toLowerCase(), line.size.toLowerCase()]);
export function sanitizePosSalePayload(body = {}) {
  const source = Object.hasOwn(body, 'items') ? body.items : [body];
  if (!Array.isArray(source) || !source.length || source.length > 25) return { ok: false, message: 'Agrega entre 1 y 25 artículos a la venta.' };
  const items = new Map();
  for (const raw of source) {
    if (!raw || typeof raw.productId !== 'string' || typeof raw.color !== 'string' || typeof raw.size !== 'string') return { ok: false, message: 'Revisa producto, color y talla.' };
    const line = { productId: raw.productId.trim(), color: normalizeLine(raw.color), size: normalizeLine(raw.size), quantity: raw.quantity };
    if (Object.hasOwn(raw, 'salePrice')) {
      if (typeof raw.salePrice !== 'number' || !Number.isFinite(raw.salePrice) || raw.salePrice < 0.01 || raw.salePrice > 1000000 || Math.abs(raw.salePrice * 100 - Math.round(raw.salePrice * 100)) >= 0.000001) return { ok: false, message: 'El precio de venta debe ser mayor que cero y tener máximo dos decimales.' };
      line.salePrice = raw.salePrice;
    }
    if (!line.productId || line.productId.length > 200 || !line.color || line.color.length > 30 || !line.size || line.size.length > 20 || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 25) return { ok: false, message: 'Revisa las cantidades: de 1 a 25 unidades enteras por variante.' };
    const key = variantKey(line);
    if (items.has(key) && items.get(key).salePrice !== line.salePrice) return { ok: false, message: 'Usa un solo precio para cada talla y color en esta venta.' };
    line.quantity += items.get(key)?.quantity || 0;
    if (line.quantity > 25) return { ok: false, message: 'Máximo 25 unidades de una misma variante por venta.' };
    items.set(key, line);
  }
  const paymentMethod = ['cash', 'transfer', 'card_link'].includes(body.paymentMethod) ? body.paymentMethod : '';
  const deliveryType = ['pickup', 'delivery'].includes(body.deliveryType) ? body.deliveryType : '';
  const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '';
  if (!paymentMethod || !deliveryType || (Object.hasOwn(body, 'items') && !idempotencyKey) || (idempotencyKey && !/^[a-zA-Z0-9_-]{12,120}$/.test(idempotencyKey))) return { ok: false, message: 'Revisa pago, entrega e identificador de la venta.' };
  const customerName = normalizeLine(body.customerName || 'Cliente mostrador').slice(0, 120) || 'Cliente mostrador';
  const customerPhone = normalizeLine(body.customerPhone || '').slice(0, 30);
  const deliveryAddress = normalizeLine(body.deliveryAddress || '').slice(0, 300);
  if (deliveryType === 'delivery' && !deliveryAddress) return { ok: false, message: 'Indica la dirección para el envío a domicilio.' };
  return { ok: true, value: { items: [...items.values()], paymentMethod, deliveryType, customerName, customerPhone, deliveryAddress, idempotencyKey } };
}

const requestFingerprint = sale => JSON.stringify({
  items: sale.items.map(line => ({ ...line, color: line.color.toLowerCase(), size: line.size.toLowerCase() })).sort((a,b) => variantKey(a).localeCompare(variantKey(b))),
  paymentMethod: sale.paymentMethod, deliveryType: sale.deliveryType,
  customerName: sale.customerName, customerPhone: sale.customerPhone || '',
  deliveryAddress: sale.deliveryType === 'delivery' ? sale.deliveryAddress : '',
});

// OWASP Transaction Authorization / Business Logic: only authenticated admins
// may explicitly negotiate salePrice; never trust legacy price/total fields.
// validate the whole basket inside updateStore's lock before mutating any item.
export function commitPosSale(draft, sale, rebuildStock) {
  const existing = sale.idempotencyKey ? (draft.orders || []).find(o => o.idempotencyKey === sale.idempotencyKey) : null;
  if (existing) {
    const oldRequest = { ...existing, items: (existing.items || []).map(item => ({ productId: item.id, color: item.color, size: item.size, quantity: item.quantity, ...(Object.hasOwn(item, 'salePrice') ? { salePrice: item.salePrice } : {}) })) };
    if (requestFingerprint(oldRequest) !== requestFingerprint(sale)) return { error: { status: 409, code: 'POS_IDEMPOTENCY_CONFLICT', message: 'Este identificador ya corresponde a otra venta. Revisa el pedido antes de registrar uno nuevo.' } };
    return { order: existing, events: [], replayed: true };
  }
  const resolved = [];
  for (const line of sale.items) {
    const product = (draft.products || []).find(p => String(p.id) === line.productId);
    const variant = product?.variants?.find(v => normalizeLine(v.color).toLowerCase() === line.color.toLowerCase() && normalizeLine(v.size).toLowerCase() === line.size.toLowerCase());
    if (!product || !variant) return { error: { status: 404, code: 'VARIANT_NOT_FOUND', message: 'Una variante seleccionada ya no está disponible.' } };
    const stock = Number(variant.stock);
    if (!Number.isSafeInteger(stock) || stock < line.quantity) return { error: { status: 400, code: 'INSUFFICIENT_STOCK', message: `Stock insuficiente para ${product.name} (${variant.color}/${variant.size}). Disponible: ${Math.max(0, stock || 0)}.` } };
    const price = Number(product.price);
    if (!Number.isFinite(price) || price < 0 || price > 1000000) return { error: { status: 400, code: 'INVALID_POS_PRICE', message: `Revisa el precio de ${product.name}.` } };
    resolved.push({ product, variant, line, stock, catalogPrice: Math.round(price * 100) / 100, price: line.salePrice ?? Math.round(price * 100) / 100 });
  }
  const nowIso = new Date().toISOString();
  const total = resolved.reduce((sum, r) => sum + Math.round(r.price * 100) * r.line.quantity, 0) / 100;
  const discountAmount = resolved.reduce((sum, r) => sum + Math.max(0, Math.round(r.catalogPrice * 100) - Math.round(r.price * 100)) * r.line.quantity, 0) / 100;
  const paymentMethodLabel = sale.paymentMethod === 'cash' ? 'Efectivo' : sale.paymentMethod === 'transfer' ? 'Transferencia bancaria' : 'Tarjeta Débito / Crédito';
  const deliveryLabel = sale.deliveryType === 'pickup' ? 'Retiro en tienda' : 'Envío a domicilio';
  const order = {
    id: `pos-${crypto.randomUUID()}`, code: `ADR-POS-${crypto.randomUUID().replace(/-/g, '').slice(0,8).toUpperCase()}`,
    ...(sale.idempotencyKey ? { idempotencyKey: sale.idempotencyKey } : {}),
    createdAt: nowIso, status: sale.deliveryType === 'pickup' ? 'Entregado' : 'Confirmado',
    customerName: sale.customerName, customerPhone: sale.customerPhone,
    deliveryType: sale.deliveryType, deliveryLabel, deliveryFullName: sale.customerName,
    deliveryAddress: sale.deliveryType === 'pickup' ? 'Tienda física Adriego' : sale.deliveryAddress,
    paymentMethod: sale.paymentMethod, paymentMethodLabel,
    paymentBaseTotal: total, paymentFeePercent: 0, paymentFeeAmount: 0,
    items: resolved.map(({ product, variant, line, price, catalogPrice }) => ({ key: variantKey(line), id: String(product.id), name: product.name, color: variant.color, size: variant.size, quantity: line.quantity, price, catalogPrice, ...(line.salePrice !== undefined ? { salePrice: line.salePrice } : {}), image: product.imagesByColor?.[variant.color]?.[0] || Object.values(product.imagesByColor || {})[0]?.[0] || '' })),
    itemCount: resolved.reduce((sum,r) => sum + r.line.quantity, 0), subtotal: (Math.round(total * 100) + Math.round(discountAmount * 100)) / 100, total,
    discountAmount, shippingCost: 0, shippingLabel: deliveryLabel,
    internalNote: `Venta física registrada en mostrador. Pago: ${paymentMethodLabel}.${resolved.some(r => r.line.salePrice !== undefined) ? ' Precio acordado por el administrador; no modifica el catálogo.' : ''}`,
    stockReservation: { state: 'reserved', reservedAt: nowIso, releasedAt: '', lastSyncAt: nowIso, lastAction: 'pos-sale', version: 1 },
  };
  const events = resolved.map(({ product, variant, line, stock }) => {
    variant.stock = stock - line.quantity;
    return { id: `pos-stock-${crypto.randomUUID()}`, productId: String(product.id), productName: product.name, color: variant.color, size: variant.size, delta: -line.quantity, previousStock: stock, nextStock: variant.stock, reason: `Venta física POS (${sale.customerName})`, source: 'admin', status: 'active', createdAt: nowIso };
  });
  for (const product of new Set(resolved.map(r => r.product))) product.stockBySize = rebuildStock(product);
  draft.orders = [order, ...(Array.isArray(draft.orders) ? draft.orders : [])];
  draft.physicalStockEvents = [...events, ...(Array.isArray(draft.physicalStockEvents) ? draft.physicalStockEvents : [])].slice(0, 80);
  return { order, events, replayed: false };
}
