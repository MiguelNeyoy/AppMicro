# APP Microfilm

Aplicación de escritorio para la organización y seguimiento interno de expedientes de microfilm (niveles **Bachillerato** y **Licenciatura**), conectada a un proyecto independiente de Supabase.

## Funcionalidades principales

- Autenticación con Supabase Auth y perfiles administrativos (`admin`, `operador`, `consulta`) por división académica.
- Seguimiento interno de expedientes por ciclo escolar y trimestre (`AGOSTO-OCT`, `NOV-ENE`, `FEB-ABR`, `MAY-JUL`).
- Control de revisión documental independiente (`ACTA`, `CERTIFICADO`, `DICTAMEN`, `C. CONSENTIMIENTO`, `C. PROTESTA`) y asignación de `N° MICROFILM`.
- Catálogos editables de Unidades Académicas (preparatorias, facultades y programas).
- Métricas de productividad y mantenimiento de ciclos anteriores con respaldos locales (`.xlsx` y `.json`).
- Exportación al formato único oficial de 13 columnas (`.xlsx` y `.csv`).
- Funciones Edge `admin-create-user` y `admin-delete-user` para administración de usuarios desde el panel.

## Stack

- React 18, TypeScript, Vite 6 y Tailwind CSS 4.
- Tauri 2 para aplicación de escritorio Windows (`com.appmicrofilm.desktop`).
- ExcelJS para exportación y respaldos en Excel.
- Supabase JS 2, Auth, Postgres, RLS y Edge Functions.
- pnpm como gestor de paquetes.

## Requisitos

- Node.js 20 o superior.
- pnpm 9 o superior.
- Rust estable y dependencias de Tauri si se va a compilar el instalador de escritorio.
- Proyecto Supabase configurado con `supabase/sql/001_microfilm_init.sql`.

## Configuración rápida

1. Instalar dependencias:

```bash
pnpm install
```

2. Crear `.env.local` a partir de `.env.example` (o editar el existente):

```bash
cp .env.example .env.local
```

3. Configurar las variables de tu proyecto Supabase de Microfilm:

```env
VITE_SUPABASE_URL=https://tu-proyecto-microfilm.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=tu_publishable_o_anon_key
VITE_USE_MOCK=false
```

4. Levantar la app web en desarrollo:

```bash
pnpm run dev
```

5. Levantar la app de escritorio en desarrollo:

```bash
pnpm run desktop:dev
```

## Scripts

```bash
pnpm run dev            # Servidor Vite
pnpm run build          # Build web en dist/
pnpm run desktop:dev    # Tauri en modo desarrollo
pnpm run desktop:build  # Instalador de escritorio Windows
```

## Supabase

El esquema inicial limpio se documenta en [supabase/sql/README.md](supabase/sql/README.md).

Las funciones Edge `admin-create-user` y `admin-delete-user` requieren los secretos del entorno Supabase:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

No subas llaves privadas ni valores reales de `.env.local` al repositorio.

## Documentación

- [docs/INSTALACION.md](docs/INSTALACION.md): instalación local, compilación y recuperación de contraseña.
- [docs/SUPABASE.md](docs/SUPABASE.md): preparación de base de datos y funciones Edge.
- [DESIGN.md](DESIGN.md): guía del sistema de diseño visual.

## Seguridad

Este repositorio ignora `.env`, `.env.*` (salvo `.env.example`), `keys`, builds y dependencias. Antes de publicar o hacer commits, verifica que no existan credenciales reales ni datos personales en archivos SQL, Excel o assets.
