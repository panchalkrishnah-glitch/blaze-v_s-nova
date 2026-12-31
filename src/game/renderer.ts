import {
  computeAirborneStretch,
  computeBowTensionVibration,
  computeFighterPose,
} from './animation';
import type { BloodSystem } from './bloodSystem';
import { getFaceAnchorLayout, type ExpressionSystem } from './expressionSystem';
import type { FatalitySystem } from './fatalitySystem';
import type { WoundRenderer } from './woundRenderer';
import {
  computeAimArcDotFade,
  computeAmbientWindSpeed,
  computeDamagePop,
  getAmbientWindProfile,
  getArrowTrailPalette,
  getPowerArcColors,
  getTrajectoryPreviewConfig,
  slicePreviewTrajectory,
} from './vfx';
import {
  FIGHTER_BOW_REACH,
  FIGHTER_HEAD_CENTER_Y,
  FIGHTER_HEAD_RADIUS,
  FIGHTER_LEG_HEIGHT,
  FIGHTER_SHOULDER_X,
  FIGHTER_SHOULDER_Y,
  FIGHTER_GRASS_OFFSET_Y,
  FIGHTER_PLATFORM_OFFSET_Y,
  FIGHTER_SPRITE_HEIGHT,
  FIGHTER_TORSO_CENTER_Y,
  FIGHTER_TORSO_HALF_H,
  FIGHTER_TORSO_HALF_W,
  FIGHTER_TORSO_HEIGHT,
  getArenaMeta,
  getFighterBowOrigin,
  getFighterFootOffsetY,
  getTerrainHeight,
  getTerrainSlopeAngle,
  JAGU_SPAWN_X,
  POONAM_SPAWN_X,
  POWERUP_META,
  predictTrajectory,
  TITLE_JAGU_X,
  TITLE_POONAM_X,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './physics';
import { getSpriteNativeFacing } from './customStore';
import { computePhotoDrawRect } from './photos';
import type {
  ArenaHazardState,
  CrateDebris,
  LavaGeyser,
  RooftopGust,
  SandTornado,
  WoodCrate,
} from './hazards';
import { PARACHUTE_REWARD_META, PARACHUTE_SHATTER_SEC } from './parachuteCrates';
import type {
  ArenaId,
  ArenaMeta,
  ArenaObstacle,
  ArrowEntity,
  ArrowKind,
  BalloonEntity,
  Difficulty,
  BodyHitPart,
  CharacterPhotoConfig,
  FighterId,
  FighterState,
  FloatingText,
  MatchMode,
  ParachuteCrateEntity,
  ScorchMark,
  SpeechBubble,
  TurnPhase,
  Vec2,
} from './types';

export interface CharacterImageEntry {
  image: HTMLImageElement;
  config: CharacterPhotoConfig;
}

export type CharacterImageMap = Partial<Record<FighterId, CharacterImageEntry>>;

export type ParticleKind =
  | 'dot'
  | 'spark'
  | 'confetti'
  | 'heart'
  | 'smoke'
  | 'feather'
  | 'dandelion'
  | 'dust'
  | 'ember'
  | 'firefly'
  | 'shockwave';

export interface PooledParticle {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface RenderCamera {
  x: number; // world focus x
  y: number; // world focus y
  zoom: number;
  shakeX: number;
  shakeY: number;
}

export interface RenderSceneState {
  time: number;
  wind: number;
  arena: ArenaId;
  matchMode: MatchMode;
  obstacles: ArenaObstacle[];
  hazards?: ArenaHazardState;
  turnPhase: TurnPhase;
  mode: 'title' | 'playing' | 'paused' | 'gameover';
  jagu: FighterState;
  poonam: FighterState;
  arrows: ArrowEntity[];
  balloons: BalloonEntity[];
  parachuteCrates?: ParachuteCrateEntity[];
  floatingTexts: FloatingText[];
  speechBubbles: SpeechBubble[];
  scorchMarks: ScorchMark[];
  selectedArrow: ArrowKind;
  isDragging: boolean;
  isActivelyAiming?: boolean;
  difficulty?: Difficulty;
  dragStartScreen: Vec2 | null;
  dragCurrentScreen: Vec2 | null;
  camera: RenderCamera;
  particles: PooledParticle[];
  showTrajectory: boolean;
  characterImages?: CharacterImageMap;
  dramaticFlash?: number;
  goldenFlash?: number;
  dramaticIntensity?: number;
  finisherIntensity?: number;
  botChosenArrow?: ArrowKind;
  onlineRole?: 'host' | 'guest' | null;
  opponentArrowKind?: ArrowKind;
  platformJaguX?: number;
  platformPoonamX?: number;
  titleShowcase?: boolean;
  customCharacterSprites?: Partial<Record<FighterId, { image: HTMLImageElement; id: string; isCustom: boolean }>>;
  customWeaponImage?: HTMLImageElement | null;
  midAirHint?: 'split' | 'boost' | null;
  bloodSystem?: BloodSystem;
  woundRenderer?: WoundRenderer;
  expressionSystem?: ExpressionSystem;
  fatalitySystem?: FatalitySystem;
}

interface CloudProp {
  x: number;
  y: number;
  scale: number;
  speedMul: number;
}

interface TreeProp {
  x: number;
  scale: number;
  shade: string;
  hi: string;
  kind: 'mango' | 'cypress';
}

interface FlowerProp {
  x: number;
  color: string;
  size: number;
  phase: number;
}

interface PebbleProp {
  x: number;
  depth: number;
  rx: number;
  ry: number;
  rot: number;
  shade: number;
}

interface SoilCrackProp {
  x: number;
  depth: number;
  len: number;
  angle: number;
  fork: number;
}

interface ForegroundBlade {
  xNorm: number; // 0..1 across viewport width
  h: number;
  w: number;
  lean: number;
  phase: number;
}

export const PARTICLE_POOL_SIZE = 420;

export function createParticlePool(): PooledParticle[] {
  const pool: PooledParticle[] = new Array(PARTICLE_POOL_SIZE);
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    pool[i] = {
      active: false,
      kind: 'dot',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      rotation: 0,
      vRot: 0,
      color: '#ffffff',
      alpha: 1,
      life: 0,
      maxLife: 1,
      gravity: 0,
    };
  }
  return pool;
}

const INK = '#3B2316';

export class ArcheryRenderer {
  private clouds: CloudProp[];
  private trees: TreeProp[];
  private flowers: FlowerProp[];
  private grassTufts: { x: number; h: number; phase: number; blades: number }[];
  private pebbles: PebbleProp[];
  private soilCracks: SoilCrackProp[];
  private foregroundBlades: ForegroundBlade[];
  private ambientMotes: Array<{
    x: number; // normalized 0..1 viewport width
    y: number; // normalized 0..1 viewport height
    depth: number; // 0.5..1.25 speed/size parallax multiplier
    size: number;
    phase: number;
    spinSpeed: number;
    colorIdx: number;
  }> = [];
  private windmillAngle = 0;
  private viewMinX = -900;
  private viewMaxX = WORLD_WIDTH + 900;
  private cutoutOutlineCache = new Map<string, HTMLCanvasElement>();
  private splitArmCache = new Map<
    string,
    {
      body: HTMLCanvasElement;
      arm: HTMLCanvasElement;
      pivotNormX: number;
      pivotNormY: number;
    }
  >();
  private visualArmAngles: Record<FighterId, number> = {
    jagu: 0,
    poonam: 0,
  };
  private lastRenderTime = 0;
  private spriteBoundsCache = new Map<
    string,
    { minX: number; minY: number; maxX: number; maxY: number; feetCenterXNorm: number }
  >();
  private defaultSprites: Record<FighterId, HTMLImageElement | null> = {
    jagu: null,
    poonam: null,
  };

  private getSpriteContentBounds(
    img: HTMLImageElement,
    key: string
  ): { minX: number; minY: number; maxX: number; maxY: number; feetCenterXNorm: number } | null {
    const existing = this.spriteBoundsCache.get(key);
    if (existing) return existing;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (w <= 0 || h <= 0 || typeof document === 'undefined') return null;
    try {
      const scanW = Math.min(256, w);
      const scanH = Math.max(1, Math.round((h * scanW) / w));
      const off = document.createElement('canvas');
      off.width = scanW;
      off.height = scanH;
      const octx = off.getContext('2d', { willReadFrequently: true });
      if (!octx) return null;
      octx.drawImage(img, 0, 0, scanW, scanH);
      const data = octx.getImageData(0, 0, scanW, scanH).data;
      let minX = scanW;
      let minY = scanH;
      let maxX = 0;
      let maxY = 0;
      for (let y = 0; y < scanH; y++) {
        for (let x = 0; x < scanW; x++) {
          if (data[(y * scanW + x) * 4 + 3] > 28) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxY <= minY || maxX <= minX) {
        const fallback = { minX: 0, minY: 0, maxX: scanW, maxY: scanH, feetCenterXNorm: 0.5 };
        this.spriteBoundsCache.set(key, fallback);
        return fallback;
      }
      const footBandStart = Math.max(minY, Math.floor(maxY - (maxY - minY) * 0.1));
      let fMinX = scanW;
      let fMaxX = 0;
      for (let y = footBandStart; y <= maxY; y++) {
        for (let x = 0; x < scanW; x++) {
          if (data[(y * scanW + x) * 4 + 3] > 64) {
            if (x < fMinX) fMinX = x;
            if (x > fMaxX) fMaxX = x;
          }
        }
      }
      const feetCenterPx = fMaxX >= fMinX ? (fMinX + fMaxX) * 0.5 : (minX + maxX) * 0.5;
      const bounds = {
        minX: minX / scanW,
        minY: minY / scanH,
        maxX: (maxX + 1) / scanW,
        maxY: (maxY + 1) / scanH,
        feetCenterXNorm: feetCenterPx / scanW,
      };
      this.spriteBoundsCache.set(key, bounds);
      return bounds;
    } catch {
      return null;
    }
  }

  private getCutoutSilhouette(
    img: HTMLImageElement,
    key: string,
    color: string
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const cacheKey = `${key}|${color}`;
    const existing = this.cutoutOutlineCache.get(cacheKey);
    if (existing) return existing;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (w <= 0 || h <= 0) return null;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');
    if (!octx) return null;
    octx.drawImage(img, 0, 0, w, h);
    octx.globalCompositeOperation = 'source-in';
    octx.fillStyle = color;
    octx.fillRect(0, 0, w, h);
    octx.globalCompositeOperation = 'source-over';
    this.cutoutOutlineCache.set(cacheKey, off);
    return off;
  }

  /**
   * Splits the real transparent PNG sprite into a stationary body/head/cap layer
   * and a pivotable bow+arm+arrow layer using pixel-verified sleeve/shoulder polygons.
   * Keeps faces, glasses, pink dupatta, and Poonam's "CANADA" cap 100% untouched.
   */
  private getSplitArmSprite(
    img: HTMLImageElement,
    id: FighterId
  ): {
    body: HTMLCanvasElement;
    arm: HTMLCanvasElement;
    pivotNormX: number;
    pivotNormY: number;
  } | null {
    if (typeof document === 'undefined') return null;
    const key = `${id}|${img.src}`;
    const existing = this.splitArmCache.get(key);
    if (existing) return existing;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (w <= 0 || h <= 0) return null;

    const isJagu = id === 'jagu';
    const pivotNormX = isJagu ? 0.588 : 0.43;
    const pivotNormY = isJagu ? 0.432 : 0.426;
    const pivotX = w * pivotNormX;
    const pivotY = h * pivotNormY;
    const capR = h * 0.032;

    const traceCutPolygon = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      if (isJagu) {
        // Jagu (703x1002, facing RIGHT): pink sleeve ends at nx=0.592..0.597,
        // face ends <=0.550, torso skirt ends <=0.579.
        ctx.moveTo(w * 0.582, 0);
        ctx.lineTo(w, 0);
        ctx.lineTo(w, h * 0.84);
        ctx.lineTo(w * 0.582, h * 0.84);
      } else {
        // Poonam (704x1021, facing LEFT): cap brim ends at nx=0.381 (y=0.20),
        // bow sits left of 0.31, blue torso starts >=0.443..0.472.
        ctx.moveTo(0, 0);
        ctx.lineTo(w * 0.355, 0);
        ctx.lineTo(w * 0.355, h * 0.27);
        ctx.lineTo(w * 0.435, h * 0.36);
        ctx.lineTo(w * 0.435, h * 0.84);
        ctx.lineTo(0, h * 0.84);
      }
      ctx.closePath();
    };

    const bodyCanvas = document.createElement('canvas');
    bodyCanvas.width = w;
    bodyCanvas.height = h;
    const bctx = bodyCanvas.getContext('2d');
    if (!bctx) return null;
    bctx.drawImage(img, 0, 0, w, h);
    bctx.globalCompositeOperation = 'destination-out';
    traceCutPolygon(bctx);
    bctx.fill();
    bctx.globalCompositeOperation = 'source-over';

    const armCanvas = document.createElement('canvas');
    armCanvas.width = w;
    armCanvas.height = h;
    const actx = armCanvas.getContext('2d');
    if (!actx) return null;
    // Main bow, arrow tip, forearm, and hand cutout
    actx.save();
    traceCutPolygon(actx);
    actx.clip();
    actx.drawImage(img, 0, 0, w, h);
    actx.restore();
    // Rounded sleeve-socket overlap cap so sharp upward/downward rotation never opens a seam
    actx.save();
    actx.beginPath();
    if (isJagu) {
      actx.rect(w * 0.556, h * 0.388, w * 0.06, h * 0.09);
    } else {
      actx.rect(w * 0.39, h * 0.382, w * 0.075, h * 0.092);
    }
    actx.clip();
    actx.beginPath();
    actx.arc(pivotX, pivotY, capR, 0, Math.PI * 2);
    actx.clip();
    actx.drawImage(img, 0, 0, w, h);
    actx.restore();

    const entry = { body: bodyCanvas, arm: armCanvas, pivotNormX, pivotNormY };
    this.splitArmCache.set(key, entry);
    return entry;
  }

  constructor() {
    if (typeof Image !== 'undefined') {
      const jaguImg = new Image();
      jaguImg.decoding = 'async';
      jaguImg.src = '/assets/aistudio/jagu_sprite.png?v=5';
      this.defaultSprites.jagu = jaguImg;

      const poonamImg = new Image();
      poonamImg.decoding = 'async';
      poonamImg.src = '/assets/aistudio/poonam_sprite.png?v=5';
      this.defaultSprites.poonam = poonamImg;
    }

    this.clouds = [
      { x: 180, y: 120, scale: 1.05, speedMul: 0.7 },
      { x: 640, y: 88, scale: 0.85, speedMul: 1.0 },
      { x: 1080, y: 145, scale: 1.2, speedMul: 0.65 },
      { x: 1520, y: 102, scale: 0.95, speedMul: 0.9 },
      { x: 1960, y: 138, scale: 1.15, speedMul: 0.6 },
      { x: 2420, y: 92, scale: 0.9, speedMul: 1.05 },
      { x: 2880, y: 148, scale: 1.25, speedMul: 0.72 },
      { x: 3340, y: 108, scale: 0.88, speedMul: 0.95 },
      { x: 3820, y: 156, scale: 1.08, speedMul: 0.68 },
      { x: 4280, y: 112, scale: 0.92, speedMul: 0.88 },
    ];

    this.trees = [
      { x: 90, scale: 1.1, shade: '#3A7D3B', hi: '#5FA848', kind: 'mango' },
      { x: 520, scale: 0.82, shade: '#3E8242', hi: '#64AD4C', kind: 'cypress' },
      { x: 830, scale: 0.96, shade: '#387638', hi: '#59A344', kind: 'mango' },
      { x: 1190, scale: 0.85, shade: '#3C7F3F', hi: '#62AA4B', kind: 'cypress' },
      { x: 1540, scale: 1.02, shade: '#37753A', hi: '#5BA446', kind: 'mango' },
      { x: 1700, scale: 0.8, shade: '#3E8242', hi: '#64AD4C', kind: 'cypress' },
      { x: 2050, scale: 0.95, shade: '#387638', hi: '#59A344', kind: 'mango' },
      { x: 2560, scale: 0.9, shade: '#3C7F3F', hi: '#62AA4B', kind: 'cypress' },
      { x: 2910, scale: 1.06, shade: '#37753A', hi: '#5BA446', kind: 'mango' },
      { x: 3260, scale: 0.84, shade: '#3E8242', hi: '#64AD4C', kind: 'cypress' },
      { x: 3610, scale: 0.98, shade: '#387638', hi: '#59A344', kind: 'mango' },
      { x: 3960, scale: 0.86, shade: '#3C7F3F', hi: '#62AA4B', kind: 'cypress' },
      { x: 4510, scale: 1.12, shade: '#387439', hi: '#5BA145', kind: 'mango' },
    ];

    const flowerColors = ['#FFD166', '#FF6B8B', '#FFF9EC', '#FF9F43'];
    this.flowers = [];
    for (let x = 60; x < WORLD_WIDTH - 60; x += 58) {
      // Skip right under the gameplay & title showcase wooden platforms
      if (
        Math.abs(x - JAGU_SPAWN_X) < 82 ||
        Math.abs(x - POONAM_SPAWN_X) < 82 ||
        Math.abs(x - TITLE_JAGU_X) < 70 ||
        Math.abs(x - TITLE_POONAM_X) < 70
      ) {
        continue;
      }
      this.flowers.push({
        x: x + Math.sin(x * 0.7) * 14,
        color: flowerColors[Math.abs(Math.floor(x / 58)) % flowerColors.length],
        size: 3.5 + (Math.sin(x * 1.3) * 0.5 + 0.5) * 2.5,
        phase: x * 0.05,
      });
    }

    this.grassTufts = [];
    for (let x = -220; x < WORLD_WIDTH + 220; x += 34) {
      this.grassTufts.push({
        x: x + Math.sin(x * 0.21) * 5,
        h: 9 + (Math.sin(x * 0.37) * 0.5 + 0.5) * 10,
        phase: x * 0.08,
        blades: Math.abs(Math.floor(x / 34)) % 3 === 0 ? 3 : 2,
      });
    }

    // Deterministic embedded rock/pebble strata across entire 4600px world width
    this.pebbles = [];
    for (let i = 0; i < 156; i++) {
      const s = Math.sin(i * 12.9898) * 43758.5453;
      const frac = s - Math.floor(s);
      const s2 = Math.sin(i * 78.233 + 1.3) * 43758.5453;
      const frac2 = s2 - Math.floor(s2);
      const s3 = Math.sin(i * 39.425 + 4.1) * 43758.5453;
      const frac3 = s3 - Math.floor(s3);
      const rx = 5 + frac2 * 13;
      this.pebbles.push({
        x: -360 + frac * (WORLD_WIDTH + 720),
        depth: 36 + frac3 * 220,
        rx,
        ry: rx * (0.48 + (i % 4) * 0.08),
        rot: (frac - 0.5) * 0.55,
        shade: i % 3,
      });
    }

    // Subtle organic illustrated ground cracks below grass lip
    this.soilCracks = [];
    for (let i = 0; i < 58; i++) {
      const x = -180 + i * 88 + Math.sin(i * 3.1) * 24;
      this.soilCracks.push({
        x,
        depth: 28 + (i % 4) * 22 + Math.sin(i * 1.9) * 8,
        len: 18 + (i % 3) * 11,
        angle: ((i % 2 === 0 ? 1 : -1) * (0.32 + (i % 3) * 0.14)),
        fork: 0.45 + (i % 3) * 0.12,
      });
    }

    // Dark foreground grass silhouettes along bottom screen edge (Alto's Odyssey framing depth)
    this.foregroundBlades = [];
    for (let i = 0; i < 42; i++) {
      const xNorm = i / 41;
      // Taller silhouettes framing outer edges, subtle low tips across center so HUD dock stays clear
      const edgeWeight = Math.pow(Math.abs(xNorm - 0.5) * 2, 1.45);
      const h = 14 + edgeWeight * 46 + (Math.sin(i * 2.7) * 0.5 + 0.5) * (10 + edgeWeight * 22);
      this.foregroundBlades.push({
        xNorm: xNorm + (Math.sin(i * 4.3) * 0.012),
        h,
        w: 6 + edgeWeight * 8 + (i % 3) * 2,
        lean: Math.sin(i * 1.7) * 12,
        phase: i * 0.63,
      });
    }
  }

  public updateAmbient(dt: number, wind: number): void {
    const cloudDrift = wind * 3.8 + 6;
    for (const c of this.clouds) {
      c.x += cloudDrift * c.speedMul * dt;
      if (c.x > WORLD_WIDTH + 220) c.x = -220;
      if (c.x < -220) c.x = WORLD_WIDTH + 220;
    }
    if (this.ambientMotes.length === 0) {
      for (let i = 0; i < 36; i++) {
        this.ambientMotes.push({
          x: Math.random(),
          y: 0.06 + Math.random() * 0.72,
          depth: 0.55 + Math.random() * 0.7,
          size: 0.75 + Math.random() * 0.9,
          phase: Math.random() * Math.PI * 2,
          spinSpeed: (Math.random() - 0.5) * 3.4,
          colorIdx: i,
        });
      }
    }
    // Keep horizontal drift normalized to a 1280px reference width so wind speed feels consistent
    const refW = 1280;
    const refH = 720;
    for (const m of this.ambientMotes) {
      const vx = computeAmbientWindSpeed(wind, m.depth, 10);
      m.x += (vx / refW) * dt;
      m.phase += m.spinSpeed * dt;
      if (m.x > 1.06) m.x -= 1.12;
      if (m.x < -0.06) m.x += 1.12;
      // Subtle vertical wrap baseline using light sine flutter (directional vertical drift applied in draw)
      m.y += (Math.sin(m.phase * 0.7) * 8) / refH * dt;
      if (m.y < 0.04) m.y = 0.76;
      if (m.y > 0.78) m.y = 0.06;
    }
    const spinSpeed = wind === 0 ? 0.35 : wind * 0.22;
    this.windmillAngle += spinSpeed * dt;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    state: RenderSceneState
  ): void {
    const rawDt =
      this.lastRenderTime > 0 && state.time >= this.lastRenderTime
        ? state.time - this.lastRenderTime
        : 1 / 60;
    const frameDt = Math.max(0.001, Math.min(0.05, rawDt));
    this.lastRenderTime = state.time;

    const arenaMeta = getArenaMeta(state.arena);
    ctx.save();

    // 1. Full-bleed sky backdrop for active arena
    this.drawSky(ctx, viewportW, viewportH, state.time, arenaMeta);
    // 1b. Subtle background ambient wind particles (leaves, sand specks, glowing embers) synced live to wind
    this.drawAmbientWindParticles(ctx, viewportW, viewportH, state.arena, state.wind, state.time);

    // 2. Apply dynamic world camera transform
    const cam = state.camera;
    const baseScale = Math.min(viewportW / 1380, viewportH / 760);
    const scale = Math.max(0.18, baseScale * cam.zoom);
    const halfVisW = (viewportW * 0.5) / scale;
    this.viewMinX = cam.x - halfVisW - 260;
    this.viewMaxX = cam.x + halfVisW + 260;

    ctx.save();
    ctx.translate(viewportW * 0.5 + cam.shakeX, viewportH * 0.54 + cam.shakeY);
    ctx.scale(scale, scale);
    ctx.translate(-cam.x, -cam.y);

    // 3. Clouds & painterly parallax misty hills + windmills (in valley)
    this.drawClouds(ctx, arenaMeta, state.time);
    this.drawDistantHills(ctx, state.time, state.wind, arenaMeta);
    if (state.arena === 'valley') {
      for (const wx of [1180, WORLD_WIDTH * 0.5 + 15, 3420]) {
        if (wx >= this.viewMinX && wx <= this.viewMaxX) {
          this.drawWindmill(ctx, wx, 560, state.time);
        }
      }
    }

    // 4. Midground trees behind terrain lip (valley, fortress & mountain_road)
    if (state.arena !== 'canyon' && state.arena !== 'desert_dunes') {
      for (const tree of this.trees) {
        if (tree.x < this.viewMinX || tree.x > this.viewMaxX) continue;
        this.drawTree(ctx, tree, state.time, state.wind, state.arena);
      }
    }

    // 4b. Atmospheric ground mist / canyon dust haze behind foreground action
    this.drawAtmosphericDepthBand(ctx, state.arena, state.time, state.wind);

    // 5. Floating Gift Balloons over valley
    for (const b of state.balloons) {
      if (b.alive || b.popTimer > 0) {
        this.drawBalloon(ctx, b, state.time, state.wind);
      }
    }

    // 5b. Random Parachute Power-up Crates dropping from the sky between players
    if (state.parachuteCrates) {
      for (const crate of state.parachuteCrates) {
        if (crate.alive || crate.shatterTimer > 0) {
          this.drawParachuteCrate(ctx, crate, state.time, state.wind);
        }
      }
    }

    // 6. Terrain body + layered rock strata + grass + wildflowers + scorch marks + persistent blood decals
    this.drawTerrain(ctx, state.scorchMarks, state.time, state.wind, arenaMeta, state.arena);
    state.bloodSystem?.drawTerrainDecals(ctx);

    // 6a. Grounded elliptical shadows beneath floating balloons, parachute crates & live flying arrows
    for (const b of state.balloons) {
      if (b.alive) {
        const gy = getTerrainHeight(b.x, state.arena);
        const hRatio = Math.max(0.28, 1 - Math.max(0, gy - b.y) / 480);
        ctx.save();
        ctx.fillStyle = `rgba(38, 20, 12, ${0.18 * hRatio})`;
        ctx.beginPath();
        ctx.ellipse(b.x, gy + 4, b.radius * 1.05 * hRatio, Math.max(3, 8.5 * hRatio), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    if (state.parachuteCrates) {
      for (const crate of state.parachuteCrates) {
        if (crate.alive) {
          const gy = getTerrainHeight(crate.x, state.arena);
          const dist = Math.max(0, gy - (crate.y + crate.h * 0.5));
          const hRatio = Math.max(0.25, 1 - dist / 520);
          ctx.save();
          ctx.fillStyle = `rgba(38, 20, 12, ${0.26 * hRatio})`;
          ctx.beginPath();
          ctx.ellipse(crate.x, gy + 4, (crate.w * 0.72) * hRatio, Math.max(3.5, 9 * hRatio), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
    for (const arrow of state.arrows) {
      if (arrow.active) {
        const gy = getTerrainHeight(arrow.x, state.arena);
        const dist = Math.max(0, gy - arrow.y);
        if (dist < 420) {
          const hRatio = Math.max(0.22, 1 - dist / 420);
          ctx.save();
          ctx.fillStyle = `rgba(38, 20, 12, ${0.24 * hRatio})`;
          ctx.beginPath();
          ctx.ellipse(arrow.x, gy + 3, 20 * hRatio, Math.max(2, 4.8 * hRatio), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // 6b. Arena mid-field obstacles (Canyon sandstone pillar / Fortress watch wall with flickering torches)
    for (const obs of state.obstacles) {
      this.drawObstacle(ctx, obs, state.time);
    }

    // 6b2. Interactive arena hazards (lava geysers, mini sand tornado, breakable wooden crates)
    if (state.hazards) {
      for (const g of state.hazards.geysers) {
        this.drawLavaGeyser(ctx, g, state.time);
      }
      if (state.hazards.tornado) {
        this.drawSandTornado(ctx, state.hazards.tornado, state.time);
      }
      for (const crate of state.hazards.crates) {
        if (crate.intact) {
          this.drawWoodCrate(ctx, crate, state.time);
        }
      }
    }

    // 6c. Foreground heat-shimmer streaks in Windy Canyon
    if (state.arena === 'canyon') {
      this.drawCanyonHeatShimmer(ctx, state.time, state.wind);
    }

    // 7. Wooden archery platforms remain at starting spots (or showcase spots on title screen)
    const platJaguX = state.platformJaguX ?? JAGU_SPAWN_X;
    const platPoonamX = state.platformPoonamX ?? POONAM_SPAWN_X;
    this.drawPlatform(ctx, platJaguX, getTerrainHeight(platJaguX, state.arena), '#E8436A', state.time, state.wind, 1);
    this.drawPlatform(ctx, platPoonamX, getTerrainHeight(platPoonamX, state.arena), '#1D8FA6', state.time, state.wind, -1);

    // 8. Trajectory preview arc for active human archer (only local phone's archer in Online mode)
    if (state.showTrajectory && state.mode === 'playing') {
      const showJagu =
        state.turnPhase === 'jagu_aim' &&
        (state.matchMode !== 'online' || state.onlineRole === 'host');
      const showPoonam =
        state.turnPhase === 'poonam_aim' &&
        ((state.matchMode === 'local_2p') ||
          (state.matchMode === 'online' && state.onlineRole === 'guest'));
      const activelyAiming = Boolean(state.isDragging || state.isActivelyAiming);
      const difficulty = state.difficulty ?? 'easy';
      if (showJagu) {
        this.drawTrajectory(ctx, state.jagu, state.wind, state.selectedArrow, state.time, activelyAiming, state.arena, difficulty);
        if (activelyAiming) {
          this.drawArcherAimBadge(ctx, state.jagu, state.camera.zoom);
        }
      } else if (showPoonam) {
        this.drawTrajectory(ctx, state.poonam, state.wind, state.selectedArrow, state.time, activelyAiming, state.arena, difficulty);
        if (activelyAiming) {
          this.drawArcherAimBadge(ctx, state.poonam, state.camera.zoom);
        }
      }
    }

    // 9. Stuck ground & obstacle arrows (under characters)
    for (const arrow of state.arrows) {
      if (arrow.stuck && (arrow.stuckTarget === 'ground' || arrow.stuckTarget === 'obstacle')) {
        this.drawArrow(ctx, arrow, state.time, state.customWeaponImage);
      }
    }

    // 9b. Subtle cool moonlit silhouette rim halos behind fighters in Twilight Fort (never alters face cutouts)
    if (state.arena === 'fortress') {
      this.drawFighterMoonRim(ctx, state.jagu, state.time);
      this.drawFighterMoonRim(ctx, state.poonam, state.time);
    }

    // 10. Animated characters: Jagu & Poonam
    const jaguArrowKind =
      state.turnPhase === 'jagu_aim'
        ? state.matchMode === 'online' && state.onlineRole === 'guest'
          ? state.opponentArrowKind ?? 'normal'
          : state.selectedArrow
        : 'normal';
    const poonamArrowKind =
      state.turnPhase === 'poonam_aim'
        ? state.matchMode === 'local_2p'
          ? state.selectedArrow
          : state.matchMode === 'online'
          ? state.onlineRole === 'guest'
            ? state.selectedArrow
            : state.opponentArrowKind ?? 'normal'
          : state.botChosenArrow ?? 'normal'
        : 'normal';
    this.drawFighter(
      ctx,
      state.jagu,
      state.time,
      frameDt,
      state.wind,
      jaguArrowKind,
      state.turnPhase === 'jagu_aim',
      state.arena,
      state.characterImages?.jagu,
      state.titleShowcase,
      state.customCharacterSprites?.jagu,
      state.bloodSystem,
      state.woundRenderer,
      state.expressionSystem
    );
    this.drawFighter(
      ctx,
      state.poonam,
      state.time,
      frameDt,
      state.wind,
      poonamArrowKind,
      state.turnPhase === 'poonam_aim',
      state.arena,
      state.characterImages?.poonam,
      state.titleShowcase,
      state.customCharacterSprites?.poonam,
      state.bloodSystem,
      state.woundRenderer,
      state.expressionSystem
    );

    // 11. Stuck character arrows & live flying arrows
    for (const arrow of state.arrows) {
      if (arrow.stuck && arrow.stuckTarget !== 'ground' && arrow.stuckTarget !== 'obstacle') {
        this.drawArrow(ctx, arrow, state.time, state.customWeaponImage);
      }
    }
    for (const arrow of state.arrows) {
      if (arrow.active) {
        this.drawArrowTrail(ctx, arrow);
        this.drawArrow(ctx, arrow, state.time, state.customWeaponImage);
      }
    }

    // 12. Modular BloodSystem flying droplets, pooled particles & shattered crate planks
    state.bloodSystem?.drawDroplets(ctx);
    this.drawParticles(ctx, state.particles);
    if (state.hazards && state.hazards.crateDebris.length > 0) {
      this.drawCrateDebris(ctx, state.hazards.crateDebris);
    }

    // 13. Floating damage / callout numbers + comic speech bubbles above fighters
    this.drawFloatingTexts(ctx, state.floatingTexts);
    this.drawSpeechBubbles(ctx, state.speechBubbles, state.jagu, state.poonam);

    ctx.restore();

    // 13b. Subtle screen-space volumetric golden sun shafts (Valley) or warm dust veil (Canyon)
    this.drawVolumetricScreenGlow(ctx, viewportW, viewportH, state.arena, state.time, state.wind);
    if (state.hazards?.gust) {
      this.drawRooftopGust(ctx, viewportW, viewportH, state.hazards.gust, state.time);
    }

    // 13c. Dark foreground grass silhouettes along very bottom edge for rich framing depth
    this.drawForegroundGrassEdge(ctx, viewportW, viewportH, state.time, state.wind, state.arena);

    // 14. Subtle slingshot drag band guide in screen space while dragging
    if (state.isDragging && state.dragStartScreen && state.dragCurrentScreen && state.mode === 'playing') {
      const shooter = state.turnPhase === 'poonam_aim' ? state.poonam : state.jagu;
      this.drawSlingshotGuide(ctx, state.dragStartScreen, state.dragCurrentScreen, shooter.aimPower, shooter.aimAngle);
    }

    // 14b. Subtle mid-air tap/Space ability cue while player's arrow is flying
    if (state.mode === 'playing' && state.midAirHint) {
      this.drawMidAirAbilityHint(ctx, viewportW, viewportH, state.midAirHint, state.time);
    }

    // 15. Dramatic comic speed-lines, finisher darkening vignette & impact flash
    if (
      (state.dramaticIntensity ?? 0) > 0.01 ||
      (state.finisherIntensity ?? 0) > 0.01 ||
      (state.dramaticFlash ?? 0) > 0.01 ||
      (state.goldenFlash ?? 0) > 0.01
    ) {
      this.drawDramaticOverlay(
        ctx,
        viewportW,
        viewportH,
        state.time,
        state.dramaticIntensity ?? 0,
        state.dramaticFlash ?? 0,
        state.finisherIntensity ?? 0,
        state.goldenFlash ?? 0
      );
    }

    // 16. FatalitySystem crimson spotlight vignette & arcade "FINISH HIM!" / "FATALITY!" banners
    if (state.fatalitySystem && state.mode === 'playing') {
      const worldToScreen = (wx: number, wy: number) => ({
        x: viewportW * 0.5 + cam.shakeX + (wx - cam.x) * scale,
        y: viewportH * 0.54 + cam.shakeY + (wy - cam.y) * scale,
      });
      const spotlights = [
        worldToScreen(state.jagu.x, state.jagu.y - FIGHTER_SPRITE_HEIGHT * 0.45),
        worldToScreen(state.poonam.x, state.poonam.y - FIGHTER_SPRITE_HEIGHT * 0.45),
      ];
      state.fatalitySystem.drawCrimsonVignette(ctx, viewportW, viewportH, spotlights);
      state.fatalitySystem.drawBanner(ctx, viewportW, viewportH);
    }

    ctx.restore();
  }

  private drawLavaGeyser(ctx: CanvasRenderingContext2D, g: LavaGeyser, time: number): void {
    ctx.save();
    const { x, baseY, width, currentHeight, state, intensity } = g;
    const halfW = width * 0.5;

    // Ground glow beneath the volcanic vent
    const glowR = state === 'erupting' ? 115 : state === 'warning' ? 86 : 48;
    const groundGlow = ctx.createRadialGradient(x, baseY, 6, x, baseY, glowR);
    groundGlow.addColorStop(0, `rgba(251, 146, 60, ${0.42 * intensity + 0.14})`);
    groundGlow.addColorStop(0.55, `rgba(236, 72, 153, ${0.22 * intensity + 0.05})`);
    groundGlow.addColorStop(1, 'rgba(236, 72, 153, 0)');
    ctx.fillStyle = groundGlow;
    ctx.beginPath();
    ctx.ellipse(x, baseY, glowR, glowR * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Telegraph beam & rising warning bubbles before eruption
    if (state === 'warning') {
      const pulse = 0.55 + 0.45 * Math.sin(time * 18);
      const warnGrad = ctx.createLinearGradient(x, baseY, x, baseY - 260);
      warnGrad.addColorStop(0, `rgba(251, 146, 60, ${0.42 * intensity * pulse})`);
      warnGrad.addColorStop(0.55, `rgba(244, 63, 94, ${0.18 * intensity * pulse})`);
      warnGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = warnGrad;
      ctx.beginPath();
      ctx.moveTo(x - halfW * 0.72, baseY - 6);
      ctx.lineTo(x - halfW * 0.36, baseY - 260);
      ctx.lineTo(x + halfW * 0.36, baseY - 260);
      ctx.lineTo(x + halfW * 0.72, baseY - 6);
      ctx.closePath();
      ctx.fill();

      // Rising magma bubbles telegraphing imminent eruption
      for (let i = 0; i < 4; i++) {
        const bProg = ((time * 2.4 + i * 0.27) % 1);
        const bx = x + Math.sin(time * 9 + i * 2.1) * (halfW * 0.48);
        const by = baseY - 12 - bProg * 95;
        ctx.fillStyle = `rgba(253, 224, 71, ${(1 - bProg) * 0.9})`;
        ctx.beginPath();
        ctx.arc(bx, by, 4 + (1 - bProg) * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Active roaring lava plume
    if (state === 'erupting' && currentHeight > 12) {
      const topY = baseY - currentHeight;
      const sway = Math.sin(time * 14 + g.phase) * 7;

      // Wide outer hot aura
      const auraGrad = ctx.createLinearGradient(x, baseY, x, topY);
      auraGrad.addColorStop(0, 'rgba(249, 115, 22, 0.92)');
      auraGrad.addColorStop(0.55, 'rgba(239, 68, 68, 0.78)');
      auraGrad.addColorStop(1, 'rgba(251, 146, 60, 0.08)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.moveTo(x - halfW * 0.85, baseY - 2);
      ctx.quadraticCurveTo(x - halfW * 0.62 + sway * 0.5, baseY - currentHeight * 0.55, x - halfW * 0.9 + sway, topY + 26);
      ctx.quadraticCurveTo(x + sway, topY - 22, x + halfW * 0.9 + sway, topY + 26);
      ctx.quadraticCurveTo(x + halfW * 0.62 + sway * 0.5, baseY - currentHeight * 0.55, x + halfW * 0.85, baseY - 2);
      ctx.closePath();
      ctx.fill();

      // Bright incandescent inner core
      const coreGrad = ctx.createLinearGradient(x, baseY, x, topY);
      coreGrad.addColorStop(0, '#FEF08A');
      coreGrad.addColorStop(0.45, '#FDE047');
      coreGrad.addColorStop(0.85, '#FB923C');
      coreGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.moveTo(x - halfW * 0.42, baseY - 4);
      ctx.quadraticCurveTo(x - halfW * 0.25 + sway * 0.6, baseY - currentHeight * 0.5, x + sway, topY + 12);
      ctx.quadraticCurveTo(x + halfW * 0.25 + sway * 0.6, baseY - currentHeight * 0.5, x + halfW * 0.42, baseY - 4);
      ctx.closePath();
      ctx.fill();

      // Splashing molten crown droplets
      for (let i = 0; i < 6; i++) {
        const dProg = (time * 3.1 + i * 0.19) % 1;
        const side = i % 2 === 0 ? -1 : 1;
        const dx = x + sway + side * (14 + dProg * 42) + Math.sin(i * 4 + time * 5) * 6;
        const dy = topY + 28 - Math.sin(dProg * Math.PI) * 58 + dProg * 72;
        ctx.fillStyle = i % 3 === 0 ? '#FEF08A' : '#F97316';
        ctx.globalAlpha = (1 - dProg) * 0.95;
        ctx.beginPath();
        ctx.arc(dx, dy, 4 + (1 - dProg) * 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Volcanic rock vent lip anchored on the basin floor
    ctx.fillStyle = '#1E1B2E';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - halfW * 1.15, baseY + 10);
    ctx.lineTo(x - halfW * 0.85, baseY - 12);
    ctx.lineTo(x + halfW * 0.85, baseY - 12);
    ctx.lineTo(x + halfW * 1.15, baseY + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing magma fissure across top of vent
    ctx.fillStyle = state === 'dormant' ? '#EC4899' : state === 'warning' ? '#FBBF24' : '#FEF08A';
    ctx.beginPath();
    ctx.ellipse(x, baseY - 10, halfW * 0.62, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawSandTornado(ctx: CanvasRenderingContext2D, t: SandTornado, time: number): void {
    ctx.save();
    const { x, y, height, baseWidth, topWidth, swirlDir } = t;

    // Grounded swirling dust shadow
    ctx.fillStyle = 'rgba(92, 42, 12, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y + 3, baseWidth * 0.95, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft vertical translucent dust cone
    const coneGrad = ctx.createLinearGradient(x, y, x, y - height);
    coneGrad.addColorStop(0, 'rgba(217, 119, 6, 0.56)');
    coneGrad.addColorStop(0.45, 'rgba(245, 158, 11, 0.34)');
    coneGrad.addColorStop(0.88, 'rgba(253, 230, 138, 0.2)');
    coneGrad.addColorStop(1, 'rgba(253, 230, 138, 0)');
    ctx.fillStyle = coneGrad;
    const topSway = Math.sin(time * 2.6 + t.phase) * 18;
    ctx.beginPath();
    ctx.moveTo(x - baseWidth * 0.5, y);
    ctx.quadraticCurveTo(x - baseWidth * 0.9 + topSway * 0.35, y - height * 0.5, x - topWidth * 0.5 + topSway, y - height);
    ctx.lineTo(x + topWidth * 0.5 + topSway, y - height);
    ctx.quadraticCurveTo(x + baseWidth * 0.9 + topSway * 0.35, y - height * 0.5, x + baseWidth * 0.5, y);
    ctx.closePath();
    ctx.fill();

    // Stacked swirling sand funnel bands
    const rings = 11;
    for (let i = 0; i < rings; i++) {
      const ratio = i / (rings - 1);
      const ry = y - 14 - ratio * (height - 28);
      const rw = (baseWidth + (topWidth - baseWidth) * ratio) * 0.52;
      const sway = Math.sin(time * 5.2 - i * 0.72) * (6 + ratio * 14) + topSway * ratio * 0.75;
      const rx = x + sway;
      const alpha = (1 - ratio * 0.52) * (0.42 + 0.16 * Math.sin(time * 8 + i));

      ctx.strokeStyle = i % 2 === 0
        ? `rgba(254, 243, 199, ${alpha})`
        : `rgba(217, 119, 6, ${alpha * 1.15})`;
      ctx.lineWidth = Math.max(2, 6.5 - ratio * 3.2);
      ctx.lineCap = 'round';
      ctx.beginPath();
      const startAng = time * 5.5 * swirlDir + i * 0.9;
      ctx.ellipse(rx, ry, rw, 5.5 + ratio * 6, 0, startAng, startAng + Math.PI * 1.35);
      ctx.stroke();
    }

    // Orbiting sand pebbles/debris showing lift & swirl direction
    for (let i = 0; i < 8; i++) {
      const hProg = ((time * 0.55 + i * 0.125) % 1);
      const orbitR = (baseWidth + (topWidth - baseWidth) * hProg) * 0.56;
      const ang = time * 6.4 * swirlDir + i * 1.7;
      const px = x + topSway * hProg + Math.cos(ang) * orbitR;
      const py = y - 16 - hProg * (height - 24) + Math.sin(ang) * 5;
      ctx.fillStyle = i % 2 === 0 ? '#FEF3C7' : '#B45309';
      ctx.globalAlpha = (1 - hProg * 0.65) * 0.85;
      ctx.beginPath();
      ctx.arc(px, py, 2.5 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Subtle rising lift chevron indicator inside upper funnel so players read upward deflection
    const chevProg = (time * 1.4) % 1;
    const cy = y - height * (0.38 + chevProg * 0.44);
    const cx = x + topSway * (0.38 + chevProg * 0.44);
    ctx.strokeStyle = `rgba(255, 251, 235, ${Math.sin(chevProg * Math.PI) * 0.72})`;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 7);
    ctx.lineTo(cx, cy - 5);
    ctx.lineTo(cx + 12, cy + 7);
    ctx.stroke();

    ctx.restore();
  }

  private drawWoodCrate(ctx: CanvasRenderingContext2D, c: WoodCrate, time: number): void {
    ctx.save();
    // Subtle ground contact shadow beneath base crates
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(c.x + c.w * 0.5, c.y + c.h + 2, c.w * 0.52, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main warm timber panel
    const grad = ctx.createLinearGradient(c.x, c.y, c.x + c.w, c.y + c.h);
    if (c.variant === 0) {
      grad.addColorStop(0, '#E3A96B');
      grad.addColorStop(0.55, '#C48141');
      grad.addColorStop(1, '#9A5D28');
    } else if (c.variant === 1) {
      grad.addColorStop(0, '#D99B58');
      grad.addColorStop(0.55, '#B87438');
      grad.addColorStop(1, '#8C5220');
    } else {
      grad.addColorStop(0, '#E8B67D');
      grad.addColorStop(0.55, '#CA8745');
      grad.addColorStop(1, '#A1602B');
    }
    ctx.fillStyle = grad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(c.x, c.y, c.w, c.h, 6);
    ctx.fill();
    ctx.stroke();

    // Horizontal wood slat lines
    ctx.strokeStyle = 'rgba(82, 46, 16, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.x + 8, c.y + c.h * 0.34);
    ctx.lineTo(c.x + c.w - 8, c.y + c.h * 0.34);
    ctx.moveTo(c.x + 8, c.y + c.h * 0.66);
    ctx.lineTo(c.x + c.w - 8, c.y + c.h * 0.66);
    ctx.stroke();

    // Diagonal cross-brace slat
    ctx.strokeStyle = '#E6B780';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c.x + 12, c.y + c.h - 12);
    ctx.lineTo(c.x + c.w - 12, c.y + 12);
    ctx.stroke();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(c.x + 8, c.y + 8, c.w - 16, c.h - 16);

    // Subtle sunlit cyan/pink rooftop rim highlight on top lip
    const pulse = 0.35 + 0.12 * Math.sin(time * 2.5 + c.x * 0.02);
    ctx.strokeStyle = `rgba(255, 251, 235, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(c.x + 7, c.y + 4);
    ctx.lineTo(c.x + c.w - 7, c.y + 4);
    ctx.stroke();

    // Corner iron rivets
    ctx.fillStyle = '#374151';
    for (const rx of [c.x + 12, c.x + c.w - 12]) {
      for (const ry of [c.y + 12, c.y + c.h - 12]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawCrateDebris(ctx: CanvasRenderingContext2D, pieces: readonly CrateDebris[]): void {
    for (const p of pieces) {
      const alpha = Math.max(0, Math.min(1, p.life / (p.maxLife * 0.45)));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.shade;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h, 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawRooftopGust(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    gust: RooftopGust,
    time: number
  ): void {
    const progress = 1 - Math.max(0, gust.timer / gust.maxTimer);
    const fade = Math.sin(progress * Math.PI);
    if (fade <= 0.02) return;

    ctx.save();
    ctx.lineCap = 'round';
    const count = 9;
    for (let i = 0; i < count; i++) {
      const laneY = viewportH * (0.14 + (i / count) * 0.58);
      const speed = 640 + (i % 3) * 180;
      const offset = ((time * speed + i * 240) % (viewportW + 360)) - 180;
      const startX = gust.dir === 1 ? offset : viewportW - offset;
      const len = (110 + (i % 4) * 42) * (0.65 + gust.strength * 0.45);
      const endX = startX + gust.dir * len;
      const alpha = fade * (0.2 + 0.14 * (i % 2)) * (0.7 + gust.strength * 0.3);

      const grad = ctx.createLinearGradient(startX, laneY, endX, laneY);
      grad.addColorStop(0, 'rgba(103, 232, 249, 0)');
      grad.addColorStop(0.5, `rgba(224, 242, 254, ${alpha})`);
      grad.addColorStop(1, 'rgba(103, 232, 249, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.5 + (i % 2) * 1.5;
      ctx.beginPath();
      ctx.moveTo(startX, laneY);
      ctx.quadraticCurveTo((startX + endX) * 0.5, laneY + Math.sin(time * 5 + i) * 10, endX, laneY);
      ctx.stroke();
    }

    // Crisp central directional gust badge telegraph
    const badgeY = viewportH * 0.22;
    const badgeX = viewportW * 0.5 + gust.dir * (progress - 0.5) * 46;
    ctx.globalAlpha = Math.min(1, fade * 1.35);
    ctx.font = '800 18px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = gust.dir === 1 ? 'WIND GUST  →→' : '←←  WIND GUST';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.lineWidth = 5;
    ctx.strokeText(label, badgeX, badgeY);
    ctx.fillStyle = '#67E8F9';
    ctx.fillText(label, badgeX, badgeY);
    ctx.restore();
  }

  private drawSky(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, arena: ArenaMeta): void {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, arena.skyTop);
    grad.addColorStop(0.45, arena.skyMid);
    grad.addColorStop(0.78, arena.skyLow);
    grad.addColorStop(1, arena.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Twinkling stars & delicate sparkle glints in Twilight Fort sky
    if (arena.id === 'fortress') {
      ctx.save();
      for (let i = 0; i < 48; i++) {
        const sx = ((i * 197.3 + 23) % 100) * 0.01 * w;
        const sy = ((i * 83.7 + 11) % 48) * 0.01 * h;
        const tw = 0.28 + (Math.sin(time * (1.8 + (i % 5) * 0.45) + i * 1.9) * 0.5 + 0.5) * 0.72;
        const r = i % 7 === 0 ? 2.4 : i % 3 === 0 ? 1.7 : 1.1;
        ctx.globalAlpha = tw;
        ctx.fillStyle = i % 5 === 0 ? '#E0F2FE' : '#FFF9DC';
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
        if (i % 9 === 0 && tw > 0.7) {
          ctx.strokeStyle = 'rgba(255, 250, 224, 0.75)';
          ctx.lineWidth = 1.2;
          const glint = 4 + tw * 5;
          ctx.beginPath();
          ctx.moveTo(sx - glint, sy);
          ctx.lineTo(sx + glint, sy);
          ctx.moveTo(sx, sy - glint);
          ctx.lineTo(sx, sy + glint);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Painterly celestial body: golden sun (Valley/Canyon) or luminous harvest moon (Twilight Fort)
    const sunX = w * 0.78;
    const sunY = h * 0.2;
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.rotate(time * (arena.id === 'valley' ? 0.032 : 0.018));
    const rayLen = Math.min(w, h) * (arena.id === 'valley' ? 0.78 : 0.58);
    const rayCount = arena.id === 'valley' ? 12 : 10;
    for (let i = 0; i < rayCount; i++) {
      ctx.rotate((Math.PI * 2) / rayCount);
      const pulse = 0.72 + Math.sin(time * 0.9 + i * 1.3) * 0.28;
      const rayGrad = ctx.createRadialGradient(0, 0, 28, 0, 0, rayLen);
      rayGrad.addColorStop(
        0,
        arena.id === 'fortress'
          ? `rgba(219, 234, 254, ${0.14 * pulse})`
          : arena.id === 'canyon'
          ? `rgba(255, 214, 153, ${0.22 * pulse})`
          : `rgba(255, 244, 184, ${0.30 * pulse})`
      );
      rayGrad.addColorStop(1, 'rgba(255, 246, 200, 0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-28 - (i % 3) * 10, -rayLen);
      ctx.lineTo(28 + (i % 3) * 10, -rayLen);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Soft multi-layer atmospheric halo
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 16, sunX, sunY, arena.id === 'valley' ? 210 : 175);
    if (arena.id === 'fortress') {
      sunGlow.addColorStop(0, 'rgba(241, 245, 249, 0.92)');
      sunGlow.addColorStop(0.28, 'rgba(186, 216, 250, 0.42)');
      sunGlow.addColorStop(0.65, 'rgba(129, 140, 248, 0.14)');
      sunGlow.addColorStop(1, 'rgba(129, 140, 248, 0)');
    } else if (arena.id === 'canyon') {
      sunGlow.addColorStop(0, 'rgba(255, 248, 214, 0.96)');
      sunGlow.addColorStop(0.32, 'rgba(251, 146, 60, 0.46)');
      sunGlow.addColorStop(0.68, 'rgba(234, 88, 12, 0.14)');
      sunGlow.addColorStop(1, 'rgba(234, 88, 12, 0)');
    } else {
      sunGlow.addColorStop(0, 'rgba(255, 253, 232, 0.98)');
      sunGlow.addColorStop(0.3, 'rgba(253, 224, 71, 0.48)');
      sunGlow.addColorStop(0.65, 'rgba(251, 191, 36, 0.16)');
      sunGlow.addColorStop(1, 'rgba(255, 224, 130, 0)');
    }
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, arena.id === 'valley' ? 210 : 175, 0, Math.PI * 2);
    ctx.fill();

    // Crisp sun/moon disc with subtle moon craters in Twilight Fort
    const discR = arena.id === 'fortress' ? 38 : arena.id === 'canyon' ? 44 : 42;
    ctx.fillStyle = arena.id === 'fortress' ? '#F1F5F9' : arena.id === 'canyon' ? '#FFF1C2' : '#FFF9D6';
    ctx.beginPath();
    ctx.arc(sunX, sunY, discR, 0, Math.PI * 2);
    ctx.fill();

    if (arena.id === 'fortress') {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.24)';
      ctx.beginPath();
      ctx.arc(sunX - 11, sunY - 7, 8, 0, Math.PI * 2);
      ctx.arc(sunX + 12, sunY + 8, 6.5, 0, Math.PI * 2);
      ctx.arc(sunX + 4, sunY - 15, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (arena.id === 'neon_volcano') {
      ctx.save();
      const volX = w * 0.28;
      const volY = h * 0.62;
      const volGrad = ctx.createLinearGradient(volX, volY - 220, volX, volY);
      volGrad.addColorStop(0, '#7E1853');
      volGrad.addColorStop(0.5, '#581C87');
      volGrad.addColorStop(1, '#2E1065');
      ctx.fillStyle = volGrad;
      ctx.beginPath();
      ctx.moveTo(volX - 240, volY);
      ctx.lineTo(volX - 70, volY - 200);
      ctx.lineTo(volX + 50, volY - 200);
      ctx.lineTo(volX + 240, volY);
      ctx.closePath();
      ctx.fill();

      const magma = ctx.createRadialGradient(volX - 10, volY - 195, 8, volX - 10, volY - 195, 85);
      magma.addColorStop(0, '#FDE047');
      magma.addColorStop(0.4, '#F97316');
      magma.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = magma;
      ctx.beginPath();
      ctx.arc(volX - 10, volY - 195, 75, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 200, 230, 0.4)';
      for (let i = 0; i < 4; i++) {
        const sx = volX - 15 + Math.sin(time * 0.6 + i * 1.8) * 35 - i * 12;
        const sy = volY - 210 - i * 32 - ((time * 22 + i * 45) % 110);
        ctx.beginPath();
        ctx.arc(sx, sy, 22 + i * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawClouds(ctx: CanvasRenderingContext2D, arena: ArenaMeta, time: number): void {
    const topCol =
      arena.id === 'fortress' ? '#ECEFF8' : arena.id === 'canyon' ? '#FFF6E5' : '#FFFFFF';
    const midCol =
      arena.id === 'fortress' ? '#C7CFE3' : arena.id === 'canyon' ? '#FFE2BE' : '#F3FAFE';
    const botCol =
      arena.id === 'fortress' ? '#8B95BA' : arena.id === 'canyon' ? '#F2B88A' : '#CBE5F4';
    const rimGlow =
      arena.id === 'fortress'
        ? 'rgba(241, 245, 249, 0.82)'
        : arena.id === 'canyon'
        ? 'rgba(255, 247, 214, 0.9)'
        : 'rgba(255, 253, 235, 0.96)';

    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      const shimmer = 0.82 + Math.sin(time * 1.2 + i * 1.7) * 0.18;
      ctx.save();
      ctx.translate(c.x, c.y + Math.sin(time * 0.38 + i) * 3.5);
      ctx.scale(c.scale, c.scale);

      // Soft far-cloud ambient shadow base
      ctx.fillStyle =
        arena.id === 'fortress'
          ? 'rgba(42, 48, 82, 0.32)'
          : arena.id === 'canyon'
          ? 'rgba(180, 92, 48, 0.22)'
          : 'rgba(92, 148, 184, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 22, 74, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Layered fluffy cloud volume gradient (bright sunlit crown -> soft cool shadow belly)
      const grad = ctx.createLinearGradient(0, -44, 0, 26);
      grad.addColorStop(0, topCol);
      grad.addColorStop(0.58, midCol);
      grad.addColorStop(1, botCol);
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(-68, 18);
      ctx.quadraticCurveTo(-78, 2, -56, -6);
      ctx.arc(-36, 0, 25, Math.PI * 0.95, Math.PI * 1.9);
      ctx.arc(-6, -15, 34, Math.PI * 1.05, Math.PI * 1.95);
      ctx.arc(28, -4, 27, Math.PI * 1.12, Math.PI * 2.0);
      ctx.arc(52, 8, 18, Math.PI * 1.2, Math.PI * 0.25);
      ctx.quadraticCurveTo(68, 20, 50, 20);
      ctx.lineTo(-56, 20);
      ctx.quadraticCurveTo(-64, 20, -68, 18);
      ctx.closePath();
      ctx.fill();

      // Delicate inner sculpted cloud-puff highlight lobes
      ctx.fillStyle = topCol;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.arc(-32, -3, 16, 0, Math.PI * 2);
      ctx.arc(-8, -18, 22, 0, Math.PI * 2);
      ctx.arc(26, -7, 17, 0, Math.PI * 2);
      ctx.fill();

      // Subtle warm sunlit / cool moonlit upper rim highlight hugging crowns
      ctx.globalAlpha = shimmer;
      ctx.strokeStyle = rimGlow;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-6, -15, 33, Math.PI * 1.14, Math.PI * 1.88);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(28, -4, 26, Math.PI * 1.22, Math.PI * 1.88);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-36, 0, 24, Math.PI * 1.15, Math.PI * 1.78);
      ctx.stroke();

      ctx.restore();
    }
  }

  private drawDistantHills(ctx: CanvasRenderingContext2D, time: number, _wind: number, arena: ArenaMeta): void {
    // 1. Far monumental mountain / mesa / citadel ridge
    const farGrad = ctx.createLinearGradient(0, 360, 0, 660);
    if (arena.id === 'canyon') {
      farGrad.addColorStop(0, '#D98258');
      farGrad.addColorStop(0.55, '#C05E3E');
      farGrad.addColorStop(1, '#F2B880');
    } else if (arena.id === 'mountain_road') {
      farGrad.addColorStop(0, '#475569');
      farGrad.addColorStop(0.55, '#64748B');
      farGrad.addColorStop(1, '#CBD5E1');
    } else if (arena.id === 'desert_dunes') {
      farGrad.addColorStop(0, '#E9A255');
      farGrad.addColorStop(0.55, '#D9772B');
      farGrad.addColorStop(1, '#FDE68A');
    } else if (arena.id === 'fortress') {
      farGrad.addColorStop(0, '#3C4166');
      farGrad.addColorStop(0.6, '#2E3454');
      farGrad.addColorStop(1, '#4C567A');
    } else {
      farGrad.addColorStop(0, '#7AB3CE');
      farGrad.addColorStop(0.65, '#9EC9D8');
      farGrad.addColorStop(1, '#EAF4F4');
    }
    const hillMin32 = Math.max(-900, Math.floor(this.viewMinX / 32) * 32);
    const hillMax32 = Math.min(WORLD_WIDTH + 900, Math.ceil(this.viewMaxX / 32) * 32);
    ctx.fillStyle = farGrad;
    ctx.beginPath();
    ctx.moveTo(hillMin32, WORLD_HEIGHT + 240);
    for (let x = hillMin32; x <= hillMax32; x += 32) {
      let y: number;
      if (arena.id === 'canyon') {
        // Dramatic flat-topped Alto's Odyssey terracotta mesas
        const wave = Math.sin(x * 0.0036) * 1.15 + Math.cos(x * 0.0072 + 0.5) * 0.45;
        const clamped = Math.max(-0.55, Math.min(0.62, wave));
        y = 438 - clamped * 112;
      } else if (arena.id === 'mountain_road') {
        // Jagged dramatic alpine mountain peaks with snow caps
        const ridge = Math.abs(Math.sin(x * 0.0029 + 0.4));
        const crag = Math.abs(Math.cos(x * 0.0067)) * 0.36;
        y = 472 - (ridge * 155 + crag * 72);
      } else if (arena.id === 'desert_dunes') {
        // Sweeping wide golden Saharan dunes
        y = 456 + Math.sin(x * 0.0026 + 0.3) * 62 + Math.cos(x * 0.0054) * 28;
      } else if (arena.id === 'fortress') {
        y = 456 + Math.sin(x * 0.0028) * 58 + Math.cos(x * 0.0062 + 0.7) * 26;
      } else {
        y = 446 + Math.sin(x * 0.0024) * 66 + Math.cos(x * 0.0052 + 0.8) * 30;
      }
      ctx.lineTo(x, y);
    }
    ctx.lineTo(hillMax32, WORLD_HEIGHT + 240);
    ctx.closePath();
    ctx.fill();

    // Snow-cap gleam fading smoothly down Mountain Road jagged alpine peaks
    if (arena.id === 'mountain_road') {
      ctx.save();
      ctx.clip();
      const snowGrad = ctx.createLinearGradient(0, 290, 0, 415);
      snowGrad.addColorStop(0, 'rgba(248, 250, 252, 0.9)');
      snowGrad.addColorStop(0.55, 'rgba(226, 232, 240, 0.65)');
      snowGrad.addColorStop(1, 'rgba(226, 232, 240, 0)');
      ctx.fillStyle = snowGrad;
      ctx.fillRect(hillMin32, 240, hillMax32 - hillMin32, 185);
      ctx.restore();
    }

    // Painterly strata stripes clipped strictly inside Windy Canyon far terracotta mesas
    if (arena.id === 'canyon') {
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = 0.28;
      for (const [bandY, bandH, col] of [
        [412, 14, '#FDE68A'],
        [446, 18, '#9A3412'],
        [482, 16, '#FDBA74'],
      ] as const) {
        ctx.fillStyle = col;
        ctx.fillRect(hillMin32, bandY, hillMax32 - hillMin32, bandH);
      }
      ctx.restore();

      // Subtle sunlit rim crest along Canyon far mesa tops
      ctx.strokeStyle = 'rgba(254, 240, 199, 0.38)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = hillMin32; x <= hillMax32; x += 32) {
        const wave = Math.sin(x * 0.0036) * 1.15 + Math.cos(x * 0.0072 + 0.5) * 0.45;
        const clamped = Math.max(-0.55, Math.min(0.62, wave));
        const y = 438 - clamped * 112;
        if (x === hillMin32) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Soft moonlit silver rim crest along Twilight Fort distant hills
    if (arena.id === 'fortress') {
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.34)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let x = hillMin32; x <= hillMax32; x += 32) {
        const y = 456 + Math.sin(x * 0.0028) * 58 + Math.cos(x * 0.0062 + 0.7) * 26;
        if (x === hillMin32) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Distant silhouetted fort watchtowers with tiny flickering warm torchlight specks
      for (const [tx, ty, th] of [
        [490, 468, 72],
        [920, 444, 88],
        [1365, 464, 68],
      ]) {
        ctx.fillStyle = '#2A2F4A';
        ctx.fillRect(tx - 18, ty - th, 36, th + 24);
        // Battlement teeth
        for (let b = -18; b <= 10; b += 11) {
          ctx.fillRect(tx + b, ty - th - 10, 7, 11);
        }
        // Soft moonlit edge highlight on right side of distant turret
        ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
        ctx.fillRect(tx + 15, ty - th, 3, th + 12);

        // Flickering torch dot on distant tower wall
        const tp = 0.75 + Math.sin(time * 7.2 + tx) * 0.25;
        const glow = ctx.createRadialGradient(tx, ty - th + 22, 1, tx, ty - th + 22, 18 * tp);
        glow.addColorStop(0, 'rgba(253, 186, 116, 0.9)');
        glow.addColorStop(0.5, 'rgba(249, 115, 22, 0.32)');
        glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(tx, ty - th + 22, 18 * tp, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(tx, ty - th + 22, 2.8 * tp, 0, Math.PI * 2);
        ctx.fill();

        // Tiny glowing arched lancet window on distant turret
        ctx.fillStyle = 'rgba(254, 215, 130, 0.55)';
        ctx.beginPath();
        ctx.roundRect(tx - 3, ty - th + 40, 6, 12, [3, 3, 0, 0]);
        ctx.fill();
      }
    }

    // Atmospheric mist veil separating far & mid hills (Alto's Odyssey signature depth!)
    const mistGrad = ctx.createLinearGradient(0, 420, 0, 590);
    if (arena.id === 'canyon') {
      mistGrad.addColorStop(0, 'rgba(254, 215, 170, 0)');
      mistGrad.addColorStop(0.65, 'rgba(253, 186, 116, 0.36)');
      mistGrad.addColorStop(1, 'rgba(254, 215, 170, 0)');
    } else if (arena.id === 'fortress') {
      mistGrad.addColorStop(0, 'rgba(148, 163, 184, 0)');
      mistGrad.addColorStop(0.65, 'rgba(129, 140, 248, 0.16)');
      mistGrad.addColorStop(1, 'rgba(71, 85, 105, 0)');
    } else {
      mistGrad.addColorStop(0, 'rgba(255, 252, 235, 0)');
      mistGrad.addColorStop(0.65, 'rgba(255, 250, 224, 0.44)');
      mistGrad.addColorStop(1, 'rgba(255, 252, 235, 0)');
    }
    ctx.fillStyle = mistGrad;
    ctx.fillRect(hillMin32, 420, hillMax32 - hillMin32, 170);

    // 2. Mid painterly hill / cliff ridge
    const midGrad = ctx.createLinearGradient(0, 480, 0, 720);
    if (arena.id === 'canyon') {
      midGrad.addColorStop(0, '#C25732');
      midGrad.addColorStop(0.5, '#9F4226');
      midGrad.addColorStop(1, '#78301B');
    } else if (arena.id === 'mountain_road') {
      midGrad.addColorStop(0, '#5B7065');
      midGrad.addColorStop(0.55, '#415149');
      midGrad.addColorStop(1, '#2D3A34');
    } else if (arena.id === 'desert_dunes') {
      midGrad.addColorStop(0, '#F59E0B');
      midGrad.addColorStop(0.5, '#D97706');
      midGrad.addColorStop(1, '#92400E');
    } else if (arena.id === 'fortress') {
      midGrad.addColorStop(0, '#3D4866');
      midGrad.addColorStop(0.6, '#2F3952');
      midGrad.addColorStop(1, '#242B3E');
    } else {
      midGrad.addColorStop(0, '#6AB070');
      midGrad.addColorStop(0.55, '#53965B');
      midGrad.addColorStop(1, '#3D7846');
    }
    const hillMin28 = Math.max(-900, Math.floor(this.viewMinX / 28) * 28);
    const hillMax28 = Math.min(WORLD_WIDTH + 900, Math.ceil(this.viewMaxX / 28) * 28);
    ctx.fillStyle = midGrad;
    ctx.beginPath();
    ctx.moveTo(hillMin28, WORLD_HEIGHT + 240);
    for (let x = hillMin28; x <= hillMax28; x += 28) {
      const y =
        arena.id === 'canyon'
          ? 525 + Math.sin(x * 0.0044 + 1.2) * 48 + Math.sign(Math.cos(x * 0.009)) * 10
          : 534 + Math.sin(x * 0.0038 + 1.4) * 46 + Math.cos(x * 0.0072) * 20;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(hillMax28, WORLD_HEIGHT + 240);
    ctx.closePath();
    ctx.fill();

    // Soft top rim highlight on mid hill (golden sunlight in Valley/Canyon, cool moonlight in Fort)
    ctx.strokeStyle =
      arena.id === 'fortress'
        ? 'rgba(203, 213, 225, 0.3)'
        : arena.id === 'canyon'
        ? 'rgba(253, 224, 155, 0.48)'
        : 'rgba(254, 249, 195, 0.48)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let x = hillMin28; x <= hillMax28; x += 28) {
      const y =
        arena.id === 'canyon'
          ? 525 + Math.sin(x * 0.0044 + 1.2) * 48 + Math.sign(Math.cos(x * 0.009)) * 10
          : 534 + Math.sin(x * 0.0038 + 1.4) * 46 + Math.cos(x * 0.0072) * 20;
      if (x === hillMin28) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Distant silhouetted saguaro cacti along Windy Canyon mid ridge across full 4600px span
    if (arena.id === 'canyon') {
      ctx.fillStyle = '#7A301A';
      for (const [cx, cs] of [
        [430, 0.85],
        [760, 0.72],
        [1240, 0.92],
        [1680, 0.78],
        [2120, 0.88],
        [2580, 0.76],
        [3060, 0.94],
        [3520, 0.8],
        [3980, 0.9],
        [4260, 0.75],
      ]) {
        const cy = 528 + Math.sin(cx * 0.0044 + 1.2) * 48 + Math.sign(Math.cos(cx * 0.009)) * 10;
        ctx.save();
        ctx.translate(cx, cy + 6);
        ctx.scale(cs, cs);
        ctx.beginPath();
        ctx.roundRect(-5, -44, 10, 46, 5);
        ctx.roundRect(-18, -32, 13, 8, 4);
        ctx.roundRect(-18, -42, 8, 16, 4);
        ctx.roundRect(5, -24, 13, 8, 4);
        ctx.roundRect(10, -37, 8, 20, 4);
        ctx.fill();
        // Warm sunlit rim accent on right side facing sun
        ctx.fillStyle = 'rgba(254, 215, 140, 0.32)';
        ctx.fillRect(3, -40, 2, 38);
        ctx.fillStyle = '#7A301A';
        ctx.restore();
      }
    }

    // Distant flat geometric skyscraper silhouettes with glowing neon cyan/magenta windows across full skyline (Bright Rooftop)
    if (arena.id === 'valley') {
      ctx.save();
      const baseCluster = [
        { x: 0, w: 75, h: 140, col: '#31104A' },
        { x: 85, w: 90, h: 190, col: '#1E1B4B' },
        { x: 190, w: 65, h: 110, col: '#4C1D95' },
        { x: 275, w: 105, h: 210, col: '#2E1065' },
        { x: 400, w: 85, h: 160, col: '#3B0764' },
        { x: 505, w: 95, h: 185, col: '#1E1B4B' },
        { x: 620, w: 110, h: 225, col: '#31104A' },
        { x: 750, w: 80, h: 130, col: '#4C1D95' },
      ];
      for (const offset of [160, 1080, 1980, 2880, 3760]) {
        if (offset + 840 < this.viewMinX || offset > this.viewMaxX) continue;
        for (const b of baseCluster) {
          const bx = offset + b.x;
          if (bx + b.w < this.viewMinX || bx > this.viewMaxX) continue;
          const by = 540;
          ctx.fillStyle = b.col;
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(bx, by - b.h, b.w, b.h, [4, 4, 0, 0]);
          ctx.fill();
          ctx.stroke();

          // Neon glowing windows (crisp fill only — avoids thousands of tiny strokeRect calls)
          for (let wy = by - b.h + 14; wy < by - 14; wy += 22) {
            for (let wx = bx + 10; wx < bx + b.w - 12; wx += 18) {
              if ((wx + wy) % 5 === 0) {
                ctx.fillStyle = '#F472B6'; // Neon pink
              } else if ((wx * wy) % 7 === 0) {
                ctx.fillStyle = '#FACC15'; // Neon yellow
              } else {
                ctx.fillStyle = '#22D3EE'; // Neon cyan
              }
              ctx.fillRect(wx, wy, 8, 12);
            }
          }
        }
      }
      ctx.restore();
    }
  }

  private drawWindmill(ctx: CanvasRenderingContext2D, x: number, y: number, _time: number): void {
    ctx.save();
    ctx.translate(x, y);

    // Grounded grassy foundation beneath windmill tower
    ctx.fillStyle = '#4B8E4F';
    ctx.beginPath();
    ctx.ellipse(0, 74, 46, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tower with soft cylindrical sunlit/shaded gradient
    const towerGrad = ctx.createLinearGradient(-24, 0, 24, 0);
    towerGrad.addColorStop(0, '#D4C2A6');
    towerGrad.addColorStop(0.55, '#F5E9D2');
    towerGrad.addColorStop(1, '#FFF8E8');
    ctx.fillStyle = towerGrad;
    ctx.strokeStyle = 'rgba(59,35,22,0.58)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-25, 76);
    ctx.lineTo(-14, -46);
    ctx.lineTo(14, -46);
    ctx.lineTo(25, 76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Stone plinth base band
    ctx.fillStyle = '#9C9488';
    ctx.beginPath();
    ctx.moveTo(-26, 76);
    ctx.lineTo(-23, 58);
    ctx.lineTo(23, 58);
    ctx.lineTo(26, 76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Horizontal subtle wooden plank joints
    ctx.strokeStyle = 'rgba(110, 82, 54, 0.25)';
    ctx.lineWidth = 1.4;
    for (const py of [-18, 8, 34]) {
      const half = 14 + ((py + 46) / 122) * 10;
      ctx.beginPath();
      ctx.moveTo(-half + 2, py);
      ctx.lineTo(half - 2, py);
      ctx.stroke();
    }

    // Cozy arched door + glowing loft window
    ctx.fillStyle = '#7A4F30';
    ctx.strokeStyle = 'rgba(59,35,22,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-7, 46, 14, 24, [7, 7, 0, 0]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(0, -10, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Shaded domed terracotta roof cap
    const capGrad = ctx.createLinearGradient(-18, -70, 18, -44);
    capGrad.addColorStop(0, '#9E3E2D');
    capGrad.addColorStop(0.55, '#C85745');
    capGrad.addColorStop(1, '#E07963');
    ctx.fillStyle = capGrad;
    ctx.strokeStyle = 'rgba(59,35,22,0.6)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-19, -44);
    ctx.quadraticCurveTo(0, -76, 19, -44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Shaded rotating timber-and-canvas lattice sails matching real wind speed & direction
    ctx.save();
    ctx.translate(0, -40);
    ctx.rotate(this.windmillAngle);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI * 0.5);
      // Shaded timber arm
      ctx.fillStyle = '#754B2E';
      ctx.fillRect(-3.2, 0, 6.4, 59);
      // Warm cream sail canvas with subtle shadow edge
      ctx.fillStyle = i % 2 === 0 ? '#FFF9EC' : '#F4E8CE';
      ctx.strokeStyle = 'rgba(59,35,22,0.48)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(3.2, 13, 14.5, 43);
      ctx.strokeRect(3.2, 13, 14.5, 43);
      // Cross lattice ribs
      ctx.strokeStyle = 'rgba(139, 94, 60, 0.52)';
      ctx.lineWidth = 1.1;
      for (let ry = 23; ry <= 47; ry += 11) {
        ctx.beginPath();
        ctx.moveTo(3.2, ry);
        ctx.lineTo(17.7, ry);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(10.5, 13);
      ctx.lineTo(10.5, 56);
      ctx.stroke();
    }
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(1.2, -1.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  private drawTree(ctx: CanvasRenderingContext2D, tree: TreeProp, time: number, wind: number, arena: ArenaId): void {
    const gy = getTerrainHeight(tree.x, arena);
    const sway = Math.sin(time * 1.8 + tree.x * 0.03) * (2 + Math.abs(wind) * 0.25) + wind * 0.65;
    ctx.save();
    ctx.translate(tree.x, gy + 8);
    ctx.scale(tree.scale, tree.scale);

    // Trunk (cooler bark shade under Twilight Fort moonlight)
    ctx.fillStyle = arena === 'fortress' ? '#4B3A35' : '#7A4F30';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.quadraticCurveTo(-6 + sway * 0.15, -36, -5 + sway * 0.3, -64);
    ctx.lineTo(5 + sway * 0.3, -64);
    ctx.quadraticCurveTo(6 + sway * 0.15, -36, 9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Canopy (nocturnal teal-green in Twilight, evergreen pine in Mountain Road)
    const shadeColor =
      arena === 'fortress'
        ? '#2A4E59'
        : arena === 'mountain_road'
        ? '#1E463A'
        : tree.shade;
    const hiColor =
      arena === 'fortress'
        ? '#3B6F7A'
        : arena === 'mountain_road'
        ? '#2E6B58'
        : tree.hi;
    ctx.translate(sway * 0.45, -62);
    if (tree.kind === 'mango') {
      ctx.fillStyle = shadeColor;
      ctx.beginPath();
      ctx.arc(-20, -4, 24, 0, Math.PI * 2);
      ctx.arc(18, -2, 23, 0, Math.PI * 2);
      ctx.arc(0, -24, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = hiColor;
      ctx.beginPath();
      ctx.arc(-10, -28, 17, 0, Math.PI * 2);
      ctx.arc(12, -16, 14, 0, Math.PI * 2);
      ctx.fill();

      // Subtle sunlit crescent highlight on top edge (daytime Valley)
      if (arena === 'valley') {
        ctx.strokeStyle = 'rgba(255, 248, 200, 0.32)';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, -24, 24.5, Math.PI * 1.18, Math.PI * 1.72);
        ctx.stroke();
      }

      // Tiny golden mangoes (separate subpaths so no bowtie fill connects them)
      ctx.fillStyle = arena === 'fortress' ? '#B98732' : '#FFB703';
      ctx.strokeStyle = arena === 'fortress' ? '#3B2814' : '#9C6200';
      ctx.lineWidth = 1.4;
      for (const [mx, my, mr] of [
        [-16, -2, 4.5],
        [10, -22, 4.5],
        [18, 2, 4.2],
      ]) {
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = shadeColor;
      ctx.beginPath();
      ctx.ellipse(0, -28, 20, 42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = hiColor;
      ctx.beginPath();
      ctx.ellipse(-6, -36, 10, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft moonlit rim stroke along upper right canopy in Twilight Fort
    if (arena === 'fortress') {
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.42)';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (tree.kind === 'mango') {
        ctx.arc(0, -24, 27, Math.PI * 1.28, Math.PI * 1.92);
      } else {
        ctx.ellipse(0, -28, 19, 41, 0, Math.PI * 1.32, Math.PI * 1.92);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawTerrain(
    ctx: CanvasRenderingContext2D,
    scorchMarks: ScorchMark[],
    time: number,
    wind: number,
    arenaMeta: ArenaMeta,
    arena: ArenaId
  ): void {
    const bottomY = WORLD_HEIGHT + 2400; // Extends cleanly past bottom of ultra-tall mobile portrait viewports!

    // Deep warm earth strata body
    const earthGrad = ctx.createLinearGradient(0, 600, 0, WORLD_HEIGHT + 340);
    earthGrad.addColorStop(0, arenaMeta.earthTop);
    earthGrad.addColorStop(0.32, arenaMeta.earthMid);
    earthGrad.addColorStop(1, arenaMeta.earthDeep);

    const terMin22 = Math.max(-900, Math.floor(this.viewMinX / 22) * 22);
    const terMax22 = Math.min(WORLD_WIDTH + 900, Math.ceil(this.viewMaxX / 22) * 22);
    const terMin32 = Math.max(-900, Math.floor(this.viewMinX / 32) * 32);
    const terMax32 = Math.min(WORLD_WIDTH + 900, Math.ceil(this.viewMaxX / 32) * 32);
    const terMin20 = Math.max(-900, Math.floor(this.viewMinX / 20) * 20);
    const terMax20 = Math.min(WORLD_WIDTH + 900, Math.ceil(this.viewMaxX / 20) * 20);

    const traceTerrainPoly = () => {
      ctx.beginPath();
      ctx.moveTo(terMin22, bottomY);
      for (let x = terMin22; x <= terMax22; x += 22) {
        ctx.lineTo(x, getTerrainHeight(x, arena));
      }
      ctx.lineTo(terMax22, bottomY);
      ctx.closePath();
    };

    ctx.fillStyle = earthGrad;
    traceTerrainPoly();
    ctx.fill();

    // Clip all geological strata bands, embedded pebbles & soil cracks strictly inside terrain body
    ctx.save();
    traceTerrainPoly();
    ctx.clip();

    const strataPalette =
      arena === 'canyon'
        ? [
            { off: 38, col: 'rgba(240, 178, 122, 0.22)', rim: 'rgba(255, 224, 178, 0.22)', amp: 7 },
            { off: 92, col: 'rgba(110, 42, 24, 0.28)', rim: 'rgba(218, 134, 88, 0.16)', amp: 10 },
            { off: 162, col: 'rgba(66, 24, 14, 0.34)', rim: 'rgba(180, 92, 56, 0.14)', amp: 12 },
          ]
        : arena === 'mountain_road'
        ? [
            { off: 34, col: 'rgba(100, 116, 139, 0.28)', rim: 'rgba(226, 232, 240, 0.22)', amp: 5 },
            { off: 88, col: 'rgba(120, 74, 48, 0.32)', rim: 'rgba(194, 140, 102, 0.16)', amp: 10 },
            { off: 160, col: 'rgba(46, 36, 32, 0.42)', rim: 'rgba(148, 163, 184, 0.14)', amp: 13 },
          ]
        : arena === 'desert_dunes'
        ? [
            { off: 34, col: 'rgba(253, 224, 71, 0.22)', rim: 'rgba(254, 249, 195, 0.32)', amp: 9 },
            { off: 88, col: 'rgba(180, 83, 9, 0.28)', rim: 'rgba(251, 191, 36, 0.18)', amp: 12 },
            { off: 162, col: 'rgba(124, 45, 18, 0.34)', rim: 'rgba(245, 158, 11, 0.14)', amp: 15 },
          ]
        : arena === 'fortress'
        ? [
            { off: 40, col: 'rgba(130, 114, 102, 0.20)', rim: 'rgba(186, 178, 170, 0.18)', amp: 6 },
            { off: 96, col: 'rgba(54, 46, 48, 0.30)', rim: 'rgba(128, 122, 138, 0.14)', amp: 9 },
            { off: 168, col: 'rgba(32, 28, 36, 0.38)', rim: 'rgba(92, 92, 118, 0.14)', amp: 11 },
          ]
        : arena === 'neon_volcano'
        ? [
            { off: 38, col: 'rgba(14, 116, 144, 0.24)', rim: 'rgba(103, 232, 249, 0.22)', amp: 6 },
            { off: 92, col: 'rgba(6, 95, 70, 0.28)', rim: 'rgba(52, 211, 153, 0.16)', amp: 9 },
            { off: 166, col: 'rgba(2, 44, 34, 0.36)', rim: 'rgba(16, 185, 129, 0.14)', amp: 11 },
          ]
        : [
            { off: 38, col: 'rgba(156, 98, 52, 0.24)', rim: 'rgba(222, 168, 112, 0.22)', amp: 6 },
            { off: 92, col: 'rgba(84, 46, 24, 0.26)', rim: 'rgba(176, 118, 72, 0.16)', amp: 9 },
            { off: 166, col: 'rgba(48, 25, 14, 0.34)', rim: 'rgba(128, 78, 44, 0.12)', amp: 11 },
          ];

    for (let si = 0; si < strataPalette.length; si++) {
      const band = strataPalette[si];
      ctx.fillStyle = band.col;
      ctx.beginPath();
      ctx.moveTo(terMin32, bottomY);
      for (let x = terMin32; x <= terMax32; x += 32) {
        ctx.lineTo(
          x,
          getTerrainHeight(x, arena) + band.off + Math.sin(x * 0.011 + si * 2.1) * band.amp
        );
      }
      ctx.lineTo(terMax32, bottomY);
      ctx.closePath();
      ctx.fill();

      // Subtle painterly edge highlight along upper lip of each rock/soil stratum
      ctx.strokeStyle = band.rim;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let x = terMin32; x <= terMax32; x += 32) {
        const sy = getTerrainHeight(x, arena) + band.off + Math.sin(x * 0.011 + si * 2.1) * band.amp;
        if (x === terMin32) ctx.moveTo(x, sy);
        else ctx.lineTo(x, sy);
      }
      ctx.stroke();
    }

    // Subtle organic ground cracks branching beneath topsoil lip
    ctx.strokeStyle = arena === 'fortress' ? 'rgba(26, 22, 24, 0.32)' : 'rgba(48, 24, 12, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (const cr of this.soilCracks) {
      if (cr.x < this.viewMinX || cr.x > this.viewMaxX) continue;
      const cy = getTerrainHeight(cr.x, arena) + cr.depth;
      const ex = cr.x + Math.sin(cr.angle) * cr.len;
      const ey = cy + Math.cos(cr.angle) * cr.len;
      ctx.beginPath();
      ctx.moveTo(cr.x, cy);
      ctx.lineTo(ex, ey);
      const fx = ex + Math.sin(cr.angle - 0.6) * (cr.len * cr.fork);
      const fy = ey + Math.cos(cr.angle - 0.6) * (cr.len * cr.fork);
      ctx.moveTo(ex * 0.55 + cr.x * 0.45, ey * 0.55 + cy * 0.45);
      ctx.lineTo(fx, fy);
      ctx.stroke();
    }

    // Embedded illustrated pebbles & rounded stones with subtle sunlit top highlight
    const pebblePalette =
      arena === 'canyon'
        ? ['#9E4B2E', '#C4714A', '#7A3721']
        : arena === 'mountain_road'
        ? ['#64748B', '#94A3B8', '#475569']
        : arena === 'desert_dunes'
        ? ['#B45309', '#D97706', '#78350F']
        : arena === 'fortress'
        ? ['#564E54', '#706870', '#3D373D']
        : arena === 'neon_volcano'
        ? ['#042F2E', '#065F46', '#022C22']
        : ['#8B6242', '#A87D58', '#6B482E'];
    for (const p of this.pebbles) {
      if (p.x < this.viewMinX || p.x > this.viewMaxX) continue;
      const py = getTerrainHeight(p.x, arena) + p.depth;
      ctx.save();
      ctx.translate(p.x, py);
      ctx.rotate(p.rot);
      ctx.fillStyle = pebblePalette[p.shade];
      ctx.strokeStyle = 'rgba(38, 20, 10, 0.34)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Tiny sunlit top bevel glint
      ctx.fillStyle = 'rgba(255, 244, 224, 0.2)';
      ctx.beginPath();
      ctx.ellipse(-p.rx * 0.18, -p.ry * 0.28, p.rx * 0.5, p.ry * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Lush sunlit grass/sand lip with warm overhang shadow on soil beneath
    ctx.fillStyle = 'rgba(34, 18, 10, 0.26)';
    ctx.beginPath();
    ctx.moveTo(terMin20, getTerrainHeight(terMin20, arena) + 34);
    for (let x = terMin20; x <= terMax20; x += 20) {
      ctx.lineTo(x, getTerrainHeight(x, arena) + 4);
    }
    for (let x = terMax20; x >= terMin20; x -= 20) {
      ctx.lineTo(x, getTerrainHeight(x, arena) + 31 + Math.sin(x * 0.06) * 5);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = arenaMeta.grassMid;
    ctx.beginPath();
    ctx.moveTo(terMin20, getTerrainHeight(terMin20, arena) + 28);
    for (let x = terMin20; x <= terMax20; x += 20) {
      ctx.lineTo(x, getTerrainHeight(x, arena));
    }
    for (let x = terMax20; x >= terMin20; x -= 20) {
      ctx.lineTo(x, getTerrainHeight(x, arena) + 24 + Math.sin(x * 0.06) * 5);
    }
    ctx.closePath();
    ctx.fill();

    // Bright top rim highlight
    ctx.strokeStyle = arenaMeta.grassTop;
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let x = terMin20; x <= terMax20; x += 20) {
      const y = getTerrainHeight(x, arena) + 2.2;
      if (x === terMin20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Crisp espresso storybook outline along horizon edge
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = terMin20; x <= terMax20; x += 20) {
      const y = getTerrainHeight(x, arena);
      if (x === terMin20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Dashed golden highway stripe painted along the undulating Mountain Road crest
    if (arena === 'mountain_road') {
      ctx.save();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([20, 18]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let x = terMin20; x <= terMax20; x += 20) {
        const y = getTerrainHeight(x, arena) + 12.5;
        if (x === terMin20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Scorch marks rendered ON TOP of grass
    for (const s of scorchMarks) {
      ctx.save();
      ctx.fillStyle = `rgba(42, 24, 16, ${s.alpha * 0.6})`;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 3, s.radius, s.radius * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Painterly multi-blade curved grass tufts swaying dynamically with wind speed
    if (arena !== 'mountain_road') {
      ctx.strokeStyle =
        arena === 'canyon'
          ? '#8C5226'
          : arena === 'desert_dunes'
          ? '#B45309'
          : arena === 'fortress'
          ? '#2F5B40'
          : '#326F28';
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.3;
      for (const g of this.grassTufts) {
        if (g.x < this.viewMinX || g.x > this.viewMaxX) continue;
        const gy = getTerrainHeight(g.x, arena);
        const baseBend = wind * 0.52 + Math.sin(time * 2.8 + g.phase) * 2.8;
        for (let b = 0; b < g.blades; b++) {
          const off = (b - (g.blades - 1) * 0.5) * 4.5;
          const bh = g.h * (b === 1 ? 1.15 : 0.82);
          const bb = baseBend * (0.85 + b * 0.16) + off * 0.45;
          ctx.beginPath();
          ctx.moveTo(g.x + off, gy + 2);
          ctx.quadraticCurveTo(g.x + off + bb * 0.45, gy - bh * 0.55, g.x + off + bb, gy - bh);
          ctx.stroke();
        }
      }
    }

    // Illustrated 5-petal wildflowers swaying gently with wind (skip dry desert/mountain road)
    if (arena !== 'canyon' && arena !== 'desert_dunes' && arena !== 'mountain_road') {
      for (const f of this.flowers) {
        if (f.x < this.viewMinX || f.x > this.viewMaxX) continue;
        const fy = getTerrainHeight(f.x, arena);
        const bend = wind * 0.34 + Math.sin(time * 2.4 + f.phase) * 2.2;
        const fx = f.x + bend;
        const topY = fy - 12;
        ctx.strokeStyle = arena === 'fortress' ? '#2A553A' : '#35732B';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(f.x, fy + 2);
        ctx.quadraticCurveTo(f.x + bend * 0.4, fy - 6, fx, topY);
        ctx.stroke();

        // Delicate 5-petal flower head
        ctx.fillStyle = arena === 'fortress' ? (f.phase % 2 > 1 ? '#DDD6FE' : '#FDE68A') : f.color;
        for (let p = 0; p < 5; p++) {
          const ang = (p * Math.PI * 2) / 5 + f.phase * 0.3;
          ctx.beginPath();
          ctx.arc(
            fx + Math.cos(ang) * f.size * 0.58,
            topY + Math.sin(ang) * f.size * 0.58,
            f.size * 0.46,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
        ctx.fillStyle = '#FBBF24';
        ctx.beginPath();
        ctx.arc(fx, topY, f.size * 0.38, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawForegroundGrassEdge(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    wind: number,
    arena: ArenaId
  ): void {
    const col =
      arena === 'canyon'
        ? '#3E1A0E'
        : arena === 'fortress'
        ? '#141724'
        : '#1E2D18';
    ctx.save();
    // Subtle dark grounded vignette along bottom edge anchoring the foreground composition
    const botVig = ctx.createLinearGradient(0, h - 72, 0, h);
    botVig.addColorStop(0, 'rgba(0,0,0,0)');
    botVig.addColorStop(
      1,
      arena === 'canyon'
        ? 'rgba(54, 22, 10, 0.38)'
        : arena === 'fortress'
        ? 'rgba(14, 18, 30, 0.44)'
        : 'rgba(22, 34, 18, 0.30)'
    );
    ctx.fillStyle = botVig;
    ctx.fillRect(0, h - 72, w, 72);

    // Dark silhouetted grass blades framing bottom edge (tucked low across center under dock)
    ctx.fillStyle = col;
    ctx.globalAlpha = arena === 'fortress' ? 0.62 : 0.46;
    for (const b of this.foregroundBlades) {
      const x = b.xNorm * w;
      const sway = Math.sin(time * 2.2 + b.phase) * (2.5 + Math.abs(wind) * 0.14) + wind * 0.45;
      const tipX = x + b.lean + sway;
      ctx.beginPath();
      ctx.moveTo(x - b.w * 0.5, h + 4);
      ctx.quadraticCurveTo(x - b.w * 0.15 + sway * 0.4, h - b.h * 0.58, tipX, h - b.h);
      ctx.quadraticCurveTo(x + b.w * 0.25 + sway * 0.4, h - b.h * 0.52, x + b.w * 0.5, h + 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawObstacle(ctx: CanvasRenderingContext2D, obs: ArenaObstacle, time: number): void {
    ctx.save();
    if (obs.id === 'neon_dome') {
      const domeGrad = ctx.createLinearGradient(obs.x, obs.y, obs.x + obs.w, obs.y + obs.h);
      domeGrad.addColorStop(0, '#67E8F9');
      domeGrad.addColorStop(0.5, '#06B6D4');
      domeGrad.addColorStop(1, '#0E7490');
      ctx.fillStyle = domeGrad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;

      ctx.beginPath();
      ctx.arc(obs.x + obs.w * 0.5, obs.y + obs.h, obs.w * 0.5, Math.PI, 0, false);
      ctx.lineTo(obs.x + obs.w, obs.y + obs.h + 10);
      ctx.lineTo(obs.x, obs.y + obs.h + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FEF08A';
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 10;
      for (let i = 0; i < 3; i++) {
        const px = obs.x + 22 + i * 30;
        const py = obs.y + obs.h * 0.55;
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.restore();
      return;
    }
    if (obs.kind === 'pillar') {
      // Terracotta Sandstone Pillar in Windy Canyon
      const grad = ctx.createLinearGradient(obs.x, obs.y, obs.x + obs.w, obs.y);
      grad.addColorStop(0, '#D48050');
      grad.addColorStop(0.6, '#B85D3B');
      grad.addColorStop(1, '#8C3F25');
      ctx.fillStyle = grad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(obs.x, obs.y, obs.w, obs.h, [14, 14, 4, 4]);
      ctx.fill();
      ctx.stroke();

      // Horizontal sedimentary bands with carved shadow lips
      ctx.fillStyle = 'rgba(249, 206, 143, 0.34)';
      ctx.fillRect(obs.x + 5, obs.y + 42, obs.w - 10, 14);
      ctx.fillRect(obs.x + 5, obs.y + 114, obs.w - 10, 18);
      ctx.fillRect(obs.x + 5, obs.y + 194, obs.w - 10, 13);
      ctx.fillStyle = 'rgba(92, 34, 18, 0.24)';
      ctx.fillRect(obs.x + 5, obs.y + 56, obs.w - 10, 5);
      ctx.fillRect(obs.x + 5, obs.y + 132, obs.w - 10, 6);
      ctx.fillRect(obs.x + 5, obs.y + 207, obs.w - 10, 5);
      ctx.fillRect(obs.x + 5, obs.y + 14, obs.w - 10, 10); // shadow directly beneath plateau cap

      // Weathered vertical sandstone fissures & beveled sunlit right rim
      ctx.strokeStyle = 'rgba(66, 26, 14, 0.42)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(obs.x + obs.w * 0.32, obs.y + 28);
      ctx.lineTo(obs.x + obs.w * 0.28, obs.y + 72);
      ctx.lineTo(obs.x + obs.w * 0.36, obs.y + 102);
      ctx.moveTo(obs.x + obs.w * 0.68, obs.y + 134);
      ctx.lineTo(obs.x + obs.w * 0.62, obs.y + 186);
      ctx.lineTo(obs.x + obs.w * 0.71, obs.y + 224);
      ctx.moveTo(obs.x + obs.w * 0.24, obs.y + 160);
      ctx.lineTo(obs.x + obs.w * 0.29, obs.y + 198);
      ctx.stroke();

      // Soft warm sunlit vertical highlight along left-facing sunlit flank
      ctx.strokeStyle = 'rgba(255, 228, 181, 0.38)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(obs.x + 5, obs.y + 22);
      ctx.lineTo(obs.x + 5, obs.y + obs.h - 8);
      ctx.stroke();

      // Small desert scrub & weathered pebbles grounded at the base of the pillar
      const baseY = obs.y + obs.h;
      ctx.fillStyle = '#6C804A';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(obs.x + 4, baseY - 2, 10, Math.PI, 0);
      ctx.arc(obs.x + 15, baseY - 1, 7, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#C98A5B';
      ctx.beginPath();
      ctx.ellipse(obs.x + obs.w - 6, baseY + 1, 9, 5, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Sunlit flat plateau cap with warm gradient bevel
      const capGrad = ctx.createLinearGradient(obs.x, obs.y - 6, obs.x, obs.y + 16);
      capGrad.addColorStop(0, '#F3D27E');
      capGrad.addColorStop(1, '#CFA052');
      ctx.fillStyle = capGrad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(obs.x - 9, obs.y - 6, obs.w + 18, 22, 8);
      ctx.fill();
      ctx.stroke();
      // Crisp sunlit edge shimmer across plateau top
      ctx.strokeStyle = 'rgba(255, 248, 220, 0.78)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(obs.x - 3, obs.y - 3);
      ctx.lineTo(obs.x + obs.w + 3, obs.y - 3);
      ctx.stroke();
    } else {
      // Twilight Fortress Watch Wall with flickering warm wall torches & moonlit rim!
      const grad = ctx.createLinearGradient(obs.x, obs.y, obs.x + obs.w, obs.y);
      grad.addColorStop(0, '#787F96');
      grad.addColorStop(0.55, '#596178');
      grad.addColorStop(1, '#3B4154');
      ctx.fillStyle = grad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 6);
      ctx.fill();
      ctx.stroke();

      // Brick courses with staggered vertical mortar joints for illustrated stonework
      ctx.strokeStyle = 'rgba(24, 26, 40, 0.42)';
      ctx.lineWidth = 1.8;
      let row = 0;
      for (let by = obs.y + 28; by < obs.y + obs.h - 10; by += 28) {
        ctx.beginPath();
        ctx.moveTo(obs.x + 3, by);
        ctx.lineTo(obs.x + obs.w - 3, by);
        const offset = row % 2 === 0 ? 18 : 34;
        for (let vx = obs.x + offset; vx < obs.x + obs.w - 8; vx += 32) {
          ctx.moveTo(vx, by - 28);
          ctx.lineTo(vx, by);
        }
        ctx.stroke();
        row += 1;
      }

      // Warm torchlight ambient stone glow behind the two wall torches
      const bounce = 0.22 + Math.sin(time * 9.5) * 0.04;
      const wallGlow = ctx.createRadialGradient(
        obs.x + obs.w * 0.5,
        obs.y + 42,
        10,
        obs.x + obs.w * 0.5,
        obs.y + 52,
        obs.w * 0.95
      );
      wallGlow.addColorStop(0, `rgba(251, 146, 60, ${bounce})`);
      wallGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = wallGlow;
      ctx.fillRect(obs.x + 2, obs.y + 2, obs.w - 4, 120);

      // Soft cool moonlit rim on upper-right stone edge
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(obs.x + obs.w - 3, obs.y + 8);
      ctx.lineTo(obs.x + obs.w - 3, obs.y + obs.h - 14);
      ctx.stroke();

      // Battlement merlons with moonlit caps
      ctx.fillStyle = '#6B7288';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      const bw = 28;
      for (const mx of [obs.x - 4, obs.x + obs.w * 0.5 - bw * 0.5, obs.x + obs.w - bw + 4]) {
        ctx.beginPath();
        ctx.roundRect(mx, obs.y - 16, bw, 22, 4);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mx + 4, obs.y - 14);
        ctx.lineTo(mx + bw - 4, obs.y - 14);
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
      }

      // Flanking glowing warm wall torches with flickering fire & soft radial light halos!
      const torches = [
        { x: obs.x + 18, y: obs.y + 42, phase: 0 },
        { x: obs.x + obs.w - 18, y: obs.y + 42, phase: 2.1 },
      ];
      for (const torch of torches) {
        const flicker = 0.86 + Math.sin(time * 9.5 + torch.phase) * 0.1 + Math.sin(time * 17.3 + torch.phase) * 0.04;
        const r = 74 * flicker;
        const halo = ctx.createRadialGradient(torch.x, torch.y - 12, 4, torch.x, torch.y - 12, r);
        halo.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
        halo.addColorStop(0.28, 'rgba(251, 146, 60, 0.42)');
        halo.addColorStop(0.65, 'rgba(234, 88, 12, 0.12)');
        halo.addColorStop(1, 'rgba(234, 88, 12, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(torch.x, torch.y - 12, r, 0, Math.PI * 2);
        ctx.fill();

        // Iron sconce bracket
        ctx.fillStyle = '#27272A';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(torch.x - 4, torch.y - 6, 8, 22, 3);
        ctx.fill();
        ctx.stroke();

        // Layered flickering flame
        const fh = (18 + Math.sin(time * 14 + torch.phase) * 4);
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.moveTo(torch.x - 7, torch.y - 5);
        ctx.quadraticCurveTo(torch.x - 9, torch.y - fh * 0.8, torch.x + Math.sin(time * 11 + torch.phase) * 2.5, torch.y - fh - 6);
        ctx.quadraticCurveTo(torch.x + 9, torch.y - fh * 0.8, torch.x + 7, torch.y - 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.ellipse(torch.x, torch.y - 9, 4.2, 6.8 * flicker, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawAtmosphericDepthBand(
    ctx: CanvasRenderingContext2D,
    arena: ArenaId,
    time: number,
    wind: number
  ): void {
    const baseY = arena === 'canyon' ? 545 : 565;
    const h = 155;
    const grad = ctx.createLinearGradient(0, baseY, 0, baseY + h);
    if (arena === 'canyon') {
      grad.addColorStop(0, 'rgba(253, 186, 116, 0)');
      grad.addColorStop(0.55, 'rgba(234, 138, 76, 0.24)');
      grad.addColorStop(1, 'rgba(217, 119, 68, 0.36)');
    } else if (arena === 'fortress') {
      grad.addColorStop(0, 'rgba(148, 163, 184, 0)');
      grad.addColorStop(0.6, 'rgba(100, 116, 168, 0.16)');
      grad.addColorStop(1, 'rgba(71, 85, 130, 0.26)');
    } else {
      grad.addColorStop(0, 'rgba(255, 252, 232, 0)');
      grad.addColorStop(0.55, 'rgba(254, 249, 195, 0.22)');
      grad.addColorStop(1, 'rgba(255, 253, 240, 0.30)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(-900, baseY, WORLD_WIDTH + 1800, h);

    // Gently drifting feathered horizon haze puffs (radial gradients for zero hard oval edges)
    ctx.save();
    const drift = (time * (wind * 5 + (wind >= 0 ? 18 : -18))) % 680;
    const puffRgb =
      arena === 'canyon'
        ? '253, 224, 155'
        : arena === 'fortress'
        ? '203, 213, 225'
        : '255, 253, 240';
    const puffAlpha = arena === 'fortress' ? 0.14 : arena === 'canyon' ? 0.20 : 0.22;
    for (let i = -1; i < 4; i++) {
      const wx = i * 680 + drift;
      const wy = 584 + Math.sin(time * 0.7 + i) * 14;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.scale(1, 0.18);
      const puffGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 290);
      puffGrad.addColorStop(0, `rgba(${puffRgb}, ${puffAlpha})`);
      puffGrad.addColorStop(0.5, `rgba(${puffRgb}, ${puffAlpha * 0.45})`);
      puffGrad.addColorStop(1, `rgba(${puffRgb}, 0)`);
      ctx.fillStyle = puffGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 290, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawCanyonHeatShimmer(ctx: CanvasRenderingContext2D, time: number, wind: number): void {
    ctx.save();
    ctx.lineCap = 'round';
    const dir = wind === 0 ? 1 : Math.sign(wind);
    for (let i = 0; i < 7; i++) {
      const speed = 28 + Math.abs(wind) * 9 + (i % 3) * 10;
      const baseX = ((i * 310 + time * speed * dir) % (WORLD_WIDTH + 400) + (WORLD_WIDTH + 400)) % (WORLD_WIDTH + 400) - 200;
      const baseY = 555 + (i % 4) * 28 + Math.sin(time * 2.2 + i) * 6;
      ctx.strokeStyle = `rgba(255, 237, 213, ${0.14 + (i % 2) * 0.08})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.bezierCurveTo(baseX + 45, baseY - 6, baseX + 95, baseY + 6, baseX + 145, baseY);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFighterMoonRim(ctx: CanvasRenderingContext2D, f: FighterState, time: number): void {
    const x = f.x + f.knockOffset;
    const footY = f.y - getFighterFootOffsetY(x, f.id);
    const y = footY + (f.ragdollY ?? 0) - FIGHTER_SPRITE_HEIGHT * 0.52;
    const pulse = 0.85 + Math.sin(time * 1.6 + f.breathPhase) * 0.15;
    ctx.save();
    const grad = ctx.createRadialGradient(x + 14, y - 20, 14, x, y, 112);
    grad.addColorStop(0, `rgba(226, 232, 240, ${0.22 * pulse})`);
    grad.addColorStop(0.55, `rgba(147, 197, 253, ${0.10 * pulse})`);
    grad.addColorStop(1, 'rgba(147, 197, 253, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, 112, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawVolumetricScreenGlow(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    arena: ArenaId,
    time: number,
    wind: number
  ): void {
    if (arena === 'valley') {
      // Diagonal Alto's Odyssey golden volumetric sun shafts softly fading above horizon/soil
      ctx.save();
      const sunX = w * 0.78;
      const sunY = h * 0.18;
      const endY = h * 0.68;
      for (let i = 0; i < 4; i++) {
        const sway = Math.sin(time * 0.42 + i * 1.9) * 18;
        const spread = 85 + i * 62;
        const alpha = 0.055 + Math.sin(time * 0.7 + i * 2.1) * 0.02;
        const grad = ctx.createLinearGradient(sunX, sunY, sunX - 380 - spread, endY);
        grad.addColorStop(0, `rgba(255, 248, 200, ${alpha * 1.8})`);
        grad.addColorStop(0.5, `rgba(254, 240, 138, ${alpha * 0.85})`);
        grad.addColorStop(0.85, `rgba(254, 240, 138, ${alpha * 0.2})`);
        grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(sunX - 18 + i * 14, sunY);
        ctx.lineTo(sunX + 26 + i * 14, sunY);
        ctx.lineTo(sunX - 190 - spread + sway, endY);
        ctx.lineTo(sunX - 340 - spread + sway, endY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (arena === 'canyon') {
      // Warm diagonal desert dust haze hugging horizon band without muddying dark soil strata
      const gust = Math.min(1, Math.abs(wind) / 14);
      ctx.save();
      const haze = ctx.createLinearGradient(0, h * 0.40, 0, h * 0.78);
      haze.addColorStop(0, 'rgba(253, 186, 116, 0)');
      haze.addColorStop(0.55, `rgba(234, 88, 12, ${0.06 + gust * 0.05})`);
      haze.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, h * 0.40, w, h * 0.38);
      ctx.restore();
    }
  }

  private drawAmbientWindParticles(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    arena: ArenaId,
    wind: number,
    time: number
  ): void {
    const profile = getAmbientWindProfile(arena);
    const windMag = Math.abs(wind);
    const count = Math.min(profile.count, this.ambientMotes.length);
    const dir = wind < -0.05 ? -1 : 1;
    const speedFactor = Math.min(1, windMag / 16);

    ctx.save();
    for (let i = 0; i < count; i++) {
      const m = this.ambientMotes[i];
      const baseX = m.x * w;
      // Add smooth arena-specific vertical scroll (leaves fall gently, embers float up)
      const vFrac =
        ((m.y + (time * profile.verticalDrift * m.depth) / Math.max(360, h)) % 0.78 + 0.78) % 0.78;
      const py = (0.04 + vFrac) * h + Math.sin(time * (1.2 + m.depth * 0.8) + m.phase) * profile.swayAmp * 0.35;
      const px = baseX;
      const edgeFadeX = Math.min(1, Math.min(px + 20, w - px + 20) / 80);
      const edgeFadeY = Math.min(1, Math.min(vFrac, 0.78 - vFrac) / 0.1);
      const alpha =
        profile.baseAlpha *
        (0.55 + m.depth * 0.38) *
        (0.75 + speedFactor * 0.35) *
        Math.max(0, edgeFadeX) *
        Math.max(0, edgeFadeY);
      if (alpha <= 0.03) continue;

      const color = profile.colors[m.colorIdx % profile.colors.length];
      ctx.globalAlpha = alpha;

      if (profile.kind === 'leaf') {
        const len = (5.8 + m.size * 3.8) * (0.72 + m.depth * 0.35);
        const wid = len * 0.44;
        const angle =
          dir * (0.25 + speedFactor * 0.55) +
          Math.sin(time * 2.4 + m.phase) * (0.65 - speedFactor * 0.25);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, len * 0.55, wid * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(22, 60, 28, 0.35)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(-len * 0.46, 0);
        ctx.lineTo(len * 0.46, 0);
        ctx.stroke();
        ctx.restore();
      } else if (profile.kind === 'sand') {
        const r = 1.2 + m.size * 1.15 * m.depth;
        const streakLen = windMag < 1.5 ? 0 : (2 + windMag * 1.25) * m.depth;
        if (streakLen > 3) {
          ctx.strokeStyle = color;
          ctx.lineWidth = r * 0.92;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px - dir * streakLen * 0.5, py);
          ctx.lineTo(px + dir * streakLen * 0.5, py + Math.sin(m.phase) * 1.2);
          ctx.stroke();
        } else {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Glowing ember/spark drifting with the wind
        const r = 1.4 + m.size * 1.45 * m.depth;
        const twinkle = 0.72 + Math.sin(time * 7.5 + m.phase) * 0.28;
        ctx.globalAlpha = alpha * twinkle;
        ctx.fillStyle = `${color}55`;
        ctx.beginPath();
        ctx.arc(px, py, r * 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        if (windMag > 6) {
          ctx.strokeStyle = `${color}AA`;
          ctx.lineWidth = Math.max(0.8, r * 0.7);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - dir * (4 + windMag * 0.65) * m.depth, py + 2.5);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  private drawPlatform(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    accent: string,
    time: number,
    wind: number,
    facing: 1 | -1
  ): void {
    // Sturdy wooden archery deck
    ctx.save();
    ctx.translate(x, y);

    // Shadow on grass
    ctx.fillStyle = 'rgba(59,35,22,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 62, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Support stilts extending deep enough to stay anchored even on steep hilly slopes
    ctx.fillStyle = '#5D361E';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.fillRect(-44, 0, 12, 34);
    ctx.strokeRect(-44, 0, 12, 34);
    ctx.fillRect(32, 0, 12, 34);
    ctx.strokeRect(32, 0, 12, 34);
    ctx.strokeStyle = '#6D4226';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-34, 4);
    ctx.lineTo(34, 24);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;

    // Wooden plank top with sunlit bevel & iron rivets
    const deckGrad = ctx.createLinearGradient(0, -8, 0, 6);
    deckGrad.addColorStop(0, '#C2824F');
    deckGrad.addColorStop(0.55, '#A86D41');
    deckGrad.addColorStop(1, '#7D4B28');
    ctx.fillStyle = deckGrad;
    ctx.beginPath();
    ctx.roundRect(-56, -8, 112, 14, 5);
    ctx.fill();
    ctx.stroke();

    // Subtle deck rivets
    ctx.fillStyle = '#3B2316';
    for (const rx of [-49, 49]) {
      ctx.beginPath();
      ctx.arc(rx, -1, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Team accent stripe on front edge
    ctx.fillStyle = accent;
    ctx.fillRect(-44, -4, 88, 4);

    // Tall wind pennant flag pole behind archer
    const poleX = -facing * 64;
    ctx.fillStyle = '#7A4C2E';
    ctx.fillRect(poleX - 3, -98, 6, 108);
    ctx.strokeRect(poleX - 3, -98, 6, 108);

    // Fluttering flag responding dynamically to wind!
    const dir = wind === 0 ? facing : Math.sign(wind);
    const strength = Math.min(1, Math.abs(wind) / 14);
    const flagLen = 22 + strength * 26;
    const wave = Math.sin(time * (4 + Math.abs(wind) * 0.45)) * (4 + strength * 5);
    const droop = (1 - strength) * 14;

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(poleX, -95);
    ctx.quadraticCurveTo(
      poleX + dir * flagLen * 0.55,
      -96 + wave * 0.6 + droop * 0.3,
      poleX + dir * flagLen,
      -85 + wave + droop
    );
    ctx.quadraticCurveTo(
      poleX + dir * flagLen * 0.5,
      -76 + wave * 0.5 + droop * 0.4,
      poleX,
      -72
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pole finial knob
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(poleX, -100, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawBalloon(ctx: CanvasRenderingContext2D, b: BalloonEntity, time: number, wind: number): void {
    const meta = POWERUP_META[b.reward];
    ctx.save();
    ctx.translate(b.x, b.y);

    if (!b.alive) {
      const s = 1 + (0.28 - b.popTimer) * 3.5;
      ctx.globalAlpha = Math.max(0, b.popTimer / 0.28);
      ctx.scale(s, s);
      ctx.strokeStyle = meta.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const tilt = wind * 0.015 + Math.sin(time * 2.2 + b.phase) * 0.06;
    ctx.rotate(tilt);

    // String down to gift crate
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, b.radius - 2);
    ctx.quadraticCurveTo(wind * 0.35, b.radius + 14, 0, b.radius + 26);
    ctx.stroke();

    // Tiny golden gift box
    ctx.fillStyle = '#FFF3CF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-12, b.radius + 24, 24, 19, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = meta.accent;
    ctx.fillRect(-3, b.radius + 24, 6, 19);
    ctx.fillRect(-12, b.radius + 31, 24, 5);

    // Softly volume-shaded balloon body with crisp dark outline for instant readability over clouds
    const balGrad = ctx.createRadialGradient(
      -b.radius * 0.3,
      -b.radius * 0.32,
      b.radius * 0.12,
      0,
      0,
      b.radius * 1.1
    );
    balGrad.addColorStop(0, '#FFFFFF');
    balGrad.addColorStop(0.28, meta.accent);
    balGrad.addColorStop(1, meta.accent);
    ctx.fillStyle = balGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, b.radius * 0.92, b.radius, 0, 0, Math.PI * 2);
    ctx.fill();
    // Subtle dark underside crescent for crisp 3D volume
    ctx.fillStyle = 'rgba(30, 16, 10, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 2, b.radius * 0.88, b.radius * 0.92, 0, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.fill();
    ctx.stroke();

    // Crisp glossy highlight lobe
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    ctx.beginPath();
    ctx.ellipse(-b.radius * 0.34, -b.radius * 0.32, 6.2, 11.5, -0.45, 0, Math.PI * 2);
    ctx.fill();

    // Knot
    ctx.fillStyle = meta.accent;
    ctx.beginPath();
    ctx.moveTo(-5, b.radius - 1);
    ctx.lineTo(5, b.radius - 1);
    ctx.lineTo(0, b.radius + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cute power-up glyph centered on balloon
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.font = '800 18px "Baloo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const glyph =
      b.reward === 'triple'
        ? '×3'
        : b.reward === 'heavy'
        ? '◆'
        : b.reward === 'fire'
        ? '▲'
        : b.reward === 'eagle'
        ? '◎'
        : '♥';
    ctx.strokeText(glyph, 0, 1);
    ctx.fillText(glyph, 0, 1);

    ctx.restore();
  }

  private drawParachuteCrate(
    ctx: CanvasRenderingContext2D,
    c: ParachuteCrateEntity,
    time: number,
    wind: number
  ): void {
    const meta = PARACHUTE_REWARD_META[c.reward];
    ctx.save();
    ctx.translate(c.x, c.y);

    if (!c.alive) {
      const life = Math.max(0, c.shatterTimer / PARACHUTE_SHATTER_SEC);
      const expand = 1 + (1 - life) * 2.1;
      ctx.globalAlpha = life;
      ctx.scale(expand, expand);
      ctx.strokeStyle = meta.glow;
      ctx.lineWidth = 5 * life;
      ctx.beginPath();
      ctx.arc(0, 0, c.w * 0.56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const fadeNearEnd = c.landed && c.groundLife < 2.2 ? Math.max(0.2, c.groundLife / 2.2) : 1;
    ctx.globalAlpha = fadeNearEnd;

    const tilt = c.landed
      ? 0
      : Math.max(-0.22, Math.min(0.22, wind * 0.01 + Math.sin(c.swayPhase) * 0.14));
    ctx.rotate(tilt);

    const pulse = 0.72 + Math.sin(time * 5.2 + c.id) * 0.28;
    const hw = c.w * 0.5;
    const hh = c.h * 0.5;

    // Warm radiant glow halo around the crate
    const glowR = c.w * (0.98 + pulse * 0.18);
    const halo = ctx.createRadialGradient(0, 0, 6, 0, 0, glowR);
    halo.addColorStop(0, `${meta.glow}AA`);
    halo.addColorStop(0.55, `${meta.color}44`);
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Small striped parachute canopy & rigging strings while airborne
    if (!c.landed) {
      const canopyY = -hh - 54;
      const canopyW = 46;
      const canopyH = 30;

      // Rigging cords connecting canopy rim to crate corners
      ctx.strokeStyle = '#5C3A21';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-canopyW + 6, canopyY + 3);
      ctx.lineTo(-hw + 4, -hh + 2);
      ctx.moveTo(-canopyW * 0.38, canopyY + 5);
      ctx.lineTo(-hw * 0.35, -hh + 2);
      ctx.moveTo(canopyW * 0.38, canopyY + 5);
      ctx.lineTo(hw * 0.35, -hh + 2);
      ctx.moveTo(canopyW - 6, canopyY + 3);
      ctx.lineTo(hw - 4, -hh + 2);
      ctx.stroke();

      // Canopy base white dome
      ctx.fillStyle = '#FFF9EE';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-canopyW, canopyY + 4);
      ctx.quadraticCurveTo(0, canopyY - canopyH * 1.65, canopyW, canopyY + 4);
      ctx.quadraticCurveTo(canopyW * 0.5, canopyY - 4, canopyW * 0.25, canopyY + 4);
      ctx.quadraticCurveTo(0, canopyY - 4, -canopyW * 0.25, canopyY + 4);
      ctx.quadraticCurveTo(-canopyW * 0.5, canopyY - 4, -canopyW, canopyY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Colored center panel matching crate reward accent
      ctx.fillStyle = meta.color;
      ctx.beginPath();
      ctx.moveTo(-canopyW * 0.42, canopyY + 3);
      ctx.quadraticCurveTo(0, canopyY - canopyH * 1.6, canopyW * 0.42, canopyY + 3);
      ctx.quadraticCurveTo(0, canopyY - 4, -canopyW * 0.42, canopyY + 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crisp specular highlight arc on parachute top
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-canopyW * 0.58, canopyY - 11);
      ctx.quadraticCurveTo(-canopyW * 0.15, canopyY - canopyH * 1.15, canopyW * 0.2, canopyY - canopyH * 0.92);
      ctx.stroke();
    }

    // Wooden gift crate body with bevel shading
    const woodGrad = ctx.createLinearGradient(-hw, -hh, hw, hh);
    woodGrad.addColorStop(0, '#F6C987');
    woodGrad.addColorStop(0.5, '#D99A54');
    woodGrad.addColorStop(1, '#AE6A30');
    ctx.fillStyle = woodGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, c.w, c.h, 6);
    ctx.fill();
    ctx.stroke();

    // Inner recessed wooden slat lines
    ctx.strokeStyle = 'rgba(92, 50, 20, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hw + 5, -hh + 13);
    ctx.lineTo(hw - 5, -hh + 13);
    ctx.moveTo(-hw + 5, hh - 13);
    ctx.lineTo(hw - 5, hh - 13);
    ctx.stroke();

    // Bright reward gift ribbon cross straps
    ctx.fillStyle = meta.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(-5.5, -hh, 11, c.h);
    ctx.strokeRect(-5.5, -hh, 11, c.h);
    ctx.fillRect(-hw, -5.5, c.w, 11);
    ctx.strokeRect(-hw, -5.5, c.w, 11);

    // Top gift bow loops
    ctx.fillStyle = meta.glow;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-7, -hh - 3, 7, 4.5, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(7, -hh - 3, 7, 4.5, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Center badge medallion with crisp reward symbol
    ctx.fillStyle = '#FFFDF5';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (c.reward === 'shield') {
      ctx.fillStyle = meta.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(6.5, -4.5);
      ctx.lineTo(5.8, 2);
      ctx.quadraticCurveTo(0, 7.2, 0, 7.2);
      ctx.quadraticCurveTo(0, 7.2, -5.8, 2);
      ctx.lineTo(-6.5, -4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = meta.ribbon;
      ctx.font = c.reward === 'double_dmg' ? '900 11px "Baloo 2", sans-serif' : '900 16px "Baloo 2", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.reward === 'heal' ? '+' : '2X', 0, 1);
    }

    // Twinkling corner sparkles orbiting the glowing crate
    const spAngle = time * 2.8 + c.id;
    for (let i = 0; i < 2; i++) {
      const a = spAngle + i * Math.PI;
      const sx = Math.cos(a) * (hw + 12);
      const sy = Math.sin(a * 0.8) * (hh + 8);
      const sr = 3.2 + Math.sin(time * 9 + i * 2) * 1.3;
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr * 1.5);
      ctx.lineTo(sx + sr * 0.45, sy - sr * 0.45);
      ctx.lineTo(sx + sr * 1.5, sy);
      ctx.lineTo(sx + sr * 0.45, sy + sr * 0.45);
      ctx.lineTo(sx, sy + sr * 1.5);
      ctx.lineTo(sx - sr * 0.45, sy + sr * 0.45);
      ctx.lineTo(sx - sr * 1.5, sy);
      ctx.lineTo(sx - sr * 0.45, sy - sr * 0.45);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawTrajectory(
    ctx: CanvasRenderingContext2D,
    shooter: FighterState,
    wind: number,
    kind: ArrowKind,
    time: number,
    isActivelyAiming: boolean,
    arena: ArenaId,
    difficulty: Difficulty = 'easy'
  ): void {
    const origin = getFighterBowOrigin(shooter);
    const isEagle = kind === 'eagle';
    const previewCfg = getTrajectoryPreviewConfig(difficulty, isActivelyAiming);
    const fullPts = predictTrajectory(
      origin,
      shooter.facing,
      shooter.aimAngle,
      shooter.aimPower,
      wind,
      kind,
      isEagle ? 110 : 130,
      arena
    );
    const pts = isEagle ? fullPts : slicePreviewTrajectory(fullPts, previewCfg.ratio, 4);
    if (pts.length < 3) return;

    const powerColors = getPowerArcColors(shooter.aimPower);
    const trailPal = getArrowTrailPalette(kind);
    // Smooth continuous marching offset along the exact predicted arc
    const flowPhase = (time * (2.6 + shooter.aimPower * 2.2)) % 1;
    const alphaBoost = isEagle ? (isActivelyAiming ? 1.0 : 0.85) : previewCfg.alphaScale;
    const dotScale = isEagle ? 1.0 : previewCfg.dotScale;

    ctx.save();
    // Translucent ribbon spline under the animated dots dissolving cleanly to 0 at tip
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    const splineGrad = ctx.createLinearGradient(
      pts[0].x,
      pts[0].y,
      pts[pts.length - 1].x,
      pts[pts.length - 1].y
    );
    const splineStartAlpha = isEagle ? (isActivelyAiming ? 0.44 : 0.28) : previewCfg.splineAlpha;
    splineGrad.addColorStop(0, `rgba(${powerColors.rgb.join(',')}, ${splineStartAlpha})`);
    splineGrad.addColorStop(0.58, `rgba(${powerColors.rgb.join(',')}, ${splineStartAlpha * 0.52})`);
    splineGrad.addColorStop(isEagle ? 1 : 0.94, `rgba(${powerColors.rgb.join(',')}, 0)`);
    if (!isEagle) {
      splineGrad.addColorStop(1, `rgba(${powerColors.rgb.join(',')}, 0)`);
    }
    ctx.strokeStyle = splineGrad;
    ctx.lineWidth = (isActivelyAiming ? 4.0 : 3.0) * dotScale;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Crisp animated marching dots interpolating smoothly between physics sample points
    for (let i = 1; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const px = p0.x + (p1.x - p0.x) * flowPhase;
      const py = p0.y + (p1.y - p0.y) * flowPhase;
      const frac = (i + flowPhase) / pts.length;
      const fade = computeAimArcDotFade(frac, isEagle) * alphaBoost;
      if (fade <= 0.02) continue;

      const baseR = (isEagle
        ? Math.max(3.6, 6.8 - frac * 2.2)
        : Math.max(2.6, 6.6 - frac * 3.8)) * dotScale;
      const pulse = 1 + Math.sin(time * 9 - i * 0.55) * 0.08;
      const r = baseR * pulse;

      // Soft outer power-colored halo
      ctx.globalAlpha = fade * (isActivelyAiming ? 0.52 : 0.34);
      ctx.fillStyle = powerColors.fill;
      ctx.beginPath();
      ctx.arc(px, py, r * 2.0, 0, Math.PI * 2);
      ctx.fill();

      // Crisp outlined dot shifting smoothly green -> amber -> red with power
      ctx.globalAlpha = fade;
      ctx.fillStyle = powerColors.fill;
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.0, (2.2 - frac * 0.9) * dotScale);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny inner specular/power-up aura core dot
      ctx.fillStyle = kind === 'normal' ? '#FFFDF5' : trailPal.sparkColor;
      ctx.globalAlpha = fade * 0.92;
      ctx.beginPath();
      ctx.arc(px - r * 0.18, py - r * 0.18, Math.max(0.9, r * 0.38), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFighter(
    ctx: CanvasRenderingContext2D,
    f: FighterState,
    time: number,
    dt: number,
    wind: number,
    arrowKind: ArrowKind,
    isDrawing: boolean,
    arena: ArenaId,
    customPhoto?: CharacterImageEntry,
    forcePlatformOffset?: boolean,
    customLoadoutSprite?: { image: HTMLImageElement; id: string; isCustom: boolean },
    bloodSystem?: BloodSystem,
    woundRenderer?: WoundRenderer,
    expressionSystem?: ExpressionSystem
  ): void {
    const isJagu = f.id === 'jagu';
    const baseX = f.x + f.knockOffset;
    const baseY = f.y;
    const ragdollY = f.ragdollY ?? 0;
    const ragdollAngle = f.ragdollAngle ?? 0;
    const ragdollVy = f.ragdollVy ?? 0;
    const hasRagdoll = Math.abs(ragdollY) > 0.5 || Math.abs(ragdollAngle) > 0.01;
    const breath = Math.sin(time * 2.55 + f.breathPhase);
    const blink = Math.sin(time * 1.15 + (isJagu ? 0 : 2.3)) > 0.965;
    const hitTint = f.hitFlash > 0;

    const airStretch = computeAirborneStretch(ragdollVy, Boolean(f.ragdollActive));
    const renderSquashX = f.squashX * airStretch.stretchX;
    const renderSquashY = f.squashY * airStretch.stretchY;
    const pose = computeFighterPose({
      expression: f.expression,
      expressionTimer: f.expressionTimer,
      hitFlash: f.hitFlash,
      recoil: f.recoil,
      isDrawing,
      aimPower: f.aimPower,
      time,
      breathPhase: f.breathPhase,
    });
    const bowTension = computeBowTensionVibration(f.aimPower, isDrawing, time);

    const rimColor =
      arena === 'fortress'
        ? '#CBD5E1'
        : arena === 'canyon'
        ? '#FDE68A'
        : '#FFF7C2';
    const rimAlpha = arena === 'fortress' ? 0.85 : arena === 'canyon' ? 0.78 : 0.76;

    const footLift = forcePlatformOffset
      ? FIGHTER_PLATFORM_OFFSET_Y
      : getFighterFootOffsetY(baseX, f.id);
    const footY = baseY - footLift;

    const onPlatform = forcePlatformOffset || footLift >= FIGHTER_PLATFORM_OFFSET_Y - 1;
    const slopeAngle = onPlatform ? 0 : getTerrainSlopeAngle(baseX, arena);

    // Layered soft elliptical contact shadow hugging the terrain slope / platform deck
    const heightRatio = Math.max(0.32, 1 - Math.abs(ragdollY) / 260);
    ctx.save();
    ctx.translate(baseX, footY + 1);
    if (Math.abs(slopeAngle) > 0.005) {
      ctx.rotate(slopeAngle);
    }
    ctx.fillStyle = `rgba(38, 20, 10, ${0.18 * heightRatio})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 52 * renderSquashX * heightRatio, 10 * heightRatio, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(28, 14, 8, ${0.32 * heightRatio})`;
    ctx.beginPath();
    ctx.ellipse(0, -0.5, 34 * renderSquashX * heightRatio, 6 * heightRatio, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Anchor pivot cleanly at the feet on top of platform/ground surface (NEVER mirror sprites in code!)
    ctx.save();
    ctx.translate(baseX, footY + ragdollY);
    if (hasRagdoll) {
      ctx.rotate(ragdollAngle + slopeAngle * 0.45);
    } else if (f.koAngle !== 0) {
      ctx.rotate(f.koAngle * f.facing * -1 + slopeAngle * 0.5);
    } else {
      // Subtle lean/pullback while aiming, recoil snap on shoot, and gentle slope stance off-platform
      const aimLean = isDrawing ? (f.aimPower - 0.5) * -0.055 * f.facing : 0;
      const recoilLean = f.recoil * -0.08 * f.facing;
      const breatheTilt = Math.sin(time * 2.1 + f.breathPhase) * 0.012;
      const stanceSlopeTilt = Math.max(-0.14, Math.min(0.14, slopeAngle * 0.28));
      ctx.rotate(aimLean + recoilLean + breatheTilt + stanceSlopeTilt);
    }

    // Subtle hunched wobbling stance on LOW_HP and cheerful sway on VICTORY
    const exprStance =
      expressionSystem && !forcePlatformOffset
        ? expressionSystem.getStanceOffset(f.id, f.facing, time)
        : { leanRad: 0, hunchY: 0, scaleX: 1, scaleY: 1 };
    if (exprStance.leanRad !== 0) {
      ctx.rotate(exprStance.leanRad);
    }

    // Subtle breathing pulse on top of squash/stretch (never changes facing or mirrors text)
    const exp = f.expression;
    const bounceOffsetY =
      exp === 'laugh'
        ? Math.abs(Math.sin(time * 16)) * -5
        : exp === 'victory'
        ? Math.abs(Math.sin(time * 7.2)) * -8
        : 0;
    const breatheScaleY = 1 + breath * 0.012;
    const breatheScaleX = 1 - breath * 0.008;
    ctx.translate(0, bounceOffsetY + exprStance.hunchY);
    ctx.scale(
      renderSquashX * breatheScaleX * exprStance.scaleX,
      renderSquashY * breatheScaleY * exprStance.scaleY
    );

    // Choose loaded sprite image: Customize modal selection first, then Photos upload, then default sprite
    const hasLoadedLoadout =
      Boolean(customLoadoutSprite) &&
      customLoadoutSprite!.image.complete &&
      customLoadoutSprite!.image.naturalWidth > 0;
    const activeSpriteImg = hasLoadedLoadout
      ? customLoadoutSprite!.image
      : customPhoto && customPhoto.image.complete && customPhoto.image.naturalWidth > 0
      ? customPhoto.image
      : this.defaultSprites[f.id];
    const spriteReady =
      Boolean(activeSpriteImg) &&
      activeSpriteImg!.complete &&
      activeSpriteImg!.naturalWidth > 0 &&
      activeSpriteImg!.naturalHeight > 0;

    if (spriteReady && activeSpriteImg) {
      const natW = activeSpriteImg.naturalWidth;
      const natH = activeSpriteImg.naturalHeight;
      const isLoadoutCustom = Boolean(hasLoadedLoadout && customLoadoutSprite?.isCustom);
      const isCustomDataUrl =
        isLoadoutCustom ||
        Boolean(
          customPhoto?.config.dataUrl.startsWith('data:image/') ||
            customPhoto?.config.dataUrl.startsWith('blob:')
        );
      const boundsCacheKey = hasLoadedLoadout
        ? `loadout_${customLoadoutSprite!.id}`
        : f.id;
      const effectiveDefaultId = hasLoadedLoadout
        ? customLoadoutSprite!.id === 'poonam'
          ? 'poonam'
          : 'jagu'
        : f.id;

      const activeSpriteId = hasLoadedLoadout ? customLoadoutSprite!.id : f.id;
      const nativeFacing = getSpriteNativeFacing(activeSpriteId, isLoadoutCustom);
      const shouldFlip = nativeFacing !== f.facing;
      const localFacing: 1 | -1 = shouldFlip ? nativeFacing : f.facing;

      // Exact same rendered height (~22% of game area height), native aspect ratio preserved, soles flush at y = 0!
      const drawH = FIGHTER_SPRITE_HEIGHT;
      const drawW = drawH * (natW / natH);
      // Center body & sandals horizontally over the wooden archery platform (x = 0)
      const defaultAnchorX = effectiveDefaultId === 'jagu' ? 0.384 : 0.625;
      const bounds = isCustomDataUrl ? this.getSpriteContentBounds(activeSpriteImg, boundsCacheKey) : null;
      const anchorX = bounds ? bounds.feetCenterXNorm : defaultAnchorX;
      const drawX = -drawW * anchorX;
      const drawY = -drawH;

      const renderSpriteLayer = (targetCtx: CanvasRenderingContext2D): void => {
        // Flip horizontally around x = 0 so P1 always faces RIGHT and P2 always faces LEFT
        targetCtx.save();
        if (shouldFlip) {
          targetCtx.scale(-1, 1);
        }

        // Subtle rim glow behind silhouette in twilight fortress arena
        if (arena === 'fortress' && !hitTint) {
          const rimSilhouette = this.getCutoutSilhouette(activeSpriteImg, `${boundsCacheKey}_rim`, rimColor);
          if (rimSilhouette) {
            targetCtx.save();
            targetCtx.globalAlpha = 0.22 * rimAlpha;
            targetCtx.drawImage(
              rimSilhouette,
              drawX + (effectiveDefaultId === 'jagu' ? -2 : 2),
              drawY - 2,
              drawW,
              drawH
            );
            targetCtx.restore();
          }
        }

        if (splitArm && (Math.abs(activeArmAngle) >= 0.004 || isDrawing || f.recoil > 0.02)) {
          // Stationary head, torso, pink dupatta / "CANADA" cap, and sandals
          targetCtx.drawImage(splitArm.body, drawX, drawY, drawW, drawH);

          // Rotate and subtly shift the real PNG bow+arm layer around the shoulder/sleeve pivot
          const pivotX = drawX + drawW * splitArm.pivotNormX;
          const pivotY = drawY + drawH * splitArm.pivotNormY;
          const liftSin = Math.max(0, Math.sin(activeArmAngle));
          const bowClearanceX = liftSin * 11 * localFacing;
          const bowClearanceY = -liftSin * 4;
          const pullShiftX = isDrawing ? -(f.aimPower - 0.3) * 4.5 * localFacing : 0;
          const recoilShiftX = f.recoil * 9 * localFacing;
          targetCtx.save();
          targetCtx.translate(pivotX + bowClearanceX + pullShiftX + recoilShiftX, pivotY + bowClearanceY);
          targetCtx.rotate(-activeArmAngle * localFacing);
          targetCtx.translate(-pivotX, -pivotY);
          targetCtx.drawImage(splitArm.arm, drawX, drawY, drawW, drawH);
          targetCtx.restore();
        } else {
          // Draw transparent PNG sprite DIRECTLY — no procedural/vector body, bow, or arms!
          targetCtx.drawImage(activeSpriteImg, drawX, drawY, drawW, drawH);
        }

        // Clean white hit-flash silhouette overlay strictly masked to sprite alpha
        if (hitTint) {
          const whiteMask = this.getCutoutSilhouette(
            activeSpriteImg,
            hasLoadedLoadout ? boundsCacheKey : customPhoto?.config.dataUrl || boundsCacheKey,
            '#FFFFFF'
          );
          if (whiteMask) {
            targetCtx.save();
            targetCtx.globalAlpha = Math.min(0.82, f.hitFlash * 6.5);
            targetCtx.drawImage(whiteMask, drawX, drawY, drawW, drawH);
            targetCtx.restore();
          }
        }

        // Subtle fire-arrow burn glow strictly masked to sprite alpha
        if (f.burnFlash > 0) {
          const burnMask = this.getCutoutSilhouette(
            activeSpriteImg,
            hasLoadedLoadout ? boundsCacheKey : customPhoto?.config.dataUrl || boundsCacheKey,
            '#F97316'
          );
          if (burnMask) {
            targetCtx.save();
            targetCtx.globalAlpha = Math.min(0.45, f.burnFlash * 0.45);
            targetCtx.drawImage(burnMask, drawX, drawY, drawW, drawH);
            targetCtx.restore();
          }
        }

        targetCtx.restore();

        // Outer skin-layer facial expression drawn inside renderSpriteLayer (Layer C)
        // so WoundRenderer destination-out headshot tears cleanly cut away only the wound
        // area while the remaining intact side of the face keeps animating!
        if (expressionSystem && !forcePlatformOffset) {
          const customWorldBounds = isCustomDataUrl
            ? bounds
              ? {
                  x: (shouldFlip ? -(drawX + drawW * bounds.maxX) : drawX + drawW * bounds.minX) * f.facing,
                  y: drawY + drawH * bounds.minY,
                  w: drawW * (bounds.maxX - bounds.minX),
                  h: drawH * (bounds.maxY - bounds.minY),
                }
              : { x: -drawW * 0.45, y: drawY, w: drawW * 0.9, h: drawH }
            : null;
          const faceLayout = getFaceAnchorLayout(
            effectiveDefaultId,
            isCustomDataUrl,
            customWorldBounds
          );
          targetCtx.save();
          targetCtx.scale(f.facing, 1);
          expressionSystem.drawFaceLayer(targetCtx, f.id, faceLayout, time);
          targetCtx.restore();
        }
      };

      // Smooth live PNG arm/bow aiming rotation during gameplay (title screen & custom uploads stay intact)
      const isVictoryExpr =
        expressionSystem?.getState(f.id) === 'VICTORY' || exp === 'victory';
      const targetArmAngle =
        isVictoryExpr && !forcePlatformOffset
          ? 0.72 + Math.sin(time * 8.5) * 0.14
          : isDrawing && !forcePlatformOffset
          ? Math.max(-0.2, Math.min(1.08, f.aimAngle))
          : 0;
      const lerpRate = isDrawing ? 18 : 11;
      const prevAngle = this.visualArmAngles[f.id] ?? 0;
      const nextAngle = forcePlatformOffset
        ? 0
        : prevAngle + (targetArmAngle - prevAngle) * (1 - Math.exp(-lerpRate * dt));
      this.visualArmAngles[f.id] = Math.abs(nextAngle) < 0.002 && targetArmAngle === 0 ? 0 : nextAngle;
      const activeArmAngle = this.visualArmAngles[f.id];

      const splitArm =
        !isCustomDataUrl && !forcePlatformOffset
          ? this.getSplitArmSprite(activeSpriteImg, effectiveDefaultId)
          : null;

      // 3-layer Exposed Bone/Skull & Torn Flesh cutout when fighter has wounds; fast direct draw otherwise
      const worldSpriteBounds = shouldFlip
        ? { x: -(drawX + drawW), y: drawY, w: drawW, h: drawH }
        : { x: drawX, y: drawY, w: drawW, h: drawH };
      const drewWithWounds =
        woundRenderer && !forcePlatformOffset && woundRenderer.hasWounds(f.id)
          ? woundRenderer.drawFighterWithWounds(
              ctx,
              f.id,
              f.facing,
              worldSpriteBounds,
              time,
              renderSpriteLayer
            )
          : false;
      if (!drewWithWounds) {
        renderSpriteLayer(ctx);
      }
    }

    // Body wound rendering is handled exclusively by WoundRenderer's localized tear cutouts
    // (no duplicate opaque blood stain circle covering the exposed white cartoon bone/skull).

    // Unclipped ExpressionSystem above-head FX: flying sweat drop, LOW_HP dizzy swirls, VICTORY cheer sparkles
    if (expressionSystem && !forcePlatformOffset) {
      ctx.save();
      ctx.scale(f.facing, 1);
      expressionSystem.drawAboveHeadFX(ctx, f.id, -FIGHTER_SPRITE_HEIGHT, time);
      ctx.restore();
    }

    // Subtle dizzy stars orbiting above head on KO
    if (exp === 'ko') {
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const a = time * 4.2 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 34, -FIGHTER_SPRITE_HEIGHT - 6 + Math.sin(a) * 8, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();

    // --- 7. Quick emote pop cleanly above chibi head ---
    if (f.emote && f.emoteTimer > 0) {
      ctx.save();
      ctx.translate(baseX, footY - 252 - Math.sin((1 - Math.min(1, f.emoteTimer)) * Math.PI) * 10);
      ctx.globalAlpha = Math.min(1, f.emoteTimer * 2.5);
      ctx.fillStyle = f.emote === '♥' ? '#EC4899' : f.emote === '★' ? '#FACC15' : '#FFF8EB';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.font = '800 28px "Baloo 2", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText(f.emote, 0, 0);
      ctx.fillText(f.emote, 0, 0);
      ctx.restore();
    }
  }

  private drawArrowTrail(ctx: CanvasRenderingContext2D, arrow: ArrowEntity): void {
    const len = arrow.trail.length;
    if (len < 2) return;
    const pal = getArrowTrailPalette(arrow.ignitedByGeyser ? 'fire' : arrow.kind);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Wide feathered outer glow aura tapering smoothly from tail to fletching
    for (let i = 1; i < len; i++) {
      const p0 = arrow.trail[i - 1];
      const p1 = arrow.trail[i];
      const t = i / len;
      const fade = t * t;
      ctx.strokeStyle = `rgba(${pal.outerRgba}, ${fade * 0.36})`;
      ctx.lineWidth = pal.outerWidth * (0.28 + t * 0.82);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    // 2. Feathered twin side wisps flaring subtly off the mid-trail
    for (const side of [-1, 1]) {
      ctx.strokeStyle = `rgba(${pal.midRgba}, 0.28)`;
      ctx.beginPath();
      let started = false;
      for (let i = 1; i < len; i++) {
        const p0 = arrow.trail[i - 1];
        const p1 = arrow.trail[i];
        const t = i / len;
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const d = Math.hypot(dx, dy) || 1;
        const nx = (-dy / d) * side;
        const ny = (dx / d) * side;
        const spread = Math.sin(t * Math.PI) * pal.featherSpread;
        const wx = p1.x + nx * spread;
        const wy = p1.y + ny * spread;
        if (!started) {
          ctx.moveTo(wx, wy);
          started = true;
        } else {
          ctx.lineTo(wx, wy);
        }
      }
      ctx.lineWidth = pal.midWidth * 0.42;
      ctx.stroke();
    }

    // 3. Vivid mid-streak ribbon
    for (let i = 1; i < len; i++) {
      const p0 = arrow.trail[i - 1];
      const p1 = arrow.trail[i];
      const t = i / len;
      ctx.strokeStyle = `rgba(${pal.midRgba}, ${t * 0.78})`;
      ctx.lineWidth = pal.midWidth * (0.2 + t * 0.85);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    // 4. Razor-crisp bright incandescent centerline core
    for (let i = Math.max(1, Math.floor(len * 0.22)); i < len; i++) {
      const p0 = arrow.trail[i - 1];
      const p1 = arrow.trail[i];
      const t = i / len;
      ctx.strokeStyle = `rgba(${pal.coreRgba}, ${t * 0.92})`;
      ctx.lineWidth = pal.coreWidth * (0.35 + t * 0.65);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    // Soft power-up aura halo trailing right behind live arrow body
    if (arrow.kind !== 'normal') {
      const head = arrow.trail[len - 1];
      const halo = ctx.createRadialGradient(head.x, head.y, 2, head.x, head.y, pal.outerWidth * 1.15);
      halo.addColorStop(0, `rgba(${pal.coreRgba}, 0.55)`);
      halo.addColorStop(0.5, `rgba(${pal.midRgba}, 0.24)`);
      halo.addColorStop(1, `rgba(${pal.outerRgba}, 0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(head.x, head.y, pal.outerWidth * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawArrow(
    ctx: CanvasRenderingContext2D,
    arrow: ArrowEntity,
    time: number,
    customWeaponImage?: HTMLImageElement | null
  ): void {
    ctx.save();
    ctx.translate(arrow.x, arrow.y);
    ctx.rotate(arrow.angle);

    const len = arrow.kind === 'heavy' ? 48 : 42;
    const thick = arrow.kind === 'heavy' ? 6 : 3.8;

    // Fade stuck ground arrows near end of life
    if (arrow.stuck && arrow.stuckTimer < 1.2) {
      ctx.globalAlpha = Math.max(0, arrow.stuckTimer / 1.2);
    }

    // Custom uploaded transparent PNG projectile image rotated cleanly along flight arc
    if (
      customWeaponImage &&
      customWeaponImage.complete &&
      customWeaponImage.naturalWidth > 0 &&
      customWeaponImage.naturalHeight > 0
    ) {
      const targetSpan = arrow.kind === 'heavy' ? 66 : 56;
      const aspect = customWeaponImage.naturalWidth / customWeaponImage.naturalHeight;
      let drawW = targetSpan;
      let drawH = targetSpan / Math.max(0.25, aspect);
      const maxH = arrow.kind === 'heavy' ? 40 : 34;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * aspect;
      }
      if ((arrow.kind === 'fire' || arrow.ignitedByGeyser) && arrow.active) {
        const flicker = 0.8 + 0.2 * Math.sin(time * 36);
        ctx.save();
        ctx.globalAlpha = 0.45 * flicker;
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.ellipse(-drawW * 0.1, 0, drawW * 0.55, drawH * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.drawImage(customWeaponImage, -drawW * 0.56, -drawH * 0.5, drawW, drawH);
      ctx.restore();
      return;
    }

    // Shaft
    ctx.strokeStyle = INK;
    ctx.lineWidth = thick + 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-len * 0.62, 0);
    ctx.lineTo(len * 0.32, 0);
    ctx.stroke();

    ctx.strokeStyle = arrow.kind === 'fire' ? '#7C2D12' : '#A16236';
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(-len * 0.62, 0);
    ctx.lineTo(len * 0.32, 0);
    ctx.stroke();

    // Fletching feathers
    const fColor = arrow.owner === 'jagu' ? '#E8436A' : '#1D8FA6';
    ctx.fillStyle = fColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-len * 0.62, 0);
    ctx.lineTo(-len * 0.62 - 9, -6.5);
    ctx.lineTo(-len * 0.38, -1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-len * 0.62, 0);
    ctx.lineTo(-len * 0.62 - 9, 6.5);
    ctx.lineTo(-len * 0.38, 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const isFlaming = arrow.kind === 'fire' || Boolean(arrow.ignitedByGeyser);
    const tipColor =
      isFlaming
        ? '#F97316'
        : arrow.kind === 'heavy'
        ? '#A855F7'
        : arrow.kind === 'triple'
        ? '#0EA5E9'
        : arrow.kind === 'eagle'
        ? '#EAB308'
        : '#E5E7EB';

    ctx.fillStyle = tipColor;
    ctx.beginPath();
    ctx.moveTo(len * 0.32 + (arrow.kind === 'heavy' ? 14 : 9), 0);
    ctx.lineTo(len * 0.24, arrow.kind === 'heavy' ? -8 : -5.5);
    ctx.lineTo(len * 0.24, arrow.kind === 'heavy' ? 8 : 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (isFlaming && arrow.active) {
      ctx.fillStyle = 'rgba(255, 224, 102, 0.9)';
      ctx.beginPath();
      ctx.arc(len * 0.32, 0, 8 + Math.sin(time * 32) * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle dark-red stain near shaft/tip when visibly lodged inside a character
    if (arrow.stuck && (arrow.stuckTarget === 'jagu' || arrow.stuckTarget === 'poonam')) {
      ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
      ctx.beginPath();
      ctx.ellipse(len * 0.14, 0, 8.5, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(185, 28, 28, 0.72)';
      ctx.beginPath();
      ctx.arc(len * 0.06, 3.5, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, pool: PooledParticle[]): void {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.kind === 'confetti') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
      } else if (p.kind === 'heart') {
        ctx.fillStyle = p.color;
        const s = p.size;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.65);
        ctx.bezierCurveTo(-s * 1.2, -s * 0.2, -s * 0.7, -s * 1.1, 0, -s * 0.35);
        ctx.bezierCurveTo(s * 0.7, -s * 1.1, s * 1.2, -s * 0.2, 0, s * 0.65);
        ctx.fill();
      } else if (p.kind === 'feather') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.5, p.size * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'dandelion') {
        // Golden sunlit pollen / dandelion fluff with soft warm halo
        ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 253, 232, 0.92)';
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'dust') {
        // Wind-aligned terracotta sand/dust streaks matching wind direction
        const len = Math.max(12, p.size * 7 + Math.min(34, Math.abs(p.vx) * 0.14));
        const ang = Math.atan2(p.vy, p.vx);
        ctx.rotate(ang - p.rotation);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.72;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.lineTo(len * 0.5, 0);
        ctx.stroke();
      } else if (p.kind === 'ember') {
        // Rising warm orange-gold torch ember with soft glow halo
        ctx.fillStyle = 'rgba(249, 115, 22, 0.34)';
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'spark') {
        // Glowing elongated impact spark streak aligned to velocity with bright core
        const speed = Math.hypot(p.vx, p.vy);
        const len = Math.max(p.size * 2.2, Math.min(26, speed * 0.085 + p.size * 1.4));
        const ang = speed > 8 ? Math.atan2(p.vy, p.vx) : p.rotation;
        ctx.rotate(ang - p.rotation);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 1.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len * 0.55, 0);
        ctx.lineTo(len * 0.45, 0);
        ctx.stroke();
        ctx.fillStyle = '#FFFDF5';
        ctx.beginPath();
        ctx.arc(len * 0.32, 0, Math.max(1.2, p.size * 0.52), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'shockwave') {
        // Expanding shockwave dust ring (flattened ground ellipse if rotation === 0, radial ring otherwise)
        const progress = 1 - Math.max(0, p.life / Math.max(0.01, p.maxLife));
        const eased = 1 - Math.pow(1 - progress, 3);
        const radius = Math.max(6, p.size * eased);
        const isRadial = p.rotation > 0.5;
        ctx.globalAlpha = Math.max(0, (1 - progress) * p.alpha);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, (isRadial ? 7.5 : 8.5) * (1 - progress * 0.72));
        ctx.beginPath();
        if (isRadial) {
          ctx.arc(0, 0, radius * 0.55, 0, Math.PI * 2);
        } else {
          ctx.ellipse(0, 0, radius * 0.65, radius * 0.22, 0, 0, Math.PI * 2);
        }
        ctx.stroke();
        // Delicate crisp bright inner leading edge
        ctx.strokeStyle = '#FFFDF7';
        ctx.globalAlpha = Math.max(0, (1 - progress) * 0.55);
        ctx.lineWidth = Math.max(1, 2.4 * (1 - progress));
        ctx.beginPath();
        if (isRadial) {
          ctx.arc(0, 0, radius * 0.48, 0, Math.PI * 2);
        } else {
          ctx.ellipse(0, 0, radius * 0.55, radius * 0.18, 0, 0, Math.PI * 2);
        }
        ctx.stroke();
      } else if (p.kind === 'firefly') {
        // Softly pulsing twilight firefly orb
        const pulse = 0.55 + Math.sin(p.life * 7.5 + p.x * 0.05) * 0.45;
        ctx.globalAlpha = Math.max(0, p.alpha * pulse);
        ctx.fillStyle = 'rgba(253, 224, 71, 0.32)';
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF9C3';
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.95, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingText[]): void {
    for (const ft of texts) {
      const frac = 1 - ft.life / ft.maxLife;
      const curve = computeDamagePop(frac);
      if (curve.alpha <= 0.01) continue;

      ctx.save();
      ctx.globalAlpha = curve.alpha;
      ctx.translate(ft.x, ft.y + curve.liftY);
      ctx.scale(ft.scale * curve.scale, ft.scale * curve.scale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;

      // Crisp pill badge behind subtext (e.g. HEADSHOT!, HEAVY!, SWEET LADOO)
      if (ft.subtext) {
        ctx.font = '800 15px "Baloo 2", sans-serif';
        const subW = Math.max(66, ctx.measureText(ft.subtext).width + 20);
        const subH = 22;
        const subY = -30;
        const subX = -subW * 0.5;
        // Grounded micro drop shadow
        ctx.fillStyle = 'rgba(59, 35, 22, 0.42)';
        ctx.beginPath();
        ctx.roundRect(subX, subY - subH * 0.5 + 2.5, subW, subH, 11);
        ctx.fill();
        // Pill fill
        ctx.fillStyle = 'rgba(59, 35, 22, 0.9)';
        ctx.beginPath();
        ctx.roundRect(subX, subY - subH * 0.5, subW, subH, 11);
        ctx.fill();
        ctx.strokeStyle = ft.color;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#FFF8EB';
        ctx.fillText(ft.subtext, 0, subY + 0.5);
      }

      // Main floating damage number: crisp grounded drop shadow (no blur overhead)
      ctx.font = '800 35px "Baloo 2", sans-serif';
      ctx.fillStyle = 'rgba(59, 35, 22, 0.5)';
      ctx.strokeStyle = 'rgba(59, 35, 22, 0.5)';
      ctx.lineWidth = 8.5;
      ctx.strokeText(ft.text, 0, 3.5);
      ctx.fillText(ft.text, 0, 3.5);

      // Thick rounded espresso ink outline + vibrant top-to-bottom fill
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.strokeText(ft.text, 0, 0);

      const textGrad = ctx.createLinearGradient(0, -16, 0, 14);
      textGrad.addColorStop(0, '#FFFFFF');
      textGrad.addColorStop(0.28, ft.color);
      textGrad.addColorStop(1, ft.color);
      ctx.fillStyle = textGrad;
      ctx.fillText(ft.text, 0, 0);

      ctx.restore();
    }
  }

  private drawSpeechBubbles(
    ctx: CanvasRenderingContext2D,
    bubbles: SpeechBubble[],
    jagu: FighterState,
    poonam: FighterState
  ): void {
    for (const b of bubbles) {
      const f = b.fighter === 'jagu' ? jagu : poonam;
      const frac = 1 - b.life / b.maxLife;
      const isDramatic = b.style === 'dramatic' || b.style === 'ko';
      const isKo = b.style === 'ko';
      const alpha = frac > 0.8 ? (1 - frac) / 0.2 : 1;
      const pop =
        frac < 0.1
          ? (isDramatic ? 0.45 : 0.7) + (frac / 0.1) * (isDramatic ? 0.76 : 0.35)
          : frac < 0.18 && isDramatic
          ? 1.21 - ((frac - 0.1) / 0.08) * 0.21
          : 1;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      const cx = f.x + f.knockOffset + (b.fighter === 'jagu' ? (isDramatic ? 38 : 28) : (isDramatic ? -38 : -28));
      const cy = f.y - getFighterFootOffsetY(f.x + f.knockOffset, f.id) - (isDramatic ? 298 : 274);

      ctx.translate(cx, cy);
      if (isDramatic) {
        const tilt = (b.fighter === 'jagu' ? -0.075 : 0.075) + Math.sin(frac * 28) * 0.015 * Math.max(0, 1 - frac * 2.2);
        ctx.rotate(tilt);
      }
      ctx.scale(pop, pop);

      if (isDramatic) {
        // Bold spiky comic starburst halo behind dramatic headshot / KO bubble
        const spikeCount = 14;
        const outerRx = isKo ? 132 : 120;
        const outerRy = isKo ? 64 : 58;
        const innerRx = outerRx * 0.74;
        const innerRy = outerRy * 0.7;

        // Heavy offset ink drop shadow for punchy YouTube Shorts readability
        ctx.save();
        ctx.translate(5, 6);
        ctx.fillStyle = 'rgba(59, 35, 22, 0.48)';
        ctx.beginPath();
        for (let i = 0; i < spikeCount * 2; i++) {
          const ang = (i * Math.PI) / spikeCount;
          const rx = i % 2 === 0 ? outerRx : innerRx;
          const ry = i % 2 === 0 ? outerRy : innerRy;
          const px = Math.cos(ang) * rx;
          const py = Math.sin(ang) * ry;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Main starburst balloon
        ctx.fillStyle = isKo ? '#FF4D6D' : '#FACC15';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        for (let i = 0; i < spikeCount * 2; i++) {
          const ang = (i * Math.PI) / spikeCount;
          const rx = i % 2 === 0 ? outerRx : innerRx;
          const ry = i % 2 === 0 ? outerRy : innerRy;
          const px = Math.cos(ang) * rx;
          const py = Math.sin(ang) * ry;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Bright inner highlight core
        ctx.fillStyle = isKo ? '#FF758F' : '#FEF08A';
        ctx.beginPath();
        ctx.ellipse(0, -3, innerRx * 0.88, innerRy * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();

        // Bold headline shout
        ctx.font = `900 ${isKo ? 30 : 28}px "Baloo 2", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const hasSub = Boolean(b.subtext);
        const titleY = hasSub ? -10 : 0;

        ctx.lineJoin = 'round';
        ctx.lineWidth = 6.5;
        ctx.strokeStyle = INK;
        ctx.strokeText(b.text, 0, titleY, outerRx * 1.4);
        ctx.fillStyle = isKo ? '#FFF8EB' : '#B91C1C';
        ctx.fillText(b.text, 0, titleY, outerRx * 1.4);

        // Compact pill-free sub-caption showing the character's spoken hit line underneath
        if (b.subtext) {
          ctx.font = '800 15px "Baloo 2", sans-serif';
          ctx.lineWidth = 4.5;
          ctx.strokeStyle = INK;
          ctx.strokeText(b.subtext, 0, 17, outerRx * 1.32);
          ctx.fillStyle = '#FFFDF7';
          ctx.fillText(b.subtext, 0, 17, outerRx * 1.32);
        }

        ctx.restore();
        continue;
      }

      ctx.font = '800 20px "Baloo 2", sans-serif';
      const maxWidth = 230;
      const measured = Math.min(maxWidth, Math.max(96, ctx.measureText(b.text).width + 32));
      const bh = 44;

      // Rounded comic speech bubble
      ctx.fillStyle = '#FFF8EB';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(-measured * 0.5, -bh * 0.5, measured, bh, 16);
      ctx.fill();
      ctx.stroke();

      // Tail pointing down to speaker head
      const tailX = b.fighter === 'jagu' ? -22 : 22;
      ctx.fillStyle = '#FFF8EB';
      ctx.beginPath();
      ctx.moveTo(tailX - 8, bh * 0.5 - 2);
      ctx.lineTo(tailX, bh * 0.5 + 12);
      ctx.lineTo(tailX + 8, bh * 0.5 - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Clean seam line inside bubble base
      ctx.fillStyle = '#FFF8EB';
      ctx.fillRect(tailX - 7, bh * 0.5 - 5, 14, 5);

      ctx.fillStyle = b.fighter === 'jagu' ? '#E8436A' : '#1D8FA6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.text, 0, 1, measured - 20);
      ctx.restore();
    }
  }

  private drawDramaticOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    intensity: number,
    flashAlpha: number,
    finisherIntensity = 0,
    goldenFlash = 0
  ): void {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy);

    // Subtle atmospheric darkening tint & radial vignette during lethal finisher slow-mo
    if (finisherIntensity > 0.01) {
      const f = Math.min(1, finisherIntensity);
      ctx.save();
      ctx.fillStyle = `rgba(12, 6, 14, ${0.22 * f})`;
      ctx.fillRect(0, 0, w, h);

      const fVig = ctx.createRadialGradient(cx, cy, maxR * 0.3, cx, cy, maxR * 1.02);
      fVig.addColorStop(0, 'rgba(12, 6, 14, 0)');
      fVig.addColorStop(0.65, `rgba(18, 6, 16, ${0.18 * f})`);
      fVig.addColorStop(1, `rgba(10, 3, 12, ${0.56 * f})`);
      ctx.fillStyle = fVig;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Subtle warm dramatic edge vignette during slow-mo zoom
    if (intensity > 0.01) {
      ctx.save();
      const vig = ctx.createRadialGradient(cx, cy, maxR * 0.42, cx, cy, maxR * 1.05);
      vig.addColorStop(0, 'rgba(20, 10, 8, 0)');
      vig.addColorStop(1, `rgba(28, 12, 8, ${0.42 * intensity})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // Crisp manga / Shorts radial speed lines framing the edges (center stays crystal clear)
      const lineCount = 28;
      ctx.strokeStyle = `rgba(255, 248, 220, ${0.58 * intensity})`;
      ctx.lineCap = 'round';
      for (let i = 0; i < lineCount; i++) {
        const angle = (i / lineCount) * Math.PI * 2 + Math.sin(time * 24 + i * 3.1) * 0.02;
        const innerR = maxR * (0.64 + ((i * 37) % 10) * 0.015);
        const outerR = maxR * 1.08;
        ctx.lineWidth = (i % 3 === 0 ? 4.5 : 2.2) * (0.6 + intensity * 0.6);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
        ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Brief warm white-gold comic impact flash frame
    if (flashAlpha > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 250, 224, ${Math.min(0.85, flashAlpha)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Crisp radiant golden flash on headshots
    if (goldenFlash > 0.01) {
      ctx.save();
      const g = Math.min(0.72, goldenFlash);
      const grad = ctx.createRadialGradient(cx, cy, maxR * 0.1, cx, cy, maxR * 1.15);
      grad.addColorStop(0, `rgba(254, 240, 138, ${g * 0.85})`);
      grad.addColorStop(0.55, `rgba(250, 204, 21, ${g * 0.55})`);
      grad.addColorStop(1, `rgba(245, 158, 11, ${g * 0.42})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  private drawSlingshotGuide(
    ctx: CanvasRenderingContext2D,
    start: Vec2,
    curr: Vec2,
    power: number,
    aimAngleRad: number
  ): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 248, 235, 0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(start.x, start.y, 18, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = 'rgba(59, 35, 22, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(curr.x, curr.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const knobColor = power > 0.82 ? '#EF4444' : power > 0.52 ? '#F59E0B' : '#22C55E';
    ctx.fillStyle = knobColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(curr.x, curr.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const angleDeg = Math.round((aimAngleRad * 180) / Math.PI);
    const powerPct = Math.round(power * 100);
    const label = `${angleDeg}° · ${powerPct}%`;
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#3B2316';
    ctx.strokeText(label, curr.x + 16, curr.y - 12);
    ctx.fillStyle = '#FFF8EB';
    ctx.fillText(label, curr.x + 16, curr.y - 12);
    ctx.restore();
  }

  private drawArcherAimBadge(
    ctx: CanvasRenderingContext2D,
    shooter: FighterState,
    cameraZoom = 1
  ): void {
    const origin = getFighterBowOrigin(shooter);
    const invScale = Math.max(1, Math.min(2.75, 1 / Math.max(0.32, cameraZoom)));
    const bx = origin.x - shooter.facing * 42;
    const by = origin.y - (112 + (invScale - 1) * 34);
    const angleDeg = Math.round((shooter.aimAngle * 180) / Math.PI);
    const powerPct = Math.round(shooter.aimPower * 100);
    const powerColors = getPowerArcColors(shooter.aimPower);
    const w = 114;
    const h = 46;

    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(invScale, invScale);
    // Warm parchment badge with dark arcade outline
    ctx.fillStyle = 'rgba(255, 248, 235, 0.96)';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 11);
    ctx.fill();
    ctx.stroke();

    // Angle & Power readout
    ctx.font = '800 16px "Baloo 2", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    ctx.fillText(`${angleDeg}°  ·  ${powerPct}%`, 0, -6);

    // Compact color-coded power bar
    const barW = w - 20;
    const barH = 7;
    const barY = 10;
    ctx.fillStyle = 'rgba(59, 35, 22, 0.16)';
    ctx.beginPath();
    ctx.roundRect(-barW / 2, barY, barW, barH, 4);
    ctx.fill();
    ctx.fillStyle = `rgb(${powerColors.rgb.join(',')})`;
    ctx.beginPath();
    ctx.roundRect(-barW / 2, barY, Math.max(6, barW * shooter.aimPower), barH, 4);
    ctx.fill();
    ctx.restore();
  }

  private drawMidAirAbilityHint(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    hint: 'split' | 'boost',
    time: number
  ): void {
    const pulse = 1 + Math.sin(time * 9) * 0.045;
    const label = hint === 'split' ? 'TAP / SPACE: SPLIT ×3' : 'TAP / SPACE: BOOST (+20%)';
    const bg = hint === 'split' ? '#FACC15' : '#FB923C';
    const isCompact = viewportW < 640 || viewportH <= 500;
    const yPos = isCompact ? Math.max(96, viewportH - 116) : Math.max(118, viewportH - 134);
    ctx.save();
    ctx.translate(viewportW / 2, yPos);
    ctx.scale(pulse, pulse);
    ctx.font = isCompact ? '800 12px "Baloo 2", system-ui, sans-serif' : '800 14px "Baloo 2", system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = textW + (isCompact ? 24 : 30);
    const pillH = isCompact ? 30 : 34;
    ctx.shadowColor = 'rgba(59, 35, 22, 0.45)';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = bg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.shadowOffsetY = 0;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 1);
    ctx.restore();
  }

}
