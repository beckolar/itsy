import { describe, expect, it } from '@jest/globals';
import { badges, canVault, FREE_LIMIT, fingerprintText, friendlyError, isOpen, lockedCount, newBadges, quickOptions, remaining, sealedFor, shortCountdown, stats } from '../rules';
import type { Call } from '../types';

const DAY = 86_400_000;
const YEAR = 365 * DAY;
const NOW = Date.UTC(2026, 11, 17, 12, 0, 0);

let n = 0;
function call(p: Partial<Call> = {}): Call {
  n += 1;
  return {
    id: `c${n}`, ownerId: 'me', body: `call ${n}`, sealedAt: NOW - DAY, opensAt: NOW + DAY, fingerprint: 'f'.repeat(64),
    notifyFriends: false, openedEarly: null, mark: null, markedAt: null, sharedAt: null, ...p,
  };
}

describe('the vault', () => {
  it('opens exactly at the open time', () => {
    const c = call({ opensAt: NOW });
    expect(isOpen(c, NOW - 1)).toBe(false);
    expect(isOpen(c, NOW)).toBe(true);
  });

  it('counts a paid early opening as open', () => {
    expect(isOpen(call({ openedEarly: 'secret' }), NOW)).toBe(true);
  });

  it('limits free accounts to 5 locked calls, freeing a slot when one opens', () => {
    const calls = Array.from({ length: FREE_LIMIT }, () => call());
    expect(lockedCount(calls, NOW)).toBe(5);
    expect(canVault(calls, 'free', NOW)).toBe(false);
    expect(canVault(calls, 'lifetime', NOW)).toBe(true);
    expect(canVault(calls, 'free', NOW + 2 * DAY)).toBe(true);
  });
});

describe('quick open times', () => {
  it('offers tonight at 8pm before 8pm, tomorrow after', () => {
    const morning = new Date(2026, 11, 17, 9, 0).getTime();
    const late = new Date(2026, 11, 17, 21, 0).getTime();
    expect(quickOptions(morning).find((o) => o.key === 'tonight')).toMatchObject({ label: 'Tonight 8pm', at: new Date(2026, 11, 17, 20).getTime() });
    expect(quickOptions(late).find((o) => o.key === 'tonight')).toMatchObject({ label: 'Tomorrow 8pm', at: new Date(2026, 11, 18, 20).getTime() });
  });

  it('picks the coming Saturday at 8pm', () => {
    const thursday = new Date(2026, 11, 17, 9, 0).getTime(); // 17 Dec 2026 is a Thursday
    expect(quickOptions(thursday).find((o) => o.key === 'saturday')!.at).toBe(new Date(2026, 11, 19, 20).getTime());
    const saturdayNight = new Date(2026, 11, 19, 22, 0).getTime();
    expect(quickOptions(saturdayNight).find((o) => o.key === 'saturday')!.at).toBe(new Date(2026, 11, 26, 20).getTime());
  });

  it("puts New Year's Day and 5 years ahead in the future", () => {
    const opts = quickOptions(NOW);
    expect(opts.find((o) => o.key === 'newyear')!.at).toBe(new Date(2027, 0, 1).getTime());
    expect(new Date(opts.find((o) => o.key === 'fiveyears')!.at).getFullYear()).toBe(2031);
    expect(opts.every((o) => o.at > NOW)).toBe(true);
  });
});

describe('words and numbers', () => {
  it('formats countdowns', () => {
    expect(remaining(DAY + 3_661_000)).toEqual({ d: 1, h: 1, m: 1, s: 1 });
    expect(shortCountdown(5 * YEAR + 3 * DAY)).toBe('5y 3d');
    expect(shortCountdown(2 * DAY + 4 * 3_600_000)).toBe('2d 4h');
    expect(shortCountdown(59_000)).toBe('0m 59s');
    expect(shortCountdown(-5)).toBe('0m 00s');
  });

  it('says how long a call was sealed', () => {
    expect(sealedFor(60_000)).toBe('1 minute');
    expect(sealedFor(3 * DAY)).toBe('3 days');
    expect(sealedFor(10 * YEAR)).toBe('10 years');
  });

  it('works out stats', () => {
    const calls = [call({ mark: 'called', markedAt: NOW, opensAt: NOW - 1 }), call({ mark: 'missed', markedAt: NOW, opensAt: NOW - 1 }), call()];
    expect(stats(calls, NOW)).toEqual({ locked: 1, called: 1, missed: 1, hitRate: 0.5 });
  });

  it('builds the same fingerprint text as the server', () => {
    expect(fingerprintText({ ownerId: 'u1', sealedAt: 1, opensAt: 2, body: 'hi' })).toBe('itsy-v1|u1|1|2|hi');
  });

  it('turns server errors into plain English', () => {
    expect(friendlyError(new Error('free_limit: free accounts can hold 5 locked calls'))).toMatch(/holds 5 locked calls/);
    expect(friendlyError(new Error('weird'))).toMatch(/Something went wrong/);
  });
});

describe('badges', () => {
  const won = (i: number, ahead = DAY) => call({ mark: 'called', markedAt: NOW + i, sealedAt: NOW - ahead, opensAt: NOW });
  const lost = (i: number) => call({ mark: 'missed', markedAt: NOW + i, opensAt: NOW });
  const has = (cs: Call[], key: string) => badges(cs).find((b) => b.key === key)!.earned;

  it('gives Called It for a first win and Hat-trick for 3 in a row', () => {
    expect(has([won(1)], 'called-it')).toBe(true);
    expect(has([won(1), won(2), lost(3), won(4)], 'hat-trick')).toBe(false);
    expect(has([won(1), won(2), won(3)], 'hat-trick')).toBe(true);
  });

  it('gives Time Capsule, Long Shot and Decade Club by how far ahead', () => {
    expect(has([call({ opensAt: NOW + 5 * YEAR, sealedAt: NOW })], 'time-capsule')).toBe(true);
    expect(has([won(1, YEAR)], 'long-shot')).toBe(true);
    expect(has([won(1, 10 * YEAR)], 'decade-club')).toBe(true);
    expect(has([won(1, 9 * YEAR)], 'decade-club')).toBe(false);
  });

  it('gives Good Sport for sharing a miss, and reports only new badges', () => {
    const miss = lost(1);
    const shared = { ...miss, sharedAt: NOW };
    expect(newBadges([miss], [shared]).map((b) => b.key)).toEqual(['good-sport']);
  });
});
