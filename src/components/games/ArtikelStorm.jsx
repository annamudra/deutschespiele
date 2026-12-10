import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Heart,
  Volume2,
  RotateCcw,
  Sparkles,
  Flame,
  Eye,
  EyeOff,
  Pause,
  Play,
  Infinity as InfinityIcon,
  Target,
  Zap,
  ArrowRight,
} from 'lucide-react';
import { ARTIKEL_WORDS } from '../../data/artikel';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman, stopSpeech } from '../../utils/sound';
import { shuffle } from '../../utils/shuffle';
import { useLanguage } from '../../i18n/useLanguage';

const PORTALS = [
  { article: 'der', label: 'DER', hintKey: 'artikel.derHint', keyHint: '1 / ←', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' },
  { article: 'die', label: 'DIE', hintKey: 'artikel.dieHint', keyHint: '2 / ↓', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.18)' },
  { article: 'das', label: 'DAS', hintKey: 'artikel.dasHint', keyHint: '3 / →', color: '#34d399', bg: 'rgba(52, 211, 153, 0.16)' },
];

const ARTICLE_COLOR = {
  der: '#38bdf8',
  die: '#c084fc',
  das: '#34d399',
};

const HIGHLIGHT_SUFFIXES = [
  'keit', 'heit', 'ung', 'tät', 'ment', 'nis', 'enz', 'anz', 'ium', 'tum', 'urs', 'uls', 'on', 'um', 'ma', 'al',
];

function buildBatch(pool, count, startIdx = 0) {
  const picked = shuffle(pool).slice(0, count);
  return picked.map((w, i) => ({
    ...w,
    isGolden: (startIdx + i + 1) % 4 === 0,
  }));
}

function renderHighlightedWord(word, article) {
  const lower = word.toLowerCase();
  const matched = HIGHLIGHT_SUFFIXES.find((suf) => lower.endsWith(suf) && word.length > suf.length + 1);
  if (!matched) return word;
  const stem = word.slice(0, word.length - matched.length);
  const suffix = word.slice(word.length - matched.length);
  return (
    <>
      {stem}
      <span
        style={{
          color: ARTICLE_COLOR[article] || '#38bdf8',
          textDecoration: 'underline',
          textUnderlineOffset: '4px',
        }}
      >
        {suffix}
      </span>
    </>
  );
}

export default function ArtikelStorm({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { t, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);
  const [mode, setMode] = useState('classic'); // classic | endless | mistakes
  const [deck, setDeck] = useState(() => buildBatch(ARTIKEL_WORDS[level] || ARTIKEL_WORDS.B1, 12));
  const [index, setIndex] = useState(0);
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [progressY, setProgressY] = useState(0); // 0..100
  const [status, setStatus] = useState('playing'); // playing | feedback | gameover | won
  const [isPaused, setIsPaused] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [showTranslation, setShowTranslation] = useState(true);
  const [floatingPoints, setFloatingPoints] = useState(null);
  const [mistakes, setMistakes] = useState([]);

  const rafRef = useRef(null);
  const lastTimeRef = useRef(null);
  const progressYRef = useRef(0);
  const touchStartRef = useRef(null);
  const livesRef = useRef(3);
  const scoreRef = useRef(0);
  const roundReportedRef = useRef(false);

  const finishRound = useCallback(
    (finalStatus) => {
      setStatus(finalStatus);
      if (finalStatus === 'won' && soundEnabled) {
        playVictorySound();
      }
      if (!roundReportedRef.current) {
        roundReportedRef.current = true;
        onRoundComplete?.({ score: scoreRef.current });
      }
    },
    [soundEnabled, onRoundComplete]
  );

  const startRound = useCallback(
    (targetMode = mode, customWords = null) => {
      const pool = customWords && customWords.length > 0 ? customWords : ARTIKEL_WORDS[level] || ARTIKEL_WORDS.B1;
      const batchSize = targetMode === 'mistakes' ? pool.length : targetMode === 'endless' ? 15 : 12;
      const words = buildBatch(pool, batchSize);
      setMode(targetMode);
      setDeck(words);
      setIndex(0);
      setLives(3);
      livesRef.current = 3;
      setScore(0);
      scoreRef.current = 0;
      roundReportedRef.current = false;
      setCombo(0);
      setMaxCombo(0);
      progressYRef.current = 0;
      setProgressY(0);
      setFeedback(null);
      setMistakes([]);
      setIsPaused(false);
      setStatus('playing');
      lastTimeRef.current = null;
    },
    [level, mode]
  );

  const currentWord = deck[index];
  const wave = Math.floor(index / 10) + 1;
  const isDanger = status === 'playing' && progressY >= 70;

  const handleAnswer = useCallback(
    (chosenArticle) => {
      if (status !== 'playing' || isPaused || !currentWord) return;

      const isCorrect = chosenArticle === currentWord.article;
      if (soundEnabled) {
        speakGerman(`${currentWord.article} ${currentWord.word}`);
      }

      if (isCorrect) {
        const nextCombo = combo + 1;
        const multiplier = Math.min(1 + Math.floor(nextCombo / 3), 4);
        const goldenMult = currentWord.isGolden ? 2 : 1;
        const speedBonus = progressYRef.current < 35 ? 5 : 0;
        const earned = 15 * multiplier * goldenMult + speedBonus;
        scoreRef.current += earned;
        setScore(scoreRef.current);
        setCombo(nextCombo);
        setMaxCombo((m) => Math.max(m, nextCombo));
        if (currentWord.isGolden) {
          const updated = Math.min(3, livesRef.current + 1);
          livesRef.current = updated;
          setLives(updated);
        }
        const badgeParts = [`+${earned}`];
        if (speedBonus > 0) badgeParts.push('⚡');
        if (currentWord.isGolden) badgeParts.push('★ +♥');
        setFloatingPoints({
          text: badgeParts.join(' '),
          color: currentWord.isGolden ? '#fbbf24' : '#34d399',
          id: Date.now(),
        });
        onProgress?.({ correct: true, points: earned, combo: nextCombo });
        if (soundEnabled) playSuccessSound(nextCombo);
      } else {
        const nextLives = Math.max(0, livesRef.current - 1);
        livesRef.current = nextLives;
        setLives(nextLives);
        setCombo(0);
        setMistakes((prev) =>
          prev.some((m) => m.word === currentWord.word) ? prev : [...prev, currentWord]
        );
        setFloatingPoints({
          text: chosenArticle ? t('artikel.errorFloat') : t('artikel.timeoutFloat'),
          color: '#fb7185',
          id: Date.now(),
        });
        onProgress?.({ correct: false });
        onMistake?.({
          id: `artikel:${level}:${currentWord.word}`,
          prompt: `${currentWord.word} (${currentWord.ua})`,
          promptDe: `${currentWord.word} (${currentWord.uaDe || currentWord.plural})`,
          answer: `${currentWord.article} ${currentWord.word}`,
          speakText: `${currentWord.article} ${currentWord.word}`,
          rule: currentWord.rule,
          ruleDe: currentWord.ruleDe,
        });
        if (soundEnabled) playErrorSound();
      }

      setFeedback({
        isCorrect,
        word: currentWord,
        chosen: chosenArticle,
      });
      setStatus('feedback');
    },
    [status, isPaused, currentWord, combo, soundEnabled, onProgress, onMistake, level, t]
  );

  const advanceAfterFeedback = useCallback(() => {
    if (status !== 'feedback') return;
    if (livesRef.current <= 0) {
      finishRound('gameover');
      return;
    }
    if (index + 1 >= deck.length) {
      if (mode === 'endless') {
        const pool = ARTIKEL_WORDS[level] || ARTIKEL_WORDS.B1;
        const nextBatch = buildBatch(pool, 15, deck.length);
        setDeck((prev) => [...prev, ...nextBatch]);
        setIndex((i) => i + 1);
        progressYRef.current = 0;
        setProgressY(0);
        setFeedback(null);
        setStatus('playing');
        return;
      }
      finishRound('won');
      return;
    }
    setIndex((i) => i + 1);
    progressYRef.current = 0;
    setProgressY(0);
    setFeedback(null);
    setStatus('playing');
  }, [status, index, deck.length, mode, level, finishRound]);

  // Falling animation loop with progressive wave speed (no side effects inside state updater)
  useEffect(() => {
    if (status !== 'playing' || isPaused || !currentWord) return;

    const baseSpeed = level === 'C1' ? 13.5 : level === 'B2' ? 12 : 10.5;
    const waveBoost = mode === 'endless' ? Math.min((wave - 1) * 1.4, 8) : Math.floor(index / 4) * 0.7;
    const speedPerSec = baseSpeed + waveBoost;

    let cancelled = false;
    lastTimeRef.current = null;

    const step = (timestamp) => {
      if (cancelled) return;
      if (!lastTimeRef.current) lastTimeRef.current = timestamp;
      const dt = Math.min((timestamp - lastTimeRef.current) / 1000, 0.1);
      lastTimeRef.current = timestamp;

      const next = progressYRef.current + speedPerSec * dt;
      if (next >= 100) {
        progressYRef.current = 100;
        setProgressY(100);
        handleAnswer(null);
        return;
      }

      progressYRef.current = next;
      setProgressY(next);
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastTimeRef.current = null;
    };
  }, [status, isPaused, currentWord, level, mode, wave, index, handleAnswer]);

  // Auto-advance after brief feedback
  useEffect(() => {
    if (status !== 'feedback') return;
    const delay = feedback?.isCorrect ? 1050 : 2200;
    const timer = setTimeout(advanceAfterFeedback, delay);
    return () => clearTimeout(timer);
  }, [status, feedback, advanceAfterFeedback]);

  // Keyboard controls (1/2/3, arrows, Space/P for pause, Enter to advance feedback)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (status === 'won' || status === 'gameover') return;
      if (status === 'feedback' && e.key === 'Enter') {
        e.preventDefault();
        advanceAfterFeedback();
        return;
      }
      if (e.key === ' ' || e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (status === 'playing') setIsPaused((p) => !p);
        return;
      }
      if (status !== 'playing' || isPaused) return;
      if (e.key === '1' || e.key === 'ArrowLeft') handleAnswer('der');
      if (e.key === '2' || e.key === 'ArrowDown') {
        e.preventDefault();
        handleAnswer('die');
      }
      if (e.key === '3' || e.key === 'ArrowRight') handleAnswer('das');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, isPaused, handleAnswer, advanceAfterFeedback]);

  // Touch swipe controls on arena
  const handleTouchStart = (e) => {
    if (status !== 'playing' || isPaused) return;
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e) => {
    if (!touchStartRef.current || status !== 'playing' || isPaused) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx < -40) handleAnswer('der');
      else if (dx > 40) handleAnswer('das');
    } else if (dy > 40) {
      handleAnswer('die');
    }
  };

  if (status === 'won' || status === 'gameover') {
    const isMistakesVictory = mode === 'mistakes' && status === 'won';
    return (
      <div className="glass-panel animate-pop" style={{ padding: '36px', textAlign: 'center', maxWidth: 560, margin: '0 auto' }}>
        <div style={{ fontSize: '3rem', marginBottom: 10 }}>
          {status === 'won' ? '🏆' : '💥'}
        </div>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.75rem' }}>
          {isMistakesVictory
            ? t('artikel.mistakesCleared')
            : status === 'won'
            ? t('artikel.wonTitle')
            : t('artikel.lostTitle')}
        </h2>
        <p style={{ color: 'var(--text-muted)', margin: '0 0 20px' }}>
          {t('artikel.summary', { level })} <strong style={{ color: '#fff' }}>{score}</strong> · {t('artikel.maxCombo')}{' '}
          <strong style={{ color: '#fbbf24' }}>x{maxCombo}</strong>
        </p>

        {mistakes.length > 0 && (
          <div
            style={{
              textAlign: 'left',
              marginBottom: 22,
              padding: 14,
              borderRadius: 14,
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <div style={{ fontSize: '0.82rem', color: '#fb7185', fontWeight: 700, marginBottom: 10 }}>
              {t('artikel.reviewTitle', { count: mistakes.length })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {mistakes.map((m, i) => (
                <div
                  key={`${m.word}-${i}`}
                  style={{
                    fontSize: '0.9rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <button
                      onClick={() => speakGerman(`${m.article} ${m.word}`)}
                      title={t('common.speak')}
                      style={{
                        background: 'rgba(255,255,255,0.08)',
                        border: 'none',
                        borderRadius: 7,
                        color: '#38bdf8',
                        padding: 5,
                        cursor: 'pointer',
                        display: 'inline-flex',
                      }}
                    >
                      <Volume2 size={14} />
                    </button>
                    <span>
                      <strong style={{ color: ARTICLE_COLOR[m.article] }}>{m.article}</strong>{' '}
                      <strong>{m.word}</strong>
                    </span>
                  </span>
                  <span style={{ color: 'var(--text-muted)', textAlign: 'right' }}>{pick(m, 'ua')}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          {mistakes.length > 0 && (
            <button
              className="btn-ghost"
              onClick={() => startRound('mistakes', mistakes)}
              style={{
                borderColor: 'rgba(192, 132, 252, 0.5)',
                color: '#e9d5ff',
              }}
            >
              <Target size={17} /> {t('artikel.trainMistakes', { count: mistakes.length })}
            </button>
          )}
          <button className="btn-primary" onClick={() => startRound(mode === 'mistakes' ? 'classic' : mode)}>
            <RotateCcw size={18} /> {t('common.playAgainFull')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      {/* Top HUD */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 18px',
          marginBottom: 14,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', gap: 5 }}>
            {[0, 1, 2].map((i) => (
              <Heart
                key={i}
                size={20}
                fill={i < lives ? '#fb7185' : 'transparent'}
                color={i < lives ? '#fb7185' : '#475569'}
              />
            ))}
          </div>
          <span className="mono" style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            {mode === 'endless' ? `${index + 1} · ${t('artikel.wave', { n: wave })}` : `${index + 1} / ${deck.length}`}
          </span>
          {mode === 'mistakes' && (
            <span
              style={{
                fontSize: '0.75rem',
                padding: '3px 9px',
                borderRadius: 99,
                background: 'rgba(192, 132, 252, 0.18)',
                color: '#e9d5ff',
                fontWeight: 600,
              }}
            >
              {t('artikel.mistakesModeBadge')}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {combo >= 2 && (
            <span
              className="mono animate-pop"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 10px',
                borderRadius: 99,
                background: 'rgba(251, 191, 36, 0.18)',
                color: '#fbbf24',
                fontSize: '0.85rem',
                fontWeight: 700,
              }}
            >
              <Flame size={14} /> x{combo}
            </span>
          )}
          <span className="mono" style={{ fontWeight: 700, color: '#38bdf8', marginRight: 4 }}>
            ⚡ {score}
          </span>

          {/* Mode switch: Classic / Endless */}
          <div
            style={{
              display: 'inline-flex',
              padding: 3,
              borderRadius: 10,
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <button
              onClick={() => startRound('classic')}
              style={{
                border: 'none',
                borderRadius: 7,
                padding: '4px 9px',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                background: mode === 'classic' ? 'rgba(56, 189, 248, 0.22)' : 'transparent',
                color: mode === 'classic' ? '#38bdf8' : 'var(--text-muted)',
              }}
            >
              {t('artikel.modeClassic')}
            </button>
            <button
              onClick={() => startRound('endless')}
              style={{
                border: 'none',
                borderRadius: 7,
                padding: '4px 9px',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                background: mode === 'endless' ? 'rgba(192, 132, 252, 0.22)' : 'transparent',
                color: mode === 'endless' ? '#e9d5ff' : 'var(--text-muted)',
              }}
            >
              <InfinityIcon size={13} /> {t('artikel.modeEndless')}
            </button>
          </div>

          <button
            className="btn-ghost desktop-only"
            onClick={() => setShowTranslation((v) => !v)}
            title={t('artikel.toggleTitle')}
            style={{ padding: '6px 10px', fontSize: '0.8rem' }}
          >
            {showTranslation ? <Eye size={15} /> : <EyeOff size={15} />}
            {showTranslation ? t('artikel.hintMode') : t('artikel.profiMode')}
          </button>

          <button
            className="btn-ghost desktop-only"
            onClick={() => status === 'playing' && setIsPaused((p) => !p)}
            title={isPaused ? t('artikel.resume') : t('artikel.pause')}
            aria-label={isPaused ? t('artikel.resume') : t('artikel.pause')}
            style={{ padding: '6px 10px', fontSize: '0.8rem' }}
          >
            {isPaused ? <Play size={15} /> : <Pause size={15} />}
          </button>
        </div>
      </div>

      {/* Arena */}
      <div
        className={`glass-panel ${feedback && !feedback.isCorrect ? 'animate-shake' : ''}`}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={{
          position: 'relative',
          height: 340,
          overflow: 'hidden',
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          touchAction: 'none',
          background:
            'radial-gradient(circle at 50% 0%, rgba(56, 189, 248, 0.12), transparent 65%), rgba(13, 19, 38, 0.85)',
        }}
      >
        {/* Speed bonus zone indicator */}
        {status === 'playing' && progressY < 35 && (
          <div
            style={{
              position: 'absolute',
              top: 10,
              right: 16,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: '0.72rem',
              color: '#34d399',
              opacity: 0.85,
              fontWeight: 600,
            }}
          >
            <Zap size={12} /> +5
          </div>
        )}

        {/* Floating Score */}
        {floatingPoints && (
          <div
            key={floatingPoints.id}
            className="animate-float-score mono"
            style={{
              position: 'absolute',
              top: '38%',
              left: '50%',
              transform: 'translateX(-50%)',
              color: floatingPoints.color,
              fontWeight: 800,
              fontSize: '1.35rem',
              zIndex: 20,
              pointerEvents: 'none',
            }}
          >
            {floatingPoints.text}
          </div>
        )}

        {/* Falling Word Card */}
        {currentWord && (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: `${9 + progressY * 0.56}%`,
              transform: 'translateX(-50%)',
              minWidth: 250,
              maxWidth: '88%',
              padding: '14px 22px',
              borderRadius: 18,
              background:
                status === 'feedback'
                  ? feedback?.isCorrect
                    ? 'rgba(52, 211, 153, 0.22)'
                    : 'rgba(251, 113, 133, 0.22)'
                  : currentWord.isGolden
                  ? 'linear-gradient(135deg, rgba(251, 191, 36, 0.22), rgba(245, 158, 11, 0.16))'
                  : 'rgba(30, 41, 75, 0.94)',
              border: `2px solid ${
                status === 'feedback'
                  ? feedback?.isCorrect
                    ? '#34d399'
                    : '#fb7185'
                  : isDanger
                  ? '#fb7185'
                  : currentWord.isGolden
                  ? '#fbbf24'
                  : 'rgba(255,255,255,0.22)'
              }`,
              boxShadow: currentWord.isGolden
                ? '0 10px 30px rgba(251, 191, 36, 0.25)'
                : isDanger
                ? '0 10px 28px rgba(251, 113, 133, 0.35)'
                : '0 14px 34px rgba(0,0,0,0.45)',
              textAlign: 'center',
              zIndex: 10,
              transition: 'background 0.2s, border-color 0.2s, box-shadow 0.2s',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <span style={{ fontSize: '1.45rem', fontWeight: 800, letterSpacing: '-0.01em' }}>
                {status === 'feedback' ? (
                  <>
                    <span style={{ color: ARTICLE_COLOR[currentWord.article] }}>{currentWord.article}</span>{' '}
                    {renderHighlightedWord(currentWord.word, currentWord.article)}
                  </>
                ) : (
                  currentWord.word
                )}
              </span>
              <button
                onClick={() =>
                  speakGerman(
                    status === 'feedback'
                      ? `${currentWord.article} ${currentWord.word}`
                      : currentWord.word
                  )
                }
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: 'none',
                  borderRadius: 8,
                  color: '#fff',
                  padding: 5,
                  cursor: 'pointer',
                  display: 'inline-flex',
                }}
                title={t('common.speak')}
                aria-label={t('common.speak')}
              >
                <Volume2 size={16} />
              </button>
            </div>
            {showTranslation && (
              <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: 4 }}>
                {pick(currentWord, 'ua')} · Pl: {currentWord.plural}
              </div>
            )}
          </div>
        )}

        {/* Pause Overlay */}
        {isPaused && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 25,
              background: 'rgba(11, 16, 32, 0.92)',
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
            <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{t('artikel.pausedTitle')}</div>
            <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', maxWidth: 340 }}>
              {t('artikel.pausedHint')}
            </div>
            <button className="btn-primary" onClick={() => setIsPaused(false)}>
              <Play size={17} /> {t('artikel.resume')}
            </button>
          </div>
        )}

        {/* Danger line above portals */}
        <div
          style={{
            width: '100%',
            marginBottom: 12,
            height: isDanger ? 2 : 1,
            background: isDanger
              ? 'linear-gradient(90deg, transparent, #fb7185, transparent)'
              : 'linear-gradient(90deg, transparent, rgba(251, 113, 133, 0.4), transparent)',
            boxShadow: isDanger ? '0 0 12px rgba(251, 113, 133, 0.65)' : 'none',
            transition: 'all 0.2s ease',
            pointerEvents: 'none',
          }}
        />

        {/* 3 Portals */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, position: 'relative', zIndex: 15 }}>
          {PORTALS.map((p) => {
            const isChosenWrong =
              status === 'feedback' && !feedback?.isCorrect && feedback?.chosen === p.article;
            const isCorrectPortal =
              status === 'feedback' && feedback?.word.article === p.article;

            return (
              <button
                key={p.article}
                onClick={() => handleAnswer(p.article)}
                disabled={status !== 'playing' || isPaused}
                style={{
                  minWidth: 56,
                  minHeight: 56,
                  background: isChosenWrong ? 'rgba(251, 113, 133, 0.25)' : p.bg,
                  border: `2px solid ${isChosenWrong ? '#fb7185' : p.color}`,
                  boxShadow: isCorrectPortal
                    ? `0 0 20px ${p.color}55`
                    : isChosenWrong
                    ? '0 0 18px rgba(251, 113, 133, 0.45)'
                    : 'none',
                  opacity: status === 'feedback' && !isCorrectPortal && !isChosenWrong ? 0.55 : 1,
                  borderRadius: 16,
                  padding: '12px 10px',
                  color: '#fff',
                  cursor: status === 'playing' && !isPaused ? 'pointer' : 'default',
                  transition: 'transform 0.12s ease, box-shadow 0.2s ease, opacity 0.2s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 2,
                }}
              >
                <span style={{ fontSize: '1.2rem', fontWeight: 800, color: isChosenWrong ? '#fb7185' : p.color }}>
                  {p.label}
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {t(p.hintKey)}
                  <span className="mono desktop-only"> · {p.keyHint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Rule Feedback Bar */}
      <div
        className="glass-panel"
        style={{
          marginTop: 14,
          padding: '12px 18px',
          minHeight: 54,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          fontSize: '0.9rem',
          color: feedback ? '#e2e8f0' : 'var(--text-muted)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 220 }}>
          <Sparkles size={18} color={feedback?.isCorrect === false ? '#fb7185' : '#38bdf8'} style={{ flexShrink: 0 }} />
          {feedback ? (
            <span>
              <strong style={{ color: feedback.isCorrect ? '#34d399' : '#fb7185' }}>
                {feedback.word.article} {feedback.word.word}:
              </strong>{' '}
              {pick(feedback.word, 'rule')}
            </span>
          ) : (
            <span>{t('artikel.defaultTip')}</span>
          )}
        </div>
        {status === 'feedback' && (
          <button
            className="btn-ghost desktop-only"
            onClick={advanceAfterFeedback}
            style={{ padding: '5px 11px', fontSize: '0.8rem', flexShrink: 0 }}
          >
            {t('common.next')} <ArrowRight size={14} />
          </button>
        )}
      </div>

      {/* Mobile Thumb Controls */}
      <div className="thumb-bar mobile-only" style={{ marginTop: 12, justifyContent: 'space-between' }}>
        <button
          className="btn-ghost"
          onClick={() => setShowTranslation((v) => !v)}
          title={t('artikel.toggleTitle')}
          style={{ flex: 1, fontSize: '0.82rem' }}
        >
          {showTranslation ? <Eye size={15} /> : <EyeOff size={15} />}
          {showTranslation ? t('artikel.hintMode') : t('artikel.profiMode')}
        </button>
        <button
          className="btn-ghost"
          onClick={() => status === 'playing' && setIsPaused((p) => !p)}
          title={isPaused ? t('artikel.resume') : t('artikel.pause')}
          aria-label={isPaused ? t('artikel.resume') : t('artikel.pause')}
        >
          {isPaused ? <Play size={16} /> : <Pause size={16} />}
        </button>
        {status === 'feedback' && (
          <button className="btn-primary" onClick={advanceAfterFeedback}>
            {t('common.next')} <ArrowRight size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
