// Pure ITSY rules and formatting. No React, no storage: easy to test.
import type { Call, Plan } from './types';

export const FREE_LIMIT = 5;
export const MAX_LENGTH = 280;
const DAY = 86_400_000;
const YEAR = 365 * DAY;

export const isOpen = (c: Pick<Call, 'opensAt' | 'openedEarly'>, now: number) =>
  now >= c.opensAt || c.openedEarly != null;

export const lockedCount = (calls: Call[], now: number) => calls.filter((c) => !isOpen(c, now)).length;

export const hasUnlimited = (plan: Plan) => plan !== 'free';

export function canVault(calls: Call[], plan: Plan, now: number) {
  return hasUnlimited(plan) || lockedCount(calls, now) < FREE_LIMIT;
}

export type Remaining = { d: number; h: number; m: number; s: number };
export function remaining(ms: number): Remaining {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/** Short countdown for list rows: "5y 3d", "2d 4h", "3h 12m", "4m 09s". */
export function shortCountdown(ms: number) {
  const { d, h, m, s } = remaining(ms);
  if (d >= 365) return `${Math.floor(d / 365)}y ${d % 365}d`;
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

/** How long a call stayed sealed, in words: "3 days", "1 minute". */
export function sealedFor(ms: number) {
  const days = ms / DAY;
  if (days >= 730) return `${Math.round(days / 365)} years`;
  if (days >= 60) return `${Math.round(days / 30.4)} months`;
  if (days >= 2) return `${Math.round(days)} days`;
  const hours = ms / 3_600_000;
  if (hours >= 2) return `${Math.round(hours)} hours`;
  const mins = Math.max(1, Math.round(ms / 60_000));
  return mins === 1 ? '1 minute' : `${mins} minutes`;
}

export function formatWhen(t: number) {
  return new Date(t).toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export type QuickOption = { key: string; label: string; at: number };
/** The quick "when does it open?" choices, worked out in the phone's own time zone. */
export function quickOptions(nowMs: number, includeTest = true): QuickOption[] {
  const now = new Date(nowMs);
  const out: QuickOption[] = [];
  if (includeTest) out.push({ key: 'test', label: 'In 1 minute (test)', at: nowMs + 60_000 });

  const eight = new Date(now);
  eight.setHours(20, 0, 0, 0);
  const tonight = eight > now;
  if (!tonight) eight.setDate(eight.getDate() + 1);
  out.push({ key: 'tonight', label: tonight ? 'Tonight 8pm' : 'Tomorrow 8pm', at: +eight });

  const sat = new Date(now);
  sat.setHours(20, 0, 0, 0);
  let add = (6 - now.getDay() + 7) % 7;
  if (add === 0 && sat <= now) add = 7;
  sat.setDate(sat.getDate() + add);
  out.push({ key: 'saturday', label: 'Saturday 8pm', at: +sat });

  out.push({ key: 'newyear', label: "New Year's Day", at: +new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0, 0) });

  const y1 = new Date(now);
  y1.setFullYear(now.getFullYear() + 1);
  out.push({ key: 'year', label: 'In 1 year', at: +y1 });

  const y5 = new Date(now);
  y5.setFullYear(now.getFullYear() + 5);
  out.push({ key: 'fiveyears', label: 'In 5 years', at: +y5 });
  return out;
}

export type Stats = { locked: number; called: number; missed: number; hitRate: number | null };
export function stats(calls: Call[], now: number): Stats {
  const called = calls.filter((c) => c.mark === 'called').length;
  const missed = calls.filter((c) => c.mark === 'missed').length;
  return { locked: lockedCount(calls, now), called, missed, hitRate: called + missed ? called / (called + missed) : null };
}

export type Badge = { key: string; name: string; how: string; earned: boolean };
export function badges(calls: Call[]): Badge[] {
  const marked = calls.filter((c) => c.mark).sort((a, b) => (a.markedAt ?? 0) - (b.markedAt ?? 0));
  let run = 0;
  let best = 0;
  for (const c of marked) {
    run = c.mark === 'called' ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const won = (minAhead: number) =>
    marked.some((c) => c.mark === 'called' && c.opensAt - c.sealedAt >= minAhead);
  return [
    { key: 'called-it', name: 'Called It', how: 'Win your first call', earned: won(0) },
    { key: 'hat-trick', name: 'Hat-trick', how: 'Win 3 in a row', earned: best >= 3 },
    { key: 'time-capsule', name: 'Time Capsule', how: 'Vault a call 5+ years ahead', earned: calls.some((c) => c.opensAt - c.sealedAt >= 5 * YEAR) },
    { key: 'good-sport', name: 'Good Sport', how: 'Share a miss', earned: calls.some((c) => c.mark === 'missed' && c.sharedAt != null) },
    { key: 'long-shot', name: 'Long Shot', how: 'Win a call 1+ year after vaulting', earned: won(YEAR) },
    { key: 'oracle', name: 'Oracle', how: 'Win 10 in a row', earned: best >= 10 },
    { key: 'hoarder', name: 'Hoarder', how: 'Seal 25 calls', earned: calls.length >= 25 },
    { key: 'decade-club', name: 'Decade Club', how: 'Win a call 10+ years after vaulting', earned: won(10 * YEAR) },
  ];
}

/** Badges earned in `after` that weren't in `before`. */
export function newBadges(before: Call[], after: Call[]) {
  const had = new Set(badges(before).filter((b) => b.earned).map((b) => b.key));
  return badges(after).filter((b) => b.earned && !had.has(b.key));
}

/** The text the server hashes; anyone can re-check a receipt with it. */
export function fingerprintText(c: Pick<Call, 'ownerId' | 'sealedAt' | 'opensAt' | 'body'>) {
  return `itsy-v1|${c.ownerId}|${c.sealedAt}|${c.opensAt}|${c.body}`;
}

export function shareText(c: Call) {
  const verdict = c.mark === 'called' ? 'I told you so.' : 'Missed this one.';
  return `${verdict} I vaulted this on ${formatWhen(c.sealedAt)} and nobody saw it for ${sealedFor(c.opensAt - c.sealedAt)}:\n"${c.body}"\n${c.mark === 'called' ? 'Called it' : 'Missed'} · sealed with ITSY`;
}

/** Turns a server error like "free_limit: ..." into words for people. */
export function friendlyError(e: unknown) {
  const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  const code = msg.split(':')[0];
  const words: Record<string, string> = {
    free_limit: `Your free vault holds ${FREE_LIMIT} locked calls. A slot frees up when one opens.`,
    bad_time: 'Pick a time in the future.',
    bad_body: `A call needs 1 to ${MAX_LENGTH} characters.`,
    not_open: "This call hasn't opened yet.",
    already_marked: 'This call is already marked.',
    not_marked: 'Mark the call before sharing it.',
    not_signed_in: 'Please sign in again.',
  };
  return words[code] ?? "Something went wrong. Check your connection and try again.";
}
