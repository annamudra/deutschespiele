import { useEffect, useState, useRef } from 'react';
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
  Footprints,
  Gamepad2,
  RotateCcw,
} from 'lucide-react';
import { LEVELS } from './data/gameData';
import { useLanguage } from './i18n/LanguageContext';
import {
  EMPTY_SPRACHKRAFT,
  applyAttempt,
  getSprachkraftMeta,
  loadSprachkraft,
  saveSprachkraft,
} from './utils/sprachkraft';
import ArtikelStorm from './components/games/ArtikelStorm';
import ContextDuel from './components/games/ContextDuel';
import PairMatrix from './components/games/PairMatrix';
import SatzChirurg from './components/games/SatzChirurg';
import PrefixLab from './components/games/PrefixLab';
import SwipeDuel from './components/games/SwipeDuel';
import LanguageRunner from './components/games/LanguageRunner';
import WordSnake from './components/games/WordSnake';

const GAMES = [
  {
    id: 'swipe',
    icon: Flame,
    color: '#fb923c',
    bg: 'rgba(251, 146, 60, 0.14)',
  },
  {
    id: 'runner',
    icon: Footprints,
    color: '#2dd4bf',
    bg: 'rgba(45, 212, 191, 0.14)',
  },
  {
    id: 'snake',
    icon: Gamepad2,
    color: '#a3e635',
    bg: 'rgba(163, 230, 53, 0.14)',
  },
  {
    id: 'artikel',
    icon: Target,
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.14)',
  },
  {
    id: 'chirurg',
    icon: Stethoscope,
    color: '#fb7185',
    bg: 'rgba(251, 113, 133, 0.14)',
  },
  {
    id: 'prefix',
    icon: Atom,
    color: '#f472b6',
    bg: 'rgba(244, 114, 182, 0.14)',
  },
  {
    id: 'duel',
    icon: Zap,
    color: '#fbbf24',
    bg: 'rgba(251, 191, 36, 0.14)',
  },
  {
    id: 'matrix',
    icon: Layers,
    color: '#34d399',
    bg: 'rgba(52, 211, 153, 0.14)',
  },
];

export default function App() {
  const { lang, setLang, t, pick } = useLanguage();
  const [level, setLevel] = useState(() => localStorage.getItem('da_level') || 'B1');
  const [activeGame, setActiveGame] = useState(null);
  const [sprachkraft, setSprachkraft] = useState(loadSprachkraft);
  const [showStats, setShowStats] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const statsPopoverRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('da_level', level);
  }, [level]);

  useEffect(() => {
    saveSprachkraft(sprachkraft);
  }, [sprachkraft]);

  useEffect(() => {
    if (!showStats) return;
    const handleOutside = (e) => {
      if (statsPopoverRef.current && !statsPopoverRef.current.contains(e.target)) {
        setShowStats(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showStats]);

  const handleRecordProgress = (event) => {
    setSprachkraft((prev) => applyAttempt(prev, { ...event, level }));
  };

  const handleResetProgress = () => {
    localStorage.removeItem('da_xp');
    setSprachkraft({
      ...EMPTY_SPRACHKRAFT,
      byLevel: {
        B1: { correct: 0, attempts: 0 },
        B2: { correct: 0, attempts: 0 },
        C1: { correct: 0, attempts: 0 },
      },
    });
  };

  const skMeta = getSprachkraftMeta(sprachkraft);
  const levelMeta = LEVELS[level];
  const currentGameMeta = GAMES.find((g) => g.id === activeGame);

  return (
    <div style={{ minHeight: '100vh', padding: '20px 18px 48px' }}>
      <div style={{ maxWidth: 1020, margin: '0 auto' }}>
        {/* Top Navigation */}
        <header
          className="glass-panel"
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
            {activeGame ? (
              <button className="btn-ghost" onClick={() => setActiveGame(null)}>
                <ArrowLeft size={16} /> {t('nav.allGames')}
              </button>
            ) : (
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
            )}
          </div>

          {/* Level Switcher */}
          <div
            style={{
              display: 'inline-flex',
              background: 'rgba(10, 15, 30, 0.65)',
              padding: 4,
              borderRadius: 14,
              border: '1px solid var(--border-subtle)',
              gap: 4,
            }}
          >
            {Object.values(LEVELS).map((lvl) => {
              const isSelected = level === lvl.id;
              return (
                <button
                  key={lvl.id}
                  onClick={() => setLevel(lvl.id)}
                  style={{
                    padding: '7px 16px',
                    borderRadius: 10,
                    border: 'none',
                    cursor: 'pointer',
                    fontWeight: 800,
                    fontSize: '0.88rem',
                    background: isSelected ? lvl.accent : 'transparent',
                    color: isSelected ? '#08101e' : 'var(--text-muted)',
                    transition: 'all 0.18s ease',
                  }}
                >
                  {lvl.label}
                </button>
              );
            })}
          </div>

          {/* Sprachkraft + Language + Sound */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div ref={statsPopoverRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setShowStats((s) => !s)}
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
                <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-primary)' }}>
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
                    right: 0,
                    width: 290,
                    padding: 16,
                    zIndex: 120,
                    background: 'rgba(10, 15, 30, 0.96)',
                    border: `1px solid ${skMeta.rank.accent}44`,
                    boxShadow: '0 18px 40px rgba(0, 0, 0, 0.45)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700 }}>
                        {t('nav.sprachkraftTitle')}
                      </div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 800, color: skMeta.rank.accent }}>
                        {skMeta.rank.title[lang] || skMeta.rank.title.uk}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={handleResetProgress}
                      title={t('nav.resetStats')}
                      style={{ padding: '6px 8px', fontSize: '0.75rem' }}
                    >
                      <RotateCcw size={14} />
                    </button>
                  </div>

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
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: 2 }}>{t('nav.statCombo')}</div>
                      <div className="mono" style={{ fontWeight: 800, color: '#fb923c', fontSize: '0.95rem' }}>{sprachkraft.bestCombo}x</div>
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
                            <span className="mono" style={{ minWidth: 68, textAlign: 'right', fontSize: '0.74rem', color: pct !== null ? 'var(--text-primary)' : 'var(--text-muted)' }}>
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
              className="btn-ghost"
              onClick={() => setSoundEnabled((s) => !s)}
              title={soundEnabled ? t('nav.mute') : t('nav.unmute')}
              style={{ padding: '8px 10px' }}
            >
              {soundEnabled ? <Volume2 size={17} color="#38bdf8" /> : <VolumeX size={17} color="#94a3b8" />}
            </button>
          </div>
        </header>

        {/* Home Menu vs Active Game */}
        {!activeGame ? (
          <main className="animate-pop">
            {/* Level Hero Banner */}
            <div
              className="glass-panel"
              style={{
                padding: '26px 28px',
                marginBottom: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 16,
                borderColor: `${levelMeta.accent}44`,
              }}
            >
              <div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: levelMeta.accent, fontWeight: 700, fontSize: '0.85rem', marginBottom: 6 }}>
                  <Sparkles size={15} /> {t('home.levelLabel', { level: levelMeta.label, title: levelMeta.title })}
                </div>
                <h1 style={{ margin: '0 0 6px', fontSize: '1.75rem', letterSpacing: '-0.02em' }}>
                  {t('home.chooseGame')}
                </h1>
                <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.96rem' }}>
                  {pick(levelMeta, 'subtitle')}
                </p>
              </div>
            </div>

            {/* 4 Game Cards */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
                gap: 18,
              }}
            >
              {GAMES.map((game) => {
                const Icon = game.icon;
                return (
                  <button
                    key={game.id}
                    onClick={() => setActiveGame(game.id)}
                    className="glass-panel"
                    style={{
                      textAlign: 'left',
                      padding: 24,
                      cursor: 'pointer',
                      color: 'inherit',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 16,
                      transition: 'transform 0.18s ease, border-color 0.2s ease, box-shadow 0.2s ease',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateY(-4px)';
                      e.currentTarget.style.borderColor = game.color;
                      e.currentTarget.style.boxShadow = `0 20px 40px -15px ${game.color}40`;
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.borderColor = 'var(--border-subtle)';
                      e.currentTarget.style.boxShadow = '0 20px 45px -15px rgba(0, 0, 0, 0.55)';
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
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
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: '0.88rem',
                        fontWeight: 700,
                        color: game.color,
                      }}
                    >
                      {t('home.playOn', { level })}
                    </div>
                  </button>
                );
              })}
            </div>
          </main>
        ) : (
          <main className="animate-pop">
            <div style={{ textAlign: 'center', marginBottom: 18 }}>
              <h2 style={{ margin: '0 0 4px', fontSize: '1.5rem', fontWeight: 800 }}>
                {currentGameMeta ? t(`games.${currentGameMeta.id}.title`) : ''}{' '}
                <span style={{ color: levelMeta.accent }}>· {level}</span>
              </h2>
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                {currentGameMeta ? t(`games.${currentGameMeta.id}.subtitle`) : ''}
              </p>
            </div>

            {activeGame === 'swipe' && (
              <SwipeDuel level={level} soundEnabled={soundEnabled} onProgress={handleRecordProgress} />
            )}
            {activeGame === 'runner' && (
              <LanguageRunner level={level} soundEnabled={soundEnabled} onProgress={handleRecordProgress} />
            )}
            {activeGame === 'snake' && (
              <WordSnake level={level} soundEnabled={soundEnabled} onProgress={handleRecordProgress} />
            )}
            {activeGame === 'artikel' && (
              <ArtikelStorm level={level} soundEnabled={soundEnabled} onProgress={handleRecordProgress} />
            )}
            {activeGame === 'chirurg' && (
              <SatzChirurg level={level} soundEnabled={soundEnabled} onProgress={handleRecordProgress} />
            )}
            {activeGame === 'prefix' && (
              <PrefixLab level={level} soundEnabled={soundEnabled} onProgress={handleRecordProgress} />
            )}
            {activeGame === 'duel' && (
              <ContextDuel level={level} soundEnabled={soundEnabled} onProgress={handleRecordProgress} />
            )}
            {activeGame === 'matrix' && (
              <PairMatrix level={level} soundEnabled={soundEnabled} onProgress={handleRecordProgress} />
            )}
          </main>
        )}
      </div>
    </div>
  );
}
