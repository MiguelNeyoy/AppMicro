# Base de Datos — APP Microfilm

Este directorio contiene la configuración SQL para desplegar el backend de **APP Microfilm** en un proyecto nuevo e independiente de Supabase.

---

## Despliegue en Proyecto Nuevo

Para inicializar la base de datos en Supabase, ejecuta en el **SQL Editor**:

- `supabase/sql/001_microfilm_init.sql`

*(Si ya habías ejecutado `001_microfilm_init.sql` antes, ejecuta únicamente `supabase/sql/002_usuario_asignaciones.sql` para agregar la tabla de asignaciones por usuario).*

### Tablas principales

- `public.profiles`: Usuarios vinculados a `auth.users` con `role` (`admin`, `operador`, `consulta`), `division` (`bachillerato`, `licenciatura`, `ambas`) y `active`.
- `public.unidades_academicas`: Catálogo unificado de preparatorias (`bachillerato`) y facultades/escuelas con programas (`licenciatura`).
- `public.usuario_asignaciones`: Escuelas o programas asignados por usuario (`programa = null` equivale a toda la unidad académica).
- `public.microfilm_registros`: Registros de expedientes de microfilm con adscripción, datos del alumno (`procedencia`, `numero_cuenta`, `numero_folio`), estado independiente de los 5 documentos (`acta_estado`, `certificado_estado`, `dictamen_estado`, `consentimiento_estado`, `protesta_estado`), `numero_microfilm`, `usuario_responsable`, `ciclo`, `trimestre` y `observaciones`.

---

## Seguridad (RLS)

Todas las tablas operan con Row Level Security (RLS) habilitado para usuarios autenticados activos:
- `admin` y `operador`: lectura y escritura operativa de registros.
- `consulta`: solo lectura.
- `admin`: gestión de usuarios, catálogos y borrado de ciclos concluidos.

---

## Primer Administrador

1. Crea el usuario en **Authentication -> Users** (con "Auto Confirm User").
2. Ejecuta en el SQL Editor:

```sql
insert into public.profiles (id, email, display_name, role, division, active)
select id, email, 'Administrador Microfilm', 'admin', 'ambas', true
from auth.users
where email = 'correo-del-admin@uas.edu.mx'
on conflict (id) do update
set role = 'admin', division = 'ambas', active = true;
```

---

## Conexión de la Aplicación

En la raíz del proyecto, configura `.env.local`:

```env
VITE_USE_MOCK=false
VITE_SUPABASE_URL=https://tu-proyecto-microfilm.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=tu_publishable_o_anon_key
```
