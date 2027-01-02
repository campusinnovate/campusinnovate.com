'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FiPackage, FiActivity, FiArrowDown, FiArrowUp, FiBarChart2, FiBookOpen, FiBriefcase, FiChevronRight, FiDollarSign, FiEye, FiEyeOff, FiFileText, FiMessageSquare, FiPenTool, FiTrendingUp } from 'react-icons/fi';
import { createClient } from '@/lib/supabase/client';

type AccessSummary = { membership_status: string; full_name: string | null; position_name: string | null; department_name: string | null; engagement_type: string | null; roles: string[]; permissions: string[] };
type DashboardNotification = { id: string; title: string; message: string | null; action_url: string | null; read_at: string | null };
type DashboardWorkspace = { mood: { score: number } | null; notifications: DashboardNotification[]; work: { overdue: number; due_today: number; reviews: number; open_actions: number }; kpi: { score: number | null; status: string | null; period: string } | null };
type KpiPulse = { filled: number; total: number; reviewStatus: string | null };
type DashboardState = { status: 'loading' } | { status: 'denied' } | { status: 'ready'; access: AccessSummary; email: string; workspace: DashboardWorkspace | null };
type WidgetKey = 'notifications' | 'kpi' | 'mood';

const moodOptions = [{ score: 2, label: 'Kewalahan' }, { score: 4, label: 'Lelah' }, { score: 6, label: 'Cukup baik' }, { score: 8, label: 'Semangat' }, { score: 10, label: 'Luar biasa' }];
const widgetNames: Record<WidgetKey, string> = { notifications: 'Kabar terbaru', kpi: 'KPI', mood: 'Check-in harian' };
const defaultOrder: WidgetKey[] = ['notifications', 'kpi', 'mood'];
const layoutKey = 'rk-dashboard-layout-v1';
const isWidget = (value: string): value is WidgetKey => value in widgetNames;

export default function RuangKawanDashboardPage() {
  const [state, setState] = useState<DashboardState>({ status: 'loading' });
  const [moodBusy, setMoodBusy] = useState(false);
  const [kpiPulse, setKpiPulse] = useState<KpiPulse | null>(null);
  const [customizing, setCustomizing] = useState(false);
  const [order, setOrder] = useState<WidgetKey[]>(defaultOrder);
  const [hidden, setHidden] = useState<WidgetKey[]>([]);

  useEffect(() => {
    const supabase = createClient();
    void (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { window.location.replace('/ruang-kawan/'); return; }
      const [accessResult, workspaceResult] = await Promise.all([supabase.rpc('get_my_access'), supabase.rpc('dashboard_workspace')]);
      const access = (Array.isArray(accessResult.data) ? accessResult.data[0] : accessResult.data) as AccessSummary | null;
      if (accessResult.error || !access || access.membership_status !== 'active') { setState({ status: 'denied' }); return; }
      setState({ status: 'ready', access, email: session.user.email ?? '', workspace: workspaceResult.error ? null : workspaceResult.data as DashboardWorkspace });
      if (!access.permissions.includes('kpi.view_self')) return;
      const [member, kpi] = await Promise.all([supabase.rpc('current_membership_id'), supabase.rpc('list_kpi_workspace')]);
      const payload = kpi.data as { assignments?: { id: string; membership_id: string; status: string }[] } | null;
      const assignment = payload?.assignments?.find((item) => item.membership_id === member.data && item.status !== 'cancelled');
      if (!assignment) return;
      const detail = await supabase.rpc('kpi_assignment_detail', { target_assignment_id: assignment.id });
      if (detail.error) return;
      const value = detail.data as { weeks?: unknown[]; results?: { id: string }[]; updates?: { actual_value: number | null }[] };
      setKpiPulse({ filled: value.updates?.filter((item) => item.actual_value != null).length ?? 0, total: (value.weeks?.length ?? 0) * (value.results?.length ?? 0), reviewStatus: assignment.status });
    })();
  }, []);

  useEffect(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(layoutKey) || 'null') as { order?: string[]; hidden?: string[] } | null;
      const saved = stored?.order?.filter(isWidget) ?? [];
      if (saved.length) setOrder([...saved, ...defaultOrder.filter((key) => !saved.includes(key))]);
      if (stored?.hidden) setHidden(stored.hidden.filter(isWidget));
    } catch { /* preferensi rusak diabaikan */ }
  }, []);

  function storeLayout(nextOrder: WidgetKey[], nextHidden: WidgetKey[]) {
    setOrder(nextOrder); setHidden(nextHidden);
    window.localStorage.setItem(layoutKey, JSON.stringify({ order: nextOrder, hidden: nextHidden }));
  }
  function moveWidget(key: WidgetKey, direction: -1 | 1) {
    const index = order.indexOf(key), target = index + direction;
    if (index < 0 || target < 0 || target >= order.length) return;
    const next = [...order]; [next[index], next[target]] = [next[target], next[index]];
    storeLayout(next, hidden);
  }
  async function signOut() { await createClient().auth.signOut(); window.location.replace('/ruang-kawan/'); }
  async function saveMood(score: number) {
    setMoodBusy(true);
    const { error } = await createClient().rpc('save_mood_checkin', { score_value: score, note_value: null });
    setMoodBusy(false);
    if (!error && state.status === 'ready') setState({ ...state, workspace: state.workspace ? { ...state.workspace, mood: { score } } : state.workspace });
  }

  const todayLabel = useMemo(() => new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date()), []);
  const greeting = useMemo(() => {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).format(new Date()));
    return hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';
  }, []);

  if (state.status === 'loading') return <main className="kx-page" aria-busy="true"><div className="kx-skel"><i data-tall="true" /></div><div className="kx-skel" data-cols="4"><i /><i /><i /><i /></div><div className="kx-skel"><i data-tall="true" /></div><p className="kx-sr" role="status">Menyiapkan ruang kerjamu…</p></main>;
  if (state.status === 'denied') return <main className="kx-page"><section className="kx-empty"><h1>Akses belum tersedia</h1><p>Email ini belum memiliki keanggotaan aktif di Ruang Kawan.</p><button className="kx-btn" onClick={signOut}>Keluar</button></section></main>;

  const { access, workspace } = state;
  const can = (permission: string) => access.permissions.includes(permission);
  const name = access.full_name?.trim() || state.email.split('@')[0];
  const work = workspace?.work ?? { overdue: 0, due_today: 0, reviews: 0, open_actions: 0 };
  const notifications = workspace?.notifications ?? [];
  const unread = notifications.filter((item) => !item.read_at).length;
  const headline = work.overdue ? `${work.overdue} pekerjaan terlambat dan ${work.due_today} jatuh tempo hari ini.` : work.due_today ? `${work.due_today} pekerjaan jatuh tempo hari ini.` : 'Tidak ada pekerjaan yang jatuh tempo hari ini.';
  const focus = [
    { key: 'today', label: 'Jatuh tempo hari ini', value: work.due_today, tone: '' },
    { key: 'overdue', label: 'Terlambat', value: work.overdue, tone: work.overdue ? 'bad' : '' },
    { key: 'review', label: 'Menunggu review', value: work.reviews, tone: '' },
    { key: 'open', label: 'Action item terbuka', value: work.open_actions, tone: '' },
  ];
  const priority = access.roles.includes('finance_manager') ? ['Finance', 'My Activity', 'Reports', 'Documents'] : access.roles.includes('project_lead') ? ['Project', 'My Activity', 'KPI', 'Documents'] : ['My Activity', 'Marketing', 'Project', 'KPI'];
  const rank = (title: string) => { const index = priority.indexOf(title); return index < 0 ? 99 : index; };
  const modules = [
    { show: can('activity.view_self'), href: '/ruang-kawan/activity/', icon: FiActivity, title: 'My Activity', text: 'Assignment, catatan, dan kalender' },
    { show: ['marketing.view', 'content_plan.view', 'pipeline.view'].some(can), href: '/ruang-kawan/marketing/', icon: FiTrendingUp, title: 'Marketing', text: 'Content plan dan pipeline' },
    { show: can('projects.view'), href: '/ruang-kawan/projects/', icon: FiBriefcase, title: 'Project', text: 'Milestone, task, dan progres' },
    { show: can('kpi.view_self'), href: '/ruang-kawan/kpi/', icon: FiBarChart2, title: 'KPI', text: 'Target dan pembaruan mingguan' },
    { show: true, href: '/ruang-kawan/chat/', icon: FiMessageSquare, title: 'Kawan Chat', text: 'Percakapan tim dan project' },
    { show: true, href: '/ruang-kawan/digital-office/', icon: FiPenTool, title: 'Digital Office', text: 'Tanda tangan dan alat dokumen' },
    { show: true, href: '/ruang-kawan/inventory/', icon: FiPackage, title: 'Inventory', text: 'Barang event dan peminjaman' },
    { show: can('documents.view'), href: '/ruang-kawan/documents/', icon: FiBookOpen, title: 'Documents', text: 'Dokumen kerja bersama' },
    { show: can('reports.view_self'), href: '/ruang-kawan/reports/', icon: FiFileText, title: 'Reports', text: 'Progress, problem, dan plan' },
    { show: can('finance.view'), href: '/ruang-kawan/finance/', icon: FiDollarSign, title: 'Finance', text: 'Transaksi, piutang, dan budget' },
  ].filter((item) => item.show).sort((a, b) => rank(a.title) - rank(b.title)).slice(0, 9);
  const shown = order.filter((key) => !hidden.includes(key));
  const kpiPercent = kpiPulse?.total ? Math.min(100, (kpiPulse.filled / kpiPulse.total) * 100) : 0;

  const widgets: Record<WidgetKey, JSX.Element> = {
    notifications: <section key="notifications" className="kx-box" data-widget="notifications">
      <header className="kx-box-head"><h2>Kabar terbaru</h2>{unread ? <span className="kx-count">{unread} baru</span> : null}</header>
      {notifications.length ? <ul className="kx-rows">{notifications.slice(0, 4).map((item) => {
        const body = <><i data-unread={!item.read_at} aria-hidden="true" /><span><strong>{item.title}</strong><small>{item.message || 'Buka untuk melihat detail'}</small></span></>;
        return <li key={item.id}>{item.action_url ? <Link href={item.action_url}>{body}<FiChevronRight aria-hidden="true" /></Link> : <div>{body}</div>}</li>;
      })}</ul> : <p className="kx-note">Belum ada kabar baru.</p>}
      <footer><Link className="kx-link" href="/ruang-kawan/notifications/">Semua notifikasi</Link></footer>
    </section>,
    kpi: <section key="kpi" className="kx-box" data-widget="kpi">
      <header className="kx-box-head"><h2>KPI</h2><span className="kx-sub">{workspace?.kpi?.period ?? 'Belum ada periode'}</span></header>
      <p className="kx-figure">{workspace?.kpi?.score == null ? '–' : workspace.kpi.score.toFixed(1)}{workspace?.kpi?.score == null ? null : <small>%</small>}</p>
      {kpiPulse ? <><div className="kx-meter" role="progressbar" aria-valuemin={0} aria-valuemax={kpiPulse.total} aria-valuenow={kpiPulse.filled} aria-label="Update mingguan terisi"><span style={{ width: `${kpiPercent}%` }} /></div><p className="kx-note">{kpiPulse.filled} dari {kpiPulse.total} update mingguan terisi</p></> : <p className="kx-note">{workspace?.kpi?.status ? `Status: ${workspace.kpi.status.replaceAll('_', ' ')}` : 'Angka muncul setelah ada assignment KPI.'}</p>}
      {can('kpi.view_self') ? <footer><Link className="kx-link" href="/ruang-kawan/kpi/">Buka KPI</Link></footer> : null}
    </section>,
    mood: <section key="mood" className="kx-box" data-widget="mood">
      <header className="kx-box-head"><h2>Check-in harian</h2><span className="kx-sub">{workspace?.mood ? 'Tersimpan' : 'Opsional'}</span></header>
      <p className="kx-note">Bagaimana energimu hari ini?</p>
      <div className="kx-scale" role="radiogroup" aria-label="Energi hari ini">{moodOptions.map((option, index) => <button key={option.score} type="button" role="radio" aria-checked={workspace?.mood?.score === option.score} disabled={moodBusy} onClick={() => void saveMood(option.score)}><i aria-hidden="true" style={{ height: `${8 + index * 5}px` }} /><span>{option.label}</span></button>)}</div>
      <p className="kx-fine">Hanya kamu yang melihat isian ini. Tidak memengaruhi KPI.</p>
    </section>,
  };

  return <main className="kx-page">
    <header className="kx-head">
      <div><p className="kx-date">{todayLabel}</p><h1>{greeting}, {name.split(' ')[0]}</h1><p className="kx-lede">{headline}</p></div>
      <div className="kx-head-actions"><button type="button" className="kx-btn" data-quiet="true" aria-pressed={customizing} onClick={() => setCustomizing((value) => !value)}>Atur tampilan</button><Link className="kx-btn" data-primary="true" href="/ruang-kawan/activity/">Buka My Activity</Link></div>
    </header>

    <section className="kx-today" aria-label="Ringkasan pekerjaan">
      {focus.map((item) => <Link key={item.key} href={`/ruang-kawan/activity/?focus=${item.key}`} data-tone={item.tone}><strong>{item.value}</strong><span>{item.label}</span></Link>)}
    </section>

    {customizing ? <section className="kx-box kx-arrange" aria-label="Atur tampilan dashboard">
      <header className="kx-box-head"><h2>Atur tampilan</h2><span className="kx-sub">Disimpan di browser ini</span></header>
      <ul>{order.map((key, index) => <li key={key} data-off={hidden.includes(key)}><span>{widgetNames[key]}</span><div>
        <button type="button" disabled={index === 0} onClick={() => moveWidget(key, -1)} aria-label={`Naikkan ${widgetNames[key]}`}><FiArrowUp /></button>
        <button type="button" disabled={index === order.length - 1} onClick={() => moveWidget(key, 1)} aria-label={`Turunkan ${widgetNames[key]}`}><FiArrowDown /></button>
        <button type="button" onClick={() => storeLayout(order, hidden.includes(key) ? hidden.filter((item) => item !== key) : [...hidden, key])}>{hidden.includes(key) ? <><FiEye /> Tampilkan</> : <><FiEyeOff /> Sembunyikan</>}</button>
      </div></li>)}</ul>
    </section> : null}

    {shown.length ? <div className="kx-grid" data-count={shown.length}>{shown.map((key) => widgets[key])}</div> : null}

    <section className="kx-box" aria-labelledby="kx-spaces">
      <header className="kx-box-head"><h2 id="kx-spaces">Ruang kerja</h2></header>
      <div className="kx-spaces">{modules.map(({ href, icon: Icon, title, text }) => <Link key={href} href={href}><Icon aria-hidden="true" /><span><strong>{title}</strong><small>{text}</small></span><FiChevronRight aria-hidden="true" /></Link>)}</div>
    </section>

    <footer className="kx-foot">
      <span>{name} · {access.position_name || 'Posisi belum ditetapkan'}{access.department_name ? `, ${access.department_name}` : ''}</span>
      <span><Link className="kx-link" href="/ruang-kawan/profile/">Profil</Link>{can('access.manage') ? <Link className="kx-link" href="/ruang-kawan/admin/">Pengaturan admin</Link> : null}</span>
    </footer>
  </main>;
}
