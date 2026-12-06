import {
  AnswerRecord,
  AVATAR_COLORS,
  DrillMode,
  MathOperation,
  Profile,
  SessionRecord,
} from '../types/math';
import {
  getAllProfiles,
  getAllSessions,
  getSessionsForProfile,
  putImportedSession,
  rebuildProfileAggregates,
  saveProfile,
} from '../db/localDb';
import { calculateSessionMetrics } from './mathEngine';

const CSV_HEADERS = [
  'profile_id',
  'profile_name',
  'avatar_color',
  'target_fast_sec',
  'session_id',
  'session_timestamp',
  'operations',
  'range_min',
  'range_max',
  'drill_mode',
  'question_index',
  'operation',
  'operand_a',
  'operand_b',
  'expected_answer',
  'user_answer',
  'is_correct',
  'response_time_ms',
] as const;

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildProgressCsv(profiles: Profile[], sessions: SessionRecord[]): string {
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const rows: string[] = [CSV_HEADERS.join(',')];

  const sortedSessions = [...sessions].sort((a, b) => a.createdAt - b.createdAt);

  for (const session of sortedSessions) {
    const profile = profileMap.get(session.profileId);
    const profileName = profile?.name ?? 'Imported Player';
    const avatarColor = profile?.avatarColor ?? AVATAR_COLORS[0];
    const targetFastSec = session.targetFastSec || profile?.targetFastSec || 2.5;
    const isoTime = new Date(session.createdAt).toISOString();
    const opsStr = session.operations.join('|');

    if (session.answers.length === 0) {
      continue;
    }

    session.answers.forEach((ans, idx) => {
      rows.push(
        [
          escapeCsvCell(session.profileId),
          escapeCsvCell(profileName),
          escapeCsvCell(avatarColor),
          escapeCsvCell(targetFastSec),
          escapeCsvCell(session.id),
          escapeCsvCell(isoTime),
          escapeCsvCell(opsStr),
          escapeCsvCell(session.rangeMin),
          escapeCsvCell(session.rangeMax),
          escapeCsvCell(session.mode),
          escapeCsvCell(idx + 1),
          escapeCsvCell(ans.op),
          escapeCsvCell(ans.a),
          escapeCsvCell(ans.b),
          escapeCsvCell(ans.expected),
          escapeCsvCell(ans.userAnswer === null ? '' : ans.userAnswer),
          escapeCsvCell(ans.isCorrect ? 'true' : 'false'),
          escapeCsvCell(ans.timeMs),
        ].join(','),
      );
    });
  }

  return rows.join('\n');
}

export async function exportProfileCsv(profile: Profile): Promise<{ filename: string; content: string; rowCount: number }> {
  const sessions = await getSessionsForProfile(profile.id);
  const content = buildProgressCsv([profile], sessions);
  const rowCount = sessions.reduce((acc, s) => acc + s.answers.length, 0);
  const safeName = profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'profile';
  const dateTag = new Date().toISOString().slice(0, 10);
  return {
    filename: `quick-calc-lab-${safeName}-${dateTag}.csv`,
    content,
    rowCount,
  };
}

export async function exportAllProgressCsv(): Promise<{ filename: string; content: string; rowCount: number }> {
  const profiles = await getAllProfiles();
  const sessions = await getAllSessions();
  const content = buildProgressCsv(profiles, sessions);
  const rowCount = sessions.reduce((acc, s) => acc + s.answers.length, 0);
  const dateTag = new Date().toISOString().slice(0, 10);
  return {
    filename: `quick-calc-lab-all-profiles-${dateTag}.csv`,
    content,
    rowCount,
  };
}

export function triggerCsvDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\n') {
        row.push(cell);
        if (row.some((c) => c.trim() !== '')) rows.push(row);
        row = [];
        cell = '';
      } else if (ch === '\r') {
        // wait for \n or handle standalone \r
        if (clean[i + 1] !== '\n') {
          row.push(cell);
          if (row.some((c) => c.trim() !== '')) rows.push(row);
          row = [];
          cell = '';
        }
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }
  return rows;
}

const VALID_OPS = new Set<MathOperation>(['add', 'sub', 'mul', 'div']);
const VALID_MODES = new Set<DrillMode>(['standard', 'weak_facts', 'sprint']);

export interface CsvImportSummary {
  importedProfiles: number;
  importedSessions: number;
  importedAnswers: number;
  skippedDuplicateSessions: number;
  targetProfileId: string | null;
}

export async function importProgressCsv(
  csvText: string,
  fallbackProfile?: Profile,
): Promise<CsvImportSummary> {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('CSV file must include a header row and at least one answer row.');
  }

  const headerMap = new Map<string, number>();
  rows[0].forEach((h, idx) => {
    headerMap.set(h.trim().toLowerCase(), idx);
  });

  const requiredCols = ['operation', 'operand_a', 'operand_b', 'expected_answer', 'is_correct', 'response_time_ms'];
  for (const col of requiredCols) {
    if (!headerMap.has(col)) {
      throw new Error(`Missing required CSV column: "${col}". Please export a CSV from Quick Calc Lab to see the expected format.`);
    }
  }

  const getCol = (r: string[], name: string): string => {
    const idx = headerMap.get(name);
    return idx !== undefined ? (r[idx] ?? '').trim() : '';
  };

  interface GroupedSession {
    profileId: string;
    profileName: string;
    avatarColor: string;
    targetFastSec: number;
    sessionId: string;
    createdAt: number;
    operations: Set<MathOperation>;
    rangeMin: number;
    rangeMax: number;
    mode: DrillMode;
    answers: AnswerRecord[];
  }

  const grouped = new Map<string, GroupedSession>();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const opRaw = getCol(r, 'operation') as MathOperation;
    if (!VALID_OPS.has(opRaw)) continue;

    const a = Number(getCol(r, 'operand_a'));
    const b = Number(getCol(r, 'operand_b'));
    const expected = Number(getCol(r, 'expected_answer'));
    const userAnsRaw = getCol(r, 'user_answer');
    const userAnswer = userAnsRaw === '' ? null : Number(userAnsRaw);
    const isCorrect = getCol(r, 'is_correct').toLowerCase() === 'true';
    const timeMs = Math.max(100, Math.round(Number(getCol(r, 'response_time_ms')) || 1000));

    if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(expected)) continue;

    const profileId = getCol(r, 'profile_id') || fallbackProfile?.id || 'prof-imported';
    const profileName = getCol(r, 'profile_name') || fallbackProfile?.name || 'Imported Player';
    const avatarColor = getCol(r, 'avatar_color') || fallbackProfile?.avatarColor || AVATAR_COLORS[0];
    const targetFastSec = Number(getCol(r, 'target_fast_sec')) || fallbackProfile?.targetFastSec || 2.5;
    const sessionId = getCol(r, 'session_id') || `sess-import-${i}`;
    const tsRaw = getCol(r, 'session_timestamp');
    const parsedTs = tsRaw ? Date.parse(tsRaw) : Date.now();
    const createdAt = Number.isFinite(parsedTs) ? parsedTs : Date.now();
    const rangeMin = Number(getCol(r, 'range_min')) || 1;
    const rangeMax = Number(getCol(r, 'range_max')) || 10;
    const modeRaw = getCol(r, 'drill_mode') as DrillMode;
    const mode: DrillMode = VALID_MODES.has(modeRaw) ? modeRaw : 'standard';

    const opsField = getCol(r, 'operations');
    const opsList = opsField
      ? (opsField.split('|').filter((x) => VALID_OPS.has(x as MathOperation)) as MathOperation[])
      : [opRaw];

    const key = `${profileId}::${sessionId}`;
    let entry = grouped.get(key);
    if (!entry) {
      entry = {
        profileId,
        profileName,
        avatarColor,
        targetFastSec,
        sessionId,
        createdAt,
        operations: new Set(opsList),
        rangeMin,
        rangeMax,
        mode,
        answers: [],
      };
      grouped.set(key, entry);
    }
    entry.operations.add(opRaw);

    entry.answers.push({
      questionId: `imp-${sessionId}-${entry.answers.length + 1}`,
      op: opRaw,
      a,
      b,
      expected,
      userAnswer: userAnswer !== null && Number.isFinite(userAnswer) ? userAnswer : null,
      isCorrect,
      timeMs,
    });
  }

  if (grouped.size === 0) {
    throw new Error('No valid math practice rows were found in the uploaded CSV.');
  }

  const existingProfiles = await getAllProfiles();
  const existingProfileMap = new Map(existingProfiles.map((p) => [p.id, p]));
  const existingSessions = await getAllSessions();
  const existingSessionIds = new Set(existingSessions.map((s) => s.id));

  let importedProfiles = 0;
  let importedSessions = 0;
  let importedAnswers = 0;
  let skippedDuplicateSessions = 0;
  const touchedProfileIds = new Set<string>();

  for (const g of grouped.values()) {
    if (!existingProfileMap.has(g.profileId)) {
      const newProf: Profile = {
        id: g.profileId,
        name: g.profileName,
        avatarColor: g.avatarColor,
        targetFastSec: g.targetFastSec,
        createdAt: g.createdAt,
        lastPlayedAt: g.createdAt,
        xp: 0,
        totalSolved: 0,
        totalCorrect: 0,
        bestAccuracyPct: 0,
        bestAvgSpeedMs: null,
        bestStreak: 0,
        unlockedBadges: [],
      };
      await saveProfile(newProf);
      existingProfileMap.set(newProf.id, newProf);
      importedProfiles++;
    }

    if (existingSessionIds.has(g.sessionId)) {
      skippedDuplicateSessions++;
      continue;
    }

    const metrics = calculateSessionMetrics(g.answers, g.targetFastSec, g.mode);
    const session: SessionRecord = {
      id: g.sessionId,
      profileId: g.profileId,
      createdAt: g.createdAt,
      operations: Array.from(g.operations),
      rangeMin: g.rangeMin,
      rangeMax: g.rangeMax,
      targetFastSec: g.targetFastSec,
      mode: g.mode,
      totalCount: metrics.totalCount,
      correctCount: metrics.correctCount,
      accuracyPct: metrics.accuracyPct,
      avgSpeedMs: metrics.avgSpeedMs,
      fastestMs: metrics.fastestMs,
      totalTimeMs: metrics.totalTimeMs,
      bestStreak: metrics.bestStreak,
      xpEarned: metrics.xpEarned,
      isPersonalBestAccuracy: false,
      isPersonalBestSpeed: false,
      answers: g.answers,
    };

    await putImportedSession(session);
    existingSessionIds.add(session.id);
    importedSessions++;
    importedAnswers += g.answers.length;
    touchedProfileIds.add(g.profileId);
  }

  let targetProfileId: string | null = null;
  for (const pid of touchedProfileIds) {
    await rebuildProfileAggregates(pid);
    targetProfileId = pid;
  }

  return {
    importedProfiles,
    importedSessions,
    importedAnswers,
    skippedDuplicateSessions,
    targetProfileId,
  };
}
