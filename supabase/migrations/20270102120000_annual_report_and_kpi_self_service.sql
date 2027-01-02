-- 1) Ringkasan Report & Analysis per tahun, dihitung langsung dari data Ruang Kawan.
--    Angka pribadi untuk semua anggota; pipeline, project, dan Business Strategy hanya bila punya aksesnya.
create or replace function public.report_annual_summary(p_year integer default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_member uuid := public.current_membership_id();
  y integer := coalesce(p_year, extract(year from (now() at time zone 'Asia/Jakarta'))::integer);
  d1 date; d2 date;
  can_pipe boolean; can_proj boolean; can_strat boolean;
begin
  if v_member is null or not public.current_user_has_permission('reports.view_self') then
    raise exception 'Akses Report diperlukan.' using errcode = '42501';
  end if;
  if y < 2020 or y > 2100 then raise exception 'Tahun tidak valid.' using errcode = '22023'; end if;
  d1 := make_date(y, 1, 1); d2 := make_date(y, 12, 31);
  can_pipe := public.current_user_has_permission('pipeline.view');
  can_proj := public.current_user_has_permission('projects.view');
  can_strat := public.business_strategy_is_founder_member(v_member);

  return jsonb_build_object(
    'year', y,
    'years', (select coalesce(jsonb_agg(yr order by yr desc), '[]'::jsonb) from (
        select extract(year from (now() at time zone 'Asia/Jakarta'))::integer yr
        union select extract(year from activity_date)::integer from public.activities where owner_membership_id = v_member
        union select extract(year from p.start_date)::integer from public.kpi_assignments a join public.kpi_periods p on p.id = a.period_id where a.membership_id = v_member
        union select extract(year from period_end)::integer from public.report_snapshots where owner_membership_id = v_member
      ) t where yr between 2020 and 2100),
    'access', jsonb_build_object('pipeline', can_pipe, 'projects', can_proj, 'strategy', can_strat),
    'activities', (select jsonb_build_object(
        'total', count(*), 'done', count(*) filter (where status = 'done'),
        'in_progress', count(*) filter (where status = 'in_progress'), 'blocked', count(*) filter (where status = 'blocked'),
        'monthly', (select jsonb_agg(jsonb_build_object('m', m, 'total', coalesce(x.t, 0), 'done', coalesce(x.dn, 0)) order by m)
                    from generate_series(1, 12) m left join (
                      select extract(month from activity_date)::integer mm, count(*) t, count(*) filter (where status = 'done') dn
                      from public.activities where owner_membership_id = v_member and activity_date between d1 and d2 group by 1) x on x.mm = m))
      from public.activities where owner_membership_id = v_member and activity_date between d1 and d2),
    'kpi', (select coalesce(jsonb_agg(jsonb_build_object('period', p.name, 'start', p.start_date, 'score', a.final_score, 'status', a.score_status,
        'items', (select count(*) from public.kpi_results r where r.assignment_id = a.id),
        'filled', (select count(*) from public.kpi_results r where r.assignment_id = a.id and r.actual_value is not null)) order by p.start_date), '[]'::jsonb)
      from public.kpi_assignments a join public.kpi_periods p on p.id = a.period_id
      where a.membership_id = v_member and a.status <> 'cancelled' and p.start_date between d1 and d2),
    'reports', (select jsonb_build_object(
        'total', count(*), 'average_score', round(avg(score)::numeric, 1),
        'weekly', count(*) filter (where report_type = 'weekly'), 'monthly', count(*) filter (where report_type = 'monthly'),
        'other', count(*) filter (where report_type not in ('weekly', 'monthly')),
        'latest', (select coalesce(jsonb_agg(z), '[]'::jsonb) from (
            select jsonb_build_object('type', s.report_type, 'start', s.period_start, 'end', s.period_end, 'score', s.score, 'summary', left(coalesce(s.summary, ''), 260)) z
            from public.report_snapshots s where s.owner_membership_id = v_member and s.period_end between d1 and d2
            order by s.period_end desc, s.created_at desc limit 6) q))
      from public.report_snapshots where owner_membership_id = v_member and period_end between d1 and d2),
    'pipeline', case when can_pipe then (select jsonb_build_object(
        'added', count(*) filter (where date_added between d1 and d2),
        'won', count(*) filter (where stage = 'Won' and coalesce(won_at::date, updated_at::date) between d1 and d2),
        'won_value', coalesce(sum(coalesce(won_value, deal_value)) filter (where stage = 'Won' and coalesce(won_at::date, updated_at::date) between d1 and d2), 0),
        'lost', count(*) filter (where stage = 'Lost' and coalesce(lost_at::date, updated_at::date) between d1 and d2),
        'open', count(*) filter (where stage not in ('Won', 'Lost', 'Target') and date_added between d1 and d2),
        'open_value', coalesce(sum(coalesce(proposal_value, deal_value)) filter (where stage not in ('Won', 'Lost') and date_added between d1 and d2), 0))
      from public.pipeline_leads where archived_at is null) end,
    'projects', case when can_proj then (select jsonb_build_object(
        'started', count(*) filter (where coalesce(start_date, created_at::date) between d1 and d2),
        'completed', count(*) filter (where actual_end_date between d1 and d2),
        'active', count(*) filter (where status = 'Active' and coalesce(start_date, created_at::date) <= d2))
      from public.projects where deleted_at is null) end,
    'strategies', case when can_strat then (select coalesce(jsonb_agg(jsonb_build_object(
        'pillar', s.pillar, 'title', s.title, 'metric', s.metric_name, 'unit', s.unit_label, 'due_on', s.due_on,
        'baseline', coalesce(s.baseline_value, 0), 'target', s.target_value, 'current', coalesce(s.current_value, 0),
        'progress', case when s.target_value is null then null
                         when s.target_value = coalesce(s.baseline_value, 0) then (case when coalesce(s.current_value, 0) >= s.target_value then 100 else 0 end)
                         else round(greatest(0, least(100, (coalesce(s.current_value, 0) - coalesce(s.baseline_value, 0)) / (s.target_value - coalesce(s.baseline_value, 0)) * 100))::numeric, 1) end)
        order by s.pillar, s.due_on), '[]'::jsonb)
      from public.business_strategies s where coalesce(s.starts_on, s.due_on) <= d2 and coalesce(s.due_on, s.starts_on) >= d1) end
  );
end;
$$;
revoke all on function public.report_annual_summary(integer) from public, anon;
grant execute on function public.report_annual_summary(integer) to authenticated;

-- 2) Pemilik KPI bisa menghapus item KPI miliknya sendiri (menambah dan mengoreksi target sudah ada).
create or replace function public.remove_my_kpi_item(target_result_id uuid, removal_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare actor uuid := public.current_membership_id(); r public.kpi_results%rowtype; a public.kpi_assignments%rowtype; period_status text;
begin
  select * into r from public.kpi_results where id = target_result_id;
  if r.id is null then raise exception 'Item KPI tidak ditemukan.' using errcode = '22023'; end if;
  select * into a from public.kpi_assignments where id = r.assignment_id for update;
  select status into period_status from public.kpi_periods where id = a.period_id for share;
  if actor is null or a.membership_id is distinct from actor or not public.current_user_has_permission('kpi.update_self') then
    raise exception 'Hanya pemilik yang dapat menghapus item KPI.' using errcode = '42501';
  end if;
  if a.status in ('locked', 'cancelled') or period_status = 'locked' then raise exception 'Periode terkunci atau assignment dibatalkan. Hubungi pengelola KPI.' using errcode = '22023'; end if;
  if nullif(trim(removal_reason), '') is null then raise exception 'Alasan penghapusan wajib diisi.' using errcode = '22023'; end if;
  -- Jejak audit disimpan di tingkat assignment karena baris item (dan update mingguannya) ikut terhapus.
  insert into public.kpi_events (assignment_id, actor_membership_id, action, before_data, reason)
  values (a.id, actor, 'item.removed', to_jsonb(r), trim(removal_reason));
  delete from public.kpi_results where id = r.id;
  update public.kpi_assignments set status = case when status in ('submitted', 'reviewed') then 'revision_requested' else status end, updated_at = now() where id = a.id;
  perform public.recalculate_kpi_assignment(a.id);
end;
$$;
revoke all on function public.remove_my_kpi_item(uuid, text) from public, anon;
grant execute on function public.remove_my_kpi_item(uuid, text) to authenticated;

-- 3) Alat KPI untuk aplikasi Kawan AI. Autentikasi dan identitas sama dengan kawan_ai_execute.
create or replace function public.kawan_ai_kpi(p_key text, p_tool text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_key_id uuid; v_member uuid; v_user uuid; v_assignment uuid; v_period text; v_id uuid;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  select k.id, m.id, m.user_id into v_key_id, v_member, v_user
  from public.kawan_ai_keys k join public.memberships m on m.id = k.membership_id
  where k.key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')
    and k.revoked_at is null and m.status = 'active' and m.user_id is not null;
  if v_member is null then raise exception 'Kunci akses Kawan AI tidak berlaku.' using errcode = '28000'; end if;
  update public.kawan_ai_keys set last_used_at = now() where id = v_key_id;
  perform set_config('request.jwt.claim.sub', v_user::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  if not public.current_user_has_permission('kpi.view_self') then raise exception 'Akun ini tidak punya akses KPI.' using errcode = '42501'; end if;

  if p_tool in ('daftar_kpi', 'tambah_kpi') then
    -- Periode yang diminta (nama), kalau kosong periode yang memuat hari ini, kalau tidak ada periode terbaru.
    select a.id, p.name into v_assignment, v_period
    from public.kpi_assignments a join public.kpi_periods p on p.id = a.period_id
    where a.membership_id = v_member and a.status <> 'cancelled'
      and (nullif(btrim(coalesce(p_args->>'periode', '')), '') is null or p.name ilike '%' || btrim(p_args->>'periode') || '%')
    order by (v_today between p.start_date and p.end_date) desc, p.start_date desc limit 1;
    if v_assignment is null then raise exception 'Belum ada KPI untuk periode ini. Minta pengelola KPI membuat periode dan assignment lebih dulu.' using errcode = '22023'; end if;
  end if;

  if p_tool = 'daftar_kpi' then
    return jsonb_build_object('periode', v_period,
      'skor', (select final_score from public.kpi_assignments where id = v_assignment),
      'item', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'nama', r.name, 'kategori', r.category_name, 'target', r.target_value, 'satuan', r.unit,
                 'aktual', r.actual_value, 'skor', r.score, 'rumus', r.formula_type) order by r.sort_order, r.name), '[]'::jsonb)
               from public.kpi_results r where r.assignment_id = v_assignment));
  end if;

  if p_tool = 'tambah_kpi' then
    if nullif(btrim(coalesce(p_args->>'nama', '')), '') is null or char_length(p_args->>'nama') > 200 then raise exception 'Nama KPI wajib diisi, paling panjang 200 karakter.' using errcode = '22023'; end if;
    if (p_args->>'target') is null or (p_args->>'target')::numeric <= 0 then raise exception 'Target harus angka lebih besar dari nol.' using errcode = '22023'; end if;
    if coalesce(nullif(p_args->>'rumus', ''), 'higher_better') not in ('higher_better', 'percentage', 'milestone_progress', 'binary') then
      raise exception 'Rumus harus higher_better, percentage, milestone_progress, atau binary.' using errcode = '22023';
    end if;
    v_id := public.create_my_kpi_item(v_assignment, jsonb_build_object(
      'name', btrim(p_args->>'nama'), 'target_value', (p_args->>'target')::numeric, 'unit', coalesce(nullif(btrim(p_args->>'satuan'), ''), 'unit'),
      'formula_type', coalesce(nullif(p_args->>'rumus', ''), 'higher_better'),
      'aggregation_method', case when coalesce(nullif(p_args->>'rumus', ''), 'higher_better') = 'higher_better' then 'sum' else 'latest' end,
      'evidence_required', false));
    perform public.recalculate_kpi_assignment(v_assignment);
    return jsonb_build_object('tersimpan', true, 'id', v_id, 'periode', v_period, 'nama', btrim(p_args->>'nama'));
  end if;

  if p_tool = 'ubah_target_kpi' then
    perform public.correct_my_kpi_item((p_args->>'id')::uuid, (p_args->>'target')::numeric, coalesce(nullif(btrim(p_args->>'alasan'), ''), 'Disesuaikan lewat Kawan AI'));
    return jsonb_build_object('tersimpan', true, 'id', p_args->>'id');
  end if;

  if p_tool = 'hapus_kpi' then
    perform public.remove_my_kpi_item((p_args->>'id')::uuid, coalesce(nullif(btrim(p_args->>'alasan'), ''), 'Dihapus lewat Kawan AI'));
    return jsonb_build_object('terhapus', true, 'id', p_args->>'id');
  end if;

  raise exception 'Alat "%" tidak dikenal.', p_tool using errcode = '22023';
end;
$$;
revoke all on function public.kawan_ai_kpi(text, text, jsonb) from public, authenticated;
grant execute on function public.kawan_ai_kpi(text, text, jsonb) to anon, service_role;
