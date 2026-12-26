import type { AnswerResult } from '@prisma/client';

export type PublicQuestionView = {
  id: string;
  category: string;
  optionCount: number;
  deadlineAt: string;
  timeSec: number;
  isWedge: boolean;
  isCenter: boolean;
};

export type PrivateQuestionView = PublicQuestionView & {
  prompt: string;
  options: string[];
  language: string;
  translated: boolean;
};

export type PublicTurnState = {
  id: string;
  turnNumber: number;
  playerId: string;
  diceValue: number | null;
  category: string | null;
  deadlineAt: string | null;
  question: PublicQuestionView | null;
  moveOptions: Array<{
    position: number;
    path: number[];
    category: string;
    isWedge: boolean;
    isRollAgain: boolean;
    isCenter: boolean;
  }>;
};

export type PublicAnswerResult = {
  playerId: string;
  category: string;
  result: AnswerResult;
  correctOptionIndex: number | null;
  responseMs: number | null;
  earnedWedge: boolean;
  clearedCenterCategory: string | null;
  winner: boolean;
  rollAgain: boolean;
  at: string;
};
