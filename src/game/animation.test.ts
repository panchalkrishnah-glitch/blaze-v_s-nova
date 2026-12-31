import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAirborneStretch,
  computeBowTensionVibration,
  computeFighterPose,
  stepSquashSpring,
} from './animation';

test('computeBowTensionVibration stays still below full draw and vibrates near 100% power', () => {
  const idle = computeBowTensionVibration(1.0, false, 1.2);
  assert.equal(idle.tension, 0);
  assert.equal(idle.jitterX, 0);
  assert.equal(idle.jitterY, 0);

  const half = computeBowTensionVibration(0.5, true, 1.2);
  assert.equal(half.tension, 0);
  assert.equal(half.jitterX, 0);
  assert.ok(half.limbFlex > 0);

  const full = computeBowTensionVibration(1.0, true, 0.23);
  assert.ok(full.tension > 0.999 && full.tension <= 1);
  assert.ok(Math.hypot(full.jitterX, full.jitterY) > 0.2);
  assert.ok(full.limbFlex >= 6.4);
});

test('stepSquashSpring smoothly overshoots and settles back to (1,1)', () => {
  let s = { squashX: 1.28, squashY: 0.74, squashVelX: 0, squashVelY: 0 };
  let sawUnderOneX = false;
  for (let i = 0; i < 90; i++) {
    s = stepSquashSpring(s, 1 / 60);
    if (s.squashX < 0.99) sawUnderOneX = true;
  }
  assert.equal(sawUnderOneX, true, 'expected elastic overshoot past 1.0');
  assert.ok(Math.abs(s.squashX - 1) < 0.03);
  assert.ok(Math.abs(s.squashY - 1) < 0.03);
});

test('computeAirborneStretch preserves approximate volume during ragdoll flight', () => {
  const rest = computeAirborneStretch(400, false);
  assert.equal(rest.stretchX, 1);
  assert.equal(rest.stretchY, 1);

  const flying = computeAirborneStretch(-560, true);
  assert.ok(flying.stretchY > 1.1);
  assert.ok(flying.stretchX < 1);
  const area = flying.stretchX * flying.stretchX * flying.stretchY;
  assert.ok(Math.abs(area - 1) < 0.01);
});

test('computeFighterPose delivers distinct idle breathing, hit recoil, and victory cheer', () => {
  const hurt = computeFighterPose({
    expression: 'hurt',
    expressionTimer: 1.0,
    hitFlash: 0.1,
    recoil: 0,
    isDrawing: false,
    aimPower: 0.5,
    time: 0.5,
    breathPhase: 0,
  });
  assert.ok(hurt.headTilt < -0.15, 'hurt should tilt head backward');
  assert.ok(hurt.headOffsetX < -3, 'hurt should kick head back');

  const win = computeFighterPose({
    expression: 'victory',
    expressionTimer: 0,
    hitFlash: 0,
    recoil: 0,
    isDrawing: false,
    aimPower: 0.5,
    time: 0.25,
    breathPhase: 0,
  });
  assert.ok(win.bowRaise > 0.45, 'victory should raise bow arm in celebration');
  assert.ok(win.headOffsetY < -1, 'victory should bounce joyfully');

  const drawA = computeFighterPose({
    expression: 'idle',
    expressionTimer: 0,
    hitFlash: 0,
    recoil: 0,
    isDrawing: false,
    aimPower: 0.5,
    time: 0,
    breathPhase: 0,
  });
  const drawB = computeFighterPose({
    expression: 'idle',
    expressionTimer: 0,
    hitFlash: 0,
    recoil: 0,
    isDrawing: false,
    aimPower: 0.5,
    time: 0.61,
    breathPhase: 0,
  });
  assert.notEqual(drawA.breathScaleY, drawB.breathScaleY, 'idle breathing should subtly modulate torso scale');
});
