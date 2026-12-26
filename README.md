# Trivial

Aplicación web multijugador inspirada en Trivial Pursuit (proyecto en desarrollo).

- **Slug:** `trivial`
- **Dominio previsto:** `trivial.guardiandelfaro.es`
- **Estado:** Fase 3 (datos, autenticación Google y sala en tiempo real)

## Stack (v1)
- Backend: Node.js + TypeScript + Fastify + Socket.IO
- Frontend: React + Vite + TypeScript
- DB: MariaDB + Prisma (migraciones)
- Infra: Docker + Docker Compose

## Requisitos
- Docker + Docker Compose
- Node.js 20+ (solo si se ejecuta fuera de Docker)

## Configuración
1. Copiar variables de entorno:
   ```bash
   cp .env.example .env
   ```
2. Ajustar valores si es necesario (puertos, DB, Google OAuth, traducción).

> No subir `.env` a Git.

## Arranque con Docker
```bash
cp .env.example .env   # en Windows: Copy-Item .env.example .env
docker compose build
docker compose up -d
docker compose ps
docker compose logs -f
```

Servicios:
- Frontend: http://localhost:5173
- Backend health: http://localhost:3000/health
- Migraciones: `migrations` ejecuta `prisma migrate deploy` antes de arrancar backend
- MariaDB: interno (no expuesto públicamente en despliegue)

## Migraciones
```bash
docker compose logs migrations
# desarrollo local fuera de Docker:
cd backend && npm run db:deploy
```

## Parada
```bash
docker compose down
```

## Desarrollo local (sin Docker, opcional)
### Backend
```bash
cd backend
npm install
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

## Google OAuth
Variables necesarias en `.env`:
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_CALLBACK_URL` (debe coincidir con un URI autorizado en Google Cloud)
- `GOOGLE_OAUTH_ENABLED=true`

Pasos de configuración en Google Cloud Console: ver `docs/fase-2-datos-y-auth.md`.
La validación del ID token se realiza en backend (emisor, audiencia, firma y caducidad). No incluir credenciales en el repositorio.

## Traducción de preguntas
La traducción se realizará en backend con caché y fallback a inglés.
- `TRANSLATION_PROVIDER=none|libretranslate|deepl`
- `LIBRETRANSLATE_URL` para instancia self-hosted (recomendado)

## Estructura
Ver `MEMORY.md` para arquitectura, decisiones y estado real del proyecto.
