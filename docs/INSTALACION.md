# Instalación y desarrollo — APP Microfilm

## Requisitos

- Node.js 20+.
- pnpm 9+.
- Rust estable si se usará Tauri.
- WebView2 Runtime en Windows para ejecutar la app de escritorio.
- Acceso a un proyecto Supabase propio para APP Microfilm con el esquema instalado.

## Instalación

```bash
pnpm install
```

Crea o edita el archivo local de variables:

```bash
cp .env.example .env.local
```

Variables requeridas:

```env
VITE_SUPABASE_URL=https://tu-proyecto-microfilm.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=tu_publishable_o_anon_key
VITE_USE_MOCK=false
```

Usa una publishable/anon key para frontend. Nunca uses `service_role` en `.env.local` de la app.

## Desarrollo web

```bash
pnpm run dev
```

El servidor Vite usa `http://localhost:5173`.

## Desarrollo escritorio

```bash
pnpm run desktop:dev
```

Tauri ejecuta primero `pnpm run dev` y abre la ventana de escritorio definida en `src-tauri/tauri.conf.json`.

## Build

Build web:

```bash
pnpm run build
```

Build escritorio:

```bash
pnpm run desktop:build
```

Los artefactos generados quedan fuera de Git por `.gitignore`: `dist/` y `src-tauri/target/`.

## Recuperación de contraseña

La aplicación usa el flujo de recuperación de Supabase sin requerir un sitio web ni una URL de retorno. El usuario solicita el correo, copia el enlace recibido sin abrirlo y lo pega en la aplicación junto con la nueva contraseña.

Si tienes permiso para editar la plantilla `Authentication > Email Templates > Reset Password`, también puedes mostrar un código con `{{ .Token }}`. La aplicación acepta ambos formatos.

Si Supabase rechaza el envío por límite de correos, la aplicación mostrará una espera estimada de una hora antes de permitir otro intento.
