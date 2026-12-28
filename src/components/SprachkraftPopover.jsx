import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Zap, RotateCcw } from 'lucide-react';
import { LEVELS } from '../data/levels';
import { DAILY_GOAL_OPTIONS } from '../utils/sprachkraft';
import { useLanguage } from '../i18n/useLanguage';

export default function SprachkraftPopover({
  sprachkraft,
  skMeta,
  onResetProgress,
  onChangeDailyGoal,
}) {
  const { lang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [popoverLeft, setPopoverLeft] = useState(0);
  const anchorRef = useRef(null);
  const dailyMeta = skMeta.daily;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target)) {
        setOpen(false);
        setConfirmReset(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setConfirmReset(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return;

    const updatePosition = () => {
      const anchor = anchorRef.current;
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

      setPopoverLeft(Math.round(viewportLeft - rect.left));
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    return () => window.removeEventListener('resize', updatePosition);
  }, [open]);

  return (
    <div ref={anchorRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => {
          setOpen((s) => {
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

      {open && (
        <div
          className="glass-panel animate-pop"
          style={{
            position: 'absolute',
            top: 'calc(100% + 10px)',
            left: popoverLeft,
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
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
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

          {/* Configurable Daily Goal */}
          <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700 }}>
              {t('nav.dailyGoalLabel')}
            </span>
            <div style={{ display: 'inline-flex', gap: 4 }}>
              {DAILY_GOAL_OPTIONS.map((goalVal) => {
                const active = dailyMeta.goal === goalVal;
                return (
                  <button
                    key={goalVal}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeDailyGoal?.(goalVal)}
                    className="mono"
                    style={{
                      padding: '4px 9px',
                      borderRadius: 8,
                      border: `1px solid ${active ? 'rgba(56, 189, 248, 0.6)' : 'var(--border-subtle)'}`,
                      background: active ? 'rgba(56, 189, 248, 0.18)' : 'rgba(15, 23, 42, 0.5)',
                      color: active ? '#7dd3fc' : 'var(--text-muted)',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {goalVal}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Per-level accuracy breakdown */}
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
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
  );
}
