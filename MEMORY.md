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
- **Traducción de preguntas (v1 objetivo):** servicio en backend con caché en DB; proveedor configurable (`TRANSLATION_PROVIDER=none|libretranslate|deepl|lara`), fallback a texto original en inglés.
- **Infra:** Docker + Docker Compose, Nginx reverse proxy, Certbot, VPS Ubuntu.
- **Pruebas:** Vitest (backend), verificaciones de build/typecheck y smoke local; E2E en fases posteriores.

## 3. Arquitectura
### Componentes
- `frontend` (SPA web): login, perfil/estadísticas, lobby/host board, vista jugador móvil.
- `backend` (API + realtime): auth, partidas, salas/presencia, motor de juego, integración de preguntas, traducción, estadísticas.
- `database` (MariaDB): usuarios, sesiones, partidas, jugadores, turnos, preguntas usadas, respuestas, caché de traducción, estadísticas.
- `migrations`: servicio one-shot que ejecuta `prisma migrate deploy` antes de arrancar backend.
- Proveedor de preguntas v1: The Trivia API; traducción backend con caché en BD y fallback a inglés.
- `reverse proxy` (Nginx en VPS): HTTPS y enrutado.

### Comunicación
- Frontend -> Backend: REST JSON (`/api/*`) para auth, configuración, salas e historial.
- Frontend <-> Backend: Socket.IO sobre la misma cookie de sesión (`game:join`, `game:state`, `game:question`, `game:answer_result`, `game:roll`, `game:answer`, `game:error`).
- Mismo origen: backend sirve `frontend/dist` (`static.ts`) y el proxy de Vite/Nginx reenvía `/api` y `/socket.io`; `VITE_API_URL` y `VITE_PUBLIC_URL` vacíos hacen que el QR use `window.location.origin`.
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
- `frontend` recibe `VITE_API_URL` y `VITE_PUBLIC_URL` en tiempo de build (vacíos = mismo origen); `nginx.conf` proxya `/api` y `/socket.io` a `backend:3000`.
- `backend/Dockerfile` usa contexto de raíz y etapa `frontend-build` para servir la SPA en el mismo origen (`FRONTEND_DIST_DIR=/app/frontend/dist`), de modo que la TV y el QR por LAN funcionan en `http://<IP>:3000`.

## 6. Modelo de datos
Esquema real en `backend/prisma/schema.prisma`:
- `User`, `AuthSession` (tokenHash, expiresAt), `PlayerStats`, `PlayerCategoryStat`.
- `Game` (code, hostUserId, status, phase, provider, difficulty, language, categoriesJson, winCondition, maxPlayers, targetWedges, turnTimeSec, currentTurnPlayerId, stateVersion, timestamps).
- `GamePlayer` (displayName, avatarUrl, seatOrder, color, isHost, isConnected, lastSeenAt, boardPosition, wedgesMask, finalPendingMask, stats de partida).
- `GameTurn`, `QuestionUsed`, `Answer`, `TranslationCache`.
- Migraciones: `20260326100000_init`, `20260326110000_game_config`, `20260326120000_game_runtime`.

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
- Tablero clásico (2026-12-27): anillo de 42 casillas (`0..41`), central `42` y pasillos `43..72`. Las 6 casillas de quesito están donde desembocan los pasillos; 12 de vuelve a tirar (sin pregunta) y 24 de categoría. Se sale de la central. Regla en `backend/src/modules/games/board.ts`, replicada en `frontend/src/board.ts`; la migración `20261227180000_classic_board` convierte las posiciones guardadas.
- Turno: tirar dado -> mover a casilla válida -> pregunta de la categoría de la casilla.
- Board.tsx (rediseñado el 2026-12-27) ocupa todo el alto de la pantalla; sin números: los destinos se marcan con letras amarillas, las fichas avanzan casilla a casilla, los quesitos de cada jugador se ven en los seis sectores y los destinos se pueden pulsar.
- Board.tsx comparte coordenadas para fichas y casillas. Destinos según moveOptions. A la central se llega con tirada exacta y todos los quesitos. Actualizar frontend y backend juntos.
- Corrección local en ActiveGame. Resolver currentTurnPlayerId por players[].id y comparar su userId con la sesión. El anfitrión también responde. El resultado anterior puede llegar después de TURN_ROLL y debe permitir repetir tirada.
- Acierto en casilla de quesito: gana el quesito de esa categoría si no lo tiene; pasa turno.
- Turnos: el backend genera el dado, mantiene una fase `TURN_MOVE`, calcula las casillas alcanzables (anillo y seis radios) y valida la casilla elegida antes de generar la pregunta. Las casillas marcadas como “vuelve a tirar” conservan el turno sin pregunta.
- Fallo o tiempo agotado: pasa turno.
- **Fase final (confirmada):** al completar los quesitos, el jugador debe caer en la **casilla central** y responder una pregunta de cada categoría. Si falla, pasa el turno; en su siguiente turno continúa respondiendo solo las categorías pendientes en la central (no reinicia quesitos).
- **Victoria:** primer jugador que completa todos los quesitos + acierto de una pregunta de cada categoría en la central.
- Desconexión: `isConnected=false`; si el jugador desconectado debía tirar el dado o elegir casilla y no vuelve en 10 s, su tirada se descarta y el turno pasa al siguiente conectado en `TURN_ROLL`; si se desconecta con pregunta activa, el temporizador sigue y al reconectar se le reenvía la pregunta.

## 10. Funcionalidades implementadas
- Fase 1: bootstrap (Fastify, Vite, Docker, health, `/api/info`).
- Fase 2: Prisma + MariaDB + migración inicial + servicio `migrations`; Google OAuth/OIDC validado en backend, sesión httpOnly hasheada, logout, `/api/me`, `PATCH /api/me`, `/api/me/history`; Helmet, CORS, rate limiting.
- Fase 3: Socket.IO autenticado por cookie, salas `game:<CODE>`, presencia/reconexión, `stateVersion`; REST de partidas (crear, consultar, unirse, configurar, acciones start/pause/resume/finish); QR y lobby en `/host/:code` y `/play/:code`; configuración de tiempo, dificultad, proveedor, jugadores y categorías; 6 categorías canónicas; tests Vitest de esquemas.
- Fase 4: tablero circular de 36 casillas + central, motor servidor (dado/movimiento/quesitos/fase central/victoria, timeout y pausa), The Trivia API con filtro real por categoría/dificultad y dedupe, traducción al vuelo con caché y fallback, vista TV y preguntas móvil con temporizador.
- Mejora de turnos/tablero desplegada: dado animado en cliente, elección de casilla validada por servidor, seis radios de acceso a la central, casillas de “vuelve a tirar” y selector de destinos en móvil/TV.
- Mis partidas en curso: `/api/games/mine` filtra salas `LOBBY`, `ACTIVE` y `PAUSED`; la pantalla principal muestra código, estado, jugadores, rol de anfitrión y acceso directo.
- El anfitrión puede borrar físicamente una partida en `LOBBY` desde la sala; backend rechaza la operación para partidas activas/pausadas y notifica a los jugadores conectados.
- `/profile` también muestra las partidas en curso con botones de acceso rápido y borrado de salas `LOBBY` propias.
- Fase 5 (parcial): adaptador OpenTDB con token de sesión, `encode=url3986`, mapeo de categorías, normalización, cola de una petición cada 5 segundos y manejo de `response_code` 1/3/4/5; selector de proveedor conectado; tests de normalización.

## 11. Seguimiento del plan por fases

| Fase | Estado | Evidencia |
|---|---|---|
| 0 — Análisis y diseño | ✅ Completada | `MEMORY.md`, decisiones y roadmap documentados |
| 1 — Bootstrap técnico | ✅ Completada | Docker/Compose, Fastify, Vite, health y migraciones base |
| 2 — Auth y usuarios | ✅ Completada | Google OIDC validado, sesiones, perfil y protección API |
| 3 — Partidas y lobby | ✅ Completada | REST, Socket.IO, presencia, QR y lobby |
| 4 — Motor MVP + The Trivia API | ✅ Implementada; validación E2E pendiente | Motor, tablero, preguntas, traducción y tests |
| 5 — OpenTDB + robustez | 🟡 En curso | Adaptador integrado, consulta real y 19 tests; falta Docker/reconexión manual |
| 6 — Estadísticas e historial | ✅ Completada localmente | Perfil, historial, métricas por categoría, curiosidades y tests de agregación; validación con MariaDB real queda para VPS |
| 7 — Despliegue y hardening | 🟡 Preparación local | CI, validación de configuración, Compose VPS, Nginx y backup documentados; falta ejecutar en VPS |

## 12. Funcionalidades pendientes
- Fase 6: mayor remontada y ranking global son mejoras opcionales; no forman parte del MVP actual.
- Mejoras posteriores: animaciones/sonidos, ranking global, moderación de preguntas.

## 13. Decisiones técnicas
- 2026-03-26: producto real jugable por fases, servidor como fuente de verdad.
- 2026-03-26: slug `trivial`; React + Vite + TypeScript web SPA.
- 2026-03-26: traducción al momento en backend con caché y fallback a inglés.
- 2026-03-26: regla de victoria confirmada (quesitos + 6 aciertos en central, progreso persistente entre turnos).
- 2026-03-26: Prisma 6.6.0 fijado (Prisma 8 CLI dio `CLI.V7_FLAG` con `--datasource-provider`).
- 2026-12-26: Google OAuth implementado con `google-auth-library` (verificación ID token), sesión en DB; credenciales pendientes de configurar por el usuario.
- 2026-12-26: mismo origen para SPA + API + Socket.IO (backend sirve estáticos; proxies en Vite y Nginx) para que el QR funcione en LAN sin `localhost`; backend Dockerfile con contexto raíz.
- 2026-12-26: OpenTDB usa token de sesión y una cola compartida con separación mínima de 5 segundos entre peticiones para respetar su rate limit.

## 14. Problemas conocidos / bloqueos
- Docker no está instalado en esta máquina: no se puede ejecutar `docker compose up` ni aplicar migraciones a una BD real aquí.
- Repo `venturas55/trivial` no creado aún en GitHub: `gh repo create` devolvió HTTP 403 con el PAT actual (sin permiso `repo`), aunque SSH funciona. Pendiente creación manual en GitHub y `git push -u origin main`.
- Las dos APIs devuelven preguntas mayormente en inglés -> traducción backend en Fase 4.

## 15. Último estado de desarrollo
- Commits locales en `main`: `d9dcf16` (Fase 1), `fd6a89e` (esquema + migración inicial), `1cac57b` (Fase 2), `e51d00d` (Fase 3), `d2d797b` (Fase 4).
- Fase 4 está en `d2d797b` y sus verificaciones previas fueron correctas: Prisma, build/typecheck, 15/15 tests, consulta real a The Trivia API y smoke HTTP/Socket.IO sin DB.
- Fase 5 en el árbol de trabajo: `backend/src/modules/questions/providers/opentdb.ts`, conexión en `service.ts`, `backend/tests/opentdb.test.ts` y `docs/fase-5-opentdb.md`.
- Verificación actual de Fase 5: `npm test` 19/19, `npm run typecheck`, builds backend/frontend y consulta real OpenTDB (2 preguntas de ciencia, 4 opciones) correctos.
- Fase 6 completada localmente: `/api/me` devuelve `categoryStats`, porcentaje de acierto, tiempo medio y pregunta más fallada; la pantalla inicial y `/profile` muestran el resumen, categorías, curiosidades e historial reciente con victorias. `gamesPlayed` ya no se duplica al responder la primera pregunta.
- Preparación Fase 7: `.github/workflows/ci.yml` ejecuta instalación reproducible, Prisma generate, typecheck, tests y builds sin requerir despliegue ni secretos.
- Preparación VPS: `compose.vps.yaml`, `.dockerignore`, `infra/nginx/trivial.conf`, `infra/scripts/backup-mariadb.sh` y `docs/despliegue-vps.md`; producción rechaza secretos, URLs y OAuth inseguros al arrancar.
- Runtime de producción fijado en Node 22 Alpine porque las dependencias actuales de Google requieren Node 22 o superior.
- Modificación previa no relacionada detectada y conservada: `OPENTDB_BASE_URL` en `backend/src/config/env.ts`.
- **Despliegue (2026-12-26):** VPS `152.228.133.198`, aplicación en `/opt/apps/trivial`, MariaDB healthy, migraciones aplicadas, backend healthy en `127.0.0.1:3000`, Nginx público responde en `https://trivial.guardiandelfaro.es`; release desplegado `78ea7a7`.
- **Bloqueos:** Docker no está instalado en esta máquina local; falta validar en VPS una partida completa multi-cliente con el nuevo flujo; repo GitHub pendiente de creación (PAT sin permiso `repo`).

- **Revisión del motor (2026-12-27, sin desplegar):**
  - Corregido: bloqueo al desconectarse en `TURN_MOVE`; dobles toques (cola por partida); `questionsCorrect` se ponía a 0 al fallar; historial sin victorias; pregunta con plazo caducado tras reanudar; en la central, acertar conserva el turno.
  - Corregido: CSP que bloqueaba avatares y dejaba en blanco `http://<IP>:3000`; límite de peticiones por IP real tras Nginx (`trustProxy`); `/health` en el Nginx de `frontend`; OpenTDB pide lotes de 20/5 y guarda los sobrantes.
  - Entrada simultánea por QR: `joinGame` reintenta si dos jugadores chocan por el mismo asiento.
  - Cliente: reloj corregido con `serverTime`, borrador de configuración conservado, errores que se limpian, botones con límite de espera.
  - Verificado con el código real sobre Socket.IO y Chromium, con BD y API de preguntas simuladas: partidas completas de 2, 4 y 6 jugadores. Falta validar con MariaDB, Google y APIs reales.
  - Producción tiene `TRANSLATION_PROVIDER=none`: las preguntas salen en inglés hasta configurar DeepL o LibreTranslate.

- 2026-12-31. Retirados los POST de dado y movimiento sin uso en el cliente. Ambos usan Socket.IO (`game:roll` y `game:move`).

- Lara Translate disponible en backend. La caché distingue traductor y opciones ordenadas. Las entradas antiguas se ignoran para evitar desajustes al barajar respuestas.

## 16. Próximos pasos
1. Desplegar y validar el listado de partidas y borrado de salas en el VPS.
2. Validar desde móvil login Google, retorno al QR y partida completa con elección de movimiento.
3. Ejecutar una partida multi-cliente y validar reconexión durante pregunta activa.
4. Configurar backups periódicos y verificar restauración en una instancia aislada.
5. Crear el repositorio GitHub y configurar el flujo de publicación/rollback.
