import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Flame,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Zap,
} from 'lucide-react';
import {
  AnswerRecord,
  FactStat,
  MathOperation,
  OP_META,
  Profile,
  SessionRecord,
} from '../types/math';
import { computeExpected, getSpeedTier } from '../utils/mathEngine';
import { ThreeDinoMascot } from './three/ThreeDinoMascot';

interface ScoreCardViewProps {
  profile: Profile;
  session: SessionRecord | null;
  allSessions: SessionRecord[];
  factStats: FactStat[];
  onPlayAgain: () => void;
  onDrillWeak: (op?: MathOperation) => void;
  onChangeSettings: () => void;
  onOpenProgress: () => void;
}

type ScoreTab = 'overview' | MathOperation;
type ScopeMode = 'session' | 'all_time';

interface CellMetric {
  a: number;
  b: number;
  expected: number;
  attempts: number;
  correct: number;
  avgMs: number;
  bestMs: number;
  lastMs: number;
  lastCorrect: boolean;
}

export function ScoreCardView({
  profile,
  session,
  allSessions,
  factStats,
  onPlayAgain,
  onDrillWeak,
  onChangeSettings,
  onOpenProgress,
}: ScoreCardViewProps) {
  const [scope, setScope] = useState<ScopeMode>(session ? 'session' : 'all_time');
  const [activeTab, setActiveTab] = useState<ScoreTab>(() => {
    if (session && session.operations.length === 1) return session.operations[0];
    return 'overview';
  });
  const [inspectedCell, setInspectedCell] = useState<CellMetric | null>(null);

  const effectiveScope: ScopeMode = session ? scope : 'all_time';
  const targetFastSec = session?.targetFastSec ?? profile.targetFastSec ?? 2.5;

  // Aggregate metrics for active scope
  const summary = useMemo(() => {
    if (effectiveScope === 'session' && session) {
      return {
        count: session.totalCount,
        correct: session.correctCount,
        accuracyPct: session.accuracyPct,
        avgSpeedMs: session.avgSpeedMs,
        fastestMs: session.fastestMs,
        bestStreak: session.bestStreak,
      };
    }

    const totalCount = allSessions.reduce((s, x) => s + x.totalCount, 0);
    const totalCorrect = allSessions.reduce((s, x) => s + x.correctCount, 0);
    const totalTime = allSessions.reduce((s, x) => s + x.totalTimeMs, 0);
    const fastestMs =
      allSessions.length > 0
        ? Math.min(...allSessions.filter((s) => s.fastestMs > 0).map((s) => s.fastestMs))
        : 0;
    const bestStreak =
      allSessions.length > 0 ? Math.max(...allSessions.map((s) => s.bestStreak)) : 0;

    return {
      count: totalCount,
      correct: totalCorrect,
      accuracyPct: totalCount > 0 ? Math.round((totalCorrect / totalCount) * 100) : 0,
      avgSpeedMs: totalCount > 0 ? Math.round(totalTime / totalCount) : 0,
      fastestMs: Number.isFinite(fastestMs) ? fastestMs : 0,
      bestStreak,
    };
  }, [allSessions, effectiveScope, session]);

  // Per-operation stats for tabs & cell matrix
  const perOpData = useMemo(() => {
    const map: Record<
      MathOperation,
      {
        answers: AnswerRecord[];
        cellMap: Map<string, CellMetric>;
        accuracyPct: number | null;
        avgMs: number;
        bestMs: number;
        attempts: number;
        correct: number;
      }
    > = {
      add: { answers: [], cellMap: new Map(), accuracyPct: null, avgMs: 0, bestMs: 0, attempts: 0, correct: 0 },
      sub: { answers: [], cellMap: new Map(), accuracyPct: null, avgMs: 0, bestMs: 0, attempts: 0, correct: 0 },
      mul: { answers: [], cellMap: new Map(), accuracyPct: null, avgMs: 0, bestMs: 0, attempts: 0, correct: 0 },
      div: { answers: [], cellMap: new Map(), accuracyPct: null, avgMs: 0, bestMs: 0, attempts: 0, correct: 0 },
    };

    if (effectiveScope === 'session' && session) {
      for (const ans of session.answers) {
        const bucket = map[ans.op];
        bucket.answers.push(ans);
        bucket.attempts += 1;
        if (ans.isCorrect) bucket.correct += 1;

        const key = `${ans.a}:${ans.b}`;
        const prev = bucket.cellMap.get(key);
        if (!prev) {
          bucket.cellMap.set(key, {
            a: ans.a,
            b: ans.b,
            expected: ans.expected,
            attempts: 1,
            correct: ans.isCorrect ? 1 : 0,
            avgMs: ans.timeMs,
            bestMs: ans.timeMs,
            lastMs: ans.timeMs,
            lastCorrect: ans.isCorrect,
          });
        } else {
          const nextAtt = prev.attempts + 1;
          bucket.cellMap.set(key, {
            ...prev,
            attempts: nextAtt,
            correct: prev.correct + (ans.isCorrect ? 1 : 0),
            avgMs: Math.round((prev.avgMs * prev.attempts + ans.timeMs) / nextAtt),
            bestMs: Math.min(prev.bestMs, ans.timeMs),
            lastMs: ans.timeMs,
            lastCorrect: ans.isCorrect,
          });
        }
      }

      (['add', 'sub', 'mul', 'div'] as MathOperation[]).forEach((op) => {
        const b = map[op];
        if (b.attempts > 0) {
          b.accuracyPct = Math.round((b.correct / b.attempts) * 100);
          b.avgMs = Math.round(b.answers.reduce((s, x) => s + x.timeMs, 0) / b.attempts);
          b.bestMs = Math.min(...b.answers.map((x) => x.timeMs));
        }
      });
    } else {
      for (const f of factStats) {
        const bucket = map[f.op];
        bucket.attempts += f.attempts;
        bucket.correct += f.correct;
        const expected = computeExpected(f.op, f.a, f.b);
        bucket.cellMap.set(`${f.a}:${f.b}`, {
          a: f.a,
          b: f.b,
          expected,
          attempts: f.attempts,
          correct: f.correct,
          avgMs: f.avgMs,
          bestMs: f.bestMs,
          lastMs: f.lastMs,
          lastCorrect: f.lastCorrect,
        });
      }

      (['add', 'sub', 'mul', 'div'] as MathOperation[]).forEach((op) => {
        const b = map[op];
        if (b.attempts > 0) {
          b.accuracyPct = Math.round((b.correct / b.attempts) * 100);
          const cells = Array.from(b.cellMap.values());
          const weightedSum = cells.reduce((s, c) => s + c.avgMs * c.attempts, 0);
          b.avgMs = Math.round(weightedSum / b.attempts);
          b.bestMs = Math.min(...cells.map((c) => c.bestMs));
        }
      });
    }

    return map;
  }, [effectiveScope, factStats, session]);

  // Determine grid axis numbers for the selected operation tab
  const matrixAxes = useMemo(() => {
    if (activeTab === 'overview') return { cols: [] as number[], rows: [] as number[] };
    const cellMap = perOpData[activeTab].cellMap;
    const min = session?.rangeMin ?? 1;
    const max = session?.rangeMax ?? 10;

    // If range span <= 12, show full clean grid
    if (max - min + 1 <= 12) {
      const vals: number[] = [];
      for (let i = min; i <= max; i++) vals.push(i);
      return {
        cols: activeTab === 'div' ? vals.filter((v) => v > 0) : vals,
        rows: vals,
      };
    }

    // For large ranges (e.g. 1..50), gather attempted numbers + core 1..10 up to 10 cols/rows
    const colSet = new Set<number>();
    const rowSet = new Set<number>();
    cellMap.forEach((cell) => {
      if (activeTab === 'div') {
        colSet.add(cell.b);
        rowSet.add(cell.expected);
      } else {
        colSet.add(cell.a);
        rowSet.add(cell.b);
      }
    });
    for (let i = min; i <= Math.min(max, min + 9); i++) {
      if (colSet.size < 10 && (activeTab !== 'div' || i > 0)) colSet.add(i);
      if (rowSet.size < 10) rowSet.add(i);
    }
    return {
      cols: Array.from(colSet).sort((a, b) => a - b).slice(0, 12),
      rows: Array.from(rowSet).sort((a, b) => a - b).slice(0, 12),
    };
  }, [activeTab, perOpData, session]);

  if (!session && allSessions.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center max-w-xl mx-auto space-y-4">
        <h2 className="font-display text-2xl font-bold text-slate-900">No Scorecard Yet</h2>
        <p className="text-sm text-slate-600">
          Complete your first math practice session to see your per-fact speed heatmap and scorecard!
        </p>
        <button
          type="button"
          onClick={onChangeSettings}
          className="px-6 py-3 bg-[#E45735] text-white font-display font-bold rounded-xl cursor-pointer"
        >
          Start First Practice
        </button>
      </div>
    );
  }

  const coachMessage = session
    ? session.accuracyPct === 100
      ? `Awesome session! 100% across ${session.totalCount} questions! Explore each operation tab!`
      : `Great effort! ${session.correctCount}/${session.totalCount} right with ${(
          session.avgSpeedMs / 1000
        ).toFixed(2)}s average speed.`
    : `Here is ${profile.name}'s all-time fact mastery grid across ${summary.count} answers!`;

  const activeOpBucket = activeTab !== 'overview' ? perOpData[activeTab] : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-start">
      {/* Left Column: 3D Dino Mascot & Speech */}
      <div className="flex flex-row lg:flex-col items-center gap-4 lg:gap-3 lg:sticky lg:top-20">
        <div className="bg-white border border-[#1D5CE5] rounded-2xl px-4 py-3 shadow-sm flex-1 lg:w-full">
          <p className="text-sm text-slate-800 font-medium leading-relaxed">{coachMessage}</p>
        </div>
        <div className="w-28 h-28 sm:w-36 sm:h-36 lg:w-full lg:h-60 shrink-0">
          <ThreeDinoMascot
            mood={session && session.accuracyPct >= 90 ? 'celebrate' : 'idle'}
            activeOps={session?.operations || ['mul']}
          />
        </div>
      </div>

      {/* Main Scorecard Card */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-7 space-y-5 overflow-hidden">
        {/* Personal Best Banner */}
        {session && (session.isPersonalBestAccuracy || session.isPersonalBestSpeed) && effectiveScope === 'session' && (
          <div className="bg-[#F5A623] text-slate-950 font-display font-bold text-xs sm:text-sm text-center py-2 px-4 rounded-xl flex items-center justify-center gap-2">
            <Award className="w-4 h-4 shrink-0" />
            <span>
              PERSONAL BEST!{' '}
              {session.isPersonalBestAccuracy && `New Best Accuracy: ${session.accuracyPct}%`}
              {session.isPersonalBestAccuracy && session.isPersonalBestSpeed && ' · '}
              {session.isPersonalBestSpeed &&
                `Fastest Avg Speed: ${(session.avgSpeedMs / 1000).toFixed(2)}s`}
            </span>
          </div>
        )}

        {/* Header & Scope Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Session Score Card
            </h1>
            {session && effectiveScope === 'session' && (
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                +{session.xpEarned} XP earned · Target fast ≤ {targetFastSec}s
              </p>
            )}
          </div>

          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
            {session && (
              <button
                type="button"
                onClick={() => setScope('session')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveScope === 'session'
                    ? 'bg-[#1D5CE5] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                This Session ({session.totalCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => setScope('all_time')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                effectiveScope === 'all_time'
                  ? 'bg-[#1D5CE5] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All-Time ({allSessions.reduce((s, x) => s + x.totalCount, 0)})
            </button>
          </div>
        </div>

        {/* 4 KPI Stat Boxes */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-center">
            <div className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
              {summary.accuracyPct}%
            </div>
            <div className="text-[11px] font-semibold text-slate-500 mt-0.5 tabular-nums">
              Accuracy ({summary.correct}/{summary.count})
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-center">
            <div className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
              {(summary.avgSpeedMs / 1000).toFixed(2)}s
            </div>
            <div className="text-[11px] font-semibold text-slate-500 mt-0.5">Avg Speed</div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-center">
            <div className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
              {(summary.fastestMs / 1000).toFixed(2)}s
            </div>
            <div className="text-[11px] font-semibold text-slate-500 mt-0.5">Fastest Answer</div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-center">
            <div className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
              {summary.bestStreak}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 mt-0.5">Best Streak</div>
          </div>
        </div>

        {/* Operation Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('overview');
              setInspectedCell(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-[#1D5CE5] border-[#1D5CE5] text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Overview
          </button>

          {(['add', 'sub', 'mul', 'div'] as MathOperation[]).map((op) => {
            const meta = OP_META[op];
            const data = perOpData[op];
            const isActive = activeTab === op;
            return (
              <button
                key={op}
                type="button"
                onClick={() => {
                  setActiveTab(op);
                  setInspectedCell(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#1D5CE5] border-[#1D5CE5] text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="font-mono font-bold">{meta.symbol}</span>
                <span>{meta.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isActive ? 'text-blue-100' : 'text-slate-400'
                  }`}
                >
                  {data.accuracyPct !== null ? `${data.accuracyPct}%` : '—'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        {activeTab === 'overview' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="font-semibold text-sm text-slate-900">
                {effectiveScope === 'session' ? 'Question-by-Question Breakdown' : 'Operation Mastery Summary'}
              </h2>
              <span className="text-xs text-slate-500">Tap any operation tab above for its heatmap grid</span>
            </div>

            {effectiveScope === 'session' && session ? (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">#</th>
                      <th className="py-2.5 px-3 font-semibold">Equation</th>
                      <th className="py-2.5 px-3 font-semibold">Your Answer</th>
                      <th className="py-2.5 px-3 font-semibold">Time</th>
                      <th className="py-2.5 px-3 font-semibold">Pace Tier</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {session.answers.map((ans, idx) => {
                      const tier = getSpeedTier(ans.timeMs, ans.isCorrect, targetFastSec);
                      const sym = OP_META[ans.op].symbol;
                      return (
                        <tr key={`${ans.questionId}-${idx}`} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900 tabular-nums">
                            {ans.a} {sym} {ans.b} = {ans.expected}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums">
                            {ans.isCorrect ? (
                              <span className="text-emerald-700 font-semibold">{ans.userAnswer}</span>
                            ) : (
                              <span className="text-red-700 font-semibold">
                                {ans.userAnswer ?? '—'} (expected {ans.expected})
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700 tabular-nums">
                            {(ans.timeMs / 1000).toFixed(2)}s
                          </td>
                          <td className="py-2.5 px-3 text-xs font-semibold">
                            {tier === 'fast' && (
                              <span className="inline-flex items-center gap-1 text-emerald-700">
                                <Zap className="w-3.5 h-3.5" /> Fast
                              </span>
                            )}
                            {tier === 'moderate' && (
                              <span className="inline-flex items-center gap-1 text-amber-700">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Moderate
                              </span>
                            )}
                            {tier === 'slow' && (
                              <span className="inline-flex items-center gap-1 text-red-700">
                                <AlertTriangle className="w-3.5 h-3.5" />{' '}
                                {ans.isCorrect ? 'Slow' : 'Missed'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['add', 'sub', 'mul', 'div'] as MathOperation[]).map((op) => {
                  const meta = OP_META[op];
                  const d = perOpData[op];
                  return (
                    <button
                      key={op}
                      type="button"
                      onClick={() => setActiveTab(op)}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-slate-900">
                          <span className="font-mono mr-1.5">{meta.symbol}</span>
                          {meta.label}
                        </span>
                        <span className="font-mono text-sm font-bold text-[#1D5CE5] tabular-nums">
                          {d.accuracyPct !== null ? `${d.accuracyPct}%` : 'No attempts'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                        {d.attempts > 0
                          ? `${d.attempts} attempts · Avg ${(d.avgMs / 1000).toFixed(2)}s · Best ${(
                              d.bestMs / 1000
                            ).toFixed(2)}s`
                          : 'Click to view matrix'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Operation Heatmap Matrix View (like screenshot!) */
          <div className="space-y-3">
            {/* Operation Sub-header */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-slate-900">
                  {OP_META[activeTab].symbol} {OP_META[activeTab].label} Scorecard
                </span>
                {activeOpBucket &&
                  activeOpBucket.attempts > 0 &&
                  (activeOpBucket.accuracyPct! < 90 || activeOpBucket.avgMs > targetFastSec * 1000) && (
                    <span className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md">
                      Focus Here
                    </span>
                  )}
              </div>
              <div className="text-xs font-mono text-slate-700 tabular-nums">
                {activeOpBucket && activeOpBucket.attempts > 0
                  ? `${activeOpBucket.accuracyPct}% (${activeOpBucket.correct}/${activeOpBucket.attempts}) · Avg ${(
                      activeOpBucket.avgMs / 1000
                    ).toFixed(2)}s · Best ${(activeOpBucket.bestMs / 1000).toFixed(2)}s · Pairs ${
                      activeOpBucket.cellMap.size
                    }`
                  : 'No attempts in this view yet'}
              </div>
            </div>

            {/* Axis & Dual-Coded Speed Legend */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {activeTab === 'div'
                  ? 'X-Axis (→): Divisor · Y-Axis (↓): Quotient'
                  : 'X-Axis (→): 1st # · Y-Axis (↓): 2nd #'}
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <span className="w-3 h-3 rounded border border-emerald-500 bg-emerald-50 inline-block" />
                  ⚡ Fast ≤ {targetFastSec}s
                </span>
                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                  <span className="w-3 h-3 rounded border border-amber-500 bg-amber-50 inline-block" />
                  ● Moderate
                </span>
                <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                  <span className="w-3 h-3 rounded border border-red-500 bg-red-50 inline-block" />
                  ▲ Slow / Missed
                </span>
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <span className="w-3 h-3 rounded border border-slate-200 bg-slate-50 inline-block" />
                  Unattempted
                </span>
              </div>
            </div>

            {/* Interactive Cell Inspector Bar */}
            <div className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 font-mono tabular-nums min-h-[38px] flex items-center justify-between gap-2">
              {inspectedCell ? (
                <>
                  <span>
                    <strong className="text-slate-900">
                      {inspectedCell.a} {OP_META[activeTab].symbol} {inspectedCell.b} ={' '}
                      {inspectedCell.expected}
                    </strong>{' '}
                    · Attempts: {inspectedCell.attempts} ({inspectedCell.correct} correct) · Avg:{' '}
                    {(inspectedCell.avgMs / 1000).toFixed(2)}s · Best:{' '}
                    {(inspectedCell.bestMs / 1000).toFixed(2)}s
                  </span>
                  <span
                    className={
                      inspectedCell.lastCorrect ? 'text-emerald-700 font-bold' : 'text-red-700 font-bold'
                    }
                  >
                    {inspectedCell.lastCorrect ? '✓ Accurate' : '✕ Needs Practice'}
                  </span>
                </>
              ) : (
                <span className="font-sans text-slate-500">
                  Hover or tap any cell to inspect equation, speed, and accuracy.
                </span>
              )}
            </div>

            {/* Matrix Grid */}
            <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white p-2">
              <table className="w-full border-separate border-spacing-1 min-w-[540px]">
                <thead>
                  <tr>
                    <th className="w-12 py-1.5 px-2 rounded-lg bg-[#EFE7D6] text-slate-700 font-mono text-[11px] font-bold">
                      {OP_META[activeTab].symbol}
                    </th>
                    {matrixAxes.cols.map((colVal) => (
                      <th
                        key={colVal}
                        className="py-1.5 px-1 rounded-lg bg-[#EFE7D6] text-slate-800 font-mono text-xs font-bold tabular-nums"
                      >
                        {colVal}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrixAxes.rows.map((rowVal) => (
                    <tr key={rowVal}>
                      <th className="py-1.5 px-2 rounded-lg bg-[#EFE7D6] text-slate-800 font-mono text-xs font-bold tabular-nums sticky left-0 z-10">
                        {rowVal}
                      </th>
                      {matrixAxes.cols.map((colVal) => {
                        const a = activeTab === 'div' ? colVal * rowVal : colVal;
                        const b = activeTab === 'div' ? colVal : rowVal;
                        const cell = activeOpBucket?.cellMap.get(`${a}:${b}`);
                        const expected = computeExpected(activeTab, a, b);

                        let cellClasses =
                          'bg-slate-50 border-slate-200 text-slate-400 hover:border-slate-300';
                        let tierPrefix = '';
                        if (cell) {
                          const tier = getSpeedTier(cell.avgMs, cell.lastCorrect, targetFastSec);
                          if (tier === 'fast') {
                            cellClasses =
                              'bg-emerald-50 border-emerald-500 text-emerald-900 font-bold';
                            tierPrefix = '⚡';
                          } else if (tier === 'moderate') {
                            cellClasses =
                              'bg-amber-50 border-amber-500 text-amber-900 font-bold';
                            tierPrefix = '●';
                          } else {
                            cellClasses = 'bg-red-50 border-red-500 text-red-900 font-bold';
                            tierPrefix = '▲';
                          }
                        }

                        return (
                          <td key={`${colVal}-${rowVal}`}>
                            <button
                              type="button"
                              onMouseEnter={() =>
                                setInspectedCell(
                                  cell || {
                                    a,
                                    b,
                                    expected,
                                    attempts: 0,
                                    correct: 0,
                                    avgMs: 0,
                                    bestMs: 0,
                                    lastMs: 0,
                                    lastCorrect: false,
                                  },
                                )
                              }
                              onClick={() =>
                                setInspectedCell(
                                  cell || {
                                    a,
                                    b,
                                    expected,
                                    attempts: 0,
                                    correct: 0,
                                    avgMs: 0,
                                    bestMs: 0,
                                    lastMs: 0,
                                    lastCorrect: false,
                                  },
                                )
                              }
                              className={`w-full min-h-[38px] py-1 px-1 rounded-lg border text-center font-mono transition-colors cursor-pointer ${cellClasses}`}
                            >
                              {cell ? (
                                <div className="leading-tight">
                                  <div className="text-[11px] tabular-nums">
                                    {tierPrefix} {(cell.avgMs / 1000).toFixed(1)}s
                                  </div>
                                  <div className="text-[10px] opacity-75 tabular-nums">
                                    ={expected}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-xs tabular-nums">{expected}</span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Bottom Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          <button
            type="button"
            onClick={onPlayAgain}
            className="py-3 px-4 bg-[#E45735] hover:bg-[#cf4828] text-white font-display font-bold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>

          <button
            type="button"
            onClick={() => onDrillWeak(activeTab === 'overview' ? undefined : activeTab)}
            className="py-3 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            <Target className="w-4 h-4 text-[#E45735]" />
            {activeTab === 'overview' ? 'Drill Weak Facts' : `Drill Weak ${OP_META[activeTab].shortLabel}`}
          </button>

          <button
            type="button"
            onClick={onOpenProgress}
            className="py-3 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            <BarChart3 className="w-4 h-4 text-[#1D5CE5]" />
            Progress Graphs
          </button>

          <button
            type="button"
            onClick={onChangeSettings}
            className="py-3 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            <SlidersHorizontal className="w-4 h-4 text-slate-600" />
            Change Settings
          </button>
        </div>
      </section>
    </div>
  );
}
