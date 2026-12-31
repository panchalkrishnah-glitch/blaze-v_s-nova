import type { BodyHitPart } from './types';

export interface RagdollStepInput {
  knockOffset: number;
  knockVel: number;
  ragdollY: number;
  ragdollVy: number;
  ragdollAngle: number;
  ragdollAngVel: number;
  ragdollTimer: number;
  isKo: boolean;
}

export interface RagdollStepResult extends RagdollStepInput {
  ragdollActive: boolean;
  bouncedOnGround: boolean;
  skiddingOnGround: boolean;
}

export const RAGDOLL_GRAVITY = 1040;
export const RAGDOLL_REST_DELAY = 0.48;
export const MAX_KNOCK_OFFSET = 1250;
export const JAGU_MIN_FIGHTER_X = -650;
export const POONAM_MAX_FIGHTER_X = 5250;

/**
 * Clamps a fighter's permanent horizontal battlefield position so knockback can push
 * characters far back while keeping them safely on rendered terrain and in range.
 */
export function clampFighterWorldX(x: number): number {
  return Math.max(JAGU_MIN_FIGHTER_X, Math.min(POONAM_MAX_FIGHTER_X, x));
}

/**
 * Pure Bowmasters-style ragdoll knockback + ground bounce + tumble + upright recovery step.
 * Coordinates use ragdollY <= 0 for airborne height above the fighter's ground contact.
 * Horizontal knockback is PERMANENT: after tumbling and settling, the fighter stands back
 * upright right at the pushed-back position instead of sliding back to spawn.
 */
export function stepRagdollKnockback(input: RagdollStepInput, dt: number): RagdollStepResult {
  let {
    knockOffset,
    knockVel,
    ragdollAngle,
    ragdollTimer,
    isKo,
  } = input;

  knockOffset += knockVel * dt;
  knockVel *= Math.pow(0.08, dt);
  if (!isKo && Math.abs(knockVel) < 18) {
    knockVel = 0;
  }

  const MAX_RECOIL_ANGLE = 0.35; // ~20 degrees
  const FALL_ANGLE = 0.65; // ~37 degrees one-way fall when KO

  if (isKo) {
    const targetAngle = FALL_ANGLE * (knockVel >= 0 ? 1 : -1);
    ragdollAngle += (targetAngle - ragdollAngle) * Math.min(1, dt * 6.5);
  } else {
    if (Math.abs(knockVel) > 4 || ragdollTimer > 0) {
      ragdollTimer += dt;
      const recoilTarget = Math.max(-MAX_RECOIL_ANGLE, Math.min(MAX_RECOIL_ANGLE, -Math.sign(knockVel || 1) * 0.32));
      ragdollAngle += (recoilTarget - ragdollAngle) * Math.min(1, dt * 10);
      if (ragdollTimer > 0.45 && Math.abs(knockVel) < 15) {
        ragdollTimer = 0;
      }
    } else {
      ragdollAngle += (0 - ragdollAngle) * Math.min(1, dt * 7.5);
      ragdollTimer = 0;
    }
  }

  if (Math.abs(knockOffset) > MAX_KNOCK_OFFSET) {
    knockOffset = Math.sign(knockOffset) * MAX_KNOCK_OFFSET;
    knockVel = 0;
  }

  const ragdollActive = Math.abs(knockVel) > 5 || Math.abs(ragdollAngle) > 0.02 || isKo;

  return {
    knockOffset,
    knockVel,
    ragdollY: 0,
    ragdollVy: 0,
    ragdollAngle,
    ragdollAngVel: 0,
    ragdollTimer,
    isKo,
    ragdollActive,
    bouncedOnGround: false,
    skiddingOnGround: false,
  };
}

/**
 * Computes stronger Bowmasters-style initial launch impulse so every hit pushes
 * the fighter noticeably farther back horizontally and tumbles them across the terrain.
 */
export function computeHitKnockbackImpulse(
  shooterFacing: 1 | -1,
  isHead: boolean,
  isHeavy: boolean,
  isWinningHit: boolean,
  bodyPart?: BodyHitPart
): { vx: number; vy: number; angVel: number } {
  // Exponential slide decay (k = -ln(0.08) ~= 2.526) -> distance ~= vx / 2.526 (100px = 1m):
  // Normal hit: ~3.4m (340px), Heavy: ~4.8m (480px), Headshot: ~7.8m (780px), Fatality: ~10.5m (1050px, 6+ char widths).
  const isLimb = bodyPart === 'arm' || bodyPart === 'leg';
  const baseVx = isWinningHit ? 2650 : isHead ? 1970 : isHeavy ? 1210 : isLimb ? 730 : 860;
  return {
    vx: shooterFacing * baseVx,
    vy: 0,
    angVel: 0,
  };
}

/**
 * Classifies an arrow impact on a fighter into a specific anatomical zone for
 * part-specific X-ray skeletons and localized bleeding.
 */
export function classifyBodyHitPart(
  fighter: { x: number; y: number; facing: 1 | -1; knockOffset?: number },
  zone: 'head' | 'body',
  impactX: number,
  impactY: number
): BodyHitPart {
  if (zone === 'head') return 'head';
  const relY = impactY - fighter.y; // negative = above ground
  const relX = (impactX - (fighter.x + (fighter.knockOffset ?? 0))) * fighter.facing;

  if (relY >= -46) return 'leg';
  if (relX >= 22 && relY >= -134 && relY < -74) return 'arm';
  return 'torso';
}

/**
 * Rotates a body-relative stuck arrow offset around the fighter's ground pivot so arrows
 * remain visibly lodged in the hit bone as the fighter tumbles and gets back up.
 */
export function transformStuckArrowOffset(
  offsetX: number,
  offsetY: number,
  angle: number
): { x: number; y: number } {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    x: offsetX * c - offsetY * s,
    y: offsetX * s + offsetY * c,
  };
}

export interface ArticulatedRagdollInput {
  knockOffset: number;
  knockVel: number;
  ragdollY: number; // <= 0 airborne offset above groundY
  ragdollVy: number;
  ragdollAngle: number;
  ragdollAngVel: number;
  ragdollTimer: number;
  settleTimer: number;
  recovering: boolean;
  limbSwing: number;
  isKo: boolean;
}

export interface ArticulatedRagdollResult extends ArticulatedRagdollInput {
  ragdollActive: boolean;
  bouncedOnGround: boolean;
  skiddingOnGround: boolean;
  recoveredNow: boolean;
}

/** 0.2 m/s equivalent in Bow Bashers world scale (100px = 1m). */
export const RAGDOLL_SETTLE_SPEED_THRESHOLD = 20;
/** Must remain below settle speed on the ground for 0.6s before standing recovery begins. */
export const RAGDOLL_SETTLE_DURATION = 0.6;
export const ARTICULATED_GRAVITY = 1080;

/**
 * Computes Bowmasters-style articulated airborne knockback impulse driven by hit zone
 * (Head 2x forceful launch + spin, Heavy strong arc, Torso balanced, Limbs lighter).
 */
export function computeArticulatedRagdollImpulse(
  shooterFacing: 1 | -1,
  isHead: boolean,
  isHeavy: boolean,
  isWinningHit: boolean,
  bodyPart?: BodyHitPart
): { vx: number; vy: number; angVel: number } {
  const isLimb = bodyPart === 'arm' || bodyPart === 'leg';
  const vxMag = isWinningHit ? 980 : isHead ? 720 : isHeavy ? 560 : isLimb ? 340 : 450;
  const vyMag = isWinningHit ? 620 : isHead ? 470 : isHeavy ? 380 : isLimb ? 260 : 320;
  const spinMag = isWinningHit ? 7.8 : isHead ? 6.2 : isHeavy ? 4.4 : isLimb ? 2.6 : 3.4;
  return {
    vx: shooterFacing * vxMag,
    vy: -vyMag,
    angVel: shooterFacing * spinMag,
  };
}

/**
 * Steps a Bowmasters-style dynamic ragdoll body with airborne arc, gravity, terrain-aware
 * ground bounce (via groundDeltaY), skid friction, angular tumble, 0.6s settle check
 * (speed < 0.2 m/s = 20 px/s), and smooth lerp recovery back to an upright standing pose.
 */
export function stepArticulatedRagdoll(
  input: ArticulatedRagdollInput,
  dt: number,
  groundDeltaY = 0
): ArticulatedRagdollResult {
  let {
    knockOffset,
    knockVel,
    ragdollY,
    ragdollVy,
    ragdollAngle,
    ragdollAngVel,
    ragdollTimer,
    settleTimer,
    recovering,
    limbSwing,
    isKo,
  } = input;

  let bouncedOnGround = false;
  let skiddingOnGround = false;
  let recoveredNow = false;

  // Recovering phase: smoothly lerp back to standing pose right at the settled position
  if (!isKo && recovering) {
    const lerpRate = 1 - Math.exp(-7.5 * dt);
    ragdollAngle += (0 - ragdollAngle) * lerpRate;
    ragdollY += (0 - ragdollY) * lerpRate;
    limbSwing += (0 - limbSwing) * lerpRate;
    knockVel = 0;
    ragdollVy = 0;
    ragdollAngVel = 0;
    ragdollTimer = 0;

    if (Math.abs(ragdollAngle) < 0.015 && Math.abs(ragdollY) < 0.8) {
      ragdollAngle = 0;
      ragdollY = 0;
      limbSwing = 0;
      recovering = false;
      settleTimer = 0;
      recoveredNow = true;
    }

    return {
      knockOffset,
      knockVel,
      ragdollY,
      ragdollVy,
      ragdollAngle,
      ragdollAngVel,
      ragdollTimer,
      settleTimer,
      recovering,
      limbSwing,
      isKo,
      ragdollActive: !recoveredNow,
      bouncedOnGround: false,
      skiddingOnGround: false,
      recoveredNow,
    };
  }

  const wasActive =
    Math.abs(knockVel) > 4 ||
    Math.abs(ragdollVy) > 4 ||
    ragdollY < -0.5 ||
    Math.abs(ragdollAngle) > 0.02 ||
    Math.abs(ragdollAngVel) > 0.04 ||
    settleTimer > 0 ||
    isKo;

  if (!wasActive) {
    return {
      knockOffset,
      knockVel: 0,
      ragdollY: 0,
      ragdollVy: 0,
      ragdollAngle: 0,
      ragdollAngVel: 0,
      ragdollTimer: 0,
      settleTimer: 0,
      recovering: false,
      limbSwing: 0,
      isKo,
      ragdollActive: false,
      bouncedOnGround: false,
      skiddingOnGround: false,
      recoveredNow: false,
    };
  }

  ragdollTimer += dt;
  // Integrate horizontal velocity and compensate ragdollY when ground elevation changes beneath
  knockOffset += knockVel * dt;
  ragdollY -= groundDeltaY; // if ground drops into a pit (deltaY > 0), fighter is higher above new ground

  const inAir = ragdollY < -0.5 || ragdollVy < 0;
  if (inAir) {
    ragdollVy += ARTICULATED_GRAVITY * dt;
    ragdollY += ragdollVy * dt;
    knockVel *= Math.pow(0.72, dt);
    ragdollAngle += ragdollAngVel * dt;
    ragdollAngVel *= Math.pow(0.68, dt);
    limbSwing = Math.sin(ragdollTimer * 12) * Math.min(0.45, Math.abs(ragdollAngVel) * 0.14);
  } else {
    ragdollY = 0;
    ragdollVy = 0;
    knockVel *= Math.pow(0.06, dt);
    ragdollAngVel *= Math.pow(0.05, dt);
    // Settle naturally toward resting ground slump angle (~±68° on side/back)
    const slumpSign = ragdollAngle >= 0 ? 1 : -1;
    const slumpTarget = isKo
      ? slumpSign * 1.38
      : Math.abs(ragdollAngle) > 0.25
      ? slumpSign * Math.min(1.18, Math.max(0.55, Math.abs(ragdollAngle)))
      : 0;
    ragdollAngle += (slumpTarget - ragdollAngle) * (1 - Math.exp(-5.5 * dt));
    limbSwing *= Math.pow(0.08, dt);
    if (Math.abs(knockVel) > 55) {
      skiddingOnGround = true;
    }
  }

  // Ground collision & juicy Bowmasters bounce with restitution (clamp strictly <= 0 so fighters never sink into hills/pits)
  if (ragdollY >= 0) {
    ragdollY = 0;
    if (ragdollVy > 135) {
      bouncedOnGround = true;
      ragdollVy = -ragdollVy * (isKo ? 0.36 : 0.42);
      knockVel *= 0.72;
      ragdollAngVel *= -0.52;
      if (Math.abs(ragdollAngVel) < 0.8 && Math.abs(knockVel) > 80) {
        ragdollAngVel = Math.sign(knockVel) * 1.6;
      }
    } else if (ragdollVy > 0) {
      ragdollVy = 0;
    }
  }

  // Clamp max ragdoll spin angle for clean readability
  const maxAngle = isKo ? 1.46 : 1.38;
  if (ragdollAngle > maxAngle) {
    ragdollAngle = maxAngle;
    ragdollAngVel *= -0.25;
  } else if (ragdollAngle < -maxAngle) {
    ragdollAngle = -maxAngle;
    ragdollAngVel *= -0.25;
  }

  if (Math.abs(knockOffset) > MAX_KNOCK_OFFSET) {
    knockOffset = Math.sign(knockOffset) * MAX_KNOCK_OFFSET;
    knockVel = 0;
  }

  const speed = Math.hypot(knockVel, ragdollVy);
  const onGround = ragdollY >= -1.5 && Math.abs(ragdollVy) <= 10;

  if (!isKo) {
    if (onGround && speed < RAGDOLL_SETTLE_SPEED_THRESHOLD) {
      knockVel = 0;
      ragdollAngVel = 0;
      settleTimer += dt;
      if (settleTimer >= RAGDOLL_SETTLE_DURATION) {
        recovering = true;
      }
    } else {
      settleTimer = 0;
    }
  }

  return {
    knockOffset,
    knockVel,
    ragdollY,
    ragdollVy,
    ragdollAngle,
    ragdollAngVel,
    ragdollTimer,
    settleTimer,
    recovering,
    limbSwing,
    isKo,
    ragdollActive: true,
    bouncedOnGround,
    skiddingOnGround,
    recoveredNow,
  };
}

