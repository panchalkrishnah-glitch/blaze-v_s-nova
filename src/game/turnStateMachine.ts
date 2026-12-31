import type { GameMode, TurnPhase } from './types';

export type GameFlowState =
  | 'PlayerAiming'
  | 'ProjectileInFlight'
  | 'ImpactAndDamage'
  | 'SwitchTurn'
  | 'GameOver';

export const IMPACT_HIT_HOLD_SECONDS = 1.05;
export const IMPACT_MISS_HOLD_SECONDS = 0.85;
export const SWITCH_TURN_DURATION_SECONDS = 0.55;

const ALLOWED_TRANSITIONS: Record<GameFlowState, ReadonlyArray<GameFlowState>> = {
  PlayerAiming: ['ProjectileInFlight'],
  ProjectileInFlight: ['ImpactAndDamage'],
  ImpactAndDamage: ['SwitchTurn', 'GameOver'],
  SwitchTurn: ['PlayerAiming'],
  GameOver: ['PlayerAiming'],
};

/**
 * Strictly validates transitions along:
 * PlayerAiming -> ProjectileInFlight -> ImpactAndDamage -> SwitchTurn -> PlayerAiming
 * (or ImpactAndDamage -> GameOver when a player's HP reaches 0).
 */
export function canTransitionFlowState(from: GameFlowState, to: GameFlowState): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/**
 * Locks player aiming, power-up selection, and firing outside PlayerAiming.
 */
export function isInputLockedForFlowState(state: GameFlowState): boolean {
  return state !== 'PlayerAiming';
}

/**
 * Returns the brief post-impact pause duration (~0.8–1.2s) so players can clearly
 * see damage, headshot feedback, knockback, or landing spot before switching turns.
 */
export function getImpactHoldDuration(hitLanded: boolean): number {
  return hitLanded ? IMPACT_HIT_HOLD_SECONDS : IMPACT_MISS_HOLD_SECONDS;
}

/**
 * Maps internal engine mode and TurnPhase into the canonical Turn-Based State Machine state.
 */
export function mapTurnPhaseToFlowState(mode: GameMode, turnPhase: TurnPhase): GameFlowState {
  if (mode === 'gameover' || turnPhase === 'ko_outro') {
    return 'GameOver';
  }
  switch (turnPhase) {
    case 'flight':
      return 'ProjectileInFlight';
    case 'impact_pause':
      return 'ImpactAndDamage';
    case 'switch_turn':
      return 'SwitchTurn';
    case 'jagu_aim':
    case 'poonam_aim':
    case 'poonam_think':
    default:
      return 'PlayerAiming';
  }
}
