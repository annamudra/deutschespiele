import { Volume2, VolumeX, Gauge, User, Cloud } from 'lucide-react';
import { useLanguage } from '../i18n/useLanguage';
import LevelSwitcher from './LevelSwitcher';
import SprachkraftPopover from './SprachkraftPopover';

export default function HomeHeader({
  level,
  onSelectLevel,
  sprachkraft,
  skMeta,
  onResetProgress,
  onChangeDailyGoal,
  speechSlow,
  onToggleSpeechRate,
  soundEnabled,
  onToggleSound,
  user,
  onOpenAuth,
}) {
  const { lang, setLang, t } = useLanguage();

  return (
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
        onSelect={onSelectLevel}
        ariaLabel={t('nav.levelSwitch')}
        className="desktop-only"
      />

      {/* Sprachkraft + Language + Speech Speed + Sound + Cloud Auth */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <SprachkraftPopover
          sprachkraft={sprachkraft}
          skMeta={skMeta}
          onResetProgress={onResetProgress}
          onChangeDailyGoal={onChangeDailyGoal}
        />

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
                type="button"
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
          onClick={onToggleSpeechRate}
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
          type="button"
          className="btn-ghost"
          onClick={onToggleSound}
          title={soundEnabled ? t('nav.mute') : t('nav.unmute')}
          aria-label={soundEnabled ? t('nav.mute') : t('nav.unmute')}
          style={{ padding: '8px 10px' }}
        >
          {soundEnabled ? <Volume2 size={17} color="#38bdf8" /> : <VolumeX size={17} color="#94a3b8" />}
        </button>

        <button
          type="button"
          className="btn-ghost"
          onClick={onOpenAuth}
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
  );
}
