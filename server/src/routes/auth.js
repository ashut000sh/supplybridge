import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { one, many, transaction } from '../db.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { asyncHandler, badRequest, conflict, unauthorized } from '../utils/errors.js';
import { email, oneOf, password, str } from '../utils/validate.js';
import { audit } from '../services/audit.js';

const router = Router();

export async function loadMemberships(userId) {
  return many(
    `SELECT o.id, o.name, o.org_type, o.city, o.status, m.role
       FROM memberships m JOIN organizations o ON o.id = m.organization_id
      WHERE m.user_id = $1
      ORDER BY m.created_at`,
    [userId],
  );
}

function publicUser(u) {
  return { id: u.id, full_name: u.full_name, email: u.email, phone: u.phone || null, is_platform_admin: u.is_platform_admin };
}

router.post('/register', asyncHandler(async (req, res) => {
  const b = req.body || {};
  const fullName = str(b.full_name, 'Full name', { required: true, max: 120, min: 2 });
  const mail = email(b.email);
  const exists = await one('SELECT 1 FROM users WHERE lower(email) = $1', [mail]);
  if (exists) throw conflict('An account with this email already exists');
  const pass = password(b.password);
  const o = b.organization || {};
  const orgName = str(o.name, 'Organisation name', { required: true, max: 160, min: 2 });
  const orgType = oneOf(o.org_type, 'Organisation type', ['buyer', 'supplier', 'both']);


  const hash = await bcrypt.hash(pass, 10);
  const user = await transaction(async (db) => {
    const { rows: [u] } = await db.query(
      `INSERT INTO users (full_name, email, password_hash, phone) VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, phone, is_platform_admin`,
      [fullName, mail, hash, str(b.phone, 'Phone', { max: 40 })],
    );
    const { rows: [org] } = await db.query(
      `INSERT INTO organizations (name, org_type, industry, city, address, phone, email)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [orgName, orgType, str(o.industry, 'Industry', { max: 120 }), str(o.city, 'City', { max: 80 }),
        str(o.address, 'Address', { max: 240 }), str(o.phone, 'Organisation phone', { max: 40 }), mail],
    );
    await db.query(`INSERT INTO memberships (organization_id, user_id, role) VALUES ($1, $2, 'owner')`, [org.id, u.id]);
    await audit(db, { orgId: org.id, userId: u.id, action: 'organization.registered', recordType: 'organization', recordId: org.id });
    return u;
  });

  res.status(201).json({ token: signToken(user), user: publicUser(user), memberships: await loadMemberships(user.id) });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const mail = String(req.body?.email || '').trim().toLowerCase();
  const pass = String(req.body?.password || '');
  if (!mail || !pass) throw badRequest('Email and password are required');
  const user = await one('SELECT * FROM users WHERE lower(email) = $1', [mail]);
  const ok = user && (await bcrypt.compare(pass, user.password_hash));
  if (!ok) throw unauthorized('Incorrect email or password');
  if (user.status !== 'active') throw unauthorized('This account has been disabled');
  await one('UPDATE users SET last_login_at = now() WHERE id = $1 RETURNING id', [user.id]);
  res.json({ token: signToken(user), user: publicUser(user), memberships: await loadMemberships(user.id) });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const user = await one('SELECT id, full_name, email, phone, is_platform_admin FROM users WHERE id = $1', [req.user.id]);
  res.json({ user: publicUser(user), memberships: await loadMemberships(req.user.id) });
}));

router.put('/me', authenticate, asyncHandler(async (req, res) => {
  const fullName = str(req.body?.full_name, 'Full name', { required: true, max: 120, min: 2 });
  const phone = str(req.body?.phone, 'Phone', { max: 40 });
  const user = await one(
    'UPDATE users SET full_name = $2, phone = $3 WHERE id = $1 RETURNING id, full_name, email, phone, is_platform_admin',
    [req.user.id, fullName, phone],
  );
  res.json({ user: publicUser(user) });
}));

router.put('/password', authenticate, asyncHandler(async (req, res) => {
  const current = String(req.body?.current_password || '');
  const next = password(req.body?.new_password);
  const user = await one('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!(await bcrypt.compare(current, user.password_hash))) throw badRequest('Current password is incorrect');
  await one('UPDATE users SET password_hash = $2 WHERE id = $1 RETURNING id', [req.user.id, await bcrypt.hash(next, 10)]);
  res.json({ ok: true });
}));

export default router;
