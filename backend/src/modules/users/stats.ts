export type StatsRecord = {
  gamesPlayed: number;
  gamesWon: number;
  questionsAnswered: number;
  questionsCorrect: number;
  totalResponseMs: number;
  bestStreak: number;
  wedgesEarned: number;
  fastestCorrectMs: number | null;
};

export type StatsSummary = StatsRecord & {
  accuracy: number;
  averageResponseMs: number | null;
};

export function summarizeStats(stats: StatsRecord): StatsSummary {
  return {
    ...stats,
    accuracy:
      stats.questionsAnswered > 0
        ? stats.questionsCorrect / stats.questionsAnswered
        : 0,
    averageResponseMs:
      stats.questionsAnswered > 0
        ? Math.round(stats.totalResponseMs / stats.questionsAnswered)
        : null,
  };
}

export type CategoryStatsRecord = {
  category: string;
  questionsAnswered: number;
  questionsCorrect: number;
};

export function categoryAccuracy(stats: CategoryStatsRecord): number {
  return stats.questionsAnswered > 0
    ? stats.questionsCorrect / stats.questionsAnswered
    : 0;
}

export function mostFailedCategory(
  stats: CategoryStatsRecord[],
): CategoryStatsRecord | null {
  return (
    stats
      .filter((item) => item.questionsAnswered > 0)
      .sort((a, b) => categoryAccuracy(a) - categoryAccuracy(b))[0] ?? null
  );
}
