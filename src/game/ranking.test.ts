import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMmrDelta, createRng, formatWinRate, getRankTier, getTierProgress } from './ranking';

test('rank tier boundaries match specification', () => {
  assert.equal(getRankTier(900), 'Bronze');
  assert.equal(getRankTier(1100), 'Silver');
  assert.equal(getRankTier(1350), 'Gold');
  assert.equal(getRankTier(1500), 'Platinum');
  assert.equal(getRankTier(1750), 'Diamond');
  assert.equal(getRankTier(1950), 'Commander');
  assert.equal(getRankTier(2200), 'Supreme');
});

test('Elo/MMR delta is positive on win, negative on loss, and bounded within [-80, 80]', () => {
  const win = calculateMmrDelta(1200, [1200], true, false);
  const loss = calculateMmrDelta(1200, [1200], false, false);
  assert.ok(win > 0 && win <= 80);
  assert.ok(loss < 0 && loss >= -80);

  // 8-player FFA against higher average opponents awards larger gain
  const ffaUpset = calculateMmrDelta(1000, [1500, 1450, 1400, 1550, 1400, 1450, 1500], true, false);
  assert.ok(ffaUpset > win && ffaUpset <= 80);
});

test('tier progress clamps correctly and win rate formats cleanly', () => {
  assert.equal(getTierProgress(1200).pct, 50);
  assert.equal(formatWinRate(0, 0), '0%');
  assert.equal(formatWinRate(3, 1), '75%');
});

test('seeded RNG is deterministic', () => {
  const a = createRng(42);
  const b = createRng(42);
  assert.equal(a(), b());
  assert.equal(a(), b());
  assert.equal(a(), b());
});
