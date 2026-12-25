-- Run once in the SQL Editor of the Supabase project used by Mono.
begin;
create table if not exists public.mono_psp_events (
  event_id uuid primary key,
  integration_id uuid not null,
  event_type text not null,
  ticket_id uuid,
  ticket_status text,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);
alter table public.mono_psp_events enable row level security;
revoke all on public.mono_psp_events from public, anon, authenticated;
grant insert, select on public.mono_psp_events to service_role;
create index if not exists mono_psp_ticket_time_idx on public.mono_psp_events(ticket_id,occurred_at desc);
commit;
