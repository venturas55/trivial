# Fase 5 - OpenTDB y robustez del proveedor

## Estado

**En curso.** El adaptador y sus pruebas unitarias están implementados y se ha
validado una consulta real. Queda ejecutar una partida con MariaDB/Docker.

## Implementado

- Adaptador `backend/src/modules/questions/providers/opentdb.ts`.
- Token de sesión (`/api_token.php`) reutilizado entre peticiones.
- Peticiones de opción múltiple con `encode=url3986`.
- Mapeo de las seis categorías canónicas a categorías numéricas de OpenTDB.
- Normalización a cuatro opciones y deduplicación por hash del motor existente.
- Cola de proveedor con una petición como máximo cada cinco segundos.
- Manejo de `response_code`:
  - `1`: sin resultados, permite que el motor pruebe sus alternativas.
  - `3`/`4`: renueva el token.
  - `5`: espera y reintenta.
  - resto no válido: error explícito.
- Tests con `fetch` simulado para token, `encode`, `response_code=1` y renovación
  ante `response_code=4`.
- Selector de proveedor de la partida ya dirige `OPENTDB` al adaptador.

## Pendiente

- Confirmar partida completa con proveedor OpenTDB en Docker y dos clientes.
- Revisar reconexión durante una pregunta activa en la prueba manual multi-cliente.

## Verificación local

- `npm test`: 19/19.
- `npm run typecheck`: correcto.
- Docker y MariaDB no se pueden ejecutar en este equipo porque Docker no está instalado.
