'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { FiCheckCircle, FiDownload, FiExternalLink, FiLink, FiX, FiZap } from 'react-icons/fi';
import { createClient } from '@/lib/supabase/client';

/**
 * Kawan AI adalah aplikasi terpisah (Kawan Inovasi). Komponen ini hanya membukanya lewat tautan
 * kawaninovasi://, menawarkan unduhan bila belum terpasang, dan menyambungkan data Ruang Kawan.
 */
type Stage = 'opening' | 'opened' | 'missing';
type Platform = 'mac' | 'windows' | 'android' | 'ios' | 'other';
type Link = { connected: boolean; created_at?: string; last_used_at?: string | null };

const downloads: Partial<Record<Platform, { href: string; label: string; steps: string[] }>> = {
  mac: {
    href: '/downloads/kawan-ai/Kawan-Inovasi-mac.zip', label: 'Unduh untuk Mac',
    steps: ['Buka file Kawan-Inovasi-mac.zip hasil unduhan.', 'Pindahkan "Kawan Inovasi" ke folder Applications.', 'Pertama kali membuka: klik kanan aplikasinya, lalu pilih Open.', 'Kembali ke sini dan tekan "Buka Kawan AI".'],
  },
};
const platformName: Record<Platform, string> = { mac: 'Mac', windows: 'Windows', android: 'Android', ios: 'iPhone/iPad', other: 'perangkat ini' };

function detectPlatform(): Platform {
  const agent = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(agent)) return 'android';
  if (/Macintosh|Mac OS X/.test(agent)) return 'mac';
  if (/Windows/.test(agent)) return 'windows';
  return 'other';
}

/** Mencoba membuka aplikasi. Browser tidak memberi tahu hasilnya, jadi berpindahnya fokus dipakai sebagai tanda berhasil. */
function launch(key?: string): Promise<'opened' | 'missing'> {
  const desktop = window.ruangKawanDesktop;
  if (desktop?.openKawanAi) return desktop.openKawanAi(key);
  const target = key ? `kawaninovasi://hubungkan?kunci=${key}` : 'kawaninovasi://buka';
  return new Promise((resolve) => {
    let left = false;
    const away = () => { left = true; };
    const hidden = () => { if (document.visibilityState === 'hidden') left = true; };
    window.addEventListener('blur', away); document.addEventListener('visibilitychange', hidden);
    // Safari menampilkan halaman galat bila tautan aplikasi dibuka langsung dan aplikasinya belum ada; lewat iframe tidak.
    const safari = /Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Edg|Android/.test(navigator.userAgent);
    let frame: HTMLIFrameElement | null = null;
    if (safari) { frame = document.createElement('iframe'); frame.style.display = 'none'; frame.src = target; document.body.appendChild(frame); }
    else window.location.href = target;
    window.setTimeout(() => {
      window.removeEventListener('blur', away); document.removeEventListener('visibilitychange', hidden);
      frame?.remove();
      resolve(left ? 'opened' : 'missing');
    }, 2200);
  });
}

export default function KawanAiLauncher() {
  const pathname = usePathname();
  const [stage, setStage] = useState<Stage | null>(null);
  const [platform, setPlatform] = useState<Platform>('other');
  const [link, setLink] = useState<Link | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const closeRef = useRef<HTMLButtonElement>(null);

  const loadLink = useCallback(async () => {
    const result = await createClient().rpc('kawan_ai_key_status');
    setLink(result.error ? null : (result.data as Link));
  }, []);
  const open = useCallback(async (key?: string) => {
    setStage('opening');
    const result = await launch(key);
    setStage(result);
    return result;
  }, []);

  useEffect(() => {
    setPlatform(detectPlatform());
    const onOpen = (event: Event) => {
      const prompt = (event as CustomEvent<{ prompt?: string }>).detail?.prompt;
      setNote('');
      if (prompt) void navigator.clipboard?.writeText(prompt).then(() => setNote('Pertanyaanmu sudah disalin. Tempel di Kawan AI.')).catch(() => undefined);
      void loadLink(); void open();
    };
    window.addEventListener('kawan-ai-open', onOpen);
    return () => window.removeEventListener('kawan-ai-open', onOpen);
  }, [loadLink, open]);
  useEffect(() => { if (stage) closeRef.current?.focus(); }, [stage === null]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!stage) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setStage(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage]);

  async function connect() {
    setBusy(true); setNote('');
    const created = await createClient().rpc('kawan_ai_create_key');
    if (created.error || typeof created.data !== 'string') { setBusy(false); setNote('Sambungan belum bisa dibuat. Coba lagi sebentar lagi.'); return; }
    const result = await open(created.data);
    setBusy(false); await loadLink();
    setNote(result === 'opened' ? 'Lanjutkan di aplikasi Kawan AI: tekan "Sambungkan" pada jendela yang muncul.' : 'Kawan AI belum terbuka. Pasang dulu aplikasinya, lalu tekan Sambungkan lagi.');
  }
  async function disconnect() {
    setBusy(true);
    const result = await createClient().rpc('kawan_ai_revoke_key');
    setBusy(false); setNote(result.error ? 'Sambungan belum bisa diputus.' : 'Sambungan diputus. Kawan AI tidak lagi bisa membuka data Ruang Kawan.');
    await loadLink();
  }

  if (!stage || pathname === '/ruang-kawan' || pathname === '/ruang-kawan/') return null;
  const download = downloads[platform];
  return <div className="kx-veil" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setStage(null); }}>
    <div className="kx-dlg" role="dialog" aria-modal="true" aria-labelledby="kx-ai-title">
      <header>
        <span aria-hidden="true"><FiZap /></span>
        <div><h2 id="kx-ai-title">Kawan AI</h2><p>Asisten pribadimu, berjalan sebagai aplikasi di perangkat ini.</p></div>
        <button ref={closeRef} type="button" className="kx-dlg-x" aria-label="Tutup" onClick={() => setStage(null)}><FiX aria-hidden="true" /></button>
      </header>
      <div className="kx-dlg-body">
        {stage === 'opening' ? <p className="kx-state"><i className="kx-spin" aria-hidden="true" />Membuka aplikasi Kawan AI…</p> : null}
        {stage === 'opened' ? <p className="kx-state" data-tone="ok"><FiCheckCircle aria-hidden="true" />Kawan AI sudah terbuka.</p> : null}
        {stage === 'missing' ? <section>
          <h3>Kawan AI belum terbuka</h3>
          {download ? <>
            <p>Kalau belum terpasang di {platformName[platform]} ini, unduh lalu pasang dulu.</p>
            <ol>{download.steps.map((step) => <li key={step}>{step}</li>)}</ol>
            <div className="kx-dlg-row">
              <a className="kx-btn" data-primary="true" href={download.href} download><FiDownload aria-hidden="true" />{download.label}</a>
              <button type="button" className="kx-btn" onClick={() => void open()}><FiExternalLink aria-hidden="true" />Buka Kawan AI</button>
            </div>
          </> : <>
            <p>Installer Kawan AI untuk {platformName[platform]} belum tersedia di Ruang Kawan. Minta ke admin, atau pakai Kawan AI di Mac.</p>
            <div className="kx-dlg-row"><button type="button" className="kx-btn" onClick={() => void open()}><FiExternalLink aria-hidden="true" />Coba buka lagi</button></div>
          </>}
        </section> : null}
        <section>
          <h3>Sambungkan ke data Ruang Kawan</h3>
          {link?.connected
            ? <p>Tersambung sejak {new Date(link.created_at ?? Date.now()).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}{link.last_used_at ? `, terakhir dipakai ${new Date(link.last_used_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}` : ', belum pernah dipakai'}. Kawan AI bisa membaca dan menambah to-do, agenda, dan catatanmu.</p>
            : <p>Supaya Kawan AI bisa membaca dan menambah to-do, agenda, dan catatanmu di Ruang Kawan. Hak aksesnya sama dengan akunmu.</p>}
          <div className="kx-dlg-row">
            <button type="button" className="kx-btn" data-primary={!link?.connected} disabled={busy} onClick={() => void connect()}><FiLink aria-hidden="true" />{busy ? 'Menyiapkan…' : link?.connected ? 'Sambungkan ulang' : 'Sambungkan'}</button>
            {link?.connected ? <button type="button" className="kx-btn" data-danger="true" disabled={busy} onClick={() => void disconnect()}>Putuskan</button> : null}
          </div>
        </section>
        {note ? <p className="kx-alert" data-kind="info" role="status">{note}</p> : null}
      </div>
    </div>
  </div>;
}
