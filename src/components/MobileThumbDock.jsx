import { ArrowLeft, Shuffle, BookOpenCheck, BookMarked, Plus, Volume2, VolumeX, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../i18n/useLanguage';
import LevelSwitcher from './LevelSwitcher';

export default function MobileThumbDock({
  activeGame,
  level,
  onSelectLevel,
  onSelectGame,
  onExitGame,
  dueMistakeCount,
  dictionaryCount,
  onOpenQuickAdd,
  dailyMixDone,
  soundEnabled,
  onToggleSound,
}) {
  const { t } = useLanguage();

  return (
    <nav className="thumb-bottom-dock" aria-label="Thumb navigation">
      {!activeGame ? (
        <>
          <LevelSwitcher
            level={level}
            onSelect={onSelectLevel}
            ariaLabel={t('nav.levelSwitch')}
            mobile
          />

          <button
            type="button"
            className="btn-primary"
            onClick={() => onSelectGame('mix')}
            style={{
              flex: 1,
              minHeight: 44,
              padding: '8px 12px',
              fontSize: '0.84rem',
              borderRadius: 12,
              background: dailyMixDone
                ? 'linear-gradient(135deg, #34d399 0%, #2dd4bf 100%)'
                : undefined,
            }}
          >
            {dailyMixDone ? <CheckCircle2 size={15} /> : <Shuffle size={15} />}
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {dailyMixDone ? t('home.dailyMixDone') : t('home.dailyMixBtn')}
            </span>
          </button>

          <button
            type="button"
            className="btn-ghost"
            onClick={() => onSelectGame('mistakes')}
            aria-label={t('home.mistakesBtn')}
            title={t('home.mistakesBtn')}
            style={{
              minHeight: 44,
              padding: '8px 11px',
              borderRadius: 12,
              flexShrink: 0,
              borderColor: dueMistakeCount > 0 ? 'rgba(251, 113, 133, 0.5)' : 'var(--border-subtle)',
              background: dueMistakeCount > 0 ? 'rgba(251, 113, 133, 0.12)' : undefined,
              color: dueMistakeCount > 0 ? '#fda4af' : 'var(--text-muted)',
            }}
          >
            <BookOpenCheck size={16} />
            <span className="mono" style={{ fontSize: '0.82rem', fontWeight: 800 }}>
              {dueMistakeCount}
            </span>
          </button>

          <button
            type="button"
            className="btn-ghost"
            onClick={() => onSelectGame('dictionary')}
            aria-label={t('dictionary.title')}
            title={t('dictionary.title')}
            style={{
              minHeight: 44,
              padding: '8px 11px',
              borderRadius: 12,
              flexShrink: 0,
              borderColor: 'rgba(56, 189, 248, 0.45)',
              background: 'rgba(56, 189, 248, 0.12)',
              color: '#bae6fd',
            }}
          >
            <BookMarked size={16} />
            <span className="mono" style={{ fontSize: '0.82rem', fontWeight: 800 }}>
              {dictionaryCount}
            </span>
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="btn-ghost"
            onClick={onExitGame}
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
            onSelect={onSelectLevel}
            ariaLabel={t('nav.levelSwitch')}
            mobile
            compact
          />
          {activeGame !== 'dictionary' && (
            <button
              type="button"
              className="btn-ghost"
              onClick={onOpenQuickAdd}
              title={t('dictionary.quickAddTitle')}
              aria-label={t('dictionary.quickAddTitle')}
              style={{
                minWidth: 44,
                minHeight: 44,
                padding: '8px 10px',
                borderRadius: 12,
                flexShrink: 0,
                borderColor: 'rgba(56, 189, 248, 0.45)',
                color: '#38bdf8',
              }}
            >
              <Plus size={18} />
            </button>
          )}
          <button
            type="button"
            className="btn-ghost"
            onClick={onToggleSound}
            title={soundEnabled ? t('nav.mute') : t('nav.unmute')}
            aria-label={soundEnabled ? t('nav.mute') : t('nav.unmute')}
            style={{ minWidth: 44, minHeight: 44, padding: '8px 10px', borderRadius: 12, flexShrink: 0 }}
          >
            {soundEnabled ? <Volume2 size={18} color="#38bdf8" /> : <VolumeX size={18} color="#94a3b8" />}
          </button>
        </>
      )}
    </nav>
  );
}
