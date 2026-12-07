import { LuHistory } from 'react-icons/lu';
import { useApi } from '../lib/useApi.js';
import { dateTime, titleCase } from '../lib/format.js';
import { Badge, Card, EmptyState, ErrorState, Loading, PageHeader, Table } from '../components/ui.jsx';

const tone = (a) => (a.includes('cancel') || a.includes('declined') || a.includes('removed') ? 'red' : a.includes('approved') || a.includes('active') || a.includes('evaluated') ? 'green' : a.includes('awarded') ? 'brand' : 'slate');

export default function Audit() {
  const { data, error, loading, reload } = useApi('/organization/audit?limit=200');
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="Audit log" subtitle="Important activity in your organisation, newest first." />
      <Card>
        <Table rows={data.logs} columns={[
          { key: 'created_at', label: 'When', render: (l) => <span className="whitespace-nowrap text-slate-500">{dateTime(l.created_at)}</span> },
          { key: 'user_name', label: 'User', render: (l) => l.user_name || 'System' },
          { key: 'action', label: 'Action', render: (l) => <Badge tone={tone(l.action)}>{titleCase(l.action.replace('.', ' · '))}</Badge> },
          { key: 'details', label: 'Details', render: (l) => <span className="text-xs text-slate-500">{l.details ? Object.entries(l.details).map(([k, v]) => `${titleCase(k)}: ${v}`).join(' · ') : '—'}</span> },
        ]} empty={<EmptyState icon={LuHistory} title="No activity yet" />} />
      </Card>
    </>
  );
}
