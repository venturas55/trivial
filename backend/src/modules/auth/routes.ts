import type { FastifyInstance } from 'fastify';
import { OAuth2Client } from 'google-auth-library';
import { env, isGoogleOAuthEnabled } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import {
  createSession,
  destroySession,
  generateRandomState,
  OAUTH_STATE_COOKIE,
} from './session.js';

type GoogleCallbackQuery = {
  code?: string;
  state?: string;
  error?: string;
};

const googleClient = new OAuth2Client(
  env.GOOGLE_CLIENT_ID,
  env.GOOGLE_CLIENT_SECRET,
  env.GOOGLE_CALLBACK_URL,
);

const authRateLimit = {
  rateLimit: { max: 20, timeWindow: '1 minute' },
};

function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
  };
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/auth/google',
    { config: authRateLimit },
    async (_request, reply) => {
      if (!isGoogleOAuthEnabled) {
        return reply.code(503).send({
          error: 'GOOGLE_OAUTH_NOT_CONFIGURED',
          message: 'Configura GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y GOOGLE_OAUTH_ENABLED=true',
        });
      }

      const state = generateRandomState();
      reply.setCookie(OAUTH_STATE_COOKIE, state, {
        ...cookieOptions(),
        maxAge: 600,
      });

      const authorizationUrl = googleClient.generateAuthUrl({
        access_type: 'online',
        scope: ['openid', 'email', 'profile'],
        state,
        prompt: 'select_account',
      });

      return reply.redirect(authorizationUrl);
    },
  );

  app.get<{ Querystring: GoogleCallbackQuery }>(
    '/api/auth/google/callback',
    { config: authRateLimit },
    async (request, reply) => {
      const { code, state, error } = request.query;
      const expectedState = request.cookies[OAUTH_STATE_COOKIE];
      reply.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });

      const redirectError = (reason: string) =>
        reply.redirect(`${env.FRONTEND_URL}/?auth_error=${encodeURIComponent(reason)}`);

      if (error) return redirectError('google_denied');
      if (!code || !state || !expectedState || state !== expectedState) {
        return redirectError('invalid_state');
      }
      if (!isGoogleOAuthEnabled) return redirectError('oauth_disabled');

      try {
        const { tokens } = await googleClient.getToken(code);
        if (!tokens.id_token) return redirectError('missing_id_token');

        // Verifica emisor, audiencia, firma y caducidad del ID token de Google.
        const ticket = await googleClient.verifyIdToken({
          idToken: tokens.id_token,
          audience: env.GOOGLE_CLIENT_ID,
        });
        const payload = ticket.getPayload();
        if (!payload?.sub) return redirectError('invalid_identity');

        const name =
          payload.name?.trim() || payload.email?.split('@')[0] || 'Jugador';
        const avatarUrl = payload.picture ?? null;
        const email = payload.email ?? null;
        const now = new Date();

        const user = await prisma.user.upsert({
          where: { googleSub: payload.sub },
          create: {
            googleSub: payload.sub,
            email,
            name,
            avatarUrl,
            lastLoginAt: now,
          },
          update: {
            email,
            name,
            avatarUrl,
            lastLoginAt: now,
          },
        });

        await prisma.playerStats.upsert({
          where: { userId: user.id },
          create: { userId: user.id },
          update: {},
        });

        await createSession(prisma, user.id, reply);
        return reply.redirect(`${env.FRONTEND_URL}/?auth=ok`);
      } catch (err) {
        request.log.warn(
          `Google OAuth callback failed: ${err instanceof Error ? err.message : 'unknown'}`,
        );
        return redirectError('oauth_failed');
      }
    },
  );

  app.post(
    '/api/auth/logout',
    { config: authRateLimit },
    async (request, reply) => {
      await destroySession(prisma, request, reply);
      return { ok: true };
    },
  );
}
