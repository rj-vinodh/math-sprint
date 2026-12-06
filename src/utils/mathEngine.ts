import { AnswerRecord, DrillMode, FactStat, MathOperation, PracticeConfig, QuestionItem } from '../types/math';

function randomInt(min: number, max: number): number {
  const lo = Math.ceil(Math.min(min, max));
  const hi = Math.floor(Math.max(min, max));
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}

export function computeExpected(op: MathOperation, a: number, b: number): number {
  switch (op) {
    case 'add':
      return a + b;
    case 'sub':
      return a - b;
    case 'mul':
      return a * b;
    case 'div':
      return b === 0 ? 0 : Math.round(a / b);
  }
}

export function formatEquation(op: MathOperation, a: number, b: number): string {
  const sym = op === 'add' ? '+' : op === 'sub' ? '−' : op === 'mul' ? '×' : '÷';
  return `${a} ${sym} ${b}`;
}

export function generateQuestions(
  config: PracticeConfig,
  factStats: FactStat[] = [],
): QuestionItem[] {
  const ops = config.operations.length > 0 ? config.operations : (['mul'] as MathOperation[]);
  const min = Math.min(config.rangeMin, config.rangeMax);
  const max = Math.max(config.rangeMin, config.rangeMax);
  const count = config.mode === 'sprint' ? 60 : Math.max(1, config.questionCount);

  // Build weighted pool of weak facts if in weak_facts mode
  const weakPool = factStats
    .filter((f) => ops.includes(f.op))
    .filter((f) => {
      // Check if numbers fit roughly in range
      if (f.op === 'div') {
        const quotient = f.b !== 0 ? f.a / f.b : 0;
        return f.b >= Math.max(1, min) && f.b <= max && quotient >= min && quotient <= max;
      }
      return f.a >= min && f.a <= max && f.b >= min && f.b <= max;
    })
    .map((f) => {
      const errorRate = f.attempts > 0 ? 1 - f.correct / f.attempts : 0;
      const speedPenalty = f.avgMs / (config.targetFastSec * 1000);
      const weight = errorRate * 5 + speedPenalty + (f.lastCorrect ? 0 : 2);
      return { fact: f, weight };
    })
    .filter((item) => item.weight > 0.85)
    .sort((a, b) => b.weight - a.weight);

  const questions: QuestionItem[] = [];
  let prevSig = '';

  for (let i = 0; i < count; i++) {
    let op: MathOperation;
    let a = 1;
    let b = 1;
    let answer = 0;

    // In weak_facts mode, 70% from weak pool if available
    if (config.mode === 'weak_facts' && weakPool.length > 0 && Math.random() < 0.75) {
      const topSlice = weakPool.slice(0, Math.min(weakPool.length, 15));
      const pick = topSlice[Math.floor(Math.random() * topSlice.length)].fact;
      op = pick.op;
      a = pick.a;
      b = pick.b;
      answer = computeExpected(op, a, b);
    } else {
      let attempts = 0;
      do {
        op = ops[Math.floor(Math.random() * ops.length)];
        if (op === 'div') {
          const divisorLo = Math.max(1, min);
          const divisorHi = Math.max(divisorLo, max);
          const quotientLo = Math.max(0, min);
          const quotientHi = Math.max(quotientLo, max);
          b = randomInt(divisorLo, divisorHi);
          const q = randomInt(quotientLo, quotientHi);
          a = b * q;
          answer = q;
        } else if (op === 'sub') {
          let x = randomInt(min, max);
          let y = randomInt(min, max);
          if (!config.allowNegativeSub && x < y) {
            [x, y] = [y, x];
          }
          a = x;
          b = y;
          answer = a - b;
        } else {
          a = randomInt(min, max);
          b = randomInt(min, max);
          answer = computeExpected(op, a, b);
        }
        attempts++;
      } while (`${op}:${a}:${b}` === prevSig && attempts < 6);
    }

    prevSig = `${op}:${a}:${b}`;
    questions.push({
      id: `q-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      op,
      a,
      b,
      answer,
    });
  }

  return questions;
}

export function calculateSessionMetrics(
  answers: AnswerRecord[],
  targetFastSec: number,
  mode: DrillMode,
) {
  const totalCount = answers.length;
  const correctAnswers = answers.filter((a) => a.isCorrect);
  const correctCount = correctAnswers.length;
  const accuracyPct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

  const totalTimeMs = answers.reduce((sum, a) => sum + a.timeMs, 0);
  const avgSpeedMs = totalCount > 0 ? Math.round(totalTimeMs / totalCount) : 0;
  const fastestMs =
    correctAnswers.length > 0
      ? Math.min(...correctAnswers.map((a) => a.timeMs))
      : totalCount > 0
        ? Math.min(...answers.map((a) => a.timeMs))
        : 0;

  let bestStreak = 0;
  let currentStreak = 0;
  for (const ans of answers) {
    if (ans.isCorrect) {
      currentStreak++;
      if (currentStreak > bestStreak) bestStreak = currentStreak;
    } else {
      currentStreak = 0;
    }
  }

  // Gamified XP calculation
  const targetMs = targetFastSec * 1000;
  let xpEarned = correctCount * 10;
  for (const ans of correctAnswers) {
    if (ans.timeMs <= targetMs * 0.6) xpEarned += 10;
    else if (ans.timeMs <= targetMs) xpEarned += 5;
  }
  if (accuracyPct === 100 && totalCount >= 5) xpEarned += 25;
  if (mode === 'weak_facts') xpEarned += Math.round(correctCount * 4);
  xpEarned += bestStreak * 2;

  return {
    totalCount,
    correctCount,
    accuracyPct,
    avgSpeedMs,
    fastestMs,
    totalTimeMs,
    bestStreak,
    xpEarned,
  };
}

export function getSpeedTier(
  timeMs: number,
  isCorrect: boolean,
  targetFastSec: number,
): 'fast' | 'moderate' | 'slow' {
  if (!isCorrect) return 'slow';
  const fastThresholdMs = targetFastSec * 1000;
  const moderateThresholdMs = Math.max(fastThresholdMs * 2, fastThresholdMs + 2500);
  if (timeMs <= fastThresholdMs) return 'fast';
  if (timeMs <= moderateThresholdMs) return 'moderate';
  return 'slow';
}
