import test from 'node:test';
import assert from 'node:assert/strict';
import { RemnantsSimulation, serializeReplayCommandsSafe } from './simulation';
import { PLAYER_COLORS, type BuildingType, type PlayerConfig, type RecordedCommand } from './types';

function makePlayers(count: number): PlayerConfig[] {
  const nations: Array<'alliance' | 'iron' | 'dominion'> = ['alliance', 'iron', 'dominion'];
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    name: `P${i + 1}`,
    nation: nations[i % nations.length],
    color: PLAYER_COLORS[i],
    team: i,
    isAI: i > 0,
    difficulty: 'normal' as const,
    spawnIndex: i,
  }));
}

test('base building, power output, and unit training work end-to-end', () => {
  const sim = new RemnantsSimulation({
    mapId: 'iron_crossing',
    mode: 'skirmish',
    seed: 123,
    players: makePlayers(2),
    startingCredits: 5000,
  });

  const p0 = sim.getPlayer(0)!;
  const startCredits = p0.credits;
  const queued = sim.applyCommand({ cmd: 'queue_building', playerId: 0, buildingType: 'power' });
  assert.equal(queued, true);
  assert.ok(p0.credits < startCredits);

  // Advance until Power Plant completes
  for (let i = 0; i < 65; i++) sim.step();
  assert.equal(p0.readyBuilding, 'power');

  const cy = sim.buildings.find((b) => b.playerId === 0 && b.type === 'cy')!;
  const placed = sim.applyCommand({
    cmd: 'place_building',
    playerId: 0,
    buildingType: 'power',
    tx: cy.tx + 4,
    ty: cy.ty,
  });
  assert.equal(placed, true);
  assert.ok(p0.powerProduced >= 140);
});

test('supports up to 8 concurrent players cleanly without crashing', () => {
  const sim = new RemnantsSimulation({
    mapId: 'obsidian_strait',
    mode: 'ffa8',
    seed: 777,
    players: makePlayers(8),
  });
  assert.equal(sim.players.length, 8);
  assert.equal(sim.buildings.length, 8);
  for (let i = 0; i < 120; i++) sim.step();
  assert.equal(sim.tick, 120);
  assert.ok(sim.units.length >= 24);
});

test('replay export and deterministic playback produce identical entity counts', () => {
  const players = makePlayers(2);
  const simA = new RemnantsSimulation({ mapId: 'red_dunes', mode: 'skirmish', seed: 99, players });
  simA.applyCommand({ cmd: 'queue_building', playerId: 0, buildingType: 'power' });
  for (let i = 0; i < 80; i++) simA.step();
  const replay = simA.exportReplay('r1', 'Test Replay');

  const simB = new RemnantsSimulation({
    mapId: replay.mapId,
    mode: replay.mode,
    seed: replay.seed,
    players: replay.players,
    recordReplay: false,
    replayCommands: replay.commands,
  });
  for (let i = 0; i < 80; i++) simB.step();

  assert.equal(simB.tick, simA.tick);
  assert.equal(simB.units.length, simA.units.length);
  assert.equal(simB.getPlayer(0)!.credits, simA.getPlayer(0)!.credits);
});

test('readyBuilding is never overwritten when defense and structure finish simultaneously', () => {
  const sim = new RemnantsSimulation({
    mapId: 'iron_crossing',
    mode: 'skirmish',
    seed: 55,
    players: makePlayers(2),
    startingCredits: 10000,
  });
  const p0 = sim.getPlayer(0)!;
  const cy = sim.buildings.find((b) => b.playerId === 0 && b.type === 'cy')!;

  // Give player power + barracks so turret (defense) and refinery (structures) are unlocked
  sim.applyCommand({ cmd: 'queue_building', playerId: 0, buildingType: 'power' });
  for (let i = 0; i < 60; i++) sim.step();
  assert.equal(sim.applyCommand({ cmd: 'place_building', playerId: 0, buildingType: 'power', tx: cy.tx + 4, ty: cy.ty }), true);

  sim.applyCommand({ cmd: 'queue_building', playerId: 0, buildingType: 'barracks' });
  for (let i = 0; i < 60; i++) sim.step();
  assert.equal(sim.applyCommand({ cmd: 'place_building', playerId: 0, buildingType: 'barracks', tx: cy.tx - 3, ty: cy.ty }), true);

  // Queue both a structure (refinery) and a defense (turret)
  assert.equal(sim.applyCommand({ cmd: 'queue_building', playerId: 0, buildingType: 'refinery' }), true);
  assert.equal(sim.applyCommand({ cmd: 'queue_building', playerId: 0, buildingType: 'turret' }), true);
  // Trying to queue another structure while refinery is in queue must be rejected
  assert.equal(sim.applyCommand({ cmd: 'queue_building', playerId: 0, buildingType: 'power' }), false);

  for (let i = 0; i < 120; i++) sim.step();
  // First ready building is held safely; second stays queued at 100% rather than overwriting
  assert.ok(p0.readyBuilding === 'turret' || p0.readyBuilding === 'refinery');
  const firstReady = p0.readyBuilding!;
  const secondExpected = firstReady === 'turret' ? 'refinery' : 'turret';

  // Cannot queue another building in the same category while first is unplaced
  assert.equal(
    sim.applyCommand({ cmd: 'queue_building', playerId: 0, buildingType: firstReady === 'turret' ? 'repair' : 'power' }),
    false
  );

  // Place first ready building; second promotes automatically on the next tick
  assert.equal(sim.applyCommand({ cmd: 'place_building', playerId: 0, buildingType: firstReady, tx: cy.tx, ty: cy.ty - 4 }), true);
  sim.step();
  assert.equal(p0.readyBuilding, secondExpected);
});

test('serializeReplayCommandsSafe always returns valid JSON under the size limit', () => {
  const cmds: RecordedCommand[] = Array.from({ length: 1500 }, (_, i) => ({
    tick: i * 5,
    command: { cmd: 'move_units', playerId: 0, unitIds: [1, 2, 3, 4, 5], x: 10.5, y: 20.5, attackMove: true },
  }));
  const json = serializeReplayCommandsSafe(cmds, 10000);
  assert.ok(json.length <= 10000);
  const parsed = JSON.parse(json) as RecordedCommand[];
  assert.ok(Array.isArray(parsed));
  assert.ok(parsed.length > 0 && parsed.length < cmds.length);
});

function trainSpecialUnit(sim: RemnantsSimulation, playerId: number) {
  const cy = sim.buildings.find((b) => b.playerId === playerId && b.type === 'cy')!;
  const offsets: Array<[BuildingType, number, number]> = [
    ['power', 4, 0],
    ['barracks', -3, 0],
    ['refinery', 0, 4],
    ['factory', 4, 3],
    ['radar', -3, 3],
    ['tech', 0, -4],
  ];
  for (const [bt, ox, oy] of offsets) {
    assert.equal(sim.applyCommand({ cmd: 'queue_building', playerId, buildingType: bt }), true, `queue ${bt}`);
    for (let i = 0; i < 160; i++) {
      sim.step();
      if (sim.getPlayer(playerId)!.readyBuilding === bt) break;
    }
    assert.equal(sim.getPlayer(playerId)!.readyBuilding, bt, `ready ${bt}`);
    assert.equal(
      sim.applyCommand({ cmd: 'place_building', playerId, buildingType: bt, tx: cy.tx + ox, ty: cy.ty + oy }),
      true,
      `place ${bt}`
    );
  }
  const before = sim.units.filter((u) => u.playerId === playerId && u.type === 'special').length;
  assert.equal(sim.applyCommand({ cmd: 'queue_unit', playerId, unitType: 'special' }), true);
  for (let i = 0; i < 200; i++) {
    sim.step();
    const cur = sim.units.filter((u) => u.playerId === playerId && u.type === 'special');
    if (cur.length > before) return cur[cur.length - 1];
  }
  throw new Error('special unit failed to train');
}

test('G.T.I Railgun Titan trains via tech tree, has 1080 HP, and fires piercing railgun beams', () => {
  const sim = new RemnantsSimulation({
    mapId: 'iron_crossing',
    mode: 'skirmish',
    seed: 202,
    startingCredits: 25000,
    players: [
      { id: 0, name: 'GTI', nation: 'gti', color: PLAYER_COLORS[0], team: 0, isAI: false, difficulty: 'normal', spawnIndex: 0 },
      { id: 1, name: 'HAAVK', nation: 'haavk', color: PLAYER_COLORS[1], team: 1, isAI: false, difficulty: 'normal', spawnIndex: 1 },
    ],
  });

  const titan = trainSpecialUnit(sim, 0);
  assert.equal(titan.maxHp, 1080);

  const enemyUnits = sim.units.filter((u) => u.playerId === 1);
  assert.ok(enemyUnits.length >= 2);
  // Place titan and two enemies on a clean horizontal line on walkable terrain
  titan.x = 14; titan.y = 14; titan.order = 'idle'; titan.stunTicks = 0; titan.fireCooldown = 0;
  enemyUnits[0].x = 18; enemyUnits[0].y = 14; enemyUnits[0].order = 'idle';
  enemyUnits[1].x = 20; enemyUnits[1].y = 14; enemyUnits[1].order = 'idle';

  sim.applyCommand({
    cmd: 'attack_target',
    playerId: 0,
    unitIds: [titan.id],
    targetId: enemyUnits[0].id,
    targetKind: 'unit',
  });
  let sawRailgun = false;
  for (let i = 0; i < 40; i++) {
    sim.step();
    for (const ev of sim.drainEvents()) {
      if (ev.type === 'beam' && ev.style === 'railgun') sawRailgun = true;
    }
  }
  assert.equal(sawRailgun, true);
  assert.ok(enemyUnits[0].hp < enemyUnits[0].maxHp);
  assert.ok(enemyUnits[1].hp < enemyUnits[1].maxHp, 'piercing railgun should damage enemy lined behind primary target');
});

test('HAAVK Specter Hover-Tank trains via tech tree, has 860 HP, and applies ion EMP stun', () => {
  const sim = new RemnantsSimulation({
    mapId: 'iron_crossing',
    mode: 'skirmish',
    seed: 303,
    startingCredits: 25000,
    players: [
      { id: 0, name: 'HAAVK', nation: 'haavk', color: PLAYER_COLORS[0], team: 0, isAI: false, difficulty: 'normal', spawnIndex: 0 },
      { id: 1, name: 'GTI', nation: 'gti', color: PLAYER_COLORS[1], team: 1, isAI: false, difficulty: 'normal', spawnIndex: 1 },
    ],
  });

  const specter = trainSpecialUnit(sim, 0);
  assert.equal(specter.maxHp, 860);

  const enemy = sim.units.find((u) => u.playerId === 1 && u.type === 'harvester')
    ?? sim.units.find((u) => u.playerId === 1)!;
  enemy.hp = Math.max(enemy.hp, 600);
  enemy.maxHp = Math.max(enemy.maxHp, 600);
  specter.x = 14; specter.y = 14; specter.order = 'idle'; specter.stunTicks = 0; specter.fireCooldown = 0;
  enemy.x = 18; enemy.y = 14; enemy.order = 'idle';

  sim.applyCommand({
    cmd: 'attack_target',
    playerId: 0,
    unitIds: [specter.id],
    targetId: enemy.id,
    targetKind: 'unit',
  });
  let sawIon = false;
  let sawStun = false;
  for (let i = 0; i < 40; i++) {
    sim.step();
    if (enemy.stunTicks > 0) sawStun = true;
    for (const ev of sim.drainEvents()) {
      if (ev.type === 'beam' && ev.style === 'ion') sawIon = true;
    }
  }
  assert.equal(sawIon, true);
  assert.equal(sawStun, true);
  assert.ok(enemy.hp < enemy.maxHp);
});

test('harvester completes full mine -> unload -> resume cycle and spreads away from blocked south refinery side', () => {
  const sim = new RemnantsSimulation({
    mapId: 'iron_crossing',
    mode: 'skirmish',
    seed: 404,
    startingCredits: 10000,
    players: [
      { id: 0, name: 'P1', nation: 'alliance', color: PLAYER_COLORS[0], team: 0, isAI: false, difficulty: 'normal', spawnIndex: 0 },
      { id: 1, name: 'P2', nation: 'iron', color: PLAYER_COLORS[1], team: 1, isAI: false, difficulty: 'normal', spawnIndex: 1 },
    ],
  });

  const p0 = sim.getPlayer(0)!;
  const harv = sim.units.find((u) => u.playerId === 0 && u.type === 'harvester')!;
  const startCredits = p0.credits;

  // Without a refinery, harvester mines to full cargo (450) and parks cleanly in idle (no stale target)
  for (let i = 0; i < 400; i++) {
    sim.step();
    if (harv.oreLoad >= 450 && harv.order === 'idle') break;
  }
  assert.equal(harv.oreLoad, 450);
  assert.equal(harv.order, 'idle');
  assert.equal(harv.targetX, null);
  assert.equal(harv.targetY, null);

  // Place a refinery near spawn (using power + instant refinery placement via readyBuilding)
  const cy = sim.buildings.find((b) => b.playerId === 0 && b.type === 'cy')!;
  sim.applyCommand({ cmd: 'queue_building', playerId: 0, buildingType: 'power' });
  for (let i = 0; i < 200 && p0.readyBuilding !== 'power'; i++) sim.step();
  let powerPlaced = false;
  for (let dy = -6; dy <= 6 && !powerPlaced; dy++) {
    for (let dx = -6; dx <= 6 && !powerPlaced; dx++) {
      if (sim.applyCommand({ cmd: 'place_building', playerId: 0, buildingType: 'power', tx: cy.tx + dx, ty: cy.ty + dy })) {
        powerPlaced = true;
      }
    }
  }
  assert.equal(powerPlaced, true);

  sim.applyCommand({ cmd: 'queue_building', playerId: 0, buildingType: 'refinery' });
  for (let i = 0; i < 250 && p0.readyBuilding !== 'refinery'; i++) sim.step();
  let refPlaced = false;
  for (let dy = -7; dy <= 7 && !refPlaced; dy++) {
    for (let dx = -7; dx <= 7 && !refPlaced; dx++) {
      if (sim.applyCommand({ cmd: 'place_building', playerId: 0, buildingType: 'refinery', tx: cy.tx + dx, ty: cy.ty + dy })) {
        refPlaced = true;
      }
    }
  }
  assert.equal(refPlaced, true);

  const ref = sim.buildings.find((b) => b.playerId === 0 && b.type === 'refinery')!;
  // Block the south face of the refinery with rock to ensure perimeter fallback works
  for (let x = ref.tx; x < ref.tx + ref.size; x++) {
    sim.map.terrain[(ref.ty + ref.size) * sim.map.width + x] = 'rock';
  }
  harv.x = ref.tx + ref.size / 2;
  harv.y = ref.ty - 2;
  harv.order = 'return_ore';

  let unloaded = false;
  for (let i = 0; i < 260; i++) {
    sim.step();
    for (const ev of sim.drainEvents()) {
      if (ev.type === 'ore_unload' && ev.playerId === 0) unloaded = true;
    }
    if (unloaded) break;
  }
  assert.equal(unloaded, true, 'harvester must unload at refinery even when south side is blocked');
  assert.ok(p0.oreHarvested >= 450);
  assert.ok(p0.credits > startCredits - 2000);
});

test('harvester respects manual move orders, contextual refinery unload, and distant full-map ore fallback', () => {
  const sim = new RemnantsSimulation({
    mapId: 'iron_crossing',
    mode: 'skirmish',
    seed: 505,
    startingCredits: 10000,
    players: [
      { id: 0, name: 'P1', nation: 'alliance', color: PLAYER_COLORS[0], team: 0, isAI: false, difficulty: 'normal', spawnIndex: 0 },
      { id: 1, name: 'P2', nation: 'iron', color: PLAYER_COLORS[1], team: 1, isAI: false, difficulty: 'normal', spawnIndex: 1 },
    ],
  });

  const harv = sim.units.find((u) => u.playerId === 0 && u.type === 'harvester')!;
  // Clear nearby ore and place a single distant ore tile > 20 tiles away
  sim.map.ore.fill(0);
  const farX = 48;
  const farY = 48;
  sim.map.terrain[farY * sim.map.width + farX] = 'grass';
  sim.map.ore[farY * sim.map.width + farX] = 500;

  // Move order onto open walkable ground must move harvester and NOT overwrite order to harvest
  harv.x = 12; harv.y = 12; harv.order = 'harvest'; harv.targetX = null; harv.targetY = null;
  sim.applyCommand({ cmd: 'move_units', playerId: 0, unitIds: [harv.id], x: 16, y: 12, attackMove: false });
  assert.equal(harv.order, 'move');
  for (let i = 0; i < 80; i++) sim.step();
  assert.equal(harv.order, 'move');
  assert.ok(Math.hypot(harv.x - 16, harv.y - 12) < 0.7, 'harvester should stay where moved');

  // Calling stop returns harvester to auto-harvest, which must find the distant ore (>18 tiles away)
  sim.applyCommand({ cmd: 'stop_units', playerId: 0, unitIds: [harv.id] });
  sim.step();
  assert.equal(harv.order, 'harvest');
  assert.equal(Math.floor(harv.targetX ?? -1), farX);
  assert.equal(Math.floor(harv.targetY ?? -1), farY);
});

test('canPlaceBuilding rejects non-integer and NaN coordinates', () => {
  const sim = new RemnantsSimulation({
    mapId: 'iron_crossing',
    mode: 'skirmish',
    seed: 606,
    players: makePlayers(2),
    startingCredits: 5000,
  });
  const cy = sim.buildings.find((b) => b.playerId === 0 && b.type === 'cy')!;
  assert.equal(sim.canPlaceBuilding(0, 'power', cy.tx + 4.5, cy.ty), false);
  assert.equal(sim.canPlaceBuilding(0, 'power', Number.NaN, cy.ty), false);
  assert.equal(sim.canPlaceBuilding(0, 'power', cy.tx + 4, Number.POSITIVE_INFINITY), false);
  assert.equal(sim.canPlaceBuilding(0, 'power', cy.tx + 4, cy.ty), true);
});

test('combat units cannot attack allied units or buildings and engineers repair allies instead of capturing', () => {
  const sim = new RemnantsSimulation({
    mapId: 'iron_crossing',
    mode: 'skirmish',
    seed: 707,
    startingCredits: 10000,
    players: [
      { id: 0, name: 'P1', nation: 'alliance', color: PLAYER_COLORS[0], team: 0, isAI: false, difficulty: 'normal', spawnIndex: 0 },
      { id: 1, name: 'Ally', nation: 'iron', color: PLAYER_COLORS[1], team: 0, isAI: false, difficulty: 'normal', spawnIndex: 1 },
      { id: 2, name: 'Enemy', nation: 'dominion', color: PLAYER_COLORS[2], team: 1, isAI: false, difficulty: 'normal', spawnIndex: 2 },
    ],
  });

  const p0Rifle = sim.units.find((u) => u.playerId === 0 && u.type === 'rifle')!;
  const allyUnit = sim.units.find((u) => u.playerId === 1 && u.type === 'rifle')!;
  const allyCy = sim.buildings.find((b) => b.playerId === 1 && b.type === 'cy')!;

  // Combat unit must reject attack_target on allied unit and building
  assert.equal(
    sim.applyCommand({ cmd: 'attack_target', playerId: 0, unitIds: [p0Rifle.id], targetId: allyUnit.id, targetKind: 'unit' }),
    false
  );
  assert.equal(
    sim.applyCommand({ cmd: 'attack_target', playerId: 0, unitIds: [p0Rifle.id], targetId: allyCy.id, targetKind: 'building' }),
    false
  );

  // Even if an attack order somehow pointed at an ally, simulation clears it without dealing damage
  const allyHpBefore = allyUnit.hp;
  p0Rifle.x = allyUnit.x - 1;
  p0Rifle.y = allyUnit.y;
  p0Rifle.order = 'attack';
  p0Rifle.targetEntityId = allyUnit.id;
  p0Rifle.targetEntityKind = 'unit';
  p0Rifle.fireCooldown = 0;
  for (let i = 0; i < 15; i++) sim.step();
  assert.equal(allyUnit.hp, allyHpBefore);
  assert.equal(p0Rifle.targetEntityId, null);

  // Repurpose a P0 rifle into an engineer adjacent to a damaged allied CY: must repair, never capture
  allyCy.hp = Math.floor(allyCy.maxHp * 0.5);
  p0Rifle.type = 'engineer';
  p0Rifle.x = allyCy.tx + allyCy.size / 2;
  p0Rifle.y = allyCy.ty + allyCy.size + 0.2;
  assert.equal(
    sim.applyCommand({ cmd: 'attack_target', playerId: 0, unitIds: [p0Rifle.id], targetId: allyCy.id, targetKind: 'building' }),
    true
  );
  assert.equal(p0Rifle.order, 'capture');
  for (let i = 0; i < 10; i++) sim.step();
  assert.equal(allyCy.playerId, 1, 'engineer must never capture an allied building');
  assert.equal(allyCy.hp, allyCy.maxHp, 'engineer should fully repair an allied building');
});

test('rifle unit fires immediately when standing within edge range of a 3x3 enemy building', () => {
  const sim = new RemnantsSimulation({
    mapId: 'iron_crossing',
    mode: 'skirmish',
    seed: 808,
    players: makePlayers(2),
  });
  const rifle = sim.units.find((u) => u.playerId === 0 && u.type === 'rifle')!;
  const enemyCy = sim.buildings.find((b) => b.playerId === 1 && b.type === 'cy')!;
  const centerX = enemyCy.tx + enemyCy.size / 2;
  const centerY = enemyCy.ty + enemyCy.size / 2;
  const beforeHp = enemyCy.hp;

  // Rifle range is 3.6; distance to center is 4.4 (> 3.6), distance to edge (~1.35 radius) is ~3.05 (<= 3.6)
  rifle.x = centerX - 4.4;
  rifle.y = centerY;
  rifle.fireCooldown = 0;
  assert.equal(
    sim.applyCommand({ cmd: 'attack_target', playerId: 0, unitIds: [rifle.id], targetId: enemyCy.id, targetKind: 'building' }),
    true
  );

  const startX = rifle.x;
  sim.step();
  assert.ok(Math.abs(rifle.x - startX) < 0.01, 'rifle should fire in place instead of walking closer');
  for (let i = 0; i < 10; i++) sim.step();
  assert.ok(enemyCy.hp < beforeHp, 'enemy CY should take damage from edge-range rifle');
});
