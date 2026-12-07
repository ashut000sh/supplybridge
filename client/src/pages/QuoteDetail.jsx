import { useEffect, useMemo, useState } from 'react';
import { LuSend, LuUndo2, LuCalendar, LuMapPin, LuBuilding2, LuTruck, LuCircleCheck, LuCircleX } from 'react-icons/lu';
import { api } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { useToast } from '../lib/toast.jsx';
import { addDaysIso, date, dateTime, npr, num, timeLeft, todayNepal } from '../lib/format.js';
import { Badge, Button, Card, CardHeader, ErrorState, Field, Input, Loading, PageHeader, StatusBadge, Textarea } from '../components/ui.jsx';

export default function QuoteDetail({ params }) {
  const { data, error, loading, reload } = useApi(`/quotations/inbox/${params.id}`);
  const toast = useToast();
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!data) return;
    const q = data.quotation;
    setF({
      delivery_days: q?.delivery_days ?? 3,
      valid_until: q?.valid_until || addDaysIso(30),
      payment_terms: q?.payment_terms || 'Payment within 30 days',
      notes: q?.notes || '',
      prices: Object.fromEntries(data.items.map((i) => [i.id, q?.items?.find((x) => x.request_item_id === i.id)?.unit_price ?? ''])),
    });
  }, [data]);

  const total = useMemo(() => (f && data ? data.items.reduce((s, i) => s + (Number(f.prices[i.id]) || 0) * Number(i.quantity), 0) : 0), [f, data]);

  if (loading || (data && !f)) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { request: r, items, quotation: q, can_quote: canQuote } = data;

  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (items.some((i) => f.prices[i.id] === '' || f.prices[i.id] === null)) { setErr('Please enter a unit price for every item.'); return; }
    setBusy(true);
    try {
      await api.post(`/quotations/inbox/${r.id}/quotation`, {
        delivery_days: Number(f.delivery_days), valid_until: f.valid_until, payment_terms: f.payment_terms, notes: f.notes,
        items: items.map((i) => ({ request_item_id: i.id, unit_price: Number(f.prices[i.id]) })),
      });
      toast(q && q.status === 'submitted' ? 'Quotation revised' : 'Quotation submitted to the buyer');
      reload();
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  };
  const withdraw = async () => {
    if (!window.confirm('Withdraw this quotation? You can submit again before the deadline.')) return;
    try { await api.post(`/quotations/${q.id}/withdraw`); toast('Quotation withdrawn'); reload(); } catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <PageHeader back={{ to: '/inbox', label: 'Quotation requests' }} title={r.title}
        subtitle={<span className="flex flex-wrap items-center gap-2">{r.reference} · {r.buyer_name} <StatusBadge status={r.status} />{r.status === 'open' && <Badge tone="amber">{timeLeft(r.deadline)}</Badge>}</span>} />
      {q && q.status === 'accepted' && <div className="mb-6 flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800 ring-1 ring-emerald-200"><LuCircleCheck className="size-5" />Congratulations — your quotation was accepted. A purchase order will appear under Orders once the buyer approves it.</div>}
      {q && q.status === 'rejected' && <div className="mb-6 flex items-center gap-3 rounded-2xl bg-slate-100 p-4 text-sm text-slate-700"><LuCircleX className="size-5" />The buyer selected another quotation for this request.</div>}
      <form onSubmit={submit} className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title={canQuote ? 'Enter your prices' : 'Your quotation'} subtitle="Unit prices in Nepalese Rupees (NPR), excluding VAT unless stated in notes"
              action={q && <StatusBadge status={q.status} />} />
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3">Item</th><th className="px-5 py-3 text-right">Quantity</th><th className="px-5 py-3 text-right">Unit price (NPR)</th><th className="px-5 py-3 text-right">Line total</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((i) => (
                    <tr key={i.id}>
                      <td className="px-5 py-3"><p className="font-medium text-slate-800">{i.product_name}</p>{i.specifications && <p className="text-xs text-slate-500">{i.specifications}</p>}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{num(i.quantity, 2)} {i.unit}</td>
                      <td className="px-5 py-3 text-right">
                        <Input type="number" min="0" step="0.01" disabled={!canQuote} value={f.prices[i.id]} aria-label={`Unit price for ${i.product_name}`}
                          onChange={(e) => setF({ ...f, prices: { ...f.prices, [i.id]: e.target.value } })} className="ml-auto w-36 text-right" />
                      </td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums">{npr((Number(f.prices[i.id]) || 0) * i.quantity)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50"><td colSpan={3} className="px-5 py-4 text-right font-semibold">Quotation total</td><td className="px-5 py-4 text-right text-lg font-bold text-brand-700">{npr(total)}</td></tr>
                </tbody>
              </table>
            </div>
          </Card>
          <Card>
            <CardHeader title="Terms" />
            <div className="grid gap-4 p-5 sm:grid-cols-3">
              <Field label="Delivery time (days)" required><Input type="number" min="0" max="365" disabled={!canQuote} value={f.delivery_days} onChange={(e) => setF({ ...f, delivery_days: e.target.value })} /></Field>
              <Field label="Quotation valid until"><Input type="date" min={todayNepal()} disabled={!canQuote} value={f.valid_until} onChange={(e) => setF({ ...f, valid_until: e.target.value })} /></Field>
              <Field label="Payment terms"><Input disabled={!canQuote} value={f.payment_terms} onChange={(e) => setF({ ...f, payment_terms: e.target.value })} /></Field>
              <Field label="Notes for the buyer" className="sm:col-span-3"><Textarea disabled={!canQuote} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Brands, warranty, delivery conditions…" /></Field>
            </div>
          </Card>
          {err && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">{err}</p>}
          {canQuote && (
            <div className="flex flex-wrap justify-end gap-2">
              {q?.status === 'submitted' && <Button type="button" variant="secondary" icon={LuUndo2} onClick={withdraw}>Withdraw</Button>}
              <Button type="submit" size="lg" icon={LuSend} loading={busy}>{q?.status === 'submitted' ? 'Update quotation' : 'Submit quotation'}</Button>
            </div>
          )}
        </div>
        <div className="space-y-6">
          <Card className="space-y-3 p-5 text-sm">
            {[[LuBuilding2, 'Buyer', `${r.buyer_name}, ${r.buyer_city || ''}`], [LuCalendar, 'Quotation deadline', dateTime(r.deadline)], [LuTruck, 'Needed by', date(r.needed_by)], [LuMapPin, 'Delivery location', r.delivery_location || '—']].map(([Icon, k, v]) => (
              <div key={k} className="flex items-start gap-3"><Icon className="mt-0.5 size-4 text-slate-400" /><div><p className="text-xs text-slate-500">{k}</p><p className="font-medium text-slate-800">{v}</p></div></div>
            ))}
          </Card>
          {r.description && <Card className="p-5"><p className="mb-2 text-sm font-semibold text-slate-900">Buyer's description</p><p className="whitespace-pre-line text-sm text-slate-600">{r.description}</p></Card>}
          <Card className="bg-gradient-to-br from-brand-50 to-violet-50 p-5 text-sm text-slate-700">
            <p className="font-semibold text-slate-900">How buyers rank quotations</p>
            <p className="mt-2">Your score combines price compared with other bids, your quality rating and your delivery record plus promised lead time. Competitive prices and reliable delivery both matter.</p>
          </Card>
          {q && <p className="text-center text-xs text-slate-500">Last updated {dateTime(q.updated_at)}</p>}
        </div>
      </form>
    </>
  );
}
