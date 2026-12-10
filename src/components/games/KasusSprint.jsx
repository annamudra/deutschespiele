import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Sparkles,
  Lightbulb,
  Volume2,
  ArrowRight,
  RotateCcw,
  Flame,
  Clock,
  Pause,
  Play,
  CheckCircle2,
  XCircle,
  Zap,
  ShieldCheck,
} from 'lucide-react';
import { KASUS_SPRINT_ITEMS } from '../../data/kasus';
import {
  playSuccessSound,
  playErrorSound,
  playVictorySound,
  speakGerman,
  stopSpeech,
} from '../../utils/sound';
import { shuffle } from '../../utils/shuffle';
import { useLanguage } from '../../i18n/useLanguage';

const CLASSIC_COUNT = 10;
const BLITZ_START_TIME = 60;
const BLITZ_MAX_TIME = 75;
const BLITZ_BONUS_TIME = 4;

const ENDINGS = [
  { value: 'e', label: '-e', keyHint: '1' },
  { value: 'en', label: '-en', keyHint: '2' },
  { value: 'er', label: '-er', keyHint: '3' },
  { value: 'es', label: '-es', keyHint: '4' },
  { value: 'em', label: '-em', keyHint: '5' },
  { value: '', label: '—', keyHint: '6', isZero: true },
];

const CASE_COLORS = {
  Nominativ: '#38bdf8',
  Akkusativ: '#fb923c',
  Dativ: '#c084fc',
  Genitiv: '#fb7185',
};

function buildDeck(pool, mode, customItems = null) {
  if (Array.isArray(customItems) && customItems.length > 0) {
    return shuffle(customItems);
  }
  const shuffled = shuffle(pool);
  return mode === 'classic' ? shuffled.slice(0, Math.min(CLASSIC_COUNT, shuffled.length)) : shuffled;
}

export default function KasusSprint({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { lang, t, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);
  const pool = useMemo(() => KASUS_SPRINT_ITEMS[level] || KASUS_SPRINT_ITEMS.B1, [level]);

  const [mode, setMode] = useState('classic'); // 'classic' | 'blitz'
  const [items, setItems] = useState(() => buildDeck(pool, 'classic'));
  const [idx, setIdx] = useState(0);
  const [activeSlot, setActiveSlot] = useState(0);
  const [filledSlots, setFilledSlots] = useState([]);
  const [wrongEndings, setWrongEndings] = useState([]);
  const [hadItemMistake, setHadItemMistake] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [solved, setSolved] = useState(false);
  const [shakeTick, setShakeTick] = useState(0);

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [cleanSolvedCount, setCleanSolvedCount] = useState(0);
  const [totalSolvedCount, setTotalSolvedCount] = useState(0);
  const [mistakeItems, setMistakeItems] = useState([]);
  const [lastPoints, setLastPoints] = useState(null);

  const [timeLeft, setTimeLeft] = useState(BLITZ_START_TIME);
  const [isPaused, setIsPaused] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [finished, setFinished] = useState(false);
  const [isPracticeMistakes, setIsPracticeMistakes] = useState(false);

  const scoreRef = useRef(0);
  const timeLeftRef = useRef(BLITZ_START_TIME);
  const finishedRef = useRef(false);

  const current = items[idx];

  const startRound = useCallback(
    (nextMode = mode, customItems = null) => {
      stopSpeech();
      const practicing = Array.isArray(customItems) && customItems.length > 0;
      const effectiveMode = practicing ? 'classic' : nextMode;
      setMode(effectiveMode);
      setIsPracticeMistakes(practicing);
      setItems(buildDeck(pool, effectiveMode, customItems));
      setIdx(0);
      setActiveSlot(0);
      setFilledSlots([]);
      setWrongEndings([]);
      setHadItemMistake(false);
      setShowHint(false);
      setSolved(false);
      setShakeTick(0);

      scoreRef.current = 0;
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setCleanSolvedCount(0);
      setTotalSolvedCount(0);
      setMistakeItems([]);
      setLastPoints(null);

      timeLeftRef.current = BLITZ_START_TIME;
      setTimeLeft(BLITZ_START_TIME);
      setIsPaused(false);
      setTimedOut(false);
      finishedRef.current = false;
      setFinished(false);
    },
    [mode, pool]
  );

  // Blitz countdown timer (pauses while reading grammar feedback or paused)
  useEffect(() => {
    if (mode !== 'blitz' || finished || isPaused || solved) return;
    const interval = setInterval(() => {
      const next = Math.max(0, +(timeLeftRef.current - 0.1).toFixed(1));
      timeLeftRef.current = next;
      setTimeLeft(next);
      if (next <= 0 && !finishedRef.current) {
        clearInterval(interval);
        finishedRef.current = true;
        setTimedOut(true);
        setFinished(true);
        onRoundComplete?.({ score: scoreRef.current });
        if (soundEnabled) playErrorSound();
      }
    }, 100);
    return () => clearInterval(interval);
  }, [mode, finished, isPaused, solved, onRoundComplete, soundEnabled]);

  const handleSelectEnding = useCallback(
    (endingValue) => {
      if (finished || isPaused || solved || !current) return;
      if (wrongEndings.includes(endingValue)) return;

      const expected = current.answers[activeSlot];
      if (endingValue === expected) {
        const nextFilled = [...filledSlots, endingValue];
        setFilledSlots(nextFilled);
        setWrongEndings([]);

        if (activeSlot + 1 < current.answers.length) {
          setActiveSlot((s) => s + 1);
          if (soundEnabled) playSuccessSound(1);
          return;
        }

        // All slots in this sentence are solved
        const clean = !hadItemMistake;
        const nextStreak = clean ? streak + 1 : 0;
        const comboBonus = clean ? Math.min(18, streak * 3) : 0;
        const blitzBonus = mode === 'blitz' && clean ? 5 : 0;
        const basePoints = clean ? 30 : 15;
        const hintPenalty = showHint ? 5 : 0;
        const earned = Math.max(10, basePoints - hintPenalty) + comboBonus + blitzBonus;

        scoreRef.current += earned;
        setScore(scoreRef.current);
        setLastPoints(earned);
        setStreak(nextStreak);
        setMaxStreak((m) => Math.max(m, nextStreak));
        setTotalSolvedCount((c) => c + 1);
        if (clean) {
          setCleanSolvedCount((c) => c + 1);
        }
        if (mode === 'blitz') {
          const boosted = Math.min(BLITZ_MAX_TIME, +(timeLeftRef.current + BLITZ_BONUS_TIME).toFixed(1));
          timeLeftRef.current = boosted;
          setTimeLeft(boosted);
        }

        onProgress?.({ correct: true, points: earned, combo: nextStreak });
        setSolved(true);

        if (soundEnabled) {
          playSuccessSound(Math.max(1, nextStreak));
          speakGerman(current.fullSentence);
        }
      } else {
        setWrongEndings((prev) => [...prev, endingValue]);
        setHadItemMistake(true);
        setStreak(0);
        setShakeTick((n) => n + 1);
        setMistakeItems((prev) =>
          prev.some((item) => item.id === current.id) ? prev : [...prev, current]
        );
        onProgress?.({ correct: false });
        onMistake?.({
          id: `kasus:${level}:${current.id}`,
          prompt: `${current.parts.join('___')} (${current.caseTag})`,
          promptDe: `${current.parts.join('___')} (${current.caseTag})`,
          answer: current.fullSentence,
          speakText: current.fullSentence,
          rule: current.rule,
          ruleDe: current.ruleDe,
        });
        if (soundEnabled) playErrorSound();
      }
    },
    [
      finished,
      isPaused,
      solved,
      current,
      wrongEndings,
      activeSlot,
      filledSlots,
      hadItemMistake,
      streak,
      mode,
      showHint,
      onProgress,
      onMistake,
      level,
      soundEnabled,
    ]
  );

  const handleNext = useCallback(() => {
    if (!solved || finished) return;
    stopSpeech();

    if (idx + 1 >= items.length) {
      let bonus = 0;
      if (mode === 'blitz' && timeLeftRef.current > 0) {
        bonus = Math.round(timeLeftRef.current) * 2;
        scoreRef.current += bonus;
        setScore(scoreRef.current);
        onProgress?.({ correct: true, points: bonus, countAttempt: false });
      }
      finishedRef.current = true;
      setFinished(true);
      onRoundComplete?.({ score: scoreRef.current });
      if (soundEnabled) playVictorySound();
    } else {
      setIdx((i) => i + 1);
      setActiveSlot(0);
      setFilledSlots([]);
      setWrongEndings([]);
      setHadItemMistake(false);
      setShowHint(false);
      setSolved(false);
      setLastPoints(null);
    }
  }, [solved, finished, idx, items.length, mode, onProgress, onRoundComplete, soundEnabled]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (finished) return;
      const key = e.key.toLowerCase();

      if (key === 'p' && !solved && mode === 'blitz') {
        e.preventDefault();
        setIsPaused((p) => !p);
        return;
      }

      if (isPaused) {
        if (key === 'p' || e.key === 'Enter') {
          e.preventDefault();
          setIsPaused(false);
        }
        return;
      }

      if (!solved) {
        const digitIdx = ['1', '2', '3', '4', '5', '6'].indexOf(key);
        if (digitIdx !== -1) {
          e.preventDefault();
          handleSelectEnding(ENDINGS[digitIdx].value);
        } else if (key === 'h') {
          e.preventDefault();
          setShowHint(true);
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, isPaused, solved, mode, handleSelectEnding, handleNext]);

  // Finished screen
  if (finished) {
    const attemptedTotal = Math.max(totalSolvedCount, isPracticeMistakes ? items.length : totalSolvedCount);
    const accuracy = attemptedTotal > 0 ? Math.round((cleanSolvedCount / attemptedTotal) * 100) : 0;

    return (
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <div
          className="glass-panel animate-pop"
          style={{ padding: 32, textAlign: 'center', marginBottom: mistakeItems.length > 0 ? 16 : 0 }}
        >
          <div style={{ fontSize: '3rem', marginBottom: 10 }}>
            {timedOut ? '⏱️' : accuracy >= 80 ? '🏆' : accuracy >= 50 ? '✨' : '💪'}
          </div>
          <h2 style={{ margin: '0 0 8px', fontSize: '1.75rem' }}>
            {timedOut ? t('kasus.timedOutTitle') : t('kasus.finishedTitle')}
          </h2>
          <p style={{ color: 'var(--text-muted)', margin: '0 0 20px' }}>
            {t('kasus.finishedSub', { level, solved: totalSolvedCount, total: items.length })} ·{' '}
            <strong style={{ color: '#38bdf8' }}>+{score} ⚡</strong>
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 10,
              maxWidth: 440,
              margin: '0 auto 24px',
            }}
          >
            <div style={{ padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{t('kasus.accuracyLabel')}</div>
              <div className="mono" style={{ fontSize: '1.2rem', fontWeight: 800, color: '#34d399' }}>
                {accuracy}%
              </div>
            </div>
            <div style={{ padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{t('kasus.cleanLabel')}</div>
              <div className="mono" style={{ fontSize: '1.2rem', fontWeight: 800, color: '#38bdf8' }}>
                {cleanSolvedCount}/{items.length}
              </div>
            </div>
            <div style={{ padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{t('kasus.maxStreakLabel')}</div>
              <div className="mono" style={{ fontSize: '1.2rem', fontWeight: 800, color: '#fbbf24' }}>
                x{maxStreak}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button className="btn-primary" onClick={() => startRound(mode)}>
              <RotateCcw size={18} /> {t('common.playAgain')}
            </button>
            {mistakeItems.length > 0 && (
              <button
                className="btn-ghost"
                onClick={() => startRound('classic', mistakeItems)}
                style={{ borderColor: 'rgba(251, 191, 36, 0.45)', color: '#fbbf24' }}
              >
                <Sparkles size={17} /> {t('kasus.retryMistakes', { count: mistakeItems.length })}
              </button>
            )}
          </div>
        </div>

        {mistakeItems.length > 0 && (
          <div className="glass-panel animate-pop" style={{ padding: '22px 24px' }}>
            <h3 style={{ margin: '0 0 14px', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <XCircle size={18} color="#fb7185" /> {t('kasus.mistakesTitle', { count: mistakeItems.length })}
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {mistakeItems.map((item) => {
                const tagColor = CASE_COLORS[item.caseTag] || '#38bdf8';
                return (
                  <div
                    key={item.id}
                    style={{
                      padding: '12px 14px',
                      borderRadius: 12,
                      background: 'rgba(15, 23, 42, 0.65)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        marginBottom: 6,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 99,
                          background: `${tagColor}22`,
                          color: tagColor,
                          border: `1px solid ${tagColor}55`,
                        }}
                      >
                        {item.caseTag}
                      </span>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => speakGerman(item.fullSentence)}
                        style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                      >
                        <Volume2 size={14} /> {t('common.listen')}
                      </button>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.98rem', marginBottom: 4 }}>
                      {item.fullSentence}
                    </div>
                    {lang === 'uk' && (
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                        {item.ua}
                      </div>
                    )}
                    <div style={{ fontSize: '0.83rem', color: '#cbd5e1', lineHeight: 1.45 }}>
                      {pick(item, 'rule')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!current) return null;

  const caseColor = CASE_COLORS[current.caseTag] || '#38bdf8';
  const timerPct = Math.max(0, Math.min(100, (timeLeft / BLITZ_MAX_TIME) * 100));
  const timerUrgent = mode === 'blitz' && timeLeft <= 12;

  return (
    <div style={{ maxWidth: 740, margin: '0 auto' }}>
      {/* Top Mode & Stats Bar */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 16px',
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        {/* Mode Switch */}
        <div
          style={{
            display: 'inline-flex',
            background: 'rgba(10, 15, 30, 0.65)',
            padding: 3,
            borderRadius: 12,
            border: '1px solid var(--border-subtle)',
            gap: 3,
          }}
        >
          {[
            { id: 'classic', label: t('kasus.modeClassic') },
            { id: 'blitz', label: t('kasus.modeBlitz') },
          ].map((m) => {
            const active = mode === m.id && !isPracticeMistakes;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => startRound(m.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 9,
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  background: active ? '#818cf8' : 'transparent',
                  color: active ? '#06101f' : 'var(--text-muted)',
                  transition: 'all 0.18s ease',
                }}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Counters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <span className="mono" style={{ fontSize: '0.86rem', color: 'var(--text-muted)', fontWeight: 700 }}>
            {t('kasus.counter', { current: idx + 1, total: items.length })}
          </span>

          {streak >= 2 && (
            <span
              className="mono animate-pop"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: '0.84rem',
                fontWeight: 800,
                color: '#fb923c',
                background: 'rgba(251, 146, 60, 0.14)',
                padding: '3px 9px',
                borderRadius: 99,
              }}
            >
              <Flame size={14} /> x{streak}
            </span>
          )}

          <span
            className="mono"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: '0.88rem',
              fontWeight: 800,
              color: '#38bdf8',
            }}
          >
            <Zap size={14} /> {score}
          </span>

          {mode === 'blitz' && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span
                className="mono"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontWeight: 800,
                  fontSize: '0.9rem',
                  color: timerUrgent ? '#fb7185' : '#34d399',
                }}
              >
                <Clock size={15} /> {Math.ceil(timeLeft)}
                {t('common.secUnit')}
              </span>
              <button
                type="button"
                className="btn-ghost desktop-only"
                onClick={() => setIsPaused((p) => !p)}
                disabled={solved}
                style={{ padding: '6px 9px' }}
                title={isPaused ? t('common.resume') : t('common.pause')}
              >
                {isPaused ? <Play size={14} /> : <Pause size={14} />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Progress / Timer Bar */}
      <div
        style={{
          height: 6,
          borderRadius: 99,
          background: 'rgba(148, 163, 184, 0.16)',
          overflow: 'hidden',
          marginBottom: 18,
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${mode === 'blitz' ? timerPct : ((idx + (solved ? 1 : 0)) / items.length) * 100}%`,
            background: timerUrgent
              ? 'linear-gradient(90deg, #f43f5e, #fb923c)'
              : 'linear-gradient(90deg, #818cf8, #38bdf8)',
            transition: 'width 0.2s ease',
          }}
        />
      </div>

      {/* Main Arena Card */}
      <div
        key={`card-${current.id}-${shakeTick}`}
        className={`glass-panel ${shakeTick > 0 && !solved ? 'animate-shake' : 'animate-pop'}`}
        style={{
          position: 'relative',
          padding: '28px 24px',
          borderColor: solved ? 'rgba(52, 211, 153, 0.45)' : 'var(--border-subtle)',
        }}
      >
        {/* Pause Overlay */}
        {isPaused && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 20,
              borderRadius: 20,
              background: 'rgba(8, 13, 28, 0.92)',
              backdropFilter: 'blur(8px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 24,
              textAlign: 'center',
            }}
          >
            <h3 style={{ margin: '0 0 8px', fontSize: '1.35rem' }}>{t('common.pausedTitle')}</h3>
            <p style={{ margin: '0 0 18px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              {t('common.pausedHint')}
            </p>
            <button className="btn-primary" onClick={() => setIsPaused(false)}>
              <Play size={16} /> {t('common.resume')}
            </button>
          </div>
        )}

        {/* Top badges row inside card */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {isPracticeMistakes && (
              <span
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: 99,
                  background: 'rgba(251, 191, 36, 0.16)',
                  color: '#fbbf24',
                  border: '1px solid rgba(251, 191, 36, 0.4)',
                }}
              >
                {t('kasus.mistakesBadge')}
              </span>
            )}
            <span
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: 99,
                background:
                  solved || showHint ? `${caseColor}22` : 'rgba(255, 255, 255, 0.06)',
                color: solved || showHint ? caseColor : 'var(--text-muted)',
                border: `1px solid ${solved || showHint ? `${caseColor}55` : 'var(--border-subtle)'}`,
              }}
            >
              {solved || showHint ? current.caseTag : t('kasus.slotProgress', { current: Math.min(activeSlot + 1, current.answers.length), total: current.answers.length })}
            </span>
          </div>

          {!solved ? (
            <button
              type="button"
              className="btn-ghost desktop-only"
              onClick={() => setShowHint(true)}
              disabled={showHint}
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
            >
              <Lightbulb size={15} color="#fbbf24" />{' '}
              {showHint ? t('kasus.hintShown') : t('kasus.hintBtn')}
            </button>
          ) : (
            <button
              type="button"
              className="btn-ghost desktop-only"
              onClick={() => speakGerman(current.fullSentence)}
              style={{ padding: '6px 12px', fontSize: '0.82rem', color: '#38bdf8' }}
            >
              <Volume2 size={15} /> {t('common.listen')}
            </button>
          )}
        </div>

        {/* Sentence Display with Interactive Slots */}
        <div
          style={{
            fontSize: 'clamp(1.22rem, 3.2vw, 1.62rem)',
            fontWeight: 700,
            lineHeight: 1.75,
            textAlign: 'center',
            padding: '16px 12px',
            marginBottom: 12,
            borderRadius: 16,
            background: 'rgba(10, 15, 30, 0.52)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {current.parts.map((part, i) => {
            const hasSlotAfter = i < current.answers.length;
            const isFilled = i < filledSlots.length;
            const isActive = !solved && i === activeSlot;
            const filledVal = filledSlots[i];

            return (
              <span key={i}>
                <span>{part}</span>
                {hasSlotAfter && (
                  <span
                    className="mono"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: isFilled ? (filledVal === '' ? 24 : 30) : 44,
                      padding: isFilled ? '1px 6px' : '2px 8px',
                      margin: '0 2px',
                      borderRadius: 8,
                      fontSize: '0.92em',
                      fontWeight: 800,
                      verticalAlign: 'baseline',
                      transition: 'all 0.2s ease',
                      background: isFilled
                        ? 'rgba(52, 211, 153, 0.2)'
                        : isActive
                        ? 'rgba(129, 140, 248, 0.28)'
                        : 'rgba(148, 163, 184, 0.14)',
                      color: isFilled
                        ? '#34d399'
                        : isActive
                        ? '#e0e7ff'
                        : 'var(--text-muted)',
                      border: isFilled
                        ? '1px solid rgba(52, 211, 153, 0.55)'
                        : isActive
                        ? '2px solid #818cf8'
                        : '1px dashed rgba(148, 163, 184, 0.4)',
                      boxShadow: isActive ? '0 0 18px rgba(129, 140, 248, 0.35)' : 'none',
                    }}
                  >
                    {isFilled ? (filledVal === '' ? '∅' : filledVal) : isActive ? '__' : '··'}
                  </span>
                )}
              </span>
            );
          })}
        </div>

        {/* Translation context (uk) */}
        {lang === 'uk' && (
          <div
            style={{
              textAlign: 'center',
              fontSize: '0.92rem',
              color: 'var(--text-muted)',
              marginBottom: 16,
            }}
          >
            {current.ua}
          </div>
        )}

        {/* Hint Panel */}
        {showHint && !solved && (
          <div
            className="animate-pop"
            style={{
              padding: '10px 14px',
              borderRadius: 12,
              background: 'rgba(251, 191, 36, 0.1)',
              border: '1px solid rgba(251, 191, 36, 0.32)',
              color: '#fde68a',
              fontSize: '0.88rem',
              textAlign: 'center',
              marginBottom: 18,
            }}
          >
            <strong>{current.caseTag}:</strong> {pick(current, 'hint')}
          </div>
        )}

        {/* Ending Choice Buttons */}
        {!solved ? (
          <>
            <div className="kasus-endings-grid" style={{ marginTop: 14 }}>
              {ENDINGS.map((end) => {
                const isWrong = wrongEndings.includes(end.value);
                return (
                  <button
                    key={end.label}
                    type="button"
                    disabled={isWrong}
                    onClick={() => handleSelectEnding(end.value)}
                    style={{
                      position: 'relative',
                      padding: '15px 12px',
                      borderRadius: 14,
                      border: isWrong
                        ? '1px solid rgba(251, 113, 133, 0.45)'
                        : '1px solid rgba(129, 140, 248, 0.35)',
                      background: isWrong
                        ? 'rgba(251, 113, 133, 0.12)'
                        : 'rgba(30, 41, 72, 0.72)',
                      color: isWrong ? '#fda4af' : 'var(--text-main)',
                      cursor: isWrong ? 'not-allowed' : 'pointer',
                      opacity: isWrong ? 0.55 : 1,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      transition: 'all 0.16s ease',
                    }}
                  >
                    <span
                      className="mono"
                      style={{
                        position: 'absolute',
                        top: 7,
                        left: 10,
                        fontSize: '0.7rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {end.keyHint}
                    </span>
                    <span className="mono" style={{ fontSize: '1.28rem', fontWeight: 800 }}>
                      {end.label}
                    </span>
                    {end.isZero && (
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        {t('kasus.noEnding')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div
              className="thumb-bar-hint"
              style={{
                textAlign: 'center',
                marginTop: 16,
                fontSize: '0.78rem',
                color: 'var(--text-muted)',
              }}
            >
              {mode === 'blitz' ? t('kasus.keyboardTipBlitz') : t('kasus.keyboardTip')}
            </div>
            <div className="thumb-bar mobile-only" style={{ marginTop: 14, justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowHint(true)}
                disabled={showHint}
                style={{ flex: 1, fontSize: '0.84rem' }}
              >
                <Lightbulb size={15} color="#fbbf24" />{' '}
                {showHint ? t('kasus.hintShown') : t('kasus.hintBtn')}
              </button>
              {mode === 'blitz' && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setIsPaused((p) => !p)}
                  title={isPaused ? t('common.resume') : t('common.pause')}
                  aria-label={isPaused ? t('common.resume') : t('common.pause')}
                >
                  {isPaused ? <Play size={16} /> : <Pause size={16} />}
                </button>
              )}
            </div>
          </>
        ) : (
          /* Solved Feedback + Rule Card */
          <div className="animate-pop" style={{ marginTop: 16 }}>
            <div
              style={{
                padding: '16px 18px',
                borderRadius: 14,
                background: 'rgba(52, 211, 153, 0.1)',
                border: '1px solid rgba(52, 211, 153, 0.35)',
                marginBottom: 16,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontWeight: 800,
                    color: '#34d399',
                  }}
                >
                  <CheckCircle2 size={18} />
                  <span>{current.fullSentence}</span>
                </div>
                {lastPoints !== null && (
                  <span
                    className="mono"
                    style={{
                      fontSize: '0.84rem',
                      fontWeight: 800,
                      color: '#38bdf8',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    +{lastPoints} ⚡
                    {mode === 'blitz' && (
                      <span style={{ color: '#34d399', marginLeft: 4 }}>+{BLITZ_BONUS_TIME}s</span>
                    )}
                  </span>
                )}
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  fontSize: '0.9rem',
                  color: '#e2e8f0',
                  lineHeight: 1.5,
                }}
              >
                <ShieldCheck size={16} color={caseColor} style={{ flexShrink: 0, marginTop: 3 }} />
                <span>{pick(current, 'rule')}</span>
              </div>
            </div>

            <div className="thumb-bar" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn-ghost mobile-only"
                onClick={() => speakGerman(current.fullSentence)}
                style={{ color: '#38bdf8' }}
              >
                <Volume2 size={16} /> {t('common.listen')}
              </button>
              <button className="btn-primary" onClick={handleNext}>
                {idx + 1 >= items.length ? t('common.results') : t('common.next')}{' '}
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
