'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FiArchive, FiArrowDown, FiArrowLeft, FiArrowUp, FiCheck, FiDownload, FiEdit3, FiFile, FiFileText, FiImage, FiLayers, FiLock, FiMinimize2, FiPlus, FiTrash2, FiType, FiUploadCloud, FiX } from 'react-icons/fi';
import OfficePdfCanvas, { CanvasMark } from '@/components/ruang-kawan/OfficePdfCanvas';
import { createClient } from '@/lib/supabase/client';
import {
  Box, CompressLevel, ImageFormat, OfficeLevel, OutFile, PageSetup, ToolResult,
  compressOffice, compressPdf, extensionOf, formatBytes, imagesToPdf, mergePdf, pdfToImages, pdfToWord, saveFile, signPdf, wordToImages, wordToPdf, zipFiles,
} from '@/lib/office/tools';

type ToolId = 'kompres-pdf' | 'gabung-pdf' | 'pdf-ke-gambar' | 'gambar-ke-pdf' | 'tanda-tangan' | 'pdf-ke-word' | 'word-ke-pdf' | 'word-ke-gambar' | 'kompres-office';
type Tool = { id: ToolId; group: string; title: string; text: string; from: string; to: string; icon: typeof FiFile; extensions: string[]; multiple?: boolean; min?: number; action: string };
type Options = { pdfLevel: CompressLevel; officeLevel: OfficeLevel; format: ImageFormat; dpi: number; wordMode: 'teks' | 'tampilan'; size: PageSetup['size']; orientation: PageSetup['orientation']; margin: number };

const images = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'];
const tools: Tool[] = [
  { id: 'kompres-pdf', group: 'PDF', title: 'Kompres PDF', text: 'Perkecil ukuran PDF untuk dikirim lewat email atau chat.', from: 'PDF', to: 'PDF', icon: FiMinimize2, extensions: ['pdf'], action: 'Kompres PDF' },
  { id: 'gabung-pdf', group: 'PDF', title: 'Gabung PDF', text: 'Satukan beberapa PDF menjadi satu file, urutannya bisa diatur.', from: 'PDF', to: 'PDF', icon: FiLayers, extensions: ['pdf'], multiple: true, min: 2, action: 'Gabungkan' },
  { id: 'pdf-ke-gambar', group: 'PDF', title: 'PDF ke gambar', text: 'Ubah tiap halaman PDF menjadi gambar JPG atau PNG.', from: 'PDF', to: 'JPG · PNG', icon: FiImage, extensions: ['pdf'], action: 'Ubah ke gambar' },
  { id: 'gambar-ke-pdf', group: 'PDF', title: 'Gambar ke PDF', text: 'Susun foto atau hasil pindai menjadi satu PDF.', from: 'JPG · PNG', to: 'PDF', icon: FiFile, extensions: images, multiple: true, action: 'Buat PDF' },
  { id: 'tanda-tangan', group: 'PDF', title: 'Tanda tangani PDF', text: 'Gambar atau unggah tanda tangan, lalu tempel di halaman yang dipilih.', from: 'PDF', to: 'PDF', icon: FiEdit3, extensions: ['pdf'], action: 'Terapkan tanda tangan' },
  { id: 'pdf-ke-word', group: 'Word & Office', title: 'PDF ke Word', text: 'Ambil isi PDF menjadi dokumen Word yang bisa diedit.', from: 'PDF', to: 'DOCX', icon: FiType, extensions: ['pdf'], action: 'Ubah ke Word' },
  { id: 'word-ke-pdf', group: 'Word & Office', title: 'Word ke PDF', text: 'Simpan dokumen Word sebagai PDF yang siap dibagikan.', from: 'DOCX', to: 'PDF', icon: FiFileText, extensions: ['docx', 'doc'], action: 'Ubah ke PDF' },
  { id: 'word-ke-gambar', group: 'Word & Office', title: 'Word ke gambar', text: 'Jadikan tiap halaman dokumen Word sebuah gambar.', from: 'DOCX', to: 'JPG · PNG', icon: FiImage, extensions: ['docx', 'doc'], action: 'Ubah ke gambar' },
  { id: 'kompres-office', group: 'Word & Office', title: 'Kompres file Office', text: 'Perkecil Word, Excel, dan PowerPoint dengan mengecilkan gambar di dalamnya.', from: 'DOCX · XLSX · PPTX', to: 'Format sama', icon: FiArchive, extensions: ['docx', 'xlsx', 'pptx', 'doc', 'xls', 'ppt'], action: 'Kompres file' },
];
const groups = ['PDF', 'Word & Office'];
const maxBytes = 150 * 1024 * 1024;
const defaults: Options = { pdfLevel: 'seimbang', officeLevel: 'seimbang', format: 'jpg', dpi: 150, wordMode: 'teks', size: 'a4', orientation: 'auto', margin: 24 };
const levelText: Record<CompressLevel, [string, string]> = {
  ringan: ['Ringan', 'Teks tetap bisa diseleksi. Penghematan kecil.'],
  seimbang: ['Seimbang', 'Cocok untuk dibaca di layar dan dicetak biasa.'],
  kuat: ['Kuat', 'Ukuran terkecil. Gambar dan teks kecil jadi kurang tajam.'],
};
const officeLevelText: Record<OfficeLevel, [string, string]> = {
  ringan: ['Ringan', 'Gambar tetap tajam untuk dicetak.'],
  seimbang: ['Seimbang', 'Cocok untuk presentasi dan dibaca di layar.'],
  kuat: ['Kuat', 'Ukuran terkecil untuk dikirim lewat chat.'],
};

export default function OfficeTools() {
  const [active, setActive] = useState<Tool | null>(null);
  useEffect(() => {
    const read = () => setActive(tools.find((tool) => tool.id === new URLSearchParams(window.location.search).get('alat')) ?? null);
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  const choose = useCallback((tool: Tool | null) => {
    const url = new URL(window.location.href);
    if (tool) url.searchParams.set('alat', tool.id); else url.searchParams.delete('alat');
    window.history.pushState(null, '', url);
    setActive(tool);
    window.scrollTo({ top: 0 });
  }, []);

  if (active) return <section className="kx-tool">
    <button type="button" className="kx-btn" data-quiet="true" data-size="sm" onClick={() => choose(null)}><FiArrowLeft /> Semua alat</button>
    <header className="kx-tool-head"><span aria-hidden="true"><active.icon /></span><div><h2>{active.title}</h2><p>{active.text}</p></div></header>
    {active.id === 'tanda-tangan' ? <SignWorkspace key={active.id} tool={active} /> : <ConvertWorkspace key={active.id} tool={active} />}
  </section>;

  return <>
    {groups.map((group) => <section key={group} className="kx-toolgroup" aria-label={`Alat ${group}`}>
      <h2>{group}</h2>
      <div className="kx-tiles">{tools.filter((tool) => tool.group === group).map((tool) => <button key={tool.id} type="button" onClick={() => choose(tool)}>
        <span aria-hidden="true"><tool.icon /></span>
        <strong>{tool.title}</strong>
        <small>{tool.text}</small>
        <em>{tool.from} <b aria-hidden="true">→</b><span className="kx-sr"> menjadi </span> {tool.to}</em>
      </button>)}</div>
    </section>)}
    <p className="kx-privacy"><FiLock aria-hidden="true" /> File diproses langsung di perangkatmu dan tidak diunggah ke server Ruang Kawan.</p>
  </>;
}

/* ------------------------------------------------------------------ bagian bersama */

function useFiles(tool: Tool) {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const add = useCallback((incoming: FileList | File[] | null) => {
    const list = Array.from(incoming ?? []);
    if (!list.length) return;
    const wrong = list.find((file) => !tool.extensions.includes(extensionOf(file.name)));
    if (wrong) { setError(`${wrong.name} tidak didukung di alat ini. Gunakan file ${tool.extensions.filter((item) => !['doc', 'xls', 'ppt', 'jpeg'].includes(item)).map((item) => `.${item}`).join(', ')}.`); return; }
    const large = list.find((file) => file.size > maxBytes);
    if (large) { setError(`${large.name} lebih dari 150 MB. Perangkat bisa kehabisan memori untuk file sebesar itu.`); return; }
    setError('');
    setFiles((current) => (tool.multiple ? [...current, ...list] : [list[0]]));
  }, [tool]);
  return { files, setFiles, error, setError, add };
}

function Dropzone({ tool, onFiles, compact }: { tool: Tool; onFiles: (files: FileList | null) => void; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const accept = tool.extensions.map((item) => `.${item}`).join(',');
  const shown = tool.extensions.filter((item) => !['doc', 'xls', 'ppt', 'jpeg', 'gif', 'bmp'].includes(item)).map((item) => item.toUpperCase()).join(', ');
  return <div className="kx-drop" data-over={over} data-compact={compact}
    onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
    onDrop={(event) => { event.preventDefault(); setOver(false); onFiles(event.dataTransfer.files); }}>
    <input ref={input} type="file" hidden accept={accept} multiple={tool.multiple} onChange={(event) => { onFiles(event.target.files); event.target.value = ''; }} />
    {compact ? <button type="button" className="kx-btn" data-size="sm" onClick={() => input.current?.click()}><FiPlus /> Tambah file</button> : <>
      <FiUploadCloud aria-hidden="true" />
      <p><strong>Tarik {tool.multiple ? 'file' : 'satu file'} ke sini</strong> atau</p>
      <button type="button" className="kx-btn" data-primary="true" onClick={() => input.current?.click()}>Pilih file</button>
      <small>{shown} · maksimal 150 MB per file</small>
    </>}
  </div>;
}

function Choice<T extends string>({ legend, value, onChange, options }: { legend: string; value: T; onChange: (value: T) => void; options: [T, string, string?][] }) {
  return <fieldset className="kx-choice"><legend>{legend}</legend>{options.map(([key, label, hint]) => <label key={key} data-checked={value === key}>
    <input type="radio" name={legend} checked={value === key} onChange={() => onChange(key)} /><span><strong>{label}</strong>{hint ? <small>{hint}</small> : null}</span>
  </label>)}</fieldset>;
}

function ResultView({ result, zipName, onReset }: { result: ToolResult; zipName: string; onReset: () => void }) {
  const [zipping, setZipping] = useState(false);
  const saved = result.before && result.after && result.after < result.before ? Math.round((1 - result.after / result.before) * 100) : 0;
  async function downloadAll() { setZipping(true); try { saveFile(await zipFiles(result.files, zipName)); } finally { setZipping(false); } }
  return <section className="kx-result" aria-live="polite">
    <header><span aria-hidden="true"><FiCheck /></span><div><h3>{result.files.length > 1 ? `${result.files.length} file siap diunduh` : 'File siap diunduh'}</h3>
      {result.before && result.after ? <p>{formatBytes(result.before)} menjadi <strong>{formatBytes(result.after)}</strong>{saved ? ` · hemat ${saved}%` : ''}</p> : null}</div></header>
    {result.before && result.after ? <div className="kx-compare" aria-hidden="true"><span style={{ width: `${Math.max(4, (result.after / result.before) * 100)}%` }} /></div> : null}
    {result.note ? <p className="kx-note">{result.note}</p> : null}
    <ul>{result.files.slice(0, 60).map((file: OutFile) => <li key={file.name}><FiFile aria-hidden="true" /><span><strong>{file.name}</strong><small>{formatBytes(file.blob.size)}</small></span><button type="button" className="kx-btn" data-size="sm" onClick={() => saveFile(file)}><FiDownload /> Unduh</button></li>)}</ul>
    {result.files.length > 60 ? <p className="kx-fine">Menampilkan 60 file pertama. Gunakan unduh semua untuk mengambil seluruh {result.files.length} file.</p> : null}
    <footer>
      {result.files.length > 1 ? <button type="button" className="kx-btn" data-primary="true" disabled={zipping} onClick={() => void downloadAll()}><FiDownload /> {zipping ? 'Menyiapkan ZIP…' : 'Unduh semua (.zip)'}</button> : <button type="button" className="kx-btn" data-primary="true" onClick={() => saveFile(result.files[0])}><FiDownload /> Unduh {result.files[0].name.length > 34 ? 'file' : result.files[0].name}</button>}
      <button type="button" className="kx-btn" onClick={onReset}>Proses file lain</button>
    </footer>
  </section>;
}

function useRunner() {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ value: 0, label: '' });
  const [result, setResult] = useState<ToolResult | null>(null);
  const [error, setError] = useState('');
  const run = useCallback(async (job: (report: (done: number, total: number, label?: string) => void) => Promise<ToolResult>) => {
    setBusy(true); setError(''); setResult(null); setProgress({ value: 0, label: 'Menyiapkan' });
    try { setResult(await job((done, total, label) => setProgress((current) => ({ value: total ? done / total : 0, label: label ?? current.label })))); }
    catch (cause) { setError(cause instanceof Error && cause.message ? cause.message : 'Proses gagal. Coba lagi dengan file lain.'); }
    finally { setBusy(false); }
  }, []);
  return { busy, progress, result, setResult, error, setError, run };
}

function ProgressBar({ value, label }: { value: number; label: string }) {
  return <div className="kx-progress" role="status"><div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}><span style={{ width: `${Math.max(3, value * 100)}%` }} /></div><small>{label || 'Memproses'}…</small></div>;
}

/* ------------------------------------------------------------------ konversi umum */

function ConvertWorkspace({ tool }: { tool: Tool }) {
  const { files, setFiles, error: fileError, add } = useFiles(tool);
  const { busy, progress, result, setResult, error, setError, run } = useRunner();
  const [options, setOptions] = useState<Options>(defaults);
  const set = <K extends keyof Options>(key: K, value: Options[K]) => setOptions((current) => ({ ...current, [key]: value }));
  const ready = files.length >= (tool.min ?? 1);
  const total = files.reduce((sum, file) => sum + file.size, 0);

  function move(index: number, direction: -1 | 1) {
    setFiles((current) => { const next = [...current]; const target = index + direction; if (target < 0 || target >= next.length) return current; [next[index], next[target]] = [next[target], next[index]]; return next; });
  }
  function start() {
    const first = files[0];
    void run((report) => {
      switch (tool.id) {
        case 'kompres-pdf': return compressPdf(first, options.pdfLevel, report);
        case 'gabung-pdf': return mergePdf(files, report);
        case 'pdf-ke-gambar': return pdfToImages(first, { format: options.format, dpi: options.dpi }, report);
        case 'gambar-ke-pdf': return imagesToPdf(files, { size: options.size, orientation: options.orientation, margin: options.margin }, report);
        case 'pdf-ke-word': return pdfToWord(first, options.wordMode, report);
        case 'word-ke-pdf': return wordToPdf(first, report);
        case 'word-ke-gambar': return wordToImages(first, options.format, report);
        default: return compressOffice(first, options.officeLevel, report);
      }
    });
  }
  function reset() { setFiles([]); setResult(null); setError(''); }

  if (result) return <ResultView result={result} zipName={`${tool.id}.zip`} onReset={reset} />;
  return <div className="kx-work">
    <div className="kx-work-files">
      {files.length ? <>
        <ul className="kx-files">{files.map((file, index) => <li key={`${file.name}-${file.size}-${index}`}>
          {tool.multiple ? <b aria-hidden="true">{index + 1}</b> : <FiFile aria-hidden="true" />}
          <span><strong>{file.name}</strong><small>{formatBytes(file.size)}</small></span>
          {tool.multiple ? <><button type="button" disabled={busy || index === 0} onClick={() => move(index, -1)} aria-label={`Naikkan ${file.name}`}><FiArrowUp /></button><button type="button" disabled={busy || index === files.length - 1} onClick={() => move(index, 1)} aria-label={`Turunkan ${file.name}`}><FiArrowDown /></button></> : null}
          <button type="button" disabled={busy} onClick={() => setFiles((current) => current.filter((_, position) => position !== index))} aria-label={`Hapus ${file.name}`}><FiX /></button>
        </li>)}</ul>
        {tool.multiple ? <div className="kx-files-foot"><Dropzone tool={tool} onFiles={add} compact /><small>{files.length} file · {formatBytes(total)}</small></div> : null}
      </> : <Dropzone tool={tool} onFiles={add} />}
      {fileError || error ? <p className="kx-alert" role="alert">{fileError || error}</p> : null}
      {tool.min && files.length > 0 && files.length < tool.min ? <p className="kx-note">Tambahkan minimal {tool.min} file untuk digabung.</p> : null}
    </div>
    <aside className="kx-work-side">
      <h3>Pengaturan</h3>
      {tool.id === 'kompres-pdf' ? <Choice legend="Tingkat kompresi" value={options.pdfLevel} onChange={(value) => set('pdfLevel', value)} options={(Object.keys(levelText) as CompressLevel[]).map((key) => [key, ...levelText[key]])} /> : null}
      {tool.id === 'kompres-office' ? <Choice legend="Tingkat kompresi" value={options.officeLevel} onChange={(value) => set('officeLevel', value)} options={(Object.keys(officeLevelText) as OfficeLevel[]).map((key) => [key, ...officeLevelText[key]])} /> : null}
      {tool.id === 'pdf-ke-gambar' || tool.id === 'word-ke-gambar' ? <Choice legend="Format gambar" value={options.format} onChange={(value) => set('format', value)} options={[['jpg', 'JPG', 'Ukuran kecil, cocok untuk dibagikan.'], ['png', 'PNG', 'Paling tajam untuk teks, ukuran lebih besar.']]} /> : null}
      {tool.id === 'pdf-ke-gambar' ? <Choice legend="Resolusi" value={String(options.dpi)} onChange={(value) => set('dpi', Number(value))} options={[['96', 'Layar · 96 dpi'], ['150', 'Standar · 150 dpi'], ['300', 'Cetak · 300 dpi']]} /> : null}
      {tool.id === 'pdf-ke-word' ? <Choice legend="Cara konversi" value={options.wordMode} onChange={(value) => set('wordMode', value)} options={[['teks', 'Teks bisa diedit', 'Mengambil teks dan judul. Terbaik untuk surat dan laporan.'], ['tampilan', 'Tampilan persis', 'Halaman jadi gambar. Untuk PDF hasil pindai atau desain.']]} /> : null}
      {tool.id === 'gambar-ke-pdf' ? <>
        <Choice legend="Ukuran halaman" value={options.size} onChange={(value) => set('size', value)} options={[['a4', 'A4'], ['letter', 'Letter'], ['fit', 'Ikuti ukuran gambar']]} />
        {options.size !== 'fit' ? <>
          <Choice legend="Orientasi" value={options.orientation} onChange={(value) => set('orientation', value)} options={[['auto', 'Otomatis'], ['portrait', 'Tegak'], ['landscape', 'Mendatar']]} />
          <Choice legend="Margin" value={String(options.margin)} onChange={(value) => set('margin', Number(value))} options={[['0', 'Tanpa margin'], ['24', 'Kecil'], ['48', 'Besar']]} />
        </> : null}
      </> : null}
      {tool.id === 'gabung-pdf' ? <p className="kx-note">Urutan di daftar menjadi urutan halaman. Gunakan panah untuk mengatur.</p> : null}
      {tool.id === 'word-ke-pdf' ? <p className="kx-note">Mendukung .docx. Untuk hasil yang paling mirip aslinya, gunakan font umum seperti Arial, Calibri, atau Times New Roman.</p> : null}
      {busy ? <ProgressBar value={progress.value} label={progress.label} /> : <button type="button" className="kx-btn" data-primary="true" data-block="true" disabled={!ready} onClick={start}>{tool.action}</button>}
    </aside>
  </div>;
}

/* ------------------------------------------------------------------ tanda tangan cepat */

type Source = 'gambar' | 'unggah' | 'profil';

function SignaturePad({ onChange }: { onChange: (dataUrl: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<[number, number]>([0, 0]);
  const [empty, setEmpty] = useState(true);
  const point = (event: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - rect.left) * (event.currentTarget.width / rect.width), (event.clientY - rect.top) * (event.currentTarget.height / rect.height)];
  };
  function down(event: React.PointerEvent<HTMLCanvasElement>) { drawing.current = true; last.current = point(event); event.currentTarget.setPointerCapture(event.pointerId); }
  function draw(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const context = event.currentTarget.getContext('2d')!;
    const [x, y] = point(event);
    context.strokeStyle = '#10294d'; context.lineWidth = 4.2; context.lineCap = 'round'; context.lineJoin = 'round';
    context.beginPath(); context.moveTo(...last.current); context.quadraticCurveTo(last.current[0], last.current[1], (last.current[0] + x) / 2, (last.current[1] + y) / 2); context.lineTo(x, y); context.stroke();
    last.current = [x, y];
    if (empty) setEmpty(false);
  }
  function up() { if (!drawing.current) return; drawing.current = false; if (ref.current) onChange(trimCanvas(ref.current)); }
  function clear() { const canvas = ref.current; if (!canvas) return; canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height); setEmpty(true); onChange(''); }
  return <div className="kx-pad"><canvas ref={ref} width={1040} height={360} aria-label="Area menggambar tanda tangan" onPointerDown={down} onPointerMove={draw} onPointerUp={up} onPointerCancel={up} />
    {empty ? <p aria-hidden="true">Gambar tanda tanganmu di sini</p> : <button type="button" className="kx-btn" data-size="sm" onClick={clear}><FiTrash2 /> Hapus</button>}</div>;
}
/** Memotong area kosong di sekitar coretan dan mengembalikan PNG transparan. */
function trimCanvas(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')!;
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  let left = width, top = height, right = 0, bottom = 0;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (data[(y * width + x) * 4 + 3] > 8) { if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y; }
  if (right <= left || bottom <= top) return '';
  const pad = 8, out = document.createElement('canvas');
  out.width = right - left + pad * 2; out.height = bottom - top + pad * 2;
  out.getContext('2d')!.drawImage(canvas, left, top, right - left, bottom - top, pad, pad, right - left, bottom - top);
  return out.toDataURL('image/png');
}
/** Membaca gambar tanda tangan; bila diminta, latar terang dijadikan transparan. */
async function imageToSignature(blob: Blob, removeBackground: boolean) {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, 1200 / bitmap.width, 600 / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d')!;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  if (removeBackground) {
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < pixels.data.length; index += 4) {
      const light = (pixels.data[index] * 299 + pixels.data[index + 1] * 587 + pixels.data[index + 2] * 114) / 1000;
      if (light > 235) pixels.data[index + 3] = 0; else if (light > 170) pixels.data[index + 3] = Math.round(pixels.data[index + 3] * ((235 - light) / 65));
    }
    context.putImageData(pixels, 0, 0);
    return trimCanvas(canvas) || canvas.toDataURL('image/png');
  }
  return canvas.toDataURL('image/png');
}

function SignWorkspace({ tool }: { tool: Tool }) {
  const { files, setFiles, error: fileError, add } = useFiles(tool);
  const { busy, result, setResult, error, setError, run } = useRunner();
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null);
  const [pages, setPages] = useState(0);
  const [page, setPage] = useState(1);
  const [source, setSource] = useState<Source>('gambar');
  const [signature, setSignature] = useState('');
  const [ratio, setRatio] = useState(3);
  const [removeBackground, setRemoveBackground] = useState(true);
  const [profileState, setProfileState] = useState<'idle' | 'loading' | 'missing'>('idle');
  const [boxes, setBoxes] = useState<(Box & { id: string })[]>([]);
  const [selected, setSelected] = useState('');
  const upload = useRef<HTMLInputElement>(null);
  const file = files[0];

  useEffect(() => { let active = true; setBytes(null); setBoxes([]); setPage(1); setPages(0); if (file) void file.arrayBuffer().then((data) => { if (active) setBytes(data); }); return () => { active = false; }; }, [file]);
  useEffect(() => {
    if (!signature) return;
    const image = new Image();
    image.onload = () => setRatio(image.width / Math.max(1, image.height));
    image.src = signature;
  }, [signature]);

  function pick(next: Source) { setSource(next); setSignature(''); setError(''); if (next === 'profil') void loadProfile(); }
  async function loadProfile() {
    setProfileState('loading');
    try {
      const client = createClient();
      const workspace = await client.rpc('office_workspace');
      const own = (workspace.data?.signatures as { membership_id: string; path: string }[] | undefined)?.find((item) => item.membership_id === workspace.data.me);
      if (workspace.error || !own) { setProfileState('missing'); return; }
      const download = await client.storage.from('office-signatures').download(own.path);
      if (download.error) { setProfileState('missing'); return; }
      setSignature(await imageToSignature(download.data, false)); setProfileState('idle');
    } catch { setProfileState('missing'); }
  }
  async function onUpload(list: FileList | null) {
    const image = list?.[0];
    if (!image) return;
    try { setSignature(await imageToSignature(image, removeBackground)); setError(''); } catch { setError('Gambar tanda tangan tidak dapat dibaca. Gunakan PNG atau JPG.'); }
  }
  function addBox() {
    const width = 0.26, height = Math.min(0.2, (width * 0.707) / Math.max(0.5, ratio) * 1.05);
    const id = crypto.randomUUID();
    setBoxes((current) => [...current, { id, page, x: 0.58, y: 0.78, width, height }]);
    setSelected(id);
  }
  const marks: CanvasMark[] = useMemo(() => boxes.map((box, index) => ({ ...box, label: `Tanda tangan ${index + 1}`, image: signature || undefined })), [boxes, signature]);
  async function apply() {
    if (!file || !signature || !boxes.length) return;
    const png = await (await fetch(signature)).arrayBuffer();
    void run(() => signPdf(file, png, boxes));
  }
  function reset() { setFiles([]); setResult(null); setError(''); }

  if (result) return <ResultView result={result} zipName="tanda-tangan.zip" onReset={reset} />;
  if (!file) return <div className="kx-work" data-single="true"><div className="kx-work-files"><Dropzone tool={tool} onFiles={add} />{fileError ? <p className="kx-alert" role="alert">{fileError}</p> : null}<p className="kx-note">Butuh persetujuan beberapa orang dan kode QR verifikasi? Gunakan tab <strong>Tanda tangan bersama</strong>.</p></div></div>;
  return <div className="kx-work">
    <div className="kx-work-files">
      <div className="kx-pager"><span><strong>{file.name}</strong><small>{formatBytes(file.size)}</small></span>
        <div><button type="button" className="kx-btn" data-size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} aria-label="Halaman sebelumnya">‹</button><small>Halaman {page} dari {pages || '…'}</small><button type="button" className="kx-btn" data-size="sm" disabled={!pages || page >= pages} onClick={() => setPage((value) => value + 1)} aria-label="Halaman berikutnya">›</button></div>
        <button type="button" className="kx-btn" data-quiet="true" data-size="sm" onClick={reset}>Ganti PDF</button></div>
      {bytes ? <OfficePdfCanvas bytes={bytes} page={page} marks={marks} selected={selected} onSelect={setSelected} onPages={setPages} onChange={(id, patch) => setBoxes((current) => current.map((box) => (box.id === id ? { ...box, ...patch } : box)))} /> : <p className="kx-note">Membuka PDF…</p>}
    </div>
    <aside className="kx-work-side">
      <h3>1. Tanda tangan</h3>
      <div className="kx-switcher" role="tablist" aria-label="Sumber tanda tangan">{([['gambar', 'Gambar'], ['unggah', 'Unggah'], ['profil', 'Dari profil']] as [Source, string][]).map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={source === key} onClick={() => pick(key)}>{label}</button>)}</div>
      {source === 'gambar' ? <SignaturePad onChange={setSignature} /> : null}
      {source === 'unggah' ? <div className="kx-signsrc">
        <input ref={upload} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(event) => { void onUpload(event.target.files); event.target.value = ''; }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {signature ? <img src={signature} alt="Pratinjau tanda tangan" /> : null}
        <button type="button" className="kx-btn" data-size="sm" onClick={() => upload.current?.click()}><FiUploadCloud /> {signature ? 'Ganti gambar' : 'Pilih gambar tanda tangan'}</button>
        <label className="kx-check"><input type="checkbox" checked={removeBackground} onChange={(event) => setRemoveBackground(event.target.checked)} /> Hapus latar putih dari foto</label>
      </div> : null}
      {source === 'profil' ? <div className="kx-signsrc">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {signature ? <img src={signature} alt="Tanda tangan dari profil" /> : <p className="kx-note">{profileState === 'loading' ? 'Mengambil tanda tangan dari profil…' : 'Belum ada tanda tangan di profilmu. Unggah lewat halaman Profil, atau gambar langsung di sini.'}</p>}
      </div> : null}
      <h3>2. Posisi</h3>
      <button type="button" className="kx-btn" data-block="true" disabled={!signature || !bytes} onClick={addBox}><FiPlus /> Tempel di halaman {page}</button>
      {boxes.length ? <ul className="kx-files" data-dense="true">{boxes.map((box, index) => <li key={box.id} data-selected={selected === box.id}><b aria-hidden="true">{index + 1}</b><span><button type="button" onClick={() => { setPage(box.page); setSelected(box.id); }}><strong>Halaman {box.page}</strong></button></span><button type="button" onClick={() => setBoxes((current) => current.filter((item) => item.id !== box.id))} aria-label={`Hapus tanda tangan di halaman ${box.page}`}><FiX /></button></li>)}</ul> : <p className="kx-note">{signature ? 'Tempel tanda tangan, lalu geser kotaknya ke posisi yang pas. Tarik sudut kanan bawah untuk mengubah ukuran.' : 'Siapkan tanda tangan lebih dulu.'}</p>}
      {fileError || error ? <p className="kx-alert" role="alert">{fileError || error}</p> : null}
      <button type="button" className="kx-btn" data-primary="true" data-block="true" disabled={busy || !signature || !boxes.length} onClick={() => void apply()}>{busy ? 'Menerapkan…' : tool.action}</button>
      <p className="kx-fine">Tanda tangan ini ditempel sebagai gambar, tanpa QR verifikasi.</p>
    </aside>
  </div>;
}
