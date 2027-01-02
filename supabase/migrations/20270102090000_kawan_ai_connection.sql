-- Sambungan aplikasi Kawan AI ke Ruang Kawan.
-- Setiap anggota membuat satu kunci akses pribadi. Kunci hanya disimpan sebagai hash, dan setiap
-- tindakan dijalankan dengan hak akses anggota pemilik kunci (pemeriksaan izin yang sama dengan situs).
create table if not exists public.kawan_ai_keys (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships(id) on delete cascade,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists kawan_ai_keys_membership_idx on public.kawan_ai_keys (membership_id) where revoked_at is null;
alter table public.kawan_ai_keys enable row level security;
revoke all on public.kawan_ai_keys from anon, authenticated;

create or replace function public.kawan_ai_key_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((
    select jsonb_build_object('connected', true, 'created_at', k.created_at, 'last_used_at', k.last_used_at)
    from public.kawan_ai_keys k
    where k.membership_id = public.current_membership_id() and k.revoked_at is null
    order by k.created_at desc limit 1
  ), jsonb_build_object('connected', false));
$$;

create or replace function public.kawan_ai_create_key() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_member uuid := public.current_membership_id();
  v_key text;
begin
  if v_member is null then raise exception 'Keanggotaan aktif diperlukan.' using errcode = '42501'; end if;
  update public.kawan_ai_keys set revoked_at = now() where membership_id = v_member and revoked_at is null;
  v_key := 'rk_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.kawan_ai_keys (membership_id, key_hash) values (v_member, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'));
  return v_key;
end;
$$;

create or replace function public.kawan_ai_revoke_key() returns void
language sql security definer set search_path = public as $$
  update public.kawan_ai_keys set revoked_at = now()
  where membership_id = public.current_membership_id() and revoked_at is null;
$$;

create or replace function public.kawan_ai_execute(p_key text, p_tool text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_key_id uuid; v_member uuid; v_user uuid; v_name text; v_source uuid;
  v_title text := nullif(btrim(coalesce(p_args->>'judul', '')), '');
  v_date date; v_start timestamptz; v_end timestamptz; v_id uuid; v_priority text;
begin
  select k.id, m.id, m.user_id, m.full_name into v_key_id, v_member, v_user, v_name
  from public.kawan_ai_keys k join public.memberships m on m.id = k.membership_id
  where k.key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')
    and k.revoked_at is null and m.status = 'active' and m.user_id is not null;
  if v_member is null then raise exception 'Kunci akses Kawan AI tidak berlaku.' using errcode = '28000'; end if;
  update public.kawan_ai_keys set last_used_at = now() where id = v_key_id;

  -- Mulai dari sini semua pemeriksaan izin memakai identitas pemilik kunci.
  perform set_config('request.jwt.claim.sub', v_user::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated')::text, true);

  if p_tool = 'profil' then
    return jsonb_build_object('nama', v_name, 'tanggal_hari_ini', (now() at time zone 'Asia/Jakarta')::date);
  end if;

  if p_tool in ('daftar_todo', 'daftar_agenda', 'tambah_todo', 'tambah_agenda', 'selesaikan_todo') then
    if not public.current_user_has_permission('activity.view_self') and not public.current_user_has_permission('activity.manage_self') then
      raise exception 'Akun ini tidak punya akses My Activity.' using errcode = '42501';
    end if;
  end if;

  if p_tool = 'daftar_todo' then
    return coalesce((select jsonb_agg(x order by x->>'tanggal', x->>'judul') from (
      select jsonb_build_object('id', a.id, 'judul', a.title, 'tanggal', a.activity_date, 'status', a.status, 'prioritas', a.priority, 'detail', a.detail) x
      from public.activities a
      where a.owner_membership_id = v_member and a.start_at is null and coalesce(a.custom_data->>'workspace_kind', '') <> 'agenda'
        and (case when coalesce((p_args->>'termasuk_selesai')::boolean, false) then true else a.status <> 'done' end)
        and a.activity_date between coalesce((p_args->>'dari')::date, (now() at time zone 'Asia/Jakarta')::date - 30)
                                and coalesce((p_args->>'sampai')::date, (now() at time zone 'Asia/Jakarta')::date + 30)
      order by a.activity_date limit 100) t), '[]'::jsonb);
  end if;

  if p_tool = 'daftar_agenda' then
    return coalesce((select jsonb_agg(x order by x->>'mulai') from (
      select jsonb_build_object('id', a.id, 'judul', a.title, 'tanggal', a.activity_date,
        'mulai', to_char(a.start_at at time zone 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI'),
        'selesai', to_char(a.end_at at time zone 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI'), 'jenis', a.activity_type, 'detail', a.detail) x
      from public.activities a
      where a.owner_membership_id = v_member and (a.start_at is not null or a.custom_data->>'workspace_kind' = 'agenda')
        and a.activity_date between coalesce((p_args->>'dari')::date, (now() at time zone 'Asia/Jakarta')::date)
                                and coalesce((p_args->>'sampai')::date, (now() at time zone 'Asia/Jakarta')::date + 14)
      order by a.start_at limit 100) t), '[]'::jsonb);
  end if;

  if p_tool in ('tambah_todo', 'tambah_agenda') then
    if v_title is null or char_length(v_title) > 180 then raise exception 'Judul wajib diisi, paling panjang 180 karakter.' using errcode = '22023'; end if;
    select id into v_source from public.work_sources where key = 'manual_activity' and is_active limit 1;
    if v_source is null or not public.current_user_has_permission('activity.manage_self') or not public.can_access_work_source(v_source) then
      raise exception 'Akun ini tidak diizinkan menambah aktivitas.' using errcode = '42501';
    end if;
    v_date := coalesce((p_args->>'tanggal')::date, (now() at time zone 'Asia/Jakarta')::date);
    v_priority := coalesce(nullif(p_args->>'prioritas', ''), 'medium');
    if v_priority not in ('low', 'medium', 'high', 'urgent') then raise exception 'Prioritas harus low, medium, high, atau urgent.' using errcode = '22023'; end if;
    if p_tool = 'tambah_agenda' then
      if nullif(p_args->>'jam_mulai', '') is null then raise exception 'jam_mulai wajib diisi (format HH:MM).' using errcode = '22023'; end if;
      v_start := (v_date::text || ' ' || (p_args->>'jam_mulai'))::timestamp at time zone 'Asia/Jakarta';
      v_end := case when nullif(p_args->>'jam_selesai', '') is null then v_start + interval '1 hour'
                    else (v_date::text || ' ' || (p_args->>'jam_selesai'))::timestamp at time zone 'Asia/Jakarta' end;
      if v_end <= v_start then raise exception 'Jam selesai harus lebih akhir dari jam mulai.' using errcode = '22023'; end if;
    end if;
    insert into public.activities (owner_membership_id, source_id, title, activity_date, start_at, end_at, activity_type, status, progress, priority, detail, custom_data, created_by, updated_by)
    values (v_member, v_source, v_title, v_date, v_start, v_end,
      case when p_tool = 'tambah_agenda' then coalesce(nullif(btrim(p_args->>'jenis'), ''), 'Meeting') end,
      'not_started', 0, v_priority, nullif(btrim(coalesce(p_args->>'detail', '')), ''),
      jsonb_build_object('workspace_kind', case when p_tool = 'tambah_agenda' then 'agenda' else 'todo' end, 'dibuat_lewat', 'kawan_ai'), v_user, v_user)
    returning id into v_id;
    return jsonb_build_object('tersimpan', true, 'id', v_id, 'judul', v_title, 'tanggal', v_date,
      'mulai', to_char(v_start at time zone 'Asia/Jakarta', 'HH24:MI'), 'selesai', to_char(v_end at time zone 'Asia/Jakarta', 'HH24:MI'));
  end if;

  if p_tool = 'selesaikan_todo' then
    if not public.current_user_has_permission('activity.manage_self') then raise exception 'Akun ini tidak diizinkan mengubah aktivitas.' using errcode = '42501'; end if;
    update public.activities set status = 'done', progress = 100, updated_by = v_user, updated_at = now()
    where id = (p_args->>'id')::uuid and owner_membership_id = v_member returning id into v_id;
    if v_id is null then raise exception 'To-do tidak ditemukan.' using errcode = '22023'; end if;
    return jsonb_build_object('tersimpan', true, 'id', v_id);
  end if;

  if p_tool = 'daftar_catatan' then
    return coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', n.id, 'judul', n.title, 'isi', left(n.content, 600), 'diperbarui', n.updated_at) x
      from public.personal_notes n where n.owner_membership_id = v_member and n.archived_at is null
      order by n.is_pinned desc, n.updated_at desc limit 30) t), '[]'::jsonb);
  end if;

  if p_tool = 'tambah_catatan' then
    if not public.current_user_has_permission('notes.manage_self') then raise exception 'Akun ini tidak diizinkan menambah catatan.' using errcode = '42501'; end if;
    if nullif(btrim(coalesce(p_args->>'isi', '')), '') is null or char_length(p_args->>'isi') > 20000 then
      raise exception 'Isi catatan wajib diisi, paling panjang 20.000 karakter.' using errcode = '22023';
    end if;
    if char_length(coalesce(v_title, '')) > 180 then raise exception 'Judul paling panjang 180 karakter.' using errcode = '22023'; end if;
    insert into public.personal_notes (owner_membership_id, title, content, tags, color, is_pinned)
    values (v_member, v_title, p_args->>'isi', '{}', 'plain', false) returning id into v_id;
    return jsonb_build_object('tersimpan', true, 'id', v_id, 'judul', v_title);
  end if;

  raise exception 'Alat "%" tidak dikenal.', p_tool using errcode = '22023';
end;
$$;

revoke all on function public.kawan_ai_key_status(), public.kawan_ai_create_key(), public.kawan_ai_revoke_key() from public, anon;
grant execute on function public.kawan_ai_key_status(), public.kawan_ai_create_key(), public.kawan_ai_revoke_key() to authenticated;
revoke all on function public.kawan_ai_execute(text, text, jsonb) from public, authenticated;
grant execute on function public.kawan_ai_execute(text, text, jsonb) to anon, service_role;
