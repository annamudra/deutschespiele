import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  FlaskConical,
  Lightbulb,
  Volume2,
  ArrowRight,
  RotateCcw,
  Sparkles,
  Flame,
  CheckCircle2,
  AlertCircle,
  Delete,
  Eye,
  Target,
  Award,
} from 'lucide-react';
import { WORT_ALCHEMIE_ITEMS } from '../../data/alchemie';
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

const ROUND_SIZE = 12;
const FUGEN_SET = new Set(['s', 'n', 'en', 'er', 'e']);

const ARTICLE_STYLES = {
  der: { color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)', border: 'rgba(56, 189, 248, 0.45)' },
  die: { color: '#c084fc', bg: 'rgba(192, 132, 252, 0.18)', border: 'rgba(192, 132, 252, 0.48)' },
  das: { color: '#34d399', bg: 'rgba(52, 211, 153, 0.16)', border: 'rgba(52, 211, 153, 0.45)' },
};

function buildDeck(pool, customItems = null) {
  if (Array.isArray(customItems) && customItems.length > 0) {
    return shuffle(customItems);
  }
  return shuffle(pool).slice(0, Math.min(ROUND_SIZE, pool.length));
}

function isFugeToken(token) {
  return FUGEN_SET.has(token);
}

function formatAtomLabel(token) {
  return isFugeToken(token) ? `-${token}-` : token;
}

export default function WortAlchemie({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { t, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);

  const pool = useMemo(() => WORT_ALCHEMIE_ITEMS[level] || WORT_ALCHEMIE_ITEMS.B1, [level]);

  const [items, setItems] = useState(() => buildDeck(pool));
  const [idx, setIdx] = useState(0);
  const [selectedPoolIndices, setSelectedPoolIndices] = useState([]);
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [revealedSolution, setRevealedSolution] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [solved, setSolved] = useState(false);
  const [articleGuess, setArticleGuess] = useState(null); // null | 'der' | 'die' | 'das'
  const [shakeTick, setShakeTick] = useState(0);

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [cleanCount, setCleanCount] = useState(0);
  const [bonusArticleCount, setBonusArticleCount] = useState(0);
  const [mistakeItems, setMistakeItems] = useState([]);
  const [lastPoints, setLastPoints] = useState(null);
  const [finished, setFinished] = useState(false);

  const scoreRef = useRef(0);
  const recordedMistakeRef = useRef(false);

  const current = items[idx] || null;

  const shuffledAtoms = useMemo(() => {
    if (!current) return [];
    const combined = [...current.parts, ...(current.decoys || [])].map((text, origIdx) => ({
      text,
      origIdx,
      isFuge: isFugeToken(text),
    }));
    return shuffle(combined);
  }, [current]);

  const selectedAtoms = useMemo(
    () => selectedPoolIndices.map((pIdx) => shuffledAtoms[pIdx]).filter(Boolean),
    [selectedPoolIndices, shuffledAtoms]
  );

  const previewWord = useMemo(() => {
    if (selectedAtoms.length === 0) return '';
    const joined = selectedAtoms.map((a) => a.text).join('');
    return joined.charAt(0).toUpperCase() + joined.slice(1).toLowerCase();
  }, [selectedAtoms]);

  const startRound = useCallback(
    (customItems = null) => {
      setItems(buildDeck(pool, customItems));
      setIdx(0);
      setSelectedPoolIndices([]);
      setWrongAttempts(0);
      setRevealedSolution(false);
      setShowHint(false);
      setSolved(false);
      setArticleGuess(null);
      setShakeTick(0);
      scoreRef.current = 0;
      recordedMistakeRef.current = false;
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setCleanCount(0);
      setBonusArticleCount(0);
      setMistakeItems([]);
      setLastPoints(null);
      setFinished(false);
      stopSpeech();
    },
    [pool]
  );

  const recordItemMistake = useCallback(() => {
    if (!current || recordedMistakeRef.current) return;
    recordedMistakeRef.current = true;
    setMistakeItems((prev) => (prev.some((m) => m.id === current.id) ? prev : [...prev, current]));
    onMistake?.({
      id: `alchemie:${level}:${current.id}`,
      prompt: `${current.ua} (${current.parts.map(formatAtomLabel).join(' + ')})`,
      promptDe: `${current.uaDe || current.ua}`,
      answer: `${current.article} ${current.word}`,
      speakText: current.example || `${current.article} ${current.word}`,
      rule: current.rule,
      ruleDe: current.ruleDe || current.rule,
    });
  }, [current, level, onMistake]);

  const handleAddAtom = useCallback(
    (poolIdx) => {
      if (solved || finished || !current) return;
      if (selectedPoolIndices.includes(poolIdx)) return;
      setSelectedPoolIndices((prev) => [...prev, poolIdx]);
      if (soundEnabled) playJumpSound(false);
    },
    [solved, finished, current, selectedPoolIndices, soundEnabled]
  );

  const handleRemoveAtom = useCallback(
    (slotIdx) => {
      if (solved || finished) return;
      setSelectedPoolIndices((prev) => prev.filter((_, i) => i !== slotIdx));
    },
    [solved, finished]
  );

  const handleClearReactor = useCallback(() => {
    if (solved || finished) return;
    setSelectedPoolIndices([]);
  }, [solved, finished]);

  const handleSynthesize = useCallback(() => {
    if (!current || solved || finished || selectedAtoms.length < 2) return;

    const candidate = selectedAtoms.map((a) => a.text).join('').toLowerCase();
    const target = current.word.toLowerCase();

    if (candidate === target) {
      const cleanFirstTry = wrongAttempts === 0 && !revealedSolution;
      const nextStreak = cleanFirstTry ? streak + 1 : 0;
      const comboBonus = cleanFirstTry ? Math.min(15, streak * 3) : 0;
      const penalty = wrongAttempts * 6 + (showHint ? 5 : 0);
      const earned = revealedSolution ? 0 : Math.max(12, 30 - penalty) + comboBonus;

      scoreRef.current += earned;
      setScore(scoreRef.current);
      setStreak(nextStreak);
      setMaxStreak((m) => Math.max(m, nextStreak));
      if (cleanFirstTry) {
        setCleanCount((c) => c + 1);
      }
      setLastPoints(earned > 0 ? earned : null);
      setSolved(true);

      if (!revealedSolution) {
        onProgress?.({ correct: true, points: earned, combo: nextStreak });
      }
      if (soundEnabled) {
        playSuccessSound(Math.max(1, nextStreak));
        speakGerman(current.word);
      }
    } else {
      setWrongAttempts((c) => c + 1);
      setStreak(0);
      setShakeTick((s) => s + 1);
      onProgress?.({ correct: false });
      recordItemMistake();
      if (soundEnabled) playErrorSound();
    }
  }, [
    current,
    solved,
    finished,
    selectedAtoms,
    wrongAttempts,
    revealedSolution,
    streak,
    showHint,
    onProgress,
    recordItemMistake,
    soundEnabled,
  ]);

  const handleRevealSolution = useCallback(() => {
    if (!current || solved || finished) return;
    const used = new Set();
    const orderedPoolIndices = [];
    for (const part of current.parts) {
      const foundIdx = shuffledAtoms.findIndex((a, pIdx) => a.text === part && !used.has(pIdx));
      if (foundIdx >= 0) {
        used.add(foundIdx);
        orderedPoolIndices.push(foundIdx);
      }
    }
    setSelectedPoolIndices(orderedPoolIndices);
    setRevealedSolution(true);
    setStreak(0);
    setSolved(true);
    setLastPoints(null);
    recordItemMistake();
    if (soundEnabled) speakGerman(current.word);
  }, [current, solved, finished, shuffledAtoms, recordItemMistake, soundEnabled]);

  const handleArticleGuess = useCallback(
    (guess) => {
      if (!solved || !current || articleGuess !== null) return;
      setArticleGuess(guess);
      const isRight = guess === current.article;
      if (isRight) {
        scoreRef.current += 10;
        setScore(scoreRef.current);
        setBonusArticleCount((c) => c + 1);
        onProgress?.({ correct: true, points: 10, countAttempt: false });
        if (soundEnabled) playSuccessSound(Math.max(2, streak + 1));
      } else {
        if (soundEnabled) playErrorSound();
      }
    },
    [solved, current, articleGuess, onProgress, soundEnabled, streak]
  );

  const handleNext = useCallback(() => {
    stopSpeech();
    if (idx + 1 >= items.length) {
      setFinished(true);
      onRoundComplete?.({ score: scoreRef.current });
      if (soundEnabled) playVictorySound();
    } else {
      setIdx((i) => i + 1);
      setSelectedPoolIndices([]);
      setWrongAttempts(0);
      setRevealedSolution(false);
      setShowHint(false);
      setSolved(false);
      setArticleGuess(null);
      setLastPoints(null);
      recordedMistakeRef.current = false;
    }
  }, [idx, items.length, onRoundComplete, soundEnabled]);

  const availablePoolIndices = useMemo(
    () =>
      shuffledAtoms
        .map((_, pIdx) => pIdx)
        .filter((pIdx) => !selectedPoolIndices.includes(pIdx)),
    [shuffledAtoms, selectedPoolIndices]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (finished || !current) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (!solved) {
        if (e.key.toLowerCase() === 'h') {
          e.preventDefault();
          setShowHint(true);
        } else if (e.key === 'Backspace' && selectedPoolIndices.length > 0) {
          e.preventDefault();
          handleRemoveAtom(selectedPoolIndices.length - 1);
        } else if (e.key === 'Escape' && selectedPoolIndices.length > 0) {
          e.preventDefault();
          handleClearReactor();
        } else if (/^[1-9]$/.test(e.key)) {
          const targetIdx = availablePoolIndices[Number(e.key) - 1];
          if (targetIdx !== undefined) {
            e.preventDefault();
            handleAddAtom(targetIdx);
          }
        } else if (e.key === 'Enter' && selectedPoolIndices.length >= 2) {
          e.preventDefault();
          handleSynthesize();
        }
      } else {
        if (articleGuess === null) {
          if (e.key === '1') {
            e.preventDefault();
            handleArticleGuess('der');
            return;
          }
          if (e.key === '2') {
            e.preventDefault();
            handleArticleGuess('die');
            return;
          }
          if (e.key === '3') {
            e.preventDefault();
            handleArticleGuess('das');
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
  }, [
    finished,
    current,
    solved,
    selectedPoolIndices.length,
    availablePoolIndices,
    articleGuess,
    handleRemoveAtom,
    handleClearReactor,
    handleAddAtom,
    handleSynthesize,
    handleArticleGuess,
    handleNext,
  ]);

  if (finished) {
    const accuracy = items.length > 0 ? Math.round((cleanCount / items.length) * 100) : 100;

    return (
      <div className="glass-panel animate-pop" style={{ padding: '34px 26px', textAlign: 'center', maxWidth: 660, margin: '0 auto' }}>
        <div style={{ fontSize: '3rem', marginBottom: 10 }}>⚗️</div>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.75rem' }}>{t('alchemie.finishedTitle')}</h2>
        <p style={{ color: 'var(--text-muted)', margin: '0 0 22px' }}>
          {t('alchemie.finishedSub', { level, count: items.length })}{' '}
          <strong style={{ color: '#c084fc' }}>+{score} ⚡</strong>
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
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('alchemie.accuracyLabel')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 700, color: '#c084fc', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <Target size={16} /> {accuracy}%
            </div>
          </div>
          <div style={{ padding: '12px 10px', borderRadius: 12, background: 'rgba(52, 211, 153, 0.08)', border: '1px solid rgba(52, 211, 153, 0.25)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('alchemie.articlesLabel')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 700, color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <Award size={16} /> {bonusArticleCount}/{items.length}
            </div>
          </div>
          <div style={{ padding: '12px 10px', borderRadius: 12, background: 'rgba(251, 191, 36, 0.08)', border: '1px solid rgba(251, 191, 36, 0.25)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('alchemie.maxStreakLabel')}</div>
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
            <CheckCircle2 size={17} /> {t('alchemie.noMistakes')}
          </div>
        ) : (
          <div style={{ textAlign: 'left', marginBottom: 22 }}>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#fbbf24', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertCircle size={15} /> {t('alchemie.mistakesTitle', { count: mistakeItems.length })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 250, overflowY: 'auto', paddingRight: 4 }}>
              {mistakeItems.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: '0.96rem' }}>
                      <span style={{ color: ARTICLE_STYLES[item.article]?.color }}>{item.article}</span> {item.word}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {item.parts.map(formatAtomLabel).join(' + ')} · {pick(item, 'ua')}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => speakGerman(`${item.article} ${item.word}`)}
                    style={{ padding: '4px 8px', flexShrink: 0 }}
                    aria-label={t('common.speak')}
                  >
                    <Volume2 size={14} color="#c084fc" />
                  </button>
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
              onClick={() => startRound(mistakeItems)}
              style={{ borderColor: 'rgba(251, 191, 36, 0.45)', color: '#fbbf24' }}
            >
              <RotateCcw size={16} /> {t('alchemie.retryMistakes', { count: mistakeItems.length })}
            </button>
          )}
          <button type="button" className="btn-primary" onClick={() => startRound()}>
            <RotateCcw size={16} /> {t('alchemie.newBatch')}
          </button>
        </div>
      </div>
    );
  }

  if (!current) return null;

  const progressPct = ((idx + (solved ? 1 : 0)) / items.length) * 100;
  const artStyle = ARTICLE_STYLES[current.article] || ARTICLE_STYLES.der;
  const hasFuge = current.parts.some(isFugeToken);

  return (
    <div style={{ maxWidth: 800, margin: '0 auto' }}>
      {/* HUD Bar */}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="mono" style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {t('alchemie.counter', { current: idx + 1, total: items.length })}
          </span>
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              padding: '3px 9px',
              borderRadius: 99,
              background: hasFuge ? 'rgba(251, 191, 36, 0.14)' : 'rgba(192, 132, 252, 0.14)',
              border: `1px solid ${hasFuge ? 'rgba(251, 191, 36, 0.35)' : 'rgba(192, 132, 252, 0.35)'}`,
              color: hasFuge ? '#fde68a' : '#e9d5ff',
            }}
          >
            {hasFuge ? t('alchemie.withFugeBadge', { count: current.parts.length }) : t('alchemie.partsBadge', { count: current.parts.length })}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
          <span className="mono" style={{ fontWeight: 800, color: '#c084fc', fontSize: '0.95rem' }}>
            +{score} ⚡
          </span>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ height: 5, borderRadius: 99, background: 'rgba(148, 163, 184, 0.14)', marginBottom: 16, overflow: 'hidden' }}>
        <div
          style={{
            width: `${progressPct}%`,
            height: '100%',
            background: 'linear-gradient(90deg, #c084fc, #34d399)',
            transition: 'width 0.3s ease',
          }}
        />
      </div>

      {/* Main Lab Card */}
      <div
        key={`${current.id}-${shakeTick}`}
        className={`glass-panel ${shakeTick > 0 && !solved ? 'animate-shake' : 'animate-pop'}`}
        style={{
          padding: '24px 22px',
          borderColor: solved
            ? 'rgba(52, 211, 153, 0.45)'
            : wrongAttempts > 0
              ? 'rgba(251, 113, 133, 0.4)'
              : 'rgba(192, 132, 252, 0.28)',
        }}
      >
        {/* Target Meaning */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 6 }}>
              {t('alchemie.promptLabel')}
            </div>
            <div style={{ fontSize: '1.28rem', fontWeight: 800, color: '#f8fafc', lineHeight: 1.4 }}>
              {pick(current, 'ua')}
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
              <Lightbulb size={15} color="#fbbf24" /> {showHint ? t('alchemie.hintShown') : t('alchemie.hintBtn')}
            </button>
          )}
        </div>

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

        {/* Reactor Fusion Chamber */}
        <div
          style={{
            padding: '18px 16px',
            borderRadius: 16,
            background: 'radial-gradient(circle at 50% 0%, rgba(192, 132, 252, 0.12), rgba(8, 13, 28, 0.8))',
            border: `1.5px solid ${solved ? 'rgba(52, 211, 153, 0.5)' : 'rgba(192, 132, 252, 0.32)'}`,
            marginBottom: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8 }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: solved ? '#6ee7b7' : '#e9d5ff', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <FlaskConical size={15} /> {solved ? t('alchemie.reactorDone') : t('alchemie.reactorTitle')}
            </span>
            {!solved && selectedPoolIndices.length > 0 && (
              <div className="desktop-only" style={{ display: 'inline-flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => handleRemoveAtom(selectedPoolIndices.length - 1)}
                  style={{ padding: '4px 9px', fontSize: '0.75rem' }}
                >
                  <Delete size={13} /> {t('alchemie.undoBtn')}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={handleClearReactor}
                  style={{ padding: '4px 9px', fontSize: '0.75rem' }}
                >
                  <RotateCcw size={12} /> {t('common.reset')}
                </button>
              </div>
            )}
          </div>

          {/* Slots */}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, minHeight: 48, marginBottom: 12 }}>
            {selectedAtoms.length === 0 ? (
              <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                {t('alchemie.emptyReactor')}
              </span>
            ) : (
              selectedAtoms.map((atom, sIdx) => (
                <div key={`slot-${sIdx}-${atom.origIdx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  {sIdx > 0 && <span style={{ color: '#94a3b8', fontWeight: 800 }}>+</span>}
                  <button
                    type="button"
                    disabled={solved}
                    onClick={() => handleRemoveAtom(sIdx)}
                    className="animate-pop"
                    style={{
                      padding: atom.isFuge ? '7px 11px' : '8px 14px',
                      borderRadius: 11,
                      border: `1.5px solid ${
                        solved
                          ? '#34d399'
                          : atom.isFuge
                            ? 'rgba(251, 191, 36, 0.65)'
                            : 'rgba(192, 132, 252, 0.6)'
                      }`,
                      background: solved
                        ? 'rgba(52, 211, 153, 0.16)'
                        : atom.isFuge
                          ? 'rgba(251, 191, 36, 0.14)'
                          : 'rgba(192, 132, 252, 0.16)',
                      color: solved ? '#6ee7b7' : atom.isFuge ? '#fde68a' : '#f8fafc',
                      fontWeight: 800,
                      fontSize: atom.isFuge ? '0.9rem' : '1rem',
                      cursor: solved ? 'default' : 'pointer',
                    }}
                  >
                    {formatAtomLabel(atom.text)}
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Live compound preview */}
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 12,
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{t('alchemie.resultLabel')}</span>
              {solved ? (
                <span style={{ fontSize: '1.25rem', fontWeight: 900, color: '#f8fafc' }}>
                  {articleGuess !== null && (
                    <span
                      style={{
                        padding: '2px 9px',
                        borderRadius: 8,
                        marginRight: 7,
                        background: artStyle.bg,
                        border: `1px solid ${artStyle.border}`,
                        color: artStyle.color,
                        fontSize: '1rem',
                      }}
                    >
                      {current.article}
                    </span>
                  )}
                  {current.word}
                </span>
              ) : (
                <span className="mono" style={{ fontSize: '1.08rem', fontWeight: 700, color: previewWord ? '#e9d5ff' : 'var(--text-muted)' }}>
                  {previewWord || '…'}
                </span>
              )}
            </div>

            {solved && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => speakGerman(`${current.article} ${current.word}`)}
                style={{ padding: '5px 10px', fontSize: '0.8rem' }}
              >
                <Volume2 size={15} color="#c084fc" /> {t('alchemie.wordBtn')}
              </button>
            )}
          </div>
        </div>

        {/* Wrong attempt banner */}
        {!solved && wrongAttempts > 0 && (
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
              {t('alchemie.wrongFormula')}
            </span>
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
              <Eye size={13} /> {t('alchemie.showSolutionBtn')}
            </button>
          </div>
        )}

        {/* Atom Shelf OR Solved Bonus & Explanation */}
        {!solved ? (
          <>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 10 }}>
                {t('alchemie.shelfLabel')}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 9 }}>
                {shuffledAtoms.map((atom, poolIdx) => {
                  const isUsed = selectedPoolIndices.includes(poolIdx);
                  const shortcutPos = availablePoolIndices.indexOf(poolIdx);
                  const shortcutNum = shortcutPos >= 0 && shortcutPos < 9 ? shortcutPos + 1 : null;

                  return (
                    <button
                      key={`${atom.origIdx}-${atom.text}`}
                      type="button"
                      disabled={isUsed}
                      onClick={() => handleAddAtom(poolIdx)}
                      style={{
                        padding: atom.isFuge ? '9px 13px' : '10px 15px',
                        borderRadius: 12,
                        border: `1px solid ${
                          isUsed
                            ? 'rgba(255,255,255,0.06)'
                            : atom.isFuge
                              ? 'rgba(251, 191, 36, 0.45)'
                              : 'rgba(192, 132, 252, 0.35)'
                        }`,
                        background: isUsed
                          ? 'rgba(255,255,255,0.02)'
                          : atom.isFuge
                            ? 'rgba(251, 191, 36, 0.1)'
                            : 'rgba(25, 35, 65, 0.88)',
                        color: isUsed ? 'rgba(148, 163, 184, 0.25)' : atom.isFuge ? '#fde68a' : '#f8fafc',
                        fontWeight: 700,
                        fontSize: '0.96rem',
                        cursor: isUsed ? 'default' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 7,
                        opacity: isUsed ? 0.35 : 1,
                        transition: 'all 0.14s ease',
                      }}
                    >
                      {shortcutNum && (
                        <span
                          className="mono"
                          style={{
                            fontSize: '0.7rem',
                            padding: '1px 5px',
                            borderRadius: 5,
                            background: atom.isFuge ? 'rgba(251, 191, 36, 0.18)' : 'rgba(192, 132, 252, 0.18)',
                            color: atom.isFuge ? '#fde68a' : '#e9d5ff',
                          }}
                        >
                          {shortcutNum}
                        </span>
                      )}
                      <span>{formatAtomLabel(atom.text)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="thumb-bar thumb-bar--inline" style={{ justifyContent: 'space-between' }}>
              <span className="thumb-bar-hint" style={{ fontSize: '0.77rem', color: 'var(--text-muted)' }}>
                {t('alchemie.keyboardTip')}
              </span>
              <div className="mobile-only" style={{ width: '100%', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => handleRemoveAtom(selectedPoolIndices.length - 1)}
                  disabled={selectedPoolIndices.length === 0}
                  style={{ flex: 1, fontSize: '0.78rem' }}
                >
                  <Delete size={14} /> {t('alchemie.undoBtn')}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={handleClearReactor}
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
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={handleSynthesize}
                disabled={selectedAtoms.length < 2}
                style={{
                  background: selectedAtoms.length >= 2 ? 'linear-gradient(135deg, #c084fc, #34d399)' : undefined,
                }}
              >
                <Sparkles size={16} /> {t('alchemie.synthesizeBtn')}
              </button>
            </div>
          </>
        ) : (
          <div className="animate-pop">
            {/* Bonus Article Question */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 14,
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.1)',
                marginBottom: 14,
              }}
            >
              {articleGuess === null ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#fde68a' }}>
                    ⚡ {t('alchemie.articleBonusQuestion')}
                  </span>
                  <div style={{ display: 'inline-flex', gap: 8 }}>
                    {(['der', 'die', 'das']).map((art, i) => {
                      const st = ARTICLE_STYLES[art];
                      return (
                        <button
                          key={art}
                          type="button"
                          onClick={() => handleArticleGuess(art)}
                          style={{
                            minHeight: 44,
                            padding: '8px 14px',
                            borderRadius: 10,
                            border: `1.5px solid ${st.border}`,
                            background: st.bg,
                            color: st.color,
                            fontWeight: 800,
                            fontSize: '0.9rem',
                            cursor: 'pointer',
                          }}
                        >
                          <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.75, marginRight: 5 }}>
                            {i + 1}
                          </span>
                          {art}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <span
                    style={{
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      color: articleGuess === current.article ? '#34d399' : '#fda4af',
                    }}
                  >
                    {articleGuess === current.article
                      ? t('alchemie.articleBonusRight', { grundwort: current.grundwort })
                      : t('alchemie.articleBonusWrong', { article: current.article, grundwort: current.grundwort })}
                  </span>
                </div>
              )}
            </div>

            {/* Rule + Example */}
            <div
              style={{
                padding: '15px 16px',
                borderRadius: 14,
                background: revealedSolution ? 'rgba(251, 191, 36, 0.08)' : 'rgba(52, 211, 153, 0.09)',
                border: `1px solid ${revealedSolution ? 'rgba(251, 191, 36, 0.3)' : 'rgba(52, 211, 153, 0.35)'}`,
                marginBottom: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CheckCircle2 size={17} color={revealedSolution ? '#fbbf24' : '#34d399'} />
                  <strong style={{ color: revealedSolution ? '#fde68a' : '#6ee7b7', fontSize: '0.94rem' }}>
                    {revealedSolution ? t('alchemie.solutionShownBadge') : t('alchemie.synthesizedBadge')}
                  </strong>
                  {lastPoints !== null && (
                    <span className="mono" style={{ fontSize: '0.82rem', fontWeight: 800, color: '#c084fc' }}>
                      +{lastPoints} ⚡
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  className="btn-ghost desktop-only"
                  onClick={() => speakGerman(current.example)}
                  style={{ padding: '5px 10px', fontSize: '0.8rem' }}
                >
                  <Volume2 size={15} color="#34d399" /> {t('alchemie.exampleBtn')}
                </button>
              </div>

              <div style={{ fontSize: '0.92rem', color: '#f8fafc', fontStyle: 'italic', marginBottom: 6 }}>
                „{current.example}“
              </div>
              <div style={{ fontSize: '0.88rem', color: '#cbd5e1', lineHeight: 1.5 }}>
                {pick(current, 'rule')}
              </div>
            </div>

            <div className="thumb-bar" style={{ justifyContent: 'space-between' }}>
              <span className="thumb-bar-hint" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {t('alchemie.nextHint')}
              </span>
              <button
                type="button"
                className="btn-ghost mobile-only"
                onClick={() => speakGerman(current.example)}
                style={{ fontSize: '0.82rem' }}
              >
                <Volume2 size={15} color="#34d399" /> {t('alchemie.exampleBtn')}
              </button>
              <button type="button" className="btn-primary" onClick={handleNext}>
                {idx + 1 >= items.length ? t('common.results') : t('common.next')} <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
