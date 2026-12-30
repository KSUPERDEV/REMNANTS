import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAMPAIGN_MISSIONS,
  createDefaultProgress,
  evaluateMissionObjectives,
  getNextMission,
  getTriggeredTransmission,
  isMissionUnlocked,
  markMissionResult,
  type MissionLiveStats,
} from './campaign';
import { MAP_LIST } from './maps';

function emptyStats(): MissionLiveStats {
  return {
    tick: 0,
    oreHarvested: 0,
    unitsDestroyed: 0,
    enemiesDefeated: 0,
    buildingCounts: {},
    unitCounts: {},
    allEnemiesDefeated: false,
  };
}

test('campaign contains 5 valid missions spanning all 5 handcrafted maps', () => {
  assert.equal(CAMPAIGN_MISSIONS.length, 5);
  const validMaps = new Set(MAP_LIST.map((m) => m.id));
  const seenIds = new Set<string>();
  for (const m of CAMPAIGN_MISSIONS) {
    assert.ok(!seenIds.has(m.id), `duplicate mission id: ${m.id}`);
    seenIds.add(m.id);
    assert.ok(validMaps.has(m.mapId), `invalid mapId: ${m.mapId}`);
    assert.ok(m.objectives.some((o) => o.primary), `mission ${m.id} missing primary objective`);
    assert.ok(m.transmissions.length >= 2, `mission ${m.id} should have narrative transmissions`);
  }
});

test('mission unlock progression and best-time tracking work sequentially', () => {
  let prog = createDefaultProgress();
  assert.equal(isMissionUnlocked('m1_iron_crossing', prog), true);
  assert.equal(isMissionUnlocked('m2_red_dunes', prog), false);

  // Defeat should not unlock next mission
  prog = markMissionResult(prog, 'm1_iron_crossing', false, 120);
  assert.equal(isMissionUnlocked('m2_red_dunes', prog), false);
  assert.equal(prog.lastPlayedId, 'm1_iron_crossing');

  // Victory unlocks Mission 2 and saves best time
  prog = markMissionResult(prog, 'm1_iron_crossing', true, 185);
  assert.equal(isMissionUnlocked('m2_red_dunes', prog), true);
  assert.equal(isMissionUnlocked('m3_frostbite_bay', prog), false);
  assert.equal(prog.bestTimeSec['m1_iron_crossing'], 185);

  // Faster win replaces best time, slower keeps previous best
  prog = markMissionResult(prog, 'm1_iron_crossing', true, 240);
  assert.equal(prog.bestTimeSec['m1_iron_crossing'], 185);
  prog = markMissionResult(prog, 'm1_iron_crossing', true, 142);
  assert.equal(prog.bestTimeSec['m1_iron_crossing'], 142);

  assert.equal(getNextMission('m1_iron_crossing')?.id, 'm2_red_dunes');
  assert.equal(getNextMission('m5_obsidian_strait'), null);
});

test('objective evaluation and radio transmission triggers react to live stats', () => {
  const m1 = CAMPAIGN_MISSIONS[0];
  const stats = emptyStats();
  const fired = new Set<string>();

  assert.equal(getTriggeredTransmission(m1, stats, fired), null);

  stats.tick = 12;
  const t1 = getTriggeredTransmission(m1, stats, fired);
  assert.equal(t1?.id, 'm1_t1');
  fired.add(t1!.id);

  let evals = evaluateMissionObjectives(m1, stats);
  assert.equal(evals.find((e) => e.id === 'm1_refinery')?.done, false);

  stats.buildingCounts.refinery = 1;
  stats.oreHarvested = 500;
  stats.allEnemiesDefeated = true;
  evals = evaluateMissionObjectives(m1, stats);
  assert.equal(evals.find((e) => e.id === 'm1_refinery')?.done, true);
  assert.equal(evals.find((e) => e.id === 'm1_ore')?.done, true);
  assert.equal(evals.find((e) => e.id === 'm1_win')?.done, true);

  const t2 = getTriggeredTransmission(m1, stats, fired);
  assert.equal(t2?.id, 'm1_t2');
});
