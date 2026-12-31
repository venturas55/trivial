# Fase 4 - Motor de juego, The Trivia API, traducción y tablero

## Objetivo
Partida realmente jugable: turnos, dado, movimiento, quesitos, fase final en la casilla central, preguntas en tiempo real con temporizador, tablero en pantalla grande y control móvil.

## Tablero (`backend/src/modules/games/board.ts`)
- Distribución clásica: 42 casillas en el anillo (`0..41`), central (`42`) y seis pasillos de cinco casillas (`43..72`).
- El anillo son seis tramos de siete casillas: quesito (donde desemboca el pasillo), categoría, vuelve a tirar, categoría, categoría, vuelve a tirar, categoría. Total: 6 de quesito, 12 de vuelve a tirar y 24 de categoría (4 por categoría).
- Todos los jugadores salen de la central. Con menos de seis categorías, algunas tienen más de una casilla de quesito.
- Vuelve a tirar: mueve la ficha y conserva el turno, sin pregunta.
- La regla está en `backend/src/modules/games/board.ts` y se replica en `frontend/src/board.ts`: hay que cambiarlas a la vez.
- La migración `20261227180000_classic_board` traslada las fichas de las partidas ya empezadas.
- Al completar todos los quesitos, el jugador debe alcanzar el centro con tirada exacta por uno de los seis caminos de cinco casillas y responde las categorías pendientes de `finalPendingMask`.
- Fichas, colores, casillas de quesito y centros se renderizan en SVG (`frontend/src/components/Board.tsx`).

## Motor (fuente de verdad en backend, `backend/src/modules/games/engine.ts`)
- `game:roll` valida el turno y genera el dado. En `TURN_MOVE`, `game:move` valida el destino y activa la pregunta.
- `game:question`: evento privado solo para el jugador activo con `prompt`, `options`, `deadlineAt`, `isWedge`, `isCenter`, `diceValue` y `boardPosition`. En `game:state` solo se difunde la vista pública (sin enunciado ni opciones).
- `game:answer` (o `POST /api/games/:code/answer`): valida jugador, `questionId` y plazo; calcula acierto/tiempo; registra `Answer`, actualiza `GamePlayer`, `PlayerStats`, `PlayerCategoryStats` y pasa el turno al siguiente jugador conectado.
- **Timeout servidor:** `setTimeout` por pregunta + comprobación autoritativa de `deadlineAt` al responder/tirar (recupera estados tras reinicios).
- **Pausa:** detiene el temporizador, guarda `pausedAt`; al reanudar desplaza `deadlineAt` el tiempo pausado.
- **Victoria (regla confirmada):** acierto de quesito -> `wedgesMask`; al llegar al centro con todos los quesitos -> acierto limpia un bit de `finalPendingMask`; si falla pasa turno y conserva pendientes; al llegar a `0` -> `FINISHED` + `winnerPlayerId`.
- **Desconexiones:** si el jugador que debía tirar o elegir casilla no vuelve en 10 segundos, su tirada se descarta y el turno pasa al siguiente jugador conectado, que empieza lanzando el dado; si se desconecta durante una pregunta activa, el temporizador sigue y al reconectar recibe de nuevo la pregunta (`sendActiveQuestionToUser`).
- Ya en el centro, el jugador sigue respondiendo categorías pendientes mientras acierte; al fallar pasa el turno y conserva el progreso.
- **Concurrencia:** las acciones de cada partida se procesan de una en una (`withGameLock`, en memoria: una sola instancia de backend).

## Preguntas y traducción (`backend/src/modules/questions/`)
- Proveedor v1: **The Trivia API** (`/v2/questions`), con filtro real por `categories` y `difficulties`, `limit<=50`, solo `text_choice` de 4 opciones.
- Mapeo de las 10 categorías del proveedor a las 6 canónicas (`CANONICAL_TO_PROVIDER` y `PROVIDER_CATEGORY_MAP`).
- Dedupe por partida: `normalizedHash` (SHA-256 de prompt + respuesta correcta normalizados) e `providerQuestionId`, consultando `QuestionUsed` antes de elegir; reintentosRelajando dificultad/categoría si no hay resultados.
- **Traducción al momento** (`translator.ts`): `TRANSLATION_PROVIDER=none|libretranslate|deepl|lara`, objetivo `TRANSLATION_TARGET_LANG=es`, caché persistente en `QuestionTranslation` por `(provider, normalizedHash, targetLang)` y fallback a inglés si el proveedor falla.
- Open Trivia DB se implementa en la Fase 5; este documento conserva el alcance de la Fase 4.

## Migración
`20260326120000_game_runtime`: `Game.pausedAt`, `Game.winnerPlayerId`, `GameTurn.isWedge`, `GameTurn.isCenter`, `QuestionUsed.correctOptionIndex`.

## Frontend
- `frontend/src/components/Board.tsx`: tablero SVG con fichas, leyenda y estado central.
- `frontend/src/components/ActiveGame.tsx`: vista TV (tablero grande, turno, temporizador, resultado, controles) y vista móvil (tirar dado, pregunta con 4 opciones, cuenta atrás, feedback con respuesta correcta y quesitos).
- `frontend/src/realtime.ts` / `pages/GameRoom.tsx`: `game:question`, `game:answer_result`, `game:roll`, `game:answer`, reconexión con reenvío de la pregunta activa.

## Verificación ejecutada
- `prisma validate` + `prisma generate`: OK
- `npm run build` (backend, frontend) y `npm run typecheck`: OK
- `npm test` (Vitest, 15 tests: configuración, categorías, tablero, normalización/dedupe de preguntas): 15/15 OK
- **Consulta real a The Trivia API:** 10/10 preguntas devueltas en la categoría solicitada, normalizadas a 4 opciones
- Smoke backend sin DB: `/api/info` -> 200 (`phase: fase-4-motor-y-preguntas`, `gameEngine: active`), `/health` -> 503 (`db: down`, esperado), handshake Socket.IO -> 200

## Mismo origen (QR en móvil / LAN)
- `backend/src/static.ts` sirve `frontend/dist` en el mismo origen que `/api` y `/socket.io` (`FRONTEND_DIST_DIR`, en Docker `/app/frontend/dist`).
- `frontend/vite.config.ts` hace proxy de `/api`, `/health` y `/socket.io` al backend en desarrollo; `frontend/nginx.conf` hace lo propio si se usa el contenedor `frontend` por separado.
- `VITE_API_URL` y `VITE_PUBLIC_URL` vacíos => el QR usa `window.location.origin`, por lo que funciona en LAN sin `localhost` hardcodeado.

## Pendiente de verificación en entorno completo
- Flujo completo con MariaDB + Google OAuth + dos dispositivos (crear, unir, iniciar, tirar, responder, timeout, pausa, fase central y victoria): bloqueado aquí por falta de Docker y credenciales.
- Traducción real con LibreTranslate/DeepL (no configurado en este entorno).
