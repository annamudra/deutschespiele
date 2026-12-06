import { useEffect, useState, useCallback, useMemo } from 'react';
import { RotateCcw, Clock, MousePointerClick, Star, Volume2, Zap, Grid, Flame } from 'lucide-react';
import { PAIR_SETS } from '../../data/gameData';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman } from '../../utils/sound';
import { useLanguage } from '../../i18n/LanguageContext';

const PAIR_COLORS = ['#38bdf8', '#c084fc', '#34d399', '#fbbf24', '#2dd4bf', '#818cf8'];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildDeck(pairs) {
  const cards = [];
  pairs.forEach((pair, idx) => {
    const color = PAIR_COLORS[idx % PAIR_COLORS.length];
    cards.push({
      uid: `${pair.id}-L`,
      pairId: pair.id,
      text: pair.left,
      side: 'de',
      color,
    });
    cards.push({
      uid: `${pair.id}-R`,
      pairId: pair.id,
      text: pair.right,
      side: 'match',
      color,
    });
  });
  return shuffle(cards);
}

export default function PairMatrix({ level, soundEnabled, onProgress }) {
  const { t } = useLanguage();
  const [mode, setMode] = useState('blitz'); // 'blitz' | 'memory'
  const [cards, setCards] = useState([]);
  const [flippedIds, setFlippedIds] = useState([]);
  const [matchedPairs, setMatchedPairs] = useState([]);
  const [selectedLeft, setSelectedLeft] = useState(null);
  const [wrongPair, setWrongPair] = useState(null);
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [blitzLeft, setBlitzLeft] = useState(35);
  const [combo, setCombo] = useState(0);
  const [roundScore, setRoundScore] = useState(0);
  const [locked, setLocked] = useState(false);
  const [won, setWon] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  const pairs = useMemo(() => PAIR_SETS[level] || PAIR_SETS.B1, [level]);

  const [leftCol, setLeftCol] = useState([]);
  const [rightCol, setRightCol] = useState([]);

  const startRound = useCallback(() => {
    setCards(buildDeck(pairs));
    setLeftCol(shuffle(pairs.map((p, i) => ({ ...p, color: PAIR_COLORS[i % PAIR_COLORS.length] }))));
    setRightCol(shuffle(pairs.map((p, i) => ({ ...p, color: PAIR_COLORS[i % PAIR_COLORS.length] }))));
    setFlippedIds([]);
    setMatchedPairs([]);
    setSelectedLeft(null);
    setWrongPair(null);
    setMoves(0);
    setSeconds(0);
    setBlitzLeft(35);
    setCombo(0);
    setRoundScore(0);
    setLocked(false);
    setWon(false);
    setTimedOut(false);
  }, [pairs]);

  useEffect(() => {
    startRound();
  }, [startRound, mode]);

  useEffect(() => {
    if (won || timedOut) return;
    const t = setInterval(() => {
      if (mode === 'blitz') {
        setBlitzLeft((prev) => {
          if (prev <= 1) {
            setTimedOut(true);
            if (soundEnabled) playErrorSound();
            return 0;
          }
          return prev - 1;
        });
      } else {
        setSeconds((s) => s + 1);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [won, timedOut, mode, soundEnabled]);

  // Memory Mode Handler
  const handleCardClick = (card) => {
    if (locked || won) return;
    if (flippedIds.includes(card.uid) || matchedPairs.includes(card.pairId)) return;

    if (soundEnabled && card.side === 'de') {
      speakGerman(card.text);
    }

    const nextFlipped = [...flippedIds, card.uid];
    setFlippedIds(nextFlipped);

    if (nextFlipped.length === 2) {
      setMoves((m) => m + 1);
      setLocked(true);

      const [firstUid, secondUid] = nextFlipped;
      const firstCard = cards.find((c) => c.uid === firstUid);
      const secondCard = cards.find((c) => c.uid === secondUid);

      if (firstCard && secondCard && firstCard.pairId === secondCard.pairId) {
        const nextMatched = [...matchedPairs, firstCard.pairId];
        setMatchedPairs(nextMatched);
        setFlippedIds([]);
        setLocked(false);
        onProgress?.({ correct: true, points: 25 });
        if (soundEnabled) playSuccessSound(nextMatched.length);

        if (nextMatched.length === pairs.length) {
          setWon(true);
          onProgress?.({ correct: true, points: Math.max(10, 60 - moves * 2) });
          if (soundEnabled) playVictorySound();
        }
      } else {
        onProgress?.({ correct: false });
        if (soundEnabled) playErrorSound();
        setTimeout(() => {
          setFlippedIds([]);
          setLocked(false);
        }, 850);
      }
    }
  };

  // Blitz Mode Handler
  const handleBlitzLeft = (item) => {
    if (won || timedOut || matchedPairs.includes(item.id)) return;
    setSelectedLeft(item);
    setWrongPair(null);
    if (soundEnabled) speakGerman(item.left);
  };

  const handleBlitzRight = (item) => {
    if (won || timedOut || !selectedLeft || matchedPairs.includes(item.id)) return;
    setMoves((m) => m + 1);

    if (selectedLeft.id === item.id) {
      const nextMatched = [...matchedPairs, item.id];
      const nextCombo = combo + 1;
      const mult = Math.min(4, nextCombo);
      const earned = 15 * mult;

      setMatchedPairs(nextMatched);
      setCombo(nextCombo);
      setRoundScore((s) => s + earned);
      setBlitzLeft((t) => Math.min(45, t + 3));
      setSelectedLeft(null);
      onProgress?.({ correct: true, points: earned, combo: nextCombo });
      if (soundEnabled) playSuccessSound(nextCombo);

      if (nextMatched.length === pairs.length) {
        setWon(true);
        const speedBonus = blitzLeft * 2;
        setRoundScore((s) => s + speedBonus);
        onProgress?.({ correct: true, points: speedBonus });
        if (soundEnabled) playVictorySound();
      }
    } else {
      setCombo(0);
      onProgress?.({ correct: false });
      setWrongPair({ leftId: selectedLeft.id, rightId: item.id });
      if (soundEnabled) playErrorSound();
      setTimeout(() => {
        setWrongPair(null);
        setSelectedLeft(null);
      }, 450);
    }
  };

  const stars = mode === 'blitz'
    ? (blitzLeft >= 22 ? 3 : blitzLeft >= 10 ? 2 : 1)
    : (moves <= 9 ? 3 : moves <= 13 ? 2 : 1);

  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
      {/* HUD */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 18px',
          marginBottom: 18,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'inline-flex', background: 'rgba(10, 15, 30, 0.65)', padding: 3, borderRadius: 11, gap: 4 }}>
          <button
            onClick={() => setMode('blitz')}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.82rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              background: mode === 'blitz' ? '#34d399' : 'transparent',
              color: mode === 'blitz' ? '#06101f' : 'var(--text-muted)',
            }}
          >
            <Zap size={14} /> {t('matrix.blitzMode')}
          </button>
          <button
            onClick={() => setMode('memory')}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.82rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              background: mode === 'memory' ? '#38bdf8' : 'transparent',
              color: mode === 'memory' ? '#06101f' : 'var(--text-muted)',
            }}
          >
            <Grid size={14} /> {t('matrix.memoryMode')}
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {mode === 'blitz' && combo >= 2 && (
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
              color: mode === 'blitz' && blitzLeft <= 8 ? '#fb7185' : '#38bdf8',
            }}
          >
            <Clock size={16} /> {mode === 'blitz' ? `${blitzLeft}${t('common.secUnit')}` : `${seconds}${t('common.secUnit')}`}
          </span>
          <button className="btn-ghost" onClick={startRound} style={{ padding: '6px 12px', fontSize: '0.82rem' }}>
            <RotateCcw size={14} /> {t('common.restart')}
          </button>
        </div>
      </div>

      {(won || timedOut) && (
        <div
          className="glass-panel animate-pop"
          style={{
            padding: '22px 24px',
            marginBottom: 18,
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
            <div style={{ fontWeight: 800, fontSize: '1.15rem' }}>
              {won
                ? mode === 'blitz'
                  ? t('matrix.blitzWon', { time: blitzLeft, score: roundScore })
                  : t('matrix.memoryWon', { time: seconds, moves })
                : t('matrix.timedOut')}
            </div>
          </div>
          <button className="btn-primary" onClick={startRound}>
            <RotateCcw size={16} /> {t('common.playAgain')}
          </button>
        </div>
      )}

      {mode === 'blitz' ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {leftCol.map((item) => {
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
                    padding: '16px 14px',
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
                    fontSize: '1rem',
                    cursor: isMatched ? 'default' : 'pointer',
                    opacity: isMatched ? 0.85 : 1,
                    transition: 'all 0.14s ease',
                  }}
                >
                  {isMatched ? `✓ ${item.left}` : item.left}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {rightCol.map((item) => {
              const isMatched = matchedPairs.includes(item.id);
              const isWrong = wrongPair?.rightId === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => handleBlitzRight(item)}
                  disabled={isMatched || !selectedLeft}
                  className={isWrong ? 'animate-shake' : ''}
                  style={{
                    padding: '16px 14px',
                    borderRadius: 14,
                    border: `1.5px solid ${
                      isMatched ? item.color : isWrong ? '#fb7185' : 'rgba(255,255,255,0.14)'
                    }`,
                    background: isMatched ? `${item.color}22` : 'rgba(255,255,255,0.06)',
                    color: isMatched ? item.color : '#f8fafc',
                    fontWeight: 600,
                    fontSize: '0.96rem',
                    cursor: isMatched || !selectedLeft ? 'default' : 'pointer',
                    opacity: isMatched ? 0.85 : 1,
                    transition: 'all 0.14s ease',
                  }}
                >
                  {isMatched ? `✓ ${item.right}` : item.right}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
            gap: 14,
          }}
        >
          {cards.map((card, index) => {
            const isMatched = matchedPairs.includes(card.pairId);
            const isFlipped = isMatched || flippedIds.includes(card.uid);

            return (
              <div
                key={card.uid}
                className="flip-scene"
                style={{ height: 118, cursor: isMatched ? 'default' : 'pointer' }}
                onClick={() => handleCardClick(card)}
              >
                <div className={`flip-card ${isFlipped ? 'is-flipped' : ''}`}>
                  <div className="flip-face flip-front">
                    <span className="mono" style={{ fontSize: '1.3rem', fontWeight: 800, color: 'rgba(255,255,255,0.22)' }}>
                      #{index + 1}
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 4 }}>{level}</span>
                  </div>

                  <div
                    className="flip-face flip-back"
                    style={{
                      borderColor: isMatched ? card.color : 'rgba(255,255,255,0.28)',
                      boxShadow: isMatched ? `0 0 22px -6px ${card.color}` : 'none',
                    }}
                  >
                    <span
                      style={{
                        fontSize: card.text.length > 18 ? '0.92rem' : '1.05rem',
                        fontWeight: 700,
                        color: isMatched ? card.color : '#f8fafc',
                        lineHeight: 1.3,
                      }}
                    >
                      {card.text}
                    </span>
                    {card.side === 'de' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          speakGerman(card.text);
                        }}
                        style={{
                          marginTop: 6,
                          background: 'rgba(255,255,255,0.1)',
                          border: 'none',
                          borderRadius: 8,
                          padding: '3px 7px',
                          color: '#cbd5e1',
                          cursor: 'pointer',
                          display: 'inline-flex',
                        }}
                        title={t('common.speak')}
                      >
                        <Volume2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
