import { createClient } from '@supabase/supabase-js';
import { safeGetItem, safeSetItem, safeRemoveItem } from './storage';

const LS_URL_KEY = 'da_supabase_url';
const LS_ANON_KEY = 'da_supabase_anon_key';

let cachedClient = null;
let cachedSignature = '';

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

export function saveSupabaseConfig(url, key) {
  safeSetItem(LS_URL_KEY, url.trim());
  safeSetItem(LS_ANON_KEY, key.trim());
  cachedClient = null;
  cachedSignature = '';
}

export function clearSupabaseConfig() {
  safeRemoveItem(LS_URL_KEY);
  safeRemoveItem(LS_ANON_KEY);
  cachedClient = null;
  cachedSignature = '';
}

export function getSupabase() {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) return null;

  const sig = `${url}|${key}`;
  if (!cachedClient || cachedSignature !== sig) {
    cachedClient = createClient(url, key);
    cachedSignature = sig;
  }
  return cachedClient;
}

export async function fetchCloudProgress(userId) {
  const supabase = getSupabase();
  if (!supabase || !userId) return { data: null, error: null };

  const { data, error } = await supabase
    .from('deutschespiele_progress')
    .select('level, sprachkraft, mistakes, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  return { data, error };
}

export async function upsertCloudProgress(userId, { level, sprachkraft, mistakes }) {
  const supabase = getSupabase();
  if (!supabase || !userId) return { error: null };

  const { error } = await supabase.from('deutschespiele_progress').upsert(
    {
      user_id: userId,
      level,
      sprachkraft,
      mistakes,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  return { error };
}
