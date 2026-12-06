import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Heart,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  Flame,
  Target,
  Volume2,
  Lightbulb,
} from 'lucide-react';
import { RUNNER_ITEMS } from '../../data/gameData';
import {
  playJumpSound,
  playSuccessSound,
  playErrorSound,
  playVictorySound,
  speakGerman,
} from '../../utils/sound';
import { useLanguage } from '../../i18n/LanguageContext';

const CANVAS_W = 760;
const CANVAS_H = 310;
const GROUND_Y = 250;
const PLAYER_X = 95;
const PLAYER_W = 34;
const PLAYER_H = 44;

const SPEED_PRESETS = {
  slow: 0.8,
  normal: 1.0,
  fast: 1.25,
};

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createStars() {
  return Array.from({ length: 36 }, (_, i) => ({
    x: ((i * 73) % CANVAS_W),
    y: ((i * 41) % (GROUND_Y - 65)) + 10,
    r: (i % 3) * 0.5 + 0.6,
    speed: (i % 5) * 3.5 + 10,
  }));
}

function createBuildings() {
  return Array.from({ length: 12 }, (_, i) => ({
    x: i * 85,
    w: 50 + (i % 3) * 18,
    h: 48 + ((i * 37) % 85),
    seed: i,
  }));
}

function getBaseSpeed(level, speedMode) {
  const levelSpeed = level === 'C1' ? 225 : level === 'B2' ? 210 : 195;
  return levelSpeed * (SPEED_PRESETS[speedMode] || 1);
}

function drawScene(ctx, s, timeMs) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (s.shake > 0) {
    ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
  }

  // Sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  grad.addColorStop(0, '#090e1f');
  grad.addColorStop(1, '#121b38');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Subtle horizon glow
  const glow = ctx.createRadialGradient(CANVAS_W * 0.72, GROUND_Y - 30, 10, CANVAS_W * 0.72, GROUND_Y - 30, 220);
  glow.addColorStop(0, s.combo >= 3 ? 'rgba(251, 191, 36, 0.12)' : 'rgba(56, 189, 248, 0.1)');
  glow.addColorStop(1, 'rgba(9, 14, 31, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

  // Stars
  for (const st of s.stars) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fever speed lines
  if (s.combo >= 3) {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.15)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      const ly = 32 + i * 34;
      const lx = ((CANVAS_W - ((timeMs * 0.45 + i * 140) % (CANVAS_W + 120))));
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + 75, ly);
      ctx.stroke();
    }
  }

  // Parallax buildings with lit windows
  for (const b of s.buildings) {
    ctx.fillStyle = 'rgba(26, 37, 68, 0.72)';
    ctx.fillRect(b.x, GROUND_Y - b.h, b.w, b.h);

    ctx.fillStyle = 'rgba(129, 140, 248, 0.18)';
    for (let wy = GROUND_Y - b.h + 10; wy < GROUND_Y - 14; wy += 14) {
      for (let wx = b.x + 8; wx < b.x + b.w - 10; wx += 12) {
        if ((wx + wy + b.seed) % 3 !== 0) {
          ctx.fillRect(wx, wy, 5, 7);
        }
      }
    }
  }

  // Ground
  ctx.fillStyle = '#0b1021';
  ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);

  ctx.strokeStyle = s.combo >= 3 ? '#fbbf24' : '#38bdf8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(CANVAS_W, GROUND_Y);
  ctx.stroke();

  ctx.strokeStyle = s.combo >= 3 ? 'rgba(251, 191, 36, 0.16)' : 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 2;
  for (let gx = -s.bgOffset; gx < CANVAS_W; gx += 44) {
    ctx.beginPath();
    ctx.moveTo(gx, GROUND_Y);
    ctx.lineTo(gx - 24, CANVAS_H);
    ctx.stroke();
  }

  // Double-jump rings
  for (const ring of s.rings) {
    const progress = 1 - ring.life / ring.maxLife;
    const radius = ring.r + (ring.maxR - ring.r) * progress;
    ctx.strokeStyle = `rgba(56, 189, 248, ${(ring.life / ring.maxLife) * 0.75})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(ring.x, ring.y, radius, radius * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Motion trail
  for (const tr of s.trail) {
    ctx.fillStyle =
      s.combo >= 3
        ? `rgba(251, 191, 36, ${tr.life * 1.4})`
        : `rgba(56, 189, 248, ${tr.life * 1.3})`;
    ctx.beginPath();
    ctx.arc(tr.x, tr.y, 7 * (tr.life / 0.25), 0, Math.PI * 2);
    ctx.fill();
  }

  // Player (blink during invulnerability)
  const isVisible = s.invulnTimer <= 0 || Math.floor(s.invulnTimer * 14) % 2 === 0;
  if (isVisible) {
    const isInAir = s.playerY < GROUND_Y - PLAYER_H - 2;
    const legSwing = isInAir ? 6 : Math.sin(s.runCycle) * 7;
    const bodyColor = s.combo >= 3 ? '#fbbf24' : '#38bdf8';

    // Trailing scarf
    ctx.strokeStyle = s.combo >= 3 ? '#f97316' : '#818cf8';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(PLAYER_X + 10, s.playerY + 15);
    ctx.quadraticCurveTo(
      PLAYER_X - 4,
      s.playerY + 13 + Math.sin(s.runCycle * 1.4) * 4,
      PLAYER_X - 14,
      s.playerY + 18 + (isInAir ? 3 : Math.cos(s.runCycle) * 3),
    );
    ctx.stroke();

    // Legs
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(PLAYER_X + 12, s.playerY + 30);
    ctx.lineTo(PLAYER_X + 12 - legSwing, s.playerY + PLAYER_H);
    ctx.moveTo(PLAYER_X + 22, s.playerY + 30);
    ctx.lineTo(PLAYER_X + 22 + legSwing, s.playerY + PLAYER_H);
    ctx.stroke();

    // Torso
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(PLAYER_X + 4, s.playerY + 12, PLAYER_W - 8, 22, 7);
    ctx.fill();

    // Head + visor
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(PLAYER_X + PLAYER_W / 2, s.playerY + 8, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#090e1f';
    ctx.fillRect(PLAYER_X + PLAYER_W / 2 + 1, s.playerY + 5, 6, 4);
  }

  // Unified Indigo Cards (no color cheating — must read!)
  for (const item of s.items) {
    const floatOffset = item.isAirborne ? Math.sin(timeMs * 0.0045 + item.phase) * 3.5 : 0;
    const drawY = item.y + floatOffset;

    ctx.fillStyle = 'rgba(30, 41, 82, 0.94)';
    ctx.strokeStyle = '#818cf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(item.x, drawY, item.w, item.h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13.5px Plus Jakarta Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.text, item.x + item.w / 2, drawY + item.h / 2);
  }

  // Particles
  for (const p of s.particles) {
    ctx.globalAlpha = p.life / p.maxLife;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Popups
  for (const pop of s.popups) {
    ctx.globalAlpha = Math.min(1, pop.life * 1.5);
    ctx.fillStyle = pop.color;
    ctx.font = 'bold 15px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(pop.text, pop.x + 15, pop.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

export default function LanguageRunner({ level, soundEnabled, onProgress }) {
  const { t, pick } = useLanguage();
  const canvasRef = useRef(null);
  const [gameState, setGameState] = useState('ready'); // ready | playing | paused | won | gameover
  const [speedMode, setSpeedMode] = useState('normal'); // slow | normal | fast
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [combo, setCombo] = useState(0);
  const [missionIdx, setMissionIdx] = useState(0);
  const [missions, setMissions] = useState([]);
  const [learnedWords, setLearnedWords] = useState([]);
  const [mistakeMissions, setMistakeMissions] = useState([]);
  const [showHint, setShowHint] = useState(false);
  const [lastEvent, setLastEvent] = useState('');

  const tRef = useRef(t);
  const pickRef = useRef(pick);
  const soundRef = useRef(soundEnabled);
  const progressRef = useRef(onProgress);

  useEffect(() => {
    tRef.current = t;
    pickRef.current = pick;
    soundRef.current = soundEnabled;
    progressRef.current = onProgress;
  }, [t, pick, soundEnabled, onProgress]);

  const stateRef = useRef({
    playerY: GROUND_Y - PLAYER_H,
    velY: 0,
    jumpsUsed: 0,
    runCycle: 0,
    items: [],
    particles: [],
    popups: [],
    trail: [],
    rings: [],
    stars: createStars(),
    buildings: createBuildings(),
    spawnTimer: 0.4,
    baseSpeed: 205,
    speed: 205,
    score: 0,
    lives: 3,
    combo: 0,
    invulnTimer: 0,
    missionIdx: 0,
    missions: [],
    waveStep: 0,
    lastWasTarget: false,
    lastDecoy: '',
    shake: 0,
    lastTime: 0,
    bgOffset: 0,
  });

  // HiDPI canvas setup + initial static render
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;
    const ctx = canvas.getContext('2d');
    if (ctx && gameState !== 'playing') {
      drawScene(ctx, stateRef.current, 0);
    }
  }, [gameState]);

  const startGame = useCallback(
    (customDeck = null) => {
      const sourceDeck =
        Array.isArray(customDeck) && customDeck.length > 0
          ? customDeck
          : RUNNER_ITEMS[level] || RUNNER_ITEMS.B1;
      const deck = shuffle(sourceDeck);
      const prevStars = stateRef.current.stars;
      const prevBuildings = stateRef.current.buildings;
      const baseSpeed = getBaseSpeed(level, speedMode);

      stateRef.current = {
        playerY: GROUND_Y - PLAYER_H,
        velY: 0,
        jumpsUsed: 0,
        runCycle: 0,
        items: [],
        particles: [],
        popups: [],
        trail: [],
        rings: [],
        stars: prevStars,
        buildings: prevBuildings,
        spawnTimer: 0.35,
        baseSpeed,
        speed: baseSpeed,
        score: 0,
        lives: 3,
        combo: 0,
        invulnTimer: 0,
        missionIdx: 0,
        missions: deck,
        waveStep: 0,
        lastWasTarget: false,
        lastDecoy: '',
        shake: 0,
        lastTime: 0,
        bgOffset: 0,
      };

      setMissions(deck);
      setMissionIdx(0);
      setScore(0);
      setLives(3);
      setCombo(0);
      setLearnedWords([]);
      setMistakeMissions([]);
      setShowHint(false);
      setLastEvent(tRef.current('runner.startEvent'));
      setGameState('playing');
    },
    [level, speedMode],
  );

  const togglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev === 'playing') return 'paused';
      if (prev === 'paused') {
        stateRef.current.lastTime = 0;
        return 'playing';
      }
      return prev;
    });
  }, []);

  const jump = useCallback(() => {
    if (gameState !== 'playing') return;
    const s = stateRef.current;
    if (s.jumpsUsed < 3) {
      const jumpIdx = s.jumpsUsed;
      const isAirJump = jumpIdx >= 1;
      s.velY = jumpIdx === 0 ? -520 : jumpIdx === 1 ? -460 : -400;
      s.jumpsUsed += 1;

      if (soundRef.current) {
        playJumpSound(isAirJump);
      }

      if (isAirJump) {
        s.rings.push({
          x: PLAYER_X + PLAYER_W / 2,
          y: s.playerY + PLAYER_H,
          r: 8,
          maxR: jumpIdx === 2 ? 34 : 28,
          life: 0.28,
          maxLife: 0.28,
        });
      }

      for (let i = 0; i < 6; i++) {
        s.particles.push({
          x: PLAYER_X + PLAYER_W / 2,
          y: s.playerY + PLAYER_H,
          vx: (Math.random() - 0.5) * 90 - 40,
          vy: Math.random() * 40 + 10,
          life: 0.35,
          maxLife: 0.35,
          color: jumpIdx === 2 ? '#34d399' : jumpIdx === 1 ? '#818cf8' : '#38bdf8',
          size: 3.5,
        });
      }
    }
  }, [gameState]);

  const fastFall = useCallback(() => {
    if (gameState !== 'playing') return;
    const s = stateRef.current;
    if (s.playerY < GROUND_Y - PLAYER_H - 2) {
      s.velY = Math.max(s.velY, 560);
    }
  }, [gameState]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (gameState === 'playing' || gameState === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (gameState === 'paused') {
          togglePause();
        } else if (gameState !== 'playing') {
          startGame();
        } else {
          jump();
        }
        return;
      }

      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        if (gameState === 'playing') {
          e.preventDefault();
          fastFall();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, jump, fastFall, startGame, togglePause]);

  useEffect(() => {
    if (gameState !== 'playing') return;

    let rafId = null;

    const spawnParticles = (x, y, color, count = 14) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = Math.random() * 170 + 50;
        stateRef.current.particles.push({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          life: 0.55,
          maxLife: 0.55,
          color,
          size: Math.random() * 4 + 2.5,
        });
      }
    };

    const spawnNextCard = () => {
      const s = stateRef.current;
      const currentMission = s.missions[s.missionIdx];
      if (!currentMission) return;

      const hasTargetOnScreen = s.items.some((it) => it.isTarget);
      const shouldSpawnTarget =
        !s.lastWasTarget && !hasTargetOnScreen && (s.waveStep >= 2 || Math.random() < 0.45);

      let text;
      if (shouldSpawnTarget) {
        text = currentMission.target;
        s.lastWasTarget = true;
        s.waveStep = 0;
      } else {
        const availableDecoys = currentMission.decoys.filter((d) => d !== s.lastDecoy);
        const pool = availableDecoys.length > 0 ? availableDecoys : currentMission.decoys;
        text = pool[Math.floor(Math.random() * pool.length)];
        s.lastDecoy = text;
        s.lastWasTarget = false;
        s.waveStep += 1;
      }

      const width = Math.max(118, text.length * 9.5 + 30);
      const isAirborne = shouldSpawnTarget && Math.random() < 0.55;
      const yPos = shouldSpawnTarget
        ? isAirborne
          ? GROUND_Y - 128
          : GROUND_Y - 46
        : GROUND_Y - 38;

      s.items.push({
        x: CANVAS_W + 30,
        y: yPos,
        w: width,
        h: 36,
        text,
        isTarget: shouldSpawnTarget,
        isAirborne,
        phase: Math.random() * Math.PI * 2,
      });
    };

    const loop = (timestamp) => {
      const s = stateRef.current;
      if (!s.lastTime) s.lastTime = timestamp;
      const dt = Math.min(0.045, (timestamp - s.lastTime) / 1000);
      s.lastTime = timestamp;

      // Gentle speed ramp with combo
      s.speed = s.baseSpeed + Math.min(35, s.combo * 5);

      if (s.invulnTimer > 0) {
        s.invulnTimer = Math.max(0, s.invulnTimer - dt);
      }

      // Physics
      s.velY += 1450 * dt;
      s.playerY += s.velY * dt;
      if (s.playerY < 8) {
        s.playerY = 8;
        if (s.velY < 0) s.velY = 0;
      }
      if (s.playerY >= GROUND_Y - PLAYER_H) {
        s.playerY = GROUND_Y - PLAYER_H;
        s.velY = 0;
        s.jumpsUsed = 0;
        s.runCycle += dt * 13;
      }

      if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 28);

      s.trail.push({ x: PLAYER_X + 6, y: s.playerY + PLAYER_H / 2, life: 0.25 });
      s.trail = s.trail
        .map((tr) => ({ ...tr, x: tr.x - s.speed * dt * 0.6, life: tr.life - dt }))
        .filter((tr) => tr.life > 0);

      s.rings = s.rings
        .map((r) => ({ ...r, x: r.x - s.speed * dt * 0.4, life: r.life - dt }))
        .filter((r) => r.life > 0);

      for (const st of s.stars) {
        st.x -= st.speed * dt;
        if (st.x < 0) st.x = CANVAS_W;
      }
      for (const b of s.buildings) {
        b.x -= s.speed * 0.22 * dt;
        if (b.x + b.w < 0) b.x = CANVAS_W + 40;
      }

      s.bgOffset = (s.bgOffset + s.speed * dt) % 44;
      s.spawnTimer -= dt;
      if (s.spawnTimer <= 0) {
        spawnNextCard();
        s.spawnTimer = 1.45 + Math.random() * 0.45;
      }

      const pRect = { x: PLAYER_X + 4, y: s.playerY + 4, w: PLAYER_W - 8, h: PLAYER_H - 6 };
      const remaining = [];
      const activeMission = s.missions[s.missionIdx];

      for (const item of s.items) {
        item.x -= s.speed * dt;
        const hit =
          pRect.x < item.x + item.w &&
          pRect.x + pRect.w > item.x &&
          pRect.y < item.y + item.h &&
          pRect.y + pRect.h > item.y;

        if (hit && activeMission) {
          const isCorrectHit = item.text === activeMission.target;

          if (isCorrectHit) {
            s.combo += 1;
            const isFever = s.combo >= 3;
            const gained = isFever ? 40 : 25;
            s.score += gained;
            setScore(s.score);
            setCombo(s.combo);
            progressRef.current?.({ correct: true, points: gained, combo: s.combo });

            setLearnedWords((prev) => [...prev, { ...activeMission, status: 'ok' }]);
            spawnParticles(item.x + item.w / 2, item.y + item.h / 2, isFever ? '#fbbf24' : '#34d399', 18);
            s.popups.push({
              x: PLAYER_X + 12,
              y: s.playerY - 12,
              text: isFever ? `+${gained} FEVER!` : `+${gained} SK`,
              color: isFever ? '#fbbf24' : '#34d399',
              life: 0.9,
            });
            setLastEvent(`✓ ${activeMission.target} — ${activeMission.ua} (${pickRef.current(activeMission, 'tip')})`);

            if (soundRef.current) {
              playSuccessSound(s.combo);
              speakGerman(activeMission.target);
            }

            // Advance to next mission and clear old cards
            s.missionIdx += 1;
            s.waveStep = 0;
            s.lastWasTarget = false;
            s.lastDecoy = '';
            s.items = [];
            s.spawnTimer = 0.55;
            setMissionIdx(s.missionIdx);
            setShowHint(false);

            if (s.missionIdx >= s.missions.length) {
              setGameState('won');
              if (soundRef.current) playVictorySound();
              return;
            }
            break;
          } else if (s.invulnTimer <= 0) {
            s.lives -= 1;
            s.combo = 0;
            s.shake = 10;
            s.invulnTimer = 1.05;
            setLives(s.lives);
            setCombo(0);
            progressRef.current?.({ correct: false });
            setMistakeMissions((prev) =>
              prev.some((m) => m.target === activeMission.target) ? prev : [...prev, activeMission],
            );

            spawnParticles(item.x + item.w / 2, item.y + item.h / 2, '#fb7185', 18);
            s.popups.push({
              x: PLAYER_X,
              y: s.playerY - 12,
              text: tRef.current('runner.wrongPopup'),
              color: '#fb7185',
              life: 0.9,
            });
            setLastEvent(tRef.current('runner.wrongEvent', { word: item.text, target: activeMission.ua }));
            if (soundRef.current) playErrorSound();
            if (s.lives <= 0) {
              setLearnedWords((prev) => [...prev, { ...activeMission, status: 'missed' }]);
              setGameState('gameover');
              return;
            }
          } else {
            // During brief invulnerability frames, ignore decoy collision
            remaining.push(item);
          }
        } else if (item.x + item.w > -30) {
          remaining.push(item);
        } else if (item.isTarget) {
          // Missed target passed off-screen: remind player & bring it back sooner
          s.waveStep = 2;
          s.lastWasTarget = false;
          s.popups.push({
            x: 68,
            y: GROUND_Y - 72,
            text: tRef.current('runner.missedPopup'),
            color: '#94a3b8',
            life: 0.75,
          });
        }
      }

      if (s.items.length > 0) {
        s.items = remaining;
      }

      s.particles = s.particles
        .map((p) => ({
          ...p,
          x: p.x + p.vx * dt,
          y: p.y + p.vy * dt,
          life: p.life - dt,
        }))
        .filter((p) => p.life > 0);

      s.popups = s.popups
        .map((pop) => ({ ...pop, y: pop.y - 42 * dt, life: pop.life - dt }))
        .filter((pop) => pop.life > 0);

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) drawScene(ctx, s, timestamp);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [gameState]);

  const currentMission = missions[missionIdx];
  const progressPct = missions.length ? Math.min(100, (missionIdx / missions.length) * 100) : 0;

  return (
    <div style={{ maxWidth: 800, margin: '0 auto' }}>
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
          {combo >= 3 && (
            <span
              className="mono animate-pop"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '3px 10px',
                borderRadius: 99,
                background: 'rgba(251, 191, 36, 0.2)',
                color: '#fbbf24',
                fontSize: '0.8rem',
                fontWeight: 800,
              }}
            >
              <Flame size={13} /> FEVER x{combo}
            </span>
          )}
        </div>

        <span className="mono" style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
          {t('runner.missionCounter', {
            current: Math.min(missionIdx + 1, missions.length || 8),
            total: missions.length || 8,
          })}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {(gameState === 'playing' || gameState === 'paused') && (
            <button
              onClick={togglePause}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 10px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.06)',
                color: '#e2e8f0',
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
              title={gameState === 'paused' ? t('runner.resume') : t('runner.pause')}
            >
              {gameState === 'paused' ? <Play size={14} /> : <Pause size={14} />}
              {gameState === 'paused' ? t('runner.resume') : t('runner.pause')}
            </button>
          )}
          <span className="mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
            ⚡ {score} SK
          </span>
        </div>
      </div>

      {/* Active Target Mission Banner */}
      {(gameState === 'playing' || gameState === 'paused') && currentMission && (
        <div
          className="glass-panel animate-pop"
          style={{
            padding: '12px 18px',
            marginBottom: 12,
            borderColor: 'rgba(52, 211, 153, 0.45)',
            background: 'rgba(52, 211, 153, 0.1)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Target size={20} color="#34d399" />
              <span style={{ fontSize: '1.08rem', fontWeight: 800 }}>
                {t('runner.catchLabel')} <span style={{ color: '#34d399' }}>«{currentMission.ua}»</span>
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowHint((prev) => !prev);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '4px 10px',
                  borderRadius: 99,
                  border: '1px solid rgba(251, 191, 36, 0.4)',
                  background: showHint ? 'rgba(251, 191, 36, 0.2)' : 'rgba(251, 191, 36, 0.08)',
                  color: '#fbbf24',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Lightbulb size={13} /> {t('runner.hintButton')}
              </button>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {t('runner.jumpHint')}
              </span>
            </div>
          </div>

          {showHint && (
            <div
              style={{
                fontSize: '0.84rem',
                color: '#fde68a',
                paddingTop: 4,
                borderTop: '1px solid rgba(251, 191, 36, 0.2)',
              }}
            >
              💡 {pick(currentMission, 'tip')}
            </div>
          )}
        </div>
      )}

      {/* Progress Bar */}
      <div
        style={{
          height: 6,
          borderRadius: 99,
          background: 'rgba(255,255,255,0.08)',
          marginBottom: 14,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${progressPct}%`,
            background: 'linear-gradient(90deg, #38bdf8, #34d399)',
            transition: 'width 0.25s ease',
          }}
        />
      </div>

      {/* Canvas */}
      <div
        className="glass-panel"
        style={{ position: 'relative', overflow: 'hidden', padding: 10, cursor: 'pointer' }}
        onPointerDown={gameState === 'playing' ? jump : undefined}
      >
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 14, aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
        />

        {gameState !== 'playing' && (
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
              padding: 20,
              overflowY: 'auto',
            }}
          >
            <div style={{ fontSize: '2.2rem', marginBottom: 6 }}>
              {gameState === 'won'
                ? '🏆'
                : gameState === 'ready'
                ? '🏃'
                : gameState === 'paused'
                ? '⏸️'
                : '💥'}
            </div>
            <h3 style={{ margin: '0 0 6px', fontSize: '1.35rem' }}>
              {gameState === 'won'
                ? t('runner.wonTitle', { level, score })
                : gameState === 'ready'
                ? t('runner.readyTitle', { level })
                : gameState === 'paused'
                ? t('runner.pausedTitle')
                : t('runner.gameOverTitle', { score })}
            </h3>

            {gameState === 'ready' && (
              <p style={{ margin: '0 0 14px', color: 'var(--text-muted)', maxWidth: 460, fontSize: '0.92rem' }}>
                {t('runner.readyDesc')}
              </p>
            )}

            {(gameState === 'won' || gameState === 'gameover') && learnedWords.length > 0 && (
              <div
                style={{
                  width: '100%',
                  maxWidth: 540,
                  margin: '8px 0 14px',
                  textAlign: 'left',
                  maxHeight: 135,
                  overflowY: 'auto',
                  padding: '8px 12px',
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.05)',
                }}
              >
                {learnedWords.map((w, i) => (
                  <div
                    key={i}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '5px 0',
                      borderBottom: '1px solid rgba(255,255,255,0.06)',
                      fontSize: '0.84rem',
                    }}
                  >
                    <div>
                      <strong style={{ color: w.status === 'ok' ? '#34d399' : '#fb7185' }}>
                        {w.target}
                      </strong>{' '}
                      — {w.ua}
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {pick(w, 'tip')}
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        speakGerman(w.target);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#38bdf8',
                        cursor: 'pointer',
                        padding: 3,
                        flexShrink: 0,
                      }}
                      title={t('common.speak')}
                    >
                      <Volume2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Speed selector on ready / end screens */}
            {gameState !== 'paused' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  marginBottom: 14,
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                }}
              >
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginRight: 4 }}>
                  {t('runner.speedLabel')}
                </span>
                {[
                  { id: 'slow', label: t('runner.speedSlow') },
                  { id: 'normal', label: t('runner.speedNormal') },
                  { id: 'fast', label: t('runner.speedFast') },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setSpeedMode(opt.id)}
                    style={{
                      padding: '4px 11px',
                      borderRadius: 99,
                      border:
                        speedMode === opt.id
                          ? '1px solid #38bdf8'
                          : '1px solid rgba(255,255,255,0.14)',
                      background:
                        speedMode === opt.id
                          ? 'rgba(56, 189, 248, 0.2)'
                          : 'rgba(255,255,255,0.04)',
                      color: speedMode === opt.id ? '#38bdf8' : 'var(--text-muted)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              {gameState === 'paused' ? (
                <button className="btn-primary" onClick={togglePause}>
                  <Play size={17} /> {t('runner.resume')}
                </button>
              ) : (
                <button className="btn-primary" onClick={() => startGame()}>
                  {gameState === 'ready' ? (
                    <>
                      <Play size={17} /> {t('common.start')}
                    </>
                  ) : (
                    <>
                      <RotateCcw size={17} /> {t('common.retry')}
                    </>
                  )}
                </button>
              )}

              {(gameState === 'won' || gameState === 'gameover') && mistakeMissions.length > 0 && (
                <button
                  onClick={() => startGame(mistakeMissions)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '10px 16px',
                    borderRadius: 12,
                    border: '1px solid rgba(251, 191, 36, 0.45)',
                    background: 'rgba(251, 191, 36, 0.14)',
                    color: '#fbbf24',
                    fontWeight: 700,
                    fontSize: '0.92rem',
                    cursor: 'pointer',
                  }}
                >
                  <Sparkles size={16} />
                  {t('runner.retryMistakes', { count: mistakeMissions.length })}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div
        className="glass-panel"
        style={{
          marginTop: 12,
          padding: '11px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          fontSize: '0.9rem',
        }}
      >
        <Sparkles size={17} color="#34d399" style={{ flexShrink: 0 }} />
        <span>{gameState === 'ready' ? t('runner.readyEvent') : lastEvent}</span>
      </div>
    </div>
  );
}
