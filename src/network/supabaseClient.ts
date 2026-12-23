import { createClient, type SupabaseClient } from '@supabase/supabase-js';

declare global {
  interface Window {
    __skillPoolSupabaseClient?: SupabaseClient;
  }
}

let cachedClient: SupabaseClient | null = null;

function readEnvCredentials(): { url: string; anonKey: string } {
  const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
  // Normalize accidental `/rest/v1` suffix so Realtime WebSocket connects to the project root
  const url = rawUrl.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  return { url, anonKey };
}

/**
 * Returns true only when valid (non-placeholder) Supabase credentials are present.
 * Prevents runtime crashes or blank screens when `.env` has not been configured yet.
 */
export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = readEnvCredentials();
  if (!url || !anonKey) return false;
  if (url.includes('your-project-ref') || anonKey.includes('your-supabase-anon-key')) {
    return false;
  }
  return url.startsWith('https://') || url.startsWith('http://');
}

/**
 * Lazily creates and reuses a single global Supabase client across the entire app
 * lifecycle (including HMR reloads), configured with generous Realtime handshake
 * timeouts for cold starts and high-latency mobile/hotspot networks.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (cachedClient) return cachedClient;
  if (typeof window !== 'undefined' && window.__skillPoolSupabaseClient) {
    cachedClient = window.__skillPoolSupabaseClient;
    return cachedClient;
  }

  const { url, anonKey } = readEnvCredentials();
  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    realtime: {
      timeout: 20000,
      params: {
        eventsPerSecond: 30,
      },
    },
  });

  if (typeof window !== 'undefined') {
    window.__skillPoolSupabaseClient = cachedClient;
  }

  return cachedClient;
}
