import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEffectiveTimeScale,
  FINISHER_TIME_SCALE,
  getComboStreakBonus,
  getDramaticHitEffect,
  predictLethalProjectileApproach,
} from './juice';
import { getTerrainHeight } from './physics';

test('getDramaticHitEffect triggers slight slow-mo/shake on body hits and strongest effects on headshot and winning KO', () => {
  const normal = getDramaticHitEffect({ isHead: false, isWinningHit: false, isHeavy: false });
  assert.equal(normal.active, false);
  assert.equal(normal.style, 'normal');
  assert.ok(normal.slowMoSec > 0.25 && normal.slowMoSec < 0.7);
  assert.ok(normal.slowMoScale > 0.4 && normal.slowMoScale < 0.8);
  assert.ok(normal.zoomBoost > 0.1 && normal.zoomBoost < 0.35);
  assert.ok(normal.shakeBoost >= 0.45);
  assert.equal(normal.comicLabel, '');

  const headshot = getDramaticHitEffect(
    { isHead: true, isWinningHit: false, isHeavy: false },
    () => 0.1
  );
  assert.equal(headshot.active, true);
  assert.equal(headshot.style, 'dramatic');
  assert.ok(headshot.slowMoSec > normal.slowMoSec);
  assert.ok(headshot.slowMoScale < normal.slowMoScale);
  assert.ok(headshot.zoomBoost > normal.zoomBoost);
  assert.ok(headshot.shakeBoost > normal.shakeBoost);
  assert.ok(headshot.burstCount >= 30);
  assert.equal(headshot.comicLabel, 'HEADSHOT!');

  const ko = getDramaticHitEffect(
    { isHead: false, isWinningHit: true, isHeavy: true },
    () => 0.0
  );
  assert.equal(ko.active, true);
  assert.equal(ko.style, 'ko');
  assert.ok(ko.hitstopSec >= 0.08 && ko.hitstopSec <= 0.12, `Expected 80-120ms KO hitstop, got ${ko.hitstopSec}`);
  assert.ok(ko.slowMoScale >= 0.25 && ko.slowMoScale <= 0.3, `Expected 0.25-0.3x KO slow-mo, got ${ko.slowMoScale}`);
  assert.ok(FINISHER_TIME_SCALE >= 0.25 && FINISHER_TIME_SCALE <= 0.3);
  assert.ok(ko.slowMoSec > headshot.slowMoSec);
  assert.ok(ko.zoomBoost > headshot.zoomBoost);
  assert.equal(ko.shakeBoost, 1.0);
  assert.equal(ko.comicLabel, 'ARRE RE!');
});

test('computeEffectiveTimeScale holds slow-mo at impact and eases smoothly back to 1.0', () => {
  assert.equal(computeEffectiveTimeScale(0, 1, 0.25), 1);
  assert.equal(computeEffectiveTimeScale(0.95, 1.0, 0.25), 0.25);
  const midRecovery = computeEffectiveTimeScale(0.26, 1.0, 0.25);
  assert.ok(midRecovery > 0.25 && midRecovery < 1.0, `Expected smooth ramp, got ${midRecovery}`);
  assert.equal(computeEffectiveTimeScale(0.0, 1.0, 0.25), 1);
});

test('predictLethalProjectileApproach detects close-range fatal trajectories and ignores non-lethal or missed shots', () => {
  const groundY = getTerrainHeight(2400, 'valley');
  const lowHpTarget = {
    x: 2400,
    y: groundY,
    hp: 20,
    knockOffset: 0,
    facing: -1 as const,
  };

  // Close-range direct shot with enough damage (normal body = 23 >= 20 HP)
  const fatal = predictLethalProjectileApproach({
    arrow: { x: 2150, y: groundY - 95, vx: 900, vy: 20, kind: 'normal' },
    target: lowHpTarget,
    wind: 0,
    arena: 'valley',
  });
  assert.equal(fatal.isLethal, true);
  assert.ok(fatal.totalDamage >= lowHpTarget.hp);

  // High HP target (normal body = 23 < 80 HP)
  const nonLethal = predictLethalProjectileApproach({
    arrow: { x: 2150, y: groundY - 95, vx: 900, vy: 20, kind: 'normal' },
    target: { ...lowHpTarget, hp: 80 },
    wind: 0,
    arena: 'valley',
  });
  assert.equal(nonLethal.isLethal, false);

  // Far away (> trigger range)
  const tooFar = predictLethalProjectileApproach({
    arrow: { x: 1200, y: groundY - 95, vx: 900, vy: 20, kind: 'normal' },
    target: lowHpTarget,
    wind: 0,
    arena: 'valley',
  });
  assert.equal(tooFar.isLethal, false);

  // Moving away from target
  const movingAway = predictLethalProjectileApproach({
    arrow: { x: 2150, y: groundY - 95, vx: -900, vy: 0, kind: 'normal' },
    target: lowHpTarget,
    wind: 0,
    arena: 'valley',
  });
  assert.equal(movingAway.isLethal, false);

  // Sailing high over opponent's head
  const miss = predictLethalProjectileApproach({
    arrow: { x: 2150, y: groundY - 340, vx: 900, vy: -200, kind: 'normal' },
    target: lowHpTarget,
    wind: 0,
    arena: 'valley',
  });
  assert.equal(miss.isLethal, false);
});

test('getComboStreakBonus returns accurate multipliers and banners for consecutive hit streaks', () => {
  assert.equal(getComboStreakBonus(0).multiplier, 1.0);
  assert.equal(getComboStreakBonus(1).multiplier, 1.0);
  assert.equal(getComboStreakBonus(1).label, '');

  const doubleHit = getComboStreakBonus(2);
  assert.equal(doubleHit.multiplier, 1.1);
  assert.equal(doubleHit.bonusPct, 10);
  assert.equal(doubleHit.label, 'DOUBLE HIT!');

  const onFire = getComboStreakBonus(3);
  assert.equal(onFire.multiplier, 1.2);
  assert.equal(onFire.bonusPct, 20);
  assert.equal(onFire.label, 'ON FIRE!');

  const unstoppable = getComboStreakBonus(4);
  assert.equal(unstoppable.multiplier, 1.2);
  assert.equal(unstoppable.bonusPct, 20);
  assert.equal(unstoppable.label, 'UNSTOPPABLE!');

  // Verify combo bonus pushes borderline damage into a lethal finisher prediction (normal body = 23, *1.2 = 28 >= 27)
  const groundY = getTerrainHeight(2400, 'valley');
  const borderlineTarget = { x: 2400, y: groundY, hp: 27, knockOffset: 0, facing: -1 as const };
  assert.equal(
    predictLethalProjectileApproach({
      arrow: { x: 2150, y: groundY - 95, vx: 900, vy: 20, kind: 'normal' },
      target: borderlineTarget,
      wind: 0,
      arena: 'valley',
      comboMultiplier: 1.0,
    }).isLethal,
    false
  );
  assert.equal(
    predictLethalProjectileApproach({
      arrow: { x: 2150, y: groundY - 95, vx: 900, vy: 20, kind: 'normal' },
      target: borderlineTarget,
      wind: 0,
      arena: 'valley',
      comboMultiplier: 1.2,
    }).isLethal,
    true
  );
});
