import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  TrainFront,
  Lightbulb,
  Volume2,
  ArrowRight,
  RotateCcw,
  Sparkles,
  Flame,
  Clock,
  Pause,
  Play,
  CheckCircle2,
  AlertCircle,
  Delete,
  Eye,
  Target,
  Award,
  Zap,
} from 'lucide-react';
import { SATZ_EXPRESS_ITEMS } from '../../data/satz';
import {
  playSuccessSound,
  playErrorSound,
  playVictorySound,
  playJumpSound,
  speakGerman,
  stopSpeech,
} from '../../utils/sound';
import { shuffle } from '../../utils/shuffle';
import { useLanguage } from '../../i18n/useLanguage';

const CLASSIC_COUNT = 10;
const BLITZ_START_TIME = 90;
const BLITZ_MAX_TIME = 120;
const BLITZ_BONUS_TIME = 7;

function buildDeck(pool, mode, customItems = null) {
  if (Array.isArray(customItems) && customItems.length > 0) {
    return shuffle(customItems);
  }
  const shuffled = shuffle(pool);
  return mode === 'classic' ? shuffled.slice(0, Math.min(CLASSIC_COUNT, shuffled.length)) : shuffled;
}

function shuffleAvoidSameOrder(tokens) {
  if (tokens.length <= 1) return tokens.map((text, origIdx) => ({ text, origIdx }));
  const indexed = tokens.map((text, origIdx) => ({ text, origIdx }));
  for (let attempt = 0; attempt < 5; attempt++) {
    const mixed = shuffle(indexed);
    const same = mixed.every((item, idx) => item.text === tokens[idx]);
    if (!same) return mixed;
  }
  return shuffle(indexed);
}

export default function SatzExpress({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { lang, t, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);

  const pool = useMemo(() => SATZ_EXPRESS_ITEMS[level] || SATZ_EXPRESS_ITEMS.B1, [level]);

  const [mode, setMode] = useState('classic'); // 'classic' | 'blitz'
  const [items, setItems] = useState(() => buildDeck(pool, 'classic'));
  const [idx, setIdx] = useState(0);
  const [selectedPoolIndices, setSelectedPoolIndices] = useState([]);
  const [wrongCheckCount, setWrongCheckCount] = useState(0);
  const [mismatchFromIdx, setMismatchFromIdx] = useState(null);
  const [revealedSolution, setRevealedSolution] = useState(false);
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
  const [paused, setPaused] = useState(false);
  const [isCustomPractice, setIsCustomPractice] = useState(false);
  const [finished, setFinished] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  const scoreRef = useRef(0);
  const recordedMistakeThisItemRef = useRef(false);

  const current = items[idx] || null;

  const shuffledPool = useMemo(() => {
    if (!current) return [];
    return shuffleAvoidSameOrder(current.tokens);
  }, [current]);

  const canonicalSentence = useMemo(() => {
    if (!current) return '';
    return current.tokens.join(' ');
  }, [current]);

  const acceptedSentences = useMemo(() => {
    if (!current) return new Set();
    return new Set([canonicalSentence, ...(current.altSentences || [])]);
  }, [current, canonicalSentence]);

  const builtWords = useMemo(
    () => selectedPoolIndices.map((poolIdx) => shuffledPool[poolIdx]?.text).filter(Boolean),
    [selectedPoolIndices, shuffledPool]
  );

  const builtSentence = builtWords.join(' ');
  const allPlaced = Boolean(current && selectedPoolIndices.length === current.tokens.length);

  const startRound = useCallback(
    (nextMode = mode, customItems = null) => {
      const practiceMode = Array.isArray(customItems) && customItems.length > 0;
      const effectiveMode = practiceMode ? 'classic' : nextMode;

      setMode(effectiveMode);
      setIsCustomPractice(practiceMode);
      setItems(buildDeck(pool, effectiveMode, customItems));
      setIdx(0);
      setSelectedPoolIndices([]);
      setWrongCheckCount(0);
      setMismatchFromIdx(null);
      setRevealedSolution(false);
      setShowHint(false);
      setSolved(false);
      setShakeTick(0);
      scoreRef.current = 0;
      recordedMistakeThisItemRef.current = false;
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setCleanSolvedCount(0);
      setTotalSolvedCount(0);
      setMistakeItems([]);
      setLastPoints(null);
      setTimeLeft(BLITZ_START_TIME);
      setPaused(false);
      setFinished(false);
      setTimedOut(false);
      stopSpeech();
    },
    [mode, pool]
  );

  // Express Blitz countdown
  useEffect(() => {
    if (mode !== 'blitz' || paused || finished || isCustomPractice || solved) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setTimedOut(true);
          setFinished(true);
          onRoundComplete?.({ score: scoreRef.current });
          if (soundEnabled) playErrorSound();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, paused, finished, isCustomPractice, solved, onRoundComplete, soundEnabled]);

  const recordItemMistake = useCallback(() => {
    if (!current || recordedMistakeThisItemRef.current) return;
    recordedMistakeThisItemRef.current = true;
    setMistakeItems((prev) => (prev.some((m) => m.id === current.id) ? prev : [...prev, current]));
    onMistake?.({
      id: `satz:${level}:${current.id}`,
      prompt: `${current.ua} (${current.topic})`,
      promptDe: `${current.uaDe || current.ua} (${current.topic})`,
      answer: canonicalSentence,
      speakText: canonicalSentence,
      rule: current.rule,
      ruleDe: current.ruleDe || current.rule,
    });
  }, [current, level, canonicalSentence, onMistake]);

  const handleAddToken = useCallback(
    (poolIdx) => {
      if (solved || paused || finished || !current) return;
      if (selectedPoolIndices.includes(poolIdx)) return;
      setSelectedPoolIndices((prev) => [...prev, poolIdx]);
      setMismatchFromIdx(null);
      if (soundEnabled) playJumpSound(false);
    },
    [solved, paused, finished, current, selectedPoolIndices, soundEnabled]
  );

  const handleRemoveWagon = useCallback(
    (wagonIdx) => {
      if (solved || paused || finished) return;
      setSelectedPoolIndices((prev) => prev.filter((_, i) => i !== wagonIdx));
      setMismatchFromIdx(null);
    },
    [solved, paused, finished]
  );

  const handleClearTrain = useCallback(() => {
    if (solved || paused || finished) return;
    setSelectedPoolIndices([]);
    setMismatchFromIdx(null);
  }, [solved, paused, finished]);

  const handleCheck = useCallback(() => {
    if (!current || !allPlaced || solved || paused || finished) return;

    if (acceptedSentences.has(builtSentence)) {
      const cleanFirstTry = wrongCheckCount === 0 && !revealedSolution;
      const nextStreak = cleanFirstTry ? streak + 1 : 0;
      const comboBonus = cleanFirstTry ? Math.min(18, streak * 3) : 0;
      const penalty = wrongCheckCount * 6 + (showHint ? 5 : 0);
      const earned = revealedSolution ? 0 : Math.max(12, 32 - penalty) + comboBonus;

      scoreRef.current += earned;
      setScore(scoreRef.current);
      setStreak(nextStreak);
      setMaxStreak((m) => Math.max(m, nextStreak));
      setTotalSolvedCount((c) => c + 1);
      if (cleanFirstTry) {
        setCleanSolvedCount((c) => c + 1);
      }
      setLastPoints(earned > 0 ? earned : null);
      setSolved(true);
      setMismatchFromIdx(null);

      if (mode === 'blitz' && !isCustomPractice && !revealedSolution) {
        setTimeLeft((tLeft) => Math.min(BLITZ_MAX_TIME, tLeft + BLITZ_BONUS_TIME));
      }

      if (!revealedSolution) {
        onProgress?.({ correct: true, points: earned, combo: nextStreak });
      }

      if (soundEnabled) {
        playSuccessSound(Math.max(1, nextStreak));
        speakGerman(builtSentence);
      }
    } else {
      // Find first mismatched position relative to canonical sentence for helpful visual feedback
      let firstMismatch = 0;
      while (
        firstMismatch < builtWords.length &&
        firstMismatch < current.tokens.length &&
        builtWords[firstMismatch] === current.tokens[firstMismatch]
      ) {
        firstMismatch += 1;
      }
      setMismatchFromIdx(firstMismatch);
      setWrongCheckCount((c) => c + 1);
      setStreak(0);
      setShakeTick((s) => s + 1);
      onProgress?.({ correct: false });
      recordItemMistake();
      if (soundEnabled) playErrorSound();
    }
  }, [
    current,
    allPlaced,
    solved,
    paused,
    finished,
    acceptedSentences,
    builtSentence,
    builtWords,
    wrongCheckCount,
    revealedSolution,
    streak,
    showHint,
    mode,
    isCustomPractice,
    onProgress,
    recordItemMistake,
    soundEnabled,
  ]);

  const handleRevealSolution = useCallback(() => {
    if (!current || solved || paused || finished) return;
    // Map canonical tokens back to shuffledPool indices (handling possible duplicate words safely)
    const used = new Set();
    const orderedPoolIndices = [];
    for (const tok of current.tokens) {
      const foundIdx = shuffledPool.findIndex((entry, pIdx) => entry.text === tok && !used.has(pIdx));
      if (foundIdx >= 0) {
        used.add(foundIdx);
        orderedPoolIndices.push(foundIdx);
      }
    }
    setSelectedPoolIndices(orderedPoolIndices);
    setRevealedSolution(true);
    setMismatchFromIdx(null);
    setStreak(0);
    setSolved(true);
    setLastPoints(null);
    recordItemMistake();
    if (soundEnabled) {
      speakGerman(canonicalSentence);
    }
  }, [current, solved, paused, finished, shuffledPool, recordItemMistake, soundEnabled, canonicalSentence]);

  const handleNext = useCallback(() => {
    stopSpeech();
    if (idx + 1 >= items.length) {
      if (mode === 'blitz' && !isCustomPractice) {
        // Endless loop through reshuffled pool while time remains
        setItems(shuffle(pool));
        setIdx(0);
      } else {
        setFinished(true);
        onRoundComplete?.({ score: scoreRef.current });
        if (soundEnabled) playVictorySound();
        return;
      }
    } else {
      setIdx((i) => i + 1);
    }

    setSelectedPoolIndices([]);
    setWrongCheckCount(0);
    setMismatchFromIdx(null);
    setRevealedSolution(false);
    setShowHint(false);
    setSolved(false);
    setLastPoints(null);
    recordedMistakeThisItemRef.current = false;
  }, [idx, items.length, mode, isCustomPractice, pool, onRoundComplete, soundEnabled]);

  // Available pool indices for keyboard shortcuts 1-9
  const availablePoolIndices = useMemo(
    () =>
      shuffledPool
        .map((_, pIdx) => pIdx)
        .filter((pIdx) => !selectedPoolIndices.includes(pIdx)),
    [shuffledPool, selectedPoolIndices]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (finished || !current) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      const lower = e.key.toLowerCase();
      if (lower === 'p' && mode === 'blitz' && !isCustomPractice && !solved) {
        e.preventDefault();
        setPaused((p) => !p);
        return;
      }
      if (paused) return;

      if (lower === 'h' && !solved) {
        e.preventDefault();
        setShowHint(true);
        return;
      }
      if (e.key === 'Backspace' && !solved && selectedPoolIndices.length > 0) {
        e.preventDefault();
        handleRemoveWagon(selectedPoolIndices.length - 1);
        return;
      }
      if (e.key === 'Escape' && !solved && selectedPoolIndices.length > 0) {
        e.preventDefault();
        handleClearTrain();
        return;
      }
      if (!solved && /^[1-9]$/.test(e.key)) {
        const slot = Number(e.key) - 1;
        const targetPoolIdx = availablePoolIndices[slot];
        if (targetPoolIdx !== undefined) {
          e.preventDefault();
          handleAddToken(targetPoolIdx);
        }
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (solved) {
          handleNext();
        } else if (allPlaced) {
          handleCheck();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    finished,
    current,
    mode,
    isCustomPractice,
    solved,
    paused,
    selectedPoolIndices.length,
    availablePoolIndices,
    allPlaced,
    handleRemoveWagon,
    handleClearTrain,
    handleAddToken,
    handleNext,
    handleCheck,
  ]);

  if (finished) {
    const totalShown = mode === 'blitz' ? Math.max(1, totalSolvedCount + (timedOut ? 1 : 0)) : items.length;
    const accuracy = totalShown > 0 ? Math.round((cleanSolvedCount / totalShown) * 100) : 100;

    return (
      <div className="glass-panel animate-pop" style={{ padding: '34px 26px', textAlign: 'center', maxWidth: 680, margin: '0 auto' }}>
        <div style={{ fontSize: '3rem', marginBottom: 10 }}>{timedOut ? '⏱️' : '🚄'}</div>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.75rem' }}>
          {timedOut ? t('satz.timedOutTitle') : t('satz.finishedTitle')}
        </h2>
        <p style={{ color: 'var(--text-muted)', margin: '0 0 22px' }}>
          {t('satz.finishedSub', { level, solved: totalSolvedCount, total: totalShown })}{' '}
          <strong style={{ color: '#06b6d4' }}>+{score} ⚡</strong>
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 10,
            marginBottom: 22,
          }}
        >
          <div style={{ padding: '12px 10px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('satz.accuracyLabel')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 700, color: '#22d3ee', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <Target size={16} /> {accuracy}%
            </div>
          </div>
          <div style={{ padding: '12px 10px', borderRadius: 12, background: 'rgba(52, 211, 153, 0.08)', border: '1px solid rgba(52, 211, 153, 0.25)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('satz.cleanLabel')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 700, color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <Award size={16} /> {cleanSolvedCount}/{totalShown}
            </div>
          </div>
          <div style={{ padding: '12px 10px', borderRadius: 12, background: 'rgba(251, 191, 36, 0.08)', border: '1px solid rgba(251, 191, 36, 0.25)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('satz.maxStreakLabel')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 700, color: '#fbbf24', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <Flame size={16} /> {maxStreak}x
            </div>
          </div>
        </div>

        {mistakeItems.length === 0 ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '11px 14px',
              borderRadius: 12,
              background: 'rgba(52, 211, 153, 0.12)',
              border: '1px solid rgba(52, 211, 153, 0.35)',
              color: '#34d399',
              fontWeight: 600,
              marginBottom: 22,
            }}
          >
            <CheckCircle2 size={17} /> {t('satz.noMistakes')}
          </div>
        ) : (
          <div style={{ textAlign: 'left', marginBottom: 22 }}>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#fbbf24', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertCircle size={15} /> {t('satz.mistakesTitle', { count: mistakeItems.length })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto', paddingRight: 4 }}>
              {mistakeItems.map((item) => {
                const full = item.tokens.join(' ');
                return (
                  <div
                    key={item.id}
                    style={{
                      padding: '11px 14px',
                      borderRadius: 12,
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                      <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#22d3ee' }}>{item.topic}</span>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => speakGerman(full)}
                        style={{ padding: '4px 8px' }}
                        aria-label={t('common.speak')}
                      >
                        <Volume2 size={14} color="#22d3ee" />
                      </button>
                    </div>
                    <div style={{ fontWeight: 700, color: '#6ee7b7', fontSize: '0.95rem', marginBottom: 4 }}>{full}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {pick(item, 'rule')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          {mistakeItems.length > 0 && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => startRound('classic', mistakeItems)}
              style={{ borderColor: 'rgba(251, 191, 36, 0.45)', color: '#fbbf24' }}
            >
              <RotateCcw size={16} /> {t('satz.retryMistakes', { count: mistakeItems.length })}
            </button>
          )}
          <button type="button" className="btn-primary" onClick={() => startRound(mode)}>
            <RotateCcw size={16} /> {t('satz.newTrip')}
          </button>
        </div>
      </div>
    );
  }

  if (!current) return null;

  const progressPct = mode === 'classic' ? ((idx + (solved ? 1 : 0)) / items.length) * 100 : 100;

  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
      {/* Mode + HUD Bar */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 16px',
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', background: 'rgba(10, 15, 30, 0.65)', padding: 3, borderRadius: 11, border: '1px solid var(--border-subtle)', gap: 3 }}>
            <button
              type="button"
              onClick={() => startRound('classic')}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.8rem',
                background: mode === 'classic' && !isCustomPractice ? '#22d3ee' : 'transparent',
                color: mode === 'classic' && !isCustomPractice ? '#06101f' : 'var(--text-muted)',
              }}
            >
              {t('satz.modeClassic')}
            </button>
            <button
              type="button"
              onClick={() => startRound('blitz')}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.8rem',
                background: mode === 'blitz' && !isCustomPractice ? '#fbbf24' : 'transparent',
                color: mode === 'blitz' && !isCustomPractice ? '#06101f' : 'var(--text-muted)',
              }}
            >
              <Zap size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
              {t('satz.modeBlitz')}
            </button>
          </div>

          {isCustomPractice && (
            <span
              style={{
                fontSize: '0.76rem',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: 99,
                background: 'rgba(251, 191, 36, 0.16)',
                border: '1px solid rgba(251, 191, 36, 0.4)',
                color: '#fde68a',
              }}
            >
              {t('satz.mistakesBadge')}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          {mode === 'blitz' && !isCustomPractice ? (
            <>
              <div
                className="mono"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 11px',
                  borderRadius: 10,
                  background: timeLeft <= 15 ? 'rgba(251, 113, 133, 0.18)' : 'rgba(251, 191, 36, 0.14)',
                  border: `1px solid ${timeLeft <= 15 ? 'rgba(251, 113, 133, 0.45)' : 'rgba(251, 191, 36, 0.35)'}`,
                  color: timeLeft <= 15 ? '#fda4af' : '#fde68a',
                  fontWeight: 800,
                  fontSize: '0.9rem',
                }}
              >
                <Clock size={14} /> {timeLeft}s
              </div>
              <button
                type="button"
                className="btn-ghost desktop-only"
                onClick={() => setPaused((p) => !p)}
                style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                disabled={solved}
              >
                {paused ? <Play size={14} /> : <Pause size={14} />}
              </button>
            </>
          ) : (
            <span className="mono" style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              {t('satz.counter', { current: idx + 1, total: items.length })}
            </span>
          )}

          {streak >= 2 && (
            <span
              className="mono"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 9px',
                borderRadius: 9,
                background: 'rgba(251, 146, 60, 0.16)',
                color: '#fdba74',
                fontWeight: 800,
                fontSize: '0.82rem',
              }}
            >
              <Flame size={13} /> {streak}x
            </span>
          )}

          <span className="mono" style={{ fontWeight: 800, color: '#22d3ee', fontSize: '0.95rem' }}>
            +{score} ⚡
          </span>
        </div>
      </div>

      {/* Progress Track */}
      {mode === 'classic' && (
        <div style={{ height: 5, borderRadius: 99, background: 'rgba(148, 163, 184, 0.14)', marginBottom: 16, overflow: 'hidden' }}>
          <div
            style={{
              width: `${progressPct}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #22d3ee, #38bdf8, #34d399)',
              transition: 'width 0.3s ease',
            }}
          />
        </div>
      )}

      {/* Main Express Station Card */}
      <div
        key={`${current.id}-${shakeTick}`}
        className={`glass-panel ${shakeTick > 0 && !solved ? 'animate-shake' : 'animate-pop'}`}
        style={{
          position: 'relative',
          padding: '24px 22px',
          borderColor: solved
            ? 'rgba(52, 211, 153, 0.45)'
            : mismatchFromIdx !== null
              ? 'rgba(251, 113, 133, 0.45)'
              : 'rgba(34, 211, 238, 0.25)',
        }}
      >
        {/* Pause Overlay */}
        {paused && (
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
              gap: 12,
              padding: 24,
              textAlign: 'center',
            }}
          >
            <Pause size={34} color="#22d3ee" />
            <h3 style={{ margin: 0, fontSize: '1.3rem' }}>{t('common.pausedTitle')}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>{t('common.pausedHint')}</p>
            <button type="button" className="btn-primary" onClick={() => setPaused(false)}>
              <Play size={16} /> {t('common.resume')}
            </button>
          </div>
        )}

        {/* Departure Ticket / Meaning Prompt */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: 99,
                  background: 'rgba(34, 211, 238, 0.14)',
                  border: '1px solid rgba(34, 211, 238, 0.35)',
                  color: '#67e8f9',
                }}
              >
                {current.topic}
              </span>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {t('satz.promptLabel')}
              </span>
            </div>
            <div style={{ fontSize: '1.16rem', fontWeight: 700, lineHeight: 1.45, color: '#f8fafc' }}>
              {lang === 'de' ? current.uaDe : current.ua}
            </div>
          </div>

          {!solved && (
            <button
              type="button"
              className="btn-ghost desktop-only"
              onClick={() => setShowHint(true)}
              disabled={showHint}
              style={{
                padding: '7px 12px',
                fontSize: '0.8rem',
                borderColor: showHint ? 'rgba(251, 191, 36, 0.4)' : undefined,
                color: showHint ? '#fde68a' : undefined,
              }}
            >
              <Lightbulb size={15} color="#fbbf24" /> {showHint ? t('satz.hintShown') : t('satz.hintBtn')}
            </button>
          )}
        </div>

        {/* Hint Box */}
        {showHint && !solved && (
          <div
            className="animate-pop"
            style={{
              padding: '10px 14px',
              borderRadius: 12,
              background: 'rgba(251, 191, 36, 0.1)',
              border: '1px solid rgba(251, 191, 36, 0.3)',
              color: '#fde68a',
              fontSize: '0.86rem',
              lineHeight: 1.45,
              marginBottom: 16,
            }}
          >
            💡 {pick(current, 'hint')}
          </div>
        )}

        {/* ICE Express Train Assembly Track */}
        <div
          style={{
            padding: '16px 14px',
            borderRadius: 16,
            background: 'rgba(8, 13, 28, 0.72)',
            border: `1.5px solid ${
              solved
                ? 'rgba(52, 211, 153, 0.5)'
                : mismatchFromIdx !== null
                  ? 'rgba(251, 113, 133, 0.45)'
                  : 'rgba(34, 211, 238, 0.28)'
            }`,
            marginBottom: 18,
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Neon rail line */}
          <div
            style={{
              position: 'absolute',
              left: 14,
              right: 14,
              bottom: 8,
              height: 2,
              background: solved
                ? 'linear-gradient(90deg, #34d399, #22d3ee, transparent)'
                : 'linear-gradient(90deg, rgba(34,211,238,0.5), rgba(56,189,248,0.15))',
            }}
          />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 8 }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: solved ? '#6ee7b7' : '#67e8f9', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <TrainFront size={15} /> {solved ? t('satz.trainReady') : t('satz.trainLabel', { placed: selectedPoolIndices.length, total: current.tokens.length })}
            </span>
            {!solved && selectedPoolIndices.length > 0 && (
              <div className="desktop-only" style={{ display: 'inline-flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => handleRemoveWagon(selectedPoolIndices.length - 1)}
                  style={{ padding: '4px 9px', fontSize: '0.75rem' }}
                  title="Backspace"
                >
                  <Delete size={13} /> {t('satz.undoBtn')}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={handleClearTrain}
                  style={{ padding: '4px 9px', fontSize: '0.75rem' }}
                  title="Esc"
                >
                  <RotateCcw size={12} /> {t('common.reset')}
                </button>
              </div>
            )}
          </div>

          {/* Locomotive + Wagons */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
              minHeight: 52,
              paddingBottom: 8,
              transform: solved ? 'translateX(4px)' : 'none',
              transition: 'transform 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* Locomotive */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '9px 12px',
                borderRadius: '14px 8px 8px 14px',
                background: solved
                  ? 'linear-gradient(135deg, #34d399, #22d3ee)'
                  : 'linear-gradient(135deg, #22d3ee, #38bdf8)',
                color: '#06101f',
                fontWeight: 900,
                fontSize: '0.82rem',
                letterSpacing: '0.03em',
                boxShadow: solved ? '0 0 18px rgba(52, 211, 153, 0.45)' : '0 0 14px rgba(34, 211, 238, 0.3)',
              }}
            >
              <TrainFront size={16} /> ICE
            </div>

            {current.tokens.map((_, slotIdx) => {
              const poolIdx = selectedPoolIndices[slotIdx];
              const isFilled = poolIdx !== undefined;
              const word = isFilled ? shuffledPool[poolIdx]?.text : null;

              const isMismatchSpot = mismatchFromIdx !== null && slotIdx === mismatchFromIdx;
              const isValidPrefix = mismatchFromIdx !== null && slotIdx < mismatchFromIdx;

              if (!isFilled) {
                return (
                  <div
                    key={`empty-${slotIdx}`}
                    style={{
                      minWidth: 58,
                      height: 38,
                      padding: '0 10px',
                      borderRadius: 10,
                      border: '1.5px dashed rgba(148, 163, 184, 0.28)',
                      background: 'rgba(255, 255, 255, 0.02)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'rgba(148, 163, 184, 0.4)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                    }}
                    className="mono"
                  >
                    {slotIdx + 1}
                  </div>
                );
              }

              return (
                <button
                  key={`wagon-${slotIdx}-${poolIdx}`}
                  type="button"
                  disabled={solved}
                  onClick={() => handleRemoveWagon(slotIdx)}
                  className="animate-pop"
                  style={{
                    padding: '8px 13px',
                    borderRadius: 10,
                    border: `1.5px solid ${
                      solved
                        ? '#34d399'
                        : isMismatchSpot
                          ? '#fb7185'
                          : isValidPrefix
                            ? 'rgba(52, 211, 153, 0.6)'
                            : 'rgba(34, 211, 238, 0.55)'
                    }`,
                    background: solved
                      ? 'rgba(52, 211, 153, 0.16)'
                      : isMismatchSpot
                        ? 'rgba(251, 113, 133, 0.18)'
                        : isValidPrefix
                          ? 'rgba(52, 211, 153, 0.12)'
                          : 'rgba(34, 211, 238, 0.14)',
                    color: solved
                      ? '#6ee7b7'
                      : isMismatchSpot
                        ? '#fecdd3'
                        : '#f8fafc',
                    fontWeight: 700,
                    fontSize: '0.96rem',
                    cursor: solved ? 'default' : 'pointer',
                    transition: 'all 0.14s ease',
                  }}
                  title={solved ? undefined : t('satz.clickToRemove')}
                >
                  {word}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mismatch feedback banner */}
        {!solved && mismatchFromIdx !== null && (
          <div
            className="animate-pop"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '10px 14px',
              borderRadius: 12,
              background: 'rgba(251, 113, 133, 0.12)',
              border: '1px solid rgba(251, 113, 133, 0.35)',
              color: '#fecdd3',
              fontSize: '0.86rem',
              marginBottom: 16,
            }}
          >
            <span>
              <AlertCircle size={15} style={{ verticalAlign: '-3px', marginRight: 6, color: '#fb7185' }} />
              {t('satz.wrongOrderHint', { pos: mismatchFromIdx + 1 })}
            </span>
            {wrongCheckCount >= 1 && (
              <button
                type="button"
                className="btn-ghost"
                onClick={handleRevealSolution}
                style={{
                  padding: '5px 10px',
                  fontSize: '0.78rem',
                  borderColor: 'rgba(251, 113, 133, 0.45)',
                  color: '#fda4af',
                }}
              >
                <Eye size={13} /> {t('satz.showSolutionBtn')}
              </button>
            )}
          </div>
        )}

        {/* Word Bank OR Solved Explanation */}
        {!solved ? (
          <>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 10 }}>
                {t('satz.bankLabel')}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 9 }}>
                {shuffledPool.map((entry, poolIdx) => {
                  const isUsed = selectedPoolIndices.includes(poolIdx);
                  const shortcutPos = availablePoolIndices.indexOf(poolIdx);
                  const shortcutNum = shortcutPos >= 0 && shortcutPos < 9 ? shortcutPos + 1 : null;

                  return (
                    <button
                      key={`${entry.origIdx}-${entry.text}`}
                      type="button"
                      disabled={isUsed}
                      onClick={() => handleAddToken(poolIdx)}
                      style={{
                        padding: '10px 14px',
                        borderRadius: 12,
                        border: `1px solid ${isUsed ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.16)'}`,
                        background: isUsed ? 'rgba(255,255,255,0.02)' : 'rgba(25, 35, 65, 0.85)',
                        color: isUsed ? 'rgba(148, 163, 184, 0.25)' : '#f8fafc',
                        fontWeight: 700,
                        fontSize: '0.96rem',
                        cursor: isUsed ? 'default' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 7,
                        transition: 'all 0.14s ease',
                        opacity: isUsed ? 0.35 : 1,
                      }}
                    >
                      {shortcutNum && (
                        <span
                          className="mono"
                          style={{
                            fontSize: '0.7rem',
                            padding: '1px 5px',
                            borderRadius: 5,
                            background: 'rgba(34, 211, 238, 0.15)',
                            color: '#67e8f9',
                          }}
                        >
                          {shortcutNum}
                        </span>
                      )}
                      <span>{entry.text}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="thumb-bar thumb-bar--inline" style={{ justifyContent: 'space-between' }}>
              <span className="thumb-bar-hint" style={{ fontSize: '0.77rem', color: 'var(--text-muted)' }}>
                {mode === 'blitz' && !isCustomPractice ? t('satz.keyboardTipBlitz') : t('satz.keyboardTip')}
              </span>
              <div className="mobile-only" style={{ width: '100%', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => handleRemoveWagon(selectedPoolIndices.length - 1)}
                  disabled={selectedPoolIndices.length === 0}
                  style={{ flex: 1, fontSize: '0.78rem' }}
                >
                  <Delete size={14} /> {t('satz.undoBtn')}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={handleClearTrain}
                  disabled={selectedPoolIndices.length === 0}
                  style={{ flex: 1, fontSize: '0.78rem' }}
                >
                  <RotateCcw size={13} /> {t('common.reset')}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setShowHint(true)}
                  disabled={showHint}
                  style={{
                    fontSize: '0.78rem',
                    borderColor: showHint ? 'rgba(251, 191, 36, 0.4)' : undefined,
                    color: showHint ? '#fde68a' : undefined,
                  }}
                >
                  <Lightbulb size={15} color="#fbbf24" />
                </button>
                {mode === 'blitz' && !isCustomPractice && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setPaused((p) => !p)}
                    aria-label={paused ? t('common.resume') : t('common.pause')}
                  >
                    {paused ? <Play size={15} /> : <Pause size={15} />}
                  </button>
                )}
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={handleCheck}
                disabled={!allPlaced}
                style={{
                  background: allPlaced ? 'linear-gradient(135deg, #22d3ee, #34d399)' : undefined,
                }}
              >
                <Sparkles size={16} /> {t('satz.launchBtn')}
              </button>
            </div>
          </>
        ) : (
          <div className="animate-pop">
            <div
              style={{
                padding: '15px 16px',
                borderRadius: 14,
                background: revealedSolution ? 'rgba(251, 191, 36, 0.1)' : 'rgba(52, 211, 153, 0.1)',
                border: `1px solid ${revealedSolution ? 'rgba(251, 191, 36, 0.35)' : 'rgba(52, 211, 153, 0.35)'}`,
                marginBottom: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CheckCircle2 size={17} color={revealedSolution ? '#fbbf24' : '#34d399'} />
                  <strong style={{ color: revealedSolution ? '#fde68a' : '#6ee7b7', fontSize: '0.95rem' }}>
                    {revealedSolution ? t('satz.solutionShownBadge') : t('satz.departedBadge')}
                  </strong>
                  {lastPoints !== null && (
                    <span className="mono" style={{ fontSize: '0.82rem', fontWeight: 800, color: '#22d3ee' }}>
                      +{lastPoints} ⚡
                    </span>
                  )}
                  {mode === 'blitz' && !isCustomPractice && !revealedSolution && (
                    <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#fde68a' }}>
                      +{BLITZ_BONUS_TIME}s
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  className="btn-ghost desktop-only"
                  onClick={() => speakGerman(builtSentence || canonicalSentence)}
                  style={{ padding: '5px 10px', fontSize: '0.8rem' }}
                >
                  <Volume2 size={15} color="#22d3ee" /> {t('common.listen')}
                </button>
              </div>

              <div style={{ fontSize: '0.9rem', color: '#e2e8f0', lineHeight: 1.55 }}>
                {pick(current, 'rule')}
              </div>
            </div>

            <div className="thumb-bar" style={{ justifyContent: 'space-between' }}>
              <span className="thumb-bar-hint" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {t('satz.nextHint')}
              </span>
              <button
                type="button"
                className="btn-ghost mobile-only"
                onClick={() => speakGerman(builtSentence || canonicalSentence)}
                style={{ fontSize: '0.84rem' }}
              >
                <Volume2 size={15} color="#22d3ee" /> {t('common.listen')}
              </button>
              <button type="button" className="btn-primary" onClick={handleNext}>
                {idx + 1 >= items.length && mode === 'classic' ? t('common.results') : t('common.next')} <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
