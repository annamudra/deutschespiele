import { useState, useMemo } from 'react';
import {
  BookMarked,
  Plus,
  Search,
  Volume2,
  Trash2,
  CheckCircle2,
  Sparkles,
  Layers,
  List,
  RotateCcw,
  Eye,
} from 'lucide-react';
import { LEVELS } from '../data/levels';
import { filterDictionary } from '../utils/dictionary';
import { shuffle } from '../utils/shuffle';
import { speakGerman, playSuccessSound, playVictorySound } from '../utils/sound';
import { useLanguage } from '../i18n/useLanguage';

const ARTICLES = ['', 'der', 'die', 'das'];
const LEVEL_KEYS = Object.keys(LEVELS);

const ARTICLE_COLORS = {
  der: { color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)', border: 'rgba(56, 189, 248, 0.42)' },
  die: { color: '#fb7185', bg: 'rgba(251, 113, 133, 0.16)', border: 'rgba(251, 113, 133, 0.42)' },
  das: { color: '#34d399', bg: 'rgba(52, 211, 153, 0.16)', border: 'rgba(52, 211, 153, 0.42)' },
};

export default function DictionaryView({
  level,
  words,
  soundEnabled,
  onAddWord,
  onRemoveWord,
}) {
  const { t } = useLanguage();
  const [mode, setMode] = useState('list'); // 'list' | 'cards'
  const [article, setArticle] = useState('');
  const [word, setWord] = useState('');
  const [translation, setTranslation] = useState('');
  const [example, setExample] = useState('');
  const [entryLevel, setEntryLevel] = useState(level || 'B1');
  const [query, setQuery] = useState('');
  const [filterLevel, setFilterLevel] = useState('ALL');
  const [toast, setToast] = useState(null);

  // Flashcards state
  const [deck, setDeck] = useState([]);
  const [masteredCount, setMasteredCount] = useState(0);
  const [totalSessionCards, setTotalSessionCards] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const filteredWords = useMemo(
    () => filterDictionary(words, { query, level: filterLevel }),
    [words, query, filterLevel]
  );

  const startFlashcards = (sourceWords) => {
    const pool = Array.isArray(sourceWords) && sourceWords.length > 0 ? sourceWords : filteredWords;
    const shuffled = shuffle(pool);
    setDeck(shuffled);
    setMasteredCount(0);
    setTotalSessionCards(shuffled.length);
    setRevealed(false);
    setMode('cards');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!word.trim()) return;
    const result = onAddWord({
      article,
      word,
      translation,
      example,
      level: entryLevel,
    });
    if (result?.status === 'added' || result?.status === 'updated') {
      setToast(result.status === 'updated' ? t('dictionary.updatedToast') : t('dictionary.addedToast'));
      setArticle('');
      setWord('');
      setTranslation('');
      setExample('');
      setTimeout(() => setToast(null), 2600);
    }
  };

  const handleSpeak = (item) => {
    if (!soundEnabled || !item) return;
    const text = item.article ? `${item.article} ${item.word}` : item.word;
    speakGerman(text);
  };

  const currentCard = deck[0] || null;

  const handleCardKnow = () => {
    if (!currentCard) return;
    const nextDeck = deck.slice(1);
    setDeck(nextDeck);
    setMasteredCount((c) => c + 1);
    setRevealed(false);
    if (soundEnabled) {
      if (nextDeck.length === 0) playVictorySound();
      else playSuccessSound(1);
    }
  };

  const handleCardRepeat = () => {
    if (!currentCard) return;
    const nextDeck = deck.length > 1 ? [...deck.slice(1), currentCard] : deck;
    setDeck(nextDeck);
    setRevealed(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Mode Switcher */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'inline-flex', gap: 8 }}>
          <button
            type="button"
            className={mode === 'list' ? 'btn-primary' : 'btn-ghost'}
            onClick={() => setMode('list')}
            style={{ padding: '9px 15px', fontSize: '0.86rem' }}
          >
            <List size={16} />
            <span>{t('dictionary.tabList')}</span>
            <span className="mono" style={{ fontSize: '0.78rem', opacity: 0.85 }}>
              ({words.length})
            </span>
          </button>

          <button
            type="button"
            className={mode === 'cards' ? 'btn-primary' : 'btn-ghost'}
            disabled={filteredWords.length === 0}
            onClick={() => startFlashcards(filteredWords)}
            style={{ padding: '9px 15px', fontSize: '0.86rem' }}
          >
            <Layers size={16} />
            <span>{t('dictionary.tabCards')}</span>
          </button>
        </div>
      </div>

      {mode === 'cards' ? (
        <section className="glass-panel animate-pop" style={{ padding: '24px 22px', borderColor: 'rgba(56, 189, 248, 0.35)' }}>
          {currentCard ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'center', textAlign: 'center' }}>
              <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                <span className="mono" style={{ fontWeight: 700 }}>
                  {t('dictionary.cardProgress', {
                    current: Math.min(masteredCount + 1, totalSessionCards),
                    total: totalSessionCards,
                  })}
                </span>
                <span
                  className="mono"
                  style={{
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 8,
                    background: 'rgba(255,255,255,0.06)',
                    color: LEVELS[currentCard.level]?.accent || 'var(--text-muted)',
                  }}
                >
                  {currentCard.level}
                </span>
              </div>

              <div
                onClick={() => setRevealed((r) => !r)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setRevealed((r) => !r);
                  }
                }}
                style={{
                  width: '100%',
                  maxWidth: 520,
                  minHeight: 200,
                  padding: '28px 22px',
                  borderRadius: 18,
                  background: 'rgba(15, 23, 42, 0.72)',
                  border: '1px solid rgba(56, 189, 248, 0.32)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 12,
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                  {currentCard.article && (
                    <span
                      style={{
                        fontSize: '0.92rem',
                        fontWeight: 800,
                        padding: '3px 10px',
                        borderRadius: 9,
                        color: ARTICLE_COLORS[currentCard.article]?.color,
                        background: ARTICLE_COLORS[currentCard.article]?.bg,
                        border: `1px solid ${ARTICLE_COLORS[currentCard.article]?.border}`,
                      }}
                    >
                      {currentCard.article}
                    </span>
                  )}
                  <span style={{ fontSize: '1.65rem', fontWeight: 800, color: '#f8fafc' }}>
                    {currentCard.word}
                  </span>
                </div>

                <button
                  type="button"
                  className="btn-ghost"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSpeak(currentCard);
                  }}
                  disabled={!soundEnabled}
                  style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                >
                  <Volume2 size={15} color={soundEnabled ? '#38bdf8' : '#64748b'} />
                  <span>{t('dictionary.pronounce')}</span>
                </button>

                {revealed ? (
                  <div
                    className="animate-pop"
                    style={{
                      marginTop: 8,
                      paddingTop: 14,
                      width: '100%',
                      borderTop: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ fontSize: '1.14rem', fontWeight: 700, color: '#34d399' }}>
                      {currentCard.translation || t('dictionary.noTranslation')}
                    </div>
                    {currentCard.example && (
                      <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        «{currentCard.example}»
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ marginTop: 8, display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                    <Eye size={15} />
                    <span>{t('dictionary.revealAnswer')}</span>
                  </div>
                )}
              </div>

              {revealed ? (
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={handleCardRepeat}
                    style={{
                      padding: '11px 18px',
                      borderColor: 'rgba(251, 146, 60, 0.45)',
                      color: '#fdba74',
                    }}
                  >
                    <RotateCcw size={16} />
                    <span>{t('dictionary.repeatAgain')}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={handleCardKnow}
                    style={{
                      padding: '11px 22px',
                      background: 'linear-gradient(135deg, #34d399 0%, #2dd4bf 100%)',
                    }}
                  >
                    <CheckCircle2 size={16} />
                    <span>{t('dictionary.knowIt')}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setRevealed(true)}
                  style={{ padding: '11px 22px' }}
                >
                  <Eye size={16} />
                  <span>{t('dictionary.revealAnswer')}</span>
                </button>
              )}
            </div>
          ) : (
            <div style={{ padding: '28px 16px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <CheckCircle2 size={36} color="#34d399" />
              <h3 style={{ margin: 0, fontSize: '1.25rem' }}>{t('dictionary.cardsDoneTitle')}</h3>
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                {t('dictionary.cardsDoneDesc')}
              </p>
              <div style={{ display: 'flex', gap: 10, marginTop: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => startFlashcards(filteredWords)}
                  disabled={filteredWords.length === 0}
                  style={{ padding: '10px 18px' }}
                >
                  <RotateCcw size={15} />
                  <span>{t('dictionary.restartCards')}</span>
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setMode('list')}
                  style={{ padding: '10px 16px' }}
                >
                  <List size={15} />
                  <span>{t('dictionary.tabList')}</span>
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Add Word Form */}
          <section className="glass-panel" style={{ padding: '20px 22px', borderColor: 'rgba(56, 189, 248, 0.35)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: '1.05rem' }}>
                <BookMarked size={18} color="#38bdf8" />
                <span>{t('dictionary.addHeading')}</span>
              </div>
              {toast && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#34d399', fontSize: '0.84rem', fontWeight: 700 }}>
                  <CheckCircle2 size={15} /> {toast}
                </span>
              )}
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {ARTICLES.map((art) => {
                  const active = article === art;
                  const palette = ARTICLE_COLORS[art];
                  return (
                    <button
                      key={art || 'none'}
                      type="button"
                      onClick={() => setArticle(art)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 10,
                        border: `1px solid ${active ? (palette?.border || 'rgba(56, 189, 248, 0.7)') : 'var(--border-subtle)'}`,
                        background: active ? (palette?.bg || 'rgba(56, 189, 248, 0.18)') : 'rgba(15, 23, 42, 0.55)',
                        color: active ? (palette?.color || '#e0f2fe') : 'var(--text-muted)',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                      }}
                    >
                      {art || t('dictionary.noArticle')}
                    </button>
                  );
                })}

                <select
                  value={entryLevel}
                  onChange={(e) => setEntryLevel(e.target.value)}
                  aria-label={t('nav.levelSwitch')}
                  style={{
                    marginLeft: 'auto',
                    padding: '6px 10px',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(15, 23, 42, 0.7)',
                    color: '#f8fafc',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                  }}
                >
                  {LEVEL_KEYS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                <input
                  type="text"
                  value={word}
                  onChange={(e) => setWord(e.target.value)}
                  placeholder={t('dictionary.wordPlaceholder')}
                  required
                  style={{
                    padding: '11px 13px',
                    borderRadius: 12,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(15, 23, 42, 0.7)',
                    color: '#f8fafc',
                    fontSize: '0.94rem',
                    outline: 'none',
                  }}
                />
                <input
                  type="text"
                  value={translation}
                  onChange={(e) => setTranslation(e.target.value)}
                  placeholder={t('dictionary.translationPlaceholder')}
                  style={{
                    padding: '11px 13px',
                    borderRadius: 12,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(15, 23, 42, 0.7)',
                    color: '#f8fafc',
                    fontSize: '0.94rem',
                    outline: 'none',
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={example}
                  onChange={(e) => setExample(e.target.value)}
                  placeholder={t('dictionary.examplePlaceholder')}
                  style={{
                    flex: '1 1 260px',
                    padding: '10px 13px',
                    borderRadius: 12,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(15, 23, 42, 0.7)',
                    color: '#f8fafc',
                    fontSize: '0.88rem',
                    outline: 'none',
                  }}
                />
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={!word.trim()}
                  style={{ padding: '10px 18px', flexShrink: 0 }}
                >
                  <Plus size={16} />
                  <span>{t('dictionary.addBtn')}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Search & Filter */}
          <section className="glass-panel" style={{ padding: '16px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
              <div style={{ position: 'relative', flex: '1 1 240px', minWidth: 200 }}>
                <Search
                  size={16}
                  color="#94a3b8"
                  style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('dictionary.searchPlaceholder')}
                  style={{
                    width: '100%',
                    padding: '9px 12px 9px 36px',
                    borderRadius: 12,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(15, 23, 42, 0.65)',
                    color: '#f8fafc',
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {['ALL', ...LEVEL_KEYS].map((lvl) => {
                  const active = filterLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setFilterLevel(lvl)}
                      style={{
                        padding: '6px 11px',
                        borderRadius: 10,
                        border: `1px solid ${active ? 'rgba(56, 189, 248, 0.7)' : 'var(--border-subtle)'}`,
                        background: active ? 'rgba(56, 189, 248, 0.18)' : 'rgba(15, 23, 42, 0.5)',
                        color: active ? '#f8fafc' : 'var(--text-muted)',
                        fontWeight: 700,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                      }}
                    >
                      {lvl === 'ALL' ? t('home.filterAll') : lvl}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Word List */}
            {filteredWords.length === 0 ? (
              <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <Sparkles size={26} color="#38bdf8" style={{ opacity: 0.7, marginBottom: 8 }} />
                <div style={{ fontWeight: 700, color: '#e2e8f0', marginBottom: 4 }}>
                  {words.length === 0 ? t('dictionary.emptyTitle') : t('dictionary.noMatches')}
                </div>
                <div style={{ fontSize: '0.88rem' }}>
                  {words.length === 0 ? t('dictionary.emptyDesc') : t('dictionary.tryAnotherQuery')}
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {filteredWords.map((item) => {
                  const artStyle = ARTICLE_COLORS[item.article];
                  const lvlMeta = LEVELS[item.level];
                  return (
                    <div
                      key={item.id}
                      style={{
                        padding: '13px 15px',
                        borderRadius: 14,
                        background: 'rgba(15, 23, 42, 0.58)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                          {item.article && (
                            <span
                              style={{
                                fontSize: '0.76rem',
                                fontWeight: 800,
                                padding: '2px 8px',
                                borderRadius: 8,
                                color: artStyle?.color,
                                background: artStyle?.bg,
                                border: `1px solid ${artStyle?.border}`,
                              }}
                            >
                              {item.article}
                            </span>
                          )}
                          <span style={{ fontSize: '1.05rem', fontWeight: 800, color: '#f8fafc' }}>
                            {item.word}
                          </span>
                          <span
                            className="mono"
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: 7,
                              background: 'rgba(255,255,255,0.06)',
                              color: lvlMeta?.accent || 'var(--text-muted)',
                            }}
                          >
                            {item.level}
                          </span>
                        </div>

                        {item.translation && (
                          <div style={{ fontSize: '0.92rem', color: '#cbd5e1', marginBottom: item.example ? 4 : 0 }}>
                            {item.translation}
                          </div>
                        )}

                        {item.example && (
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                            «{item.example}»
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => handleSpeak(item)}
                          disabled={!soundEnabled}
                          title={t('dictionary.pronounce')}
                          aria-label={t('dictionary.pronounce')}
                          style={{ padding: 8 }}
                        >
                          <Volume2 size={15} color={soundEnabled ? '#38bdf8' : '#64748b'} />
                        </button>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => onRemoveWord(item.id)}
                          title={t('dictionary.deleteBtn')}
                          aria-label={t('dictionary.deleteBtn')}
                          style={{ padding: 8, color: '#fda4af' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
