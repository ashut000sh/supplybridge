import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { one, many, query, transaction } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import { asyncHandler, badRequest, conflict, notFound } from '../utils/errors.js';
import { email, num, oneOf, password, requireUuid, str } from '../utils/validate.js';
import { audit } from '../services/audit.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  const org = await one('SELECT * FROM organizations WHERE id = $1', [req.org.id]);
  const categories = await many(
    `SELECT c.id, c.name FROM supplier_categories sc JOIN product_categories c ON c.id = sc.category_id
      WHERE sc.supplier_organization_id = $1 ORDER BY c.name`, [req.org.id]);
  res.json({ organization: org, categories, role: req.org.role });
}));

router.put('/', requireRole('owner'), asyncHandler(async (req, res) => {
  const b = req.body || {};
  const org = await one(
    `UPDATE organizations SET name = $2, industry = $3, description = $4, address = $5, city = $6,
            email = $7, phone = $8, pan_number = $9
      WHERE id = $1 RETURNING *`,
    [req.org.id,
      str(b.name, 'Organisation name', { required: true, min: 2, max: 160 }),
      str(b.industry, 'Industry', { max: 120 }),
      str(b.description, 'Description', { max: 1000 }),
      str(b.address, 'Address', { max: 240 }),
      str(b.city, 'City', { max: 80 }),
      b.email ? email(b.email) : null,
      str(b.phone, 'Phone', { max: 40 }),
      str(b.pan_number, 'PAN number', { max: 20 })],
  );
  await audit(null, { orgId: req.org.id, userId: req.user.id, action: 'organization.updated', recordType: 'organization', recordId: req.org.id });
  res.json({ organization: org });
}));

router.put('/weights', requireRole('owner'), asyncHandler(async (req, res) => {
  const price = num(req.body?.price, 'Price weight', { required: true, min: 0, max: 100 });
  const quality = num(req.body?.quality, 'Quality weight', { required: true, min: 0, max: 100 });
  const delivery = num(req.body?.delivery, 'Delivery weight', { required: true, min: 0, max: 100 });
  if (Math.abs(price + quality + delivery - 100) > 0.001) throw badRequest('Weights must add up to 100%');
  const org = await one(
    `UPDATE organizations SET weight_price = $2, weight_quality = $3, weight_delivery = $4 WHERE id = $1
     RETURNING weight_price, weight_quality, weight_delivery`,
    [req.org.id, price, quality, delivery],
  );
  await audit(null, { orgId: req.org.id, userId: req.user.id, action: 'scoring.weights_updated', recordType: 'organization', recordId: req.org.id, details: { price, quality, delivery } });
  res.json({ weights: { price: org.weight_price, quality: org.weight_quality, delivery: org.weight_delivery } });
}));

router.put('/categories', requireRole('owner'), asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body?.category_ids) ? req.body.category_ids.map((n) => num(n, 'Category', { integer: true, min: 1 })) : [];
  await transaction(async (db) => {
    await db.query('DELETE FROM supplier_categories WHERE supplier_organization_id = $1', [req.org.id]);
    for (const id of ids) {
      await db.query(
        'INSERT INTO supplier_categories (supplier_organization_id, category_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [req.org.id, id],
      );
    }
  });
  res.json({ ok: true });
}));

router.get('/members', asyncHandler(async (req, res) => {
  const members = await many(
    `SELECT m.id, m.role, m.created_at, u.id AS user_id, u.full_name, u.email, u.last_login_at
       FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.organization_id = $1 ORDER BY m.created_at`, [req.org.id]);
  res.json({ members });
}));

const roleOptions = (org) => (org.type === 'buyer' ? ['owner', 'procurement_officer']
  : org.type === 'supplier' ? ['owner', 'supplier_staff'] : ['owner', 'procurement_officer', 'supplier_staff']);

router.post('/members', requireRole('owner'), asyncHandler(async (req, res) => {
  const mail = email(req.body?.email);
  const role = oneOf(req.body?.role, 'Role', roleOptions(req.org));
  let user = await one('SELECT id FROM users WHERE lower(email) = $1', [mail]);
  let created = false;
  if (!user) {
    const fullName = str(req.body?.full_name, 'Full name', { required: true, min: 2, max: 120 });
    const pass = password(req.body?.password);
    user = await one('INSERT INTO users (full_name, email, password_hash) VALUES ($1, $2, $3) RETURNING id',
      [fullName, mail, await bcrypt.hash(pass, 10)]);
    created = true;
  }
  const existing = await one('SELECT 1 FROM memberships WHERE organization_id = $1 AND user_id = $2', [req.org.id, user.id]);
  if (existing) throw conflict('This user is already a member of your organisation');
  await query('INSERT INTO memberships (organization_id, user_id, role) VALUES ($1, $2, $3)', [req.org.id, user.id, role]);
  await audit(null, { orgId: req.org.id, userId: req.user.id, action: 'member.added', recordType: 'user', recordId: user.id, details: { email: mail, role } });
  res.status(201).json({ ok: true, created_account: created });
}));

router.patch('/members/:id', requireRole('owner'), asyncHandler(async (req, res) => {
  const id = requireUuid(req.params.id);
  const role = oneOf(req.body?.role, 'Role', roleOptions(req.org));
  const m = await one('SELECT * FROM memberships WHERE id = $1 AND organization_id = $2', [id, req.org.id]);
  if (!m) throw notFound('Member not found');
  if (m.role === 'owner' && role !== 'owner') await ensureAnotherOwner(req.org.id, m.id);
  await query('UPDATE memberships SET role = $2 WHERE id = $1', [id, role]);
  res.json({ ok: true });
}));

router.delete('/members/:id', requireRole('owner'), asyncHandler(async (req, res) => {
  const id = requireUuid(req.params.id);
  const m = await one('SELECT * FROM memberships WHERE id = $1 AND organization_id = $2', [id, req.org.id]);
  if (!m) throw notFound('Member not found');
  if (m.user_id === req.user.id) throw badRequest('You cannot remove yourself');
  if (m.role === 'owner') await ensureAnotherOwner(req.org.id, m.id);
  await query('DELETE FROM memberships WHERE id = $1', [id]);
  await audit(null, { orgId: req.org.id, userId: req.user.id, action: 'member.removed', recordType: 'user', recordId: m.user_id });
  res.json({ ok: true });
}));

async function ensureAnotherOwner(orgId, membershipId) {
  const other = await one(
    `SELECT 1 FROM memberships WHERE organization_id = $1 AND role = 'owner' AND id <> $2 LIMIT 1`, [orgId, membershipId]);
  if (!other) throw badRequest('An organisation must keep at least one owner');
}

router.get('/audit', requireRole('owner'), asyncHandler(async (req, res) => {
  const limit = Math.min(200, Number(req.query.limit) || 100);
  const logs = await many(
    `SELECT a.id, a.action, a.record_type, a.record_id, a.details, a.created_at, u.full_name AS user_name
       FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.organization_id = $1 ORDER BY a.created_at DESC, a.id DESC LIMIT $2`, [req.org.id, limit]);
  res.json({ logs });
}));

export default router;
