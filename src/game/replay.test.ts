import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatBestShotSummary,
  sampleReplayCameraPath,
  shouldReplaceBestShot,
  type BestShotRecord,
} from './replay';

function makeShot(overrides: Partial<BestShotRecord> = {}): BestShotRecord {
  return {
    shooterId: 'jagu',
    targetId: 'poonam',
    startX: 520,
    startY: 720,
    targetX: 3900,
    targetY: 720,
    facing: 1,
    aimAngle: 0.72,
    aimPower: 0.85,
    wind: 4,
    kind: 'normal',
    weaponName: 'Bow',
    arrowOrigin: { x: 560, y: 610 },
    vx: 620,
    vy: -540,
    impactX: 3890,
    impactY: 640,
    zone: 'body',
    bodyPart: 'torso',
    damage: 35,
    isKo: false,
    isHeadshot: false,
    cameraPath: [
      { t: 0, x: 540, y: 580, zoom: 0.92 },
      { t: 1, x: 2200, y: 420, zoom: 0.88 },
      { t: 2, x: 3890, y: 610, zoom: 1.45 },
    ],
    flightDuration: 2,
    ...overrides,
  };
}

test('shouldReplaceBestShot prefers KO shot, then highest damage, then headshot tie-breaker', () => {
  const first = makeShot({ damage: 32 });
  assert.equal(shouldReplaceBestShot(null, first), true);
  assert.equal(shouldReplaceBestShot(first, makeShot({ damage: 0 })), false);

  const bigger = makeShot({ damage: 55 });
  assert.equal(shouldReplaceBestShot(first, bigger), true);
  assert.equal(shouldReplaceBestShot(bigger, makeShot({ damage: 40 })), false);

  const tieHeadshot = makeShot({ damage: 55, isHeadshot: true, zone: 'head', bodyPart: 'head' });
  assert.equal(shouldReplaceBestShot(bigger, tieHeadshot), true);

  const koShot = makeShot({ damage: 18, isKo: true });
  assert.equal(shouldReplaceBestShot(tieHeadshot, koShot), true);
  assert.equal(shouldReplaceBestShot(koShot, makeShot({ damage: 99, isKo: false })), false);
});

test('sampleReplayCameraPath smoothly interpolates recorded camera coordinates and zoom', () => {
  const shot = makeShot();
  const fallback = { x: 1000, y: 500, zoom: 1 };

  const start = sampleReplayCameraPath(shot.cameraPath, 0, fallback);
  assert.equal(start.x, 540);
  assert.equal(start.zoom, 0.92);

  const mid = sampleReplayCameraPath(shot.cameraPath, 0.5, fallback);
  assert.equal(mid.x, (540 + 2200) * 0.5);
  assert.ok(mid.y < 580 && mid.y > 420);

  const end = sampleReplayCameraPath(shot.cameraPath, 5, fallback);
  assert.equal(end.x, 3890);
  assert.equal(end.zoom, 1.45);

  const empty = sampleReplayCameraPath([], 0.5, fallback);
  assert.deepEqual(empty, fallback);
});

test('formatBestShotSummary produces concise readable label', () => {
  assert.equal(formatBestShotSummary(null), '');
  assert.equal(formatBestShotSummary(makeShot({ damage: 42, isHeadshot: true })), 'Headshot · 42 DMG');
  assert.equal(formatBestShotSummary(makeShot({ damage: 28, isKo: true })), 'KO Shot · 28 DMG');
});
