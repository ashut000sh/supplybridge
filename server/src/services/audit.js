import { query } from '../db.js';

export async function audit(db, { orgId, userId, action, recordType, recordId, details }) {
  await (db || { query }).query(
    `INSERT INTO audit_logs (organization_id, user_id, action, record_type, record_id, details)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [orgId || null, userId || null, action, recordType || null, recordId ? String(recordId) : null,
      details ? JSON.stringify(details) : null],
  );
}
