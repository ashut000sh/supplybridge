import { Router } from 'express';
import { one, many, transaction } from '../db.js';
import { requireBuyer } from '../middleware/auth.js';
import { asyncHandler, badRequest, notFound } from '../utils/errors.js';
import { date, num, requireUuid, str, isUuid } from '../utils/validate.js';
import { audit } from '../services/audit.js';
import { notifyOrg } from '../services/notify.js';
import { buildComparison, closeExpiredRequests } from '../services/requests.js';

const router = Router();
router.use(requireBuyer);

async function loadOwnRequest(id, orgId) {
  requireUuid(id);
  const r = await one(
    `SELECT pr.*, c.name AS category, u.full_name AS created_by_name
       FROM purchase_requests pr LEFT JOIN product_categories c ON c.id = pr.category_id
       LEFT JOIN users u ON u.id = pr.created_by
      WHERE pr.id = $1 AND pr.buyer_organization_id = $2`, [id, orgId]);
  if (!r) throw notFound('Purchase request not found');
  return r;
}

function parseRequest(b = {}) {
  const items = Array.isArray(b.items) ? b.items : [];
  if (!items.length) throw badRequest('Add at least one item to the request');
  if (items.length > 50) throw badRequest('A request can contain at most 50 items');
  return {
    title: str(b.title, 'Title', { required: true, min: 3, max: 160 }),
    description: str(b.description, 'Description', { max: 2000 }),
    category_id: b.category_id ? num(b.category_id, 'Category', { integer: true, min: 1 }) : null,
    delivery_location: str(b.delivery_location, 'Delivery location', { max: 240 }),
    deadline: date(b.deadline, 'Quotation deadline', { required: true }),
    needed_by: date(b.needed_by, 'Needed-by date'),
    items: items.map((it, i) => ({
      product_name: str(it.product_name, `Item ${i + 1} name`, { required: true, max: 160 }),
      specifications: str(it.specifications, `Item ${i + 1} specifications`, { max: 1000 }),
      quantity: num(it.quantity, `Item ${i + 1} quantity`, { required: true, min: 0.01, max: 1e9 }),
      unit: str(it.unit, `Item ${i + 1} unit`, { max: 30 }) || 'pcs',
    })),
    supplier_ids: [...new Set((Array.isArray(b.supplier_ids) ? b.supplier_ids : []).filter(isUuid))],
  };
}

async function saveItemsAndInvites(db, requestId, orgId, data) {
  await db.query('DELETE FROM purchase_request_items WHERE request_id = $1', [requestId]);
  for (const [i, it] of data.items.entries()) {
    await db.query(
      `INSERT INTO purchase_request_items (request_id, product_name, specifications, quantity, unit, position)
       VALUES ($1, $2, $3, $4, $5, $6)`, [requestId, it.product_name, it.specifications, it.quantity, it.unit, i]);
  }
  await db.query('DELETE FROM request_invitations WHERE request_id = $1', [requestId]);
  for (const sid of data.supplier_ids) {
    const { rows } = await db.query(
      `SELECT 1 FROM supplier_relationships WHERE buyer_organization_id = $1 AND supplier_organization_id = $2 AND status = 'active'`,
      [orgId, sid]);
    if (!rows.length) throw badRequest('You can only invite suppliers you are connected with');
    await db.query('INSERT INTO request_invitations (request_id, supplier_organization_id) VALUES ($1, $2)', [requestId, sid]);
  }
}

async function publish(db, request, req) {
  const { rows: invites } = await db.query('SELECT supplier_organization_id FROM request_invitations WHERE request_id = $1', [request.id]);
  if (!invites.length) throw badRequest('Invite at least one supplier before publishing');
  if (new Date(request.deadline) <= new Date()) throw badRequest('The quotation deadline must be in the future');
  await db.query(`UPDATE purchase_requests SET status = 'open', published_at = now(), updated_at = now() WHERE id = $1`, [request.id]);
  for (const inv of invites) {
    await notifyOrg(db, inv.supplier_organization_id, {
      type: 'request', title: 'New request for quotation',
      message: `${req.org.name} invited you to quote on "${request.title}" (${request.reference}).`,
      link: `/inbox/${request.id}`,
    });
  }
  await audit(db, { orgId: req.org.id, userId: req.user.id, action: 'request.published', recordType: 'purchase_request', recordId: request.id, details: { reference: request.reference } });
}

router.get('/', asyncHandler(async (req, res) => {
  await closeExpiredRequests();
  const params = [req.org.id];
  let filter = '';
  if (req.query.status) { params.push(String(req.query.status)); filter = `AND pr.status = $2`; }
  const requests = await many(
    `SELECT pr.id, pr.reference, pr.title, pr.status, pr.deadline, pr.needed_by, pr.created_at, pr.published_at,
            c.name AS category,
            (SELECT count(*) FROM purchase_request_items i WHERE i.request_id = pr.id) AS item_count,
            (SELECT count(*) FROM request_invitations ri WHERE ri.request_id = pr.id) AS invited_count,
            (SELECT count(*) FROM quotations q WHERE q.request_id = pr.id AND q.status <> 'withdrawn') AS quote_count,
            (SELECT min(total_amount) FROM quotations q WHERE q.request_id = pr.id AND q.status <> 'withdrawn') AS lowest_quote
       FROM purchase_requests pr LEFT JOIN product_categories c ON c.id = pr.category_id
      WHERE pr.buyer_organization_id = $1 ${filter}
      ORDER BY pr.created_at DESC`, params);
  res.json({ requests });
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = parseRequest(req.body);
  const request = await transaction(async (db) => {
    const { rows: [r] } = await db.query(
      `INSERT INTO purchase_requests (buyer_organization_id, created_by, title, description, category_id, delivery_location, deadline, needed_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [req.org.id, req.user.id, data.title, data.description, data.category_id, data.delivery_location, data.deadline, data.needed_by]);
    await saveItemsAndInvites(db, r.id, req.org.id, data);
    await audit(db, { orgId: req.org.id, userId: req.user.id, action: 'request.created', recordType: 'purchase_request', recordId: r.id, details: { reference: r.reference } });
    if (req.body.publish) await publish(db, r, req);
    return r;
  });
  res.status(201).json({ request: await loadOwnRequest(request.id, req.org.id) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  await closeExpiredRequests();
  const request = await loadOwnRequest(req.params.id, req.org.id);
  const [items, invitations, order] = await Promise.all([
    many('SELECT * FROM purchase_request_items WHERE request_id = $1 ORDER BY position', [request.id]),
    many(`SELECT ri.supplier_organization_id, ri.invited_at, ri.viewed_at, o.name AS supplier_name, o.city,
                 q.id AS quotation_id, q.status AS quotation_status, q.total_amount
            FROM request_invitations ri JOIN organizations o ON o.id = ri.supplier_organization_id
            LEFT JOIN quotations q ON q.request_id = ri.request_id AND q.supplier_organization_id = ri.supplier_organization_id
           WHERE ri.request_id = $1 ORDER BY o.name`, [request.id]),
    one('SELECT id, reference, status FROM purchase_orders WHERE request_id = $1 AND status <> \'cancelled\' LIMIT 1', [request.id]),
  ]);
  res.json({ request, items, invitations, order });
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const request = await loadOwnRequest(req.params.id, req.org.id);
  if (request.status !== 'draft') throw badRequest('Only draft requests can be edited');
  const data = parseRequest(req.body);
  await transaction(async (db) => {
    await db.query(
      `UPDATE purchase_requests SET title = $2, description = $3, category_id = $4, delivery_location = $5,
              deadline = $6, needed_by = $7, updated_at = now() WHERE id = $1`,
      [request.id, data.title, data.description, data.category_id, data.delivery_location, data.deadline, data.needed_by]);
    await saveItemsAndInvites(db, request.id, req.org.id, data);
    if (req.body.publish) await publish(db, { ...request, ...data }, req);
  });
  res.json({ request: await loadOwnRequest(request.id, req.org.id) });
}));

router.post('/:id/publish', asyncHandler(async (req, res) => {
  const request = await loadOwnRequest(req.params.id, req.org.id);
  if (request.status !== 'draft') throw badRequest('Only draft requests can be published');
  await transaction((db) => publish(db, request, req));
  res.json({ request: await loadOwnRequest(request.id, req.org.id) });
}));

router.post('/:id/close', asyncHandler(async (req, res) => {
  const request = await loadOwnRequest(req.params.id, req.org.id);
  if (request.status !== 'open') throw badRequest('Only open requests can be closed');
  await one(`UPDATE purchase_requests SET status = 'closed', updated_at = now() WHERE id = $1 RETURNING id`, [request.id]);
  await audit(null, { orgId: req.org.id, userId: req.user.id, action: 'request.closed', recordType: 'purchase_request', recordId: request.id });
  res.json({ request: await loadOwnRequest(request.id, req.org.id) });
}));

router.post('/:id/cancel', asyncHandler(async (req, res) => {
  const request = await loadOwnRequest(req.params.id, req.org.id);
  if (!['draft', 'open', 'closed'].includes(request.status)) throw badRequest('This request can no longer be cancelled');
  await transaction(async (db) => {
    await db.query(`UPDATE purchase_requests SET status = 'cancelled', updated_at = now() WHERE id = $1`, [request.id]);
    await db.query(`UPDATE quotations SET status = 'rejected', updated_at = now() WHERE request_id = $1 AND status = 'submitted'`, [request.id]);
    if (request.status !== 'draft') {
      const { rows } = await db.query('SELECT supplier_organization_id FROM request_invitations WHERE request_id = $1', [request.id]);
      for (const r of rows) {
        await notifyOrg(db, r.supplier_organization_id, {
          type: 'request', title: 'Request cancelled',
          message: `${req.org.name} cancelled "${request.title}" (${request.reference}).`, link: `/inbox/${request.id}`,
        });
      }
    }
    await audit(db, { orgId: req.org.id, userId: req.user.id, action: 'request.cancelled', recordType: 'purchase_request', recordId: request.id });
  });
  res.json({ request: await loadOwnRequest(request.id, req.org.id) });
}));

router.get('/:id/comparison', asyncHandler(async (req, res) => {
  await closeExpiredRequests();
  const request = await loadOwnRequest(req.params.id, req.org.id);
  const comparison = await buildComparison(request.id, req.org.id, req.org.weights);
  res.json({ request, ...comparison });
}));

/** Award a quotation: creates a purchase order awaiting owner approval. */
router.post('/:id/award', asyncHandler(async (req, res) => {
  const request = await loadOwnRequest(req.params.id, req.org.id);
  if (!['open', 'closed'].includes(request.status)) throw badRequest('Only open or closed requests can be awarded');
  const quotationId = requireUuid(req.body?.quotation_id, 'quotation');
  const notes = str(req.body?.notes, 'Notes', { max: 1000 });
  const comparison = await buildComparison(request.id, req.org.id, req.org.weights);
  const chosen = comparison.quotations.find((q) => q.id === quotationId);
  if (!chosen) throw notFound('Quotation not found for this request');
  if (chosen.status !== 'submitted') throw badRequest('This quotation can no longer be accepted');
  if (chosen.expired) throw badRequest('This quotation has expired');

  const order = await transaction(async (db) => {
    const { rows: [po] } = await db.query(
      `INSERT INTO purchase_orders (buyer_organization_id, supplier_organization_id, request_id, quotation_id, created_by,
              expected_delivery_date, total_amount, price_score, notes)
       VALUES ($1, $2, $3, $4, $5, current_date + $6::int, $7, $8, $9) RETURNING *`,
      [req.org.id, chosen.supplier_organization_id, request.id, chosen.id, req.user.id, chosen.delivery_days,
        chosen.total_amount, chosen.scores.price, notes]);
    for (const it of comparison.items) {
      const qi = chosen.items.find((x) => x.request_item_id === it.id);
      await db.query(
        `INSERT INTO purchase_order_items (order_id, request_item_id, product_description, quantity, unit, unit_price)
         VALUES ($1, $2, $3, $4, $5, $6)`, [po.id, it.id, it.product_name, it.quantity, it.unit, qi.unit_price]);
    }
    await db.query(`UPDATE quotations SET status = 'accepted', updated_at = now() WHERE id = $1`, [chosen.id]);
    const { rows: losers } = await db.query(
      `UPDATE quotations SET status = 'rejected', updated_at = now() WHERE request_id = $1 AND id <> $2 AND status = 'submitted'
       RETURNING supplier_organization_id`, [request.id, chosen.id]);
    await db.query(`UPDATE purchase_requests SET status = 'awarded', updated_at = now() WHERE id = $1`, [request.id]);
    for (const l of losers) {
      await notifyOrg(db, l.supplier_organization_id, {
        type: 'quotation', title: 'Quotation not selected',
        message: `${req.org.name} awarded "${request.title}" to another supplier. Thank you for quoting.`, link: '/quotations',
      });
    }
    await notifyOrg(db, req.org.id, {
      type: 'order', title: 'Purchase order awaiting approval',
      message: `${po.reference} for ${chosen.supplier_name} needs owner approval.`, link: `/orders/${po.id}`, roles: ['owner'],
    });
    await audit(db, { orgId: req.org.id, userId: req.user.id, action: 'request.awarded', recordType: 'purchase_order', recordId: po.id,
      details: { request: request.reference, order: po.reference, supplier: chosen.supplier_name, score: chosen.total_score, rank: chosen.rank } });
    return po;
  });
  res.status(201).json({ order });
}));

export default router;
