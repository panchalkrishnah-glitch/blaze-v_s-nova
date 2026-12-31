import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_DIFFICULTY_META, decideBotTurn, DIFFICULTY_ORDER } from './bot';
import {
  createFighter,
  createInitialStock,
  getFighterBowOrigin,
  getFighterHitboxes,
  getLaunchVelocity,
  getTerrainHeight,
  stepArrowPhysics,
} from './physics';

test('difficulty order and metadata define Easy, Hard, and Pro bots', () => {
  assert.deepEqual(DIFFICULTY_ORDER, ['easy', 'hard', 'pro']);
  assert.equal(BOT_DIFFICULTY_META.easy.label, 'Easy');
  assert.equal(BOT_DIFFICULTY_META.hard.label, 'Hard');
  assert.equal(BOT_DIFFICULTY_META.pro.label, 'Pro');
});

test('Pro and Hard bots counter strong headwind with Heavy arrow from real stock', () => {
  const poonam = createFighter('poonam');
  const jagu = createFighter('jagu');
  const stock = createInitialStock();

  // Negative wind (-14) blows left, which is straight against right-facing Poonam!
  const proChoice = decideBotTurn({
    difficulty: 'pro',
    bot: poonam,
    target: jagu,
    stock,
    wind: 14,
    round: 2,
    arena: 'valley',
    rng: () => 0.5,
  });
  assert.equal(proChoice.chosenArrow, 'heavy');

  const hardChoice = decideBotTurn({
    difficulty: 'hard',
    bot: poonam,
    target: jagu,
    stock,
    wind: 14,
    round: 2,
    arena: 'valley',
    rng: () => 0.5,
  });
  assert.equal(hardChoice.chosenArrow, 'heavy');

  // When Heavy is empty, bot must NEVER pick Heavy
  const noHeavy = { ...stock, heavy: 0 };
  const fallback = decideBotTurn({
    difficulty: 'pro',
    bot: poonam,
    target: jagu,
    stock: noHeavy,
    wind: -14,
    round: 2,
    arena: 'valley',
    rng: () => 0.5,
  });
  assert.notEqual(fallback.chosenArrow, 'heavy');
});

test('Pro bot heals smartly when injured but skips heal to take a lethal finisher', () => {
  const poonam = createFighter('poonam');
  const jagu = createFighter('jagu');
  const stock = createInitialStock();

  poonam.hp = 35;
  jagu.hp = 85;
  const injured = decideBotTurn({
    difficulty: 'pro',
    bot: poonam,
    target: jagu,
    stock,
    wind: 0,
    round: 3,
    arena: 'valley',
    rng: () => 0.5,
  });
  assert.equal(injured.useHeal, true);

  // Opponent is one shot away — Pro goes for the kill instead of healing!
  jagu.hp = 30;
  const finisher = decideBotTurn({
    difficulty: 'pro',
    bot: poonam,
    target: jagu,
    stock,
    wind: 0,
    round: 3,
    arena: 'valley',
    rng: () => 0.5,
  });
  assert.equal(finisher.useHeal, false);
  assert.ok(finisher.chosenArrow === 'heavy' || finisher.chosenArrow === 'fire');
});

test('Pro bot aims tighter for headshots than Easy bot across windy knocked-back duel', () => {
  const poonam = createFighter('poonam');
  poonam.x = 1860;
  poonam.facing = -1;
  poonam.y = getTerrainHeight(poonam.x, 'valley');
  const jagu = createFighter('jagu');
  jagu.x = -120;
  jagu.y = getTerrainHeight(jagu.x, 'valley');

  const stock = { triple: 0, heavy: 0, fire: 0, eagle: 0, heal: 0 };

  const easy = decideBotTurn({
    difficulty: 'easy',
    bot: poonam,
    target: jagu,
    stock,
    wind: 12,
    round: 2,
    arena: 'valley',
    rng: () => 0.95, // high end of dispersion
  });
  const pro = decideBotTurn({
    difficulty: 'pro',
    bot: poonam,
    target: jagu,
    stock,
    wind: 12,
    round: 2,
    arena: 'valley',
    rng: () => 0.95,
  });

  // Compute actual distance from Jagu's head center along each bot's shot
  const jaguHead = getFighterHitboxes(jagu).head;
  const measureHeadMiss = (angleRad: number, power: number) => {
    const origin = getFighterBowOrigin({ ...poonam, aimAngle: angleRad });
    const vel = getLaunchVelocity(poonam.facing, angleRad, power);
    let state = { x: origin.x, y: origin.y, vx: vel.x, vy: vel.y, angle: Math.atan2(vel.y, vel.x) };
    let best = Infinity;
    for (let i = 0; i < 400; i++) {
      state = stepArrowPhysics(state, 12, 'normal', 0.015);
      best = Math.min(best, Math.hypot(state.x - jaguHead.x, state.y - jaguHead.y));
      if (state.y > getTerrainHeight(state.x, 'valley') + 20) break;
    }
    return best;
  };

  assert.equal(pro.aimForHead, true);
  assert.equal(easy.aimForHead, false);
  const proMiss = measureHeadMiss(pro.angleRad, pro.power);
  const easyMiss = measureHeadMiss(easy.angleRad, easy.power);
  assert.ok(proMiss < 65, `Expected Pro bot headshot proximity < 65px against strong headwind at long range, got ${proMiss}`);
  assert.ok(proMiss < easyMiss, `Expected Pro (${proMiss.toFixed(1)}) closer than Easy (${easyMiss.toFixed(1)})`);
});

test('Easy bot mostly conserves power-ups and respects empty inventory', () => {
  const poonam = createFighter('poonam');
  const jagu = createFighter('jagu');
  const empty = { triple: 0, heavy: 0, fire: 0, eagle: 0, heal: 0 };

  const easy = decideBotTurn({
    difficulty: 'easy',
    bot: poonam,
    target: jagu,
    stock: empty,
    wind: 15,
    round: 5,
    arena: 'canyon',
    rng: () => 0.1,
  });
  assert.equal(easy.useHeal, false);
  assert.equal(easy.chosenArrow, 'normal');
});
