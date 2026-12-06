export type MathOperation = 'add' | 'sub' | 'mul' | 'div';

export type DrillMode = 'standard' | 'weak_facts' | 'sprint';

export type AppView = 'setup' | 'practice' | 'scorecard' | 'progress' | 'leaderboard';

export interface PracticeConfig {
  operations: MathOperation[];
  rangeMin: number;
  rangeMax: number;
  questionCount: number;
  targetFastSec: number;
  allowNegativeSub: boolean;
  mode: DrillMode;
}

export interface QuestionItem {
  id: string;
  op: MathOperation;
  a: number;
  b: number;
  answer: number;
}

export interface AnswerRecord {
  questionId: string;
  op: MathOperation;
  a: number;
  b: number;
  expected: number;
  userAnswer: number | null;
  isCorrect: boolean;
  timeMs: number;
}

export interface SessionRecord {
  id: string;
  profileId: string;
  createdAt: number;
  operations: MathOperation[];
  rangeMin: number;
  rangeMax: number;
  targetFastSec: number;
  mode: DrillMode;
  totalCount: number;
  correctCount: number;
  accuracyPct: number;
  avgSpeedMs: number;
  fastestMs: number;
  totalTimeMs: number;
  bestStreak: number;
  xpEarned: number;
  isPersonalBestAccuracy: boolean;
  isPersonalBestSpeed: boolean;
  answers: AnswerRecord[];
}

export interface FactStat {
  key: string; // `${profileId}:${op}:${a}:${b}`
  profileId: string;
  op: MathOperation;
  a: number;
  b: number;
  attempts: number;
  correct: number;
  bestMs: number;
  lastMs: number;
  avgMs: number;
  lastCorrect: boolean;
  lastAttemptedAt: number;
}

export interface Profile {
  id: string;
  name: string;
  avatarColor: string;
  targetFastSec: number;
  createdAt: number;
  lastPlayedAt: number;
  xp: number;
  totalSolved: number;
  totalCorrect: number;
  bestAccuracyPct: number;
  bestAvgSpeedMs: number | null;
  bestStreak: number;
  unlockedBadges: string[];
}

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  tier: 'bronze' | 'silver' | 'gold';
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: 'first_drill',
    name: 'First Spark',
    description: 'Complete your first math practice session',
    tier: 'bronze',
  },
  {
    id: 'perfectionist',
    name: '100% Accuracy',
    description: 'Finish a session of 5+ questions with zero errors',
    tier: 'silver',
  },
  {
    id: 'speed_demon',
    name: 'Sub-2s Pace',
    description: 'Achieve an average answer speed under 2.00s in a session',
    tier: 'gold',
  },
  {
    id: 'streak_10',
    name: 'Hot Streak 10',
    description: 'Answer 10 questions correctly in a row',
    tier: 'silver',
  },
  {
    id: 'all_rounder',
    name: 'Quad Master',
    description: 'Practice all 4 operations (+, −, ×, ÷) in a single session',
    tier: 'silver',
  },
  {
    id: 'century_solver',
    name: '100 Facts Club',
    description: 'Solve 100 total math problems on your profile',
    tier: 'gold',
  },
  {
    id: 'getting_faster',
    name: 'Speed Climber',
    description: 'Beat your previous session average speed across attempts',
    tier: 'bronze',
  },
  {
    id: 'lightning_reflex',
    name: 'Lightning Reflex',
    description: 'Answer a single problem correctly in under 1.00s',
    tier: 'gold',
  },
];

export const OP_META: Record<
  MathOperation,
  { symbol: string; label: string; shortLabel: string; color: string }
> = {
  add: { symbol: '+', label: 'Addition', shortLabel: 'Add', color: '#1D5CE5' },
  sub: { symbol: '−', label: 'Subtraction', shortLabel: 'Sub', color: '#0EA5E9' },
  mul: { symbol: '×', label: 'Multiplication', shortLabel: 'Mul', color: '#E45735' },
  div: { symbol: '÷', label: 'Division', shortLabel: 'Div', color: '#059669' },
};

export const AVATAR_COLORS = [
  '#1D5CE5',
  '#E45735',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#0284C7',
];

export function getProfileLevel(xp: number): {
  level: number;
  title: string;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  const thresholds = [0, 100, 250, 500, 850, 1300, 1900, 2700, 3800, 5200];
  const titles = [
    'Apprentice',
    'Number Explorer',
    'Calculator',
    'Mental Sprinter',
    'Speedster',
    'Equation Ace',
    'Matrix Master',
    'Lab Prodigy',
    'Grandmaster',
    'Math Legend',
  ];

  let level = 1;
  for (let i = 0; i < thresholds.length; i++) {
    if (xp >= thresholds[i]) {
      level = i + 1;
    }
  }

  const currentFloor = thresholds[level - 1] ?? 0;
  const nextCeil = thresholds[level] ?? currentFloor + 1500;
  const span = Math.max(1, nextCeil - currentFloor);
  const progressPct = Math.min(100, Math.round(((xp - currentFloor) / span) * 100));

  return {
    level,
    title: titles[Math.min(level - 1, titles.length - 1)],
    currentLevelXp: xp - currentFloor,
    nextLevelXp: span,
    progressPct,
  };
}
