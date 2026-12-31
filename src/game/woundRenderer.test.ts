import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildJaggedTearPath,
  classifyDetailedWoundPart,
  MAX_WOUNDS_PER_FIGHTER,
  WoundRenderer,
} from './woundRenderer';

test('classifyDetailedWoundPart maps hits into all 6 anatomical zones', () => {
  assert.equal(classifyDetailedWoundPart('head', -150), 'head');
  assert.equal(classifyDetailedWoundPart('torso', -95), 'torso');
  assert.equal(classifyDetailedWoundPart('arm', -120), 'upperArm');
  assert.equal(classifyDetailedWoundPart('arm', -85), 'lowerArm');
  assert.equal(classifyDetailedWoundPart('leg', -45), 'upperLeg');
  assert.equal(classifyDetailedWoundPart('leg', -10), 'lowerLeg');
});

test('buildJaggedTearPath returns deterministic non-flickering polygon vertices', () => {
  const first = buildJaggedTearPath(12, -88, 16, 42, 12);
  const second = buildJaggedTearPath(12, -88, 16, 42, 12);
  const differentSeed = buildJaggedTearPath(12, -88, 16, 43, 12);

  assert.equal(first.length, 12);
  assert.deepEqual(first, second);
  assert.notDeepEqual(first, differentSeed);

  for (const v of first) {
    assert.ok(Number.isFinite(v.x));
    assert.ok(Number.isFinite(v.y));
    const dx = v.x - 12;
    const dy = v.y + 88;
    const dist = Math.hypot(dx, dy);
    assert.ok(dist > 8 && dist < 26, `Expected jagged vertex radius in bounds, got ${dist}`);
  }
});

test('addWound tracks exact offsets, scales headshots/fatalities, and caps per fighter', () => {
  const wr = new WoundRenderer();
  assert.equal(wr.hasWounds('jagu'), false);
  assert.equal(wr.getTotalWoundCount(), 0);

  const limbWound = wr.addWound({
    fighterId: 'jagu',
    bodyPart: 'leg',
    localX: 8,
    localY: -12,
    angle: 0.4,
  });
  assert.equal(limbWound.part, 'lowerLeg');
  assert.equal(limbWound.localX, 8);
  assert.equal(limbWound.localY, -12);
  assert.equal(limbWound.isHeadshot, false);
  assert.equal(limbWound.isFatality, false);

  const headWound = wr.addWound({
    fighterId: 'poonam',
    bodyPart: 'head',
    localX: -3,
    localY: -152,
    isHeadshot: true,
    angle: -0.2,
  });
  assert.equal(headWound.part, 'head');
  assert.equal(headWound.isHeadshot, true);
  assert.ok(headWound.radius > limbWound.radius);

  const fatalWound = wr.addWound({
    fighterId: 'poonam',
    bodyPart: 'torso',
    localX: 4,
    localY: -98,
    isFatality: true,
    isHeavy: true,
  });
  assert.equal(fatalWound.isFatality, true);
  assert.ok(fatalWound.radius > headWound.radius);

  for (let i = 0; i < MAX_WOUNDS_PER_FIGHTER + 4; i++) {
    wr.addWound({
      fighterId: 'jagu',
      bodyPart: 'torso',
      localX: i,
      localY: -90 - i,
    });
  }

  assert.equal(wr.getWounds('jagu').length, MAX_WOUNDS_PER_FIGHTER);
  assert.equal(wr.getWounds('jagu')[MAX_WOUNDS_PER_FIGHTER - 1].localX, MAX_WOUNDS_PER_FIGHTER + 3);
  assert.equal(wr.hasWounds('jagu'), true);
  assert.equal(wr.hasWounds('poonam'), true);
});

test('reset clears all wounds for both fighters', () => {
  const wr = new WoundRenderer();
  wr.addWound({ fighterId: 'jagu', bodyPart: 'head', localX: 0, localY: -150 });
  wr.addWound({ fighterId: 'poonam', bodyPart: 'arm', localX: 14, localY: -115 });
  assert.equal(wr.getTotalWoundCount(), 2);

  wr.reset();
  assert.equal(wr.getTotalWoundCount(), 0);
  assert.equal(wr.hasWounds('jagu'), false);
  assert.equal(wr.hasWounds('poonam'), false);
});

test('drawFighterWithWounds safely returns false in Node without document', () => {
  const wr = new WoundRenderer();
  wr.addWound({ fighterId: 'jagu', bodyPart: 'head', localX: 0, localY: -150 });
  let called = false;

  const result = wr.drawFighterWithWounds(
    {} as CanvasRenderingContext2D,
    'jagu',
    1,
    { x: -60, y: -180, w: 120, h: 185 },
    1.25,
    () => {
      called = true;
    }
  );

  assert.equal(result, false);
  assert.equal(called, false);
});
