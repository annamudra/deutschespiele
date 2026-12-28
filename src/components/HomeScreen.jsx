import {
  Sparkles,
  Shuffle,
  Dices,
  BookOpenCheck,
  BookMarked,
  CheckCircle2,
  Flame,
  Trophy,
  Star,
  Compass,
  ArrowRight,
} from 'lucide-react';
import { GAMES, CATEGORIES } from '../data/gamesCatalog';
import { getGameStats } from '../utils/sprachkraft';
import { useLanguage } from '../i18n/useLanguage';

export default function HomeScreen({
  level,
  levelMeta,
  sprachkraft,
  dailyMeta,
  dailyMixDone,
  dueMistakeCount,
  totalLevelMistakeCount,
  dictionaryCount,
  recommendedGame,
  categoryFilter,
  onSelectCategory,
  favorites,
  onToggleFavorite,
  visibleGames,
  onSelectGame,
  onRandomGame,
}) {
  const { t, pick } = useLanguage();
  const recommendedMeta = recommendedGame
    ? GAMES.find((g) => g.id === recommendedGame.gameId)
    : null;

  return (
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

          {/* Quick Action Buttons: Daily Mix, Random & Mistake Bank */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => onSelectGame('mix')}
              style={{
                padding: '11px 18px',
                background: dailyMixDone
                  ? 'linear-gradient(135deg, #34d399 0%, #2dd4bf 100%)'
                  : undefined,
              }}
            >
              {dailyMixDone ? <CheckCircle2 size={16} /> : <Shuffle size={16} />}
              <span>{dailyMixDone ? t('home.dailyMixDone') : t('home.dailyMixBtn')}</span>
            </button>

            <button
              type="button"
              className="btn-ghost"
              onClick={onRandomGame}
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
              onClick={() => onSelectGame('mistakes')}
              style={{
                padding: '10px 15px',
                borderColor: dueMistakeCount > 0 ? 'rgba(251, 113, 133, 0.5)' : 'var(--border-subtle)',
                background: dueMistakeCount > 0 ? 'rgba(251, 113, 133, 0.11)' : undefined,
                color: dueMistakeCount > 0 ? '#fda4af' : 'var(--text-muted)',
              }}
              title={dueMistakeCount > 0 ? t('home.mistakesDue', { count: dueMistakeCount }) : t('home.mistakesBtn')}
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
                  background: dueMistakeCount > 0 ? 'rgba(251, 113, 133, 0.22)' : 'rgba(255,255,255,0.06)',
                  color: dueMistakeCount > 0 ? '#fecdd3' : 'var(--text-muted)',
                }}
              >
                {dueMistakeCount > 0
                  ? dueMistakeCount
                  : totalLevelMistakeCount > 0
                    ? `0/${totalLevelMistakeCount}`
                    : 0}
              </span>
            </button>

            <button
              type="button"
              className="btn-ghost"
              onClick={() => onSelectGame('dictionary')}
              style={{
                padding: '10px 15px',
                borderColor: 'rgba(56, 189, 248, 0.42)',
                background: 'rgba(56, 189, 248, 0.1)',
                color: '#bae6fd',
              }}
              title={t('dictionary.title')}
            >
              <BookMarked size={16} />
              <span>{t('dictionary.btn')}</span>
              <span
                className="mono"
                style={{
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  padding: '2px 7px',
                  borderRadius: 8,
                  background: 'rgba(56, 189, 248, 0.2)',
                  color: '#e0f2fe',
                }}
              >
                {dictionaryCount}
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

        {/* Smart Focus Recommendation Strip */}
        {recommendedMeta && (
          <div
            style={{
              marginTop: 14,
              padding: '10px 14px',
              borderRadius: 14,
              background: 'rgba(15, 23, 42, 0.55)',
              border: `1px solid ${recommendedMeta.color}38`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: recommendedMeta.bg,
                  color: recommendedMeta.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Compass size={16} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 700 }}>
                  {t('home.recommendedLabel')}
                </div>
                <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#f8fafc' }}>
                  <span style={{ color: recommendedMeta.color }}>{t(`games.${recommendedMeta.id}.title`)}</span>
                  {' · '}
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                    {recommendedGame.reason === 'weak'
                      ? t('home.recommendedWeak', { level, accuracy: recommendedGame.accuracy })
                      : t('home.recommendedNew', { level })}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => onSelectGame(recommendedMeta.id)}
              style={{
                padding: '6px 12px',
                fontSize: '0.8rem',
                borderColor: `${recommendedMeta.color}55`,
                color: recommendedMeta.color,
              }}
            >
              {t('home.recommendedBtn')} <ArrowRight size={14} />
            </button>
          </div>
        )}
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
              onClick={() => onSelectCategory(cat.id)}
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
                type="button"
                onClick={() => onSelectGame(game.id)}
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
                onClick={() => onToggleFavorite(game.id)}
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
  );
}
