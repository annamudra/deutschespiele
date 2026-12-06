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
} from 'lucide-react';
import { SWIPE_CARDS } from '../../data/gameData';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman } from '../../utils/sound';
import { useLanguage } from '../../i18n/LanguageContext';

const BLITZ_SECONDS = 10;
const BLITZ_LIVES = 3;

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function SwipeDuel({ level, soundEnabled, onProgress }) {
  const { t, pick } = useLanguage();
  const [mode, setMode] = useState('classic'); // 'classic' | 'blitz'
  const [cards, setCards] = useState([]);
  const [idx, setIdx] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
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

  const startRound = useCallback(
    (customCards = null, targetMode = mode) => {
      const source = customCards || SWIPE_CARDS[level] || SWIPE_CARDS.B1;
      setCards(shuffle(source));
      setIdx(0);
      setDragX(0);
      setIsDragging(false);
      setFeedback(null);
      setScore(0);
      setCombo(0);
      setBestCombo(0);
      setCorrectCount(0);
      setLives(BLITZ_LIVES);
      setTimeLeft(BLITZ_SECONDS);
      setMistakes([]);
      setFinished(false);
      if (targetMode !== mode) setMode(targetMode);
    },
    [level, mode]
  );

  useEffect(() => {
    startRound();
  }, [level]); // eslint-disable-line react-hooks/exhaustive-deps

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
        if (mode === 'blitz' && timeLeft >= 6) {
          speedBonus = Math.ceil(timeLeft);
        }
        const earned = 18 + nextCombo * 4 + speedBonus;
        setScore((s) => s + earned);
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
        if (soundEnabled) playErrorSound();
      }

      setDragX(isTimeout ? 0 : swipedRight ? 150 : -150);
      setFeedback({ isCorrect, isTimeout, speedBonus, card: current });
    },
    [feedback, current, combo, mode, timeLeft, soundEnabled, onProgress]
  );

  // Blitz per-card countdown timer
  useEffect(() => {
    if (mode !== 'blitz' || finished || feedback || !current) return;
    if (timeLeft <= 0) {
      handleDecision(false, true);
      return;
    }
    const timer = setTimeout(() => setTimeLeft((tLeft) => tLeft - 1), 1000);
    return () => clearTimeout(timer);
  }, [mode, finished, feedback, current, timeLeft, handleDecision]);

  const handleNext = useCallback(() => {
    const outOfLives = mode === 'blitz' && lives <= 0;
    if (outOfLives || idx + 1 >= cards.length) {
      setFinished(true);
      if (soundEnabled && !outOfLives) playVictorySound();
    } else {
      setIdx((i) => i + 1);
      setDragX(0);
      setFeedback(null);
      setTimeLeft(BLITZ_SECONDS);
    }
  }, [mode, lives, idx, cards.length, soundEnabled]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (finished) return;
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
  }, [finished, feedback, handleDecision, handleNext]);

  const onPointerDown = (e) => {
    if (feedback) return;
    setIsDragging(true);
    startXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!isDragging || feedback) return;
    setDragX(e.clientX - startXRef.current);
  };

  const onPointerUp = () => {
    if (!isDragging || feedback) return;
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
    setMode(newMode);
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
              {t('swipe.earned')} <strong style={{ color: '#38bdf8' }}>+{score} SK</strong>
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
                  <div style={{ fontWeight: 700, color: m.isValid ? '#34d399' : '#fb7185', marginBottom: 3 }}>
                    «{m.text}»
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

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
                  <Timer size={15} /> {timeLeft}s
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
              </>
            )}
            <span className="mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
              ⚡ {score} SK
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

      {/* Swipe Card Stage (with deck stack) */}
      <div style={{ position: 'relative', minHeight: 250, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}>
        {/* Next card preview behind current */}
        {nextCard && (
          <div
            className="glass-panel"
            style={{
              position: 'absolute',
              inset: 0,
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
          {/* Topic Badge */}
          {current.topic && (
            <span
              className="mono"
              style={{
                position: 'absolute',
                top: 14,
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

          {/* Stamps */}
          {rightRatio > 0.15 && (
            <div
              className="mono"
              style={{
                position: 'absolute',
                top: 16,
                left: 18,
                padding: '4px 12px',
                border: '2px solid #34d399',
                borderRadius: 10,
                color: '#34d399',
                fontWeight: 800,
                opacity: rightRatio,
                transform: 'rotate(-8deg)',
              }}
            >
              {t('swipe.stampTrue')}
            </div>
          )}
          {leftRatio > 0.15 && (
            <div
              className="mono"
              style={{
                position: 'absolute',
                top: 16,
                right: 18,
                padding: '4px 12px',
                border: '2px solid #fb7185',
                borderRadius: 10,
                color: '#fb7185',
                fontWeight: 800,
                opacity: leftRatio,
                transform: 'rotate(8deg)',
              }}
            >
              {t('swipe.stampFake')}
            </div>
          )}

          <div style={{ fontSize: '1.4rem', fontWeight: 800, lineHeight: 1.45, maxWidth: 480, marginTop: 10 }}>
            «{current.text}»
          </div>

          <button
            onClick={(e) => {
              e.stopPropagation();
              speakGerman(current.text);
            }}
            className="btn-ghost"
            style={{ marginTop: 14, padding: '6px 12px', fontSize: '0.82rem' }}
          >
            <Volume2 size={15} color="#38bdf8" /> {t('common.listen')}
          </button>
        </div>
      </div>

      {/* Action Buttons or Feedback */}
      {!feedback ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <button
              onClick={() => handleDecision(false)}
              style={{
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
          <div style={{ textAlign: 'center', marginTop: 10, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {t('swipe.shortcutsHint')}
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
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 220, fontSize: '0.94rem' }}>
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
            <button className="btn-primary" onClick={handleNext}>
              {mode === 'blitz' && lives <= 0
                ? t('common.results')
                : idx + 1 >= cards.length
                ? t('common.results')
                : t('common.next')}{' '}
              <ArrowRight size={17} />
            </button>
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
                style={{ padding: '4px 10px', fontSize: '0.78rem', flexShrink: 0 }}
              >
                <Volume2 size={14} color="#34d399" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
