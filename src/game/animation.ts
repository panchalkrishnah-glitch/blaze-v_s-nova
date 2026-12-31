import type { FighterExpression } from './types';

export interface BowTensionState {
  tension: number; // 0..1 ramp above 68% draw power
  jitterX: number; // horizontal micro-vibration in px
  jitterY: number; // vertical micro-vibration in px
  stringBuzz: number; // high-frequency bowstring midpoint flutter
  limbFlex: number; // extra limb bend in px
}

export interface SquashSpringState {
  squashX: number;
  squashY: number;
  squashVelX: number;
  squashVelY: number;
}

export interface FighterPoseState {
  headTilt: number; // radians
  headOffsetX: number; // local px (+ forward, - back)
  headOffsetY: number; // local px
  bodyTilt: number; // radians around waist
  breathScaleX: number;
  breathScaleY: number;
  bowRaise: number; // radians upward during celebration
}

/**
 * Computes realistic micro-vibration and extra recurve limb bend when an archer
 * holds the bow near full draw (> 68% power).
 */
export function computeBowTensionVibration(
  aimPower: number,
  isDrawing: boolean,
  time: number
): BowTensionState {
  if (!isDrawing) {
    return { tension: 0, jitterX: 0, jitterY: 0, stringBuzz: 0, limbFlex: 0 };
  }
  const clamped = Math.max(0.15, Math.min(1, aimPower));
  const rawTension = (clamped - 0.68) / 0.32;
  const tension = Math.max(0, Math.min(1, rawTension));
  // Smooth ease-in curve so tremor ramps dramatically near 90-100% power
  const intensity = tension * tension;
  const jitterX =
    intensity === 0 ? 0 : (Math.sin(time * 62) * 0.7 + Math.sin(time * 97 + 1.3) * 0.3) * intensity * 1.9;
  const jitterY =
    intensity === 0 ? 0 : (Math.cos(time * 71 + 0.4) * 0.65 + Math.sin(time * 113) * 0.35) * intensity * 2.2;
  const stringBuzz = intensity === 0 ? 0 : Math.sin(time * 88) * intensity * 2.6;
  const limbFlex = ((clamped - 0.15) / 0.85) * 6.5;

  return {
    tension,
    jitterX,
    jitterY,
    stringBuzz,
    limbFlex,
  };
}

/**
 * Damped second-order spring returning squash-and-stretch scale smoothly back to (1, 1)
 * with subtle elastic overshoot on impact, landing, and release.
 */
export function stepSquashSpring(state: SquashSpringState, dt: number): SquashSpringState {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  const stiffness = 175;
  const damping = 14.5;

  const ax = (1 - state.squashX) * stiffness - state.squashVelX * damping;
  const ay = (1 - state.squashY) * stiffness - state.squashVelY * damping;

  let vx = state.squashVelX + ax * safeDt;
  let vy = state.squashVelY + ay * safeDt;
  let sx = state.squashX + vx * safeDt;
  let sy = state.squashY + vy * safeDt;

  // Clamp extremes so rapid chained hits never invert or distort silhouettes
  sx = Math.max(0.68, Math.min(1.42, sx));
  sy = Math.max(0.64, Math.min(1.42, sy));

  // Settle neatly to exact rest once negligible
  if (Math.abs(sx - 1) < 0.002 && Math.abs(vx) < 0.01) {
    sx = 1;
    vx = 0;
  }
  if (Math.abs(sy - 1) < 0.002 && Math.abs(vy) < 0.01) {
    sy = 1;
    vy = 0;
  }

  return {
    squashX: sx,
    squashY: sy,
    squashVelX: vx,
    squashVelY: vy,
  };
}

/**
 * Subtle volume-preserving vertical stretch while soaring through the air during ragdoll knockback.
 */
export function computeAirborneStretch(
  ragdollVy: number,
  ragdollActive: boolean
): { stretchX: number; stretchY: number } {
  if (!ragdollActive) return { stretchX: 1, stretchY: 1 };
  const speedRatio = Math.min(1, Math.abs(ragdollVy) / 560);
  const stretchY = 1 + speedRatio * 0.14;
  const stretchX = 1 / Math.sqrt(stretchY);
  return { stretchX, stretchY };
}

/**
 * Computes expressive head/body tilt, recoil kickback, subtle idle breathing scale,
 * and celebratory cheer raise for Jagu & Poonam.
 */
export function computeFighterPose(params: {
  expression: FighterExpression;
  expressionTimer: number;
  hitFlash: number;
  recoil: number;
  isDrawing: boolean;
  aimPower: number;
  time: number;
  breathPhase: number;
}): FighterPoseState {
  const { expression, expressionTimer, hitFlash, recoil, isDrawing, aimPower, time, breathPhase } = params;
  const breath = Math.sin(time * 2.55 + breathPhase);

  // Subtle idle breathing expansion (volume-preserving chest rise/fall)
  const breathAmp = expression === 'ko' ? 0.006 : isDrawing ? 0.015 : 0.025;
  const breathScaleX = 1 + breath * breathAmp;
  const breathScaleY = 1 - breath * (breathAmp * 0.85);

  let headTilt = breath * 0.022;
  let headOffsetX = 0;
  let headOffsetY = breath * 1.9;
  let bodyTilt = breath * 0.012;
  let bowRaise = 0;

  if (expression === 'hurt') {
    // Crisp whip-back recoil tapering smoothly with micro-shudder right after impact
    const fade = Math.max(0, Math.min(1, expressionTimer / 1.05));
    const impactBoost = hitFlash > 0 ? 1.25 : 1;
    const shudder = Math.sin(time * 42) * 0.055 * fade;
    headTilt = (-0.28 * fade * impactBoost) + shudder;
    headOffsetX = -6.5 * fade * impactBoost;
    headOffsetY = -1.5 * fade;
    bodyTilt = -0.11 * fade * impactBoost;
  } else if (expression === 'victory') {
    // Energetic triumphant cheer bounce with joyful sway and raised bow arm
    const hop = Math.abs(Math.sin(time * 7.2));
    headTilt = Math.sin(time * 7.2) * 0.11;
    headOffsetY = -hop * 9;
    bodyTilt = Math.sin(time * 7.2) * 0.06;
    bowRaise = 0.62 + Math.sin(time * 14.4) * 0.12;
  } else if (expression === 'laugh' || expression === 'happy') {
    // Expressive celebratory tilt and chuckle bounce
    const bounce = Math.abs(Math.sin(time * (expression === 'laugh' ? 14 : 9.5)));
    const fade = expressionTimer > 0 ? Math.max(0.35, Math.min(1, expressionTimer / 0.8)) : 1;
    headTilt = Math.sin(time * (expression === 'laugh' ? 11 : 8)) * (expression === 'laugh' ? 0.13 : 0.09) * fade;
    headOffsetY = -bounce * (expression === 'laugh' ? 5.5 : 3.5) * fade;
    bodyTilt = headTilt * 0.45;
    bowRaise = 0.28 * fade + bounce * 0.1 * fade;
  } else if (expression === 'ko') {
    headTilt = -0.16;
    headOffsetX = -3;
  } else if (isDrawing || expression === 'aim') {
    // Focused lean into the shot, intensifying subtly at full draw
    const pull = Math.max(0, (aimPower - 0.15) / 0.85);
    headTilt = 0.055 + pull * 0.035;
    headOffsetX = 1.5 + pull * 1.5;
    bodyTilt = 0.025 + pull * 0.025;
  }

  // Crisp bow release kickback snap
  if (recoil > 0.01) {
    headTilt -= recoil * 0.1;
    headOffsetX -= recoil * 3.8;
    bodyTilt -= recoil * 0.065;
  }

  return {
    headTilt,
    headOffsetX,
    headOffsetY,
    bodyTilt,
    breathScaleX,
    breathScaleY,
    bowRaise,
  };
}
