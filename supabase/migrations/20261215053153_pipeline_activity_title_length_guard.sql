do $migration$
declare
  definition text := pg_get_functiondef('public.save_pipeline_lead(uuid,jsonb)'::regprocedure);
  old_title constant text := 'target_next_action||'' · ''||target_account';
  safe_title constant text := $safe_title$case when char_length(target_next_action||' · '||target_account)<=180 then target_next_action||' · '||target_account else left(target_next_action,120)||' … · '||left(target_account,50) end$safe_title$;
  occurrence_count integer;
begin
  occurrence_count := (length(definition) - length(replace(definition, old_title, ''))) / length(old_title);
  if occurrence_count <> 2 then
    raise exception 'Expected two generated activity title expressions in save_pipeline_lead; found %', occurrence_count;
  end if;
  execute replace(definition, old_title, safe_title);
end
$migration$;