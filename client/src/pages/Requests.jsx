import { useState } from 'react';
import { LuPlus, LuFileText } from 'react-icons/lu';
import { useApi } from '../lib/useApi.js';
import { useNavigate } from '../lib/router.jsx';
import { date, npr, timeLeft } from '../lib/format.js';
import { Button, Card, EmptyState, ErrorState, Loading, PageHeader, StatusBadge, Table, Tabs } from '../components/ui.jsx';

const FILTERS = ['all', 'draft', 'open', 'closed', 'awarded', 'cancelled'];

export default function Requests() {
  const { data, error, loading, reload } = useApi('/requests');
  const [filter, setFilter] = useState('all');
  const navigate = useNavigate();
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const rows = data.requests.filter((r) => filter === 'all' || r.status === filter);
  const count = (s) => data.requests.filter((r) => s === 'all' || r.status === s).length;
  return (
    <>
      <PageHeader title="Purchase requests" subtitle="Request quotations from your suppliers and compare offers side by side."
        actions={<Button to="/requests/new" icon={LuPlus}>New request</Button>} />
      <div className="mb-4 overflow-x-auto"><Tabs value={filter} onChange={setFilter} tabs={FILTERS.map((f) => ({ value: f, label: f[0].toUpperCase() + f.slice(1), count: count(f) }))} /></div>
      <Card>
        <Table rows={rows} onRowClick={(r) => navigate(r.status === 'draft' ? `/requests/${r.id}/edit` : `/requests/${r.id}`)}
          columns={[
            { key: 'title', label: 'Request', render: (r) => <div><p className="font-semibold text-slate-800">{r.title}</p><p className="text-xs text-slate-500">{r.reference} · {r.item_count} item{r.item_count === 1 ? '' : 's'}{r.category ? ` · ${r.category}` : ''}</p></div> },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            { key: 'deadline', label: 'Quote deadline', render: (r) => <div><p>{date(r.deadline)}</p>{r.status === 'open' && <p className="text-xs font-medium text-emerald-600">{timeLeft(r.deadline)}</p>}</div> },
            { key: 'quote_count', label: 'Quotations', render: (r) => <span className="font-medium">{r.quote_count} <span className="text-slate-400">/ {r.invited_count}</span></span> },
            { key: 'lowest_quote', label: 'Lowest quote', align: 'right', render: (r) => (r.lowest_quote ? npr(r.lowest_quote) : '—') },
          ]}
          empty={<EmptyState icon={LuFileText} title={filter === 'all' ? 'No purchase requests yet' : `No ${filter} requests`} message="Create a request, invite suppliers and receive structured quotations." action={<Button to="/requests/new" icon={LuPlus}>New request</Button>} />} />
      </Card>
    </>
  );
}
