import { useApi } from '../lib/useApi.js';
import { useNavigate, Link } from '../lib/router.jsx';
import { date, npr } from '../lib/format.js';
import { LuReceipt } from 'react-icons/lu';
import { Button, Card, EmptyState, ErrorState, Loading, PageHeader, StatusBadge, Table } from '../components/ui.jsx';

export default function Quotations() {
  const { data, error, loading, reload } = useApi('/quotations');
  const navigate = useNavigate();
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const decided = data.quotations.filter((q) => ['accepted', 'rejected'].includes(q.status));
  const won = decided.filter((q) => q.status === 'accepted').length;
  return (
    <>
      <PageHeader title="My quotations" subtitle={decided.length ? `You won ${won} of ${decided.length} decided quotations (${Math.round((won / decided.length) * 100)}%).` : 'Track the status of every quotation you submit.'} />
      <Card>
        <Table rows={data.quotations} onRowClick={(q) => navigate(`/inbox/${q.request_id}`)} columns={[
          { key: 'reference', label: 'Quotation', render: (q) => <div><p className="font-semibold text-slate-800">{q.request_title}</p><p className="text-xs text-slate-500">{q.reference} · {q.request_reference} · {q.buyer_name}</p></div> },
          { key: 'status', label: 'Status', render: (q) => <StatusBadge status={q.status} /> },
          { key: 'delivery_days', label: 'Delivery', render: (q) => `${q.delivery_days} days` },
          { key: 'updated_at', label: 'Updated', render: (q) => date(q.updated_at) },
          { key: 'total_amount', label: 'Total', align: 'right', render: (q) => <b>{npr(q.total_amount)}</b> },
          { key: 'order', label: 'Order', render: (q) => (q.order_id ? <Link to={`/orders/${q.order_id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-brand-600">{q.order_reference}</Link> : '—') },
        ]} empty={<EmptyState icon={LuReceipt} title="No quotations yet" action={<Button to="/inbox">Open RFQ inbox</Button>} />} />
      </Card>
    </>
  );
}
