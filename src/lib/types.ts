export type Mark = 'called' | 'missed';
export type Plan = 'free' | 'lifetime' | 'monthly';

/** A sealed prediction. Times are milliseconds since 1970 (UTC). */
export type Call = {
  id: string;
  ownerId: string;
  body: string;
  sealedAt: number;
  opensAt: number;
  fingerprint: string;
  notifyFriends: boolean;
  openedEarly: 'visible' | 'secret' | null;
  mark: Mark | null;
  markedAt: number | null;
  sharedAt: number | null;
};

export type Profile = {
  id: string;
  handle: string;
  displayName: string;
  isPublic: boolean;
};

/** Where calls are kept. The cloud version enforces the seal on the server. */
export interface Backend {
  readonly kind: 'cloud' | 'device';
  listCalls(): Promise<Call[]>;
  vault(body: string, opensAt: number, notifyFriends: boolean): Promise<Call>;
  mark(id: string, mark: Mark): Promise<Call>;
  markShared(id: string): Promise<Call>;
  plan(): Promise<Plan>;
  /** Server clock minus phone clock, in ms, so countdowns can't be fooled. */
  clockOffset(): Promise<number>;
}
