import type { FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '../../db/prisma.js';
import { getSessionUser } from './session.js';

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const user = await getSessionUser(prisma, request);
  if (!user) {
    await reply.code(401).send({ error: 'UNAUTHORIZED' });
    return;
  }
  request.user = user;
}
