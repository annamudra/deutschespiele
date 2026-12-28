import { useEffect, useState, useCallback, useMemo, lazy, Suspense } from 'react';
import { ArrowLeft, Volume2, VolumeX, BookMarked } from 'lucide-react';
import { LEVELS } from './data/levels';
import { GAMES, GAME_IDS, VALID_VIEWS, VALID_LEVELS } from './data/gamesCatalog';
import { useLanguage } from './i18n/useLanguage';
import { stopSpeech, getSpeechRate, setSpeechRate } from './utils/sound';
import { safeGetItem, safeSetItem, safeRemoveItem } from './utils/storage';
import {
  createEmptySprachkraft,
  applyAttempt,
  recordGameRound,
  setDailyGoal,
  markDailyMixCompleted,
  isDailyMixCompletedToday,
  getRecommendedGame,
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
  getDueMistakesForScope,
} from './utils/mistakeBank';
import {
  loadDictionary,
  saveDictionary,
  addWord,
  removeWord,
} from './utils/dictionary';
import { useCloudSync } from './hooks/useCloudSync';
import HomeHeader from './components/HomeHeader';
import HomeScreen from './components/HomeScreen';
import LevelSwitcher from './components/LevelSwitcher';
import MobileThumbDock from './components/MobileThumbDock';
import GameErrorBoundary from './components/GameErrorBoundary';

const AuthModal = lazy(() => import('./components/AuthModal'));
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
const DictionaryView = lazy(() => import('./components/DictionaryView'));
const QuickAddWordModal = lazy(() => import('./components/QuickAddWordModal'));

const GAME_COMPONENTS = {
  swipe: SwipeDuel,
  turm: NeonTurm,
  snake: WordSnake,
  artikel: ArtikelStorm,
  chirurg: SatzChirurg,
  prefix: PrefixLab,
  duel: ContextDuel,
  matrix: PairMatrix,
  kasus: KasusSprint,
  satz: SatzExpress,
  alchemie: WortAlchemie,
  stil: StilSwitch,
};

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

export default function App() {
  const { t } = useLanguage();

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
  const [dictionary, setDictionary] = useState(loadDictionary);
  const [showQuickAddWord, setShowQuickAddWord] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const saved = safeGetItem('da_sound');
    return saved === null ? true : saved === 'true';
  });
  const [speechSlow, setSpeechSlow] = useState(() => getSpeechRate() <= 0.8);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const { user, syncStatus, lastSyncedAt, handleSyncNow, handleAuthChange } = useCloudSync({
    level,
    setLevel,
    sprachkraft,
    setSprachkraft,
    mistakes,
    setMistakes,
    favorites,
    setFavorites,
    dictionary,
    setDictionary,
  });

  useEffect(() => {
    safeSetItem('da_level', level);
  }, [level]);

  useEffect(() => {
    safeSetItem('da_favorites', JSON.stringify(favorites));
  }, [favorites]);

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

  useEffect(() => {
    saveDictionary(dictionary);
  }, [dictionary]);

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

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((s) => !s);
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

  const handleDailyMixComplete = useCallback((lvl) => {
    setSprachkraft((prev) => markDailyMixCompleted(prev, lvl));
  }, []);

  const handleChangeDailyGoal = useCallback((nextGoal) => {
    setSprachkraft((prev) => setDailyGoal(prev, nextGoal));
  }, []);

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

  const handleAddDictionaryWord = useCallback((entry) => {
    let result = null;
    setDictionary((prev) => {
      result = addWord(prev, entry);
      return result.list;
    });
    return result;
  }, []);

  const handleRemoveDictionaryWord = useCallback((id) => {
    setDictionary((prev) => removeWord(prev, id));
  }, []);

  const handleResetProgress = useCallback(() => {
    safeRemoveItem('da_xp');
    setSprachkraft(createEmptySprachkraft());
  }, []);

  const toggleFavorite = useCallback((gameId) => {
    setFavorites((prev) =>
      prev.includes(gameId) ? prev.filter((id) => id !== gameId) : [...prev, gameId]
    );
  }, []);

  const skMeta = useMemo(() => getSprachkraftMeta(sprachkraft), [sprachkraft]);
  const dailyMeta = skMeta.daily;
  const dailyMixDone = useMemo(() => isDailyMixCompletedToday(sprachkraft, level), [sprachkraft, level]);
  const recommendedGame = useMemo(() => getRecommendedGame(sprachkraft, GAME_IDS, level), [sprachkraft, level]);
  const levelMeta = LEVELS[level];
  const currentGameMeta = GAMES.find((g) => g.id === activeGame);
  const gameKey = `${activeGame}-${level}`;

  const totalLevelMistakeCount = useMemo(
    () => mistakes.filter((m) => m.level === level).length,
    [mistakes, level]
  );
  const dueMistakeCount = useMemo(
    () => getDueMistakesForScope(mistakes, level).length,
    [mistakes, level]
  );

  const visibleGames = useMemo(() => {
    const filtered = categoryFilter === 'all' ? GAMES : GAMES.filter((g) => g.category === categoryFilter);
    return [...filtered].sort((a, b) => {
      const aFav = favorites.includes(a.id) ? 0 : 1;
      const bFav = favorites.includes(b.id) ? 0 : 1;
      return aFav - bFav;
    });
  }, [categoryFilter, favorites]);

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
        : activeGame === 'dictionary'
          ? t('dictionary.title')
          : currentGameMeta
            ? t(`games.${currentGameMeta.id}.title`)
            : '';

  const ActiveGameComponent = activeGame ? GAME_COMPONENTS[activeGame] : null;

  return (
    <div className={`app-shell ${activeGame ? 'app-shell--game' : ''}`}>
      <div style={{ maxWidth: 1020, margin: '0 auto' }}>
        {!activeGame && (
          <HomeHeader
            level={level}
            onSelectLevel={handleLevelChange}
            sprachkraft={sprachkraft}
            skMeta={skMeta}
            onResetProgress={handleResetProgress}
            onChangeDailyGoal={handleChangeDailyGoal}
            speechSlow={speechSlow}
            onToggleSpeechRate={handleToggleSpeechRate}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            user={user}
            onOpenAuth={() => setShowAuthModal(true)}
          />
        )}

        {!activeGame ? (
          <HomeScreen
            level={level}
            levelMeta={levelMeta}
            sprachkraft={sprachkraft}
            dailyMeta={dailyMeta}
            dailyMixDone={dailyMixDone}
            dueMistakeCount={dueMistakeCount}
            totalLevelMistakeCount={totalLevelMistakeCount}
            dictionaryCount={dictionary.length}
            recommendedGame={recommendedGame}
            categoryFilter={categoryFilter}
            onSelectCategory={setCategoryFilter}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            visibleGames={visibleGames}
            onSelectGame={setActiveGame}
            onRandomGame={handleRandomGame}
          />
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
                {activeGame !== 'dictionary' && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setShowQuickAddWord(true)}
                    title={t('dictionary.quickAddTitle')}
                    style={{
                      padding: '6px 10px',
                      fontSize: '0.8rem',
                      borderColor: 'rgba(56, 189, 248, 0.42)',
                      color: '#bae6fd',
                      flexShrink: 0,
                    }}
                  >
                    <BookMarked size={14} color="#38bdf8" /> {t('dictionary.quickAddBtn')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={handleToggleSound}
                  title={soundEnabled ? t('nav.mute') : t('nav.unmute')}
                  aria-label={soundEnabled ? t('nav.mute') : t('nav.unmute')}
                  style={{ padding: '6px 8px', flexShrink: 0 }}
                >
                  {soundEnabled ? <Volume2 size={15} color="#38bdf8" /> : <VolumeX size={15} color="#94a3b8" />}
                </button>
              </div>
            </div>

            {/* Mobile active-game header: read-only centered title */}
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

            <GameErrorBoundary
              key={gameKey}
              title={t('errorBoundary.title')}
              desc={t('errorBoundary.desc')}
              reloadLabel={t('errorBoundary.reloadBtn')}
              backLabel={t('errorBoundary.backBtn')}
              onBack={handleExitGame}
            >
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
                    completedToday={dailyMixDone}
                    onProgress={handleRecordProgress}
                    onRoundComplete={handleRecordRound}
                    onDailyMixComplete={handleDailyMixComplete}
                    onMistake={handleRecordMistake}
                    onBack={handleExitGame}
                  />
                )}
                {activeGame === 'dictionary' && (
                  <DictionaryView
                    level={level}
                    words={dictionary}
                    soundEnabled={soundEnabled}
                    onAddWord={handleAddDictionaryWord}
                    onRemoveWord={handleRemoveDictionaryWord}
                  />
                )}
                {ActiveGameComponent && (
                  <ActiveGameComponent
                    key={gameKey}
                    level={level}
                    soundEnabled={soundEnabled}
                    onProgress={handleRecordProgress}
                    onRoundComplete={handleRecordRound}
                    onMistake={handleRecordMistake}
                  />
                )}
              </Suspense>
            </GameErrorBoundary>
          </main>
        )}
      </div>

      <MobileThumbDock
        activeGame={activeGame}
        level={level}
        onSelectLevel={handleLevelChange}
        onSelectGame={setActiveGame}
        onExitGame={handleExitGame}
        dueMistakeCount={dueMistakeCount}
        dictionaryCount={dictionary.length}
        onOpenQuickAdd={() => setShowQuickAddWord(true)}
        dailyMixDone={dailyMixDone}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
      />

      {showAuthModal && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={showAuthModal}
            onClose={() => setShowAuthModal(false)}
            user={user}
            syncStatus={syncStatus}
            lastSyncedAt={lastSyncedAt}
            onSyncNow={handleSyncNow}
            onAuthChange={handleAuthChange}
          />
        </Suspense>
      )}

      {showQuickAddWord && (
        <Suspense fallback={null}>
          <QuickAddWordModal
            isOpen={showQuickAddWord}
            onClose={() => setShowQuickAddWord(false)}
            defaultLevel={level}
            onAddWord={handleAddDictionaryWord}
          />
        </Suspense>
      )}
    </div>
  );
}
