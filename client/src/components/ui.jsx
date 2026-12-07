import { useEffect } from 'react';
import { LuX, LuLoaderCircle, LuInbox } from 'react-icons/lu';
import { Link } from '../lib/router.jsx';
import { titleCase } from '../lib/format.js';

export const cx = (...c) => c.filter(Boolean).join(' ');

const BUTTON = {
  primary: 'bg-brand-600 text-white shadow-sm shadow-brand-600/30 hover:bg-brand-500 focus-visible:outline-brand-600',
  secondary: 'bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:ring-slate-300',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  danger: 'bg-rose-600 text-white hover:bg-rose-500 shadow-sm shadow-rose-600/20',
  success: 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm shadow-emerald-600/20',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100',
};
const SIZE = { sm: 'h-8 px-3 text-xs gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-6 text-base gap-2' };

export function Button({ variant = 'primary', size = 'md', loading, icon: Icon, children, className, to, ...rest }) {
  const cls = cx('inline-flex items-center justify-center rounded-xl font-semibold transition-all duration-150 whitespace-nowrap',
    'focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98]',
    BUTTON[variant], SIZE[size], className);
  const content = (
    <>
      {loading ? <LuLoaderCircle className="size-4 animate-spin" /> : Icon && <Icon className="size-4" />}
      {children}
    </>
  );
  if (to) return <Link to={to} className={cls}>{content}</Link>;
  return <button className={cls} disabled={loading || rest.disabled} {...rest}>{content}</button>;
}

export function Card({ className, children, ...rest }) {
  return <div className={cx('rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/[0.03]', className)} {...rest}>{children}</div>;
}

export function CardHeader({ title, subtitle, action, icon: Icon }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
      <div className="flex items-center gap-3">
        {Icon && <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon className="size-[18px]" /></span>}
        <div>
          <h3 className="font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, back }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {back && <Link to={back.to} className="mb-2 inline-flex text-sm font-medium text-slate-500 hover:text-brand-600">← {back.label}</Link>}
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[1.75rem]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const TONES = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  brand: 'bg-brand-50 text-brand-700 ring-brand-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200',
  red: 'bg-rose-50 text-rose-700 ring-rose-200',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
};

export function Badge({ tone = 'slate', children, className, dot }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset', TONES[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

const STATUS_TONE = {
  draft: 'slate', open: 'green', closed: 'amber', awarded: 'brand', cancelled: 'red',
  submitted: 'blue', withdrawn: 'slate', accepted: 'green', rejected: 'red',
  pending_approval: 'amber', approved: 'blue', dispatched: 'violet', received: 'brand', completed: 'green',
  pending: 'amber', active: 'green', declined: 'red', ended: 'slate', suspended: 'red',
};
export const StatusBadge = ({ status, label }) => <Badge tone={STATUS_TONE[status] || 'slate'} dot>{label || titleCase(status)}</Badge>;

export function Field({ label, hint, error, children, className, required }) {
  return (
    <label className={cx('block', className)}>
      {label && <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}{required && <span className="text-rose-500"> *</span>}</span>}
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-rose-600">{error}</span>}
    </label>
  );
}

const INPUT = 'block rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm ring-1 ring-inset ring-slate-200 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-brand-500 disabled:bg-slate-50 disabled:text-slate-500 transition';
const width = (c) => (/(^|\s)w-/.test(c || '') ? null : 'w-full');
export const Input = ({ className, ...p }) => <input className={cx(INPUT, width(className), className)} {...p} />;
export const Textarea = ({ className, ...p }) => <textarea className={cx(INPUT, 'min-h-24 w-full', className)} {...p} />;
export const Select = ({ className, children, ...p }) => <select className={cx(INPUT, 'pr-9', width(className), className)} {...p}>{children}</select>;

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const width = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" role="dialog" aria-modal="true">
      <div className="animate-fade-in absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className={cx('animate-slide-up relative w-full overflow-hidden rounded-2xl bg-white shadow-2xl', width)}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close"><LuX className="size-5" /></button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

export function Spinner({ className }) {
  return <LuLoaderCircle className={cx('size-6 animate-spin text-brand-500', className)} />;
}

export function Loading({ label = 'Loading…' }) {
  return <div className="flex min-h-60 flex-col items-center justify-center gap-3 text-sm text-slate-500"><Spinner />{label}</div>;
}

export function ErrorState({ error, onRetry }) {
  return (
    <Card className="p-8 text-center">
      <p className="font-semibold text-slate-900">Something went wrong</p>
      <p className="mt-1 text-sm text-slate-500">{error?.message || 'Unable to load this page.'}</p>
      {onRetry && <Button variant="secondary" className="mt-4" onClick={onRetry}>Try again</Button>}
    </Card>
  );
}

export function EmptyState({ icon: Icon = LuInbox, title, message, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-50 to-violet-50 text-brand-500 ring-1 ring-brand-100"><Icon className="size-6" /></span>
      <p className="mt-4 font-semibold text-slate-900">{title}</p>
      {message && <p className="mt-1 max-w-sm text-sm text-slate-500">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, icon: Icon, tone = 'brand', trend }) {
  const tones = {
    brand: 'from-brand-500 to-violet-500 shadow-brand-500/30',
    green: 'from-emerald-500 to-teal-500 shadow-emerald-500/30',
    amber: 'from-amber-500 to-orange-500 shadow-amber-500/30',
    blue: 'from-sky-500 to-blue-500 shadow-sky-500/30',
    rose: 'from-rose-500 to-pink-500 shadow-rose-500/30',
  };
  return (
    <Card className="relative overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 truncate text-2xl font-bold tracking-tight text-slate-900">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
          {trend}
        </div>
        {Icon && <span className={cx('grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-lg', tones[tone])}><Icon className="size-5" /></span>}
      </div>
    </Card>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="inline-flex rounded-xl bg-slate-100 p-1">
      {tabs.map((t) => (
        <button key={t.value} onClick={() => onChange(t.value)}
          className={cx('rounded-lg px-3.5 py-1.5 text-sm font-medium transition',
            value === t.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800')}>
          {t.label}{t.count !== undefined && <span className="ml-1.5 text-xs text-slate-400">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Avatar({ name = '', className }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const hue = [...name].reduce((h, c) => h + c.charCodeAt(0), 0) % 6;
  const colors = ['from-brand-500 to-violet-500', 'from-emerald-500 to-teal-500', 'from-amber-500 to-orange-500',
    'from-sky-500 to-blue-500', 'from-rose-500 to-pink-500', 'from-fuchsia-500 to-purple-500'];
  return <span className={cx('grid shrink-0 place-items-center rounded-xl bg-gradient-to-br font-semibold text-white', colors[hue], className || 'size-9 text-sm')}>{initials || '?'}</span>;
}

/** Table with consistent styling. columns: [{ key, label, render, className, align }] */
export function Table({ columns, rows, onRowClick, empty, rowKey = 'id' }) {
  if (!rows?.length) return empty || null;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            {columns.map((c) => <th key={c.key} className={cx('whitespace-nowrap px-5 py-3', c.align === 'right' && 'text-right', c.className)}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r[rowKey]} onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={cx('transition', onRowClick && 'cursor-pointer hover:bg-slate-50/80')}>
              {columns.map((c) => (
                <td key={c.key} className={cx('px-5 py-3.5 align-middle', c.align === 'right' && 'whitespace-nowrap text-right tabular-nums', c.className)}>
                  {c.render ? c.render(r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ScoreBar({ value, tone = 'brand', label, small }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const color = { brand: 'from-brand-500 to-violet-500', green: 'from-emerald-500 to-teal-400', amber: 'from-amber-500 to-orange-400', blue: 'from-sky-500 to-blue-500' }[tone];
  return (
    <div>
      {label && <div className="mb-1 flex justify-between text-xs"><span className="text-slate-500">{label}</span><span className="font-semibold tabular-nums text-slate-700">{v.toFixed(1)}</span></div>}
      <div className={cx('overflow-hidden rounded-full bg-slate-100', small ? 'h-1.5' : 'h-2')}>
        <div className={cx('h-full rounded-full bg-gradient-to-r transition-all duration-500', color)} style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

export function ScoreRing({ value, size = 64, stroke = 7 }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = v >= 85 ? '#10b981' : v >= 70 ? '#6366f1' : v >= 55 ? '#f59e0b' : '#f43f5e';
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#eef2f7" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (v / 100) * c} style={{ transition: 'stroke-dashoffset .6s ease' }} />
      </svg>
      <span className="absolute font-bold tabular-nums text-slate-900" style={{ fontSize: size * 0.26 }}>{value === null || value === undefined ? '—' : v.toFixed(v === 100 ? 0 : 1)}</span>
    </div>
  );
}
