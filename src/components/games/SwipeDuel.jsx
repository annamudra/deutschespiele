import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Flame,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  Volume2,
  Sparkles,
  ArrowRight,
  Heart,
  Timer,
  Zap,
  CheckCircle2,
  AlertCircle,
  Pause,
  Play,
} from 'lucide-react';
import { SWIPE_CARDS } from '../../data/swipe';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman, stopSpeech } from '../../utils/sound';
import { shuffle } from '../../utils/shuffle';
import { useLanguage } from '../../i18n/useLanguage';

const BLITZ_SECONDS = 10;
const BLITZ_LIVES = 3;

export default function SwipeDuel({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { t, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);
  const [mode, setMode] = useState('classic'); // 'classic' | 'blitz'
  const [cards, setCards] = useState(() => shuffle(SWIPE_CARDS[level] || SWIPE_CARDS.B1));
  const [idx, setIdx] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [lives, setLives] = useState(BLITZ_LIVES);
  const [timeLeft, setTimeLeft] = useState(BLITZ_SECONDS);
  const [mistakes, setMistakes] = useState([]);
  const [finished, setFinished] = useState(false);

  const startXRef = useRef(0);
  const timeLeftRef = useRef(BLITZ_SECONDS);
  const scoreRef = useRef(0);

  const startRound = useCallback(
    (customCards = null, targetMode = mode) => {
      const source = customCards || SWIPE_CARDS[level] || SWIPE_CARDS.B1;
      setCards(shuffle(source));
      setIdx(0);
      setDragX(0);
      setIsDragging(false);
      setIsPaused(false);
      setFeedback(null);
      scoreRef.current = 0;
      setScore(0);
      setCombo(0);
      setBestCombo(0);
      setCorrectCount(0);
      setLives(BLITZ_LIVES);
      timeLeftRef.current = BLITZ_SECONDS;
      setTimeLeft(BLITZ_SECONDS);
      setMistakes([]);
      setFinished(false);
      if (targetMode !== mode) setMode(targetMode);
    },
    [level, mode]
  );

  const current = cards[idx];
  const nextCard = cards[idx + 1];

  const handleDecision = useCallback(
    (swipedRight, isTimeout = false) => {
      if (feedback || !current) return;
      const isCorrect = !isTimeout && swipedRight === current.isValid;

      if (soundEnabled && current.isValid && !isTimeout) {
        speakGerman(current.text);
      }

      let speedBonus = 0;
      if (isCorrect) {
        const nextCombo = combo + 1;
        if (mode === 'blitz' && timeLeftRef.current >= 6) {
          speedBonus = Math.ceil(timeLeftRef.current);
        }
        const earned = 18 + nextCombo * 4 + speedBonus;
        scoreRef.current += earned;
        setScore(scoreRef.current);
        setCombo(nextCombo);
        setBestCombo((b) => Math.max(b, nextCombo));
        setCorrectCount((c) => c + 1);
        onProgress?.({ correct: true, points: earned, combo: nextCombo });
        if (soundEnabled) playSuccessSound(nextCombo);
      } else {
        setCombo(0);
        if (mode === 'blitz') {
          setLives((l) => Math.max(0, l - 1));
        }
        setMistakes((prev) => [...prev, current]);
        onProgress?.({ correct: false });
        onMistake?.({
          id: `swipe:${level}:${current.text.slice(0, 28)}`,
          prompt: `${current.text} (${current.topic})`,
          promptDe: `${current.text} (${current.topic})`,
          answer: current.isValid ? `✓ ${current.text}` : current.correction || current.text,
          speakText: current.isValid ? current.text : current.correction || current.text,
          rule: current.note,
          ruleDe: current.noteDe,
        });
        if (soundEnabled) playErrorSound();
      }

      setDragX(0);
      setFeedback({ isCorrect, isTimeout, swipedRight, speedBonus, card: current });
    },
    [feedback, current, combo, mode, soundEnabled, onProgress, onMistake, level]
  );

  // Blitz per-card countdown timer (clean interval, no state-in-effect warnings)
  useEffect(() => {
    if (mode !== 'blitz' || finished || isPaused || feedback || !current) return;
    const interval = setInterval(() => {
      const next = Math.max(0, timeLeftRef.current - 1);
      timeLeftRef.current = next;
      setTimeLeft(next);
      if (next <= 0) {
        clearInterval(interval);
        handleDecision(false, true);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [mode, finished, isPaused, feedback, current, handleDecision]);

  const handleNext = useCallback(() => {
    const outOfLives = mode === 'blitz' && lives <= 0;
    if (outOfLives || idx + 1 >= cards.length) {
      setFinished(true);
      onRoundComplete?.({ score: scoreRef.current });
      if (soundEnabled && !outOfLives) playVictorySound();
    } else {
      setIdx((i) => i + 1);
      setDragX(0);
      setFeedback(null);
      setIsPaused(false);
      timeLeftRef.current = BLITZ_SECONDS;
      setTimeLeft(BLITZ_SECONDS);
    }
  }, [mode, lives, idx, cards.length, soundEnabled, onRoundComplete]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (finished) return;
      if (mode === 'blitz' && !feedback && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setIsPaused((p) => !p);
        return;
      }
      if (isPaused) return;
      if (!feedback) {
        if (e.key === 'ArrowLeft') handleDecision(false);
        if (e.key === 'ArrowRight') handleDecision(true);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, mode, isPaused, feedback, handleDecision, handleNext]);

  const onPointerDown = (e) => {
    if (feedback || isPaused) return;
    setIsDragging(true);
    startXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!isDragging || feedback || isPaused) return;
    const rawDelta = e.clientX - startXRef.current;
    setDragX(Math.max(-140, Math.min(140, rawDelta)));
  };

  const onPointerUp = () => {
    if (!isDragging || feedback || isPaused) return;
    setIsDragging(false);
    if (dragX > 85) {
      handleDecision(true);
    } else if (dragX < -85) {
      handleDecision(false);
    } else {
      setDragX(0);
    }
  };

  const switchMode = (newMode) => {
    if (newMode === mode) return;
    startRound(null, newMode);
  };

  if (finished) {
    const outOfLives = mode === 'blitz' && lives <= 0;
    const answeredCount = Math.min(cards.length, idx + 1);
    return (
      <div className="glass-panel animate-pop" style={{ padding: '32px 28px', maxWidth: 600, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <div style={{ fontSize: '2.8rem', marginBottom: 8 }}>{outOfLives ? '💥' : '🔥'}</div>
          <h2 style={{ margin: '0 0 8px', fontSize: '1.65rem' }}>
            {outOfLives ? t('swipe.blitzGameOver') : t('swipe.finishedTitle')}
          </h2>
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              flexWrap: 'wrap',
              gap: 16,
              color: 'var(--text-muted)',
              fontSize: '0.95rem',
            }}
          >
            <span>
              {t('swipe.accuracy')} <strong style={{ color: '#34d399' }}>{correctCount} / {answeredCount}</strong>
            </span>
            <span>
              {t('swipe.earned')} <strong style={{ color: '#38bdf8' }}>+{score} ⚡</strong>
            </span>
            <span>
              {t('swipe.bestCombo')} <strong style={{ color: '#fbbf24' }}>x{bestCombo}</strong>
            </span>
          </div>
        </div>

        {/* Mistake Review */}
        {mistakes.length === 0 ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '12px 16px',
              borderRadius: 14,
              background: 'rgba(52, 211, 153, 0.12)',
              border: '1px solid rgba(52, 211, 153, 0.35)',
              color: '#34d399',
              fontWeight: 600,
              marginBottom: 22,
            }}
          >
            <CheckCircle2 size={18} /> {t('swipe.noMistakes')}
          </div>
        ) : (
          <div style={{ marginBottom: 22 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.9rem',
                fontWeight: 700,
                color: '#fb7185',
                marginBottom: 10,
              }}
            >
              <AlertCircle size={16} /> {t('swipe.mistakesTitle', { count: mistakes.length })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 250, overflowY: 'auto', paddingRight: 4 }}>
              {mistakes.map((m, i) => (
                <div
                  key={`${m.text}-${i}`}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.88rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ fontWeight: 700, color: m.isValid ? '#34d399' : '#fb7185', marginBottom: 3 }}>
                      «{m.text}»
                    </div>
                    <button
                      className="btn-ghost"
                      onClick={() => speakGerman(m.correction || m.text)}
                      style={{ padding: '4px 7px', flexShrink: 0 }}
                      aria-label={t('common.speak')}
                    >
                      <Volume2 size={13} color="#38bdf8" />
                    </button>
                  </div>
                  {m.correction && (
                    <div style={{ color: '#34d399', fontWeight: 600, marginBottom: 3 }}>
                      ✓ {m.correction}
                    </div>
                  )}
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.83rem' }}>{pick(m, 'note')}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          {mistakes.length > 0 && (
            <button className="btn-ghost" onClick={() => startRound(mistakes)}>
              <RotateCcw size={16} /> {t('swipe.retryMistakes', { count: mistakes.length })}
            </button>
          )}
          <button className="btn-primary" onClick={() => startRound()}>
            <RotateCcw size={18} /> {t('common.playAgain')}
          </button>
        </div>
      </div>
    );
  }

  if (!current) return null;

  const rightRatio = Math.max(0, Math.min(1, dragX / 110));
  const leftRatio = Math.max(0, Math.min(1, -dragX / 110));
  const progressPct = Math.round(((idx + (feedback ? 1 : 0)) / cards.length) * 100);

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', userSelect: 'none' }}>
      {/* Mode Switcher */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 12 }}>
        <button
          onClick={() => switchMode('classic')}
          className={mode === 'classic' ? 'btn-primary' : 'btn-ghost'}
          style={{ padding: '7px 14px', fontSize: '0.84rem' }}
        >
          <Sparkles size={14} /> {t('swipe.modeClassic')}
        </button>
        <button
          onClick={() => switchMode('blitz')}
          className={mode === 'blitz' ? 'btn-primary' : 'btn-ghost'}
          style={{ padding: '7px 14px', fontSize: '0.84rem' }}
        >
          <Zap size={14} /> {t('swipe.modeBlitz')}
        </button>
      </div>

      {/* HUD */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 18px 10px',
          marginBottom: 18,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="mono" style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              {t('swipe.cardCounter', { current: idx + 1, total: cards.length })}
            </span>
            {combo >= 2 && (
              <span
                className="mono animate-pop"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 10px',
                  borderRadius: 99,
                  background: 'rgba(251, 191, 36, 0.18)',
                  color: '#fbbf24',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                }}
              >
                <Flame size={14} /> x{combo}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {mode === 'blitz' && (
              <>
                <span
                  className="mono"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    color: timeLeft <= 3 ? '#fb7185' : '#fbbf24',
                  }}
                >
                  <Timer size={15} /> {timeLeft}
                  {t('common.secUnit')}
                </span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  {Array.from({ length: BLITZ_LIVES }).map((_, i) => (
                    <Heart
                      key={i}
                      size={15}
                      fill={i < lives ? '#fb7185' : 'transparent'}
                      color={i < lives ? '#fb7185' : 'rgba(255,255,255,0.2)'}
                    />
                  ))}
                </div>
                {!feedback && (
                  <button
                    className="btn-ghost desktop-only"
                    onClick={() => setIsPaused((p) => !p)}
                    title={isPaused ? t('common.resume') : t('common.pause')}
                    aria-label={isPaused ? t('common.resume') : t('common.pause')}
                    style={{ padding: '5px 8px' }}
                  >
                    {isPaused ? <Play size={14} /> : <Pause size={14} />}
                  </button>
                )}
              </>
            )}
            <span className="mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
              ⚡ {score}
            </span>
          </div>
        </div>

        {/* Progress bar */}
        <div
          style={{
            height: 4,
            borderRadius: 99,
            background: 'rgba(255, 255, 255, 0.08)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${progressPct}%`,
              background: 'linear-gradient(90deg, #38bdf8, #34d399)',
              transition: 'width 0.3s ease',
            }}
          />
        </div>
      </div>

      {isPaused ? (
        <div
          className="glass-panel animate-pop"
          style={{
            minHeight: 250,
            padding: '36px 24px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
          }}
        >
          <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{t('common.pausedTitle')}</div>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', maxWidth: 340 }}>
            {t('common.pausedHint')}
          </div>
          <button className="btn-primary" onClick={() => setIsPaused(false)}>
            <Play size={17} /> {t('common.resume')}
          </button>
        </div>
      ) : (
        <>
          {/* Swipe Card Stage (with deck stack) */}
          <div
            style={{
              position: 'relative',
              minHeight: 250,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 18,
              padding: '12px 4px',
              overflow: 'hidden',
              borderRadius: 22,
            }}
          >
            {/* Next card preview behind current */}
            {nextCard && (
              <div
                className="glass-panel"
                style={{
                  position: 'absolute',
                  inset: '12px 4px',
                  minHeight: 220,
                  transform: 'scale(0.95) translateY(10px)',
                  opacity: 0.4,
                  pointerEvents: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '32px 26px',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                  «{nextCard.text}»
                </div>
              </div>
            )}

            {/* Active card */}
            <div
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="glass-panel"
              style={{
                width: '100%',
                minHeight: 220,
                padding: '32px 26px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                cursor: feedback ? 'default' : isDragging ? 'grabbing' : 'grab',
                touchAction: 'none',
                background: '#121a34',
                transform: `translateX(${dragX}px) rotate(${dragX * 0.055}deg)`,
                transition: isDragging ? 'none' : 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s',
                borderWidth: 2,
                borderColor: feedback
                  ? feedback.isCorrect
                    ? '#34d399'
                    : '#fb7185'
                  : rightRatio > 0.2
                  ? `rgba(52, 211, 153, ${0.3 + rightRatio * 0.7})`
                  : leftRatio > 0.2
                  ? `rgba(251, 113, 133, ${0.3 + leftRatio * 0.7})`
                  : 'var(--border-subtle)',
                position: 'relative',
                zIndex: 2,
              }}
            >
              {/* Top badge row (stamp + topic) */}
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginBottom: 12,
                  minHeight: 28,
                }}
              >
                {((!feedback && rightRatio > 0.15) || (feedback && !feedback.isTimeout && feedback.swipedRight)) && (
                  <span
                    className="mono"
                    style={{
                      padding: '3px 10px',
                      border: '2px solid #34d399',
                      borderRadius: 9,
                      color: '#34d399',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      opacity: feedback ? 1 : rightRatio,
                    }}
                  >
                    {t('swipe.stampTrue')}
                  </span>
                )}
                {((!feedback && leftRatio > 0.15) || (feedback && !feedback.isTimeout && !feedback.swipedRight)) && (
                  <span
                    className="mono"
                    style={{
                      padding: '3px 10px',
                      border: '2px solid #fb7185',
                      borderRadius: 9,
                      color: '#fb7185',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      opacity: feedback ? 1 : leftRatio,
                    }}
                  >
                    {t('swipe.stampFake')}
                  </span>
                )}
                {current.topic && (
                  <span
                    className="mono"
                    style={{
                      padding: '3px 10px',
                      borderRadius: 99,
                      background: 'rgba(56, 189, 248, 0.12)',
                      border: '1px solid rgba(56, 189, 248, 0.28)',
                      color: '#38bdf8',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      letterSpacing: '0.02em',
                    }}
                  >
                    {current.topic}
                  </span>
                )}
              </div>

              <div style={{ fontSize: '1.35rem', fontWeight: 800, lineHeight: 1.45, maxWidth: 480 }}>
                «{current.text}»
              </div>
            </div>
          </div>

          {/* Action Buttons or Feedback */}
          {!feedback ? (
            <>
              <div className="thumb-bar" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
                <div className="thumb-actions-row" style={{ justifyContent: 'center' }}>
                  <button
                    type="button"
                    onClick={() => speakGerman(current.text)}
                    className="btn-ghost"
                    style={{ flex: 1, fontSize: '0.84rem' }}
                  >
                    <Volume2 size={16} color="#38bdf8" /> {t('common.listen')}
                  </button>
                  {mode === 'blitz' && (
                    <button
                      type="button"
                      className="btn-ghost mobile-only"
                      onClick={() => setIsPaused((p) => !p)}
                      title={isPaused ? t('common.resume') : t('common.pause')}
                      aria-label={isPaused ? t('common.resume') : t('common.pause')}
                      style={{ fontSize: '0.84rem' }}
                    >
                      {isPaused ? <Play size={16} /> : <Pause size={16} />}
                    </button>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <button
                    onClick={() => handleDecision(false)}
                    style={{
                      minHeight: 54,
                      padding: '15px 18px',
                      borderRadius: 16,
                      border: '1.5px solid rgba(251, 113, 133, 0.5)',
                      background: 'rgba(251, 113, 133, 0.14)',
                      color: '#fb7185',
                      fontWeight: 800,
                      fontSize: '1rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                    }}
                  >
                    <ThumbsDown size={18} /> {t('swipe.btnFake')}
                  </button>
                  <button
                    onClick={() => handleDecision(true)}
                    style={{
                      minHeight: 54,
                      padding: '15px 18px',
                      borderRadius: 16,
                      border: '1.5px solid rgba(52, 211, 153, 0.5)',
                      background: 'rgba(52, 211, 153, 0.14)',
                      color: '#34d399',
                      fontWeight: 800,
                      fontSize: '1rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                    }}
                  >
                    <ThumbsUp size={18} /> {t('swipe.btnTrue', { level })}
                  </button>
                </div>
              </div>
              <div className="thumb-bar-hint" style={{ textAlign: 'center', marginTop: 10, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {mode === 'blitz' ? t('swipe.shortcutsHintBlitz') : t('swipe.shortcutsHint')}
              </div>
            </>
          ) : (
            <div
              className="glass-panel animate-pop"
              style={{
                padding: '16px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                borderColor: feedback.isCorrect ? 'rgba(52, 211, 153, 0.45)' : 'rgba(251, 113, 133, 0.45)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: '0.94rem' }}>
                <Sparkles size={18} color={feedback.isCorrect ? '#34d399' : '#fb7185'} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  {feedback.isTimeout && (
                    <div style={{ fontWeight: 700, color: '#fb7185', marginBottom: 4 }}>
                      {t('swipe.timeout')}
                    </div>
                  )}
                  {feedback.speedBonus > 0 && (
                    <div className="mono" style={{ fontSize: '0.8rem', color: '#fbbf24', fontWeight: 700, marginBottom: 3 }}>
                      ⚡ {t('swipe.speedBonus', { bonus: feedback.speedBonus })}
                    </div>
                  )}
                  <span>{pick(feedback.card, 'note')}</span>
                </div>
              </div>

              {feedback.card.correction && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '9px 13px',
                    borderRadius: 12,
                    background: 'rgba(52, 211, 153, 0.1)',
                    border: '1px solid rgba(52, 211, 153, 0.3)',
                    fontSize: '0.9rem',
                  }}
                >
                  <div>
                    <span style={{ color: '#34d399', fontWeight: 700, marginRight: 6 }}>{t('swipe.correctVersion')}</span>
                    <span style={{ fontWeight: 600 }}>«{feedback.card.correction}»</span>
                  </div>
                  <button
                    onClick={() => speakGerman(feedback.card.correction)}
                    className="btn-ghost"
                    style={{ padding: '6px 10px', fontSize: '0.78rem', flexShrink: 0 }}
                    aria-label={t('common.speak')}
                  >
                    <Volume2 size={15} color="#34d399" />
                  </button>
                </div>
              )}

              <div className="thumb-bar" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => speakGerman(feedback.card.correction || current.text)}
                  className="btn-ghost"
                  style={{ fontSize: '0.84rem' }}
                >
                  <Volume2 size={16} color="#38bdf8" /> {t('common.listen')}
                </button>
                <button className="btn-primary" onClick={handleNext}>
                  {mode === 'blitz' && lives <= 0
                    ? t('common.results')
                    : idx + 1 >= cards.length
                    ? t('common.results')
                    : t('common.next')}{' '}
                  <ArrowRight size={17} />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
