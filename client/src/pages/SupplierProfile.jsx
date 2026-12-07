import { useState } from 'react';
import { LuMapPin, LuMail, LuPhone, LuPlus, LuStar, LuPackage, LuCheck, LuClock } from 'react-icons/lu';
import { useApi } from '../lib/useApi.js';
import { api } from '../lib/api.js';
import { useToast } from '../lib/toast.jsx';
import { date, npr } from '../lib/format.js';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Loading, PageHeader, ScoreBar, ScoreRing, Stat, Table } from '../components/ui.jsx';

export default function SupplierProfile({ params }) {
  const { data, error, loading, reload } = useApi(`/suppliers/profile/${params.id}`);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const s = data.supplier; const r = s.platform_rating;
  const rel = data.relationship?.status;
  const connect = async () => {
    setBusy(true);
    try { await api.post('/suppliers/relationships', { supplier_organization_id: s.id }); toast('Connection request sent'); reload(); } catch (e) { toast.error(e.message); }
    setBusy(false);
  };
  const avg = (k) => (data.my_evaluations.length ? data.my_evaluations.reduce((a, e) => a + Number(e[k]), 0) / data.my_evaluations.length : null);
  return (
    <>
      <PageHeader back={{ to: '/suppliers', label: 'Suppliers' }} title="" />
      <Card className="-mt-4 mb-6 overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-brand-600 via-violet-600 to-fuchsia-500" />
        <div className="flex flex-col gap-5 px-6 pb-6 sm:flex-row sm:items-end">
          <Avatar name={s.name} className="-mt-10 size-20 text-2xl ring-4 ring-white" />
          <div className="flex-1">
            <h1 className="text-2xl font-bold text-slate-900">{s.name}</h1>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
              <span className="flex items-center gap-1"><LuMapPin className="size-4" />{s.address || s.city}</span>
              {s.phone && <span className="flex items-center gap-1"><LuPhone className="size-4" />{s.phone}</span>}
              {s.email && <span className="flex items-center gap-1"><LuMail className="size-4" />{s.email}</span>}
            </div>
          </div>
          {rel === 'active' ? <Badge tone="green" className="h-9 px-4"><LuCheck />Connected supplier</Badge>
            : rel === 'pending' ? <Badge tone="amber" className="h-9 px-4"><LuClock />Awaiting supplier</Badge>
              : <Button icon={LuPlus} loading={busy} onClick={connect}>Connect with supplier</Button>}
        </div>
        <div className="border-t border-slate-100 px-6 py-4">
          <p className="text-sm text-slate-600">{s.description}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">{s.categories.map((c) => <Badge key={c.id} tone="brand">{c.name}</Badge>)}</div>
        </div>
      </Card>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Platform rating" value={r.count ? Number(r.total).toFixed(1) : '—'} hint={`${r.count} evaluations by all buyers`} icon={LuStar} tone="amber" />
        <Stat label="Your orders" value={data.my_orders.count} hint={npr(data.my_orders.spend)} icon={LuPackage} />
        <Stat label="Your evaluations" value={data.my_evaluations.length} hint={avg('total_score') ? `Average ${avg('total_score').toFixed(1)}` : 'Not rated yet'} icon={LuCheck} tone="green" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Performance" subtitle="Platform-wide average" />
          <div className="space-y-4 p-5">
            <div className="flex justify-center"><ScoreRing value={r.total} size={96} stroke={9} /></div>
            <ScoreBar label="Quality" value={r.quality} tone="green" />
            <ScoreBar label="Delivery" value={r.delivery} tone="amber" />
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Product catalogue" subtitle={`${data.products.length} products`} />
          <Table rows={data.products} columns={[
            { key: 'name', label: 'Product', render: (p) => <span className="font-medium text-slate-800">{p.name}</span> },
            { key: 'category', label: 'Category', render: (p) => <span className="text-slate-500">{p.category}</span> },
            { key: 'reference_price', label: 'Reference price', align: 'right', render: (p) => `${npr(p.reference_price)} / ${p.unit}` },
          ]} empty={<EmptyState title="No products listed" />} />
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="Your evaluations of this supplier" subtitle="Private to your organisation" />
          <Table rows={data.my_evaluations} columns={[
            { key: 'order_reference', label: 'Order', render: (e) => <span className="font-medium">{e.order_reference}</span> },
            { key: 'created_at', label: 'Date', render: (e) => date(e.created_at) },
            { key: 'price_score', label: 'Price', align: 'right' },
            { key: 'quality_score', label: 'Quality', align: 'right' },
            { key: 'delivery_score', label: 'Delivery', align: 'right' },
            { key: 'total_score', label: 'Total', align: 'right', render: (e) => <b>{Number(e.total_score).toFixed(2)}</b> },
            { key: 'comments', label: 'Comments', render: (e) => <span className="text-slate-500">{e.comments || '—'}</span> },
          ]} empty={<EmptyState title="No evaluations yet" message="Evaluations are recorded after you receive an order from this supplier." />} />
        </Card>
      </div>
    </>
  );
}
