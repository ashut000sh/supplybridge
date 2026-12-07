import { Router } from 'express';
import { one, many, transaction } from '../db.js';
import { requireSupplier } from '../middleware/auth.js';
import { asyncHandler, badRequest, notFound } from '../utils/errors.js';
import { date, num, requireUuid, str } from '../utils/validate.js';
import { audit } from '../services/audit.js';
import { notifyOrg } from '../services/notify.js';
import { closeExpiredRequests } from '../services/requests.js';

const router = Router();
router.use(requireSupplier);

/** A supplier can only see requests it was explicitly invited to. */
async function loadInvitedRequest(id, orgId) {
  requireUuid(id);
  const r = await one(
    `SELECT pr.id, pr.reference, pr.title, pr.description, pr.status, pr.deadline, pr.needed_by, pr.delivery_location,
            pr.published_at, pr.buyer_organization_id, b.name AS buyer_name, b.city AS buyer_city, c.name AS category
       FROM request_invitations ri
       JOIN purchase_requests pr ON pr.id = ri.request_id
       JOIN organizations b ON b.id = pr.buyer_organization_id
       LEFT JOIN product_categories c ON c.id = pr.category_id
      WHERE ri.request_id = $1 AND ri.supplier_organization_id = $2 AND pr.status <> 'draft'`, [id, orgId]);
  if (!r) throw notFound('Request not found');
  return r;
}

router.get('/inbox', asyncHandler(async (req, res) => {
  await closeExpiredRequests();
  const requests = await many(
    `SELECT pr.id, pr.reference, pr.title, pr.status, pr.deadline, pr.needed_by, pr.published_at,
            b.name AS buyer_name, c.name AS category, ri.viewed_at,
            (SELECT count(*) FROM purchase_request_items i WHERE i.request_id = pr.id) AS item_count,
            q.id AS quotation_id, q.status AS quotation_status, q.total_amount AS quoted_amount
       FROM request_invitations ri
       JOIN purchase_requests pr ON pr.id = ri.request_id
       JOIN organizations b ON b.id = pr.buyer_organization_id
       LEFT JOIN product_categories c ON c.id = pr.category_id
       LEFT JOIN quotations q ON q.request_id = pr.id AND q.supplier_organization_id = ri.supplier_organization_id
      WHERE ri.supplier_organization_id = $1 AND pr.status <> 'draft'
      ORDER BY (pr.status = 'open') DESC, pr.deadline ASC`, [req.org.id]);
  res.json({ requests });
}));

router.get('/inbox/:id', asyncHandler(async (req, res) => {
  await closeExpiredRequests();
  const request = await loadInvitedRequest(req.params.id, req.org.id);
  await one(`UPDATE request_invitations SET viewed_at = coalesce(viewed_at, now())
              WHERE request_id = $1 AND supplier_organization_id = $2 RETURNING request_id`, [request.id, req.org.id]);
  const items = await many(
    'SELECT id, product_name, specifications, quantity, unit FROM purchase_request_items WHERE request_id = $1 ORDER BY position', [request.id]);
  const quotation = await one(
    `SELECT q.*, (SELECT json_agg(json_build_object('request_item_id', qi.request_item_id, 'unit_price', qi.unit_price,
                   'quantity', qi.quantity, 'notes', qi.notes)) FROM quotation_items qi WHERE qi.quotation_id = q.id) AS items
       FROM quotations q WHERE q.request_id = $1 AND q.supplier_organization_id = $2`, [request.id, req.org.id]);
  const canQuote = request.status === 'open' && new Date(request.deadline) > new Date()
    && (!quotation || ['submitted', 'withdrawn'].includes(quotation.status));
  res.json({ request, items, quotation, can_quote: canQuote });
}));

/** Submit a new quotation or revise an existing one before the deadline. */
router.post('/inbox/:id/quotation', asyncHandler(async (req, res) => {
  const request = await loadInvitedRequest(req.params.id, req.org.id);
  if (request.status !== 'open' || new Date(request.deadline) <= new Date()) {
    throw badRequest('This request is no longer accepting quotations');
  }
  const b = req.body || {};
  const deliveryDays = num(b.delivery_days, 'Delivery time (days)', { required: true, min: 0, max: 365, integer: true });
  const validUntil = date(b.valid_until, 'Valid until');
  if (validUntil && validUntil < new Date().toISOString().slice(0, 10)) throw badRequest('Validity date cannot be in the past');
  const paymentTerms = str(b.payment_terms, 'Payment terms', { max: 200 });
  const notes = str(b.notes, 'Notes', { max: 2000 });
  const requestItems = await many('SELECT id, quantity FROM purchase_request_items WHERE request_id = $1', [request.id]);
  const given = Array.isArray(b.items) ? b.items : [];
  const lines = requestItems.map((ri) => {
    const line = given.find((g) => g.request_item_id === ri.id);
    if (!line) throw badRequest('Please quote a price for every requested item');
    return {
      request_item_id: ri.id,
      unit_price: num(line.unit_price, 'Unit price', { required: true, min: 0, max: 1e10 }),
      quantity: Number(ri.quantity),
      notes: str(line.notes, 'Item notes', { max: 500 }),
    };
  });
  const total = Math.round(lines.reduce((s, l) => s + l.unit_price * l.quantity, 0) * 100) / 100;

  const existing = await one('SELECT id, status FROM quotations WHERE request_id = $1 AND supplier_organization_id = $2', [request.id, req.org.id]);
  if (existing && !['submitted', 'withdrawn'].includes(existing.status)) throw badRequest('This quotation can no longer be changed');

  const quotation = await transaction(async (db) => {
    let q;
    if (existing) {
      ({ rows: [q] } = await db.query(
        `UPDATE quotations SET status = 'submitted', delivery_days = $2, valid_until = $3, payment_terms = $4, notes = $5,
                total_amount = $6, submitted_by = $7, updated_at = now() WHERE id = $1 RETURNING *`,
        [existing.id, deliveryDays, validUntil, paymentTerms, notes, total, req.user.id]));
      await db.query('DELETE FROM quotation_items WHERE quotation_id = $1', [q.id]);
    } else {
      ({ rows: [q] } = await db.query(
        `INSERT INTO quotations (request_id, supplier_organization_id, submitted_by, delivery_days, valid_until, payment_terms, notes, total_amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [request.id, req.org.id, req.user.id, deliveryDays, validUntil, paymentTerms, notes, total]));
    }
    for (const l of lines) {
      await db.query('INSERT INTO quotation_items (quotation_id, request_item_id, unit_price, quantity, notes) VALUES ($1, $2, $3, $4, $5)',
        [q.id, l.request_item_id, l.unit_price, l.quantity, l.notes]);
    }
    await notifyOrg(db, request.buyer_organization_id, {
      type: 'quotation', title: existing ? 'Quotation revised' : 'New quotation received',
      message: `${req.org.name} ${existing ? 'revised its' : 'submitted a'} quotation for "${request.title}".`,
      link: `/requests/${request.id}`,
    });
    await audit(db, { orgId: req.org.id, userId: req.user.id, action: existing ? 'quotation.revised' : 'quotation.submitted',
      recordType: 'quotation', recordId: q.id, details: { request: request.reference, total } });
    return q;
  });
  res.status(existing ? 200 : 201).json({ quotation });
}));

router.get('/', asyncHandler(async (req, res) => {
  const quotations = await many(
    `SELECT q.id, q.reference, q.status, q.total_amount, q.delivery_days, q.valid_until, q.submitted_at, q.updated_at,
            pr.id AS request_id, pr.reference AS request_reference, pr.title AS request_title, pr.status AS request_status,
            pr.deadline, b.name AS buyer_name, po.id AS order_id, po.reference AS order_reference
       FROM quotations q JOIN purchase_requests pr ON pr.id = q.request_id
       JOIN organizations b ON b.id = pr.buyer_organization_id
       LEFT JOIN purchase_orders po ON po.quotation_id = q.id
      WHERE q.supplier_organization_id = $1 ORDER BY q.updated_at DESC`, [req.org.id]);
  res.json({ quotations });
}));

router.post('/:id/withdraw', asyncHandler(async (req, res) => {
  const id = requireUuid(req.params.id);
  const q = await one(
    `SELECT q.*, pr.title, pr.status AS request_status, pr.buyer_organization_id FROM quotations q
       JOIN purchase_requests pr ON pr.id = q.request_id WHERE q.id = $1 AND q.supplier_organization_id = $2`, [id, req.org.id]);
  if (!q) throw notFound('Quotation not found');
  if (q.status !== 'submitted' || q.request_status !== 'open') throw badRequest('Only submitted quotations on open requests can be withdrawn');
  await one(`UPDATE quotations SET status = 'withdrawn', updated_at = now() WHERE id = $1 RETURNING id`, [id]);
  await notifyOrg(null, q.buyer_organization_id, {
    type: 'quotation', title: 'Quotation withdrawn', message: `${req.org.name} withdrew its quotation for "${q.title}".`,
    link: `/requests/${q.request_id}`,
  });
  await audit(null, { orgId: req.org.id, userId: req.user.id, action: 'quotation.withdrawn', recordType: 'quotation', recordId: id });
  res.json({ ok: true });
}));

export default router;
