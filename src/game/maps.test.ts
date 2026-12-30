import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, isBuildableTerrain, isWalkableTerrain, MAP_LIST } from './maps';

test('all 5 handcrafted maps generate cleanly with 8 buildable starter spawns and ore', () => {
  assert.equal(MAP_LIST.length, 5);
  for (const meta of MAP_LIST) {
    const map = generateMap(meta.id);
    assert.equal(map.width, meta.size);
    assert.equal(map.height, meta.size);
    assert.equal(map.spawns.length, 8);

    // Every spawn footprint (3x3 centered around spawn-1) must be buildable
    for (const sp of map.spawns) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const tile = map.terrain[(sp.y + dy) * map.width + (sp.x + dx)];
          assert.equal(isBuildableTerrain(tile), true, `Unbuildable spawn on ${meta.id}`);
        }
      }
    }

    // Verify every spawn has abundant walkable starter ore nearby
    for (let si = 0; si < map.spawns.length; si++) {
      const sp = map.spawns[si];
      let localOre = 0;
      for (let dy = -12; dy <= 12; dy++) {
        for (let dx = -12; dx <= 12; dx++) {
          const tx = sp.x + dx;
          const ty = sp.y + dy;
          if (tx >= 0 && ty >= 0 && tx < map.width && ty < map.height) {
            if (map.ore[ty * map.width + tx] > 0) localOre += 1;
          }
        }
      }
      assert.ok(localOre >= 10, `Spawn ${si} on ${meta.id} has too little nearby ore: ${localOre}`);
    }

    // Verify map has abundant ore/gem deposits
    let oreTiles = 0;
    for (let i = 0; i < map.ore.length; i++) {
      if (map.ore[i] > 0) oreTiles += 1;
    }
    assert.ok(oreTiles >= 60, `Map ${meta.id} has too few ore tiles: ${oreTiles}`);
  }
});

test('undefined or out-of-bounds terrain values are never walkable or buildable', () => {
  assert.equal(isWalkableTerrain(undefined as never), false);
  assert.equal(isBuildableTerrain(undefined as never), false);
  assert.equal(isWalkableTerrain(null as never), false);
  assert.equal(isBuildableTerrain(null as never), false);
});
