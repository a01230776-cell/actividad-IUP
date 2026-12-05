-- Ejecutar una sola vez en el SQL Editor del proyecto dedicado de Supabase (evently-calculator).
-- El navegador no recibe permisos: la API de Vercel autentica y autoriza cada petición.
begin;

create table public.evently_sessions (
  id uuid primary key,
  token_hash text not null check (length(token_hash) = 64),
  state jsonb not null check (
    state->>'version' in ('v1.0', 'v1.1')
    and state->>'kind' in ('real', 'technical')
    and state->>'status' in ('active', 'completed', 'incomplete')
  ),
  revision integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.evently_sessions enable row level security;
alter table public.evently_sessions force row level security;

revoke all on public.evently_sessions from public, anon, authenticated, service_role;
grant select, insert, update on public.evently_sessions to service_role;

-- Sin políticas públicas: denegación por defecto. service_role solo en servidor.
-- No se concede DELETE desde la aplicación. Retención de evidencia desfavorable e incompleta.
create index evently_sessions_kind_idx on public.evently_sessions ((state->>'kind'));
create index evently_sessions_created_idx on public.evently_sessions (created_at asc, id asc);

commit;

-- Si ya existía la tabla de v1.0 y solo necesitas permitir v1.1 sin borrar datos:
-- alter table public.evently_sessions drop constraint if exists evently_sessions_state_check;
-- alter table public.evently_sessions add constraint evently_sessions_state_check
--   check (state->>'version' in ('v1.0', 'v1.1') and state->>'kind' in ('real', 'technical') and state->>'status' in ('active', 'completed', 'incomplete'));
