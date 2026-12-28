import { useEffect, useState, useMemo, useCallback } from 'react';
import {
  BookOpenCheck,
  Volume2,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Eye,
  Trash2,
  ArrowLeft,
  Clock,
} from 'lucide-react';
import {
  MASTERY_STREAK,
  getMistakesForScope,
  getDueMistakesForScope,
  getNextReviewTime,
  getSrsIntervalKey,
} from '../utils/mistakeBank';
import { playSuccessSound, playErrorSound, playVictorySound, speakGerman, stopSpeech } from '../utils/sound';
import { useLanguage } from '../i18n/useLanguage';

function formatRelativeTime(targetTs, now, t) {
  if (!targetTs) return t('mistakes.nextSoon');
  const diffMs = Math.max(0, targetTs - now);
  const mins = Math.ceil(diffMs / 60000);
  if (mins <= 1) return t('mistakes.nextSoon');
  if (mins < 60) return t('mistakes.nextInMinutes', { count: mins });
  const hours = Math.ceil(mins / 60);
  if (hours < 24) return t('mistakes.nextInHours', { count: hours });
  const days = Math.ceil(hours / 24);
  return t('mistakes.nextInDays', { count: days });
}

export default function MistakeTrainer({
  level,
  mistakes,
  soundEnabled,
  onReview,
  onRemove,
  onClearScope,
  onProgress,
  onBack,
}) {
  const { t, pick } = useLanguage();
  const [scope, setScope] = useState(level); // level | 'ALL'
  const [queueMode, setQueueMode] = useState('due'); // 'due' | 'all'
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [revealed, setRevealed] = useState(false);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const [sessionMastered, setSessionMastered] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [lastBanner, setLastBanner] = useState(null);

  useEffect(() => {
    return () => stopSpeech();
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const allQueue = useMemo(() => getMistakesForScope(mistakes, scope, nowTick), [mistakes, scope, nowTick]);
  const dueQueue = useMemo(() => getDueMistakesForScope(mistakes, scope, nowTick), [mistakes, scope, nowTick]);
  const queue = queueMode === 'due' ? dueQueue : allQueue;
  const current = queue[0] || null;

  const nextReviewTs = useMemo(() => getNextReviewTime(mistakes, scope, nowTick), [mistakes, scope, nowTick]);

  const handleReveal = useCallback(() => {
    if (!current || revealed) return;
    setRevealed(true);
    if (soundEnabled && current.speakText) {
      speakGerman(current.speakText);
    }
  }, [current, revealed, soundEnabled]);

  const handleGrade = useCallback(
    (remembered) => {
      if (!current || !revealed) return;
      stopSpeech();
      const nextStreak = remembered ? current.streak + 1 : 0;
      const willMaster = remembered && nextStreak >= MASTERY_STREAK;
      onReview(current.id, remembered);
      setNowTick(Date.now());
      setSessionReviewed((c) => c + 1);
      if (willMaster) {
        setSessionMastered((c) => c + 1);
        setLastBanner({ type: 'mastered', text: t('mistakes.masteredToast', { answer: current.answer }) });
      } else if (remembered) {
        const intervalKey = getSrsIntervalKey(nextStreak);
        setLastBanner({
          type: 'progress',
          text: t('mistakes.stepToast', { interval: t(`mistakes.${intervalKey}`) }),
        });
      } else {
        setLastBanner({ type: 'again', text: t('mistakes.againToast') });
      }

      onProgress?.({
        correct: remembered,
        points: remembered ? (willMaster ? 20 : 12) : 0,
        level: current.level,
        gameId: current.gameId,
      });

      if (soundEnabled) {
        if (willMaster && queue.length === 1) {
          playVictorySound();
        } else if (remembered) {
          playSuccessSound(willMaster ? 3 : 1);
        } else {
          playErrorSound();
        }
      }

      setRevealed(false);
    },
    [current, revealed, onReview, onProgress, soundEnabled, queue.length, t]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (!current) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        handleReveal();
      } else if (revealed) {
        if (e.key === 'ArrowLeft' || e.key === '1') {
          e.preventDefault();
          handleGrade(false);
        } else if (e.key === 'ArrowRight' || e.key === '2' || e.key === 'Enter') {
          e.preventDefault();
          handleGrade(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, revealed, handleReveal, handleGrade]);

  const levelCount = useMemo(
    () => mistakes.filter((m) => m.level === level).length,
    [mistakes, level]
  );

  return (
    <div style={{ maxWidth: 700, margin: '0 auto' }}>
      {/* Scope & SRS Queue Bar */}
      <div
        className="glass-panel"
        style={{
          padding: '14px 18px',
          marginBottom: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'inline-flex', gap: 6, background: 'rgba(10, 15, 30, 0.65)', padding: 4, borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => {
                setScope(level);
                setRevealed(false);
                setConfirmClear(false);
              }}
              style={{
                padding: '6px 12px',
                borderRadius: 9,
                border: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.82rem',
                background: scope === level ? '#fb7185' : 'transparent',
                color: scope === level ? '#08101e' : 'var(--text-muted)',
              }}
            >
              {level} ({levelCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('ALL');
                setRevealed(false);
                setConfirmClear(false);
              }}
              style={{
                padding: '6px 12px',
                borderRadius: 9,
                border: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.82rem',
                background: scope === 'ALL' ? '#38bdf8' : 'transparent',
                color: scope === 'ALL' ? '#08101e' : 'var(--text-muted)',
              }}
            >
              {t('mistakes.allLevels')} ({mistakes.length})
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            <span>
              {t('mistakes.reviewed')}: <strong className="mono" style={{ color: '#f8fafc' }}>{sessionReviewed}</strong>
            </span>
            <span>·</span>
            <span>
              {t('mistakes.mastered')}: <strong className="mono" style={{ color: '#34d399' }}>{sessionMastered}</strong>
            </span>
            {allQueue.length > 0 && !confirmClear && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setConfirmClear(true)}
                style={{ padding: '5px 9px', fontSize: '0.76rem' }}
                title={t('mistakes.clearBtn')}
              >
                <Trash2 size={13} />
              </button>
            )}
            {confirmClear && (
              <div style={{ display: 'inline-flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    onClearScope(scope === 'ALL' ? null : level);
                    setConfirmClear(false);
                    setRevealed(false);
                  }}
                  style={{ padding: '4px 9px', fontSize: '0.75rem', borderColor: '#fb7185', color: '#fb7185' }}
                >
                  {t('nav.confirmResetYes')}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setConfirmClear(false)}
                  style={{ padding: '4px 9px', fontSize: '0.75rem' }}
                >
                  {t('nav.confirmResetNo')}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* SRS Filter: Due vs All */}
        {allQueue.length > 0 && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setQueueMode('due');
                setRevealed(false);
              }}
              style={{
                padding: '5px 11px',
                borderRadius: 10,
                border: `1px solid ${queueMode === 'due' ? 'rgba(52, 211, 153, 0.5)' : 'var(--border-subtle)'}`,
                background: queueMode === 'due' ? 'rgba(52, 211, 153, 0.14)' : 'transparent',
                color: queueMode === 'due' ? '#6ee7b7' : 'var(--text-muted)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {t('mistakes.dueTab', { count: dueQueue.length })}
            </button>
            <button
              type="button"
              onClick={() => {
                setQueueMode('all');
                setRevealed(false);
              }}
              style={{
                padding: '5px 11px',
                borderRadius: 10,
                border: `1px solid ${queueMode === 'all' ? 'rgba(56, 189, 248, 0.5)' : 'var(--border-subtle)'}`,
                background: queueMode === 'all' ? 'rgba(56, 189, 248, 0.14)' : 'transparent',
                color: queueMode === 'all' ? '#7dd3fc' : 'var(--text-muted)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {t('mistakes.allQueueTab', { count: allQueue.length })}
            </button>
          </div>
        )}
      </div>

      {lastBanner && (
        <div
          className="animate-pop"
          style={{
            marginBottom: 14,
            padding: '9px 14px',
            borderRadius: 12,
            fontSize: '0.85rem',
            fontWeight: 600,
            textAlign: 'center',
            background:
              lastBanner.type === 'mastered'
                ? 'rgba(52, 211, 153, 0.14)'
                : lastBanner.type === 'progress'
                  ? 'rgba(56, 189, 248, 0.14)'
                  : 'rgba(251, 113, 133, 0.14)',
            border: `1px solid ${
              lastBanner.type === 'mastered'
                ? 'rgba(52, 211, 153, 0.35)'
                : lastBanner.type === 'progress'
                  ? 'rgba(56, 189, 248, 0.35)'
                  : 'rgba(251, 113, 133, 0.35)'
            }`,
            color:
              lastBanner.type === 'mastered'
                ? '#6ee7b7'
                : lastBanner.type === 'progress'
                  ? '#7dd3fc'
                  : '#fda4af',
          }}
        >
          {lastBanner.text}
        </div>
      )}

      {/* Empty States: All empty vs All due finished */}
      {!current ? (
        allQueue.length > 0 && queueMode === 'due' ? (
          <div className="glass-panel animate-pop" style={{ padding: '40px 26px', textAlign: 'center' }}>
            <div
              style={{
                width: 58,
                height: 58,
                borderRadius: 18,
                margin: '0 auto 14px',
                background: 'rgba(56, 189, 248, 0.16)',
                border: '1px solid rgba(56, 189, 248, 0.4)',
                color: '#38bdf8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Clock size={28} />
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: '1.32rem' }}>{t('mistakes.noDueTitle')}</h3>
            <p style={{ margin: '0 auto 22px', maxWidth: 480, color: 'var(--text-muted)', lineHeight: 1.55 }}>
              {t('mistakes.noDueDesc', { next: formatRelativeTime(nextReviewTs, nowTick, t) })}
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setQueueMode('all')}
              >
                <Sparkles size={16} /> {t('mistakes.practiceAheadBtn', { count: allQueue.length })}
              </button>
              <button type="button" className="btn-ghost" onClick={onBack}>
                <ArrowLeft size={16} /> {t('nav.allGames')}
              </button>
            </div>
          </div>
        ) : (
          <div className="glass-panel animate-pop" style={{ padding: '42px 26px', textAlign: 'center' }}>
            <div
              style={{
                width: 58,
                height: 58,
                borderRadius: 18,
                margin: '0 auto 14px',
                background: 'rgba(52, 211, 153, 0.16)',
                border: '1px solid rgba(52, 211, 153, 0.4)',
                color: '#34d399',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <BookOpenCheck size={28} />
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: '1.35rem' }}>{t('mistakes.emptyTitle')}</h3>
            <p style={{ margin: '0 auto 22px', maxWidth: 460, color: 'var(--text-muted)', lineHeight: 1.55 }}>
              {t('mistakes.emptyDesc')}
            </p>
            <button type="button" className="btn-primary" onClick={onBack}>
              <ArrowLeft size={16} /> {t('nav.allGames')}
            </button>
          </div>
        )
      ) : (
        /* Active Review Card */
        <div
          key={current.id}
          className="glass-panel animate-pop"
          style={{
            padding: '28px 24px',
            borderColor: revealed ? 'rgba(56, 189, 248, 0.42)' : 'var(--border-subtle)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 18,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: 99,
                  background: 'rgba(251, 113, 133, 0.15)',
                  border: '1px solid rgba(251, 113, 133, 0.35)',
                  color: '#fda4af',
                }}
              >
                {t(`games.${current.gameId}.title`) !== `games.${current.gameId}.title`
                  ? t(`games.${current.gameId}.title`)
                  : current.gameId}
              </span>
              <span
                className="mono"
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  padding: '4px 8px',
                  borderRadius: 8,
                  background: 'rgba(255,255,255,0.06)',
                  color: 'var(--text-muted)',
                }}
              >
                {current.level}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {t('mistakes.progressLabel', { done: current.streak, total: MASTERY_STREAK })}
              </span>
              <div style={{ display: 'inline-flex', gap: 4 }}>
                {Array.from({ length: MASTERY_STREAK }).map((_, i) => (
                  <span
                    key={i}
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 99,
                      background: i < current.streak ? '#34d399' : 'rgba(148, 163, 184, 0.25)',
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  onRemove(current.id);
                  setRevealed(false);
                }}
                title={t('mistakes.removeItem')}
                style={{ padding: '4px 7px' }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>

          <div style={{ textAlign: 'center', padding: '12px 6px 20px' }}>
            <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 10 }}>
              {t('mistakes.recallPrompt')}
            </div>
            <div style={{ fontSize: '1.3rem', fontWeight: 700, lineHeight: 1.45, color: '#f8fafc' }}>
              {pick(current, 'prompt') || current.prompt}
            </div>
          </div>

          {!revealed ? (
            <div className="thumb-bar" style={{ justifyContent: 'center', marginTop: 10, flexDirection: 'column', alignItems: 'stretch' }}>
              <button type="button" className="btn-primary" onClick={handleReveal}>
                <Eye size={17} /> {t('mistakes.showAnswer')}
              </button>
              <div className="thumb-bar-hint" style={{ marginTop: 4, fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                {t('mistakes.shortcutReveal')}
              </div>
            </div>
          ) : (
            <div className="animate-pop">
              <div
                style={{
                  padding: '16px 18px',
                  borderRadius: 14,
                  background: 'rgba(52, 211, 153, 0.1)',
                  border: '1px solid rgba(52, 211, 153, 0.35)',
                  marginBottom: 18,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Sparkles size={16} color="#34d399" />
                    <strong style={{ fontSize: '1.15rem', color: '#6ee7b7' }}>{current.answer}</strong>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => speakGerman(current.speakText || current.answer)}
                    style={{ padding: '6px 10px' }}
                    aria-label={t('common.speak')}
                  >
                    <Volume2 size={16} color="#38bdf8" />
                  </button>
                </div>
                {(pick(current, 'rule') || current.rule) && (
                  <div style={{ fontSize: '0.88rem', color: '#cbd5e1', lineHeight: 1.5 }}>
                    {pick(current, 'rule') || current.rule}
                  </div>
                )}
              </div>

              <div className="thumb-bar" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => handleGrade(false)}
                  style={{
                    padding: '13px 16px',
                    borderColor: 'rgba(251, 113, 133, 0.45)',
                    color: '#fda4af',
                  }}
                >
                  <RotateCcw size={16} /> {t('mistakes.btnHard')}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => handleGrade(true)}
                  style={{
                    padding: '13px 16px',
                    background: 'linear-gradient(135deg, #34d399 0%, #38bdf8 100%)',
                  }}
                >
                  <CheckCircle2 size={16} /> {t('mistakes.btnKnown')}
                </button>
              </div>
              <div className="thumb-bar-hint" style={{ marginTop: 12, textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {t('mistakes.shortcutGrade')}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
