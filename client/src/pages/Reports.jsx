import { useState } from 'react';
import { LuDownload, LuTrendingUp, LuTrophy, LuWallet, LuTruck, LuStar, LuTrendingDown } from 'react-icons/lu';
import { useApi } from '../lib/useApi.js';
import { Link } from '../lib/router.jsx';
import { compactNpr, date, npr } from '../lib/format.js';
import { Button, Card, CardHeader, EmptyState, ErrorState, Loading, PageHeader, ScoreBar, ScoreRing, Select, Stat } from '../components/ui.jsx';
import { AreaChart, BarChart, HBars } from '../components/charts.jsx';

function downloadCsv(name, rows) {
  const head = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [head.map(esc).join(','), ...rows.map((r) => head.map((h) => esc(r[h])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

function PriceTrend() {
  const [item, setItem] = useState('');
  const { data, loading } = useApi(`/reports/price-trend?item=${encodeURIComponent(item)}`);
  const points = data?.points || [];
  const first = points[0]?.unit_price; const last = points.at(-1)?.unit_price;
  const change = first ? ((last - first) / first) * 100 : 0;
  return (
    <Card>
      <CardHeader title="Price trend" subtitle="Unit price paid per purchase order" icon={LuTrendingUp}
        action={data?.items?.length > 0 && (
          <Select value={data.item || ''} onChange={(e) => setItem(e.target.value)} className="w-72 max-w-full">
            {data.items.map((i) => <option key={i.name} value={i.name}>{i.name}</option>)}
          </Select>
        )} />
      <div className="p-5">
        {loading && !data ? <Loading /> : points.length < 2 ? <EmptyState title="Not enough purchases" message="Price trends appear once an item has been bought at least twice." /> : (
          <>
            <div className="mb-3 flex flex-wrap gap-6 text-sm">
              <div><p className="text-xs text-slate-500">First price</p><p className="font-semibold">{npr(first, { decimals: true })}</p></div>
              <div><p className="text-xs text-slate-500">Latest price</p><p className="font-semibold">{npr(last, { decimals: true })}</p></div>
              <div><p className="text-xs text-slate-500">Change</p><p className={`font-semibold ${change > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{change > 0 ? '+' : ''}{change.toFixed(1)}%</p></div>
            </div>
            <AreaChart width={1100} height={280} data={points.map((p) => ({ label: date(p.date).slice(0, 6), value: p.unit_price, sub: p.supplier_name }))} format={(v) => npr(v, { decimals: true })} />
          </>
        )}
      </div>
    </Card>
  );
}

export default function Reports() {
  const { data, error, loading, reload } = useApi('/reports/buyer');
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const k = data.kpis;
  const exportRankings = () => downloadCsv('supplier-rankings.csv', data.supplier_rankings.map((s) => ({
    supplier: s.name, city: s.city, evaluations: s.evaluations, overall_score: s.total_score, price: s.price_score, quality: s.quality_score,
    delivery: s.delivery_score, on_time_percent: s.on_time_rate, spend_npr: s.spend,
  })));
  const exportSpend = () => downloadCsv('monthly-spend.csv', data.spend_by_month.map((m) => ({ month: m.month, orders: m.orders, spend_npr: m.amount })));
  return (
    <>
      <PageHeader title="Reports & analytics" subtitle="Procurement spending, supplier performance and price movements."
        actions={<><Button variant="secondary" icon={LuDownload} onClick={exportSpend}>Spend CSV</Button><Button variant="secondary" icon={LuDownload} onClick={exportRankings} disabled={!data.supplier_rankings.length}>Rankings CSV</Button></>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total spend" value={compactNpr(k.total_spend)} hint={npr(k.total_spend)} icon={LuWallet} />
        <Stat label="On-time delivery" value={k.on_time_rate !== null ? `${k.on_time_rate}%` : '—'} hint="Received on or before expected date" icon={LuTruck} tone="blue" />
        <Stat label="Average supplier score" value={k.avg_supplier_score ? Number(k.avg_supplier_score).toFixed(1) : '—'} hint="Across all evaluations" icon={LuStar} tone="amber" />
        <Stat label="Estimated savings" value={compactNpr(k.savings)} hint="Accepted vs. average quotation" icon={LuTrendingDown} tone="green" />
      </div>
      <div className="mb-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2"><CardHeader title="Monthly spend" subtitle="Last 6 months" /><div className="p-5"><BarChart data={data.spend_by_month.map((m) => ({ label: m.label, value: m.amount, sub: `${m.orders} orders` }))} /></div></Card>
        <Card><CardHeader title="Spend by supplier" /><div className="p-5">{data.spend_by_supplier.length ? <HBars data={data.spend_by_supplier.map((s) => ({ label: s.name, value: s.amount, sub: `${s.orders} order${s.orders === 1 ? '' : 's'}` }))} /> : <EmptyState title="No spend yet" />}</div></Card>
      </div>
      <div className="mb-6"><PriceTrend /></div>
      <Card>
        <CardHeader title="Supplier performance ranking" subtitle="Based on your organisation's evaluations" icon={LuTrophy} />
        {!data.supplier_rankings.length ? <EmptyState title="No evaluations yet" /> : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3">#</th><th className="px-5 py-3">Supplier</th><th className="px-5 py-3">Overall</th><th className="min-w-40 px-5 py-3">Price</th><th className="min-w-40 px-5 py-3">Quality</th><th className="min-w-40 px-5 py-3">Delivery</th><th className="px-5 py-3 text-right">On time</th><th className="px-5 py-3 text-right">Spend</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.supplier_rankings.map((s, i) => (
                  <tr key={s.id}>
                    <td className="px-5 py-3 font-bold text-slate-400">{i + 1}</td>
                    <td className="px-5 py-3"><Link to={`/suppliers/${s.id}`} className="font-semibold text-slate-800 hover:text-brand-600">{s.name}</Link><p className="text-xs text-slate-500">{s.evaluations} evaluation{s.evaluations === 1 ? '' : 's'}</p></td>
                    <td className="px-5 py-3"><ScoreRing value={s.total_score} size={44} stroke={5} /></td>
                    <td className="px-5 py-3"><ScoreBar small label=" " value={s.price_score} /></td>
                    <td className="px-5 py-3"><ScoreBar small label=" " value={s.quality_score} tone="green" /></td>
                    <td className="px-5 py-3"><ScoreBar small label=" " value={s.delivery_score} tone="amber" /></td>
                    <td className="px-5 py-3 text-right tabular-nums">{s.on_time_rate !== null ? `${s.on_time_rate}%` : '—'}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">{compactNpr(s.spend)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
