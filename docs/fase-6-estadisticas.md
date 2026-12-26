# Fase 6 - Estadísticas e historial

## Estado

**En curso.** El perfil ya expone métricas globales y por categoría. La
validación con datos reales queda reservada al entorno VPS, según el plan.

## Implementado

- Corrección de `gamesPlayed`: se cuenta al iniciar una partida y no al
  responder la primera pregunta.
- `/api/me` devuelve:
  - partidas jugadas y ganadas;
  - preguntas respondidas y acertadas;
  - porcentaje de acierto;
  - racha máxima;
  - quesitos obtenidos;
  - respuesta correcta más rápida;
  - tiempo medio de respuesta;
  - estadísticas por categoría.
- La pantalla principal muestra el resumen disponible de la cuenta.
- Ruta `/profile` con perfil, tarjetas de métricas, estadísticas por categoría,
  curiosidades e historial reciente.
- Curiosidad de pregunta más fallada calculada desde `Answer` agrupando por
  pregunta.
- El historial marca las partidas ganadas por el usuario.
- Los cálculos de porcentaje, media de respuesta y categoría más fallada tienen
  tests unitarios en `backend/tests/stats.test.ts`.
- `/api/me/history` conserva el historial de las últimas 20 participaciones.

## Pendiente

- Estadísticas curiosas: jugador más rápido, mayor remontada y pregunta más
  fallada.
- Validación con partidas persistidas en MariaDB del VPS.
