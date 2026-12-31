import type { BodyHitPart, FighterId } from './types';

export type WoundBodyPart =
  | 'head'
  | 'torso'
  | 'upperArm'
  | 'lowerArm'
  | 'upperLeg'
  | 'lowerLeg';

export const BONE_COLOR_LIGHT = '#f8f9fa';
export const BONE_COLOR_SHADE = '#dee2e6';
export const BONE_OUTLINE_COLOR = '#495057';
export const FLESH_COLOR_DARK = '#9b0000';
export const FLESH_COLOR_BRIGHT = '#d90429';
export const MAX_WOUNDS_PER_FIGHTER = 8;

export interface FighterWound {
  part: WoundBodyPart;
  localX: number;
  localY: number;
  radius: number;
  angle: number;
  seed: number;
  isHeadshot: boolean;
  isFatality: boolean;
  dripPhase: number;
}

export interface AddWoundInput {
  fighterId: FighterId;
  bodyPart: BodyHitPart;
  localX: number;
  localY: number;
  angle?: number;
  isHeadshot?: boolean;
  isFatality?: boolean;
  isHeavy?: boolean;
}

export interface TearVertex {
  x: number;
  y: number;
}

/**
 * Classifies a hit into the 6 anatomical wound parts tracked by WoundRenderer.
 */
export function classifyDetailedWoundPart(
  bodyPart: BodyHitPart,
  localY: number
): WoundBodyPart {
  if (bodyPart === 'head') return 'head';
  if (bodyPart === 'arm') return localY < -104 ? 'upperArm' : 'lowerArm';
  if (bodyPart === 'leg') return localY < -24 ? 'upperLeg' : 'lowerLeg';
  return 'torso';
}

/**
 * Generates deterministic jagged tear polygon vertices around (cx, cy) so wound
 * cutouts never flicker frame-to-frame.
 */
export function buildJaggedTearPath(
  cx: number,
  cy: number,
  radius: number,
  seed: number,
  points = 12
): TearVertex[] {
  const verts: TearVertex[] = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const wave =
      Math.sin(i * 3.1 + seed * 5.7) * 0.19 +
      Math.cos(i * 2.3 - seed * 3.3) * 0.13;
    const r = radius * (1 + wave);
    verts.push({
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * (r * 1.06),
    });
  }
  return verts;
}

function tracePolygon(ctx: CanvasRenderingContext2D, verts: readonly TearVertex[]): void {
  if (verts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(verts[0].x, verts[0].y);
  for (let i = 1; i < verts.length; i++) {
    ctx.lineTo(verts[i].x, verts[i].y);
  }
  ctx.closePath();
}

export class WoundRenderer {
  private wounds: Record<FighterId, FighterWound[]> = {
    jagu: [],
    poonam: [],
  };
  private nextSeed = 1;
  private bufferCanvas: HTMLCanvasElement | null = null;
  private bufferCtx: CanvasRenderingContext2D | null = null;

  public reset(): void {
    this.wounds = {
      jagu: [],
      poonam: [],
    };
  }

  public getWounds(fighterId: FighterId): readonly FighterWound[] {
    return this.wounds[fighterId];
  }

  public hasWounds(fighterId: FighterId): boolean {
    return this.wounds[fighterId].length > 0;
  }

  public getTotalWoundCount(): number {
    return this.wounds.jagu.length + this.wounds.poonam.length;
  }

  public addWound(input: AddWoundInput): FighterWound {
    const part = classifyDetailedWoundPart(input.bodyPart, input.localY);
    const isHead = Boolean(input.isHeadshot) || part === 'head';
    const isFatality = Boolean(input.isFatality);
    const radius = isFatality
      ? isHead
        ? 26
        : 24
      : isHead
      ? 22
      : part === 'torso'
      ? input.isHeavy
        ? 22
        : 19
      : input.isHeavy
      ? 16
      : 14;

    const wound: FighterWound = {
      part,
      localX: input.localX,
      localY: input.localY,
      radius,
      angle: input.angle ?? 0,
      seed: this.nextSeed++,
      isHeadshot: isHead,
      isFatality,
      dripPhase: (this.nextSeed * 1.37) % (Math.PI * 2),
    };

    const list = this.wounds[input.fighterId];
    list.push(wound);
    if (list.length > MAX_WOUNDS_PER_FIGHTER) {
      list.shift();
    }
    return wound;
  }

  private ensureBuffer(w: number, h: number): CanvasRenderingContext2D | null {
    if (typeof document === 'undefined') return null;
    const width = Math.max(64, Math.ceil(w));
    const height = Math.max(64, Math.ceil(h));
    if (!this.bufferCanvas) {
      this.bufferCanvas = document.createElement('canvas');
      this.bufferCtx = this.bufferCanvas.getContext('2d');
    }
    if (!this.bufferCtx) return null;
    if (this.bufferCanvas.width < width) this.bufferCanvas.width = width;
    if (this.bufferCanvas.height < height) this.bufferCanvas.height = height;
    this.bufferCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.bufferCtx.clearRect(0, 0, this.bufferCanvas.width, this.bufferCanvas.height);
    return this.bufferCtx;
  }

  /**
   * 3-Layer Exposed Skeleton & Tear Cutout Renderer:
   * - Layer A: Cartoon white anatomy bones/skull (#f8f9fa / #dee2e6) inside the jagged wound cavity
   * - Layer B: Dark crimson torn flesh/muscle ring (#9b0000 / #d90429) around wound edges
   * - Layer C: Outer intact Blaze/Nova sprite rendered onto an offscreen buffer with
   *            destination-out jagged tear cutouts punched at each wound's (localX, localY)
   *            plus headshot blood drips and protruding white bone stub on Fatality/KO.
   *
   * Caller must invoke this inside the fighter's ground-pivot & ragdoll-rotated space,
   * before applying sprite horizontal flip (drawSpriteFn draws the sprite in facing-normalized space).
   */
  public drawFighterWithWounds(
    ctx: CanvasRenderingContext2D,
    fighterId: FighterId,
    facing: 1 | -1,
    bounds: { x: number; y: number; w: number; h: number },
    time: number,
    drawSpriteFn: (targetCtx: CanvasRenderingContext2D) => void
  ): boolean {
    const wounds = this.wounds[fighterId];
    if (wounds.length === 0) return false;

    const pad = 28;
    const minX = bounds.x - pad;
    const minY = bounds.y - pad;
    const bufW = bounds.w + pad * 2;
    const bufH = bounds.h + pad * 2;

    const bCtx = this.ensureBuffer(bufW, bufH);
    if (!bCtx || !this.bufferCanvas) return false;

    // 1. Render Layer C (outer sprite/photo/outfit) onto offscreen buffer in fighter-pivot space
    bCtx.save();
    bCtx.translate(-minX, -minY);
    drawSpriteFn(bCtx);
    bCtx.restore();

    // 2. Punch jagged tear holes using destination-out at exact wound (localX, localY)
    bCtx.save();
    bCtx.globalCompositeOperation = 'destination-out';
    bCtx.translate(-minX, -minY);
    bCtx.scale(facing, 1);
    for (let i = 0; i < wounds.length; i++) {
      const w = wounds[i];
      const verts = buildJaggedTearPath(w.localX, w.localY, w.radius, w.seed);
      tracePolygon(bCtx, verts);
      bCtx.fillStyle = '#000000';
      bCtx.fill();
    }
    bCtx.restore();

    // 3. Draw Layer A (inner skeleton/skull) + Layer B (dark crimson cavity) into main ctx
    ctx.save();
    ctx.scale(facing, 1);
    for (let i = 0; i < wounds.length; i++) {
      const w = wounds[i];
      const verts = buildJaggedTearPath(w.localX, w.localY, w.radius * 1.08, w.seed);

      ctx.save();
      tracePolygon(ctx, verts);
      ctx.fillStyle = '#4a0000';
      ctx.fill();
      ctx.clip();

      // Dark crimson inner muscle ring
      ctx.fillStyle = FLESH_COLOR_DARK;
      ctx.beginPath();
      ctx.arc(w.localX, w.localY, w.radius * 1.08, 0, Math.PI * 2);
      ctx.fill();

      // Layer A: White cartoon anatomy bone/skull inside the wound cutout
      this.drawInnerAnatomy(ctx, w);
      ctx.restore();
    }
    ctx.restore();

    // 4. Composite Layer C (outer intact sprite WITH jagged tear holes punched out!)
    ctx.drawImage(this.bufferCanvas, 0, 0, Math.ceil(bufW), Math.ceil(bufH), minX, minY, Math.ceil(bufW), Math.ceil(bufH));

    // 5. Draw Layer B torn crimson flesh rims, headshot blood drips, and Fatality protruding bone stub
    ctx.save();
    ctx.scale(facing, 1);
    for (let i = 0; i < wounds.length; i++) {
      const w = wounds[i];
      const verts = buildJaggedTearPath(w.localX, w.localY, w.radius, w.seed);

      // Outer dark crimson torn flesh edge
      ctx.save();
      tracePolygon(ctx, verts);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = FLESH_COLOR_DARK;
      ctx.lineWidth = 4.2;
      ctx.stroke();

      // Inner wet bright crimson edge highlight
      ctx.strokeStyle = FLESH_COLOR_BRIGHT;
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();

      // Animated dripping blood streaks on headshots
      if (w.isHeadshot) {
        this.drawHeadshotDrips(ctx, w, time);
      }

      // Stylized protruding white cartoon bone stub on KO / Fatality wounds
      if (w.isFatality) {
        this.drawProtrudingBoneStub(ctx, w);
      }
    }
    ctx.restore();

    return true;
  }

  private drawInnerAnatomy(ctx: CanvasRenderingContext2D, w: FighterWound): void {
    ctx.save();
    ctx.translate(w.localX, w.localY);
    const r = w.radius;

    if (w.part === 'head') {
      // Cartoon white skull dome + eye socket + nasal hole + jaw teeth line
      ctx.fillStyle = BONE_COLOR_LIGHT;
      ctx.strokeStyle = BONE_OUTLINE_COLOR;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -r * 0.14, r * 0.68, Math.PI * 0.9, Math.PI * 2.1);
      ctx.lineTo(r * 0.44, r * 0.48);
      ctx.lineTo(-r * 0.44, r * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Light gray skull shading band (#dee2e6)
      ctx.fillStyle = BONE_COLOR_SHADE;
      ctx.beginPath();
      ctx.arc(-r * 0.16, r * 0.05, r * 0.36, Math.PI * 0.5, Math.PI * 1.35);
      ctx.fill();

      // Dark cartoon eye socket(s)
      ctx.fillStyle = '#2b0909';
      ctx.beginPath();
      ctx.ellipse(r * 0.16, -r * 0.06, r * 0.21, r * 0.23, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-r * 0.22, -r * 0.06, r * 0.14, r * 0.18, -0.1, 0, Math.PI * 2);
      ctx.fill();

      // Small triangular nasal cavity
      ctx.beginPath();
      ctx.moveTo(0, r * 0.14);
      ctx.lineTo(-r * 0.08, r * 0.29);
      ctx.lineTo(r * 0.08, r * 0.29);
      ctx.closePath();
      ctx.fill();

      // Jaw teeth grooves
      ctx.strokeStyle = BONE_OUTLINE_COLOR;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, r * 0.36);
      ctx.lineTo(-r * 0.22, r * 0.47);
      ctx.moveTo(0, r * 0.36);
      ctx.lineTo(0, r * 0.47);
      ctx.moveTo(r * 0.22, r * 0.36);
      ctx.lineTo(r * 0.22, r * 0.47);
      ctx.stroke();
    } else if (w.part === 'torso') {
      // Cartoon white spine + curved ribcage arches
      ctx.fillStyle = BONE_COLOR_LIGHT;
      ctx.strokeStyle = BONE_OUTLINE_COLOR;
      ctx.lineWidth = 1.4;

      // Vertical spine vertebrae
      for (let v = -2; v <= 2; v++) {
        ctx.fillStyle = v % 2 === 0 ? BONE_COLOR_LIGHT : BONE_COLOR_SHADE;
        ctx.beginPath();
        ctx.roundRect(-r * 0.16, v * r * 0.27 - r * 0.1, r * 0.32, r * 0.2, 2);
        ctx.fill();
        ctx.stroke();
      }

      // Paired curved white ribs
      ctx.strokeStyle = BONE_COLOR_LIGHT;
      ctx.lineWidth = Math.max(3, r * 0.2);
      ctx.lineCap = 'round';
      for (let rib = -1; rib <= 1; rib++) {
        const y = rib * r * 0.38;
        ctx.beginPath();
        ctx.moveTo(-r * 0.78, y - r * 0.05);
        ctx.quadraticCurveTo(0, y + r * 0.16, r * 0.78, y - r * 0.05);
        ctx.stroke();
      }
      ctx.strokeStyle = BONE_COLOR_SHADE;
      ctx.lineWidth = Math.max(1.2, r * 0.08);
      for (let rib = -1; rib <= 1; rib++) {
        const y = rib * r * 0.38 + r * 0.04;
        ctx.beginPath();
        ctx.moveTo(-r * 0.72, y);
        ctx.quadraticCurveTo(0, y + r * 0.15, r * 0.72, y);
        ctx.stroke();
      }
    } else {
      // Femur / Humerus / Tibia limb bone shaft with rounded cartoon condyle ends
      const isArm = w.part === 'upperArm' || w.part === 'lowerArm';
      ctx.rotate(isArm ? 0.38 : 0.06);

      const len = r * 1.45;
      const shaftW = r * 0.34;

      ctx.fillStyle = BONE_COLOR_LIGHT;
      ctx.strokeStyle = BONE_OUTLINE_COLOR;
      ctx.lineWidth = 1.5;

      // Bone shaft
      ctx.beginPath();
      ctx.roundRect(-shaftW * 0.5, -len * 0.55, shaftW, len * 1.1, shaftW * 0.3);
      ctx.fill();
      ctx.stroke();

      // Light gray inner bone shading stripe (#dee2e6)
      ctx.fillStyle = BONE_COLOR_SHADE;
      ctx.beginPath();
      ctx.roundRect(0, -len * 0.45, shaftW * 0.38, len * 0.9, 2);
      ctx.fill();

      // Cartoon rounded joint knobs at top & bottom ends
      ctx.fillStyle = BONE_COLOR_LIGHT;
      for (const endY of [-len * 0.48, len * 0.48]) {
        ctx.beginPath();
        ctx.arc(-shaftW * 0.36, endY, shaftW * 0.42, 0, Math.PI * 2);
        ctx.arc(shaftW * 0.36, endY, shaftW * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawHeadshotDrips(
    ctx: CanvasRenderingContext2D,
    w: FighterWound,
    time: number
  ): void {
    ctx.save();
    ctx.translate(w.localX, w.localY);
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * w.radius * 0.42;
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.8 + w.dripPhase + i * 1.4);
      const len = w.radius * (0.45 + i * 0.14) + pulse * 6;
      ctx.strokeStyle = i === 1 ? FLESH_COLOR_BRIGHT : FLESH_COLOR_DARK;
      ctx.lineWidth = i === 1 ? 3.2 : 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, w.radius * 0.72);
      ctx.lineTo(x, w.radius * 0.72 + len);
      ctx.stroke();

      ctx.fillStyle = FLESH_COLOR_BRIGHT;
      ctx.beginPath();
      ctx.arc(x, w.radius * 0.72 + len, i === 1 ? 2.4 : 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawProtrudingBoneStub(ctx: CanvasRenderingContext2D, w: FighterWound): void {
    ctx.save();
    ctx.translate(w.localX, w.localY);
    // Point bone stub outward from the tear at a dramatic angle
    ctx.rotate(w.angle + 0.35);

    const len = w.radius * 1.25;
    const thick = Math.max(6, w.radius * 0.32);

    // Shaft
    ctx.fillStyle = BONE_COLOR_LIGHT;
    ctx.strokeStyle = BONE_OUTLINE_COLOR;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(0, -thick * 0.5, len, thick, 3);
    ctx.fill();
    ctx.stroke();

    // Shading side
    ctx.fillStyle = BONE_COLOR_SHADE;
    ctx.beginPath();
    ctx.roundRect(2, 0, len - 4, thick * 0.42, 2);
    ctx.fill();

    // Classic double-knob cartoon bone end sticking outside the torn flesh
    ctx.fillStyle = BONE_COLOR_LIGHT;
    ctx.beginPath();
    ctx.arc(len, -thick * 0.38, thick * 0.48, 0, Math.PI * 2);
    ctx.arc(len, thick * 0.38, thick * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crimson stain dab near the base of the protruding bone
    ctx.fillStyle = FLESH_COLOR_BRIGHT;
    ctx.beginPath();
    ctx.arc(thick * 0.35, -thick * 0.25, thick * 0.32, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
