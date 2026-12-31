import type { FighterId } from './types';

export const BLOOD_COLOR_BRIGHT = '#d90429';
export const BLOOD_COLOR_DARK = '#8d0801';
export const BLOOD_COLORS: readonly [string, string] = [BLOOD_COLOR_BRIGHT, BLOOD_COLOR_DARK];

export const MAX_TERRAIN_DECALS = 300;
export const MAX_BODY_STAINS_PER_FIGHTER = 12;
export const MAX_ACTIVE_DROPLETS = 420;
export const FATALITY_FOUNTAIN_DURATION = 2.5;
export const BLOOD_GRAVITY = 820;
export const BLOOD_AIR_DRAG = 0.72;
export const BLOOD_STAIN_GROW_RATE = 14;

export interface BloodDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'burst' | 'trail' | 'fountain';
}

export interface BloodTerrainDecal {
  x: number;
  y: number;
  radiusX: number;
  radiusY: number;
  slopeAngle: number;
  color: string;
  alpha: number;
}

export interface BloodBodyStain {
  fighterId: FighterId;
  localX: number;
  localY: number;
  radius: number;
  targetRadius: number;
  angle: number;
  color: string;
  alpha: number;
  isWound: boolean;
}

export interface BloodFountain {
  fighterId: FighterId;
  localX: number;
  localY: number;
  facing: number;
  remaining: number;
  emitAccumulator: number;
}

export interface BloodImpactInput {
  x: number;
  y: number;
  vx: number;
  vy: number;
  isHead?: boolean;
  isKo?: boolean;
  isHeavy?: boolean;
  count?: number;
}

export interface BloodBodyStainInput {
  fighterId: FighterId;
  localX: number;
  localY: number;
  targetRadius: number;
  angle?: number;
  isWound?: boolean;
}

export interface BloodFountainInput {
  fighterId: FighterId;
  localX: number;
  localY: number;
  facing: number;
  duration?: number;
}

export interface BloodUpdateContext {
  getTerrainHeight: (x: number) => number;
  getTerrainSlopeAngle: (x: number) => number;
  getWoundWorldPos: (fighterId: FighterId, localX: number, localY: number) => { x: number; y: number };
}

export class BloodSystem {
  private droplets: BloodDroplet[] = [];
  private decals: BloodTerrainDecal[] = [];
  private bodyStains: Record<FighterId, BloodBodyStain[]> = {
    jagu: [],
    poonam: [],
  };
  private fountains: BloodFountain[] = [];
  private trailCooldowns: Record<FighterId, number> = {
    jagu: 0,
    poonam: 0,
  };
  private dripCooldowns: Record<FighterId, number> = {
    jagu: 0,
    poonam: 0,
  };
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  public get dropletCount(): number {
    return this.droplets.length;
  }

  public get decalCount(): number {
    return this.decals.length;
  }

  public get fountainCount(): number {
    return this.fountains.length;
  }

  public getDroplets(): readonly BloodDroplet[] {
    return this.droplets;
  }

  public getDecals(): readonly BloodTerrainDecal[] {
    return this.decals;
  }

  public getBodyStains(fighterId: FighterId): readonly BloodBodyStain[] {
    return this.bodyStains[fighterId];
  }

  public hasActiveFountain(fighterId: FighterId): boolean {
    return this.fountains.some((f) => f.fighterId === fighterId && f.remaining > 0);
  }

  public reset(): void {
    this.droplets = [];
    this.decals = [];
    this.bodyStains = {
      jagu: [],
      poonam: [],
    };
    this.fountains = [];
    this.trailCooldowns = {
      jagu: 0,
      poonam: 0,
    };
    this.dripCooldowns = {
      jagu: 0,
      poonam: 0,
    };
  }

  private pickColor(): string {
    return this.rng() < 0.62 ? BLOOD_COLOR_BRIGHT : BLOOD_COLOR_DARK;
  }

  private pushDroplet(drop: BloodDroplet): void {
    if (this.droplets.length >= MAX_ACTIVE_DROPLETS) {
      this.droplets.shift();
    }
    this.droplets.push(drop);
  }

  private pushDecal(decal: BloodTerrainDecal): void {
    if (this.decals.length >= MAX_TERRAIN_DECALS) {
      this.decals.shift();
    }
    this.decals.push(decal);
  }

  /**
   * Directional impact burst aligned strictly with the projectile velocity vector.
   * Emits 25–40 crimson vector droplets (#d90429 / #8d0801).
   */
  public spawnImpactBurst(input: BloodImpactInput): number {
    const rawCount =
      input.count ??
      (input.isKo ? 40 : input.isHead ? 36 : input.isHeavy ? 32 : 28);
    const count = Math.max(25, Math.min(40, Math.round(rawCount)));

    const speedSq = input.vx * input.vx + input.vy * input.vy;
    const baseAngle = speedSq > 0.0001 ? Math.atan2(input.vy, input.vx) : 0;
    const coneHalfAngle = input.isKo ? 0.68 : input.isHead ? 0.58 : 0.48;
    const minSpeed = input.isKo ? 260 : input.isHead ? 220 : 175;
    const maxSpeed = input.isKo ? 660 : input.isHead ? 560 : 460;

    for (let i = 0; i < count; i++) {
      const spread = (this.rng() * 2 - 1) * coneHalfAngle;
      const angle = baseAngle + spread;
      const speed = minSpeed + this.rng() * (maxSpeed - minSpeed);
      const radius = (input.isKo || input.isHead ? 3.2 : 2.6) + this.rng() * 3.4;
      const maxLife = 1.15 + this.rng() * 0.95;

      this.pushDroplet({
        x: input.x + (this.rng() - 0.5) * 6,
        y: input.y + (this.rng() - 0.5) * 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (35 + this.rng() * 85),
        radius,
        color: this.pickColor(),
        alpha: 0.98,
        life: maxLife,
        maxLife,
        kind: 'burst',
      });
    }

    return count;
  }

  /**
   * Registers a growing blood stain anchored in the hit fighter's local space.
   * Moves and rotates automatically with the character during ragdoll knockback.
   */
  public addBodyStain(input: BloodBodyStainInput): void {
    const stains = this.bodyStains[input.fighterId];
    const targetRadius = Math.max(4, Math.min(20, input.targetRadius));
    stains.push({
      fighterId: input.fighterId,
      localX: input.localX,
      localY: input.localY,
      radius: Math.max(2, targetRadius * 0.28),
      targetRadius,
      angle: input.angle ?? 0,
      color: this.pickColor(),
      alpha: 0.88,
      isWound: input.isWound !== false,
    });
    if (stains.length > MAX_BODY_STAINS_PER_FIGHTER) {
      stains.shift();
    }
  }

  /**
   * Continuously drips small droplets from active wound points while the fighter
   * flies backward or skids in ragdoll/knockback state.
   */
  public emitBleedingTrail(
    fighterId: FighterId,
    dt: number,
    knockSpeed: number,
    isAirborne: boolean,
    getWoundWorldPos: (id: FighterId, localX: number, localY: number) => { x: number; y: number }
  ): void {
    const stains = this.bodyStains[fighterId];
    if (stains.length === 0) return;

    const movingFast = isAirborne || Math.abs(knockSpeed) > 85;
    if (!movingFast) {
      this.trailCooldowns[fighterId] = 0;
      return;
    }

    this.trailCooldowns[fighterId] -= dt;
    if (this.trailCooldowns[fighterId] > 0) return;

    this.trailCooldowns[fighterId] = isAirborne ? 0.035 : 0.055;
    const wound = stains[stains.length - 1];
    const pos = getWoundWorldPos(fighterId, wound.localX, wound.localY);
    const drips = isAirborne ? 2 : 1;

    for (let i = 0; i < drips; i++) {
      const maxLife = 0.9 + this.rng() * 0.55;
      this.pushDroplet({
        x: pos.x + (this.rng() - 0.5) * 6,
        y: pos.y + (this.rng() - 0.5) * 6,
        vx: -knockSpeed * 0.12 + (this.rng() - 0.5) * 70,
        vy: -25 + this.rng() * 75,
        radius: 2.2 + this.rng() * 2.4,
        color: this.pickColor(),
        alpha: 0.95,
        life: maxLife,
        maxLife,
        kind: 'trail',
      });
    }
  }

  /**
   * Continuously drips crimson blood droplets (#d90429 / #8d0801) straight from
   * every active wound point — whether the character is tumbling in ragdoll or
   * standing back up with an embedded arrow — painting persistent terrain splatters below.
   */
  public emitWoundDrips(
    fighterId: FighterId,
    dt: number,
    getWoundWorldPos: (id: FighterId, localX: number, localY: number) => { x: number; y: number }
  ): void {
    const stains = this.bodyStains[fighterId];
    if (stains.length === 0) return;

    this.dripCooldowns[fighterId] -= dt;
    if (this.dripCooldowns[fighterId] > 0) return;

    this.dripCooldowns[fighterId] = 0.22 + this.rng() * 0.14;
    const recentStart = Math.max(0, stains.length - 3);
    for (let i = recentStart; i < stains.length; i++) {
      const wound = stains[i];
      const pos = getWoundWorldPos(fighterId, wound.localX, wound.localY);
      const maxLife = 1.15 + this.rng() * 0.45;
      this.pushDroplet({
        x: pos.x + (this.rng() - 0.5) * 4,
        y: pos.y + 3,
        vx: (this.rng() - 0.5) * 28,
        vy: 12 + this.rng() * 34,
        radius: 2.3 + this.rng() * 1.9,
        color: this.pickColor(),
        alpha: 0.96,
        life: maxLife,
        maxLife,
        kind: 'trail',
      });
    }
  }

  /**
   * Triggers a continuous arcing cartoon blood fountain from the wound/joint
   * for 2.5 seconds on Fatality (HP === 0 or lethal headshot).
   */
  public startFatalityFountain(input: BloodFountainInput): void {
    const duration = input.duration ?? FATALITY_FOUNTAIN_DURATION;
    this.fountains.push({
      fighterId: input.fighterId,
      localX: input.localX,
      localY: input.localY,
      facing: input.facing === -1 ? -1 : 1,
      remaining: duration,
      emitAccumulator: 0,
    });
  }

  /**
   * Steps droplet physics (gravity + air drag), converts terrain impacts into
   * flat slope-aligned ellipse decals (capped at 300), grows body stains, and
   * updates active Fatality fountains.
   */
  public update(dt: number, ctx: BloodUpdateContext): void {
    if (dt <= 0) return;

    // 1. Smoothly grow body-attached blood stains
    for (const id of ['jagu', 'poonam'] as const) {
      for (const stain of this.bodyStains[id]) {
        if (stain.radius < stain.targetRadius) {
          stain.radius = Math.min(stain.targetRadius, stain.radius + BLOOD_STAIN_GROW_RATE * dt);
        }
      }
    }

    // 2. Step active 2.5s Fatality arcing blood fountains
    for (let i = this.fountains.length - 1; i >= 0; i--) {
      const f = this.fountains[i];
      f.remaining -= dt;
      if (f.remaining <= 0) {
        this.fountains.splice(i, 1);
        continue;
      }

      const emitInterval = 0.028;
      f.emitAccumulator += dt;
      const origin = ctx.getWoundWorldPos(f.fighterId, f.localX, f.localY);
      const strength = Math.min(1, 0.45 + (f.remaining / FATALITY_FOUNTAIN_DURATION) * 0.55);

      while (f.emitAccumulator >= emitInterval) {
        f.emitAccumulator -= emitInterval;
        const dropletsPerTick = 2;
        for (let k = 0; k < dropletsPerTick; k++) {
          const arcAngle = -Math.PI * 0.5 + f.facing * (0.28 + (this.rng() - 0.5) * 0.44);
          const speed = (220 + this.rng() * 240) * strength;
          const maxLife = 1.25 + this.rng() * 0.75;
          this.pushDroplet({
            x: origin.x + (this.rng() - 0.5) * 5,
            y: origin.y + (this.rng() - 0.5) * 5,
            vx: Math.cos(arcAngle) * speed,
            vy: Math.sin(arcAngle) * speed,
            radius: 3.0 + this.rng() * 3.0,
            color: this.pickColor(),
            alpha: 0.98,
            life: maxLife,
            maxLife,
            kind: 'fountain',
          });
        }
      }
    }

    // 3. Step all flying droplets with gravity and air drag
    const dragFactor = Math.exp(-BLOOD_AIR_DRAG * dt);
    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const d = this.droplets[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.droplets.splice(i, 1);
        continue;
      }

      d.vx *= dragFactor;
      d.vy = d.vy * dragFactor + BLOOD_GRAVITY * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;

      const groundY = ctx.getTerrainHeight(d.x);
      if (d.y >= groundY) {
        const slopeAngle = ctx.getTerrainSlopeAngle(d.x);
        const speed = Math.hypot(d.vx, d.vy);
        const stretch = Math.min(2.6, 1.3 + speed / 420);
        const radiusX = Math.max(4.5, d.radius * stretch * 1.45);
        const radiusY = Math.max(2.0, d.radius * 0.52);

        this.pushDecal({
          x: d.x,
          y: groundY + 1.5,
          radiusX,
          radiusY,
          slopeAngle,
          color: d.color,
          alpha: 0.9,
        });
        this.droplets.splice(i, 1);
        continue;
      }

      d.alpha = Math.min(1, d.life / Math.max(0.18, d.maxLife * 0.35));
    }
  }

  /**
   * Pure Canvas 2D vector persistent ground splatter decals rotated along the terrain slope.
   */
  public drawTerrainDecals(ctx: CanvasRenderingContext2D): void {
    if (this.decals.length === 0) return;

    ctx.save();
    for (let i = 0; i < this.decals.length; i++) {
      const decal = this.decals[i];
      ctx.save();
      ctx.translate(decal.x, decal.y);
      ctx.rotate(decal.slopeAngle);
      ctx.globalAlpha = decal.alpha;

      // Primary flat stretched ellipse aligned with ground slope contour
      ctx.fillStyle = decal.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, decal.radiusX, decal.radiusY, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle darker accent core on larger decals for crisp cartoon readability
      if (decal.radiusX >= 9) {
        ctx.fillStyle = decal.color === BLOOD_COLOR_BRIGHT ? BLOOD_COLOR_DARK : BLOOD_COLOR_BRIGHT;
        ctx.globalAlpha = decal.alpha * 0.5;
        ctx.beginPath();
        ctx.ellipse(-decal.radiusX * 0.14, 0, decal.radiusX * 0.52, decal.radiusY * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Pure Canvas 2D growing stain circles drawn inside the fighter's local facing & ragdoll transform.
   */
  public drawBodyStains(ctx: CanvasRenderingContext2D, fighterId: FighterId): void {
    const stains = this.bodyStains[fighterId];
    if (stains.length === 0) return;

    ctx.save();
    for (let i = 0; i < stains.length; i++) {
      const s = stains[i];
      ctx.save();
      ctx.translate(s.localX, s.localY);
      ctx.rotate(s.angle);

      // Outer dark rim circle
      ctx.globalAlpha = s.alpha * 0.78;
      ctx.fillStyle = BLOOD_COLOR_DARK;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
      ctx.fill();

      // Inner bright crimson growing stain
      ctx.globalAlpha = s.alpha * 0.88;
      ctx.fillStyle = BLOOD_COLOR_BRIGHT;
      ctx.beginPath();
      ctx.arc(s.radius * 0.08, -s.radius * 0.06, s.radius * 0.68, 0, Math.PI * 2);
      ctx.fill();

      // Tiny adjacent spatter dots
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.radius * 0.92, s.radius * 0.3, Math.max(1.2, s.radius * 0.22), 0, Math.PI * 2);
      ctx.arc(-s.radius * 0.78, -s.radius * 0.42, Math.max(1.0, s.radius * 0.18), 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Pure Canvas 2D velocity-stretched crimson vector droplets (#d90429 / #8d0801).
   */
  public drawDroplets(ctx: CanvasRenderingContext2D): void {
    if (this.droplets.length === 0) return;

    ctx.save();
    for (let i = 0; i < this.droplets.length; i++) {
      const d = this.droplets[i];
      const speed = Math.hypot(d.vx, d.vy);
      const angle = speed > 8 ? Math.atan2(d.vy, d.vx) : Math.PI * 0.5;
      const stretch = Math.min(3.1, 1 + speed / 210);

      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(angle);
      ctx.globalAlpha = d.alpha;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, d.radius * stretch, d.radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}
