/**
 * End-to-end API tests. Requires a freshly seeded database:
 *   npm run db:setup && npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { pool } from '../src/db.js';

let server; let base;
const sessions = {};

async function api(method, path, { token, org, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...(org && { 'X-Org-Id': org }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(email) {
  const { status, data } = await api('POST', '/api/auth/login', { body: { email, password: 'Password@123' } });
  assert.equal(status, 200, `login ${email}`);
  return { token: data.token, org: data.memberships[0]?.id, user: data.user };
}
const as = (who) => ({ token: sessions[who].token, org: sessions[who].org });

before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => (server.listening ? r() : server.on('listening', r)));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const [k, email] of Object.entries({
    owner: 'owner@himalayanmart.test', officer: 'officer@himalayanmart.test', cafe: 'owner@everestcafe.test',
    annapurna: 'sales@annapurnatraders.test', ktm: 'sales@ktmwholesale.test', bagmati: 'sales@bagmatipack.test',
    ganesh: 'sales@ganeshhardware.test', admin: 'admin@supplybridge.test',
  })) sessions[k] = await login(email);
});

after(async () => { server.close(); await pool.end(); });

test('health check and authentication', async () => {
  assert.equal((await api('GET', '/api/health')).data.status, 'ok');
  assert.equal((await api('POST', '/api/auth/login', { body: { email: 'owner@himalayanmart.test', password: 'wrong' } })).status, 401);
  assert.equal((await api('GET', '/api/requests')).status, 401);
  const me = await api('GET', '/api/auth/me', { token: sessions.owner.token });
  assert.equal(me.data.user.email, 'owner@himalayanmart.test');
});

test('registration creates a user, organisation and owner membership', async () => {
  const email = `new${Date.now()}@shop.test`;
  const r = await api('POST', '/api/auth/register', { body: { full_name: 'New Owner', email, password: 'Secret123!', organization: { name: 'Test Shop', org_type: 'buyer', city: 'Kathmandu' } } });
  assert.equal(r.status, 201);
  assert.equal(r.data.memberships[0].role, 'owner');
  assert.equal((await api('POST', '/api/auth/register', { body: { full_name: 'Dup', email, password: 'Secret123!', organization: { name: 'X', org_type: 'buyer' } } })).status, 409);
});

test('tenant isolation: organisations cannot read each other\'s private records', async () => {
  const { data } = await api('GET', '/api/requests', as('owner'));
  const martRequest = data.requests[0];
  // Another buyer cannot open it, even by guessing the id.
  assert.equal((await api('GET', `/api/requests/${martRequest.id}`, as('cafe'))).status, 404);
  // A user cannot act for an organisation they do not belong to.
  assert.equal((await api('GET', '/api/requests', { token: sessions.cafe.token, org: sessions.owner.org })).status, 403);
  // A supplier that was not invited cannot see the request.
  assert.equal((await api('GET', `/api/quotations/inbox/${martRequest.id}`, as('ganesh'))).status, 404);
  // Suppliers cannot use buyer features.
  assert.equal((await api('GET', '/api/requests', as('annapurna'))).status, 403);
});

test('quotation comparison ranks suppliers and explains the recommendation', async () => {
  const { data } = await api('GET', '/api/requests', as('owner'));
  const req = data.requests.find((r) => r.quote_count === 3);
  const cmp = await api('GET', `/api/requests/${req.id}/comparison`, as('owner'));
  assert.equal(cmp.status, 200);
  assert.equal(cmp.data.quotations.length, 3);
  assert.deepEqual(cmp.data.quotations.map((q) => q.rank), [1, 2, 3]);
  assert.ok(cmp.data.recommendation.reasons.length >= 2);
  const cheapest = cmp.data.quotations.reduce((a, b) => (b.total_amount < a.total_amount ? b : a));
  assert.equal(cheapest.scores.price, 100);
});

test('scoring weights are validated and saved', async () => {
  assert.equal((await api('PUT', '/api/organization/weights', { ...as('owner'), body: { price: 50, quality: 30, delivery: 30 } })).status, 400);
  assert.equal((await api('PUT', '/api/organization/weights', { ...as('officer'), body: { price: 40, quality: 35, delivery: 25 } })).status, 403);
  const ok = await api('PUT', '/api/organization/weights', { ...as('owner'), body: { price: 40, quality: 35, delivery: 25 } });
  assert.equal(ok.status, 200);
});

test('full procurement workflow: request → quotation → award → approve → dispatch → receive → evaluate', async () => {
  const deadline = new Date(Date.now() + 3 * 86400000).toISOString();
  const create = await api('POST', '/api/requests', { ...as('officer'), body: {
    title: 'Test workflow request', deadline, publish: true,
    items: [{ product_name: 'Basmati Rice (25 kg bag)', quantity: 10, unit: 'bag' }, { product_name: 'Sunflower Oil (15 L jar)', quantity: 5, unit: 'jar' }],
    supplier_ids: [sessions.annapurna.org, sessions.ktm.org],
  } });
  assert.equal(create.status, 201, JSON.stringify(create.data));
  const reqId = create.data.request.id;
  assert.equal(create.data.request.status, 'open');

  // Cannot invite a supplier without an active connection.
  const bad = await api('POST', '/api/requests', { ...as('officer'), body: { title: 'Bad', deadline, items: [{ product_name: 'x', quantity: 1 }], supplier_ids: [sessions.ganesh.org] } });
  assert.equal(bad.status, 400);

  // Supplier sees the invitation and quotes.
  const inbox = await api('GET', '/api/quotations/inbox', as('annapurna'));
  assert.ok(inbox.data.requests.some((r) => r.id === reqId));
  const detail = await api('GET', `/api/quotations/inbox/${reqId}`, as('annapurna'));
  assert.equal(detail.data.can_quote, true);
  const items = detail.data.items;
  const missing = await api('POST', `/api/quotations/inbox/${reqId}/quotation`, { ...as('annapurna'), body: { delivery_days: 3, items: [{ request_item_id: items[0].id, unit_price: 3000 }] } });
  assert.equal(missing.status, 400);
  const q1 = await api('POST', `/api/quotations/inbox/${reqId}/quotation`, { ...as('annapurna'), body: { delivery_days: 3, items: items.map((i) => ({ request_item_id: i.id, unit_price: 3000 })) } });
  assert.equal(q1.status, 201);
  assert.equal(q1.data.quotation.total_amount, 45000);
  const q1b = await api('POST', `/api/quotations/inbox/${reqId}/quotation`, { ...as('annapurna'), body: { delivery_days: 2, items: items.map((i) => ({ request_item_id: i.id, unit_price: 2900 })) } });
  assert.equal(q1b.status, 200, 'revision');
  const kd = await api('GET', `/api/quotations/inbox/${reqId}`, as('ktm'));
  await api('POST', `/api/quotations/inbox/${reqId}/quotation`, { ...as('ktm'), body: { delivery_days: 6, items: kd.data.items.map((i) => ({ request_item_id: i.id, unit_price: 2800 })) } });

  // Buyer compares and awards.
  const cmp = await api('GET', `/api/requests/${reqId}/comparison`, as('officer'));
  assert.equal(cmp.data.quotations.length, 2);
  const winner = cmp.data.quotations.find((q) => q.supplier_organization_id === sessions.annapurna.org);
  const award = await api('POST', `/api/requests/${reqId}/award`, { ...as('officer'), body: { quotation_id: winner.id } });
  assert.equal(award.status, 201);
  const orderId = award.data.order.id;
  assert.equal(award.data.order.status, 'pending_approval');
  assert.equal((await api('POST', `/api/requests/${reqId}/award`, { ...as('officer'), body: { quotation_id: winner.id } })).status, 400);

  // Approval is owner-only; supplier cannot dispatch before approval.
  assert.equal((await api('POST', `/api/orders/${orderId}/approve`, as('officer'))).status, 403);
  assert.equal((await api('POST', `/api/orders/${orderId}/dispatch`, as('annapurna'))).status, 400);
  assert.equal((await api('POST', `/api/orders/${orderId}/approve`, as('owner'))).data.order.status, 'approved');
  assert.equal((await api('GET', `/api/orders/${orderId}`, as('ktm'))).status, 404, 'losing supplier cannot see the order');
  assert.equal((await api('POST', `/api/orders/${orderId}/dispatch`, as('owner'))).status, 403, 'buyer cannot dispatch');
  assert.equal((await api('POST', `/api/orders/${orderId}/dispatch`, as('annapurna'))).data.order.status, 'dispatched');
  const received = await api('POST', `/api/orders/${orderId}/receive`, { ...as('officer'), body: {} });
  assert.equal(received.data.order.status, 'received');
  const ev = await api('POST', `/api/orders/${orderId}/evaluate`, { ...as('officer'), body: { quality_score: 90, comments: 'Good' } });
  assert.equal(ev.status, 201);
  assert.equal(ev.data.evaluation.delivery_score, 100);
  const done = await api('GET', `/api/orders/${orderId}`, as('owner'));
  assert.equal(done.data.order.status, 'completed');
  assert.ok(done.data.evaluation);

  // Notifications reached the supplier.
  const n = await api('GET', '/api/notifications', as('annapurna'));
  assert.ok(n.data.notifications.some((x) => x.title === 'You received a performance rating'));
  const losers = await api('GET', '/api/notifications', as('ktm'));
  assert.ok(losers.data.notifications.some((x) => x.title === 'Quotation not selected'));
});

test('supplier connections can be requested and accepted', async () => {
  const dir = await api('GET', '/api/suppliers/directory?q=Ganesh', as('cafe'));
  const ganesh = dir.data.suppliers[0];
  assert.equal(ganesh.relationship_status, null);
  const reqRel = await api('POST', '/api/suppliers/relationships', { ...as('cafe'), body: { supplier_organization_id: ganesh.id } });
  assert.equal(reqRel.status, 201);
  assert.equal((await api('PATCH', `/api/suppliers/relationships/${reqRel.data.relationship.id}`, { ...as('cafe'), body: { action: 'accept' } })).status, 403);
  const acc = await api('PATCH', `/api/suppliers/relationships/${reqRel.data.relationship.id}`, { ...as('ganesh'), body: { action: 'accept' } });
  assert.equal(acc.data.relationship.status, 'active');
});

test('reports, catalogue, members, audit log and admin', async () => {
  const buyer = await api('GET', '/api/reports/buyer', as('owner'));
  assert.equal(buyer.data.spend_by_month.length, 6);
  assert.ok(buyer.data.kpis.total_spend > 0);
  assert.ok(buyer.data.supplier_rankings.length >= 3);
  const trend = await api('GET', '/api/reports/price-trend', as('owner'));
  assert.ok(trend.data.points.length >= 2);
  const sup = await api('GET', '/api/reports/supplier', as('annapurna'));
  assert.ok(sup.data.kpis.revenue > 0);

  const p = await api('POST', '/api/catalog/products', { ...as('annapurna'), body: { name: 'Test Sugar 50kg', unit: 'sack', reference_price: 4500 } });
  assert.equal(p.status, 201);
  assert.equal((await api('PUT', `/api/catalog/products/${p.data.product.id}`, { ...as('bagmati'), body: { name: 'hack', unit: 'x' } })).status, 404);
  assert.equal((await api('DELETE', `/api/catalog/products/${p.data.product.id}`, as('annapurna'))).status, 200);

  const add = await api('POST', '/api/organization/members', { ...as('owner'), body: { full_name: 'Test Staff', email: `staff${Date.now()}@mart.test`, role: 'procurement_officer', password: 'Password@123' } });
  assert.equal(add.status, 201);
  assert.equal((await api('POST', '/api/organization/members', { ...as('owner'), body: { email: 'x@y.test', role: 'supplier_staff', full_name: 'X', password: 'Password@123' } })).status, 400);

  const audit = await api('GET', '/api/organization/audit', as('owner'));
  assert.ok(audit.data.logs.length > 5);
  assert.equal((await api('GET', '/api/organization/audit', as('officer'))).status, 403);

  assert.equal((await api('GET', '/api/admin/overview', { token: sessions.owner.token })).status, 403);
  const admin = await api('GET', '/api/admin/overview', { token: sessions.admin.token });
  assert.ok(admin.data.stats.organizations >= 7);
});
