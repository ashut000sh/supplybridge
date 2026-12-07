import { useMemo, useState } from 'react';
import {
  LuSparkles, LuCircleCheck, LuAward, LuCalendar, LuMapPin, LuUser, LuTruck, LuEye, LuClock, LuSlidersHorizontal,
  LuRotateCcw, LuBan, LuLock, LuPencil, LuSend, LuPackage, LuInfo,
} from 'react-icons/lu';
import { api } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { useNavigate, Link } from '../lib/router.jsx';
import { useToast } from '../lib/toast.jsx';
import { date, dateTime, npr, num, timeLeft } from '../lib/format.js';
import {
  Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Loading, Modal, PageHeader, ScoreBar, ScoreRing,
  Stat, StatusBadge, Table, Tabs, Textarea, cx,
} from '../components/ui.jsx';

const HISTORY_LABEL = {
  own: (n) => `Your ${n} evaluation${n === 1 ? '' : 's'}`,
  platform: (n) => `Platform average (${n})`,
  none: () => 'No history – neutral 70',
};

function WeightSliders({ weights, saved, onChange }) {
  const set = (k, v) => {
    v = Math.max(0, Math.min(100, Math.round(v)));
    const others = Object.keys(weights).filter((x) => x !== k);
    const rest = 100 - v;
    const curOthers = weights[others[0]] + weights[others[1]];
    const a = curOthers ? Math.round((weights[others[0]] / curOthers) * rest) : Math.round(rest / 2);
    onChange({ [k]: v, [others[0]]: a, [others[1]]: rest - a });
  };
  const changed = ['price', 'quality', 'delivery'].some((k) => weights[k] !== saved[k]);
  return (
    <Card>
      <CardHeader title="What-if weights" subtitle="Adjust priorities to see how the ranking changes" icon={LuSlidersHorizontal}
        action={changed && <Button size="sm" variant="ghost" icon={LuRotateCcw} onClick={() => onChange(saved)}>Reset</Button>} />
      <div className="space-y-4 p-5">
        {[['price', 'Price', 'text-brand-600'], ['quality', 'Quality', 'text-emerald-600'], ['delivery', 'Delivery', 'text-amber-600']].map(([k, label, c]) => (
          <div key={k}>
            <div className="mb-1 flex justify-between text-sm"><span className="font-medium text-slate-700">{label}</span><span className={cx('font-bold tabular-nums', c)}>{weights[k]}%</span></div>
            <input type="range" min="0" max="100" value={weights[k]} onChange={(e) => set(k, Number(e.target.value))} className="w-full" aria-label={`${label} weight`} />
          </div>
        ))}
        <p className="text-xs text-slate-500">Saved weights: {saved.price}/{saved.quality}/{saved.delivery}. Change them permanently in <Link to="/settings" className="font-medium text-brand-600">Settings</Link>.</p>
      </div>
    </Card>
  );
}

function Comparison({ request, onAwarded }) {
  const { data, error, loading, reload } = useApi(`/requests/${request.id}/comparison`);
  const [weights, setWeights] = useState(null);
  const [award, setAward] = useState(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState('cards');
  const toast = useToast();
  const navigate = useNavigate();

  const w = weights || data?.weights;
  const ranked = useMemo(() => {
    if (!data) return [];
    const valid = data.quotations.filter((q) => q.scores).map((q) => ({
      ...q, live: Math.round(((q.scores.price * w.price + q.scores.quality * w.quality + q.scores.delivery * w.delivery) / 100) * 100) / 100,
    }));
    valid.sort((a, b) => b.live - a.live || a.total_amount - b.total_amount);
    return [...valid.map((q, i) => ({ ...q, liveRank: i + 1 })), ...data.quotations.filter((q) => !q.scores)];
  }, [data, w]);

  if (loading) return <Loading label="Scoring quotations…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data.quotations.length) {
    return <Card><EmptyState icon={LuClock} title="No quotations yet" message="Invited suppliers will appear here as soon as they submit. You will get a notification for each quotation." /></Card>;
  }
  const custom = weights && ['price', 'quality', 'delivery'].some((k) => weights[k] !== data.weights[k]);
  const best = ranked[0];
  const canAward = ['open', 'closed'].includes(request.status);
  const lowest = data.summary.lowest;

  const doAward = async () => {
    setBusy(true);
    try {
      const { order } = await api.post(`/requests/${request.id}/award`, { quotation_id: award.id, notes });
      toast(`${order.reference} created and sent for owner approval`);
      onAwarded();
      navigate(`/orders/${order.id}`);
    } catch (e) { toast.error(e.message); setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Quotations received" value={data.summary.count} hint={`${ranked.filter((q) => q.expired).length} expired`} icon={LuSend} />
        <Stat label="Lowest total" value={npr(lowest)} icon={LuPackage} tone="green" />
        <Stat label="Average total" value={npr(data.summary.average)} icon={LuInfo} tone="blue" />
        <Stat label="Price spread" value={npr(data.summary.highest - data.summary.lowest)} hint={`${num(((data.summary.highest - lowest) / lowest) * 100, 1)}% between offers`} icon={LuSlidersHorizontal} tone="amber" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 via-violet-600 to-fuchsia-600 p-6 text-white shadow-xl shadow-brand-600/20 xl:col-span-2">
          <div className="absolute -right-16 -top-16 size-56 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start">
            <div className="rounded-2xl bg-white p-2"><ScoreRing value={best.live} size={92} stroke={8} /></div>
            <div className="flex-1">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/80"><LuSparkles />{custom ? 'What-if recommendation' : 'SupplyBridge recommendation'}</p>
              <h3 className="mt-2 text-2xl font-bold">{best.supplier_name}</h3>
              <p className="text-sm text-white/80">{npr(best.total_amount)} · {best.delivery_days}-day delivery · {best.payment_terms || 'Standard terms'}</p>
              <ul className="mt-4 space-y-2 text-sm text-white/90">
                {(custom ? [`With price ${w.price}%, quality ${w.quality}% and delivery ${w.delivery}%, ${best.supplier_name} ranks first with ${best.live.toFixed(2)}.`]
                  : data.recommendation.reasons).map((r) => <li key={r} className="flex gap-2"><LuCircleCheck className="mt-0.5 size-4 shrink-0" />{r}</li>)}
              </ul>
              <p className="mt-4 text-xs text-white/70">Recommendations are advisory — you make the final purchasing decision.</p>
              {canAward && <Button variant="secondary" className="mt-4 text-brand-700!" icon={LuAward} onClick={() => setAward(best)}>Award to {best.supplier_name}</Button>}
            </div>
          </div>
        </div>
        <WeightSliders weights={w} saved={data.weights} onChange={setWeights} />
      </div>

      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">Ranked quotations</h3>
        <Tabs value={view} onChange={setView} tabs={[{ value: 'cards', label: 'Scores' }, { value: 'items', label: 'Item prices' }]} />
      </div>

      {view === 'cards' ? (
        <div className="space-y-3">
          {ranked.map((q) => (
            <Card key={q.id} className={cx('p-5 transition', q.liveRank === 1 && 'ring-2 ring-brand-500/60', q.expired && 'opacity-60')}>
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
                <div className="flex min-w-0 items-center gap-4 lg:w-72">
                  <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl text-sm font-bold', q.liveRank === 1 ? 'bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow-lg shadow-brand-500/30' : 'bg-slate-100 text-slate-500')}>
                    {q.expired ? '—' : `#${q.liveRank}`}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{q.supplier_name}</p>
                    <p className="text-xs text-slate-500">{q.reference} · {q.supplier_city}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <StatusBadge status={q.status} />
                      {q.expired && <Badge tone="red">Expired</Badge>}
                      {q.total_amount === lowest && !q.expired && <Badge tone="green">Lowest price</Badge>}
                    </div>
                  </div>
                </div>
                <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-[1.3fr_0.8fr_1.1fr_1fr]">
                  <div><p className="text-xs text-slate-500">Total</p><p className="whitespace-nowrap font-bold tabular-nums text-slate-900">{npr(q.total_amount)}</p></div>
                  <div><p className="text-xs text-slate-500">Delivery</p><p className="font-semibold text-slate-800">{q.delivery_days} days</p></div>
                  <div><p className="text-xs text-slate-500">Valid until</p><p className="whitespace-nowrap font-semibold text-slate-800">{date(q.valid_until)}</p></div>
                  <div><p className="text-xs text-slate-500">History</p><p className="text-xs font-medium text-slate-700">{HISTORY_LABEL[q.history.source](q.history.count)}</p></div>
                </div>
                {q.scores && (
                  <div className="grid gap-2 lg:w-56">
                    <ScoreBar small label={`Price (${w.price}%)`} value={q.scores.price} />
                    <ScoreBar small label={`Quality (${w.quality}%)`} value={q.scores.quality} tone="green" />
                    <ScoreBar small label={`Delivery (${w.delivery}%)`} value={q.scores.delivery} tone="amber" />
                  </div>
                )}
                <div className="flex items-center gap-3 lg:flex-col">
                  {q.scores && <ScoreRing value={q.live} size={58} stroke={6} />}
                  {canAward && q.status === 'submitted' && !q.expired && <Button size="sm" variant={q.liveRank === 1 ? 'primary' : 'secondary'} onClick={() => setAward(q)}>Award</Button>}
                </div>
              </div>
              {(q.notes || q.payment_terms) && (
                <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600"><b>Terms:</b> {q.payment_terms || '—'}{q.notes ? ` · ${q.notes}` : ''}</p>
              )}
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3">Item</th><th className="px-5 py-3 text-right">Qty</th>
                {ranked.map((q) => <th key={q.id} className="px-5 py-3 text-right">{q.supplier_name}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((it) => {
                const prices = ranked.map((q) => Number(q.items.find((x) => x.request_item_id === it.id)?.unit_price));
                const min = Math.min(...prices);
                return (
                  <tr key={it.id}>
                    <td className="px-5 py-3"><p className="font-medium text-slate-800">{it.product_name}</p>{it.specifications && <p className="text-xs text-slate-500">{it.specifications}</p>}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{num(it.quantity, 2)} {it.unit}</td>
                    {prices.map((p, i) => (
                      <td key={ranked[i].id} className={cx('px-5 py-3 text-right tabular-nums', p === min && 'font-bold text-emerald-600')}>
                        {npr(p, { decimals: true })}<p className="text-xs font-normal text-slate-400">{npr(p * it.quantity)}</p>
                      </td>
                    ))}
                  </tr>
                );
              })}
              <tr className="bg-slate-50 font-semibold">
                <td className="px-5 py-3" colSpan={2}>Total</td>
                {ranked.map((q) => <td key={q.id} className={cx('px-5 py-3 text-right tabular-nums', q.total_amount === lowest && 'text-emerald-600')}>{npr(q.total_amount)}</td>)}
              </tr>
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={Boolean(award)} onClose={() => !busy && setAward(null)} title="Award quotation"
        subtitle="A purchase order will be created and sent to the owner for approval."
        footer={<><Button variant="secondary" onClick={() => setAward(null)} disabled={busy}>Cancel</Button><Button icon={LuAward} loading={busy} onClick={doAward}>Create purchase order</Button></>}>
        {award && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-4">
              <Avatar name={award.supplier_name} />
              <div className="flex-1"><p className="font-semibold text-slate-900">{award.supplier_name}</p><p className="text-sm text-slate-500">{npr(award.total_amount)} · {award.delivery_days} days</p></div>
              <ScoreRing value={award.live} size={52} stroke={5} />
            </div>
            {award.liveRank !== 1 && (
              <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800 ring-1 ring-amber-200">This is not the top-ranked quotation. Please record a reason for the audit trail.</p>
            )}
            <p className="text-sm text-slate-600">The other submitted quotations will be marked as not selected and their suppliers notified.</p>
            <Field label="Notes for the order"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reason for selection, delivery instructions…" /></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function RequestDetail({ params }) {
  const { data, error, loading, reload } = useApi(`/requests/${params.id}`);
  const [tab, setTab] = useState(null);
  const toast = useToast();
  const navigate = useNavigate();
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { request: r, items, invitations, order } = data;
  const quoted = invitations.filter((i) => i.quotation_id && i.quotation_status !== 'withdrawn').length;
  const current = tab || (r.status === 'draft' ? 'overview' : 'compare');

  const action = async (path, msg, confirm) => {
    if (confirm && !window.confirm(confirm)) return;
    try { await api.post(`/requests/${r.id}/${path}`); toast(msg); reload(); } catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <PageHeader back={{ to: '/requests', label: 'Purchase requests' }}
        title={r.title}
        subtitle={<span className="flex flex-wrap items-center gap-2">{r.reference} <StatusBadge status={r.status} />{r.status === 'open' && <Badge tone="green">{timeLeft(r.deadline)}</Badge>}</span>}
        actions={<>
          {r.status === 'draft' && <><Button variant="secondary" icon={LuPencil} onClick={() => navigate(`/requests/${r.id}/edit`)}>Edit</Button><Button icon={LuSend} onClick={() => action('publish', 'Request published')}>Publish</Button></>}
          {r.status === 'open' && <Button variant="secondary" icon={LuLock} onClick={() => action('close', 'Request closed to new quotations', 'Close this request now? Suppliers will no longer be able to submit quotations.')}>Close quoting</Button>}
          {['draft', 'open', 'closed'].includes(r.status) && <Button variant="ghost" icon={LuBan} onClick={() => action('cancel', 'Request cancelled', 'Cancel this request? Invited suppliers will be notified.')}>Cancel</Button>}
          {order && <Button icon={LuPackage} to={`/orders/${order.id}`}>View {order.reference}</Button>}
        </>}
      />
      {r.status !== 'draft' && (
        <div className="mb-6"><Tabs value={current} onChange={setTab} tabs={[{ value: 'compare', label: 'Compare quotations', count: quoted }, { value: 'overview', label: 'Request details' }]} /></div>
      )}
      {current === 'compare' ? <Comparison request={r} onAwarded={reload} /> : (
        <div className="grid gap-6 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            <Card>
              <CardHeader title="Requested items" subtitle={`${items.length} line items`} />
              <Table rows={items} columns={[
                { key: 'product_name', label: 'Item', render: (i) => <div><p className="font-medium text-slate-800">{i.product_name}</p>{i.specifications && <p className="text-xs text-slate-500">{i.specifications}</p>}</div> },
                { key: 'quantity', label: 'Quantity', align: 'right', render: (i) => `${num(i.quantity, 2)} ${i.unit}` },
              ]} />
            </Card>
            {r.description && <Card className="p-5"><p className="mb-2 text-sm font-semibold text-slate-900">Description & terms</p><p className="whitespace-pre-line text-sm text-slate-600">{r.description}</p></Card>}
          </div>
          <div className="space-y-6">
            <Card className="space-y-3 p-5 text-sm">
              {[[LuCalendar, 'Quotation deadline', dateTime(r.deadline)], [LuTruck, 'Needed by', date(r.needed_by)], [LuMapPin, 'Delivery location', r.delivery_location || '—'],
                [LuUser, 'Created by', r.created_by_name], [LuClock, 'Published', dateTime(r.published_at)]].map(([Icon, k, v]) => (
                <div key={k} className="flex items-start gap-3"><Icon className="mt-0.5 size-4 text-slate-400" /><div><p className="text-xs text-slate-500">{k}</p><p className="font-medium text-slate-800">{v}</p></div></div>
              ))}
            </Card>
            <Card>
              <CardHeader title="Invited suppliers" subtitle={`${quoted} of ${invitations.length} have quoted`} />
              <ul className="divide-y divide-slate-100">
                {invitations.map((i) => (
                  <li key={i.supplier_organization_id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={i.supplier_name} className="size-8 text-xs" />
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-800">{i.supplier_name}</p>
                      <p className="flex items-center gap-1 text-xs text-slate-500">{i.viewed_at ? <><LuEye className="size-3" />Viewed</> : 'Not viewed yet'}</p></div>
                    {i.quotation_status ? <StatusBadge status={i.quotation_status} /> : <Badge>Awaiting</Badge>}
                  </li>
                ))}
                {!invitations.length && <li className="px-5 py-6 text-center text-sm text-slate-500">No suppliers invited yet.</li>}
              </ul>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
