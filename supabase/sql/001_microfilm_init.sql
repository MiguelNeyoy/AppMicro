-- ============================================================================
-- APP Microfilm — Esquema inicial limpio (Supabase / PostgreSQL)
-- Ejecutar en el SQL Editor del proyecto independiente de APP Microfilm.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tablas principales
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  display_name text not null,
  role text not null default 'operador' check (role in ('admin', 'operador', 'consulta')),
  division text not null default 'bachillerato' check (division in ('bachillerato', 'licenciatura', 'ambas')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.unidades_academicas (
  clave text primary key,
  nombre text not null,
  division text not null check (division in ('bachillerato', 'licenciatura')),
  programas text[] not null default '{}',
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.microfilm_registros (
  id uuid primary key default gen_random_uuid(),
  division text not null check (division in ('bachillerato', 'licenciatura')),
  unidad_clave text not null,
  unidad_nombre text not null,
  programa text not null default '',
  nombre_alumno text not null,
  procedencia text not null default 'uas' check (procedencia in ('uas', 'no uas')),
  numero_cuenta text not null default '',
  numero_folio text not null default '',
  acta_estado text not null default 'pendiente' check (acta_estado in ('pendiente', 'aceptado', 'rechazado')),
  certificado_estado text not null default 'pendiente' check (certificado_estado in ('pendiente', 'aceptado', 'rechazado')),
  dictamen_estado text not null default 'pendiente' check (dictamen_estado in ('pendiente', 'aceptado', 'rechazado')),
  consentimiento_estado text not null default 'pendiente' check (consentimiento_estado in ('pendiente', 'aceptado', 'rechazado')),
  protesta_estado text not null default 'pendiente' check (protesta_estado in ('pendiente', 'aceptado', 'rechazado')),
  numero_microfilm text not null default 'sin asignar',
  usuario_responsable text not null default '',
  usuario_id uuid null references public.profiles(id) on delete set null,
  ciclo text not null,
  trimestre text not null check (trimestre in ('AGOSTO-OCT', 'NOV-ENE', 'FEB-ABR', 'MAY-JUL')),
  observaciones text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_microfilm_division_ciclo_trimestre
  on public.microfilm_registros (division, ciclo, trimestre);

create index if not exists idx_microfilm_unidad_clave
  on public.microfilm_registros (unidad_clave);

create index if not exists idx_microfilm_numero_microfilm
  on public.microfilm_registros (numero_microfilm);

create index if not exists idx_microfilm_numero_cuenta
  on public.microfilm_registros (numero_cuenta);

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

-- ----------------------------------------------------------------------------
-- 2. Triggers de updated_at y alta automática en profiles
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists trg_unidades_academicas_updated_at on public.unidades_academicas;
create trigger trg_unidades_academicas_updated_at
before update on public.unidades_academicas
for each row execute function public.set_updated_at();

drop trigger if exists trg_microfilm_registros_updated_at on public.microfilm_registros;
create trigger trg_microfilm_registros_updated_at
before update on public.microfilm_registros
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_display_name text;
begin
  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Usuario Microfilm'
  );

  insert into public.profiles (id, email, display_name, role, division, active)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    v_display_name,
    'operador',
    'bachillerato',
    true
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. Helpers de seguridad y Row Level Security (RLS)
-- ----------------------------------------------------------------------------

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.active = true
  );
$$;

create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.active = true
      and p.role = 'admin'
  );
$$;

create or replace function public.can_write_microfilm()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.active = true
      and p.role in ('admin', 'operador')
  );
$$;

alter table public.profiles enable row level security;
alter table public.unidades_academicas enable row level security;
alter table public.microfilm_registros enable row level security;
alter table public.usuario_asignaciones enable row level security;

-- Políticas de public.profiles
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_active_admin());

drop policy if exists "profiles_insert_admin" on public.profiles;
create policy "profiles_insert_admin"
  on public.profiles for insert
  to authenticated
  with check (public.is_active_admin());

drop policy if exists "profiles_update_own_display_name" on public.profiles;
create policy "profiles_update_own_display_name"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() and public.is_active_user())
  with check (
    id = auth.uid()
    and role = (select p.role from public.profiles p where p.id = auth.uid())
    and division = (select p.division from public.profiles p where p.id = auth.uid())
    and active = (select p.active from public.profiles p where p.id = auth.uid())
  );

drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin"
  on public.profiles for update
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "profiles_delete_admin" on public.profiles;
create policy "profiles_delete_admin"
  on public.profiles for delete
  to authenticated
  using (public.is_active_admin() and id <> auth.uid());

-- Políticas de public.unidades_academicas
-- Nota: se otorga SELECT a anon para permitir el ping keepalive sin exponer filas (RLS devuelve [] sin sesión).
grant select on public.unidades_academicas to anon;
grant select, insert, update, delete on public.unidades_academicas to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.microfilm_registros to authenticated;
grant select, insert, update, delete on public.usuario_asignaciones to authenticated;

drop policy if exists "unidades_select_active" on public.unidades_academicas;
create policy "unidades_select_active"
  on public.unidades_academicas for select
  to anon, authenticated
  using (public.is_active_user());

drop policy if exists "unidades_insert_admin" on public.unidades_academicas;
create policy "unidades_insert_admin"
  on public.unidades_academicas for insert
  to authenticated
  with check (public.is_active_admin());

drop policy if exists "unidades_update_admin" on public.unidades_academicas;
create policy "unidades_update_admin"
  on public.unidades_academicas for update
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "unidades_delete_admin" on public.unidades_academicas;
create policy "unidades_delete_admin"
  on public.unidades_academicas for delete
  to authenticated
  using (public.is_active_admin());

-- Políticas de public.microfilm_registros
drop policy if exists "microfilm_select_active" on public.microfilm_registros;
create policy "microfilm_select_active"
  on public.microfilm_registros for select
  to authenticated
  using (public.is_active_user());

drop policy if exists "microfilm_insert_writer" on public.microfilm_registros;
create policy "microfilm_insert_writer"
  on public.microfilm_registros for insert
  to authenticated
  with check (public.can_write_microfilm());

drop policy if exists "microfilm_update_writer" on public.microfilm_registros;
create policy "microfilm_update_writer"
  on public.microfilm_registros for update
  to authenticated
  using (public.can_write_microfilm())
  with check (public.can_write_microfilm());

drop policy if exists "microfilm_delete_writer" on public.microfilm_registros;
create policy "microfilm_delete_writer"
  on public.microfilm_registros for delete
  to authenticated
  using (public.can_write_microfilm());

-- Políticas de public.usuario_asignaciones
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

-- ----------------------------------------------------------------------------
-- 4. Catálogo inicial: 19 Preparatorias + 18 Facultades/Escuelas (42 programas)
-- ----------------------------------------------------------------------------

insert into public.unidades_academicas (clave, nombre, division, programas, activo)
values
  -- Bachillerato (19 preparatorias del Sector Sur)
  ('8210', 'PREPARATORIA CONCORDIA', 'bachillerato', array['Escolarizada', 'Semiescolarizada'], true),
  ('8212', 'PREPARATORIA CONCORDIA EXTENSIÓN POTRERILLOS', 'bachillerato', array['Escolarizada', 'Semiescolarizada'], true),
  ('8213', 'PREPARATORIA CONCORDIA EXTENSIÓN AGUA CALIENTE', 'bachillerato', array['Escolarizada', 'Semiescolarizada'], true),
  ('8215', 'PREPARATORIA CONCORDIA EXTENSIÓN EL VERDE', 'bachillerato', array['Escolarizada'], true),
  ('8220', 'PREPARATORIA EL ROSARIO', 'bachillerato', array['Escolarizada'], true),
  ('8221', 'PREPARATORIA EL ROSARIO EXTENSIÓN AGUA VERDE', 'bachillerato', array['Escolarizada'], true),
  ('8222', 'PREPARATORIA EL ROSARIO EXTENSIÓN LOS POZOS', 'bachillerato', array['Escolarizada'], true),
  ('8230', 'PREPARATORIA ESCUINAPA', 'bachillerato', array['Escolarizada', 'Semiescolarizada'], true),
  ('8231', 'PREPARATORIA ESCUINAPA EXTENSIÓN ISLA DEL BOSQUE', 'bachillerato', array['Escolarizada'], true),
  ('8232', 'PREPARATORIA ESCUINAPA EXTENSIÓN TEACAPÁN', 'bachillerato', array['Escolarizada'], true),
  ('8240', 'PREPARATORIA MAZATLÁN', 'bachillerato', array['Escolarizada'], true),
  ('8242', 'PREPARATORIA MAZATLÁN EXT. LA NORIA', 'bachillerato', array['Escolarizada'], true),
  ('8250', 'PREPARATORIA ANTONIO ROSALES', 'bachillerato', array['Escolarizada'], true),
  ('8251', 'PREPARATORIA ANTONIO ROSALES EXTENSIÓN MÁRMOL', 'bachillerato', array['Escolarizada', 'Semiescolarizada'], true),
  ('8260', 'PREPARATORIA RUBÉN JARAMILLO', 'bachillerato', array['Escolarizada', 'Nocturno'], true),
  ('8261', 'PREPARATORIA VILLA UNIÓN', 'bachillerato', array['Escolarizada'], true),
  ('8262', 'PREPARATORIA RUBÉN JARAMILLO EXTENSIÓN EL QUELITE', 'bachillerato', array['Escolarizada'], true),
  ('8270', 'PREPARATORIA SAN IGNACIO', 'bachillerato', array['Escolarizada'], true),
  ('8271', 'PREPARATORIA SAN IGNACIO EXTENSIÓN PIAXTLA', 'bachillerato', array['Escolarizada'], true),

  -- Licenciatura (18 facultades/escuelas del Sector Sur, 42 programas)
  ('2206', 'FAC. DE MEDICINA (EXT. MAZATLÁN)', 'licenciatura', array['MÉDICO GENERAL'], true),
  ('4500', 'FAC. DE CIENCIAS SOCIALES MAZATLÁN', 'licenciatura', array[
    'LICENCIATURA EN CIENCIAS DE LA COMUNICACIÓN',
    'LICENCIATURA EN COMERCIO INTERNACIONAL',
    'LICENCIATURA EN ECONOMÍA',
    'LICENCIATURA EN SOCIOLOGÍA'
  ], true),
  ('4510', 'FAC. DE CIENCIAS ECONÓMICO ADMINISTRATIVAS DE MAZATLÁN', 'licenciatura', array[
    'LICENCIATURA EN ADMINISTRACIÓN DE EMPRESAS',
    'LICENCIATURA EN ADMINISTRACIÓN DE RECURSOS HUMANOS',
    'LICENCIATURA EN CONTADURÍA PÚBLICA',
    'LICENCIATURA EN MERCADOTECNIA'
  ], true),
  ('4520', 'FAC. DE DERECHO MAZATLÁN', 'licenciatura', array[
    'LICENCIATURA EN CRIMINALÍSTICA Y CIENCIAS FORENSES',
    'LICENCIATURA EN DERECHO',
    'LICENCIATURA EN DERECHO MODALIDAD SEMIESCOLARIZADA'
  ], true),
  ('4530', 'FAC. DE PSICOLOGÍA MAZATLÁN', 'licenciatura', array[
    'LICENCIATURA EN PSICOLOGÍA',
    'LICENCIATURA EN PSICOLOGÍA SEMIESCOLARIZADA'
  ], true),
  ('4540', 'UA DE GASTRONOMÍA Y NUTRICIÓN MAZATLÁN', 'licenciatura', array[
    'LICENCIATURA EN GASTRONOMÍA',
    'LICENCIATURA EN NUTRICIÓN'
  ], true),
  ('4550', 'FAC. DE ARQUITECTURA Y DISEÑO INDUSTRIAL', 'licenciatura', array[
    'LICENCIATURA EN ARQUITECTURA',
    'LICENCIATURA EN DISEÑO INDUSTRIAL'
  ], true),
  ('4560', 'UA DE EDUCACIÓN FÍSICA Y DEPORTE MAZATLÁN', 'licenciatura', array[
    'LICENCIATURA EN EDUCACIÓN FÍSICA',
    'LICENCIATURA EN EDUCACIÓN DEPORTIVA (SEMIESCOLARIZADA)'
  ], true),
  ('4570', 'UA DE CIENCIAS DE LA EDUCACIÓN', 'licenciatura', array[
    'LICENCIATURA EN CIENCIAS DE LA EDUCACIÓN',
    'LICENCIATURA EN CIENCIAS DE LA EDUCACIÓN SEMIESCOLARIZADA',
    'LICENCIATURA EN EDUCACIÓN MEDIA EN EL AREA DE ESPAÑOL',
    'LICENCIATURA EN EDUCACIÓN MEDIA EN EL ÁREA DE ESPAÑOL, MODALIDAD SEMIESCOLARIZADA'
  ], true),
  ('4610', 'ESCUELA DE TURISMO MAZATLÁN', 'licenciatura', array['LICENCIATURA EN TURISMO'], true),
  ('4700', 'FAC. DE INGENIERÍA Y TECNOLOGÍA DE MAZATLÁN', 'licenciatura', array[
    'LICENCIATURA EN INGENIERÍA CIVIL',
    'LICENCIATURA EN INGENIERIA EN ENERGÍAS RENOVABLES',
    'LICENCIATURA EN INGENIERÍA EN PROCESOS INDUSTRIALES'
  ], true),
  ('4800', 'FAC. DE INFORMÁTICA MAZATLÁN', 'licenciatura', array[
    'LICENCIATURA EN INFORMÁTICA',
    'LICENCIATURA EN INGENIERÍA EN SISTEMAS DE INFORMACIÓN',
    'LICENCIATURA EN INGENIERÍA EN SISTEMAS DE INFORMACIÓN (MODALIDAD VIRTUAL)'
  ], true),
  ('4900', 'FAC. DE CIENCIAS DEL MAR', 'licenciatura', array[
    'LICENCIATURA EN BIOLOGÍA ACUÍCOLA',
    'LICENCIATURA EN BIOLOGÍA PESQUERA',
    'LICENCIATURA EN GESTIÓN DE ZONA COSTERA',
    'LICENCIATURA EN INGENIERÍA BIOTECNOLOGÍA ACUÁTICA'
  ], true),
  ('4920', 'CENTRO DE ESTUDIOS SUPERIORES DE EL ROSARIO', 'licenciatura', array[
    'LICENCIATURA EN ADMINISTRACIÓN DE EMPRESAS',
    'LICENCIATURA EN INGENIERÍA AGRONÓMICA'
  ], true),
  ('5810', 'FAC. DE TRABAJO SOCIAL MAZATLÁN', 'licenciatura', array[
    'LICENCIATURA EN TRABAJO SOCIAL',
    'LICENCIATURA EN TRABAJO SOCIAL SEMIESCOLARIZADA'
  ], true),
  ('5820', 'FAC. DE ENFERMERÍA MAZATLÁN', 'licenciatura', array['LICENCIATURA EN ENFERMERÍA'], true),
  ('9054', 'UA DE ARTES EXTENSIÓN MAZATLÁN', 'licenciatura', array['LICENCIATURA EN EDUCACIÓN ARTÍSTICA'], true),
  ('9811', 'CENTRO DE ESTUDIOS DE IDIOMAS MAZATLÁN', 'licenciatura', array['LICENCIATURA EN ENSEÑANZA DEL IDIOMA INGLES'], true)
on conflict (clave) do update
set
  nombre = excluded.nombre,
  division = excluded.division,
  programas = excluded.programas,
  activo = excluded.activo;
