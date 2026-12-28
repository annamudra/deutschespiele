import { safeGetItem, safeSetItem, safeRemoveItem } from './storage';

const LS_URL_KEY = 'da_supabase_url';
const LS_ANON_KEY = 'da_supabase_anon_key';

let cachedClient = null;
let cachedSignature = '';
let pendingClientPromise = null;

export function getSupabaseConfig() {
  const envUrl = import.meta.env?.VITE_SUPABASE_URL || '';
  const envKey = import.meta.env?.VITE_SUPABASE_ANON_KEY || '';
  const url = (envUrl || safeGetItem(LS_URL_KEY) || '').trim();
  const key = (envKey || safeGetItem(LS_ANON_KEY) || '').trim();
  return { url, key, isFromEnv: Boolean(envUrl && envKey) };
}

export function isSupabaseConfigured() {
  const { url, key } = getSupabaseConfig();
  return Boolean(url && key);
}

/**
 * Перевіряє, чи є локально збережена сесія Supabase (щоб не завантажувати SDK при старті для гостей).
 */
export function hasStoredSupabaseSession() {
  if (typeof window === 'undefined' || !isSupabaseConfigured()) return false;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

export function saveSupabaseConfig(url, key) {
  safeSetItem(LS_URL_KEY, url.trim());
  safeSetItem(LS_ANON_KEY, key.trim());
  cachedClient = null;
  cachedSignature = '';
  pendingClientPromise = null;
}

export function clearSupabaseConfig() {
  safeRemoveItem(LS_URL_KEY);
  safeRemoveItem(LS_ANON_KEY);
  cachedClient = null;
  cachedSignature = '';
  pendingClientPromise = null;
}

/**
 * Ліниво завантажує @supabase/supabase-js та повертає кешований клієнт.
 */
export async function getSupabase() {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) return null;

  const sig = `${url}|${key}`;
  if (cachedClient && cachedSignature === sig) {
    return cachedClient;
  }

  if (!pendingClientPromise || cachedSignature !== sig) {
    cachedSignature = sig;
    pendingClientPromise = import('@supabase/supabase-js')
      .then(({ createClient }) => {
        cachedClient = createClient(url, key);
        return cachedClient;
      })
      .catch((err) => {
        pendingClientPromise = null;
        cachedSignature = '';
        throw err;
      });
  }

  return pendingClientPromise;
}

export async function fetchCloudProgress(userId) {
  const supabase = await getSupabase();
  if (!supabase || !userId) return { data: null, error: null };

  const { data, error } = await supabase
    .from('deutschespiele_progress')
    .select('level, sprachkraft, mistakes, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  return { data, error };
}

export async function upsertCloudProgress(userId, { level, sprachkraft, mistakes, favorites, dictionary }) {
  const supabase = await getSupabase();
  if (!supabase || !userId) return { error: null };

  const payloadSprachkraft = {
    ...sprachkraft,
    ...(Array.isArray(favorites) ? { favorites } : {}),
    ...(Array.isArray(dictionary) ? { dictionary } : {}),
  };

  const { error } = await supabase.from('deutschespiele_progress').upsert(
    {
      user_id: userId,
      level,
      sprachkraft: payloadSprachkraft,
      mistakes,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  return { error };
}
