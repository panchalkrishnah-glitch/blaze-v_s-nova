import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ExpressionSystem,
  getFaceAnchorLayout,
  NEAR_MISS_DURATION_SEC,
  NEAR_MISS_RADIUS_PX,
  pointToSegmentDistance,
} from './expressionSystem';

test('pointToSegmentDistance accurately measures closest arrow distance to head/torso', () => {
  assert.equal(pointToSegmentDistance(100, 50, 0, 0, 200, 0), 50);
  assert.equal(pointToSegmentDistance(0, 30, 0, 0, 200, 0), 30);
  assert.equal(Math.round(pointToSegmentDistance(230, 40, 0, 0, 200, 0)), 50);
});

test('near-miss triggers within 80px once per arrow and lasts 1.2s', () => {
  const es = new ExpressionSystem();

  // Outside 80px -> no trigger
  const far = es.checkAndTriggerNearMiss('jagu', {
    arrowId: 1,
    prevX: 200,
    prevY: 100,
    currX: 400,
    currY: 100,
    headX: 300,
    headY: 220,
    torsoX: 300,
    torsoY: 310,
    radius: NEAR_MISS_RADIUS_PX,
  });
  assert.equal(far, false);
  assert.equal(es.getState('jagu'), 'IDLE');

  // Inside 80px of head -> triggers NEAR_MISS
  const close = es.checkAndTriggerNearMiss('jagu', {
    arrowId: 2,
    prevX: 240,
    prevY: 165,
    currX: 360,
    currY: 165,
    headX: 300,
    headY: 220,
    torsoX: 300,
    torsoY: 310,
  });
  assert.equal(close, true);
  assert.equal(es.getState('jagu'), 'NEAR_MISS');

  // Same arrow ID cannot trigger a second time
  const dup = es.checkAndTriggerNearMiss('jagu', {
    arrowId: 2,
    prevX: 240,
    prevY: 170,
    currX: 360,
    currY: 170,
    headX: 300,
    headY: 220,
    torsoX: 300,
    torsoY: 310,
  });
  assert.equal(dup, false);

  // Remains NEAR_MISS during 1.2s window, then reverts to IDLE
  es.update('jagu', 0.8, { hp: 100, maxHp: 100, isAiming: false, isRagdoll: false });
  assert.equal(es.getState('jagu'), 'NEAR_MISS');

  es.update('jagu', NEAR_MISS_DURATION_SEC, { hp: 100, maxHp: 100, isAiming: false, isRagdoll: false });
  assert.equal(es.getState('jagu'), 'IDLE');
});

test('PAIN persists during ragdoll tumble and transitions to LOW_HP below 30% HP', () => {
  const es = new ExpressionSystem();
  es.triggerPain('poonam', 'tongue');
  assert.equal(es.getState('poonam'), 'PAIN');
  assert.equal(es.getEntry('poonam').hurtVariant, 'tongue');

  // Even after long delta while ragdolling, stay PAIN
  es.update('poonam', 2.0, { hp: 25, maxHp: 100, isAiming: false, isRagdoll: true });
  assert.equal(es.getState('poonam'), 'PAIN');

  // Once ragdoll finishes and timer elapses, HP < 30% transitions to LOW_HP
  es.update('poonam', 1.0, { hp: 25, maxHp: 100, isAiming: false, isRagdoll: false });
  assert.equal(es.getState('poonam'), 'LOW_HP');

  const stance = es.getStanceOffset('poonam', -1, 1.0);
  assert.ok(stance.hunchY > 0);
  assert.notEqual(stance.leanRad, 0);
});

test('AIMING, VICTORY, DEFEAT, and reset behave deterministically', () => {
  const es = new ExpressionSystem();
  es.update('jagu', 0.016, { hp: 100, maxHp: 100, isAiming: true, isRagdoll: false });
  assert.equal(es.getState('jagu'), 'AIMING');

  es.triggerVictory('jagu');
  es.triggerDefeat('poonam');
  assert.equal(es.getState('jagu'), 'VICTORY');
  assert.equal(es.getState('poonam'), 'DEFEAT');

  // Near-miss never overrides VICTORY or DEFEAT
  assert.equal(es.triggerNearMiss('jagu', 99), false);
  assert.equal(es.triggerNearMiss('poonam', 99), false);

  // Dead fighter automatically stays DEFEAT
  es.update('poonam', 0.5, { hp: 0, maxHp: 100, isAiming: true, isRagdoll: false });
  assert.equal(es.getState('poonam'), 'DEFEAT');

  es.reset();
  assert.equal(es.getState('jagu'), 'IDLE');
  assert.equal(es.getState('poonam'), 'IDLE');
});

test('getFaceAnchorLayout returns valid anchors for default sprites and custom photos', () => {
  const blaze = getFaceAnchorLayout('jagu', false);
  const nova = getFaceAnchorLayout('poonam', false);
  const custom = getFaceAnchorLayout('jagu', true, { x: -60, y: -232, w: 120, h: 232 });

  assert.equal(blaze.isCustomPhoto, false);
  assert.equal(nova.isCustomPhoto, false);
  assert.equal(custom.isCustomPhoto, true);
  assert.ok(blaze.frontEyeX > blaze.backEyeX);
  assert.ok(nova.frontEyeX > nova.backEyeX);
  assert.ok(custom.frontEyeX > custom.backEyeX);
  assert.ok(custom.mouthY > custom.frontEyeY);
});
