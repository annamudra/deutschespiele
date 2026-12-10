import { useEffect, useLayoutEffect, useState, useRef, useCallback, lazy, Suspense } from 'react';
import {
  Zap,
  Layers,
  Target,
  Volume2,
  VolumeX,
  ArrowLeft,
  Sparkles,
  Stethoscope,
  Atom,
  Flame,
  ChevronsUp,
  Gamepad2,
  RotateCcw,
  Trophy,
  Scale,
  BookOpenCheck,
  Shuffle,
  Gauge,
  CheckCircle2,
  User,
  Cloud,
  TrainFront,
  FlaskConical,
  ArrowLeftRight,
  Dices,
  Star,
} from 'lucide-react';
import { LEVELS } from './data/levels';
import { useLanguage } from './i18n/useLanguage';
import { stopSpeech, getSpeechRate, setSpeechRate } from './utils/sound';
import { safeGetItem, safeSetItem, safeRemoveItem } from './utils/storage';
import { getSupabase, fetchCloudProgress, upsertCloudProgress } from './utils/supabaseClient';
import AuthModal from './components/AuthModal';
import {
  createEmptySprachkraft,
  applyAttempt,
  recordGameRound,
  getGameStats,
  getSprachkraftMeta,
  loadSprachkraft,
  saveSprachkraft,
} from './utils/sprachkraft';
import {
  loadMistakes,
  saveMistakes,
  addMistake,
  reviewMistake,
  removeMistake,
  clearMistakes,
} from './utils/mistakeBank';

const ArtikelStorm = lazy(() => import('./components/games/ArtikelStorm'));
const ContextDuel = lazy(() => import('./components/games/ContextDuel'));
const PairMatrix = lazy(() => import('./components/games/PairMatrix'));
const SatzChirurg = lazy(() => import('./components/games/SatzChirurg'));
const PrefixLab = lazy(() => import('./components/games/PrefixLab'));
const SwipeDuel = lazy(() => import('./components/games/SwipeDuel'));
const NeonTurm = lazy(() => import('./components/games/NeonTurm'));
const WordSnake = lazy(() => import('./components/games/WordSnake'));
const KasusSprint = lazy(() => import('./components/games/KasusSprint'));
const SatzExpress = lazy(() => import('./components/games/SatzExpress'));
const WortAlchemie = lazy(() => import('./components/games/WortAlchemie'));
const StilSwitch = lazy(() => import('./components/games/StilSwitch'));
const MistakeTrainer = lazy(() => import('./components/MistakeTrainer'));
const DailyMix = lazy(() => import('./components/DailyMix'));

const GAMES = [
  { id: 'swipe', category: 'grammar', icon: Flame, color: '#fb923c', bg: 'rgba(251, 146, 60, 0.14)' },
  { id: 'turm', category: 'arcade', icon: ChevronsUp, color: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.14)' },
  { id: 'snake', category: 'arcade', icon: Gamepad2, color: '#a3e635', bg: 'rgba(163, 230, 53, 0.14)' },
  { id: 'artikel', category: 'arcade', icon: Target, color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)' },
  { id: 'chirurg', category: 'grammar', icon: Stethoscope, color: '#fb7185', bg: 'rgba(251, 113, 133, 0.14)' },
  { id: 'prefix', category: 'vocab', icon: Atom, color: '#f472b6', bg: 'rgba(244, 114, 182, 0.14)' },
  { id: 'duel', category: 'grammar', icon: Zap, color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)' },
  { id: 'matrix', category: 'vocab', icon: Layers, color: '#34d399', bg: 'rgba(52, 211, 153, 0.14)' },
  { id: 'kasus', category: 'grammar', icon: Scale, color: '#818cf8', bg: 'rgba(129, 140, 248, 0.15)' },
  { id: 'satz', category: 'grammar', icon: TrainFront, color: '#22d3ee', bg: 'rgba(34, 211, 238, 0.14)' },
  { id: 'alchemie', category: 'vocab', icon: FlaskConical, color: '#c084fc', bg: 'rgba(192, 132, 252, 0.14)' },
  { id: 'stil', category: 'vocab', icon: ArrowLeftRight, color: '#e879f9', bg: 'rgba(232, 121, 249, 0.14)' },
];

const VALID_VIEWS = new Set([...GAMES.map((g) => g.id), 'mistakes', 'mix']);
const VALID_LEVELS = new Set(Object.keys(LEVELS));

const CATEGORIES = [
  { id: 'all', labelKey: 'home.filterAll' },
  { id: 'grammar', labelKey: 'home.filterGrammar' },
  { id: 'vocab', labelKey: 'home.filterVocab' },
  { id: 'arcade', labelKey: 'home.filterArcade' },
];

function parseHashRoute() {
  if (typeof window === 'undefined') return { view: null, level: null };
  const cleaned = window.location.hash.replace(/^#\/?/, '').trim();
  if (!cleaned) return { view: null, level: null };
  const [rawView, rawLevel] = cleaned.split('/');
  const view = VALID_VIEWS.has(rawView) ? rawView : null;
  const upperLevel = rawLevel ? rawLevel.toUpperCase() : null;
  const level = upperLevel && VALID_LEVELS.has(upperLevel) ? upperLevel : null;
  return { view, level };
}

function buildHash(view, level) {
  return view ? `#${view}/${level}` : '';
}

function LevelSwitcher({
  level,
  onSelect,
  ariaLabel,
  className,
  compact = false,
  mobile = false,
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={className}
      style={{
        display: 'inline-flex',
        background: mobile ? 'rgba(15, 23, 42, 0.9)' : 'rgba(10, 15, 30, 0.65)',
        padding: mobile || compact ? 3 : 4,
        borderRadius: mobile || compact ? 12 : 14,
        border: '1px solid var(--border-subtle)',
        gap: mobile || compact ? 2 : 4,
        flexShrink: 0,
      }}
    >
      {Object.values(LEVELS).map((lvl) => {
        const isSelected = level === lvl.id;
        return (
          <button
            key={lvl.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(lvl.id)}
            style={{
              minHeight: mobile ? 44 : undefined,
              minWidth: mobile ? (compact ? 40 : 44) : undefined,
              padding: mobile
                ? compact
                  ? '6px 8px'
                  : '6px 10px'
                : compact
                  ? '5px 11px'
                  : '7px 16px',
              borderRadius: mobile || compact ? 9 : 10,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 800,
              fontSize: mobile ? '0.84rem' : compact ? '0.8rem' : '0.88rem',
              background: isSelected ? lvl.accent : 'transparent',
              color: isSelected ? '#08101e' : 'var(--text-muted)',
              transition: 'all 0.16s ease',
            }}
          >
            {lvl.label}
          </button>
        );
      })}
    </div>
  );
}

export default function App() {
  const { lang, setLang, t, pick } = useLanguage();

  const [level, setLevel] = useState(() => {
    const route = parseHashRoute();
    if (route.level) return route.level;
    const saved = safeGetItem('da_level');
    return saved && VALID_LEVELS.has(saved) ? saved : 'B1';
  });
  const [activeGame, setActiveGame] = useState(() => parseHashRoute().view);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [favorites, setFavorites] = useState(() => {
    try {
      const raw = safeGetItem('da_favorites');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [sprachkraft, setSprachkraft] = useState(loadSprachkraft);
  const [mistakes, setMistakes] = useState(loadMistakes);
  const [showStats, setShowStats] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const saved = safeGetItem('da_sound');
    return saved === null ? true : saved === 'true';
  });
  const [speechSlow, setSpeechSlow] = useState(() => getSpeechRate() <= 0.8);
  const statsPopoverRef = useRef(null);
  const [statsPopoverLeft, setStatsPopoverLeft] = useState(0);
  const [user, setUser] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [syncStatus, setSyncStatus] = useState('idle'); // idle | syncing | synced | error
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const skipNextSyncRef = useRef(false);

  const syncFromCloud = useCallback(async (u) => {
    if (!u) return;
    setSyncStatus('syncing');
    const { data, error } = await fetchCloudProgress(u.id);
    if (error) {
      setSyncStatus('error');
      return;
    }

    if (data && data.sprachkraft && (data.sprachkraft.attempts || 0) >= (sprachkraft.attempts || 0)) {
      skipNextSyncRef.current = true;
      setSprachkraft(data.sprachkraft);
      if (Array.isArray(data.mistakes)) setMistakes(data.mistakes);
      if (data.level && VALID_LEVELS.has(data.level)) setLevel(data.level);
    } else {
      await upsertCloudProgress(u.id, { level, sprachkraft, mistakes });
    }
    setSyncStatus('synced');
    setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  }, [level, sprachkraft, mistakes]);

  const handleSyncNow = useCallback(async () => {
    if (!user) return;
    setSyncStatus('syncing');
    const { error } = await upsertCloudProgress(user.id, { level, sprachkraft, mistakes });
    if (error) {
      setSyncStatus('error');
    } else {
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }
  }, [user, level, sprachkraft, mistakes]);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      const sessionUser = data?.session?.user ?? null;
      setUser(sessionUser);
      if (sessionUser) syncFromCloud(sessionUser);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
    });

    return () => {
      listener?.subscription?.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) return;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }
    const timer = setTimeout(async () => {
      setSyncStatus('syncing');
      const { error } = await upsertCloudProgress(user.id, { level, sprachkraft, mistakes });
      if (error) {
        setSyncStatus('error');
      } else {
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [user, level, sprachkraft, mistakes]);

  useEffect(() => {
    safeSetItem('da_level', level);
  }, [level]);

  useEffect(() => {
    safeSetItem('da_sound', String(soundEnabled));
    if (!soundEnabled) {
      stopSpeech();
    }
  }, [soundEnabled]);

  useEffect(() => {
    saveSprachkraft(sprachkraft);
  }, [sprachkraft]);

  useEffect(() => {
    saveMistakes(mistakes);
  }, [mistakes]);

  // Keep URL hash in sync with active view & level for Back/Forward navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const desiredHash = buildHash(activeGame, level);
    if (window.location.hash !== desiredHash) {
      if (desiredHash) {
        window.history.pushState(null, '', desiredHash);
      } else if (window.location.hash) {
        window.history.pushState(null, '', window.location.pathname + window.location.search);
      }
    }
  }, [activeGame, level]);

  useEffect(() => {
    const onPopOrHash = () => {
      stopSpeech();
      const parsed = parseHashRoute();
      setActiveGame(parsed.view);
      if (parsed.level) {
        setLevel(parsed.level);
      }
    };
    window.addEventListener('hashchange', onPopOrHash);
    window.addEventListener('popstate', onPopOrHash);
    return () => {
      window.removeEventListener('hashchange', onPopOrHash);
      window.removeEventListener('popstate', onPopOrHash);
    };
  }, []);

  useEffect(() => {
    if (!showStats) return;
    const handleOutside = (e) => {
      if (statsPopoverRef.current && !statsPopoverRef.current.contains(e.target)) {
        setShowStats(false);
        setConfirmReset(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showStats]);

  useLayoutEffect(() => {
    if (!showStats || !statsPopoverRef.current) return;

    const updatePosition = () => {
      const anchor = statsPopoverRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const vw = window.innerWidth;
      const padding = 12;
      const popoverWidth = Math.min(300, vw - padding * 2);

      const rightAlignedLeft = rect.right - popoverWidth;
      const clampedLeftAligned = Math.max(
        padding,
        Math.min(rect.left, vw - popoverWidth - padding)
      );
      const viewportLeft =
        rightAlignedLeft >= padding && rect.left > vw / 2
          ? rightAlignedLeft
          : clampedLeftAligned;

      setStatsPopoverLeft(Math.round(viewportLeft - rect.left));
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    return () => window.removeEventListener('resize', updatePosition);
  }, [showStats]);

  const handleExitGame = useCallback(() => {
    stopSpeech();
    setActiveGame(null);
  }, []);

  const handleLevelChange = useCallback(
    (nextLevel) => {
      if (level !== nextLevel) {
        stopSpeech();
        setLevel(nextLevel);
      }
    },
    [level]
  );

  const handleToggleSpeechRate = useCallback(() => {
    setSpeechSlow((prev) => {
      const nextSlow = !prev;
      setSpeechRate(nextSlow ? 0.75 : 0.95);
      return nextSlow;
    });
  }, []);

  const handleRecordProgress = useCallback(
    (event) => {
      setSprachkraft((prev) =>
        applyAttempt(prev, {
          ...event,
          level: event.level || level,
          gameId: event.gameId || activeGame,
        })
      );
    },
    [level, activeGame]
  );

  const handleRecordRound = useCallback(
    (summary) => {
      setSprachkraft((prev) =>
        recordGameRound(prev, {
          ...summary,
          level: summary?.level || level,
          gameId: summary?.gameId || activeGame,
        })
      );
    },
    [level, activeGame]
  );

  const handleRecordMistake = useCallback(
    (entry) => {
      if (!entry) return;
      setMistakes((prev) =>
        addMistake(prev, {
          ...entry,
          level: entry.level || level,
          gameId: entry.gameId || activeGame,
        })
      );
    },
    [level, activeGame]
  );

  const handleReviewMistake = useCallback((id, remembered) => {
    setMistakes((prev) => reviewMistake(prev, id, remembered).list);
  }, []);

  const handleRemoveMistake = useCallback((id) => {
    setMistakes((prev) => removeMistake(prev, id));
  }, []);

  const handleClearMistakes = useCallback((targetLevel) => {
    setMistakes((prev) => clearMistakes(prev, targetLevel));
  }, []);

  const handleResetProgress = () => {
    safeRemoveItem('da_xp');
    setSprachkraft(createEmptySprachkraft());
    setConfirmReset(false);
  };

  const skMeta = getSprachkraftMeta(sprachkraft);
  const dailyMeta = skMeta.daily;
  const levelMeta = LEVELS[level];
  const currentGameMeta = GAMES.find((g) => g.id === activeGame);
  const gameKey = `${activeGame}-${level}`;

  const toggleFavorite = useCallback((gameId) => {
    setFavorites((prev) => {
      const next = prev.includes(gameId) ? prev.filter((id) => id !== gameId) : [...prev, gameId];
      safeSetItem('da_favorites', JSON.stringify(next));
      return next;
    });
  }, []);

  const levelMistakeCount = mistakes.filter((m) => m.level === level).length;
  const filteredGames =
    categoryFilter === 'all' ? GAMES : GAMES.filter((g) => g.category === categoryFilter);
  const visibleGames = [...filteredGames].sort((a, b) => {
    const aFav = favorites.includes(a.id) ? 0 : 1;
    const bFav = favorites.includes(b.id) ? 0 : 1;
    return aFav - bFav;
  });

  const handleRandomGame = useCallback(() => {
    const pool = visibleGames.length > 0 ? visibleGames : GAMES;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (chosen) setActiveGame(chosen.id);
  }, [visibleGames]);

  const activeTitle =
    activeGame === 'mistakes'
      ? t('mistakes.title')
      : activeGame === 'mix'
        ? t('mix.title')
        : currentGameMeta
          ? t(`games.${currentGameMeta.id}.title`)
          : '';

  return (
    <div className={`app-shell ${activeGame ? 'app-shell--game' : ''}`}>
      <div style={{ maxWidth: 1020, margin: '0 auto' }}>
        {/* Full Top Navigation (Home screen only) */}
        {!activeGame && (
          <header
            className="glass-panel header-bar"
            style={{
              position: 'relative',
              zIndex: 100,
              padding: '14px 20px',
              marginBottom: 28,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    background: 'linear-gradient(135deg, #38bdf8, #a855f7)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    color: '#06101f',
                    fontSize: '1.05rem',
                  }}
                >
                  DE
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1.1rem', letterSpacing: '-0.02em' }}>
                    DeutschArena
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    {t('nav.tagline')}
                  </div>
                </div>
              </div>
            </div>

          {/* Level Switcher (desktop header; mobile uses bottom thumb dock) */}
          <LevelSwitcher
            level={level}
            onSelect={handleLevelChange}
            ariaLabel={t('nav.levelSwitch')}
            className="desktop-only"
          />

          {/* Sprachkraft + Language + Speech Speed + Sound */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div ref={statsPopoverRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => {
                  setShowStats((s) => {
                    if (s) setConfirmReset(false);
                    return !s;
                  });
                }}
                title={t('nav.sprachkraftHint')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 12px',
                  borderRadius: 12,
                  background: `${skMeta.rank.accent}18`,
                  border: `1px solid ${skMeta.rank.accent}55`,
                  color: skMeta.rank.accent,
                  fontWeight: 700,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  transition: 'all 0.18s ease',
                }}
              >
                <Zap size={15} />
                <span className="mono">{sprachkraft.power}</span>
                <span style={{ opacity: 0.45 }}>·</span>
                <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-main)' }}>
                  {skMeta.accuracy !== null ? `${skMeta.accuracy}%` : '—'}
                </span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    padding: '2px 7px',
                    borderRadius: 8,
                    background: `${skMeta.rank.accent}24`,
                    color: skMeta.rank.accent,
                    fontWeight: 800,
                  }}
                >
                  {skMeta.rank.title[lang] || skMeta.rank.title.uk}
                </span>
              </button>

              {showStats && (
                <div
                  className="glass-panel animate-pop"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 10px)',
                    left: statsPopoverLeft,
                    width: 300,
                    maxWidth: 'calc(100vw - 24px)',
                    padding: 16,
                    zIndex: 120,
                    background: 'rgba(10, 15, 30, 0.96)',
                    border: `1px solid ${skMeta.rank.accent}44`,
                    boxShadow: '0 18px 40px rgba(0, 0, 0, 0.45)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 }}>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700 }}>
                        {t('nav.sprachkraftTitle')}
                      </div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 800, color: skMeta.rank.accent }}>
                        {skMeta.rank.title[lang] || skMeta.rank.title.uk}
                      </div>
                    </div>

                    {!confirmReset ? (
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => setConfirmReset(true)}
                        title={t('nav.resetStats')}
                        aria-label={t('nav.resetStats')}
                        style={{ padding: '6px 8px', fontSize: '0.75rem' }}
                      >
                        <RotateCcw size={14} />
                      </button>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={handleResetProgress}
                          style={{
                            padding: '4px 8px',
                            fontSize: '0.74rem',
                            borderColor: 'rgba(251, 113, 133, 0.6)',
                            color: '#fda4af',
                          }}
                        >
                          {t('nav.confirmResetYes')}
                        </button>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => setConfirmReset(false)}
                          style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                        >
                          {t('nav.confirmResetNo')}
                        </button>
                      </div>
                    )}
                  </div>

                  {confirmReset && (
                    <div
                      style={{
                        fontSize: '0.76rem',
                        color: '#fda4af',
                        marginBottom: 10,
                        padding: '6px 9px',
                        borderRadius: 8,
                        background: 'rgba(251, 113, 133, 0.1)',
                      }}
                    >
                      {t('nav.confirmReset')}
                    </div>
                  )}

                  {/* Progress to next rank */}
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: 5 }}>
                      <span>{skMeta.nextRank ? t('nav.nextRank', { rank: skMeta.nextRank.title[lang] || skMeta.nextRank.title.uk }) : t('nav.maxRank')}</span>
                      <span className="mono">{skMeta.progressPct}%</span>
                    </div>
                    <div style={{ height: 6, borderRadius: 999, background: 'rgba(148, 163, 184, 0.16)', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${skMeta.progressPct}%`,
                          height: '100%',
                          borderRadius: 999,
                          background: `linear-gradient(90deg, ${skMeta.rank.accent}, #38bdf8)`,
                          transition: 'width 0.3s ease',
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    <div style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(15, 23, 42, 0.65)', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: 2 }}>{t('nav.statPower')}</div>
                      <div className="mono" style={{ fontWeight: 800, color: '#38bdf8', fontSize: '0.95rem' }}>{sprachkraft.power}</div>
                    </div>
                    <div style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(15, 23, 42, 0.65)', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: 2 }}>{t('nav.statAccuracy')}</div>
                      <div className="mono" style={{ fontWeight: 800, color: '#34d399', fontSize: '0.95rem' }}>
                        {skMeta.accuracy !== null ? `${skMeta.accuracy}%` : '—'}
                      </div>
                    </div>
                    <div style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(15, 23, 42, 0.65)', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: 2 }}>{t('nav.statStreak')}</div>
                      <div className="mono" style={{ fontWeight: 800, color: '#fb923c', fontSize: '0.95rem' }}>{dailyMeta.streak}d</div>
                    </div>
                  </div>

                  {/* Per-level accuracy breakdown */}
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700, marginBottom: 8 }}>
                      {t('nav.levelBreakdown')}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                      {Object.values(LEVELS).map((lvl) => {
                        const lvlStats = skMeta.levelAccuracy[lvl.id];
                        const pct = lvlStats.accuracy;
                        return (
                          <div key={lvl.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span
                              className="mono"
                              style={{
                                width: 28,
                                fontSize: '0.76rem',
                                fontWeight: 800,
                                color: lvl.accent,
                              }}
                            >
                              {lvl.label}
                            </span>
                            <div style={{ flex: 1, height: 5, borderRadius: 999, background: 'rgba(148, 163, 184, 0.14)', overflow: 'hidden' }}>
                              <div
                                style={{
                                  width: `${pct ?? 0}%`,
                                  height: '100%',
                                  borderRadius: 999,
                                  background: lvl.accent,
                                  transition: 'width 0.3s ease',
                                }}
                              />
                            </div>
                            <span className="mono" style={{ minWidth: 68, textAlign: 'right', fontSize: '0.74rem', color: pct !== null ? 'var(--text-main)' : 'var(--text-muted)' }}>
                              {pct !== null ? `${pct}% (${lvlStats.correct}/${lvlStats.attempts})` : '—'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div
              role="group"
              aria-label={t('nav.langSwitch')}
              title={t('nav.langSwitch')}
              style={{
                display: 'inline-flex',
                background: 'rgba(10, 15, 30, 0.65)',
                padding: 3,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
                gap: 2,
              }}
            >
              {['uk', 'de'].map((code) => {
                const active = lang === code;
                return (
                  <button
                    key={code}
                    onClick={() => setLang(code)}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 9,
                      border: 'none',
                      cursor: 'pointer',
                      fontWeight: 800,
                      fontSize: '0.78rem',
                      textTransform: 'uppercase',
                      background: active ? '#38bdf8' : 'transparent',
                      color: active ? '#08101e' : 'var(--text-muted)',
                      transition: 'all 0.18s ease',
                    }}
                  >
                    {code.toUpperCase()}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className="btn-ghost"
              onClick={handleToggleSpeechRate}
              title={t('nav.speedToggle')}
              aria-label={t('nav.speedToggle')}
              style={{
                padding: '7px 9px',
                fontSize: '0.76rem',
                borderColor: speechSlow ? 'rgba(251, 191, 36, 0.5)' : undefined,
                color: speechSlow ? '#fbbf24' : 'var(--text-muted)',
              }}
            >
              <Gauge size={14} />
              <span className="mono">{speechSlow ? t('nav.speedSlow') : t('nav.speedNormal')}</span>
            </button>

            <button
              className="btn-ghost"
              onClick={() => setSoundEnabled((s) => !s)}
              title={soundEnabled ? t('nav.mute') : t('nav.unmute')}
              aria-label={soundEnabled ? t('nav.mute') : t('nav.unmute')}
              style={{ padding: '8px 10px' }}
            >
              {soundEnabled ? <Volume2 size={17} color="#38bdf8" /> : <VolumeX size={17} color="#94a3b8" />}
            </button>

            <button
              type="button"
              className="btn-ghost"
              onClick={() => setShowAuthModal(true)}
              style={{
                padding: '7px 12px',
                fontSize: '0.82rem',
                borderColor: user ? 'rgba(52, 211, 153, 0.45)' : undefined,
                color: user ? '#34d399' : '#f8fafc',
              }}
              title={user ? user.email : t('nav.loginHint')}
            >
              {user ? <Cloud size={15} /> : <User size={15} />}
              <span>{user ? (user.email?.split('@')[0] || t('nav.profile')) : t('nav.login')}</span>
            </button>
          </div>
        </header>
        )}

        {/* Home Menu vs Active View */}
        {!activeGame ? (
          <main className="animate-pop">
            {/* Level Hero + Daily Progress + Quick Modes */}
            <div
              className="glass-panel"
              style={{
                padding: '24px 26px',
                marginBottom: 20,
                borderColor: `${levelMeta.accent}44`,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 18,
                }}
              >
                <div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: levelMeta.accent, fontWeight: 700, fontSize: '0.85rem', marginBottom: 6 }}>
                    <Sparkles size={15} /> {t('home.levelLabel', { level: levelMeta.label, title: levelMeta.title })}
                  </div>
                  <h1 style={{ margin: '0 0 6px', fontSize: '1.72rem', letterSpacing: '-0.02em' }}>
                    {t('home.chooseGame')}
                  </h1>
                  <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.94rem' }}>
                    {pick(levelMeta, 'subtitle')}
                  </p>
                </div>

                {/* Quick Action Buttons: Daily Mix & Mistake Bank */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => setActiveGame('mix')}
                    style={{ padding: '11px 18px' }}
                  >
                    <Shuffle size={16} />
                    <span>{t('home.dailyMixBtn')}</span>
                  </button>

                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={handleRandomGame}
                    style={{
                      padding: '10px 15px',
                      borderColor: 'rgba(168, 85, 247, 0.45)',
                      background: 'rgba(168, 85, 247, 0.12)',
                      color: '#e9d5ff',
                    }}
                  >
                    <Dices size={16} />
                    <span>{t('home.randomGameBtn')}</span>
                  </button>

                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setActiveGame('mistakes')}
                    style={{
                      padding: '10px 15px',
                      borderColor: levelMistakeCount > 0 ? 'rgba(251, 113, 133, 0.5)' : 'var(--border-subtle)',
                      background: levelMistakeCount > 0 ? 'rgba(251, 113, 133, 0.11)' : undefined,
                      color: levelMistakeCount > 0 ? '#fda4af' : 'var(--text-muted)',
                    }}
                  >
                    <BookOpenCheck size={16} />
                    <span>{t('home.mistakesBtn')}</span>
                    <span
                      className="mono"
                      style={{
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 8,
                        background: levelMistakeCount > 0 ? 'rgba(251, 113, 133, 0.22)' : 'rgba(255,255,255,0.06)',
                        color: levelMistakeCount > 0 ? '#fecdd3' : 'var(--text-muted)',
                      }}
                    >
                      {levelMistakeCount}
                    </span>
                  </button>
                </div>
              </div>

              {/* Daily Goal & Streak Strip */}
              <div
                style={{
                  marginTop: 18,
                  paddingTop: 14,
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 14,
                }}
              >
                <div style={{ flex: '1 1 260px', minWidth: 200 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 6 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: dailyMeta.goalReached ? '#34d399' : 'var(--text-main)' }}>
                      {dailyMeta.goalReached && <CheckCircle2 size={14} color="#34d399" />}
                      {dailyMeta.goalReached
                        ? t('home.dailyDone')
                        : t('home.dailyGoal', { done: dailyMeta.todayCorrect, goal: dailyMeta.goal })}
                    </span>
                    <span className="mono" style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>
                      {dailyMeta.goalPct}%
                    </span>
                  </div>
                  <div style={{ height: 6, borderRadius: 99, background: 'rgba(148, 163, 184, 0.16)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${dailyMeta.goalPct}%`,
                        height: '100%',
                        borderRadius: 99,
                        background: dailyMeta.goalReached
                          ? 'linear-gradient(90deg, #34d399, #2dd4bf)'
                          : `linear-gradient(90deg, ${levelMeta.accent}, #38bdf8)`,
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                </div>

                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 12,
                    background: dailyMeta.streak > 0 ? 'rgba(251, 146, 60, 0.14)' : 'rgba(255,255,255,0.04)',
                    border: `1px solid ${dailyMeta.streak > 0 ? 'rgba(251, 146, 60, 0.38)' : 'var(--border-subtle)'}`,
                    color: dailyMeta.streak > 0 ? '#fdba74' : 'var(--text-muted)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                  }}
                >
                  <Flame size={15} color={dailyMeta.streak > 0 ? '#fb923c' : '#64748b'} />
                  <span>{t('home.streakDays', { count: dailyMeta.streak })}</span>
                </div>
              </div>
            </div>

            {/* Category Filter Bar */}
            <div
              role="tablist"
              aria-label={t('home.chooseGame')}
              className="home-categories"
            >
              {CATEGORIES.map((cat) => {
                const count =
                  cat.id === 'all' ? GAMES.length : GAMES.filter((g) => g.category === cat.id).length;
                const active = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategoryFilter(cat.id)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 12,
                      border: `1px solid ${active ? `${levelMeta.accent}88` : 'var(--border-subtle)'}`,
                      background: active ? `${levelMeta.accent}22` : 'rgba(20, 28, 52, 0.55)',
                      color: active ? '#f8fafc' : 'var(--text-muted)',
                      fontWeight: 700,
                      fontSize: '0.84rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      transition: 'all 0.16s ease',
                    }}
                  >
                    <span>{t(cat.labelKey)}</span>
                    <span
                      className="mono"
                      style={{
                        fontSize: '0.72rem',
                        opacity: active ? 0.95 : 0.65,
                      }}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 12 Game Cards */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: 18,
              }}
            >
              {visibleGames.map((game) => {
                const Icon = game.icon;
                const gStats = getGameStats(sprachkraft, game.id, level);
                const isFav = favorites.includes(game.id);
                return (
                  <div key={game.id} style={{ position: 'relative', display: 'flex' }}>
                    <button
                      onClick={() => setActiveGame(game.id)}
                      className="glass-panel game-card"
                      style={{
                        '--card-accent': game.color,
                        width: '100%',
                        textAlign: 'left',
                        padding: 24,
                        cursor: 'pointer',
                        color: 'inherit',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 16,
                        borderColor: isFav ? 'rgba(251, 191, 36, 0.42)' : undefined,
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 8 }}>
                          <div
                            style={{
                              width: 46,
                              height: 46,
                              borderRadius: 14,
                              background: game.bg,
                              border: `1px solid ${game.color}55`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: game.color,
                              flexShrink: 0,
                            }}
                          >
                            <Icon size={23} />
                          </div>
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              padding: '4px 10px',
                              borderRadius: 99,
                              background: 'rgba(255,255,255,0.06)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            {t(`games.${game.id}.badge`)}
                          </span>
                        </div>

                        <h2 style={{ margin: '0 0 4px', fontSize: '1.28rem', fontWeight: 800 }}>
                          {t(`games.${game.id}.title`)}
                        </h2>
                        <div style={{ fontSize: '0.86rem', color: game.color, fontWeight: 600, marginBottom: 10 }}>
                          {t(`games.${game.id}.subtitle`)}
                        </div>
                        <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                          {t(`games.${game.id}.description`)}
                        </p>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          flexWrap: 'wrap',
                          paddingRight: 48,
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            fontSize: '0.88rem',
                            fontWeight: 700,
                            color: game.color,
                          }}
                        >
                          {t('home.playOn', { level })}
                        </span>

                        {gStats && (
                          <span
                            className="mono"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              fontSize: '0.74rem',
                              padding: '3px 8px',
                              borderRadius: 8,
                              background: 'rgba(255,255,255,0.05)',
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            {gStats.accuracy !== null && (
                              <span style={{ color: '#34d399', fontWeight: 700 }}>{gStats.accuracy}%</span>
                            )}
                            {gStats.bestScore > 0 && (
                              <>
                                {gStats.accuracy !== null && <span style={{ opacity: 0.4 }}>·</span>}
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#fbbf24', fontWeight: 700 }}>
                                  <Trophy size={11} /> {gStats.bestScore}
                                </span>
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleFavorite(game.id)}
                      aria-label={isFav ? t('home.unpinFavorite') : t('home.pinFavorite')}
                      title={isFav ? t('home.unpinFavorite') : t('home.pinFavorite')}
                      style={{
                        position: 'absolute',
                        bottom: 12,
                        right: 12,
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        border: `1px solid ${isFav ? 'rgba(251, 191, 36, 0.5)' : 'rgba(255, 255, 255, 0.1)'}`,
                        background: isFav ? 'rgba(251, 191, 36, 0.16)' : 'rgba(15, 23, 42, 0.65)',
                        color: isFav ? '#fbbf24' : 'var(--text-muted)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <Star size={17} fill={isFav ? '#fbbf24' : 'none'} />
                    </button>
                  </div>
                );
              })}
            </div>
          </main>
        ) : (
          <main className="animate-pop">
            <div
              className="desktop-only"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
                marginBottom: 14,
              }}
            >
              <button
                type="button"
                className="btn-ghost"
                onClick={handleExitGame}
                style={{ padding: '7px 12px', fontSize: '0.84rem', flexShrink: 0 }}
              >
                <ArrowLeft size={15} /> {t('nav.allGames')}
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <h2
                  style={{
                    margin: 0,
                    fontSize: '1.08rem',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {activeTitle}{' '}
                  <span style={{ color: levelMeta.accent }}>· {level}</span>
                </h2>
                <LevelSwitcher
                  level={level}
                  onSelect={handleLevelChange}
                  ariaLabel={t('nav.levelSwitch')}
                  compact
                />
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setSoundEnabled((s) => !s)}
                  title={soundEnabled ? t('nav.mute') : t('nav.unmute')}
                  aria-label={soundEnabled ? t('nav.mute') : t('nav.unmute')}
                  style={{ padding: '6px 8px', flexShrink: 0 }}
                >
                  {soundEnabled ? <Volume2 size={15} color="#38bdf8" /> : <VolumeX size={15} color="#94a3b8" />}
                </button>
              </div>
            </div>

            {/* Mobile active-game header: read-only centered title (actions live in bottom thumb dock) */}
            <div
              className="mobile-only"
              style={{
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 10,
              }}
            >
              <h2
                style={{
                  margin: 0,
                  fontSize: '1.02rem',
                  fontWeight: 800,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  textAlign: 'center',
                }}
              >
                {activeTitle}{' '}
                <span style={{ color: levelMeta.accent }}>· {level}</span>
              </h2>
            </div>

            <Suspense
              fallback={
                <div className="glass-panel" style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
                  ...
                </div>
              }
            >
              {activeGame === 'mistakes' && (
                <MistakeTrainer
                  key={gameKey}
                  level={level}
                  mistakes={mistakes}
                  soundEnabled={soundEnabled}
                  onReview={handleReviewMistake}
                  onRemove={handleRemoveMistake}
                  onClearScope={handleClearMistakes}
                  onProgress={handleRecordProgress}
                  onBack={handleExitGame}
                />
              )}
              {activeGame === 'mix' && (
                <DailyMix
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                  onBack={handleExitGame}
                />
              )}
              {activeGame === 'swipe' && (
                <SwipeDuel
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                />
              )}
              {activeGame === 'turm' && (
                <NeonTurm
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                />
              )}
              {activeGame === 'snake' && (
                <WordSnake
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                />
              )}
              {activeGame === 'artikel' && (
                <ArtikelStorm
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                />
              )}
              {activeGame === 'chirurg' && (
                <SatzChirurg
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                />
              )}
              {activeGame === 'prefix' && (
                <PrefixLab
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                />
              )}
              {activeGame === 'duel' && (
                <ContextDuel
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                />
              )}
              {activeGame === 'matrix' && (
                <PairMatrix
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                />
              )}
              {activeGame === 'kasus' && (
                <KasusSprint
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                />
              )}
              {activeGame === 'satz' && (
                <SatzExpress
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                />
              )}
              {activeGame === 'alchemie' && (
                <WortAlchemie
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                />
              )}
              {activeGame === 'stil' && (
                <StilSwitch
                  key={gameKey}
                  level={level}
                  soundEnabled={soundEnabled}
                  onProgress={handleRecordProgress}
                  onRoundComplete={handleRecordRound}
                  onMistake={handleRecordMistake}
                />
              )}
            </Suspense>
          </main>
        )}
      </div>

      {/* Mobile Bottom Thumb Dock */}
      <nav className="thumb-bottom-dock" aria-label="Thumb navigation">
        {!activeGame ? (
          <>
            <LevelSwitcher
              level={level}
              onSelect={handleLevelChange}
              ariaLabel={t('nav.levelSwitch')}
              mobile
            />

            <button
              type="button"
              className="btn-primary"
              onClick={() => setActiveGame('mix')}
              style={{ flex: 1, minHeight: 44, padding: '8px 12px', fontSize: '0.84rem', borderRadius: 12 }}
            >
              <Shuffle size={15} />
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {t('home.dailyMixBtn')}
              </span>
            </button>

            <button
              type="button"
              className="btn-ghost"
              onClick={() => setActiveGame('mistakes')}
              aria-label={t('home.mistakesBtn')}
              title={t('home.mistakesBtn')}
              style={{
                minHeight: 44,
                padding: '8px 11px',
                borderRadius: 12,
                flexShrink: 0,
                borderColor: levelMistakeCount > 0 ? 'rgba(251, 113, 133, 0.5)' : 'var(--border-subtle)',
                background: levelMistakeCount > 0 ? 'rgba(251, 113, 133, 0.12)' : undefined,
                color: levelMistakeCount > 0 ? '#fda4af' : 'var(--text-muted)',
              }}
            >
              <BookOpenCheck size={16} />
              <span className="mono" style={{ fontSize: '0.82rem', fontWeight: 800 }}>
                {levelMistakeCount}
              </span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn-ghost"
              onClick={handleExitGame}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 44,
                padding: '8px 10px',
                justifyContent: 'center',
                fontSize: '0.84rem',
                borderRadius: 12,
              }}
            >
              <ArrowLeft size={16} style={{ flexShrink: 0 }} />
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {t('nav.allGames')}
              </span>
            </button>
            <LevelSwitcher
              level={level}
              onSelect={handleLevelChange}
              ariaLabel={t('nav.levelSwitch')}
              mobile
              compact
            />
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setSoundEnabled((s) => !s)}
              title={soundEnabled ? t('nav.mute') : t('nav.unmute')}
              aria-label={soundEnabled ? t('nav.mute') : t('nav.unmute')}
              style={{ minWidth: 44, minHeight: 44, padding: '8px 10px', borderRadius: 12, flexShrink: 0 }}
            >
              {soundEnabled ? <Volume2 size={18} color="#38bdf8" /> : <VolumeX size={18} color="#94a3b8" />}
            </button>
          </>
        )}
      </nav>

      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        user={user}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
        onSyncNow={handleSyncNow}
        onAuthChange={(nextUser) => {
          setUser(nextUser);
          if (nextUser) syncFromCloud(nextUser);
        }}
      />
    </div>
  );
}
