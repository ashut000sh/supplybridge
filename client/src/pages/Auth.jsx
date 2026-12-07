import { useState } from 'react';
import { LuArrowRight, LuShoppingCart, LuTruck, LuRepeat, LuShieldCheck } from 'react-icons/lu';
import { Link } from '../lib/router.jsx';
import { useAuth } from '../lib/auth.jsx';
import { Logo } from '../components/Layout.jsx';
import { Button, Field, Input, Select, cx } from '../components/ui.jsx';

const DEMO = [
  { email: 'owner@himalayanmart.test', label: 'Buyer owner', org: 'Himalayan Mart' },
  { email: 'officer@himalayanmart.test', label: 'Procurement officer', org: 'Himalayan Mart' },
  { email: 'sales@annapurnatraders.test', label: 'Supplier', org: 'Annapurna Traders' },
  { email: 'owner@lumbiniagro.test', label: 'Buyer + supplier', org: 'Lumbini Agro Foods' },
  { email: 'sales@ganeshhardware.test', label: 'Supplier', org: 'Shree Ganesh Hardware' },
  { email: 'admin@supplybridge.test', label: 'Platform admin', org: 'SupplyBridge' },
];

function Shell({ children, title, subtitle }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -left-24 -top-24 size-96 rounded-full bg-brand-600/40 blur-3xl" />
        <div className="absolute -bottom-32 right-0 size-96 rounded-full bg-fuchsia-600/30 blur-3xl" />
        <Link to="/" className="relative"><Logo light /></Link>
        <div className="relative mt-auto">
          <h2 className="max-w-md text-4xl font-bold leading-tight tracking-tight">Procurement that is organised, transparent and fair.</h2>
          <p className="mt-4 max-w-md text-slate-400">Compare quotations, score suppliers on price, quality and delivery, and keep every purchase order on track.</p>
          <div className="mt-10 grid max-w-md grid-cols-3 gap-4">
            {[['40%', 'Price'], ['35%', 'Quality'], ['25%', 'Delivery']].map(([v, k]) => (
              <div key={k} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10"><p className="text-2xl font-bold">{v}</p><p className="text-xs text-slate-400">{k} weight</p></div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md animate-slide-up">
          <Link to="/" className="mb-10 inline-block lg:hidden"><Logo /></Link>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-2 text-sm text-slate-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function Login() {
  const { login } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e, creds = form) => {
    e?.preventDefault();
    setBusy(true); setError('');
    try { await login(creds.email, creds.password); } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Shell title="Welcome back" subtitle="Sign in to manage your procurement.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email"><Input type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@business.com" /></Field>
        <Field label="Password"><Input type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" /></Field>
        {error && <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200">{error}</p>}
        <Button type="submit" className="w-full" size="lg" loading={busy}>Sign in <LuArrowRight /></Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">New to SupplyBridge? <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-500">Create an account</Link></p>
      <div className="mt-10">
        <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-slate-400"><span className="h-px flex-1 bg-slate-200" />Demo accounts · password Password@123<span className="h-px flex-1 bg-slate-200" /></div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {DEMO.map((d) => (
            <button key={d.email} type="button" disabled={busy} onClick={() => submit(null, { email: d.email, password: 'Password@123' })}
              className="rounded-xl border border-slate-200 p-3 text-left transition hover:border-brand-300 hover:bg-brand-50/50 disabled:opacity-50">
              <p className="text-sm font-semibold text-slate-800">{d.label}</p>
              <p className="truncate text-xs text-slate-500">{d.org}</p>
            </button>
          ))}
        </div>
      </div>
    </Shell>
  );
}

const TYPES = [
  { value: 'buyer', label: 'Buyer', text: 'I purchase from suppliers', icon: LuShoppingCart },
  { value: 'supplier', label: 'Supplier', text: 'I sell to businesses', icon: LuTruck },
  { value: 'both', label: 'Both', text: 'I buy and sell', icon: LuRepeat },
];

export function Register() {
  const { register } = useAuth();
  const [f, setF] = useState({ full_name: '', email: '', password: '', phone: '', org_name: '', org_type: 'buyer', city: 'Kathmandu', industry: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await register({
        full_name: f.full_name, email: f.email, password: f.password, phone: f.phone,
        organization: { name: f.org_name, org_type: f.org_type, city: f.city, industry: f.industry, phone: f.phone },
      });
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Shell title="Create your account" subtitle="Register your business on SupplyBridge in under a minute.">
      <form onSubmit={submit} className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">I am registering as a</p>
          <div className="grid grid-cols-3 gap-2">
            {TYPES.map((t) => (
              <button type="button" key={t.value} onClick={() => setF({ ...f, org_type: t.value })}
                className={cx('rounded-xl border p-3 text-left transition', f.org_type === t.value ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-slate-200 hover:border-slate-300')}>
                <t.icon className={cx('size-5', f.org_type === t.value ? 'text-brand-600' : 'text-slate-400')} />
                <p className="mt-2 text-sm font-semibold text-slate-800">{t.label}</p>
                <p className="text-[11px] leading-tight text-slate-500">{t.text}</p>
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Business name" required className="sm:col-span-2"><Input required value={f.org_name} onChange={set('org_name')} placeholder="e.g. Himalayan Mart Pvt. Ltd." /></Field>
          <Field label="City">
            <Select value={f.city} onChange={set('city')}>
              {['Kathmandu', 'Lalitpur', 'Bhaktapur', 'Pokhara', 'Biratnagar', 'Butwal', 'Bharatpur', 'Birgunj', 'Dharan', 'Nepalgunj', 'Other'].map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Industry"><Input value={f.industry} onChange={set('industry')} placeholder="Retail, café, hardware…" /></Field>
          <Field label="Your full name" required><Input required value={f.full_name} onChange={set('full_name')} /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={set('phone')} placeholder="98XXXXXXXX" /></Field>
          <Field label="Email" required className="sm:col-span-2"><Input type="email" required autoComplete="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="Password" required hint="At least 8 characters" className="sm:col-span-2"><Input type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
        </div>
        {error && <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200">{error}</p>}
        <Button type="submit" className="w-full" size="lg" loading={busy}>Create account <LuArrowRight /></Button>
        <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500"><LuShieldCheck /> Your organisation's procurement data stays private to your team.</p>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">Already registered? <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-500">Sign in</Link></p>
    </Shell>
  );
}
