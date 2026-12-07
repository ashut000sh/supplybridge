import { Router } from 'express';
import { one, many, transaction } from '../db.js';
import { asyncHandler, badRequest, forbidden, notFound } from '../utils/errors.js';
import { date, num, requireUuid, str } from '../utils/validate.js';
import { audit } from '../services/audit.js';
import { notifyOrg } from '../services/notify.js';
import { deliveryScoreFromDates, weightedScore } from '../services/scoring.js';

const router = Router();

/** Loads an order the current organisation is party to (as buyer or supplier). */
async function loadOrder(id, orgId) {
  requireUuid(id);
  const o = await one(
    `SELECT po.*, b.name AS buyer_name, b.city AS buyer_city, s.name AS supplier_name, s.city AS supplier_city,
            pr.reference AS request_reference, pr.title AS request_title, pr.delivery_location,
            q.reference AS quotation_reference, q.payment_terms, q.delivery_days,
            cu.full_name AS created_by_name, au.full_name AS approved_by_name
       FROM purchase_orders po
       JOIN organizations b ON b.id = po.buyer_organization_id
       JOIN organizations s ON s.id = po.supplier_organization_id
       LEFT JOIN purchase_requests pr ON pr.id = po.request_id
       LEFT JOIN quotations q ON q.id = po.quotation_id
       LEFT JOIN users cu ON cu.id = po.created_by
       LEFT JOIN users au ON au.id = po.approved_by
      WHERE po.id = $1 AND (po.buyer_organization_id = $2 OR po.supplier_organization_id = $2)`, [id, orgId]);
  if (!o) throw notFound('Purchase order not found');
  return o;
}

function asBuyer(req, order) {
  if (order.buyer_organization_id !== req.org.id || req.org.role === 'supplier_staff') throw forbidden('Only the buying organisation can do this');
}
function asSupplier(req, order) {
  if (order.supplier_organization_id !== req.org.id || req.org.role === 'procurement_officer') throw forbidden('Only the supplier can do this');
}

router.get('/', asyncHandler(async (req, res) => {
  const side = req.query.side === 'supplier' ? 'supplier' : req.query.side === 'buyer' ? 'buyer' : null;
  const params = [req.org.id];
  let where = '(po.buyer_organization_id = $1 OR po.supplier_organization_id = $1)';
  if (side === 'buyer') where = 'po.buyer_organization_id = $1';
  if (side === 'supplier') where = 'po.supplier_organization_id = $1';
  if (req.query.status) { params.push(String(req.query.status)); where += ` AND po.status = $${params.length}`; }
  const orders = await many(
    `SELECT po.id, po.reference, po.status, po.order_date, po.expected_delivery_date, po.received_date, po.total_amount,
            po.buyer_organization_id, po.supplier_organization_id, b.name AS buyer_name, s.name AS supplier_name,
            pr.title AS request_title,
            (SELECT count(*) FROM purchase_order_items i WHERE i.order_id = po.id) AS item_count
       FROM purchase_orders po
       JOIN organizations b ON b.id = po.buyer_organization_id
       JOIN organizations s ON s.id = po.supplier_organization_id
       LEFT JOIN purchase_requests pr ON pr.id = po.request_id
      WHERE ${where} ORDER BY po.created_at DESC`, params);
  res.json({ orders });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const order = await loadOrder(req.params.id, req.org.id);
  const items = await many('SELECT * FROM purchase_order_items WHERE order_id = $1 ORDER BY product_description', [order.id]);
  const evaluation = await one(
    `SELECT e.*, u.full_name AS evaluated_by_name FROM supplier_evaluations e LEFT JOIN users u ON u.id = e.evaluated_by
      WHERE e.order_id = $1`, [order.id]);
  const isBuyer = order.buyer_organization_id === req.org.id;
  res.json({
    order,
    items,
    evaluation,
    perspective: isBuyer ? 'buyer' : 'supplier',
    suggested_delivery_score: deliveryScoreFromDates(order.expected_delivery_date, order.received_date),
    weights: req.org.weights,
  });
}));

router.post('/:id/approve', asyncHandler(async (req, res) => {
  const order = await loadOrder(req.params.id, req.org.id);
  asBuyer(req, order);
  if (req.org.role !== 'owner') throw forbidden('Only an owner can approve purchase orders');
  if (order.status !== 'pending_approval') throw badRequest('This order is not awaiting approval');
  await transaction(async (db) => {
    await db.query(`UPDATE purchase_orders SET status = 'approved', approved_by = $2, approved_at = now(), updated_at = now() WHERE id = $1`,
      [order.id, req.user.id]);
    await notifyOrg(db, order.supplier_organization_id, {
      type: 'order', title: 'New purchase order', link: `/orders/${order.id}`,
      message: `${order.buyer_name} issued ${order.reference} for "${order.request_title || 'your quotation'}".`,
    });
    await audit(db, { orgId: req.org.id, userId: req.user.id, action: 'order.approved', recordType: 'purchase_order', recordId: order.id, details: { reference: order.reference } });
  });
  res.json({ order: await loadOrder(order.id, req.org.id) });
}));

router.post('/:id/cancel', asyncHandler(async (req, res) => {
  const order = await loadOrder(req.params.id, req.org.id);
  asBuyer(req, order);
  if (!['pending_approval', 'approved'].includes(order.status)) throw badRequest('Orders can only be cancelled before dispatch');
  const reason = str(req.body?.reason, 'Reason', { max: 500 });
  await transaction(async (db) => {
    await db.query(`UPDATE purchase_orders SET status = 'cancelled', notes = coalesce($2, notes), updated_at = now() WHERE id = $1`, [order.id, reason]);
    if (order.status === 'approved') {
      await notifyOrg(db, order.supplier_organization_id, {
        type: 'order', title: 'Purchase order cancelled', link: `/orders/${order.id}`,
        message: `${order.buyer_name} cancelled ${order.reference}.`,
      });
    }
    await audit(db, { orgId: req.org.id, userId: req.user.id, action: 'order.cancelled', recordType: 'purchase_order', recordId: order.id, details: { reason } });
  });
  res.json({ order: await loadOrder(order.id, req.org.id) });
}));

router.post('/:id/dispatch', asyncHandler(async (req, res) => {
  const order = await loadOrder(req.params.id, req.org.id);
  asSupplier(req, order);
  if (order.status !== 'approved') throw badRequest('Only approved orders can be dispatched');
  await transaction(async (db) => {
    await db.query(`UPDATE purchase_orders SET status = 'dispatched', dispatched_at = now(), updated_at = now() WHERE id = $1`, [order.id]);
    await notifyOrg(db, order.buyer_organization_id, {
      type: 'order', title: 'Order dispatched', link: `/orders/${order.id}`,
      message: `${order.supplier_name} dispatched ${order.reference}. Expected by ${order.expected_delivery_date}.`,
    });
    await audit(db, { orgId: req.org.id, userId: req.user.id, action: 'order.dispatched', recordType: 'purchase_order', recordId: order.id });
  });
  res.json({ order: await loadOrder(order.id, req.org.id) });
}));

router.post('/:id/receive', asyncHandler(async (req, res) => {
  const order = await loadOrder(req.params.id, req.org.id);
  asBuyer(req, order);
  if (order.status !== 'dispatched') throw badRequest('Only dispatched orders can be marked as received');
  const receivedDate = date(req.body?.received_date, 'Received date') || new Date().toISOString().slice(0, 10);
  if (receivedDate < order.order_date) throw badRequest('Received date cannot be before the order date');
  const items = await many('SELECT id, quantity FROM purchase_order_items WHERE order_id = $1', [order.id]);
  const given = Array.isArray(req.body?.items) ? req.body.items : [];
  await transaction(async (db) => {
    for (const it of items) {
      const g = given.find((x) => x.id === it.id);
      const qty = g ? num(g.received_quantity, 'Received quantity', { min: 0, max: 1e9 }) : Number(it.quantity);
      await db.query('UPDATE purchase_order_items SET received_quantity = $2 WHERE id = $1', [it.id, qty ?? Number(it.quantity)]);
    }
    await db.query(`UPDATE purchase_orders SET status = 'received', received_date = $2, updated_at = now() WHERE id = $1`, [order.id, receivedDate]);
    await notifyOrg(db, order.supplier_organization_id, {
      type: 'order', title: 'Delivery confirmed', link: `/orders/${order.id}`,
      message: `${order.buyer_name} confirmed receipt of ${order.reference}.`,
    });
    await audit(db, { orgId: req.org.id, userId: req.user.id, action: 'order.received', recordType: 'purchase_order', recordId: order.id, details: { received_date: receivedDate } });
  });
  res.json({ order: await loadOrder(order.id, req.org.id) });
}));

/** Rate the supplier after delivery – feeds future quality and delivery scores. */
router.post('/:id/evaluate', asyncHandler(async (req, res) => {
  const order = await loadOrder(req.params.id, req.org.id);
  asBuyer(req, order);
  if (order.status !== 'received') throw badRequest('Orders can be evaluated after they are received');
  const quality = num(req.body?.quality_score, 'Quality score', { required: true, min: 0, max: 100 });
  const suggested = deliveryScoreFromDates(order.expected_delivery_date, order.received_date);
  const delivery = req.body?.delivery_score === undefined || req.body?.delivery_score === null || req.body?.delivery_score === ''
    ? suggested : num(req.body.delivery_score, 'Delivery score', { min: 0, max: 100 });
  const price = order.price_score === null ? 100 : Number(order.price_score);
  const total = weightedScore({ price, quality, delivery }, req.org.weights);
  const comments = str(req.body?.comments, 'Comments', { max: 1000 });
  const evaluation = await transaction(async (db) => {
    const { rows: [e] } = await db.query(
      `INSERT INTO supplier_evaluations (buyer_organization_id, supplier_organization_id, order_id, evaluated_by,
              price_score, quality_score, delivery_score, total_score, comments)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [req.org.id, order.supplier_organization_id, order.id, req.user.id, price, quality, delivery, total, comments]);
    await db.query(`UPDATE purchase_orders SET status = 'completed', updated_at = now() WHERE id = $1`, [order.id]);
    await notifyOrg(db, order.supplier_organization_id, {
      type: 'evaluation', title: 'You received a performance rating', link: `/orders/${order.id}`,
      message: `${order.buyer_name} rated ${order.reference}: ${total.toFixed(1)} / 100.`,
    });
    await audit(db, { orgId: req.org.id, userId: req.user.id, action: 'supplier.evaluated', recordType: 'supplier_evaluation', recordId: e.id,
      details: { order: order.reference, supplier: order.supplier_name, total } });
    return e;
  });
  res.status(201).json({ evaluation });
}));

export default router;
