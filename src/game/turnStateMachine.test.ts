import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionFlowState,
  getImpactHoldDuration,
  isInputLockedForFlowState,
  mapTurnPhaseToFlowState,
  SWITCH_TURN_DURATION_SECONDS,
} from './turnStateMachine';

test('turnStateMachine strictly enforces legal state cycle and rejects skips', () => {
  assert.equal(canTransitionFlowState('PlayerAiming', 'ProjectileInFlight'), true);
  assert.equal(canTransitionFlowState('ProjectileInFlight', 'ImpactAndDamage'), true);
  assert.equal(canTransitionFlowState('ImpactAndDamage', 'SwitchTurn'), true);
  assert.equal(canTransitionFlowState('ImpactAndDamage', 'GameOver'), true);
  assert.equal(canTransitionFlowState('SwitchTurn', 'PlayerAiming'), true);
  assert.equal(canTransitionFlowState('GameOver', 'PlayerAiming'), true);

  // Disallowed skips/reversals
  assert.equal(canTransitionFlowState('PlayerAiming', 'ImpactAndDamage'), false);
  assert.equal(canTransitionFlowState('PlayerAiming', 'SwitchTurn'), false);
  assert.equal(canTransitionFlowState('ProjectileInFlight', 'PlayerAiming'), false);
  assert.equal(canTransitionFlowState('ProjectileInFlight', 'SwitchTurn'), false);
  assert.equal(canTransitionFlowState('ImpactAndDamage', 'PlayerAiming'), false);
  assert.equal(canTransitionFlowState('SwitchTurn', 'ProjectileInFlight'), false);
  assert.equal(canTransitionFlowState('GameOver', 'ImpactAndDamage'), false);
});

test('turnStateMachine locks input outside PlayerAiming', () => {
  assert.equal(isInputLockedForFlowState('PlayerAiming'), false);
  assert.equal(isInputLockedForFlowState('ProjectileInFlight'), true);
  assert.equal(isInputLockedForFlowState('ImpactAndDamage'), true);
  assert.equal(isInputLockedForFlowState('SwitchTurn'), true);
  assert.equal(isInputLockedForFlowState('GameOver'), true);
});

test('impact hold durations stay in readable 0.8-1.2s window and SwitchTurn pan is brief', () => {
  const hitHold = getImpactHoldDuration(true);
  const missHold = getImpactHoldDuration(false);
  assert.ok(hitHold >= 0.8 && hitHold <= 1.2, `Expected hitHold in [0.8, 1.2], got ${hitHold}`);
  assert.ok(missHold >= 0.8 && missHold <= 1.2, `Expected missHold in [0.8, 1.2], got ${missHold}`);
  assert.ok(hitHold >= missHold);
  assert.ok(SWITCH_TURN_DURATION_SECONDS >= 0.35 && SWITCH_TURN_DURATION_SECONDS <= 0.85);
});

test('mapTurnPhaseToFlowState maps every engine TurnPhase deterministically', () => {
  assert.equal(mapTurnPhaseToFlowState('playing', 'jagu_aim'), 'PlayerAiming');
  assert.equal(mapTurnPhaseToFlowState('playing', 'poonam_aim'), 'PlayerAiming');
  assert.equal(mapTurnPhaseToFlowState('playing', 'poonam_think'), 'PlayerAiming');
  assert.equal(mapTurnPhaseToFlowState('playing', 'flight'), 'ProjectileInFlight');
  assert.equal(mapTurnPhaseToFlowState('playing', 'impact_pause'), 'ImpactAndDamage');
  assert.equal(mapTurnPhaseToFlowState('playing', 'switch_turn'), 'SwitchTurn');
  assert.equal(mapTurnPhaseToFlowState('playing', 'ko_outro'), 'GameOver');
  assert.equal(mapTurnPhaseToFlowState('gameover', 'jagu_aim'), 'GameOver');
});
