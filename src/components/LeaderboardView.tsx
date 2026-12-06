import { useMemo, useState } from 'react';
import { Award, Flame, Medal, Plus, ShieldCheck, Trophy, Zap } from 'lucide-react';
import { BADGE_DEFINITIONS, getProfileLevel, Profile } from '../types/math';
import { PodiumEntry, ThreeLeaderboardPodium } from './three/ThreeLeaderboardPodium';

interface LeaderboardViewProps {
  profiles: Profile[];
  activeProfile: Profile;
  onSelectProfile: (id: string) => void;
  onOpenProfileModal: () => void;
}

type SortMetric = 'xp' | 'speed' | 'accuracy' | 'streak';

interface RankedContender {
  id: string;
  name: string;
  avatarColor: string;
  xp: number;
  level: number;
  levelTitle: string;
  bestAvgSpeedMs: number | null;
  bestAccuracyPct: number;
  bestStreak: number;
  totalSolved: number;
  badgeCount: number;
  isBenchmark: boolean;
  isActive: boolean;
}

const PACE_BENCHMARKS: RankedContender[] = [
  {
    id: 'bench-gold',
    name: 'Gold Pacer (1.5s)',
    avatarColor: '#D97706',
    xp: 2200,
    level: 7,
    levelTitle: 'Matrix Master',
    bestAvgSpeedMs: 1500,
    bestAccuracyPct: 98,
    bestStreak: 20,
    totalSolved: 250,
    badgeCount: 6,
    isBenchmark: true,
    isActive: false,
  },
  {
    id: 'bench-silver',
    name: 'Silver Pacer (2.5s)',
    avatarColor: '#64748B',
    xp: 900,
    level: 5,
    levelTitle: 'Speedster',
    bestAvgSpeedMs: 2500,
    bestAccuracyPct: 92,
    bestStreak: 12,
    totalSolved: 120,
    badgeCount: 4,
    isBenchmark: true,
    isActive: false,
  },
  {
    id: 'bench-bronze',
    name: 'Bronze Pacer (4.0s)',
    avatarColor: '#B45309',
    xp: 320,
    level: 3,
    levelTitle: 'Calculator',
    bestAvgSpeedMs: 4000,
    bestAccuracyPct: 85,
    bestStreak: 6,
    totalSolved: 50,
    badgeCount: 2,
    isBenchmark: true,
    isActive: false,
  },
];

export function LeaderboardView({
  profiles,
  activeProfile,
  onSelectProfile,
  onOpenProfileModal,
}: LeaderboardViewProps) {
  const [sortBy, setSortBy] = useState<SortMetric>('xp');
  const [includeBenchmarks, setIncludeBenchmarks] = useState(true);

  const ranked = useMemo(() => {
    const localContenders: RankedContender[] = profiles.map((p) => {
      const lvl = getProfileLevel(p.xp);
      return {
        id: p.id,
        name: p.name,
        avatarColor: p.avatarColor,
        xp: p.xp,
        level: lvl.level,
        levelTitle: lvl.title,
        bestAvgSpeedMs: p.bestAvgSpeedMs,
        bestAccuracyPct: p.bestAccuracyPct,
        bestStreak: p.bestStreak,
        totalSolved: p.totalSolved,
        badgeCount: p.unlockedBadges.length,
        isBenchmark: false,
        isActive: p.id === activeProfile.id,
      };
    });

    const pool = includeBenchmarks ? [...localContenders, ...PACE_BENCHMARKS] : localContenders;

    return pool.sort((a, b) => {
      if (sortBy === 'xp') return b.xp - a.xp;
      if (sortBy === 'speed') {
        const sa = a.bestAvgSpeedMs ?? 999999;
        const sb = b.bestAvgSpeedMs ?? 999999;
        return sa - sb;
      }
      if (sortBy === 'accuracy') {
        if (b.bestAccuracyPct !== a.bestAccuracyPct) return b.bestAccuracyPct - a.bestAccuracyPct;
        return b.xp - a.xp;
      }
      return b.bestStreak - a.bestStreak;
    });
  }, [activeProfile.id, includeBenchmarks, profiles, sortBy]);

  const podiumEntries: PodiumEntry[] = useMemo(() => {
    const formatMetric = (c: RankedContender): string => {
      if (sortBy === 'xp') return `${c.xp} XP`;
      if (sortBy === 'speed')
        return c.bestAvgSpeedMs !== null ? `${(c.bestAvgSpeedMs / 1000).toFixed(2)}s avg` : '—';
      if (sortBy === 'accuracy') return `${c.bestAccuracyPct}% acc`;
      return `${c.bestStreak} streak`;
    };

    return ([1, 2, 3] as Array<1 | 2 | 3>).map((rank) => {
      const c = ranked[rank - 1];
      if (!c) {
        return {
          rank,
          name: 'Open Slot',
          accentColor: '#94A3B8',
          metricLabel: 'Play to claim',
        };
      }
      return {
        rank,
        name: c.name,
        accentColor: c.avatarColor,
        metricLabel: formatMetric(c),
      };
    });
  }, [ranked, sortBy]);

  const activeLevel = getProfileLevel(activeProfile.xp);

  return (
    <div className="space-y-6">
      {/* Top Leaderboard Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Trophy className="w-7 h-7 text-[#F5A623]" />
            Gamified Lab Leaderboard
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Compete across local profiles, climb the 3D podium, and unlock speed & mastery badges.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-2 rounded-xl cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeBenchmarks}
              onChange={(e) => setIncludeBenchmarks(e.target.checked)}
              className="w-4 h-4 accent-[#1D5CE5] rounded"
            />
            Show Pace Benchmarks
          </label>
          <button
            type="button"
            onClick={onOpenProfileModal}
            className="px-4 py-2 bg-[#1D5CE5] hover:bg-[#174cc2] text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[38px]"
          >
            <Plus className="w-4 h-4" />
            Add Profile
          </button>
        </div>
      </div>

      {/* 3D Podium + Active Player Level Card */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-stretch">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 flex flex-col">
          <div className="flex items-center justify-between px-2 pb-2">
            <span className="text-xs font-semibold text-slate-500">
              Interactive 3D Champions Podium · Drag to rotate
            </span>
            <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl">
              {(
                [
                  { id: 'xp', label: 'XP' },
                  { id: 'speed', label: 'Speed' },
                  { id: 'accuracy', label: 'Accuracy' },
                  { id: 'streak', label: 'Streak' },
                ] as Array<{ id: SortMetric; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSortBy(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    sortBy === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[260px] sm:h-[310px] w-full">
            <ThreeLeaderboardPodium entries={podiumEntries} />
          </div>
        </div>

        {/* Active Profile Gamification Card */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-display font-bold text-lg shrink-0"
                style={{ backgroundColor: activeProfile.avatarColor }}
              >
                {activeProfile.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#1D5CE5]">Active Player</div>
                <div className="font-display text-xl font-bold text-slate-900 truncate">
                  {activeProfile.name}
                </div>
                <div className="text-xs text-slate-500">
                  Level {activeLevel.level} · {activeLevel.title}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono font-semibold text-slate-700 tabular-nums">
                <span>{activeProfile.xp} Total XP</span>
                <span>
                  {activeLevel.currentLevelXp} / {activeLevel.nextLevelXp} XP
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1D5CE5] rounded-full transition-all duration-300"
                  style={{ width: `${activeLevel.progressPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {activeProfile.bestAvgSpeedMs !== null
                    ? `${(activeProfile.bestAvgSpeedMs / 1000).toFixed(2)}s`
                    : '—'}
                </div>
                <div className="text-[11px] text-slate-500 font-medium">Best Avg Speed</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {activeProfile.unlockedBadges.length}/{BADGE_DEFINITIONS.length}
                </div>
                <div className="text-[11px] text-slate-500 font-medium">Badges Earned</div>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-500 border-t border-slate-100 pt-3">
            Earn bonus XP for fast answers (≤ {activeProfile.targetFastSec}s), 100% accuracy rounds, and long streaks!
          </div>
        </div>
      </div>

      {/* Rankings Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-6 space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900">Full Standings</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Rank</th>
                <th className="py-2.5 px-3 font-semibold">Player</th>
                <th className="py-2.5 px-3 font-semibold">Level / XP</th>
                <th className="py-2.5 px-3 font-semibold">Best Avg Speed</th>
                <th className="py-2.5 px-3 font-semibold">Best Accuracy</th>
                <th className="py-2.5 px-3 font-semibold">Best Streak</th>
                <th className="py-2.5 px-3 font-semibold">Solved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ranked.map((row, idx) => {
                const rank = idx + 1;
                return (
                  <tr
                    key={row.id}
                    className={`${row.isActive ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'}`}
                  >
                    <td className="py-3 px-3 font-mono font-bold tabular-nums">
                      {rank === 1 ? (
                        <span className="text-amber-600 flex items-center gap-1">
                          <Medal className="w-4 h-4" /> #1
                        </span>
                      ) : rank === 2 ? (
                        <span className="text-slate-500 flex items-center gap-1">
                          <Medal className="w-4 h-4" /> #2
                        </span>
                      ) : rank === 3 ? (
                        <span className="text-orange-700 flex items-center gap-1">
                          <Medal className="w-4 h-4" /> #3
                        </span>
                      ) : (
                        <span className="text-slate-400">#{rank}</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-display font-bold text-xs shrink-0"
                          style={{ backgroundColor: row.avatarColor }}
                        >
                          {row.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div>
                          <div className="font-semibold text-slate-900 flex items-center gap-2">
                            {row.isBenchmark ? (
                              <span>{row.name}</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSelectProfile(row.id)}
                                className="hover:underline text-left cursor-pointer"
                              >
                                {row.name}
                              </button>
                            )}
                            {row.isActive && (
                              <span className="text-[11px] font-bold text-[#1D5CE5]">You</span>
                            )}
                            {row.isBenchmark && (
                              <span className="text-[11px] font-medium text-slate-400">
                                Pace Target
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                      <span className="font-bold text-slate-900">Lv.{row.level}</span>{' '}
                      <span className="text-slate-500">· {row.xp} XP</span>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-[#1D5CE5] tabular-nums">
                      {row.bestAvgSpeedMs !== null
                        ? `${(row.bestAvgSpeedMs / 1000).toFixed(2)}s`
                        : '—'}
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-emerald-700 tabular-nums">
                      {row.bestAccuracyPct > 0 ? `${row.bestAccuracyPct}%` : '—'}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-[#E45735]" />
                        {row.bestStreak}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600 tabular-nums">
                      {row.totalSolved}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Achievement Badges Shelf */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-[#1D5CE5]" />
            {activeProfile.name}’s Achievement Badges
          </h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {activeProfile.unlockedBadges.length} of {BADGE_DEFINITIONS.length} unlocked
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {BADGE_DEFINITIONS.map((badge) => {
            const unlocked = activeProfile.unlockedBadges.includes(badge.id);
            return (
              <div
                key={badge.id}
                className={`p-3.5 rounded-xl border transition-colors ${
                  unlocked
                    ? 'bg-amber-50/60 border-amber-300 text-slate-900'
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm flex items-center gap-1.5">
                    {unlocked ? (
                      <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : (
                      <Zap className="w-4 h-4 text-slate-300 shrink-0" />
                    )}
                    {badge.name}
                  </span>
                  <span className="text-[11px] font-mono uppercase font-bold">
                    {unlocked ? 'Earned' : badge.tier}
                  </span>
                </div>
                <p className="text-xs mt-1.5 leading-relaxed">{badge.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
