import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Timer,
  Flame,
  Volume2,
  ArrowRight,
  RotateCcw,
  Sparkles,
  Shield,
  Swords,
  Zap,
  Scissors,
  AlertTriangle,
} from 'lucide-react';
import { CONTEXT_QUESTIONS } from '../../data/gameData';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman } from '../../utils/sound';
import { useLanguage } from '../../i18n/LanguageContext';

const BASE_TIME_LIMIT = 15;
const FAST_TIME_LIMIT = 10;
const BASE_BOSS_DAMAGE = 25;
const HEAVY_BOSS_DAMAGE = 35;

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Determines the boss's special intent for a given round.
 * Every 3rd round alternates between a fast timer and a heavy strike.
 */
function getBossIntent(roundIdx, bossHp) {
  if (roundIdx > 0 && (roundIdx + 1) % 3 === 0) {
    return bossHp <= 50 || (roundIdx + 1) % 6 === 0 ? 'heavy' : 'fast';
  }
  return 'normal';
}

export default function ContextDuel({ level, soundEnabled, onProgress }) {
  const { t, pick } = useLanguage();
  const [questions, setQuestions] = useState([]);
  const [idx, setIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(BASE_TIME_LIMIT);
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [playerHp, setPlayerHp] = useState(100);
  const [bossHp, setBossHp] = useState(100);
  const [battleLog, setBattleLog] = useState('');
  const [finished, setFinished] = useState(false);

  // Tactical skills & round modifiers
  const [charges5050, setCharges5050] = useState(2);
  const [chargesShield, setChargesShield] = useState(1);
  const [chargesPower, setChargesPower] = useState(1);
  const [hiddenOptions, setHiddenOptions] = useState([]);
  const [shieldActive, setShieldActive] = useState(false);
  const [powerActive, setPowerActive] = useState(false);

  // Visual combat feedback & mistake tracking
  const [playerHitAnim, setPlayerHitAnim] = useState(false);
  const [bossHitAnim, setBossHitAnim] = useState(false);
  const [playerPopup, setPlayerPopup] = useState(null);
  const [bossPopup, setBossPopup] = useState(null);
  const [mistakes, setMistakes] = useState([]);

  const startRound = useCallback(
    (customQuestions = null) => {
      const pool = customQuestions || CONTEXT_QUESTIONS[level] || CONTEXT_QUESTIONS.B1;
      setQuestions(shuffle(pool));
      setIdx(0);
      setTimeLeft(BASE_TIME_LIMIT);
      setSelected(null);
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setCorrectCount(0);
      setPlayerHp(100);
      setBossHp(100);
      setBattleLog('');
      setFinished(false);
      setCharges5050(2);
      setChargesShield(1);
      setChargesPower(1);
      setHiddenOptions([]);
      setShieldActive(false);
      setPowerActive(false);
      setPlayerPopup(null);
      setBossPopup(null);
      setMistakes([]);
    },
    [level]
  );

  useEffect(() => {
    startRound();
  }, [startRound]);

  const current = questions[idx];
  const bossIntent = useMemo(() => getBossIntent(idx, bossHp), [idx, bossHp]);
  const roundTimeLimit = bossIntent === 'fast' ? FAST_TIME_LIMIT : BASE_TIME_LIMIT;

  const shuffledOptions = useMemo(() => {
    if (!current) return [];
    return shuffle(current.options);
  }, [current]);

  const triggerBossHitAnim = useCallback((label) => {
    setBossPopup({ id: Date.now(), text: label });
    setBossHitAnim(true);
    setTimeout(() => setBossHitAnim(false), 400);
  }, []);

  const triggerPlayerHitAnim = useCallback((label) => {
    setPlayerPopup({ id: Date.now(), text: label });
    setPlayerHitAnim(true);
    setTimeout(() => setPlayerHitAnim(false), 400);
  }, []);

  const handleUse5050 = useCallback(() => {
    if (selected !== null || charges5050 <= 0 || hiddenOptions.length > 0 || !current) return;
    const wrongOpts = shuffledOptions.filter((o) => o !== current.answer);
    const toHide = shuffle(wrongOpts).slice(0, 2);
    setHiddenOptions(toHide);
    setCharges5050((c) => c - 1);
  }, [selected, charges5050, hiddenOptions.length, current, shuffledOptions]);

  const handleUseShield = useCallback(() => {
    if (selected !== null || chargesShield <= 0 || shieldActive) return;
    setShieldActive(true);
    setChargesShield((c) => c - 1);
  }, [selected, chargesShield, shieldActive]);

  const handleUsePower = useCallback(() => {
    if (selected !== null || chargesPower <= 0 || powerActive) return;
    setPowerActive(true);
    setChargesPower((c) => c - 1);
  }, [selected, chargesPower, powerActive]);

  const handleSpeakPrompt = useCallback(() => {
    if (!current) return;
    const promptSentence = `${current.before} ... ${current.after}`.replace(' .', '.');
    speakGerman(promptSentence);
  }, [current]);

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
        const speedBonus = Math.ceil(timeLeft);
        const critBonus = nextStreak >= 2 ? 8 : 0;
        const powerBonus = powerActive ? 15 : 0;
        const dmg = 18 + Math.min(12, speedBonus) + critBonus + powerBonus;
        const earned = dmg + 10;

        setBossHp((hp) => Math.max(0, hp - dmg));
        if (powerActive) {
          setPlayerHp((hp) => Math.min(100, hp + 10));
          setPlayerPopup({ id: Date.now(), text: '+10 HP', positive: true });
        }
        setScore((s) => s + earned);
        setStreak(nextStreak);
        setMaxStreak((m) => Math.max(m, nextStreak));
        setCorrectCount((c) => c + 1);

        if (powerActive) {
          setBattleLog(t('duel.powerHitLog', { dmg }));
          triggerBossHitAnim(`⚡ -${dmg}`);
        } else if (nextStreak >= 2) {
          setBattleLog(t('duel.critLog', { dmg }));
          triggerBossHitAnim(`🔥 -${dmg}`);
        } else {
          setBattleLog(t('duel.hitLog', { dmg }));
          triggerBossHitAnim(`-${dmg}`);
        }

        onProgress?.({ correct: true, points: earned, combo: nextStreak });
        if (soundEnabled) playSuccessSound(nextStreak);
      } else {
        setStreak(0);
        const incomingDmg = bossIntent === 'heavy' ? HEAVY_BOSS_DAMAGE : BASE_BOSS_DAMAGE;

        if (shieldActive) {
          setBattleLog(t('duel.shieldBlockLog'));
          setPlayerPopup({ id: Date.now(), text: '🛡️ 0', positive: true });
        } else {
          setPlayerHp((hp) => Math.max(0, hp - incomingDmg));
          const prefix = option === '__TIMEOUT__' ? `${t('duel.timeoutLog')} ` : '';
          setBattleLog(`${prefix}${t('duel.bossHitLog', { dmg: incomingDmg })}`);
          triggerPlayerHitAnim(`-${incomingDmg}`);
        }

        setMistakes((prev) => [
          ...prev,
          {
            question: current,
            chosen: option === '__TIMEOUT__' ? '⏱️ —' : option,
          },
        ]);

        onProgress?.({ correct: false });
        if (soundEnabled) playErrorSound();
      }

      setShieldActive(false);
      setPowerActive(false);
    },
    [
      selected,
      current,
      streak,
      timeLeft,
      powerActive,
      shieldActive,
      bossIntent,
      soundEnabled,
      onProgress,
      t,
      triggerBossHitAnim,
      triggerPlayerHitAnim,
    ]
  );

  useEffect(() => {
    if (finished || selected !== null || !current) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 0.1) {
          clearInterval(interval);
          handleSelect('__TIMEOUT__');
          return 0;
        }
        return prev - 0.1;
      });
    }, 100);
    return () => clearInterval(interval);
  }, [finished, selected, current, handleSelect]);

  const handleNext = useCallback(() => {
    if (bossHp <= 0 || playerHp <= 0 || idx + 1 >= questions.length) {
      setFinished(true);
      if (soundEnabled && bossHp <= 0) playVictorySound();
    } else {
      const nextIdx = idx + 1;
      const nextIntent = getBossIntent(nextIdx, bossHp);
      setIdx(nextIdx);
      setTimeLeft(nextIntent === 'fast' ? FAST_TIME_LIMIT : BASE_TIME_LIMIT);
      setSelected(null);
      setBattleLog('');
      setHiddenOptions([]);
      setShieldActive(false);
      setPowerActive(false);
    }
  }, [bossHp, playerHp, idx, questions.length, soundEnabled]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (finished) return;
      const key = e.key.toLowerCase();
      if (selected === null) {
        if (['1', '2', '3', '4'].includes(key)) {
          const opt = shuffledOptions[Number(key) - 1];
          if (opt && !hiddenOptions.includes(opt)) handleSelect(opt);
        } else if (key === 'q') {
          handleUse5050();
        } else if (key === 'w') {
          handleUseShield();
        } else if (key === 'e') {
          handleUsePower();
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    finished,
    selected,
    shuffledOptions,
    hiddenOptions,
    handleSelect,
    handleNext,
    handleUse5050,
    handleUseShield,
    handleUsePower,
  ]);

  if (finished) {
    const wonBattle = bossHp <= 0 || (playerHp > 0 && bossHp <= playerHp);
    const answeredTotal = Math.min(idx + 1, questions.length);
    const accuracy = answeredTotal > 0 ? Math.round((correctCount / answeredTotal) * 100) : 0;

    return (
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <div className="glass-panel animate-pop" style={{ padding: '32px', textAlign: 'center', marginBottom: mistakes.length > 0 ? 16 : 0 }}>
          <div style={{ fontSize: '3rem', marginBottom: 10 }}>{wonBattle ? '👑' : '💀'}</div>
          <h2 style={{ margin: '0 0 8px', fontSize: '1.75rem' }}>
            {bossHp <= 0 ? t('duel.bossDefeated', { level }) : wonBattle ? t('duel.wonPoints') : t('duel.bossWon')}
          </h2>
          <p style={{ color: 'var(--text-muted)', margin: '0 0 20px' }}>
            {t('duel.yourHp')} <strong style={{ color: '#34d399' }}>{playerHp}%</strong> · {t('duel.bossHp')}{' '}
            <strong style={{ color: '#fb7185' }}>{bossHp}%</strong> · <strong style={{ color: '#38bdf8' }}>+{score} SK</strong>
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
                      <button className="btn-ghost" onClick={() => speakGerman(fullSentence)} style={{ padding: '5px 8px', flexShrink: 0 }}>
                        <Volume2 size={15} />
                      </button>
                    </div>
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                      {question.ua}
                    </div>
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

  const pct = Math.max(0, (timeLeft / roundTimeLimit) * 100);
  const timerColor = pct > 50 ? '#38bdf8' : pct > 25 ? '#fbbf24' : '#fb7185';
  const fullSentence = `${current.before} ${current.answer} ${current.after}`.replace(' .', '.');

  return (
    <div style={{ maxWidth: 780, margin: '0 auto' }}>
      {/* Boss vs Player HP Arena */}
      <div
        className="glass-panel"
        style={{
          padding: '16px 20px',
          marginBottom: 12,
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          gap: 16,
          position: 'relative',
        }}
      >
        {/* Player HP */}
        <div className={playerHitAnim ? 'animate-shake' : ''} style={{ position: 'relative' }}>
          {playerPopup && (
            <div
              key={playerPopup.id}
              className="mono animate-float-score"
              style={{
                position: 'absolute',
                top: -22,
                right: 0,
                fontSize: '0.9rem',
                fontWeight: 900,
                color: playerPopup.positive ? '#34d399' : '#fb7185',
                pointerEvents: 'none',
              }}
            >
              {playerPopup.text}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', fontWeight: 700, marginBottom: 6 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#34d399' }}>
              <Shield size={15} /> {t('duel.you')}
              {shieldActive && <span style={{ fontSize: '0.72rem', color: '#38bdf8' }}>🛡️</span>}
            </span>
            <span className="mono">{playerHp} HP</span>
          </div>
          <div style={{ height: 10, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${playerHp}%`, background: '#34d399', transition: 'width 0.3s ease' }} />
          </div>
        </div>

        {/* Center Round & Timer */}
        <div style={{ textAlign: 'center', minWidth: 96 }}>
          <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: 2 }}>
            {t('duel.roundLabel', { current: idx + 1, total: questions.length })}
          </div>
          <div className="mono" style={{ fontSize: '0.95rem', fontWeight: 800, color: timerColor, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Timer size={15} /> {Math.ceil(timeLeft)}
            {t('common.secUnit')}
          </div>
          {streak >= 2 && (
            <div className="mono" style={{ fontSize: '0.75rem', color: '#fbbf24', marginTop: 2 }}>
              <Flame size={12} style={{ display: 'inline' }} /> x{streak}
            </div>
          )}
        </div>

        {/* Boss HP */}
        <div className={bossHitAnim ? 'animate-shake' : ''} style={{ position: 'relative' }}>
          {bossPopup && (
            <div
              key={bossPopup.id}
              className="mono animate-float-score"
              style={{
                position: 'absolute',
                top: -22,
                left: 0,
                fontSize: '0.9rem',
                fontWeight: 900,
                color: '#fbbf24',
                pointerEvents: 'none',
              }}
            >
              {bossPopup.text}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', fontWeight: 700, marginBottom: 6 }}>
            <span className="mono">{bossHp} HP</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#fb7185' }}>
              {t('duel.bossLabel', { level })} <Swords size={15} />
            </span>
          </div>
          <div style={{ height: 10, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${bossHp}%`, background: '#fb7185', transition: 'width 0.3s ease', marginLeft: 'auto' }} />
          </div>
        </div>
      </div>

      {/* Boss Intent Banner */}
      {bossIntent !== 'normal' && selected === null && (
        <div
          className="animate-pop"
          style={{
            marginBottom: 10,
            padding: '7px 14px',
            borderRadius: 10,
            background: bossIntent === 'heavy' ? 'rgba(251, 113, 133, 0.14)' : 'rgba(251, 191, 36, 0.14)',
            border: `1px solid ${bossIntent === 'heavy' ? 'rgba(251, 113, 133, 0.38)' : 'rgba(251, 191, 36, 0.38)'}`,
            color: bossIntent === 'heavy' ? '#fda4af' : '#fde68a',
            fontSize: '0.84rem',
            fontWeight: 700,
            textAlign: 'center',
          }}
        >
          {bossIntent === 'heavy' ? t('duel.bossIntentHeavy') : t('duel.bossIntentFast')}
        </div>
      )}

      {/* Timer Bar */}
      <div style={{ height: 5, borderRadius: 99, background: 'rgba(255,255,255,0.08)', marginBottom: 14, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: timerColor, transition: 'width 0.1s linear' }} />
      </div>

      {/* Tactical Skills Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            className="btn-ghost"
            onClick={handleUse5050}
            disabled={selected !== null || charges5050 <= 0 || hiddenOptions.length > 0}
            style={{
              padding: '7px 12px',
              fontSize: '0.82rem',
              opacity: selected !== null || charges5050 <= 0 || hiddenOptions.length > 0 ? 0.45 : 1,
            }}
          >
            <Scissors size={14} color="#38bdf8" /> {t('duel.skill5050')} <span className="mono">({charges5050})</span>
          </button>

          <button
            className="btn-ghost"
            onClick={handleUseShield}
            disabled={selected !== null || chargesShield <= 0 || shieldActive}
            style={{
              padding: '7px 12px',
              fontSize: '0.82rem',
              borderColor: shieldActive ? '#34d399' : undefined,
              background: shieldActive ? 'rgba(52, 211, 153, 0.16)' : undefined,
              opacity: selected !== null || (chargesShield <= 0 && !shieldActive) ? 0.45 : 1,
            }}
          >
            <Shield size={14} color="#34d399" />{' '}
            {shieldActive ? t('duel.skillShieldActive') : t('duel.skillShield')}
            {!shieldActive && <span className="mono">({chargesShield})</span>}
          </button>

          <button
            className="btn-ghost"
            onClick={handleUsePower}
            disabled={selected !== null || chargesPower <= 0 || powerActive}
            style={{
              padding: '7px 12px',
              fontSize: '0.82rem',
              borderColor: powerActive ? '#fbbf24' : undefined,
              background: powerActive ? 'rgba(251, 191, 36, 0.16)' : undefined,
              opacity: selected !== null || (chargesPower <= 0 && !powerActive) ? 0.45 : 1,
            }}
          >
            <Zap size={14} color="#fbbf24" />{' '}
            {powerActive ? t('duel.skillPowerActive') : t('duel.skillPower')}
            {!powerActive && <span className="mono">({chargesPower})</span>}
          </button>
        </div>

        <button className="btn-ghost" onClick={handleSpeakPrompt} style={{ padding: '7px 12px', fontSize: '0.82rem' }}>
          <Volume2 size={14} /> {t('duel.listenContext')}
        </button>
      </div>

      {/* Sentence Card */}
      <div
        className={`glass-panel ${selected !== null && selected !== current.answer ? 'animate-shake' : ''}`}
        style={{ padding: '26px 24px', marginBottom: 14, textAlign: 'center' }}
      >
        {battleLog && (
          <div
            className="mono animate-pop"
            style={{
              fontSize: '0.86rem',
              fontWeight: 800,
              marginBottom: 10,
              color: selected === current.answer ? '#34d399' : shieldActive ? '#38bdf8' : '#fb7185',
            }}
          >
            {battleLog}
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
            <span>{current.ua}</span>
            <button className="btn-ghost" onClick={() => speakGerman(fullSentence)} style={{ padding: '4px 9px' }}>
              <Volume2 size={15} />
            </button>
          </div>
        )}
      </div>

      {/* 4 Options */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, marginBottom: 14 }}>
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
          style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 220, fontSize: '0.92rem' }}>
            <Sparkles size={18} color={selected === current.answer ? '#34d399' : '#fb7185'} style={{ flexShrink: 0 }} />
            <span>{pick(current, 'explanation')}</span>
          </div>
          <button className="btn-primary" onClick={handleNext}>
            {bossHp <= 0 || playerHp <= 0 || idx + 1 >= questions.length ? t('duel.battleEnd') : t('duel.attackNext')}{' '}
            <ArrowRight size={17} />
          </button>
        </div>
      ) : (
        <div style={{ textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>{t('duel.keyboardTip')}</div>
      )}
    </div>
  );
}
