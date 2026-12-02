-- ============================================================================
-- APP Microfilm — Migración 002: Asignación de escuelas / programas por usuario
-- Ejecutar en el SQL Editor de Supabase si ya ejecutaste 001_microfilm_init.sql.
-- ============================================================================

create table if not exists public.usuario_asignaciones (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  unidad_clave text not null references public.unidades_academicas(clave) on delete cascade,
  programa text null,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_usuario_asignaciones_unique
  on public.usuario_asignaciones (profile_id, unidad_clave, coalesce(programa, ''));

create index if not exists idx_usuario_asignaciones_profile
  on public.usuario_asignaciones (profile_id);

grant select, insert, update, delete on public.usuario_asignaciones to authenticated;

alter table public.usuario_asignaciones enable row level security;

drop policy if exists "asignaciones_select_own_or_admin" on public.usuario_asignaciones;
create policy "asignaciones_select_own_or_admin"
  on public.usuario_asignaciones for select
  to authenticated
  using (profile_id = auth.uid() or public.is_active_admin());

drop policy if exists "asignaciones_insert_admin" on public.usuario_asignaciones;
create policy "asignaciones_insert_admin"
  on public.usuario_asignaciones for insert
  to authenticated
  with check (public.is_active_admin());

drop policy if exists "asignaciones_update_admin" on public.usuario_asignaciones;
create policy "asignaciones_update_admin"
  on public.usuario_asignaciones for update
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "asignaciones_delete_admin" on public.usuario_asignaciones;
create policy "asignaciones_delete_admin"
  on public.usuario_asignaciones for delete
  to authenticated
  using (public.is_active_admin());
