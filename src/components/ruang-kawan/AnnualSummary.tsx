'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FiActivity, FiBriefcase, FiFileText, FiTarget, FiTrendingUp } from 'react-icons/fi';
import { createClient } from '@/lib/supabase/client';

type Strategy = { pillar: string; title: string; metric: string | null; unit: string | null; due_on: string | null; baseline: number; target: number | null; current: number; progress: number | null };
type Summary = {
  year: number; years: number[];
  access: { pipeline: boolean; projects: boolean; strategy: boolean };
  activities: { total: number; done: number; in_progress: number; blocked: number; monthly: { m: number; total: number; done: number }[] | null };
  kpi: { period: string; start: string; score: number | null; status: string | null; items: number; filled: number }[];
  reports: { total: number; average_score: number | null; weekly: number; monthly: number; other: number; latest: { type: string; start: string; end: string; score: number | null; summary: string }[] };
  pipeline: { added: number; won: number; won_value: number; lost: number; open: number; open_value: number } | null;
  projects: { started: number; completed: number; active: number } | null;
  strategies: Strategy[] | null;
};
type Insight = { tone: 'good' | 'warn' | 'info'; text: string };

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const pillars: Record<string, string> = { topline: 'Topline', middleline: 'Middleline', bottomline: 'Bottomline', foundation: 'Foundation' };
const number = (value: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(value);
const rupiah = (value: number) => value >= 1e9 ? `Rp ${number(value / 1e9)} M` : value >= 1e6 ? `Rp ${number(value / 1e6)} jt` : `Rp ${number(value)}`;
const percent = (part: number, whole: number) => whole > 0 ? Math.round((part / whole) * 100) : 0;
const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

function pillarProgress(strategies: Strategy[]) {
  return Object.keys(pillars).map((key) => {
    const items = strategies.filter((item) => item.pillar === key);
    return { key, label: pillars[key], count: items.length, progress: average(items.filter((item) => item.progress !== null).map((item) => Number(item.progress))) };
  }).filter((item) => item.count > 0);
}

// Analisis disusun langsung dari angka yang tercatat, bukan teks tetap: setiap kalimat muncul hanya bila datanya ada.
function analyse(data: Summary): Insight[] {
  const out: Insight[] = [];
  const { activities, kpi, reports, pipeline, projects, strategies } = data;
  if (activities.total > 0) {
    const rate = percent(activities.done, activities.total);
    const busiest = [...(activities.monthly ?? [])].sort((a, b) => b.total - a.total)[0];
    out.push({ tone: rate >= 70 ? 'good' : rate >= 40 ? 'info' : 'warn', text: `${number(activities.total)} aktivitas tercatat sepanjang ${data.year}, ${rate}% di antaranya selesai${busiest?.total ? `. Bulan tersibuk: ${monthNames[busiest.m - 1]} (${busiest.total} aktivitas)` : ''}.` });
    if (activities.blocked > 0) out.push({ tone: 'warn', text: `${activities.blocked} aktivitas masih berstatus terhambat. Tinjau dan putuskan: lanjutkan, alihkan, atau tutup.` });
  }
  const scored = kpi.filter((item) => item.score !== null);
  if (scored.length) {
    const mean = average(scored.map((item) => Number(item.score))) ?? 0;
    const best = [...scored].sort((a, b) => Number(b.score) - Number(a.score))[0];
    out.push({ tone: mean >= 80 ? 'good' : mean >= 60 ? 'info' : 'warn', text: `Rata-rata nilai KPI ${number(mean)} dari ${scored.length} periode. Periode terbaik: ${best.period} (${number(Number(best.score))}).` });
  }
  const items = kpi.reduce((sum, item) => sum + item.items, 0), filled = kpi.reduce((sum, item) => sum + item.filled, 0);
  if (items > 0 && filled < items) out.push({ tone: filled / items < 0.5 ? 'warn' : 'info', text: `${filled} dari ${items} item KPI sudah memiliki realisasi (${percent(filled, items)}%). Item tanpa realisasi tidak ikut memperkuat nilai akhir.` });
  if (reports.total > 0) out.push({ tone: 'info', text: `${reports.total} report tersimpan (${reports.weekly} mingguan, ${reports.monthly} bulanan${reports.other ? `, ${reports.other} lainnya` : ''})${reports.average_score !== null ? ` dengan rata-rata nilai ${number(Number(reports.average_score))}` : ''}.` });
  if (pipeline && pipeline.won + pipeline.lost + pipeline.added > 0) {
    const closed = pipeline.won + pipeline.lost;
    out.push({ tone: closed && pipeline.won / closed >= 0.25 ? 'good' : 'info', text: `Pipeline: ${pipeline.added} lead masuk, ${pipeline.won} deal menang${pipeline.won_value > 0 ? ` senilai ${rupiah(Number(pipeline.won_value))}` : ''}${closed ? `, win rate ${percent(pipeline.won, closed)}% dari ${closed} deal yang ditutup` : ''}.` });
    if (pipeline.open > 0) out.push({ tone: 'info', text: `${pipeline.open} lead masih berjalan${pipeline.open_value > 0 ? ` dengan potensi ${rupiah(Number(pipeline.open_value))}` : ''}. Ini bahan utama target Topline periode berikutnya.` });
  }
  if (projects && projects.started + projects.completed > 0) out.push({ tone: 'info', text: `Project: ${projects.started} dimulai, ${projects.completed} selesai, ${projects.active} masih aktif.` });
  if (strategies?.length) {
    const byPillar = pillarProgress(strategies).filter((item) => item.progress !== null);
    const ahead = [...byPillar].sort((a, b) => Number(b.progress) - Number(a.progress))[0];
    const behind = [...byPillar].sort((a, b) => Number(a.progress) - Number(b.progress))[0];
    if (ahead) out.push({ tone: 'good', text: `Business Strategy: pilar ${ahead.label} paling maju, rata-rata ${number(Number(ahead.progress))}% dari target.` });
    if (behind && ahead && behind.key !== ahead.key) out.push({ tone: Number(behind.progress) < 40 ? 'warn' : 'info', text: `Pilar ${behind.label} paling tertinggal (${number(Number(behind.progress))}%). Prioritaskan aktivitas dan KPI yang mendorong pilar ini.` });
    const soon = Date.now() + 90 * 864e5;
    const risky = strategies.filter((item) => item.progress !== null && Number(item.progress) < 50 && item.due_on && new Date(item.due_on).getTime() < soon);
    if (risky.length) out.push({ tone: 'warn', text: `${risky.length} strategi di bawah 50% dengan tenggat kurang dari 90 hari, antara lain "${risky[0].title}".` });
  }
  return out;
}

export default function AnnualSummary() {
  const [year, setYear] = useState<number | null>(null);
  const [data, setData] = useState<Summary | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const adjusted = useRef(false);

  const load = useCallback(async (target: number | null) => {
    setState('loading');
    const response = await createClient().rpc('report_annual_summary', { p_year: target });
    if (response.error || !response.data) { setState('error'); return; }
    const next = response.data as Summary;
    // Periode tanpa realisasi belum dinilai: nilai bawaannya tidak boleh ikut dihitung sebagai capaian.
    next.kpi = next.kpi.map((item) => item.filled === 0 || item.status === 'Belum Dinilai' ? { ...item, score: null } : item);
    const empty = next.activities.total === 0 && next.kpi.length === 0 && next.reports.total === 0;
    const previous = next.years.find((value) => value < next.year);
    // Awal tahun: tahun berjalan masih kosong, jadi tampilkan dulu tahun terakhir yang ada datanya.
    if (target === null && empty && previous && !adjusted.current) { adjusted.current = true; void load(previous); return; }
    setData(next); setYear(next.year); setState('ready');
  }, []);
  useEffect(() => { void load(null); }, [load]);

  const insights = useMemo(() => data ? analyse(data) : [], [data]);
  const peak = Math.max(1, ...(data?.activities.monthly ?? []).map((item) => item.total));
  const kpiMean = data ? average(data.kpi.filter((item) => item.score !== null).map((item) => Number(item.score))) : null;
  const byPillar = data?.strategies ? pillarProgress(data.strategies) : [];

  if (state === 'error') return null; // fungsi ringkasan belum tersedia: halaman report tetap berjalan seperti biasa
  return <section className="kx-annual" aria-busy={state === 'loading'}>
    <header>
      <div><small>Ringkasan otomatis</small><h2>Report &amp; analisis tahun {year ?? '…'}</h2><p>Disusun otomatis dari aktivitas, KPI, report, pipeline, project, dan Business Strategy yang tercatat di Ruang Kawan.</p></div>
      {data && data.years.length > 1 ? <div className="kx-annual-years" role="group" aria-label="Pilih tahun">{data.years.map((value) => <button key={value} aria-pressed={value === year} onClick={() => void load(value)}>{value}</button>)}</div> : null}
    </header>
    {!data ? <div className="kx-skel" data-cols="4"><i /><i /><i /><i /></div> : <div className="kx-annual-body" data-loading={state === 'loading'}>
      <div className="kx-annual-tiles">
        <article><FiActivity /><span>Aktivitas</span><strong>{number(data.activities.total)}</strong><small>{percent(data.activities.done, data.activities.total)}% selesai</small></article>
        <article><FiTarget /><span>Rata-rata KPI</span><strong>{kpiMean === null ? '–' : number(kpiMean)}</strong><small>{data.kpi.length} periode</small></article>
        <article><FiFileText /><span>Report tersimpan</span><strong>{data.reports.total}</strong><small>{data.reports.average_score === null ? 'belum ada nilai' : `rata-rata ${number(Number(data.reports.average_score))}`}</small></article>
        {data.pipeline ? <article><FiTrendingUp /><span>Deal menang</span><strong>{data.pipeline.won}</strong><small>{rupiah(Number(data.pipeline.won_value))}</small></article> : null}
        {data.projects ? <article><FiBriefcase /><span>Project selesai</span><strong>{data.projects.completed}</strong><small>{data.projects.active} aktif</small></article> : null}
      </div>
      <div className="kx-annual-grid">
        <article>
          <h3>Aktivitas per bulan</h3>
          {data.activities.total === 0 ? <p className="kx-annual-empty">Belum ada aktivitas tercatat di tahun {data.year}.</p> : <ol className="kx-annual-bars">{(data.activities.monthly ?? []).map((item) => <li key={item.m} title={`${monthNames[item.m - 1]}: ${item.total} aktivitas, ${item.done} selesai`}><span><i style={{ height: `${(item.total / peak) * 100}%` }}><b style={{ height: `${item.total ? (item.done / item.total) * 100 : 0}%` }} /></i></span><small>{months[item.m - 1]}</small></li>)}</ol>}
          {data.activities.total > 0 ? <p className="kx-annual-legend"><i data-kind="all" /> Tercatat <i data-kind="done" /> Selesai</p> : null}
        </article>
        <article>
          <h3>Analisis</h3>
          {insights.length ? <ul className="kx-annual-insights">{insights.map((item, index) => <li key={index} data-tone={item.tone}>{item.text}</li>)}</ul> : <p className="kx-annual-empty">Belum ada data di tahun {data.year}. Analisis muncul otomatis begitu aktivitas, KPI, atau report mulai tercatat.</p>}
        </article>
      </div>
      {data.kpi.length || byPillar.length ? <div className="kx-annual-grid">
        {data.kpi.length ? <article>
          <h3>KPI per periode</h3>
          <ul className="kx-annual-rows">{data.kpi.map((item) => <li key={item.period}><span>{item.period}<small>{item.filled}/{item.items} item terisi</small></span><div><i style={{ width: `${Math.min(100, Number(item.score ?? 0))}%` }} /></div><b>{item.score === null ? '–' : number(Number(item.score))}</b></li>)}</ul>
        </article> : null}
        {byPillar.length ? <article>
          <h3>Capaian Business Strategy</h3>
          <ul className="kx-annual-rows">{byPillar.map((item) => <li key={item.key}><span>{item.label}<small>{item.count} strategi</small></span><div><i style={{ width: `${Math.min(100, Number(item.progress ?? 0))}%` }} /></div><b>{item.progress === null ? '–' : `${number(Number(item.progress))}%`}</b></li>)}</ul>
        </article> : null}
      </div> : null}
    </div>}
  </section>;
}
