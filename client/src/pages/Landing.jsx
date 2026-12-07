import {
  LuArrowRight, LuFileText, LuScale, LuStar, LuPackageCheck, LuChartColumn, LuShieldCheck, LuUsers, LuSparkles, LuCircleCheck,
} from 'react-icons/lu';
import { Link } from '../lib/router.jsx';
import { Logo } from '../components/Layout.jsx';
import { ScoreRing } from '../components/ui.jsx';

const FEATURES = [
  { icon: LuFileText, title: 'Purchase requests', text: 'Post what you need once and invite the suppliers you trust to quote before a deadline.' },
  { icon: LuScale, title: 'Side-by-side quotations', text: 'Every offer arrives in the same structured format, so prices and delivery terms line up item by item.' },
  { icon: LuStar, title: 'Weighted supplier scoring', text: 'Rank suppliers on price, quality and delivery with weights your business controls.' },
  { icon: LuPackageCheck, title: 'Purchase order tracking', text: 'Approve, dispatch, receive and rate every order with a full status timeline.' },
  { icon: LuChartColumn, title: 'Procurement analytics', text: 'See monthly spend, supplier rankings, price trends and savings at a glance.' },
  { icon: LuShieldCheck, title: 'Private by design', text: 'Multi-business platform with strict tenant isolation and role-based access control.' },
];

const STEPS = [
  ['Create a request', 'List the items, quantities and deadline, then invite connected suppliers.'],
  ['Suppliers quote', 'Suppliers submit structured prices and lead times from their own accounts.'],
  ['Compare & decide', 'SupplyBridge scores every quotation and explains its recommendation.'],
  ['Order & evaluate', 'Approve the purchase order, track delivery and rate the supplier.'],
];

function HeroPreview() {
  const rows = [
    { name: 'Annapurna Traders', price: 'NPR 4,34,800', p: 98.6, q: 91.5, d: 94.2, score: 94.6, best: true },
    { name: 'Lumbini Agro Foods', price: 'NPR 4,46,200', p: 96.1, q: 94.0, d: 85.2, score: 92.6 },
    { name: 'Kathmandu Wholesale', price: 'NPR 4,28,600', p: 100, q: 76.5, d: 66.1, score: 83.3 },
  ];
  return (
    <div className="relative mx-auto mt-16 max-w-5xl text-left">
      <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-r from-brand-500/30 via-violet-500/30 to-pink-500/30 blur-2xl" />
      <div className="relative overflow-hidden rounded-2xl border border-white/60 bg-white/90 shadow-2xl shadow-brand-900/20 backdrop-blur">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
          <span className="size-3 rounded-full bg-rose-400" /><span className="size-3 rounded-full bg-amber-400" /><span className="size-3 rounded-full bg-emerald-400" />
          <span className="ml-3 text-xs text-slate-400">supplybridge.app / requests / PR-1014 / compare</span>
        </div>
        <div className="grid gap-5 p-5 md:grid-cols-[1fr_1.6fr]">
          <div className="rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 p-5 text-white">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-100"><LuSparkles /> Recommended</p>
            <p className="mt-3 text-xl font-bold">Annapurna Traders</p>
            <p className="text-sm text-brand-100">Weighted score 94.6 / 100</p>
            <ul className="mt-4 space-y-2 text-sm text-brand-50">
              {['Only 1.4% above the cheapest offer', 'Strongest quality record', '3-day delivery, on time 100%'].map((t) => (
                <li key={t} className="flex gap-2"><LuCircleCheck className="mt-0.5 shrink-0" />{t}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-3">
            {rows.map((r, i) => (
              <div key={r.name} className={`flex items-center gap-4 rounded-xl border p-3 ${r.best ? 'border-brand-200 bg-brand-50/50' : 'border-slate-100'}`}>
                <span className={`grid size-7 place-items-center rounded-lg text-xs font-bold ${r.best ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'}`}>#{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800">{r.name}</p>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {[['P', r.p], ['Q', r.q], ['D', r.d]].map(([k, v]) => (
                      <div key={k} className="flex items-center gap-1.5 text-[10px] text-slate-400">{k}
                        <div className="h-1.5 flex-1 rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-violet-400" style={{ width: `${v}%` }} /></div>
                      </div>
                    ))}
                  </div>
                </div>
                <span className="hidden text-sm font-semibold text-slate-700 sm:block">{r.price}</span>
                <ScoreRing value={r.score} size={46} stroke={5} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="min-h-screen bg-white">
      <header className="absolute inset-x-0 top-0 z-10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Logo />
          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-slate-900">Features</a>
            <a href="#how" className="hover:text-slate-900">How it works</a>
            <a href="#scoring" className="hover:text-slate-900">Scoring</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">Sign in</Link>
            <Link to="/register" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">Get started</Link>
          </div>
        </div>
      </header>

      <section className="grid-bg relative overflow-hidden pb-24 pt-36">
        <div className="absolute inset-x-0 top-0 h-96 bg-gradient-to-b from-brand-50 to-transparent" />
        <div className="relative mx-auto max-w-7xl px-6 text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-brand-700 shadow-sm ring-1 ring-brand-100">
            <span className="size-1.5 rounded-full bg-emerald-500" /> Built for small & medium businesses in Nepal
          </span>
          <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl">
            Buy smarter from suppliers you can <span className="gradient-text">actually trust</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">
            SupplyBridge replaces scattered phone calls, chats and spreadsheets with one platform to request quotations,
            compare suppliers on price, quality and delivery, and track every purchase order.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to="/register" className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-6 font-semibold text-white shadow-lg shadow-brand-600/30 hover:bg-brand-500">
              Create free account <LuArrowRight />
            </Link>
            <Link to="/login" className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
              Try the live demo
            </Link>
          </div>
          <HeroPreview />
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-6 py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Everything in one place</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">From request to rating, without the chaos</h2>
        </div>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="group rounded-2xl border border-slate-200/80 bg-white p-6 transition hover:-translate-y-1 hover:shadow-xl hover:shadow-brand-900/5">
              <span className="grid size-12 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow-lg shadow-brand-500/30"><f.icon className="size-5" /></span>
              <h3 className="mt-5 font-semibold text-slate-900">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="bg-slate-950 py-24 text-white">
        <div className="mx-auto max-w-7xl px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight sm:text-4xl">How SupplyBridge works</h2>
          <div className="mt-14 grid gap-6 md:grid-cols-4">
            {STEPS.map(([title, text], i) => (
              <div key={title} className="relative rounded-2xl bg-white/5 p-6 ring-1 ring-white/10">
                <span className="text-5xl font-extrabold text-white/10">0{i + 1}</span>
                <h3 className="mt-2 font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="scoring" className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-24 lg:grid-cols-2">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Transparent decisions</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">The cheapest offer isn't always the best one</h2>
          <p className="mt-4 leading-relaxed text-slate-600">
            Every quotation receives a weighted score. Price compares offers against the lowest bid, quality and delivery come from
            completed orders, and your business decides how much each factor matters. Recommendations are advisory: you always make the final call.
          </p>
          <ul className="mt-6 space-y-3 text-sm text-slate-700">
            {['Configurable weights per organisation', 'Plain-language explanation for every recommendation', 'What-if sliders to test different priorities'].map((t) => (
              <li key={t} className="flex items-center gap-2"><LuCircleCheck className="text-emerald-500" />{t}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 p-8 text-white shadow-2xl">
          <p className="text-sm text-slate-400">Supplier score</p>
          <p className="mt-3 font-mono text-lg leading-relaxed sm:text-xl">
            S = (<span className="text-brand-300">P</span> × 0.40) + (<span className="text-emerald-300">Q</span> × 0.35) + (<span className="text-amber-300">D</span> × 0.25)
          </p>
          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            {[['Price', 95, 'text-brand-300'], ['Quality', 85, 'text-emerald-300'], ['Delivery', 90, 'text-amber-300']].map(([k, v, c]) => (
              <div key={k} className="rounded-xl bg-white/5 p-4 ring-1 ring-white/10"><p className={`text-2xl font-bold ${c}`}>{v}</p><p className="text-xs text-slate-400">{k}</p></div>
            ))}
          </div>
          <p className="mt-6 font-mono text-sm text-slate-300">= 38.00 + 29.75 + 22.50 = <span className="text-xl font-bold text-white">90.25</span></p>
        </div>
      </section>

      <section className="px-6 pb-24">
        <div className="mx-auto max-w-5xl overflow-hidden rounded-3xl bg-gradient-to-r from-brand-600 via-violet-600 to-fuchsia-600 p-10 text-center text-white shadow-2xl shadow-brand-600/30 sm:p-14">
          <LuUsers className="mx-auto size-10 text-white/80" />
          <h2 className="mt-4 text-3xl font-bold tracking-tight">Bring your buyers and suppliers onto one bridge</h2>
          <p className="mx-auto mt-3 max-w-xl text-brand-100">Register as a buyer, a supplier or both. Sign in with a demo account to explore every feature.</p>
          <div className="mt-8 flex justify-center gap-3">
            <Link to="/register" className="rounded-xl bg-white px-6 py-3 font-semibold text-brand-700 hover:bg-brand-50">Get started</Link>
            <Link to="/login" className="rounded-xl px-6 py-3 font-semibold text-white ring-1 ring-white/40 hover:bg-white/10">Demo accounts</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-100 py-8 text-center text-sm text-slate-500">
        SupplyBridge · Final-year capstone project · Supplier evaluation & procurement management for SMEs in Nepal
      </footer>
    </div>
  );
}
