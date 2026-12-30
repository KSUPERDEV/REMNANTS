export type RankTier =
  | 'Bronze'
  | 'Silver'
  | 'Gold'
  | 'Platinum'
  | 'Diamond'
  | 'Commander'
  | 'Supreme';

export const RANK_TIER_COLORS: Record<RankTier, string> = {
  Bronze: '#b87344',
  Silver: '#cbd5e1',
  Gold: '#f0b94b',
  Platinum: '#5eead4',
  Diamond: '#60a5fa',
  Commander: '#f87171',
  Supreme: '#fde047',
};

export function getRankTier(mmr: number): RankTier {
  if (mmr >= 2100) return 'Supreme';
  if (mmr >= 1900) return 'Commander';
  if (mmr >= 1700) return 'Diamond';
  if (mmr >= 1500) return 'Platinum';
  if (mmr >= 1300) return 'Gold';
  if (mmr >= 1100) return 'Silver';
  return 'Bronze';
}

export function getTierProgress(mmr: number): { tier: RankTier; nextMin: number; pct: number } {
  const tier = getRankTier(mmr);
  const bounds: Record<RankTier, [number, number]> = {
    Bronze: [0, 1100],
    Silver: [1100, 1300],
    Gold: [1300, 1500],
    Platinum: [1500, 1700],
    Diamond: [1700, 1900],
    Commander: [1900, 2100],
    Supreme: [2100, 2500],
  };
  const [min, max] = bounds[tier];
  const pct = Math.max(0, Math.min(100, Math.round(((mmr - min) / (max - min)) * 100)));
  return { tier, nextMin: max, pct };
}

/**
 * Multi-player Elo/MMR delta supporting 1v1 up to 8-player FFA/Team matches.
 * Strictly clamped to [-80, 80] to align with database rules.
 */
export function calculateMmrDelta(
  playerMmr: number,
  opponentMmrs: number[],
  victory: boolean,
  isSkirmish = false
): number {
  if (opponentMmrs.length === 0) return 0;
  const avgOpponent = opponentMmrs.reduce((acc, v) => acc + v, 0) / opponentMmrs.length;
  const expected = 1 / (1 + Math.pow(10, (avgOpponent - playerMmr) / 400));
  const k = isSkirmish ? 18 : 32;
  const actual = victory ? 1 : 0;
  const raw = Math.round(k * (actual - expected));
  return Math.max(-80, Math.min(80, raw));
}

export function formatWinRate(wins: number, losses: number): string {
  const total = wins + losses;
  if (total === 0) return '0%';
  return `${Math.round((wins / total) * 100)}%`;
}

/** Deterministic Mulberry32 PRNG for lockstep simulation & replays */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
