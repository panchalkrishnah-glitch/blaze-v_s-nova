import type { ArenaId, ArrowKind } from './types';

export interface ArrowTrailPalette {
  outerRgba: string; // base rgba prefix ending before alpha, e.g. '249, 115, 22'
  midRgba: string;
  coreRgba: string;
  sparkColor: string;
  outerWidth: number;
  midWidth: number;
  coreWidth: number;
  featherSpread: number;
}

export interface PowerArcColors {
  fill: string; // rgb(...) string shifted smoothly green -> amber -> red
  glow: string; // rgba(...) soft outer halo
  rgb: [number, number, number];
  tier: 'low' | 'mid' | 'high';
}

const TRAIL_PALETTES: Record<ArrowKind, ArrowTrailPalette> = {
  normal: {
    outerRgba: '255, 248, 220',
    midRgba: '255, 253, 242',
    coreRgba: '255, 255, 255',
    sparkColor: '#FEF3C7',
    outerWidth: 11,
    midWidth: 5.2,
    coreWidth: 2.0,
    featherSpread: 6,
  },
  fire: {
    outerRgba: '234, 88, 12',
    midRgba: '251, 146, 60',
    coreRgba: '254, 249, 195',
    sparkColor: '#FDBA74',
    outerWidth: 18,
    midWidth: 8.5,
    coreWidth: 3.1,
    featherSpread: 11,
  },
  heavy: {
    outerRgba: '126, 34, 206',
    midRgba: '192, 132, 252',
    coreRgba: '245, 232, 255',
    sparkColor: '#D8B4FE',
    outerWidth: 20,
    midWidth: 9.8,
    coreWidth: 3.4,
    featherSpread: 12,
  },
  triple: {
    outerRgba: '2, 132, 199',
    midRgba: '56, 189, 248',
    coreRgba: '224, 242, 254',
    sparkColor: '#7DD3FC',
    outerWidth: 15,
    midWidth: 6.8,
    coreWidth: 2.6,
    featherSpread: 9,
  },
  eagle: {
    outerRgba: '202, 138, 4',
    midRgba: '250, 204, 21',
    coreRgba: '255, 253, 235',
    sparkColor: '#FEF08A',
    outerWidth: 16,
    midWidth: 7.4,
    coreWidth: 2.8,
    featherSpread: 10,
  },
};

export function getArrowTrailPalette(kind: ArrowKind): ArrowTrailPalette {
  return TRAIL_PALETTES[kind];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Smoothly blends aiming arc color from crisp emerald green (low power)
 * through warm amber (mid power) to punchy crimson red (full power).
 */
export function getPowerArcColors(aimPower: number): PowerArcColors {
  const norm = Math.max(0, Math.min(1, (aimPower - 0.15) / 0.85));
  const green: [number, number, number] = [34, 197, 94]; // #22C55E
  const amber: [number, number, number] = [245, 158, 11]; // #F59E0B
  const red: [number, number, number] = [239, 68, 68]; // #EF4444

  let r: number;
  let g: number;
  let b: number;
  let tier: PowerArcColors['tier'];

  if (norm <= 0.52) {
    const t = norm / 0.52;
    r = Math.round(lerp(green[0], amber[0], t));
    g = Math.round(lerp(green[1], amber[1], t));
    b = Math.round(lerp(green[2], amber[2], t));
    tier = norm < 0.36 ? 'low' : 'mid';
  } else {
    const t = (norm - 0.52) / 0.48;
    r = Math.round(lerp(amber[0], red[0], t));
    g = Math.round(lerp(amber[1], red[1], t));
    b = Math.round(lerp(amber[2], red[2], t));
    tier = norm > 0.78 ? 'high' : 'mid';
  }

  return {
    fill: `rgb(${r}, ${g}, ${b})`,
    glow: `rgba(${r}, ${g}, ${b}, 0.42)`,
    rgb: [r, g, b],
    tier,
  };
}

/**
 * Computes a brief, subtle chromatic/lens flash pulse strictly during the opening
 * ~0.38s of an X-ray critical hit so bones and faces stay crystal clear afterwards.
 */
export function computeChromaticFlash(
  xrayTimer: number,
  isCritical: boolean
): number {
  if (xrayTimer <= 0.62) return 0;
  const phase = Math.max(0, Math.min(1, (xrayTimer - 0.62) / 0.38));
  const peak = isCritical ? 1.0 : 0.45;
  return phase * phase * peak;
}

export const GHOST_HP_HOLD_SECONDS = 0.42;
export const GHOST_HP_DRAIN_PER_SEC = 42;

export interface GhostHpResult {
  ghostHp: number;
  ghostHoldTimer: number;
  changed: boolean;
}

/**
 * Advances a fighter's delayed "damage drain" ghost HP bar.
 * Holds steady briefly on impact so the lost chunk reads clearly, then drains smoothly.
 */
export function stepGhostHp(
  hp: number,
  ghostHp: number,
  holdTimer: number,
  dt: number
): GhostHpResult {
  if (ghostHp <= hp) {
    return {
      ghostHp: hp,
      ghostHoldTimer: 0,
      changed: ghostHp !== hp,
    };
  }

  let remainingDt = Math.max(0, dt);
  let nextHold = Math.max(0, holdTimer);
  if (nextHold > 0) {
    if (remainingDt <= nextHold) {
      return {
        ghostHp,
        ghostHoldTimer: nextHold - remainingDt,
        changed: false,
      };
    }
    remainingDt -= nextHold;
    nextHold = 0;
  }

  const nextGhost = Math.max(hp, ghostHp - remainingDt * GHOST_HP_DRAIN_PER_SEC);
  return {
    ghostHp: nextGhost,
    ghostHoldTimer: nextHold,
    changed: nextGhost !== ghostHp,
  };
}

export interface DamagePopCurve {
  scale: number;
  alpha: number;
  liftY: number;
}

/**
 * Elastic pop-in, brief hang, and smooth cubic fade-out curve for floating damage numbers.
 */
export function computeDamagePop(frac: number): DamagePopCurve {
  const f = Math.max(0, Math.min(1, frac));
  let scale: number;
  if (f < 0.11) {
    const t = f / 0.11;
    // Fast ease-out overshoot from 0.52 -> 1.34
    scale = 0.52 + (1 - (1 - t) * (1 - t)) * 0.82;
  } else if (f < 0.28) {
    const t = (f - 0.11) / 0.17;
    // Settle cleanly 1.34 -> 1.0
    scale = 1.34 - (t * t * (3 - 2 * t)) * 0.34;
  } else {
    const t = (f - 0.28) / 0.72;
    scale = 1.0 - t * 0.08;
  }

  const alpha = f > 0.62 ? Math.pow(1 - (f - 0.62) / 0.38, 1.8) : 1;
  const inv = 1 - f;
  const liftY = -20 * (1 - inv * inv * inv);
  return { scale, alpha: Math.max(0, Math.min(1, alpha)), liftY };
}

export const AIM_ARC_PREVIEW_RATIO = 0.54;
export const AIM_ARC_DRAG_PREVIEW_RATIO = 0.66;

/**
 * Truncates a full predicted trajectory to a clearer preview slice (~54% idle, ~66% dragging)
 * so long-distance 40m shots and wind bend read naturally before releasing.
 */
export function slicePreviewTrajectory<T>(
  points: readonly T[],
  ratio: number = AIM_ARC_PREVIEW_RATIO,
  minPoints: number = 5
): T[] {
  if (points.length <= minPoints) {
    return points.slice();
  }
  const safeRatio = Math.max(0.05, Math.min(1, ratio));
  const keepCount = Math.min(
    points.length,
    Math.max(minPoints, Math.round(points.length * safeRatio))
  );
  return points.slice(0, keepCount);
}

/**
 * Computes smooth opacity fade along the aim arc so dots remain crisp and legible
 * across long-distance shots before dissolving cleanly into the sky at the cutoff.
 */
export function computeAimArcDotFade(frac: number, isEagle: boolean): number {
  const f = Math.max(0, Math.min(1, frac));
  if (isEagle) {
    return Math.max(0.28, 1 - f * 0.6);
  }
  return Math.pow(1 - f, 1.15);
}

export interface TrajectoryPreviewConfig {
  ratio: number;
  alphaScale: number;
  dotScale: number;
  splineAlpha: number;
}

/**
 * Scales dotted trajectory preview length (~25-35% range), opacity, and dot size
 * by difficulty so Easy feels helpful, Hard is shorter, and Pro is subtle/minimal.
 */
export function getTrajectoryPreviewConfig(
  difficulty: 'easy' | 'hard' | 'pro' = 'easy',
  isActivelyAiming = false
): TrajectoryPreviewConfig {
  switch (difficulty) {
    case 'pro':
      return {
        ratio: isActivelyAiming ? 0.21 : 0.17,
        alphaScale: isActivelyAiming ? 0.52 : 0.36,
        dotScale: 0.72,
        splineAlpha: isActivelyAiming ? 0.14 : 0.08,
      };
    case 'hard':
      return {
        ratio: isActivelyAiming ? 0.30 : 0.26,
        alphaScale: isActivelyAiming ? 0.92 : 0.76,
        dotScale: 0.9,
        splineAlpha: isActivelyAiming ? 0.32 : 0.2,
      };
    case 'easy':
    default:
      return {
        ratio: isActivelyAiming ? 0.36 : 0.32,
        alphaScale: isActivelyAiming ? 1.0 : 0.85,
        dotScale: 1.0,
        splineAlpha: isActivelyAiming ? 0.42 : 0.28,
      };
  }
}

export type AmbientWindKind = 'leaf' | 'sand' | 'ember';

export interface AmbientWindProfile {
  kind: AmbientWindKind;
  count: number;
  baseAlpha: number;
  colors: readonly string[];
  verticalDrift: number; // px/sec (negative = rises upward like embers)
  swayAmp: number;
}

const AMBIENT_WIND_PROFILES: Record<ArenaId, AmbientWindProfile> = {
  valley: {
    kind: 'leaf',
    count: 24,
    baseAlpha: 0.62,
    colors: ['#4ADE80', '#22C55E', '#A3E635', '#FACC15'],
    verticalDrift: 18,
    swayAmp: 22,
  },
  bowmasters_pits: {
    kind: 'leaf',
    count: 26,
    baseAlpha: 0.65,
    colors: ['#4ADE80', '#22C55E', '#BEF264', '#FDE047'],
    verticalDrift: 17,
    swayAmp: 24,
  },
  mountain_road: {
    kind: 'leaf',
    count: 22,
    baseAlpha: 0.56,
    colors: ['#6EE7B7', '#34D399', '#BEF264', '#FDE68A'],
    verticalDrift: 16,
    swayAmp: 20,
  },
  desert_dunes: {
    kind: 'sand',
    count: 34,
    baseAlpha: 0.52,
    colors: ['#FDE68A', '#FCD34D', '#FED7AA', '#FFF7ED'],
    verticalDrift: 4,
    swayAmp: 8,
  },
  canyon: {
    kind: 'sand',
    count: 34,
    baseAlpha: 0.54,
    colors: ['#FDBA74', '#FED7AA', '#FDE68A', '#FB923C'],
    verticalDrift: 5,
    swayAmp: 9,
  },
  neon_volcano: {
    kind: 'ember',
    count: 30,
    baseAlpha: 0.72,
    colors: ['#FB923C', '#F97316', '#FDE047', '#F87171'],
    verticalDrift: -36,
    swayAmp: 16,
  },
  fortress: {
    kind: 'ember',
    count: 24,
    baseAlpha: 0.64,
    colors: ['#FDE047', '#FDBA74', '#FB923C', '#FEF08A'],
    verticalDrift: -22,
    swayAmp: 14,
  },
};

export function getAmbientWindProfile(arena: ArenaId): AmbientWindProfile {
  return AMBIENT_WIND_PROFILES[arena] ?? AMBIENT_WIND_PROFILES.valley;
}

/**
 * Computes horizontal ambient particle drift velocity (px/s) synced directly
 * with current turn wind direction and magnitude.
 */
export function computeAmbientWindSpeed(
  wind: number,
  speedMul: number = 1,
  calmBreeze: number = 10
): number {
  const safeMul = Math.max(0.4, speedMul);
  if (Math.abs(wind) < 0.05) {
    return calmBreeze * safeMul;
  }
  const dir = Math.sign(wind);
  const mag = Math.abs(wind);
  // Gentle calm breeze at wind 1..3, brisk streak at wind 12..18
  return dir * (16 + mag * 19.5) * safeMul;
}


