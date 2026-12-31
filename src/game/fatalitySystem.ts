import type { FighterId } from './types';

export type FatalityPhase = 'NORMAL' | 'FINISH_HIM' | 'FATALITY_OUTRO' | 'FINISHED';

export const FATALITY_HITSTOP_SEC = 0.1;
export const FATALITY_FOUNTAIN_SEC = 3.0;
export const FATALITY_STAMP_DURATION_SEC = 2.6;
export const FATALITY_VIGNETTE_RGBA = 'rgba(20, 0, 0, 0.55)';

export interface FatalitySnapshot {
  phase: FatalityPhase;
  winnerId: FighterId | null;
  victimId: FighterId | null;
  bonusShotFired: boolean;
  bonusShotHit: boolean;
  stampTimer: number;
  stampTotal: number;
  vignetteAlpha: number;
  bannerPulse: number;
}

export class FatalitySystem {
  private phase: FatalityPhase = 'NORMAL';
  private winnerId: FighterId | null = null;
  private victimId: FighterId | null = null;
  private bonusShotFired = false;
  private bonusShotHit = false;
  private stampTimer = 0;
  private stampTotal = FATALITY_STAMP_DURATION_SEC;
  private vignetteAlpha = 0;
  private elapsed = 0;

  public reset(): void {
    this.phase = 'NORMAL';
    this.winnerId = null;
    this.victimId = null;
    this.bonusShotFired = false;
    this.bonusShotHit = false;
    this.stampTimer = 0;
    this.stampTotal = FATALITY_STAMP_DURATION_SEC;
    this.vignetteAlpha = 0;
    this.elapsed = 0;
  }

  public getPhase(): FatalityPhase {
    return this.phase;
  }

  public isFinishHimActive(): boolean {
    return this.phase === 'FINISH_HIM';
  }

  public isFatalityOutroActive(): boolean {
    return this.phase === 'FATALITY_OUTRO';
  }

  public isActiveOverlay(): boolean {
    return this.phase === 'FINISH_HIM' || this.phase === 'FATALITY_OUTRO';
  }

  public getWinnerId(): FighterId | null {
    return this.winnerId;
  }

  public getVictimId(): FighterId | null {
    return this.victimId;
  }

  public getSnapshot(): FatalitySnapshot {
    return {
      phase: this.phase,
      winnerId: this.winnerId,
      victimId: this.victimId,
      bonusShotFired: this.bonusShotFired,
      bonusShotHit: this.bonusShotHit,
      stampTimer: this.stampTimer,
      stampTotal: this.stampTotal,
      vignetteAlpha: this.vignetteAlpha,
      bannerPulse: this.elapsed,
    };
  }

  /**
   * Transitions NORMAL -> FINISH_HIM when a fighter's HP drops to <= 0.
   * Returns true if this call newly entered the FINISH_HIM bonus shot round.
   */
  public enterFinishHim(winnerId: FighterId, victimId: FighterId): boolean {
    if (this.phase !== 'NORMAL') return false;
    this.phase = 'FINISH_HIM';
    this.winnerId = winnerId;
    this.victimId = victimId;
    this.bonusShotFired = false;
    this.bonusShotHit = false;
    this.stampTimer = 0;
    return true;
  }

  public markBonusShotFired(): void {
    if (this.phase !== 'FINISH_HIM') return;
    this.bonusShotFired = true;
  }

  public hasBonusShotFired(): boolean {
    return this.bonusShotFired;
  }

  /**
   * Called when the bonus FINISH_HIM arrow lands on the dizzy victim.
   * Transitions FINISH_HIM -> FATALITY_OUTRO with dramatic FATALITY! stamp.
   */
  public triggerFatalityHit(): boolean {
    if (this.phase !== 'FINISH_HIM') return false;
    this.bonusShotHit = true;
    this.phase = 'FATALITY_OUTRO';
    this.stampTimer = FATALITY_STAMP_DURATION_SEC;
    this.stampTotal = FATALITY_STAMP_DURATION_SEC;
    return true;
  }

  /**
   * Called when the bonus shot flight finishes.
   * Returns 'fatality_hit' if victim was struck, 'bonus_miss' if missed, or 'none'.
   */
  public resolveBonusFlightEnd(): 'fatality_hit' | 'bonus_miss' | 'none' {
    if (this.phase === 'FATALITY_OUTRO' && this.bonusShotHit) {
      return 'fatality_hit';
    }
    if (this.phase === 'FINISH_HIM' && this.bonusShotFired && !this.bonusShotHit) {
      this.phase = 'FINISHED';
      return 'bonus_miss';
    }
    return 'none';
  }

  public markFinished(): void {
    this.phase = 'FINISHED';
    this.stampTimer = 0;
  }

  public update(dt: number): { outroCompleted: boolean } {
    this.elapsed += dt;
    const targetVig = this.isActiveOverlay() ? 1 : 0;
    const rate = targetVig > this.vignetteAlpha ? 6.5 : 3.0;
    this.vignetteAlpha += (targetVig - this.vignetteAlpha) * (1 - Math.exp(-rate * dt));
    if (this.vignetteAlpha < 0.005 && targetVig === 0) {
      this.vignetteAlpha = 0;
    }

    if (this.phase === 'FATALITY_OUTRO') {
      this.stampTimer = Math.max(0, this.stampTimer - dt);
      if (this.stampTimer <= 0) {
        this.phase = 'FINISHED';
        return { outroCompleted: true };
      }
    }
    return { outroCompleted: false };
  }

  /**
   * Subtle spotlight crimson vignette (rgba(20, 0, 0, 0.55)) that darkens the sky
   * while keeping both fighters clearly illuminated during FINISH_HIM / FATALITY_OUTRO.
   */
  public drawCrimsonVignette(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    spotlightPoints?: Array<{ x: number; y: number }>
  ): void {
    if (this.vignetteAlpha <= 0.01) return;
    const alpha = Math.min(1, this.vignetteAlpha);

    ctx.save();
    ctx.globalAlpha = alpha;

    // Dark crimson ambient wash (rgba(20, 0, 0, 0.55))
    ctx.fillStyle = FATALITY_VIGNETTE_RGBA;
    ctx.fillRect(0, 0, viewportW, viewportH);

    // Warm spotlights lifting brightness softly around both fighters
    if (spotlightPoints && spotlightPoints.length > 0) {
      ctx.globalCompositeOperation = 'lighter';
      for (const pt of spotlightPoints) {
        const spotR = Math.max(150, Math.min(viewportW, viewportH) * 0.34);
        const grad = ctx.createRadialGradient(pt.x, pt.y, spotR * 0.08, pt.x, pt.y, spotR);
        grad.addColorStop(0, 'rgba(255, 220, 175, 0.28)');
        grad.addColorStop(0.5, 'rgba(220, 60, 40, 0.14)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, spotR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // Crisp dark-red outer edge vignette framing
    const cx = viewportW * 0.5;
    const cy = viewportH * 0.5;
    const maxR = Math.hypot(cx, cy);
    const edgeGrad = ctx.createRadialGradient(cx, cy, maxR * 0.35, cx, cy, maxR);
    edgeGrad.addColorStop(0, 'rgba(20, 0, 0, 0)');
    edgeGrad.addColorStop(1, 'rgba(65, 0, 0, 0.58)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, viewportW, viewportH);

    ctx.restore();
  }

  /**
   * Draws the pulsing arcade "FINISH HIM!" banner at top center, or the dramatic
   * "FATALITY!" stamp across the center after the bonus shot connects.
   */
  public drawBanner(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number
  ): void {
    if (this.phase === 'FINISH_HIM') {
      const pulse = 1 + Math.sin(this.elapsed * 7.5) * 0.07;
      const fontSize = Math.max(32, Math.min(68, Math.round(viewportW * 0.068)));
      const cx = viewportW * 0.5;
      const cy = Math.max(108, viewportH * 0.19);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pulse, pulse);
      ctx.rotate(Math.sin(this.elapsed * 4.2) * 0.018);

      ctx.font = `900 ${fontSize}px "Baloo 2", "Impact", "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Soft pulsing crimson glow behind banner
      ctx.shadowColor = 'rgba(220, 38, 38, 0.9)';
      ctx.shadowBlur = 24;

      // Crisp black outline
      ctx.strokeStyle = '#09090B';
      ctx.lineWidth = Math.max(7, fontSize * 0.18);
      ctx.lineJoin = 'round';
      ctx.strokeText('FINISH HIM!', 0, 0);

      // Stylized yellow -> red arcade gradient fill
      const grad = ctx.createLinearGradient(0, -fontSize * 0.45, 0, fontSize * 0.45);
      grad.addColorStop(0, '#FEF08A');
      grad.addColorStop(0.45, '#FACC15');
      grad.addColorStop(0.82, '#EF4444');
      grad.addColorStop(1, '#991B1B');
      ctx.fillStyle = grad;
      ctx.shadowBlur = 0;
      ctx.fillText('FINISH HIM!', 0, 0);

      // Subtitle cue beneath banner
      ctx.font = `800 ${Math.max(12, Math.round(fontSize * 0.24))}px system-ui, -apple-system, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#09090B';
      ctx.strokeText('1 FREE BONUS SHOT', 0, fontSize * 0.62);
      ctx.fillStyle = '#FEF3C7';
      ctx.fillText('1 FREE BONUS SHOT', 0, fontSize * 0.62);

      ctx.restore();
      return;
    }

    if (this.phase === 'FATALITY_OUTRO') {
      const progress = 1 - Math.max(0, this.stampTimer / this.stampTotal);
      // Slam-in scale overshoot from 2.2 -> 1.0 over first 14% of stamp duration
      const slamT = Math.min(1, progress / 0.14);
      const scale = slamT < 1 ? 2.2 - 1.2 * (1 - Math.pow(1 - slamT, 3)) : 1 + Math.sin(this.elapsed * 18) * 0.025;
      const alpha = progress > 0.86 ? Math.max(0, (1 - progress) / 0.14) : 1;
      const fontSize = Math.max(46, Math.min(104, Math.round(viewportW * 0.1)));
      const cx = viewportW * 0.5;
      const cy = viewportH * 0.44;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.rotate(-0.045);

      ctx.font = `900 ${fontSize}px "Baloo 2", "Impact", "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.shadowColor = 'rgba(185, 28, 28, 0.95)';
      ctx.shadowBlur = 32;

      // Thick dark drop shadow offset
      ctx.fillStyle = '#09090B';
      ctx.fillText('FATALITY!', 5, 7);

      // Crisp black outline
      ctx.strokeStyle = '#09090B';
      ctx.lineWidth = Math.max(10, fontSize * 0.16);
      ctx.lineJoin = 'round';
      ctx.strokeText('FATALITY!', 0, 0);

      // Blood-red / fiery-yellow arcade fill
      const grad = ctx.createLinearGradient(0, -fontSize * 0.45, 0, fontSize * 0.45);
      grad.addColorStop(0, '#FEE2E2');
      grad.addColorStop(0.28, '#FACC15');
      grad.addColorStop(0.62, '#EF4444');
      grad.addColorStop(1, '#7F1D1D');
      ctx.fillStyle = grad;
      ctx.shadowBlur = 0;
      ctx.fillText('FATALITY!', 0, 0);

      ctx.restore();
    }
  }
}
