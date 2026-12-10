import { useEffect, useState, useCallback, useRef } from 'react';
import {
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Heart,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  Flame,
} from 'lucide-react';
import { SNAKE_CHALLENGES } from '../../data/snake';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman, stopSpeech } from '../../utils/sound';
import { shuffle } from '../../utils/shuffle';
import { useLanguage } from '../../i18n/useLanguage';

const COLS = 14;
const ROWS = 9;

const SPEED_PRESETS = {
  slow: 280,
  normal: 215,
  fast: 160,
};

function placeWordItems(wordEntries, snakeBody) {
  const occupied = new Set(snakeBody.map((p) => `${p.x},${p.y}`));
  const head = snakeBody[0];
  const foods = [];

  for (const w of wordEntries) {
    let bestX = 2;
    let bestY = 0;
    let placed = false;

    // Pass 1: strict spacing away from left/right edges so long German pills never clip
    for (let tries = 0; tries < 100; tries++) {
      const x = 2 + Math.floor(Math.random() * (COLS - 4));
      const y = Math.floor(Math.random() * ROWS);

      if (occupied.has(`${x},${y}`)) continue;
      if (head && Math.abs(x - head.x) + Math.abs(y - head.y) <= 2) continue;

      const overlapsFood = foods.some((f) => {
        if (f.x === x && f.y === y) return true;
        if (f.y === y && Math.abs(f.x - x) < 5) return true;
        return false;
      });
      if (overlapsFood) continue;

      bestX = x;
      bestY = y;
      placed = true;
      break;
    }

    // Pass 2: relaxed fallback if board is crowded
    if (!placed) {
      for (let tries = 0; tries < 80; tries++) {
        const x = 1 + Math.floor(Math.random() * (COLS - 2));
        const y = Math.floor(Math.random() * ROWS);
        if (!occupied.has(`${x},${y}`) && !foods.some((f) => f.x === x && f.y === y)) {
          bestX = x;
          bestY = y;
          break;
        }
      }
    }

    foods.push({ x: bestX, y: bestY, text: w.text, isCorrect: w.isCorrect });
  }
  return foods;
}

function placeFoods(challenge, snakeBody) {
  const words = shuffle([
    { text: challenge.answer, isCorrect: true },
    ...challenge.distractors.slice(0, 3).map((d) => ({ text: d, isCorrect: false })),
  ]);
  return placeWordItems(words, snakeBody);
}

function renderSnakeEyes(dir) {
  const isHorizontal = dir.x !== 0;
  const eyeStyle = {
    width: 5,
    height: 5,
    borderRadius: '50%',
    background: '#0f172a',
    boxShadow: '0 0 0 1.5px #e0f2fe',
  };

  if (isHorizontal) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          height: '62%',
          width: '100%',
          alignItems: dir.x > 0 ? 'flex-end' : 'flex-start',
          padding: '0 4px',
        }}
      >
        <span style={eyeStyle} />
        <span style={eyeStyle} />
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '62%',
        height: '100%',
        alignItems: dir.y > 0 ? 'flex-end' : 'flex-start',
        padding: '4px 0',
      }}
    >
      <span style={eyeStyle} />
      <span style={eyeStyle} />
    </div>
  );
}

export default function WordSnake({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { t, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);
  const baseChallenges = SNAKE_CHALLENGES[level] || SNAKE_CHALLENGES.B1;

  const [status, setStatus] = useState('ready'); // ready | playing | paused | won | gameover
  const [speedKey, setSpeedKey] = useState('normal');
  const [challenges, setChallenges] = useState(() => shuffle(baseChallenges));
  const [idx, setIdx] = useState(0);
  const [snake, setSnake] = useState([{ x: 4, y: 4 }, { x: 3, y: 4 }, { x: 2, y: 4 }]);
  const [headDir, setHeadDir] = useState({ x: 1, y: 0 });
  const [foods, setFoods] = useState([]);
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [mistakes, setMistakes] = useState([]);
  const [shaking, setShaking] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const dirRef = useRef({ x: 1, y: 0 });
  const dirQueueRef = useRef([]);
  const touchStartRef = useRef(null);
  const shakeTimerRef = useRef(null);

  const gameRef = useRef({
    snake: [{ x: 4, y: 4 }, { x: 3, y: 4 }, { x: 2, y: 4 }],
    foods: [],
    idx: 0,
    score: 0,
    lives: 3,
    combo: 0,
    challenges: baseChallenges,
    mistakes: [],
  });

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const currentChallenge = challenges[idx];

  const triggerFeedback = useCallback((text, color, x, y) => {
    setFeedback({ id: Date.now() + Math.random(), text, color, x, y });
  }, []);

  const triggerShake = useCallback(() => {
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    setShaking(true);
    shakeTimerRef.current = setTimeout(() => {
      setShaking(false);
      shakeTimerRef.current = null;
    }, 380);
  }, []);

  const startGame = useCallback(
    (customChallenges = null) => {
      const source =
        Array.isArray(customChallenges) && customChallenges.length > 0
          ? customChallenges
          : baseChallenges;
      const shuffled = shuffle(source);
      const initialSnake = [{ x: 4, y: 4 }, { x: 3, y: 4 }, { x: 2, y: 4 }];
      const initialFoods = placeFoods(shuffled[0], initialSnake);

      dirRef.current = { x: 1, y: 0 };
      dirQueueRef.current = [];
      setHeadDir({ x: 1, y: 0 });

      gameRef.current = {
        snake: initialSnake,
        foods: initialFoods,
        idx: 0,
        score: 0,
        lives: 3,
        combo: 0,
        challenges: shuffled,
        mistakes: [],
      };

      setChallenges(shuffled);
      setSnake(initialSnake);
      setFoods(initialFoods);
      setIdx(0);
      setLives(3);
      setScore(0);
      setCombo(0);
      setMistakes([]);
      setFeedback(null);
      setStatus('playing');
    },
    [baseChallenges]
  );

  const togglePause = useCallback(() => {
    setStatus((prev) => {
      if (prev === 'playing') return 'paused';
      if (prev === 'paused') return 'playing';
      return prev;
    });
  }, []);

  const changeDirection = useCallback((dx, dy) => {
    const queue = dirQueueRef.current;
    const lastPlanned = queue.length > 0 ? queue[queue.length - 1] : dirRef.current;

    if (lastPlanned.x === dx && lastPlanned.y === dy) return;
    if (lastPlanned.x === -dx && lastPlanned.y === -dy) return;

    if (queue.length < 2) {
      queue.push({ x: dx, y: dy });
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((status === 'ready' || status === 'won' || status === 'gameover') && e.key === 'Enter') {
        e.preventDefault();
        startGame();
        return;
      }

      if (e.key === ' ' || e.key === 'p' || e.key === 'P') {
        if (status === 'playing' || status === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (status !== 'playing') return;
      const key = e.key.toLowerCase();
      if (e.key === 'ArrowUp' || key === 'w') { e.preventDefault(); changeDirection(0, -1); }
      else if (e.key === 'ArrowDown' || key === 's') { e.preventDefault(); changeDirection(0, 1); }
      else if (e.key === 'ArrowLeft' || key === 'a') { e.preventDefault(); changeDirection(-1, 0); }
      else if (e.key === 'ArrowRight' || key === 'd') { e.preventDefault(); changeDirection(1, 0); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, changeDirection, togglePause, startGame]);

  const tickMs = Math.max(125, SPEED_PRESETS[speedKey] - Math.min(36, idx * 3));

  useEffect(() => {
    if (status !== 'playing') return;

    const interval = setInterval(() => {
      if (dirQueueRef.current.length > 0) {
        dirRef.current = dirQueueRef.current.shift();
      }
      const d = dirRef.current;
      setHeadDir(d);

      const g = gameRef.current;
      const prev = g.snake;
      const head = prev[0];
      const nextHead = {
        x: (head.x + d.x + COLS) % COLS,
        y: (head.y + d.y + ROWS) % ROWS,
      };

      const bodyToCheck = prev.slice(0, -1);
      if (bodyToCheck.some((seg) => seg.x === nextHead.x && seg.y === nextHead.y)) {
        if (soundEnabled) playErrorSound();
        triggerShake();
        triggerFeedback('−1 ❤️', '#fb7185', nextHead.x, nextHead.y);

        const nextLives = g.lives - 1;
        g.lives = nextLives;
        g.combo = 0;
        setLives(nextLives);
        setCombo(0);

        if (nextLives <= 0) {
          setStatus('gameover');
          onRoundComplete?.({ score: g.score });
          return;
        }

        const resetSnake = [{ x: 4, y: 4 }, { x: 3, y: 4 }];
        dirRef.current = { x: 1, y: 0 };
        dirQueueRef.current = [];
        setHeadDir({ x: 1, y: 0 });
        g.snake = resetSnake;
        setSnake(resetSnake);

        // Relocate remaining foods safely if any overlaps the respawned snake
        const collidesRespawn = g.foods.some(
          (f) => Math.abs(f.x - resetSnake[0].x) + Math.abs(f.y - resetSnake[0].y) <= 2
        );
        if (collidesRespawn) {
          const safeFoods = placeWordItems(g.foods, resetSnake);
          g.foods = safeFoods;
          setFoods(safeFoods);
        }
        return;
      }

      const eatenFood = g.foods.find((f) => f.x === nextHead.x && f.y === nextHead.y);
      if (eatenFood) {
        if (eatenFood.isCorrect) {
          const nextCombo = g.combo + 1;
          const bonus = nextCombo > 1 ? Math.min(20, (nextCombo - 1) * 5) : 0;
          const gained = 25 + bonus;
          const nextScore = g.score + gained;

          g.combo = nextCombo;
          g.score = nextScore;
          setCombo(nextCombo);
          setScore(nextScore);

          onProgress?.({ correct: true, points: gained, combo: nextCombo });
          if (soundEnabled) {
            playSuccessSound(nextCombo);
            speakGerman(eatenFood.text);
          }

          triggerFeedback(
            nextCombo > 1 ? `+${gained} ⚡ 🔥` : `+${gained} ⚡`,
            '#34d399',
            nextHead.x,
            nextHead.y
          );

          const grown = [nextHead, ...prev];
          g.snake = grown;
          setSnake(grown);

          if (g.idx + 1 >= g.challenges.length) {
            setStatus('won');
            onRoundComplete?.({ score: nextScore });
            if (soundEnabled) playVictorySound();
          } else {
            const nextIdx = g.idx + 1;
            const nextFoods = placeFoods(g.challenges[nextIdx], grown);
            g.idx = nextIdx;
            g.foods = nextFoods;
            setIdx(nextIdx);
            setFoods(nextFoods);
          }
          return;
        } else {
          onProgress?.({ correct: false });
          if (soundEnabled) playErrorSound();
          triggerShake();
          triggerFeedback('−1 ❤️', '#fb7185', nextHead.x, nextHead.y);

          const current = g.challenges[g.idx];
          if (current && !g.mistakes.some((m) => m.answer === current.answer)) {
            const updatedMistakes = [...g.mistakes, current];
            g.mistakes = updatedMistakes;
            setMistakes(updatedMistakes);
          }
          if (current) {
            onMistake?.({
              id: `snake:${level}:${current.answer}`,
              prompt: current.prompt,
              promptDe: current.promptDe || current.prompt,
              answer: current.answer,
              speakText: current.answer,
              rule: `${current.answer} — ${current.prompt}`,
              ruleDe: `${current.answer} — ${current.promptDe || current.prompt}`,
            });
          }

          const nextLives = g.lives - 1;
          g.lives = nextLives;
          g.combo = 0;
          setLives(nextLives);
          setCombo(0);

          const remainingFoods = g.foods.filter((f) => f !== eatenFood);
          g.foods = remainingFoods;
          setFoods(remainingFoods);

          if (nextLives <= 0) {
            setStatus('gameover');
            onRoundComplete?.({ score: g.score });
            return;
          }
        }
      }

      const moved = [nextHead, ...prev.slice(0, -1)];
      g.snake = moved;
      setSnake(moved);
    }, tickMs);

    return () => clearInterval(interval);
  }, [status, tickMs, soundEnabled, onProgress, onRoundComplete, onMistake, level, triggerFeedback, triggerShake]);

  const handleTouchStart = (e) => {
    if (status !== 'playing') return;
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchMove = (e) => {
    if (status !== 'playing' || !touchStartRef.current) return;
    const touch = e.touches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    const threshold = 24;

    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      changeDirection(dx > 0 ? 1 : -1, 0);
    } else {
      changeDirection(0, dy > 0 ? 1 : -1);
    }
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  return (
    <div style={{ maxWidth: 800, margin: '0 auto' }}>
      {/* HUD */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 18px',
          marginBottom: 14,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', gap: 5 }}>
            {[0, 1, 2].map((i) => (
              <Heart
                key={i}
                size={19}
                fill={i < lives ? '#fb7185' : 'transparent'}
                color={i < lives ? '#fb7185' : '#475569'}
                style={{ transition: 'transform 0.2s', transform: i < lives ? 'scale(1)' : 'scale(0.88)' }}
              />
            ))}
          </div>
          <span className="mono" style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            {t('snake.wordCounter', { current: idx + 1, total: challenges.length })}
          </span>
        </div>

        {(status === 'playing' || status === 'paused') && currentChallenge && (
          <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>
            {t('snake.eatPrompt')}{' '}
            <span style={{ color: '#34d399' }}>«{pick(currentChallenge, 'prompt')}»</span>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {combo >= 2 && (
            <span
              className="animate-pop"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '3px 9px',
                borderRadius: 999,
                background: 'rgba(249, 115, 22, 0.18)',
                border: '1px solid rgba(251, 146, 60, 0.45)',
                color: '#fb923c',
                fontSize: '0.78rem',
                fontWeight: 700,
              }}
            >
              <Flame size={13} /> {t('snake.combo', { count: combo })}
            </span>
          )}
          <span className="mono" style={{ fontWeight: 700, color: '#38bdf8' }}>⚡ {score}</span>
          {(status === 'playing' || status === 'paused') && (
            <button
              className="btn-ghost desktop-only"
              onClick={togglePause}
              title={status === 'paused' ? t('snake.resume') : t('snake.pausedTitle')}
              aria-label={status === 'paused' ? t('snake.resume') : t('snake.pausedTitle')}
              style={{ padding: '6px 9px' }}
            >
              {status === 'paused' ? <Play size={15} /> : <Pause size={15} />}
            </button>
          )}
        </div>
      </div>

      {/* Snake Grid */}
      <div
        className={`glass-panel ${shaking ? 'animate-shake' : ''}`}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        style={{
          position: 'relative',
          padding: 12,
          overflow: 'hidden',
          touchAction: 'none',
          borderColor: shaking ? 'rgba(251, 113, 133, 0.65)' : undefined,
          transition: 'border-color 0.2s',
        }}
      >
        <div className="snake-board-grid">
          {Array.from({ length: COLS * ROWS }).map((_, cellIdx) => {
            const x = cellIdx % COLS;
            const y = Math.floor(cellIdx / COLS);
            const snakeIdx = snake.findIndex((s) => s.x === x && s.y === y);
            const food = foods.find((f) => f.x === x && f.y === y);

            const isHead = snakeIdx === 0;
            const isBody = snakeIdx > 0;
            const bodyRatio = isBody ? 1 - snakeIdx / Math.max(snake.length + 1, 4) : 0;

            return (
              <div
                key={cellIdx}
                style={{
                  position: 'relative',
                  borderRadius: isHead ? 9 : isBody ? 7 : 5,
                  background: isHead
                    ? 'linear-gradient(135deg, #38bdf8, #22d3ee)'
                    : isBody
                    ? `rgba(56, 189, 248, ${0.28 + bodyRatio * 0.45})`
                    : 'rgba(255, 255, 255, 0.025)',
                  boxShadow: isHead ? '0 0 12px rgba(56, 189, 248, 0.55)' : undefined,
                  transform: isBody && snakeIdx === snake.length - 1 ? 'scale(0.84)' : undefined,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'background 0.08s',
                }}
              >
                {isHead && renderSnakeEyes(headDir)}

                {food && (
                  <div
                    style={{
                      position: 'absolute',
                      zIndex: 5,
                      left: x <= 1 ? 0 : undefined,
                      right: x >= COLS - 2 ? 0 : undefined,
                      padding: '4px 9px',
                      borderRadius: 8,
                      background: 'rgba(139, 92, 246, 0.36)',
                      border: '1.5px solid #c084fc',
                      color: '#fff',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      whiteSpace: 'nowrap',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
                      pointerEvents: 'none',
                    }}
                  >
                    {food.text}
                  </div>
                )}

                {feedback && feedback.x === x && feedback.y === y && (
                  <div
                    key={feedback.id}
                    style={{
                      position: 'absolute',
                      zIndex: 15,
                      color: feedback.color,
                      fontWeight: 800,
                      fontSize: '0.88rem',
                      whiteSpace: 'nowrap',
                      pointerEvents: 'none',
                      textShadow: '0 2px 8px rgba(0,0,0,0.8)',
                      animation: 'floatScore 0.85s ease-out forwards',
                    }}
                  >
                    {feedback.text}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Overlay for Ready / Paused / Won / GameOver */}
        {status !== 'playing' && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(10, 15, 30, 0.88)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              padding: '16px 18px',
              zIndex: 20,
              overflowY: 'auto',
            }}
          >
            <div style={{ fontSize: '2rem', marginBottom: 4 }}>
              {status === 'won' ? '🏆' : status === 'paused' ? '⏸️' : '🐍'}
            </div>
            <h3 style={{ margin: '0 0 6px', fontSize: '1.28rem' }}>
              {status === 'ready'
                ? t('snake.readyTitle', { level })
                : status === 'paused'
                ? t('snake.pausedTitle')
                : status === 'won'
                ? t('snake.wonTitle', { score })
                : t('snake.gameOverTitle', { score })}
            </h3>

            {status !== 'paused' && (
              <p style={{ margin: '0 0 14px', color: 'var(--text-muted)', maxWidth: 440, fontSize: '0.92rem' }}>
                {t('snake.desc')}
              </p>
            )}

            {status !== 'paused' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t('snake.speedLabel')}</span>
                {[
                  { key: 'slow', label: t('snake.speedSlow') },
                  { key: 'normal', label: t('snake.speedNormal') },
                  { key: 'fast', label: t('snake.speedFast') },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    className={speedKey === opt.key ? 'btn-primary' : 'btn-ghost'}
                    onClick={() => setSpeedKey(opt.key)}
                    style={{ minHeight: 36, padding: '5px 10px', fontSize: '0.78rem' }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {(status === 'won' || status === 'gameover') && mistakes.length > 0 && (
              <div
                style={{
                  width: '100%',
                  maxWidth: 480,
                  marginBottom: 16,
                  padding: '10px 14px',
                  borderRadius: 12,
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                }}
              >
                <div style={{ fontSize: '0.82rem', color: '#fb7185', fontWeight: 700, marginBottom: 8 }}>
                  {t('snake.reviewTitle', { count: mistakes.length })}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
                  {mistakes.map((m) => (
                    <button
                      key={m.answer}
                      className="btn-ghost"
                      onClick={() => speakGerman(m.answer)}
                      style={{ padding: '4px 10px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <Volume2 size={13} color="#38bdf8" />
                      <span>{pick(m, 'prompt')} → <strong>{m.answer}</strong></span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              {(status === 'won' || status === 'gameover') && mistakes.length > 0 && (
                <button
                  className="btn-ghost"
                  onClick={() => startGame(mistakes)}
                  style={{ borderColor: 'rgba(251, 191, 36, 0.45)', color: '#fbbf24' }}
                >
                  <RotateCcw size={16} /> {t('snake.retryMistakes', { count: mistakes.length })}
                </button>
              )}
              <button
                className="btn-primary"
                onClick={status === 'paused' ? togglePause : () => startGame()}
              >
                {status === 'ready' ? (
                  <><Play size={17} /> {t('common.begin')}</>
                ) : status === 'paused' ? (
                  <><Play size={17} /> {t('snake.resume')}</>
                ) : (
                  <><RotateCcw size={17} /> {t('common.playAgain')}</>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls hint + On-screen D-Pad */}
      <div className="thumb-bar-hint" style={{ textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 10 }}>
        {t('snake.swipeHint')} · {t('snake.startHint')}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginTop: 10 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 10, width: '100%', maxWidth: 244 }}>
          <div />
          <button className="btn-ghost thumb-dpad-btn" onClick={() => changeDirection(0, -1)} aria-label="Up">
            <ArrowUp size={20} />
          </button>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            {(status === 'playing' || status === 'paused') && (
              <button
                className="btn-ghost mobile-only"
                onClick={togglePause}
                title={status === 'paused' ? t('snake.resume') : t('snake.pausedTitle')}
                aria-label={status === 'paused' ? t('snake.resume') : t('snake.pausedTitle')}
                style={{ minWidth: 52, minHeight: 52 }}
              >
                {status === 'paused' ? <Play size={18} /> : <Pause size={18} />}
              </button>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn-ghost thumb-dpad-btn" onClick={() => changeDirection(-1, 0)} aria-label="Left">
            <ArrowLeft size={20} />
          </button>
          <button className="btn-ghost thumb-dpad-btn" onClick={() => changeDirection(0, 1)} aria-label="Down">
            <ArrowDown size={20} />
          </button>
          <button className="btn-ghost thumb-dpad-btn" onClick={() => changeDirection(1, 0)} aria-label="Right">
            <ArrowRight size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
