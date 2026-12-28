import { useState, useEffect, useRef } from 'react';
import { X, Plus, CheckCircle2, BookMarked } from 'lucide-react';
import { LEVELS } from '../data/levels';
import { useLanguage } from '../i18n/useLanguage';

const ARTICLES = ['', 'der', 'die', 'das'];
const LEVEL_KEYS = Object.keys(LEVELS);

export default function QuickAddWordModal({ isOpen, onClose, defaultLevel, onAddWord }) {
  const { t } = useLanguage();
  const [article, setArticle] = useState('');
  const [word, setWord] = useState('');
  const [translation, setTranslation] = useState('');
  const [example, setExample] = useState('');
  const [level, setLevel] = useState(defaultLevel || 'B1');
  const [feedback, setFeedback] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!word.trim()) return;
    const result = onAddWord({
      article,
      word,
      translation,
      example,
      level,
    });
    if (result?.status === 'added' || result?.status === 'updated') {
      setFeedback(result.status === 'updated' ? t('dictionary.updatedToast') : t('dictionary.addedToast'));
      setArticle('');
      setWord('');
      setTranslation('');
      setExample('');
      inputRef.current?.focus();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('dictionary.quickAddTitle')}
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        background: 'rgba(2, 6, 23, 0.72)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        className="glass-panel animate-pop"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 460,
          padding: 22,
          borderColor: 'rgba(56, 189, 248, 0.4)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: '1.05rem' }}>
            <BookMarked size={18} color="#38bdf8" />
            <span>{t('dictionary.quickAddTitle')}</span>
          </div>
          <button
            type="button"
            className="btn-ghost"
            onClick={onClose}
            aria-label={t('dictionary.close')}
            style={{ padding: 6 }}
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 6, fontWeight: 600 }}>
              {t('dictionary.articleLabel')}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {ARTICLES.map((art) => {
                const active = article === art;
                return (
                  <button
                    key={art || 'none'}
                    type="button"
                    onClick={() => setArticle(art)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 10,
                      border: `1px solid ${active ? 'rgba(56, 189, 248, 0.7)' : 'var(--border-subtle)'}`,
                      background: active ? 'rgba(56, 189, 248, 0.18)' : 'rgba(15, 23, 42, 0.55)',
                      color: active ? '#e0f2fe' : 'var(--text-muted)',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                    }}
                  >
                    {art || t('dictionary.noArticle')}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <input
              ref={inputRef}
              type="text"
              value={word}
              onChange={(e) => setWord(e.target.value)}
              placeholder={t('dictionary.wordPlaceholder')}
              required
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
                background: 'rgba(15, 23, 42, 0.7)',
                color: '#f8fafc',
                fontSize: '0.94rem',
                outline: 'none',
              }}
            />
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              aria-label={t('nav.levelSwitch')}
              style={{
                padding: '10px 10px',
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
                background: 'rgba(15, 23, 42, 0.7)',
                color: '#f8fafc',
                fontWeight: 700,
                fontSize: '0.86rem',
              }}
            >
              {LEVEL_KEYS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            value={translation}
            onChange={(e) => setTranslation(e.target.value)}
            placeholder={t('dictionary.translationPlaceholder')}
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              border: '1px solid var(--border-subtle)',
              background: 'rgba(15, 23, 42, 0.7)',
              color: '#f8fafc',
              fontSize: '0.92rem',
              outline: 'none',
            }}
          />

          <input
            type="text"
            value={example}
            onChange={(e) => setExample(e.target.value)}
            placeholder={t('dictionary.examplePlaceholder')}
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              border: '1px solid var(--border-subtle)',
              background: 'rgba(15, 23, 42, 0.7)',
              color: '#f8fafc',
              fontSize: '0.88rem',
              outline: 'none',
            }}
          />

          {feedback && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.82rem',
                fontWeight: 700,
                color: '#34d399',
              }}
            >
              <CheckCircle2 size={15} />
              <span>{feedback}</span>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button type="button" className="btn-ghost" onClick={onClose} style={{ padding: '9px 14px' }}>
              {t('dictionary.close')}
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={!word.trim()}
              style={{ padding: '9px 16px' }}
            >
              <Plus size={16} />
              <span>{t('dictionary.addBtn')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
