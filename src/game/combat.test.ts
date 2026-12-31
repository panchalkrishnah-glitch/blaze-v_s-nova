import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFighterWorldX,
  classifyBodyHitPart,
  computeArticulatedRagdollImpulse,
  computeHitKnockbackImpulse,
  JAGU_MIN_FIGHTER_X,
  POONAM_MAX_FIGHTER_X,
  RAGDOLL_SETTLE_DURATION,
  type ArticulatedRagdollResult,
  type RagdollStepResult,
  stepArticulatedRagdoll,
  stepRagdollKnockback,
  transformStuckArrowOffset,
} from './combat';

test('computeHitKnockbackImpulse launches target away from shooter with stronger headshot/KO force', () => {
  const normal = computeHitKnockbackImpulse(1, false, false, false);
  const head = computeHitKnockbackImpulse(1, true, false, false);
  const ko = computeHitKnockbackImpulse(-1, true, true, true);

  assert.ok(normal.vx > 0 && normal.vy === 0);
  assert.ok(head.vx > normal.vx);
  assert.ok(ko.vx < 0 && Math.abs(ko.vx) > Math.abs(head.vx));
});

test('stepRagdollKnockback slides backward with clamped recoil angle and recovers upright AT the new pushed-back position', () => {
  const imp = computeHitKnockbackImpulse(1, true, false, false);
  let state: RagdollStepResult = {
    knockOffset: 0,
    knockVel: imp.vx,
    ragdollY: 0,
    ragdollVy: 0,
    ragdollAngle: 0,
    ragdollAngVel: 0,
    ragdollTimer: 0,
    isKo: false,
    ragdollActive: true,
    bouncedOnGround: false,
    skiddingOnGround: false,
  };

  let maxSlide = 0;

  for (let i = 0; i < 90; i++) {
    const next = stepRagdollKnockback(state, 1 / 60);
    maxSlide = Math.max(maxSlide, Math.abs(next.knockOffset));
    assert.ok(Math.abs(next.ragdollAngle) <= 0.36, `Expected recoil angle clamped to [-20°, +20°], got ${next.ragdollAngle}`);
    state = next;
  }

  assert.ok(maxSlide >= 600 && maxSlide <= 1000, `Expected headshot slide 6m-10m (600-1000px), got ${maxSlide}`);

  // Step forward until fighter gets back up cleanly — position MUST stay pushed back permanently!
  for (let i = 0; i < 240; i++) {
    state = stepRagdollKnockback(state, 1 / 60);
  }
  assert.ok(
    state.knockOffset >= 600 && state.knockOffset <= 1000,
    `Expected permanent headshot offset 6m-10m, got ${state.knockOffset}`
  );
  assert.ok(Math.abs(state.ragdollAngle) < 0.03, `Expected upright angle, got ${state.ragdollAngle}`);
  assert.equal(state.ragdollActive, false, 'Expected settled fighter to stop ragdoll');

  // Check normal hit (2m-5m) and fatality KO (4-6+ char widths, >= 640px)
  const runSlide = (vx: number) => {
    let s: RagdollStepResult = {
      knockOffset: 0,
      knockVel: vx,
      ragdollY: 0,
      ragdollVy: 0,
      ragdollAngle: 0,
      ragdollAngVel: 0,
      ragdollTimer: 0,
      isKo: false,
      ragdollActive: true,
      bouncedOnGround: false,
      skiddingOnGround: false,
    };
    for (let i = 0; i < 240; i++) s = stepRagdollKnockback(s, 1 / 60);
    return Math.abs(s.knockOffset);
  };
  const normalSlide = runSlide(computeHitKnockbackImpulse(1, false, false, false).vx);
  const fatalitySlide = runSlide(computeHitKnockbackImpulse(1, false, false, true).vx);
  assert.ok(normalSlide >= 200 && normalSlide <= 500, `Expected normal hit 2m-5m (200-500px), got ${normalSlide}`);
  assert.ok(fatalitySlide >= 640, `Expected fatality KO >= 4 char widths (640px+), got ${fatalitySlide}`);
});

test('clampFighterWorldX keeps knocked-back fighters inside safe battlefield bounds', () => {
  assert.equal(clampFighterWorldX(-999), JAGU_MIN_FIGHTER_X);
  assert.equal(clampFighterWorldX(9999), POONAM_MAX_FIGHTER_X);
  assert.equal(clampFighterWorldX(600), 600);
});

test('classifyBodyHitPart accurately maps head, torso, arm, and leg impact regions', () => {
  const jagu = { x: 240, y: 616, facing: 1 as const, knockOffset: 0 };
  assert.equal(classifyBodyHitPart(jagu, 'head', 240, 434), 'head');
  assert.equal(classifyBodyHitPart(jagu, 'body', 240, 526), 'torso');
  assert.equal(classifyBodyHitPart(jagu, 'body', 274, 496), 'arm');
  assert.equal(classifyBodyHitPart(jagu, 'body', 242, 594), 'leg');
});

test('transformStuckArrowOffset rotates lodged arrow coordinates cleanly with ragdoll pivot', () => {
  const upright = transformStuckArrowOffset(0, -100, 0);
  assert.ok(Math.abs(upright.x) < 0.001);
  assert.ok(Math.abs(upright.y + 100) < 0.001);

  const sideways = transformStuckArrowOffset(0, -100, Math.PI / 2);
  assert.ok(Math.abs(sideways.x - 100) < 0.01);
  assert.ok(Math.abs(sideways.y) < 0.01);
});

test('stepArticulatedRagdoll launches airborne, bounces, waits 0.6s settled, and smoothly recovers upright', () => {
  const imp = computeArticulatedRagdollImpulse(1, true, false, false, 'head');
  assert.ok(imp.vx > 0 && imp.vy < 0 && imp.angVel > 0);

  let state: ArticulatedRagdollResult = {
    knockOffset: 0,
    knockVel: imp.vx,
    ragdollY: -4,
    ragdollVy: imp.vy,
    ragdollAngle: 0,
    ragdollAngVel: imp.angVel,
    ragdollTimer: 0,
    settleTimer: 0,
    recovering: false,
    limbSwing: 0,
    isKo: false,
    ragdollActive: true,
    bouncedOnGround: false,
    skiddingOnGround: false,
    recoveredNow: false,
  };

  let sawAirborne = false;
  let sawBounce = false;
  let sawRecovering = false;
  let sawRecovered = false;
  let sawSettleWait = false;

  for (let i = 0; i < 420; i++) {
    state = stepArticulatedRagdoll(state, 1 / 60, 0);
    if (state.ragdollY < -30) sawAirborne = true;
    if (state.bouncedOnGround) sawBounce = true;
    if (state.settleTimer > 0 && state.settleTimer < RAGDOLL_SETTLE_DURATION && !state.recovering) {
      sawSettleWait = true;
    }
    if (state.recovering) sawRecovering = true;
    if (state.recoveredNow) {
      sawRecovered = true;
      break;
    }
  }

  assert.equal(sawAirborne, true, 'expected fighter to fly airborne on hit');
  assert.equal(sawBounce, true, 'expected fighter to bounce on ground');
  assert.equal(sawSettleWait, true, 'expected fighter to wait 0.6s while settled');
  assert.equal(sawRecovering, true, 'expected fighter to lerp back upright');
  assert.equal(sawRecovered, true, 'expected fighter to finish standing recovery');
  assert.equal(state.ragdollAngle, 0);
  assert.equal(state.ragdollY, 0);
  assert.equal(state.ragdollActive, false);

  // KO fighter stays down instead of recovering upright
  let koState: ArticulatedRagdollResult = {
    knockOffset: 0,
    knockVel: 500,
    ragdollY: -4,
    ragdollVy: -420,
    ragdollAngle: 0,
    ragdollAngVel: 5,
    ragdollTimer: 0,
    settleTimer: 0,
    recovering: false,
    limbSwing: 0,
    isKo: true,
    ragdollActive: true,
    bouncedOnGround: false,
    skiddingOnGround: false,
    recoveredNow: false,
  };
  for (let i = 0; i < 300; i++) {
    koState = stepArticulatedRagdoll(koState, 1 / 60, 0);
  }
  assert.equal(koState.recovering, false);
  assert.equal(koState.recoveredNow, false);
  assert.ok(Math.abs(koState.ragdollAngle) > 1.0, 'expected KO fighter to remain slumped');

  // Steep uphill ground delta while moving slightly upward must still keep ragdollY <= 0 (never sink!)
  const uphill = stepArticulatedRagdoll(
    {
      knockOffset: 0,
      knockVel: 420,
      ragdollY: -2,
      ragdollVy: -12,
      ragdollAngle: 0.4,
      ragdollAngVel: 2,
      ragdollTimer: 0.1,
      settleTimer: 0,
      recovering: false,
      limbSwing: 0,
      isKo: false,
    },
    1 / 60,
    -24
  );
  assert.ok(uphill.ragdollY <= 0, `expected ragdollY <= 0 on uphill terrain, got ${uphill.ragdollY}`);
});
