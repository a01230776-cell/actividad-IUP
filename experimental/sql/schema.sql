-- Ejecutar una sola vez en el SQL Editor del proyecto dedicado de Supabase.
-- El navegador no recibe permisos: la API de Vercel autentica y autoriza cada petición.
begin;
create table public.evently_sessions (
 id uuid primary key,
 token_hash text not null check (length(token_hash)=64),
 state jsonb not null check (state->>'version' = 'v1.0' and state->>'kind' in ('real','technical') and state->>'status' in ('active','completed','incomplete')),
 revision integer not null default 0,
 created_at timestamptz not null default now()
);
alter table public.evently_sessions enable row level security;
alter table public.evently_sessions force row level security;
revoke all on public.evently_sessions from public, anon, authenticated, service_role;
grant select, insert, update on public.evently_sessions to service_role;
-- Sin políticas públicas: denegación por defecto. service_role solo en servidor.
-- No se concede DELETE desde la aplicación. Retención de evidencia desfavorable.
create index evently_sessions_kind_idx on public.evently_sessions ((state->>'kind'));
commit;
