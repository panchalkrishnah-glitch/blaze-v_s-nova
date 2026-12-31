import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BLOOD_COLOR_BRIGHT,
  BLOOD_COLOR_DARK,
  BloodSystem,
  FATALITY_FOUNTAIN_DURATION,
  MAX_TERRAIN_DECALS,
} from './bloodSystem';

test('spawnImpactBurst emits 25-40 droplets strictly in #d90429 / #8d0801 aligned with velocity vector', () => {
  const sys = new BloodSystem(() => 0.42);
  const count = sys.spawnImpactBurst({
    x: 400,
    y: 300,
    vx: 500,
    vy: 0,
    isHead: false,
    isKo: false,
  });

  assert.ok(count >= 25 && count <= 40, `Expected 25-40 droplets, got ${count}`);
  assert.equal(sys.dropletCount, count);

  const droplets = sys.getDroplets();
  for (const d of droplets) {
    assert.ok(
      d.color === BLOOD_COLOR_BRIGHT || d.color === BLOOD_COLOR_DARK,
      `Unexpected blood color: ${d.color}`
    );
    // Fired right (+X), so cone-aligned droplets must travel in +X direction
    assert.ok(d.vx > 0, `Expected droplet vx > 0 along +X arrow direction, got ${d.vx}`);
  }

  // Lethal burst stays capped at 40
  const sysKo = new BloodSystem(() => 0.85);
  const koCount = sysKo.spawnImpactBurst({
    x: 400,
    y: 300,
    vx: -400,
    vy: 50,
    isKo: true,
    count: 99,
  });
  assert.equal(koCount, 40);
  for (const d of sysKo.getDroplets()) {
    assert.ok(d.vx < 0, `Expected droplet vx < 0 along -X arrow direction, got ${d.vx}`);
  }
});

test('terrain impact converts droplets into slope-aligned flat decals capped strictly at 300', () => {
  const sys = new BloodSystem(() => 0.5);
  const groundY = 500;
  const slope = 0.34;
  const ctx = {
    getTerrainHeight: () => groundY,
    getTerrainSlopeAngle: () => slope,
    getWoundWorldPos: () => ({ x: 100, y: 400 }),
  };

  for (let i = 0; i < 12; i++) {
    sys.spawnImpactBurst({ x: 200 + i * 10, y: groundY - 2, vx: 120, vy: 260, count: 35 });
    // Advance enough for all droplets to strike ground
    for (let s = 0; s < 10; s++) {
      sys.update(0.05, ctx);
    }
  }

  assert.equal(sys.decalCount, MAX_TERRAIN_DECALS);
  const decals = sys.getDecals();
  assert.equal(decals.length, 300);
  for (const d of decals) {
    assert.equal(d.slopeAngle, slope);
    assert.ok(d.radiusX > d.radiusY, 'Terrain blood decals should be flat stretched ellipses');
    assert.ok(d.color === BLOOD_COLOR_BRIGHT || d.color === BLOOD_COLOR_DARK);
  }
});

test('addBodyStain records local offset and grows smoothly over time', () => {
  const sys = new BloodSystem(() => 0.25);
  sys.addBodyStain({
    fighterId: 'poonam',
    localX: 12,
    localY: -98,
    targetRadius: 12,
    angle: 0.4,
  });

  const before = sys.getBodyStains('poonam')[0];
  assert.ok(before);
  assert.equal(before.localX, 12);
  assert.equal(before.localY, -98);
  const startRadius = before.radius;
  assert.ok(startRadius < 12);

  const ctx = {
    getTerrainHeight: () => 900,
    getTerrainSlopeAngle: () => 0,
    getWoundWorldPos: () => ({ x: 12, y: -98 }),
  };
  for (let i = 0; i < 20; i++) {
    sys.update(0.05, ctx);
  }

  const after = sys.getBodyStains('poonam')[0];
  assert.ok(after.radius > startRadius);
  assert.equal(after.radius, 12);
});

test('emitBleedingTrail drips droplets from wound while fighter moves in ragdoll', () => {
  const sys = new BloodSystem(() => 0.3);
  sys.addBodyStain({
    fighterId: 'jagu',
    localX: 4,
    localY: -80,
    targetRadius: 10,
  });

  const getWound = () => ({ x: 320, y: 410 });
  sys.emitBleedingTrail('jagu', 0.05, 0, false, getWound);
  assert.equal(sys.dropletCount, 0, 'Should not drip while stationary on ground');

  sys.emitBleedingTrail('jagu', 0.05, 380, true, getWound);
  assert.ok(sys.dropletCount > 0, 'Should emit bleeding trail droplets while airborne in knockback');
  assert.equal(sys.getDroplets()[0].kind, 'trail');
});

test('emitWoundDrips continuously drips crimson droplets from active wounds even when standing', () => {
  const sys = new BloodSystem(() => 0.4);
  sys.addBodyStain({
    fighterId: 'poonam',
    localX: 6,
    localY: -96,
    targetRadius: 10,
  });

  const getWound = () => ({ x: 900, y: 420 });
  sys.emitWoundDrips('poonam', 0.016, getWound);
  assert.ok(sys.dropletCount > 0, 'Should immediately drip from active wound while standing');
  const firstColor = sys.getDroplets()[0].color;
  assert.ok(firstColor === '#d90429' || firstColor === '#8d0801');
});

test('startFatalityFountain emits arcing droplets for 2.5s then stops cleanly', () => {
  const sys = new BloodSystem(() => 0.5);
  sys.startFatalityFountain({
    fighterId: 'poonam',
    localX: 0,
    localY: -95,
    facing: 1,
    duration: FATALITY_FOUNTAIN_DURATION,
  });

  assert.equal(sys.hasActiveFountain('poonam'), true);
  const ctx = {
    getTerrainHeight: () => 950,
    getTerrainSlopeAngle: () => 0,
    getWoundWorldPos: () => ({ x: 500, y: 350 }),
  };

  for (let i = 0; i < 10; i++) {
    sys.update(0.05, ctx);
  }
  assert.ok(sys.dropletCount > 0);
  assert.equal(sys.hasActiveFountain('poonam'), true);

  // Advance past 2.5 seconds total
  for (let i = 0; i < 50; i++) {
    sys.update(0.05, ctx);
  }
  assert.equal(sys.hasActiveFountain('poonam'), false);
  assert.equal(sys.fountainCount, 0);
});

test('reset clears droplets, decals, body stains, and fatality fountains', () => {
  const sys = new BloodSystem(() => 0.5);
  sys.spawnImpactBurst({ x: 100, y: 100, vx: 200, vy: 0 });
  sys.addBodyStain({ fighterId: 'jagu', localX: 0, localY: -50, targetRadius: 10 });
  sys.startFatalityFountain({ fighterId: 'jagu', localX: 0, localY: -50, facing: 1 });
  sys.update(0.5, {
    getTerrainHeight: () => 120,
    getTerrainSlopeAngle: () => 0,
    getWoundWorldPos: () => ({ x: 100, y: 100 }),
  });

  sys.reset();
  assert.equal(sys.dropletCount, 0);
  assert.equal(sys.decalCount, 0);
  assert.equal(sys.fountainCount, 0);
  assert.equal(sys.getBodyStains('jagu').length, 0);
  assert.equal(sys.getBodyStains('poonam').length, 0);
});
