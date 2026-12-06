import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Delete, Flame, Timer, X } from 'lucide-react';
import { AnswerRecord, DrillMode, OP_META, QuestionItem } from '../types/math';
import { getSpeedTier } from '../utils/mathEngine';
import { soundEngine } from '../utils/sound';
import { MascotMood, ThreeDinoMascot } from './three/ThreeDinoMascot';

interface PracticeArenaProps {
  questions: QuestionItem[];
  mode: DrillMode;
  targetFastSec: number;
  onComplete: (answers: AnswerRecord[]) => void;
  onCancel: () => void;
}

interface FlashFeedback {
  isCorrect: boolean;
  tier: 'fast' | 'moderate' | 'slow';
  timeMs: number;
  equation: string;
  expected: number;
}

export function PracticeArena({
  questions,
  mode,
  targetFastSec,
  onComplete,
  onCancel,
}: PracticeArenaProps) {
  const [index, setIndex] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [streak, setStreak] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [sprintLeftSec, setSprintLeftSec] = useState(60);
  const [feedback, setFeedback] = useState<FlashFeedback | null>(null);
  const [mascotMood, setMascotMood] = useState<MascotMood>('focus');

  const questionStartRef = useRef<number>(performance.now());
  const sprintStartRef = useRef<number>(performance.now());
  const lockedRef = useRef(false);
  const answersRef = useRef<AnswerRecord[]>([]);
  const inputValueRef = useRef('');

  const currentQuestion = questions[index];

  // Live question timer
  useEffect(() => {
    questionStartRef.current = performance.now();
    setElapsedMs(0);

    const timer = window.setInterval(() => {
      setElapsedMs(performance.now() - questionStartRef.current);
      if (mode === 'sprint') {
        const elapsedSprint = (performance.now() - sprintStartRef.current) / 1000;
        const left = Math.max(0, Math.ceil(60 - elapsedSprint));
        setSprintLeftSec(left);
        if (left <= 0 && !lockedRef.current) {
          lockedRef.current = true;
          window.clearInterval(timer);
          onComplete(answersRef.current);
        }
      }
    }, 50);

    return () => window.clearInterval(timer);
  }, [index, mode, onComplete]);

  const submitAnswer = useCallback(
    (overrideValue?: string) => {
      if (lockedRef.current || !currentQuestion) return;
      const rawVal = overrideValue !== undefined ? overrideValue : inputValueRef.current;
      if (rawVal.trim() === '' || rawVal.trim() === '-') return;

      lockedRef.current = true;
      const timeMs = Math.max(120, Math.round(performance.now() - questionStartRef.current));
      const numericAns = Number(rawVal);
      const isCorrect = Number.isFinite(numericAns) && numericAns === currentQuestion.answer;
      const tier = getSpeedTier(timeMs, isCorrect, targetFastSec);

      const record: AnswerRecord = {
        questionId: currentQuestion.id,
        op: currentQuestion.op,
        a: currentQuestion.a,
        b: currentQuestion.b,
        expected: currentQuestion.answer,
        userAnswer: Number.isFinite(numericAns) ? numericAns : null,
        isCorrect,
        timeMs,
      };

      const nextAnswers = [...answersRef.current, record];
      answersRef.current = nextAnswers;
      setAnswers(nextAnswers);

      if (isCorrect) {
        setStreak((s) => s + 1);
        setMascotMood('celebrate');
        soundEngine.playCorrect(tier === 'fast');
      } else {
        setStreak(0);
        setMascotMood('encourage');
        soundEngine.playWrong();
      }

      const opSym = OP_META[currentQuestion.op].symbol;
      setFeedback({
        isCorrect,
        tier,
        timeMs,
        equation: `${currentQuestion.a} ${opSym} ${currentQuestion.b}`,
        expected: currentQuestion.answer,
      });

      const delayMs = isCorrect ? 260 : 750;
      window.setTimeout(() => {
        setFeedback(null);
        inputValueRef.current = '';
        setInputValue('');
        lockedRef.current = false;

        if (index + 1 >= questions.length) {
          onComplete(nextAnswers);
        } else {
          setIndex((prev) => prev + 1);
          setMascotMood('focus');
        }
      }, delayMs);
    },
    [currentQuestion, index, onComplete, questions.length, targetFastSec],
  );

  const appendDigit = useCallback(
    (char: string) => {
      if (lockedRef.current || !currentQuestion) return;
      const prev = inputValueRef.current;
      let nextVal = prev;
      if (char === '-') {
        nextVal = prev.startsWith('-') ? prev.slice(1) : `-${prev}`;
      } else {
        if (prev.length >= 6) return;
        nextVal = `${prev}${char}`;
      }

      inputValueRef.current = nextVal;
      setInputValue(nextVal);

      if (nextVal === String(currentQuestion.answer)) {
        submitAnswer(nextVal);
      } else {
        soundEngine.playTick();
      }
    },
    [currentQuestion, submitAnswer],
  );

  const backspace = useCallback(() => {
    if (lockedRef.current) return;
    const nextVal = inputValueRef.current.slice(0, -1);
    inputValueRef.current = nextVal;
    setInputValue(nextVal);
  }, []);

  // Desktop keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === '-') {
        e.preventDefault();
        appendDigit('-');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        submitAnswer();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendDigit, backspace, onCancel, submitAnswer]);

  if (!currentQuestion) return null;

  const progressPct =
    mode === 'sprint'
      ? Math.round(((60 - sprintLeftSec) / 60) * 100)
      : Math.round(((index + 1) / questions.length) * 100);

  const opSym = OP_META[currentQuestion.op].symbol;

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Arena Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-sm">
            {mode === 'sprint' ? (
              <span className="font-mono font-bold text-slate-900 tabular-nums flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-[#E45735]" />
                {sprintLeftSec}s left · {answers.length} solved
              </span>
            ) : (
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                Q {index + 1} / {questions.length}
              </span>
            )}
            <span className="font-mono text-slate-600 tabular-nums flex items-center gap-1">
              <Flame className={`w-4 h-4 ${streak >= 3 ? 'text-[#E45735]' : 'text-slate-400'}`} />
              Streak {streak}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-sm font-semibold text-slate-700 tabular-nums">
              {(elapsedMs / 1000).toFixed(2)}s
            </span>
            <button
              type="button"
              onClick={() => {
                if (answers.length > 0) onComplete(answers);
                else onCancel();
              }}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              {answers.length > 0 ? 'Finish' : 'Exit'}
            </button>
          </div>
        </div>
        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-3">
          <div
            className="h-full bg-[#1D5CE5] transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Main Arena Grid */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_320px] gap-4 items-stretch">
        {/* Equation & Live Answer Card */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 flex flex-col justify-between min-h-[260px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {OP_META[currentQuestion.op].label}
            </span>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              Fast target ≤ {targetFastSec}s
            </span>
          </div>

          <div className="my-6 text-center space-y-5">
            <div className="font-mono text-5xl sm:text-6xl font-bold text-slate-900 tracking-tight tabular-nums select-none">
              {currentQuestion.a} <span className="text-[#1D5CE5]">{opSym}</span> {currentQuestion.b}
            </div>

            <div className="flex justify-center">
              <div
                className={`min-w-[180px] sm:min-w-[220px] px-6 py-3 rounded-xl border-2 font-mono text-3xl sm:text-4xl font-bold tabular-nums text-center transition-colors ${
                  feedback
                    ? feedback.isCorrect
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-red-500 bg-red-50 text-red-800'
                    : 'border-slate-300 bg-slate-50 text-slate-900'
                }`}
              >
                {inputValue === '' ? <span className="text-slate-300">?</span> : inputValue}
              </div>
            </div>

            <div className="h-7 flex items-center justify-center">
              {feedback ? (
                <span
                  className={`text-sm font-semibold tabular-nums ${
                    feedback.isCorrect ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {feedback.isCorrect
                    ? `${feedback.tier === 'fast' ? '⚡ Fast!' : '✓ Correct'} · ${(
                        feedback.timeMs / 1000
                      ).toFixed(2)}s`
                    : `✕ ${feedback.equation} = ${feedback.expected}`}
                </span>
              ) : (
                <span className="text-xs text-slate-400">
                  Auto-advances on right answer · Enter or Submit to check manually
                </span>
              )}
            </div>
          </div>

          {/* Compact Desktop / Mobile Mascot Preview */}
          <div className="hidden md:flex items-center gap-3 pt-4 border-t border-slate-100">
            <div className="w-24 h-24 shrink-0">
              <ThreeDinoMascot mood={mascotMood} activeOps={[currentQuestion.op]} />
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {streak >= 5
                ? `Unstoppable! ${streak} right in a row — keep that rhythm!`
                : mascotMood === 'encourage'
                  ? 'Shake it off — accuracy builds speed over time.'
                  : 'Focus on the pattern and trust your mental math!'}
            </p>
          </div>
        </div>

        {/* Ergonomic Touch & Click Number Pad (optimized for mobile thumb reach!) */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 flex flex-col justify-between">
          <div className="grid grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '-', '0'].map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => appendDigit(key)}
                className="h-14 sm:h-15 rounded-xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-slate-200 font-mono text-2xl font-bold text-slate-900 transition-colors cursor-pointer select-none"
              >
                {key}
              </button>
            ))}
            <button
              type="button"
              onClick={backspace}
              aria-label="Backspace"
              className="h-14 sm:h-15 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 border border-slate-200 flex items-center justify-center text-slate-700 transition-colors cursor-pointer select-none"
            >
              <Delete className="w-6 h-6" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => submitAnswer()}
            disabled={inputValue === '' || inputValue === '-'}
            className="mt-3 w-full h-14 rounded-xl bg-[#E45735] hover:bg-[#cf4828] disabled:bg-slate-200 disabled:text-slate-400 text-white font-display font-bold text-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Check className="w-5 h-5" />
            Submit
          </button>
        </div>
      </div>
    </div>
  );
}
