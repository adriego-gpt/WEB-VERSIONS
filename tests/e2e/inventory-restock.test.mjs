import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'adriego-restock-'));
process.chdir(sandbox);
process.env.NODE_ENV = 'test'; process.env.SECURITY_LOG_ENABLED = 'false';
process.env.ADMIN_ALLOWED_ORIGIN = 'http://localhost:5173';
process.env.ADMIN_SESSION_SECRET = 'test-restock-secret'; process.env.ADMIN_USERNAME = 'admin'; process.env.ADMIN_EMAIL = 'admin@example.test';
process.env.ADMIN_PASSWORD_ALGORITHM = 'scrypt'; process.env.ADMIN_PASSWORD_SALT = crypto.randomBytes(16).toString('base64url');
process.env.ADMIN_PASSWORD_HASH = crypto.scryptSync('TestPassword123', process.env.ADMIN_PASSWORD_SALT, 64).toString('hex');
const load = name => import(pathToFileURL(path.join(root, name)).href);
const [{ default: session }, { default: catalog }, { default: realtime }, { readStore, updateStore }, { sanitizeRestock, commitRestock }] = await Promise.all([load('api/admin-session.js'), load('api/catalog-state.js'), load('api/realtime-sync.js'), load('api/_lib/store.js'), load('api/_lib/inventoryRestock.js')]);
async function call(handler, action, body, headers = {}, method = 'POST') {
  const result = { status: 200, data: null, headers: {} };
  const res = { setHeader(k,v) { result.headers[k] = v; }, getHeader(k) { return result.headers[k]; }, status(code) { result.status = code; return this; }, json(data) { result.data = data; return this; }, end() { return this; } };
  await handler({ method, query: { action }, headers: { origin: 'http://localhost:5173', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), socket: { remoteAddress: '127.0.9.1' } }, res);
  return result;
}
const item = (productId, quantity = 1, color = 'Negro', size = 'M') => ({ productId, quantity, color, size });
const key = () => `restock-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
const payload = (items, idempotencyKey = key()) => ({ writeProtocol: 2, items, reason: 'Mercadería nueva', idempotencyKey });
async function seed() {
  await updateStore(draft => { draft.products = ['a','b'].map((id,i) => ({ id, name: `Prenda ${id}`, price: 19.99 + i, colors: ['Negro','Rojo'], sizes: ['M','L'], imagesByColor: { Negro: ['https://images.example/photo.png'] }, variants: [{ uid: id+'-m', color: 'Negro', size: 'M', stock: 4 }, { uid: id+'-l', color: 'Rojo', size: 'L', stock: 2 }], stockBySize: { M: 4, L: 2 } })); draft.physicalStockEvents = []; draft.meta.inventoryRestocks = []; return draft; });
}
test('Reposición por lote: validación, autorización, suma vigente, atomicidad y deduplicación', async () => {
  const login = await call(session, 'login', { identifier: 'admin', password: 'TestPassword123' }, { 'x-client-type': 'adriego-admin-android' }); assert.equal(login.status, 200);
  const auth = { 'x-client-type': 'adriego-admin-android', authorization: `Bearer ${login.data.mobileToken}` };
  await seed();
  assert.ok([401,403].includes((await call(catalog,'inventory-restock',payload([item('a')]))).status));
  assert.equal((await call(catalog,'inventory-restock',{},auth,'GET')).status,405);
  for (const quantity of [0,-1,1.5,1000,'2',null,NaN]) assert.ok(sanitizeRestock(payload([item('a',quantity)])).error);
  assert.ok(sanitizeRestock(payload([])).error); assert.ok(sanitizeRestock(payload(Array.from({length:101},()=>item('a')))).error);
  assert.ok(sanitizeRestock(payload([item('a',999),item('a')])).error);
  assert.ok(sanitizeRestock({...payload([item('a')]),writeProtocol:1}).error);
  const before = await readStore();
  assert.equal((await call(catalog,'inventory-restock',payload([item('a',3),item('missing')]),auth)).status,404);
  assert.deepEqual((await readStore()).products,before.products); assert.equal((await readStore()).physicalStockEvents.length,0);
  // A web sale occurs after the phone reads stock=4. Add to the current 3,
  // never overwrite with the phone's stale projected quantity.
  await updateStore(draft => { draft.products[0].variants[0].stock--; return draft; });
  const request = payload([item('a',2),item('a',1,'negro','m'),item('a',4,'Rojo','L'),item('b',5)]);
  const created = await call(catalog,'inventory-restock',request,auth);
  assert.equal(created.status,201); assert.equal(created.data.batch.totalUnits,12); assert.equal(created.data.batch.lineCount,3); assert.equal(created.data.batch.productCount,2);
  assert.equal(created.data.stockEvents[0].previousStock,3); assert.equal(created.data.stockEvents[0].nextStock,6);
  let store = await readStore(); assert.deepEqual(store.products.map(p=>p.variants.map(v=>v.stock)),[[6,6],[9,2]]);
  assert.deepEqual(store.products[0].stockBySize,{M:6,L:6}); assert.deepEqual(store.products.map(p=>p.price),before.products.map(p=>p.price)); assert.deepEqual(store.products[0].imagesByColor,before.products[0].imagesByColor);
  const repeated = await call(catalog,'inventory-restock',request,auth); assert.equal(repeated.status,200); assert.equal(repeated.data.replayed,true); assert.equal(repeated.data.batch.id,created.data.batch.id); assert.equal(repeated.data.catalogVersion,created.data.catalogVersion); assert.deepEqual(repeated.data.stockEvents,[]);
  assert.equal((await readStore()).physicalStockEvents.length,3);
  assert.equal((await call(catalog,'inventory-restock',{...request,reason:'Otro'},auth)).status,409);
  const simultaneous = payload([item('a',2),item('b',3)]);
  const pair = await Promise.all([call(catalog,'inventory-restock',simultaneous,auth),call(catalog,'inventory-restock',simultaneous,auth)]);
  assert.deepEqual(pair.map(r=>r.status).sort(),[200,201]); store=await readStore(); assert.equal(store.products[0].variants[0].stock,8); assert.equal(store.products[1].variants[0].stock,12);
  assert.equal((await call(realtime,'status',{},auth,'GET')).data.capabilities.inventoryRestock,true);
  assert.equal((await call(realtime,'status',{}, {},'GET')).data.capabilities,undefined);
  assert.equal((await call(realtime,'public-status',{},auth,'GET')).data.capabilities,undefined);
  const expired = {...payload([item('a')]),idempotencyKey:`restock-${Date.now()-16*86400000}-abcdef123456`}; assert.equal((await call(catalog,'inventory-restock',expired,auth)).data.code,'RESTOCK_EXPIRED');
  // Dedup survives a capped/cleared movement history.
  await updateStore(draft=>{draft.physicalStockEvents=[];return draft;});
  assert.equal((await call(catalog,'inventory-restock',request,auth)).data.replayed,true); assert.equal((await readStore()).products[0].variants[0].stock,8);
  // Both writers use the same lock; their order must not lose either delta.
  const concurrent=payload([item('a',3)]);
  await Promise.all([updateStore(draft=>{draft.products[0].variants[0].stock-=2;return draft;}),call(catalog,'inventory-restock',concurrent,auth)]);
  assert.equal((await readStore()).products[0].variants[0].stock,9);
  assert.equal((await call(catalog,'inventory-restock',payload([item('a')]),{...auth,authorization:'Bearer invalid-token'})).status,403);
});
test('La retención de recibos no convierte reintentos antiguos en entradas nuevas', () => {
  const now=Date.now(), request=sanitizeRestock(payload([item('a')])).value;
  const draft={products:[{id:'a',name:'A',variants:[{color:'Negro',size:'M',stock:1}]}],meta:{inventoryRestocks:Array.from({length:1000},(_,i)=>({key:`retained-${i}`,batch:{createdAt:new Date(now).toISOString()}}))},physicalStockEvents:[]};
  assert.equal(commitRestock(draft,request,'admin',now).error.code,'RESTOCK_HISTORY_FULL'); assert.equal(draft.products[0].variants[0].stock,1);
  draft.meta.inventoryRestocks=[];
  const saved=commitRestock(draft,request,'admin',now); assert.ok(saved.batch);
  assert.equal(commitRestock(draft,request,'admin',now+16*86400000).replayed,true);
  draft.meta.inventoryRestocks=[];
  assert.equal(commitRestock(draft,request,'admin',now+16*86400000).error.code,'RESTOCK_EXPIRED'); assert.equal(draft.products[0].variants[0].stock,2);
});
