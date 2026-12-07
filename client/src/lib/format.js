const TZ = 'Asia/Kathmandu';

const nprFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const nprFmt2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Nepalese Rupees with South Asian digit grouping: NPR 1,25,000 */
export const npr = (n, { decimals = false } = {}) =>
  n === null || n === undefined || Number.isNaN(Number(n)) ? '—' : `NPR ${(decimals ? nprFmt2 : nprFmt).format(Number(n))}`;

export const compactNpr = (n) => {
  const v = Number(n) || 0;
  if (v >= 1e7) return `NPR ${(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `NPR ${(v / 1e5).toFixed(2)} L`;
  if (v >= 1e3) return `NPR ${(v / 1e3).toFixed(1)}K`;
  return `NPR ${v.toFixed(0)}`;
};

export const num = (n, d = 0) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: d }));

const parse = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00+05:45`) : new Date(v));

export const date = (v) => (v ? parse(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: TZ }) : '—');

export const dateTime = (v) => (v ? new Date(v).toLocaleString('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ,
}) : '—');

export function timeAgo(v) {
  if (!v) return '';
  const s = (Date.now() - new Date(v).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return date(v);
}

export function timeLeft(v) {
  const s = (new Date(v).getTime() - Date.now()) / 1000;
  if (s <= 0) return 'Closed';
  if (s < 3600) return `${Math.ceil(s / 60)} min left`;
  if (s < 86400) return `${Math.floor(s / 3600)} h left`;
  return `${Math.floor(s / 86400)} days left`;
}

/** Today's date in Nepal as YYYY-MM-DD (for date inputs). */
export const todayNepal = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
export const addDaysIso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA', { timeZone: TZ }); };

export const titleCase = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const ROLE_LABEL = { owner: 'Owner', procurement_officer: 'Procurement officer', supplier_staff: 'Supplier staff' };
export const ORG_TYPE_LABEL = { buyer: 'Buyer', supplier: 'Supplier', both: 'Buyer & supplier' };
