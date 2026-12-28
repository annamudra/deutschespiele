import { useEffect, useState } from 'react';
import { X, Cloud, LogIn, UserPlus, LogOut, RefreshCw, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  getSupabase,
  getSupabaseConfig,
  isSupabaseConfigured,
  saveSupabaseConfig,
  clearSupabaseConfig,
} from '../utils/supabaseClient';
import { useLanguage } from '../i18n/useLanguage';

export default function AuthModal({
  isOpen,
  onClose,
  user,
  syncStatus,
  lastSyncedAt,
  onSyncNow,
  onAuthChange,
}) {
  const { t } = useLanguage();
  const [configured, setConfigured] = useState(isSupabaseConfigured);
  const initialConfig = getSupabaseConfig();
  const [urlInput, setUrlInput] = useState(initialConfig.url);
  const [keyInput, setKeyInput] = useState(initialConfig.key);

  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null); // { type: 'ok' | 'err', text: string }

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSaveConfig = (e) => {
    e.preventDefault();
    if (!urlInput.trim().startsWith('http') || keyInput.trim().length < 20) {
      setMessage({ type: 'err', text: t('auth.configInvalid') });
      return;
    }
    saveSupabaseConfig(urlInput, keyInput);
    setConfigured(true);
    setMessage({ type: 'ok', text: t('auth.configSaved') });
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    const supabase = await getSupabase();
    if (!supabase) return;

    setLoading(true);
    setMessage(null);
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (data?.user && !data?.session) {
          setMessage({ type: 'ok', text: t('auth.confirmEmailMsg') });
        } else {
          setMessage({ type: 'ok', text: t('auth.signupSuccess') });
          onAuthChange?.(data?.user ?? null);
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        setMessage({ type: 'ok', text: t('auth.loginSuccess') });
        onAuthChange?.(data?.user ?? null);
      }
    } catch (err) {
      setMessage({ type: 'err', text: err?.message || t('auth.authError') });
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = await getSupabase();
    if (!supabase) return;
    setLoading(true);
    await supabase.auth.signOut();
    onAuthChange?.(null);
    setLoading(false);
    setMessage({ type: 'ok', text: t('auth.signedOutMsg') });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('auth.title')}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 160,
        background: 'rgba(6, 10, 22, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="glass-panel animate-pop"
        style={{ width: '100%', maxWidth: 440, padding: '24px 24px 22px', position: 'relative' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="btn-ghost"
          style={{ position: 'absolute', top: 12, right: 12, minWidth: 44, minHeight: 44, padding: '8px' }}
          aria-label={t('auth.close')}
        >
          <X size={18} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'rgba(56, 189, 248, 0.16)',
              border: '1px solid rgba(56, 189, 248, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#38bdf8',
            }}
          >
            <Cloud size={20} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>{t('auth.title')}</h3>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {t('auth.subtitle')}
            </div>
          </div>
        </div>

        {message && (
          <div
            style={{
              marginBottom: 14,
              padding: '10px 12px',
              borderRadius: 12,
              fontSize: '0.86rem',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: message.type === 'ok' ? 'rgba(52, 211, 153, 0.14)' : 'rgba(251, 113, 133, 0.14)',
              border: `1px solid ${message.type === 'ok' ? 'rgba(52, 211, 153, 0.4)' : 'rgba(251, 113, 133, 0.4)'}`,
              color: message.type === 'ok' ? '#34d399' : '#fb7185',
            }}
          >
            {message.type === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{message.text}</span>
          </div>
        )}

        {!configured ? (
          <form onSubmit={handleSaveConfig} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {t('auth.configPrompt')}
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.82rem', fontWeight: 600 }}>
              {t('auth.projectUrl')}
              <input
                type="url"
                required
                placeholder="https://xyzcompany.supabase.co"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid var(--border-subtle)',
                  background: 'rgba(10, 15, 30, 0.7)',
                  color: '#fff',
                  fontSize: '0.9rem',
                }}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.82rem', fontWeight: 600 }}>
              {t('auth.anonKey')}
              <input
                type="text"
                required
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid var(--border-subtle)',
                  background: 'rgba(10, 15, 30, 0.7)',
                  color: '#fff',
                  fontSize: '0.9rem',
                }}
              />
            </label>
            <button type="submit" className="btn-primary" style={{ marginTop: 4 }}>
              <KeyRound size={16} /> {t('auth.connectBtn')}
            </button>
          </form>
        ) : user ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 14,
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                {t('auth.signedInAs')}
              </div>
              <div style={{ fontWeight: 700, fontSize: '1rem', color: '#f8fafc', wordBreak: 'break-all' }}>
                {user.email}
              </div>
              <div style={{ fontSize: '0.8rem', color: syncStatus === 'error' ? '#fb7185' : '#34d399', marginTop: 6 }}>
                {syncStatus === 'syncing'
                  ? t('auth.syncing')
                  : syncStatus === 'error'
                  ? t('auth.syncError')
                  : lastSyncedAt
                  ? t('auth.syncedAt', { time: lastSyncedAt })
                  : t('auth.connected')}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn-primary"
                onClick={onSyncNow}
                disabled={syncStatus === 'syncing'}
                style={{ flex: 1 }}
              >
                <RefreshCw size={16} /> {t('auth.syncNow')}
              </button>
              <button type="button" className="btn-ghost" onClick={handleSignOut} disabled={loading}>
                <LogOut size={16} /> {t('auth.signOut')}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 6,
                padding: 4,
                borderRadius: 12,
                background: 'rgba(10, 15, 30, 0.65)',
                marginBottom: 16,
              }}
            >
              <button
                type="button"
                onClick={() => { setMode('login'); setMessage(null); }}
                style={{
                  padding: '8px 10px',
                  borderRadius: 9,
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  background: mode === 'login' ? '#38bdf8' : 'transparent',
                  color: mode === 'login' ? '#06101f' : 'var(--text-muted)',
                }}
              >
                {t('auth.tabLogin')}
              </button>
              <button
                type="button"
                onClick={() => { setMode('signup'); setMessage(null); }}
                style={{
                  padding: '8px 10px',
                  borderRadius: 9,
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  background: mode === 'signup' ? '#38bdf8' : 'transparent',
                  color: mode === 'signup' ? '#06101f' : 'var(--text-muted)',
                }}
              >
                {t('auth.tabSignup')}
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.82rem', fontWeight: 600 }}>
                {t('auth.emailLabel')}
                <input
                  type="email"
                  required
                  placeholder="anna@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(10, 15, 30, 0.7)',
                    color: '#fff',
                    fontSize: '0.92rem',
                  }}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.82rem', fontWeight: 600 }}>
                {t('auth.passwordLabel')}
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(10, 15, 30, 0.7)',
                    color: '#fff',
                    fontSize: '0.92rem',
                  }}
                />
              </label>

              <button type="submit" className="btn-primary" disabled={loading} style={{ marginTop: 4 }}>
                {mode === 'login' ? <LogIn size={17} /> : <UserPlus size={17} />}
                {loading ? t('auth.waitBtn') : mode === 'login' ? t('auth.loginBtn') : t('auth.signupBtn')}
              </button>
            </form>

            {!initialConfig.isFromEnv && (
              <button
                type="button"
                onClick={() => { clearSupabaseConfig(); setConfigured(false); setMessage(null); }}
                style={{
                  marginTop: 14,
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                {t('auth.changeKeys')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
