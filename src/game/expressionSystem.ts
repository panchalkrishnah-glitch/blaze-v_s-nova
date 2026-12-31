import type { FighterId } from './types';

export type ExpressionState =
  | 'IDLE'
  | 'AIMING'
  | 'NEAR_MISS'
  | 'PAIN'
  | 'LOW_HP'
  | 'VICTORY'
  | 'DEFEAT';

export const NEAR_MISS_RADIUS_PX = 80;
export const NEAR_MISS_DURATION_SEC = 1.2;
export const PAIN_DURATION_SEC = 1.25;
export const LOW_HP_THRESHOLD = 0.3;

export interface FaceAnchorLayout {
  backEyeX: number;
  backEyeY: number;
  frontEyeX: number;
  frontEyeY: number;
  mouthX: number;
  mouthY: number;
  eyeScale: number;
  isCustomPhoto: boolean;
}

export interface ExpressionFighterState {
  state: ExpressionState;
  timer: number;
  lastNearMissArrowIds: Set<number>;
  sweatPhase: number;
  hurtVariant: 'grit' | 'tongue';
}

export interface ExpressionStanceOffset {
  leanRad: number;
  hunchY: number;
  scaleX: number;
  scaleY: number;
}

export interface NearMissCheckInput {
  arrowId: number;
  prevX: number;
  prevY: number;
  currX: number;
  currY: number;
  headX: number;
  headY: number;
  torsoX: number;
  torsoY: number;
  radius?: number;
}

export function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(px - projX, py - projY);
}

/**
 * Pure Canvas 2D default face anchor coordinates in facing-normalized space
 * (+x points toward opponent, feet at y = 0, FIGHTER_SPRITE_HEIGHT = 232).
 */
export function getFaceAnchorLayout(
  fighterId: FighterId,
  isCustomPhoto: boolean,
  customBounds?: { x: number; y: number; w: number; h: number } | null
): FaceAnchorLayout {
  if (isCustomPhoto && customBounds) {
    const cx = customBounds.x + customBounds.w * 0.54;
    const eyeY = customBounds.y + customBounds.h * 0.23;
    const eyeGap = Math.max(8, Math.min(18, customBounds.w * 0.1));
    const eyeScale = Math.max(0.7, Math.min(1.05, customBounds.w / 145));
    return {
      backEyeX: cx - eyeGap * 0.65,
      backEyeY: eyeY,
      frontEyeX: cx + eyeGap * 0.85,
      frontEyeY: eyeY - 0.5,
      mouthX: cx + eyeGap * 0.1,
      mouthY: eyeY + 15 * eyeScale,
      eyeScale,
      isCustomPhoto: true,
    };
  }

  // Pixel-matched to default Blaze (jagu_sprite.png) & Nova (poonam_sprite.png)
  if (fighterId === 'poonam') {
    return {
      backEyeX: 11,
      backEyeY: -172,
      frontEyeX: 24,
      frontEyeY: -173,
      mouthX: 17,
      mouthY: -158,
      eyeScale: 0.92,
      isCustomPhoto: false,
    };
  }

  return {
    backEyeX: 5.5,
    backEyeY: -172,
    frontEyeX: 21.5,
    frontEyeY: -173,
    mouthX: 14.5,
    mouthY: -156,
    eyeScale: 0.95,
    isCustomPhoto: false,
  };
}

export class ExpressionSystem {
  private fighters: Record<FighterId, ExpressionFighterState> = {
    jagu: this.createDefaultState(),
    poonam: this.createDefaultState(),
  };

  private createDefaultState(): ExpressionFighterState {
    return {
      state: 'IDLE',
      timer: 0,
      lastNearMissArrowIds: new Set<number>(),
      sweatPhase: 0,
      hurtVariant: 'grit',
    };
  }

  public reset(): void {
    this.fighters.jagu = this.createDefaultState();
    this.fighters.poonam = this.createDefaultState();
  }

  public getState(fighterId: FighterId): ExpressionState {
    return this.fighters[fighterId].state;
  }

  public getEntry(fighterId: FighterId): Readonly<ExpressionFighterState> {
    return this.fighters[fighterId];
  }

  public triggerNearMiss(fighterId: FighterId, arrowId?: number): boolean {
    const f = this.fighters[fighterId];
    if (f.state === 'DEFEAT' || f.state === 'VICTORY') return false;
    if (arrowId !== undefined) {
      if (f.lastNearMissArrowIds.has(arrowId)) return false;
      f.lastNearMissArrowIds.add(arrowId);
      if (f.lastNearMissArrowIds.size > 48) {
        const oldest = f.lastNearMissArrowIds.values().next().value;
        if (oldest !== undefined) f.lastNearMissArrowIds.delete(oldest);
      }
    }
    // Don't overwrite an active PAIN tumble with NEAR_MISS
    if (f.state === 'PAIN' && f.timer > 0.25) return false;
    f.state = 'NEAR_MISS';
    f.timer = NEAR_MISS_DURATION_SEC;
    f.sweatPhase = 0;
    return true;
  }

  /**
   * Checks whether an arrow segment passes within NEAR_MISS_RADIUS_PX (80px)
   * of the fighter's head or torso without hitting, enforcing once-per-arrow cooldown.
   */
  public checkAndTriggerNearMiss(
    fighterId: FighterId,
    input: NearMissCheckInput
  ): boolean {
    const radius = input.radius ?? NEAR_MISS_RADIUS_PX;
    const f = this.fighters[fighterId];
    if (f.state === 'DEFEAT' || f.state === 'VICTORY') return false;
    if (f.lastNearMissArrowIds.has(input.arrowId)) return false;

    const headDist = pointToSegmentDistance(
      input.headX,
      input.headY,
      input.prevX,
      input.prevY,
      input.currX,
      input.currY
    );
    const torsoDist = pointToSegmentDistance(
      input.torsoX,
      input.torsoY,
      input.prevX,
      input.prevY,
      input.currX,
      input.currY
    );

    if (headDist <= radius || torsoDist <= radius) {
      return this.triggerNearMiss(fighterId, input.arrowId);
    }
    return false;
  }

  public triggerPain(fighterId: FighterId, variant?: 'grit' | 'tongue'): void {
    const f = this.fighters[fighterId];
    if (f.state === 'DEFEAT') return;
    f.state = 'PAIN';
    f.timer = PAIN_DURATION_SEC;
    f.hurtVariant = variant ?? (Math.random() < 0.45 ? 'tongue' : 'grit');
  }

  public triggerVictory(fighterId: FighterId): void {
    const f = this.fighters[fighterId];
    f.state = 'VICTORY';
    f.timer = 999;
  }

  public triggerDefeat(fighterId: FighterId): void {
    const f = this.fighters[fighterId];
    f.state = 'DEFEAT';
    f.timer = 999;
  }

  public update(
    fighterId: FighterId,
    dt: number,
    params: {
      hp: number;
      maxHp: number;
      isAiming: boolean;
      isRagdoll: boolean;
      forceDizzy?: boolean;
    }
  ): ExpressionState {
    const f = this.fighters[fighterId];
    const hpRatio = params.maxHp > 0 ? params.hp / params.maxHp : 0;

    if (params.forceDizzy) {
      f.state = 'LOW_HP';
      f.timer = 0;
      return f.state;
    }

    if (params.hp <= 0) {
      f.state = 'DEFEAT';
      f.timer = 999;
      return f.state;
    }
    if (f.state === 'VICTORY') return f.state;

    // Keep PAIN active throughout ragdoll tumble with a short post-landing hold
    if (params.isRagdoll) {
      f.state = 'PAIN';
      f.timer = Math.max(f.timer - dt, 0.2);
      return f.state;
    }

    if (f.state === 'NEAR_MISS') {
      f.sweatPhase += dt * 4.2;
      f.timer -= dt;
      if (f.timer > 0) return f.state;
    } else if (f.state === 'PAIN') {
      f.timer -= dt;
      if (f.timer > 0) return f.state;
    }

    // Fallback to resting / active state based on aiming & HP ratio
    if (params.isAiming) {
      f.state = 'AIMING';
    } else if (hpRatio < LOW_HP_THRESHOLD) {
      f.state = 'LOW_HP';
    } else {
      f.state = 'IDLE';
    }
    f.timer = 0;
    return f.state;
  }

  /**
   * Subtle hunched wobbling stance offset on LOW_HP and victory bounce cues.
   */
  public getStanceOffset(
    fighterId: FighterId,
    facing: 1 | -1,
    time: number
  ): ExpressionStanceOffset {
    const state = this.fighters[fighterId].state;
    if (state === 'LOW_HP') {
      const wobble = Math.sin(time * 3.1 + (fighterId === 'jagu' ? 0 : 1.7));
      return {
        leanRad: (0.075 + wobble * 0.032) * facing,
        hunchY: 4.5 + Math.abs(wobble) * 2.5,
        scaleX: 1.02,
        scaleY: 0.96,
      };
    }
    if (state === 'VICTORY') {
      const sway = Math.sin(time * 6.5);
      return {
        leanRad: sway * 0.045 * facing,
        hunchY: Math.abs(sway) * -5,
        scaleX: 0.985,
        scaleY: 1.025,
      };
    }
    return { leanRad: 0, hunchY: 0, scaleX: 1, scaleY: 1 };
  }

  /**
   * Layer C facial expression shapes drawn directly onto the outer skin/face layer
   * BEFORE WoundRenderer applies destination-out tear cutouts. That way a headshot
   * cleanly cuts away part of the expression to expose the white skull underneath,
   * while the intact side of the face keeps animating naturally.
   */
  public drawFaceLayer(
    ctx: CanvasRenderingContext2D,
    fighterId: FighterId,
    layout: FaceAnchorLayout,
    time: number
  ): void {
    const entry = this.fighters[fighterId];
    const state = entry.state;
    const s = layout.eyeScale;
    const isJagu = fighterId === 'jagu';
    const ink = '#1F130E';

    // Subtle translucent skin veil only over the eyes/mouth when replacing the base face expression
    // so custom photos and glasses remain clearly visible and never look pasted-over.
    const drawEyeCover = (x: number, y: number, r: number) => {
      if (layout.isCustomPhoto) return;
      ctx.fillStyle = isJagu ? 'rgba(232, 152, 99, 0.88)' : 'rgba(229, 150, 98, 0.86)';
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.18, r * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawMouthCover = (x: number, y: number, rx: number, ry: number) => {
      if (layout.isCustomPhoto) return;
      ctx.fillStyle = isJagu ? 'rgba(228, 146, 94, 0.84)' : 'rgba(224, 145, 95, 0.84)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    const eyePairs = [
      { x: layout.backEyeX, y: layout.backEyeY, r: 5.0 * s, isFront: false },
      { x: layout.frontEyeX, y: layout.frontEyeY, r: 5.6 * s, isFront: true },
    ];

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (state === 'IDLE' || state === 'AIMING') {
      // Confident grin, focused eyes looking toward opponent, angled eyebrows
      const focusShiftX = state === 'AIMING' ? 1.8 * s : 1.0 * s;
      const browTilt = state === 'AIMING' ? 0.34 : 0.2;

      for (const eye of eyePairs) {
        // Sharp confident eyebrow angled down toward nose bridge
        ctx.strokeStyle = ink;
        ctx.lineWidth = (state === 'AIMING' ? 2.6 : 2.1) * s;
        ctx.beginPath();
        const by = eye.y - (eye.isFront ? 6.8 : 6.4) * s;
        ctx.moveTo(eye.x - eye.r * 0.95, by - browTilt * 4.5 * s);
        ctx.lineTo(eye.x + eye.r * 0.95, by + browTilt * 3.8 * s);
        ctx.stroke();

        if (!layout.isCustomPhoto) {
          drawEyeCover(eye.x, eye.y, eye.r * 0.85);
          // Focused white sclera + crisp dark pupil looking forward toward opponent
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(eye.x, eye.y, eye.r * 0.95, eye.r * (state === 'AIMING' ? 0.62 : 0.72), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = ink;
          ctx.beginPath();
          ctx.arc(eye.x + focusShiftX, eye.y, eye.r * 0.34, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(eye.x + focusShiftX - 0.8, eye.y - 1.1, eye.r * 0.12, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Confident smirk / grin
      drawMouthCover(layout.mouthX, layout.mouthY, 9.5 * s, 4.8 * s);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.1 * s;
      ctx.beginPath();
      ctx.moveTo(layout.mouthX - 7.5 * s, layout.mouthY - 0.6 * s);
      ctx.quadraticCurveTo(layout.mouthX + 0.5 * s, layout.mouthY + 4.8 * s, layout.mouthX + 8.5 * s, layout.mouthY - 2.6 * s);
      ctx.stroke();
      if (state === 'IDLE') {
        // Tiny toothy confidence glint
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(layout.mouthX - 3.2 * s, layout.mouthY + 0.4 * s);
        ctx.lineTo(layout.mouthX + 5.8 * s, layout.mouthY - 0.6 * s);
        ctx.lineTo(layout.mouthX + 4.2 * s, layout.mouthY + 2.2 * s);
        ctx.lineTo(layout.mouthX - 2.4 * s, layout.mouthY + 2.2 * s);
        ctx.closePath();
        ctx.fill();
      }
    } else if (state === 'NEAR_MISS') {
      // Shocked / panicked face: wide open eyes, tiny pupils, raised brows, open screaming mouth
      const jitter = Math.sin(time * 42) * 0.9;
      for (const eye of eyePairs) {
        // High arched panicked eyebrows
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.2 * s;
        ctx.beginPath();
        const by = eye.y - 9.2 * s + jitter * 0.4;
        ctx.moveTo(eye.x - eye.r, by + 1.5 * s);
        ctx.quadraticCurveTo(eye.x, by - 4.2 * s, eye.x + eye.r, by + 1.5 * s);
        ctx.stroke();

        // Wide open white cartoon eyes with tiny terrified pupils
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(eye.x, eye.y + jitter * 0.3, eye.r * 1.24, eye.r * 1.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(eye.x + 1.4 * s + jitter * 0.35, eye.y + jitter * 0.4, Math.max(1.3, eye.r * 0.24), 0, Math.PI * 2);
        ctx.fill();
      }

      // Open screaming mouth
      drawMouthCover(layout.mouthX, layout.mouthY, 9.5 * s, 7.5 * s);
      ctx.fillStyle = '#590D22';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(layout.mouthX, layout.mouthY + 1.2 * s, 7.4 * s, 7.8 * s + Math.abs(jitter) * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Screaming tongue hint at bottom of open mouth
      ctx.fillStyle = '#FF4D6D';
      ctx.beginPath();
      ctx.ellipse(layout.mouthX, layout.mouthY + 6.2 * s, 4.4 * s, 2.5 * s, 0, 0, Math.PI);
      ctx.fill();

      // Panic sweat drop right on the temple (part of outer face layer so headshots clip it cleanly!)
      const dropY = layout.backEyeY - 6 * s + (entry.sweatPhase % 1) * 10 * s;
      const dropX = layout.backEyeX - 11.5 * s;
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#0369A1';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(dropX, dropY - 5 * s);
      ctx.quadraticCurveTo(dropX + 4 * s, dropY + 1 * s, dropX, dropY + 4 * s);
      ctx.quadraticCurveTo(dropX - 4 * s, dropY + 1 * s, dropX, dropY - 5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (state === 'PAIN') {
      // Dazed/pain expression: squeezed shut `> <` eyes, gritted teeth or tongue sticking out
      for (let i = 0; i < eyePairs.length; i++) {
        const eye = eyePairs[i];
        drawEyeCover(eye.x, eye.y, eye.r * 1.15);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.7 * s;
        ctx.beginPath();
        const dir = i === 0 ? 1 : -1;
        ctx.moveTo(eye.x - eye.r * 0.85 * dir, eye.y - eye.r * 0.72);
        ctx.lineTo(eye.x + eye.r * 0.7 * dir, eye.y);
        ctx.lineTo(eye.x - eye.r * 0.85 * dir, eye.y + eye.r * 0.72);
        ctx.stroke();
      }

      drawMouthCover(layout.mouthX, layout.mouthY, 10 * s, 6.5 * s);
      if (entry.hurtVariant === 'tongue') {
        // Wavy pained mouth with cartoon pink tongue sticking out
        ctx.fillStyle = '#590D22';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.ellipse(layout.mouthX, layout.mouthY + 0.5 * s, 7.2 * s, 4.4 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FF5C8A';
        ctx.strokeStyle = '#9D174D';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(layout.mouthX + 1.8 * s, layout.mouthY + 5.6 * s, 4.1 * s, 5.2 * s, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(layout.mouthX + 1.2 * s, layout.mouthY + 2.5 * s);
        ctx.lineTo(layout.mouthX + 2.3 * s, layout.mouthY + 7.6 * s);
        ctx.stroke();
      } else {
        // Gritted clenched teeth box
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(layout.mouthX - 8.2 * s, layout.mouthY - 3.6 * s, 16.4 * s, 7.2 * s, 2.5 * s);
        ctx.fill();
        ctx.stroke();

        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(layout.mouthX - 8 * s, layout.mouthY);
        ctx.lineTo(layout.mouthX + 8 * s, layout.mouthY);
        ctx.moveTo(layout.mouthX - 3 * s, layout.mouthY - 3.5 * s);
        ctx.lineTo(layout.mouthX - 3 * s, layout.mouthY + 3.5 * s);
        ctx.moveTo(layout.mouthX + 2.5 * s, layout.mouthY - 3.5 * s);
        ctx.lineTo(layout.mouthX + 2.5 * s, layout.mouthY + 3.5 * s);
        ctx.stroke();
      }
    } else if (state === 'LOW_HP') {
      // Bruised, exhausted idle: half-closed tired eyes, cheek bruise, slumped mouth
      if (!layout.isCustomPhoto) {
        // Subtle purple-blue bruise smudge on cheek
        ctx.fillStyle = 'rgba(107, 33, 168, 0.34)';
        ctx.beginPath();
        ctx.ellipse(layout.frontEyeX - 2.5 * s, layout.frontEyeY + 9.5 * s, 7.5 * s, 4.2 * s, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(127, 29, 29, 0.25)';
        ctx.beginPath();
        ctx.ellipse(layout.frontEyeX - 2 * s, layout.frontEyeY + 10 * s, 4.8 * s, 2.6 * s, -0.2, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const eye of eyePairs) {
        // Droopy exhausted eyebrows
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.0 * s;
        ctx.beginPath();
        ctx.moveTo(eye.x - eye.r, eye.y - 5.2 * s);
        ctx.lineTo(eye.x + eye.r, eye.y - 3.2 * s);
        ctx.stroke();

        drawEyeCover(eye.x, eye.y, eye.r);
        // Half-closed sleepy sclera + drooping dark lid
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(eye.x, eye.y + 0.8 * s, eye.r * 0.92, eye.r * 0.56, 0, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(eye.x + 0.6 * s, eye.y + 2.0 * s, eye.r * 0.25, 0, Math.PI * 2);
        ctx.fill();

        // Heavy upper eyelid crease
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.1 * s;
        ctx.beginPath();
        ctx.moveTo(eye.x - eye.r * 0.95, eye.y + 0.6 * s);
        ctx.lineTo(eye.x + eye.r * 0.95, eye.y + 0.6 * s);
        ctx.stroke();
      }

      // Wobbly tired sighing mouth
      drawMouthCover(layout.mouthX, layout.mouthY, 9.2 * s, 4.8 * s);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.1 * s;
      ctx.beginPath();
      ctx.moveTo(layout.mouthX - 7 * s, layout.mouthY + 1.8 * s);
      ctx.quadraticCurveTo(layout.mouthX - 2 * s, layout.mouthY - 2.6 * s, layout.mouthX + 2.5 * s, layout.mouthY + 1.4 * s);
      ctx.quadraticCurveTo(layout.mouthX + 5.5 * s, layout.mouthY + 3.2 * s, layout.mouthX + 7.5 * s, layout.mouthY + 0.5 * s);
      ctx.stroke();
    } else if (state === 'VICTORY') {
      // Happy cheering expression: curved joyful eyes, warm blush, big open cheer grin
      if (!layout.isCustomPhoto) {
        ctx.fillStyle = 'rgba(244, 114, 182, 0.36)';
        ctx.beginPath();
        ctx.ellipse(layout.backEyeX - 1 * s, layout.backEyeY + 8 * s, 4.5 * s, 2.5 * s, 0, 0, Math.PI * 2);
        ctx.ellipse(layout.frontEyeX + 1 * s, layout.frontEyeY + 8 * s, 4.5 * s, 2.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const eye of eyePairs) {
        drawEyeCover(eye.x, eye.y, eye.r);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.7 * s;
        ctx.beginPath();
        ctx.arc(eye.x, eye.y + 2.2 * s, eye.r * 0.85, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }

      drawMouthCover(layout.mouthX, layout.mouthY, 9.6 * s, 6.2 * s);
      ctx.fillStyle = '#9D174D';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(layout.mouthX - 8.5 * s, layout.mouthY - 1.5 * s);
      ctx.lineTo(layout.mouthX + 8.5 * s, layout.mouthY - 1.5 * s);
      ctx.quadraticCurveTo(layout.mouthX, layout.mouthY + 10.5 * s, layout.mouthX - 8.5 * s, layout.mouthY - 1.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(layout.mouthX - 6.8 * s, layout.mouthY - 1.2 * s, 13.6 * s, 3.0 * s, 1);
      ctx.fill();
    } else if (state === 'DEFEAT') {
      // X-eyes (`X X`) + slack dazed mouth
      for (const eye of eyePairs) {
        drawEyeCover(eye.x, eye.y, eye.r * 1.15);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.7 * s;
        const k = eye.r * 0.78;
        ctx.beginPath();
        ctx.moveTo(eye.x - k, eye.y - k);
        ctx.lineTo(eye.x + k, eye.y + k);
        ctx.moveTo(eye.x + k, eye.y - k);
        ctx.lineTo(eye.x - k, eye.y + k);
        ctx.stroke();
      }

      drawMouthCover(layout.mouthX, layout.mouthY, 9.4 * s, 5.2 * s);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2 * s;
      ctx.beginPath();
      ctx.moveTo(layout.mouthX - 7.5 * s, layout.mouthY + 2 * s);
      ctx.quadraticCurveTo(layout.mouthX - 2.5 * s, layout.mouthY - 2.8 * s, layout.mouthX + 2.5 * s, layout.mouthY + 2 * s);
      ctx.quadraticCurveTo(layout.mouthX + 6 * s, layout.mouthY + 4 * s, layout.mouthX + 8.5 * s, layout.mouthY + 1 * s);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Draws unclipped expression FX floating outside the sprite/wound cutout mask:
   * - Flying sweat drop beside the head on NEAR_MISS
   * - Circling dizzy swirls/stars above the head on LOW_HP and DEFEAT
   * - Cheering raised-arm energy arcs & golden sparkles on VICTORY
   */
  public drawAboveHeadFX(
    ctx: CanvasRenderingContext2D,
    fighterId: FighterId,
    headTopY: number,
    time: number
  ): void {
    const entry = this.fighters[fighterId];
    const state = entry.state;

    if (state === 'NEAR_MISS') {
      // Secondary flying sweat droplet bursting off the head
      const p = Math.min(1, 1 - entry.timer / NEAR_MISS_DURATION_SEC);
      const cycle = (p * 2.2) % 1;
      const sx = -26 - cycle * 24;
      const sy = headTopY + 34 - Math.sin(cycle * Math.PI) * 20;
      const alpha = Math.max(0, 1 - cycle * 0.9);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sx, sy);
      ctx.rotate(-0.45);
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#0369A1';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.quadraticCurveTo(6.5, 2, 0, 7);
      ctx.quadraticCurveTo(-6.5, 2, 0, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (state === 'LOW_HP') {
      // Dizzy swirl ring & tiny orbiting stars above the hunched fighter
      ctx.save();
      ctx.translate(4, headTopY - 8);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i < 18; i++) {
        const a = time * 3.8 + i * 0.38;
        const r = 10 + i * 1.15;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * (r * 0.28);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      for (let i = 0; i < 2; i++) {
        const a = time * 3.6 + i * Math.PI;
        const sx = Math.cos(a) * 28;
        const sy = Math.sin(a) * 8;
        ctx.fillStyle = '#FEF08A';
        ctx.strokeStyle = '#3B2316';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (state === 'VICTORY') {
      // Animated cheering raised-arm celebration arcs & floating gold stars
      ctx.save();
      const pulse = 0.5 + 0.5 * Math.sin(time * 8);
      for (const side of [-1, 1]) {
        const bx = side * 56;
        const by = headTopY + 52 - pulse * 14;
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(bx, by, 14 + pulse * 6, side === -1 ? Math.PI * 0.9 : -Math.PI * 0.35, side === -1 ? Math.PI * 1.35 : Math.PI * 0.1);
        ctx.stroke();

        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = '#3B2316';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx + side * 6, by - 14, 4.8 + pulse * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
