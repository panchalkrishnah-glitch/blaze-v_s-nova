import { clampFighterWorldX, JAGU_MIN_FIGHTER_X, POONAM_MAX_FIGHTER_X } from './combat';
import type { BodyHitPart, FighterId } from './types';

export type RagdollState = 'STANDING' | 'RAGDOLL_FALLING' | 'RECOVERING';

/** Linear speed threshold in world meters/sec (100px = 1m -> 25 px/s = 0.25). */
export const RAGDOLL_SPEED_SCALE_PX_PER_UNIT = 100;
export const RAGDOLL_SETTLE_SPEED_UNITS = 0.25;
export const RAGDOLL_SETTLE_ANGULAR_SPEED = 0.03;
/** Must stay still on the ground for 600ms before starting get-up recovery. */
export const RAGDOLL_SETTLE_DURATION_SEC = 0.6;
/** Smooth ease-out cubic get-up interpolation duration (650ms). */
export const RAGDOLL_RECOVERY_DURATION_SEC = 0.65;

export const RAGDOLL_PHYSICS_GRAVITY = 1080;
export const RAGDOLL_AIR_DRAG = 0.72;
export const RAGDOLL_GROUND_FRICTION = 0.055;
export const RAGDOLL_AIR_ANGULAR_DRAG = 0.68;
export const RAGDOLL_GROUND_ANGULAR_DRAG = 0.04;
export const RAGDOLL_BOUNCE_RESTITUTION = 0.42;
export const RAGDOLL_KO_RESTITUTION = 0.36;
export const RAGDOLL_MIN_BOUNCE_VY = 135;

export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export function shortestAngleDelta(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface FighterRagdollRuntime {
  state: RagdollState;
  x: number;
  groundY: number;
  vx: number;
  vy: number;
  airOffsetY: number; // <= 0 airborne offset above groundY
  angle: number;
  angularVelocity: number;
  mass: number;
  fallTimer: number;
  settleTimer: number;
  recoveryElapsed: number;
  recoveryStartX: number;
  recoveryStartAirY: number;
  recoveryStartAngle: number;
  recoveryTargetX: number;
  recoveryTargetY: number;
  limbSwing: number;
}

export interface RagdollHitInput {
  fighterId: FighterId;
  x: number;
  groundY: number;
  arrowVx: number;
  arrowVy: number;
  shooterFacing: 1 | -1;
  bodyPart: BodyHitPart;
  isHead: boolean;
  isHeavy: boolean;
  isKo: boolean;
  knockbackMultiplier?: number;
}

export interface RagdollStepContext {
  hp: number;
  getTerrainHeight: (x: number) => number;
  getTerrainSlope: (x: number) => number;
  minX?: number;
  maxX?: number;
}

export interface RagdollStepOutput {
  state: RagdollState;
  x: number;
  groundY: number;
  vx: number;
  vy: number;
  airOffsetY: number;
  angle: number;
  angularVelocity: number;
  fallTimer: number;
  settleTimer: number;
  recovering: boolean;
  limbSwing: number;
  ragdollActive: boolean;
  bouncedOnGround: boolean;
  skiddingOnGround: boolean;
  recoveredNow: boolean;
  startedRecoveringNow: boolean;
}

function createRuntime(x = 0, groundY = 0): FighterRagdollRuntime {
  return {
    state: 'STANDING',
    x,
    groundY,
    vx: 0,
    vy: 0,
    airOffsetY: 0,
    angle: 0,
    angularVelocity: 0,
    mass: 1.0,
    fallTimer: 0,
    settleTimer: 0,
    recoveryElapsed: 0,
    recoveryStartX: x,
    recoveryStartAirY: 0,
    recoveryStartAngle: 0,
    recoveryTargetX: x,
    recoveryTargetY: groundY,
    limbSwing: 0,
  };
}

export class RagdollController {
  private runtimes: Record<FighterId, FighterRagdollRuntime>;

  constructor() {
    this.runtimes = {
      jagu: createRuntime(),
      poonam: createRuntime(),
    };
  }

  public getState(fighterId: FighterId): RagdollState {
    return this.runtimes[fighterId].state;
  }

  public getRuntime(fighterId: FighterId): Readonly<FighterRagdollRuntime> {
    return this.runtimes[fighterId];
  }

  public isFighterActive(fighterId: FighterId): boolean {
    const s = this.runtimes[fighterId].state;
    return s === 'RAGDOLL_FALLING' || s === 'RECOVERING';
  }

  public isAnyNonKoActive(jaguHp: number, poonamHp: number): boolean {
    const jaguActive = jaguHp > 0 && this.isFighterActive('jagu');
    const poonamActive = poonamHp > 0 && this.isFighterActive('poonam');
    return jaguActive || poonamActive;
  }

  public isAnyActive(): boolean {
    return this.isFighterActive('jagu') || this.isFighterActive('poonam');
  }

  public reset(fighterId: FighterId, x: number, groundY: number): void {
    this.runtimes[fighterId] = createRuntime(x, groundY);
  }

  public syncAnchor(fighterId: FighterId, x: number, groundY: number): void {
    const rt = this.runtimes[fighterId];
    if (rt.state === 'STANDING') {
      rt.x = x;
      rt.groundY = groundY;
      rt.airOffsetY = 0;
      rt.angle = 0;
      rt.vx = 0;
      rt.vy = 0;
      rt.angularVelocity = 0;
      rt.limbSwing = 0;
    }
  }

  /**
   * Triggers RAGDOLL_FALLING with an upward-angled impulse aligned with the projectile's
   * impact direction, weighted by hit zone (head/torso/limb) and fighter mass.
   */
  public triggerHit(input: RagdollHitInput): FighterRagdollRuntime {
    const rt = this.runtimes[input.fighterId];
    const isLimb = input.bodyPart === 'arm' || input.bodyPart === 'leg';
    const baseImpulse = input.isKo
      ? 980
      : input.isHead
      ? 720
      : input.isHeavy
      ? 560
      : isLimb
      ? 350
      : 460;
    const upwardLift = input.isKo
      ? 620
      : input.isHead
      ? 470
      : input.isHeavy
      ? 390
      : isLimb
      ? 265
      : 335;
    const baseSpin = input.isKo
      ? 7.8
      : input.isHead
      ? 6.1
      : input.isHeavy
      ? 4.4
      : isLimb
      ? 2.7
      : 3.5;

    const mult = input.knockbackMultiplier ?? 1.0;
    const arrowSpeed = Math.hypot(input.arrowVx, input.arrowVy);
    const dirX =
      arrowSpeed > 1
        ? input.arrowVx / arrowSpeed
        : input.shooterFacing;
    const dirSign = Math.abs(dirX) > 0.15 ? Math.sign(dirX) : input.shooterFacing;
    const arrowDirY = arrowSpeed > 1 ? input.arrowVy / arrowSpeed : -0.35;

    // Blend arrow direction with guaranteed upward launch arc for natural Bowmasters tumble
    const launchVx = (dirSign * Math.max(0.65, Math.abs(dirX)) * baseImpulse * mult) / rt.mass;
    const launchVy = -(upwardLift + Math.max(-90, -arrowDirY * 140)) * mult / rt.mass;
    const spinBoost = input.bodyPart === 'head' ? 1.12 : input.bodyPart === 'leg' ? -0.82 : 1.0;

    rt.state = 'RAGDOLL_FALLING';
    rt.x = input.x;
    rt.groundY = input.groundY;
    rt.vx = launchVx;
    rt.vy = Math.min(-180, launchVy);
    rt.airOffsetY = Math.min(rt.airOffsetY, -4);
    rt.angularVelocity = dirSign * baseSpin * spinBoost;
    rt.fallTimer = 0;
    rt.settleTimer = 0;
    rt.recoveryElapsed = 0;
    rt.limbSwing = 0;
    return rt;
  }

  public update(fighterId: FighterId, dt: number, ctx: RagdollStepContext): RagdollStepOutput {
    const rt = this.runtimes[fighterId];
    const minX = ctx.minX ?? JAGU_MIN_FIGHTER_X;
    const maxX = ctx.maxX ?? POONAM_MAX_FIGHTER_X;
    const clampX = (val: number) => Math.max(minX, Math.min(maxX, clampFighterWorldX(val)));
    const isKo = ctx.hp <= 0;

    let bouncedOnGround = false;
    let skiddingOnGround = false;
    let recoveredNow = false;
    let startedRecoveringNow = false;

    if (rt.state === 'STANDING') {
      rt.x = clampX(rt.x);
      rt.groundY = ctx.getTerrainHeight(rt.x);
      rt.vx = 0;
      rt.vy = 0;
      rt.airOffsetY = 0;
      rt.angle = 0;
      rt.angularVelocity = 0;
      rt.fallTimer = 0;
      rt.settleTimer = 0;
      rt.recoveryElapsed = 0;
      rt.limbSwing = 0;

      return {
        state: 'STANDING',
        x: rt.x,
        groundY: rt.groundY,
        vx: 0,
        vy: 0,
        airOffsetY: 0,
        angle: 0,
        angularVelocity: 0,
        fallTimer: 0,
        settleTimer: 0,
        recovering: false,
        limbSwing: 0,
        ragdollActive: false,
        bouncedOnGround: false,
        skiddingOnGround: false,
        recoveredNow: false,
        startedRecoveringNow: false,
      };
    }

    if (rt.state === 'RECOVERING') {
      if (isKo) {
        rt.state = 'RAGDOLL_FALLING';
      } else {
        rt.recoveryElapsed += dt;
        const progress = Math.max(0, Math.min(1, rt.recoveryElapsed / RAGDOLL_RECOVERY_DURATION_SEC));
        const eased = easeOutCubic(progress);

        rt.x = lerp(rt.recoveryStartX, rt.recoveryTargetX, eased);
        rt.groundY = ctx.getTerrainHeight(rt.x);
        rt.airOffsetY = Math.min(0, lerp(rt.recoveryStartAirY, 0, eased));
        rt.angle = rt.recoveryStartAngle + shortestAngleDelta(rt.recoveryStartAngle, 0) * eased;
        rt.vx = 0;
        rt.vy = 0;
        rt.angularVelocity = 0;
        rt.limbSwing = lerp(rt.limbSwing, 0, eased);

        if (progress >= 1) {
          rt.state = 'STANDING';
          rt.x = rt.recoveryTargetX;
          rt.groundY = rt.recoveryTargetY;
          rt.airOffsetY = 0;
          rt.angle = 0;
          rt.limbSwing = 0;
          rt.settleTimer = 0;
          rt.fallTimer = 0;
          rt.recoveryElapsed = 0;
          recoveredNow = true;
        }

        return {
          state: rt.state,
          x: rt.x,
          groundY: rt.groundY,
          vx: 0,
          vy: 0,
          airOffsetY: rt.airOffsetY,
          angle: rt.angle,
          angularVelocity: 0,
          fallTimer: 0,
          settleTimer: 0,
          recovering: rt.state === 'RECOVERING',
          limbSwing: rt.limbSwing,
          ragdollActive: rt.state !== 'STANDING',
          bouncedOnGround: false,
          skiddingOnGround: false,
          recoveredNow,
          startedRecoveringNow: false,
        };
      }
    }

    // RAGDOLL_FALLING physics integration
    rt.fallTimer += dt;
    const prevGroundY = rt.groundY;
    const nextX = clampX(rt.x + rt.vx * dt);
    const hitBound = nextX !== rt.x + rt.vx * dt;
    const nextGroundY = ctx.getTerrainHeight(nextX);
    const groundDeltaY = nextGroundY - prevGroundY;

    rt.x = nextX;
    rt.groundY = nextGroundY;
    if (hitBound) {
      rt.vx *= -0.35;
    }

    // Compensate vertical clearance when ground falls into a pit or rises onto a mound
    rt.airOffsetY -= groundDeltaY;

    const inAir = rt.airOffsetY < -0.5 || rt.vy < 0;
    if (inAir) {
      rt.vy += RAGDOLL_PHYSICS_GRAVITY * dt;
      rt.airOffsetY += rt.vy * dt;
      rt.vx *= Math.pow(RAGDOLL_AIR_DRAG, dt);
      rt.angle += rt.angularVelocity * dt;
      rt.angularVelocity *= Math.pow(RAGDOLL_AIR_ANGULAR_DRAG, dt);
      rt.limbSwing =
        Math.sin(rt.fallTimer * 12) * Math.min(0.45, Math.abs(rt.angularVelocity) * 0.14);
    } else {
      rt.airOffsetY = 0;
      rt.vy = 0;
      // Apply terrain slope gravity while actively sliding along hills or into pits
      if (Math.abs(rt.vx) >= 24) {
        const slope = ctx.getTerrainSlope(rt.x);
        rt.vx += slope * 280 * dt;
        if (Math.abs(rt.vx) > 2200) {
          rt.vx = Math.sign(rt.vx) * 2200;
        }
      }
      rt.vx *= Math.pow(RAGDOLL_GROUND_FRICTION, dt);
      rt.angularVelocity *= Math.pow(RAGDOLL_GROUND_ANGULAR_DRAG, dt);

      const slumpSign = rt.angle >= 0 ? 1 : -1;
      const slumpTarget = isKo
        ? slumpSign * 1.38
        : Math.abs(rt.angle) > 0.25
        ? slumpSign * Math.min(1.18, Math.max(0.55, Math.abs(rt.angle)))
        : 0;
      rt.angle += (slumpTarget - rt.angle) * (1 - Math.exp(-5.8 * dt));
      rt.limbSwing *= Math.pow(0.08, dt);

      if (Math.abs(rt.vx) > 55) {
        skiddingOnGround = true;
      }
    }

    // Strict ground collision clamp (never sink into hills/pits) + bounce damping
    if (rt.airOffsetY >= 0) {
      rt.airOffsetY = 0;
      if (rt.vy > RAGDOLL_MIN_BOUNCE_VY) {
        bouncedOnGround = true;
        rt.vy = -rt.vy * (isKo ? RAGDOLL_KO_RESTITUTION : RAGDOLL_BOUNCE_RESTITUTION);
        rt.vx *= 0.72;
        rt.angularVelocity *= -0.5;
        if (Math.abs(rt.angularVelocity) < 0.8 && Math.abs(rt.vx) > 80) {
          rt.angularVelocity = Math.sign(rt.vx) * 1.5;
        }
      } else if (rt.vy > 0) {
        rt.vy = 0;
      }
    }

    // Keep resting slump angle readable
    const maxAngle = isKo ? 1.46 : 1.38;
    if (rt.angle > maxAngle) {
      rt.angle = maxAngle;
      rt.angularVelocity *= -0.25;
    } else if (rt.angle < -maxAngle) {
      rt.angle = -maxAngle;
      rt.angularVelocity *= -0.25;
    }

    // Settle Detection: linear speed < 0.25 (25 px/s) AND |angularVelocity| < 0.03 for 600ms
    const speedUnits = Math.hypot(rt.vx, rt.vy) / RAGDOLL_SPEED_SCALE_PX_PER_UNIT;
    const onGround = rt.airOffsetY >= -1.5 && Math.abs(rt.vy) <= 12;
    const stillAngular = Math.abs(rt.angularVelocity) < RAGDOLL_SETTLE_ANGULAR_SPEED;

    if (!isKo) {
      if (onGround && speedUnits < RAGDOLL_SETTLE_SPEED_UNITS && stillAngular) {
        rt.vx = 0;
        rt.vy = 0;
        rt.angularVelocity = 0;
        rt.settleTimer += dt;
        if (rt.settleTimer >= RAGDOLL_SETTLE_DURATION_SEC) {
          const restX = clampX(rt.x);
          rt.state = 'RECOVERING';
          rt.recoveryElapsed = 0;
          rt.recoveryStartX = restX;
          rt.recoveryStartAirY = rt.airOffsetY;
          rt.recoveryStartAngle = rt.angle;
          rt.recoveryTargetX = restX;
          rt.recoveryTargetY = ctx.getTerrainHeight(restX);
          rt.settleTimer = 0;
          startedRecoveringNow = true;
        }
      } else {
        rt.settleTimer = 0;
      }
    }

    return {
      state: rt.state,
      x: rt.x,
      groundY: rt.groundY,
      vx: rt.vx,
      vy: rt.vy,
      airOffsetY: rt.airOffsetY,
      angle: rt.angle,
      angularVelocity: rt.angularVelocity,
      fallTimer: rt.fallTimer,
      settleTimer: rt.settleTimer,
      recovering: rt.state === 'RECOVERING',
      limbSwing: rt.limbSwing,
      ragdollActive: true,
      bouncedOnGround,
      skiddingOnGround,
      recoveredNow,
      startedRecoveringNow,
    };
  }
}
