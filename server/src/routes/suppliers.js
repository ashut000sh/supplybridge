import { Router } from 'express';
import { one, many, query } from '../db.js';
import { requireBuyer, requireRole } from '../middleware/auth.js';
import { asyncHandler, badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { num, oneOf, requireUuid, str } from '../utils/validate.js';
import { audit } from '../services/audit.js';
import { notifyOrg } from '../services/notify.js';

const router = Router();

const RATING_SQL = `
  (SELECT json_build_object('count', count(*), 'total', round(avg(total_score), 2),
          'quality', round(avg(quality_score), 2), 'delivery', round(avg(delivery_score), 2))
     FROM supplier_evaluations e WHERE e.supplier_organization_id = o.id) AS platform_rating`;

/** Public supplier directory – any active supplier organisation. */
router.get('/directory', asyncHandler(async (req, res) => {
  const q = str(req.query.q, 'Search', { max: 100 });
  const category = req.query.category ? num(req.query.category, 'Category', { integer: true }) : null;
  const params = [req.org.id];
  let where = `o.org_type IN ('supplier', 'both') AND o.status = 'active' AND o.id <> $1`;
  if (q) { params.push(`%${q}%`); where += ` AND (o.name ILIKE $${params.length} OR o.city ILIKE $${params.length} OR o.industry ILIKE $${params.length})`; }
  if (category) { params.push(category); where += ` AND EXISTS (SELECT 1 FROM supplier_categories sc WHERE sc.supplier_organization_id = o.id AND sc.category_id = $${params.length})`; }
  const suppliers = await many(
    `SELECT o.id, o.name, o.city, o.industry, o.description,
            (SELECT coalesce(json_agg(c.name ORDER BY c.name), '[]'::json) FROM supplier_categories sc
               JOIN product_categories c ON c.id = sc.category_id WHERE sc.supplier_organization_id = o.id) AS categories,
            (SELECT count(*) FROM products p WHERE p.organization_id = o.id AND p.is_active) AS product_count,
            r.id AS relationship_id, r.status AS relationship_status,
            ${RATING_SQL}
       FROM organizations o
       LEFT JOIN supplier_relationships r ON r.supplier_organization_id = o.id AND r.buyer_organization_id = $1
      WHERE ${where}
      ORDER BY o.name`, params);
  res.json({ suppliers });
}));

router.get('/profile/:id', asyncHandler(async (req, res) => {
  const id = requireUuid(req.params.id);
  const supplier = await one(
    `SELECT o.id, o.name, o.city, o.address, o.industry, o.description, o.email, o.phone, o.created_at, ${RATING_SQL}
       FROM organizations o WHERE o.id = $1 AND o.org_type IN ('supplier', 'both') AND o.status = 'active'`, [id]);
  if (!supplier) throw notFound('Supplier not found');
  const [categories, products, relationship, myEvaluations, orders] = await Promise.all([
    many(`SELECT c.id, c.name FROM supplier_categories sc JOIN product_categories c ON c.id = sc.category_id
           WHERE sc.supplier_organization_id = $1 ORDER BY c.name`, [id]),
    many(`SELECT p.id, p.name, p.description, p.unit, p.reference_price, c.name AS category
            FROM products p LEFT JOIN product_categories c ON c.id = p.category_id
           WHERE p.organization_id = $1 AND p.is_active ORDER BY p.name`, [id]),
    one(`SELECT id, status, created_at FROM supplier_relationships
          WHERE buyer_organization_id = $1 AND supplier_organization_id = $2`, [req.org.id, id]),
    // Evaluations are private: only the current organisation's own evaluations are returned.
    many(`SELECT e.id, e.price_score, e.quality_score, e.delivery_score, e.total_score, e.comments, e.created_at,
                 po.reference AS order_reference
            FROM supplier_evaluations e LEFT JOIN purchase_orders po ON po.id = e.order_id
           WHERE e.buyer_organization_id = $1 AND e.supplier_organization_id = $2
           ORDER BY e.created_at DESC`, [req.org.id, id]),
    one(`SELECT count(*) AS count, coalesce(sum(total_amount), 0) AS spend FROM purchase_orders
          WHERE buyer_organization_id = $1 AND supplier_organization_id = $2 AND status <> 'cancelled'`, [req.org.id, id]),
  ]);
  res.json({ supplier: { ...supplier, categories }, products, relationship, my_evaluations: myEvaluations, my_orders: orders });
}));

/* ---------------- Relationships ---------------- */

router.get('/relationships', asyncHandler(async (req, res) => {
  const asBuyer = await many(
    `SELECT r.id, r.status, r.message, r.created_at, r.updated_at, o.id AS org_id, o.name AS org_name, o.city,
            (SELECT round(avg(total_score), 2) FROM supplier_evaluations e
              WHERE e.supplier_organization_id = o.id AND e.buyer_organization_id = $1) AS my_score,
            (SELECT count(*) FROM purchase_orders po WHERE po.buyer_organization_id = $1
              AND po.supplier_organization_id = o.id AND po.status <> 'cancelled') AS order_count
       FROM supplier_relationships r JOIN organizations o ON o.id = r.supplier_organization_id
      WHERE r.buyer_organization_id = $1 ORDER BY o.name`, [req.org.id]);
  const asSupplier = await many(
    `SELECT r.id, r.status, r.message, r.created_at, r.updated_at, o.id AS org_id, o.name AS org_name, o.city,
            (SELECT count(*) FROM purchase_orders po WHERE po.supplier_organization_id = $1
              AND po.buyer_organization_id = o.id AND po.status <> 'cancelled') AS order_count
       FROM supplier_relationships r JOIN organizations o ON o.id = r.buyer_organization_id
      WHERE r.supplier_organization_id = $1 ORDER BY o.name`, [req.org.id]);
  res.json({ suppliers: asBuyer, customers: asSupplier });
}));

router.post('/relationships', requireBuyer, asyncHandler(async (req, res) => {
  const supplierId = requireUuid(req.body?.supplier_organization_id, 'supplier');
  if (supplierId === req.org.id) throw badRequest('You cannot connect with your own organisation');
  const supplier = await one(
    `SELECT id, name FROM organizations WHERE id = $1 AND org_type IN ('supplier', 'both') AND status = 'active'`, [supplierId]);
  if (!supplier) throw notFound('Supplier not found');
  const message = str(req.body?.message, 'Message', { max: 500 });
  const existing = await one(
    'SELECT * FROM supplier_relationships WHERE buyer_organization_id = $1 AND supplier_organization_id = $2', [req.org.id, supplierId]);
  let rel;
  if (existing) {
    if (existing.status === 'active' || existing.status === 'pending') throw conflict('A connection with this supplier already exists');
    rel = await one(`UPDATE supplier_relationships SET status = 'pending', message = $2, updated_at = now() WHERE id = $1 RETURNING *`,
      [existing.id, message]);
  } else {
    rel = await one(
      `INSERT INTO supplier_relationships (buyer_organization_id, supplier_organization_id, message) VALUES ($1, $2, $3) RETURNING *`,
      [req.org.id, supplierId, message]);
  }
  await notifyOrg(null, supplierId, {
    type: 'relationship', title: 'New connection request',
    message: `${req.org.name} wants to add you as a supplier.`, link: '/network',
  });
  await audit(null, { orgId: req.org.id, userId: req.user.id, action: 'relationship.requested', recordType: 'relationship', recordId: rel.id, details: { supplier: supplier.name } });
  res.status(201).json({ relationship: rel });
}));

router.patch('/relationships/:id', requireRole('owner', 'procurement_officer', 'supplier_staff'), asyncHandler(async (req, res) => {
  const id = requireUuid(req.params.id);
  const action = oneOf(req.body?.action, 'Action', ['accept', 'decline', 'end']);
  const rel = await one(
    `SELECT r.*, b.name AS buyer_name, s.name AS supplier_name FROM supplier_relationships r
       JOIN organizations b ON b.id = r.buyer_organization_id JOIN organizations s ON s.id = r.supplier_organization_id
      WHERE r.id = $1 AND (r.buyer_organization_id = $2 OR r.supplier_organization_id = $2)`, [id, req.org.id]);
  if (!rel) throw notFound('Connection not found');
  const isSupplier = rel.supplier_organization_id === req.org.id;
  let status;
  if (action === 'accept' || action === 'decline') {
    if (!isSupplier) throw forbidden('Only the supplier can respond to a connection request');
    if (rel.status !== 'pending') throw badRequest('This request has already been answered');
    status = action === 'accept' ? 'active' : 'declined';
  } else {
    if (rel.status !== 'active' && rel.status !== 'pending') throw badRequest('This connection is not active');
    status = 'ended';
  }
  const updated = await one('UPDATE supplier_relationships SET status = $2, updated_at = now() WHERE id = $1 RETURNING *', [id, status]);
  const otherOrg = isSupplier ? rel.buyer_organization_id : rel.supplier_organization_id;
  const verb = { active: 'accepted your connection request', declined: 'declined your connection request', ended: 'ended the connection' }[status];
  await notifyOrg(null, otherOrg, {
    type: 'relationship', title: 'Connection update', message: `${req.org.name} ${verb}.`, link: '/network',
  });
  await audit(null, { orgId: req.org.id, userId: req.user.id, action: `relationship.${status}`, recordType: 'relationship', recordId: id });
  res.json({ relationship: updated });
}));

export default router;
