# Fase 1 - Bootstrap

## Objetivo
Dejar una base ejecutable con Docker para continuar el desarrollo por fases.

## Incluye
- Estructura base del repo (`backend/`, `frontend/`, `infra/`, `docs/`)
- `compose.yaml` con `database` (MariaDB), `backend` (Fastify) y `frontend` (Nginx + build Vite)
- `.env.example` con variables de app, DB, Google OAuth y traducción
- Endpoint backend `GET /health`
- Frontend React+Vite que consulta el health del backend

## Verificación manual (cuando Docker esté disponible)
```bash
cp .env.example .env
docker compose build
docker compose up -d
docker compose ps
curl http://localhost:3000/health
# abrir http://localhost:5173
```

## Nota de entorno
En esta máquina de trabajo no se detectó Docker instalado (`docker` no reconocido), por lo que no se pudo ejecutar `docker compose up` aquí. La configuración queda preparada para ejecutarse en un entorno con Docker.
