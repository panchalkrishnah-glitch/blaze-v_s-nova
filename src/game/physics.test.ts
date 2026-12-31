import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDamage,
  applyHeal,
  calculateArrowDamage,
  checkArrowHitBalloon,
  checkArrowHitFighter,
  checkArrowHitObstacle,
  checkWinner,
  computeFinalScore,
  computeSlingshotAim,
  createFighter,
  FIXED_DT,
  getArenaMeta,
  getArenaObstacles,
  getFighterBowOrigin,
  getFighterFootOffsetY,
  getFighterHitboxes,
  getLaunchVelocity,
  getTerrainHeight,
  FIGHTER_GRASS_OFFSET_Y,
  FIGHTER_HEAD_CENTER_Y,
  FIGHTER_HEAD_HEIGHT,
  FIGHTER_LEG_HEIGHT,
  FIGHTER_PLATFORM_OFFSET_Y,
  FIGHTER_SHOULDER_X,
  FIGHTER_SHOULDER_Y,
  FIGHTER_SPRITE_HEIGHT,
  FIGHTER_TORSO_CENTER_Y,
  FIGHTER_TORSO_HEIGHT,
  predictTrajectory,
  rollWind,
  setActiveMatchTerrain,
  solveBotShot,
  stepArrowPhysics,
} from './physics';

test('predictTrajectory matches exact stepArrowPhysics simulation', () => {
  const jagu = createFighter('jagu');
  const origin = getFighterBowOrigin(jagu);
  const angle = 0.65;
  const power = 0.72;
  const wind = 8;

  const preview = predictTrajectory(origin, jagu.facing, angle, power, wind, 'normal', 25);
  assert.ok(preview.length > 5);

  const vel = getLaunchVelocity(jagu.facing, angle, power);
  let state = { x: origin.x, y: origin.y, vx: vel.x, vy: vel.y, angle: Math.atan2(vel.y, vel.x) };

  const subSteps = 2;
  const stepDt = FIXED_DT / subSteps;
  for (let i = 1; i <= 3 * 5; i++) {
    for (let s = 0; s < subSteps; s++) {
      state = stepArrowPhysics(state, wind, 'normal', stepDt);
    }
  }
  const fifthDot = preview[5];
  assert.ok(Math.abs(state.x - fifthDot.x) < 0.001);
  assert.ok(Math.abs(state.y - fifthDot.y) < 0.001);
});

test('wind shifts arrow horizontal landing position monotonically', () => {
  const poonam = createFighter('poonam');
  const origin = getFighterBowOrigin(poonam);
  const headwind = predictTrajectory(origin, poonam.facing, 0.45, 0.5, -14, 'normal', 90);
  const calm = predictTrajectory(origin, poonam.facing, 0.45, 0.5, 0, 'normal', 90);
  const tailwind = predictTrajectory(origin, poonam.facing, 0.45, 0.5, 14, 'normal', 90);

  const lastHead = headwind[headwind.length - 1];
  const lastCalm = calm[calm.length - 1];
  const lastTail = tailwind[tailwind.length - 1];

  assert.ok(lastTail.x > lastCalm.x, 'tailwind should carry arrow farther right');
  assert.ok(lastCalm.x > lastHead.x, 'headwind should shorten arrow range');
});

test('heavy arrow resists wind more than normal arrow', () => {
  const jagu = createFighter('jagu');
  const origin = getFighterBowOrigin(jagu);
  const normalCalm = predictTrajectory(origin, 1, 0.45, 0.72, 0, 'normal', 20);
  const normalWind = predictTrajectory(origin, 1, 0.45, 0.72, 16, 'normal', 20);
  const heavyCalm = predictTrajectory(origin, 1, 0.45, 0.72, 0, 'heavy', 20);
  const heavyWind = predictTrajectory(origin, 1, 0.45, 0.72, 16, 'heavy', 20);

  const idx = Math.min(normalCalm.length - 1, normalWind.length - 1, heavyCalm.length - 1, heavyWind.length - 1);
  const normalDrift = Math.abs(normalWind[idx].x - normalCalm[idx].x);
  const heavyDrift = Math.abs(heavyWind[idx].x - heavyCalm[idx].x);
  assert.ok(heavyDrift < normalDrift, 'heavy arrow should drift less under identical wind');
});

test('collision distinguishes headshots, body hits, and misses', () => {
  const poonam = createFighter('poonam');
  const headHit = checkArrowHitFighter(poonam.x - 20, poonam.y - 174, poonam.x + 5, poonam.y - 174, poonam, 'normal');
  assert.equal(headHit.hit, true);
  assert.equal(headHit.zone, 'head');
  assert.ok(headHit.damage > calculateArrowDamage('normal', 'body').damage);

  const bodyHit = checkArrowHitFighter(poonam.x - 20, poonam.y - 86, poonam.x, poonam.y - 86, poonam, 'fire');
  assert.equal(bodyHit.hit, true);
  assert.equal(bodyHit.zone, 'body');
  assert.ok(bodyHit.burnBonus > 0);

  const miss = checkArrowHitFighter(poonam.x - 80, poonam.y - 260, poonam.x, poonam.y - 260, poonam, 'normal');
  assert.equal(miss.hit, false);
  assert.equal(miss.zone, 'none');
});

test('balloon hit test detects flying arrow sweep', () => {
  assert.equal(checkArrowHitBalloon(500, 350, 700, 350, 600, 360, 28), true);
  assert.equal(checkArrowHitBalloon(500, 350, 700, 350, 600, 500, 28), false);
});

test('Poonam AI solver hits Jagu accurately in calm and windy conditions', () => {
  const jagu = createFighter('jagu');
  const poonam = createFighter('poonam');
  const zeroRng = () => 0.5; // zero jitter to test solver accuracy

  for (const wind of [-15, 0, 15]) {
    const sol = solveBotShot(poonam, jagu, wind, 'pro', 3, 'normal', zeroRng);
    assert.ok(sol.predictedError < 55, `Expected AI error < 55 at wind=${wind}, got ${sol.predictedError}`);
  }
});

test('power-up heal, damage clamping, and winner determination', () => {
  assert.equal(applyHeal(85, 100, 26), 100);
  assert.equal(applyHeal(40, 100, 26), 66);
  assert.equal(applyDamage(12, 40), 0);
  assert.equal(checkWinner(10, 0), 'jagu');
  assert.equal(checkWinner(0, 25), 'poonam');
  assert.equal(checkWinner(20, 25), null);
});

test('wind generator stays in range and shifts noticeably from previous wind', () => {
  let prev = 5;
  for (let i = 0; i < 12; i++) {
    const next = rollWind(prev, () => 0.65);
    assert.ok(next >= -18 && next <= 18);
    assert.ok(Math.abs(next - prev) >= 3);
    prev = next;
  }
});

test('slingshot drag aims opposite pull vector and terrain is smooth', () => {
  const aim = computeSlingshotAim({ x: 300, y: 400 }, { x: 180, y: 480 }, 1);
  assert.ok(aim !== null);
  assert.ok(aim.angleRad > 0.3 && aim.angleRad < 1.0);
  assert.ok(aim.power > 0.5 && aim.power <= 1.0);

  const tiny = computeSlingshotAim({ x: 300, y: 400 }, { x: 304, y: 402 }, 1);
  assert.equal(tiny, null);

  assert.ok(getTerrainHeight(2300) > getTerrainHeight(300), 'valley center should dip below archer hills');
  const score = computeFinalScore({ winner: 'jagu', damageDealt: 100, headshots: 2, balloonsPopped: 1, hpRemaining: 60, rounds: 4 });
  assert.ok(score > 800);
});

test('arena obstacles, wind limits, and segment collision behave accurately', () => {
  assert.equal(getArenaObstacles('valley').length, 0);
  const canyonObs = getArenaObstacles('canyon');
  const fortObs = getArenaObstacles('fortress');
  assert.equal(canyonObs.length, 1);
  assert.equal(canyonObs[0].kind, 'pillar');
  assert.equal(fortObs.length, 1);
  assert.equal(fortObs[0].kind, 'wall');

  const pillar = canyonObs[0];
  const hit = checkArrowHitObstacle(
    pillar.x - 40,
    pillar.y + 40,
    pillar.x + pillar.w + 40,
    pillar.y + 40,
    canyonObs
  );
  assert.equal(hit.hit, true);
  assert.equal(hit.obstacle?.id, pillar.id);

  const highMiss = checkArrowHitObstacle(
    pillar.x - 40,
    pillar.y - 60,
    pillar.x + pillar.w + 40,
    pillar.y - 60,
    canyonObs
  );
  assert.equal(highMiss.hit, false);

  const maxCanyonWind = getArenaMeta('canyon').maxWind;
  assert.ok(maxCanyonWind > getArenaMeta('valley').maxWind);
  for (let i = 0; i < 10; i++) {
    const w = rollWind(i % 2 === 0 ? 10 : -10, () => 0.99, maxCanyonWind);
    assert.ok(Math.abs(w) <= maxCanyonWind);
  }
});

test('Poonam AI solver lobs cleanly over the canyon pillar', () => {
  const jagu = createFighter('jagu', 'canyon');
  const poonam = createFighter('poonam', 'canyon');
  const zeroRng = () => 0.5;
  const sol = solveBotShot(poonam, jagu, 0, 'hard', 3, 'normal', zeroRng, 'canyon');
  assert.ok(sol.predictedError < 65, `Expected canyon AI error < 65, got ${sol.predictedError}`);

  const obstacles = getArenaObstacles('canyon');
  const origin = getFighterBowOrigin({ ...poonam, aimAngle: sol.angleRad });
  const vel = getLaunchVelocity(poonam.facing, sol.angleRad, sol.power);
  let state = { x: origin.x, y: origin.y, vx: vel.x, vy: vel.y, angle: Math.atan2(vel.y, vel.x) };
  for (let i = 0; i < 180; i++) {
    const prevX = state.x;
    const prevY = state.y;
    state = stepArrowPhysics(state, 0, 'normal', 0.02);
    assert.equal(checkArrowHitObstacle(prevX, prevY, state.x, state.y, obstacles).hit, false);
    if (state.y > getTerrainHeight(state.x, 'canyon')) break;
  }
});

test('checkArrowHitFighter identifies arm, leg, torso, and head bodyPart zones cleanly', () => {
  const jagu = createFighter('jagu');
  const footY = jagu.y - getFighterFootOffsetY(jagu.x, jagu.id);
  const head = checkArrowHitFighter(
    jagu.x - 5,
    footY + FIGHTER_HEAD_CENTER_Y,
    jagu.x + 5,
    footY + FIGHTER_HEAD_CENTER_Y,
    jagu,
    'normal'
  );
  const torso = checkArrowHitFighter(
    jagu.x - 5,
    footY + FIGHTER_TORSO_CENTER_Y,
    jagu.x + 5,
    footY + FIGHTER_TORSO_CENTER_Y,
    jagu,
    'normal'
  );
  const arm = checkArrowHitFighter(
    jagu.x + FIGHTER_SHOULDER_X + 6,
    footY + FIGHTER_SHOULDER_Y,
    jagu.x + FIGHTER_SHOULDER_X + 20,
    footY + FIGHTER_SHOULDER_Y,
    jagu,
    'normal'
  );
  const leg = checkArrowHitFighter(jagu.x - 5, footY - 22, jagu.x + 5, footY - 22, jagu, 'normal');

  assert.equal(head.bodyPart, 'head');
  assert.equal(torso.bodyPart, 'torso');
  assert.equal(arm.bodyPart, 'arm');
  assert.equal(leg.bodyPart, 'leg');
});

test('getFighterFootOffsetY seats fighters on platform deck at spawn and grass rim when knocked back', () => {
  const jagu = createFighter('jagu');
  const poonam = createFighter('poonam');
  assert.equal(getFighterFootOffsetY(jagu.x, 'jagu'), FIGHTER_PLATFORM_OFFSET_Y);
  assert.equal(getFighterFootOffsetY(poonam.x, 'poonam'), FIGHTER_PLATFORM_OFFSET_Y);
  assert.equal(getFighterFootOffsetY(2300), FIGHTER_GRASS_OFFSET_Y);
  const startDistMeters = Math.abs(poonam.x - jagu.x) / 100;
  assert.ok(startDistMeters >= 35 && startDistMeters <= 45, `Expected 35m-45m starting distance, got ${startDistMeters}m`);

  // Verify exact Bowmasters chibi proportions: head 40-45%, torso 35-40%, limbs 15-20%
  const headPct = FIGHTER_HEAD_HEIGHT / FIGHTER_SPRITE_HEIGHT;
  const torsoPct = FIGHTER_TORSO_HEIGHT / FIGHTER_SPRITE_HEIGHT;
  const legPct = FIGHTER_LEG_HEIGHT / FIGHTER_SPRITE_HEIGHT;
  assert.ok(headPct >= 0.4 && headPct <= 0.45, `head ratio ${headPct}`);
  assert.ok(torsoPct >= 0.35 && torsoPct <= 0.4, `torso ratio ${torsoPct}`);
  assert.ok(legPct >= 0.15 && legPct <= 0.2, `leg ratio ${legPct}`);

  const boxes = getFighterHitboxes(jagu);
  assert.ok(boxes.head.y < boxes.body.y);
  assert.ok(boxes.head.r >= 44, 'head hitbox should be large and rewarding for headshots');
  assert.ok(boxes.body.y + boxes.body.ry <= jagu.y - FIGHTER_PLATFORM_OFFSET_Y);
});

test('Poonam AI solver hits a permanently knocked-back Jagu accurately', () => {
  const jagu = createFighter('jagu');
  jagu.x = -340;
  jagu.y = getTerrainHeight(jagu.x, 'valley');
  const poonam = createFighter('poonam');

  const sol = solveBotShot(poonam, jagu, 0, 'pro', 3, 'normal', () => 0.5, 'valley');
  assert.ok(sol.predictedError < 85, `Expected accurate AI shot across wide knocked-back span, got ${sol.predictedError}`);
});

test('localized hitbox damage multipliers apply Head 2x, Torso 1x, and Limbs 0.75x', () => {
  const head = calculateArrowDamage('normal', 'head', 'head');
  const torso = calculateArrowDamage('normal', 'body', 'torso');
  const arm = calculateArrowDamage('normal', 'body', 'arm');
  const leg = calculateArrowDamage('normal', 'body', 'leg');

  assert.equal(head.damage, torso.damage * 2);
  assert.equal(arm.damage, Math.round(torso.damage * 0.75));
  assert.equal(leg.damage, Math.round(torso.damage * 0.75));
});

test('setActiveMatchTerrain sculpts flat spawn platforms with Deep Pit or Twin Hills at 900px-1500px spacing', () => {
  try {
    // Deep Pit (gaddha) at 1200px spacing
    setActiveMatchTerrain(1700, 2900, 'deep_pit');
    const jPad = getTerrainHeight(1700);
    const pPad = getTerrainHeight(2900);
    assert.ok(Math.abs(jPad - getTerrainHeight(1760)) < 1, 'left spawn platform should stay flat');
    assert.ok(Math.abs(pPad - getTerrainHeight(2840)) < 1, 'right spawn platform should stay flat');
    assert.ok(getTerrainHeight(2300) > jPad + 140, 'deep_pit should plunge well below spawn platforms');

    // Twin Hills (teele) at 1400px spacing
    setActiveMatchTerrain(1600, 3000, 'twin_hills');
    const tLeftPad = getTerrainHeight(1600);
    const tRightPad = getTerrainHeight(3000);
    assert.ok(Math.abs(tLeftPad - tRightPad) < 1, 'spawn pads should stay matched');
    const westHillY = getTerrainHeight(1600 + 1400 * 0.35);
    const eastHillY = getTerrainHeight(1600 + 1400 * 0.65);
    const valleyBetweenY = getTerrainHeight(2300);
    assert.ok(westHillY < tLeftPad - 100, 'west hill should rise well above spawn platform');
    assert.ok(eastHillY < tRightPad - 100, 'east hill should rise well above spawn platform');
    assert.ok(valleyBetweenY > westHillY + 120, 'valley dip should sit between twin hills');
  } finally {
    setActiveMatchTerrain(300, 4300, 'default');
  }
});
