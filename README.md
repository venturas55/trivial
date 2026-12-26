# Trivial

Aplicación web multijugador inspirada en Trivial Pursuit (proyecto en desarrollo).

- **Slug:** `trivial`
- **Dominio previsto:** `trivial.guardiandelfaro.es`
- **Estado:** Fase 1 (bootstrap técnico)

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

## Arranque con Docker (Fase 1)
```bash
docker compose build
docker compose up -d
docker compose ps
docker compose logs -f
```

Servicios previstos:
- Frontend: http://localhost:5173
- Backend health: http://localhost:3000/health
- MariaDB: interno (no expuesto públicamente en despliegue)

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

## Google OAuth (pendiente de configurar)
Variables necesarias en `.env`:
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_CALLBACK_URL`

La validación OAuth se hará en backend. No incluir credenciales en el repositorio.

## Traducción de preguntas
La traducción se realizará en backend con caché y fallback a inglés.
- `TRANSLATION_PROVIDER=none|libretranslate|deepl`
- `LIBRETRANSLATE_URL` para instancia self-hosted (recomendado)

## Estructura
Ver `MEMORY.md` para arquitectura, decisiones y estado real del proyecto.
