import 'dotenv/config';
import { z } from 'zod';

const envSchema = z
  .object({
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

    TRANSLATION_PROVIDER: z.enum(['none', 'libretranslate', 'deepl', 'lara']).default('none'),
    TRANSLATION_TARGET_LANG: z.string().default('es'),
    LIBRETRANSLATE_URL: z.string().default('http://localhost:5000'),
    TRANSLATION_API_KEY: z.string().default(''),
    LARA_ACCESS_KEY_ID: z.string().trim().default(''),
    LARA_ACCESS_KEY_SECRET: z.string().trim().default(''),
    OPENTDB_BASE_URL: z.string().default('https://opentdb.com'),
    FRONTEND_DIST_DIR: z.string().default('../frontend/dist'),
  })
  .superRefine((value, ctx) => {
    if (value.TRANSLATION_PROVIDER === 'lara') {
      for (const key of ['LARA_ACCESS_KEY_ID', 'LARA_ACCESS_KEY_SECRET'] as const) {
        if (!value[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'Requerida por Lara' });
      }
    }
    if (value.NODE_ENV !== 'production') return;
    if (value.SESSION_SECRET === 'change-me-in-production' || value.SESSION_SECRET.length < 32) {
      ctx.addIssue({
        code: 'custom',
        path: ['SESSION_SECRET'],
        message: 'En producción SESSION_SECRET debe ser un secreto de al menos 32 caracteres',
      });
    }
    if (value.DATABASE_URL.includes('change-me')) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'En producción DATABASE_URL no puede usar credenciales de ejemplo',
      });
    }
    if (!value.FRONTEND_URL.startsWith('https://')) {
      ctx.addIssue({
        code: 'custom',
        path: ['FRONTEND_URL'],
        message: 'En producción FRONTEND_URL debe usar HTTPS',
      });
    }
    const origins = value.CORS_ORIGIN.split(',').map((origin) => origin.trim());
    if (origins.some((origin) => !origin.startsWith('https://'))) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGIN'],
        message: 'En producción CORS_ORIGIN solo puede contener orígenes HTTPS',
      });
    }
    if (
      value.GOOGLE_OAUTH_ENABLED !== 'true' ||
      !value.GOOGLE_CLIENT_ID ||
      !value.GOOGLE_CLIENT_SECRET ||
      !value.GOOGLE_CALLBACK_URL.startsWith('https://')
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_OAUTH_ENABLED'],
        message: 'Google OAuth HTTPS debe estar configurado en producción',
      });
    }
  });

export const env = envSchema.parse(process.env);

export const allowedOrigins = env.CORS_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const isGoogleOAuthEnabled =
  env.GOOGLE_OAUTH_ENABLED === 'true' &&
  env.GOOGLE_CLIENT_ID.length > 0 &&
  env.GOOGLE_CLIENT_SECRET.length > 0;
