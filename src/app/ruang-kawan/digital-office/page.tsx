'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import OfficeSigning from '@/components/ruang-kawan/OfficeSigning';
import OfficeTools from '@/components/ruang-kawan/OfficeTools';
import '../office.css';

type Tab = 'alat' | 'tanda-tangan';

export default function DigitalOfficePage() {
  const [tab, setTab] = useState<Tab>('alat');
  useEffect(() => {
    const read = () => {
      const params = new URLSearchParams(window.location.search);
      setTab(params.get('document') || params.get('tab') === 'tanda-tangan' ? 'tanda-tangan' : 'alat');
    };
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  function choose(next: Tab) {
    const url = new URL(window.location.href);
    url.searchParams.delete('document'); url.searchParams.delete('alat');
    if (next === 'alat') url.searchParams.delete('tab'); else url.searchParams.set('tab', next);
    window.history.pushState(null, '', url);
    setTab(next);
  }
  return <main className="kx-page" data-width="wide">
    <header className="kx-head">
      <div><h1>Digital Office</h1><p className="kx-lede">Olah dokumen dan kelola tanda tangan tanpa keluar dari Ruang Kawan.</p></div>
      <div className="kx-head-actions"><Link className="kx-btn" href="/ruang-kawan/profile/">Tanda tangan saya</Link></div>
    </header>
    <div className="kx-pagetabs" role="tablist" aria-label="Bagian Digital Office">
      <button type="button" role="tab" aria-selected={tab === 'alat'} onClick={() => choose('alat')}>Alat dokumen</button>
      <button type="button" role="tab" aria-selected={tab === 'tanda-tangan'} onClick={() => choose('tanda-tangan')}>Tanda tangan bersama</button>
    </div>
    {tab === 'alat' ? <OfficeTools /> : <OfficeSigning />}
  </main>;
}
