import assert from 'node:assert/strict';
import test from 'node:test';
import {
  easeOutCubic,
  RAGDOLL_RECOVERY_DURATION_SEC,
  RAGDOLL_SETTLE_DURATION_SEC,
  RagdollController,
  shortestAngleDelta,
} from './ragdollController';

test('easeOutCubic and shortestAngleDelta match expected math curves', () => {
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.ok(easeOutCubic(0.5) > 0.85, 'Ease-out cubic should progress quickly then ease smoothly');
  assert.ok(Math.abs(shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1) - 0.2) < 1e-6);
  assert.ok(Math.abs(shortestAngleDelta(-1.1, 0) - 1.1) < 1e-6);
});

test('RagdollController transitions STANDING -> RAGDOLL_FALLING -> RECOVERING -> STANDING cleanly', () => {
  const ctrl = new RagdollController();
  const groundAt = (x: number) => 600 + Math.sin(x * 0.004) * 35;
  const slopeAt = (x: number) => Math.cos(x * 0.004) * 35 * 0.004;

  ctrl.reset('poonam', 3200, groundAt(3200));
  assert.equal(ctrl.getState('poonam'), 'STANDING');

  // Arrow hits Nova's torso going right (+X)
  ctrl.triggerHit({
    fighterId: 'poonam',
    x: 3200,
    groundY: groundAt(3200),
    arrowVx: 900,
    arrowVy: 150,
    shooterFacing: 1,
    bodyPart: 'torso',
    isHead: false,
    isHeavy: false,
    isKo: false,
  });

  assert.equal(ctrl.getState('poonam'), 'RAGDOLL_FALLING');
  const startRt = ctrl.getRuntime('poonam');
  assert.ok(startRt.vx > 0, 'Should launch backward along arrow +X direction');
  assert.ok(startRt.vy < 0, 'Should launch with an upward-angled arc');

  let bounced = false;
  let enteredRecoveringAt: number | null = null;
  let recoveredAt: number | null = null;
  let restX = 0;

  const dt = 0.016;
  for (let step = 1; step <= 420; step++) {
    const t = step * dt;
    const out = ctrl.update('poonam', dt, {
      hp: 65,
      getTerrainHeight: groundAt,
      getTerrainSlope: slopeAt,
    });
    assert.ok(out.airOffsetY <= 0, `Fighter must never sink below ground (got ${out.airOffsetY})`);
    if (out.bouncedOnGround) bounced = true;
    if (out.startedRecoveringNow) {
      enteredRecoveringAt = t;
      restX = out.x;
    }
    if (out.recoveredNow) {
      recoveredAt = t;
      break;
    }
  }

  assert.equal(bounced, true, 'Fighter should bounce at least once on terrain');
  assert.ok(enteredRecoveringAt !== null, 'Fighter must settle for 600ms and enter RECOVERING');
  assert.ok(recoveredAt !== null, 'Fighter must complete recovery back to STANDING');

  const recoveryElapsed = recoveredAt! - enteredRecoveringAt!;
  assert.ok(
    Math.abs(recoveryElapsed - RAGDOLL_RECOVERY_DURATION_SEC) < 0.06,
    `Expected ~${RAGDOLL_RECOVERY_DURATION_SEC}s recovery, got ${recoveryElapsed.toFixed(3)}s`
  );

  const finalRt = ctrl.getRuntime('poonam');
  assert.equal(finalRt.state, 'STANDING');
  assert.equal(finalRt.angle, 0);
  assert.equal(finalRt.airOffsetY, 0);
  assert.ok(finalRt.x > 3200, 'Resting position should stay pushed back from spawn');
  assert.ok(Math.abs(finalRt.x - restX) < 0.5, 'Recovery must stand up at the resting X without teleporting');
  assert.ok(Math.abs(finalRt.groundY - groundAt(finalRt.x)) < 0.01);
});

test('settle detection enforces full 600ms still period and skips recovery on KO', () => {
  const ctrl = new RagdollController();
  ctrl.reset('jagu', 500, 600);
  ctrl.triggerHit({
    fighterId: 'jagu',
    x: 500,
    groundY: 600,
    arrowVx: -800,
    arrowVy: 100,
    shooterFacing: -1,
    bodyPart: 'head',
    isHead: true,
    isHeavy: false,
    isKo: true,
  });

  // Advance 5 seconds with hp = 0 -> must NEVER enter RECOVERING
  for (let i = 0; i < 300; i++) {
    const out = ctrl.update('jagu', 1 / 60, {
      hp: 0,
      getTerrainHeight: () => 600,
      getTerrainSlope: () => 0,
    });
    assert.notEqual(out.state, 'RECOVERING');
  }
  assert.equal(ctrl.getState('jagu'), 'RAGDOLL_FALLING');
  assert.equal(ctrl.isAnyNonKoActive(0, 100), false);
});

test('RagdollController clamps resting X inside map bounds and prevents sinking into pits', () => {
  const ctrl = new RagdollController();
  const minX = 100;
  const maxX = 4000;
  ctrl.reset('poonam', 3900, 600);
  ctrl.triggerHit({
    fighterId: 'poonam',
    x: 3900,
    groundY: 600,
    arrowVx: 1400,
    arrowVy: -200,
    shooterFacing: 1,
    bodyPart: 'head',
    isHead: true,
    isHeavy: true,
    isKo: false,
  });

  for (let i = 0; i < 200; i++) {
    const out = ctrl.update('poonam', 1 / 60, {
      hp: 40,
      getTerrainHeight: (x) => (x > 3920 ? 780 : 600), // sudden deep pit
      getTerrainSlope: () => 0,
      minX,
      maxX,
    });
    assert.ok(out.x >= minX && out.x <= maxX, `x=${out.x} must stay clamped inside bounds`);
    assert.ok(out.airOffsetY <= 0, 'Must never sink beneath pit floor');
  }
});

test('600ms settle duration constant matches specification', () => {
  assert.equal(RAGDOLL_SETTLE_DURATION_SEC, 0.6);
  assert.equal(RAGDOLL_RECOVERY_DURATION_SEC, 0.65);
});
