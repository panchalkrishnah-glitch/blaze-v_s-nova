import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AIM_ARC_PREVIEW_RATIO,
  computeAimArcDotFade,
  computeAmbientWindSpeed,
  computeChromaticFlash,
  computeDamagePop,
  getAmbientWindProfile,
  getArrowTrailPalette,
  getPowerArcColors,
  getTrajectoryPreviewConfig,
  GHOST_HP_HOLD_SECONDS,
  slicePreviewTrajectory,
  stepGhostHp,
} from './vfx';

test('getArrowTrailPalette returns distinct colors and wider feathered streaks for power-up arrows', () => {
  const normal = getArrowTrailPalette('normal');
  const fire = getArrowTrailPalette('fire');
  const heavy = getArrowTrailPalette('heavy');
  const triple = getArrowTrailPalette('triple');
  const eagle = getArrowTrailPalette('eagle');

  const mids = new Set([normal.midRgba, fire.midRgba, heavy.midRgba, triple.midRgba, eagle.midRgba]);
  assert.equal(mids.size, 5, 'each arrow type should have a unique trail aura');
  assert.ok(fire.outerWidth > normal.outerWidth);
  assert.ok(heavy.outerWidth > fire.outerWidth);
  assert.ok(triple.featherSpread > normal.featherSpread);
});

test('getPowerArcColors shifts smoothly from green to amber to red', () => {
  const low = getPowerArcColors(0.15);
  const mid = getPowerArcColors(0.6);
  const high = getPowerArcColors(1.0);

  assert.equal(low.tier, 'low');
  assert.ok(low.rgb[1] > low.rgb[0], 'low power should be predominantly green');

  assert.equal(mid.tier, 'mid');
  assert.ok(mid.rgb[0] > 200 && mid.rgb[1] > 120, 'mid power should be warm amber');

  assert.equal(high.tier, 'high');
  assert.ok(high.rgb[0] > high.rgb[1] * 2, 'full power should be crisp red');
});

test('computeChromaticFlash pulses briefly at X-ray impact and clears cleanly', () => {
  assert.equal(computeChromaticFlash(0, true), 0);
  assert.equal(computeChromaticFlash(0.55, true), 0);
  const critPeak = computeChromaticFlash(1.0, true);
  const normalPeak = computeChromaticFlash(1.0, false);
  assert.equal(critPeak, 1);
  assert.ok(normalPeak > 0.3 && normalPeak < critPeak);
  assert.ok(computeChromaticFlash(0.8, true) < critPeak);
});

test('stepGhostHp holds briefly after damage then drains smoothly to match HP', () => {
  const duringHold = stepGhostHp(60, 100, GHOST_HP_HOLD_SECONDS, 0.2);
  assert.equal(duringHold.ghostHp, 100, 'ghost bar should pause during hold delay');
  assert.equal(duringHold.changed, false);
  assert.ok(duringHold.ghostHoldTimer > 0.2);

  const crossHold = stepGhostHp(60, 100, 0.1, 0.3);
  assert.equal(crossHold.ghostHoldTimer, 0);
  assert.ok(crossHold.ghostHp < 100 && crossHold.ghostHp > 60, 'ghost bar should start draining after hold expires');
  assert.equal(crossHold.changed, true);

  const healed = stepGhostHp(85, 60, 0.3, 0.05);
  assert.equal(healed.ghostHp, 85);
  assert.equal(healed.ghostHoldTimer, 0);
  assert.equal(healed.changed, true);
});

test('computeDamagePop overshoots crisply on spawn and fades smoothly near end', () => {
  const start = computeDamagePop(0);
  const peak = computeDamagePop(0.11);
  const settled = computeDamagePop(0.32);
  const end = computeDamagePop(1);

  assert.ok(start.scale < 0.6);
  assert.ok(peak.scale > 1.25, 'should overshoot cleanly on impact');
  assert.ok(settled.scale <= 1.01 && settled.scale >= 0.95);
  assert.equal(peak.alpha, 1);
  assert.ok(computeDamagePop(0.8).alpha < 0.5);
  assert.equal(end.alpha, 0);
  assert.ok(end.liftY < start.liftY);
});

test('slicePreviewTrajectory extends preview to ~54% idle and ~66% while dragging', () => {
  const full50 = Array.from({ length: 50 }, (_, i) => i);
  const sliced50 = slicePreviewTrajectory(full50, AIM_ARC_PREVIEW_RATIO);
  assert.equal(sliced50.length, 27);
  assert.equal(sliced50[0], 0);
  assert.equal(sliced50[sliced50.length - 1], 26);

  const drag50 = slicePreviewTrajectory(full50, 0.66);
  assert.equal(drag50.length, 33);

  const short22 = Array.from({ length: 22 }, (_, i) => i);
  const sliced22 = slicePreviewTrajectory(short22, AIM_ARC_PREVIEW_RATIO);
  assert.equal(sliced22.length, 12);
  assert.equal(sliced22[sliced22.length - 1], 11);

  const tiny4 = [0, 1, 2, 3];
  assert.equal(slicePreviewTrajectory(tiny4).length, 4);
});

test('computeAimArcDotFade stays bright mid-arc and fades cleanly to zero while keeping Eagle guide visible', () => {
  const start = computeAimArcDotFade(0, false);
  const mid = computeAimArcDotFade(0.5, false);
  const tip = computeAimArcDotFade(1, false);
  assert.equal(start, 1);
  assert.ok(mid > 0.4 && mid < 0.55, `Expected clearer mid-arc fade, got ${mid}`);
  assert.equal(tip, 0);

  assert.equal(computeAimArcDotFade(1, true), 0.4);
});

test('getTrajectoryPreviewConfig shortens and softens preview arc across Easy -> Hard -> Pro', () => {
  const easy = getTrajectoryPreviewConfig('easy', true);
  const hard = getTrajectoryPreviewConfig('hard', true);
  const pro = getTrajectoryPreviewConfig('pro', true);

  assert.ok(easy.ratio >= 0.3 && easy.ratio <= 0.4, `Expected Easy ratio ~0.35, got ${easy.ratio}`);
  assert.ok(hard.ratio >= 0.25 && hard.ratio < easy.ratio, `Expected Hard shorter than Easy, got ${hard.ratio}`);
  assert.ok(pro.ratio < hard.ratio && pro.ratio <= 0.22, `Expected Pro minimal, got ${pro.ratio}`);
  assert.ok(easy.alphaScale > hard.alphaScale && hard.alphaScale > pro.alphaScale);
  assert.ok(easy.dotScale > hard.dotScale && hard.dotScale > pro.dotScale);
  assert.ok(getTrajectoryPreviewConfig('easy', false).ratio < easy.ratio);
});

test('ambient wind profiles map arenas to leaves, sand, and glowing embers with wind-synced speed', () => {
  assert.equal(getAmbientWindProfile('valley').kind, 'leaf');
  assert.equal(getAmbientWindProfile('desert_dunes').kind, 'sand');
  assert.equal(getAmbientWindProfile('neon_volcano').kind, 'ember');
  assert.ok(getAmbientWindProfile('neon_volcano').verticalDrift < 0, 'embers should float upward');
  assert.ok(getAmbientWindProfile('valley').verticalDrift > 0, 'leaves should settle downward');

  const calm = computeAmbientWindSpeed(0, 1);
  const breezeRight = computeAmbientWindSpeed(4, 1);
  const gustRight = computeAmbientWindSpeed(14, 1);
  const gustLeft = computeAmbientWindSpeed(-14, 1);

  assert.ok(calm > 0 && calm < breezeRight);
  assert.ok(gustRight > breezeRight * 2, 'strong wind should drift noticeably faster');
  assert.equal(gustLeft, -gustRight, 'opposite wind should reverse direction symmetrically');
});
