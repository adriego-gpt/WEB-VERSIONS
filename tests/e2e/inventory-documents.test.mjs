import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'adriego-documents-'));
process.chdir(sandbox);
process.env.NODE_ENV = 'test'; process.env.SECURITY_LOG_ENABLED = 'false';
process.env.ADMIN_ALLOWED_ORIGIN = 'http://localhost:5173';
process.env.ADMIN_SESSION_SECRET = 'test-documents-secret'; process.env.ADMIN_USERNAME = 'admin'; process.env.ADMIN_EMAIL = 'admin@example.test';
process.env.ADMIN_PASSWORD_ALGORITHM = 'scrypt'; process.env.ADMIN_PASSWORD_SALT = crypto.randomBytes(16).toString('base64url');
process.env.ADMIN_PASSWORD_HASH = crypto.scryptSync('TestPassword123', process.env.ADMIN_PASSWORD_SALT, 64).toString('hex');
const load = name => import(pathToFileURL(path.join(root, name)).href);
const [{ default: session }, { default: catalog }, { readStore, updateStore }] = await Promise.all([load('api/admin-session.js'), load('api/catalog-state.js'), load('api/_lib/store.js')]);
async function call(handler, query, body, headers = {}, method = 'POST') {
  const result = { status: 200, data: null, headers: {} };
  const res = { setHeader(k,v) { result.headers[k] = v; }, getHeader(k) { return result.headers[k]; }, status(code) { result.status = code; return this; }, json(data) { result.data = data; return this; }, end() { return this; } };
  await handler({ method, query, headers: { origin: 'http://localhost:5173', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), socket: { remoteAddress: '127.0.9.11' } }, res);
  return result;
}
const key = () => `op-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
const day = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
test('API autenticada: autorización, creación, recepción atómica, doble toque, lectura privada y conflicto', async () => {
  const login = await call(session, {action:'login'}, { identifier:'admin', password:'TestPassword123' }, { 'x-client-type':'adriego-admin-android' }); assert.equal(login.status,200);
  const auth = { 'x-client-type':'adriego-admin-android', authorization:`Bearer ${login.data.mobileToken}` };
  await updateStore(draft => { draft.products = [{id:'a',name:'Abrigo',variants:[{uid:'a-m',color:'Negro',size:'M',stock:4}],stockBySize:{M:4}}]; draft.meta.inventoryDocuments=[]; return draft; });
  const query = {action:'inventory-documents'};
  assert.equal((await call(catalog, query, {}, {}, 'GET')).status,401);
  assert.equal((await call(catalog, query, {}, {'x-client-type':'adriego-admin-android'}, 'GET')).status,401);
  assert.equal((await call(catalog, query, {}, auth, 'DELETE')).status,405);
  const request = {protocol:1,key:key(),action:'create',data:{kind:'receipt',partner:'Taller',date:day(),reference:'Llegada 001',items:[{productId:'a',color:'Negro',size:'M',quantity:2}]}};
  const created = await call(catalog,query,request,auth); assert.equal(created.status,201);
  assert.equal((await readStore()).products[0].variants[0].stock,4);
  const confirm = {protocol:1,key:key(),action:'confirm',documentId:created.data.document.id,revision:created.data.document.revision};
  const results = await Promise.all([call(catalog,query,confirm,auth),call(catalog,query,confirm,auth)]);
  assert.deepEqual(results.map(row=>row.status).sort(),[200,201]);
  assert.equal((await readStore()).products[0].variants[0].stock,6);
  const listed = await call(catalog,query,{},auth,'GET'); assert.equal(listed.data.documents.length,1); assert.equal(listed.data.protocol,1); assert.match(listed.headers['Cache-Control'],/no-store/);
  const detail = await call(catalog,{...query,id:confirm.documentId},{},auth,'GET'); assert.equal(detail.data.document.items[0].appliedNext,6);
  assert.equal(detail.data.document.changes[0].fingerprint,undefined);
  assert.equal((await call(catalog,query,{...confirm,key:key(),action:'cancel'},auth)).status,409);
  const publicView = await call(catalog,{action:'get-public'},{},{},'GET'); assert.equal(publicView.status,200);
  assert.equal(publicView.data.data.inventoryDocuments,undefined); assert.equal(publicView.data.data.meta,undefined);
  assert.equal((await call(catalog,query,{protocol:1,key:key(),action:'create',data:{kind:'receipt',partner:'Bad',date:day(),items:[{productId:'missing',color:'Negro',size:'M',quantity:3}]}},auth)).status,404);
  assert.equal((await readStore()).meta.inventoryDocuments.length,1);

  const named = await call(catalog, query, {
    protocol:1, key:key(), action:'create', data:{
      kind:'receipt', partner:'Sin proveedor', date:day(), items:[],
      modelTotals:[{productId:'unlisted-20261113-abc123', unlistedName:'Modelo nuevo', quantity:28}],
    },
  }, auth);
  assert.equal(named.status, 201);
  assert.equal(named.data.document.unclassifiedUnits, 28);
  assert.equal((await readStore()).products[0].variants[0].stock, 6);
  assert.equal((await call(catalog, query, { protocol:1, key:key(), action:'confirm', documentId:named.data.document.id, revision:named.data.document.revision }, auth)).data.code, 'RECEIPT_NOT_CLASSIFIED');
  const available = await call(catalog, query, {}, auth, 'GET');
  assert.deepEqual(available.data.capabilities, { namedReceipts:true, customerArchive:true, documentArchive:true });

  const createdCustomer = await call(catalog, query, {
    protocol:1, key:key(), action:'create', data:{ kind:'customer', partner:'Prueba', date:day(),
      items:[{productId:'a',color:'Negro',size:'M',quantity:1}], agreedTotalCents:1000 },
  }, auth);
  assert.equal(createdCustomer.status, 201);
  const archive = { protocol:1, key:key(), action:'archive', documentId:createdCustomer.data.document.id, revision:createdCustomer.data.document.revision };
  assert.equal((await call(catalog, query, archive, auth)).status, 201);
  assert.equal((await call(catalog, query, archive, auth)).data.replayed, true);
  assert.equal((await call(catalog, { ...query, kind:'customer' }, {}, auth, 'GET')).data.total, 0);
  const archived = await call(catalog, { ...query, kind:'customer', archived:'1' }, {}, auth, 'GET');
  assert.equal(archived.data.documents[0].id, archive.documentId);
  assert.equal((await call(catalog, query, {
    protocol:1, key:key(), action:'restore', documentId:archive.documentId,
    revision:archived.data.documents[0].revision,
  }, auth)).status, 201);
  assert.equal((await call(catalog, { ...query, kind:'customer' }, {}, auth, 'GET')).data.total, 1);
  assert.equal((await readStore()).products[0].variants[0].stock, 6);
});
