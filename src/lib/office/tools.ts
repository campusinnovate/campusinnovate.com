/**
 * Alat dokumen Digital Office. Semua fungsi berjalan di browser: file tidak pernah dikirim ke server.
 * Pustaka berat dimuat saat dipakai (dynamic import) supaya halaman tetap ringan.
 */
import { pdfPlacement } from './geometry';

export type OutFile = { name: string; blob: Blob };
export type Progress = (done: number, total: number, label?: string) => void;
export type ToolResult = { files: OutFile[]; note?: string; before?: number; after?: number };
export type Box = { page: number; x: number; y: number; width: number; height: number };

const MIME = {
  pdf: 'application/pdf',
  zip: 'application/zip',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
} as const;

export const extensionOf = (name: string) => (name.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase();
export const baseName = (name: string) => name.replace(/\.[a-z0-9]+$/i, '');
export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10485760 ? 2 : 1)} MB`;
}
export function saveFile(file: OutFile) {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement('a');
  link.href = url; link.download = file.name;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
export async function zipFiles(files: OutFile[], name: string): Promise<OutFile> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  files.forEach((file) => zip.file(file.name, file.blob));
  return { name, blob: await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } }) };
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) => new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Gambar gagal dibuat. Coba kurangi resolusi.'))), type, quality));
function newCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width)); canvas.height = Math.max(1, Math.round(height));
  return canvas;
}
function friendlyPdfError(error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error);
  if (/encrypt|password/i.test(message)) return new Error('PDF ini dilindungi kata sandi. Buka kuncinya lebih dulu, lalu coba lagi.');
  if (/Invalid PDF|No PDF header|Failed to parse/i.test(message)) return new Error('File ini bukan PDF yang valid atau sudah rusak.');
  return error instanceof Error ? error : new Error(message);
}

async function loadPdfjs() {
  const lib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  lib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
  return lib;
}
/** Membuka PDF dan memanggil `each` untuk tiap halaman secara berurutan. */
async function eachPdfPage(data: ArrayBuffer, each: (page: import('pdfjs-dist/legacy/build/pdf.mjs').PDFPageProxy, index: number, total: number) => Promise<void>) {
  const lib = await loadPdfjs();
  const task = lib.getDocument({ data: data.slice(0) });
  try {
    const pdf = await task.promise;
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const page = await pdf.getPage(index);
      await each(page, index, pdf.numPages);
      page.cleanup();
      await pause();
    }
  } catch (error) { throw friendlyPdfError(error); }
  finally { void task.destroy(); }
}
async function renderPage(page: import('pdfjs-dist/legacy/build/pdf.mjs').PDFPageProxy, scale: number, background = '#ffffff') {
  const viewport = page.getViewport({ scale });
  // Batasi ukuran kanvas agar tidak melewati batas memori browser (terutama Safari).
  const limit = Math.min(1, Math.sqrt(16_000_000 / (viewport.width * viewport.height)));
  const fitted = limit < 1 ? page.getViewport({ scale: scale * limit }) : viewport;
  const canvas = newCanvas(fitted.width, fitted.height);
  const context = canvas.getContext('2d')!;
  context.fillStyle = background; context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: context, viewport: fitted }).promise;
  return canvas;
}
export async function pdfPageCount(file: File) {
  const { PDFDocument } = await import('pdf-lib');
  try { return (await PDFDocument.load(await file.arrayBuffer())).getPageCount(); } catch (error) { throw friendlyPdfError(error); }
}

/* ------------------------------------------------------------------ PDF */

export type CompressLevel = 'ringan' | 'seimbang' | 'kuat';
const compressPreset: Record<Exclude<CompressLevel, 'ringan'>, { dpi: number; quality: number }> = { seimbang: { dpi: 144, quality: 0.72 }, kuat: { dpi: 100, quality: 0.55 } };

export async function compressPdf(file: File, level: CompressLevel, progress: Progress): Promise<ToolResult> {
  const { PDFDocument } = await import('pdf-lib');
  const source = await file.arrayBuffer();
  let bytes: Uint8Array;
  if (level === 'ringan') {
    progress(0, 1, 'Menata ulang struktur PDF');
    try { bytes = await (await PDFDocument.load(source)).save({ useObjectStreams: true }); } catch (error) { throw friendlyPdfError(error); }
  } else {
    const preset = compressPreset[level];
    const output = await PDFDocument.create();
    await eachPdfPage(source, async (page, index, total) => {
      progress(index - 1, total, `Memproses halaman ${index} dari ${total}`);
      const size = page.getViewport({ scale: 1 });
      const canvas = await renderPage(page, preset.dpi / 72);
      const image = await output.embedJpg(await (await toBlob(canvas, 'image/jpeg', preset.quality)).arrayBuffer());
      output.addPage([size.width, size.height]).drawImage(image, { x: 0, y: 0, width: size.width, height: size.height });
      canvas.width = 0;
    });
    bytes = await output.save({ useObjectStreams: true });
  }
  progress(1, 1);
  if (bytes.byteLength >= source.byteLength) {
    return { files: [{ name: file.name, blob: new Blob([source], { type: MIME.pdf }) }], before: source.byteLength, after: source.byteLength, note: level === 'ringan' ? 'PDF ini sudah ringkas. Coba tingkat Seimbang atau Kuat untuk hasil lebih kecil.' : 'PDF ini sudah lebih kecil daripada hasil kompresi, jadi file asli dipertahankan.' };
  }
  return { files: [{ name: `${baseName(file.name)}-kompres.pdf`, blob: new Blob([bytes as BlobPart], { type: MIME.pdf }) }], before: source.byteLength, after: bytes.byteLength, note: level === 'ringan' ? undefined : 'Halaman disimpan sebagai gambar, jadi teks di hasil ini tidak bisa diseleksi atau dicari.' };
}

export async function mergePdf(files: File[], progress: Progress): Promise<ToolResult> {
  const { PDFDocument } = await import('pdf-lib');
  const output = await PDFDocument.create();
  for (let index = 0; index < files.length; index += 1) {
    progress(index, files.length, `Menggabungkan ${files[index].name}`);
    try {
      const source = await PDFDocument.load(await files[index].arrayBuffer());
      (await output.copyPages(source, source.getPageIndices())).forEach((page) => output.addPage(page));
    } catch (error) { throw new Error(`${files[index].name}: ${friendlyPdfError(error).message}`); }
    await pause();
  }
  const bytes = await output.save({ useObjectStreams: true });
  progress(1, 1);
  return { files: [{ name: `${baseName(files[0].name)}-gabungan.pdf`, blob: new Blob([bytes as BlobPart], { type: MIME.pdf }) }], note: `${output.getPageCount()} halaman dari ${files.length} file.` };
}

export type ImageFormat = 'png' | 'jpg';
export async function pdfToImages(file: File, options: { format: ImageFormat; dpi: number }, progress: Progress): Promise<ToolResult> {
  const files: OutFile[] = [];
  const name = baseName(file.name);
  await eachPdfPage(await file.arrayBuffer(), async (page, index, total) => {
    progress(index - 1, total, `Merender halaman ${index} dari ${total}`);
    const canvas = await renderPage(page, options.dpi / 72);
    const blob = await toBlob(canvas, options.format === 'png' ? 'image/png' : 'image/jpeg', 0.9);
    files.push({ name: `${name}-hal-${String(index).padStart(String(total).length, '0')}.${options.format}`, blob });
    canvas.width = 0;
  });
  progress(1, 1);
  return { files };
}

export type PageSetup = { size: 'a4' | 'letter' | 'fit'; orientation: 'auto' | 'portrait' | 'landscape'; margin: number };
const paper = { a4: [595.28, 841.89], letter: [612, 792] } as const;
export async function imagesToPdf(files: File[], setup: PageSetup, progress: Progress): Promise<ToolResult> {
  const { PDFDocument } = await import('pdf-lib');
  const output = await PDFDocument.create();
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    progress(index, files.length, `Menambahkan ${file.name}`);
    let bitmap: ImageBitmap;
    try { bitmap = await createImageBitmap(file); } catch { throw new Error(`${file.name} tidak dapat dibaca sebagai gambar.`); }
    const keepPng = file.type === 'image/png';
    const canvas = newCanvas(bitmap.width, bitmap.height);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
    bitmap.close();
    const encoded = await (await toBlob(canvas, keepPng ? 'image/png' : 'image/jpeg', 0.92)).arrayBuffer();
    const image = keepPng ? await output.embedPng(encoded) : await output.embedJpg(encoded);
    const landscape = setup.orientation === 'landscape' || (setup.orientation === 'auto' && image.width > image.height);
    const margin = setup.size === 'fit' ? 0 : setup.margin;
    const [shortSide, longSide] = setup.size === 'fit' ? [0, 0] : paper[setup.size];
    const pageWidth = setup.size === 'fit' ? image.width * 0.75 : landscape ? longSide : shortSide;
    const pageHeight = setup.size === 'fit' ? image.height * 0.75 : landscape ? shortSide : longSide;
    const scale = Math.min((pageWidth - margin * 2) / image.width, (pageHeight - margin * 2) / image.height);
    const width = image.width * scale, height = image.height * scale;
    output.addPage([pageWidth, pageHeight]).drawImage(image, { x: (pageWidth - width) / 2, y: (pageHeight - height) / 2, width, height });
    canvas.width = 0;
    await pause();
  }
  const bytes = await output.save({ useObjectStreams: true });
  progress(1, 1);
  return { files: [{ name: `${baseName(files[0].name)}.pdf`, blob: new Blob([bytes as BlobPart], { type: MIME.pdf }) }], note: `${files.length} gambar menjadi ${files.length} halaman.` };
}

export async function signPdf(file: File, signaturePng: ArrayBuffer, boxes: Box[]): Promise<ToolResult> {
  const { PDFDocument, degrees } = await import('pdf-lib');
  let pdf: import('pdf-lib').PDFDocument;
  try { pdf = await PDFDocument.load(await file.arrayBuffer()); } catch (error) { throw friendlyPdfError(error); }
  const image = await pdf.embedPng(signaturePng);
  for (const box of boxes) {
    const page = pdf.getPage(box.page - 1);
    const size = page.getSize();
    const rotation = page.getRotation().angle;
    const place = pdfPlacement(box, size.width, size.height, rotation);
    // Jaga proporsi tanda tangan di dalam kotak yang dipilih.
    const fit = Math.min(place.width / image.width, place.height / image.height);
    const width = image.width * fit, height = image.height * fit;
    const dx = (place.width - width) / 2, dy = (place.height - height) / 2;
    const angle = (place.rotate * Math.PI) / 180;
    page.drawImage(image, { x: place.x + dx * Math.cos(angle) - dy * Math.sin(angle), y: place.y + dx * Math.sin(angle) + dy * Math.cos(angle), width, height, rotate: degrees(place.rotate) });
  }
  const bytes = await pdf.save();
  return { files: [{ name: `${baseName(file.name)}-ditandatangani.pdf`, blob: new Blob([bytes as BlobPart], { type: MIME.pdf }) }], note: `Tanda tangan ditempatkan di ${boxes.length} posisi.` };
}

/* ------------------------------------------------------------------ PDF → Word */

type Line = { y: number; x: number; end: number; size: number; text: string };
function linesOf(items: unknown[]): Line[] {
  const rows: { y: number; size: number; parts: { x: number; end: number; text: string }[] }[] = [];
  for (const raw of items) {
    const item = raw as { str?: string; transform?: number[]; width?: number; height?: number };
    if (!item.str || !item.transform || !item.str.trim()) continue;
    const size = Math.abs(item.transform[3]) || item.height || 10;
    const y = item.transform[5], x = item.transform[4];
    let row = rows.find((candidate) => Math.abs(candidate.y - y) <= Math.max(2, size * 0.35));
    if (!row) { row = { y, size, parts: [] }; rows.push(row); }
    row.size = Math.max(row.size, size);
    row.parts.push({ x, end: x + (item.width ?? 0), text: item.str });
  }
  return rows.sort((a, b) => b.y - a.y).map((row) => {
    const parts = row.parts.sort((a, b) => a.x - b.x);
    let text = '';
    parts.forEach((part, index) => {
      const gap = index ? part.x - parts[index - 1].end : 0;
      text += (index && gap > row.size * 0.18 && !text.endsWith(' ') && !part.text.startsWith(' ') ? ' ' : '') + part.text;
    });
    return { y: row.y, x: parts[0].x, end: parts[parts.length - 1].end, size: row.size, text: text.replace(/\s+/g, ' ').trim() };
  }).filter((line) => line.text);
}

export async function pdfToWord(file: File, mode: 'teks' | 'tampilan', progress: Progress): Promise<ToolResult> {
  const docx = await import('docx');
  const source = await file.arrayBuffer();
  const sections: import('docx').ISectionOptions[] = [];
  let characters = 0;
  await eachPdfPage(source, async (page, index, total) => {
    progress(index - 1, total, `Membaca halaman ${index} dari ${total}`);
    const size = page.getViewport({ scale: 1 });
    const twip = (points: number) => Math.round(points * 20);
    if (mode === 'tampilan') {
      const canvas = await renderPage(page, 150 / 72);
      const data = await (await toBlob(canvas, 'image/jpeg', 0.88)).arrayBuffer();
      canvas.width = 0;
      sections.push({
        properties: { page: { size: { width: twip(size.width), height: twip(size.height) }, margin: { top: 0, right: 0, bottom: 0, left: 0 } } },
        children: [new docx.Paragraph({ spacing: { before: 0, after: 0 }, children: [new docx.ImageRun({ type: 'jpg', data, transformation: { width: size.width * (96 / 72), height: size.height * (96 / 72) - 2 } })] })],
      });
      return;
    }
    const lines = linesOf((await page.getTextContent()).items);
    const sizes = lines.map((line) => line.size).sort((a, b) => a - b);
    const body = sizes[Math.floor(sizes.length / 2)] || 11;
    const left = Math.min(...lines.map((line) => line.x), size.width);
    const right = Math.max(...lines.map((line) => line.end), left + 1);
    const paragraphs: import('docx').Paragraph[] = [];
    let current: Line[] = [];
    const flush = () => {
      if (!current.length) return;
      const first = current[0];
      const text = current.map((line) => line.text).join(' ');
      characters += text.length;
      const heading = first.size >= body * 1.25 && text.length < 140;
      paragraphs.push(new docx.Paragraph({
        spacing: { after: heading ? 160 : 120 },
        indent: first.x - left > 14 && !heading ? { left: twip(Math.min(first.x - left, 144)) } : undefined,
        children: [new docx.TextRun({ text, size: Math.max(16, Math.min(56, Math.round(first.size * 2))), bold: heading })],
      }));
      current = [];
    };
    lines.forEach((line, position) => {
      const previous = lines[position - 1];
      const listItem = /^([•\-–▪◦*]|\d{1,2}[.)]|[a-z][.)])\s/i.test(line.text);
      // Baris sebelumnya yang berhenti jauh sebelum tepi kanan menandakan akhir paragraf (alamat, judul, butir daftar).
      const previousFull = previous ? previous.end - left >= (right - left) * 0.8 : false;
      const breakBefore = !previous || listItem || !previousFull || Math.abs(line.size - previous.size) > 0.6 || previous.y - line.y > previous.size * 2.1 || line.x - previous.x > previous.size * 1.5;
      if (breakBefore) flush();
      current.push(line);
    });
    flush();
    sections.push({
      properties: { page: { size: { width: twip(size.width), height: twip(size.height) }, margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 } } },
      children: paragraphs.length ? paragraphs : [new docx.Paragraph({ children: [] })],
    });
  });
  if (mode === 'teks' && characters < 20) throw new Error('Tidak ada teks yang bisa diambil. PDF ini kemungkinan hasil pindai; gunakan mode "Tampilan persis".');
  const blob = await docx.Packer.toBlob(new docx.Document({ creator: 'Ruang Kawan Digital Office', sections }));
  progress(1, 1);
  return { files: [{ name: `${baseName(file.name)}.docx`, blob }], note: mode === 'teks' ? 'Teks bisa diedit. Tabel, gambar, dan tata letak kompleks tidak ikut tersalin.' : 'Tiap halaman disisipkan sebagai gambar agar tampilannya sama persis. Teks tidak bisa diedit.' };
}

/* ------------------------------------------------------------------ Word → PDF / gambar */

/** Merender .docx ke kanvas per halaman di dalam iframe terpisah supaya gaya situs tidak ikut tercampur. */
async function renderDocxPages(file: File, scale: number, progress: Progress): Promise<{ canvases: HTMLCanvasElement[]; widthPx: number; heightPx: number }> {
  if (extensionOf(file.name) === 'doc') throw new Error('Format .doc lama belum didukung. Buka di Word lalu simpan sebagai .docx.');
  const [{ renderAsync }, { default: html2canvas }] = await Promise.all([import('docx-preview'), import('html2canvas-pro')]);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1200px;height:1600px;border:0;visibility:hidden';
  document.body.appendChild(frame);
  try {
    const inner = frame.contentDocument!;
    inner.open(); inner.write('<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff}.docx-wrapper{background:#fff!important;padding:0!important;display:block!important}.docx-wrapper>section.docx{box-shadow:none!important;margin:0!important}</style></head><body><div id="root"></div></body></html>'); inner.close();
    progress(0, 1, 'Membaca dokumen Word');
    try {
      await renderAsync(await file.arrayBuffer(), inner.getElementById('root')!, inner.head, { inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: false, useBase64URL: true, renderHeaders: true, renderFooters: true, renderFootnotes: true, experimental: true });
    } catch { throw new Error('Dokumen Word tidak dapat dibaca. Pastikan file berformat .docx dan tidak rusak.'); }
    await (inner as Document & { fonts?: FontFaceSet }).fonts?.ready;
    await new Promise((resolve) => setTimeout(resolve, 120));
    const pages = Array.from(inner.querySelectorAll<HTMLElement>('section.docx'));
    if (!pages.length) throw new Error('Dokumen Word ini kosong.');
    const canvases: HTMLCanvasElement[] = [];
    let widthPx = 794, heightPx = 1123;
    for (let index = 0; index < pages.length; index += 1) {
      progress(index, pages.length, `Merender bagian ${index + 1} dari ${pages.length}`);
      const section = pages[index];
      const style = inner.defaultView!.getComputedStyle(section);
      widthPx = section.offsetWidth || widthPx;
      heightPx = parseFloat(style.minHeight) || heightPx;
      const canvas = await html2canvas(section, { scale, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: section.scrollWidth });
      // Bagian yang lebih panjang dari satu halaman dipotong per tinggi halaman.
      const slice = Math.round(heightPx * scale);
      if (canvas.height <= slice + 2) { canvases.push(canvas); continue; }
      const top = Math.round((parseFloat(style.paddingTop) || 0) * scale), bottom = Math.round((parseFloat(style.paddingBottom) || 0) * scale);
      const room = Math.max(slice * 0.4, slice - top - bottom);
      const source = canvas.getContext('2d', { willReadFrequently: true })!;
      const end = canvas.height - bottom;
      let from = top;
      while (from < end - 2) {
        let cut = Math.min(end, Math.round(from + room));
        if (cut < end) cut = blankRowAbove(source, canvas.width, cut, Math.round(room * 0.12));
        const piece = newCanvas(canvas.width, slice);
        const context = piece.getContext('2d')!;
        context.fillStyle = '#ffffff'; context.fillRect(0, 0, piece.width, piece.height);
        context.drawImage(canvas, 0, from, canvas.width, cut - from, 0, top, canvas.width, cut - from);
        canvases.push(piece);
        from = cut;
        await pause();
      }
      canvas.width = 0;
    }
    return { canvases, widthPx, heightPx };
  } finally { frame.remove(); }
}

/** Mencari baris kosong terdekat di atas `cut` supaya potongan halaman tidak membelah baris teks. */
function blankRowAbove(context: CanvasRenderingContext2D, width: number, cut: number, reach: number) {
  const start = Math.max(0, cut - reach);
  const { data } = context.getImageData(0, start, width, cut - start);
  for (let row = cut - start - 1; row >= 0; row -= 1) {
    let blank = true;
    // Tepi kiri dan kanan dilewati: di sana bisa ada garis batas halaman.
    for (let column = Math.round(width * 0.04); column < width * 0.96; column += 3) {
      const offset = (row * width + column) * 4;
      if (data[offset] < 244 || data[offset + 1] < 244 || data[offset + 2] < 244) { blank = false; break; }
    }
    if (blank) return start + row;
  }
  return cut;
}

const wordNote = 'Tampilan mengikuti penyusun dokumen di browser. Font yang tidak terpasang di perangkat ini diganti font serupa, jadi pemenggalan halaman bisa sedikit berbeda dari Microsoft Word.';
export async function wordToPdf(file: File, progress: Progress): Promise<ToolResult> {
  const { PDFDocument } = await import('pdf-lib');
  const { canvases, widthPx, heightPx } = await renderDocxPages(file, 2, progress);
  const output = await PDFDocument.create();
  const width = widthPx * 0.75, height = heightPx * 0.75;
  for (const canvas of canvases) {
    const image = await output.embedJpg(await (await toBlob(canvas, 'image/jpeg', 0.9)).arrayBuffer());
    output.addPage([width, height]).drawImage(image, { x: 0, y: height - (canvas.height / canvas.width) * width, width, height: (canvas.height / canvas.width) * width });
    canvas.width = 0;
  }
  const bytes = await output.save({ useObjectStreams: true });
  progress(1, 1);
  return { files: [{ name: `${baseName(file.name)}.pdf`, blob: new Blob([bytes as BlobPart], { type: MIME.pdf }) }], note: `${canvases.length} halaman. ${wordNote}` };
}
export async function wordToImages(file: File, format: ImageFormat, progress: Progress): Promise<ToolResult> {
  const { canvases } = await renderDocxPages(file, 2, progress);
  const name = baseName(file.name);
  const files: OutFile[] = [];
  for (let index = 0; index < canvases.length; index += 1) {
    files.push({ name: `${name}-hal-${String(index + 1).padStart(String(canvases.length).length, '0')}.${format}`, blob: await toBlob(canvases[index], format === 'png' ? 'image/png' : 'image/jpeg', 0.9) });
    canvases[index].width = 0;
  }
  progress(1, 1);
  return { files, note: wordNote };
}

/* ------------------------------------------------------------------ Kompres Word / Excel / PowerPoint */

function isOpaque(context: CanvasRenderingContext2D, width: number, height: number) {
  const { data } = context.getImageData(0, 0, width, height);
  for (let index = 3; index < data.length; index += 4) if (data[index] < 250) return false;
  return true;
}

export type OfficeLevel = 'ringan' | 'seimbang' | 'kuat';
const officePreset: Record<OfficeLevel, { edge: number; quality: number }> = { ringan: { edge: 2400, quality: 0.85 }, seimbang: { edge: 1600, quality: 0.72 }, kuat: { edge: 1100, quality: 0.58 } };
export async function compressOffice(file: File, level: OfficeLevel, progress: Progress): Promise<ToolResult> {
  const extension = extensionOf(file.name);
  if (['doc', 'xls', 'ppt'].includes(extension)) throw new Error(`Format .${extension} lama belum didukung. Simpan ulang sebagai .${extension}x dari aplikasi Office, lalu coba lagi.`);
  if (!['docx', 'xlsx', 'pptx'].includes(extension)) throw new Error('Gunakan file Word (.docx), Excel (.xlsx), atau PowerPoint (.pptx).');
  const JSZip = (await import('jszip')).default;
  const preset = officePreset[level];
  let zip: import('jszip');
  try { zip = await JSZip.loadAsync(await file.arrayBuffer()); } catch { throw new Error('File tidak dapat dibuka. Pastikan file tidak rusak dan tidak dilindungi kata sandi.'); }
  const media = Object.values(zip.files).filter((entry) => !entry.dir && /\/media\/[^/]+\.(jpe?g|png)$/i.test(entry.name));
  let shrunk = 0;
  const renames: [string, string][] = [];
  for (let index = 0; index < media.length; index += 1) {
    const entry = media[index];
    progress(index, media.length + 1, `Mengecilkan gambar ${index + 1} dari ${media.length}`);
    const original = await entry.async('uint8array');
    const png = /\.png$/i.test(entry.name);
    try {
      const bitmap = await createImageBitmap(new Blob([original as BlobPart], { type: png ? 'image/png' : 'image/jpeg' }));
      const ratio = Math.min(1, preset.edge / Math.max(bitmap.width, bitmap.height));
      const canvas = newCanvas(bitmap.width * ratio, bitmap.height * ratio);
      const context = canvas.getContext('2d', { willReadFrequently: true })!;
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      // PNG tanpa area transparan (foto, tangkapan layar) jauh lebih kecil sebagai JPEG.
      const toJpeg = png && level !== 'ringan' && isOpaque(context, canvas.width, canvas.height);
      if (png && !toJpeg && ratio === 1) { canvas.width = 0; continue; }
      const encoded = new Uint8Array(await (await toBlob(canvas, png && !toJpeg ? 'image/png' : 'image/jpeg', preset.quality)).arrayBuffer());
      canvas.width = 0;
      if (encoded.byteLength >= original.byteLength * 0.95) continue;
      if (toJpeg) {
        const renamed = entry.name.replace(/\.png$/i, '.jpeg');
        if (zip.file(renamed)) continue;
        zip.remove(entry.name); zip.file(renamed, encoded);
        renames.push([entry.name.split('/').pop()!, renamed.split('/').pop()!]);
      } else zip.file(entry.name, encoded);
      shrunk += 1;
    } catch { /* gambar yang tidak bisa dibaca browser dibiarkan apa adanya */ }
    await pause();
  }
  progress(media.length, media.length + 1, 'Menyusun ulang file');
  if (renames.length) {
    // Perbarui rujukan ke gambar yang berganti ekstensi dan daftarkan tipe JPEG.
    for (const part of Object.values(zip.files).filter((entry) => !entry.dir && /\.rels$/i.test(entry.name))) {
      let xml = await part.async('string');
      const before = xml;
      for (const [from, to] of renames) xml = xml.split(`media/${from}"`).join(`media/${to}"`);
      if (xml !== before) zip.file(part.name, xml);
    }
    const types = zip.file('[Content_Types].xml');
    if (types) {
      const xml = await types.async('string');
      if (!/Extension="jpeg"/i.test(xml)) zip.file('[Content_Types].xml', xml.replace(/(<Types[^>]*>)/, '$1<Default Extension="jpeg" ContentType="image/jpeg"/>'));
    }
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 9 }, mimeType: MIME[extension as 'docx' | 'xlsx' | 'pptx'] });
  progress(1, 1);
  if (blob.size >= file.size) return { files: [{ name: file.name, blob: file }], before: file.size, after: file.size, note: 'File ini sudah ringkas, jadi file asli dipertahankan.' };
  return { files: [{ name: `${baseName(file.name)}-kompres.${extension}`, blob }], before: file.size, after: blob.size, note: media.length ? `${shrunk} dari ${media.length} gambar diperkecil. Isi teks, rumus, dan tata letak tidak diubah.` : 'Tidak ada gambar di dalam file; hanya pemampatan arsip yang dioptimalkan.' };
}
