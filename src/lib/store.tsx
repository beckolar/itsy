// App-wide state: who is signed in, their calls, and a ticking clock.
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { deviceBackend } from './deviceBackend';
import { scheduleOpenReminders } from './notify';
import { cloudBackend, loadProfile, supabase } from './supabase';
import type { Backend, Call, Mark, Plan, Profile } from './types';

type Store = {
  backend: Backend;
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  setProfile: (p: Profile | null) => void;
  calls: Call[];
  plan: Plan;
  /** Server-corrected "now" in ms, updated every second. */
  now: number;
  refresh: () => Promise<void>;
  vault: (body: string, opensAt: number, notifyFriends: boolean) => Promise<Call>;
  mark: (id: string, mark: Mark) => Promise<Call>;
  markShared: (id: string) => Promise<Call>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const backend = supabase ? cloudBackend : deviceBackend;
  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(!supabase);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [calls, setCalls] = useState<Call[]>([]);
  const [plan, setPlan] = useState<Plan>('free');
  const offset = useRef(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset.current), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthChecked(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const signedIn = backend.kind === 'device' || !!session;
  const userId = session?.user.id;

  const refresh = useCallback(async () => {
    if (!signedIn) return;
    const [list, p, off] = await Promise.all([backend.listCalls(), backend.plan(), backend.clockOffset()]);
    offset.current = off;
    setCalls(list);
    setPlan(p);
    scheduleOpenReminders(list, Date.now() + off);
  }, [backend, signedIn]);

  useEffect(() => {
    if (!signedIn) return;
    // refresh() only sets state after its network calls finish, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh().catch(() => {});
    if (userId) loadProfile(userId).then(setProfile).catch(() => {});
  }, [signedIn, userId, refresh]);

  const replace = (c: Call) => setCalls((all) => [...all.filter((x) => x.id !== c.id), c]);

  const value = useMemo<Store>(
    () => ({
      backend,
      ready: authChecked,
      session,
      profile: signedIn ? profile : null,
      setProfile,
      calls: signedIn ? calls : [],
      plan,
      now,
      refresh,
      async vault(body, opensAt, notifyFriends) {
        const c = await backend.vault(body, opensAt, notifyFriends);
        replace(c);
        scheduleOpenReminders([c], Date.now() + offset.current);
        return c;
      },
      async mark(id, m) {
        const c = await backend.mark(id, m);
        replace(c);
        return c;
      },
      async markShared(id) {
        const c = await backend.markShared(id);
        replace(c);
        return c;
      },
      async signOut() {
        await supabase?.auth.signOut();
      },
    }),
    [backend, authChecked, session, signedIn, profile, calls, plan, now, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}
