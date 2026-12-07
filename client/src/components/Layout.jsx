import { useEffect, useRef, useState } from 'react';
import {
  LuLayoutDashboard, LuFileText, LuStore, LuHandshake, LuPackage, LuChartColumn, LuBell, LuSettings, LuShieldCheck,
  LuInbox, LuReceipt, LuBoxes, LuLogOut, LuMenu, LuX, LuChevronsUpDown, LuCheck, LuHistory, LuSearch, LuPlus,
} from 'react-icons/lu';
import { Link, useLocation, useNavigate } from '../lib/router.jsx';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import { ORG_TYPE_LABEL, ROLE_LABEL, timeAgo } from '../lib/format.js';
import { Avatar, cx } from './ui.jsx';

export function Logo({ light, className }) {
  return (
    <span className={cx('flex items-center gap-2.5', className)}>
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 shadow-lg shadow-brand-500/30">
        <svg viewBox="0 0 64 64" className="size-6"><path d="M14 40c6-10 12-14 18-14s12 4 18 14" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" /><path d="M20 40v-6M32 40V26M44 40v-6" stroke="#fff" strokeWidth="5" strokeLinecap="round" /></svg>
      </span>
      <span className={cx('text-lg font-bold tracking-tight', light ? 'text-white' : 'text-slate-900')}>Supply<span className="text-brand-400">Bridge</span></span>
    </span>
  );
}

function useNav() {
  const { isBuyer, isSupplier, isOwner, user, org } = useAuth();
  const sections = [];
  if (org) sections.push({ items: [{ to: '/dashboard', label: 'Dashboard', icon: LuLayoutDashboard }] });
  if (isBuyer) {
    sections.push({
      title: 'Buying',
      items: [
        { to: '/requests', label: 'Purchase requests', icon: LuFileText },
        { to: '/suppliers', label: 'Find suppliers', icon: LuStore },
        { to: '/network', label: isSupplier ? 'Network' : 'My suppliers', icon: LuHandshake },
        { to: '/orders', label: 'Purchase orders', icon: LuPackage },
        { to: '/reports', label: 'Reports & analytics', icon: LuChartColumn },
      ],
    });
  }
  if (isSupplier) {
    sections.push({
      title: 'Selling',
      items: [
        { to: '/inbox', label: 'Quotation requests', icon: LuInbox },
        { to: '/quotations', label: 'My quotations', icon: LuReceipt },
        ...(!isBuyer ? [{ to: '/orders', label: 'Orders received', icon: LuPackage }, { to: '/network', label: 'Customers', icon: LuHandshake }] : []),
        { to: '/catalog', label: 'Product catalogue', icon: LuBoxes },
      ],
    });
  }
  if (org) {
    sections.push({
      title: 'Organisation',
      items: [
        { to: '/notifications', label: 'Notifications', icon: LuBell },
        { to: '/settings', label: 'Settings', icon: LuSettings },
        ...(isOwner ? [{ to: '/audit', label: 'Audit log', icon: LuHistory }] : []),
      ],
    });
  }
  if (user?.is_platform_admin) sections.push({ title: 'Platform', items: [{ to: '/admin', label: 'Admin console', icon: LuShieldCheck }] });
  return sections;
}

function Sidebar({ onNavigate }) {
  const { pathname } = useLocation();
  const sections = useNav();
  const { user, logout } = useAuth();
  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-300">
      <div className="px-5 pb-4 pt-5"><Link to="/dashboard" onClick={onNavigate}><Logo light /></Link></div>
      <OrgSwitcher />
      <nav className="mt-4 flex-1 space-y-6 overflow-y-auto px-3 pb-6">
        {sections.map((s, i) => (
          <div key={s.title || i}>
            {s.title && <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{s.title}</p>}
            <ul className="space-y-0.5">
              {s.items.map((it) => {
                const active = pathname === it.to || pathname.startsWith(`${it.to}/`);
                return (
                  <li key={it.to}>
                    <Link to={it.to} onClick={onNavigate}
                      className={cx('group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition',
                        active ? 'bg-gradient-to-r from-brand-600/90 to-violet-600/80 text-white shadow-lg shadow-brand-900/40' : 'text-slate-400 hover:bg-white/5 hover:text-white')}>
                      <it.icon className={cx('size-[18px]', active ? 'text-white' : 'text-slate-500 group-hover:text-slate-300')} />
                      {it.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/5 p-3">
        <div className="flex items-center gap-3 rounded-xl p-2">
          <Avatar name={user?.full_name} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user?.full_name}</p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
          </div>
          <button onClick={logout} title="Sign out" className="rounded-lg p-2 text-slate-500 hover:bg-white/5 hover:text-white"><LuLogOut className="size-4" /></button>
        </div>
      </div>
    </div>
  );
}

function OrgSwitcher() {
  const { org, memberships, switchOrg } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  if (!org) return null;
  return (
    <div className="relative px-3" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 rounded-xl bg-white/5 p-2.5 text-left ring-1 ring-white/10 transition hover:bg-white/10">
        <Avatar name={org.name} className="size-8 text-xs" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-white">{org.name}</span>
          <span className="block truncate text-xs text-slate-400">{ORG_TYPE_LABEL[org.org_type]} · {ROLE_LABEL[org.role]}</span>
        </span>
        <LuChevronsUpDown className="size-4 text-slate-500" />
      </button>
      {open && (
        <div className="animate-fade-in absolute inset-x-3 z-30 mt-2 rounded-xl bg-white p-1.5 shadow-2xl ring-1 ring-slate-200">
          <p className="px-2.5 py-1.5 text-xs font-semibold text-slate-400">Your organisations</p>
          {memberships.map((m) => (
            <button key={m.id} onClick={() => { switchOrg(m.id); setOpen(false); navigate('/dashboard'); }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-50">
              <Avatar name={m.name} className="size-7 text-[10px]" />
              <span className="min-w-0 flex-1"><span className="block truncate font-medium text-slate-800">{m.name}</span><span className="block text-xs text-slate-500">{ROLE_LABEL[m.role]}</span></span>
              {m.id === org.id && <LuCheck className="size-4 text-brand-600" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function NotificationBell() {
  const { org } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ notifications: [], unread: 0 });
  const ref = useRef(null);
  const load = () => api.get('/notifications').then(setData).catch(() => {});
  useEffect(() => {
    if (!org) return undefined;
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [org?.id, pathname]);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  if (!org) return null;
  const readAll = async () => { await api.post('/notifications/read-all'); load(); };
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-label="Notifications" className="relative grid size-10 place-items-center rounded-xl text-slate-500 ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-slate-800">
        <LuBell className="size-[18px]" />
        {data.unread > 0 && <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">{data.unread > 9 ? '9+' : data.unread}</span>}
      </button>
      {open && (
        <div className="animate-slide-up absolute right-0 z-40 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="font-semibold text-slate-900">Notifications</p>
            {data.unread > 0 && <button onClick={readAll} className="text-xs font-semibold text-brand-600 hover:text-brand-500">Mark all read</button>}
          </div>
          <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {data.notifications.slice(0, 8).map((n) => (
              <li key={n.id}>
                <Link to={n.link || '/notifications'} onClick={() => { setOpen(false); if (!n.is_read) api.post(`/notifications/${n.id}/read`).then(load); }}
                  className={cx('flex gap-3 px-4 py-3 transition hover:bg-slate-50', !n.is_read && 'bg-brand-50/40')}>
                  <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', n.is_read ? 'bg-transparent' : 'bg-brand-500')} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-800">{n.title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{n.message}</span>
                    <span className="mt-1 block text-[11px] text-slate-400">{timeAgo(n.created_at)}</span>
                  </span>
                </Link>
              </li>
            ))}
            {!data.notifications.length && <li className="px-4 py-10 text-center text-sm text-slate-500">You're all caught up.</li>}
          </ul>
          <Link to="/notifications" onClick={() => setOpen(false)} className="block border-t border-slate-100 py-2.5 text-center text-sm font-semibold text-brand-600 hover:bg-slate-50">View all</Link>
        </div>
      )}
    </div>
  );
}

export default function Layout({ children }) {
  const [mobile, setMobile] = useState(false);
  const { isBuyer, isSupplier, org } = useAuth();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 lg:block print:hidden"><Sidebar /></aside>
      {mobile && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMobile(false)} />
          <div className="animate-slide-up absolute inset-y-0 left-0 w-72"><Sidebar onNavigate={() => setMobile(false)} /></div>
          <button onClick={() => setMobile(false)} className="absolute left-[19rem] top-4 rounded-lg bg-white p-2"><LuX /></button>
        </div>
      )}
      <div className="lg:pl-72 print:pl-0">
        <header className="sticky top-0 z-20 border-b print:hidden border-slate-200/70 bg-white/80 backdrop-blur-xl">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMobile(true)} aria-label="Open menu"><LuMenu className="size-5" /></button>
            {isBuyer && (
              <form className="relative hidden max-w-md flex-1 md:block" onSubmit={(e) => { e.preventDefault(); navigate(`/suppliers?q=${encodeURIComponent(q)}`); }}>
                <LuSearch className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search suppliers by name, city or industry…"
                  className="h-10 w-full rounded-xl border-0 bg-slate-100/80 pl-10 pr-4 text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-brand-500" />
              </form>
            )}
            <div className="ml-auto flex items-center gap-2">
              {isBuyer && <Link to="/requests/new" className="hidden h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm shadow-brand-600/30 hover:bg-brand-500 sm:inline-flex"><LuPlus className="size-4" />New request</Link>}
              {!isBuyer && isSupplier && <Link to="/inbox" className="hidden h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-500 sm:inline-flex"><LuInbox className="size-4" />RFQ inbox</Link>}
              {org && <NotificationBell />}
            </div>
          </div>
        </header>
        <main className="animate-fade-in mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
