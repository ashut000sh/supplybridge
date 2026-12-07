import { Router } from 'express';
import { one, many } from '../db.js';
import { requirePlatformAdmin } from '../middleware/auth.js';
import { asyncHandler, notFound } from '../utils/errors.js';
import { oneOf, requireUuid } from '../utils/validate.js';
import { audit } from '../services/audit.js';

const router = Router();
router.use(requirePlatformAdmin);

router.get('/overview', asyncHandler(async (_req, res) => {
  const stats = await one(`SELECT
      (SELECT count(*) FROM organizations) AS organizations,
      (SELECT count(*) FROM organizations WHERE org_type IN ('buyer', 'both')) AS buyers,
      (SELECT count(*) FROM organizations WHERE org_type IN ('supplier', 'both')) AS suppliers,
      (SELECT count(*) FROM users) AS users,
      (SELECT count(*) FROM purchase_requests WHERE status <> 'draft') AS requests,
      (SELECT count(*) FROM quotations) AS quotations,
      (SELECT count(*) FROM purchase_orders WHERE status <> 'cancelled') AS orders,
      (SELECT coalesce(sum(total_amount), 0) FROM purchase_orders WHERE status IN ('approved', 'dispatched', 'received', 'completed')) AS order_value`);
  const organizations = await many(
    `SELECT o.id, o.name, o.org_type, o.city, o.status, o.created_at,
            (SELECT count(*) FROM memberships m WHERE m.organization_id = o.id) AS members,
            (SELECT count(*) FROM purchase_orders po WHERE po.buyer_organization_id = o.id OR po.supplier_organization_id = o.id) AS orders
       FROM organizations o ORDER BY o.created_at DESC`);
  const users = await many(
    `SELECT u.id, u.full_name, u.email, u.is_platform_admin, u.status, u.last_login_at, u.created_at,
            (SELECT string_agg(o.name, ', ') FROM memberships m JOIN organizations o ON o.id = m.organization_id WHERE m.user_id = u.id) AS organizations
       FROM users u ORDER BY u.created_at DESC`);
  res.json({ stats, organizations, users });
}));

router.patch('/organizations/:id', asyncHandler(async (req, res) => {
  const id = requireUuid(req.params.id);
  const status = oneOf(req.body?.status, 'Status', ['active', 'suspended']);
  const org = await one('UPDATE organizations SET status = $2 WHERE id = $1 RETURNING id, name, status', [id, status]);
  if (!org) throw notFound('Organisation not found');
  await audit(null, { orgId: id, userId: req.user.id, action: `admin.organization_${status}`, recordType: 'organization', recordId: id });
  res.json({ organization: org });
}));

export default router;
