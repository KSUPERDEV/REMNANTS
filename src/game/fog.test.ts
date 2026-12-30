import test from 'node:test';
import assert from 'node:assert/strict';
import { createFogGrid, getFogState, updateFogGrid } from './fog';

test('fog grid starts completely unexplored (0) and clamps out-of-bounds to 0', () => {
  const grid = createFogGrid(10, 10);
  assert.equal(grid.length, 100);
  assert.equal(getFogState(grid, 10, 10, 0, 0), 0);
  assert.equal(getFogState(grid, 10, 10, 5, 5), 0);
  assert.equal(getFogState(grid, 10, 10, -1, 5), 0);
  assert.equal(getFogState(grid, 10, 10, 10, 5), 0);
});

test('revealing a vision source marks nearby tiles visible (2) and demotes them to explored (1) when moved away', () => {
  const grid = createFogGrid(20, 20);
  updateFogGrid(grid, 20, 20, [{ x: 4, y: 4, radius: 3 }], false);

  assert.equal(getFogState(grid, 20, 20, 4, 4), 2);
  assert.equal(getFogState(grid, 20, 20, 18, 18), 0);

  // Move source far away: previous tiles become dim explored (1), new area becomes visible (2)
  updateFogGrid(grid, 20, 20, [{ x: 16, y: 16, radius: 3 }], false);
  assert.equal(getFogState(grid, 20, 20, 4, 4), 1);
  assert.equal(getFogState(grid, 20, 20, 16, 16), 2);
  assert.equal(getFogState(grid, 20, 20, 10, 2), 0);
});

test('revealAll marks the entire map visible (2)', () => {
  const grid = createFogGrid(12, 12);
  updateFogGrid(grid, 12, 12, [], true);
  assert.equal(getFogState(grid, 12, 12, 0, 0), 2);
  assert.equal(getFogState(grid, 12, 12, 11, 11), 2);
});
