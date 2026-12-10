import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  RotateCcw,
  Clock,
  MousePointerClick,
  Star,
  Volume2,
  Zap,
  Flame,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Pause,
  Play,
} from 'lucide-react';
import { PAIR_SETS } from '../../data/pairs';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman, stopSpeech } from '../../utils/sound';
import { shuffle } from '../../utils/shuffle';
import { useLanguage } from '../../i18n/useLanguage';

const PAIR_COLORS = ['#38bdf8', '#c084fc', '#34d399', '#fbbf24', '#2dd4bf', '#818cf8'];
const ROUND_SIZE = 6;
const BLITZ_MAX_TIME = 45;
const BLITZ_START_TIME = 35;
const RIGHT_KEY_CODES = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY'];
const RIGHT_KEY_LABELS = ['Q', 'W', 'E', 'R', 'T', 'Y'];

/**
 * Picks `count` pairs from `pool` while avoiding duplicate `right` values
 * so each right-hand option in a round is unambiguous.
 */
function pickRoundPairs(pool, count = ROUND_SIZE) {
  const shuffled = shuffle(pool);
  const picked = [];
  const usedRights = new Set();

  for (const item of shuffled) {
    if (!usedRights.has(item.right)) {
      picked.push(item);
      usedRights.add(item.right);
      if (picked.length === count) break;
    }
  }

  return picked;
}

function createRoundDeck(pool, customPairs = null) {
  const base =
    Array.isArray(customPairs) && customPairs.length > 0
      ? shuffle(customPairs)
      : pickRoundPairs(pool, ROUND_SIZE);
  const colored = base.map((p, i) => ({
    ...p,
    color: PAIR_COLORS[i % PAIR_COLORS.length],
  }));
  return {
    roundPairs: colored,
    leftCol: shuffle(colored),
    rightCol: shuffle(colored),
  };
}

function getRightLabel(pair, lang) {
  if (lang === 'de' && pair.rightDe) return pair.rightDe;
  return pair.right;
}

export default function PairMatrix({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { t, lang, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);
  const pool = useMemo(() => PAIR_SETS[level] || PAIR_SETS.B1, [level]);
  const hasTranslationHint = level !== 'B1';

  const [showHints, setShowHints] = useState(false);
  const [deck, setDeck] = useState(() => createRoundDeck(pool));
  const [matchedPairs, setMatchedPairs] = useState([]);
  const [mistakeIds, setMistakeIds] = useState([]);
  const [selectedLeft, setSelectedLeft] = useState(null);
  const [wrongPair, setWrongPair] = useState(null);
  const [moves, setMoves] = useState(0);
  const [blitzLeft, setBlitzLeft] = useState(BLITZ_START_TIME);
  const [isPaused, setIsPaused] = useState(false);
  const [combo, setCombo] = useState(0);
  const [roundScore, setRoundScore] = useState(0);
  const [won, setWon] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  const blitzLeftRef = useRef(BLITZ_START_TIME);
  const roundScoreRef = useRef(0);
  const wrongTimeoutRef = useRef(null);

  const { roundPairs, leftCol, rightCol } = deck;

  const clearWrongTimeout = useCallback(() => {
    if (wrongTimeoutRef.current) {
      clearTimeout(wrongTimeoutRef.current);
      wrongTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => clearWrongTimeout, [clearWrongTimeout]);

  const startRound = useCallback(
    (customPairs = null) => {
      clearWrongTimeout();
      setDeck(createRoundDeck(pool, customPairs));
      setMatchedPairs([]);
      setMistakeIds([]);
      setSelectedLeft(null);
      setWrongPair(null);
      setMoves(0);
      blitzLeftRef.current = BLITZ_START_TIME;
      setBlitzLeft(BLITZ_START_TIME);
      setIsPaused(false);
      setCombo(0);
      roundScoreRef.current = 0;
      setRoundScore(0);
      setWon(false);
      setTimedOut(false);
    },
    [pool, clearWrongTimeout]
  );

  // Blitz countdown timer (no side effects inside state updater)
  useEffect(() => {
    if (won || timedOut || isPaused) return;
    const timer = setInterval(() => {
      const next = Math.max(0, blitzLeftRef.current - 1);
      blitzLeftRef.current = next;
      setBlitzLeft(next);
      if (next <= 0) {
        clearInterval(timer);
        setTimedOut(true);
        onRoundComplete?.({ score: roundScoreRef.current });
        if (soundEnabled) playErrorSound();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [won, timedOut, isPaused, soundEnabled, onRoundComplete]);

  const recordMistake = useCallback((pairId) => {
    setMistakeIds((prev) => (prev.includes(pairId) ? prev : [...prev, pairId]));
  }, []);

  const handleBlitzLeft = useCallback(
    (item) => {
      if (won || timedOut || isPaused || matchedPairs.includes(item.id)) return;
      if (selectedLeft?.id === item.id) {
        setSelectedLeft(null);
        return;
      }
      clearWrongTimeout();
      setSelectedLeft(item);
      setWrongPair(null);
      if (soundEnabled) speakGerman(item.left);
    },
    [won, timedOut, isPaused, matchedPairs, selectedLeft, soundEnabled, clearWrongTimeout]
  );

  const handleBlitzRight = useCallback(
    (item) => {
      if (won || timedOut || isPaused || !selectedLeft || matchedPairs.includes(item.id)) return;
      setMoves((m) => m + 1);

      if (selectedLeft.id === item.id) {
        const nextMatched = [...matchedPairs, item.id];
        const nextCombo = combo + 1;
        const mult = Math.min(4, nextCombo);
        const earned = 15 * mult;
        const isLastPair = nextMatched.length === roundPairs.length;
        const nextTime = Math.min(BLITZ_MAX_TIME, blitzLeftRef.current + 3);
        const speedBonus = isLastPair ? nextTime * 2 : 0;
        const totalPoints = earned + speedBonus;

        blitzLeftRef.current = nextTime;
        setBlitzLeft(nextTime);
        setMatchedPairs(nextMatched);
        setCombo(nextCombo);
        roundScoreRef.current += totalPoints;
        setRoundScore(roundScoreRef.current);
        setSelectedLeft(null);

        // Single attempt record even on final pair with speed bonus
        onProgress?.({ correct: true, points: totalPoints, combo: nextCombo });

        if (soundEnabled) {
          playSuccessSound(nextCombo);
          speakGerman(item.full || item.left);
        }

        if (isLastPair) {
          setWon(true);
          onRoundComplete?.({ score: roundScoreRef.current });
          if (soundEnabled) playVictorySound();
        }
      } else {
        setCombo(0);
        recordMistake(selectedLeft.id);
        onProgress?.({ correct: false });
        onMistake?.({
          id: `matrix:${level}:${selectedLeft.id}`,
          prompt: `${selectedLeft.left} + … (${selectedLeft.ua || selectedLeft.right})`,
          promptDe: `${selectedLeft.left} + … (${selectedLeft.uaDe || selectedLeft.rightDe || selectedLeft.right})`,
          answer: selectedLeft.full || `${selectedLeft.left} — ${selectedLeft.right}`,
          speakText: selectedLeft.example || selectedLeft.full || selectedLeft.left,
          rule: selectedLeft.example || selectedLeft.ua || '',
          ruleDe: selectedLeft.example || selectedLeft.uaDe || selectedLeft.rightDe || '',
        });
        setWrongPair({ leftId: selectedLeft.id, rightId: item.id });
        if (soundEnabled) playErrorSound();
        clearWrongTimeout();
        wrongTimeoutRef.current = setTimeout(() => {
          setWrongPair(null);
          setSelectedLeft(null);
          wrongTimeoutRef.current = null;
        }, 450);
      }
    },
    [
      won,
      timedOut,
      isPaused,
      selectedLeft,
      matchedPairs,
      combo,
      roundPairs.length,
      onProgress,
      onRoundComplete,
      onMistake,
      level,
      soundEnabled,
      recordMistake,
      clearWrongTimeout,
    ]
  );

  // Keyboard shortcuts (1-6 left, Q/W/E/R/T/Y right, P pause, Esc deselect)
  useEffect(() => {
    if (won || timedOut) return;

    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setIsPaused((p) => !p);
        return;
      }

      if (isPaused) return;

      if (e.key === 'Escape') {
        setSelectedLeft(null);
        return;
      }

      if (e.key >= '1' && e.key <= '6') {
        const idx = Number(e.key) - 1;
        if (leftCol[idx]) handleBlitzLeft(leftCol[idx]);
        return;
      }

      const rightIdx = RIGHT_KEY_CODES.indexOf(e.code);
      if (rightIdx !== -1 && rightCol[rightIdx]) {
        handleBlitzRight(rightCol[rightIdx]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [won, timedOut, isPaused, leftCol, rightCol, handleBlitzLeft, handleBlitzRight]);

  const stars = blitzLeft >= 22 ? 3 : blitzLeft >= 10 ? 2 : 1;
  const blitzPercent = Math.min(100, Math.max(0, (blitzLeft / BLITZ_MAX_TIME) * 100));
  const mistakePairs = roundPairs.filter((p) => mistakeIds.includes(p.id));

  return (
    <div style={{ maxWidth: 840, margin: '0 auto' }}>
      {/* HUD */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 18px',
          marginBottom: 10,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              fontSize: '0.82rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              background: 'rgba(52, 211, 153, 0.16)',
              color: '#34d399',
              border: '1px solid rgba(52, 211, 153, 0.35)',
            }}
          >
            <Zap size={14} /> {t('matrix.blitzMode')}
          </span>

          {hasTranslationHint && (
            <button
              className="btn-ghost desktop-only"
              onClick={() => setShowHints((h) => !h)}
              style={{
                padding: '6px 10px',
                fontSize: '0.78rem',
                borderColor: showHints ? 'rgba(56, 189, 248, 0.4)' : 'rgba(255,255,255,0.14)',
                color: showHints ? '#38bdf8' : 'var(--text-muted)',
              }}
            >
              {showHints ? <Eye size={13} /> : <EyeOff size={13} />}
              {showHints ? t('matrix.showHints') : t('matrix.hideHints')}
            </button>
          )}

          <span
            className="mono"
            style={{
              fontSize: '0.75rem',
              color: 'var(--text-muted)',
              background: 'rgba(255,255,255,0.05)',
              padding: '4px 8px',
              borderRadius: 7,
            }}
          >
            {t('matrix.poolInfo', { count: pool.length })}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {combo >= 2 && (
            <span className="mono animate-pop" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#fbbf24', fontSize: '0.88rem', fontWeight: 800 }}>
              <Flame size={15} /> x{Math.min(4, combo)}
            </span>
          )}
          <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.9rem' }}>
            <MousePointerClick size={16} color="#c084fc" /> {moves}
          </span>
          <span
            className="mono"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: '0.95rem',
              fontWeight: 700,
              color: blitzLeft <= 8 ? '#fb7185' : '#38bdf8',
            }}
          >
            <Clock size={16} /> {`${blitzLeft}${t('common.secUnit')}`}
          </span>
          {!won && !timedOut && (
            <button
              className="btn-ghost desktop-only"
              onClick={() => setIsPaused((p) => !p)}
              title={isPaused ? t('common.resume') : t('common.pause')}
              aria-label={isPaused ? t('common.resume') : t('common.pause')}
              style={{ padding: '6px 9px' }}
            >
              {isPaused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          )}
          <button className="btn-ghost desktop-only" onClick={() => startRound()} style={{ padding: '6px 12px', fontSize: '0.82rem' }}>
            <RotateCcw size={14} /> {t('common.restart')}
          </button>
        </div>
      </div>

      {/* Timer Progress Bar */}
      <div
        style={{
          height: 5,
          borderRadius: 99,
          background: 'rgba(255,255,255,0.08)',
          overflow: 'hidden',
          marginBottom: 16,
        }}
      >
        <div
          style={{
            width: `${blitzPercent}%`,
            height: '100%',
            background: blitzLeft <= 8 ? '#fb7185' : blitzLeft <= 16 ? '#fbbf24' : '#34d399',
            transition: 'width 0.35s ease, background-color 0.35s ease',
          }}
        />
      </div>

      {(won || timedOut) && (
        <div style={{ marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            className="glass-panel animate-pop"
            style={{
              padding: '20px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 14,
              borderColor: won ? 'rgba(52, 211, 153, 0.45)' : 'rgba(251, 113, 133, 0.45)',
              background: won ? 'rgba(52, 211, 153, 0.1)' : 'rgba(251, 113, 133, 0.1)',
            }}
          >
            <div>
              {won && (
                <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      size={20}
                      fill={s <= stars ? '#fbbf24' : 'transparent'}
                      color={s <= stars ? '#fbbf24' : '#64748b'}
                    />
                  ))}
                </div>
              )}
              <div style={{ fontWeight: 800, fontSize: '1.12rem' }}>
                {won ? t('matrix.blitzWon', { time: blitzLeft, score: roundScore }) : t('matrix.timedOut')}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {mistakePairs.length > 0 && (
                <button
                  className="btn-ghost"
                  onClick={() => startRound(mistakePairs)}
                  style={{ borderColor: 'rgba(251, 191, 36, 0.45)', color: '#fbbf24' }}
                >
                  <RotateCcw size={15} /> {t('matrix.retryMistakes', { count: mistakePairs.length })}
                </button>
              )}
              <button className="btn-primary" onClick={() => startRound()}>
                <RotateCcw size={16} /> {t('common.playAgain')}
              </button>
            </div>
          </div>

          {/* Round Mini-Review */}
          <div className="glass-panel" style={{ padding: '16px 20px' }}>
            <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 10 }}>
              {t('matrix.reviewTitle')}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
              {roundPairs.map((pair) => {
                const hadMistake = mistakeIds.includes(pair.id);
                return (
                  <div
                    key={pair.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: 'rgba(255,255,255,0.04)',
                      border: `1px solid ${hadMistake ? 'rgba(251, 113, 133, 0.35)' : 'rgba(52, 211, 153, 0.25)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontWeight: 700, fontSize: '0.94rem', color: pair.color }}>
                        {pair.full || pair.left}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            color: hadMistake ? '#fb7185' : '#34d399',
                          }}
                        >
                          {hadMistake ? <AlertCircle size={12} /> : <CheckCircle2 size={12} />}
                          {hadMistake ? t('matrix.mistakeTag') : t('matrix.perfectTag')}
                        </span>
                        <button
                          onClick={() => speakGerman(pair.example || pair.full || pair.left)}
                          title={t('common.speak')}
                          aria-label={t('common.speak')}
                          style={{
                            background: 'rgba(255,255,255,0.08)',
                            border: 'none',
                            borderRadius: 7,
                            padding: '4px 6px',
                            color: '#cbd5e1',
                            cursor: 'pointer',
                            display: 'inline-flex',
                          }}
                        >
                          <Volume2 size={13} />
                        </button>
                      </div>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#e2e8f0' }}>
                      {lang === 'de' ? pair.uaDe || pair.rightDe || pair.right : pair.ua || pair.right}
                    </div>
                    {pair.example && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        {pair.example}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {isPaused ? (
        <div
          className="glass-panel animate-pop"
          style={{
            padding: '48px 24px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{t('common.pausedTitle')}</div>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', maxWidth: 360 }}>
            {t('common.pausedHint')}
          </div>
          <button className="btn-primary" onClick={() => setIsPaused(false)}>
            <Play size={17} /> {t('common.resume')}
          </button>
        </div>
      ) : (
        <div className="matrix-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {leftCol.map((item, idx) => {
              const isMatched = matchedPairs.includes(item.id);
              const isSelected = selectedLeft?.id === item.id;
              const isWrong = wrongPair?.leftId === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => handleBlitzLeft(item)}
                  disabled={isMatched}
                  className={isWrong ? 'animate-shake' : ''}
                  style={{
                    padding: '15px 14px',
                    borderRadius: 14,
                    border: `1.5px solid ${
                      isMatched
                        ? item.color
                        : isWrong
                        ? '#fb7185'
                        : isSelected
                        ? '#38bdf8'
                        : 'rgba(255,255,255,0.14)'
                    }`,
                    background: isMatched
                      ? `${item.color}22`
                      : isSelected
                      ? 'rgba(56, 189, 248, 0.2)'
                      : 'rgba(255,255,255,0.06)',
                    color: isMatched ? item.color : '#f8fafc',
                    fontWeight: 700,
                    fontSize: '0.98rem',
                    cursor: isMatched ? 'default' : 'pointer',
                    opacity: isMatched ? 0.88 : 1,
                    transition: 'all 0.14s ease',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    textAlign: 'left',
                  }}
                >
                  <span>{isMatched ? `✓ ${item.left}` : item.left}</span>
                  {!isMatched && (
                    <span
                      className="mono"
                      style={{
                        fontSize: '0.7rem',
                        padding: '2px 6px',
                        borderRadius: 6,
                        background: 'rgba(255,255,255,0.08)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {idx + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {rightCol.map((item, idx) => {
              const isMatched = matchedPairs.includes(item.id);
              const isWrong = wrongPair?.rightId === item.id;
              const mainRight = getRightLabel(item, lang);
              const showUa = hasTranslationHint && (showHints || isMatched);

              return (
                <button
                  key={item.id}
                  onClick={() => handleBlitzRight(item)}
                  disabled={isMatched || !selectedLeft}
                  className={isWrong ? 'animate-shake' : ''}
                  style={{
                    padding: '15px 14px',
                    borderRadius: 14,
                    border: `1.5px solid ${
                      isMatched ? item.color : isWrong ? '#fb7185' : 'rgba(255,255,255,0.14)'
                    }`,
                    background: isMatched ? `${item.color}22` : 'rgba(255,255,255,0.06)',
                    color: isMatched ? item.color : '#f8fafc',
                    fontWeight: 600,
                    fontSize: '0.95rem',
                    cursor: isMatched || !selectedLeft ? 'default' : 'pointer',
                    opacity: isMatched ? 0.88 : 1,
                    transition: 'all 0.14s ease',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    textAlign: 'left',
                  }}
                >
                  <span>
                    {isMatched ? `✓ ${mainRight}` : mainRight}
                    {showUa && pick(item, 'ua') && (
                      <span style={{ fontSize: '0.82rem', fontWeight: 400, color: 'var(--text-muted)', marginLeft: 6 }}>
                        ({pick(item, 'ua')})
                      </span>
                    )}
                  </span>
                  {!isMatched && (
                    <span
                      className="mono"
                      style={{
                        fontSize: '0.7rem',
                        padding: '2px 6px',
                        borderRadius: 6,
                        background: 'rgba(255,255,255,0.08)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {RIGHT_KEY_LABELS[idx]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="thumb-bar-hint" style={{ marginTop: 12, textAlign: 'center', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
        {t('matrix.keyboardHint')}
      </div>
      {!won && !timedOut && (
        <div className="thumb-bar mobile-only" style={{ marginTop: 14, justifyContent: 'space-between' }}>
          {hasTranslationHint && (
            <button
              className="btn-ghost"
              onClick={() => setShowHints((h) => !h)}
              style={{
                flex: 1,
                fontSize: '0.82rem',
                borderColor: showHints ? 'rgba(56, 189, 248, 0.4)' : 'rgba(255,255,255,0.14)',
                color: showHints ? '#38bdf8' : 'var(--text-muted)',
              }}
            >
              {showHints ? <Eye size={14} /> : <EyeOff size={14} />}
              {showHints ? t('matrix.showHints') : t('matrix.hideHints')}
            </button>
          )}
          <button
            className="btn-ghost"
            onClick={() => setIsPaused((p) => !p)}
            title={isPaused ? t('common.resume') : t('common.pause')}
            aria-label={isPaused ? t('common.resume') : t('common.pause')}
          >
            {isPaused ? <Play size={16} /> : <Pause size={16} />}
          </button>
          <button className="btn-ghost" onClick={() => startRound()} style={{ flex: 1, fontSize: '0.82rem' }}>
            <RotateCcw size={15} /> {t('common.restart')}
          </button>
        </div>
      )}
    </div>
  );
}
