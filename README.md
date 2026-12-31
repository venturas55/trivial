# Trivial

[Vista previa del tablero](docs/tablero.svg)

Aplicación web multijugador inspirada en Trivial Pursuit (proyecto en desarrollo).

- **Slug:** `trivial`
- **Dominio previsto:** `trivial.guardiandelfaro.es`
- **Estado:** Fase 6 en curso (estadísticas e historial)

El anfitrión empieza. En tu turno, pulsa **Lanzar dado** y elige una casilla disponible. El botón aparece solo para quien tiene el turno, con la partida activa y en fase de tirada.

El tablero sigue la distribución clásica: todos salen de la central, y los seis pasillos (de cinco casillas) desembocan en las seis casillas de quesito, una por categoría. Las casillas con un dado permiten volver a tirar sin pregunta. Para volver a la central necesitas todos los quesitos y una tirada exacta. Tras tirar, toca una de las letras amarillas del tablero o elígela en el panel.

## Stack (v1)
- Backend: Node.js + TypeScript + Fastify + Socket.IO
- Frontend: React + Vite + TypeScript
- DB: MariaDB + Prisma (migraciones)
- Infra: Docker + Docker Compose

## Requisitos
- Docker + Docker Compose
- Node.js 22+ (solo si se ejecuta fuera de Docker)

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
- Aplicación completa (frontend + API + Socket.IO en el mismo origen): http://localhost:3000
- Frontend independiente con proxy a la API: http://localhost:5173
- Backend health: http://localhost:3000/health
- Migraciones: `migrations` ejecuta `prisma migrate deploy` antes de arrancar backend
- MariaDB: interno (no expuesto públicamente en despliegue)

### Prueba en móvil por LAN
1. Abrir la pantalla del anfitrión en `http://<IP-LAN>:3000` (mismo origen que la API; dejar `VITE_API_URL` y `VITE_PUBLIC_URL` vacíos en `.env`).
2. Google no admite direcciones IP como URI de redirección (solo `localhost` o un dominio): para entrar desde el móvil hace falta un dominio con HTTPS, como el del VPS.
3. Escanear el QR desde el móvil en la misma red: apunta a `http://<IP-LAN>:3000/play/<CODE>`.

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
# Crear backend/.env a partir de ../.env.example, con DATABASE_URL apuntando a localhost
npm run db:deploy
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

## Preguntas y traducción
- Proveedor activo en Fase 4: **The Trivia API** (sin clave, filtrado por categoría y dificultad, dedupe por partida).
- Open Trivia DB: integrado en Fase 5 con token de sesión, `encode=url3986`, cola de una petición cada cinco segundos y manejo de `response_code`/backoff.
- Traducción al momento en backend con caché en BD y fallback a inglés:
  - `TRANSLATION_PROVIDER=none|libretranslate|deepl|lara`
  - `TRANSLATION_TARGET_LANG=es`
  - `LIBRETRANSLATE_URL` (self-hosted) y `TRANSLATION_API_KEY` (opcional en LibreTranslate, obligatoria en DeepL).
  - Para Lara, genera credenciales en [Lara Translate](https://developers.laratranslate.com/docs/getting-started). Configura `TRANSLATION_PROVIDER=lara`, `LARA_ACCESS_KEY_ID` y `LARA_ACCESS_KEY_SECRET` en el `.env` del servidor. Recrea el backend con `docker compose up -d --build backend`.

Ver `docs/fase-4-motor-y-preguntas.md` para reglas del motor y tablero.

## Estructura
Ver `MEMORY.md` para arquitectura, decisiones y estado real del proyecto.

## CI

GitHub Actions ejecuta automáticamente `typecheck`, tests y builds de backend y
frontend en cada push a `main` y en cada pull request. No requiere secretos ni
una base de datos real.

## Preparación de VPS

La configuración específica de producción está en `compose.vps.yaml`, la
plantilla de Nginx en `infra/nginx/trivial.conf` y el procedimiento completo
en `docs/despliegue-vps.md`. No se debe ejecutar hasta disponer del VPS, DNS y
credenciales reales.


# ANOTACIONES MIAS
Para reiniciar frontend al subir cambios:
    sudo docker compose -f compose.vps.yaml build
    sudo docker compose -f compose.vps.yaml up -d
Para reiniciar backend:
    sudo docker compose --env-file .env -f compose.vps.yaml restart backend
Acceder a DDBB de docker:
    sudo docker compose -f compose.vps.yaml exec database mariadb -u root -p