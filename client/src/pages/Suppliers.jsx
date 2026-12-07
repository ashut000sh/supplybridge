import { useState } from 'react';
import { LuSearch, LuMapPin, LuStar, LuPackage, LuStore, LuCheck, LuClock, LuPlus } from 'react-icons/lu';
import { useApi } from '../lib/useApi.js';
import { useQuery, Link } from '../lib/router.jsx';
import { api } from '../lib/api.js';
import { useToast } from '../lib/toast.jsx';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Input, Loading, PageHeader, Select } from '../components/ui.jsx';

export default function Suppliers() {
  const params = useQuery();
  const [q, setQ] = useState(params.get('q') || '');
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState(params.get('q') || '');
  const cats = useApi('/catalog/categories');
  const { data, error, loading, reload } = useApi(`/suppliers/directory?q=${encodeURIComponent(search)}&category=${category}`);
  const toast = useToast();
  const [busy, setBusy] = useState(null);

  const connect = async (s) => {
    setBusy(s.id);
    try {
      await api.post('/suppliers/relationships', { supplier_organization_id: s.id });
      toast(`Connection request sent to ${s.name}`);
      reload();
    } catch (e) { toast.error(e.message); }
    setBusy(null);
  };

  return (
    <>
      <PageHeader title="Find suppliers" subtitle="Browse verified supplier profiles, ratings and catalogues, then connect to invite them to quote." />
      <Card className="mb-6 p-4">
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); setSearch(q); }}>
          <div className="relative flex-1">
            <LuSearch className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, city or industry" className="pl-10" />
          </div>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} className="sm:w-60">
            <option value="">All categories</option>
            {cats.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Button type="submit" icon={LuSearch}>Search</Button>
        </form>
      </Card>
      {loading ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : !data.suppliers.length ? (
        <Card><EmptyState icon={LuStore} title="No suppliers found" message="Try a different search or category." /></Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {data.suppliers.map((s) => {
            const rating = s.platform_rating;
            return (
              <Card key={s.id} className="flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-900/5">
                <div className="flex items-start gap-3">
                  <Avatar name={s.name} className="size-12 text-base" />
                  <div className="min-w-0 flex-1">
                    <Link to={`/suppliers/${s.id}`} className="block truncate font-semibold text-slate-900 hover:text-brand-600">{s.name}</Link>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><LuMapPin className="size-3.5" />{s.city || 'Nepal'} · {s.industry || 'Supplier'}</p>
                  </div>
                  {rating?.count > 0 && (
                    <span className="flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700"><LuStar className="size-3.5 fill-amber-400 text-amber-400" />{Number(rating.total).toFixed(1)}</span>
                  )}
                </div>
                <p className="mt-3 line-clamp-2 min-h-10 text-sm text-slate-600">{s.description || 'No description provided.'}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">{s.categories.map((c) => <Badge key={c}>{c}</Badge>)}</div>
                <div className="mt-4 flex items-center gap-4 text-xs text-slate-500">
                  <span className="flex items-center gap-1"><LuPackage className="size-3.5" />{s.product_count} products</span>
                  <span>{rating?.count || 0} platform ratings</span>
                </div>
                <div className="mt-5 flex gap-2 border-t border-slate-100 pt-4">
                  <Button variant="secondary" size="sm" to={`/suppliers/${s.id}`} className="flex-1">View profile</Button>
                  {s.relationship_status === 'active' ? <Badge tone="green" className="h-8 flex-1 justify-center"><LuCheck />Connected</Badge>
                    : s.relationship_status === 'pending' ? <Badge tone="amber" className="h-8 flex-1 justify-center"><LuClock />Request sent</Badge>
                      : <Button size="sm" className="flex-1" icon={LuPlus} loading={busy === s.id} onClick={() => connect(s)}>Connect</Button>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
