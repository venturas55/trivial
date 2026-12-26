# Fase 2 - Datos y autenticación

## Objetivo
Base de datos persistente con migraciones versionadas y acceso seguro mediante Google OAuth validado en backend.

## Incluye
- Prisma 6.6.0 + MariaDB (`backend/prisma/schema.prisma`)
- Migración inicial `20260326100000_init`
- Servicio `migrations` en `compose.yaml` que ejecuta `prisma migrate deploy` antes de arrancar `backend`
- Google OAuth 2.0 / OIDC:
  - `GET /api/auth/google`: redirige a Google con `state` CSRF en cookie httpOnly
  - `GET /api/auth/google/callback`: intercambia código y verifica ID token con `google-auth-library` (emisor, audiencia, firma y caducidad)
  - Sesión httpOnly (`trivial_session`) con token aleatorio hasheado (SHA-256) en `AuthSession`
  - `POST /api/auth/logout`: revoca sesión y borra cookie
- Endpoints de usuario:
  - `GET /api/me`: perfil + estadísticas básicas
  - `PATCH /api/me`: actualizar nombre
  - `GET /api/me/history`: historial reciente de partidas
- Seguridad: Helmet (cabeceras), CORS restringido por `CORS_ORIGIN`, rate limiting en auth, `secure` cookie en producción.

## Configuración de Google Cloud Console (sin credenciales reales)
1. Crear/abrir proyecto en Google Cloud Console.
2. Configurar la pantalla de consentimiento OAuth (tipo Externo o Interno según caso).
3. Crear credenciales -> **ID de cliente de OAuth 2.0** -> Tipo **Aplicación web**.
4. Añadir URI de redirección autorizados:
   - Desarrollo local: `http://localhost:3000/api/auth/google/callback`
   - Producción: `https://trivial.guardiandelfaro.es/api/auth/google/callback`
5. Copiar **Client ID** y **Client Secret** a `.env` (nunca al repositorio):
   ```env
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/google/callback
   GOOGLE_OAUTH_ENABLED=true
   ```
6. En producción ajustar `FRONTEND_URL`, `CORS_ORIGIN` y `NODE_ENV=production`.

## Arranque con Docker
```powershell
Copy-Item .env.example .env
docker compose build
docker compose up -d
docker compose ps
```
Orden de arranque: `database` (healthy) -> `migrations` (completado) -> `backend` (healthy) -> `frontend`.

## Verificación
- `GET http://localhost:3000/health` -> `db: "up"`
- Abrir `http://localhost:5173` -> botón "Entrar con Google" si OAuth está configurado
- `GET /api/me` sin sesión -> 401; tras login -> perfil JSON

## Verificación ejecutada sin Docker/DB en este entorno
- `prisma validate` y `prisma generate`: OK
- `npm run build` (backend y frontend): OK
- Smoke local del backend sin DB:
  - `/api/info` -> 200
  - `/health` -> 503 (`db: down`, esperado sin MariaDB)
  - `/api/auth/google` -> 503 (`GOOGLE_OAUTH_NOT_CONFIGURED`, esperado sin credenciales)
  - `/api/me` -> 401 (esperado sin sesión)
