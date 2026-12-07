import { useState } from 'react';
import { LuPackage } from 'react-icons/lu';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../lib/auth.jsx';
import { useNavigate, useQuery } from '../lib/router.jsx';
import { date, npr } from '../lib/format.js';
import { Badge, Card, EmptyState, ErrorState, Loading, PageHeader, StatusBadge, Table, Tabs } from '../components/ui.jsx';

const STATUSES = ['all', 'pending_approval', 'approved', 'dispatched', 'received', 'completed', 'cancelled'];
const LABEL = { all: 'All', pending_approval: 'Pending approval', approved: 'Approved', dispatched: 'Dispatched', received: 'Received', completed: 'Completed', cancelled: 'Cancelled' };

export default function Orders() {
  const { org, isBuyer, isSupplier } = useAuth();
  const query = useQuery();
  const [status, setStatus] = useState(query.get('status') || 'all');
  const [side, setSide] = useState(isBuyer ? 'buyer' : 'supplier');
  const { data, error, loading, reload } = useApi(`/orders?side=${side}`);
  const navigate = useNavigate();
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const rows = data.orders.filter((o) => status === 'all' || o.status === status);
  const buying = side === 'buyer';
  return (
    <>
      <PageHeader title={buying ? 'Purchase orders' : 'Orders received'} subtitle={buying ? 'Approve, track and evaluate orders placed with suppliers.' : 'Dispatch approved orders from your customers.'}
        actions={isBuyer && isSupplier && <Tabs value={side} onChange={(v) => { setSide(v); setStatus('all'); }} tabs={[{ value: 'buyer', label: 'Purchases' }, { value: 'supplier', label: 'Sales' }]} />} />
      <div className="mb-4 overflow-x-auto">
        <Tabs value={status} onChange={setStatus} tabs={STATUSES.map((s) => ({ value: s, label: LABEL[s], count: data.orders.filter((o) => s === 'all' || o.status === s).length }))} />
      </div>
      <Card>
        <Table rows={rows} onRowClick={(o) => navigate(`/orders/${o.id}`)} columns={[
          { key: 'reference', label: 'Order', render: (o) => <div><p className="whitespace-nowrap font-semibold text-slate-800">{o.reference}</p><p className="text-xs text-slate-500">{o.request_title || '—'} · {o.item_count} items</p></div> },
          { key: 'party', label: buying ? 'Supplier' : 'Buyer', render: (o) => (o.buyer_organization_id === org.id ? o.supplier_name : o.buyer_name) },
          { key: 'status', label: 'Status', render: (o) => <StatusBadge status={o.status} /> },
          { key: 'order_date', label: 'Ordered', render: (o) => date(o.order_date) },
          { key: 'expected_delivery_date', label: 'Expected', render: (o) => {
            const late = !o.received_date && ['approved', 'dispatched'].includes(o.status) && o.expected_delivery_date < new Date().toISOString().slice(0, 10);
            return <span className="flex items-center gap-2">{date(o.expected_delivery_date)}{late && <Badge tone="red">Late</Badge>}</span>;
          } },
          { key: 'total_amount', label: 'Amount', align: 'right', render: (o) => <b>{npr(o.total_amount)}</b> },
        ]} empty={<EmptyState icon={LuPackage} title="No orders found" message={buying ? 'Award a quotation to create your first purchase order.' : 'Orders appear here after buyers award and approve your quotations.'} />} />
      </Card>
    </>
  );
}
