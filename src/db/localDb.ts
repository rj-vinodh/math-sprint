import {
  AnswerRecord,
  AVATAR_COLORS,
  DrillMode,
  FactStat,
  MathOperation,
  Profile,
  SessionRecord,
} from '../types/math';
import { calculateSessionMetrics } from '../utils/mathEngine';

const DB_NAME = 'QuickCalcLabDB';
const DB_VERSION = 1;
const STORE_PROFILES = 'profiles';
const STORE_SESSIONS = 'sessions';
const STORE_FACTS = 'factStats';
const ACTIVE_PROFILE_KEY = 'qcl_active_profile_id';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROFILES)) {
        db.createObjectStore(STORE_PROFILES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        const sessionStore = db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' });
        sessionStore.createIndex('by_profile', 'profileId', { unique: false });
        sessionStore.createIndex('by_created', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_FACTS)) {
        const factStore = db.createObjectStore(STORE_FACTS, { keyPath: 'key' });
        factStore.createIndex('by_profile', 'profileId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

function txPromise<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

export async function getAllProfiles(): Promise<Profile[]> {
  const list = await txPromise<Profile[]>(STORE_PROFILES, 'readonly', (s) => s.getAll());
  return list.sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
}

export async function saveProfile(profile: Profile): Promise<Profile> {
  await txPromise(STORE_PROFILES, 'readwrite', (s) => s.put(profile));
  return profile;
}

export async function createProfile(
  name: string,
  avatarColor?: string,
  targetFastSec = 2.5,
): Promise<Profile> {
  const now = Date.now();
  const cleanName = name.trim() || 'Player';
  const profile: Profile = {
    id: `prof-${now}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    avatarColor:
      avatarColor || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    targetFastSec,
    createdAt: now,
    lastPlayedAt: now,
    xp: 0,
    totalSolved: 0,
    totalCorrect: 0,
    bestAccuracyPct: 0,
    bestAvgSpeedMs: null,
    bestStreak: 0,
    unlockedBadges: [],
  };
  await saveProfile(profile);
  setActiveProfileId(profile.id);
  return profile;
}

export async function deleteProfile(profileId: string): Promise<void> {
  const db = await openDb();
  const sessions = await getSessionsForProfile(profileId);
  const facts = await getFactStatsForProfile(profileId);

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PROFILES, STORE_SESSIONS, STORE_FACTS], 'readwrite');
    tx.objectStore(STORE_PROFILES).delete(profileId);
    const sStore = tx.objectStore(STORE_SESSIONS);
    for (const sess of sessions) {
      sStore.delete(sess.id);
    }
    const fStore = tx.objectStore(STORE_FACTS);
    for (const fact of facts) {
      fStore.delete(fact.key);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function getActiveProfileId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PROFILE_KEY);
  } catch {
    return null;
  }
}

export function setActiveProfileId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_PROFILE_KEY, id);
  } catch {
    // ignore storage quota errors
  }
}

export async function ensureDefaultProfile(): Promise<{
  profiles: Profile[];
  activeProfile: Profile;
}> {
  let profiles = await getAllProfiles();
  if (profiles.length === 0) {
    const def = await createProfile('Player 1', AVATAR_COLORS[0], 2.5);
    profiles = [def];
    return { profiles, activeProfile: def };
  }
  const savedId = getActiveProfileId();
  const active = profiles.find((p) => p.id === savedId) || profiles[0];
  setActiveProfileId(active.id);
  return { profiles, activeProfile: active };
}

export async function getSessionsForProfile(profileId: string): Promise<SessionRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SESSIONS, 'readonly');
    const idx = tx.objectStore(STORE_SESSIONS).index('by_profile');
    const req = idx.getAll(profileId);
    req.onsuccess = () => {
      const rows = (req.result as SessionRecord[]) || [];
      resolve(rows.sort((a, b) => a.createdAt - b.createdAt));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getAllSessions(): Promise<SessionRecord[]> {
  const rows = await txPromise<SessionRecord[]>(STORE_SESSIONS, 'readonly', (s) => s.getAll());
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

export async function getFactStatsForProfile(profileId: string): Promise<FactStat[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FACTS, 'readonly');
    const idx = tx.objectStore(STORE_FACTS).index('by_profile');
    const req = idx.getAll(profileId);
    req.onsuccess = () => resolve((req.result as FactStat[]) || []);
    req.onerror = () => reject(req.error);
  });
}

function evaluateBadges(
  existingBadges: string[],
  profile: Profile,
  session: SessionRecord,
  previousSessions: SessionRecord[],
): string[] {
  const set = new Set(existingBadges);
  set.add('first_drill');
  if (session.accuracyPct === 100 && session.totalCount >= 5) {
    set.add('perfectionist');
  }
  if (session.avgSpeedMs > 0 && session.avgSpeedMs < 2000 && session.accuracyPct >= 80) {
    set.add('speed_demon');
  }
  if (session.bestStreak >= 10) {
    set.add('streak_10');
  }
  if (session.operations.length >= 4) {
    set.add('all_rounder');
  }
  if (profile.totalSolved + session.totalCount >= 100) {
    set.add('century_solver');
  }
  if (previousSessions.length > 0) {
    const last = previousSessions[previousSessions.length - 1];
    if (session.avgSpeedMs < last.avgSpeedMs && session.accuracyPct >= 70) {
      set.add('getting_faster');
    }
  }
  if (session.answers.some((a) => a.isCorrect && a.timeMs < 1000)) {
    set.add('lightning_reflex');
  }
  return Array.from(set);
}

export async function recordCompletedSession(params: {
  profile: Profile;
  operations: MathOperation[];
  rangeMin: number;
  rangeMax: number;
  targetFastSec: number;
  mode: DrillMode;
  answers: AnswerRecord[];
  createdAt?: number;
  sessionId?: string;
}): Promise<{
  session: SessionRecord;
  updatedProfile: Profile;
  updatedFacts: FactStat[];
  newlyUnlockedBadges: string[];
}> {
  const { profile, operations, rangeMin, rangeMax, targetFastSec, mode, answers } = params;
  const createdAt = params.createdAt ?? Date.now();
  const sessionId =
    params.sessionId ?? `sess-${createdAt}-${Math.random().toString(36).slice(2, 7)}`;

  const previousSessions = await getSessionsForProfile(profile.id);
  const metrics = calculateSessionMetrics(answers, targetFastSec, mode);

  const prevBestAcc =
    previousSessions.length > 0
      ? Math.max(...previousSessions.map((s) => s.accuracyPct))
      : 0;
  const prevBestSpeed =
    previousSessions.length > 0
      ? Math.min(...previousSessions.filter((s) => s.avgSpeedMs > 0).map((s) => s.avgSpeedMs))
      : null;

  const isPersonalBestAccuracy =
    metrics.accuracyPct > prevBestAcc ||
    (previousSessions.length === 0 && metrics.accuracyPct > 0);
  const isPersonalBestSpeed =
    metrics.avgSpeedMs > 0 &&
    (prevBestSpeed === null || metrics.avgSpeedMs < prevBestSpeed);

  const session: SessionRecord = {
    id: sessionId,
    profileId: profile.id,
    createdAt,
    operations,
    rangeMin,
    rangeMax,
    targetFastSec,
    mode,
    totalCount: metrics.totalCount,
    correctCount: metrics.correctCount,
    accuracyPct: metrics.accuracyPct,
    avgSpeedMs: metrics.avgSpeedMs,
    fastestMs: metrics.fastestMs,
    totalTimeMs: metrics.totalTimeMs,
    bestStreak: metrics.bestStreak,
    xpEarned: metrics.xpEarned,
    isPersonalBestAccuracy,
    isPersonalBestSpeed,
    answers,
  };

  const existingFacts = await getFactStatsForProfile(profile.id);
  const factMap = new Map<string, FactStat>(existingFacts.map((f) => [f.key, { ...f }]));

  for (const ans of answers) {
    const key = `${profile.id}:${ans.op}:${ans.a}:${ans.b}`;
    const prev = factMap.get(key);
    if (!prev) {
      factMap.set(key, {
        key,
        profileId: profile.id,
        op: ans.op,
        a: ans.a,
        b: ans.b,
        attempts: 1,
        correct: ans.isCorrect ? 1 : 0,
        bestMs: ans.isCorrect ? ans.timeMs : ans.timeMs,
        lastMs: ans.timeMs,
        avgMs: ans.timeMs,
        lastCorrect: ans.isCorrect,
        lastAttemptedAt: createdAt,
      });
    } else {
      const nextAttempts = prev.attempts + 1;
      const nextAvg = Math.round((prev.avgMs * prev.attempts + ans.timeMs) / nextAttempts);
      factMap.set(key, {
        ...prev,
        attempts: nextAttempts,
        correct: prev.correct + (ans.isCorrect ? 1 : 0),
        bestMs: Math.min(prev.bestMs, ans.timeMs),
        lastMs: ans.timeMs,
        avgMs: nextAvg,
        lastCorrect: ans.isCorrect,
        lastAttemptedAt: createdAt,
      });
    }
  }

  const nextBadges = evaluateBadges(profile.unlockedBadges, profile, session, previousSessions);
  const newlyUnlockedBadges = nextBadges.filter((b) => !profile.unlockedBadges.includes(b));

  const updatedProfile: Profile = {
    ...profile,
    lastPlayedAt: Math.max(profile.lastPlayedAt, createdAt),
    xp: profile.xp + metrics.xpEarned,
    totalSolved: profile.totalSolved + metrics.totalCount,
    totalCorrect: profile.totalCorrect + metrics.correctCount,
    bestAccuracyPct: Math.max(profile.bestAccuracyPct, metrics.accuracyPct),
    bestAvgSpeedMs:
      profile.bestAvgSpeedMs === null
        ? metrics.avgSpeedMs
        : Math.min(profile.bestAvgSpeedMs, metrics.avgSpeedMs),
    bestStreak: Math.max(profile.bestStreak, metrics.bestStreak),
    unlockedBadges: nextBadges,
  };

  const updatedFacts = Array.from(factMap.values());

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PROFILES, STORE_SESSIONS, STORE_FACTS], 'readwrite');
    tx.objectStore(STORE_PROFILES).put(updatedProfile);
    tx.objectStore(STORE_SESSIONS).put(session);
    const fStore = tx.objectStore(STORE_FACTS);
    for (const fact of updatedFacts) {
      fStore.put(fact);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return {
    session,
    updatedProfile,
    updatedFacts,
    newlyUnlockedBadges,
  };
}

/**
 * Rebuilds a profile's aggregate stats and factStats from all of its sessions
 * (used cleanly after CSV imports to ensure exact consistency).
 */
export async function rebuildProfileAggregates(profileId: string): Promise<Profile | null> {
  const profiles = await getAllProfiles();
  const target = profiles.find((p) => p.id === profileId);
  if (!target) return null;

  const sessions = await getSessionsForProfile(profileId);
  const existingFacts = await getFactStatsForProfile(profileId);

  const factMap = new Map<string, FactStat>();
  let xp = 0;
  let totalSolved = 0;
  let totalCorrect = 0;
  let bestAccuracyPct = 0;
  let bestAvgSpeedMs: number | null = null;
  let bestStreak = 0;
  let lastPlayedAt = target.createdAt;
  let badges: string[] = [];

  for (let i = 0; i < sessions.length; i++) {
    const s = sessions[i];
    xp += s.xpEarned;
    totalSolved += s.totalCount;
    totalCorrect += s.correctCount;
    bestAccuracyPct = Math.max(bestAccuracyPct, s.accuracyPct);
    if (s.avgSpeedMs > 0) {
      bestAvgSpeedMs = bestAvgSpeedMs === null ? s.avgSpeedMs : Math.min(bestAvgSpeedMs, s.avgSpeedMs);
    }
    bestStreak = Math.max(bestStreak, s.bestStreak);
    lastPlayedAt = Math.max(lastPlayedAt, s.createdAt);

    for (const ans of s.answers) {
      const key = `${profileId}:${ans.op}:${ans.a}:${ans.b}`;
      const prev = factMap.get(key);
      if (!prev) {
        factMap.set(key, {
          key,
          profileId,
          op: ans.op,
          a: ans.a,
          b: ans.b,
          attempts: 1,
          correct: ans.isCorrect ? 1 : 0,
          bestMs: ans.timeMs,
          lastMs: ans.timeMs,
          avgMs: ans.timeMs,
          lastCorrect: ans.isCorrect,
          lastAttemptedAt: s.createdAt,
        });
      } else {
        const nextAttempts = prev.attempts + 1;
        factMap.set(key, {
          ...prev,
          attempts: nextAttempts,
          correct: prev.correct + (ans.isCorrect ? 1 : 0),
          bestMs: Math.min(prev.bestMs, ans.timeMs),
          lastMs: ans.timeMs,
          avgMs: Math.round((prev.avgMs * prev.attempts + ans.timeMs) / nextAttempts),
          lastCorrect: ans.isCorrect,
          lastAttemptedAt: Math.max(prev.lastAttemptedAt, s.createdAt),
        });
      }
    }

    const tempProfile: Profile = {
      ...target,
      xp,
      totalSolved,
      totalCorrect,
      bestAccuracyPct,
      bestAvgSpeedMs,
      bestStreak,
      lastPlayedAt,
      unlockedBadges: badges,
    };
    badges = evaluateBadges(badges, tempProfile, s, sessions.slice(0, i));
  }

  const rebuilt: Profile = {
    ...target,
    xp,
    totalSolved,
    totalCorrect,
    bestAccuracyPct,
    bestAvgSpeedMs,
    bestStreak,
    lastPlayedAt,
    unlockedBadges: badges,
  };

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PROFILES, STORE_FACTS], 'readwrite');
    tx.objectStore(STORE_PROFILES).put(rebuilt);
    const fStore = tx.objectStore(STORE_FACTS);
    for (const old of existingFacts) {
      fStore.delete(old.key);
    }
    for (const f of factMap.values()) {
      fStore.put(f);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return rebuilt;
}

export async function putImportedSession(session: SessionRecord): Promise<void> {
  await txPromise(STORE_SESSIONS, 'readwrite', (s) => s.put(session));
}
