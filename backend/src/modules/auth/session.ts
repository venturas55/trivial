import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PrismaClient, User } from '@prisma/client';
import { env } from '../../config/env.js';

export const SESSION_COOKIE = 'trivial_session';
export const OAUTH_STATE_COOKIE = 'trivial_oauth_state';
export const OAUTH_RETURN_COOKIE = 'trivial_oauth_return';

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateRandomState(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export async function createSession(
  db: PrismaClient,
  userId: string,
  reply: FastifyReply,
): Promise<void> {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(
    Date.now() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
  );

  await db.authSession.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt,
    },
  });

  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
}

export async function getUserBySessionToken(
  db: PrismaClient,
  token: string | undefined,
): Promise<User | null> {
  if (!token) return null;

  const session = await db.authSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });

  if (!session) return null;

  if (session.expiresAt <= new Date()) {
    await db.authSession
      .delete({ where: { id: session.id } })
      .catch(() => undefined);
    return null;
  }

  return session.user;
}

export async function getSessionUser(
  db: PrismaClient,
  request: FastifyRequest,
): Promise<User | null> {
  return getUserBySessionToken(db, request.cookies[SESSION_COOKIE]);
}

export async function destroySession(
  db: PrismaClient,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const token = request.cookies[SESSION_COOKIE];
  if (token) {
    await db.authSession.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  reply.clearCookie(SESSION_COOKIE, { path: '/' });
}
