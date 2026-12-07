import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Shuffle,
  Lightbulb,
  Volume2,
  RotateCcw,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Sparkles,
  Zap,
  Flame,
  Heart,
  Eraser,
} from 'lucide-react';
import { WORT_GRID_PUZZLES } from '../../data/wortGrid';
import {
  playSuccessSound,
  playErrorSound,
  playVictorySound,
  speakGerman,
  stopSpeech,
} from '../../utils/sound';
import { shuffle } from '../../utils/shuffle';
import { safeGetItem, safeSetItem } from '../../utils/storage';
import { useLanguage } from '../../i18n/useLanguage';

const WORTGRID_STORAGE_KEY = 'da_wortgrid_done';

function loadCompletedGridIds(level) {
  try {
    const raw = safeGetItem(WORTGRID_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.[level]) ? parsed[level] : [];
  } catch {
    return [];
  }
}

function saveCompletedGridIds(level, ids) {
  try {
    const raw = safeGetItem(WORTGRID_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const next = { ...(parsed && typeof parsed === 'object' ? parsed : {}), [level]: ids };
    safeSetItem(WORTGRID_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

const MAX_MISTAKES = 4;
const MAX_HINTS = 2;

const DIFFICULTY_STYLES = {
  1: { color: '#34d399', bg: 'rgba(52, 211, 153, 0.16)', border: 'rgba(52, 211, 153, 0.45)' },
  2: { color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)', border: 'rgba(56, 189, 248, 0.45)' },
  3: { color: '#c084fc', bg: 'rgba(192, 132, 252, 0.17)', border: 'rgba(192, 132, 252, 0.45)' },
  4: { color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.16)', border: 'rgba(251, 191, 36, 0.45)' },
};

function buildTilesForPuzzle(puzzle) {
  const flat = puzzle.groups.flatMap((g) =>
    g.words.map((word) => ({
      word,
      groupId: g.id,
      difficulty: g.difficulty,
    }))
  );
  return shuffle(flat);
}

export default function WortGrid({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { t, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);
  const puzzles = useMemo(() => WORT_GRID_PUZZLES[level] || WORT_GRID_PUZZLES.B1, [level]);

  const [completedIds, setCompletedIds] = useState(() => loadCompletedGridIds(level));
  const [puzzleIdx, setPuzzleIdx] = useState(() => {
    const done = loadCompletedGridIds(level);
    const firstOpen = puzzles.findIndex((p) => !done.includes(p.id));
    return firstOpen >= 0 ? firstOpen : 0;
  });
  const puzzle = puzzles[puzzleIdx] || puzzles[0];

  const [tiles, setTiles] = useState(() => buildTilesForPuzzle(puzzle));
  const [selected, setSelected] = useState([]);
  const [solvedGroups, setSolvedGroups] = useState([]);
  const [mistakesLeft, setMistakesLeft] = useState(MAX_MISTAKES);
  const [triedCombos, setTriedCombos] = useState([]);
  const [hintsLeft, setHintsLeft] = useState(MAX_HINTS);
  const [hintedGroupId, setHintedGroupId] = useState(null);
  const [hintedWords, setHintedWords] = useState([]);
  const [status, setStatus] = useState('playing'); // 'playing' | 'won' | 'lost'
  const [toast, setToast] = useState(null); // { type: 'info' | 'warn' | 'error' | 'success', text }
  const [shakeTick, setShakeTick] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    saveCompletedGridIds(level, completedIds);
  }, [level, completedIds]);

  const scoreRef = useRef(0);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((type, text) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ type, text });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const loadPuzzle = useCallback(
    (targetIdx) => {
      stopSpeech();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      const nextPuzzle = puzzles[targetIdx] || puzzles[0];
      setPuzzleIdx(targetIdx);
      setTiles(buildTilesForPuzzle(nextPuzzle));
      setSelected([]);
      setSolvedGroups([]);
      setMistakesLeft(MAX_MISTAKES);
      setTriedCombos([]);
      setHintsLeft(MAX_HINTS);
      setHintedGroupId(null);
      setHintedWords([]);
      setStatus('playing');
      setToast(null);
      setShakeTick(0);
      scoreRef.current = 0;
      setScore(0);
      setStreak(0);
    },
    [puzzles]
  );

  const solvedIds = useMemo(() => new Set(solvedGroups.map((g) => g.id)), [solvedGroups]);

  const remainingTiles = useMemo(
    () => tiles.filter((tile) => !solvedIds.has(tile.groupId)),
    [tiles, solvedIds]
  );

  const revealedMissedGroups = useMemo(() => {
    if (status !== 'lost') return [];
    return puzzle.groups
      .filter((g) => !solvedIds.has(g.id))
      .sort((a, b) => a.difficulty - b.difficulty);
  }, [status, puzzle, solvedIds]);

  const handleToggleTile = useCallback(
    (word) => {
      if (status !== 'playing') return;
      setSelected((prev) => {
        if (prev.includes(word)) {
          return prev.filter((w) => w !== word);
        }
        if (prev.length >= 4) return prev;
        return [...prev, word];
      });
    },
    [status]
  );

  const handleShuffle = useCallback(() => {
    if (status !== 'playing') return;
    setTiles((prev) => shuffle(prev));
  }, [status]);

  const handleClearSelection = useCallback(() => {
    if (status !== 'playing') return;
    setSelected([]);
  }, [status]);

  const handleUseHint = useCallback(() => {
    if (status !== 'playing' || hintsLeft <= 0) return;

    const unsolved = puzzle.groups
      .filter((g) => !solvedIds.has(g.id))
      .sort((a, b) => a.difficulty - b.difficulty);
    if (unsolved.length === 0) return;

    // Continue hinting the same unsolved group if possible so the pair makes a real clue
    const targetGroup =
      unsolved.find((g) => g.id === hintedGroupId) || unsolved[0];

    const availableWords = targetGroup.words.filter((w) => !hintedWords.includes(w));
    if (availableWords.length === 0) return;

    const nextWord = availableWords[0];
    setHintedGroupId(targetGroup.id);
    setHintedWords((prev) => [...prev, nextWord]);
    setHintsLeft((h) => h - 1);
    showToast('info', t('grid.hintToast'));
  }, [status, hintsLeft, puzzle, solvedIds, hintedGroupId, hintedWords, showToast, t]);

  const handleSubmit = useCallback(() => {
    if (status !== 'playing' || selected.length !== 4) return;

    const comboKey = [...selected].sort().join('|');
    if (triedCombos.includes(comboKey)) {
      setShakeTick((n) => n + 1);
      showToast('warn', t('grid.alreadyTried'));
      return;
    }

    const selectedTiles = remainingTiles.filter((tile) => selected.includes(tile.word));
    const counts = {};
    for (const tile of selectedTiles) {
      counts[tile.groupId] = (counts[tile.groupId] || 0) + 1;
    }

    const entries = Object.entries(counts);
    const [topGroupId, topCount] = entries.sort((a, b) => b[1] - a[1])[0] || [];

    if (topCount === 4) {
      const matchedGroup = puzzle.groups.find((g) => g.id === topGroupId);
      if (!matchedGroup) return;

      const nextSolved = [...solvedGroups, matchedGroup];
      const usedHintOnGroup = hintedGroupId === matchedGroup.id;
      const nextStreak = streak + 1;
      const earned = Math.max(
        20,
        35 + matchedGroup.difficulty * 10 - (usedHintOnGroup ? 10 : 0) + (nextStreak - 1) * 5
      );

      scoreRef.current += earned;
      setScore(scoreRef.current);
      setStreak(nextStreak);
      setSolvedGroups(nextSolved);
      setSelected([]);
      if (usedHintOnGroup) {
        setHintedGroupId(null);
        setHintedWords([]);
      }

      onProgress?.({ correct: true, points: earned, combo: nextStreak });

      if (nextSolved.length === 4) {
        const lifeBonus = mistakesLeft * 15;
        if (lifeBonus > 0) {
          scoreRef.current += lifeBonus;
          setScore(scoreRef.current);
          onProgress?.({ correct: true, points: lifeBonus, countAttempt: false });
        }
        setStatus('won');
        setCompletedIds((prev) => (prev.includes(puzzle.id) ? prev : [...prev, puzzle.id]));
        onRoundComplete?.({ score: scoreRef.current });
        showToast('success', t('grid.wonToast', { score: scoreRef.current }));
        if (soundEnabled) playVictorySound();
      } else {
        showToast('success', t('grid.groupFoundToast', { title: pick(matchedGroup, 'title'), points: earned }));
        if (soundEnabled) playSuccessSound(nextStreak);
      }
      return;
    }

    // Wrong guess
    setTriedCombos((prev) => [...prev, comboKey]);
    const nextMistakes = mistakesLeft - 1;
    setMistakesLeft(nextMistakes);
    setStreak(0);
    setShakeTick((n) => n + 1);
    onProgress?.({ correct: false });
    if (soundEnabled) playErrorSound();

    if (nextMistakes <= 0) {
      setStatus('lost');
      setSelected([]);
      const missed = puzzle.groups.filter((g) => !solvedIds.has(g.id));
      for (const g of missed) {
        onMistake?.({
          id: `grid:${level}:${g.id}`,
          prompt: `4×4: ${g.title}`,
          promptDe: `4×4: ${g.titleDe || g.title}`,
          answer: g.words.join(' · '),
          speakText: g.words.join(', '),
          rule: g.note,
          ruleDe: g.noteDe || g.note,
        });
      }
      onRoundComplete?.({ score: scoreRef.current });
      showToast('error', t('grid.lostToast'));
    } else if (topCount === 3) {
      showToast('warn', t('grid.oneAway'));
    } else {
      showToast('error', t('grid.wrongGroup'));
    }
  }, [
    status,
    selected,
    triedCombos,
    remainingTiles,
    puzzle,
    solvedGroups,
    hintedGroupId,
    streak,
    mistakesLeft,
    onProgress,
    onRoundComplete,
    onMistake,
    level,
    solvedIds,
    soundEnabled,
    showToast,
    t,
    pick,
  ]);

  const handleNextPuzzle = useCallback(() => {
    const nextIdx = (puzzleIdx + 1) % puzzles.length;
    loadPuzzle(nextIdx);
  }, [puzzleIdx, puzzles.length, loadPuzzle]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const key = e.key.toLowerCase();
      if (status !== 'playing') {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleNextPuzzle();
        }
        return;
      }
      if (e.key === 'Enter' && selected.length === 4) {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClearSelection();
      } else if (key === 's') {
        e.preventDefault();
        handleShuffle();
      } else if (key === 'h') {
        e.preventDefault();
        handleUseHint();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, selected.length, handleSubmit, handleClearSelection, handleShuffle, handleUseHint, handleNextPuzzle]);

  const renderGroupBanner = (group, isMissed = false) => {
    const st = DIFFICULTY_STYLES[group.difficulty] || DIFFICULTY_STYLES[1];
    return (
      <div
        key={group.id}
        className="animate-pop"
        style={{
          padding: '14px 18px',
          borderRadius: 14,
          background: isMissed ? 'rgba(30, 41, 59, 0.72)' : st.bg,
          border: `1px solid ${isMissed ? 'rgba(148, 163, 184, 0.35)' : st.border}`,
          marginBottom: 10,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            marginBottom: 6,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span
              style={{
                fontWeight: 800,
                fontSize: '0.96rem',
                color: st.color,
              }}
            >
              {pick(group, 'title')}
            </span>
            <span
              className="mono"
              style={{
                fontSize: '0.7rem',
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: 99,
                background: `${st.color}22`,
                color: st.color,
              }}
            >
              {t(`grid.diff${group.difficulty}`)}
            </span>
            {isMissed && (
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 99,
                  background: 'rgba(251, 113, 133, 0.16)',
                  color: '#fda4af',
                }}
              >
                {t('grid.missedTag')}
              </span>
            )}
          </div>

          <button
            type="button"
            className="btn-ghost"
            onClick={() => speakGerman(group.words.join(', '))}
            style={{ padding: '4px 10px', fontSize: '0.76rem' }}
          >
            <Volume2 size={14} /> {t('common.listen')}
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 6,
            marginBottom: 7,
          }}
        >
          {group.words.map((w) => (
            <span
              key={w}
              style={{
                fontSize: '0.86rem',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: 8,
                background: 'rgba(10, 15, 30, 0.52)',
                border: `1px solid ${st.color}38`,
                color: 'var(--text-main)',
              }}
            >
              {w}
            </span>
          ))}
        </div>

        <div style={{ fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.45 }}>
          {pick(group, 'note')}
        </div>
      </div>
    );
  };

  return (
    <div style={{ maxWidth: 780, margin: '0 auto' }}>
      {/* Top HUD Bar */}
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
        {/* Puzzle Selector Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 700, marginRight: 4 }}>
            {t('grid.puzzleLabel')}
          </span>
          {puzzles.map((p, i) => {
            const active = i === puzzleIdx;
            const done = completedIds.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => loadPuzzle(i)}
                className="mono"
                style={{
                  width: 32,
                  height: 30,
                  borderRadius: 9,
                  border: active
                    ? '1px solid #22d3ee'
                    : done
                    ? '1px solid rgba(52, 211, 153, 0.45)'
                    : '1px solid var(--border-subtle)',
                  background: active
                    ? '#22d3ee'
                    : done
                    ? 'rgba(52, 211, 153, 0.16)'
                    : 'rgba(10, 15, 30, 0.6)',
                  color: active ? '#06101f' : done ? '#34d399' : 'var(--text-muted)',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  transition: 'all 0.16s ease',
                }}
              >
                {done && !active ? '✓' : i + 1}
              </button>
            );
          })}
        </div>

        {/* Lives, Streak, Score */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} title={t('grid.livesLabel')}>
            {Array.from({ length: MAX_MISTAKES }).map((_, i) => {
              const alive = i < mistakesLeft;
              return (
                <Heart
                  key={i}
                  size={16}
                  color={alive ? '#fb7185' : 'rgba(148, 163, 184, 0.3)'}
                  fill={alive ? '#fb7185' : 'transparent'}
                />
              );
            })}
          </div>

          {streak >= 2 && (
            <span
              className="mono animate-pop"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: '0.82rem',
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
        </div>
      </div>

      {/* Toast Notification Slot */}
      <div style={{ minHeight: 40, marginBottom: 10, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        {toast ? (
          <div
            className="animate-pop"
            style={{
              padding: '7px 16px',
              borderRadius: 99,
              fontSize: '0.86rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              background:
                toast.type === 'success'
                  ? 'rgba(52, 211, 153, 0.18)'
                  : toast.type === 'warn'
                  ? 'rgba(251, 191, 36, 0.2)'
                  : toast.type === 'error'
                  ? 'rgba(251, 113, 133, 0.2)'
                  : 'rgba(56, 189, 248, 0.18)',
              color:
                toast.type === 'success'
                  ? '#34d399'
                  : toast.type === 'warn'
                  ? '#fde68a'
                  : toast.type === 'error'
                  ? '#fda4af'
                  : '#7dd3fc',
              border: `1px solid ${
                toast.type === 'success'
                  ? 'rgba(52, 211, 153, 0.45)'
                  : toast.type === 'warn'
                  ? 'rgba(251, 191, 36, 0.45)'
                  : toast.type === 'error'
                  ? 'rgba(251, 113, 133, 0.45)'
                  : 'rgba(56, 189, 248, 0.45)'
              }`,
            }}
          >
            {toast.type === 'success' && <CheckCircle2 size={15} />}
            {toast.type === 'error' && <XCircle size={15} />}
            {toast.type === 'warn' && <Sparkles size={15} />}
            {toast.type === 'info' && <Lightbulb size={15} />}
            <span>{toast.text}</span>
          </div>
        ) : (
          <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)', textAlign: 'center' }}>
            {status === 'playing'
              ? t('grid.instruction', { selected: selected.length })
              : status === 'won'
              ? t('grid.wonSub', { score })
              : t('grid.lostSub')}
          </div>
        )}
      </div>

      {/* Main Board */}
      <div className="glass-panel" style={{ padding: '20px 18px' }}>
        {/* Solved Group Banners */}
        {solvedGroups.map((group) => renderGroupBanner(group, false))}

        {/* Remaining 4x4 Grid */}
        {status === 'playing' && remainingTiles.length > 0 && (
          <div
            key={`grid-shake-${shakeTick}`}
            className={`wort-grid-board ${shakeTick > 0 ? 'animate-shake' : ''}`}
          >
            {remainingTiles.map((tile) => {
              const isSelected = selected.includes(tile.word);
              const isHinted = hintedWords.includes(tile.word);
              return (
                <button
                  key={tile.word}
                  type="button"
                  onClick={() => handleToggleTile(tile.word)}
                  className={`wort-grid-tile ${isSelected ? 'is-selected' : ''} ${
                    isHinted ? 'is-hinted' : ''
                  }`}
                >
                  {isHinted && !isSelected && (
                    <span
                      style={{
                        position: 'absolute',
                        top: 6,
                        right: 7,
                        fontSize: '0.7rem',
                        color: '#fbbf24',
                      }}
                      aria-hidden="true"
                    >
                      ✦
                    </span>
                  )}
                  <span>{tile.word}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Missed groups revealed on defeat */}
        {status === 'lost' && revealedMissedGroups.map((group) => renderGroupBanner(group, true))}

        {/* Bottom Action Controls */}
        {status === 'playing' ? (
          <div
            style={{
              marginTop: 18,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn-ghost" onClick={handleShuffle}>
                <Shuffle size={15} /> {t('grid.shuffleBtn')}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={handleClearSelection}
                disabled={selected.length === 0}
              >
                <Eraser size={15} /> {t('grid.clearBtn')}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={handleUseHint}
                disabled={hintsLeft <= 0}
                style={{
                  borderColor: hintsLeft > 0 ? 'rgba(251, 191, 36, 0.35)' : undefined,
                  color: hintsLeft > 0 ? '#fde68a' : undefined,
                }}
              >
                <Lightbulb size={15} /> {t('grid.hintBtn', { left: hintsLeft })}
              </button>
            </div>

            <button
              type="button"
              className="btn-primary"
              disabled={selected.length !== 4}
              onClick={handleSubmit}
            >
              {t('common.check')} ({selected.length}/4)
            </button>
          </div>
        ) : (
          <div
            className="animate-pop"
            style={{
              marginTop: 18,
              paddingTop: 16,
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.1rem', color: status === 'won' ? '#34d399' : '#fbbf24' }}>
                {status === 'won' ? t('grid.wonTitle') : t('grid.lostTitle')}
              </div>
              <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                {t('grid.solvedSummary', { solved: solvedGroups.length, score })}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn-ghost" onClick={() => loadPuzzle(puzzleIdx)}>
                <RotateCcw size={16} /> {t('common.restart')}
              </button>
              <button type="button" className="btn-primary" onClick={handleNextPuzzle}>
                {t('grid.nextPuzzle')} <ArrowRight size={17} />
              </button>
            </div>
          </div>
        )}

        {status === 'playing' && (
          <div
            style={{
              textAlign: 'center',
              marginTop: 14,
              fontSize: '0.77rem',
              color: 'var(--text-muted)',
            }}
          >
            {t('grid.keyboardTip')}
          </div>
        )}
      </div>
    </div>
  );
}
