import { jsPDF } from 'jspdf';
import autoTable, { RowInput } from 'jspdf-autotable';

export type FinanceExportSheet = {
  name: string;
  rows?: Record<string, unknown>[];
  pivot?: { row: string; col: string; val: string; order?: string } | null;
};
export type FinanceExport = { judul?: string; catatan?: string; dibuat?: string; sheets?: FinanceExportSheet[] };
export type FinancePack = 'ahu' | 'coretax' | 'bank_tender' | 'investor' | 'internal';

const packTitles: Record<FinancePack, string> = {
  ahu: 'AHU / SAK EMKM', coretax: 'Coretax', bank_tender: 'Bank / Tender', investor: 'Investor', internal: 'Internal',
};
const filenamePacks: Record<FinancePack, string> = {
  ahu: 'AHU-SAK-EMKM', coretax: 'Coretax', bank_tender: 'Bank-Tender', investor: 'Investor', internal: 'Internal',
};
const moneyKey = /(^|_)(amount|nominal|nilai|jumlah|saldo|debit|kredit|revenue|profit|hpp|total|laba|utang|aset|ekuitas|piutang|beban|pendapatan|kas|margin|selisih|biaya|tax|pajak)(_|$)/i;
const fullDate = (value: string) => value ? new Date(`${value}T00:00:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';
const currency = (value: number) => {
  const formatted = Math.abs(value).toLocaleString('id-ID', { maximumFractionDigits: 0 });
  return value < 0 ? `(Rp${formatted})` : `Rp${formatted}`;
};
const displayValue = (value: unknown, key: string) => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
  if (typeof value === 'number') return moneyKey.test(key) && !/(^|_)(id|code|year|month|count|pct|percent|urut|sequence)(_|$)/i.test(key) ? currency(value) : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value);
  if (Array.isArray(value)) return value.map(item => typeof item === 'object' ? '' : String(item)).filter(Boolean).join(', ') || '—';
  if (typeof value === 'object') return '—';
  const text = String(value);
  if (moneyKey.test(key) && /^-?\d+(?:\.\d+)?$/.test(text)) return currency(Number(text));
  return text;
};
const label = (key: string) => key.replace(/_/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
const pivotRows = (sheet: FinanceExportSheet) => {
  const source = sheet.rows ?? [];
  if (!sheet.pivot) return source;
  const p = sheet.pivot;
  const cols = [...new Set(source.map(row => String(row[p.col])))].sort();
  const groups = new Map<string, Record<string, unknown>>();
  for (const row of source) {
    const name = String(row[p.row]);
    if (!groups.has(name)) groups.set(name, { [p.row]: name });
    groups.get(name)![String(row[p.col])] = row[p.val];
  }
  return [...groups.values()].map(row => ({
    ...row,
    ...Object.fromEntries(cols.map(col => [col, row[col] ?? 0])),
    Total: cols.reduce((sum, col) => sum + Number(row[col] ?? 0), 0),
  }));
};
const isSubtotal = (row: Record<string, unknown>) => row.is_subtotal === true || row.subtotal === true || Object.entries(row).some(([key, value]) => /^(pos|label|line_label|keterangan|uraian)$/i.test(key) && /^\s*(LABA|TOTAL)\b/i.test(String(value ?? '')));
const loadLogo = async (): Promise<string | undefined> => {
  try {
    const image = new Image();
    image.src = '/assets/brand/campus-innovate-official.png';
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(image, 0, 0);
    return canvas.toDataURL('image/png');
  } catch { return undefined; }
};

export async function downloadFinancePdf(raw: FinanceExport, pack: FinancePack, from: string, to: string) {
  const sheets = (raw.sheets ?? []).map(sheet => ({ ...sheet, rows: pivotRows(sheet) }));
  const appendix = (sheet: FinanceExportSheet) => /jurnal umum|mutasi bank/i.test(sheet.name);
  const ordered = pack === 'internal' ? [...sheets.filter(sheet => !appendix(sheet)), ...sheets.filter(appendix)] : sheets;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const logo = await loadLogo();
  const navy = '#10265f';
  const orange = '#e47d32';
  const pageWidth = () => doc.internal.pageSize.getWidth();
  const pageHeight = () => doc.internal.pageSize.getHeight();
  const drawHeader = () => {
    if (logo) doc.addImage(logo, 'PNG', 13, 8, 24, 24 * (9 / 16), undefined, 'FAST');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(navy); doc.text('PT Campus Inovasi Inspirasi', logo ? 40 : 14, 14);
    doc.setDrawColor(orange); doc.setLineWidth(0.8); doc.line(14, 20, pageWidth() - 14, 20);
  };
  const drawFooter = () => {
    const page = doc.getNumberOfPages();
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(90, 102, 126);
    doc.text(`Ruang Kawan Finance · dari jurnal posted · halaman ${page}/{total_pages_count_string}`, 14, pageHeight() - 8);
  };
  drawHeader();
  doc.setFont('helvetica', 'bold'); doc.setFontSize(21); doc.setTextColor(navy);
  doc.text(packTitles[pack], 14, 34);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(43, 53, 78);
  doc.text(`Periode ${fullDate(from)} — ${fullDate(to)}`, 14, 42);
  doc.text(`Dibuat ${raw.dibuat ? new Date(raw.dibuat).toLocaleString('id-ID') : new Date().toLocaleString('id-ID')}`, 14, 48);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(navy); doc.text('Catatan paket', 14, 61);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(45, 53, 70);
  const notes = raw.catatan?.trim() || 'Data disusun dari jurnal posted sesuai paket laporan yang dipilih.';
  const noteLines = doc.splitTextToSize(notes, pageWidth() - 28);
  doc.text(noteLines, 14, 67);
  const tocY = 74 + Math.max(0, (noteLines.length - 1) * 4.5);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(navy); doc.text('Daftar isi', 14, tocY);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(43, 53, 78);
  let cursorY = tocY + 7;
  for (const [index, sheet] of ordered.entries()) {
    const item = `${String(index + 1).padStart(2, '0')}   ${sheet.name}${pack === 'internal' && appendix(sheet) ? ' · Lampiran' : ''}`;
    const lines = doc.splitTextToSize(item, pageWidth() - 35);
    doc.text(lines, 16, cursorY); cursorY += lines.length * 5 + 1;
  }
  drawFooter();
  for (const sheet of ordered) {
    const rows: Record<string, unknown>[] = sheet.rows ?? [];
    const columns = rows[0] ? Object.keys(rows[0]) : ['keterangan'];
    const wide = columns.length > 6 || (pack === 'internal' && appendix(sheet));
    const orientation = wide ? 'landscape' : 'portrait';
    doc.addPage('a4', orientation);
    const bodyRows: RowInput[] = rows.length ? rows.map(row => columns.map(key => displayValue(row[key], key))) : [['Tidak ada data pada periode ini']];
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(navy);
    doc.text(sheet.name + (pack === 'internal' && appendix(sheet) ? ' · Lampiran' : ''), 14, 31);
    const header = columns.map(label);
    autoTable(doc, {
      startY: 37,
      head: [header], body: bodyRows,
      margin: { top: 25, right: 13, bottom: 14, left: 13 },
      showHead: 'everyPage',
      styles: { font: 'helvetica', fontSize: pack === 'internal' && appendix(sheet) ? 7 : wide ? 8 : 9, cellPadding: 2.1, textColor: [31, 43, 66], overflow: 'linebreak', valign: 'middle' },
      headStyles: { fillColor: [235, 239, 249], textColor: [16, 38, 95], fontStyle: 'bold', lineColor: [210, 218, 232], lineWidth: 0.2 },
      alternateRowStyles: { fillColor: [249, 250, 253] },
      columnStyles: Object.fromEntries(columns.map((key, index) => [index, { halign: moneyKey.test(key) && !/(^|_)(id|code|year|month|count|pct|percent|urut|sequence)(_|$)/i.test(key) ? 'right' : 'left' }])),
      didParseCell: data => {
        if (isSubtotal(rows[data.row.index] ?? {})) data.cell.styles.fontStyle = 'bold';
      },
      willDrawCell: data => {
        if (data.section === 'body' && data.column.index === 0 && isSubtotal(rows[data.row.index] ?? {})) {
          doc.setDrawColor(120, 133, 160); doc.setLineWidth(0.35); doc.line(13, data.cell.y, pageWidth() - 13, data.cell.y);
        }
      },
      didDrawPage: () => { drawHeader(); drawFooter(); },
    });
  }
  doc.putTotalPages('{total_pages_count_string}');
  doc.save(`Laporan-${filenamePacks[pack]}-${from}_${to}.pdf`);
}
