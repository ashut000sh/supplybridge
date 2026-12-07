import { query } from '../db.js';

/**
 * Sends an in-app notification to every member of an organisation
 * (optionally only members with the given roles).
 */
export async function notifyOrg(db, orgId, { type, title, message, link, roles }) {
  const params = [orgId, type, title, message, link || null];
  let roleFilter = '';
  if (roles && roles.length) {
    params.push(`{${roles.join(',')}}`);
    roleFilter = `AND m.role = ANY($6::text[])`;
  }
  await (db || { query }).query(
    `INSERT INTO notifications (user_id, organization_id, notification_type, title, message, link)
     SELECT m.user_id, $1, $2, $3, $4, $5 FROM memberships m
      WHERE m.organization_id = $1 ${roleFilter}`,
    params,
  );
}
