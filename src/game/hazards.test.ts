import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyTornadoInfluence,
  checkArrowGeyserInteraction,
  checkArrowHitCrate,
  createArenaHazards,
  GEYSER_UPWARD_DEFLECT_VY,
  igniteArrowFromGeyser,
  rollRooftopGustWind,
  shatterWoodCrate,
  stepArenaHazards,
} from './hazards';
import type { ArrowEntity } from './types';

function makeArrow(overrides: Partial<ArrowEntity> = {}): ArrowEntity {
  return {
    id: 1,
    owner: 'jagu',
    kind: 'normal',
    x: 0,
    y: 0,
    vx: 600,
    vy: 20,
    angle: 0,
    active: true,
    stuck: false,
    stuckTimer: 0,
    stuckTarget: null,
    stuckOffsetX: 0,
    stuckOffsetY: 0,
    trail: [],
    hitReported: false,
    hasDealtDamage: false,
    age: 0.4,
    isPrimary: true,
    ...overrides,
  };
}

test('Neon Volcano lava geysers cycle states and ignite + deflect arrows upward once per geyser', () => {
  const hazards = createArenaHazards('neon_volcano');
  assert.equal(hazards.geysers.length, 2);

  // Advance to make sure first geyser enters warning then erupting
  const g = hazards.geysers[0];
  g.phase = g.warningStart + 0.1;
  stepArenaHazards(hazards, 0.05);
  assert.equal(g.state, 'warning');

  g.phase = g.eruptStart + 0.6;
  stepArenaHazards(hazards, 0.05);
  assert.equal(g.state, 'erupting');
  assert.ok(g.currentHeight > 150);

  const arrow = makeArrow({ x: g.x - 10, y: g.baseY - 110, vy: 15 });
  const hit = checkArrowGeyserInteraction(g.x - 50, g.baseY - 110, g.x + 20, g.baseY - 110, arrow, hazards.geysers);
  assert.equal(hit.hit, true);
  assert.equal(hit.geyser?.id, g.id);

  igniteArrowFromGeyser(arrow, g.id);
  assert.equal(arrow.ignitedByGeyser, true);
  assert.equal(arrow.vy, 15 - GEYSER_UPWARD_DEFLECT_VY);

  // Same geyser does not re-trigger on the same arrow
  const second = checkArrowGeyserInteraction(g.x - 20, g.baseY - 110, g.x + 40, g.baseY - 110, arrow, hazards.geysers);
  assert.equal(second.hit, false);
});

test('Desert Dunes mini sand tornado drifts across center and lifts + curves arrows', () => {
  const hazards = createArenaHazards('desert_dunes');
  assert.ok(hazards.tornado);
  const t = hazards.tornado;
  const startX = t.x;

  stepArenaHazards(hazards, 1.2);
  assert.notEqual(t.x, startX);
  assert.ok(Math.abs(t.x - t.baseX) <= t.driftRange + 1);

  const arrow = makeArrow({ x: t.x, y: t.y - 120, vx: 500, vy: 10 });
  const first = applyTornadoInfluence(arrow, t, 1 / 60);
  assert.equal(first.inside, true);
  assert.equal(first.justEntered, true);
  assert.ok(arrow.vy < 10, 'tornado should lift arrow upward');

  const second = applyTornadoInfluence(arrow, t, 1 / 60);
  assert.equal(second.inside, true);
  assert.equal(second.justEntered, false);
});

test('Bright Rooftop wooden crates block shots, shatter into debris, and stop blocking once broken', () => {
  const hazards = createArenaHazards('valley');
  assert.equal(hazards.crates.length, 5);
  const target = hazards.crates[0];
  const midY = target.y + target.h * 0.5;

  const hit = checkArrowHitCrate(target.x - 30, midY, target.x + 20, midY, hazards.crates);
  assert.equal(hit.hit, true);
  assert.equal(hit.crate?.id, target.id);

  const debris = shatterWoodCrate(target, 700, -40, () => 0.45);
  assert.equal(target.intact, false);
  assert.ok(debris.length >= 10);

  hazards.crateDebris.push(...debris);
  const prevY = hazards.crateDebris[0].y;
  stepArenaHazards(hazards, 0.1);
  assert.notEqual(hazards.crateDebris[0].y, prevY);

  const hitAfter = checkArrowHitCrate(target.x - 30, midY, target.x + 20, midY, hazards.crates);
  assert.equal(hitAfter.hit, false);
});

test('Bright Rooftop wind gust reverses wind direction and produces a gust telegraph', () => {
  const r1 = rollRooftopGustWind(8, 16, () => 0.5);
  assert.ok(r1.wind < 0, 'positive wind should reverse to negative');
  assert.equal(r1.gust.dir, -1);
  assert.ok(r1.gust.timer > 0);

  const r2 = rollRooftopGustWind(r1.wind, 16, () => 0.5);
  assert.ok(r2.wind > 0, 'negative wind should reverse back to positive');
  assert.equal(r2.gust.dir, 1);
});
