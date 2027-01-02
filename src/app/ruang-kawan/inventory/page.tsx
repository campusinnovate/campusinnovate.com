'use client';

import { useCallback, useEffect, useState } from 'react';
import { FiAlertTriangle, FiArrowUpRight, FiBox, FiCheckCircle, FiClock, FiLayers, FiRefreshCw } from 'react-icons/fi';
import { createClient } from '@/lib/supabase/client';

/** Ringkasan Inventory Campus Innovate. Datanya dibaca langsung dari server Inventory memakai sesi Ruang Kawan pengguna. */
const INVENTORY = 'https://inventory-campus-innovate.vercel.app';
type Summary = {
  pengguna: { nama: string; peran: string; admin: boolean };
  ringkasan: { total: number; dipinjam: number; terlambat: number; rusak: number; hilang: number; stokMenipis: number };
  perhatian: {
    jumlah: number; jumlahTelat: number;
    telat: { id: string; barang: string; kode: string | null; peminjam: string | null; event: string | null; rencanaKembali: string }[];
    stokMenipis: { jalur: string; tersedia: number; minimum: number }[];
  };
};
type State = { status: 'loading' } | { status: 'ready'; data: Summary } | { status: 'blocked'; title: string; message: string };

const day = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
function openInventory(path = '/') {
  const desktop = window.ruangKawanDesktop;
  if (desktop?.openInventory) void desktop.openInventory(path);
  else window.open(INVENTORY + path, '_blank', 'noopener');
}

export default function InventoryPage() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const session = (await createClient().auth.getSession()).data.session;
    if (!session) { window.location.replace('/ruang-kawan/'); return; }
    try {
      const response = await fetch(`${INVENTORY}/api/ruang-kawan`, { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
      const body = await response.json().catch(() => null);
      if (response.ok && body?.ringkasan) { setState({ status: 'ready', data: body as Summary }); return; }
      const title = body?.kode === 'sesi' ? 'Masuk dengan Google dulu' : body?.kode === 'ip' ? 'Hanya dari jaringan kantor' : body?.kode === 'user' ? 'Akunmu belum terdaftar di Inventory' : 'Inventory belum bisa dibuka';
      setState({ status: 'blocked', title, message: body?.galat ?? 'Server Inventory belum menjawab. Coba muat ulang sebentar lagi.' });
    } catch {
      setState({ status: 'blocked', title: 'Inventory belum bisa dihubungi', message: 'Periksa koneksi internet, lalu muat ulang.' });
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const data = state.status === 'ready' ? state.data : null;
  return <main className="kx-page">
    <header className="kx-head">
      <div>
        <p className="kx-date">Inventory Campus Innovate</p>
        <h1>Inventory</h1>
        <p className="kx-lede">{data ? `Tersambung sebagai ${data.pengguna.nama} (${data.pengguna.peran}).` : 'Barang event: ada di mana, kondisinya, dan siapa yang memakai.'}</p>
      </div>
      <div className="kx-head-actions">
        <button type="button" className="kx-btn" data-quiet="true" onClick={() => void load()}><FiRefreshCw aria-hidden="true" />Muat ulang</button>
        <button type="button" className="kx-btn" data-primary="true" onClick={() => openInventory()}><FiArrowUpRight aria-hidden="true" />Buka Inventory</button>
      </div>
    </header>

    {state.status === 'loading' ? <><div className="kx-skel" data-cols="4" aria-busy="true"><i /><i /><i /><i /></div><div className="kx-skel" style={{ marginTop: 16 }}><i data-tall="true" /></div><p className="kx-sr" role="status">Mengambil data Inventory…</p></> : null}

    {state.status === 'blocked' ? <section className="kx-box">
      <header className="kx-box-head"><h2>{state.title}</h2></header>
      <p className="kx-note">{state.message}</p>
      <footer className="kx-dlg-row"><button type="button" className="kx-btn" onClick={() => void load()}><FiRefreshCw aria-hidden="true" />Coba lagi</button><button type="button" className="kx-btn" onClick={() => openInventory()}><FiArrowUpRight aria-hidden="true" />Buka Inventory</button></footer>
    </section> : null}

    {data ? <>
      <div className="kx-today">
        <a href={`${INVENTORY}/barang`} target="_blank" rel="noopener"><strong>{data.ringkasan.total}</strong><span>Total barang</span></a>
        <a href={`${INVENTORY}/pinjaman`} target="_blank" rel="noopener" data-tone={data.ringkasan.terlambat ? 'bad' : undefined}><strong>{data.ringkasan.terlambat}</strong><span>Terlambat kembali</span></a>
        <a href={`${INVENTORY}/pinjaman`} target="_blank" rel="noopener"><strong>{data.ringkasan.dipinjam}</strong><span>Sedang dipinjam</span></a>
        <a href={`${INVENTORY}/barang`} target="_blank" rel="noopener"><strong>{data.ringkasan.stokMenipis}</strong><span>Folder stok menipis</span></a>
      </div>
      <div className="kx-grid" data-count="2">
        <section className="kx-box">
          <header className="kx-box-head"><h2>{data.pengguna.admin ? 'Terlambat kembali' : 'Pinjamanmu yang terlambat'}</h2>{data.perhatian.jumlahTelat ? <span className="kx-count">{data.perhatian.jumlahTelat}</span> : null}</header>
          {data.perhatian.telat.length ? <ul className="kx-rows">{data.perhatian.telat.map((item) => <li key={item.id}><div>
            <i data-unread="true" /><span><strong>{item.barang}{item.kode ? ` · ${item.kode}` : ''}</strong><small>{[item.peminjam, item.event, `rencana kembali ${day(item.rencanaKembali)}`].filter(Boolean).join(' · ')}</small></span><FiClock aria-hidden="true" />
          </div></li>)}</ul> : <p className="kx-state" data-tone="ok"><FiCheckCircle aria-hidden="true" />Tidak ada yang terlambat.</p>}
        </section>
        <section className="kx-box">
          <header className="kx-box-head"><h2>Kondisi barang</h2></header>
          <ul className="kx-rows">
            <li><div><FiAlertTriangle aria-hidden="true" /><span><strong>{data.ringkasan.rusak} rusak</strong><small>Termasuk rusak ringan</small></span></div></li>
            <li><div><FiBox aria-hidden="true" /><span><strong>{data.ringkasan.hilang} hilang</strong><small>Tercatat hilang</small></span></div></li>
            {data.perhatian.stokMenipis.map((item) => <li key={item.jalur}><div><FiLayers aria-hidden="true" /><span><strong>{item.jalur}</strong><small>Tersedia {item.tersedia}, minimum {item.minimum}</small></span></div></li>)}
          </ul>
        </section>
      </div>
      <p className="kx-fine">Hanya ringkasan. Mencatat pinjam, kembali, dan mengubah barang tetap dilakukan di Inventory.</p>
    </> : null}
  </main>;
}
