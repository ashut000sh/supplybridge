import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { one } from '../db.js';
import { forbidden, unauthorized, asyncHandler } from '../utils/errors.js';
import { isUuid } from '../utils/validate.js';

export function signToken(user) {
  return jwt.sign({ sub: user.id }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

/** Verifies the bearer token and loads the user. */
export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw unauthorized();
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw unauthorized('Your session has expired. Please sign in again.');
  }
  const user = await one(
    'SELECT id, full_name, email, is_platform_admin, status FROM users WHERE id = $1',
    [payload.sub],
  );
  if (!user || user.status !== 'active') throw unauthorized('Account is not active');
  req.user = user;
  next();
});

/**
 * Resolves the organisation the request acts for. The organisation id comes from the
 * X-Org-Id header, but it is only trusted after confirming a verified membership in
 * the database — never from the browser alone (tenant isolation).
 */
export const requireOrg = asyncHandler(async (req, _res, next) => {
  const orgId = req.headers['x-org-id'];
  if (!isUuid(orgId)) throw forbidden('Select an organisation to continue');
  const membership = await one(
    `SELECT m.role, o.id, o.name, o.org_type, o.status,
            o.weight_price, o.weight_quality, o.weight_delivery
       FROM memberships m JOIN organizations o ON o.id = m.organization_id
      WHERE m.user_id = $1 AND m.organization_id = $2`,
    [req.user.id, orgId],
  );
  if (!membership) throw forbidden('You are not a member of this organisation');
  if (membership.status !== 'active') throw forbidden('This organisation has been suspended');
  req.org = {
    id: membership.id,
    name: membership.name,
    type: membership.org_type,
    role: membership.role,
    canBuy: membership.org_type !== 'supplier',
    canSupply: membership.org_type !== 'buyer',
    weights: {
      price: Number(membership.weight_price),
      quality: Number(membership.weight_quality),
      delivery: Number(membership.weight_delivery),
    },
  };
  next();
});

export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.org.role)) return next(forbidden());
  next();
};

/** Buyer-side features (purchase requests, comparisons, purchase orders as buyer). */
export const requireBuyer = (req, _res, next) => {
  if (!req.org.canBuy) return next(forbidden('This feature is available to buying organisations'));
  if (req.org.role === 'supplier_staff') return next(forbidden());
  next();
};

/** Supplier-side features (quotations, catalogue, dispatching orders). */
export const requireSupplier = (req, _res, next) => {
  if (!req.org.canSupply) return next(forbidden('This feature is available to supplier organisations'));
  if (req.org.role === 'procurement_officer' && req.org.type === 'both') return next(forbidden());
  next();
};

export const requirePlatformAdmin = (req, _res, next) => {
  if (!req.user.is_platform_admin) return next(forbidden('Platform administrator access required'));
  next();
};
