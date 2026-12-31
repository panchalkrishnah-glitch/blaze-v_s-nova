import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FATALITY_FOUNTAIN_SEC,
  FATALITY_HITSTOP_SEC,
  FATALITY_STAMP_DURATION_SEC,
  FATALITY_VIGNETTE_RGBA,
  FatalitySystem,
} from './fatalitySystem';

test('FatalitySystem constants match dramatic fatality specifications', () => {
  assert.equal(FATALITY_HITSTOP_SEC, 0.1);
  assert.equal(FATALITY_FOUNTAIN_SEC, 3.0);
  assert.equal(FATALITY_VIGNETTE_RGBA, 'rgba(20, 0, 0, 0.55)');
  assert.ok(FATALITY_STAMP_DURATION_SEC >= 2.0);
});

test('NORMAL -> FINISH_HIM -> FATALITY_OUTRO -> FINISHED bonus hit lifecycle', () => {
  const fs = new FatalitySystem();
  assert.equal(fs.getPhase(), 'NORMAL');
  assert.equal(fs.isActiveOverlay(), false);

  // Enter FINISH_HIM when opponent HP reaches 0
  assert.equal(fs.enterFinishHim('jagu', 'poonam'), true);
  assert.equal(fs.enterFinishHim('jagu', 'poonam'), false); // cannot re-enter
  assert.equal(fs.getPhase(), 'FINISH_HIM');
  assert.equal(fs.isFinishHimActive(), true);
  assert.equal(fs.getWinnerId(), 'jagu');
  assert.equal(fs.getVictimId(), 'poonam');
  assert.equal(fs.hasBonusShotFired(), false);

  // Mark bonus shot fired
  fs.markBonusShotFired();
  assert.equal(fs.hasBonusShotFired(), true);

  // Bonus arrow hits victim -> enters FATALITY_OUTRO
  assert.equal(fs.triggerFatalityHit(), true);
  assert.equal(fs.isFatalityOutroActive(), true);
  assert.equal(fs.resolveBonusFlightEnd(), 'fatality_hit');

  // Vignette ramps up and stamp counts down until outroCompleted = true
  const mid = fs.update(1.0);
  assert.equal(mid.outroCompleted, false);
  assert.ok(fs.getSnapshot().vignetteAlpha > 0.5);

  const done = fs.update(FATALITY_STAMP_DURATION_SEC);
  assert.equal(done.outroCompleted, true);
  assert.equal(fs.getPhase(), 'FINISHED');
});

test('FINISH_HIM bonus shot miss transitions straight to FINISHED with bonus_miss signal', () => {
  const fs = new FatalitySystem();
  fs.enterFinishHim('poonam', 'jagu');
  fs.markBonusShotFired();

  const res = fs.resolveBonusFlightEnd();
  assert.equal(res, 'bonus_miss');
  assert.equal(fs.getPhase(), 'FINISHED');
  assert.equal(fs.triggerFatalityHit(), false);
});

test('reset returns FatalitySystem cleanly to NORMAL', () => {
  const fs = new FatalitySystem();
  fs.enterFinishHim('jagu', 'poonam');
  fs.markBonusShotFired();
  fs.triggerFatalityHit();
  fs.update(0.4);

  fs.reset();
  assert.equal(fs.getPhase(), 'NORMAL');
  assert.equal(fs.getWinnerId(), null);
  assert.equal(fs.getVictimId(), null);
  assert.equal(fs.hasBonusShotFired(), false);
  assert.equal(fs.getSnapshot().vignetteAlpha, 0);
});
