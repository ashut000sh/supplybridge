import { Router } from 'express';
import { one, many, query } from '../db.js';
import { asyncHandler, notFound } from '../utils/errors.js';
import { requireUuid } from '../utils/validate.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  const notifications = await many(
    `SELECT n.id, n.notification_type, n.title, n.message, n.link, n.is_read, n.created_at, n.organization_id
       FROM notifications n WHERE n.user_id = $1 AND n.organization_id = $2
      ORDER BY n.created_at DESC LIMIT 100`, [req.user.id, req.org.id]);
  const { count } = await one('SELECT count(*) AS count FROM notifications WHERE user_id = $1 AND organization_id = $2 AND NOT is_read',
    [req.user.id, req.org.id]);
  res.json({ notifications, unread: count });
}));

router.get('/unread-count', asyncHandler(async (req, res) => {
  const { count } = await one('SELECT count(*) AS count FROM notifications WHERE user_id = $1 AND organization_id = $2 AND NOT is_read',
    [req.user.id, req.org.id]);
  res.json({ unread: count });
}));

router.post('/read-all', asyncHandler(async (req, res) => {
  await query('UPDATE notifications SET is_read = true WHERE user_id = $1 AND organization_id = $2 AND NOT is_read', [req.user.id, req.org.id]);
  res.json({ ok: true });
}));

router.post('/:id/read', asyncHandler(async (req, res) => {
  const id = requireUuid(req.params.id);
  const n = await one('UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2 RETURNING id', [id, req.user.id]);
  if (!n) throw notFound('Notification not found');
  res.json({ ok: true });
}));

export default router;
