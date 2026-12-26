# MEMORY.md

## 1. DescripciÃ³n del proyecto
- **Nombre provisional:** TrivIAl (Trivial multijugador en tiempo real)
- **Slug propuesto:** `triv-ia-l` (confirmar; apto para repo/directorio/subdominio si se normaliza a `trivial`/`trivial-game` en despliegue)
- **Objetivo:** AplicaciÃ³n web multijugador inspirada en Trivial Pursuit, con tablero en pantalla grande y controles individuales por mÃ³vil mediante QR.
- **Estado actual:** Fase 0 (anÃ¡lisis y planificaciÃ³n). No hay cÃ³digo de aplicaciÃ³n todavÃ­a.
- **Repositorio Git:** no inicializado en este directorio en el momento del anÃ¡lisis.
- **Dominio previsto:** `<slug>.guardiandelfaro.es` (pendiente de confirmaciÃ³n).

## 2. Stack tecnol?gico (confirmado para v1)
- **Backend:** Node.js + TypeScript + Fastify (API REST) + Socket.IO (tiempo real, salas/reconexi?n).
- **Base de datos:** MariaDB + Prisma (ORM/migraciones).
- **Frontend:** React + Vite + TypeScript (web SPA). Confirmado por el usuario (desviaci?n justificada frente a RN/Expo por ajuste a TV+m?vil web en tiempo real).
  - Ruta/pantalla `host` optimizada para TV/monitor (tablero).
  - Ruta/pantalla `play` optimizada para m?vil (control/jugador).
- **Auth:** Google OAuth 2.0 / OpenID Connect (validaci?n en backend, sesi?n server-side con cookie httpOnly).
- **Traducci?n de preguntas (v1 objetivo):** servicio en backend con cach? en DB; proveedor configurable (`TRANSLATION_PROVIDER=libretranslate|deepl|none`, `LIBRETRANSLATE_URL` para self-hosted en Docker recomendado). Fallback a texto original en ingl?s si falla traducci?n.
- **Infra:** Docker + Docker Compose, Nginx reverse proxy, Certbot, VPS Ubuntu `/opt/apps/trivial/`.
- **Pruebas:** Vitest (unit/integration), Playwright (E2E web) en fases posteriores.

## 3. Arquitectura (propuesta)
### Componentes
- `frontend` (SPA web): lobby/host board, vista jugador mÃ³vil, login, perfil, estadÃ­sticas.
- `backend` (API + realtime): auth, partidas, motor de juego, integraciÃ³n preguntas, estadÃ­sticas, WebSocket.
- `database` (MariaDB): usuarios, partidas, jugadores, turnos, preguntas usadas, respuestas, estadÃ­sticas agregadas.
- `reverse proxy` (Nginx en VPS, fuera de compose interno o como servicio edge segÃºn infra): HTTPS y enrutado.

### ComunicaciÃ³n
- Frontend -> Backend: REST JSON (`/api/*`) para auth/configuraciÃ³n/historial.
- Frontend <-> Backend: WebSocket (`/ws`) para estado de partida en tiempo real.
- Backend -> APIs externas: The Trivia API / OpenTDB (solo servidor).

### Principios de diseÃ±o
- Motor de juego determinista en backend (fuente de verdad). El cliente solo renderiza estado y envÃ­a acciones vÃ¡lidas.
- NormalizaciÃ³n de proveedores de preguntas mediante adaptadores.
- Estado de partida persistido en DB + cachÃ© en memoria (mapa de salas activas) para reconexiÃ³n.
- Eventos idempotentes y versionados (`gameState.version`).

## 4. Estructura del proyecto (prevista)
```text
triv-ia-l/
â”œâ”€â”€ AGENTS.md
â”œâ”€â”€ MEMORY.md
â”œâ”€â”€ README.md
â”œâ”€â”€ .env.example
â”œâ”€â”€ compose.yaml
â”œâ”€â”€ backend/
â”‚   â”œâ”€â”€ Dockerfile
â”‚   â”œâ”€â”€ package.json
â”‚   â”œâ”€â”€ src/
â”‚   â”‚   â”œâ”€â”€ config/
â”‚   â”‚   â”œâ”€â”€ modules/
â”‚   â”‚   â”‚   â”œâ”€â”€ auth/
â”‚   â”‚   â”‚   â”œâ”€â”€ users/
â”‚   â”‚   â”‚   â”œâ”€â”€ games/
â”‚   â”‚   â”‚   â”œâ”€â”€ questions/
â”‚   â”‚   â”‚   â”œâ”€â”€ stats/
â”‚   â”‚   â”‚   â””â”€â”€ realtime/
â”‚   â”‚   â”œâ”€â”€ shared/
â”‚   â”‚   â””â”€â”€ index.ts
â”‚   â”œâ”€â”€ prisma/ (o migrations/)
â”‚   â””â”€â”€ tests/
â”œâ”€â”€ frontend/
â”‚   â”œâ”€â”€ Dockerfile
â”‚   â”œâ”€â”€ package.json
â”‚   â””â”€â”€ src/
â”‚       â”œâ”€â”€ pages/
â”‚       â”œâ”€â”€ components/
â”‚       â”œâ”€â”€ features/
â”‚       â”œâ”€â”€ services/
â”‚       â”œâ”€â”€ state/
â”‚       â””â”€â”€ styles/
â”œâ”€â”€ infra/
â”‚   â””â”€â”€ nginx/
â””â”€â”€ docs/
```

## 5. Infraestructura Docker (prevista)
- Servicios: `backend`, `frontend` (Nginx sirviendo build), `database` (MariaDB).
- Redes: `internal` privada; solo frontend/backend publicados segÃºn despliegue.
- VolÃºmenes: `mariadb_data`, opcional `backend_uploads` (avatares si no se usan URLs de Google).
- Healthchecks: DB y backend.
- Comandos objetivo: `docker compose build/up -d/ps/logs -f/restart/down`.
- No exponer MariaDB a Internet.

## 6. Modelo de datos (borrador)
- `users`: id, google_sub, email, name, avatar_url, created_at, last_login_at.
- `games`: id, code, host_user_id, status, provider, difficulty, max_players, turn_time_sec, win_condition, created_at, started_at, ended_at.
- `game_players`: id, game_id, user_id, display_name, avatar_url, seat_order, color, position, wedges_json, is_connected, is_host, joined_at.
- `game_turns`: id, game_id, player_id, turn_number, dice_value, question_id, category, result, started_at, ended_at.
- `questions_used`: id, game_id, provider, provider_question_id, normalized_hash, category, difficulty, payload_json, asked_at.
- `answers`: id, game_id, turn_id, player_id, question_used_id, answer_given, is_correct, response_ms, timed_out.
- `player_stats`: user_id, games_played, games_won, questions_answered, correct_answers, total_response_ms, best_streak, wedges_earned, fastest_correct_ms, comebacks, etc.
- `player_category_stats`: user_id, category, answered, correct.

## 7. APIs de preguntas (anÃ¡lisis inicial)
### The Trivia API (https://the-trivia-api.com/v2)
- **Auth:** no requiere API key para uso bÃ¡sico (`/v2/questions`).
- **Formato:** devuelve array JSON de preguntas.
- **Campos Ãºtiles:** `id`, `category`, `difficulty`, `question.text`, `correctAnswer`, `incorrectAnswers[]`, `tags`, `type`, `isNiche`, `regions`.
- **CategorÃ­as (10):** arts_and_literature, film_and_tv, food_and_drink, general_knowledge, geography, history, music, science, society_and_culture, sport_and_leisure.
- **Dificultades:** easy, medium, hard.
- **Filtros:** `limit` (1-50), `categories`, `difficulties`, `tags`, `types`, `region`.
- **Ventajas:** IDs estables, categorÃ­as limpias (10), metadatos ricos, sin rate-limit duro documentado en la pÃ¡gina pÃºblica bÃ¡sica, buen ajuste al tablero de 6 categorÃ­as.
- **Limitaciones/riesgos:** idioma principalmente inglÃ©s (labels ES en registry, pero preguntas observadas en inglÃ©s); tipos distintos a `text_choice` existen; disponibilidad/deprecaciÃ³n futura a vigilar; no hay sesiÃ³n de dedupe como OpenTDB (dedupe local por `id`).

### Open Trivia DB (https://opentdb.com)
- **Auth:** no requiere API key.
- **Formato:** `{ response_code, results[] }`.
- **Campos Ãºtiles:** `category`, `type`, `difficulty`, `question`, `correct_answer`, `incorrect_answers[]`.
- **CategorÃ­as:** 24 categorÃ­as (IDs numÃ©ricos), mÃ¡s granular que The Trivia API.
- **Dificultades:** easy, medium, hard.
- **Tipos:** `multiple`, `boolean`.
- **Filtros:** `amount` (1-50), `category` (solo 1), `difficulty`, `type`, `encode`, `token`.
- **Ventajas:** simple, sin key, soporta token de sesiÃ³n para no repetir, `encode=base64/url3986` evita problemas de entidades HTML.
- **Limitaciones/riesgos:** rate limit 1 peticiÃ³n / 5s / IP (fuerte impacto en juego en tiempo real); solo 1 categorÃ­a por peticiÃ³n; puede devolver `response_code` 1/4/5; contenido HTML-encoded por defecto; categorÃ­as no alineadas 1:1 con tablero; preguntas en inglÃ©s.

### DecisiÃ³n de integraciÃ³n propuesta
- Usar **adaptador por proveedor** (`TriviaApiProvider`, `OpenTdbProvider`) con interfaz comÃºn:
  - `getCategories()`
  - `getQuestions({count, categories, difficulty, token/session})`
  - `normalizeQuestion(raw): GameQuestion`
- Modelo interno normalizado:
  - `id` (interno), `provider`, `providerQuestionId`, `category` (canÃ³nica del juego), `difficulty`, `type` (`multiple`), `prompt`, `correctAnswer`, `options[]`, `metadata`.
- **Dedupe:** guardar `providerQuestionId` y hash normalizado (`prompt+correctAnswer`) por partida; rechazar repetidas.
- **Encoding OpenTDB:** usar `encode=url3986` o `base64` para evitar entidades HTML.
- **Rate limit OpenTDB:** prefetch por lote al crear/iniciar partida (cola local), cachÃ© en memoria por partida, backoff ante `response_code=5`; no pedir en cada pregunta si hay stock.
- **Tipo de pregunta v1:** solo opciÃ³n mÃºltiple (4 opciones). Filtrar/convertir boolean de OpenTDB o excluir en v1.
- **Idioma v1:** inglÃ©s (limitaciÃ³n explÃ­cita). TraducciÃ³n automÃ¡tica queda para fase posterior por coste/calidad.

## 8. CategorÃ­as canÃ³nicas del juego (propuesta)
6 quesitos/casillas, estilo Trivial:
1. **GeografÃ­a** (azul)
2. **Historia** (amarillo)
3. **Arte y Literatura** (morado)
4. **Ciencia y Naturaleza** (verde)
5. **Deportes y Ocio** (naranja)
6. **Entretenimiento** (rosa)

### Mapeo inicial
- **The Trivia API:** mapeo casi directo (geography, history, arts_and_literature, science, sport_and_leisure, film_and_tv/music/food_and_drink/society_and_culture/general_knowledge -> distribuir; mejor usar 6 categorÃ­as seleccionadas por configuraciÃ³n).
- **OpenTDB:** agrupar 24 categorÃ­as en las 6 canÃ³nicas (ej. Geography->GeografÃ­a; History->Historia; Art+Books->Arte y Literatura; Science & Nature/Computers/Mathematics/Gadgets->Ciencia y Naturaleza; Sports->Deportes y Ocio; Film/Music/TV/Video Games/Comics/Anime/Cartoons/Celebrities/Board Games->Entretenimiento; General Knowledge/Mythology/Politics/Animals/Vehicles -> bolsa configurable).

## 9. Mec?nica de juego v1 (confirmada)
- 2-6 jugadores, partida por salas con c?digo corto + QR.
- Tablero circular tipo Trivial con casillas por categor?a, 6 casillas especiales de "quesito" y casilla central.
- Turno: tirar dado -> mover a casilla v?lida -> pregunta de categor?a de la casilla.
- Acierto en casilla normal: suma estad?stica/racha; el turno pasa (regla v1 simple, configurable en fase posterior).
- Acierto en casilla de quesito: gana el quesito de esa categor?a si no lo tiene; luego pasa turno (v1).
- Fallo o tiempo agotado: pasa turno.
- **Fase final (confirmada):** cuando un jugador consigue los 6 quesitos, debe ir a la **casilla central**. En la central se le hace una pregunta de cada categor?a.
  - Si falla una pregunta en la central: pasa el turno.
  - En su siguiente turno, sigue en la fase final y debe continuar respondiendo las preguntas de categor?as pendientes en la central (no reinicia quesitos).
  - Las preguntas de la central se van marcando como acertadas por categor?a hasta completar las 6.
- **Victoria:** primer jugador que completa todo: 6 quesitos + acierto de una pregunta de cada categor?a en la casilla central.
- Desconexi?n: jugador queda `disconnected`; el turno se pausa con timeout de gracia o salta seg?n configuraci?n; puede reconectar con mismo usuario y recuperar estado.

## 10. Funcionalidades implementadas
- Ninguna (solo anÃ¡lisis/planning).

## 11. Funcionalidades pendientes
### MVP (Fase 1-4)
- Bootstrap repo + Docker + DB + migraciones.
- Auth Google + perfil bÃ¡sico.
- Crear/unirse a partida por QR/cÃ³digo.
- Lobby en tiempo real.
- Motor de juego servidor + tablero/vista mÃ³vil sincronizados.
- IntegraciÃ³n 1 proveedor primero (The Trivia API recomendado) y luego OpenTDB.
- EstadÃ­sticas bÃ¡sicas.

### Fase posterior
- EstadÃ­sticas avanzadas/curiosas.
- Animaciones pulidas, sonidos, ranking global.
- TraducciÃ³n de preguntas.
- ModeraciÃ³n/reportes de preguntas.

## 12. Decisiones t?cnicas
- 2026-03-26: Se prioriza producto real jugable por fases; no implementar todo de golpe.
- 2026-03-26: Fuente de verdad del juego en backend.
- 2026-03-26: The Trivia API como proveedor inicial recomendado por categor?as limpias y menor fricci?n de rate limit; OpenTDB como segundo proveedor mediante adaptador.
- 2026-03-26: **Confirmado:** slug `trivial`, frontend React + Vite + TypeScript (web SPA).
- 2026-03-26: **Confirmado:** traducci?n de preguntas al momento en backend (objetivo v1), con cach? y fallback a ingl?s.
- 2026-03-26: **Confirmado regla de victoria:** al completar 6 quesitos el jugador va a casilla central y debe acertar una pregunta de cada categor?a; si falla pasa turno y contin?a en siguiente turno desde categor?as pendientes en central. Gana quien complete 6 quesitos + 6 aciertos de central.
- 2026-03-26: Google OAuth se configurar? m?s tarde; preparar `.env.example` y docs.

## 13. Problemas conocidos / riesgos
- No hay repo Git inicializado.
- AmbigÃ¼edad de stack frontend vs AGENTS (RN/Expo preferente).
- Las dos APIs devuelven mayormente preguntas en inglÃ©s.
- OpenTDB tiene rate limit 1 req/5s/IP y lÃ­mite de categorÃ­a por request.
- Reglas exactas de Trivial (movimiento por tablero clÃ¡sico) pueden complejizar MVP; conviene simplificar tablero v1.
- Auth Google requiere configuraciÃ³n externa en Google Cloud (credenciales no disponibles).

## 14. ?ltimo estado de desarrollo
- Fase 0: an?lisis y plan definidos.
- Fase 1 (bootstrap): completada y commiteada (`d9dcf16`). Sin verificaci?n Docker en esta m?quina; `npm install/typecheck/build` OK.
- Fase 2 (datos + auth): implementada, pendiente de commit.
  - Prisma 6.6.0 + esquema inicial + migraci?n `20260326100000_init` (commiteado en `fd6a89e` junto con `AGENTS.md`, package y vars).
  - `backend/src/config/env.ts`, `backend/src/db/prisma.ts`.
  - Auth: `backend/src/modules/auth/{routes,session,guard}.ts` con Google OAuth2/OIDC (`google-auth-library`), `state` CSRF, verificaci?n de ID token en backend, sesi?n httpOnly con token hasheado en `AuthSession`, logout y rate limit.
  - Usuarios: `backend/src/modules/users/routes.ts` (`/api/me`, `PATCH /api/me`, `/api/me/history`), perfil + estad?sticas base.
  - Seguridad: Helmet, CORS configurable, rate limiting, cookie `secure` en producci?n.
  - `backend/Dockerfile` multi-stage con target `migrate`; `compose.yaml` a?ade servicio `migrations` (`prisma migrate deploy`) y dependencia `service_completed_successfully` antes de backend.
  - Frontend: login Google / perfil / logout / estado de servicios (`frontend/src/api.ts`, `App.tsx`, `styles.css`).
  - Docs: `docs/fase-2-datos-y-auth.md`; README actualizado.
  - Verificaciones: `prisma validate/generate` OK; `npm run build` backend y frontend OK; smoke local backend sin DB: `/api/info` 200, `/health` 503 (sin DB), `/api/auth/google` 503 (OAuth no configurado), `/api/me` 401.
  - `gh` est? instalado en `C:\Program Files\GitHub CLI\gh.exe` (v2.108.0) pero **no autenticado** (`gh auth status` pide `gh auth login`). Repo local sin remoto a?n.
- **Bloqueos de verificaci?n en esta m?quina:** Docker no instalado (sin `docker compose up`); Google OAuth sin credenciales; `gh` sin login.

## 15. Pr?ximos pasos
1. Commit de los cambios de Fase 2; cuando el usuario autentique `gh` y cree/configure el repo remoto, subir (`git remote add origin ... && git push`).
2. Verificar Fase 2 en entorno con Docker y credenciales Google (migraci?n + login real).
3. Fase 3: Socket.IO + salas + c?digo/QR + lobby en tiempo real (hasta 6 jugadores, host inicia/pausa/finaliza).
4. Fase 4: motor de juego + The Trivia API + traducci?n/cach? + UI tablero/m?vil.
5. Fase 5: OpenTDB + robustez/reconexi?n.
6. Fase 6: estad?sticas avanzadas/curiosas.
