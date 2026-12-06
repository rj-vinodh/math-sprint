import { Play, SlidersHorizontal, Sparkles, Target, Zap } from 'lucide-react';
import {
  DrillMode,
  FactStat,
  MathOperation,
  OP_META,
  PracticeConfig,
  Profile,
} from '../types/math';
import { ThreeDinoMascot } from './three/ThreeDinoMascot';

interface PracticeSetupProps {
  profile: Profile;
  config: PracticeConfig;
  factStats: FactStat[];
  sessionCount: number;
  onChangeConfig: (next: PracticeConfig) => void;
  onStart: () => void;
  onOpenProgress: () => void;
}

const RANGE_PRESETS = [
  { label: '1 – 5', min: 1, max: 5 },
  { label: '1 – 10', min: 1, max: 10 },
  { label: '1 – 12', min: 1, max: 12 },
  { label: '0 – 20', min: 0, max: 20 },
  { label: '10 – 50', min: 10, max: 50 },
];

const QUESTION_COUNTS = [5, 10, 15, 20, 30];
const TARGET_PACES = [1.5, 2.5, 4.0, 6.0];

export function PracticeSetup({
  profile,
  config,
  factStats,
  sessionCount,
  onChangeConfig,
  onStart,
  onOpenProgress,
}: PracticeSetupProps) {
  const toggleOperation = (op: MathOperation) => {
    const exists = config.operations.includes(op);
    if (exists && config.operations.length === 1) return;
    const nextOps = exists
      ? config.operations.filter((item) => item !== op)
      : [...config.operations, op];
    onChangeConfig({ ...config, operations: nextOps });
  };

  const weakFactCount = factStats.filter(
    (f) =>
      config.operations.includes(f.op) &&
      (!f.lastCorrect || f.avgMs > config.targetFastSec * 1000),
  ).length;

  const opNames = config.operations.map((o) => OP_META[o].label).join(' + ');
  const coachSpeech =
    sessionCount === 0
      ? `Welcome, ${profile.name}! Pick your operations and number range, then let's test your speed.`
      : weakFactCount > 0
        ? `Ready for another round, ${profile.name}? You have ${weakFactCount} facts we can speed up today!`
        : `Looking sharp, ${profile.name}! Try tightening your target speed or expanding your range.`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-6 items-start">
      {/* Left Column: 3D Lab Dino Coach */}
      <div className="flex flex-row lg:flex-col items-center gap-4 lg:gap-3 lg:sticky lg:top-20">
        <div className="relative bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm flex-1 lg:w-full">
          <p className="text-sm text-slate-700 leading-relaxed font-medium">
            {coachSpeech}
          </p>
        </div>
        <div className="w-32 h-32 sm:w-40 sm:h-40 lg:w-full lg:h-64 shrink-0">
          <ThreeDinoMascot mood="idle" activeOps={config.operations} />
        </div>
      </div>

      {/* Main Setup Card */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-8 space-y-7">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-5">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Configure Practice Session
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Selected: <span className="font-medium text-slate-700">{opNames}</span> · Range{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-700">
                {config.rangeMin}–{config.rangeMax}
              </span>
            </p>
          </div>
          {sessionCount > 0 && (
            <button
              type="button"
              onClick={onOpenProgress}
              className="self-start sm:self-auto px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {sessionCount} Past {sessionCount === 1 ? 'Attempt' : 'Attempts'}
            </button>
          )}
        </div>

        {/* 1. Operations */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#1D5CE5]" />
              1. Choose Math Operations
            </label>
            <span className="text-xs text-slate-500">Select one or more</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(['add', 'sub', 'mul', 'div'] as MathOperation[]).map((op) => {
              const meta = OP_META[op];
              const active = config.operations.includes(op);
              return (
                <button
                  key={op}
                  type="button"
                  onClick={() => toggleOperation(op)}
                  aria-pressed={active}
                  className={`flex items-center gap-3 px-4 py-3.5 rounded-xl border text-left transition-all cursor-pointer min-h-[56px] ${
                    active
                      ? 'bg-[#1D5CE5] border-[#1D5CE5] text-white shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-lg flex items-center justify-center font-mono text-xl font-bold shrink-0 ${
                      active ? 'bg-white/20 text-white' : 'bg-white border border-slate-200 text-slate-800'
                    }`}
                  >
                    {meta.symbol}
                  </span>
                  <span className="font-semibold text-sm whitespace-nowrap truncate">
                    {meta.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Number Range */}
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Target className="w-4 h-4 text-[#1D5CE5]" />
              2. Number Range
            </label>
            <div className="flex flex-wrap gap-1.5">
              {RANGE_PRESETS.map((preset) => {
                const isMatch =
                  config.rangeMin === preset.min && config.rangeMax === preset.max;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onChangeConfig({
                        ...config,
                        rangeMin: preset.min,
                        rangeMax: preset.max,
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isMatch
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Minimum Number</span>
                <input
                  type="number"
                  min={0}
                  max={config.rangeMax}
                  value={config.rangeMin}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(Number(e.target.value) || 0, config.rangeMax));
                    onChangeConfig({ ...config, rangeMin: val });
                  }}
                  aria-label="Minimum number"
                  className="w-20 px-2.5 py-1 text-right font-mono font-bold text-slate-900 bg-white border border-slate-300 rounded-lg text-sm tabular-nums"
                />
              </div>
              <input
                type="range"
                min={0}
                max={99}
                value={config.rangeMin}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChangeConfig({
                    ...config,
                    rangeMin: val,
                    rangeMax: Math.max(val, config.rangeMax),
                  });
                }}
                aria-label="Minimum number slider"
                className="w-full accent-[#1D5CE5] cursor-pointer"
              />
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Maximum Number</span>
                <input
                  type="number"
                  min={config.rangeMin}
                  max={100}
                  value={config.rangeMax}
                  onChange={(e) => {
                    const val = Math.min(100, Math.max(Number(e.target.value) || 1, config.rangeMin));
                    onChangeConfig({ ...config, rangeMax: val });
                  }}
                  aria-label="Maximum number"
                  className="w-20 px-2.5 py-1 text-right font-mono font-bold text-slate-900 bg-white border border-slate-300 rounded-lg text-sm tabular-nums"
                />
              </div>
              <input
                type="range"
                min={1}
                max={100}
                value={config.rangeMax}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChangeConfig({
                    ...config,
                    rangeMax: val,
                    rangeMin: Math.min(config.rangeMin, val),
                  });
                }}
                aria-label="Maximum number slider"
                className="w-full accent-[#1D5CE5] cursor-pointer"
              />
            </div>
          </div>

          {config.operations.includes('sub') && (
            <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={!config.allowNegativeSub}
                onChange={(e) =>
                  onChangeConfig({ ...config, allowNegativeSub: !e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300 accent-[#1D5CE5]"
              />
              Keep subtraction answers non-negative (≥ 0)
            </label>
          )}
        </div>

        {/* 3. Drill Mode, Question Count & Target Speed */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2 border-t border-slate-100">
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-600 block">Drill Mode</span>
            <div className="grid grid-cols-1 gap-1.5 bg-slate-100 p-1 rounded-xl">
              {(
                [
                  { id: 'standard', label: 'Standard Mix' },
                  {
                    id: 'weak_facts',
                    label: weakFactCount > 0 ? `Weak Facts (${weakFactCount})` : 'Weak Facts',
                  },
                  { id: 'sprint', label: '60s Speed Sprint' },
                ] as Array<{ id: DrillMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, mode: m.id })}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold text-left transition-colors whitespace-nowrap cursor-pointer ${
                    config.mode === m.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-600 block">
              {config.mode === 'sprint' ? 'Sprint Timer' : 'Questions per Round'}
            </span>
            {config.mode === 'sprint' ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-700">
                Solve as many questions as possible in{' '}
                <span className="font-mono font-bold text-slate-900">60 seconds</span>.
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-3 gap-2">
                {QUESTION_COUNTS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => onChangeConfig({ ...config, questionCount: cnt })}
                    className={`py-2.5 rounded-xl font-mono text-sm font-bold border transition-colors cursor-pointer ${
                      config.questionCount === cnt
                        ? 'bg-[#1D5CE5] border-[#1D5CE5] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              Fast Target Goal
            </span>
            <div className="grid grid-cols-2 gap-2">
              {TARGET_PACES.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, targetFastSec: sec })}
                  className={`py-2.5 rounded-xl font-mono text-sm font-bold border transition-colors cursor-pointer ${
                    config.targetFastSec === sec
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  ≤ {sec}s
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Start CTA */}
        <div className="pt-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Sparkles className="w-4 h-4 text-[#1D5CE5] shrink-0" />
            <span>
              All attempts save offline to <strong className="text-slate-700">{profile.name}</strong>’s local profile.
            </span>
          </div>
          <button
            type="button"
            onClick={onStart}
            className="px-7 py-3.5 bg-[#E45735] hover:bg-[#cf4828] text-white font-display font-bold text-base rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer min-h-[48px]"
          >
            <Play className="w-4 h-4 fill-current" />
            Start Practice
          </button>
        </div>
      </section>
    </div>
  );
}
