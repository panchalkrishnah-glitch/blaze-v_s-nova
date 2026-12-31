import { applyWeaponDamageMultiplier } from './customStore';
import {
  checkArrowHitFighter,
  checkArrowHitObstacle,
  FIXED_DT,
  getTerrainHeight,
  stepArrowPhysics,
} from './physics';
import type { ArenaId, ArenaObstacle, ArrowKind, FighterState } from './types';

export type DramaticHitStyle = 'normal' | 'dramatic' | 'ko';

export interface DramaticHitInput {
  isHead: boolean;
  isWinningHit: boolean;
  isHeavy: boolean;
}

export interface DramaticHitEffect {
  active: boolean;
  style: DramaticHitStyle;
  hitstopSec: number;
  slowMoSec: number;
  slowMoScale: number;
  zoomBoost: number;
  zoomSec: number;
  shakeBoost: number;
  flashAlpha: number;
  comicLabel: string;
  burstCount: number;
}

export const FINISHER_TIME_SCALE = 0.26;
export const FINISHER_TRIGGER_RANGE_PX = 480;

export interface LethalApproachPrediction {
  isLethal: boolean;
  impactX: number;
  impactY: number;
  zone: 'head' | 'body' | 'none';
  timeToImpact: number;
  totalDamage: number;
}

const HEADSHOT_LABELS = ['HEADSHOT!', 'ARRE RE!', 'DHAMAKA!', 'OHH NO!'];
const KO_LABELS = ['ARRE RE!', 'KHATAM!', 'GAME OVER!', 'KO!'];

function pickLabel(labels: readonly string[], rng: () => number): string {
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * labels.length);
  return labels[idx];
}

export function getDramaticHitEffect(
  input: DramaticHitInput,
  rng: () => number = Math.random
): DramaticHitEffect {
  const { isHead, isWinningHit, isHeavy } = input;

  if (isWinningHit) {
    return {
      active: true,
      style: 'ko',
      hitstopSec: 0.105, // 105ms freeze-frame punch (within 80-120ms)
      slowMoSec: 1.35,
      slowMoScale: FINISHER_TIME_SCALE,
      zoomBoost: 0.54,
      zoomSec: 1.48,
      shakeBoost: 1.0,
      flashAlpha: 0.68,
      comicLabel: pickLabel(KO_LABELS, rng),
      burstCount: 44,
    };
  }

  if (isHead) {
    return {
      active: true,
      style: 'dramatic',
      hitstopSec: 0.052,
      slowMoSec: 0.92,
      slowMoScale: 0.28,
      zoomBoost: 0.46,
      zoomSec: 1.15,
      shakeBoost: 0.95,
      flashAlpha: 0.58,
      comicLabel: pickLabel(HEADSHOT_LABELS, rng),
      burstCount: 36,
    };
  }

  return {
    active: false,
    style: 'normal',
    hitstopSec: isHeavy ? 0.042 : 0.028,
    slowMoSec: isHeavy ? 0.56 : 0.44,
    slowMoScale: isHeavy ? 0.44 : 0.52,
    zoomBoost: isHeavy ? 0.26 : 0.2,
    zoomSec: isHeavy ? 0.96 : 0.85,
    shakeBoost: isHeavy ? 0.68 : 0.52,
    flashAlpha: isHeavy ? 0.26 : 0.16,
    comicLabel: '',
    burstCount: isHeavy ? 24 : 18,
  };
}

/**
 * Holds peak slow-motion immediately after impact, then eases smoothly back to 1.0.
 */
export function computeEffectiveTimeScale(
  remainingSec: number,
  totalSec: number,
  peakScale: number
): number {
  if (remainingSec <= 0 || totalSec <= 0) return 1;
  const clampedPeak = Math.max(0.05, Math.min(1, peakScale));
  const life = Math.max(0, Math.min(1, remainingSec / totalSec));
  const holdThreshold = 0.55;
  if (life >= holdThreshold) return clampedPeak;
  const recovery = 1 - life / holdThreshold;
  const eased = recovery * recovery * (3 - 2 * recovery);
  return clampedPeak + (1 - clampedPeak) * eased;
}

export interface ComboStreakBonus {
  streak: number;
  multiplier: number;
  bonusPct: number;
  label: string;
  color: string;
}

/**
 * Returns damage multiplier and floating banner metadata for consecutive successful hits.
 */
export function getComboStreakBonus(streak: number): ComboStreakBonus {
  const safeStreak = Math.max(0, Math.floor(streak));
  if (safeStreak >= 4) {
    return {
      streak: safeStreak,
      multiplier: 1.2,
      bonusPct: 20,
      label: 'UNSTOPPABLE!',
      color: '#FACC15',
    };
  }
  if (safeStreak === 3) {
    return {
      streak: safeStreak,
      multiplier: 1.2,
      bonusPct: 20,
      label: 'ON FIRE!',
      color: '#F97316',
    };
  }
  if (safeStreak === 2) {
    return {
      streak: safeStreak,
      multiplier: 1.1,
      bonusPct: 10,
      label: 'DOUBLE HIT!',
      color: '#FB923C',
    };
  }
  return {
    streak: safeStreak,
    multiplier: 1.0,
    bonusPct: 0,
    label: '',
    color: '',
  };
}

/**
 * Read-only forward physics lookahead to detect when an in-flight projectile
 * enters close range of an opponent on a fatal trajectory (damage >= remaining HP).
 * Never mutates live projectile or fighter state.
 */
export function predictLethalProjectileApproach(params: {
  arrow: { x: number; y: number; vx: number; vy: number; kind: ArrowKind };
  target: Pick<FighterState, 'x' | 'y' | 'hp' | 'knockOffset'> & Partial<Pick<FighterState, 'facing'>>;
  wind: number;
  arena: ArenaId;
  obstacles?: ArenaObstacle[];
  weaponDamageMultiplier?: number;
  comboMultiplier?: number;
  damageBuffMultiplier?: number;
  maxRangePx?: number;
  lookaheadSec?: number;
}): LethalApproachPrediction {
  const {
    arrow,
    target,
    wind,
    arena,
    obstacles = [],
    weaponDamageMultiplier = 1,
    comboMultiplier = 1,
    damageBuffMultiplier = 1,
    maxRangePx = FINISHER_TRIGGER_RANGE_PX,
    lookaheadSec = 0.58,
  } = params;

  const miss: LethalApproachPrediction = {
    isLethal: false,
    impactX: arrow.x,
    impactY: arrow.y,
    zone: 'none',
    timeToImpact: Infinity,
    totalDamage: 0,
  };

  if (target.hp <= 0) return miss;

  const targetX = target.x + target.knockOffset;
  const targetCenterY = target.y - 78;
  const dx = targetX - arrow.x;
  const dy = targetCenterY - arrow.y;
  const dist = Math.hypot(dx, dy);

  // Only engage slow-motion finisher within close approach range and while moving toward the target
  if (dist > maxRangePx) return miss;
  if (dx * arrow.vx + dy * arrow.vy <= 0) return miss;

  const stepDt = FIXED_DT * 2;
  const maxSteps = Math.max(1, Math.ceil(lookaheadSec / stepDt));
  let sim = { x: arrow.x, y: arrow.y, vx: arrow.vx, vy: arrow.vy, angle: Math.atan2(arrow.vy, arrow.vx) };

  for (let i = 1; i <= maxSteps; i++) {
    const prevX = sim.x;
    const prevY = sim.y;
    sim = stepArrowPhysics(sim, wind, arrow.kind, stepDt);

    const hit = checkArrowHitFighter(prevX, prevY, sim.x, sim.y, target, arrow.kind);
    if (hit.hit && hit.zone !== 'none') {
      const scaledDmg = applyWeaponDamageMultiplier(hit.damage, weaponDamageMultiplier);
      const scaledBurn =
        hit.burnBonus > 0 ? applyWeaponDamageMultiplier(hit.burnBonus, weaponDamageMultiplier) : 0;
      const totalDamage = Math.max(
        1,
        Math.round((scaledDmg + scaledBurn) * comboMultiplier * damageBuffMultiplier)
      );
      if (totalDamage >= target.hp) {
        return {
          isLethal: true,
          impactX: hit.impactX,
          impactY: hit.impactY,
          zone: hit.zone,
          timeToImpact: i * stepDt,
          totalDamage,
        };
      }
      return miss;
    }

    if (obstacles.length > 0) {
      const obsHit = checkArrowHitObstacle(prevX, prevY, sim.x, sim.y, obstacles);
      if (obsHit.hit) return miss;
    }

    const groundY = getTerrainHeight(sim.x, arena);
    if (sim.y >= groundY) return miss;
  }

  return miss;
}
