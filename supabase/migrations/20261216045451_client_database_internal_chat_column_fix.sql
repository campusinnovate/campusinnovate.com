-- Remove the duplicate internal_chat_at projection from client_database_workspace.records.
-- grouped already provides the latest chat timestamp, while chats supplies the matching message preview.
do $migration$
declare
  definition text := pg_get_functiondef('public.client_database_workspace()'::regprocedure);
  old_projection constant text := 'ch.internal_chat_at, ch.internal_chat_topic, ch.internal_chat_sender,';
  new_projection constant text := 'ch.internal_chat_topic, ch.internal_chat_sender,';
  occurrence_count integer;
begin
  occurrence_count := (length(definition) - length(replace(definition, old_projection, ''))) / length(old_projection);
  if occurrence_count <> 1 then
    raise exception 'Expected one duplicate internal_chat_at projection in client_database_workspace; found %', occurrence_count;
  end if;
  execute replace(definition, old_projection, new_projection);
end
$migration$;
