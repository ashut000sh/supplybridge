import { useEffect, useState } from 'react';
import { LuPlus, LuTrash2, LuSend, LuSave, LuCheck, LuStore } from 'react-icons/lu';
import { api } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { useNavigate } from '../lib/router.jsx';
import { useToast } from '../lib/toast.jsx';
import { addDaysIso } from '../lib/format.js';
import { Avatar, Button, Card, CardHeader, EmptyState, Field, Input, Loading, PageHeader, Select, Textarea, cx } from '../components/ui.jsx';

const emptyItem = () => ({ product_name: '', specifications: '', quantity: '', unit: 'pcs' });
const toLocalInput = (iso) => {
  const d = new Date(iso); const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
};

export default function RequestForm({ params }) {
  const editing = Boolean(params.id);
  const navigate = useNavigate();
  const toast = useToast();
  const cats = useApi('/catalog/categories');
  const rels = useApi('/suppliers/relationships');
  const [form, setForm] = useState({
    title: '', description: '', category_id: '', delivery_location: '', deadline: `${addDaysIso(5)}T17:00`, needed_by: addDaysIso(14),
    items: [emptyItem()], supplier_ids: [],
  });
  const [loaded, setLoaded] = useState(!editing);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!editing) return;
    api.get(`/requests/${params.id}`).then(({ request, items, invitations }) => {
      if (request.status !== 'draft') { navigate(`/requests/${request.id}`, { replace: true }); return; }
      setForm({
        title: request.title, description: request.description || '', category_id: request.category_id || '',
        delivery_location: request.delivery_location || '', deadline: toLocalInput(request.deadline), needed_by: request.needed_by || '',
        items: items.map((i) => ({ product_name: i.product_name, specifications: i.specifications || '', quantity: i.quantity, unit: i.unit })),
        supplier_ids: invitations.map((i) => i.supplier_organization_id),
      });
      setLoaded(true);
    }).catch((e) => setError(e.message));
  }, [editing, params.id, navigate]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setItem = (i, k, v) => setForm({ ...form, items: form.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)) });
  const toggleSupplier = (id) => setForm({ ...form, supplier_ids: form.supplier_ids.includes(id) ? form.supplier_ids.filter((x) => x !== id) : [...form.supplier_ids, id] });

  const save = async (publish) => {
    setError(''); setBusy(publish ? 'publish' : 'draft');
    const payload = { ...form, deadline: new Date(form.deadline).toISOString(), needed_by: form.needed_by || null, publish };
    try {
      const { request } = editing ? await api.put(`/requests/${params.id}`, payload) : await api.post('/requests', payload);
      toast(publish ? `${request.reference} published to ${form.supplier_ids.length} supplier(s)` : 'Draft saved');
      navigate(publish ? `/requests/${request.id}` : '/requests');
    } catch (e) { setError(e.message); setBusy(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  };

  if (!loaded) return error ? <p className="text-rose-600">{error}</p> : <Loading />;
  const active = (rels.data?.suppliers || []).filter((s) => s.status === 'active');

  return (
    <>
      <PageHeader back={{ to: '/requests', label: 'Purchase requests' }} title={editing ? 'Edit draft request' : 'New purchase request'}
        subtitle="Describe what you need, choose suppliers and publish to collect quotations." />
      {error && <div className="mb-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">{error}</div>}
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Request details" />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Title" required className="sm:col-span-2"><Input value={form.title} onChange={set('title')} placeholder="e.g. Monthly rice and oil restock" /></Field>
              <Field label="Category">
                <Select value={form.category_id} onChange={set('category_id')}>
                  <option value="">Select category</option>
                  {cats.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
              <Field label="Delivery location"><Input value={form.delivery_location} onChange={set('delivery_location')} placeholder="Warehouse address" /></Field>
              <Field label="Quotation deadline" required hint="Suppliers can submit or revise quotes until this time"><Input type="datetime-local" value={form.deadline} onChange={set('deadline')} /></Field>
              <Field label="Needed by"><Input type="date" value={form.needed_by} onChange={set('needed_by')} /></Field>
              <Field label="Description / terms" className="sm:col-span-2"><Textarea value={form.description} onChange={set('description')} placeholder="Delivery instructions, quality requirements, payment expectations…" /></Field>
            </div>
          </Card>
          <Card>
            <CardHeader title="Items" subtitle="Suppliers must quote a unit price for every item" action={<Button size="sm" variant="soft" icon={LuPlus} onClick={() => setForm({ ...form, items: [...form.items, emptyItem()] })}>Add item</Button>} />
            <div className="space-y-3 p-5">
              {form.items.map((it, i) => (
                <div key={i} className="grid gap-3 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-100 sm:grid-cols-12">
                  <Field label={`Item ${i + 1}`} className="sm:col-span-5"><Input value={it.product_name} onChange={(e) => setItem(i, 'product_name', e.target.value)} placeholder="Product or material" /></Field>
                  <Field label="Quantity" className="sm:col-span-2"><Input type="number" min="0" step="any" value={it.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value)} /></Field>
                  <Field label="Unit" className="sm:col-span-2"><Input value={it.unit} onChange={(e) => setItem(i, 'unit', e.target.value)} placeholder="pcs, kg, bag" /></Field>
                  <div className="flex items-end sm:col-span-3 sm:justify-end">
                    <Button variant="ghost" size="sm" icon={LuTrash2} disabled={form.items.length === 1} onClick={() => setForm({ ...form, items: form.items.filter((_, j) => j !== i) })}>Remove</Button>
                  </div>
                  <Field label="Specifications" className="sm:col-span-12"><Input value={it.specifications} onChange={(e) => setItem(i, 'specifications', e.target.value)} placeholder="Brand, size, grade, packaging…" /></Field>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <div className="space-y-6">
          <Card className="xl:sticky xl:top-24">
            <CardHeader title="Invite suppliers" subtitle={`${form.supplier_ids.length} selected`} />
            {!active.length ? (
              <EmptyState icon={LuStore} title="No connected suppliers" message="Connect with suppliers before inviting them." action={<Button size="sm" to="/suppliers">Find suppliers</Button>} />
            ) : (
              <ul className="max-h-80 space-y-1.5 overflow-y-auto p-3">
                {active.map((s) => {
                  const on = form.supplier_ids.includes(s.org_id);
                  return (
                    <li key={s.org_id}>
                      <button type="button" onClick={() => toggleSupplier(s.org_id)}
                        className={cx('flex w-full items-center gap-3 rounded-xl p-2.5 text-left ring-1 transition', on ? 'bg-brand-50 ring-brand-300' : 'ring-transparent hover:bg-slate-50')}>
                        <Avatar name={s.org_name} className="size-8 text-xs" />
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{s.org_name}</span><span className="text-xs text-slate-500">{s.city}{s.my_score ? ` · score ${Number(s.my_score).toFixed(1)}` : ''}</span></span>
                        <span className={cx('grid size-5 place-items-center rounded-md ring-1', on ? 'bg-brand-600 text-white ring-brand-600' : 'ring-slate-300')}>{on && <LuCheck className="size-3.5" />}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="space-y-2 border-t border-slate-100 p-4">
              <Button className="w-full" icon={LuSend} loading={busy === 'publish'} disabled={Boolean(busy)} onClick={() => save(true)}>Publish & invite suppliers</Button>
              <Button className="w-full" variant="secondary" icon={LuSave} loading={busy === 'draft'} disabled={Boolean(busy)} onClick={() => save(false)}>Save as draft</Button>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
