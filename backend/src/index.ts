import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { allowedOrigins, env, isGoogleOAuthEnabled } from './config/env.js';
import { disconnectPrisma, prisma } from './db/prisma.js';
import { authRoutes } from './modules/auth/routes.js';
import { gameRoutes } from './modules/games/routes.js';
import { stopAllTimers } from './modules/games/engine.js';
import { resetConnections } from './modules/games/service.js';
import { CATEGORIES } from './modules/questions/categories.js';
import { userRoutes } from './modules/users/routes.js';
import { createRealtime } from './realtime/socket.js';
import { registerFrontendStatic } from './static.js';

const app = Fastify({
  logger: true,
  // Detrás de Nginx, limita peticiones por la IP real del jugador y no por la del proxy.
  trustProxy: ['loopback', 'linklocal', 'uniquelocal'],
});
const io = createRealtime(app);

await app.register(helmet, {
  contentSecurityPolicy: {
    directives: {
      // Avatares de Google.
      'img-src': ["'self'", 'data:', 'https:'],
      'connect-src': ["'self'", 'ws:', 'wss:'],
      // Forzar HTTPS deja la página en blanco al abrirla por http://<IP-LAN>:3000.
      'upgrade-insecure-requests': env.NODE_ENV === 'production' ? [] : null,
    },
  },
});
await app.register(cors, {
  origin: allowedOrigins,
  credentials: true,
});
await app.register(cookie);
await app.register(rateLimit, {
  max: 300,
  timeWindow: '1 minute',
});

await app.register(authRoutes);
await app.register(userRoutes);
await gameRoutes(app, io);
await registerFrontendStatic(app, env.FRONTEND_DIST_DIR);

app.get('/health', async (_request, reply) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      ok: true,
      service: 'trivial-backend',
      status: 'healthy',
      db: 'up',
      timestamp: new Date().toISOString(),
      version: '0.7.1',
    };
  } catch {
    return reply.code(503).send({
      ok: false,
      service: 'trivial-backend',
      status: 'degraded',
      db: 'down',
      timestamp: new Date().toISOString(),
    });
  }
});

app.get('/api/info', async () => {
  return {
    name: 'Trivial',
    phase: 'fase-7-preparacion-despliegue',
    auth: {
      googleEnabled: isGoogleOAuthEnabled,
    },
    realtime: 'socket.io',
    gameEngine: 'active',
    categories: CATEGORIES,
    triviaProviders: ['the-trivia-api', 'opentdb'],
    translationProvider: env.TRANSLATION_PROVIDER,
  };
});

const start = async () => {
  await resetConnections().catch((err) =>
    app.log.warn({ err }, 'No se pudieron reiniciar las conexiones de jugadores'),
  );
  try {
    await app.listen({ port: env.BACKEND_PORT, host: '0.0.0.0' });
  } catch (err) {
    app.log.error(err);
    await disconnectPrisma().catch(() => undefined);
    process.exit(1);
  }
};

let shuttingDown = false;
const shutdown = async (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info(`Received ${signal}, shutting down`);
  stopAllTimers();
  io.disconnectSockets(true);
  await app.close().catch(() => undefined);
  await disconnectPrisma().catch(() => undefined);
  process.exit(0);
};

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

await start();
