import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkArrowHitParachuteCrate,
  computeBuffedDamage,
  createParachuteCrate,
  PARACHUTE_GROUND_LIFE_SEC,
  pickParachuteDropX,
  rollParachuteIntervalTurns,
  rollParachuteReward,
  stepParachuteCrates,
} from './parachuteCrates';
import { getTerrainHeight } from './physics';

test('parachute crate spawn interval is strictly 2 or 3 turns and rewards cover all three bonuses', () => {
  assert.equal(rollParachuteIntervalTurns(() => 0.1), 2);
  assert.equal(rollParachuteIntervalTurns(() => 0.9), 3);

  assert.equal(rollParachuteReward(() => 0.05), 'heal');
  assert.equal(rollParachuteReward(() => 0.5), 'shield');
  assert.equal(rollParachuteReward(() => 0.95), 'double_dmg');
});

test('pickParachuteDropX places crate strictly between the two players', () => {
  const xLow = pickParachuteDropX(600, 3800, () => 0);
  const xHigh = pickParachuteDropX(600, 3800, () => 1);
  assert.ok(xLow > 600 && xLow < 3800);
  assert.ok(xHigh > 600 && xHigh < 3800);
  assert.ok(xLow < xHigh);
});

test('parachute crate drifts down slowly, lands on terrain, and expires after ground lifetime', () => {
  const crate = createParachuteCrate(1, 2000, 120, 'shield', () => 0.5);
  const startY = crate.y;

  let list = stepParachuteCrates([crate], 6, 'valley', 0.08);
  assert.equal(list.length, 1);
  assert.ok(list[0].y > startY);
  assert.equal(list[0].landed, false);

  const groundY = getTerrainHeight(crate.x, 'valley');
  crate.y = groundY - crate.h * 0.5 - 2;
  list = stepParachuteCrates(list, 0, 'valley', 0.1);
  list = stepParachuteCrates(list, 0, 'valley', 0.1);
  assert.equal(list[0].landed, true);

  crate.groundLife = 0.05;
  list = stepParachuteCrates(list, 0, 'valley', 0.1);
  assert.equal(list.length, 0);
  assert.ok(PARACHUTE_GROUND_LIFE_SEC > 0);
});

test('checkArrowHitParachuteCrate detects hits on alive crates and ignores shattered ones', () => {
  const crate = createParachuteCrate(2, 1800, 320, 'double_dmg', () => 0.5);
  const hit = checkArrowHitParachuteCrate(1750, 320, 1810, 320, [crate]);
  assert.equal(hit.hit, true);
  assert.equal(hit.crate?.id, 2);

  crate.alive = false;
  crate.shatterTimer = 0.3;
  const miss = checkArrowHitParachuteCrate(1750, 320, 1810, 320, [crate]);
  assert.equal(miss.hit, false);
});

test('computeBuffedDamage applies 2X DMG and 50% SHIELD mitigation accurately', () => {
  assert.equal(computeBuffedDamage(30, false, false), 30);
  assert.equal(computeBuffedDamage(30, true, false), 60);
  assert.equal(computeBuffedDamage(30, false, true), 15);
  assert.equal(computeBuffedDamage(30, true, true), 30);
  assert.equal(computeBuffedDamage(1, false, true), 1);
});
