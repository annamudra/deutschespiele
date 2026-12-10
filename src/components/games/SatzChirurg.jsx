import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Search,
  CheckCircle2,
  ArrowRight,
  RotateCcw,
  Volume2,
  Sparkles,
  AlertCircle,
  Lightbulb,
  Target,
  Award,
  Flame,
} from 'lucide-react';
import { SURGEON_CASES } from '../../data/chirurg';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman, stopSpeech } from '../../utils/sound';
import { shuffle } from '../../utils/shuffle';
import { useLanguage } from '../../i18n/useLanguage';

function getErrorSpan(item) {
  if (!item) return [0, 0];
  return item.replaceSpan || [item.errorIdx, item.errorIdx];
}

function buildFixedSentence(item, correctFixText) {
  const [spanStart, spanEnd] = getErrorSpan(item);
  return item.tokens
    .map((tok, i) => {
      if (i < spanStart || i > spanEnd) return tok;
      if (i === spanStart) return item.isDeleteFix ? '' : correctFixText;
      return '';
    })
    .filter(Boolean)
    .join(' ');
}

export default function SatzChirurg({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { lang, t, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);
  const [cases, setCases] = useState(() => shuffle(SURGEON_CASES[level] || SURGEON_CASES.B1));
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState('locate'); // locate | fix | solved
  const [wrongClicks, setWrongClicks] = useState([]);
  const [wrongFixIndices, setWrongFixIndices] = useState([]);
  const [focusTokenIdx, setFocusTokenIdx] = useState(null);
  const [hintShown, setHintShown] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [perfectCount, setPerfectCount] = useState(0);
  const [mistakeCases, setMistakeCases] = useState([]);
  const [finished, setFinished] = useState(false);

  const scoreRef = useRef(0);

  const startRound = useCallback(
    (customCases = null) => {
      const source = customCases || SURGEON_CASES[level] || SURGEON_CASES.B1;
      setCases(shuffle(source));
      setIdx(0);
      setPhase('locate');
      setWrongClicks([]);
      setWrongFixIndices([]);
      setFocusTokenIdx(null);
      setHintShown(false);
      scoreRef.current = 0;
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setPerfectCount(0);
      setMistakeCases([]);
      setFinished(false);
    },
    [level]
  );

  const current = cases[idx];
  const [spanStart, spanEnd] = getErrorSpan(current);

  // Shuffle stable option indices so switching language mid-case never invalidates wrong attempts
  const shuffledFixOrder = useMemo(() => {
    if (!current) return [];
    return shuffle(current.fixes.map((_, i) => i));
  }, [current]);

  const activeFixes = useMemo(() => {
    if (!current) return [];
    return lang === 'de' && current.fixesDe ? current.fixesDe : current.fixes;
  }, [current, lang]);

  const activeCorrectFix = current
    ? lang === 'de' && current.correctFixDe
      ? current.correctFixDe
      : current.correctFix
    : '';

  const correctFixIndex = useMemo(() => {
    if (!current) return -1;
    return current.fixes.indexOf(current.correctFix);
  }, [current]);

  const handleTokenClick = useCallback(
    (tokenIdx) => {
      if (phase !== 'locate' || !current) return;

      if (tokenIdx >= spanStart && tokenIdx <= spanEnd) {
        if (soundEnabled) playSuccessSound(1);
        setPhase('fix');
        setFocusTokenIdx(null);
      } else {
        if (!wrongClicks.includes(tokenIdx)) {
          setWrongClicks((prev) => [...prev, tokenIdx]);
          setStreak(0);
          onProgress?.({ correct: false });
          const fixedSentence = buildFixedSentence(current, current.correctFix);
          onMistake?.({
            id: `chirurg:${level}:${current.tokens.slice(0, 4).join('-')}`,
            prompt: `${current.tokens.join(' ')} (${current.grammarTag})`,
            promptDe: `${current.tokens.join(' ')} (${current.grammarTag})`,
            answer: fixedSentence,
            speakText: fixedSentence,
            rule: current.errorNote,
            ruleDe: current.errorNoteDe,
          });
        }
        if (soundEnabled) playErrorSound();
      }
    },
    [phase, current, spanStart, spanEnd, soundEnabled, wrongClicks, onProgress, onMistake, level]
  );

  const handleFixSelect = useCallback(
    (originalIdx) => {
      if (phase !== 'fix' || !current || wrongFixIndices.includes(originalIdx)) return;

      if (originalIdx === correctFixIndex) {
        const penalty = wrongClicks.length * 4 + wrongFixIndices.length * 5 + (hintShown ? 5 : 0);
        const isPerfect = wrongClicks.length === 0 && wrongFixIndices.length === 0 && !hintShown;
        const nextStreak = isPerfect ? streak + 1 : 0;
        const comboBonus = isPerfect ? Math.min(12, streak * 3) : 0;
        const earned = Math.max(10, 35 - penalty) + comboBonus;

        scoreRef.current += earned;
        setScore(scoreRef.current);
        setStreak(nextStreak);
        setMaxStreak((m) => Math.max(m, nextStreak));

        if (isPerfect) {
          setPerfectCount((c) => c + 1);
        } else {
          setMistakeCases((prev) => (prev.includes(current) ? prev : [...prev, current]));
        }

        onProgress?.({ correct: true, points: earned, combo: nextStreak });
        setPhase('solved');

        if (soundEnabled) {
          playSuccessSound(Math.max(2, nextStreak));
          speakGerman(buildFixedSentence(current, current.correctFix));
        }
      } else {
        setWrongFixIndices((prev) => [...prev, originalIdx]);
        setStreak(0);
        onProgress?.({ correct: false });
        const fixedSentence = buildFixedSentence(current, current.correctFix);
        onMistake?.({
          id: `chirurg:${level}:${current.tokens.slice(0, 4).join('-')}`,
          prompt: `${current.tokens.join(' ')} (${current.grammarTag})`,
          promptDe: `${current.tokens.join(' ')} (${current.grammarTag})`,
          answer: fixedSentence,
          speakText: fixedSentence,
          rule: current.errorNote,
          ruleDe: current.errorNoteDe,
        });
        if (soundEnabled) playErrorSound();
      }
    },
    [
      phase,
      current,
      wrongFixIndices,
      correctFixIndex,
      wrongClicks.length,
      hintShown,
      streak,
      onProgress,
      onMistake,
      level,
      soundEnabled,
    ]
  );

  const handleNext = useCallback(() => {
    if (idx + 1 >= cases.length) {
      setFinished(true);
      onRoundComplete?.({ score: scoreRef.current });
      if (soundEnabled) playVictorySound();
    } else {
      setIdx((i) => i + 1);
      setPhase('locate');
      setWrongClicks([]);
      setWrongFixIndices([]);
      setFocusTokenIdx(null);
      setHintShown(false);
    }
  }, [idx, cases.length, soundEnabled, onRoundComplete]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (finished || !current) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (phase === 'locate') {
        if (e.key.toLowerCase() === 'h' && current.grammarTag) {
          e.preventDefault();
          setHintShown(true);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setFocusTokenIdx((prev) => (prev === null ? 0 : (prev + 1) % current.tokens.length));
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setFocusTokenIdx((prev) =>
            prev === null ? current.tokens.length - 1 : (prev - 1 + current.tokens.length) % current.tokens.length
          );
        } else if (e.key === 'Enter' && focusTokenIdx !== null) {
          e.preventDefault();
          handleTokenClick(focusTokenIdx);
        }
      } else if (phase === 'fix' && ['1', '2', '3'].includes(e.key)) {
        const origIdx = shuffledFixOrder[Number(e.key) - 1];
        if (origIdx !== undefined) handleFixSelect(origIdx);
      } else if (phase === 'solved' && e.key === 'Enter') {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, current, phase, focusTokenIdx, shuffledFixOrder, handleTokenClick, handleFixSelect, handleNext]);

  if (finished) {
    const accuracy = cases.length > 0 ? Math.round((perfectCount / cases.length) * 100) : 100;

    return (
      <div className="glass-panel animate-pop" style={{ padding: '34px 26px', textAlign: 'center', maxWidth: 640, margin: '0 auto' }}>
        <div style={{ fontSize: '3rem', marginBottom: 10 }}>🩺</div>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.75rem' }}>{t('chirurg.finishedTitle')}</h2>
        <p style={{ color: 'var(--text-muted)', margin: '0 0 22px' }}>
          {t('chirurg.finishedSub', { level })} <strong style={{ color: '#38bdf8' }}>+{score} ⚡</strong>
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
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('chirurg.accuracyLabel')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 700, color: '#38bdf8', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <Target size={16} /> {accuracy}%
            </div>
          </div>
          <div style={{ padding: '12px 10px', borderRadius: 12, background: 'rgba(52, 211, 153, 0.08)', border: '1px solid rgba(52, 211, 153, 0.25)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('chirurg.perfectLabel')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 700, color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <Award size={16} /> {perfectCount}/{cases.length}
            </div>
          </div>
          <div style={{ padding: '12px 10px', borderRadius: 12, background: 'rgba(251, 191, 36, 0.08)', border: '1px solid rgba(251, 191, 36, 0.25)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('chirurg.maxStreakLabel')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 700, color: '#fbbf24', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <Flame size={16} /> {maxStreak}x
            </div>
          </div>
        </div>

        {/* Mistake review breakdown */}
        {mistakeCases.length === 0 ? (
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
            <CheckCircle2 size={17} /> {t('chirurg.noMistakes')}
          </div>
        ) : (
          <div style={{ textAlign: 'left', marginBottom: 22 }}>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#fbbf24', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertCircle size={15} /> {t('chirurg.mistakesTitle', { count: mistakeCases.length })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto', paddingRight: 4 }}>
              {mistakeCases.map((item, i) => {
                const [sStart, sEnd] = getErrorSpan(item);
                const badFragment = item.tokens.slice(sStart, sEnd + 1).join(' ');
                const fixedText = buildFixedSentence(item, item.correctFix);
                const fixLabel = item.isDeleteFix
                  ? t('chirurg.deletedTag')
                  : lang === 'de' && item.correctFixDe
                  ? item.correctFixDe
                  : item.correctFix;

                return (
                  <div
                    key={i}
                    style={{
                      padding: '10px 14px',
                      borderRadius: 12,
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.88rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                      <div style={{ fontWeight: 700, color: '#f8fafc' }}>«{fixedText}»</div>
                      <button
                        className="btn-ghost"
                        onClick={() => speakGerman(fixedText)}
                        style={{ padding: '4px 7px', flexShrink: 0 }}
                        aria-label={t('common.speak')}
                      >
                        <Volume2 size={13} color="#38bdf8" />
                      </button>
                    </div>
                    <div style={{ fontSize: '0.82rem', marginBottom: 3 }}>
                      <span style={{ color: '#fb7185', textDecoration: 'line-through' }}>{badFragment}</span>{' '}
                      <span style={{ color: 'var(--text-muted)' }}>→</span>{' '}
                      <strong style={{ color: '#34d399' }}>{fixLabel}</strong>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{pick(item, 'errorNote')}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          {mistakeCases.length > 0 && (
            <button className="btn-ghost" onClick={() => startRound(mistakeCases)}>
              <AlertCircle size={17} color="#fbbf24" /> {t('chirurg.practiceMistakes', { count: mistakeCases.length })}
            </button>
          )}
          <button className="btn-primary" onClick={() => startRound()}>
            <RotateCcw size={18} /> {t('chirurg.newSeries')}
          </button>
        </div>
      </div>
    );
  }

  if (!current) return null;

  const fixedSentenceText = buildFixedSentence(current, current.correctFix);
  const originalFragment = current.tokens.slice(spanStart, spanEnd + 1).join(' ');
  const progressPct = Math.round(((idx + (phase === 'solved' ? 1 : 0)) / cases.length) * 100);

  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
      {/* HUD */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 18px',
          marginBottom: 12,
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
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 11px',
              borderRadius: 99,
              background: phase === 'locate' ? 'rgba(251, 113, 133, 0.16)' : 'rgba(52, 211, 153, 0.16)',
              color: phase === 'locate' ? '#fb7185' : '#34d399',
              fontSize: '0.82rem',
              fontWeight: 700,
            }}
          >
            {phase === 'locate' ? (
              <>
                <Search size={14} /> {t('chirurg.step1')}
              </>
            ) : phase === 'fix' ? (
              <>
                <AlertCircle size={14} /> {t('chirurg.step2')}
              </>
            ) : (
              <>
                <CheckCircle2 size={14} /> {t('chirurg.solvedBadge')}
              </>
            )}
          </span>
          <span className="mono" style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {idx + 1} / {cases.length}
          </span>
          {streak >= 2 && (
            <span
              className="mono animate-pop"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '2px 8px',
                borderRadius: 999,
                background: 'rgba(251, 191, 36, 0.16)',
                color: '#fbbf24',
                fontSize: '0.78rem',
                fontWeight: 700,
              }}
            >
              <Flame size={13} /> {streak}x
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {phase === 'locate' && current.grammarTag && !hintShown && (
            <button
              className="btn-ghost desktop-only"
              onClick={() => setHintShown(true)}
              style={{ padding: '5px 11px', fontSize: '0.8rem' }}
            >
              <Lightbulb size={14} color="#fbbf24" /> {t('chirurg.hintBtn')}
            </button>
          )}
          <span className="mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
            ⚡ {score}
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div
        style={{
          height: 4,
          borderRadius: 99,
          background: 'rgba(255, 255, 255, 0.08)',
          overflow: 'hidden',
          marginBottom: 16,
        }}
      >
        <div
          style={{
            width: `${progressPct}%`,
            height: '100%',
            background: 'linear-gradient(90deg, #38bdf8, #34d399)',
            transition: 'width 0.3s ease',
          }}
        />
      </div>

      {/* Interactive Sentence */}
      <div className="glass-panel" style={{ padding: '26px 22px', marginBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 14,
          }}
        >
          {lang === 'uk' ? (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              {t('chirurg.translationLabel')} «{current.ua}»
            </div>
          ) : (
            <div />
          )}

          {(hintShown || phase === 'solved') && current.grammarTag && (
            <span
              className="animate-pop"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '3px 10px',
                borderRadius: 99,
                background: 'rgba(251, 191, 36, 0.14)',
                border: '1px solid rgba(251, 191, 36, 0.35)',
                color: '#fbbf24',
                fontSize: '0.76rem',
                fontWeight: 600,
              }}
            >
              <Lightbulb size={12} /> {t('chirurg.hintUsed')} {current.grammarTag}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {current.tokens.map((token, i) => {
            const isInSpan = i >= spanStart && i <= spanEnd;
            const isSpanHead = i === spanStart;
            const isWrongClick = wrongClicks.includes(i);
            const isKeyFocused = phase === 'locate' && focusTokenIdx === i;

            if (phase === 'solved' && isInSpan && !isSpanHead) {
              return null;
            }

            let bg = 'rgba(255, 255, 255, 0.06)';
            let border = 'rgba(255, 255, 255, 0.14)';
            let color = '#f8fafc';
            let displayText = token;

            if (phase === 'fix' && isInSpan) {
              bg = 'rgba(251, 191, 36, 0.2)';
              border = '#fbbf24';
              color = '#fbbf24';
            } else if (phase === 'solved' && isSpanHead) {
              bg = 'rgba(52, 211, 153, 0.2)';
              border = '#34d399';
              color = '#34d399';
              displayText = current.isDeleteFix ? t('chirurg.deletedTag') : activeCorrectFix;
            } else if (isWrongClick) {
              bg = 'rgba(251, 113, 133, 0.12)';
              border = 'rgba(251, 113, 133, 0.4)';
              color = '#94a3b8';
            } else if (isKeyFocused) {
              bg = 'rgba(56, 189, 248, 0.2)';
              border = '#38bdf8';
            }

            return (
              <button
                key={`${i}-${token}`}
                onClick={() => handleTokenClick(i)}
                disabled={phase !== 'locate'}
                className={isWrongClick ? 'animate-shake' : ''}
                style={{
                  padding: '9px 13px',
                  borderRadius: 11,
                  border: `1.5px solid ${border}`,
                  background: bg,
                  color,
                  fontSize: '1.12rem',
                  fontWeight: 700,
                  cursor: phase === 'locate' ? 'pointer' : 'default',
                  transition: 'transform 0.12s, background 0.15s, border-color 0.15s',
                  textDecoration: phase === 'solved' && isSpanHead && current.isDeleteFix ? 'line-through' : 'none',
                  boxShadow: isKeyFocused ? '0 0 0 2px rgba(56, 189, 248, 0.35)' : 'none',
                }}
              >
                {displayText}
              </button>
            );
          })}
        </div>

        {phase === 'locate' && (
          <>
            <div className="thumb-bar-hint" style={{ marginTop: 14, fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              {t('chirurg.keyboardTipLocate')}
            </div>
            {current.grammarTag && !hintShown && (
              <div className="thumb-bar mobile-only" style={{ marginTop: 14 }}>
                <button
                  className="btn-ghost"
                  onClick={() => setHintShown(true)}
                  style={{ flex: 1, fontSize: '0.84rem' }}
                >
                  <Lightbulb size={15} color="#fbbf24" /> {t('chirurg.hintBtn')}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Step 2: Fix Options */}
      {phase === 'fix' && (
        <div className="glass-panel animate-pop" style={{ padding: '18px 20px', marginBottom: 16 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 12,
            }}
          >
            <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              {t('chirurg.replacePrompt')} <strong style={{ color: '#fbbf24' }}>«{originalFragment}»</strong>?
            </div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('chirurg.keyboardTip')}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
            {shuffledFixOrder.map((origIdx, optionIdx) => {
              const fixText = activeFixes[origIdx] ?? current.fixes[origIdx];
              const isWrongAttempt = wrongFixIndices.includes(origIdx);
              return (
                <button
                  key={origIdx}
                  onClick={() => handleFixSelect(origIdx)}
                  disabled={isWrongAttempt}
                  className={isWrongAttempt ? 'animate-shake' : ''}
                  style={{
                    padding: '13px 16px',
                    borderRadius: 12,
                    border: `1.5px solid ${isWrongAttempt ? '#fb7185' : 'rgba(56, 189, 248, 0.4)'}`,
                    background: isWrongAttempt ? 'rgba(251, 113, 133, 0.16)' : 'rgba(56, 189, 248, 0.12)',
                    color: isWrongAttempt ? '#fca5a5' : '#fff',
                    fontSize: '1rem',
                    fontWeight: 700,
                    cursor: isWrongAttempt ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    opacity: isWrongAttempt ? 0.65 : 1,
                  }}
                >
                  <span
                    className="mono"
                    style={{
                      fontSize: '0.72rem',
                      padding: '2px 6px',
                      borderRadius: 6,
                      background: 'rgba(255,255,255,0.1)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {optionIdx + 1}
                  </span>
                  <span>{fixText}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Solved Feedback */}
      {phase === 'solved' && (
        <div
          className="glass-panel animate-pop"
          style={{
            padding: '16px 20px',
            borderColor: 'rgba(52, 211, 153, 0.45)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
              fontSize: '0.86rem',
              padding: '8px 12px',
              borderRadius: 10,
              background: 'rgba(255, 255, 255, 0.04)',
            }}
          >
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{t('chirurg.beforeAfter')}</span>
            <span style={{ color: '#fb7185', textDecoration: 'line-through', fontWeight: 600 }}>
              {originalFragment}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>→</span>
            <span style={{ color: '#34d399', fontWeight: 700 }}>
              {current.isDeleteFix ? t('chirurg.deletedTag') : activeCorrectFix}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 230, fontSize: '0.94rem' }}>
              <Sparkles size={18} color="#34d399" style={{ flexShrink: 0 }} />
              <span>{pick(current, 'errorNote')}</span>
            </div>
            <div className="thumb-bar" style={{ justifyContent: 'flex-end', flex: '1 1 auto' }}>
              <button className="btn-ghost" onClick={() => speakGerman(fixedSentenceText)}>
                <Volume2 size={16} color="#38bdf8" /> {t('common.speak')}
              </button>
              <button className="btn-primary" onClick={handleNext}>
                {idx + 1 >= cases.length ? t('common.complete') : t('common.next')} <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
