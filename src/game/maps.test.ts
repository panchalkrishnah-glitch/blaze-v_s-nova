import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDeleteMap,
  deleteMapId,
  getVisibleArenas,
  parseDeletedMaps,
  resolveActiveArena,
} from './maps';
import {
  ARENA_ORDER,
  createFighter,
  getTerrainHeight,
  getTerrainSlope,
  getTerrainSlopeAngle,
  JAGU_SPAWN_X,
  POONAM_SPAWN_X,
  solveBotShot,
  TITLE_JAGU_X,
  TITLE_POONAM_X,
} from './physics';
import type { ArenaId } from './types';

test('all 5 arenas feature dramatic undulating hilly terrain with clear elevation relief', () => {
  assert.equal(ARENA_ORDER.length, 5);
  assert.ok(ARENA_ORDER.includes('bowmasters_pits'));
  assert.ok(!ARENA_ORDER.includes('mountain_road'));
  assert.ok(!ARENA_ORDER.includes('desert_dunes'));

  for (const arena of ARENA_ORDER) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (let x = JAGU_SPAWN_X + 180; x <= POONAM_SPAWN_X - 180; x += 60) {
      const y = getTerrainHeight(x, arena);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const relief = maxY - minY;
    assert.ok(relief >= 120, `Expected ${arena} terrain relief >= 120px, got ${relief.toFixed(1)}px`);

    // Title showcase positions must remain cleanly framed inside viewport bounds
    const titleJaguY = getTerrainHeight(TITLE_JAGU_X, arena);
    const titlePoonamY = getTerrainHeight(TITLE_POONAM_X, arena);
    assert.ok(titleJaguY >= 420 && titleJaguY <= 760, `${arena} title Jagu Y out of range: ${titleJaguY}`);
    assert.ok(titlePoonamY >= 420 && titlePoonamY <= 760, `${arena} title Poonam Y out of range: ${titlePoonamY}`);
  }
});

test('bowmasters_pits has twin high mounds flanking a deep central pit with flat spawn footing', () => {
  const westMound = getTerrainHeight(1650, 'bowmasters_pits');
  const centerPit = getTerrainHeight(2300, 'bowmasters_pits');
  const eastMound = getTerrainHeight(2950, 'bowmasters_pits');
  assert.ok(centerPit > westMound + 180, 'central pit should plunge deeply below west mound');
  assert.ok(centerPit > eastMound + 180, 'central pit should plunge deeply below east mound');

  const jaguY = getTerrainHeight(JAGU_SPAWN_X, 'bowmasters_pits');
  const poonamY = getTerrainHeight(POONAM_SPAWN_X, 'bowmasters_pits');
  assert.ok(Math.abs(jaguY - poonamY) < 4, 'spawn pads should stay level and matched');
});

test('mountain_road has towering central ridge between ravines and asymmetric cliff perches', () => {
  const westRavine = getTerrainHeight(1220, 'mountain_road');
  const centerRidge = getTerrainHeight(2240, 'mountain_road');
  const eastRavine = getTerrainHeight(3280, 'mountain_road');
  assert.ok(centerRidge < westRavine - 150, 'central ridge should rise well above west ravine');
  assert.ok(centerRidge < eastRavine - 150, 'central ridge should rise well above east ravine');

  const jaguY = getTerrainHeight(JAGU_SPAWN_X, 'mountain_road');
  const poonamY = getTerrainHeight(POONAM_SPAWN_X, 'mountain_road');
  assert.ok(poonamY < jaguY, 'Poonam should start on a higher cliff perch than Jagu on Mountain Road');
});

test('getTerrainSlope and getTerrainSlopeAngle reflect slope direction and stay clamped', () => {
  // Going from west ravine (low ground / higher Y) up toward center ridge (high ground / lower Y) => negative dy/dx
  const uphillSlope = getTerrainSlope(1850, 'mountain_road');
  assert.ok(uphillSlope < -0.1, `Expected negative slope climbing Mountain Road ridge, got ${uphillSlope}`);

  // Going from center ridge down into east ravine => positive dy/dx
  const downhillSlope = getTerrainSlope(2650, 'mountain_road');
  assert.ok(downhillSlope > 0.1, `Expected positive slope descending Mountain Road ridge, got ${downhillSlope}`);

  for (let x = 0; x <= 4600; x += 200) {
    const ang = getTerrainSlopeAngle(x, 'desert_dunes');
    assert.ok(ang >= -0.55 && ang <= 0.55);
  }
});

test('Poonam AI solver handles hilly Mountain Road and Desert Dunes accurately', () => {
  const midRng = () => 0.5;
  for (const arena of ['mountain_road', 'desert_dunes'] as ArenaId[]) {
    const jagu = createFighter('jagu', arena);
    const poonam = createFighter('poonam', arena);
    const sol = solveBotShot(poonam, jagu, 0, 'hard', 3, 'normal', midRng, arena);
    assert.ok(sol.predictedError < 80, `Expected ${arena} AI error < 80, got ${sol.predictedError}`);
  }
});

test('map deletion helpers enforce at least one remaining map and safely parse storage', () => {
  assert.deepEqual(parseDeletedMaps(null), []);
  assert.deepEqual(parseDeletedMaps('not-json'), []);
  assert.deepEqual(parseDeletedMaps('["unknown_map","bowmasters_pits","bowmasters_pits"]'), ['bowmasters_pits']);

  // Deleting all maps in corrupt storage falls back cleanly to empty deleted list
  assert.deepEqual(parseDeletedMaps(JSON.stringify(ARENA_ORDER)), []);

  // Delete all but one sequentially
  let deleted: ArenaId[] = [];
  for (let i = 0; i < ARENA_ORDER.length - 1; i++) {
    assert.equal(canDeleteMap(deleted, ARENA_ORDER[i]), true);
    deleted = deleteMapId(deleted, ARENA_ORDER[i]);
  }
  const lastMap = ARENA_ORDER[ARENA_ORDER.length - 1];
  assert.deepEqual(getVisibleArenas(deleted), [lastMap]);
  assert.equal(canDeleteMap(deleted, lastMap), false);
  // Attempting to delete the last remaining map is a no-op
  assert.deepEqual(deleteMapId(deleted, lastMap), deleted);

  // Active arena resolution switches automatically if current arena was deleted
  assert.equal(resolveActiveArena('valley', ['valley']), 'canyon');
  assert.equal(resolveActiveArena('bowmasters_pits', ['valley']), 'bowmasters_pits');
});
