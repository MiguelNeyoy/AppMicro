# Supabase — APP Microfilm

## Estructura incluida

- `supabase/sql/001_microfilm_init.sql`: esquema inicial limpio para APP Microfilm (a generar en Fase 2) con 3 tablas principales:
  - `public.profiles`: perfiles y roles (`admin`, `operador`, `consulta`) con división académica (`bachillerato`, `licenciatura`, `ambas`).
  - `public.unidades_academicas`: catálogo de preparatorias, facultades/escuelas y sus programas.
  - `public.microfilm_registros`: expedientes de microfilm, revisión de los 5 documentos, folio `N° MICROFILM`, ciclo y trimestre.
- `supabase/functions/admin-create-user/index.ts`: Edge Function para alta de usuarios.
- `supabase/functions/admin-delete-user/index.ts`: Edge Function para eliminar usuarios.

## Crear un proyecto nuevo

1. Crea un proyecto nuevo en Supabase independiente para APP Microfilm.
2. En el **SQL Editor**, ejecuta `supabase/sql/001_microfilm_init.sql`.
3. Copia la URL del proyecto y la publishable/anon key en `.env.local`.

El script inicial no incluye datos operativos sensibles ni registros de usuarios reales.

## Primer administrador

Crea el primer usuario desde Supabase Auth (`Authentication -> Users`). Después promuévelo con:

```sql
update public.profiles
set role = 'admin', division = 'ambas', display_name = 'Administracion'
where email = 'correo-del-admin@dominio.edu.mx';
```

## Edge Function `admin-create-user`

La función permite que un administrador activo cree usuarios desde la app. Requiere estos secretos en Supabase:

```bash
SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
```

Despliegue con Supabase CLI:

```bash
supabase functions deploy admin-create-user
```

## Edge Function `admin-delete-user`

La función permite eliminar un usuario desde la app. Solo acepta llamadas de administradores activos y no permite eliminar la cuenta que realiza la solicitud.

```bash
supabase functions deploy admin-delete-user
```

Define los secretos con:

```bash
supabase secrets set SUPABASE_URL=...
supabase secrets set SUPABASE_ANON_KEY=...
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=...
```

## Seguridad

- Mantener RLS habilitado en las 3 tablas expuestas (`profiles`, `unidades_academicas`, `microfilm_registros`).
- Usar solo publishable/anon key en clientes públicos.
- Guardar `service_role` exclusivamente como secreto de Supabase o del servidor.
- Revisar cualquier respaldo o dump antes de compartirlo.
