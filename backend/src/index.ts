import Fastify from 'fastify';
import cors from '@fastify/cors';
import 'dotenv/config';

const app = Fastify({
  logger: true,
});

const port = Number(process.env.BACKEND_PORT ?? process.env.PORT ?? 3000);
const host = '0.0.0.0';
const corsOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:5173';

await app.register(cors, {
  origin: corsOrigin,
  credentials: true,
});

app.get('/health', async () => {
  return {
    ok: true,
    service: 'trivial-backend',
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: '0.1.0',
  };
});

app.get('/api/info', async () => {
  return {
    name: 'Trivial',
    phase: 'fase-1-bootstrap',
    realtime: 'pending',
    auth: 'pending',
    gameEngine: 'pending',
    triviaProviders: ['the-trivia-api', 'opentdb'],
    translationProvider: process.env.TRANSLATION_PROVIDER ?? 'none',
  };
});

const start = async () => {
  try {
    await app.listen({ port, host });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

await start();
