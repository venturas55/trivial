# Fase 3 - Sala de espera, QR y tiempo real

## Objetivo
Partidas creadas por un anfitrión, acceso de hasta 6 jugadores mediante código/QR y sincronización en tiempo real del lobby y los controles de la partida.

## Incluye
- Socket.IO en backend autenticado con la misma cookie de sesión (`trivial_session`).
- Rooms por partida (`game:<CODE>`), eventos `game:state` versionados (`stateVersion`) y `game:error`.
- Presencia: `isConnected` / `lastSeenAt` en `GamePlayer`, con reconexión por mismo usuario (varias pestañas del mismo usuario no marcan desconexión hasta cerrar todas).
- API REST:
  - `POST /api/games` (crear partida con config opcional)
  - `GET /api/games/:code`
  - `GET /api/games/mine`
  - `POST /api/games/:code/join`
  - `PATCH /api/games/:code/config` (solo anfitrión, solo en LOBBY)
  - `POST /api/games/:code/actions` (`start|pause|resume|finish`, solo anfitrión)
  - `GET /api/info` incluye las 6 categorías canónicas
- Configuración previa: tiempo por pregunta (10-120 s), dificultad, proveedor (The Trivia API / Open Trivia DB), jugadores máximos (2-6) y categorías activas (2-6, por defecto las 6).
- Migración `20260326110000_game_config`: añade `categoriesJson` y `winCondition` a `Game`.
- Frontend:
  - `/`: crear/unirse por código; estado de servicios y cuenta.
  - `/host/:code`: QR, sala de jugadores, configuración y acciones de anfitrión (optimizado para pantalla grande).
  - `/play/:code`: vista móvil con QR/código, jugadores y resumen.
- `VITE_PUBLIC_URL` para que el QR apunte a una dirección accesible desde el móvil (IP LAN en pruebas o dominio HTTPS en producción).

## Verificación ejecutada
- `prisma validate` + `prisma generate`: OK
- `npm run build` (backend y frontend): OK
- `npm test` (Vitest, 6 tests de categorías/config/acciones): OK
- Smoke local del backend sin DB:
  - `GET /api/info` -> 200 con `realtime: "socket.io"` y categorías
  - `GET /api/games/ABCDEF` -> 401 (ruta protegida)
  - `GET /socket.io/?EIO=4&transport=polling` -> 200 con `sid` (handshake Socket.IO)

## Pendiente de verificación en entorno completo
- Arrancar `docker compose up -d` y validar creación/unición/config/pausa con dos navegadores y sesiones Google reales (bloqueado en esta máquina por falta de Docker).
- Fase 4 añadirá motor de turnos, tablero y preguntas; la sala queda preparada para recibir esos eventos.
