import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Sparkles,
  Volume2,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Zap,
  Target,
  Flame,
} from 'lucide-react';
import { ARTIKEL_WORDS } from '../data/artikel';
import { CONTEXT_QUESTIONS } from '../data/context';
import { SWIPE_CARDS } from '../data/swipe';
import { shuffle } from '../utils/shuffle';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman, stopSpeech } from '../utils/sound';
import { useLanguage } from '../i18n/useLanguage';

const STAGE_SIZE = 3;

function buildDailyMixDeck(level) {
  const artikelPool = shuffle(ARTIKEL_WORDS[level] || ARTIKEL_WORDS.B1).slice(0, STAGE_SIZE);
  const contextPool = shuffle(CONTEXT_QUESTIONS[level] || CONTEXT_QUESTIONS.B1).slice(0, STAGE_SIZE);
  const swipePool = shuffle(SWIPE_CARDS[level] || SWIPE_CARDS.B1).slice(0, STAGE_SIZE);

  return [
    ...artikelPool.map((w, i) => ({
      id: `mix-art-${level}-${w.word}-${i}`,
      type: 'artikel',
      gameId: 'artikel',
      data: w,
    })),
    ...contextPool.map((q, i) => ({
      id: `mix-ctx-${level}-${i}-${q.answer}`,
      type: 'context',
      gameId: 'duel',
      data: { ...q, shuffledOptions: shuffle(q.options) },
    })),
    ...swipePool.map((c, i) => ({
      id: `mix-swp-${level}-${i}-${c.text.slice(0, 14)}`,
      type: 'swipe',
      gameId: 'swipe',
      data: c,
    })),
  ];
}

export default function DailyMix({ level, soundEnabled, onProgress, onRoundComplete, onMistake, onBack }) {
  const { lang, t, pick } = useLanguage();
  const [deck, setDeck] = useState(() => buildDailyMixDeck(level));
  const [idx, setIdx] = useState(0);
  const [answered, setAnswered] = useState(null); // { isCorrect, chosen }
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [finished, setFinished] = useState(false);

  const scoreRef = useRef(0);
  const current = deck[idx] || null;

  useEffect(() => {
    return () => stopSpeech();
  }, []);

  const restart = useCallback(() => {
    stopSpeech();
    setDeck(buildDailyMixDeck(level));
    setIdx(0);
    setAnswered(null);
    scoreRef.current = 0;
    setScore(0);
    setCorrectCount(0);
    setStreak(0);
    setFinished(false);
  }, [level]);

  const handleAnswer = useCallback(
    (chosen) => {
      if (!current || answered || finished) return;
      let isCorrect = false;
      let speakText = '';
      let mistakePayload = null;

      if (current.type === 'artikel') {
        const w = current.data;
        isCorrect = chosen === w.article;
        speakText = `${w.article} ${w.word}`;
        if (!isCorrect) {
          mistakePayload = {
            id: `artikel:${level}:${w.word}`,
            gameId: 'artikel',
            level,
            prompt: `${w.word} (${w.ua})`,
            promptDe: `${w.word} (${w.uaDe || w.plural})`,
            answer: `${w.article} ${w.word}`,
            speakText: `${w.article} ${w.word}`,
            rule: w.rule,
            ruleDe: w.ruleDe,
          };
        }
      } else if (current.type === 'context') {
        const q = current.data;
        isCorrect = chosen === q.answer;
        const joinAfter = q.after.startsWith('.') || q.after.startsWith(',') ? q.after : ` ${q.after}`;
        speakText = `${q.before} ${q.answer}${joinAfter}`;
        if (!isCorrect) {
          mistakePayload = {
            id: `duel:${level}:${q.before.slice(0, 24)}:${q.answer}`,
            gameId: 'duel',
            level,
            prompt: `${q.before} ___${joinAfter}`,
            promptDe: `${q.before} ___${joinAfter}`,
            answer: q.answer,
            speakText,
            rule: q.explanation,
            ruleDe: q.explanationDe,
          };
        }
      } else if (current.type === 'swipe') {
        const c = current.data;
        isCorrect = chosen === c.isValid;
        speakText = c.isValid ? c.text : c.correction || c.text;
        if (!isCorrect) {
          mistakePayload = {
            id: `swipe:${level}:${c.text.slice(0, 28)}`,
            gameId: 'swipe',
            level,
            prompt: c.text,
            promptDe: c.text,
            answer: c.isValid ? `✓ ${c.text}` : c.correction || c.text,
            speakText,
            rule: c.note,
            ruleDe: c.noteDe,
          };
        }
      }

      const nextStreak = isCorrect ? streak + 1 : 0;
      const earned = isCorrect ? 20 + Math.min(15, streak * 3) : 0;
      if (isCorrect) {
        scoreRef.current += earned;
        setScore(scoreRef.current);
        setCorrectCount((c) => c + 1);
      } else if (mistakePayload) {
        onMistake?.(mistakePayload);
      }

      setStreak(nextStreak);
      setAnswered({ isCorrect, chosen, earned, speakText });
      onProgress?.({ correct: isCorrect, points: earned, combo: nextStreak, gameId: current.gameId });

      if (soundEnabled) {
        if (isCorrect) playSuccessSound(nextStreak);
        else playErrorSound();
      }
    },
    [current, answered, finished, level, streak, onMistake, onProgress, soundEnabled]
  );

  const handleNext = useCallback(() => {
    if (!answered) return;
    stopSpeech();
    if (idx + 1 >= deck.length) {
      setFinished(true);
      onRoundComplete?.({ gameId: 'mix', score: scoreRef.current });
      if (soundEnabled) playVictorySound();
    } else {
      setIdx((i) => i + 1);
      setAnswered(null);
    }
  }, [answered, idx, deck.length, onRoundComplete, soundEnabled]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (finished || !current) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (answered && e.key === 'Enter') {
        e.preventDefault();
        handleNext();
        return;
      }
      if (!answered) {
        if (current.type === 'artikel') {
          if (e.key === '1') handleAnswer('der');
          else if (e.key === '2') handleAnswer('die');
          else if (e.key === '3') handleAnswer('das');
        } else if (current.type === 'context') {
          const num = Number(e.key);
          if (num >= 1 && num <= 4) {
            const opt = current.data.shuffledOptions[num - 1];
            if (opt) handleAnswer(opt);
          }
        } else if (current.type === 'swipe') {
          if (e.key === 'ArrowLeft' || e.key === '1') handleAnswer(false);
          else if (e.key === 'ArrowRight' || e.key === '2') handleAnswer(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, current, answered, handleAnswer, handleNext]);

  if (finished) {
    const accuracy = Math.round((correctCount / deck.length) * 100);
    return (
      <div className="glass-panel animate-pop" style={{ maxWidth: 620, margin: '0 auto', padding: '36px 26px', textAlign: 'center' }}>
        <div
          style={{
            width: 60,
            height: 60,
            borderRadius: 18,
            margin: '0 auto 14px',
            background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(168, 85, 247, 0.25))',
            border: '1px solid rgba(56, 189, 248, 0.45)',
            color: '#38bdf8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Sparkles size={28} />
        </div>
        <h3 style={{ margin: '0 0 8px', fontSize: '1.45rem' }}>{t('mix.finishedTitle')}</h3>
        <p style={{ margin: '0 0 22px', color: 'var(--text-muted)' }}>
          {t('mix.finishedSub', { correct: correctCount, total: deck.length, level })}
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 24 }}>
          <div style={{ padding: '12px 10px', borderRadius: 14, background: 'rgba(15,23,42,0.7)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('nav.statPower')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 800, color: '#38bdf8' }}>+{score}</div>
          </div>
          <div style={{ padding: '12px 10px', borderRadius: 14, background: 'rgba(15,23,42,0.7)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('nav.statAccuracy')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 800, color: '#34d399' }}>{accuracy}%</div>
          </div>
          <div style={{ padding: '12px 10px', borderRadius: 14, background: 'rgba(15,23,42,0.7)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('mix.stagesLabel')}</div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 800, color: '#fbbf24' }}>3 / 3</div>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn-primary" onClick={restart}>
            <RotateCcw size={16} /> {t('mix.againBtn')}
          </button>
          <button type="button" className="btn-ghost" onClick={onBack}>
            {t('nav.allGames')}
          </button>
        </div>
      </div>
    );
  }

  const stageIndex = Math.floor(idx / STAGE_SIZE);
  const stageBadges = [
    { key: 'artikel', label: t('mix.stage1'), icon: Target, color: '#38bdf8' },
    { key: 'context', label: t('mix.stage2'), icon: Zap, color: '#fbbf24' },
    { key: 'swipe', label: t('mix.stage3'), icon: Flame, color: '#fb923c' },
  ];
  const activeStage = stageBadges[stageIndex] || stageBadges[0];
  const StageIcon = activeStage.icon;

  return (
    <div style={{ maxWidth: 680, margin: '0 auto' }}>
      {/* Progress & Stage Strip */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 18px',
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 99,
              fontSize: '0.78rem',
              fontWeight: 700,
              background: `${activeStage.color}20`,
              border: `1px solid ${activeStage.color}55`,
              color: activeStage.color,
            }}
          >
            <StageIcon size={13} /> {activeStage.label}
          </span>
          <span className="mono" style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            {idx + 1} / {deck.length}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="mono" style={{ fontWeight: 800, color: '#38bdf8', fontSize: '0.9rem' }}>
            +{score} ⚡
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div style={{ height: 5, borderRadius: 99, background: 'rgba(148,163,184,0.16)', overflow: 'hidden', marginBottom: 18 }}>
        <div
          style={{
            width: `${((idx + (answered ? 1 : 0)) / deck.length) * 100}%`,
            height: '100%',
            background: 'linear-gradient(90deg, #38bdf8, #c084fc, #fbbf24)',
            transition: 'width 0.25s ease',
          }}
        />
      </div>

      {/* Question Card */}
      {current && (
        <div key={current.id} className="glass-panel animate-pop" style={{ padding: '28px 24px' }}>
          {current.type === 'artikel' && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 8 }}>
                {t('mix.promptArtikel')}
              </div>
              <div style={{ fontSize: '2rem', fontWeight: 800, marginBottom: 6 }}>{current.data.word}</div>
              <div style={{ fontSize: '0.92rem', color: 'var(--text-muted)', marginBottom: 22 }}>
                {pick(current.data, 'ua')} · Pl: {current.data.plural}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                {['der', 'die', 'das'].map((art, i) => {
                  const isCorrectOpt = art === current.data.article;
                  const isChosen = answered?.chosen === art;
                  const colors = { der: '#38bdf8', die: '#c084fc', das: '#34d399' };
                  return (
                    <button
                      key={art}
                      type="button"
                      disabled={Boolean(answered)}
                      onClick={() => handleAnswer(art)}
                      style={{
                        padding: '15px 12px',
                        borderRadius: 14,
                        fontWeight: 800,
                        fontSize: '1.1rem',
                        cursor: answered ? 'default' : 'pointer',
                        border: `1.5px solid ${
                          answered
                            ? isCorrectOpt
                              ? '#34d399'
                              : isChosen
                                ? '#fb7185'
                                : 'rgba(255,255,255,0.1)'
                            : `${colors[art]}66`
                        }`,
                        background: answered
                          ? isCorrectOpt
                            ? 'rgba(52,211,153,0.18)'
                            : isChosen
                              ? 'rgba(251,113,133,0.18)'
                              : 'rgba(255,255,255,0.03)'
                          : `${colors[art]}18`,
                        color: answered && !isCorrectOpt && !isChosen ? 'var(--text-muted)' : colors[art],
                      }}
                    >
                      {art.toUpperCase()} <span className="mono" style={{ fontSize: '0.74rem', opacity: 0.65 }}>({i + 1})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {current.type === 'context' && (
            <div>
              <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 10, textAlign: 'center' }}>
                {t('mix.promptContext')}
              </div>
              <div style={{ fontSize: '1.22rem', fontWeight: 700, lineHeight: 1.55, textAlign: 'center', marginBottom: 18 }}>
                {current.data.before}{' '}
                <span
                  className="mono"
                  style={{
                    padding: '2px 10px',
                    borderRadius: 8,
                    background: answered ? 'rgba(52,211,153,0.2)' : 'rgba(251,191,36,0.18)',
                    color: answered ? '#6ee7b7' : '#fbbf24',
                    border: `1px solid ${answered ? 'rgba(52,211,153,0.45)' : 'rgba(251,191,36,0.4)'}`,
                  }}
                >
                  {answered ? current.data.answer : '___'}
                </span>
                {current.data.after.startsWith('.') || current.data.after.startsWith(',')
                  ? current.data.after
                  : ` ${current.data.after}`}
              </div>
              {answered && lang === 'uk' && (
                <div style={{ textAlign: 'center', fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: 14 }}>
                  {current.data.ua}
                </div>
              )}
              <div className="duel-options-grid">
                {current.data.shuffledOptions.map((opt, i) => {
                  const isCorrectOpt = opt === current.data.answer;
                  const isChosen = answered?.chosen === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={Boolean(answered)}
                      onClick={() => handleAnswer(opt)}
                      style={{
                        padding: '13px 16px',
                        borderRadius: 14,
                        fontWeight: 700,
                        fontSize: '0.98rem',
                        cursor: answered ? 'default' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        border: `1.5px solid ${
                          answered
                            ? isCorrectOpt
                              ? '#34d399'
                              : isChosen
                                ? '#fb7185'
                                : 'rgba(255,255,255,0.08)'
                            : 'rgba(255,255,255,0.14)'
                        }`,
                        background: answered
                          ? isCorrectOpt
                            ? 'rgba(52,211,153,0.18)'
                            : isChosen
                              ? 'rgba(251,113,133,0.18)'
                              : 'rgba(255,255,255,0.03)'
                          : 'rgba(255,255,255,0.05)',
                        color: '#f8fafc',
                      }}
                    >
                      <span>{opt}</span>
                      <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.55 }}>{i + 1}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {current.type === 'swipe' && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 10 }}>
                {t('mix.promptSwipe')} · {current.data.topic}
              </div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, lineHeight: 1.45, marginBottom: 22 }}>
                «{current.data.text}»
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <button
                  type="button"
                  disabled={Boolean(answered)}
                  onClick={() => handleAnswer(false)}
                  style={{
                    padding: '14px 16px',
                    borderRadius: 14,
                    fontWeight: 800,
                    fontSize: '0.96rem',
                    cursor: answered ? 'default' : 'pointer',
                    border: `1.5px solid ${
                      answered
                        ? !current.data.isValid
                          ? '#34d399'
                          : answered.chosen === false
                            ? '#fb7185'
                            : 'rgba(255,255,255,0.1)'
                        : 'rgba(251,113,133,0.45)'
                    }`,
                    background: 'rgba(251,113,133,0.12)',
                    color: '#fda4af',
                  }}
                >
                  {t('swipe.btnFake')}
                </button>
                <button
                  type="button"
                  disabled={Boolean(answered)}
                  onClick={() => handleAnswer(true)}
                  style={{
                    padding: '14px 16px',
                    borderRadius: 14,
                    fontWeight: 800,
                    fontSize: '0.96rem',
                    cursor: answered ? 'default' : 'pointer',
                    border: `1.5px solid ${
                      answered
                        ? current.data.isValid
                          ? '#34d399'
                          : answered.chosen === true
                            ? '#fb7185'
                            : 'rgba(255,255,255,0.1)'
                        : 'rgba(52,211,153,0.45)'
                    }`,
                    background: 'rgba(52,211,153,0.12)',
                    color: '#6ee7b7',
                  }}
                >
                  {t('swipe.btnTrue', { level })}
                </button>
              </div>
            </div>
          )}

          {/* Feedback */}
          {answered && (
            <div
              className="animate-pop"
              style={{
                marginTop: 18,
                padding: '14px 16px',
                borderRadius: 14,
                background: answered.isCorrect ? 'rgba(52,211,153,0.1)' : 'rgba(251,113,133,0.1)',
                border: `1px solid ${answered.isCorrect ? 'rgba(52,211,153,0.35)' : 'rgba(251,113,133,0.35)'}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: answered.isCorrect ? '#6ee7b7' : '#fda4af' }}>
                  {answered.isCorrect ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
                  <span>
                    {answered.isCorrect
                      ? t('duel.correctFeedback', { points: answered.earned })
                      : t('duel.wrongFeedback')}
                  </span>
                </div>
                {answered.speakText && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => speakGerman(answered.speakText)}
                    style={{ padding: '4px 8px' }}
                    aria-label={t('common.speak')}
                  >
                    <Volume2 size={14} color="#38bdf8" />
                  </button>
                )}
              </div>

              {current.type === 'swipe' && !current.data.isValid && current.data.correction && (
                <div style={{ fontSize: '0.9rem', color: '#6ee7b7', fontWeight: 700, marginBottom: 4 }}>
                  {t('swipe.correctVersion')} {current.data.correction}
                </div>
              )}

              <div style={{ fontSize: '0.86rem', color: '#cbd5e1', lineHeight: 1.5, marginBottom: 12 }}>
                {current.type === 'artikel'
                  ? pick(current.data, 'rule')
                  : current.type === 'context'
                    ? pick(current.data, 'explanation')
                    : pick(current.data, 'note')}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn-primary" onClick={handleNext} style={{ padding: '9px 18px' }}>
                  {idx + 1 >= deck.length ? t('common.results') : t('common.next')} <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
