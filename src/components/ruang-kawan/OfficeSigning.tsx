'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { FiCheck, FiChevronLeft, FiChevronRight, FiDownload, FiPlus, FiRefreshCw, FiSearch, FiShield, FiX } from 'react-icons/fi';
import OfficePdfCanvas, { CanvasMark } from '@/components/ruang-kawan/OfficePdfCanvas';
import { createClient } from '@/lib/supabase/client';
import { notify } from '@/lib/notify';
import { officeErrorMessage } from '@/lib/office/errors';
import { OfficeDocument, Placement, Signature, sha256, validPlacement } from '@/lib/office/types';

type Filter = 'semua' | 'proses' | 'selesai';
type OfficeEvent = { id: number; action: string; created_at: string };

const eventText: Record<string, string> = { created_direct: 'Dibuat tanpa approval', created: 'Diajukan', approved: 'Persetujuan diberikan', rejected: 'Ditolak', completed: 'PDF difinalisasi', cancelled: 'Dibatalkan' };
const fields = [['x', 'Kiri', 0, 100], ['y', 'Atas', 0, 100], ['width', 'Lebar', 5, 90], ['height', 'Tinggi', 3, 50]] as const;
const dateText = (value: string) => new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeText = (value: string) => new Date(value).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function statusOf(doc: OfficeDocument): { label: string; tone: '' | 'ok' | 'warn' | 'bad' } {
  if (doc.status === 'completed') return { label: 'Selesai', tone: 'ok' };
  if (doc.status === 'cancelled') return { label: 'Dibatalkan', tone: 'bad' };
  if (doc.approval_mode === 'direct') return { label: 'Siap difinalisasi', tone: 'warn' };
  const approved = doc.signers.filter((signer) => signer.approved_at).length;
  return approved === doc.signers.length ? { label: 'Siap difinalisasi', tone: 'warn' } : { label: `${approved}/${doc.signers.length} setuju`, tone: '' };
}

export default function OfficeSigning() {
  const [documents, setDocuments] = useState<OfficeDocument[]>([]);
  const [signatures, setSignatures] = useState<Signature[]>([]);
  const [me, setMe] = useState('');
  const [selected, setSelected] = useState<OfficeDocument | null>(null);
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null);
  const [draft, setDraft] = useState(false);
  const [title, setTitle] = useState('');
  const [pages, setPages] = useState(0);
  const [page, setPage] = useState(1);
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [activeSigner, setActiveSigner] = useState('');
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('semua');
  const [signatureImages, setSignatureImages] = useState<Record<string, string>>({});
  const [approvalMode, setApprovalMode] = useState<'required' | 'direct'>('required');
  const [events, setEvents] = useState<OfficeEvent[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const busyRef = useRef('');
  busyRef.current = busy;

  const load = useCallback(async () => {
    const client = createClient();
    const session = (await client.auth.getSession()).data.session;
    if (!session) { window.location.replace('/ruang-kawan/'); return undefined; }
    const result = await client.rpc('office_workspace');
    setLoading(false);
    if (result.error) { setError('Daftar dokumen belum dapat dimuat. Periksa koneksi, lalu muat ulang.'); return undefined; }
    const docs = (result.data.documents ?? []) as OfficeDocument[];
    setMe(result.data.me); setSignatures(result.data.signatures ?? []); setDocuments(docs);
    setSelected((current) => (current ? docs.find((doc) => doc.id === current.id) ?? current : null));
    return docs;
  }, []);

  const downloadBytes = useCallback(async (path: string) => {
    const result = await createClient().storage.from('office-documents').download(path);
    if (result.error) throw new Error('File dokumen tidak dapat diambil dari penyimpanan.');
    return result.data.arrayBuffer();
  }, []);

  const open = useCallback(async (doc: OfficeDocument) => {
    if (busyRef.current) return;
    setBusy('Membuka dokumen'); setError(''); setBytes(null); setDraft(false); setSelected(doc); setTitle(doc.title); setPages(doc.page_count); setPage(1); setPlacements(doc.signers); setActiveSigner('');
    try { setBytes(await downloadBytes(doc.source_path)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Dokumen tidak dapat dibuka.'); }
    finally { setBusy(''); }
  }, [downloadBytes]);

  useEffect(() => {
    void load().then((docs) => {
      const doc = docs?.find((item) => item.id === new URLSearchParams(window.location.search).get('document'));
      if (doc) void open(doc);
    });
  }, [load, open]);

  useEffect(() => {
    let active = true;
    const sources = selected ? selected.signers.map((signer) => ({ id: signer.membership_id, path: signer.signature_path })) : signatures.map((signature) => ({ id: signature.membership_id, path: signature.path }));
    void (async () => {
      if (!sources.length) { setSignatureImages({}); return; }
      const result = await createClient().storage.from('office-signatures').createSignedUrls(sources.map((source) => source.path), 3600);
      if (active) setSignatureImages(Object.fromEntries((result.data ?? []).map((value, index) => [sources[index].id, value.signedUrl]).filter((entry) => Boolean(entry[1]))));
    })();
    return () => { active = false; };
  }, [selected, signatures]);

  const selectedId = selected?.id;
  const selectedStatus = selected?.status;
  useEffect(() => {
    if (!selectedId) { setEvents([]); return; }
    let active = true;
    void createClient().from('office_events').select('id,action,created_at').eq('document_id', selectedId).order('created_at', { ascending: false }).then((result) => { if (active && !result.error) setEvents(result.data ?? []); });
    return () => { active = false; };
  }, [selectedId, selectedStatus]);

  useEffect(() => {
    const refresh = () => { if (!busyRef.current && document.visibilityState === 'visible') void load(); };
    const timer = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [load]);

  async function upload(file?: File) {
    if (!file) return;
    setBusy('Membaca PDF'); setError('');
    try {
      if (!(file.type === 'application/pdf' || /\.pdf$/i.test(file.name))) throw new Error('Pilih file berformat PDF.');
      if (file.size > 25 * 1024 * 1024) throw new Error('Ukuran PDF maksimal 25 MB. Kecilkan dulu lewat alat Kompres PDF.');
      const data = await file.arrayBuffer();
      let pdf: PDFDocument;
      try { pdf = await PDFDocument.load(data); } catch { throw new Error('PDF tidak dapat dibaca. Pastikan file tidak dilindungi kata sandi.'); }
      if (pdf.getPageCount() > 200 || pdf.getPageCount() < 1) throw new Error('Dokumen harus memiliki 1 sampai 200 halaman.');
      if (pdf.getPages().some((item) => ![0, 90, 180, 270].includes(((item.getRotation().angle % 360) + 360) % 360))) throw new Error('Rotasi halaman PDF ini tidak didukung. Simpan ulang PDF, lalu unggah kembali.');
      setBytes(data); setPages(pdf.getPageCount()); setTitle(file.name.replace(/\.pdf$/i, '')); setPlacements([]); setPage(1); setSelected(null); setDraft(true); setActiveSigner(''); setApprovalMode('required');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'PDF gagal dibaca.'); }
    finally { setBusy(''); }
  }
  function updatePlacement(id: string, patch: Partial<Placement>) {
    setPlacements((current) => current.map((item) => {
      if (item.membership_id !== id) return item;
      const next = { ...item, ...patch };
      next.width = Math.min(next.width, 1); next.height = Math.min(next.height, 1);
      next.x = Math.max(0, Math.min(next.x, 1 - next.width)); next.y = Math.max(0, Math.min(next.y, 1 - next.height));
      return next;
    }));
  }
  function toggleSigner(signature: Signature, checked: boolean) {
    setPlacements((current) => {
      if (!checked) return current.filter((item) => item.membership_id !== signature.membership_id);
      const onPage = current.filter((item) => item.page === page).length;
      return [...current, { membership_id: signature.membership_id, page, x: Math.min(0.62, 0.1 + onPage * 0.3), y: 0.8, width: 0.26, height: 0.09 }];
    });
    setActiveSigner(checked ? signature.membership_id : '');
  }
  async function send() {
    if (!bytes || busy) return;
    if (!title.trim()) { setError('Isi judul dokumen.'); return; }
    if (!placements.length) { setError('Pilih minimal satu penandatangan.'); return; }
    if (placements.some((item) => !validPlacement(item, pages))) { setError('Ada kotak tanda tangan yang keluar dari halaman. Periksa kembali posisinya.'); return; }
    setBusy('Menyimpan pengajuan'); setError('');
    try {
      const client = createClient();
      const user = (await client.auth.getSession()).data.session?.user;
      if (!user) throw new Error('Sesi berakhir. Silakan masuk kembali.');
      const id = crypto.randomUUID(), path = `${user.id}/${id}/source.pdf`;
      const stored = await client.storage.from('office-documents').upload(path, bytes, { contentType: 'application/pdf', upsert: false });
      if (stored.error) throw stored.error;
      const result = await client.rpc('create_office_document', { payload: { id, title: title.trim(), source_path: path, source_hash: await sha256(bytes), page_count: pages, signers: placements, approval_mode: approvalMode } });
      if (result.error) throw result.error;
      const doc = (await load())?.find((item) => item.id === id);
      if (doc) { setSelected(doc); setPlacements(doc.signers); setDraft(false); }
      notify({ title: approvalMode === 'direct' ? 'Dokumen siap difinalisasi' : 'Permintaan tanda tangan terkirim', message: approvalMode === 'direct' ? 'Lanjutkan dengan Finalisasi untuk menghasilkan PDF bertanda tangan.' : 'Setiap pemilik tanda tangan perlu menyetujui dokumen ini.', kind: 'success' });
    } catch (cause) { setError(officeErrorMessage(cause, 'Pengajuan belum tersimpan. Coba lagi.')); }
    finally { setBusy(''); }
  }
  async function respond(approve: boolean) {
    if (!selected || busy) return;
    if (!approve && !window.confirm('Tolak permintaan tanda tangan ini? Pengajuan akan dibatalkan.')) return;
    setBusy(approve ? 'Menyimpan persetujuan' : 'Menyimpan penolakan'); setError('');
    try {
      const result = await createClient().rpc('respond_office_document', { target: selected.id, approve });
      if (result.error) throw result.error;
      await load();
      notify({ title: approve ? 'Persetujuan tersimpan' : 'Permintaan ditolak', kind: 'success' });
    } catch (cause) { setError(officeErrorMessage(cause, 'Respons gagal disimpan.')); }
    finally { setBusy(''); }
  }
  async function cancel() {
    if (!selected || busy || !window.confirm('Batalkan pengajuan ini? Riwayatnya tetap tersimpan.')) return;
    setBusy('Membatalkan'); setError('');
    try {
      const result = await createClient().rpc('cancel_office_document', { target: selected.id });
      if (result.error) throw result.error;
      await load();
      notify({ title: 'Pengajuan dibatalkan', kind: 'success' });
    } catch (cause) { setError(officeErrorMessage(cause, 'Pengajuan gagal dibatalkan.')); }
    finally { setBusy(''); }
  }
  async function finalize() {
    if (!selected || !bytes || busy) return;
    setBusy('Membuat PDF bertanda tangan'); setError('');
    try {
      if (await sha256(bytes) !== selected.source_hash) throw new Error('File sumber tidak cocok dengan dokumen yang diajukan.');
      const session = (await createClient().auth.getSession()).data.session;
      if (!session) throw new Error('Sesi berakhir. Silakan masuk kembali.');
      const { error: requestError } = await createClient().functions.invoke('digital-office/finalize', { body: { documentId: selected.id }, headers: { Authorization: `Bearer ${session.access_token}` } });
      if (requestError instanceof FunctionsFetchError) throw new Error('Layanan finalisasi tidak dapat dihubungi. Periksa koneksi internet, lalu coba lagi.');
      if (requestError instanceof FunctionsHttpError) {
        const detail = await requestError.context.json().catch(() => null);
        throw new Error(detail?.error || detail?.message || `Finalisasi gagal (kode ${requestError.context.status}). Hubungi admin bila terus terjadi.`);
      }
      if (requestError) throw requestError;
      await load();
      notify({ title: 'PDF bertanda tangan siap diunduh', message: 'Halaman kredensial QR sudah ditambahkan.', kind: 'success' });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Finalisasi belum berhasil.'); }
    finally { setBusy(''); }
  }
  async function download() {
    if (!selected?.output_path || busy) return;
    setBusy('Mengunduh'); setError('');
    try {
      const data = await downloadBytes(selected.output_path);
      if (await sha256(data) !== selected.output_hash) throw new Error('Isi PDF tidak cocok dengan catatan. File tidak diunduh.');
      const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url; link.download = `${selected.title}-bertanda-tangan.pdf`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unduh gagal.'); }
    finally { setBusy(''); }
  }
  function close() { setSelected(null); setDraft(false); setBytes(null); setPlacements([]); setError(''); setActiveSigner(''); }

  const names = useMemo(() => Object.fromEntries([...signatures, ...(selected?.signers ?? [])].map((item) => [item.membership_id, item.name])), [signatures, selected]);
  const marks: CanvasMark[] = useMemo(() => placements.map((item) => ({ id: item.membership_id, page: item.page, x: item.x, y: item.y, width: item.width, height: item.height, label: names[item.membership_id] ?? 'Tanda tangan', image: signatureImages[item.membership_id] })), [placements, names, signatureImages]);
  const counts = useMemo(() => ({ semua: documents.length, proses: documents.filter((doc) => doc.status === 'pending').length, selesai: documents.filter((doc) => doc.status === 'completed').length }), [documents]);
  const visible = documents.filter((doc) => (filter === 'semua' || (filter === 'proses' ? doc.status === 'pending' : doc.status === 'completed')) && doc.title.toLowerCase().includes(query.trim().toLowerCase()));
  const waitingForMe = documents.filter((doc) => doc.status === 'pending' && doc.approval_mode !== 'direct' && doc.signers.some((signer) => signer.membership_id === me && !signer.approved_at));
  const currentPlacement = placements.find((item) => item.membership_id === activeSigner);
  const own = selected?.signers.find((signer) => signer.membership_id === me);
  const owner = selected?.creator_id === me;
  const canFinalize = Boolean(selected && owner && selected.status === 'pending' && (selected.approval_mode === 'direct' || selected.signers.every((signer) => signer.approved_at)));
  const needsMyApproval = Boolean(selected && selected.status === 'pending' && selected.approval_mode !== 'direct' && own && !own.approved_at);
  const hasOwnSignature = signatures.some((signature) => signature.membership_id === me);
  const working = draft || selected;

  const uploadButton = <>
    <input ref={fileInput} type="file" hidden accept="application/pdf,.pdf" onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ''; }} />
    <button type="button" className="kx-btn" data-primary="true" disabled={Boolean(busy) || !me} onClick={() => fileInput.current?.click()}><FiPlus /> Ajukan dokumen</button>
  </>;

  return <div className="kx-sign" data-open={Boolean(working)}>
    <aside className="kx-sign-docs" aria-label="Daftar dokumen">
      <div className="kx-sign-docs-head">{uploadButton}<button type="button" className="kx-btn" data-quiet="true" disabled={Boolean(busy)} onClick={() => void load()} aria-label="Muat ulang daftar" title="Muat ulang"><FiRefreshCw /></button></div>
      <label className="kx-search"><FiSearch aria-hidden="true" /><input type="search" aria-label="Cari dokumen" placeholder="Cari judul dokumen" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="kx-switcher" role="tablist" aria-label="Saring dokumen">{([['semua', 'Semua'], ['proses', 'Berjalan'], ['selesai', 'Selesai']] as [Filter, string][]).map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={filter === key} onClick={() => setFilter(key)}>{label} <small>{counts[key]}</small></button>)}</div>
      {loading ? <div className="kx-skel" aria-busy="true"><i /><i /><i /><p className="kx-sr" role="status">Memuat dokumen…</p></div> : null}
      <ul className="kx-doclist">{visible.map((doc) => { const status = statusOf(doc); const mine = waitingForMe.includes(doc); return <li key={doc.id}><button type="button" data-active={selected?.id === doc.id} disabled={Boolean(busy)} onClick={() => void open(doc)}>
        <strong>{doc.title}</strong>
        <span><span className="kx-pill" data-tone={mine ? 'warn' : status.tone}>{mine ? 'Perlu persetujuanmu' : status.label}</span><small>{dateText(doc.created_at)} · {doc.page_count} hal.</small></span>
      </button></li>; })}</ul>
      {!loading && !documents.length ? <p className="kx-note">Belum ada dokumen. Ajukan PDF pertama untuk ditandatangani.</p> : null}
      {!loading && documents.length > 0 && !visible.length ? <p className="kx-note">Tidak ada dokumen yang cocok.</p> : null}
    </aside>

    <section className="kx-sign-stage">
      {error ? <p className="kx-alert" role="alert">{error}</p> : null}
      {!working ? <div className="kx-sign-intro">
        <h2>Tanda tangan bersama</h2>
        <p>Untuk dokumen resmi yang perlu persetujuan pemilik tanda tangan dan bukti verifikasi.</p>
        <ol><li><b>1</b><span><strong>Ajukan PDF</strong>Unggah dokumen, pilih penandatangan, dan atur posisi tanda tangan.</span></li><li><b>2</b><span><strong>Persetujuan</strong>Tiap pemilik tanda tangan menyetujui dokumen dan posisinya.</span></li><li><b>3</b><span><strong>Finalisasi</strong>PDF bertanda tangan dibuat lengkap dengan halaman kredensial QR.</span></li></ol>
        {!loading && !hasOwnSignature ? <p className="kx-alert" data-kind="info">Kamu belum menyimpan tanda tangan. <Link className="kx-link" href="/ruang-kawan/profile/">Unggah di Profil</Link> supaya bisa dipilih sebagai penandatangan.</p> : null}
        {waitingForMe.length ? <div className="kx-sign-wait"><h3>Menunggu persetujuanmu</h3><ul className="kx-doclist">{waitingForMe.map((doc) => <li key={doc.id}><button type="button" disabled={Boolean(busy)} onClick={() => void open(doc)}><strong>{doc.title}</strong><span><small>{dateText(doc.created_at)} · {doc.page_count} hal.</small></span></button></li>)}</ul></div> : null}
      </div> : <>
        <div className="kx-pager">
          <button type="button" className="kx-btn" data-quiet="true" data-size="sm" onClick={close}><FiX /> Tutup</button>
          <div><button type="button" className="kx-btn" data-size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} aria-label="Halaman sebelumnya"><FiChevronLeft /></button><small>Halaman {page} dari {pages}</small><button type="button" className="kx-btn" data-size="sm" disabled={page >= pages} onClick={() => setPage((value) => value + 1)} aria-label="Halaman berikutnya"><FiChevronRight /></button></div>
          {busy ? <small role="status">{busy}…</small> : <span />}
        </div>
        {bytes ? <OfficePdfCanvas bytes={bytes} page={page} marks={marks} selected={activeSigner} onSelect={setActiveSigner} onChange={draft ? (id, patch) => updatePlacement(id, patch) : undefined} /> : <p className="kx-note">{busy ? 'Membuka dokumen…' : 'Dokumen tidak dapat ditampilkan.'}</p>}
        {draft ? <p className="kx-fine">Geser kotak untuk memindahkan, tarik sudut kanan bawah untuk mengubah ukuran. Halaman kredensial QR ditambahkan setelah halaman terakhir.</p> : null}
      </>}
    </section>

    {working ? <aside className="kx-sign-side">
      {draft ? <>
        <h2>Pengajuan baru</h2>
        <label className="kx-field"><span>Judul dokumen</span><input maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <fieldset className="kx-choice"><legend>Cara tanda tangan</legend>
          <label data-checked={approvalMode === 'required'}><input type="radio" name="mode" checked={approvalMode === 'required'} onChange={() => setApprovalMode('required')} /><span><strong>Minta persetujuan</strong><small>Tiap pemilik tanda tangan menyetujui lebih dulu.</small></span></label>
          <label data-checked={approvalMode === 'direct'}><input type="radio" name="mode" checked={approvalMode === 'direct'} onChange={() => setApprovalMode('direct')} /><span><strong>Langsung</strong><small>Pakai tanda tangan yang dibagikan tanpa approval. Tercatat atas namamu.</small></span></label>
        </fieldset>
        <fieldset className="kx-signers"><legend>Penandatangan</legend>
          {signatures.map((signature) => { const checked = placements.some((item) => item.membership_id === signature.membership_id); const placed = placements.find((item) => item.membership_id === signature.membership_id); return <label key={signature.membership_id} data-active={activeSigner === signature.membership_id}>
            <input type="checkbox" checked={checked} onChange={(event) => toggleSigner(signature, event.target.checked)} />
            <span><strong>{signature.name}{signature.membership_id === me ? ' (saya)' : ''}</strong>{placed ? <small>Halaman {placed.page}</small> : null}</span>
            {placed ? <button type="button" className="kx-link" onClick={(event) => { event.preventDefault(); setPage(placed.page); setActiveSigner(signature.membership_id); }}>Lihat</button> : null}
          </label>; })}
          {!signatures.length ? <p className="kx-note">Belum ada tanda tangan yang bisa dipilih. <Link className="kx-link" href="/ruang-kawan/profile/">Unggah tanda tanganmu di Profil</Link>; anggota lain perlu mengaktifkan izin berbagi.</p> : null}
        </fieldset>
        {currentPlacement ? <fieldset className="kx-fine-tune"><legend>Posisi {names[currentPlacement.membership_id]}</legend>
          <label className="kx-field"><span>Halaman</span><select value={currentPlacement.page} onChange={(event) => { updatePlacement(currentPlacement.membership_id, { page: Number(event.target.value) }); setPage(Number(event.target.value)); }}>{Array.from({ length: pages }, (_, index) => <option key={index} value={index + 1}>{index + 1}</option>)}</select></label>
          <div>{fields.map(([key, label, min, max]) => <label key={key} className="kx-field"><span>{label} (%)</span><input type="number" step={1} min={min} max={max} value={Math.round(currentPlacement[key] * 100)} onChange={(event) => { const value = Number(event.target.value) / 100; if (Number.isFinite(value) && value >= 0 && value <= 1) updatePlacement(currentPlacement.membership_id, { [key]: value }); }} /></label>)}</div>
        </fieldset> : null}
        <button type="button" className="kx-btn" data-primary="true" data-block="true" disabled={Boolean(busy) || !placements.length} onClick={() => void send()}>{approvalMode === 'direct' ? 'Simpan dokumen' : 'Kirim permintaan persetujuan'}</button>
      </> : selected ? <>
        <h2>{selected.title}</h2>
        <p><span className="kx-pill" data-tone={statusOf(selected).tone}>{statusOf(selected).label}</span> <small className="kx-sub">Diajukan {dateText(selected.created_at)}</small></p>
        {needsMyApproval ? <div className="kx-callout"><p>Dengan menyetujui, kamu mengizinkan tanda tanganmu dipakai pada dokumen ini di posisi yang ditampilkan.</p><div><button type="button" className="kx-btn" data-primary="true" disabled={Boolean(busy) || !bytes} onClick={() => void respond(true)}><FiCheck /> Setujui</button><button type="button" className="kx-btn" data-danger="true" disabled={Boolean(busy)} onClick={() => void respond(false)}>Tolak</button></div></div> : null}
        {canFinalize ? <div className="kx-callout"><p>Semua syarat terpenuhi. Finalisasi membuat PDF bertanda tangan dan halaman kredensial QR.</p><div><button type="button" className="kx-btn" data-primary="true" disabled={Boolean(busy) || !bytes} onClick={() => void finalize()}>Finalisasi PDF</button></div></div> : null}
        {selected.status === 'pending' && owner && !canFinalize ? <p className="kx-note">Menunggu persetujuan semua penandatangan sebelum bisa difinalisasi.</p> : null}
        {selected.output_path ? <button type="button" className="kx-btn" data-primary="true" data-block="true" disabled={Boolean(busy)} onClick={() => void download()}><FiDownload /> Unduh PDF bertanda tangan</button> : null}
        <h3>Penandatangan</h3>
        <ul className="kx-people">{selected.signers.map((signer) => { const state = selected.approval_mode === 'direct' ? ['Tanpa approval', ''] : signer.approved_at ? ['Setuju', 'ok'] : signer.rejected_at ? ['Menolak', 'bad'] : ['Menunggu', 'warn']; return <li key={signer.membership_id}><button type="button" onClick={() => { setPage(signer.page); setActiveSigner(signer.membership_id); }}><span><strong>{signer.name}</strong><small>Halaman {signer.page}</small></span><span className="kx-pill" data-tone={state[1]}>{state[0]}</span></button></li>; })}</ul>
        <h3>Riwayat</h3>
        <ol className="kx-history">{events.map((event) => <li key={event.id}><strong>{eventText[event.action] ?? event.action}</strong><small>{dateTimeText(event.created_at)}</small></li>)}{!events.length ? <li><small>Belum ada riwayat.</small></li> : null}</ol>
        <div className="kx-sign-actions">
          <Link className="kx-btn" data-size="sm" href={`/ruang-kawan/digital-office/verify/?credential=${selected.credential}`}><FiShield /> Verifikasi kredensial</Link>
          {owner && selected.status === 'cancelled' ? <button type="button" className="kx-btn" data-size="sm" disabled={Boolean(busy) || !bytes} onClick={() => { setDraft(true); setSelected(null); setActiveSigner(placements[0]?.membership_id ?? ''); }}>Ajukan ulang</button> : null}
          {owner && selected.status === 'pending' ? <button type="button" className="kx-btn" data-size="sm" data-danger="true" disabled={Boolean(busy)} onClick={() => void cancel()}>Batalkan pengajuan</button> : null}
        </div>
      </> : null}
    </aside> : null}
  </div>;
}
