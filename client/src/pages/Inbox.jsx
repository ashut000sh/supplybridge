import { useState } from 'react';
import { LuInbox } from 'react-icons/lu';
import { useApi } from '../lib/useApi.js';
import { useNavigate } from '../lib/router.jsx';
import { date, npr, timeLeft } from '../lib/format.js';
import { Badge, Card, EmptyState, ErrorState, Loading, PageHeader, StatusBadge, Table, Tabs } from '../components/ui.jsx';

export default function Inbox() {
  const { data, error, loading, reload } = useApi('/quotations/inbox');
  const [tab, setTab] = useState('action');
  const navigate = useNavigate();
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const needsAction = (r) => r.status === 'open' && (!r.quotation_status || r.quotation_status === 'withdrawn');
  const rows = data.requests.filter((r) => (tab === 'action' ? needsAction(r) : tab === 'quoted' ? r.status === 'open' && r.quotation_status === 'submitted' : true));
  return (
    <>
      <PageHeader title="Quotation requests" subtitle="Requests for quotation (RFQs) that buyers have sent to you." />
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[
        { value: 'action', label: 'Needs your quote', count: data.requests.filter(needsAction).length },
        { value: 'quoted', label: 'Quoted, still open', count: data.requests.filter((r) => r.status === 'open' && r.quotation_status === 'submitted').length },
        { value: 'all', label: 'All', count: data.requests.length },
      ]} /></div>
      <Card>
        <Table rows={rows} onRowClick={(r) => navigate(`/inbox/${r.id}`)} columns={[
          { key: 'title', label: 'Request', render: (r) => <div className="flex items-center gap-2">{!r.viewed_at && <span className="size-2 rounded-full bg-brand-500" title="New" />}<div><p className="font-semibold text-slate-800">{r.title}</p><p className="text-xs text-slate-500">{r.reference} · {r.buyer_name} · {r.item_count} items</p></div></div> },
          { key: 'status', label: 'Request', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'deadline', label: 'Deadline', render: (r) => <div><p>{date(r.deadline)}</p>{r.status === 'open' && <p className="text-xs font-medium text-amber-600">{timeLeft(r.deadline)}</p>}</div> },
          { key: 'quotation_status', label: 'Your quotation', render: (r) => (r.quotation_status ? <StatusBadge status={r.quotation_status} /> : <Badge tone="amber">Not quoted</Badge>) },
          { key: 'quoted_amount', label: 'Quoted', align: 'right', render: (r) => (r.quoted_amount ? npr(r.quoted_amount) : '—') },
        ]} empty={<EmptyState icon={LuInbox} title="Nothing here" message="When connected buyers invite you to quote, their requests appear here." />} />
      </Card>
    </>
  );
}
