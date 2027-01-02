'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FiActivity, FiBarChart2, FiBell, FiBookOpen, FiBriefcase, FiChevronDown, FiDollarSign, FiFileText, FiGrid, FiLogOut, FiMessageSquare, FiMoreHorizontal, FiPackage, FiPenTool, FiSettings, FiShield, FiTarget, FiTrendingUp, FiUser, FiZap } from 'react-icons/fi';
import { createClient } from '@/lib/supabase/client';

type Access = { membership_status: string; permissions: string[]; full_name?: string | null; position_name?: string | null };
type Theme = 'light' | 'dark' | 'system';
type Item = { label: string; short?: string; hint?: string; href: string; icon: typeof FiGrid; any: string[]; founders?: string[]; group: 'primary' | 'more' };

const items: Item[] = [
  { label: 'Dashboard', href: '/ruang-kawan/dashboard/', icon: FiGrid, any: [], group: 'primary' },
  { label: 'My Activity', short: 'Activity', href: '/ruang-kawan/activity/', icon: FiActivity, any: ['activity.view_self'], group: 'primary' },
  { label: 'Marketing', href: '/ruang-kawan/marketing/', icon: FiTrendingUp, any: ['marketing.view', 'content_plan.view', 'pipeline.view', 'ticketing.view'], group: 'primary' },
  { label: 'Project', href: '/ruang-kawan/projects/', icon: FiBriefcase, any: ['projects.view'], group: 'primary' },
  { label: 'KPI', href: '/ruang-kawan/kpi/', icon: FiBarChart2, any: ['kpi.view_self'], group: 'primary' },
  { label: 'Digital Office', short: 'Office', href: '/ruang-kawan/digital-office/', icon: FiPenTool, any: [], group: 'primary' },
  { label: 'Business Strategy', hint: 'Arah dan rencana bisnis', href: '/ruang-kawan/business-strategy/', icon: FiTarget, any: [], founders: ['CEO', 'CTO', 'COO'], group: 'more' },
  { label: 'Inventory', hint: 'Barang event dan peminjaman', href: '/ruang-kawan/inventory/', icon: FiPackage, any: [], group: 'more' },
  { label: 'Documents', hint: 'Pusat dokumen kerja', href: '/ruang-kawan/documents/', icon: FiBookOpen, any: ['documents.view'], group: 'more' },
  { label: 'Reports', hint: 'Laporan dan analisis', href: '/ruang-kawan/reports/', icon: FiFileText, any: ['reports.view_self'], group: 'more' },
  { label: 'Finance', hint: 'Transaksi, piutang, dan budget', href: '/ruang-kawan/finance/', icon: FiDollarSign, any: ['finance.view'], group: 'more' },
  { label: 'Ruang Kawan Finance', hint: 'Pembukuan berbasis jurnal', href: '/ruang-kawan/keuangan/', icon: FiDollarSign, any: [], group: 'more' },
];
const marketingRoutes = ['/ruang-kawan/marketing', '/ruang-kawan/content-plan', '/ruang-kawan/pipeline', '/ruang-kawan/prospects', '/ruang-kawan/prospect-inbox', '/ruang-kawan/tickets', '/ruang-kawan/ticketing'];
const validTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark' || value === 'system';
const badge = (count: number) => (count > 9 ? '9+' : String(count));

export default function WorkspaceMiniNav() {
  const pathname = usePathname();
  const [access, setAccess] = useState<Access | null>(null);
  const [email, setEmail] = useState('');
  const [financeRole, setFinanceRole] = useState<string | null>(null);
  const [financeSteps, setFinanceSteps] = useState(0);
  const [open, setOpen] = useState<'more' | 'profile' | null>(null);
  const [chatUnread, setChatUnread] = useState(0);
  const [notificationUnread, setNotificationUnread] = useState(0);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const stored = window.localStorage.getItem('rk_theme_preference');
    let preference: Theme = validTheme(stored) ? stored : 'system';
    const apply = () => { document.documentElement.dataset.rkTheme = preference === 'dark' || (preference === 'system' && media.matches) ? 'dark' : 'light'; };
    apply();
    const onSystem = () => { if (preference === 'system') apply(); };
    const onSettings = (event: Event) => {
      const value = (event as CustomEvent<{ theme?: Theme }>).detail?.theme;
      if (validTheme(value)) { preference = value; window.localStorage.setItem('rk_theme_preference', value); apply(); }
    };
    media.addEventListener('change', onSystem);
    window.addEventListener('kawan-settings-updated', onSettings);
    void (async () => {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const remote = (session.user.user_metadata?.rk_workspace_settings as { theme?: Theme } | undefined)?.theme;
      if (validTheme(remote)) { preference = remote; window.localStorage.setItem('rk_theme_preference', remote); }
      apply();
      const [{ data }, chat, identity] = await Promise.all([supabase.rpc('get_my_access'), supabase.rpc('chat_workspace'), supabase.schema('finance_pilot_dev').rpc('fin_whoami')]);
      const value = (Array.isArray(data) ? data[0] : data) as Access | null;
      const finance = (Array.isArray(identity.data) ? identity.data[0] : identity.data) as { role?: string | null } | null;
      if (!active || value?.membership_status !== 'active') return;
      setAccess(value);
      setEmail(session.user.email ?? '');
      if (!identity.error) setFinanceRole(finance?.role ?? null);
      if (!chat.error) setChatUnread(Number((chat.data as { unread_total?: number } | null)?.unread_total ?? 0));
    })();
    return () => { active = false; media.removeEventListener('change', onSystem); window.removeEventListener('kawan-settings-updated', onSettings); };
  }, []);

  useEffect(() => {
    const chat = (event: Event) => setChatUnread(Number((event as CustomEvent<{ count?: number }>).detail?.count ?? 0));
    const notification = (event: Event) => setNotificationUnread(Number((event as CustomEvent<{ count?: number }>).detail?.count ?? 0));
    window.addEventListener('kawan-chat-unread', chat);
    window.addEventListener('kawan-notification-unread', notification);
    return () => { window.removeEventListener('kawan-chat-unread', chat); window.removeEventListener('kawan-notification-unread', notification); };
  }, []);

  useEffect(() => {
    if (!financeRole) return;
    let active = true;
    const supabase = createClient().schema('finance_pilot_dev');
    const refresh = async () => {
      const result = await supabase.rpc('fin_my_next_steps');
      if (active && !result.error) setFinanceSteps(Array.isArray(result.data) ? result.data.length : Number((result.data as { count?: number } | null)?.count ?? 0));
    };
    void refresh();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, [financeRole]);

  useEffect(() => {
    if (!access) return;
    const supabase = createClient();
    const refresh = async () => {
      const result = await supabase.rpc('chat_workspace');
      if (!result.error) setChatUnread(Number((result.data as { unread_total?: number } | null)?.unread_total ?? 0));
    };
    const channel = supabase.channel('rk-nav-chat-unread').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, () => void refresh()).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [access]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(null); };
    const onClick = (event: MouseEvent) => { const target = event.target as Element; if (navRef.current && !navRef.current.contains(target) && !target.closest?.('.kx-sheet,.kx-tabbar')) setOpen(null); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick); };
  }, []);
  useEffect(() => { setOpen(null); }, [pathname]);

  const visible = useMemo(() => items.filter((item) => {
    if (item.label === 'Ruang Kawan Finance') return financeRole !== null;
    const permitted = item.any.length === 0 || item.any.some((permission) => access?.permissions?.includes(permission));
    return permitted && (!item.founders || item.founders.includes(access?.position_name ?? ''));
  }), [access, financeRole]);

  if (!access || pathname === '/ruang-kawan' || pathname.startsWith('/ruang-kawan/callback')) return null;

  const activeFor = (href: string) => href === '/ruang-kawan/marketing/' ? marketingRoutes.some((route) => pathname.startsWith(route)) : pathname.startsWith(href.slice(0, -1));
  const primary = visible.filter((item) => item.group === 'primary');
  const more = visible.filter((item) => item.group === 'more');
  const moreActive = more.some((item) => activeFor(item.href)) || pathname.startsWith('/ruang-kawan/admin') || pathname.startsWith('/ruang-kawan/settings');
  const mobile = primary.filter((item) => ['Dashboard', 'My Activity', 'Marketing', 'Digital Office'].includes(item.label));
  const canNotify = access.permissions.includes('notifications.view_self');
  const firstName = access.full_name?.split(' ')[0] || 'Profil';
  const initials = (access.full_name || email).split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  async function signOut() { await createClient().auth.signOut(); window.location.replace('/ruang-kawan/'); }
  const openAi = () => window.dispatchEvent(new CustomEvent('kawan-ai-open'));

  return <>
    <nav ref={navRef} className="kx-nav" aria-label="Navigasi utama Ruang Kawan">
      <div className="kx-nav-in">
        <Link className="kx-nav-brand" href="/ruang-kawan/dashboard/" aria-label="Ruang Kawan, ke Dashboard">{/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/brand/ruang-kawan.svg" alt="" width={26} height={26} />Ruang Kawan</Link>
        <div className="kx-nav-links">
          {primary.map((item) => <Link key={item.href} href={item.href} data-active={activeFor(item.href)}>{item.label}</Link>)}
          <div className="kx-nav-pop">
            <button type="button" data-active={moreActive} aria-expanded={open === 'more'} onClick={() => setOpen(open === 'more' ? null : 'more')}>Lainnya <FiChevronDown aria-hidden="true" />{financeSteps ? <b aria-label={`${financeSteps} langkah finance`}>{badge(financeSteps)}</b> : null}</button>
            {open === 'more' ? <div className="kx-nav-menu" data-wide="true">
              {more.map((item) => { const Icon = item.icon; return <Link key={item.href} href={item.href} data-active={activeFor(item.href)}><Icon aria-hidden="true" /><span><strong>{item.label}</strong><small>{item.hint}</small></span>{item.label === 'Ruang Kawan Finance' && financeSteps ? <b>{badge(financeSteps)}</b> : null}</Link>; })}
              {more.length ? <hr /> : null}
              <Link href="/ruang-kawan/settings/" data-active={pathname.startsWith('/ruang-kawan/settings')}><FiSettings aria-hidden="true" /><span><strong>Pengaturan</strong><small>Tampilan dan notifikasi</small></span></Link>
              {access.permissions.includes('access.manage') ? <Link href="/ruang-kawan/admin/" data-active={pathname.startsWith('/ruang-kawan/admin')}><FiShield aria-hidden="true" /><span><strong>Admin</strong><small>Anggota dan hak akses</small></span></Link> : null}
            </div> : null}
          </div>
        </div>
        <div className="kx-nav-side">
          <button type="button" className="kx-nav-ai" onClick={openAi}><FiZap aria-hidden="true" />Kawan AI</button>
          <Link className="kx-nav-icon" href="/ruang-kawan/chat/" data-active={pathname.startsWith('/ruang-kawan/chat')} aria-label={`Kawan Chat${chatUnread ? `, ${chatUnread} belum dibaca` : ''}`} title="Kawan Chat"><FiMessageSquare aria-hidden="true" />{chatUnread ? <b>{badge(chatUnread)}</b> : null}</Link>
          {canNotify ? <Link className="kx-nav-icon" href="/ruang-kawan/notifications/" data-active={pathname.startsWith('/ruang-kawan/notifications')} aria-label={`Notifikasi${notificationUnread ? `, ${notificationUnread} belum dibaca` : ''}`} title="Notifikasi"><FiBell aria-hidden="true" />{notificationUnread ? <b>{badge(notificationUnread)}</b> : null}</Link> : null}
          <div className="kx-nav-pop">
            <button type="button" className="kx-nav-me" aria-expanded={open === 'profile'} onClick={() => setOpen(open === 'profile' ? null : 'profile')}><span aria-hidden="true">{initials || <FiUser />}</span><em>{firstName}</em><FiChevronDown aria-hidden="true" /></button>
            {open === 'profile' ? <div className="kx-nav-menu" data-align="end">
              <header><strong>{access.full_name || email}</strong><small>{access.position_name || email}</small></header>
              <Link href="/ruang-kawan/profile/"><FiUser aria-hidden="true" /><span><strong>Profil & akun</strong></span></Link>
              <Link href="/ruang-kawan/settings/"><FiSettings aria-hidden="true" /><span><strong>Pengaturan</strong></span></Link>
              <hr />
              <button type="button" onClick={() => void signOut()}><FiLogOut aria-hidden="true" /><span><strong>Keluar</strong></span></button>
            </div> : null}
          </div>
        </div>
      </div>
    </nav>
    <nav className="kx-tabbar" aria-label="Navigasi mobile Ruang Kawan">
      {mobile.map((item) => { const Icon = item.icon; return <Link key={item.href} href={item.href} data-active={activeFor(item.href)}><Icon aria-hidden="true" /><span>{item.short ?? item.label}</span></Link>; })}
      <Link href="/ruang-kawan/chat/" data-active={pathname.startsWith('/ruang-kawan/chat')}><FiMessageSquare aria-hidden="true" /><span>Chat</span>{chatUnread ? <b>{badge(chatUnread)}</b> : null}</Link>
      <button type="button" data-active={open === 'more'} aria-expanded={open === 'more'} onClick={() => setOpen(open === 'more' ? null : 'more')}><FiMoreHorizontal aria-hidden="true" /><span>Lainnya</span></button>
    </nav>
    {open === 'more' ? <div className="kx-sheet" role="dialog" aria-label="Menu lainnya">
      {[...primary.filter((item) => !mobile.includes(item)), ...more].map((item) => { const Icon = item.icon; return <Link key={item.href} href={item.href} data-active={activeFor(item.href)} onClick={() => setOpen(null)}><Icon aria-hidden="true" />{item.label}</Link>; })}
      {canNotify ? <Link href="/ruang-kawan/notifications/" onClick={() => setOpen(null)}><FiBell aria-hidden="true" />Notifikasi{notificationUnread ? <b>{badge(notificationUnread)}</b> : null}</Link> : null}
      <a href="#kawan-ai" onClick={(event) => { event.preventDefault(); setOpen(null); openAi(); }}><FiZap aria-hidden="true" />Kawan AI</a>
      <Link href="/ruang-kawan/profile/" onClick={() => setOpen(null)}><FiUser aria-hidden="true" />Profil</Link>
      <Link href="/ruang-kawan/settings/" onClick={() => setOpen(null)}><FiSettings aria-hidden="true" />Pengaturan</Link>
    </div> : null}
  </>;
}
