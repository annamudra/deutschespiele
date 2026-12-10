import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Heart,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  Flame,
  Volume2,
  Lightbulb,
  ShieldAlert,
  Timer,
} from 'lucide-react';
import { RUNNER_ITEMS } from '../../data/turm';
import {
  playJumpSound,
  playSuccessSound,
  playErrorSound,
  playVictorySound,
  speakGerman,
  stopSpeech,
} from '../../utils/sound';
import { shuffle } from '../../utils/shuffle';
import { useLanguage } from '../../i18n/useLanguage';

const CANVAS_W = 760;
const CANVAS_H = 320;
const BASE_FLOOR_Y = 272;
const NEXT_FLOOR_Y = 148;
const FLOOR_STEP = BASE_FLOOR_Y - NEXT_FLOOR_Y;
const HERO_W = 30;
const HERO_H = 40;
const SLOT_CENTERS = [170, 380, 590];

const FLOOR_TIME_LIMIT = 12; // seconds before energy wave reaches the floor

function createStars() {
  return Array.from({ length: 44 }, (_, i) => ({
    x: 56 + ((i * 71) % (CANVAS_W - 112)),
    y: ((i * 43) % (CANVAS_H - 30)) + 12,
    r: (i % 3) * 0.55 + 0.65,
    phase: i * 0.65,
  }));
}

function createStreaks() {
  return Array.from({ length: 14 }, (_, i) => ({
    x: 68 + ((i * 97) % (CANVAS_W - 136)),
    y: (i * 53) % CANVAS_H,
    len: 18 + (i % 4) * 12,
    speed: 90 + (i % 5) * 45,
    alpha: 0.08 + (i % 3) * 0.05,
  }));
}

function buildFloorOptions(mission) {
  if (!mission) return [];
  const decoys = shuffle(mission.decoys).slice(0, 2);
  return shuffle([
    { text: mission.target, isCorrect: true },
    ...decoys.map((text) => ({ text, isCorrect: false })),
  ]);
}

/**
 * Малює нічне небо, неонові стіни вежі, поверхи, героя та частинки.
 */
function drawTowerScene(ctx, state, timeMs) {
  ctx.save();

  if (state.shake > 0) {
    const mag = state.shake * 8;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  sky.addColorStop(0, '#050816');
  sky.addColorStop(0.55, '#0d142b');
  sky.addColorStop(1, '#161f3d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  for (const star of state.stars) {
    const sy = ((star.y + state.cameraY * 0.25) % CANVAS_H + CANVAS_H) % CANVAS_H;
    const twinkle = 0.3 + 0.7 * Math.abs(Math.sin(timeMs * 0.0018 + star.phase));
    ctx.fillStyle = `rgba(226, 232, 240, ${twinkle.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(star.x, sy, star.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const st of state.streaks) {
    const grad = ctx.createLinearGradient(st.x, st.y, st.x, st.y + st.len);
    grad.addColorStop(0, `rgba(45, 212, 191, ${st.alpha})`);
    grad.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(st.x, st.y);
    ctx.lineTo(st.x, st.y + st.len);
    ctx.stroke();
  }

  const wallW = 46;
  const drawWall = (x, isLeft) => {
    const grad = ctx.createLinearGradient(x, 0, x + wallW, 0);
    if (isLeft) {
      grad.addColorStop(0, '#090e1f');
      grad.addColorStop(1, '#172542');
    } else {
      grad.addColorStop(0, '#172542');
      grad.addColorStop(1, '#090e1f');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, wallW, CANVAS_H);

    const edgeX = isLeft ? x + wallW - 2 : x;
    ctx.fillStyle = state.errorFlash > 0 ? '#fb7185' : '#2dd4bf';
    ctx.fillRect(edgeX, 0, 2, CANVAS_H);

    ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
    const offset = ((state.cameraY * 0.9) % 44 + 44) % 44;
    for (let ry = offset - 44; ry < CANVAS_H + 44; ry += 44) {
      ctx.fillRect(x + 8, ry, wallW - 16, 4);
    }
  };

  drawWall(0, true);
  drawWall(CANVAS_W - wallW, false);

  for (const cx of SLOT_CENTERS) {
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, CANVAS_H);
    ctx.stroke();
  }

  const baseDrawY = BASE_FLOOR_Y + state.scrollOffset;
  if (baseDrawY < CANVAS_H + 20) {
    const platGrad = ctx.createLinearGradient(0, baseDrawY, 0, baseDrawY + 18);
    platGrad.addColorStop(0, '#1e293b');
    platGrad.addColorStop(1, '#0b1120');
    ctx.fillStyle = platGrad;
    ctx.beginPath();
    ctx.roundRect(62, baseDrawY, CANVAS_W - 124, 16, 8);
    ctx.fill();

    ctx.fillStyle = '#2dd4bf';
    ctx.fillRect(72, baseDrawY, CANVAS_W - 144, 3);
  }

  const nextDrawY = NEXT_FLOOR_Y + state.scrollOffset;
  if (state.phase === 'leaping' || state.phase === 'climbing') {
    const tx = SLOT_CENTERS[state.targetSlot] ?? 380;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(tx - 92, nextDrawY, 184, 14, 7);
    ctx.fill();

    ctx.fillStyle = '#34d399';
    ctx.fillRect(tx - 84, nextDrawY, 168, 3);
  }

  const bob = state.phase === 'choosing' ? Math.sin(timeMs * 0.005) * 1.5 : 0;
  const hx = state.heroX;
  const hy = state.heroY + state.scrollOffset + bob;

  if (state.phase !== 'leaping') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(hx + HERO_W / 2, hy + HERO_H + 1, 13, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const bodyColor =
    state.errorFlash > 0
      ? '#fb7185'
      : state.combo >= 3
        ? '#fbbf24'
        : state.phase === 'leaping'
          ? '#34d399'
          : '#2dd4bf';

  if (state.combo >= 3 && state.errorFlash <= 0) {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.18)';
    ctx.beginPath();
    ctx.arc(hx + HERO_W / 2, hy + HERO_H / 2, 26 + Math.sin(timeMs * 0.01) * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const legSpread = state.phase === 'leaping' ? 4 : 0;
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx + 10, hy + 28);
  ctx.lineTo(hx + 10 - legSpread, hy + HERO_H);
  ctx.moveTo(hx + 20, hy + 28);
  ctx.lineTo(hx + 20 + legSpread, hy + HERO_H);
  ctx.stroke();

  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.roundRect(hx + 4, hy + 11, HERO_W - 8, 19, 7);
  ctx.fill();

  if (state.phase === 'leaping') {
    ctx.fillStyle = 'rgba(52, 211, 153, 0.8)';
    ctx.beginPath();
    ctx.arc(hx + HERO_W / 2, hy + HERO_H + 3, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(hx + HERO_W / 2, hy + 8, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#090e1f';
  ctx.fillRect(hx + HERO_W / 2 + 1, hy + 5, 5.5, 3.8);

  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (state.waveRatio > 0.02) {
    const waveTopY = CANVAS_H - state.waveRatio * (CANVAS_H - BASE_FLOOR_Y + 8);
    const waveGrad = ctx.createLinearGradient(0, waveTopY, 0, CANVAS_H);
    waveGrad.addColorStop(0, 'rgba(251, 113, 133, 0.65)');
    waveGrad.addColorStop(0.35, 'rgba(244, 63, 94, 0.28)');
    waveGrad.addColorStop(1, 'rgba(244, 63, 94, 0.08)');
    ctx.fillStyle = waveGrad;
    ctx.fillRect(46, waveTopY, CANVAS_W - 92, CANVAS_H - waveTopY);

    ctx.fillStyle = '#fb7185';
    ctx.fillRect(46, waveTopY, CANVAS_W - 92, 2.5);
  }

  for (const pop of state.popups) {
    ctx.globalAlpha = Math.min(1, pop.life * 1.6);
    ctx.fillStyle = pop.color;
    ctx.font = 'bold 15px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

export default function NeonTurm({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { t, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);

  const [gameState, setGameState] = useState('ready'); // ready | playing | won | gameover
  const [isPaused, setIsPaused] = useState(false);
  const [displayTimeLeft, setDisplayTimeLeft] = useState(FLOOR_TIME_LIMIT);
  const [missions, setMissions] = useState([]);
  const [missionIndex, setMissionIndex] = useState(0);
  const [options, setOptions] = useState([]);
  const [wrongSelected, setWrongSelected] = useState([]);
  const [solvedSlot, setSolvedSlot] = useState(null);
  const [phase, setPhase] = useState('choosing'); // choosing | leaping | climbing
  const [hearts, setHearts] = useState(3);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [mistakes, setMistakes] = useState([]);

  const canvasRef = useRef(null);
  const timersRef = useRef([]);
  const heartsRef = useRef(3);
  const scoreRef = useRef(0);
  const lastSecRef = useRef(FLOOR_TIME_LIMIT);

  const soundRef = useRef(soundEnabled);
  const gameStateRef = useRef(gameState);
  const isPausedRef = useRef(isPaused);
  const currentMissionRef = useRef(null);
  const onProgressRef = useRef(onProgress);
  const onRoundCompleteRef = useRef(onRoundComplete);
  const onMistakeRef = useRef(onMistake);
  const levelRef = useRef(level);

  const currentMission = missions[missionIndex] || null;

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    currentMissionRef.current = currentMission;
  }, [currentMission]);

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  useEffect(() => {
    onRoundCompleteRef.current = onRoundComplete;
  }, [onRoundComplete]);

  useEffect(() => {
    onMistakeRef.current = onMistake;
  }, [onMistake]);

  useEffect(() => {
    levelRef.current = level;
  }, [level]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn, delay) => {
    const id = setTimeout(() => {
      timersRef.current = timersRef.current.filter((tId) => tId !== id);
      fn();
    }, delay);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const animRef = useRef({
    stars: createStars(),
    streaks: createStreaks(),
    cameraY: 0,
    scrollOffset: 0,
    heroX: SLOT_CENTERS[1] - HERO_W / 2,
    heroY: BASE_FLOOR_Y - HERO_H,
    startX: SLOT_CENTERS[1] - HERO_W / 2,
    targetSlot: 1,
    phase: 'choosing',
    errorFlash: 0,
    shake: 0,
    combo: 0,
    waveTimer: FLOOR_TIME_LIMIT,
    waveRatio: 0,
    leapProgress: 0,
    climbProgress: 0,
    particles: [],
    popups: [],
  });

  const spawnParticles = useCallback((x, y, color, count = 14) => {
    const arr = animRef.current.particles;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 40 + Math.random() * 105;
      arr.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        size: 2 + Math.random() * 2.4,
        life: 0.42 + Math.random() * 0.25,
        maxLife: 0.68,
        color,
      });
    }
  }, []);

  const startNewGame = useCallback(
    (customMissions = null) => {
      clearTimers();
      const pool =
        customMissions && customMissions.length > 0
          ? shuffle(customMissions)
          : shuffle(RUNNER_ITEMS[level] || RUNNER_ITEMS.B1);

      setMissions(pool);
      setMissionIndex(0);
      setOptions(buildFloorOptions(pool[0]));
      setWrongSelected([]);
      setSolvedSlot(null);
      setPhase('choosing');
      heartsRef.current = 3;
      setHearts(3);
      scoreRef.current = 0;
      setScore(0);
      setCombo(0);
      setShowHint(false);
      setMistakes([]);
      setIsPaused(false);
      lastSecRef.current = FLOOR_TIME_LIMIT;
      setDisplayTimeLeft(FLOOR_TIME_LIMIT);
      setGameState('playing');

      const s = animRef.current;
      s.cameraY = 0;
      s.scrollOffset = 0;
      s.heroX = SLOT_CENTERS[1] - HERO_W / 2;
      s.heroY = BASE_FLOOR_Y - HERO_H;
      s.startX = s.heroX;
      s.targetSlot = 1;
      s.phase = 'choosing';
      s.errorFlash = 0;
      s.shake = 0;
      s.combo = 0;
      s.waveTimer = FLOOR_TIME_LIMIT;
      s.waveRatio = 0;
      s.leapProgress = 0;
      s.climbProgress = 0;
      s.particles = [];
      s.popups = [];
    },
    [level, clearTimers]
  );

  // Canvas animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId = 0;
    let lastTime = performance.now();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;

    const tick = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const s = animRef.current;
      const paused = isPausedRef.current && gameStateRef.current === 'playing';

      if (!paused) {
        if (s.errorFlash > 0) s.errorFlash = Math.max(0, s.errorFlash - dt);
        if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 2.5);

        for (const st of s.streaks) {
          st.y -= st.speed * dt;
          if (st.y + st.len < 0) {
            st.y = CANVAS_H + 10;
          }
        }

        for (let i = s.popups.length - 1; i >= 0; i--) {
          const pop = s.popups[i];
          pop.y -= 36 * dt;
          pop.life -= dt;
          if (pop.life <= 0) s.popups.splice(i, 1);
        }

        for (let i = s.particles.length - 1; i >= 0; i--) {
          const p = s.particles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 220 * dt;
          p.life -= dt;
          if (p.life <= 0) s.particles.splice(i, 1);
        }

        if (gameStateRef.current === 'playing' && s.phase === 'choosing') {
          s.waveTimer = Math.max(0, s.waveTimer - dt);
          s.waveRatio = 1 - s.waveTimer / FLOOR_TIME_LIMIT;

          const secCeil = Math.ceil(s.waveTimer);
          if (secCeil !== lastSecRef.current) {
            lastSecRef.current = secCeil;
            setDisplayTimeLeft(secCeil);
          }

          if (s.waveTimer <= 0) {
            s.waveTimer = FLOOR_TIME_LIMIT;
            s.waveRatio = 0;
            lastSecRef.current = FLOOR_TIME_LIMIT;
            setDisplayTimeLeft(FLOOR_TIME_LIMIT);
            s.errorFlash = 0.45;
            s.shake = 0.45;
            s.combo = 0;
            s.popups.push({
              x: s.heroX + HERO_W / 2,
              y: s.heroY - 12,
              text: 'ZEIT!',
              color: '#fb7185',
              life: 0.9,
            });
            if (soundRef.current) playErrorSound();
            onProgressRef.current?.({ correct: false, points: 0, combo: 0 });

            const mission = currentMissionRef.current;
            if (mission) {
              setMistakes((prev) =>
                prev.some((m) => m.target === mission.target) ? prev : [...prev, mission]
              );
              onMistakeRef.current?.({
                id: `turm:${levelRef.current}:${mission.target}`,
                prompt: mission.ua,
                promptDe: mission.uaDe || mission.ua,
                answer: mission.target,
                speakText: mission.target,
                rule: mission.tip,
                ruleDe: mission.tipDe || mission.tip,
              });
            }
            setCombo(0);
            const nextHearts = Math.max(0, heartsRef.current - 1);
            heartsRef.current = nextHearts;
            setHearts(nextHearts);
            if (nextHearts <= 0) {
              scheduleTimeout(() => {
                setGameState('gameover');
                onRoundCompleteRef.current?.({ score: scoreRef.current });
              }, 320);
            }
          }
        }

        if (s.phase === 'leaping') {
          s.leapProgress = Math.min(1, s.leapProgress + dt * 2.5);
          const p = s.leapProgress;
          const endX = SLOT_CENTERS[s.targetSlot] - HERO_W / 2;
          const startY = BASE_FLOOR_Y - HERO_H;
          const endY = NEXT_FLOOR_Y - HERO_H;

          s.heroX = s.startX + (endX - s.startX) * p;
          s.heroY = startY + (endY - startY) * p - Math.sin(p * Math.PI) * 56;

          if (Math.random() < 0.6) {
            s.particles.push({
              x: s.heroX + HERO_W / 2,
              y: s.heroY + HERO_H,
              vx: (Math.random() - 0.5) * 32,
              vy: 35 + Math.random() * 40,
              size: 2.4,
              life: 0.25,
              maxLife: 0.25,
              color: s.combo >= 3 ? '#fbbf24' : '#34d399',
            });
          }
        } else if (s.phase === 'climbing') {
          s.climbProgress = Math.min(1, s.climbProgress + dt * 2.8);
          const ease = 1 - Math.pow(1 - s.climbProgress, 3);
          s.scrollOffset = ease * FLOOR_STEP;
          s.cameraY += dt * 240;
        }
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      drawTowerScene(ctx, s, now);
      ctx.restore();

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [scheduleTimeout]);

  const handleSelectPlatform = useCallback(
    (opt, slotIdx) => {
      if (gameState !== 'playing' || isPaused || phase !== 'choosing' || !currentMission) return;
      if (wrongSelected.includes(opt.text)) return;

      if (opt.isCorrect) {
        const nextCombo = combo + 1;
        const speedBonus = Math.round((animRef.current.waveTimer / FLOOR_TIME_LIMIT) * 15);
        const points = 25 + Math.min(nextCombo - 1, 5) * 5 + speedBonus;
        scoreRef.current += points;
        setScore(scoreRef.current);
        setCombo(nextCombo);
        setSolvedSlot(slotIdx);
        setPhase('leaping');

        const s = animRef.current;
        s.startX = s.heroX;
        s.targetSlot = slotIdx;
        s.combo = nextCombo;
        s.waveTimer = FLOOR_TIME_LIMIT;
        s.waveRatio = 0;
        lastSecRef.current = FLOOR_TIME_LIMIT;
        setDisplayTimeLeft(FLOOR_TIME_LIMIT);
        s.phase = 'leaping';
        s.leapProgress = 0;
        spawnParticles(SLOT_CENTERS[slotIdx], NEXT_FLOOR_Y, nextCombo >= 3 ? '#fbbf24' : '#34d399', 20);
        s.popups.push({
          x: SLOT_CENTERS[slotIdx],
          y: NEXT_FLOOR_Y - 18,
          text: `+${points} ⚡`,
          color: '#34d399',
          life: 0.85,
        });

        if (soundRef.current) {
          playJumpSound(true);
          playSuccessSound(nextCombo);
          speakGerman(currentMission.target);
        }

        onProgress?.({ correct: true, points, combo: nextCombo });

        scheduleTimeout(() => {
          const isLast = missionIndex + 1 >= missions.length;
          if (isLast) {
            if (soundRef.current) playVictorySound();
            setGameState('won');
            onRoundComplete?.({ score: scoreRef.current });
            return;
          }

          setPhase('climbing');
          animRef.current.phase = 'climbing';
          animRef.current.climbProgress = 0;

          scheduleTimeout(() => {
            const nextIdx = missionIndex + 1;
            setMissionIndex(nextIdx);
            setOptions(buildFloorOptions(missions[nextIdx]));
            setWrongSelected([]);
            setSolvedSlot(null);
            setShowHint(false);
            setPhase('choosing');

            const st = animRef.current;
            st.phase = 'choosing';
            st.scrollOffset = 0;
            st.waveTimer = FLOOR_TIME_LIMIT;
            st.waveRatio = 0;
            lastSecRef.current = FLOOR_TIME_LIMIT;
            setDisplayTimeLeft(FLOOR_TIME_LIMIT);
            st.heroX = SLOT_CENTERS[slotIdx] - HERO_W / 2;
            st.heroY = BASE_FLOOR_Y - HERO_H;
          }, 340);
        }, 400);
      } else {
        const nextHearts = Math.max(0, heartsRef.current - 1);
        heartsRef.current = nextHearts;
        setHearts(nextHearts);
        setCombo(0);
        setWrongSelected((prev) => [...prev, opt.text]);
        setMistakes((prev) =>
          prev.some((m) => m.target === currentMission.target) ? prev : [...prev, currentMission]
        );

        animRef.current.errorFlash = 0.45;
        animRef.current.shake = 0.45;
        animRef.current.combo = 0;
        spawnParticles(SLOT_CENTERS[slotIdx], NEXT_FLOOR_Y, '#fb7185', 14);

        if (soundRef.current) {
          playErrorSound();
        }

        onProgress?.({ correct: false, points: 0, combo: 0 });
        onMistake?.({
          id: `turm:${level}:${currentMission.target}`,
          prompt: currentMission.ua,
          promptDe: currentMission.uaDe || currentMission.ua,
          answer: currentMission.target,
          speakText: currentMission.target,
          rule: currentMission.tip,
          ruleDe: currentMission.tipDe || currentMission.tip,
        });

        if (nextHearts <= 0) {
          scheduleTimeout(() => {
            setGameState('gameover');
            onRoundComplete?.({ score: scoreRef.current });
          }, 320);
        }
      }
    },
    [
      gameState,
      isPaused,
      phase,
      currentMission,
      wrongSelected,
      combo,
      missionIndex,
      missions,
      onProgress,
      onRoundComplete,
      onMistake,
      level,
      spawnParticles,
      scheduleTimeout,
    ]
  );

  // Keyboard shortcuts (1-3 or ArrowLeft/ArrowUp/ArrowRight, H for hint, P for pause, Enter/Space to start)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (gameState !== 'playing') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startNewGame();
        }
        return;
      }

      if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (phase === 'choosing') setIsPaused((p) => !p);
        return;
      }

      if (isPaused || phase !== 'choosing') return;

      let slotIdx = ['1', '2', '3'].indexOf(e.key);
      if (slotIdx === -1) {
        slotIdx = ['ArrowLeft', 'ArrowUp', 'ArrowRight'].indexOf(e.key);
      }

      if (slotIdx !== -1 && options[slotIdx]) {
        e.preventDefault();
        handleSelectPlatform(options[slotIdx], slotIdx);
      } else if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setShowHint((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, isPaused, phase, options, handleSelectPlatform, startNewGame]);

  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
      {/* Top HUD */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 16px',
          marginBottom: 14,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            {t('turm.floorCounter', {
              current: gameState === 'ready' ? 0 : Math.min(missionIndex + 1, missions.length || 1),
              total: missions.length || (RUNNER_ITEMS[level] || RUNNER_ITEMS.B1).length,
            })}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {Array.from({ length: 3 }).map((_, i) => (
              <Heart
                key={i}
                size={18}
                fill={i < hearts ? '#fb7185' : 'transparent'}
                color={i < hearts ? '#fb7185' : 'rgba(148, 163, 184, 0.35)'}
              />
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {gameState === 'playing' && (
            <span
              className="mono"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: '0.86rem',
                fontWeight: 700,
                color: displayTimeLeft <= 4 ? '#fb7185' : '#fbbf24',
              }}
            >
              <Timer size={15} /> {displayTimeLeft}
              {t('common.secUnit')}
            </span>
          )}
          {combo > 1 && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: '0.84rem',
                fontWeight: 700,
                color: '#fb923c',
              }}
            >
              <Flame size={15} /> ×{combo}
            </span>
          )}
          <span className="mono" style={{ fontSize: '0.95rem', fontWeight: 800, color: '#2dd4bf' }}>
            {score} ⚡
          </span>
          {gameState === 'playing' && (
            <button
              type="button"
              className="btn-ghost desktop-only"
              onClick={() => phase === 'choosing' && setIsPaused((p) => !p)}
              title={isPaused ? t('common.resume') : t('common.pause')}
              aria-label={isPaused ? t('common.resume') : t('common.pause')}
              style={{ padding: '5px 8px' }}
            >
              {isPaused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          )}
        </div>
      </div>

      {/* Mission Prompt */}
      {gameState === 'playing' && currentMission && (
        <div
          className="glass-panel"
          style={{
            padding: '12px 16px',
            marginBottom: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            borderColor: 'rgba(45, 212, 191, 0.28)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.86rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              {t('turm.jumpLabel')}
            </span>
            <span style={{ fontSize: '1.08rem', fontWeight: 800, color: '#34d399' }}>
              «{pick(currentMission, 'ua')}»
            </span>
          </div>

          <button
            type="button"
            className="desktop-only"
            onClick={() => setShowHint((prev) => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 12px',
              borderRadius: 10,
              border: '1px solid rgba(251, 191, 36, 0.3)',
              background: showHint ? 'rgba(251, 191, 36, 0.16)' : 'rgba(255,255,255,0.04)',
              color: '#fbbf24',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Lightbulb size={14} /> {t('common.hint')}
          </button>

          {showHint && (
            <div
              style={{
                width: '100%',
                fontSize: '0.84rem',
                color: '#fde68a',
                paddingTop: 4,
              }}
            >
              💡 {pick(currentMission, 'tip')}
            </div>
          )}
        </div>
      )}

      {/* Stage: Tower Canvas + 3 Static Floor Platforms */}
      <div
        className="glass-panel turm-stage"
        style={{
          position: 'relative',
          display: 'grid',
          overflow: 'hidden',
          padding: 0,
          borderRadius: 18,
          border: '1px solid rgba(45, 212, 191, 0.25)',
        }}
      >
        <canvas
          ref={canvasRef}
          style={{
            gridArea: '1 / 1',
            alignSelf: 'center',
            display: 'block',
            width: '100%',
            height: 'auto',
            aspectRatio: `${CANVAS_W} / ${CANVAS_H}`,
          }}
        />

        {/* 3 Static Holographic Platforms on the Next Floor */}
        {gameState === 'playing' && !isPaused && phase === 'choosing' && (
          <div
            className="turm-platforms-grid"
            style={{
              position: 'absolute',
              top: '28%',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '84%',
              zIndex: 4,
            }}
          >
            {options.map((opt, idx) => {
              const isWrong = wrongSelected.includes(opt.text);
              const isSolved = solvedSlot === idx;

              return (
                <button
                  key={opt.text}
                  type="button"
                  disabled={isWrong}
                  onClick={() => handleSelectPlatform(opt, idx)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    padding: '12px 10px',
                    minHeight: 68,
                    borderRadius: 14,
                    border: `1.5px solid ${
                      isSolved
                        ? '#34d399'
                        : isWrong
                          ? 'rgba(251, 113, 133, 0.55)'
                          : 'rgba(45, 212, 191, 0.55)'
                    }`,
                    borderBottomWidth: 4,
                    background: isSolved
                      ? 'rgba(16, 185, 129, 0.28)'
                      : isWrong
                        ? 'rgba(251, 113, 133, 0.14)'
                        : 'rgba(15, 23, 42, 0.9)',
                    backdropFilter: 'blur(8px)',
                    color: isWrong ? '#fda4af' : '#f8fafc',
                    fontSize: '0.94rem',
                    fontWeight: 700,
                    textAlign: 'center',
                    cursor: isWrong ? 'not-allowed' : 'pointer',
                    opacity: isWrong ? 0.55 : 1,
                    transition: 'transform 0.12s ease, border-color 0.15s ease, background 0.15s ease',
                    boxShadow: isWrong ? 'none' : '0 8px 20px rgba(2, 6, 23, 0.5)',
                  }}
                >
                  <span
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 6,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      background: isWrong
                        ? 'rgba(251, 113, 133, 0.22)'
                        : 'rgba(45, 212, 191, 0.18)',
                      color: isWrong ? '#fb7185' : '#2dd4bf',
                    }}
                  >
                    {idx + 1}
                  </span>
                  <span style={{ lineHeight: 1.25 }}>{opt.text}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Pause Overlay */}
        {gameState === 'playing' && isPaused && (
          <div
            className="turm-overlay"
            style={{
              gridArea: '1 / 1',
              position: 'relative',
              background: 'rgba(7, 11, 26, 0.9)',
              backdropFilter: 'blur(8px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 24,
              textAlign: 'center',
              gap: 12,
              zIndex: 12,
            }}
          >
            <h3 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>{t('turm.pausedTitle')}</h3>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)', maxWidth: 360 }}>
              {t('common.pausedHint')}
            </p>
            <button type="button" className="btn-primary" onClick={() => setIsPaused(false)}>
              <Play size={17} /> {t('common.resume')}
            </button>
          </div>
        )}

        {/* Ready / Won / GameOver Overlay */}
        {gameState !== 'playing' && (
          <div
            className="turm-overlay"
            style={{
              gridArea: '1 / 1',
              position: 'relative',
              background: 'rgba(7, 11, 26, 0.84)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 24,
              textAlign: 'center',
              zIndex: 10,
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background:
                  gameState === 'gameover'
                    ? 'rgba(251, 113, 133, 0.16)'
                    : 'rgba(45, 212, 191, 0.16)',
                color: gameState === 'gameover' ? '#fb7185' : '#2dd4bf',
                marginBottom: 12,
              }}
            >
              {gameState === 'gameover' ? <ShieldAlert size={24} /> : <Sparkles size={24} />}
            </div>

            <h3 style={{ margin: '0 0 8px', fontSize: '1.35rem', fontWeight: 800 }}>
              {gameState === 'ready'
                ? t('turm.readyTitle', { level })
                : gameState === 'won'
                  ? t('turm.wonTitle', { level, score })
                  : t('turm.gameOverTitle', { score })}
            </h3>

            <p
              style={{
                margin: '0 0 18px',
                maxWidth: 460,
                fontSize: '0.92rem',
                color: 'var(--text-muted)',
                lineHeight: 1.5,
              }}
            >
              {gameState === 'ready'
                ? t('turm.readyDesc')
                : t('turm.endStats', {
                    correct: missions.length - mistakes.length,
                    total: missions.length,
                  })}
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => startNewGame()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 22px',
                  fontSize: '0.95rem',
                }}
              >
                {gameState === 'ready' ? <Play size={17} /> : <RotateCcw size={17} />}
                {gameState === 'ready' ? t('common.start') : t('common.playAgain')}
              </button>

              {(gameState === 'won' || gameState === 'gameover') && mistakes.length > 0 && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => startNewGame(mistakes)}
                  style={{
                    padding: '10px 18px',
                    fontSize: '0.9rem',
                    borderColor: 'rgba(251, 191, 36, 0.4)',
                    color: '#fbbf24',
                  }}
                >
                  {t('turm.retryMistakes', { count: mistakes.length })}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Keyboard Hint */}
      <div
        className="thumb-bar-hint desktop-only"
        style={{
          marginTop: 10,
          textAlign: 'center',
          fontSize: '0.8rem',
          color: 'var(--text-muted)',
        }}
      >
        {t('turm.controlsHint')}
      </div>

      {gameState === 'playing' && !isPaused && (
        <div className="thumb-bar mobile-only" style={{ marginTop: 12, justifyContent: 'space-between' }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setShowHint((prev) => !prev)}
            style={{
              flex: 1,
              fontSize: '0.84rem',
              borderColor: 'rgba(251, 191, 36, 0.35)',
              background: showHint ? 'rgba(251, 191, 36, 0.16)' : undefined,
              color: '#fbbf24',
            }}
          >
            <Lightbulb size={15} /> {t('common.hint')}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => phase === 'choosing' && setIsPaused((p) => !p)}
            title={isPaused ? t('common.resume') : t('common.pause')}
            aria-label={isPaused ? t('common.resume') : t('common.pause')}
          >
            {isPaused ? <Play size={16} /> : <Pause size={16} />}
          </button>
        </div>
      )}

      {/* Mistakes Review Card */}
      {(gameState === 'won' || gameState === 'gameover') && mistakes.length > 0 && (
        <div className="glass-panel" style={{ marginTop: 16, padding: 18 }}>
          <h4 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: 700, color: '#fbbf24' }}>
            {t('turm.reviewTitle', { count: mistakes.length })}
          </h4>
          <div style={{ display: 'grid', gap: 10 }}>
            {mistakes.map((item) => (
              <div
                key={item.target}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'rgba(15, 23, 42, 0.55)',
                  border: '1px solid rgba(148, 163, 184, 0.14)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, color: '#34d399', fontSize: '0.96rem' }}>
                    {item.target}{' '}
                    <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                      — {pick(item, 'ua')}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    {pick(item, 'tip')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => speakGerman(item.target)}
                  title={t('common.speak')}
                  aria-label={t('common.speak')}
                  style={{
                    flexShrink: 0,
                    minWidth: 44,
                    minHeight: 44,
                    padding: 10,
                    borderRadius: 10,
                    border: '1px solid rgba(45, 212, 191, 0.3)',
                    background: 'rgba(45, 212, 191, 0.1)',
                    color: '#2dd4bf',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Volume2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
