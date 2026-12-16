-- Restrict round-robin assignment state to trusted database code.
-- assign_lead_automatically() is SECURITY DEFINER owned by postgres and continues
-- to maintain this internal state; client roles have no direct table access.
alter table public.pipeline_assignment_state enable row level security;

revoke all on table public.pipeline_assignment_state from public, anon, authenticated;

comment on table public.pipeline_assignment_state is
  'Internal round-robin assignment state. Access is restricted to trusted database functions; direct client roles have no table privileges.';
