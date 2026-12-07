import { useId, useState } from 'react';
import { compactNpr, npr } from '../lib/format.js';

const niceMax = (v) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p / 2) * 2 * p;
};

/** Vertical bar chart with gradient bars and hover tooltip. data: [{ label, value }] */
export function BarChart({ data, height = 240, format = compactNpr, color = ['#6366f1', '#8b5cf6'] }) {
  const id = useId().replace(/:/g, '');
  const [hover, setHover] = useState(null);
  const W = 600; const H = height; const pad = { l: 64, r: 12, t: 16, b: 32 };
  const max = niceMax(Math.max(...data.map((d) => Number(d.value) || 0)));
  const iw = W - pad.l - pad.r; const ih = H - pad.t - pad.b;
  const bw = (iw / data.length) * 0.56;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Bar chart">
        <defs>
          <linearGradient id={`bar${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color[1]} /><stop offset="1" stopColor={color[0]} />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = pad.t + ih - ih * t;
          return (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray={t ? '4 4' : ''} />
              <text x={pad.l - 10} y={y + 4} textAnchor="end" className="fill-slate-400" fontSize="11">{format(max * t).replace('NPR ', '')}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (ih * (Number(d.value) || 0)) / max;
          const x = pad.l + (iw / data.length) * i + ((iw / data.length) - bw) / 2;
          return (
            <g key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={x - 6} y={pad.t} width={bw + 12} height={ih} fill="transparent" />
              <rect x={x} y={pad.t + ih - h} width={bw} height={Math.max(h, 0)} rx="6" fill={`url(#bar${id})`} opacity={hover === null || hover === i ? 1 : 0.45} style={{ transition: 'opacity .15s' }} />
              <text x={x + bw / 2} y={H - 10} textAnchor="middle" fontSize="11" className="fill-slate-500">{d.label}</text>
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute -translate-x-1/2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lg"
          style={{ left: `${((pad.l + (iw / data.length) * (hover + 0.5)) / W) * 100}%`, top: 0 }}>
          <div className="font-semibold">{npr(data[hover].value)}</div>
          <div className="text-slate-300">{data[hover].label}{data[hover].sub ? ` · ${data[hover].sub}` : ''}</div>
        </div>
      )}
    </div>
  );
}

/** Smooth area/line chart. data: [{ label, value, sub }] */
export function AreaChart({ data, height = 240, width = 600, format = (v) => npr(v) }) {
  const id = useId().replace(/:/g, '');
  const [hover, setHover] = useState(null);
  if (!data.length) return null;
  const W = width; const H = height; const pad = { l: 64, r: 24, t: 16, b: 32 };
  const vals = data.map((d) => Number(d.value));
  const min = Math.min(...vals) * 0.96; const max = Math.max(...vals) * 1.04 || 1;
  const iw = W - pad.l - pad.r; const ih = H - pad.t - pad.b;
  const x = (i) => pad.l + (data.length === 1 ? iw / 2 : (iw * i) / (data.length - 1));
  const y = (v) => pad.t + ih - ((v - min) / (max - min || 1)) * ih;
  const pts = data.map((d, i) => [x(i), y(Number(d.value))]);
  const line = pts.map((p, i) => {
    if (!i) return `M${p[0]},${p[1]}`;
    const prev = pts[i - 1]; const cx = (prev[0] + p[0]) / 2;
    return `C${cx},${prev[1]} ${cx},${p[1]} ${p[0]},${p[1]}`;
  }).join(' ');
  const area = `${line} L${pts.at(-1)[0]},${pad.t + ih} L${pts[0][0]},${pad.t + ih} Z`;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Line chart" onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={`area${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6366f1" stopOpacity="0.28" /><stop offset="1" stopColor="#6366f1" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((t) => {
          const v = min + (max - min) * t; const yy = y(v);
          return (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={yy} y2={yy} stroke="#e2e8f0" strokeDasharray="4 4" />
              <text x={pad.l - 10} y={yy + 4} textAnchor="end" fontSize="11" className="fill-slate-400">{Math.round(v).toLocaleString('en-IN')}</text>
            </g>
          );
        })}
        <path d={area} fill={`url(#area${id})`} />
        <path d={line} fill="none" stroke="#6366f1" strokeWidth="3" strokeLinecap="round" />
        {pts.map((p, i) => (
          <g key={i} onMouseEnter={() => setHover(i)}>
            <rect x={p[0] - iw / data.length / 2} y={pad.t} width={iw / Math.max(data.length, 1)} height={ih} fill="transparent" />
            <circle cx={p[0]} cy={p[1]} r={hover === i ? 6 : 4} fill="#fff" stroke="#6366f1" strokeWidth="2.5" />
            {(data.length <= 8 || i % Math.ceil(data.length / 8) === 0) && (
              <text x={p[0]} y={H - 10} textAnchor={i === 0 && data.length > 1 ? 'start' : i === data.length - 1 && data.length > 1 ? 'end' : 'middle'} fontSize="11" className="fill-slate-500">{data[i].label}</text>
            )}
          </g>
        ))}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute -translate-x-1/2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lg"
          style={{ left: `${(pts[hover][0] / W) * 100}%`, top: 0 }}>
          <div className="font-semibold">{format(data[hover].value)}</div>
          <div className="text-slate-300">{data[hover].label}{data[hover].sub ? ` · ${data[hover].sub}` : ''}</div>
        </div>
      )}
    </div>
  );
}

const DONUT_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#8b5cf6', '#0ea5e9', '#f43f5e', '#64748b'];

/** Donut chart with legend. data: [{ label, value }] */
export function Donut({ data, size = 168, centerLabel = 'Total' }) {
  const total = data.reduce((s, d) => s + Number(d.value), 0);
  const r = 62; const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 160 160" width={size} height={size} className="-rotate-90">
          <circle cx="80" cy="80" r={r} fill="none" stroke="#f1f5f9" strokeWidth="18" />
          {total > 0 && data.map((d, i) => {
            const len = (Number(d.value) / total) * c;
            const el = <circle key={d.label} cx="80" cy="80" r={r} fill="none" stroke={DONUT_COLORS[i % DONUT_COLORS.length]} strokeWidth="18"
              strokeDasharray={`${Math.max(len - 2, 0)} ${c}`} strokeDashoffset={-offset} />;
            offset += len;
            return el;
          })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div><div className="text-2xl font-bold text-slate-900">{total}</div><div className="text-xs text-slate-500">{centerLabel}</div></div>
        </div>
      </div>
      <ul className="w-full space-y-2 text-sm">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-slate-600"><span className="size-2.5 rounded-full" style={{ background: DONUT_COLORS[i % DONUT_COLORS.length] }} />{d.label}</span>
            <span className="font-semibold tabular-nums text-slate-900">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal ranked bars. data: [{ label, value, sub }] */
export function HBars({ data, format = compactNpr }) {
  const max = Math.max(...data.map((d) => Number(d.value)), 1);
  return (
    <ul className="space-y-4">
      {data.map((d, i) => (
        <li key={d.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium text-slate-700"><span className="mr-2 text-slate-400">{i + 1}.</span>{d.label}</span>
            <span className="shrink-0 font-semibold tabular-nums text-slate-900">{format(d.value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-violet-400" style={{ width: `${(Number(d.value) / max) * 100}%` }} />
          </div>
          {d.sub && <p className="mt-1 text-xs text-slate-500">{d.sub}</p>}
        </li>
      ))}
    </ul>
  );
}
