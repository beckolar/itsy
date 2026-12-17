// Keeps calls on this phone only. Used until the Supabase project is set up,
// so the app can be tried straight away in Expo Go. The phone enforces the
// same rules as the server, but a phone alone can't prove a seal to others.
import 'expo-sqlite/localStorage/install';
import * as Crypto from 'expo-crypto';
import { FREE_LIMIT, fingerprintText, isOpen, lockedCount } from './rules';
import type { Backend, Call, Mark, Plan } from './types';

const KEY = 'itsy.calls.v1';
const OWNER = 'this-device';

function load(): Call[] {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}
function save(calls: Call[]) {
  globalThis.localStorage?.setItem(KEY, JSON.stringify(calls));
}
function fail(code: string): never {
  throw new Error(`${code}: refused`);
}

export const deviceBackend: Backend = {
  kind: 'device',
  async listCalls() {
    return load();
  },
  async vault(raw, opensAt, notifyFriends) {
    const body = raw.trim();
    const sealedAt = Date.now();
    if (!body || body.length > 280) fail('bad_body');
    if (!(opensAt > sealedAt)) fail('bad_time');
    const calls = load();
    if (lockedCount(calls, sealedAt) >= FREE_LIMIT) fail('free_limit');
    const draft = { ownerId: OWNER, body, sealedAt, opensAt };
    const fingerprint = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, fingerprintText(draft));
    const call: Call = {
      id: Crypto.randomUUID(), ...draft, fingerprint, notifyFriends,
      openedEarly: null, mark: null, markedAt: null, sharedAt: null,
    };
    save([...calls, call]);
    return call;
  },
  async mark(id, mark: Mark) {
    const calls = load();
    const c = calls.find((x) => x.id === id) ?? fail('not_found');
    if (c.mark) fail('already_marked');
    if (!isOpen(c, Date.now())) fail('not_open');
    const updated = { ...c, mark, markedAt: Date.now() };
    save(calls.map((x) => (x.id === id ? updated : x)));
    return updated;
  },
  async markShared(id) {
    const calls = load();
    const c = calls.find((x) => x.id === id) ?? fail('not_found');
    if (!c.mark) fail('not_marked');
    const updated = { ...c, sharedAt: c.sharedAt ?? Date.now() };
    save(calls.map((x) => (x.id === id ? updated : x)));
    return updated;
  },
  async plan(): Promise<Plan> {
    return 'free';
  },
  async clockOffset() {
    return 0;
  },
};
