import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Atom,
  Lightbulb,
  Volume2,
  ArrowRight,
  RotateCcw,
  Sparkles,
  Flame,
  Layers,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { PREFIX_LAB_ITEMS } from '../../data/prefix';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman, stopSpeech } from '../../utils/sound';
import { shuffle } from '../../utils/shuffle';
import { useLanguage } from '../../i18n/useLanguage';

export default function PrefixLab({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { lang, t, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);
  const [items, setItems] = useState(() => shuffle(PREFIX_LAB_ITEMS[level] || PREFIX_LAB_ITEMS.B1));
  const [idx, setIdx] = useState(0);
  const [wrongPrefixes, setWrongPrefixes] = useState([]);
  const [showHint, setShowHint] = useState(false);
  const [solved, setSolved] = useState(false);
  const [separableGuess, setSeparableGuess] = useState(null); // null | 'correct' | 'wrong'
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [firstTryCount, setFirstTryCount] = useState(0);
  const [mistakeItems, setMistakeItems] = useState([]);
  const [finished, setFinished] = useState(false);

  const scoreRef = useRef(0);

  const startRound = useCallback(
    (customItems = null) => {
      const source =
        Array.isArray(customItems) && customItems.length > 0
          ? customItems
          : PREFIX_LAB_ITEMS[level] || PREFIX_LAB_ITEMS.B1;
      setItems(shuffle(source));
      setIdx(0);
      setWrongPrefixes([]);
      setShowHint(false);
      setSolved(false);
      setSeparableGuess(null);
      scoreRef.current = 0;
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setFirstTryCount(0);
      setMistakeItems([]);
      setFinished(false);
    },
    [level]
  );

  const current = items[idx];

  const shuffledPrefixes = useMemo(() => {
    if (!current) return [];
    return shuffle(current.prefixes);
  }, [current]);

  const handlePrefixClick = useCallback(
    (prefix) => {
      if (solved || !current || wrongPrefixes.includes(prefix)) return;

      if (prefix === current.answer) {
        const cleanFirstTry = wrongPrefixes.length === 0;
        const nextStreak = cleanFirstTry ? streak + 1 : 0;
        const comboBonus = cleanFirstTry ? Math.min(15, streak * 3) : 0;
        const earned = Math.max(15, 30 - wrongPrefixes.length * 5 - (showHint ? 5 : 0)) + comboBonus;

        scoreRef.current += earned;
        setScore(scoreRef.current);
        setStreak(nextStreak);
        setMaxStreak((m) => Math.max(m, nextStreak));
        if (cleanFirstTry) {
          setFirstTryCount((c) => c + 1);
        }
        onProgress?.({ correct: true, points: earned, combo: nextStreak });
        setSolved(true);

        if (soundEnabled) {
          playSuccessSound(Math.max(1, nextStreak));
          speakGerman(current.fullWord);
        }
      } else {
        setWrongPrefixes((prev) => [...prev, prefix]);
        setStreak(0);
        setMistakeItems((prev) =>
          prev.some((item) => item.fullWord === current.fullWord) ? prev : [...prev, current]
        );
        onProgress?.({ correct: false });
        onMistake?.({
          id: `prefix:${level}:${current.fullWord}`,
          prompt: `___ + ${current.base} → «${current.ua}»`,
          promptDe: `___ + ${current.base} → „${current.uaDe || current.ua}“`,
          answer: `${current.fullWord} (${current.praesens})`,
          speakText: current.example || current.fullWord,
          rule: `${current.prefixMeaning}. ${current.hint}`,
          ruleDe: `${current.prefixMeaningDe || current.prefixMeaning}. ${current.hintDe || current.hint}`,
        });
        if (soundEnabled) playErrorSound();
      }
    },
    [solved, current, wrongPrefixes, streak, showHint, onProgress, onMistake, level, soundEnabled]
  );

  const handleSeparableGuess = useCallback(
    (guessSeparable) => {
      if (!solved || !current || separableGuess !== null) return;
      const isRight = guessSeparable === Boolean(current.separable);
      setSeparableGuess(isRight ? 'correct' : 'wrong');

      if (isRight) {
        scoreRef.current += 10;
        setScore(scoreRef.current);
        // Bonus points without distorting core prefix attempt accuracy
        onProgress?.({ correct: true, points: 10, countAttempt: false });
        if (soundEnabled) playSuccessSound(Math.max(2, streak + 1));
      } else {
        if (soundEnabled) playErrorSound();
      }
    },
    [solved, current, separableGuess, onProgress, soundEnabled, streak]
  );

  const handleNext = useCallback(() => {
    if (idx + 1 >= items.length) {
      setFinished(true);
      onRoundComplete?.({ score: scoreRef.current });
      if (soundEnabled) playVictorySound();
    } else {
      setIdx((i) => i + 1);
      setWrongPrefixes([]);
      setShowHint(false);
      setSolved(false);
      setSeparableGuess(null);
    }
  }, [idx, items.length, soundEnabled, onRoundComplete]);

  useEffect(() => {
    if (finished || !current) return;

    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (!solved) {
        if (e.key >= '1' && e.key <= '6') {
          const choice = shuffledPrefixes[Number(e.key) - 1];
          if (choice) handlePrefixClick(choice);
        } else if (e.key === 'h' || e.key === 'H') {
          setShowHint(true);
        }
      } else {
        if (separableGuess === null) {
          if (e.key === 't' || e.key === 'T') {
            handleSeparableGuess(true);
            return;
          }
          if (e.key === 'u' || e.key === 'U') {
            handleSeparableGuess(false);
            return;
          }
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          handleNext();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, current, solved, shuffledPrefixes, separableGuess, handlePrefixClick, handleSeparableGuess, handleNext]);

  if (finished) {
    const accuracy = items.length > 0 ? Math.round((firstTryCount / items.length) * 100) : 0;

    return (
      <div className="glass-panel animate-pop" style={{ padding: '32px 28px', textAlign: 'center', maxWidth: 620, margin: '0 auto' }}>
        <div style={{ fontSize: '3rem', marginBottom: 10 }}>⚛️</div>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.75rem' }}>{t('prefix.finishedTitle')}</h2>
        <p style={{ color: 'var(--text-muted)', margin: '0 0 20px' }}>
          {t('prefix.finishedSub', { level })} <strong style={{ color: '#38bdf8' }}>+{score} ⚡</strong>
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: 12,
            marginBottom: mistakeItems.length > 0 ? 22 : 24,
          }}
        >
          <div style={{ padding: '12px 14px', borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('prefix.accuracyLabel')}</div>
            <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 800, color: '#34d399' }}>{accuracy}%</div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('prefix.maxStreakLabel')}</div>
            <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 800, color: '#fbbf24' }}>🔥 {maxStreak}</div>
          </div>
        </div>

        {mistakeItems.length > 0 && (
          <div
            style={{
              textAlign: 'left',
              padding: '14px 16px',
              borderRadius: 14,
              background: 'rgba(251, 113, 133, 0.07)',
              border: '1px solid rgba(251, 113, 133, 0.25)',
              marginBottom: 22,
            }}
          >
            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#fda4af', marginBottom: 10 }}>
              {t('prefix.mistakesTitle')}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {mistakeItems.map((item) => (
                <div
                  key={item.fullWord}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    fontSize: '0.9rem',
                  }}
                >
                  <div>
                    <strong style={{ color: '#f8fafc' }}>
                      {item.separable ? `${item.answer}·${item.base}` : item.fullWord}
                    </strong>{' '}
                    <span style={{ color: 'var(--text-muted)' }}>— {pick(item, 'ua')}</span>
                  </div>
                  <button
                    className="btn-ghost"
                    onClick={() => speakGerman(item.fullWord)}
                    style={{ padding: '4px 8px', flexShrink: 0 }}
                    aria-label={item.fullWord}
                  >
                    <Volume2 size={14} color="#38bdf8" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          {mistakeItems.length > 0 && (
            <button className="btn-ghost" onClick={() => startRound(mistakeItems)}>
              <RotateCcw size={16} /> {t('prefix.practiceMistakes', { count: mistakeItems.length })}
            </button>
          )}
          <button className="btn-primary" onClick={() => startRound()}>
            <RotateCcw size={18} /> {t('prefix.newExperiment')}
          </button>
        </div>
      </div>
    );
  }

  if (!current) return null;

  const progressPct = items.length > 0 ? Math.round(((idx + (solved ? 1 : 0)) / items.length) * 100) : 0;
  const typeTag = current.separable ? t('prefix.trennbarTag') : t('prefix.untrennbarTag');

  return (
    <div style={{ maxWidth: 800, margin: '0 auto' }}>
      {/* HUD */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 18px',
          marginBottom: 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Atom size={18} color="#f472b6" />
            <span className="mono" style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              {t('prefix.reactionCounter', { current: idx + 1, total: items.length })}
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
            {!solved && (
              <button
                className="btn-ghost desktop-only"
                onClick={() => setShowHint(true)}
                style={{ padding: '6px 10px', fontSize: '0.82rem' }}
              >
                <Lightbulb size={15} color="#fbbf24" /> {t('common.hint')}
              </button>
            )}
            <span className="mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
              ⚡ {score}
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div style={{ height: 5, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${progressPct}%`,
              background: 'linear-gradient(90deg, #f472b6, #38bdf8)',
              transition: 'width 0.3s ease',
            }}
          />
        </div>
      </div>

      {/* Reactor Core */}
      <div
        className="glass-panel"
        style={{
          padding: '28px 24px',
          marginBottom: 18,
          textAlign: 'center',
          background: solved
            ? 'radial-gradient(circle at 50% 50%, rgba(52, 211, 153, 0.16), rgba(15, 23, 42, 0.85))'
            : 'radial-gradient(circle at 50% 50%, rgba(244, 114, 182, 0.14), rgba(15, 23, 42, 0.85))',
          borderColor: solved ? 'rgba(52, 211, 153, 0.45)' : 'var(--border-subtle)',
        }}
      >
        <div style={{ fontSize: '0.82rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 8 }}>
          {t('prefix.promptLabel')}
        </div>
        <div style={{ fontSize: '1.32rem', fontWeight: 800, color: '#f8fafc', marginBottom: 22 }}>
          «{pick(current, 'ua')}»
        </div>

        {/* Formula Slot */}
        <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span
            className="mono"
            style={{
              padding: '10px 18px',
              borderRadius: 14,
              border: `2px dashed ${solved ? '#34d399' : '#f472b6'}`,
              background: solved ? 'rgba(52, 211, 153, 0.2)' : 'rgba(244, 114, 182, 0.15)',
              color: solved ? '#34d399' : '#f472b6',
              fontSize: '1.5rem',
              fontWeight: 800,
              minWidth: 92,
            }}
          >
            {solved ? current.answer : '???'}
          </span>
          <span style={{ fontSize: '1.5rem', color: 'var(--text-muted)', fontWeight: 700 }}>
            {solved ? (current.separable ? '·' : '') : '+'}
          </span>
          <span
            style={{
              padding: '10px 20px',
              borderRadius: 14,
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.18)',
              fontSize: '1.5rem',
              fontWeight: 800,
            }}
          >
            {current.base}
          </span>
        </div>

        {showHint && !solved && (
          <div className="animate-pop" style={{ marginTop: 14, fontSize: '0.9rem', color: '#fbbf24' }}>
            💡 {pick(current, 'hint')}
          </div>
        )}
      </div>

      {/* Prefix Capsules OR Lab Analysis */}
      {!solved ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(118px, 1fr))', gap: 12 }}>
            {shuffledPrefixes.map((prefix, i) => {
              const isWrong = wrongPrefixes.includes(prefix);
              return (
                <button
                  key={prefix}
                  onClick={() => handlePrefixClick(prefix)}
                  disabled={isWrong}
                  className={isWrong ? 'animate-shake' : ''}
                  style={{
                    position: 'relative',
                    padding: '16px 12px',
                    borderRadius: 16,
                    border: `1.5px solid ${isWrong ? 'rgba(251, 113, 133, 0.4)' : 'rgba(244, 114, 182, 0.45)'}`,
                    background: isWrong ? 'rgba(251, 113, 133, 0.1)' : 'rgba(244, 114, 182, 0.12)',
                    color: isWrong ? '#64748b' : '#fff',
                    fontSize: '1.15rem',
                    fontWeight: 800,
                    cursor: isWrong ? 'default' : 'pointer',
                    transition: 'transform 0.12s, background 0.15s',
                  }}
                >
                  <span
                    className="mono"
                    style={{
                      position: 'absolute',
                      top: 6,
                      left: 9,
                      fontSize: '0.68rem',
                      opacity: 0.45,
                      fontWeight: 600,
                    }}
                  >
                    {i + 1}
                  </span>
                  {prefix}-
                </button>
              );
            })}
          </div>
          <div className="thumb-bar-hint" style={{ textAlign: 'center', marginTop: 14, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {t('prefix.keyboardTip')}
          </div>
          <div className="thumb-bar mobile-only" style={{ marginTop: 14, justifyContent: 'center' }}>
            <button
              className="btn-ghost"
              onClick={() => setShowHint(true)}
              disabled={showHint}
              style={{ flex: 1, fontSize: '0.86rem' }}
            >
              <Lightbulb size={16} color="#fbbf24" /> {t('common.hint')}
            </button>
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Bonus Separable Check */}
          <div
            className="glass-panel animate-pop"
            style={{
              padding: '14px 18px',
              borderColor:
                separableGuess === 'correct'
                  ? 'rgba(52, 211, 153, 0.45)'
                  : separableGuess === 'wrong'
                    ? 'rgba(251, 191, 36, 0.45)'
                    : 'rgba(56, 189, 248, 0.35)',
              background: 'rgba(15, 23, 42, 0.72)',
            }}
          >
            {separableGuess === null ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <span style={{ fontSize: '0.92rem', fontWeight: 700, color: '#bae6fd' }}>
                  🧪 {t('prefix.separableQuestion')}
                </span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    className="btn-ghost"
                    onClick={() => handleSeparableGuess(true)}
                    style={{ padding: '7px 12px', fontSize: '0.85rem', borderColor: 'rgba(56, 189, 248, 0.35)' }}
                  >
                    <span className="mono" style={{ opacity: 0.6, marginRight: 6 }}>T</span>
                    {t('prefix.separableYes')}
                  </button>
                  <button
                    className="btn-ghost"
                    onClick={() => handleSeparableGuess(false)}
                    style={{ padding: '7px 12px', fontSize: '0.85rem', borderColor: 'rgba(244, 114, 182, 0.35)' }}
                  >
                    <span className="mono" style={{ opacity: 0.6, marginRight: 6 }}>U</span>
                    {t('prefix.separableNo')}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.92rem', fontWeight: 700 }}>
                {separableGuess === 'correct' ? (
                  <>
                    <CheckCircle2 size={17} color="#34d399" />
                    <span style={{ color: '#34d399' }}>
                      {t('prefix.separableCorrect', { prefix: current.answer, type: typeTag })} (+10 ⚡)
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle size={17} color="#fbbf24" />
                    <span style={{ color: '#fbbf24' }}>
                      {t('prefix.separableWrong', { prefix: current.answer, type: typeTag })}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Main Result & Grammar Card */}
          <div
            className="glass-panel animate-pop"
            style={{
              padding: '18px 22px',
              borderColor: 'rgba(52, 211, 153, 0.45)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginBottom: 14 }}>
              <div style={{ flex: 1, minWidth: 230 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                  <Sparkles size={17} color="#34d399" />
                  <strong style={{ fontSize: '1.15rem', color: '#34d399' }}>
                    {current.separable ? `${current.answer}·${current.base}` : current.fullWord}
                  </strong>
                  <span
                    style={{
                      fontSize: '0.74rem',
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: current.separable ? 'rgba(56, 189, 248, 0.16)' : 'rgba(244, 114, 182, 0.16)',
                      color: current.separable ? '#7dd3fc' : '#f9a8d4',
                      fontWeight: 700,
                    }}
                  >
                    {typeTag}
                  </span>
                </div>
                <div style={{ fontSize: '0.96rem', color: '#e2e8f0' }}>«{current.example}»</div>
              </div>

              <div className="desktop-only" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn-ghost" onClick={() => speakGerman(current.fullWord)}>
                  <Volume2 size={16} color="#34d399" /> {t('prefix.wordBtn')}
                </button>
                <button className="btn-ghost" onClick={() => speakGerman(current.example)}>
                  <Volume2 size={16} color="#38bdf8" /> {t('prefix.exampleBtn')}
                </button>
                <button className="btn-primary" onClick={handleNext}>
                  {idx + 1 >= items.length ? t('common.finish') : t('common.next')} <ArrowRight size={17} />
                </button>
              </div>
            </div>

            {/* Grammar Details */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: 10,
                paddingTop: 12,
                borderTop: '1px solid var(--border-subtle)',
                fontSize: '0.84rem',
              }}
            >
              <div style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.74rem', marginBottom: 2 }}>{t('prefix.praesensLabel')}</div>
                <div className="mono" style={{ color: '#f8fafc', fontWeight: 700 }}>{current.praesens}</div>
              </div>
              <div style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.74rem', marginBottom: 2 }}>{t('prefix.perfektLabel')}</div>
                <div className="mono" style={{ color: '#f8fafc', fontWeight: 700 }}>{current.perfekt}</div>
              </div>
              <div style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.74rem', marginBottom: 2 }}>Präfix</div>
                <div style={{ color: '#e2e8f0', fontWeight: 600 }}>{pick(current, 'prefixMeaning')}</div>
              </div>
            </div>

            {/* Root Family */}
            {Array.isArray(current.family) && current.family.length > 0 && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 8 }}>
                  <Layers size={14} color="#c084fc" />
                  <span>{t('prefix.familyTitle', { base: current.base })}</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {current.family.map((rel) => (
                    <button
                      key={rel.word}
                      onClick={() => speakGerman(rel.word)}
                      className="btn-ghost"
                      style={{
                        padding: '5px 10px',
                        fontSize: '0.8rem',
                        borderRadius: 10,
                        background: 'rgba(192, 132, 252, 0.08)',
                        borderColor: 'rgba(192, 132, 252, 0.28)',
                      }}
                    >
                      <strong style={{ color: '#e9d5ff' }}>{rel.word}</strong>
                      <span style={{ color: 'var(--text-muted)' }}>
                        · {lang === 'de' ? rel.meaningDe || rel.meaning : rel.meaning}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="thumb-bar mobile-only" style={{ justifyContent: 'space-between' }}>
            <button className="btn-ghost" onClick={() => speakGerman(current.fullWord)} style={{ fontSize: '0.82rem' }}>
              <Volume2 size={15} color="#34d399" /> {t('prefix.wordBtn')}
            </button>
            <button className="btn-ghost" onClick={() => speakGerman(current.example)} style={{ fontSize: '0.82rem' }}>
              <Volume2 size={15} color="#38bdf8" /> {t('prefix.exampleBtn')}
            </button>
            <button className="btn-primary" onClick={handleNext}>
              {idx + 1 >= items.length ? t('common.finish') : t('common.next')} <ArrowRight size={17} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
