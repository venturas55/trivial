# MEMORY.md

## 1. Descripción del proyecto
- **Nombre:** Trivial (Trivial multijugador en tiempo real)
- **Slug:** `trivial`; dominio previsto `trivial.guardiandelfaro.es`; despliegue `/opt/apps/trivial/`.
- **Objetivo:** Aplicación web multijugador inspirada en Trivial Pursuit, con tablero en pantalla grande (TV/monitor) y controles individuales por móvil mediante QR. Hasta 6 jugadores, progresión por quesitos y fase final en casilla central.
- **Repositorio:** `venturas55/trivial` (remoto SSH configurado; pendiente creación del repo en GitHub).

## 2. Stack tecnológico (confirmado para v1)
- **Backend:** Node.js + TypeScript + Fastify (REST) + Socket.IO (tiempo real) + Prisma 6.6.0.
- **Base de datos:** MariaDB 11 + migraciones versionadas con Prisma.
- **Frontend:** React + Vite + TypeScript (SPA web), justificado frente a RN/Expo por ajuste a TV + móvil web en tiempo real.
  - Ruta `/host/:code`: pantalla principal para TV/monitor (tablero).
  - Ruta `/play/:code`: vista móvil (control del jugador).
- **Auth:** Google OAuth 2.0 / OpenID Connect, validación de ID token en backend, sesión server-side con cookie httpOnly y token hasheado (SHA-256).
- **Traducción de preguntas (v1 objetivo):** servicio en backend con caché en DB; proveedor configurable (`TRANSLATION_PROVIDER=none|libretranslate|deepl`), fallback a texto original en inglés.
- **Infra:** Docker + Docker Compose, Nginx reverse proxy, Certbot, VPS Ubuntu.
- **Pruebas:** Vitest (backend), verificaciones de build/typecheck y smoke local; E2E en fases posteriores.

## 3. Arquitectura
### Componentes
- `frontend` (SPA web): login, perfil/estadísticas, lobby/host board, vista jugador móvil.
- `backend` (API + realtime): auth, partidas, salas/presencia, motor de juego, integración de preguntas, traducción, estadísticas.
- `database` (MariaDB): usuarios, sesiones, partidas, jugadores, turnos, preguntas usadas, respuestas, caché de traducción, estadísticas.
- `migrations`: servicio one-shot que ejecuta `prisma migrate deploy` antes de arrancar backend.
- `reverse proxy` (Nginx en VPS): HTTPS y enrutado.

### Comunicación
- Frontend -> Backend: REST JSON (`/api/*`) para auth, configuración, salas e historial.
- Frontend <-> Backend: Socket.IO sobre la misma cookie de sesión (`game:join`, `game:state`, `game:error`).
- Backend -> APIs externas: The Trivia API / OpenTDB / proveedor de traducción (solo servidor).

### Principios de diseño
- Motor de juego determinista en backend (fuente de verdad). El cliente solo renderiza estado y envía acciones válidas.
- Normalización de proveedores de preguntas mediante adaptadores.
- Estado persistido en DB + difusión por rooms de Socket.IO; eventos versionados (`stateVersion`).
- Autorización de anfitrión y roles comprobada siempre en backend.

## 4. Estructura del proyecto
```text
triv-ia-l/
├── AGENTS.md
├── MEMORY.md
├── README.md
├── .env.example
├── compose.yaml
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   ├── src/{config,db,modules,realtime,types}/, index.ts
│   ├── prisma/{schema.prisma,migrations/}
│   └── tests/
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/{api.ts,realtime.ts,hooks/,pages/,styles.css,App.tsx}
└── docs/
```

## 5. Infraestructura Docker
- Servicios en `compose.yaml`: `database` (mariadb:11, healthcheck), `migrations` (`prisma migrate deploy`), `backend` (Fastify + Socket.IO), `frontend` (Vite build servido por Nginx).
- Red privada `internal`; MariaDB no expuesta públicamente.
- Volumen persistente `database_data`.
- Healthchecks: `database` y `backend` (`/health` consulta DB).
- Orden de arranque: `database` (healthy) -> `migrations` (completado) -> `backend` (healthy) -> `frontend`.
- `frontend` recibe `VITE_API_URL` y `VITE_PUBLIC_URL` en tiempo de build (QR accesible desde móvil).

## 6. Modelo de datos
Esquema real en `backend/prisma/schema.prisma`:
- `User`, `AuthSession` (tokenHash, expiresAt), `PlayerStats`, `PlayerCategoryStat`.
- `Game` (code, hostUserId, status, phase, provider, difficulty, language, categoriesJson, winCondition, maxPlayers, targetWedges, turnTimeSec, currentTurnPlayerId, stateVersion, timestamps).
- `GamePlayer` (displayName, avatarUrl, seatOrder, color, isHost, isConnected, lastSeenAt, boardPosition, wedgesMask, finalPendingMask, stats de partida).
- `GameTurn`, `QuestionUsed`, `Answer`, `TranslationCache`.
- Migraciones: `20260326100000_init`, `20260326110000_game_config`.

## 7. APIs de preguntas (análisis inicial)
### The Trivia API (https://the-trivia-api.com/v2)
- Sin API key para uso básico (`/v2/questions`, `limit` 1-50, filtros `categories`, `difficulties`, `tags`, `type`, `region`).
- Campos: `id`, `category`, `difficulty`, `question.text`, `correctAnswer`, `incorrectAnswers[]`.
- 10 categorías; dificultades easy/medium/hard; IDs estables; dedupe local por `id`.
- Idioma mayormente inglés; traducir en backend al momento con caché.

### Open Trivia DB (https://opentdb.com)
- Sin API key; `amount`, `category` (1 por petición), `difficulty`, `type`, `encode=url3986|base64`, `token`.
- 24 categorías numéricas; `response_code` 0-5; token de sesión; contenido HTML-encoded por defecto (evitar con `encode`).
- **Rate limit 1 petición / 5 s / IP:** requiere prefetch por lote, cola local, caché por partida y backoff ante `response_code=5`.

### Decisión de integración
- Adaptador por proveedor con modelo normalizado: `provider`, `providerQuestionId`, `category` (canónica), `difficulty`, `prompt`, `correctAnswer`, `options[]`.
- Dedupe por partida (`providerQuestionId` + hash normalizado).
- v1: solo opción múltiple (4 opciones); traducción backend con caché y fallback a inglés.

## 8. Categorías canónicas del juego
6 categorías con color, usadas como 6 quesitos/casillas estilo Trivial:
1. **Geografía** (`geography`, azul `#2e86de`)
2. **Historia** (`history`, amarillo `#f1b616`)
3. **Arte y Literatura** (`arts_and_literature`, morado `#9b59b6`)
4. **Ciencia y Naturaleza** (`science`, verde `#27ae60`)
5. **Deportes y Ocio** (`sport_and_leisure`, naranja `#e67e22`)
6. **Entretenimiento** (`entertainment`, rosa `#e84393`)

Mapeo: The Trivia API casi directo; OpenTDB agrupa sus 24 categorías en estas 6.

## 9. Mecánica de juego v1 (confirmada)
- 2-6 jugadores, sala con código corto + QR, hasta 6 categorías activas (mín. 2).
- Tablero circular tipo Trivial con casillas por categoría, 6 casillas de quesito y casilla central.
- Turno: tirar dado -> mover a casilla válida -> pregunta de la categoría de la casilla.
- Acierto en casilla de quesito: gana el quesito de esa categoría si no lo tiene; pasa turno.
- Fallo o tiempo agotado: pasa turno.
- **Fase final (confirmada):** al completar los quesitos, el jugador debe caer en la **casilla central** y responder una pregunta de cada categoría. Si falla, pasa el turno; en su siguiente turno continúa respondiendo solo las categorías pendientes en la central (no reinicia quesitos).
- **Victoria:** primer jugador que completa todos los quesitos + acierto de una pregunta de cada categoría en la central.
- Desconexión: `isConnected=false`; reconexión con el mismo usuario recupera su estado; el turno activo requiere gracia/salto (Fase 5).

## 10. Funcionalidades implementadas
- Fase 1: bootstrap (Fastify, Vite, Docker, health, `/api/info`).
- Fase 2: Prisma + MariaDB + migración inicial + servicio `migrations`; Google OAuth/OIDC validado en backend, sesión httpOnly hasheada, logout, `/api/me`, `PATCH /api/me`, `/api/me/history`; Helmet, CORS, rate limiting.
- Fase 3: Socket.IO autenticado por cookie, salas `game:<CODE>`, presencia/reconexión, `stateVersion`; REST de partidas (crear, consultar, unirse, configurar, acciones start/pause/resume/finish); QR y lobby en `/host/:code` y `/play/:code`; configuración de tiempo, dificultad, proveedor, jugadores y categorías; 6 categorías canónicas; tests Vitest de esquemas.

## 11. Funcionalidades pendientes
- Fase 4: motor de turnos/dado/movimiento/quesitos/fase central, The Trivia API, traducción con caché, UI de tablero TV y preguntas móvil con temporizador.
- Fase 5: OpenTDB (prefetch/cola/backoff) y robustez de reconexión en turno activo.
- Fase 6: estadísticas avanzadas y curiosidades (jugador más rápido, mayor remontada, pregunta más difícil, categoría con más fallos).
- Mejoras posteriores: animaciones/sonidos, ranking global, moderación de preguntas.

## 12. Decisiones técnicas
- 2026-03-26: producto real jugable por fases, servidor como fuente de verdad.
- 2026-03-26: slug `trivial`; React + Vite + TypeScript web SPA.
- 2026-03-26: traducción al momento en backend con caché y fallback a inglés.
- 2026-03-26: regla de victoria confirmada (quesitos + 6 aciertos en central, progreso persistente entre turnos).
- 2026-03-26: Prisma 6.6.0 fijado (Prisma 8 CLI dio `CLI.V7_FLAG` con `--datasource-provider`).
- 2026-12-26: Google OAuth implementado con `google-auth-library` (verificación ID token), sesión en DB; credenciales pendientes de configurar por el usuario.

## 13. Problemas conocidos / bloqueos
- Docker no está instalado en esta máquina: no se puede ejecutar `docker compose up` ni aplicar migraciones a una BD real aquí.
- Google OAuth sin credenciales en `.env`: login real pendiente de verificación.
- Repo `venturas55/trivial` no creado aún en GitHub: `gh repo create` devolvió HTTP 403 con el PAT actual (sin permiso `repo`), aunque SSH funciona. Pendiente creación manual en GitHub y `git push -u origin main`.
- Las dos APIs devuelven preguntas mayormente en inglés -> traducción backend en Fase 4.

## 14. Último estado de desarrollo
- Commits locales en `main`: `d9dcf16` (Fase 1), `fd6a89e` (esquema + migración inicial), `1cac57b` (Fase 2).
- **Fase 3 implementada, pendiente de commit** (`git status` con cambios en backend/frontend/docs/.env.example/compose.yaml):
  - `backend/prisma/migrations/20260326110000_game_config`
  - `backend/src/modules/questions/categories.ts`
  - `backend/src/modules/games/{service,routes}.ts`, `backend/src/realtime/socket.ts`, `backend/src/modules/auth/session.ts` (helper `getUserBySessionToken`)
  - `backend/src/index.ts` (Socket.IO + rutas de partidas + `/api/info` con categorías, versión `0.3.0`)
  - `backend/tests/game-schemas.test.ts` (Vitest, 6 tests)
  - `frontend/src/{api.ts,realtime.ts,App.tsx,styles.css,vite-env.d.ts}`, `frontend/src/hooks/useMe.ts`, `frontend/src/pages/{Home,GameRoom}.tsx`, `frontend/Dockerfile`
  - `.env.example` (`VITE_PUBLIC_URL`), `compose.yaml`, `docs/fase-3-sala-y-tiempo-real.md`, `README.md`
- Verificaciones Fase 3: `prisma validate/generate` OK, `npm run build` backend/frontend OK, `npm test` 6/6 OK, smoke backend sin DB (`/api/info` 200 con `realtime: socket.io` y categorías, `/api/games/ABCDEF` 401, handshake Socket.IO 200).

## 15. Próximos pasos
1. Commit de Fase 3; cuando el usuario cree el repo `trivial` en GitHub: `git push -u origin main`.
2. Verificar Fase 2-3 con Docker y credenciales Google (migración, login real, crear/unir jugadores en dos navegadores).
3. Fase 4: motor de juego + The Trivia API + traducción/caché + tablero TV y preguntas móvil.
4. Fase 5: OpenTDB + robustez/reconexión de turno activo.
5. Fase 6: estadísticas avanzadas/curiosas.
