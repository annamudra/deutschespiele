import { useEffect, useState, useRef, useCallback } from 'react';
import {
  getSupabase,
  hasStoredSupabaseSession,
  fetchCloudProgress,
  upsertCloudProgress,
} from '../utils/supabaseClient';
import { mergeSprachkraft, mergeMistakes, mergeFavorites, mergeDictionary } from '../utils/cloudSync';
import { VALID_LEVELS } from '../data/gamesCatalog';

export function useCloudSync({
  level,
  setLevel,
  sprachkraft,
  setSprachkraft,
  mistakes,
  setMistakes,
  favorites,
  setFavorites,
  dictionary,
  setDictionary,
}) {
  const [user, setUser] = useState(null);
  const [syncStatus, setSyncStatus] = useState('idle'); // idle | syncing | synced | error
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const skipNextSyncRef = useRef(false);

  const latestRef = useRef({ level, sprachkraft, mistakes, favorites, dictionary });
  useEffect(() => {
    latestRef.current = { level, sprachkraft, mistakes, favorites, dictionary };
  }, [level, sprachkraft, mistakes, favorites, dictionary]);

  const formatTime = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const syncFromCloud = useCallback(
    async (u) => {
      if (!u) return;
      setSyncStatus('syncing');
      const { data, error } = await fetchCloudProgress(u.id);
      if (error) {
        setSyncStatus('error');
        return;
      }

      const cur = latestRef.current;
      if (data && data.sprachkraft) {
        const remoteFavorites = Array.isArray(data.sprachkraft.favorites)
          ? data.sprachkraft.favorites
          : [];
        const remoteDictionary = Array.isArray(data.sprachkraft.dictionary)
          ? data.sprachkraft.dictionary
          : [];
        const mergedSk = mergeSprachkraft(cur.sprachkraft, data.sprachkraft);
        const mergedMistakes = mergeMistakes(cur.mistakes, data.mistakes);
        const mergedFavorites = mergeFavorites(cur.favorites, remoteFavorites);
        const mergedDictionary = mergeDictionary(cur.dictionary, remoteDictionary);
        const nextLevel =
          cur.level || (data.level && VALID_LEVELS.has(data.level) ? data.level : 'B1');

        skipNextSyncRef.current = true;
        setSprachkraft(mergedSk);
        setMistakes(mergedMistakes);
        setFavorites(mergedFavorites);
        setDictionary(mergedDictionary);
        if (data.level && VALID_LEVELS.has(data.level) && (cur.sprachkraft?.attempts || 0) === 0) {
          setLevel(data.level);
        }

        const { error: upsertErr } = await upsertCloudProgress(u.id, {
          level: nextLevel,
          sprachkraft: mergedSk,
          mistakes: mergedMistakes,
          favorites: mergedFavorites,
          dictionary: mergedDictionary,
        });
        if (upsertErr) {
          setSyncStatus('error');
          return;
        }
      } else {
        const { error: upsertErr } = await upsertCloudProgress(u.id, {
          level: cur.level,
          sprachkraft: cur.sprachkraft,
          mistakes: cur.mistakes,
          favorites: cur.favorites,
          dictionary: cur.dictionary,
        });
        if (upsertErr) {
          setSyncStatus('error');
          return;
        }
      }

      setSyncStatus('synced');
      setLastSyncedAt(formatTime());
    },
    [setLevel, setSprachkraft, setMistakes, setFavorites, setDictionary]
  );

  const handleSyncNow = useCallback(async () => {
    if (!user) return;
    setSyncStatus('syncing');
    const cur = latestRef.current;
    const { error } = await upsertCloudProgress(user.id, {
      level: cur.level,
      sprachkraft: cur.sprachkraft,
      mistakes: cur.mistakes,
      favorites: cur.favorites,
      dictionary: cur.dictionary,
    });
    if (error) {
      setSyncStatus('error');
    } else {
      setSyncStatus('synced');
      setLastSyncedAt(formatTime());
    }
  }, [user]);

  // Завантажуємо Supabase SDK при старті лише якщо вже є збережена сесія
  useEffect(() => {
    if (!hasStoredSupabaseSession()) return;
    let active = true;
    let unsubscribe = null;

    getSupabase()
      .then((supabase) => {
        if (!active || !supabase) return;
        supabase.auth.getSession().then(({ data }) => {
          if (!active) return;
          const sessionUser = data?.session?.user ?? null;
          setUser(sessionUser);
          if (sessionUser) syncFromCloud(sessionUser);
        });

        const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
          if (!active) return;
          setUser(session?.user ?? null);
        });
        unsubscribe = () => listener?.subscription?.unsubscribe();
      })
      .catch(() => {
        // Ігноруємо помилку ініціалізації клієнта в офлайні
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [syncFromCloud]);

  useEffect(() => {
    if (!user) return;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }
    const timer = setTimeout(async () => {
      setSyncStatus('syncing');
      const { error } = await upsertCloudProgress(user.id, {
        level,
        sprachkraft,
        mistakes,
        favorites,
        dictionary,
      });
      if (error) {
        setSyncStatus('error');
      } else {
        setSyncStatus('synced');
        setLastSyncedAt(formatTime());
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [user, level, sprachkraft, mistakes, favorites, dictionary]);

  const handleAuthChange = useCallback(
    (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        syncFromCloud(nextUser);
      } else {
        setSyncStatus('idle');
        setLastSyncedAt('');
      }
    },
    [syncFromCloud]
  );

  return {
    user,
    syncStatus,
    lastSyncedAt,
    handleSyncNow,
    handleAuthChange,
  };
}
