import { getTerrainHeight, WORLD_WIDTH } from './physics';
import type { ArenaId, ParachuteCrateEntity, ParachuteCrateReward } from './types';

export const PARACHUTE_HEAL_AMOUNT = 20;
export const PARACHUTE_SHIELD_MULTIPLIER = 0.5;
export const PARACHUTE_DOUBLE_DMG_MULTIPLIER = 2.0;
export const PARACHUTE_CRATE_WIDTH = 48;
export const PARACHUTE_CRATE_HEIGHT = 44;
export const PARACHUTE_GROUND_LIFE_SEC = 14;
export const PARACHUTE_SHATTER_SEC = 0.35;
export const PARACHUTE_MAX_ACTIVE = 2;

export interface ParachuteRewardMeta {
  id: ParachuteCrateReward;
  label: string;
  subtext: string;
  color: string;
  glow: string;
  ribbon: string;
}

export const PARACHUTE_REWARD_ORDER: readonly ParachuteCrateReward[] = [
  'heal',
  'shield',
  'double_dmg',
];

export const PARACHUTE_REWARD_META: Record<ParachuteCrateReward, ParachuteRewardMeta> = {
  heal: {
    id: 'heal',
    label: '+20 HP',
    subtext: 'INSTANT HEAL',
    color: '#EC4899',
    glow: '#F9A8D4',
    ribbon: '#DB2777',
  },
  shield: {
    id: 'shield',
    label: 'SHIELD',
    subtext: '50% DMG REDUCTION',
    color: '#38BDF8',
    glow: '#7DD3FC',
    ribbon: '#0284C7',
  },
  double_dmg: {
    id: 'double_dmg',
    label: '2X DMG',
    subtext: 'NEXT SHOT DOUBLED',
    color: '#FACC15',
    glow: '#FEF08A',
    ribbon: '#D97706',
  },
};

export function rollParachuteIntervalTurns(rng: () => number = Math.random): 2 | 3 {
  return rng() < 0.5 ? 2 : 3;
}

export function rollParachuteReward(rng: () => number = Math.random): ParachuteCrateReward {
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * PARACHUTE_REWARD_ORDER.length);
  return PARACHUTE_REWARD_ORDER[idx];
}

export function pickParachuteDropX(
  jaguX: number,
  poonamX: number,
  rng: () => number = Math.random
): number {
  const left = Math.min(jaguX, poonamX);
  const right = Math.max(jaguX, poonamX);
  const span = right - left;
  if (span < 520) {
    return Math.max(520, Math.min(WORLD_WIDTH - 520, (left + right) * 0.5));
  }
  const margin = Math.min(440, span * 0.24);
  const minX = Math.max(520, left + margin);
  const maxX = Math.min(WORLD_WIDTH - 520, right - margin);
  if (maxX <= minX) {
    return (left + right) * 0.5;
  }
  return minX + rng() * (maxX - minX);
}

export function createParachuteCrate(
  id: number,
  x: number,
  y: number,
  reward: ParachuteCrateReward,
  rng: () => number = Math.random
): ParachuteCrateEntity {
  return {
    id,
    x,
    y,
    w: PARACHUTE_CRATE_WIDTH,
    h: PARACHUTE_CRATE_HEIGHT,
    vx: 0,
    vy: 42 + rng() * 14,
    swayPhase: rng() * Math.PI * 2,
    swayAmp: 22 + rng() * 16,
    reward,
    alive: true,
    landed: false,
    groundLife: PARACHUTE_GROUND_LIFE_SEC,
    shatterTimer: 0,
  };
}

export function stepParachuteCrates(
  crates: ParachuteCrateEntity[],
  wind: number,
  arena: ArenaId,
  dt: number
): ParachuteCrateEntity[] {
  const safeDt = Math.max(0, Math.min(dt, 0.1));
  const kept: ParachuteCrateEntity[] = [];

  for (const c of crates) {
    if (!c.alive) {
      c.shatterTimer -= safeDt;
      if (c.shatterTimer > 0) {
        kept.push(c);
      }
      continue;
    }

    if (!c.landed) {
      c.swayPhase += safeDt * 1.9;
      const swayVel = Math.cos(c.swayPhase) * c.swayAmp;
      const windDrift = Math.max(-18, Math.min(18, wind * 1.1));
      c.vx = windDrift + swayVel;
      c.x = Math.max(460, Math.min(WORLD_WIDTH - 460, c.x + c.vx * safeDt));
      c.y += c.vy * safeDt;

      const groundY = getTerrainHeight(c.x, arena);
      const bottomY = c.y + c.h * 0.5;
      if (bottomY >= groundY + 4) {
        c.y = groundY + 4 - c.h * 0.5;
        c.vx = 0;
        c.vy = 0;
        c.landed = true;
      }
    } else {
      c.groundLife -= safeDt;
      if (c.groundLife <= 0) {
        continue;
      }
    }

    kept.push(c);
  }

  return kept;
}

export function checkArrowHitParachuteCrate(
  prevX: number,
  prevY: number,
  currX: number,
  currY: number,
  crates: readonly ParachuteCrateEntity[]
): { hit: boolean; crate: ParachuteCrateEntity | null; impactX: number; impactY: number } {
  const pad = 10;
  for (const c of crates) {
    if (!c.alive) continue;
    const minX = c.x - c.w * 0.5 - pad;
    const maxX = c.x + c.w * 0.5 + pad;
    const minY = c.y - c.h * 0.5 - pad;
    const maxY = c.y + c.h * 0.5 + pad;

    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const s = i / steps;
      const sx = prevX + (currX - prevX) * s;
      const sy = prevY + (currY - prevY) * s;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
        return { hit: true, crate: c, impactX: sx, impactY: sy };
      }
    }
  }
  return { hit: false, crate: null, impactX: currX, impactY: currY };
}

export function computeBuffedDamage(
  baseDamage: number,
  attackerDoubleDmg: boolean,
  defenderShield: boolean
): number {
  let mult = 1;
  if (attackerDoubleDmg) mult *= PARACHUTE_DOUBLE_DMG_MULTIPLIER;
  if (defenderShield) mult *= PARACHUTE_SHIELD_MULTIPLIER;
  return Math.max(1, Math.round(baseDamage * mult));
}
