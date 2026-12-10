import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Timer,
  Flame,
  Volume2,
  ArrowRight,
  RotateCcw,
  Sparkles,
  Scissors,
  AlertTriangle,
  Trophy,
  CheckCircle2,
  XCircle,
  Pause,
  Play,
} from 'lucide-react';
import { CONTEXT_QUESTIONS } from '../../data/context';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman, stopSpeech } from '../../utils/sound';
import { shuffle } from '../../utils/shuffle';
import { useLanguage } from '../../i18n/useLanguage';

const TIME_LIMIT = 15;

export default function ContextDuel({ level, soundEnabled, onProgress, onRoundComplete, onMistake }) {
  const { lang, t, pick } = useLanguage();
  useEffect(() => () => stopSpeech(), []);
  const [questions, setQuestions] = useState(() => shuffle(CONTEXT_QUESTIONS[level] || CONTEXT_QUESTIONS.B1));
  const [idx, setIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TIME_LIMIT);
  const [isPaused, setIsPaused] = useState(false);
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [feedbackBanner, setFeedbackBanner] = useState(null);
  const [scorePopup, setScorePopup] = useState(null);
  const [finished, setFinished] = useState(false);

  // Tactical 50:50 helper & mistake tracking
  const [charges5050, setCharges5050] = useState(2);
  const [hiddenOptions, setHiddenOptions] = useState([]);
  const [mistakes, setMistakes] = useState([]);

  const timeLeftRef = useRef(TIME_LIMIT);
  const scoreRef = useRef(0);

  const startRound = useCallback(
    (customQuestions = null) => {
      const pool = customQuestions || CONTEXT_QUESTIONS[level] || CONTEXT_QUESTIONS.B1;
      setQuestions(shuffle(pool));
      setIdx(0);
      timeLeftRef.current = TIME_LIMIT;
      setTimeLeft(TIME_LIMIT);
      setIsPaused(false);
      setSelected(null);
      scoreRef.current = 0;
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setCorrectCount(0);
      setFeedbackBanner(null);
      setScorePopup(null);
      setFinished(false);
      setCharges5050(2);
      setHiddenOptions([]);
      setMistakes([]);
    },
    [level]
  );

  const current = questions[idx];

  const shuffledOptions = useMemo(() => {
    if (!current) return [];
    return shuffle(current.options);
  }, [current]);

  const handleUse5050 = useCallback(() => {
    if (isPaused || selected !== null || charges5050 <= 0 || hiddenOptions.length > 0 || !current) return;
    const wrongOpts = shuffledOptions.filter((o) => o !== current.answer);
    const toHide = shuffle(wrongOpts).slice(0, 2);
    setHiddenOptions(toHide);
    setCharges5050((c) => c - 1);
  }, [isPaused, selected, charges5050, hiddenOptions.length, current, shuffledOptions]);

  const handleSpeakPrompt = useCallback(() => {
    if (!current || isPaused) return;
    const promptSentence = `${current.before} ... ${current.after}`.replace(' .', '.');
    speakGerman(promptSentence);
  }, [current, isPaused]);

  const handleSelect = useCallback(
    (option) => {
      if (selected !== null || !current) return;
      setSelected(option);

      const isCorrect = option === current.answer;
      if (soundEnabled) {
        const fullSentence = `${current.before} ${current.answer} ${current.after}`.replace(' .', '.');
        speakGerman(fullSentence);
      }

      if (isCorrect) {
        const nextStreak = streak + 1;
        const speedBonus = Math.ceil(timeLeftRef.current);
        const comboBonus = nextStreak >= 2 ? nextStreak * 4 : 0;
        const earned = 15 + Math.min(12, speedBonus) + comboBonus;

        scoreRef.current += earned;
        setScore(scoreRef.current);
        setStreak(nextStreak);
        setMaxStreak((m) => Math.max(m, nextStreak));
        setCorrectCount((c) => c + 1);
        setScorePopup({ id: Date.now(), text: `+${earned} ⚡` });
        setFeedbackBanner(
          nextStreak >= 2
            ? { type: 'combo', text: t('duel.comboFeedback', { streak: nextStreak, points: earned }) }
            : { type: 'correct', text: t('duel.correctFeedback', { points: earned }) }
        );

        onProgress?.({ correct: true, points: earned, combo: nextStreak });
        if (soundEnabled) playSuccessSound(nextStreak);
      } else {
        setStreak(0);
        setFeedbackBanner({
          type: 'wrong',
          text: option === '__TIMEOUT__' ? t('duel.timeoutLog') : t('duel.wrongFeedback'),
        });

        setMistakes((prev) => [
          ...prev,
          {
            question: current,
            chosen: option === '__TIMEOUT__' ? '⏱️ —' : option,
          },
        ]);

        onProgress?.({ correct: false });
        const joinAfter =
          current.after.startsWith('.') || current.after.startsWith(',')
            ? current.after
            : ` ${current.after}`;
        onMistake?.({
          id: `duel:${level}:${current.before.slice(0, 24)}:${current.answer}`,
          prompt: `${current.before} ___${joinAfter}`,
          promptDe: `${current.before} ___${joinAfter}`,
          answer: current.answer,
          speakText: `${current.before} ${current.answer}${joinAfter}`,
          rule: current.explanation,
          ruleDe: current.explanationDe,
        });
        if (soundEnabled) playErrorSound();
      }
    },
    [selected, current, streak, soundEnabled, onProgress, onMistake, level, t]
  );

  // Countdown timer (no side effects inside setState updater)
  useEffect(() => {
    if (finished || isPaused || selected !== null || !current) return;
    const interval = setInterval(() => {
      const next = Math.max(0, Number((timeLeftRef.current - 0.1).toFixed(2)));
      timeLeftRef.current = next;
      setTimeLeft(next);
      if (next <= 0) {
        clearInterval(interval);
        handleSelect('__TIMEOUT__');
      }
    }, 100);
    return () => clearInterval(interval);
  }, [finished, isPaused, selected, current, handleSelect]);

  const handleNext = useCallback(() => {
    if (idx + 1 >= questions.length) {
      setFinished(true);
      onRoundComplete?.({ score: scoreRef.current });
      if (soundEnabled && correctCount >= Math.ceil(questions.length * 0.6)) {
        playVictorySound();
      }
    } else {
      setIdx((i) => i + 1);
      timeLeftRef.current = TIME_LIMIT;
      setTimeLeft(TIME_LIMIT);
      setIsPaused(false);
      setSelected(null);
      setFeedbackBanner(null);
      setHiddenOptions([]);
    }
  }, [idx, questions.length, soundEnabled, correctCount, onRoundComplete]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (finished) return;
      const key = e.key.toLowerCase();
      if (selected === null && key === 'p') {
        e.preventDefault();
        setIsPaused((p) => !p);
        return;
      }
      if (isPaused) return;
      if (selected === null) {
        if (['1', '2', '3', '4'].includes(key)) {
          const opt = shuffledOptions[Number(key) - 1];
          if (opt && !hiddenOptions.includes(opt)) handleSelect(opt);
        } else if (key === 'q') {
          handleUse5050();
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, isPaused, selected, shuffledOptions, hiddenOptions, handleSelect, handleNext, handleUse5050]);

  if (finished) {
    const total = questions.length;
    const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    return (
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <div className="glass-panel animate-pop" style={{ padding: '32px', textAlign: 'center', marginBottom: mistakes.length > 0 ? 16 : 0 }}>
          <div style={{ fontSize: '3rem', marginBottom: 10 }}>
            {accuracy >= 80 ? '🏆' : accuracy >= 50 ? '✨' : '💪'}
          </div>
          <h2 style={{ margin: '0 0 8px', fontSize: '1.75rem' }}>{t('duel.finishedTitle', { level })}</h2>
          <p style={{ color: 'var(--text-muted)', margin: '0 0 20px' }}>
            {t('duel.scoreSummary', { correct: correctCount, total })} · <strong style={{ color: '#38bdf8' }}>+{score} ⚡</strong>
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: 12,
              maxWidth: 360,
              margin: '0 auto 24px',
            }}
          >
            <div style={{ padding: '10px 14px', borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{t('duel.accuracyLabel')}</div>
              <div className="mono" style={{ fontSize: '1.2rem', fontWeight: 800, color: '#34d399' }}>
                {accuracy}%
              </div>
            </div>
            <div style={{ padding: '10px 14px', borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{t('duel.maxStreakLabel')}</div>
              <div className="mono" style={{ fontSize: '1.2rem', fontWeight: 800, color: '#fbbf24' }}>
                x{maxStreak}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button className="btn-primary" onClick={() => startRound()}>
              <RotateCcw size={18} /> {t('duel.rematch')}
            </button>
            {mistakes.length > 0 && (
              <button
                className="btn-ghost"
                onClick={() => startRound(mistakes.map((m) => m.question))}
                style={{ borderColor: 'rgba(251, 191, 36, 0.45)', color: '#fbbf24' }}
              >
                <Sparkles size={17} /> {t('duel.practiceMistakes', { count: mistakes.length })}
              </button>
            )}
          </div>
        </div>

        {mistakes.length > 0 && (
          <div className="glass-panel animate-pop" style={{ padding: '22px 24px' }}>
            <h3 style={{ margin: '0 0 14px', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={18} color="#fbbf24" /> {t('duel.mistakesTitle')}
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {mistakes.map((item, i) => {
                const { question, chosen } = item;
                const fullSentence = `${question.before} ${question.answer} ${question.after}`.replace(' .', '.');
                return (
                  <div
                    key={i}
                    style={{
                      padding: '14px 16px',
                      borderRadius: 14,
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 6 }}>
                      <div style={{ fontWeight: 600, fontSize: '1rem', lineHeight: 1.5 }}>
                        {question.before}{' '}
                        <span style={{ color: '#34d399', fontWeight: 800, textDecoration: 'underline' }}>
                          {question.answer}
                        </span>
                        {question.after.startsWith('.') || question.after.startsWith(',') ? question.after : ` ${question.after}`}
                      </div>
                      <button className="btn-ghost" onClick={() => speakGerman(fullSentence)} style={{ padding: '5px 8px', flexShrink: 0 }} aria-label={t('common.speak')}>
                        <Volume2 size={15} />
                      </button>
                    </div>
                    {lang === 'uk' && (
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                        {question.ua}
                      </div>
                    )}
                    <div style={{ fontSize: '0.82rem', display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span style={{ color: '#fb7185' }}>
                        {t('duel.yourAnswer')} <strong>{chosen}</strong>
                      </span>
                      <span style={{ color: '#34d399' }}>
                        {t('duel.correctAnswer')} <strong>{question.answer}</strong>
                      </span>
                    </div>
                    <div style={{ fontSize: '0.84rem', color: '#cbd5e1' }}>
                      {pick(question, 'explanation')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!current) return null;

  const pct = Math.max(0, (timeLeft / TIME_LIMIT) * 100);
  const progressPct = questions.length > 0 ? ((idx + (selected !== null ? 1 : 0)) / questions.length) * 100 : 0;
  const timerColor = pct > 50 ? '#38bdf8' : pct > 25 ? '#fbbf24' : '#fb7185';
  const fullSentence = `${current.before} ${current.answer} ${current.after}`.replace(' .', '.');

  return (
    <div style={{ maxWidth: 780, margin: '0 auto' }}>
      {/* Top Status Bar */}
      <div
        className="glass-panel"
        style={{
          padding: '14px 20px',
          marginBottom: 12,
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          gap: 16,
          position: 'relative',
        }}
      >
        {/* Round Progress */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', fontWeight: 700, marginBottom: 6 }}>
            <span style={{ color: 'var(--text-muted)' }}>
              {t('duel.roundLabel', { current: idx + 1, total: questions.length })}
            </span>
            <span className="mono" style={{ color: '#34d399' }}>
              {correctCount}/{questions.length}
            </span>
          </div>
          <div style={{ height: 8, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${progressPct}%`, background: 'linear-gradient(90deg, #38bdf8, #34d399)', transition: 'width 0.3s ease' }} />
          </div>
        </div>

        {/* Timer & Combo */}
        <div style={{ textAlign: 'center', minWidth: 84 }}>
          <div className="mono" style={{ fontSize: '0.98rem', fontWeight: 800, color: timerColor, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Timer size={16} /> {Math.ceil(timeLeft)}
            {t('common.secUnit')}
          </div>
          {streak >= 2 && (
            <div className="mono animate-pop" style={{ fontSize: '0.76rem', color: '#fbbf24', marginTop: 2 }}>
              <Flame size={12} style={{ display: 'inline' }} /> x{streak}
            </div>
          )}
        </div>

        {/* Score */}
        <div style={{ textAlign: 'right', position: 'relative' }}>
          {scorePopup && (
            <div
              key={scorePopup.id}
              className="mono animate-float-score"
              style={{
                position: 'absolute',
                top: -20,
                right: 0,
                fontSize: '0.88rem',
                fontWeight: 900,
                color: '#34d399',
                pointerEvents: 'none',
              }}
            >
              {scorePopup.text}
            </div>
          )}
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 2 }}>{t('duel.scoreLabel')}</div>
          <div className="mono" style={{ fontSize: '1.05rem', fontWeight: 800, color: '#38bdf8', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Trophy size={15} /> {score} ⚡
          </div>
        </div>
      </div>

      {/* Timer Bar */}
      <div style={{ height: 5, borderRadius: 99, background: 'rgba(255,255,255,0.08)', marginBottom: 14, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: timerColor, transition: 'width 0.1s linear' }} />
      </div>

      {/* Helper Controls Bar (desktop only above card; mobile lives in bottom thumb zone) */}
      <div className="desktop-only" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <button
          className="btn-ghost"
          onClick={handleUse5050}
          disabled={isPaused || selected !== null || charges5050 <= 0 || hiddenOptions.length > 0}
          style={{ padding: '7px 13px', fontSize: '0.84rem' }}
        >
          <Scissors size={14} color="#38bdf8" /> {t('duel.skill5050')} <span className="mono">({charges5050})</span>
        </button>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn-ghost"
            onClick={handleSpeakPrompt}
            disabled={isPaused}
            style={{ padding: '7px 13px', fontSize: '0.84rem' }}
          >
            <Volume2 size={14} /> {t('duel.listenContext')}
          </button>
          {selected === null && (
            <button
              className="btn-ghost"
              onClick={() => setIsPaused((p) => !p)}
              title={isPaused ? t('common.resume') : t('common.pause')}
              aria-label={isPaused ? t('common.resume') : t('common.pause')}
              style={{ padding: '7px 11px', fontSize: '0.84rem' }}
            >
              {isPaused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          )}
        </div>
      </div>

      {isPaused ? (
        <div
          className="glass-panel animate-pop"
          style={{
            padding: '44px 24px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{t('common.pausedTitle')}</div>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', maxWidth: 360 }}>
            {t('common.pausedHint')}
          </div>
          <button className="btn-primary" onClick={() => setIsPaused(false)}>
            <Play size={17} /> {t('common.resume')}
          </button>
        </div>
      ) : (
        <>
          {/* Sentence Card */}
          <div
            className={`glass-panel ${selected !== null && selected !== current.answer ? 'animate-shake' : ''}`}
            style={{ padding: '26px 24px', marginBottom: 14, textAlign: 'center' }}
          >
            {feedbackBanner && (
              <div
                className="mono animate-pop"
                style={{
                  fontSize: '0.86rem',
                  fontWeight: 800,
                  marginBottom: 10,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  color: feedbackBanner.type === 'wrong' ? '#fb7185' : feedbackBanner.type === 'combo' ? '#fbbf24' : '#34d399',
                }}
              >
                {feedbackBanner.type === 'wrong' ? <XCircle size={15} /> : <CheckCircle2 size={15} />}
                {feedbackBanner.text}
              </div>
            )}

            <div style={{ fontSize: '1.34rem', lineHeight: 1.65, fontWeight: 600 }}>
              {current.before}{' '}
              <span
                style={{
                  display: 'inline-block',
                  minWidth: 96,
                  padding: '2px 14px',
                  margin: '0 4px',
                  borderRadius: 10,
                  border: `2px dashed ${selected === null ? '#38bdf8' : selected === current.answer ? '#34d399' : '#fb7185'}`,
                  background:
                    selected === null
                      ? 'rgba(56, 189, 248, 0.12)'
                      : selected === current.answer
                        ? 'rgba(52, 211, 153, 0.2)'
                        : 'rgba(251, 113, 133, 0.2)',
                  color: selected === null ? '#38bdf8' : selected === current.answer ? '#34d399' : '#fb7185',
                  fontWeight: 800,
                }}
              >
                {selected !== null ? current.answer : '______'}
              </span>
              {current.after.startsWith('.') || current.after.startsWith(',') ? current.after : ` ${current.after}`}
            </div>

            {selected !== null && (
              <div
                className="animate-pop"
                style={{
                  marginTop: 12,
                  color: 'var(--text-muted)',
                  fontSize: '0.94rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                }}
              >
                {lang === 'uk' && <span>{current.ua}</span>}
                <button className="btn-ghost" onClick={() => speakGerman(fullSentence)} style={{ padding: '4px 9px' }} aria-label={t('common.speak')}>
                  <Volume2 size={15} />
                </button>
              </div>
            )}
          </div>

          {/* 4 Options */}
          <div className="duel-options-grid" style={{ marginBottom: 14 }}>
            {shuffledOptions.map((opt, i) => {
              const isHidden = hiddenOptions.includes(opt);
              const isChosen = selected === opt;
              const isAnswer = opt === current.answer;
              let borderColor = 'rgba(255,255,255,0.14)';
              let bg = 'rgba(255,255,255,0.06)';

              if (selected !== null) {
                if (isAnswer) {
                  borderColor = '#34d399';
                  bg = 'rgba(52, 211, 153, 0.18)';
                } else if (isChosen) {
                  borderColor = '#fb7185';
                  bg = 'rgba(251, 113, 133, 0.18)';
                }
              }

              return (
                <button
                  key={opt}
                  onClick={() => handleSelect(opt)}
                  disabled={selected !== null || isHidden}
                  style={{
                    padding: '15px 18px',
                    borderRadius: 14,
                    border: `1.5px solid ${borderColor}`,
                    background: bg,
                    color: '#fff',
                    fontSize: '1.04rem',
                    fontWeight: 700,
                    cursor: selected === null && !isHidden ? 'pointer' : 'default',
                    opacity: isHidden ? 0.2 : 1,
                    textDecoration: isHidden ? 'line-through' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    transition: 'opacity 0.2s ease, border-color 0.2s ease, background 0.2s ease',
                  }}
                >
                  <span>{opt}</span>
                  <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {i + 1}
                  </span>
                </button>
              );
            })}
          </div>

          {selected !== null ? (
            <div
              className="glass-panel animate-pop"
              style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.92rem' }}>
                <Sparkles size={18} color={selected === current.answer ? '#34d399' : '#fb7185'} style={{ flexShrink: 0 }} />
                <span>{pick(current, 'explanation')}</span>
              </div>
              <div className="thumb-bar" style={{ justifyContent: 'flex-end' }}>
                <button className="btn-ghost" onClick={() => speakGerman(fullSentence)}>
                  <Volume2 size={16} color="#38bdf8" /> {t('common.speak')}
                </button>
                <button className="btn-primary" onClick={handleNext}>
                  {idx + 1 >= questions.length ? t('duel.finishRound') : t('duel.nextQuestion')} <ArrowRight size={17} />
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="thumb-bar mobile-only" style={{ justifyContent: 'space-between' }}>
                <button
                  className="btn-ghost"
                  onClick={handleUse5050}
                  disabled={isPaused || charges5050 <= 0 || hiddenOptions.length > 0}
                  style={{ fontSize: '0.84rem', flex: 1 }}
                >
                  <Scissors size={15} color="#38bdf8" /> {t('duel.skill5050')} <span className="mono">({charges5050})</span>
                </button>
                <button
                  className="btn-ghost"
                  onClick={handleSpeakPrompt}
                  disabled={isPaused}
                  style={{ fontSize: '0.84rem', flex: 1 }}
                >
                  <Volume2 size={15} /> {t('common.listen')}
                </button>
                <button
                  className="btn-ghost"
                  onClick={() => setIsPaused((p) => !p)}
                  title={isPaused ? t('common.resume') : t('common.pause')}
                  aria-label={isPaused ? t('common.resume') : t('common.pause')}
                >
                  {isPaused ? <Play size={16} /> : <Pause size={16} />}
                </button>
              </div>
              <div className="thumb-bar-hint" style={{ textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {t('duel.keyboardTip')}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
