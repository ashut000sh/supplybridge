import { useState } from 'react';
import { LuCheck, LuTruck, LuPackageCheck, LuStar, LuBan, LuPrinter, LuFileText, LuClock } from 'react-icons/lu';
import { api } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../lib/auth.jsx';
import { useToast } from '../lib/toast.jsx';
import { Link } from '../lib/router.jsx';
import { date, dateTime, npr, num, todayNepal } from '../lib/format.js';
import { Button, Card, CardHeader, ErrorState, Field, Input, Loading, Modal, PageHeader, ScoreBar, ScoreRing, StatusBadge, Textarea, cx } from '../components/ui.jsx';

const STEPS = [
  { key: 'pending_approval', label: 'Created', icon: LuFileText },
  { key: 'approved', label: 'Approved', icon: LuCheck },
  { key: 'dispatched', label: 'Dispatched', icon: LuTruck },
  { key: 'received', label: 'Received', icon: LuPackageCheck },
  { key: 'completed', label: 'Evaluated', icon: LuStar },
];

function Timeline({ order }) {
  const idx = STEPS.findIndex((s) => s.key === order.status);
  const when = [order.created_at, order.approved_at, order.dispatched_at, order.received_date, order.status === 'completed' ? order.updated_at : null];
  if (order.status === 'cancelled') return <div className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700 ring-1 ring-rose-200">This order was cancelled.{order.notes ? ` Note: ${order.notes}` : ''}</div>;
  return (
    <Card className="p-6">
      <ol className="grid grid-cols-5 gap-2">
        {STEPS.map((s, i) => {
          const done = i <= idx;
          return (
            <li key={s.key} className="relative flex flex-col items-center text-center">
              {i > 0 && <span className={cx('absolute right-1/2 top-5 h-0.5 w-full -translate-y-1/2', i <= idx ? 'bg-brand-500' : 'bg-slate-200')} />}
              <span className={cx('relative grid size-10 place-items-center rounded-full ring-4 ring-white transition', done ? 'bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow-lg shadow-brand-500/30' : 'bg-slate-100 text-slate-400')}>
                <s.icon className="size-4" />
              </span>
              <span className={cx('mt-2 text-xs font-semibold sm:text-sm', done ? 'text-slate-900' : 'text-slate-400')}>{s.label}</span>
              <span className="text-[11px] text-slate-500">{done && when[i] ? date(when[i]) : ''}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

export default function OrderDetail({ params }) {
  const { data, error, loading, reload } = useApi(`/orders/${params.id}`);
  const { isOwner, org } = useAuth();
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [receive, setReceive] = useState({ date: todayNepal(), qty: {} });
  const [evalForm, setEvalForm] = useState({ quality: 85, delivery: null, comments: '' });

  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { order: o, items, evaluation, perspective, suggested_delivery_score: suggested, weights } = data;
  const buyer = perspective === 'buyer' && org.role !== 'supplier_staff';
  const supplier = perspective === 'supplier' && org.role !== 'procurement_officer';
  const delivery = evalForm.delivery ?? suggested;
  const price = Number(o.price_score ?? 100);
  const previewTotal = (price * weights.price + evalForm.quality * weights.quality + delivery * weights.delivery) / 100;

  const run = async (path, body, msg) => {
    setBusy(true);
    try { await api.post(`/orders/${o.id}/${path}`, body); toast(msg); setModal(null); reload(); } catch (e) { toast.error(e.message); }
    setBusy(false);
  };

  return (
    <>
      <PageHeader back={{ to: '/orders', label: 'Orders' }} title={`Purchase order ${o.reference}`}
        subtitle={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={o.status} />{buyer ? `Supplier: ${o.supplier_name}` : `Customer: ${o.buyer_name}`}</span>}
        actions={<>
          <Button variant="secondary" icon={LuPrinter} onClick={() => window.print()}>Print</Button>
          {buyer && o.status === 'pending_approval' && isOwner && <Button variant="success" icon={LuCheck} loading={busy} onClick={() => run('approve', {}, 'Purchase order approved and sent to supplier')}>Approve order</Button>}
          {buyer && ['pending_approval', 'approved'].includes(o.status) && <Button variant="ghost" icon={LuBan} onClick={() => setModal('cancel')}>Cancel</Button>}
          {supplier && o.status === 'approved' && <Button icon={LuTruck} loading={busy} onClick={() => run('dispatch', {}, 'Order marked as dispatched')}>Mark as dispatched</Button>}
          {buyer && o.status === 'dispatched' && <Button icon={LuPackageCheck} onClick={() => setModal('receive')}>Confirm receipt</Button>}
          {buyer && o.status === 'received' && <Button icon={LuStar} onClick={() => setModal('evaluate')}>Evaluate supplier</Button>}
        </>} />

      {buyer && o.status === 'pending_approval' && !isOwner && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800 ring-1 ring-amber-200"><LuClock className="size-5" />Waiting for an owner of your organisation to approve this purchase order.</div>
      )}
      <div className="mb-6"><Timeline order={o} /></div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="self-start xl:col-span-2">
          <CardHeader title="Order items" />
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3">Item</th><th className="px-5 py-3 text-right">Ordered</th><th className="px-5 py-3 text-right">Received</th><th className="px-5 py-3 text-right">Unit price</th><th className="px-5 py-3 text-right">Total</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((i) => (
                  <tr key={i.id}>
                    <td className="px-5 py-3 font-medium text-slate-800">{i.product_description}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{num(i.quantity, 2)} {i.unit}</td>
                    <td className={cx('px-5 py-3 text-right tabular-nums', i.received_quantity !== null && Number(i.received_quantity) < Number(i.quantity) && 'font-semibold text-rose-600')}>{i.received_quantity === null ? '—' : num(i.received_quantity, 2)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{npr(i.unit_price, { decimals: true })}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">{npr(i.unit_price * i.quantity)}</td>
                  </tr>
                ))}
                <tr className="bg-slate-50"><td colSpan={4} className="px-5 py-4 text-right font-semibold">Order total</td><td className="px-5 py-4 text-right text-lg font-bold text-brand-700">{npr(o.total_amount)}</td></tr>
              </tbody>
            </table>
          </div>
        </Card>
        <div className="space-y-6">
          <Card className="divide-y divide-slate-100 text-sm">
            {[['Buyer', o.buyer_name], ['Supplier', o.supplier_name], ['Order date', date(o.order_date)], ['Expected delivery', date(o.expected_delivery_date)],
              ['Received on', date(o.received_date)], ['Payment terms', o.payment_terms || '—'], ['Delivery location', o.delivery_location || '—'],
              ['Created by', o.created_by_name || '—'], ['Approved by', o.approved_by_name ? `${o.approved_by_name}, ${dateTime(o.approved_at)}` : '—']].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-5 py-2.5"><span className="text-slate-500">{k}</span><span className="text-right font-medium text-slate-800">{v}</span></div>
            ))}
            {o.request_reference && <div className="px-5 py-3 text-xs text-slate-500">From {buyer ? <Link to={`/requests/${o.request_id}`} className="font-semibold text-brand-600">{o.request_reference}</Link> : o.request_reference} · quotation {o.quotation_reference}</div>}
          </Card>
          {evaluation && (
            <Card>
              <CardHeader title="Supplier evaluation" subtitle={`By ${evaluation.evaluated_by_name || 'buyer'} · ${date(evaluation.created_at)}`} icon={LuStar} />
              <div className="space-y-3 p-5">
                <div className="flex items-center gap-4"><ScoreRing value={evaluation.total_score} size={72} /><p className="text-sm text-slate-600">{evaluation.comments || 'No comments.'}</p></div>
                <ScoreBar label="Price" value={evaluation.price_score} />
                <ScoreBar label="Quality" value={evaluation.quality_score} tone="green" />
                <ScoreBar label="Delivery" value={evaluation.delivery_score} tone="amber" />
              </div>
            </Card>
          )}
          {o.notes && o.status !== 'cancelled' && <Card className="p-5 text-sm"><p className="font-semibold text-slate-900">Notes</p><p className="mt-1 text-slate-600">{o.notes}</p></Card>}
        </div>
      </div>

      <Modal open={modal === 'receive'} onClose={() => setModal(null)} title="Confirm receipt" subtitle="Record the delivery date and the quantities you received."
        footer={<><Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button><Button loading={busy} icon={LuPackageCheck}
          onClick={() => run('receive', { received_date: receive.date, items: items.map((i) => ({ id: i.id, received_quantity: receive.qty[i.id] ?? i.quantity })) }, 'Delivery recorded')}>Confirm receipt</Button></>}>
        <div className="space-y-4">
          <Field label="Received on" hint={`Expected on ${date(o.expected_delivery_date)}`}><Input type="date" max={todayNepal()} value={receive.date} onChange={(e) => setReceive({ ...receive, date: e.target.value })} /></Field>
          {items.map((i) => (
            <Field key={i.id} label={`${i.product_description} (ordered ${num(i.quantity, 2)} ${i.unit})`}>
              <Input type="number" min="0" step="any" value={receive.qty[i.id] ?? i.quantity} onChange={(e) => setReceive({ ...receive, qty: { ...receive.qty, [i.id]: e.target.value } })} />
            </Field>
          ))}
        </div>
      </Modal>

      <Modal open={modal === 'evaluate'} onClose={() => setModal(null)} title={`Evaluate ${o.supplier_name}`} subtitle="Your rating feeds future quality and delivery scores for this supplier."
        footer={<><Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button><Button loading={busy} icon={LuStar}
          onClick={() => run('evaluate', { quality_score: evalForm.quality, delivery_score: delivery, comments: evalForm.comments }, 'Evaluation saved — order completed')}>Save evaluation</Button></>}>
        <div className="space-y-5">
          <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-4">
            <ScoreRing value={previewTotal} size={64} />
            <p className="text-sm text-slate-600">Overall score with your weights ({weights.price}/{weights.quality}/{weights.delivery}). Price score <b>{price.toFixed(2)}</b> comes from the quotation comparison.</p>
          </div>
          <div>
            <div className="mb-1 flex justify-between text-sm"><span className="font-medium text-slate-700">Product quality</span><b className="text-emerald-600">{evalForm.quality}</b></div>
            <input type="range" min="0" max="100" value={evalForm.quality} onChange={(e) => setEvalForm({ ...evalForm, quality: Number(e.target.value) })} className="w-full" aria-label="Quality score" />
            <div className="mt-1 flex justify-between text-[11px] text-slate-400"><span>Poor</span><span>Acceptable</span><span>Excellent</span></div>
          </div>
          <div>
            <div className="mb-1 flex justify-between text-sm"><span className="font-medium text-slate-700">Delivery performance</span><b className="text-amber-600">{delivery}</b></div>
            <input type="range" min="0" max="100" value={delivery} onChange={(e) => setEvalForm({ ...evalForm, delivery: Number(e.target.value) })} className="w-full" aria-label="Delivery score" />
            <p className="mt-1 text-xs text-slate-500">Suggested {suggested}: expected {date(o.expected_delivery_date)}, received {date(o.received_date)} (−10 points per day late).</p>
          </div>
          <Field label="Comments"><Textarea value={evalForm.comments} onChange={(e) => setEvalForm({ ...evalForm, comments: e.target.value })} placeholder="Packaging, accuracy, communication…" /></Field>
        </div>
      </Modal>

      <Modal open={modal === 'cancel'} onClose={() => setModal(null)} title="Cancel purchase order"
        footer={<><Button variant="secondary" onClick={() => setModal(null)}>Keep order</Button><Button variant="danger" loading={busy} onClick={() => run('cancel', { reason: evalForm.comments }, 'Purchase order cancelled')}>Cancel order</Button></>}>
        <Field label="Reason"><Textarea value={evalForm.comments} onChange={(e) => setEvalForm({ ...evalForm, comments: e.target.value })} /></Field>
      </Modal>
    </>
  );
}
