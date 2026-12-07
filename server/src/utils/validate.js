import { badRequest } from './errors.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);

export function requireUuid(v, name = 'id') {
  if (!isUuid(v)) throw badRequest(`Invalid ${name}`);
  return v;
}

export function str(v, name, { required = false, max = 500, min = 0 } = {}) {
  if (v === undefined || v === null || (typeof v === 'string' && v.trim() === '')) {
    if (required) throw badRequest(`${name} is required`);
    return null;
  }
  if (typeof v !== 'string') throw badRequest(`${name} must be text`);
  const s = v.trim();
  if (s.length < min) throw badRequest(`${name} must be at least ${min} characters`);
  if (s.length > max) throw badRequest(`${name} must be at most ${max} characters`);
  return s;
}

export function email(v) {
  const s = str(v, 'Email', { required: true, max: 200 });
  if (!EMAIL_RE.test(s)) throw badRequest('Email address is not valid');
  return s.toLowerCase();
}

export function num(v, name, { required = false, min = -Infinity, max = Infinity, integer = false } = {}) {
  if (v === undefined || v === null || v === '') {
    if (required) throw badRequest(`${name} is required`);
    return null;
  }
  const n = Number(v);
  if (!Number.isFinite(n)) throw badRequest(`${name} must be a number`);
  if (integer && !Number.isInteger(n)) throw badRequest(`${name} must be a whole number`);
  if (n < min || n > max) throw badRequest(`${name} must be between ${min} and ${max}`);
  return n;
}

export function oneOf(v, name, values, { required = true } = {}) {
  if (v === undefined || v === null || v === '') {
    if (required) throw badRequest(`${name} is required`);
    return null;
  }
  if (!values.includes(v)) throw badRequest(`${name} must be one of: ${values.join(', ')}`);
  return v;
}

export function date(v, name, { required = false } = {}) {
  if (!v) {
    if (required) throw badRequest(`${name} is required`);
    return null;
  }
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw badRequest(`${name} is not a valid date`);
  return v;
}

export function password(v) {
  const s = typeof v === 'string' ? v : '';
  if (s.length < 8) throw badRequest('Password must be at least 8 characters');
  if (s.length > 128) throw badRequest('Password is too long');
  return s;
}
