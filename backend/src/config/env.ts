import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  BACKEND_PORT: z.coerce.number().int().positive().default(3000),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('mysql://trivial:change-me@database:3306/trivial'),
  SESSION_SECRET: z.string().min(1).default('change-me-in-production'),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(7),

  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GOOGLE_CALLBACK_URL: z
    .string()
    .default('http://localhost:3000/api/auth/google/callback'),
  GOOGLE_OAUTH_ENABLED: z.enum(['true', 'false']).default('false'),

  TRANSLATION_PROVIDER: z.enum(['none', 'libretranslate', 'deepl']).default('none'),
  TRANSLATION_TARGET_LANG: z.string().default('es'),
  LIBRETRANSLATE_URL: z.string().default('http://localhost:5000'),
  TRANSLATION_API_KEY: z.string().default(''),
  OPENTDB_BASE_URL: z.string().default('https://opentdb.com'),
  FRONTEND_DIST_DIR: z.string().default('../frontend/dist'),
});

export const env = envSchema.parse(process.env);

export const allowedOrigins = env.CORS_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const isGoogleOAuthEnabled =
  env.GOOGLE_OAUTH_ENABLED === 'true' &&
  env.GOOGLE_CLIENT_ID.length > 0 &&
  env.GOOGLE_CLIENT_SECRET.length > 0;
