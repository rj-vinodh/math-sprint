import { ChangeEvent, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Eye,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { MathOperation, OP_META, Profile, SessionRecord } from '../types/math';
import { getSpeedTier } from '../utils/mathEngine';

interface ProgressViewProps {
  profile: Profile;
  sessions: SessionRecord[];
  onInspectSession: (session: SessionRecord) => void;
  onStartPractice: () => void;
  onExportProfileCsv: (profile: Profile) => Promise<void>;
  onImportCsv: (csvText: string) => Promise<void>;
}

export function ProgressView({
  profile,
  sessions,
  onInspectSession,
  onStartPractice,
  onExportProfileCsv,
  onImportCsv,
}: ProgressViewProps) {
  const [opFilter, setOpFilter] = useState<'all' | MathOperation>('all');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [csvNotice, setCsvNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredSessions = useMemo(() => {
    const sorted = [...sessions].sort((a, b) => a.createdAt - b.createdAt);
    if (opFilter === 'all') return sorted;
    return sorted.filter((s) => s.operations.includes(opFilter));
  }, [opFilter, sessions]);

  // Compute per-attempt points (filtering answers by opFilter if selected)
  const chartPoints = useMemo(() => {
    return filteredSessions.map((s, idx) => {
      const relevantAnswers =
        opFilter === 'all' ? s.answers : s.answers.filter((a) => a.op === opFilter);
      const total = relevantAnswers.length || s.totalCount;
      const correct =
        opFilter === 'all'
          ? s.correctCount
          : relevantAnswers.filter((a) => a.isCorrect).length;
      const avgMs =
        relevantAnswers.length > 0
          ? Math.round(relevantAnswers.reduce((acc, a) => acc + a.timeMs, 0) / relevantAnswers.length)
          : s.avgSpeedMs;
      const fastestMs =
        relevantAnswers.length > 0
          ? Math.min(...relevantAnswers.map((a) => a.timeMs))
          : s.fastestMs;
      const accuracyPct = total > 0 ? Math.round((correct / total) * 100) : s.accuracyPct;

      return {
        index: idx + 1,
        session: s,
        avgSec: Number((avgMs / 1000).toFixed(2)),
        fastestSec: Number((fastestMs / 1000).toFixed(2)),
        accuracyPct,
        total,
      };
    });
  }, [filteredSessions, opFilter]);

  // Speed trajectory verdict across attempts
  const trajectory = useMemo(() => {
    if (chartPoints.length === 0) return null;
    const latest = chartPoints[chartPoints.length - 1];
    if (chartPoints.length === 1) {
      return {
        headline: `Baseline recorded: ${latest.avgSec}s avg speed`,
        detail: `Complete 1 or more additional sessions to measure how much faster ${profile.name} gets over time.`,
        deltaSec: 0,
        improved: false,
      };
    }

    const windowSize = Math.min(3, Math.floor(chartPoints.length / 2));
    const earlySlice = chartPoints.slice(0, windowSize);
    const recentSlice = chartPoints.slice(-windowSize);
    const earlyAvg = earlySlice.reduce((s, p) => s + p.avgSec, 0) / earlySlice.length;
    const recentAvg = recentSlice.reduce((s, p) => s + p.avgSec, 0) / recentSlice.length;
    const deltaSec = Number((recentAvg - earlyAvg).toFixed(2));
    const pctChange = earlyAvg > 0 ? Math.round((Math.abs(deltaSec) / earlyAvg) * 100) : 0;

    if (deltaSec < -0.15) {
      return {
        headline: `Getting Faster! ${Math.abs(deltaSec).toFixed(2)}s quicker (${pctChange}% speedup)`,
        detail: `Early attempts averaged ${earlyAvg.toFixed(2)}s vs ${recentAvg.toFixed(
          2,
        )}s in the most recent ${windowSize} ${windowSize === 1 ? 'attempt' : 'attempts'}.`,
        deltaSec,
        improved: true,
      };
    }
    if (recentAvg <= profile.targetFastSec) {
      return {
        headline: `Consistently Fast at ${recentAvg.toFixed(2)}s avg!`,
        detail: `Maintaining pace inside the ≤${profile.targetFastSec}s fast goal across ${chartPoints.length} attempts.`,
        deltaSec,
        improved: true,
      };
    }
    return {
      headline: `Steady Pace at ${recentAvg.toFixed(2)}s avg`,
      detail: `Early attempts: ${earlyAvg.toFixed(2)}s · Recent attempts: ${recentAvg.toFixed(
        2,
      )}s. Try Weak Facts mode to shave off seconds.`,
      deltaSec,
      improved: false,
    };
  }, [chartPoints, profile.name, profile.targetFastSec]);

  // Speed Tier Distribution across all answers in filtered sessions
  const tierDistribution = useMemo(() => {
    let fast = 0;
    let moderate = 0;
    let slow = 0;
    for (const s of filteredSessions) {
      const relevant = opFilter === 'all' ? s.answers : s.answers.filter((a) => a.op === opFilter);
      for (const ans of relevant) {
        const tier = getSpeedTier(ans.timeMs, ans.isCorrect, profile.targetFastSec);
        if (tier === 'fast') fast++;
        else if (tier === 'moderate') moderate++;
        else slow++;
      }
    }
    const total = Math.max(1, fast + moderate + slow);
    return {
      fast,
      moderate,
      slow,
      total: fast + moderate + slow,
      fastPct: Math.round((fast / total) * 100),
      moderatePct: Math.round((moderate / total) * 100),
      slowPct: Math.round((slow / total) * 100),
    };
  }, [filteredSessions, opFilter, profile.targetFastSec]);

  const handleCsvUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvNotice(null);
    try {
      const text = await file.text();
      await onImportCsv(text);
      setCsvNotice({ type: 'ok', text: `Imported sessions from ${file.name}.` });
    } catch (err) {
      setCsvNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to import CSV file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  // SVG chart dimensions
  const svgW = 640;
  const svgH = 220;
  const padL = 44;
  const padR = 20;
  const padT = 20;
  const padB = 30;
  const innerW = svgW - padL - padR;
  const innerH = svgH - padT - padB;

  const maxSec = Math.max(
    profile.targetFastSec + 1,
    ...chartPoints.map((p) => p.avgSec),
    4,
  );

  const getX = (i: number) =>
    chartPoints.length <= 1
      ? padL + innerW / 2
      : padL + (i / (chartPoints.length - 1)) * innerW;

  const getSpeedY = (sec: number) =>
    padT + innerH - Math.min(1, Math.max(0, sec / maxSec)) * innerH;

  const getAccY = (pct: number) => padT + innerH - (pct / 100) * innerH;

  const avgLinePath = chartPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getSpeedY(p.avgSec).toFixed(1)}`)
    .join(' ');

  const fastestLinePath = chartPoints
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getSpeedY(p.fastestSec).toFixed(1)}`,
    )
    .join(' ');

  const accLinePath = chartPoints
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getAccY(p.accuracyPct).toFixed(1)}`,
    )
    .join(' ');

  const targetLineY = getSpeedY(profile.targetFastSec);

  return (
    <div className="space-y-6">
      {/* Header & CSV Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {profile.name}’s Improvement & Progress
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Track response speed across attempts and export or import progress history as CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              await onExportProfileCsv(profile);
              setCsvNotice({ type: 'ok', text: `Exported ${profile.name}'s progress CSV.` });
            }}
            disabled={sessions.length === 0}
            className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <Upload className="w-4 h-4" />
            Import CSV
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvUpload}
            className="hidden"
          />
        </div>
      </div>

      {csvNotice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold ${
            csvNotice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {csvNotice.text}
        </div>
      )}

      {/* Operation Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpFilter('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
            opFilter === 'all'
              ? 'bg-[#1D5CE5] border-[#1D5CE5] text-white'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          All Operations ({sessions.length})
        </button>
        {(['add', 'sub', 'mul', 'div'] as MathOperation[]).map((op) => (
          <button
            key={op}
            type="button"
            onClick={() => setOpFilter(op)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              opFilter === op
                ? 'bg-[#1D5CE5] border-[#1D5CE5] text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="font-mono mr-1">{OP_META[op].symbol}</span>
            {OP_META[op].label}
          </button>
        ))}
      </div>

      {chartPoints.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <TrendingUp className="w-10 h-10 text-slate-300 mx-auto" />
          <h2 className="font-display text-xl font-bold text-slate-900">
            No Sessions Recorded Yet
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Play a practice round or import a saved CSV file to view visual speed and accuracy graphs.
          </p>
          <button
            type="button"
            onClick={onStartPractice}
            className="px-6 py-3 bg-[#E45735] text-white font-display font-bold text-sm rounded-xl cursor-pointer"
          >
            Start a Practice Round
          </button>
        </div>
      ) : (
        <>
          {/* Speed Verdict Banner */}
          {trajectory && (
            <div
              className={`border rounded-2xl p-4 sm:p-5 flex items-start sm:items-center justify-between gap-4 ${
                trajectory.improved
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    trajectory.improved
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#1D5CE5] text-white'
                  }`}
                >
                  {trajectory.deltaSec <= 0 ? (
                    <ArrowDownRight className="w-5 h-5" />
                  ) : (
                    <ArrowUpRight className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold">{trajectory.headline}</h2>
                  <p className="text-xs sm:text-sm opacity-80 mt-0.5">{trajectory.detail}</p>
                </div>
              </div>
              <div className="hidden sm:block text-right font-mono tabular-nums shrink-0">
                <div className="text-xs opacity-70">Fastest Session Avg</div>
                <div className="text-xl font-bold">
                  {Math.min(...chartPoints.map((p) => p.avgSec)).toFixed(2)}s
                </div>
              </div>
            </div>
          )}

          {/* 2-Column Visual Progress Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Graph 1: Response Speed Over Attempts */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Speed Improvement Over Time
                  </h3>
                  <p className="text-xs text-slate-500">Lower seconds = faster recall</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="text-[#1D5CE5]">● Avg Speed</span>
                  <span className="text-emerald-600">● Fastest</span>
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="w-full h-auto min-w-[320px] select-none"
                  role="img"
                  aria-label="Response speed trend line chart"
                >
                  {/* Grid lines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                    const y = padT + innerH * (1 - frac);
                    const val = (maxSec * frac).toFixed(1);
                    return (
                      <g key={frac}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={svgW - padR}
                          y2={y}
                          stroke="#E2E8F0"
                          strokeWidth="1"
                        />
                        <text
                          x={padL - 8}
                          y={y + 4}
                          textAnchor="end"
                          fontSize="11"
                          fill="#64748B"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {val}s
                        </text>
                      </g>
                    );
                  })}

                  {/* Target fast pace dashed line */}
                  <line
                    x1={padL}
                    y1={targetLineY}
                    x2={svgW - padR}
                    y2={targetLineY}
                    stroke="#16A34A"
                    strokeDasharray="5 5"
                    strokeWidth="1.5"
                  />
                  <text
                    x={svgW - padR}
                    y={targetLineY - 5}
                    textAnchor="end"
                    fontSize="10"
                    fill="#15803D"
                    fontWeight="600"
                  >
                    Goal ≤ {profile.targetFastSec}s
                  </text>

                  {/* Lines */}
                  {chartPoints.length > 1 && (
                    <>
                      <path
                        d={avgLinePath}
                        fill="none"
                        stroke="#1D5CE5"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d={fastestLinePath}
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="2"
                        strokeDasharray="4 3"
                        strokeLinecap="round"
                      />
                    </>
                  )}

                  {/* Data points */}
                  {chartPoints.map((p, i) => {
                    const cx = getX(i);
                    const cyAvg = getSpeedY(p.avgSec);
                    const cyFast = getSpeedY(p.fastestSec);
                    const isHover = hoveredIdx === i;
                    return (
                      <g
                        key={p.session.id}
                        onMouseEnter={() => setHoveredIdx(i)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        onClick={() => onInspectSession(p.session)}
                        className="cursor-pointer"
                      >
                        <circle cx={cx} cy={cyFast} r={isHover ? 5 : 3.5} fill="#10B981" />
                        <circle
                          cx={cx}
                          cy={cyAvg}
                          r={isHover ? 7 : 5}
                          fill="#1D5CE5"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />
                        <text
                          x={cx}
                          y={svgH - 8}
                          textAnchor="middle"
                          fontSize="10"
                          fill="#64748B"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          #{p.index}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="text-xs font-mono text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 tabular-nums">
                {hoveredIdx !== null && chartPoints[hoveredIdx]
                  ? `Attempt #${chartPoints[hoveredIdx].index}: Avg ${chartPoints[hoveredIdx].avgSec}s · Fastest ${chartPoints[hoveredIdx].fastestSec}s · ${chartPoints[hoveredIdx].accuracyPct}% accuracy`
                  : 'Hover or tap any attempt dot to inspect speed or open its scorecard.'}
              </div>
            </div>

            {/* Graph 2: Accuracy Trend + Speed Tier Breakdown */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Accuracy & Pace Distribution
                  </h3>
                  <p className="text-xs text-slate-500">Consistency across {chartPoints.length} attempts</p>
                </div>
                <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                  {tierDistribution.total} total answers
                </span>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${svgW} 165`}
                  className="w-full h-auto min-w-[320px] select-none"
                  role="img"
                  aria-label="Accuracy percentage chart"
                >
                  {[0, 50, 100].map((pct) => {
                    const y = 15 + 115 * (1 - pct / 100);
                    return (
                      <g key={pct}>
                        <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#E2E8F0" />
                        <text
                          x={padL - 8}
                          y={y + 4}
                          textAnchor="end"
                          fontSize="11"
                          fill="#64748B"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {pct}%
                        </text>
                      </g>
                    );
                  })}

                  {chartPoints.length > 1 && (
                    <path
                      d={chartPoints
                        .map(
                          (p, i) =>
                            `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${(
                              15 +
                              115 * (1 - p.accuracyPct / 100)
                            ).toFixed(1)}`,
                        )
                        .join(' ')}
                      fill="none"
                      stroke="#E45735"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  )}

                  {chartPoints.map((p, i) => {
                    const cx = getX(i);
                    const cy = 15 + 115 * (1 - p.accuracyPct / 100);
                    return (
                      <g key={p.session.id}>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={4.5}
                          fill="#E45735"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />
                        <text
                          x={cx}
                          y={155}
                          textAnchor="middle"
                          fontSize="10"
                          fill="#64748B"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          #{p.index}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Speed Distribution Stacked Bar */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Answer Speed Breakdown</span>
                  <span className="font-mono tabular-nums">{tierDistribution.fastPct}% Fast</span>
                </div>
                <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-slate-100">
                  <div
                    className="bg-emerald-500 h-full"
                    style={{ width: `${tierDistribution.fastPct}%` }}
                    title={`Fast: ${tierDistribution.fast}`}
                  />
                  <div
                    className="bg-amber-400 h-full"
                    style={{ width: `${tierDistribution.moderatePct}%` }}
                    title={`Moderate: ${tierDistribution.moderate}`}
                  />
                  <div
                    className="bg-red-500 h-full"
                    style={{ width: `${tierDistribution.slowPct}%` }}
                    title={`Slow/Missed: ${tierDistribution.slow}`}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600 tabular-nums">
                  <span className="text-emerald-700 font-semibold">
                    ⚡ Fast ({tierDistribution.fast})
                  </span>
                  <span className="text-amber-700 font-semibold">
                    ● Moderate ({tierDistribution.moderate})
                  </span>
                  <span className="text-red-700 font-semibold">
                    ▲ Slow / Missed ({tierDistribution.slow})
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Past Attempts History Table */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-3">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Attempt History ({filteredSessions.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">#</th>
                    <th className="py-2.5 px-3 font-semibold">Date</th>
                    <th className="py-2.5 px-3 font-semibold">Operations</th>
                    <th className="py-2.5 px-3 font-semibold">Range</th>
                    <th className="py-2.5 px-3 font-semibold">Accuracy</th>
                    <th className="py-2.5 px-3 font-semibold">Avg Speed</th>
                    <th className="py-2.5 px-3 font-semibold">Fastest</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Scorecard</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...filteredSessions].reverse().map((s, revIdx) => {
                    const attemptNum = filteredSessions.length - revIdx;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-500 tabular-nums">
                          #{attemptNum}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {new Date(s.createdAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}{' '}
                          <span className="text-slate-400 font-mono text-xs">
                            {new Date(s.createdAt).toLocaleTimeString(undefined, {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {s.operations.map((o) => OP_META[o].symbol).join(' ')}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {s.rangeMin}–{s.rangeMax}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900 tabular-nums">
                          {s.accuracyPct}% ({s.correctCount}/{s.totalCount})
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#1D5CE5] tabular-nums">
                          {(s.avgSpeedMs / 1000).toFixed(2)}s
                        </td>
                        <td className="py-2.5 px-3 font-mono text-emerald-700 tabular-nums">
                          {(s.fastestMs / 1000).toFixed(2)}s
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => onInspectSession(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Inspect
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
