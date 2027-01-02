'use client';

import { useEffect, useState } from 'react';

// Layar pembuka: tampil sekali tiap aplikasi/tab dibuka, sampai data pertama halaman selesai diambil.
const alreadyBooted = `try{if(sessionStorage.getItem('rk_booted'))document.documentElement.setAttribute('data-kx-booted','')}catch(e){}`;
const busy = '[aria-busy="true"], .kx-skel, .kx-loader, .fin-loading, .rk-ceo-loading, .rk-target-loading';

export default function BootScreen() {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (document.documentElement.hasAttribute('data-kx-booted')) { setDone(true); return; }
    const started = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - started;
      if (elapsed < 700) return;
      if (elapsed < 8000 && document.querySelector(busy)) return;
      window.clearInterval(timer);
      try { sessionStorage.setItem('rk_booted', '1'); } catch { /* penyimpanan tidak tersedia */ }
      setDone(true);
    }, 120);
    return () => window.clearInterval(timer);
  }, []);
  return <>
    <script dangerouslySetInnerHTML={{ __html: alreadyBooted }} />
    <div className="kx-boot" data-done={done} role="status" aria-live="polite" aria-hidden={done}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/assets/brand/ruang-kawan.svg" alt="" />
      <strong>Ruang Kawan</strong>
      <i />
      <small>Menyiapkan ruang kerja…</small>
    </div>
  </>;
}
