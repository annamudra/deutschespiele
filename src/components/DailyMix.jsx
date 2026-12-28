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
  ArrowLeftRight,
  ChevronsUp,
  Scale,
  Stethoscope,
  Atom,
  Calendar,
} from 'lucide-react';
import { buildDailyMixDeck, STAGE_SIZE } from '../utils/dailyMixDeck';
import { getLocalDateKey } from '../utils/sprachkraft';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman, stopSpeech } from '../utils/sound';
import { useLanguage } from '../i18n/useLanguage';

const STAGE_META = {
  artikel: { labelKey: 'mix.stageArtikel', icon: Target, color: '#38bdf8' },
  context: { labelKey: 'mix.stageContext', icon: Zap, color: '#fbbf24' },
  swipe: { labelKey: 'mix.stageSwipe', icon: Flame, color: '#fb923c' },
  stil: { labelKey: 'mix.stageStil', icon: ArrowLeftRight, color: '#e879f9' },
  turm: { labelKey: 'mix.stageTurm', icon: ChevronsUp, color: '#2dd4bf' },
  kasus: { labelKey: 'mix.stageKasus', icon: Scale, color: '#818cf8' },
  chirurg: { labelKey: 'mix.stageChirurg', icon: Stethoscope, color: '#fb7185' },
  prefix: { labelKey: 'mix.stagePrefixLab', icon: Atom, color: '#f472b6' },
};

function renderKasusSentence(item, answered) {
  const afterFirst = item.parts.slice(1).reduce(
    (acc, part, idx) => acc + (idx > 0 ? item.answers[idx] : '') + part,
    ''
  );
  return (
    <>
      {item.parts[0]}
      <span
        className="mono"
        style={{
          padding: '2px 8px',
          borderRadius: 8,
          margin: '0 2px',
          background: answered ? 'rgba(52,211,153,0.2)' : 'rgba(129,140,248,0.2)',
          color: answered ? '#6ee7b7' : '#a5b4fc',
          border: `1px solid ${answered ? 'rgba(52,211,153,0.45)' : 'rgba(129,140,248,0.45)'}`,
        }}
      >
        {answered ? (item.targetAnswer || '∅') : '___'}
      </span>
      {afterFirst}
    </>
  );
}

export default function DailyMix({
  level,
  soundEnabled,
  completedToday = false,
  onProgress,
  onRoundComplete,
  onDailyMixComplete,
  onMistake,
  onBack,
}) {
  const { lang, t, pick } = useLanguage();
  const todayKey = getLocalDateKey();
  const [isBonus, setIsBonus] = useState(false);
  const [deck, setDeck] = useState(() => buildDailyMixDeck(level, { dateKey: todayKey, bonus: false }));
  const [idx, setIdx] = useState(0);
  const [answered, setAnswered] = useState(null);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [finished, setFinished] = useState(false);

  const scoreRef = useRef(0);
  const current = deck[idx] || null;

  useEffect(() => {
    return () => stopSpeech();
  }, []);

  const startBonusMix = useCallback(() => {
    stopSpeech();
    setIsBonus(true);
    setDeck(buildDailyMixDeck(level, { dateKey: todayKey, bonus: true }));
    setIdx(0);
    setAnswered(null);
    scoreRef.current = 0;
    setScore(0);
    setCorrectCount(0);
    setStreak(0);
    setFinished(false);
  }, [level, todayKey]);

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
            speakText,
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
      } else if (current.type === 'stil') {
        const s = current.data;
        isCorrect = chosen === s.answer;
        speakText = s.answer;
        if (!isCorrect) {
          mistakePayload = {
            id: `stil:${level}:${s.id}`,
            gameId: 'stil',
            level,
            prompt: `${s.source} → [${s.toTag}]`,
            promptDe: `${s.source} → [${s.toTagDe || s.toTag}]`,
            answer: s.answer,
            speakText: s.answer,
            rule: s.explain,
            ruleDe: s.explainDe || s.explain,
          };
        }
      } else if (current.type === 'turm') {
        const r = current.data;
        isCorrect = chosen === r.target;
        speakText = r.target;
        if (!isCorrect) {
          mistakePayload = {
            id: `turm:${level}:${r.target}`,
            gameId: 'turm',
            level,
            prompt: r.ua,
            promptDe: r.uaDe || r.ua,
            answer: r.target,
            speakText: r.target,
            rule: r.tip,
            ruleDe: r.tipDe || r.tip,
          };
        }
      } else if (current.type === 'kasus') {
        const k = current.data;
        isCorrect = chosen === k.targetAnswer;
        speakText = k.fullSentence;
        if (!isCorrect) {
          mistakePayload = {
            id: `kasus:${level}:${k.id}`,
            gameId: 'kasus',
            level,
            prompt: `${k.parts[0]}___${k.parts.slice(1).join('')}`,
            promptDe: `${k.parts[0]}___${k.parts.slice(1).join('')}`,
            answer: k.fullSentence,
            speakText: k.fullSentence,
            rule: k.rule,
            ruleDe: k.ruleDe || k.rule,
          };
        }
      } else if (current.type === 'chirurg') {
        const c = current.data;
        isCorrect = chosen === c.correctFix;
        const fixedTokens = [...c.tokens];
        if (c.replaceSpan) {
          fixedTokens.splice(c.replaceSpan[0], c.replaceSpan[1] - c.replaceSpan[0] + 1, c.correctFix);
        } else {
          fixedTokens[c.errorIdx] = c.correctFix;
        }
        speakText = fixedTokens.join(' ').replace(/\s+([.,!?])/g, '$1');
        if (!isCorrect) {
          mistakePayload = {
            id: `chirurg:${level}:${c.tokens.join(' ').slice(0, 28)}`,
            gameId: 'chirurg',
            level,
            prompt: c.tokens.join(' '),
            promptDe: c.tokens.join(' '),
            answer: `${c.tokens[c.errorIdx]} → ${c.correctFix}`,
            speakText,
            rule: c.errorNote,
            ruleDe: c.errorNoteDe || c.errorNote,
          };
        }
      } else if (current.type === 'prefix') {
        const p = current.data;
        isCorrect = chosen === p.answer;
        speakText = p.example || p.fullWord;
        if (!isCorrect) {
          mistakePayload = {
            id: `prefix:${level}:${p.fullWord}`,
            gameId: 'prefix',
            level,
            prompt: `___${p.base} (${p.ua})`,
            promptDe: `___${p.base} (${p.uaDe || p.ua})`,
            answer: p.fullWord,
            speakText,
            rule: p.prefixMeaning,
            ruleDe: p.prefixMeaningDe || p.prefixMeaning,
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
      if (!isBonus) {
        onDailyMixComplete?.(level);
      }
      if (soundEnabled) playVictorySound();
    } else {
      setIdx((i) => i + 1);
      setAnswered(null);
    }
  }, [answered, idx, deck.length, onRoundComplete, onDailyMixComplete, isBonus, level, soundEnabled]);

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
        } else if (
          current.type === 'context' ||
          current.type === 'stil' ||
          current.type === 'kasus' ||
          current.type === 'chirurg' ||
          current.type === 'prefix'
        ) {
          const num = Number(e.key);
          if (num >= 1 && num <= (current.data.shuffledOptions?.length || 4)) {
            const opt = current.data.shuffledOptions[num - 1];
            if (opt !== undefined) handleAnswer(opt);
          }
        } else if (current.type === 'turm') {
          const num = Number(e.key);
          if (num >= 1 && num <= 3) {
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
        <div className="thumb-actions-row" style={{ justifyContent: 'center', gap: 10 }}>
          <button type="button" className="btn-primary" onClick={startBonusMix}>
            <RotateCcw size={16} /> {t('mix.bonusBtn')}
          </button>
          <button type="button" className="btn-ghost" onClick={onBack}>
            {t('nav.allGames')}
          </button>
        </div>
      </div>
    );
  }

  const stageNum = Math.floor(idx / STAGE_SIZE) + 1;
  const activeStage = STAGE_META[current?.type] || STAGE_META.artikel;
  const StageIcon = activeStage.icon;

  const feedbackRule = current
    ? current.type === 'artikel'
      ? pick(current.data, 'rule')
      : current.type === 'context'
        ? pick(current.data, 'explanation')
        : current.type === 'swipe'
          ? pick(current.data, 'note')
          : current.type === 'stil'
            ? pick(current.data, 'explain')
            : current.type === 'kasus'
              ? pick(current.data, 'rule')
              : current.type === 'chirurg'
                ? pick(current.data, 'errorNote')
                : current.type === 'prefix'
                  ? pick(current.data, 'prefixMeaning')
                  : pick(current.data, 'tip')
    : '';

  return (
    <div style={{ maxWidth: 680, margin: '0 auto' }}>
      {/* Daily Date & Completed Banner */}
      {completedToday && !isBonus && idx === 0 && !answered && (
        <div
          className="glass-panel"
          style={{
            padding: '10px 16px',
            marginBottom: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            borderColor: 'rgba(52, 211, 153, 0.4)',
            background: 'rgba(52, 211, 153, 0.08)',
          }}
        >
          <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#6ee7b7' }}>
            {t('mix.completedBadge')}
          </span>
          <button type="button" className="btn-ghost" onClick={startBonusMix} style={{ padding: '5px 11px', fontSize: '0.78rem' }}>
            <RotateCcw size={13} /> {t('mix.bonusBtn')}
          </button>
        </div>
      )}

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
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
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
            <StageIcon size={13} /> {t('mix.stagePrefix', { n: stageNum })} · {t(activeStage.labelKey)}
          </span>
          <span className="mono" style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            {idx + 1} / {deck.length}
          </span>
          {!isBonus && (
            <span
              className="mono"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: '0.72rem',
                color: 'var(--text-muted)',
                padding: '3px 8px',
                borderRadius: 8,
                background: 'rgba(255,255,255,0.04)',
              }}
            >
              <Calendar size={11} /> {todayKey}
            </span>
          )}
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
            background: 'linear-gradient(90deg, #38bdf8, #e879f9, #fbbf24)',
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

          {current.type === 'stil' && (
            <div>
              <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: '#f9a8d4', marginBottom: 8, textAlign: 'center', fontWeight: 700 }}>
                {t('mix.promptStil')} · {pick(current.data, 'fromTag')} → {pick(current.data, 'toTag')}
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 700, lineHeight: 1.45, textAlign: 'center', marginBottom: 18, color: '#f8fafc' }}>
                „{current.data.source}“
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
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
                        padding: '12px 15px',
                        borderRadius: 13,
                        fontWeight: 600,
                        fontSize: '0.94rem',
                        textAlign: 'left',
                        cursor: answered ? 'default' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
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
                            ? 'rgba(52,211,153,0.16)'
                            : isChosen
                              ? 'rgba(251,113,133,0.16)'
                              : 'rgba(255,255,255,0.03)'
                          : 'rgba(255,255,255,0.05)',
                        color: '#f8fafc',
                      }}
                    >
                      <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.6 }}>{i + 1}</span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {current.type === 'turm' && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: '#5eead4', marginBottom: 8, fontWeight: 700 }}>
                {t('mix.promptTurm')}
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: 18 }}>
                {pick(current.data, 'ua')}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                {current.data.shuffledOptions.map((opt, i) => {
                  const isCorrectOpt = opt === current.data.target;
                  const isChosen = answered?.chosen === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={Boolean(answered)}
                      onClick={() => handleAnswer(opt)}
                      style={{
                        padding: '14px 12px',
                        borderRadius: 14,
                        fontWeight: 700,
                        fontSize: '0.96rem',
                        cursor: answered ? 'default' : 'pointer',
                        border: `1.5px solid ${
                          answered
                            ? isCorrectOpt
                              ? '#34d399'
                              : isChosen
                                ? '#fb7185'
                                : 'rgba(255,255,255,0.08)'
                            : 'rgba(45, 212, 191, 0.4)'
                        }`,
                        background: answered
                          ? isCorrectOpt
                            ? 'rgba(52,211,153,0.18)'
                            : isChosen
                              ? 'rgba(251,113,133,0.18)'
                              : 'rgba(255,255,255,0.03)'
                          : 'rgba(45, 212, 191, 0.12)',
                        color: '#f8fafc',
                      }}
                    >
                      {opt} <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.6 }}>({i + 1})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {current.type === 'kasus' && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: '#a5b4fc', marginBottom: 8, fontWeight: 700 }}>
                {t('mix.promptKasus')} · {current.data.caseTag}
              </div>
              <div style={{ fontSize: '1.22rem', fontWeight: 700, lineHeight: 1.55, marginBottom: 10 }}>
                {renderKasusSentence(current.data, Boolean(answered))}
              </div>
              <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginBottom: 18 }}>
                {pick(current.data, 'hint')}
              </div>
              <div className="duel-options-grid">
                {current.data.shuffledOptions.map((opt, i) => {
                  const isCorrectOpt = opt === current.data.targetAnswer;
                  const isChosen = answered?.chosen === opt;
                  return (
                    <button
                      key={opt || 'empty'}
                      type="button"
                      disabled={Boolean(answered)}
                      onClick={() => handleAnswer(opt)}
                      style={{
                        padding: '13px 16px',
                        borderRadius: 14,
                        fontWeight: 800,
                        fontSize: '1rem',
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
                            : 'rgba(129, 140, 248, 0.4)'
                        }`,
                        background: answered
                          ? isCorrectOpt
                            ? 'rgba(52,211,153,0.18)'
                            : isChosen
                              ? 'rgba(251,113,133,0.18)'
                              : 'rgba(255,255,255,0.03)'
                          : 'rgba(129, 140, 248, 0.12)',
                        color: '#f8fafc',
                      }}
                    >
                      <span className="mono">{opt === '' ? '— (∅)' : `-${opt}`}</span>
                      <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.55 }}>{i + 1}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {current.type === 'chirurg' && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: '#fda4af', marginBottom: 10, fontWeight: 700 }}>
                {t('mix.promptChirurg')}
              </div>
              <div style={{ fontSize: '1.18rem', fontWeight: 700, lineHeight: 1.65, marginBottom: 18 }}>
                {current.data.tokens.map((tok, i) => {
                  const isErr = i === current.data.errorIdx;
                  return (
                    <span key={`${tok}-${i}`}>
                      {i > 0 && !/^[.,!?]$/.test(tok) ? ' ' : ''}
                      {isErr ? (
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: 8,
                            background: answered ? 'rgba(52,211,153,0.2)' : 'rgba(251,113,133,0.22)',
                            border: `1px solid ${answered ? 'rgba(52,211,153,0.5)' : 'rgba(251,113,133,0.55)'}`,
                            color: answered ? '#6ee7b7' : '#fecdd3',
                            textDecoration: answered ? 'none' : 'underline wavy #fb7185',
                          }}
                        >
                          {answered ? current.data.correctFix : tok}
                        </span>
                      ) : (
                        tok
                      )}
                    </span>
                  );
                })}
              </div>
              <div className="duel-options-grid">
                {current.data.shuffledOptions.map((opt, i) => {
                  const isCorrectOpt = opt === current.data.correctFix;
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
                        fontSize: '0.96rem',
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
                            : 'rgba(251, 113, 133, 0.35)'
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

          {current.type === 'prefix' && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: '#f9a8d4', marginBottom: 8, fontWeight: 700 }}>
                {t('mix.promptPrefixLab')}
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, marginBottom: 8 }}>
                <span style={{ color: answered ? '#6ee7b7' : '#f472b6' }}>
                  {answered ? current.data.answer : '___'}
                </span>
                {current.data.base}
              </div>
              <div style={{ fontSize: '0.94rem', color: 'var(--text-muted)', marginBottom: 18 }}>
                {pick(current.data, 'ua')}
              </div>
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
                        fontWeight: 800,
                        fontSize: '1rem',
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
                            : 'rgba(244, 114, 182, 0.4)'
                        }`,
                        background: answered
                          ? isCorrectOpt
                            ? 'rgba(52,211,153,0.18)'
                            : isChosen
                              ? 'rgba(251,113,133,0.18)'
                              : 'rgba(255,255,255,0.03)'
                          : 'rgba(244, 114, 182, 0.12)',
                        color: '#f8fafc',
                      }}
                    >
                      <span>{opt}-</span>
                      <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.55 }}>{i + 1}</span>
                    </button>
                  );
                })}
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
                {feedbackRule}
              </div>

              <div className="thumb-bar" style={{ justifyContent: 'flex-end' }}>
                {answered.speakText && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => speakGerman(answered.speakText)}
                    aria-label={t('common.speak')}
                  >
                    <Volume2 size={16} color="#38bdf8" /> {t('common.speak')}
                  </button>
                )}
                <button type="button" className="btn-primary" onClick={handleNext} style={{ padding: '10px 20px' }}>
                  {idx + 1 >= deck.length ? t('common.results') : t('common.next')} <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
