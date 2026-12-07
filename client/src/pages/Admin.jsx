import { useState } from 'react';
import { LuBuilding2, LuUsers, LuFileText, LuPackage, LuShieldCheck } from 'react-icons/lu';
import { api } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { useToast } from '../lib/toast.jsx';
import { compactNpr, date, dateTime, ORG_TYPE_LABEL } from '../lib/format.js';
import { Avatar, Badge, Button, Card, ErrorState, Loading, PageHeader, Stat, StatusBadge, Table, Tabs } from '../components/ui.jsx';

export default function Admin() {
  const { data, error, loading, reload } = useApi('/admin/overview');
  const [tab, setTab] = useState('orgs');
  const toast = useToast();
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const s = data.stats;
  const toggle = async (o) => {
    const status = o.status === 'active' ? 'suspended' : 'active';
    if (status === 'suspended' && !window.confirm(`Suspend ${o.name}? Its members will lose access until reactivated.`)) return;
    try { await api.patch(`/admin/organizations/${o.id}`, { status }); toast(`${o.name} ${status === 'active' ? 'reactivated' : 'suspended'}`); reload(); } catch (e) { toast.error(e.message); }
  };
  return (
    <>
      <PageHeader title="Admin console" subtitle="Platform-wide overview of organisations, users and activity." actions={<Badge tone="violet"><LuShieldCheck />Platform administrator</Badge>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Organisations" value={s.organizations} hint={`${s.buyers} buying · ${s.suppliers} supplying`} icon={LuBuilding2} />
        <Stat label="Users" value={s.users} icon={LuUsers} tone="blue" />
        <Stat label="Requests & quotations" value={`${s.requests} / ${s.quotations}`} icon={LuFileText} tone="amber" />
        <Stat label="Order value" value={compactNpr(s.order_value)} hint={`${s.orders} purchase orders`} icon={LuPackage} tone="green" />
      </div>
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'orgs', label: 'Organisations', count: data.organizations.length }, { value: 'users', label: 'Users', count: data.users.length }]} /></div>
      <Card>
        {tab === 'orgs' ? (
          <Table rows={data.organizations} columns={[
            { key: 'name', label: 'Organisation', render: (o) => <span className="flex items-center gap-3"><Avatar name={o.name} className="size-8 text-xs" /><span><span className="block font-semibold text-slate-800">{o.name}</span><span className="text-xs text-slate-500">{o.city}</span></span></span> },
            { key: 'org_type', label: 'Type', render: (o) => ORG_TYPE_LABEL[o.org_type] },
            { key: 'members', label: 'Members', align: 'right' },
            { key: 'orders', label: 'Orders', align: 'right' },
            { key: 'created_at', label: 'Joined', render: (o) => date(o.created_at) },
            { key: 'status', label: 'Status', render: (o) => <StatusBadge status={o.status} /> },
            { key: 'a', label: '', align: 'right', render: (o) => <Button size="sm" variant={o.status === 'active' ? 'ghost' : 'soft'} onClick={() => toggle(o)}>{o.status === 'active' ? 'Suspend' : 'Reactivate'}</Button> },
          ]} />
        ) : (
          <Table rows={data.users} columns={[
            { key: 'full_name', label: 'User', render: (u) => <span className="flex items-center gap-3"><Avatar name={u.full_name} className="size-8 text-xs" /><span><span className="block font-semibold text-slate-800">{u.full_name}</span><span className="text-xs text-slate-500">{u.email}</span></span></span> },
            { key: 'organizations', label: 'Organisations', render: (u) => <span className="text-slate-600">{u.organizations || (u.is_platform_admin ? 'Platform admin' : '—')}</span> },
            { key: 'last_login_at', label: 'Last sign-in', render: (u) => dateTime(u.last_login_at) },
            { key: 'status', label: 'Status', render: (u) => <StatusBadge status={u.status} /> },
          ]} />
        )}
      </Card>
    </>
  );
}
