import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import fs from 'node:fs';
import { commitDocumentOperation, listDocuments, recordQuickReceipt } from '../../api/_lib/inventoryDocuments.js';
const now = Date.parse('2026-11-13T15:00:00Z');
let sequence = 0;
const key = () => `op-${now}-${(++sequence).toString(36).padStart(16, 'a')}`;
const opts = { now, actor: 'Prueba', hash: value => crypto.createHash('sha256').update(value).digest('hex') };
const createStore = () => ({ products: [{ id: 'a', name: 'Abrigo', sku: 'A', variants: [{ uid: 'a-m', color: 'Negro', size: 'M', stock: 4 }, { uid: 'a-l', color: 'Rojo', size: 'L', stock: 2 }], stockBySize: { M: 4, L: 2 } }], meta: {}, physicalStockEvents: [] });
const line = (quantity = 3, color = 'Negro', size = 'M') => ({ productId: 'a', color, size, quantity });
const payload = (kind, extra = {}) => ({ kind, date: '2026-11-13', partner: 'Taller o clienta', items: [line()], ...extra });
const create = (store, kind, extra) => commitDocumentOperation(store, { protocol: 1, key: key(), action: 'create', data: payload(kind, extra) }, opts).document;
const change = (store, doc, action, data) => commitDocumentOperation(store, { protocol: 1, key: key(), action, documentId: doc.id, revision: doc.revision, ...(data ? { data } : {}) }, opts).document;

test('solicitud y recepción parcial: no reservar, sumar solo al confirmar, reintentar sin duplicar', () => {
  const store = createStore(); const initial = structuredClone(store.products);
  let supply = create(store, 'supply'); supply = change(store, supply, 'confirm');
  assert.deepEqual(store.products, initial);
  let receipt = create(store, 'receipt', { linkedId: supply.id, items: [line(2)] });
  assert.deepEqual(store.products, initial, 'Un borrador de llegada no suma stock');
  const request = { protocol: 1, key: key(), action: 'confirm', documentId: receipt.id, revision: receipt.revision };
  const saved = commitDocumentOperation(store, request, opts);
  assert.equal(store.products[0].variants[0].stock, 6);
  assert.equal(listDocuments(store, { id: supply.id }).document.status, 'partial');
  assert.equal(listDocuments(store, { id: supply.id }).document.items[0].received, 2);
  assert.equal(commitDocumentOperation(store, request, opts).replayed, true);
  assert.equal(store.products[0].variants[0].stock, 6);
  assert.throws(() => commitDocumentOperation(store, { ...request, action: 'cancel' }, opts), { code: 'OPERATION_KEY_CONFLICT' });
  receipt = create(store, 'receipt', { linkedId: supply.id, items: [line(2)] });
  const before = structuredClone(store);
  assert.throws(() => change(store, receipt, 'confirm'), { code: 'OVER_RECEIPT' });
  assert.deepEqual(store, before);
  receipt = change(store, receipt, 'update', payload('receipt', { linkedId: supply.id, items: [line(1)] }));
  change(store, receipt, 'confirm');
  assert.equal(store.products[0].variants[0].stock, 7);
  supply = listDocuments(store, { id: supply.id }).document;
  assert.equal(supply.status, 'completed'); assert.equal(supply.items[0].received, 3);
  assert.equal(store.physicalStockEvents.length, 2);
  assert.equal(saved.document.items[0].appliedNext, 6);
});

test('conteo: vacío distinto de cero, ventas concurrentes, recontar y aplicar sin sobrescritura', () => {
  const store = createStore(); let count = create(store, 'count', { productIds: ['a'] });
  assert.ok(count.items.every(item => item.quantity === null));
  assert.throws(() => change(store, count, 'confirm'), { code: 'COUNT_INCOMPLETE' });
  count = change(store, count, 'update', payload('count', { items: count.items.map(item => ({ ...item, quantity: item.size === 'M' ? 3 : 0 })) }));
  store.products[0].variants[0].stock = 3;
  const before = structuredClone(store);
  assert.throws(() => change(store, count, 'confirm'), { code: 'COUNT_STALE' });
  assert.deepEqual(store, before, 'No cambia ni la otra variante si hay conflicto');
  count = change(store, count, 'rebase');
  assert.equal(count.items[0].quantity, null); assert.equal(count.items[0].expectedStock, 3); assert.equal(count.items[1].quantity, 0);
  count = change(store, count, 'update', payload('count', { items: count.items.map(item => ({ ...item, quantity: item.quantity ?? 2, expectedStock: 999 })) }));
  assert.equal(count.items[0].expectedStock, 3, 'No acepta un baseline falsificado del cliente');
  store.checkoutReservations = [{ items: [{ id: 'a', color: 'Negro', size: 'M', quantity: 1 }] }];
  assert.throws(() => change(store, count, 'confirm'), { code: 'COUNT_RESERVATION_ACTIVE' });
  assert.equal(store.products[0].variants[0].stock, 3);
  store.checkoutReservations = [];
  count = change(store, count, 'confirm');
  assert.deepEqual(store.products[0].variants.map(item => item.stock), [2, 0]);
  assert.deepEqual(store.products[0].stockBySize, { M: 2, L: 0 });
  assert.throws(() => change(store, count, 'cancel'), { code: 'DOCUMENT_LOCKED' });
});

test('recepción por modelo: conservar la llegada, retomar clasificación y sumar las 28 unidades una sola vez', () => {
  const store = createStore();
  const initial = structuredClone(store.products);
  const modelTotals = [{ productId: 'a', quantity: 28 }];
  let receipt = create(store, 'receipt', { date: '2026-11-12', modelTotals, items: [] });
  const summary = listDocuments(store, { kind: 'receipt', from: '2026-11-12', q: 'Abrigo' }).documents[0];
  assert.equal(summary.totalUnits, 28);
  assert.equal(summary.unclassifiedUnits, 28);
  assert.deepEqual(store.products, initial);
  assert.throws(() => change(store, receipt, 'confirm'), { code: 'RECEIPT_NOT_CLASSIFIED' });
  const update = items => payload('receipt', { date: receipt.date, modelTotals, items });
  assert.throws(() => change(store, receipt, 'update', update([line(29)])), { code: 'RECEIPT_TOTAL_EXCEEDED' });
  receipt = change(store, receipt, 'update', update([line(14)]));
  assert.equal(receipt.unclassifiedUnits, 14);
  assert.equal(listDocuments(store, { id: receipt.id }).document.modelTotals[0].quantity, 28);
  assert.deepEqual(store.products, initial);
  const oldRevision = receipt;
  receipt = change(store, receipt, 'update', update([line(14), line(14, 'Rojo', 'L')]));
  assert.throws(() => change(store, oldRevision, 'update', update([])), { code: 'DOCUMENT_VERSION_CONFLICT' });
  assert.equal(receipt.unclassifiedUnits, 0);
  const confirm = { protocol: 1, key: key(), action: 'confirm', documentId: receipt.id, revision: receipt.revision };
  commitDocumentOperation(store, confirm, opts);
  assert.equal(commitDocumentOperation(store, confirm, opts).replayed, true);
  assert.deepEqual(store.products[0].variants.map(variant => variant.stock), [18, 16]);
  assert.equal(store.physicalStockEvents.reduce((sum, event) => sum + event.delta, 0), 28);
  assert.equal(listDocuments(store, { id: receipt.id }).document.date, '2026-11-12');
});

test('encargos: abonos exactos, saldo, rechazo de exceso, devolución auditada, cancelación sin deuda inventada', () => {
  const store = createStore(); const before = structuredClone(store.products);
  let doc = create(store, 'customer', { agreedTotalCents: 3700 }); doc = change(store, doc, 'confirm');
  const payment = { protocol: 1, key: key(), action: 'payment', documentId: doc.id, revision: doc.revision, data: { amountCents: 1001, method: 'transfer', date: '2026-11-13', reference: 'Banco 001' } };
  doc = commitDocumentOperation(store, payment, opts).document;
  assert.equal(doc.paidCents, 1001); assert.equal(doc.balanceCents, 2699);
  const [summary] = listDocuments(store, { kind: 'customer' }).documents;
  assert.equal(summary.paidCents, 1001);
  assert.equal(summary.balanceCents, 2699);
  assert.deepEqual(summary.productNames, [doc.items[0].productName]);
  assert.equal(summary.payments, undefined);
  assert.equal(commitDocumentOperation(store, payment, opts).document.payments.length, 1);
  assert.throws(() => change(store, doc, 'complete'), { code: 'BALANCE_PENDING' });
  assert.throws(() => change(store, doc, 'payment', { ...payment.data, amountCents: 2700 }), { code: 'INVALID_AMOUNT' });
  assert.throws(() => change(store, doc, 'amend-total', { amountCents: 900 }), { code: 'AMOUNT_BELOW_PAYMENTS' });
  doc = change(store, doc, 'refund', { ...payment.data, amountCents: 1 });
  assert.equal(doc.paidCents, 1000); assert.equal(doc.payments.length, 2);
  doc = change(store, doc, 'cancel');
  assert.equal(doc.balanceCents, 0); assert.equal(doc.unresolvedPaymentCents, 1000);
  doc = change(store, doc, 'refund', { ...payment.data, amountCents: 1000 });
  assert.equal(doc.paidCents, 0); assert.equal(doc.payments.length, 3);
  assert.throws(() => change(store, doc, 'refund', { ...payment.data, amountCents: 1 }), { code: 'INVALID_AMOUNT' });
  assert.deepEqual(store.products, before, 'Un encargo o abono nunca mueve existencias');
});

test('una llegada por nombre se vincula y clasifica después sin crear productos ni mover stock antes de confirmar', () => {
  const store = createStore();
  const initial = structuredClone(store.products);
  const pending = { productId: 'unlisted-20261113-abc123', unlistedName: 'Abrigo nuevo', quantity: 28 };
  let receipt = create(store, 'receipt', { items: [], modelTotals: [pending] });
  assert.equal(receipt.modelTotals[0].productName, 'Abrigo nuevo');
  assert.equal(receipt.unclassifiedUnits, 28);
  assert.equal(listDocuments(store, { kind: 'receipt', q: 'abrigo nuevo' }).total, 1);
  assert.deepEqual(store.products, initial);
  assert.throws(() => change(store, receipt, 'confirm'), { code: 'RECEIPT_NOT_CLASSIFIED' });
  assert.throws(() => create(store, 'receipt', { items: [], modelTotals: [{ ...pending, productId: 'a' }] }), { code: 'INVALID_ITEMS' });
  assert.throws(() => change(store, receipt, 'update', payload('receipt', { modelTotals: [pending], items: [line(28)] })), { code: 'RECEIPT_TOTAL_EXCEEDED' });

  receipt = change(store, receipt, 'update', payload('receipt', {
    modelTotals: [{ productId: 'a', quantity: 28 }], items: [line(28)],
  }));
  assert.equal(receipt.unclassifiedUnits, 0);
  assert.equal(receipt.modelTotals[0].unlistedName, undefined);
  assert.deepEqual(store.products, initial);
  change(store, receipt, 'confirm');
  assert.equal(store.products[0].variants[0].stock, 32);
});

test('archivar un encargo lo oculta, conserva el historial y permite restaurarlo', () => {
  const store = createStore();
  const initial = structuredClone(store.products);
  let sample = create(store, 'customer', { agreedTotalCents: 3000 });
  const request = { protocol: 1, key: key(), action: 'archive', documentId: sample.id, revision: sample.revision };
  sample = commitDocumentOperation(store, request, opts).document;
  assert.equal(sample.archived, true);
  assert.equal(commitDocumentOperation(store, request, opts).replayed, true);
  assert.equal(listDocuments(store, { kind: 'customer' }).total, 0);
  assert.equal(listDocuments(store, { kind: 'customer', archived: '1' }).documents[0].id, sample.id);
  assert.throws(() => change(store, sample, 'confirm'), { code: 'DOCUMENT_LOCKED' });
  sample = change(store, sample, 'restore');
  assert.equal(listDocuments(store, { kind: 'customer', archived: '1' }).total, 0);
  assert.equal(listDocuments(store, { kind: 'customer' }).documents[0].id, sample.id);
  sample = change(store, sample, 'confirm');
  sample = change(store, sample, 'payment', { amountCents: 1000, date: '2026-11-13', method: 'cash' });
  assert.throws(() => change(store, sample, 'archive'), { code: 'DOCUMENT_LOCKED' });
  sample = change(store, sample, 'cancel');
  sample = change(store, sample, 'archive');
  assert.equal(listDocuments(store, { kind: 'customer' }).total, 0);
  assert.equal(listDocuments(store, { id: sample.id }).document.unresolvedPaymentCents, 1000);
  assert.equal(sample.payments.length, 1);
  assert.deepEqual(store.products, initial);
});

test('archivar solicitudes, llegadas y conteos conserva movimientos y permite restaurarlos', () => {
  const store = createStore();
  let supply = change(store, create(store, 'supply'), 'confirm');
  let receipt = create(store, 'receipt', { linkedId: supply.id, items: [line(2)] });
  receipt = change(store, receipt, 'confirm');
  const stockAfterReceipt = structuredClone(store.products);
  receipt = change(store, receipt, 'archive');
  assert.equal(listDocuments(store, { kind: 'receipt' }).total, 0);
  assert.equal(listDocuments(store, { id: supply.id }).document.items[0].received, 2);
  assert.deepEqual(store.products, stockAfterReceipt);
  receipt = change(store, receipt, 'restore');
  assert.equal(listDocuments(store, { kind: 'receipt' }).documents[0].id, receipt.id);
  supply = listDocuments(store, { id: supply.id }).document;
  supply = change(store, supply, 'archive');
  assert.equal(listDocuments(store, { kind: 'supply' }).total, 0);
  assert.equal(listDocuments(store, { kind: 'supply', archived: '1' }).documents[0].id, supply.id);
  supply = change(store, supply, 'restore');
  assert.equal(listDocuments(store, { id: supply.id }).document.items[0].received, 2);
  let count = create(store, 'count', { productIds: ['a'] });
  count = change(store, count, 'archive');
  assert.equal(listDocuments(store, { kind: 'count' }).total, 0);
  count = change(store, count, 'restore');
  assert.equal(listDocuments(store, { kind: 'count' }).documents[0].id, count.id);
  assert.deepEqual(store.products, stockAfterReceipt);
  assert.equal(listDocuments(store).capabilities.documentArchive, true);
});

test('revisión de documento, validación de fecha/cantidades, archivo por fecha y proyección privada', () => {
  const store = createStore(); let first = create(store, 'supply'); const oldRevision = first;
  first = change(store, first, 'confirm');
  assert.throws(() => change(store, oldRevision, 'cancel'), { code: 'DOCUMENT_VERSION_CONFLICT' });
  assert.throws(() => create(store, 'receipt', { date: '2026-11-14' }), { code: 'INVALID_DATE' });
  assert.throws(() => create(store, 'supply', { date: '2026-02-30' }), { code: 'INVALID_DATE' });
  for (const quantity of [0, -1, 1.5, 1000, '2']) assert.throws(() => create(store, 'supply', { items: [line(quantity)] }));
  create(store, 'supply', { date: '2026-11-12', partner: 'Otro proveedor' });
  const result = listDocuments(store, { kind: 'supply', q: 'otro', from: '2026-11-12', to: '2026-11-12' });
  assert.equal(result.documents.length, 1);
  assert.equal(listDocuments(store).documents[0].date, '2026-11-13');
  assert.equal(listDocuments(store, { id: first.id }).document.changes[0].fingerprint, undefined);
  assert.throws(() => listDocuments(store, { from: 'incorrecto' }), { code: 'INVALID_DATE' });
});

test('recepción rápida permanente, paginación y archivo sin desalojar documentos antiguos', () => {
  const store = createStore();
  const request = { idempotencyKey: `restock-${now}-abcdefghijkl`, reason: 'Ingreso de taller' };
  const batch = { id: 'legacy', createdAt: new Date(now).toISOString() };
  recordQuickReceipt(store, request, batch, [{ productId: 'a', productName: 'Abrigo', color: 'Negro', size: 'M', delta: 2, previousStock: 4, nextStock: 6 }]);
  assert.equal(listDocuments(store).documents[0].kind, 'receipt');
  recordQuickReceipt(store, request, batch, []); assert.equal(listDocuments(store).total, 1);
  for (let i = 0; i < 28; i++) create(store, 'supply');
  const page = listDocuments(store, { kind: 'supply' }); assert.equal(page.documents.length, 25); assert.ok(page.nextCursor);
  assert.equal(listDocuments(store, { kind: 'supply', cursor: page.nextCursor }).documents.length, 3);
  assert.equal(listDocuments(store, { id: store.meta.inventoryDocuments[0].id }).document.items[0].quantity, 2);
});

test('límites de historial y profundidad fallan antes de modificar el catálogo', () => {
  const store = createStore(); let nested = {};
  for (let i = 0; i < 25; i++) nested = { nested };
  const before = structuredClone(store);
  assert.throws(() => create(store, 'supply', { nested }), { code: 'INVALID_OPERATION' });
  assert.deepEqual(store, before);
  const original = create(store, 'supply'); store.meta.inventoryDocuments = Array.from({ length: 1000 }, (_, i) => ({ ...structuredClone(original), id: 'archive-' + i }));
  const full = structuredClone(store);
  assert.throws(() => create(store, 'supply'), { code: 'ARCHIVE_CAPACITY' }); assert.deepEqual(store, full);
});

test('el motor del mock móvil es idéntico al motor del servidor cuando está disponible en el workspace', context => {
  const mobile = new URL('../../../adriego-admin-android/src/domain/inventoryDocumentsEngine.js', import.meta.url);
  if (!fs.existsSync(mobile)) { context.skip('El cliente móvil no se incluye en este checkout web'); return; }
  assert.equal(fs.readFileSync(mobile, 'utf8'), fs.readFileSync(new URL('../../api/_lib/inventoryDocuments.js', import.meta.url), 'utf8'));
});
