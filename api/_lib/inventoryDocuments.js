// Portable inventory document engine. Mirrored in the mobile mock; no I/O.
// Security guidance: validated fields, version checks and one atomic store write.
// Local ASVS requirement files are unavailable; this is not an ASVS certification.
export class DocumentError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const fail = (status, code, message) => { throw new DocumentError(status, code, message); };
const copy = value => JSON.parse(JSON.stringify(value));
const kinds = ['supply', 'customer', 'receipt', 'count'];
const lineKey = line => JSON.stringify([String(line.productId), clean(line.color).toLowerCase(), clean(line.size).toLowerCase()]);
// eslint-disable-next-line no-control-regex -- Strip control characters from plain-text fields.
const clean = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').replace(/[\u0000-\u001f]/g, '') : '';
const text = (value, max, required = false) => {
  if (value !== undefined && typeof value !== 'string') fail(400, 'INVALID_DOCUMENT', 'Revisa los textos del documento.');
  const result = clean(value);
  if (result.length > max || (required && !result)) fail(400, 'INVALID_DOCUMENT', 'Completa los datos obligatorios sin superar el límite de texto.');
  return result;
};
const units = (value, zero = false) => {
  if (!Number.isSafeInteger(value) || value < (zero ? 0 : 1) || value > 999) fail(400, 'INVALID_QUANTITY', 'Escribe una cantidad entera entre 0 y 999; las solicitudes y entradas necesitan al menos una unidad.');
  return value;
};
const validDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + 'T12:00:00Z')) && new Date(value + 'T12:00:00Z').toISOString().slice(0, 10) === value;
const today = now => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
const getVariant = (store, line) => {
  const product = (store.products || []).find(p => String(p.id) === line.productId);
  const variant = product?.variants?.find(v => lineKey({ productId: product.id, color: v.color, size: v.size }) === lineKey(line));
  return { product, variant };
};
function resolveItems(store, raw) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 100) fail(400, 'INVALID_ITEMS', 'Añade entre 1 y 100 combinaciones por documento.');
  const seen = new Set();
  return raw.map(line => {
    const identity = { productId: text(line?.productId, 200, true), color: text(line?.color, 30, true), size: text(line?.size, 20, true) };
    const key = lineKey(identity);
    if (seen.has(key)) fail(400, 'DUPLICATE_VARIANT', 'Esta talla/color ya está añadida. Cambia su cantidad.');
    seen.add(key);
    const { product, variant } = getVariant(store, identity);
    if (!variant) fail(404, 'VARIANT_NOT_FOUND', 'Una prenda, talla o color ya no existe. Revisa el documento.');
    return { ...identity, productName: clean(product.name).slice(0, 160), sku: clean(product.sku).slice(0, 80), color: variant.color, size: variant.size, quantity: units(line.quantity) };
  });
}
function receiptTotals(store, raw) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 30) fail(400, 'INVALID_ITEMS', 'Elige de 1 a 30 modelos para la llegada.');
  const seen = new Set();
  return raw.map(row => {
    const id = text(row?.productId, 200, true);
    if (seen.has(id)) fail(400, 'DUPLICATE_PRODUCT', 'Cada modelo aparece una sola vez en la llegada.');
    seen.add(id);
    const product = (store.products || []).find(entry => String(entry.id) === id);
    // A named receipt line stays private and has no variant until linked to a real product.
    if (row.unlistedName !== undefined) {
      if (product || !/^unlisted-[0-9a-z-]{12,80}$/.test(id)) fail(400, 'INVALID_ITEMS', 'Revisa el modelo sin catalogar.');
      const unlistedName = text(row.unlistedName, 160, true);
      return { productId: id, productName: unlistedName, unlistedName, quantity: units(row.quantity) };
    }
    if (!product) fail(404, 'VARIANT_NOT_FOUND', 'Un modelo de la llegada ya no existe.');
    return { productId: id, productName: clean(product.name).slice(0, 160), sku: clean(product.sku).slice(0, 80), quantity: units(row.quantity) };
  });
}
function receiptItems(store, data, totals) {
  if (!totals) return resolveItems(store, data.items);
  const items = Array.isArray(data.items) && data.items.length === 0 ? [] : resolveItems(store, data.items);
  const quantities = new Map(totals.filter(row => row.unlistedName === undefined).map(row => [row.productId, row.quantity]));
  for (const line of items) {
    const remaining = (quantities.get(line.productId) || 0) - line.quantity;
    if (remaining < 0) fail(400, 'RECEIPT_TOTAL_EXCEEDED', 'Las tallas y colores superan el total recibido de algún modelo.');
    quantities.set(line.productId, remaining);
  }
  return items;
}
function remainingReceipt(doc) {
  if (!doc.modelTotals) return 0;
  return doc.modelTotals.reduce((sum, row) => sum + row.quantity, 0) - doc.items.reduce((sum, row) => sum + row.quantity, 0);
}
function header(data, kind, now) {
  if (!data || typeof data !== 'object') fail(400, 'INVALID_DOCUMENT', 'Completa el documento.');
  const date = data.date;
  if (!validDay(date) || ((kind === 'receipt' || kind === 'count') && date > today(now))) fail(400, 'INVALID_DATE', 'Usa una fecha real; una llegada o conteo no puede ser del futuro.');
  const expectedDate = data.expectedDate || '';
  if (expectedDate && (!validDay(expectedDate) || expectedDate < date)) fail(400, 'INVALID_DATE', 'La fecha prevista debe ser igual o posterior al documento.');
  return { date, expectedDate, partner: text(data.partner, 120, true), reference: text(data.reference, 100), notes: text(data.notes, 500), phone: text(data.phone, 30) };
}
function countItems(store, productIds) {
  if (!Array.isArray(productIds) || productIds.length < 1 || productIds.length > 30 || productIds.some(id => typeof id !== 'string')) fail(400, 'INVALID_ITEMS', 'Elige de 1 a 30 prendas para contar.');
  const products = [...new Set(productIds)].map(id => (store.products || []).find(p => String(p.id) === id));
  if (products.some(p => !p)) fail(404, 'VARIANT_NOT_FOUND', 'Una prenda ya no existe.');
  const lines = products.flatMap(p => (p.variants || []).map(v => ({
    productId: String(p.id), productName: clean(p.name).slice(0,160), sku: clean(p.sku).slice(0,80), color: v.color, size: v.size,
    variantId: String(v.uid || ''), expectedStock: units(Number(v.stock), true), quantity: null, excluded: false,
  })));
  if (!lines.length || lines.length > 500) fail(400, 'COUNT_TOO_LARGE', 'Divide el conteo en grupos de hasta 500 combinaciones.');
  if (new Set(lines.map(lineKey)).size !== lines.length) fail(400, 'DUPLICATE_VARIANT', 'Hay variantes duplicadas. Corrige el catálogo antes de contar.');
  return lines;
}
const receivedByKey = (docs, supplyId) => {
  const result = new Map();
  docs.filter(d => d.kind === 'receipt' && d.linkedId === supplyId && d.status === 'confirmed').forEach(d => d.items.forEach(line => result.set(lineKey(line), (result.get(lineKey(line)) || 0) + line.quantity)));
  return result;
};
function validateReceipt(doc, docs) {
  if (!doc.linkedId) return;
  const supply = docs.find(d => d.id === doc.linkedId && d.kind === 'supply');
  if (!supply || !['pending', 'partial'].includes(supply.status)) fail(409, 'SUPPLY_CLOSED', 'La solicitud no está pendiente o ya fue cerrada.');
  const received = receivedByKey(docs, supply.id);
  for (const line of doc.items) {
    const requested = supply.items.find(item => lineKey(item) === lineKey(line));
    if (!requested || line.quantity > requested.quantity - (received.get(lineKey(line)) || 0)) fail(409, 'OVER_RECEIPT', 'La entrega supera lo pendiente o incluye una variante no solicitada.');
  }
}
function normalizedCommand(raw) {
  if (!raw || raw.protocol !== 1 || typeof raw.key !== 'string' || !/^op-\d{13}-[a-z0-9]{12,40}$/.test(raw.key)) fail(400, 'INVALID_OPERATION', 'La operación no tiene una identificación válida.');
  if (!['create', 'update', 'confirm', 'cancel', 'rebase', 'ready', 'complete', 'payment', 'refund', 'amend-total', 'archive', 'restore'].includes(raw.action)) fail(400, 'INVALID_OPERATION', 'Acción no válida.');
  if (raw.documentId !== undefined && (typeof raw.documentId !== 'string' || !/^doc-\d{13}-[a-z0-9]{12,40}$/.test(raw.documentId))) fail(400, 'INVALID_DOCUMENT', 'Documento no válido.');
  return { protocol: 1, key: raw.key, action: raw.action, documentId: raw.documentId || '', revision: raw.revision ?? null, data: raw.data ?? null };
}
function canonical(value, depth = 0) {
  if (depth > 12) fail(400, 'INVALID_OPERATION', 'La operación contiene demasiados niveles.');
  if (Array.isArray(value)) { if (value.length > 1000) fail(400, 'INVALID_OPERATION', 'La operación es demasiado grande.'); return '[' + value.map(entry => canonical(entry, depth + 1)).join(',') + ']'; }
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k], depth + 1)).join(',') + '}';
  return JSON.stringify(value);
}
const paidCents = doc => (doc.payments || []).reduce((sum, payment) => sum + (payment.type === 'refund' ? -payment.amountCents : payment.amountCents), 0);
function moneyCents(value) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 100000000) fail(400, 'INVALID_AMOUNT', 'Usa un importe válido de hasta un millón, con dos decimales.');
  return value;
}
export function commitDocumentOperation(store, raw, options = {}) {
  const now = options.now ?? Date.now();
  const actor = clean(options.actor || 'Administrador').slice(0, 120);
  const command = normalizedCommand(raw);
  const encoded = canonical(command);
  if (encoded.length > 90000) fail(413, 'OPERATION_TOO_LARGE', 'Divide el documento en grupos más pequeños.');
  const fingerprint = options.hash ? options.hash(encoded) : encoded; // mock keeps the canonical string; server uses SHA-256
  const docs = copy(store.meta?.inventoryDocuments || []);
  const prior = docs.find(d => d.changes?.some(c => c.key === command.key));
  if (prior) {
    if (prior.changes.find(c => c.key === command.key).fingerprint !== fingerprint) fail(409, 'OPERATION_KEY_CONFLICT', 'La identificación pertenece a otra operación. Comprueba el documento original.');
    return { document: publicDocument(prior, docs), replayed: true, events: [] };
  }
  const keyTime = Number(command.key.split('-')[1]);
  if (keyTime > now + 300000 || now - keyTime > 14 * 86400000) fail(409, 'OPERATION_EXPIRED', 'Operación demasiado antigua. Revisa el archivo antes de crear otra.');
  const data = command.data;
  let doc;
  const products = copy(store.products || []);
  const working = { products };
  const timestamp = new Date(now).toISOString();
  if (command.action === 'create') {
    if (!kinds.includes(data?.kind)) fail(400, 'INVALID_DOCUMENT', 'Elige el tipo de documento.');
    if (docs.length >= 1000) fail(409, 'ARCHIVE_CAPACITY', 'El archivo llegó a su capacidad. No se borró ningún registro; solicita ampliar o exportar el archivo.');
    const kind = data.kind;
    const base = header(data, kind, now);
    const totals = kind === 'receipt' && data.modelTotals !== undefined ? receiptTotals(working, data.modelTotals) : undefined;
    if (totals && data.linkedId) fail(400, 'INVALID_DOCUMENT', 'Para una entrega vinculada, indica las tallas y colores solicitados.');
    const prefix = { supply: 'SOL', customer: 'ENC', receipt: 'REC', count: 'INV' }[kind];
    doc = { id: 'doc-' + command.key.slice(3), kind, code: prefix + '-' + base.date.replace(/-/g, '') + '-' + String(docs.length + 1).padStart(4, '0'),
      ...base, linkedId: kind === 'receipt' ? text(data.linkedId, 100) : '', status: 'draft', revision: 0, createdAt: timestamp, updatedAt: timestamp, createdBy: actor,
      items: kind === 'count' ? countItems(working, data.productIds) : kind === 'receipt' ? receiptItems(working, data, totals) : resolveItems(working, data.items),
      ...(totals ? { modelTotals: totals } : {}), changes: [] };
    if (kind === 'customer') { doc.agreedTotalCents = moneyCents(data.agreedTotalCents); doc.payments = []; }
    docs.push(doc);
  } else {
    doc = docs.find(d => d.id === command.documentId);
    if (!doc) fail(404, 'DOCUMENT_NOT_FOUND', 'El documento ya no está disponible.');
    if (!Number.isSafeInteger(command.revision) || command.revision !== doc.revision) fail(409, 'DOCUMENT_VERSION_CONFLICT', 'Otra persona actualizó este documento. Recarga antes de continuar.');
    if (doc.changes.length >= 200) fail(409, 'ARCHIVE_CAPACITY', 'Este documento alcanzó el límite de revisiones; conserva el original y crea uno nuevo.');
    if (doc.archived && command.action !== 'restore') fail(409, 'DOCUMENT_LOCKED', 'Restaura el documento para volver a modificarlo.');
    if (command.action === 'archive' || command.action === 'restore') {
      if (doc.kind === 'customer' && command.action === 'archive' && !['completed', 'cancelled'].includes(doc.status) && paidCents(doc) > 0) {
        fail(409, 'DOCUMENT_LOCKED', 'Resuelve los abonos pendientes antes de archivar el encargo.');
      }
      doc.archived = command.action === 'archive';
    } else if (command.action === 'update') {
      if (doc.status !== 'draft') fail(409, 'DOCUMENT_LOCKED', 'Solo los borradores se pueden editar. Conserva el documento confirmado.');
      Object.assign(doc, header(data, doc.kind, now));
      if (doc.kind === 'count') {
        if (!Array.isArray(data.items) || data.items.length !== doc.items.length) fail(400, 'INVALID_ITEMS', 'El conteo debe conservar sus combinaciones.');
        const counted = new Map();
        for (const line of data.items) {
          const key = lineKey(line);
          if (counted.has(key)) fail(400, 'DUPLICATE_VARIANT', 'Una variante aparece dos veces.');
          counted.set(key, line.quantity === null ? null : units(line.quantity, true));
        }
        doc.items.forEach(line => { if (!counted.has(lineKey(line))) fail(400, 'INVALID_ITEMS', 'El conteo tiene combinaciones distintas.'); line.quantity = line.excluded ? null : counted.get(lineKey(line)); });
      } else {
        if (doc.kind === 'receipt') {
          if (doc.modelTotals && data.modelTotals !== undefined) doc.modelTotals = receiptTotals(working, data.modelTotals);
          doc.items = receiptItems(working, data, doc.modelTotals);
        } else {
          doc.items = resolveItems(working, data.items);
        }
        if (doc.kind === 'customer') doc.agreedTotalCents = moneyCents(data.agreedTotalCents);
      }
    } else if (['payment', 'refund', 'amend-total'].includes(command.action)) {
      if (doc.kind !== 'customer' || doc.status === 'draft' || (command.action !== 'refund' && !['pending', 'ready'].includes(doc.status))) fail(409, 'DOCUMENT_LOCKED', 'Esta operación no está disponible en el estado actual del encargo.');
      const amount = moneyCents(data?.amountCents);
      const net = paidCents(doc);
      if (command.action === 'amend-total') {
        if (amount < net) fail(409, 'AMOUNT_BELOW_PAYMENTS', 'El total no puede ser inferior a los abonos netos. Registra primero una devolución real si corresponde.');
        doc.agreedTotalCents = amount;
      } else {
        if (amount <= 0 || (command.action === 'payment' ? amount > doc.agreedTotalCents - net : amount > net)) fail(400, 'INVALID_AMOUNT', 'El abono supera el saldo o la devolución supera lo abonado.');
        if (!['cash', 'transfer', 'card_link'].includes(data?.method) || !validDay(data?.date) || data.date > today(now)) fail(400, 'INVALID_PAYMENT', 'Revisa fecha y método del pago.');
        doc.payments.push({ id: command.key, type: command.action, amountCents: amount, method: data.method, date: data.date, reference: text(data.reference, 100), recordedAt: timestamp, actor });
      }
    } else if (command.action === 'rebase') {
      if (doc.kind !== 'count' || doc.status !== 'draft') fail(409, 'DOCUMENT_LOCKED', 'Solo puedes actualizar un conteo en borrador.');
      doc.items.forEach(line => {
        const { variant } = getVariant(working, line);
        if (!variant || String(variant.uid || '') !== line.variantId) { line.excluded = true; line.quantity = null; return; }
        const stock = units(Number(variant.stock), true);
        if (line.expectedStock !== stock) { line.expectedStock = stock; line.quantity = null; }
      });
    } else if (command.action === 'cancel') {
      if (!['draft', 'pending', 'partial', 'ready'].includes(doc.status) || (['receipt', 'count'].includes(doc.kind) && doc.status !== 'draft')) fail(409, 'DOCUMENT_LOCKED', 'Una recepción o conteo confirmado no se elimina. Registra una corrección de stock con motivo.');
      doc.status = 'cancelled';
    } else if (command.action === 'ready' || command.action === 'complete') {
      if (doc.kind !== 'customer' || !['pending', 'ready'].includes(doc.status)) fail(409, 'DOCUMENT_LOCKED', 'El encargo no está pendiente.');
      if (command.action === 'complete' && paidCents(doc) !== doc.agreedTotalCents) fail(409, 'BALANCE_PENDING', 'Queda saldo pendiente. Registra el pago real antes de cerrar el encargo.');
      doc.status = command.action === 'ready' ? 'ready' : 'completed';
    } else if (command.action === 'confirm') {
      if (doc.status !== 'draft') fail(409, 'DOCUMENT_LOCKED', 'El documento ya fue confirmado o cancelado.');
      if (doc.kind === 'supply' || doc.kind === 'customer') doc.status = 'pending';
      else if (doc.kind === 'receipt') {
        if (remainingReceipt(doc) > 0) fail(400, 'RECEIPT_NOT_CLASSIFIED', 'Completa el reparto de todas las unidades por color y talla antes de sumarlas al stock.');
        validateReceipt(doc, docs);
        doc.status = 'confirmed';
      }
      else {
        const active = doc.items.filter(line => !line.excluded);
        if (!active.length || active.some(line => line.quantity === null)) fail(400, 'COUNT_INCOMPLETE', 'Cuenta todas las combinaciones activas. Una casilla vacía no equivale a cero.');
        doc.status = 'confirmed';
      }
    }
  }
  const events = [];
  if (command.action === 'confirm' && ['receipt', 'count'].includes(doc.kind)) {
    const reserved = new Set((store.checkoutReservations || []).flatMap(reservation =>
      reservation.items.map(item => lineKey({ productId: item.id, color: item.color, size: item.size }))));
    for (const line of doc.items.filter(item => !item.excluded)) {
      const { product, variant } = getVariant(working, line);
      if (!variant) fail(404, 'VARIANT_NOT_FOUND', 'Una variante ya no existe. Revisa el documento sin modificar el stock.');
      const before = units(Number(variant.stock), true);
      if (doc.kind === 'count' && reserved.has(lineKey(line))) fail(409, 'COUNT_RESERVATION_ACTIVE', 'Hay una compra web en curso para una talla del conteo. Espera a que termine y vuelve a revisar el stock antes de aplicar.');
      if (doc.kind === 'count' && (String(variant.uid || '') !== line.variantId || before !== line.expectedStock)) fail(409, 'COUNT_STALE', 'El stock cambió durante el conteo. Revisa los cambios y vuelve a contar las casillas afectadas.');
      const after = doc.kind === 'count' ? line.quantity : before + line.quantity;
      units(after, true);
      variant.stock = after;
      line.appliedPrevious = before; line.appliedNext = after;
      if (after !== before) events.push({ id: doc.id + '-' + events.length, documentId: doc.id, productId: line.productId, productName: line.productName, color: line.color, size: line.size, delta: after - before, previousStock: before, nextStock: after, reason: doc.code + ': ' + (doc.kind === 'count' ? 'Conteo físico' : 'Recepción de mercadería'), source: 'admin', actor, status: 'active', createdAt: timestamp });
      product.stockBySize = Object.fromEntries([...new Set(product.variants.map(v => v.size))].map(size => [size, product.variants.filter(v => v.size === size).reduce((sum, v) => sum + Number(v.stock), 0)]));
    }
    if (doc.kind === 'receipt' && doc.linkedId) {
      const parent = docs.find(d => d.id === doc.linkedId);
      if (parent.changes.length >= 200) fail(409, 'ARCHIVE_CAPACITY', 'La solicitud tiene demasiadas entregas registradas; conserva su archivo.');
      const received = receivedByKey(docs, parent.id);
      parent.status = parent.items.every(line => (received.get(lineKey(line)) || 0) >= line.quantity) ? 'completed' : 'partial';
      parent.revision++; parent.updatedAt = timestamp;
      parent.changes.push({ action: 'delivery', date: timestamp, actor, documentId: doc.id });
    }
  }
  doc.revision++; doc.updatedAt = timestamp;
  doc.changes.push({ key: command.key, fingerprint, action: command.action, date: timestamp, actor });
  if (JSON.stringify(docs).length > 600000) fail(409, 'ARCHIVE_CAPACITY', 'El archivo alcanzó el límite seguro. No se borró ni modificó ningún documento; solicita ampliación.');
  store.meta = { ...store.meta, inventoryDocuments: docs };
  store.products = products;
  if (events.length) store.physicalStockEvents = [...events, ...(store.physicalStockEvents || [])].slice(0, 80);
  return { document: publicDocument(doc, docs), replayed: false, events };
}
export function publicDocument(doc, docs = []) {
  const result = copy(doc);
  if (doc.modelTotals) result.unclassifiedUnits = remainingReceipt(doc);
  result.changes = (doc.changes || []).map(({ fingerprint: _fingerprint, key: _key, ...entry }) => entry);
  if (doc.kind === 'customer') {
    result.paidCents = paidCents(doc);
    result.balanceCents = ['cancelled', 'completed'].includes(doc.status) ? 0 : doc.agreedTotalCents - result.paidCents;
    result.unresolvedPaymentCents = doc.status === 'cancelled' ? result.paidCents : 0;
  }
  if (doc.kind === 'supply') {
    const received = receivedByKey(docs, doc.id);
    result.items = result.items.map(line => ({ ...line, received: received.get(lineKey(line)) || 0 }));
  }
  return result;
}
export function listDocuments(store, query = {}) {
  const docs = store.meta?.inventoryDocuments || [];
  if (query.id) {
    const doc = docs.find(d => d.id === query.id);
    if (!doc) fail(404, 'DOCUMENT_NOT_FOUND', 'Documento no encontrado.');
    return { protocol: 1, document: publicDocument(doc, docs) };
  }
  if (query.kind && !kinds.includes(query.kind)) fail(400, 'INVALID_DOCUMENT', 'Tipo de documento inválido.');
  const search = text(query.q, 160).toLowerCase();
  if ((query.from && !validDay(query.from)) || (query.to && !validDay(query.to)) || (query.from && query.to && query.from > query.to)) fail(400, 'INVALID_DATE', 'Revisa el período de fechas del archivo.');
  if (query.archived !== undefined && query.archived !== '1') fail(400, 'INVALID_DOCUMENT', 'Vista de archivo inválida.');
  const rows = docs.filter(d => Boolean(d.archived) === (query.archived === '1') && (!query.kind || d.kind === query.kind) && (!query.from || d.date >= query.from) && (!query.to || d.date <= query.to) && (!search || [d.code, d.partner, d.reference, ...d.items.flatMap(line => [line.productName, line.sku, line.color, line.size]), ...(d.modelTotals || []).flatMap(row => [row.productName, row.sku])].join(' ').toLowerCase().includes(search)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
  const after = query.cursor ? rows.findIndex(d => d.id === query.cursor) : -1;
  if (query.cursor && after < 0) fail(400, 'INVALID_CURSOR', 'Vuelve a cargar el archivo desde el inicio.');
  const page = rows.slice(after + 1, after + 26);
  return { protocol: 1, capabilities: { namedReceipts: true, customerArchive: true, documentArchive: true }, nextCursor: after + 26 < rows.length ? page[page.length - 1]?.id || null : null, total: rows.length,
    documents: page.map(d => {
      const summary = { id: d.id, kind: d.kind, code: d.code, date: d.date, partner: d.partner, status: d.status, ...(d.archived ? { archived: true } : {}), revision: d.revision, updatedAt: d.updatedAt, createdAt: d.createdAt, totalUnits: (d.modelTotals || d.items).reduce((sum, line) => sum + (line.quantity || 0), 0), unclassifiedUnits: remainingReceipt(d), lineCount: d.items.length, counted: d.items.filter(line => line.quantity !== null && !line.excluded).length };
      if (d.kind !== 'customer') return summary;
      // Keep the same authenticated list projection without exposing payment references.
      const paid = paidCents(d);
      return {
        ...summary,
        productNames: [...new Set(d.items.map(line => line.productName).filter(Boolean))].slice(0, 2),
        paidCents: paid,
        balanceCents: ['cancelled', 'completed'].includes(d.status) ? 0 : Math.max(0, (d.agreedTotalCents || 0) - paid),
        unresolvedPaymentCents: d.status === 'cancelled' ? paid : 0,
      };
    }) };
}

/** Preserve quick restocks as permanent receipt documents, not only retry receipts. */
export function recordQuickReceipt(store, request, batch, events, actor = 'Administrador') {
  const docs = store.meta?.inventoryDocuments || [];
  const id = 'doc-' + request.idempotencyKey.slice(8) + 'qs';
  if (docs.some(doc => doc.id === id)) return;
  const receipt = {
    id, kind: 'receipt', code: 'REC-' + today(Date.parse(batch.createdAt)).replace(/-/g,'') + '-' + String(docs.length + 1).padStart(4, '0'),
    date: today(Date.parse(batch.createdAt)), expectedDate: '', partner: 'Reposición rápida', reference: batch.id, notes: request.reason, phone: '', linkedId: '',
    status: 'confirmed', revision: 1, createdAt: batch.createdAt, updatedAt: batch.createdAt, createdBy: actor,
    items: events.map(event => ({ productId: event.productId, productName: event.productName, sku: '', color: event.color, size: event.size, quantity: event.delta, appliedPrevious: event.previousStock, appliedNext: event.nextStock })),
    changes: [{ action: 'confirm', date: batch.createdAt, actor }],
  };
  const next = [...docs, receipt];
  if (next.length > 1000 || JSON.stringify(next).length > 600000) fail(409, 'ARCHIVE_CAPACITY', 'El archivo de recepciones alcanzó su capacidad. No se aplicó la reposición; solicita ampliar o exportar el archivo.');
  store.meta = { ...store.meta, inventoryDocuments: next };
}
