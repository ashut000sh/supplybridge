import { useState } from 'react';
import { LuPlus, LuPencil, LuTrash2, LuBoxes } from 'react-icons/lu';
import { api } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { useToast } from '../lib/toast.jsx';
import { npr } from '../lib/format.js';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Loading, Modal, PageHeader, Select, Table, Textarea } from '../components/ui.jsx';

const blank = { name: '', description: '', unit: 'pcs', reference_price: '', category_id: '', is_active: true };

export default function Catalog() {
  const { data, error, loading, reload } = useApi('/catalog/products');
  const cats = useApi('/catalog/categories');
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setBusy(true); setErr('');
    try {
      if (edit.id) await api.put(`/catalog/products/${edit.id}`, edit); else await api.post('/catalog/products', edit);
      toast(edit.id ? 'Product updated' : 'Product added'); setEdit(null); reload();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const remove = async (p) => {
    if (!window.confirm(`Delete ${p.name}?`)) return;
    try { await api.del(`/catalog/products/${p.id}`); toast('Product deleted'); reload(); } catch (e) { toast.error(e.message); }
  };
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="Product catalogue" subtitle="Products shown on your public supplier profile. Buyers use reference prices as a guide."
        actions={<Button icon={LuPlus} onClick={() => setEdit({ ...blank })}>Add product</Button>} />
      <Card>
        <Table rows={data.products} columns={[
          { key: 'name', label: 'Product', render: (p) => <div><p className="font-semibold text-slate-800">{p.name}</p>{p.description && <p className="text-xs text-slate-500">{p.description}</p>}</div> },
          { key: 'category', label: 'Category', render: (p) => p.category || '—' },
          { key: 'is_active', label: 'Status', render: (p) => (p.is_active ? <Badge tone="green" dot>Listed</Badge> : <Badge dot>Hidden</Badge>) },
          { key: 'reference_price', label: 'Reference price', align: 'right', render: (p) => `${npr(p.reference_price)} / ${p.unit}` },
          { key: 'a', label: '', align: 'right', render: (p) => <div className="flex justify-end gap-1"><Button size="sm" variant="ghost" icon={LuPencil} onClick={() => setEdit({ ...p, category_id: p.category_id || '' })}>Edit</Button><Button size="sm" variant="ghost" icon={LuTrash2} onClick={() => remove(p)} aria-label="Delete" /></div> },
        ]} empty={<EmptyState icon={LuBoxes} title="No products yet" message="Add your products so buyers can see what you supply." action={<Button icon={LuPlus} onClick={() => setEdit({ ...blank })}>Add product</Button>} />} />
      </Card>
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit product' : 'Add product'}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button loading={busy} onClick={save}>Save product</Button></>}>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Product name" required className="sm:col-span-2"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Category"><Select value={edit.category_id} onChange={(e) => setEdit({ ...edit, category_id: e.target.value })}><option value="">None</option>{cats.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
            <Field label="Unit" required><Input value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })} /></Field>
            <Field label="Reference price (NPR)"><Input type="number" min="0" step="0.01" value={edit.reference_price ?? ''} onChange={(e) => setEdit({ ...edit, reference_price: e.target.value })} /></Field>
            <Field label="Visibility"><Select value={edit.is_active ? '1' : '0'} onChange={(e) => setEdit({ ...edit, is_active: e.target.value === '1' })}><option value="1">Listed on profile</option><option value="0">Hidden</option></Select></Field>
            <Field label="Description" className="sm:col-span-2"><Textarea value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            {err && <p className="text-sm text-rose-600 sm:col-span-2">{err}</p>}
          </div>
        )}
      </Modal>
    </>
  );
}
