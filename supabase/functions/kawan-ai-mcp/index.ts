// Server MCP untuk aplikasi Kawan AI. Autentikasi memakai kunci akses pribadi (Bearer rk_…);
// seluruh logika dan pemeriksaan izin ada di fungsi database public.kawan_ai_execute.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
const text = { type: 'string' } as const;
const tool = (name: string, description: string, properties: Record<string, unknown> = {}, required: string[] = [], readOnly = false) =>
  ({ name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false }, annotations: { readOnlyHint: readOnly } });
const tanggal = { type: 'string', description: 'Tanggal format YYYY-MM-DD. Kosongkan untuk hari ini.' };
const periode = { type: 'string', description: 'Nama periode KPI, misalnya "Januari 2027". Kosongkan untuk periode berjalan.' };
const tools = [
  tool('profil', 'Nama pemilik akun Ruang Kawan yang tersambung dan tanggal hari ini (WIB).', {}, [], true),
  tool('daftar_todo', 'Daftar to-do pribadi di My Activity Ruang Kawan.', { dari: tanggal, sampai: tanggal, termasuk_selesai: { type: 'boolean' } }, [], true),
  tool('tambah_todo', 'Menambah to-do pribadi ke My Activity Ruang Kawan.', { judul: text, tanggal, prioritas: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] }, detail: text }, ['judul']),
  tool('selesaikan_todo', 'Menandai satu to-do sebagai selesai. Ambil id dari daftar_todo.', { id: text }, ['id']),
  tool('daftar_agenda', 'Daftar agenda/jadwal pribadi di Ruang Kawan (default 14 hari ke depan).', { dari: tanggal, sampai: tanggal }, [], true),
  tool('tambah_agenda', 'Menambah agenda/jadwal ke kalender My Activity Ruang Kawan. Jam memakai WIB.', { judul: text, tanggal, jam_mulai: { type: 'string', description: 'HH:MM' }, jam_selesai: { type: 'string', description: 'HH:MM. Kosongkan untuk 1 jam.' }, jenis: { type: 'string', description: 'Misalnya Meeting, Call, Deep Work.' }, detail: text }, ['judul', 'jam_mulai']),
  tool('daftar_catatan', 'Daftar catatan pribadi terbaru di Ruang Kawan.', {}, [], true),
  tool('tambah_catatan', 'Menambah catatan pribadi ke Ruang Kawan.', { judul: text, isi: text }, ['isi']),
  tool('daftar_kpi', 'Daftar item "KPI saya" beserta target, aktual, dan skor. Tanpa periode: periode yang sedang berjalan.', { periode }, [], true),
  tool('tambah_kpi', 'Menambah item ke "KPI saya" pada periode berjalan (atau periode yang disebut).', { nama: text, target: { type: 'number', description: 'Target, lebih besar dari nol.' }, satuan: text, rumus: { type: 'string', enum: ['higher_better', 'percentage', 'milestone_progress', 'binary'] }, periode }, ['nama', 'target']),
  tool('ubah_target_kpi', 'Mengubah target satu item KPI milik sendiri. Ambil id dari daftar_kpi.', { id: text, target: { type: 'number' }, alasan: text }, ['id', 'target']),
  tool('hapus_kpi', 'Menghapus satu item KPI milik sendiri beserta pembaruan mingguannya. Ambil id dari daftar_kpi. Tidak dapat dibatalkan.', { id: text, alasan: text }, ['id']),
];
const kpiTools = ['daftar_kpi', 'tambah_kpi', 'ubah_target_kpi', 'hapus_kpi'];
const json = (body: unknown, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Gunakan POST (MCP Streamable HTTP).' }, 405);
  const key = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!key.startsWith('rk_')) return json({ error: 'Kunci akses Kawan AI diperlukan.' }, 401);
  let message: { jsonrpc?: string; id?: unknown; method?: string; params?: Record<string, unknown> };
  try { message = await req.json(); } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON tidak valid.' } }, 400); }
  const reply = (result: unknown) => json({ jsonrpc: '2.0', id: message.id ?? null, result });
  const fail = (code: number, text: string) => json({ jsonrpc: '2.0', id: message.id ?? null, error: { code, message: text } });
  if (message.id === undefined) return json(null, 202); // notifikasi, tidak perlu balasan

  if (message.method === 'initialize') {
    const check = await db.rpc('kawan_ai_execute', { p_key: key, p_tool: 'profil', p_args: {} });
    if (check.error) return json({ error: 'Kunci akses Kawan AI tidak berlaku.' }, 401);
    return reply({ protocolVersion: typeof message.params?.protocolVersion === 'string' ? message.params.protocolVersion : '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'ruang-kawan', version: '1.1.0' },
      instructions: 'Data pribadi pengguna di Ruang Kawan Campus Innovate: to-do, agenda, catatan, dan KPI saya. Jam memakai WIB.' });
  }
  if (message.method === 'ping') return reply({});
  if (message.method === 'tools/list') return reply({ tools });
  if (message.method === 'tools/call') {
    const name = String(message.params?.name ?? '');
    if (!tools.some((item) => item.name === name)) return fail(-32602, `Alat "${name}" tidak dikenal.`);
    const result = await db.rpc(kpiTools.includes(name) ? 'kawan_ai_kpi' : 'kawan_ai_execute', { p_key: key, p_tool: name, p_args: message.params?.arguments ?? {} });
    if (result.error) {
      if (result.error.code === '28000') return json({ error: result.error.message }, 401);
      const known = ['42501', '22023', '22007', '22008', '22P02'].includes(result.error.code ?? '');
      if (!known) console.error('kawan_ai', name, result.error);
      return reply({ isError: true, content: [{ type: 'text', text: known ? result.error.message : 'Ruang Kawan belum dapat memproses permintaan ini.' }] });
    }
    return reply({ content: [{ type: 'text', text: JSON.stringify(result.data) }] });
  }
  return fail(-32601, 'Metode tidak didukung.');
});
