import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { requireAuth } from '../auth/guard.js';

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(40),
});

export async function userRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/me', { preHandler: requireAuth }, async (request) => {
    const user = request.user!;
    const stats = await prisma.playerStats.findUnique({
      where: { userId: user.id },
    });
    const categoryStats = await prisma.playerCategoryStats.findMany({
      where: { userId: user.id },
      orderBy: { questionsAnswered: 'desc' },
    });
    const failedQuestions = await prisma.answer.groupBy({
      by: ['questionUsedId'],
      where: { userId: user.id, isCorrect: false },
      _count: { questionUsedId: true },
      orderBy: { _count: { questionUsedId: 'desc' } },
      take: 1,
    });
    const mostFailedQuestion = failedQuestions[0]
      ? await prisma.questionUsed.findUnique({
          where: { id: failedQuestions[0].questionUsedId },
          select: { prompt: true, category: true },
        })
      : null;
    const baseStats = stats ?? {
      gamesPlayed: 0,
      gamesWon: 0,
      questionsAnswered: 0,
      questionsCorrect: 0,
      totalResponseMs: 0,
      bestStreak: 0,
      wedgesEarned: 0,
      fastestCorrectMs: null,
    };

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
      },
      stats: {
        ...baseStats,
        accuracy:
          baseStats.questionsAnswered > 0
            ? baseStats.questionsCorrect / baseStats.questionsAnswered
            : 0,
        averageResponseMs:
          baseStats.questionsAnswered > 0
            ? Math.round(baseStats.totalResponseMs / baseStats.questionsAnswered)
            : null,
      },
      categoryStats,
      curiosities: {
        mostFailedQuestion: mostFailedQuestion
          ? {
              prompt: mostFailedQuestion.prompt,
              category: mostFailedQuestion.category,
              failures: failedQuestions[0]._count.questionUsedId,
            }
          : null,
      },
    };
  });

  app.patch('/api/me', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = updateProfileSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        details: parsed.error.flatten(),
      });
    }

    const user = await prisma.user.update({
      where: { id: request.user!.id },
      data: { name: parsed.data.name },
      select: { id: true, name: true, email: true, avatarUrl: true },
    });

    return { user };
  });

  app.get('/api/me/history', { preHandler: requireAuth }, async (request) => {
    const user = request.user!;
    const participations = await prisma.gamePlayer.findMany({
      where: { userId: user.id },
      orderBy: { joinedAt: 'desc' },
      take: 20,
      include: {
        game: {
          select: {
            id: true,
            code: true,
            status: true,
            provider: true,
            difficulty: true,
            createdAt: true,
            startedAt: true,
            endedAt: true,
            winnerPlayerId: true,
          },
        },
      },
    });

    return {
      games: participations.map((p) => ({
        ...p.game,
        position: p.boardPosition,
        wedgesMask: p.wedgesMask,
        finalPendingMask: p.finalPendingMask,
        won: p.game.winnerPlayerId === user.id,
        questionsAnswered: p.questionsAnswered,
        questionsCorrect: p.questionsCorrect,
        bestStreak: p.bestStreak,
      })),
    };
  });
}
