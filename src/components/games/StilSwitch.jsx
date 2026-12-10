import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  ArrowRight,
  ArrowLeftRight,
  Lightbulb,
  Volume2,
  RotateCcw,
  Flame,
  Clock,
  Pause,
  Play,
  CheckCircle2,
  AlertCircle,
  Target,
  Award,
  Zap,
  Sparkles,
  MessageSquare,
  Briefcase,
} from 'lucide-react';
import { STIL_SWITCH_ITEMS } from '../../data/stil';
import {
  playSuccessSound,
  playErrorSound,
  playVictorySound,
  speakGerman,
  stopSpeech,
} from '../../utils/sound';
import { shuffle } from '../../utils/shuffle';
import { useLanguage } from '../../i18n/useLanguage';

const CLASSIC_COUNT = 12;
const BLITZ_START_TIME = 75;
const BLITZ_MAX_TIME = 105;
const BLITZ_BONUS_TIME = 5;

function buildDeck(pool, mode, customItems = null) {
  if (Array.isArray(customItems) && customItems.length > 0) {
    return shuffle(customItems);
  }
  const shuffled = shuffle(pool);
  return mode === 'classic' ? shuffled.slice(0, Math.min(CLASSIC_COUNT, shuffled.length)) : shuffled;
}

export default function StilSwitch({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { t, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);

  const pool = useMemo(() => STIL_SWITCH_ITEMS[level] || STIL_SWITCH_ITEMS.B1, [level]);

  const [mode, setMode] = useState('classic'); // 'classic' | 'blitz'
  const [items, setItems] = useState(() => buildDeck(pool, 'classic'));
  const [idx, setIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [eliminatedOptions, setEliminatedOptions] = useState([]);
  const [showHint, setShowHint] = useState(false);
  const [used5050, setUsed5050] = useState(false);

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [mistakeItems, setMistakeItems] = useState([]);
  const [lastPoints, setLastPoints] = useState(null);

  const [timeLeft, setTimeLeft] = useState(BLITZ_START_TIME);
  const [paused, setPaused] = useState(false);
  const [isCustomPractice, setIsCustomPractice] = useState(false);
  const [finished, setFinished] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  const scoreRef = useRef(0);
  const current = items[idx] || null;
  const resolved = selectedOption !== null;

  const shuffledOptions = useMemo(() => {
    if (!current) return [];
    return shuffle(current.options);
  }, [current]);

  const startRound = useCallback(
    (nextMode = mode, customItems = null) => {
      const practiceMode = Array.isArray(customItems) && customItems.length > 0;
      const effectiveMode = practiceMode ? 'classic' : nextMode;

      setMode(effectiveMode);
      setIsCustomPractice(practiceMode);
      setItems(buildDeck(pool, effectiveMode, customItems));
      setIdx(0);
      setSelectedOption(null);
      setEliminatedOptions([]);
      setShowHint(false);
      setUsed5050(false);
      scoreRef.current = 0;
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setCorrectCount(0);
      setAnsweredCount(0);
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

  // Blitz timer
  useEffect(() => {
    if (mode !== 'blitz' || paused || finished || isCustomPractice || resolved) return;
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
  }, [mode, paused, finished, isCustomPractice, resolved, onRoundComplete, soundEnabled]);

  const handleSelectOption = useCallback(
    (opt) => {
      if (!current || resolved || paused || finished || eliminatedOptions.includes(opt)) return;
      setSelectedOption(opt);
      setAnsweredCount((c) => c + 1);

      const isRight = opt === current.answer;
      if (isRight) {
        const nextStreak = streak + 1;
        const comboBonus = Math.min(18, streak * 3);
        const penalty = (showHint ? 5 : 0) + (used5050 ? 6 : 0);
        const earned = Math.max(12, 30 - penalty) + comboBonus;

        scoreRef.current += earned;
        setScore(scoreRef.current);
        setStreak(nextStreak);
        setMaxStreak((m) => Math.max(m, nextStreak));
        setCorrectCount((c) => c + 1);
        setLastPoints(earned);

        if (mode === 'blitz' && !isCustomPractice) {
          setTimeLeft((tLeft) => Math.min(BLITZ_MAX_TIME, tLeft + BLITZ_BONUS_TIME));
        }

        onProgress?.({ correct: true, points: earned, combo: nextStreak });
        if (soundEnabled) {
          playSuccessSound(nextStreak);
          speakGerman(current.answer);
        }
      } else {
        setStreak(0);
        setLastPoints(null);
        setMistakeItems((prev) => (prev.some((m) => m.id === current.id) ? prev : [...prev, current]));
        onProgress?.({ correct: false });
        onMistake?.({
          id: `stil:${level}:${current.id}`,
          prompt: `${current.source} → [${current.toTag}]`,
          promptDe: `${current.source} → [${current.toTagDe || current.toTag}]`,
          answer: current.answer,
          speakText: current.answer,
          rule: current.explain,
          ruleDe: current.explainDe || current.explain,
        });
        if (soundEnabled) {
          playErrorSound();
          speakGerman(current.answer);
        }
      }
    },
    [
      current,
      resolved,
      paused,
      finished,
      eliminatedOptions,
      streak,
      showHint,
      used5050,
      mode,
      isCustomPractice,
      onProgress,
      onMistake,
      level,
      soundEnabled,
    ]
  );

  const handle5050 = useCallback(() => {
    if (!current || resolved || used5050 || paused || finished) return;
    const wrong = shuffle(current.options.filter((o) => o !== current.answer)).slice(0, 2);
    setEliminatedOptions(wrong);
    setUsed5050(true);
  }, [current, resolved, used5050, paused, finished]);

  const handleNext = useCallback(() => {
    stopSpeech();
    if (idx + 1 >= items.length) {
      if (mode === 'blitz' && !isCustomPractice) {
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

    setSelectedOption(null);
    setEliminatedOptions([]);
    setShowHint(false);
    setUsed5050(false);
    setLastPoints(null);
  }, [idx, items.length, mode, isCustomPractice, pool, onRoundComplete, soundEnabled]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (finished || !current) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      const lower = e.key.toLowerCase();
      if (lower === 'p' && mode === 'blitz' && !isCustomPractice && !resolved) {
        e.preventDefault();
        setPaused((p) => !p);
        return;
      }
      if (paused) return;

      if (!resolved) {
        if (lower === 'h') {
          e.preventDefault();
          setShowHint(true);
        } else if (lower === 'q') {
          e.preventDefault();
          handle5050();
        } else if (['1', '2', '3', '4'].includes(e.key)) {
          const opt = shuffledOptions[Number(e.key) - 1];
          if (opt && !eliminatedOptions.includes(opt)) {
            e.preventDefault();
            handleSelectOption(opt);
          }
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    finished,
    current,
    mode,
    isCustomPractice,
    resolved,
    paused,
    shuffledOptions,
    eliminatedOptions,
    handle5050,
    handleSelectOption,
    handleNext,
  ]);

  if (finished) {
    const totalShown = mode === 'blitz' ? Math.max(1, answeredCount) : items.length;
    const accuracy = totalShown > 0 ? Math.round((correctCount / totalShown) * 100) : 100;

    return (
      <div className="glass-panel animate-pop" style={{ padding: '34px 26px', textAlign: 'center', maxWidth: 680, margin: '0 auto' }}>
        <div style={{ fontSize: '3rem', marginBottom: 10 }}>{timedOut ? '⏱️' : '🎭'}</div>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.75rem' }}>
          {timedOut ? t('stil.timedOutTitle') : t('stil.finishedTitle')}
        </h2>
        <p style={{ color: 'var(--text-muted)', margin: '0 0 22px' }}>
          {t('stil.finishedSub', { level, correct: correctCount, total: totalShown })}{' '}
          <strong style={{ color: '#f472b6' }}>+{score} ⚡</strong>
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
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('stil.accuracyLabel')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 700, color: '#f472b6', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <Target size={16} /> {accuracy}%
            </div>
          </div>
          <div style={{ padding: '12px 10px', borderRadius: 12, background: 'rgba(52, 211, 153, 0.08)', border: '1px solid rgba(52, 211, 153, 0.25)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('stil.cleanLabel')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 700, color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <Award size={16} /> {correctCount}/{totalShown}
            </div>
          </div>
          <div style={{ padding: '12px 10px', borderRadius: 12, background: 'rgba(251, 191, 36, 0.08)', border: '1px solid rgba(251, 191, 36, 0.25)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('stil.maxStreakLabel')}</div>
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
            <CheckCircle2 size={17} /> {t('stil.noMistakes')}
          </div>
        ) : (
          <div style={{ textAlign: 'left', marginBottom: 22 }}>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#fbbf24', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertCircle size={15} /> {t('stil.mistakesTitle', { count: mistakeItems.length })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto', paddingRight: 4 }}>
              {mistakeItems.map((item) => (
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
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#f472b6' }}>
                      {pick(item, 'fromTag')} → {pick(item, 'toTag')}
                    </span>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => speakGerman(item.answer)}
                      style={{ padding: '4px 8px' }}
                      aria-label={t('common.speak')}
                    >
                      <Volume2 size={14} color="#f472b6" />
                    </button>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 3 }}>{item.source}</div>
                  <div style={{ fontWeight: 700, color: '#6ee7b7', fontSize: '0.94rem', marginBottom: 4 }}>{item.answer}</div>
                  <div style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>{pick(item, 'explain')}</div>
                </div>
              ))}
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
              <RotateCcw size={16} /> {t('stil.retryMistakes', { count: mistakeItems.length })}
            </button>
          )}
          <button type="button" className="btn-primary" onClick={() => startRound(mode)}>
            <RotateCcw size={16} /> {t('stil.newRound')}
          </button>
        </div>
      </div>
    );
  }

  if (!current) return null;

  const progressPct = mode === 'classic' ? ((idx + (resolved ? 1 : 0)) / items.length) * 100 : 100;
  const isToFormal = current.direction !== 'toCasual';
  const isCorrect = selectedOption === current.answer;

  return (
    <div style={{ maxWidth: 800, margin: '0 auto' }}>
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
                background: mode === 'classic' && !isCustomPractice ? '#f472b6' : 'transparent',
                color: mode === 'classic' && !isCustomPractice ? '#06101f' : 'var(--text-muted)',
              }}
            >
              {t('stil.modeClassic')}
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
              {t('stil.modeBlitz')}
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
              {t('stil.mistakesBadge')}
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
                disabled={resolved}
              >
                {paused ? <Play size={14} /> : <Pause size={14} />}
              </button>
            </>
          ) : (
            <span className="mono" style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              {t('stil.counter', { current: idx + 1, total: items.length })}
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

          <span className="mono" style={{ fontWeight: 800, color: '#f472b6', fontSize: '0.95rem' }}>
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
              background: 'linear-gradient(90deg, #fb923c, #f472b6, #38bdf8)',
              transition: 'width 0.3s ease',
            }}
          />
        </div>
      )}

      {/* Main Switcher Card */}
      <div
        key={current.id}
        className="glass-panel animate-pop"
        style={{
          position: 'relative',
          padding: '24px 22px',
          borderColor: resolved
            ? isCorrect
              ? 'rgba(52, 211, 153, 0.45)'
              : 'rgba(251, 113, 133, 0.45)'
            : 'rgba(244, 114, 182, 0.28)',
        }}
      >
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
            <Pause size={34} color="#f472b6" />
            <h3 style={{ margin: 0, fontSize: '1.3rem' }}>{t('common.pausedTitle')}</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>{t('common.pausedHint')}</p>
            <button type="button" className="btn-primary" onClick={() => setPaused(false)}>
              <Play size={16} /> {t('common.resume')}
            </button>
          </div>
        )}

        {/* Register Switch Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: '0.76rem',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: 99,
                background: isToFormal ? 'rgba(251, 146, 60, 0.16)' : 'rgba(56, 189, 248, 0.16)',
                border: `1px solid ${isToFormal ? 'rgba(251, 146, 60, 0.4)' : 'rgba(56, 189, 248, 0.4)'}`,
                color: isToFormal ? '#fdba74' : '#7dd3fc',
              }}
            >
              {isToFormal ? <MessageSquare size={12} /> : <Briefcase size={12} />}
              {pick(current, 'fromTag')}
            </span>

            <ArrowLeftRight size={14} color="#94a3b8" />

            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: '0.76rem',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: 99,
                background: isToFormal ? 'rgba(56, 189, 248, 0.16)' : 'rgba(52, 211, 153, 0.16)',
                border: `1px solid ${isToFormal ? 'rgba(56, 189, 248, 0.4)' : 'rgba(52, 211, 153, 0.4)'}`,
                color: isToFormal ? '#7dd3fc' : '#6ee7b7',
              }}
            >
              {isToFormal ? <Briefcase size={12} /> : <MessageSquare size={12} />}
              {pick(current, 'toTag')}
            </span>
          </div>

          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#f9a8d4' }}>
            📍 {pick(current, 'situation')}
          </span>
        </div>

        {/* Source Message Bubble */}
        <div
          style={{
            padding: '16px 18px',
            borderRadius: 16,
            background: 'rgba(10, 15, 32, 0.75)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
            <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 700 }}>
              {t('stil.sourceLabel')}
            </span>
            <button
              type="button"
              className="btn-ghost desktop-only"
              onClick={() => speakGerman(current.source)}
              style={{ padding: '4px 9px', fontSize: '0.76rem' }}
            >
              <Volume2 size={14} color="#94a3b8" /> {t('common.listen')}
            </button>
          </div>
          <div style={{ fontSize: '1.16rem', fontWeight: 700, color: '#f8fafc', lineHeight: 1.45 }}>
            „{current.source}“
          </div>
        </div>

        {/* Controls: Hint & 50:50 (desktop here; mobile in bottom thumb bar) */}
        {!resolved && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#cbd5e1' }}>
              {t('stil.choosePrompt', { target: pick(current, 'toTag') })}
            </span>
            <div className="desktop-only" style={{ display: 'inline-flex', gap: 8 }}>
              <button
                type="button"
                className="btn-ghost"
                onClick={handle5050}
                disabled={used5050}
                style={{ padding: '6px 11px', fontSize: '0.78rem' }}
              >
                <Sparkles size={14} color="#38bdf8" /> {t('stil.skill5050')}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowHint(true)}
                disabled={showHint}
                style={{
                  padding: '6px 11px',
                  fontSize: '0.78rem',
                  borderColor: showHint ? 'rgba(251, 191, 36, 0.4)' : undefined,
                  color: showHint ? '#fde68a' : undefined,
                }}
              >
                <Lightbulb size={14} color="#fbbf24" /> {showHint ? t('stil.hintShown') : t('stil.hintBtn')}
              </button>
            </div>
          </div>
        )}

        {showHint && !resolved && (
          <div
            className="animate-pop"
            style={{
              padding: '10px 14px',
              borderRadius: 12,
              background: 'rgba(251, 191, 36, 0.1)',
              border: '1px solid rgba(251, 191, 36, 0.3)',
              color: '#fde68a',
              fontSize: '0.85rem',
              marginBottom: 14,
            }}
          >
            💡 {pick(current, 'hint')}
          </div>
        )}

        {/* Options List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: resolved ? 16 : 12 }}>
          {shuffledOptions.map((opt, i) => {
            const isEliminated = eliminatedOptions.includes(opt);
            const isChosen = selectedOption === opt;
            const isTarget = opt === current.answer;

            let borderColor = 'rgba(255, 255, 255, 0.12)';
            let bg = 'rgba(25, 35, 65, 0.72)';
            let textColor = '#f8fafc';

            if (resolved) {
              if (isTarget) {
                borderColor = '#34d399';
                bg = 'rgba(52, 211, 153, 0.15)';
                textColor = '#6ee7b7';
              } else if (isChosen && !isTarget) {
                borderColor = '#fb7185';
                bg = 'rgba(251, 113, 133, 0.16)';
                textColor = '#fecdd3';
              } else {
                bg = 'rgba(255, 255, 255, 0.02)';
                textColor = 'rgba(148, 163, 184, 0.45)';
              }
            } else if (isEliminated) {
              bg = 'rgba(255, 255, 255, 0.02)';
              borderColor = 'rgba(255, 255, 255, 0.05)';
              textColor = 'rgba(148, 163, 184, 0.25)';
            }

            return (
              <button
                key={opt}
                type="button"
                disabled={resolved || isEliminated}
                onClick={() => handleSelectOption(opt)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '13px 16px',
                  borderRadius: 14,
                  border: `1.5px solid ${borderColor}`,
                  background: bg,
                  color: textColor,
                  fontSize: '0.98rem',
                  fontWeight: 600,
                  lineHeight: 1.4,
                  cursor: resolved || isEliminated ? 'default' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  opacity: isEliminated && !resolved ? 0.35 : 1,
                  textDecoration: isEliminated && !resolved ? 'line-through' : 'none',
                  transition: 'all 0.15s ease',
                }}
              >
                <span
                  className="mono"
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 7,
                    flexShrink: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    background: resolved && isTarget ? 'rgba(52, 211, 153, 0.25)' : 'rgba(255, 255, 255, 0.07)',
                    color: resolved && isTarget ? '#6ee7b7' : '#cbd5e1',
                  }}
                >
                  {i + 1}
                </span>
                <span style={{ flex: 1 }}>{opt}</span>
              </button>
            );
          })}
        </div>

        {!resolved ? (
          <>
            <div className="thumb-bar-hint" style={{ fontSize: '0.77rem', color: 'var(--text-muted)', textAlign: 'center' }}>
              {mode === 'blitz' && !isCustomPractice ? t('stil.keyboardTipBlitz') : t('stil.keyboardTip')}
            </div>
            <div className="thumb-bar mobile-only" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn-ghost"
                onClick={handle5050}
                disabled={used5050}
                style={{ fontSize: '0.8rem', flex: 1 }}
              >
                <Sparkles size={14} color="#38bdf8" /> {t('stil.skill5050')}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowHint(true)}
                disabled={showHint}
                style={{
                  fontSize: '0.8rem',
                  flex: 1,
                  borderColor: showHint ? 'rgba(251, 191, 36, 0.4)' : undefined,
                  color: showHint ? '#fde68a' : undefined,
                }}
              >
                <Lightbulb size={14} color="#fbbf24" /> {showHint ? t('stil.hintShown') : t('stil.hintBtn')}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => speakGerman(current.source)}
                aria-label={t('common.listen')}
              >
                <Volume2 size={16} color="#94a3b8" />
              </button>
              {mode === 'blitz' && !isCustomPractice && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? t('common.resume') : t('common.pause')}
                >
                  {paused ? <Play size={16} /> : <Pause size={16} />}
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="animate-pop">
            <div
              style={{
                padding: '15px 16px',
                borderRadius: 14,
                background: isCorrect ? 'rgba(52, 211, 153, 0.1)' : 'rgba(251, 113, 133, 0.1)',
                border: `1px solid ${isCorrect ? 'rgba(52, 211, 153, 0.35)' : 'rgba(251, 113, 133, 0.35)'}`,
                marginBottom: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {isCorrect ? <CheckCircle2 size={17} color="#34d399" /> : <AlertCircle size={17} color="#fb7185" />}
                  <strong style={{ color: isCorrect ? '#6ee7b7' : '#fda4af', fontSize: '0.94rem' }}>
                    {isCorrect ? t('stil.correctBadge') : t('stil.wrongBadge')}
                  </strong>
                  {lastPoints !== null && (
                    <span className="mono" style={{ fontSize: '0.82rem', fontWeight: 800, color: '#f472b6' }}>
                      +{lastPoints} ⚡
                    </span>
                  )}
                  {isCorrect && mode === 'blitz' && !isCustomPractice && (
                    <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#fde68a' }}>
                      +{BLITZ_BONUS_TIME}s
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  className="btn-ghost desktop-only"
                  onClick={() => speakGerman(current.answer)}
                  style={{ padding: '5px 10px', fontSize: '0.8rem' }}
                >
                  <Volume2 size={15} color="#f472b6" /> {t('stil.listenTarget')}
                </button>
              </div>

              <div style={{ fontSize: '0.9rem', color: '#e2e8f0', lineHeight: 1.55 }}>
                {pick(current, 'explain')}
              </div>
            </div>

            <div className="thumb-bar" style={{ justifyContent: 'space-between' }}>
              <span className="thumb-bar-hint" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {t('stil.nextHint')}
              </span>
              <button
                type="button"
                className="btn-ghost mobile-only"
                onClick={() => speakGerman(current.answer)}
                style={{ fontSize: '0.82rem' }}
              >
                <Volume2 size={15} color="#f472b6" /> {t('stil.listenTarget')}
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
