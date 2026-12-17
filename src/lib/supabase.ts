// Supabase client and the cloud backend. The server enforces every vault
// rule (see supabase/migrations); this file only calls its functions.
import 'expo-sqlite/localStorage/install';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import type { Backend, Call, Plan, Profile } from './types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Null until the Supabase project's address and key are added to .env. */
export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: {
          storage: globalThis.localStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

type CallRow = {
  id: string; owner_id: string; body: string; sealed_at: string; opens_at: string; fingerprint: string;
  notify_friends: boolean; opened_early: 'visible' | 'secret' | null; mark: 'called' | 'missed' | null;
  marked_at: string | null; shared_at: string | null;
};
const ms = (t: string | null) => (t == null ? null : Date.parse(t));
export const fromRow = (r: CallRow): Call => ({
  id: r.id, ownerId: r.owner_id, body: r.body, sealedAt: Date.parse(r.sealed_at), opensAt: Date.parse(r.opens_at),
  fingerprint: r.fingerprint, notifyFriends: r.notify_friends, openedEarly: r.opened_early, mark: r.mark,
  markedAt: ms(r.marked_at), sharedAt: ms(r.shared_at),
});

function need(): SupabaseClient {
  if (!supabase) throw new Error('not_configured: Supabase is not set up');
  return supabase;
}
async function rpc(name: string, args: Record<string, unknown>): Promise<Call> {
  const { data, error } = await need().rpc(name, args);
  if (error) throw new Error(error.message);
  return fromRow(data as CallRow);
}

export const cloudBackend: Backend = {
  kind: 'cloud',
  async listCalls() {
    const { data, error } = await need().from('calls').select('*').order('opens_at');
    if (error) throw new Error(error.message);
    return (data as CallRow[]).map(fromRow);
  },
  vault: (body, opensAt, notifyFriends) =>
    rpc('vault_call', { p_body: body, p_opens_at: new Date(opensAt).toISOString(), p_notify_friends: notifyFriends }),
  mark: (id, mark) => rpc('mark_call', { p_call: id, p_mark: mark }),
  markShared: (id) => rpc('mark_shared', { p_call: id }),
  async plan(): Promise<Plan> {
    const { data } = await need().from('entitlements').select('plan, active_until').maybeSingle();
    if (!data) return 'free';
    if (data.plan === 'monthly' && !(data.active_until && Date.parse(data.active_until) > Date.now())) return 'free';
    return data.plan as Plan;
  },
  async clockOffset() {
    const sent = Date.now();
    const { data, error } = await need().rpc('server_time');
    if (error || !data) return 0;
    const received = Date.now();
    return Date.parse(data as string) - (sent + received) / 2;
  },
};

// ------------------------------------------------------------- accounts

export async function sendCode(email: string) {
  const { error } = await need().auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw error;
}

export async function verifyCode(email: string, token: string) {
  const { error } = await need().auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
}

export async function loadProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await need().from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data ? { id: data.id, handle: data.handle, displayName: data.display_name, isPublic: data.is_public } : null;
}

export async function saveProfile(p: Profile) {
  const { error } = await need()
    .from('profiles')
    .upsert({ id: p.id, handle: p.handle, display_name: p.displayName, is_public: p.isPublic });
  if (error) {
    if (error.code === '23505') throw new Error('That handle is taken. Try another.');
    throw error;
  }
}
