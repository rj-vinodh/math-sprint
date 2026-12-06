import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  ClipboardCheck,
  SlidersHorizontal,
  Trophy,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AnswerRecord,
  AppView,
  FactStat,
  MathOperation,
  PracticeConfig,
  Profile,
  QuestionItem,
  SessionRecord,
} from './types/math';
import {
  createProfile,
  deleteProfile,
  ensureDefaultProfile,
  getAllProfiles,
  getFactStatsForProfile,
  getSessionsForProfile,
  recordCompletedSession,
  setActiveProfileId,
} from './db/localDb';
import { generateQuestions } from './utils/mathEngine';
import {
  exportAllProgressCsv,
  exportProfileCsv,
  importProgressCsv,
  triggerCsvDownload,
} from './utils/csvProgress';
import { soundEngine } from './utils/sound';
import { PracticeSetup } from './components/PracticeSetup';
import { PracticeArena } from './components/PracticeArena';
import { ScoreCardView } from './components/ScoreCardView';
import { ProgressView } from './components/ProgressView';
import { LeaderboardView } from './components/LeaderboardView';
import { ProfileModal } from './components/ProfileModal';

export default function App() {
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<AppView>('setup');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfile, setActiveProfile] = useState<Profile | null>(null);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [factStats, setFactStats] = useState<FactStat[]>([]);
  const [activeSession, setActiveSession] = useState<SessionRecord | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const [config, setConfig] = useState<PracticeConfig>({
    operations: ['mul'],
    rangeMin: 1,
    rangeMax: 10,
    questionCount: 10,
    targetFastSec: 2.5,
    allowNegativeSub: false,
    mode: 'standard',
  });

  const loadProfileData = useCallback(async (profile: Profile) => {
    const [profSessions, profFacts] = await Promise.all([
      getSessionsForProfile(profile.id),
      getFactStatsForProfile(profile.id),
    ]);
    setSessions(profSessions);
    setFactStats(profFacts);
    setActiveSession(profSessions.length > 0 ? profSessions[profSessions.length - 1] : null);
    setConfig((prev) => ({
      ...prev,
      targetFastSec: profile.targetFastSec || prev.targetFastSec,
    }));
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { profiles: allProfs, activeProfile: act } = await ensureDefaultProfile();
        if (!mounted) return;
        setProfiles(allProfs);
        setActiveProfile(act);
        await loadProfileData(act);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadProfileData]);

  const handleToggleSound = () => {
    const next = !soundEnabled;
    soundEngine.enabled = next;
    setSoundEnabled(next);
  };

  const handleSelectProfile = async (id: string) => {
    const target = profiles.find((p) => p.id === id);
    if (!target) return;
    setActiveProfileId(target.id);
    setActiveProfile(target);
    await loadProfileData(target);
  };

  const handleCreateProfile = async (
    name: string,
    color: string,
    targetFastSec: number,
  ) => {
    const created = await createProfile(name, color, targetFastSec);
    const updatedList = await getAllProfiles();
    setProfiles(updatedList);
    setActiveProfile(created);
    await loadProfileData(created);
  };

  const handleDeleteProfile = async (id: string) => {
    if (profiles.length <= 1) return;
    await deleteProfile(id);
    const remaining = await getAllProfiles();
    setProfiles(remaining);
    if (activeProfile?.id === id && remaining[0]) {
      setActiveProfileId(remaining[0].id);
      setActiveProfile(remaining[0]);
      await loadProfileData(remaining[0]);
    }
  };

  const handleStartPractice = (overrideConfig?: PracticeConfig) => {
    const effective = overrideConfig || config;
    if (overrideConfig) setConfig(overrideConfig);
    const qList = generateQuestions(effective, factStats);
    setQuestions(qList);
    setView('practice');
  };

  const handleCompletePractice = async (answers: AnswerRecord[]) => {
    if (!activeProfile) return;
    if (answers.length === 0) {
      setView('setup');
      return;
    }

    const result = await recordCompletedSession({
      profile: activeProfile,
      operations: config.operations,
      rangeMin: config.rangeMin,
      rangeMax: config.rangeMax,
      targetFastSec: config.targetFastSec,
      mode: config.mode,
      answers,
    });

    if (result.session.isPersonalBestAccuracy || result.session.isPersonalBestSpeed) {
      soundEngine.playFanfare();
    }

    const updatedProfiles = await getAllProfiles();
    setProfiles(updatedProfiles);
    setActiveProfile(result.updatedProfile);
    setSessions((prev) => [...prev, result.session]);
    setFactStats(result.updatedFacts);
    setActiveSession(result.session);
    setView('scorecard');
  };

  const handleDrillWeak = (op?: MathOperation) => {
    const nextConfig: PracticeConfig = {
      ...config,
      operations: op ? [op] : config.operations,
      mode: 'weak_facts',
    };
    handleStartPractice(nextConfig);
  };

  const handleExportProfileCsv = async (prof: Profile) => {
    const { filename, content } = await exportProfileCsv(prof);
    triggerCsvDownload(filename, content);
  };

  const handleExportAllCsv = async () => {
    const { filename, content } = await exportAllProgressCsv();
    triggerCsvDownload(filename, content);
  };

  const handleImportCsv = async (csvText: string) => {
    const summary = await importProgressCsv(csvText, activeProfile ?? undefined);
    const updatedProfiles = await getAllProfiles();
    setProfiles(updatedProfiles);
    const nextActive =
      updatedProfiles.find((p) => p.id === (summary.targetProfileId || activeProfile?.id)) ||
      updatedProfiles[0];
    if (nextActive) {
      setActiveProfileId(nextActive.id);
      setActiveProfile(nextActive);
      await loadProfileData(nextActive);
    }
  };

  if (loading || !activeProfile) {
    return (
      <div className="notebook-paper min-h-screen flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl px-6 py-5 shadow-sm text-sm font-medium text-slate-600">
          Loading Quick Calc Lab…
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AppView; label: string; icon: typeof SlidersHorizontal }> = [
    { id: 'setup', label: 'Practice', icon: SlidersHorizontal },
    { id: 'scorecard', label: 'Scorecard', icon: ClipboardCheck },
    { id: 'progress', label: 'Progress', icon: BarChart3 },
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  ];

  return (
    <div className="notebook-paper min-h-screen flex flex-col">
      {/* Top Navigation Bar (Strict 1-row, 3-zone contract) */}
      <header className="sticky top-0 z-30 bg-[#FAF8F0]/95 border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setView('setup')}
            className="font-display text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            Quick Calc Lab
          </button>

          {/* Zone 2: Desktop Single-line Nav Links */}
          {view !== 'practice' && (
            <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation">
              {navItems.map((item) => {
                const isActive = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    className={`text-sm font-semibold py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'text-[#1D5CE5] border-[#1D5CE5]'
                        : 'text-slate-600 border-transparent hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Zone 3: Profile Switcher & Sound Control */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              className="h-9 px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden sm:inline">{soundEnabled ? 'Sound' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="h-9 pl-2 pr-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-900 text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span
                className="w-6 h-6 rounded-lg flex items-center justify-center text-white font-display text-[11px] font-bold shrink-0"
                style={{ backgroundColor: activeProfile.avatarColor }}
              >
                {activeProfile.name.slice(0, 2).toUpperCase()}
              </span>
              <span className="max-w-[90px] sm:max-w-[140px] truncate">{activeProfile.name}</span>
              <User className="w-3.5 h-3.5 text-slate-400 hidden sm:inline" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-8 pb-24 md:pb-12">
        {view === 'setup' && (
          <PracticeSetup
            profile={activeProfile}
            config={config}
            factStats={factStats}
            sessionCount={sessions.length}
            onChangeConfig={setConfig}
            onStart={() => handleStartPractice()}
            onOpenProgress={() => setView('progress')}
          />
        )}

        {view === 'practice' && (
          <PracticeArena
            questions={questions}
            mode={config.mode}
            targetFastSec={config.targetFastSec}
            onComplete={handleCompletePractice}
            onCancel={() => setView('setup')}
          />
        )}

        {view === 'scorecard' && (
          <ScoreCardView
            profile={activeProfile}
            session={activeSession}
            allSessions={sessions}
            factStats={factStats}
            onPlayAgain={() => handleStartPractice()}
            onDrillWeak={handleDrillWeak}
            onChangeSettings={() => setView('setup')}
            onOpenProgress={() => setView('progress')}
          />
        )}

        {view === 'progress' && (
          <ProgressView
            profile={activeProfile}
            sessions={sessions}
            onInspectSession={(sess) => {
              setActiveSession(sess);
              setView('scorecard');
            }}
            onStartPractice={() => setView('setup')}
            onExportProfileCsv={handleExportProfileCsv}
            onImportCsv={handleImportCsv}
          />
        )}

        {view === 'leaderboard' && (
          <LeaderboardView
            profiles={profiles}
            activeProfile={activeProfile}
            onSelectProfile={handleSelectProfile}
            onOpenProfileModal={() => setProfileModalOpen(true)}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (hidden during live drill so keypad has full thumb space) */}
      {view !== 'practice' && (
        <nav
          className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 h-14 px-2 grid grid-cols-4"
          aria-label="Mobile navigation"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
                  isActive ? 'text-[#1D5CE5]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Profile Manager & CSV Backup Modal */}
      <ProfileModal
        isOpen={profileModalOpen}
        profiles={profiles}
        activeProfileId={activeProfile.id}
        onClose={() => setProfileModalOpen(false)}
        onSelectProfile={handleSelectProfile}
        onCreateProfile={handleCreateProfile}
        onDeleteProfile={handleDeleteProfile}
        onExportProfileCsv={handleExportProfileCsv}
        onExportAllCsv={handleExportAllCsv}
        onImportCsv={handleImportCsv}
      />
    </div>
  );
}
