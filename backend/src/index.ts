import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { allowedOrigins, env, isGoogleOAuthEnabled } from './config/env.js';
import { disconnectPrisma, prisma } from './db/prisma.js';
import { authRoutes } from './modules/auth/routes.js';
import { userRoutes } from './modules/users/routes.js';

const app = Fastify({ logger: true });

await app.register(helmet);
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

app.get('/health', async (_request, reply) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      ok: true,
      service: 'trivial-backend',
      status: 'healthy',
      db: 'up',
      timestamp: new Date().toISOString(),
      version: '0.2.0',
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
    phase: 'fase-2-datos-y-auth',
    auth: {
      googleEnabled: isGoogleOAuthEnabled,
    },
    realtime: 'pending',
    gameEngine: 'pending',
    triviaProviders: ['the-trivia-api', 'opentdb'],
    translationProvider: env.TRANSLATION_PROVIDER,
  };
});

const start = async () => {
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
  await app.close().catch(() => undefined);
  await disconnectPrisma().catch(() => undefined);
  process.exit(0);
};

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

await start();
