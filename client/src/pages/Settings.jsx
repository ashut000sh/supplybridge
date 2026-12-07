import { useEffect, useState } from 'react';
import { LuBuilding2, LuSlidersHorizontal, LuUsers, LuUser, LuTags, LuUserPlus, LuTrash2, LuSave } from 'react-icons/lu';
import { api } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { useAuth } from '../lib/auth.jsx';
import { useToast } from '../lib/toast.jsx';
import { ROLE_LABEL, dateTime } from '../lib/format.js';
import { Avatar, Badge, Button, Card, CardHeader, ErrorState, Field, Input, Loading, Modal, PageHeader, Select, Table, Textarea, cx } from '../components/ui.jsx';

function OrgProfile({ org, canEdit, onSaved }) {
  const [f, setF] = useState(org);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.put('/organization', f); toast('Organisation profile saved'); onSaved(); } catch (err) { toast.error(err.message); }
    setBusy(false);
  };
  return (
    <Card>
      <CardHeader title="Organisation profile" subtitle={canEdit ? 'Shown to connected buyers and suppliers' : 'Only owners can edit the profile'} icon={LuBuilding2} />
      <form onSubmit={save} className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Name" required className="sm:col-span-2"><Input disabled={!canEdit} value={f.name || ''} onChange={set('name')} /></Field>
        <Field label="Industry"><Input disabled={!canEdit} value={f.industry || ''} onChange={set('industry')} /></Field>
        <Field label="PAN / VAT number"><Input disabled={!canEdit} value={f.pan_number || ''} onChange={set('pan_number')} /></Field>
        <Field label="Email"><Input type="email" disabled={!canEdit} value={f.email || ''} onChange={set('email')} /></Field>
        <Field label="Phone"><Input disabled={!canEdit} value={f.phone || ''} onChange={set('phone')} /></Field>
        <Field label="City"><Input disabled={!canEdit} value={f.city || ''} onChange={set('city')} /></Field>
        <Field label="Address"><Input disabled={!canEdit} value={f.address || ''} onChange={set('address')} /></Field>
        <Field label="Description" className="sm:col-span-2"><Textarea disabled={!canEdit} value={f.description || ''} onChange={set('description')} /></Field>
        {canEdit && <div className="sm:col-span-2"><Button type="submit" icon={LuSave} loading={busy}>Save profile</Button></div>}
      </form>
    </Card>
  );
}

function Weights({ org, canEdit, onSaved }) {
  const [w, setW] = useState({ price: Number(org.weight_price), quality: Number(org.weight_quality), delivery: Number(org.weight_delivery) });
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const total = w.price + w.quality + w.delivery;
  const save = async () => {
    setBusy(true);
    try { await api.put('/organization/weights', w); toast('Scoring weights saved'); onSaved(); } catch (err) { toast.error(err.message); }
    setBusy(false);
  };
  const example = (95 * w.price + 85 * w.quality + 90 * w.delivery) / 100;
  return (
    <Card>
      <CardHeader title="Supplier scoring weights" subtitle="How much each criterion counts when ranking quotations" icon={LuSlidersHorizontal} />
      <div className="grid gap-6 p-5 lg:grid-cols-2">
        <div className="space-y-5">
          {[['price', 'Price', 'Lowest compliant quotation scores 100'], ['quality', 'Product quality', 'Average quality rating from completed orders'], ['delivery', 'Delivery performance', 'On-time history and promised lead time']].map(([k, label, hint]) => (
            <div key={k}>
              <div className="mb-1 flex items-baseline justify-between"><span className="text-sm font-medium text-slate-700">{label}</span><span className="text-lg font-bold tabular-nums text-slate-900">{w[k]}%</span></div>
              <input type="range" min="0" max="100" disabled={!canEdit} value={w[k]} onChange={(e) => setW({ ...w, [k]: Number(e.target.value) })} className="w-full" aria-label={label} />
              <p className="text-xs text-slate-500">{hint}</p>
            </div>
          ))}
          <div className={cx('rounded-xl px-4 py-3 text-sm font-medium', total === 100 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700')}>
            Total: {total}% {total === 100 ? '✓' : '— weights must add up to 100%'}
          </div>
          {canEdit && <Button icon={LuSave} loading={busy} disabled={total !== 100} onClick={save}>Save weights</Button>}
        </div>
        <div className="rounded-2xl bg-slate-950 p-6 font-mono text-sm text-slate-300">
          <p className="text-xs uppercase tracking-wider text-slate-500">Formula</p>
          <p className="mt-2 text-base text-white">S = P×{(w.price / 100).toFixed(2)} + Q×{(w.quality / 100).toFixed(2)} + D×{(w.delivery / 100).toFixed(2)}</p>
          <p className="mt-6 text-xs uppercase tracking-wider text-slate-500">Example (P 95, Q 85, D 90)</p>
          <p className="mt-2">= {(95 * w.price / 100).toFixed(2)} + {(85 * w.quality / 100).toFixed(2)} + {(90 * w.delivery / 100).toFixed(2)}</p>
          <p className="mt-1 text-2xl font-bold text-white">= {example.toFixed(2)}</p>
          <p className="mt-6 font-sans text-xs leading-relaxed text-slate-400">Default weights are price 40%, quality 35% and delivery 25%. A business buying fragile or specialised goods may raise quality; a business with tight stock may raise delivery.</p>
        </div>
      </div>
    </Card>
  );
}

function Members({ canEdit, orgType }) {
  const { data, error, loading, reload } = useApi('/organization/members');
  const { user } = useAuth();
  const toast = useToast();
  const roles = orgType === 'buyer' ? ['owner', 'procurement_officer'] : orgType === 'supplier' ? ['owner', 'supplier_staff'] : ['owner', 'procurement_officer', 'supplier_staff'];
  const [add, setAdd] = useState(null);
  const [busy, setBusy] = useState(false);
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} />;
  const save = async () => {
    setBusy(true);
    try { const r = await api.post('/organization/members', add); toast(r.created_account ? 'Member added — share their temporary password with them' : 'Existing user added to your organisation'); setAdd(null); reload(); } catch (e) { toast.error(e.message); }
    setBusy(false);
  };
  const changeRole = async (m, role) => { try { await api.patch(`/organization/members/${m.id}`, { role }); toast('Role updated'); reload(); } catch (e) { toast.error(e.message); } };
  const remove = async (m) => {
    if (!window.confirm(`Remove ${m.full_name} from the organisation?`)) return;
    try { await api.del(`/organization/members/${m.id}`); toast('Member removed'); reload(); } catch (e) { toast.error(e.message); }
  };
  return (
    <Card>
      <CardHeader title="Team members" subtitle="Roles control what each person can do" icon={LuUsers}
        action={canEdit && <Button size="sm" icon={LuUserPlus} onClick={() => setAdd({ full_name: '', email: '', role: roles[1], password: '' })}>Add member</Button>} />
      <Table rows={data.members} columns={[
        { key: 'full_name', label: 'Member', render: (m) => <span className="flex items-center gap-3"><Avatar name={m.full_name} className="size-8 text-xs" /><span><span className="block font-semibold text-slate-800">{m.full_name}{m.user_id === user.id && <span className="ml-2 text-xs font-normal text-slate-400">(you)</span>}</span><span className="text-xs text-slate-500">{m.email}</span></span></span> },
        { key: 'role', label: 'Role', render: (m) => (canEdit && m.user_id !== user.id
          ? <Select value={m.role} onChange={(e) => changeRole(m, e.target.value)} className="w-52 py-1.5">{roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select>
          : <Badge tone={m.role === 'owner' ? 'brand' : 'slate'}>{ROLE_LABEL[m.role]}</Badge>) },
        { key: 'last_login_at', label: 'Last sign-in', render: (m) => <span className="text-slate-500">{dateTime(m.last_login_at)}</span> },
        { key: 'a', label: '', align: 'right', render: (m) => (canEdit && m.user_id !== user.id ? <Button size="sm" variant="ghost" icon={LuTrash2} onClick={() => remove(m)}>Remove</Button> : null) },
      ]} />
      <div className="border-t border-slate-100 px-5 py-4 text-xs leading-relaxed text-slate-500">
        <b>Owner</b>: full control, approves purchase orders, manages members and weights. <b>Procurement officer</b>: creates requests, compares quotations, awards, receives and evaluates. <b>Supplier staff</b>: submits quotations and dispatches orders.
      </div>
      <Modal open={Boolean(add)} onClose={() => setAdd(null)} title="Add team member" subtitle="If the email already has an account, they are added directly."
        footer={<><Button variant="secondary" onClick={() => setAdd(null)}>Cancel</Button><Button loading={busy} onClick={save}>Add member</Button></>}>
        {add && (
          <div className="grid gap-4">
            <Field label="Full name"><Input value={add.full_name} onChange={(e) => setAdd({ ...add, full_name: e.target.value })} /></Field>
            <Field label="Email" required><Input type="email" value={add.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} /></Field>
            <Field label="Role"><Select value={add.role} onChange={(e) => setAdd({ ...add, role: e.target.value })}>{roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select></Field>
            <Field label="Temporary password" hint="Needed for new accounts (min. 8 characters)"><Input type="text" value={add.password} onChange={(e) => setAdd({ ...add, password: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
    </Card>
  );
}

function Categories({ selected, canEdit, onSaved }) {
  const cats = useApi('/catalog/categories');
  const [ids, setIds] = useState(selected.map((c) => c.id));
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try { await api.put('/organization/categories', { category_ids: ids }); toast('Supply categories saved'); onSaved(); } catch (e) { toast.error(e.message); }
    setBusy(false);
  };
  return (
    <Card>
      <CardHeader title="Supply categories" subtitle="Buyers filter the supplier directory by these categories" icon={LuTags} />
      <div className="flex flex-wrap gap-2 p-5">
        {cats.data?.categories.map((c) => {
          const on = ids.includes(c.id);
          return (
            <button key={c.id} type="button" disabled={!canEdit} onClick={() => setIds(on ? ids.filter((x) => x !== c.id) : [...ids, c.id])}
              className={cx('rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition', on ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-600 ring-slate-200 hover:ring-slate-300')}>
              {c.name}
            </button>
          );
        })}
      </div>
      {canEdit && <div className="border-t border-slate-100 px-5 py-4"><Button icon={LuSave} loading={busy} onClick={save}>Save categories</Button></div>}
    </Card>
  );
}

function Account() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [p, setP] = useState({ full_name: user.full_name, phone: user.phone || '' });
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm: '' });
  const saveProfile = async (e) => {
    e.preventDefault();
    try { const r = await api.put('/auth/me', p); setUser(r.user); toast('Profile updated'); } catch (err) { toast.error(err.message); }
  };
  const savePw = async (e) => {
    e.preventDefault();
    if (pw.new_password !== pw.confirm) { toast.error('New passwords do not match'); return; }
    try { await api.put('/auth/password', pw); setPw({ current_password: '', new_password: '', confirm: '' }); toast('Password changed'); } catch (err) { toast.error(err.message); }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="My profile" icon={LuUser} />
        <form onSubmit={saveProfile} className="space-y-4 p-5">
          <Field label="Full name"><Input value={p.full_name} onChange={(e) => setP({ ...p, full_name: e.target.value })} /></Field>
          <Field label="Email"><Input value={user.email} disabled /></Field>
          <Field label="Phone"><Input value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></Field>
          <Button type="submit" icon={LuSave}>Save profile</Button>
        </form>
      </Card>
      <Card>
        <CardHeader title="Change password" />
        <form onSubmit={savePw} className="space-y-4 p-5">
          <Field label="Current password"><Input type="password" autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></Field>
          <Field label="New password" hint="At least 8 characters"><Input type="password" autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} /></Field>
          <Field label="Confirm new password"><Input type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field>
          <Button type="submit">Update password</Button>
        </form>
      </Card>
    </div>
  );
}

export default function Settings() {
  const { isOwner, isBuyer, isSupplier, org, refresh } = useAuth();
  const { data, error, loading, reload } = useApi('/organization');
  const [tab, setTab] = useState('profile');
  useEffect(() => { window.scrollTo({ top: 0 }); }, [tab]);
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const saved = () => { reload(); refresh(); };
  const tabs = [
    { value: 'profile', label: 'Organisation', icon: LuBuilding2 },
    ...(isBuyer ? [{ value: 'weights', label: 'Scoring weights', icon: LuSlidersHorizontal }] : []),
    ...(isSupplier ? [{ value: 'categories', label: 'Supply categories', icon: LuTags }] : []),
    { value: 'members', label: 'Team members', icon: LuUsers },
    { value: 'account', label: 'My account', icon: LuUser },
  ];
  return (
    <>
      <PageHeader title="Settings" subtitle={`Manage ${org.name} and your account.`} />
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {tabs.map((t) => (
            <button key={t.value} onClick={() => setTab(t.value)}
              className={cx('flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition', tab === t.value ? 'bg-white text-brand-700 shadow-sm ring-1 ring-slate-200' : 'text-slate-600 hover:bg-white/70')}>
              <t.icon className="size-4" />{t.label}
            </button>
          ))}
        </nav>
        <div>
          {tab === 'profile' && <OrgProfile key={data.organization.name} org={data.organization} canEdit={isOwner} onSaved={saved} />}
          {tab === 'weights' && <Weights org={data.organization} canEdit={isOwner} onSaved={saved} />}
          {tab === 'categories' && <Categories selected={data.categories} canEdit={isOwner} onSaved={saved} />}
          {tab === 'members' && <Members canEdit={isOwner} orgType={org.org_type} />}
          {tab === 'account' && <Account />}
        </div>
      </div>
    </>
  );
}
