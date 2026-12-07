import { useState } from 'react';
import { LuHandshake, LuCheck, LuX, LuUnlink, LuStore } from 'react-icons/lu';
import { useApi } from '../lib/useApi.js';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useToast } from '../lib/toast.jsx';
import { Link } from '../lib/router.jsx';
import { date } from '../lib/format.js';
import { Avatar, Button, Card, CardHeader, EmptyState, ErrorState, Loading, PageHeader, StatusBadge, Table, Tabs } from '../components/ui.jsx';

export default function Network() {
  const { isBuyer, isSupplier } = useAuth();
  const { data, error, loading, reload } = useApi('/suppliers/relationships');
  const [tab, setTab] = useState(isBuyer ? 'suppliers' : 'customers');
  const toast = useToast();
  const act = async (id, action) => {
    if (action === 'end' && !window.confirm('End this connection? You will no longer be able to exchange new requests.')) return;
    try { await api.patch(`/suppliers/relationships/${id}`, { action }); toast(action === 'accept' ? 'Connection accepted' : action === 'decline' ? 'Request declined' : 'Connection ended'); reload(); } catch (e) { toast.error(e.message); }
  };
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const pendingIn = data.customers.filter((c) => c.status === 'pending');
  return (
    <>
      <PageHeader title={isBuyer ? 'Supplier network' : 'Customers'} subtitle="Connected organisations can exchange quotation requests and purchase orders."
        actions={<>{isBuyer && isSupplier && <Tabs value={tab} onChange={setTab} tabs={[{ value: 'suppliers', label: 'My suppliers', count: data.suppliers.length }, { value: 'customers', label: 'My customers', count: data.customers.length }]} />}
          {isBuyer && <Button to="/suppliers" icon={LuStore}>Find suppliers</Button>}</>} />
      {tab === 'customers' && pendingIn.length > 0 && (
        <Card className="mb-6 border-brand-200 bg-brand-50/30">
          <CardHeader title="Connection requests" subtitle="Businesses that want to buy from you" icon={LuHandshake} />
          <ul className="divide-y divide-slate-100">
            {pendingIn.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <Avatar name={c.org_name} />
                <div className="flex-1"><p className="font-semibold text-slate-800">{c.org_name}</p><p className="text-xs text-slate-500">{c.city} · requested {date(c.created_at)}{c.message ? ` · "${c.message}"` : ''}</p></div>
                <Button size="sm" variant="success" icon={LuCheck} onClick={() => act(c.id, 'accept')}>Accept</Button>
                <Button size="sm" variant="secondary" icon={LuX} onClick={() => act(c.id, 'decline')}>Decline</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        {tab === 'suppliers' ? (
          <Table rows={data.suppliers} columns={[
            { key: 'org_name', label: 'Supplier', render: (r) => <Link to={`/suppliers/${r.org_id}`} className="flex items-center gap-3"><Avatar name={r.org_name} className="size-8 text-xs" /><span><span className="block font-semibold text-slate-800 hover:text-brand-600">{r.org_name}</span><span className="text-xs text-slate-500">{r.city}</span></span></Link> },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            { key: 'order_count', label: 'Orders', align: 'right' },
            { key: 'my_score', label: 'Your score', align: 'right', render: (r) => (r.my_score ? Number(r.my_score).toFixed(1) : '—') },
            { key: 'updated_at', label: 'Since', render: (r) => date(r.updated_at) },
            { key: 'a', label: '', align: 'right', render: (r) => (['active', 'pending'].includes(r.status) ? <Button size="sm" variant="ghost" icon={LuUnlink} onClick={() => act(r.id, 'end')}>{r.status === 'pending' ? 'Cancel' : 'End'}</Button> : null) },
          ]} empty={<EmptyState icon={LuHandshake} title="No suppliers yet" message="Find suppliers and send connection requests to start inviting them to quote." action={<Button to="/suppliers">Find suppliers</Button>} />} />
        ) : (
          <Table rows={data.customers.filter((c) => c.status !== 'pending')} columns={[
            { key: 'org_name', label: 'Customer', render: (r) => <span className="flex items-center gap-3"><Avatar name={r.org_name} className="size-8 text-xs" /><span><span className="block font-semibold text-slate-800">{r.org_name}</span><span className="text-xs text-slate-500">{r.city}</span></span></span> },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            { key: 'order_count', label: 'Orders', align: 'right' },
            { key: 'updated_at', label: 'Since', render: (r) => date(r.updated_at) },
            { key: 'a', label: '', align: 'right', render: (r) => (r.status === 'active' ? <Button size="sm" variant="ghost" icon={LuUnlink} onClick={() => act(r.id, 'end')}>End</Button> : null) },
          ]} empty={<EmptyState icon={LuHandshake} title="No customers yet" message="Buyers send you connection requests from the supplier directory." />} />
        )}
      </Card>
    </>
  );
}
