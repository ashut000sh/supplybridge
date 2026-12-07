import { useState } from 'react';
import {
  LuWallet, LuFileText, LuClock, LuStar, LuTrendingDown, LuInbox, LuTruck, LuTrophy, LuArrowRight, LuPackage, LuHandshake,
} from 'react-icons/lu';
import { useAuth } from '../lib/auth.jsx';
import { useApi } from '../lib/useApi.js';
import { Link, useNavigate } from '../lib/router.jsx';
import { compactNpr, date, npr, titleCase } from '../lib/format.js';
import { Card, CardHeader, Loading, ErrorState, PageHeader, Stat, StatusBadge, Table, Tabs, ScoreRing, ScoreBar, EmptyState, Button } from '../components/ui.jsx';
import { BarChart, Donut, HBars } from '../components/charts.jsx';

function greeting() {
  const h = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kathmandu' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function BuyerDashboard() {
  const { data, error, loading, reload } = useApi('/reports/buyer');
  const navigate = useNavigate();
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const k = data.kpis;
  return (
    <div className="space-y-6">
      {k.pending_approvals > 0 && (
        <Link to="/orders?status=pending_approval" className="flex items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 p-4 ring-1 ring-amber-200 transition hover:ring-amber-300">
          <span className="flex items-center gap-3 text-sm text-amber-900"><LuClock className="size-5 text-amber-600" /><b>{k.pending_approvals}</b> purchase order{k.pending_approvals > 1 ? 's' : ''} awaiting owner approval</span>
          <LuArrowRight className="text-amber-700" />
        </Link>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total procurement spend" value={compactNpr(k.total_spend)} hint={`${k.order_count} purchase orders`} icon={LuWallet} />
        <Stat label="Open requests" value={k.open_requests} hint={`${k.in_progress} orders in progress`} icon={LuFileText} tone="blue" />
        <Stat label="Avg. supplier score" value={k.avg_supplier_score ? `${Number(k.avg_supplier_score).toFixed(1)}` : '—'} hint={k.on_time_rate !== null ? `${k.on_time_rate}% delivered on time` : 'No deliveries yet'} icon={LuStar} tone="amber" />
        <Stat label="Estimated savings" value={compactNpr(k.savings)} hint={`vs. average quotation on ${k.savings_requests} awards`} icon={LuTrendingDown} tone="green" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Monthly procurement spend" subtitle="Approved purchase orders, last 6 months" />
          <div className="p-5"><BarChart data={data.spend_by_month.map((m) => ({ label: m.label, value: m.amount, sub: `${m.orders} orders` }))} /></div>
        </Card>
        <Card>
          <CardHeader title="Order status" subtitle="All purchase orders" />
          <div className="p-5">
            {data.status_counts.length
              ? <Donut data={data.status_counts.map((s) => ({ label: titleCase(s.status), value: s.count }))} centerLabel="orders" />
              : <EmptyState title="No orders yet" />}
          </div>
        </Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader title="Top suppliers" subtitle="Ranked by your evaluations" icon={LuTrophy} action={<Link to="/reports" className="text-sm font-semibold text-brand-600">Reports</Link>} />
          <ul className="divide-y divide-slate-100">
            {data.supplier_rankings.slice(0, 5).map((s, i) => (
              <li key={s.id}>
                <Link to={`/suppliers/${s.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50">
                  <span className="w-5 text-sm font-bold text-slate-400">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-800">{s.name}</p>
                    <p className="text-xs text-slate-500">{s.evaluations} evaluation{s.evaluations === 1 ? '' : 's'} · {compactNpr(s.spend)}</p>
                  </div>
                  <ScoreRing value={s.total_score} size={44} stroke={5} />
                </Link>
              </li>
            ))}
            {!data.supplier_rankings.length && <li><EmptyState title="No evaluations yet" message="Rate suppliers after deliveries to build rankings." /></li>}
          </ul>
        </Card>
        <Card className="xl:col-span-3">
          <CardHeader title="Recent purchase orders" action={<Link to="/orders" className="text-sm font-semibold text-brand-600">View all</Link>} />
          <Table
            rows={data.recent_orders}
            onRowClick={(r) => navigate(`/orders/${r.id}`)}
            columns={[
              { key: 'reference', label: 'Order', render: (r) => <span className="whitespace-nowrap font-semibold text-slate-800">{r.reference}</span> },
              { key: 'supplier_name', label: 'Supplier', render: (r) => <span className="text-slate-600">{r.supplier_name}</span> },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              { key: 'total_amount', label: 'Amount', align: 'right', render: (r) => npr(r.total_amount) },
            ]}
            empty={<EmptyState icon={LuPackage} title="No orders yet" action={<Button to="/requests/new">Create a request</Button>} />}
          />
        </Card>
      </div>
    </div>
  );
}

function SupplierDashboard() {
  const { data, error, loading, reload } = useApi('/reports/supplier');
  const navigate = useNavigate();
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const k = data.kpis; const r = data.rating;
  return (
    <div className="space-y-6">
      {k.pending_connections > 0 && (
        <Link to="/network" className="flex items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-brand-50 to-violet-50 p-4 ring-1 ring-brand-200">
          <span className="flex items-center gap-3 text-sm text-brand-900"><LuHandshake className="size-5 text-brand-600" /><b>{k.pending_connections}</b> business{k.pending_connections > 1 ? 'es want' : ' wants'} to connect with you</span>
          <LuArrowRight className="text-brand-700" />
        </Link>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Revenue from orders" value={compactNpr(k.revenue)} hint={`${k.order_count} orders · ${k.customers} customers`} icon={LuWallet} />
        <Stat label="Open quotation requests" value={k.open_invitations} hint="Awaiting your quotation" icon={LuInbox} tone="blue" />
        <Stat label="Orders to dispatch" value={k.to_dispatch} hint="Approved by buyers" icon={LuTruck} tone="amber" />
        <Stat label="Quotation win rate" value={k.win_rate !== null ? `${k.win_rate}%` : '—'} hint={`${k.quotes_submitted} quotations submitted`} icon={LuTrophy} tone="green" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Monthly revenue" subtitle="Approved purchase orders, last 6 months" />
          <div className="p-5"><BarChart data={data.revenue_by_month.map((m) => ({ label: m.label, value: m.amount, sub: `${m.orders} orders` }))} color={['#10b981', '#14b8a6']} /></div>
        </Card>
        <Card>
          <CardHeader title="Your performance rating" subtitle={`From ${r.count} buyer evaluation${r.count === 1 ? '' : 's'}`} icon={LuStar} />
          <div className="space-y-4 p-5">
            <div className="flex items-center gap-4"><ScoreRing value={r.total} size={84} stroke={8} /><p className="text-sm text-slate-500">Buyers see this rating when comparing your quotations. Deliver on time and keep quality high to rank first.</p></div>
            <ScoreBar label="Price competitiveness" value={r.price} />
            <ScoreBar label="Product quality" value={r.quality} tone="green" />
            <ScoreBar label="Delivery performance" value={r.delivery} tone="amber" />
          </div>
        </Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader title="Recent quotations" action={<Link to="/quotations" className="text-sm font-semibold text-brand-600">View all</Link>} />
          <Table rows={data.recent_quotations} onRowClick={() => navigate('/quotations')}
            columns={[
              { key: 'reference', label: 'Quotation', render: (q) => <div><p className="font-semibold text-slate-800">{q.request_title}</p><p className="text-xs text-slate-500">{q.reference} · {q.buyer_name}</p></div> },
              { key: 'status', label: 'Status', render: (q) => <StatusBadge status={q.status} /> },
              { key: 'total_amount', label: 'Amount', align: 'right', render: (q) => npr(q.total_amount) },
            ]}
            empty={<EmptyState icon={LuInbox} title="No quotations yet" action={<Button to="/inbox">Open RFQ inbox</Button>} />}
          />
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Top customers" />
          <div className="p-5">{data.top_customers.length ? <HBars data={data.top_customers.map((c) => ({ label: c.name, value: c.amount, sub: `${c.orders} order${c.orders === 1 ? '' : 's'}` }))} /> : <EmptyState title="No orders yet" />}</div>
        </Card>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user, org, isBuyer, isSupplier } = useAuth();
  const [view, setView] = useState(isBuyer ? 'buying' : 'selling');
  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.full_name.split(' ')[0]}`}
        subtitle={`Here's what's happening at ${org.name} · ${date(new Date())}`}
        actions={isBuyer && isSupplier && <Tabs value={view} onChange={setView} tabs={[{ value: 'buying', label: 'Buying' }, { value: 'selling', label: 'Selling' }]} />}
      />
      {view === 'buying' && isBuyer ? <BuyerDashboard /> : <SupplierDashboard />}
    </>
  );
}
