import { stepSquashSpring } from './animation';
import { SoundEffects } from './audio';
import { BloodSystem, FATALITY_FOUNTAIN_DURATION } from './bloodSystem';
import { ExpressionSystem, NEAR_MISS_RADIUS_PX } from './expressionSystem';
import {
  FATALITY_FOUNTAIN_SEC,
  FATALITY_HITSTOP_SEC,
  FatalitySystem,
} from './fatalitySystem';
import { WoundRenderer } from './woundRenderer';
import { WEATHER_MODES, type WeatherMode } from './weather';
import {
  createAimCooldownTracker,
  DEFAULT_AIM_VOICE_COOLDOWN_MS,
  type StoredVoiceClip,
  type VoiceEventType,
} from './voiceStore';
import {
  applyWeaponDamageMultiplier,
  clampWeaponMultiplier,
} from './customStore';
import { BOT_DIFFICULTY_META, decideBotTurn } from './bot';
import {
  classifyBodyHitPart,
  computeHitKnockbackImpulse,
  transformStuckArrowOffset,
} from './combat';
import { RagdollController } from './ragdollController';
import {
  applyTornadoInfluence,
  checkArrowGeyserInteraction,
  checkArrowHitCrate,
  createArenaHazards,
  GEYSER_IGNITE_BONUS_DAMAGE,
  igniteArrowFromGeyser,
  ROOFTOP_GUST_INTERVAL_TURNS,
  rollRooftopGustWind,
  shatterWoodCrate,
  stepArenaHazards,
  type ArenaHazardState,
} from './hazards';
import {
  computeEffectiveTimeScale,
  FINISHER_TIME_SCALE,
  getComboStreakBonus,
  getDramaticHitEffect,
  predictLethalProjectileApproach,
} from './juice';
import {
  formatBestShotSummary,
  REPLAY_APPROACH_TIME_SCALE,
  REPLAY_CAMERA_SAMPLE_INTERVAL,
  REPLAY_FLIGHT_TIME_SCALE,
  REPLAY_HITSTOP_SEC,
  REPLAY_MAX_CAMERA_SAMPLES,
  REPLAY_POST_IMPACT_SEC,
  sampleReplayCameraPath,
  shouldReplaceBestShot,
  type BestShotRecord,
  type ReplayCameraSample,
} from './replay';
import {
  checkArrowHitParachuteCrate,
  computeBuffedDamage,
  createParachuteCrate,
  PARACHUTE_DOUBLE_DMG_MULTIPLIER,
  PARACHUTE_HEAL_AMOUNT,
  PARACHUTE_MAX_ACTIVE,
  PARACHUTE_REWARD_META,
  PARACHUTE_SHATTER_SEC,
  PARACHUTE_SHIELD_MULTIPLIER,
  pickParachuteDropX,
  rollParachuteIntervalTurns,
  rollParachuteReward,
  stepParachuteCrates,
} from './parachuteCrates';
import {
  getArrowTrailPalette,
  GHOST_HP_HOLD_SECONDS,
  stepGhostHp,
} from './vfx';
import {
  claimUniqueEventId,
  createThrottleGate,
  type MatchStartPayload,
  type NetMessage,
  type OnlineRole,
} from './online';
import {
  applyDamage,
  applyHeal,
  checkArrowHitBalloon,
  checkArrowHitFighter,
  checkArrowHitObstacle,
  checkWinner,
  computeFinalScore,
  computeSlingshotAim,
  createFighter,
  createInitialStock,
  FIGHTER_HEAD_CENTER_Y,
  FIGHTER_PLATFORM_OFFSET_Y,
  FIGHTER_TORSO_CENTER_Y,
  FIXED_DT,
  getArenaMeta,
  getArenaObstacles,
  getFighterBowOrigin,
  getFighterFootOffsetY,
  getLaunchVelocity,
  getTerrainHeight,
  getTerrainSlope,
  getTerrainSlopeAngle,
  JAGU_SPAWN_X,
  MAX_HP,
  POONAM_SPAWN_X,
  POWERUP_META,
  POWERUP_ORDER,
  rollWind,
  setActiveMatchTerrain,
  stepArrowPhysics,
  TITLE_JAGU_X,
  TITLE_POONAM_X,
  WORLD_WIDTH,
} from './physics';
import {
  ArcheryRenderer,
  createParticlePool,
  PARTICLE_POOL_SIZE,
  type CharacterImageMap,
  type ParticleKind,
  type PooledParticle,
  type RenderCamera,
} from './renderer';
import {
  clampCameraToArenaBounds,
  computeDynamicArenaCamera,
  computeFlightCamera,
  computeMobileMaxDragPx,
  computeWorldScale,
} from './viewport';
import {
  canTransitionFlowState,
  getImpactHoldDuration,
  isInputLockedForFlowState,
  mapTurnPhaseToFlowState,
  SWITCH_TURN_DURATION_SECONDS,
  type GameFlowState,
} from './turnStateMachine';
import { createDefaultVoiceSettings } from './voice';
import type {
  ArenaId,
  ArenaObstacle,
  ArrowEntity,
  ArrowKind,
  BalloonEntity,
  BodyHitPart,
  CharacterPhotos,
  Difficulty,
  FighterId,
  FighterState,
  FloatingText,
  GameMode,
  HudSnapshot,
  MatchMode,
  MatchStats,
  MatchTerrainPreset,
  ParachuteCrateEntity,
  PowerUpId,
  PowerUpStock,
  ScorchMark,
  ShotEventContext,
  SpeechBubble,
  TurnPhase,
  Vec2,
  VoiceSettings,
} from './types';

const BEST_SCORE_KEY = 'jagu_poonam_best_score_v1';

function loadBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_KEY, String(Math.round(score)));
  } catch {
    // ignore storage quota errors
  }
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onBanterEvent: (ctx: ShotEventContext) => void;
  onOnlineSend?: (msg: NetMessage) => void;
}

export class ArcheryGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer = new ArcheryRenderer();
  private sfx = new SoundEffects();
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private lastTimestamp = 0;

  private viewportW = 1280;
  private viewportH = 720;
  private time = 0;
  private accumulator = 0;

  private mode: GameMode = 'title';
  private matchMode: MatchMode = 'vs_ai';
  private arena: ArenaId = 'valley';
  private obstacles: ArenaObstacle[] = [];
  private hazards: ArenaHazardState = createArenaHazards('valley');
  private turnPhase: TurnPhase = 'jagu_aim';
  private flowState: GameFlowState = 'PlayerAiming';
  private pendingNextShooter: FighterId = 'poonam';
  private lastImpactPoint: Vec2 | null = null;
  private difficulty: Difficulty = 'easy';
  private round = 1;
  private wind = 4;
  private weather: WeatherMode = 'breezy';

  public setWeather(weather: WeatherMode): void {
    this.weather = weather;
  }

  private jagu: FighterState = createFighter('jagu', 'valley');
  private poonam: FighterState = createFighter('poonam', 'valley');
  private jaguStock: PowerUpStock = createInitialStock();
  private poonamStock: PowerUpStock = createInitialStock();
  private selectedArrow: ArrowKind = 'normal';

  private arrows: ArrowEntity[] = [];
  private balloons: BalloonEntity[] = [];
  private parachuteCrates: ParachuteCrateEntity[] = [];
  private turnsUntilParachute = rollParachuteIntervalTurns();
  private floatingTexts: FloatingText[] = [];
  private speechBubbles: SpeechBubble[] = [];
  private scorchMarks: ScorchMark[] = [];
  private bloodSystem = new BloodSystem();
  private woundRenderer = new WoundRenderer();
  private expressionSystem = new ExpressionSystem();
  private fatalitySystem = new FatalitySystem();
  private ragdollController = new RagdollController();
  private particles: PooledParticle[] = createParticlePool();
  private particleCursor = 0;
  private voiceSettings: VoiceSettings = createDefaultVoiceSettings();
  private aimVoiceCooldown = createAimCooldownTracker(DEFAULT_AIM_VOICE_COOLDOWN_MS);
  private lastHitVoiceTimeMs = 0;

  private nextEntityId = 1;
  private lastBanner = "Blaze's turn — drag to aim!";
  private phaseTimer = 0;
  private specialAttackAvailable = false;
  private hitstopTimer = 0;
  private slowMoTimer = 0;
  private slowMoTotal = 0;
  private slowMoPeakScale = 1;
  private dramaticZoomTimer = 0;
  private dramaticZoomTotal = 0;
  private dramaticZoomBoost = 0;
  private dramaticZoomTarget: Vec2 | null = null;
  private dramaticZoomFighter: FighterId | null = null;
  private dramaticFlashAlpha = 0;
  private goldenFlashAlpha = 0;
  private jaguStreak = 0;
  private poonamStreak = 0;
  private jaguShield = false;
  private midAirAbilityUsed = false;
  private matchSpawnJaguX = JAGU_SPAWN_X;
  private matchSpawnPoonamX = POONAM_SPAWN_X;
  private matchTerrainPreset: MatchTerrainPreset = 'default';
  private poonamShield = false;
  private jaguDoubleDmg = false;
  private poonamDoubleDmg = false;
  private turnDoubleDmgActive = false;
  private turnStreakUpdated = false;
  private turnComboMultiplier = 1;
  private finisherActive = false;
  private finisherArrowId: number | null = null;
  private finisherTargetId: FighterId | null = null;
  private finisherImpactPoint: Vec2 | null = null;
  private finisherTimeScale = 1;
  private finisherVignette = 0;
  private finisherHeavyShake = false;
  private shakeTrauma = 0;
  private dandelionTimer = 0;

  private bestShot: BestShotRecord | null = null;
  private activeShotRecord: {
    shooterId: FighterId;
    targetId: FighterId;
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    facing: 1 | -1;
    aimAngle: number;
    aimPower: number;
    wind: number;
    kind: ArrowKind;
    weaponName: string;
    arrowOrigin: Vec2;
    vx: number;
    vy: number;
    cameraPath: ReplayCameraSample[];
    lastSampleT: number;
  } | null = null;
  private replayActive = false;
  private replayShot: BestShotRecord | null = null;
  private replayArrowId: number | null = null;
  private replayElapsedSim = 0;
  private replayImpacted = false;
  private replayPostImpactTimer = 0;
  private replaySavedState: {
    jagu: FighterState;
    poonam: FighterState;
    arrows: ArrowEntity[];
    floatingTexts: FloatingText[];
    speechBubbles: SpeechBubble[];
    wind: number;
    turnPhase: TurnPhase;
    camera: { x: number; y: number; zoom: number; shakeX: number; shakeY: number };
    dramaticZoomTimer: number;
    dramaticZoomTotal: number;
    dramaticZoomBoost: number;
    dramaticZoomTarget: Vec2 | null;
    dramaticZoomFighter: FighterId | null;
    dramaticFlashAlpha: number;
    goldenFlashAlpha: number;
    finisherVignette: number;
    finisherHeavyShake: boolean;
    slowMoTimer: number;
    slowMoTotal: number;
    slowMoPeakScale: number;
    hitstopTimer: number;
    lastBanner: string;
  } | null = null;

  private botTargetAngle = 0.7;
  private botTargetPower = 0.7;
  private botChosenArrow: ArrowKind = 'normal';

  private onlineRole: OnlineRole | null = null;
  private onlineRoomCode = '';
  private opponentArrowKind: ArrowKind = 'normal';
  private aimThrottle = createThrottleGate(70);
  private processedShotIds = new Set<number>();
  private processedSyncIds = new Set<number>();
  private nextShotId = 1;
  private nextSyncId = 1;
  private nextMatchId = 1;

  private activeShooter: FighterId = 'jagu';
  private turnHitLanded = false;
  private turnHeadshot = false;
  private turnDamageTotal = 0;
  private turnBalloonPopped = false;

  private stats: MatchStats = {
    winner: null,
    rounds: 1,
    jaguShots: 0,
    jaguHits: 0,
    jaguHeadshots: 0,
    jaguMaxHit: 0,
    jaguDamageDealt: 0,
    poonamShots: 0,
    poonamHits: 0,
    poonamHeadshots: 0,
    poonamDamageDealt: 0,
    poonamHpRemaining: MAX_HP,
    jaguHpRemaining: MAX_HP,
    balloonsPopped: 0,
    bestScore: 0,
    score: 0,
  };

  private camera: RenderCamera = {
    x: WORLD_WIDTH * 0.5,
    y: 440,
    zoom: 0.78,
    shakeX: 0,
    shakeY: 0,
  };

  // Input state
  private keysHeld = new Set<string>();
  private isDragging = false;
  private keyboardAimTimer = 0;
  private dragPointerId: number | null = null;
  private dragStartScreen: Vec2 | null = null;
  private dragCurrentScreen: Vec2 | null = null;
  private lastHudPushTime = 0;
  private dirtyHud = true;
  private inputBlocked = false;
  private characterImages: CharacterImageMap = {};
  private customCharacterSprites: Partial<Record<FighterId, { image: HTMLImageElement; id: string; isCustom: boolean }>> = {};
  private customWeaponImage: HTMLImageElement | null = null;
  private customWeaponUrl: string | null = null;
  private activeWeaponName = 'Classic Bow & Arrows';
  private weaponDamageMultiplier = 1;
  private weaponKnockbackMultiplier = 1;
  private p1CharId = 'jagu';
  private p2CharId = 'poonam';
  private p1DisplayName = 'Blaze';
  private p2DisplayName = 'Nova';
  private p1AvatarUrl?: string;
  private p2AvatarUrl?: string;

  constructor(container: HTMLElement, canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.callbacks = callbacks;
    this.stats.bestScore = loadBestScore();

    this.obstacles = getArenaObstacles(this.arena);
    this.hazards = createArenaHazards(this.arena);
    this.wind = rollWind(undefined, Math.random, getArenaMeta(this.arena).maxWind);
    this.spawnInitialBalloons();
    this.seedAmbientWeather();

    // Check URL autostart param
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.mode = 'playing';
      document.body.dataset.state = 'playing';
    } else {
      this.mode = 'title';
      document.body.dataset.state = 'title';
    }

    this.bindEvents();
    this.handleResize();
    this.snapCameraForCurrentState();
    this.pushHudSnapshot(true);

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('orientationchange', this.onViewportResize);
    window.visualViewport?.removeEventListener('resize', this.onViewportResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('gesturestart', this.onGestureStart as EventListener);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    this.sfx.disposeVoiceResources();
  }

  public startNewMatch(difficulty?: Difficulty): void {
    this.sfx.unlock();
    this.sfx.playSelect();
    if (difficulty) this.difficulty = difficulty;

    this.mode = 'playing';
    document.body.dataset.state = 'playing';
    (document.activeElement as HTMLElement | null)?.blur?.();

    this.keysHeld.clear();
    this.isDragging = false;
    this.dragPointerId = null;
    this.dragStartScreen = null;
    this.dragCurrentScreen = null;

    this.round = 1;
    this.obstacles = getArenaObstacles(this.arena);
    this.hazards = createArenaHazards(this.arena);
    this.wind = rollWind(undefined, Math.random, getArenaMeta(this.arena).maxWind);
    this.turnPhase = 'jagu_aim';
    this.flowState = 'PlayerAiming';
    this.activeShooter = 'jagu';
    this.pendingNextShooter = 'poonam';
    this.lastImpactPoint = null;
    this.phaseTimer = 0;
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.slowMoTotal = 0;
    this.slowMoPeakScale = 1;
    this.dramaticZoomTimer = 0;
    this.dramaticZoomTotal = 0;
    this.dramaticZoomBoost = 0;
    this.dramaticZoomTarget = null;
    this.dramaticZoomFighter = null;
    this.dramaticFlashAlpha = 0;
    this.goldenFlashAlpha = 0;
    this.jaguStreak = 0;
    this.poonamStreak = 0;
    this.jaguShield = false;
    this.poonamShield = false;
    this.jaguDoubleDmg = false;
    this.poonamDoubleDmg = false;
    this.turnDoubleDmgActive = false;
    this.parachuteCrates = [];
    this.turnsUntilParachute = rollParachuteIntervalTurns();
    this.turnStreakUpdated = false;
    this.turnComboMultiplier = 1;
    this.finisherActive = false;
    this.finisherArrowId = null;
    this.finisherTargetId = null;
    this.finisherImpactPoint = null;
    this.finisherTimeScale = 1;
    this.finisherVignette = 0;
    this.finisherHeavyShake = false;
    this.shakeTrauma = 0;
    this.bestShot = null;
    this.activeShotRecord = null;
    this.replayActive = false;
    this.replayShot = null;
    this.replaySavedState = null;

    this.midAirAbilityUsed = false;
    const distPx = Math.round(2100 + Math.random() * 1200); // Tighter Bowmasters spacing: 2100px–3300px (~21–33m)
    const halfSpan = distPx * 0.5;
    const centerJitter = Math.round((Math.random() - 0.5) * 260);
    const center = Math.max(
      JAGU_SPAWN_X + halfSpan + 60,
      Math.min(POONAM_SPAWN_X - halfSpan - 60, WORLD_WIDTH * 0.5 + centerJitter)
    );
    this.matchSpawnJaguX = Math.round(center - halfSpan);
    this.matchSpawnPoonamX = Math.round(center + halfSpan);
    this.matchTerrainPreset = Math.random() < 0.5 ? 'deep_pit' : 'twin_hills';
    setActiveMatchTerrain(this.matchSpawnJaguX, this.matchSpawnPoonamX, this.matchTerrainPreset);

    this.jagu = createFighter('jagu', this.arena);
    this.poonam = createFighter('poonam', this.arena);
    this.jagu.x = this.matchSpawnJaguX;
    this.jagu.y = getTerrainHeight(this.jagu.x, this.arena);
    this.jagu.facing = 1;
    this.poonam.x = this.matchSpawnPoonamX;
    this.poonam.y = getTerrainHeight(this.poonam.x, this.arena);
    this.poonam.facing = -1;
    this.ragdollController.reset('jagu', this.jagu.x, this.jagu.y);
    this.ragdollController.reset('poonam', this.poonam.x, this.poonam.y);
    this.jaguStock = createInitialStock();
    this.poonamStock = createInitialStock();
    this.selectedArrow = 'normal';
    this.arrows = [];
    this.scorchMarks = [];
    this.bloodSystem.reset();
    this.woundRenderer.reset();
    this.expressionSystem.reset();
    this.fatalitySystem.reset();
    this.floatingTexts = [];
    this.speechBubbles = [];
    this.spawnInitialBalloons();
    const terrainLabel = this.matchTerrainPreset === 'deep_pit' ? 'Deep Pit' : 'Twin Hills';
    const distMeters = Math.round(distPx / 100);
    this.lastBanner =
      this.matchMode === 'local_2p'
        ? `${terrainLabel} · ${distMeters}m — Blaze (P1) aim!`
        : `${terrainLabel} · ${distMeters}m — drag to aim!`;

    this.stats = {
      winner: null,
      rounds: 1,
      jaguShots: 0,
      jaguHits: 0,
      jaguHeadshots: 0,
      jaguMaxHit: 0,
      jaguDamageDealt: 0,
      poonamShots: 0,
      poonamHits: 0,
      poonamHeadshots: 0,
      poonamDamageDealt: 0,
      poonamHpRemaining: MAX_HP,
      jaguHpRemaining: MAX_HP,
      balloonsPopped: 0,
      bestScore: loadBestScore(),
      score: 0,
    };

    this.snapCameraForCurrentState();
    this.pushHudSnapshot(true);

    if (this.voiceSettings.banterEnabled) {
      this.callbacks.onBanterEvent({
        event: 'match_start',
        jaguHp: this.jagu.hp,
        poonamHp: this.poonam.hp,
        wind: this.wind,
        round: this.round,
        arena: this.arena,
        matchMode: this.matchMode,
      });
    }
  }

  public setDifficulty(diff: Difficulty): void {
    this.difficulty = diff;
    this.sfx.playSelect();
    this.pushHudSnapshot(true);
  }

  public setMatchMode(mode: MatchMode): void {
    this.matchMode = mode;
    if (mode !== 'online') {
      this.onlineRole = null;
      this.onlineRoomCode = '';
    }
    this.sfx.playSelect();
    this.pushHudSnapshot(true);
  }

  public setOnlineRoomMeta(role: OnlineRole | null, roomCode: string): void {
    this.onlineRole = role;
    this.onlineRoomCode = roomCode;
    this.pushHudSnapshot(true);
  }

  public createOnlineMatchPayload(): MatchStartPayload {
    this.obstacles = getArenaObstacles(this.arena);
    const wind = rollWind(undefined, Math.random, getArenaMeta(this.arena).maxWind);
    const highY = this.arena === 'valley' ? 305 : 220;
    return {
      matchId: this.nextMatchId++,
      arena: this.arena,
      wind,
      round: 1,
      balloons: [
        { id: this.nextEntityId++, x: 720, y: highY + 15, baseY: highY + 15, reward: 'fire' },
        { id: this.nextEntityId++, x: 1065, y: highY, baseY: highY, reward: 'triple' },
      ],
    };
  }

  public startOnlineMatch(role: OnlineRole, roomCode: string, payload: MatchStartPayload): void {
    this.sfx.unlock();
    this.sfx.playSelect();

    this.matchMode = 'online';
    this.onlineRole = role;
    this.onlineRoomCode = roomCode;
    this.arena = payload.arena;
    this.obstacles = getArenaObstacles(this.arena);
    this.round = payload.round;
    this.wind = payload.wind;
    this.mode = 'playing';
    document.body.dataset.state = 'playing';
    (document.activeElement as HTMLElement | null)?.blur?.();

    this.keysHeld.clear();
    this.isDragging = false;
    this.dragPointerId = null;
    this.dragStartScreen = null;
    this.dragCurrentScreen = null;

    this.turnPhase = 'jagu_aim';
    this.flowState = 'PlayerAiming';
    this.activeShooter = 'jagu';
    this.pendingNextShooter = 'poonam';
    this.lastImpactPoint = null;
    this.phaseTimer = 0;
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.slowMoTotal = 0;
    this.slowMoPeakScale = 1;
    this.dramaticZoomTimer = 0;
    this.dramaticZoomTotal = 0;
    this.dramaticZoomBoost = 0;
    this.dramaticZoomTarget = null;
    this.dramaticZoomFighter = null;
    this.dramaticFlashAlpha = 0;
    this.goldenFlashAlpha = 0;
    this.jaguStreak = 0;
    this.poonamStreak = 0;
    this.jaguShield = false;
    this.poonamShield = false;
    this.jaguDoubleDmg = false;
    this.poonamDoubleDmg = false;
    this.turnDoubleDmgActive = false;
    this.parachuteCrates = [];
    this.turnsUntilParachute = rollParachuteIntervalTurns();
    this.turnStreakUpdated = false;
    this.turnComboMultiplier = 1;
    this.finisherActive = false;
    this.finisherArrowId = null;
    this.finisherTargetId = null;
    this.finisherImpactPoint = null;
    this.finisherTimeScale = 1;
    this.finisherVignette = 0;
    this.finisherHeavyShake = false;
    this.shakeTrauma = 0;
    this.bestShot = null;
    this.activeShotRecord = null;
    this.replayActive = false;
    this.replayShot = null;
    this.replaySavedState = null;

    this.processedShotIds.clear();
    this.processedSyncIds.clear();
    this.opponentArrowKind = 'normal';

    this.midAirAbilityUsed = false;
    this.matchSpawnJaguX = JAGU_SPAWN_X;
    this.matchSpawnPoonamX = POONAM_SPAWN_X;
    this.matchTerrainPreset = 'default';
    setActiveMatchTerrain(JAGU_SPAWN_X, POONAM_SPAWN_X, 'default');
    this.jagu = createFighter('jagu', this.arena);
    this.poonam = createFighter('poonam', this.arena);
    this.ragdollController.reset('jagu', this.jagu.x, this.jagu.y);
    this.ragdollController.reset('poonam', this.poonam.x, this.poonam.y);
    this.jaguStock = createInitialStock();
    this.poonamStock = createInitialStock();
    this.selectedArrow = 'normal';
    this.arrows = [];
    this.scorchMarks = [];
    this.bloodSystem.reset();
    this.woundRenderer.reset();
    this.expressionSystem.reset();
    this.fatalitySystem.reset();
    this.floatingTexts = [];
    this.speechBubbles = [];
    this.balloons = payload.balloons.map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      baseY: b.baseY,
      radius: 26,
      phase: (b.id * 1.1) % (Math.PI * 2),
      driftSpeed: 16,
      reward: b.reward,
      alive: true,
      popTimer: 0,
    }));

    this.lastBanner =
      role === 'host'
        ? 'Your turn (Blaze) — drag to aim!'
        : "Opponent's Turn...";

    this.stats = {
      winner: null,
      rounds: 1,
      jaguShots: 0,
      jaguHits: 0,
      jaguHeadshots: 0,
      jaguMaxHit: 0,
      jaguDamageDealt: 0,
      poonamShots: 0,
      poonamHits: 0,
      poonamHeadshots: 0,
      poonamDamageDealt: 0,
      poonamHpRemaining: MAX_HP,
      jaguHpRemaining: MAX_HP,
      balloonsPopped: 0,
      bestScore: loadBestScore(),
      score: 0,
    };

    this.snapCameraForCurrentState();
    this.pushHudSnapshot(true);
  }

  public applyRemoteMessage(msg: NetMessage): void {
    if (this.matchMode !== 'online') return;

    if (msg.type === 'aim') {
      const expectedPhase = msg.shooter === 'jagu' ? 'jagu_aim' : 'poonam_aim';
      if (this.turnPhase !== expectedPhase) return;
      const myFighter = this.onlineRole === 'guest' ? 'poonam' : 'jagu';
      if (msg.shooter === myFighter) return;
      const f = msg.shooter === 'jagu' ? this.jagu : this.poonam;
      f.aimAngle = msg.angleRad;
      f.aimPower = msg.power;
      f.expression = 'aim';
      return;
    }

    if (msg.type === 'select_arrow') {
      const expectedPhase = msg.shooter === 'jagu' ? 'jagu_aim' : 'poonam_aim';
      if (this.turnPhase !== expectedPhase) return;
      const myFighter = this.onlineRole === 'guest' ? 'poonam' : 'jagu';
      if (msg.shooter === myFighter) return;
      this.opponentArrowKind = msg.kind;
      const f = msg.shooter === 'jagu' ? this.jagu : this.poonam;
      if (msg.kind !== 'normal') {
        const meta = POWERUP_META[msg.kind];
        this.spawnBurst(f.x, f.y - 132, 10, 'spark', meta.accent, 110, -40);
        this.spawnFloatingText(f.x, f.y - 226, meta.label.toUpperCase(), undefined, meta.accent, 0.8);
      }
      return;
    }

    if (msg.type === 'heal') {
      const myFighter = this.onlineRole === 'guest' ? 'poonam' : 'jagu';
      if (msg.shooter === myFighter) return;
      const f = msg.shooter === 'jagu' ? this.jagu : this.poonam;
      const stock = this.getStockFor(msg.shooter);
      stock.heal = Math.max(0, msg.stockRemaining);
      f.hp = Math.max(0, Math.min(f.maxHp, msg.newHp));
      f.ghostHp = Math.max(f.ghostHp, f.hp);
      f.expression = 'happy';
      f.expressionTimer = 1.1;
      f.emote = '♥';
      f.emoteTimer = 1.1;
      f.squashX = 1.15;
      f.squashY = 0.88;
      this.sfx.playHeal();
      this.spawnBurst(f.x, f.y - 112, 16, 'heart', '#EC4899', 150, -80);
      this.spawnFloatingText(f.x, f.y - 228, `+${msg.gained} HP`, 'SWEET LADOO', '#EC4899', 1.0);
      this.lastBanner = `${f.name} healed +${msg.gained} HP!`;
      this.pushHudSnapshot(true);
      return;
    }

    if (msg.type === 'fire') {
      const myFighter = this.onlineRole === 'guest' ? 'poonam' : 'jagu';
      if (msg.shooter === myFighter) return;
      if (!claimUniqueEventId(this.processedShotIds, msg.shotId)) return;
      const shooter = msg.shooter === 'jagu' ? this.jagu : this.poonam;
      const target = msg.shooter === 'jagu' ? this.poonam : this.jagu;
      const stock = this.getStockFor(msg.shooter);

      // Snap exact shooter & target positions, HP, and wind so trajectory/X-ray/bleed/knockback match pixel-for-pixel
      shooter.x = msg.x;
      shooter.y = msg.y;
      shooter.knockOffset = 0;
      shooter.knockVel = 0;
      shooter.ragdollY = 0;
      shooter.ragdollVy = 0;
      shooter.ragdollAngle = 0;
      shooter.ragdollAngVel = 0;
      shooter.ragdollActive = false;
      if (typeof msg.targetX === 'number' && Number.isFinite(msg.targetX)) {
        target.x = msg.targetX;
      }
      if (typeof msg.targetY === 'number' && Number.isFinite(msg.targetY)) {
        target.y = msg.targetY;
      }
      target.knockOffset = 0;
      target.knockVel = 0;
      target.ragdollY = 0;
      target.ragdollVy = 0;
      target.ragdollAngle = 0;
      target.ragdollAngVel = 0;
      target.ragdollActive = false;
      if (typeof msg.jaguHp === 'number' && Number.isFinite(msg.jaguHp)) {
        this.jagu.hp = Math.max(0, Math.min(this.jagu.maxHp, msg.jaguHp));
      }
      if (typeof msg.poonamHp === 'number' && Number.isFinite(msg.poonamHp)) {
        this.poonam.hp = Math.max(0, Math.min(this.poonam.maxHp, msg.poonamHp));
      }

      shooter.aimAngle = msg.angleRad;
      shooter.aimPower = msg.power;
      this.wind = msg.wind;
      if (msg.kind !== 'normal' && stock[msg.kind] > 0) {
        stock[msg.kind] -= 1;
      }
      this.activeShooter = msg.shooter;
      if (msg.shooter === 'jagu') this.stats.jaguShots += 1;
      else this.stats.poonamShots += 1;
      this.turnHitLanded = false;
      this.turnHeadshot = false;
      this.turnDamageTotal = 0;
      this.turnBalloonPopped = false;
      this.turnStreakUpdated = false;
      this.turnComboMultiplier = 1;
      this.turnDoubleDmgActive = this.consumeDoubleDmgFor(msg.shooter);
      this.selectedArrow = 'normal';
      this.opponentArrowKind = 'normal';
      this.keysHeld.clear();
      this.isDragging = false;
      this.dragPointerId = null;
      this.dragStartScreen = null;
      this.dragCurrentScreen = null;
      this.launchVolley(shooter, msg.kind);
      this.turnPhase = 'flight';
      this.transitionFlowState('ProjectileInFlight');
      this.lastImpactPoint = null;
      this.lastBanner = 'Incoming!';
      this.pushHudSnapshot(true);
      return;
    }

    if (msg.type === 'balloon_spawn') {
      if (this.balloons.some((b) => b.id === msg.balloon.id)) return;
      this.balloons.push({
        id: msg.balloon.id,
        x: msg.balloon.x,
        y: msg.balloon.y,
        baseY: msg.balloon.baseY,
        radius: 26,
        phase: (msg.balloon.id * 1.1) % (Math.PI * 2),
        driftSpeed: 16,
        reward: msg.balloon.reward,
        alive: true,
        popTimer: 0,
      });
      return;
    }

    if (msg.type === 'turn_sync') {
      const p = msg.payload;
      if (!claimUniqueEventId(this.processedSyncIds, p.syncId)) return;
      this.round = p.round;
      this.wind = p.wind;
      this.jagu.hp = p.jaguHp;
      this.poonam.hp = p.poonamHp;
      this.jagu.x = p.jaguX;
      this.jagu.y = p.jaguY;
      this.poonam.x = p.poonamX;
      this.poonam.y = p.poonamY;
      // Clear any residual ragdoll/knockback velocity so both fighters lock at identical coordinates
      for (const f of [this.jagu, this.poonam]) {
        f.knockOffset = 0;
        f.knockVel = 0;
        f.ragdollY = 0;
        f.ragdollVy = 0;
        f.ragdollAngle = 0;
        f.ragdollAngVel = 0;
        f.ragdollActive = false;
        f.ragdollSettleTimer = 0;
        f.ragdollRecovering = false;
        this.ragdollController.reset(f.id, f.x, f.y);
      }
      this.jaguStock = { ...p.jaguStock };
      this.poonamStock = { ...p.poonamStock };

      if (p.winner) {
        this.stats.winner = p.winner;
        if (this.mode !== 'gameover') {
          this.finishMatch();
        }
        return;
      }

      this.keysHeld.clear();
      this.isDragging = false;
      this.dragPointerId = null;
      this.dragStartScreen = null;
      this.dragCurrentScreen = null;

      this.turnPhase = p.turnPhase;
      this.flowState = mapTurnPhaseToFlowState(this.mode, p.turnPhase);
      if (p.turnPhase === 'jagu_aim') {
        this.activeShooter = 'jagu';
        this.pendingNextShooter = 'poonam';
      } else if (p.turnPhase === 'poonam_aim' || p.turnPhase === 'poonam_think') {
        this.activeShooter = 'poonam';
        this.pendingNextShooter = 'jagu';
      }
      this.selectedArrow = 'normal';
      this.opponentArrowKind = 'normal';
      const isMyTurn =
        (this.onlineRole === 'host' && p.turnPhase === 'jagu_aim') ||
        (this.onlineRole === 'guest' && p.turnPhase === 'poonam_aim');
      if (isMyTurn) {
        const me = this.onlineRole === 'host' ? this.jagu : this.poonam;
        me.expression = 'idle';
        this.lastBanner = `Round ${this.round} — Your turn (${me.name})!`;
      } else {
        this.lastBanner = "Opponent's Turn...";
      }
      this.pushHudSnapshot(true);
    }
  }

  public setArena(arena: ArenaId): void {
    this.arena = arena;
    this.obstacles = getArenaObstacles(arena);
    this.hazards = createArenaHazards(arena);
    this.wind = rollWind(undefined, Math.random, getArenaMeta(arena).maxWind);
    if (this.mode === 'title') {
      this.matchTerrainPreset = 'default';
      setActiveMatchTerrain(JAGU_SPAWN_X, POONAM_SPAWN_X, 'default');
    }
    this.jagu = createFighter('jagu', arena);
    this.poonam = createFighter('poonam', arena);
    if (this.mode !== 'title') {
      this.jagu.x = this.matchSpawnJaguX;
      this.jagu.y = getTerrainHeight(this.jagu.x, arena);
      this.poonam.x = this.matchSpawnPoonamX;
      this.poonam.y = getTerrainHeight(this.poonam.x, arena);
    }
    this.ragdollController.reset('jagu', this.jagu.x, this.jagu.y);
    this.ragdollController.reset('poonam', this.poonam.x, this.poonam.y);
    this.spawnInitialBalloons();
    this.seedAmbientWeather();
    this.sfx.playSelect();
    this.pushHudSnapshot(true);
  }

  public setVoiceSettings(settings: VoiceSettings): void {
    this.voiceSettings = settings;
    this.sfx.setVoiceSettings(settings);
  }

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    return this.sfx.getAvailableVoices();
  }

  public setCustomVoiceClips(clips: StoredVoiceClip[]): void {
    this.sfx.setCustomVoiceClips(clips);
  }

  public stopVoices(): void {
    this.sfx.stopCurrentVoice();
  }

  public previewVoiceSlot(characterId: string, eventType: VoiceEventType, fallbackLine?: string): void {
    this.sfx.unlock();
    if (characterId === 'jagu' || characterId === 'poonam') {
      const bubbleLine =
        fallbackLine ||
        (eventType === 'hit'
          ? characterId === 'jagu'
            ? this.voiceSettings.jaguHitLine
            : this.voiceSettings.poonamHitLine
          : characterId === 'jagu'
            ? 'Ready!'
            : 'Watch this!');
      this.spawnSpeechBubble(characterId, bubbleLine, 2.2);
    }
    this.sfx.playCharacterVoice(characterId, eventType, {
      fallbackLine,
      delayMs: 0,
      forcePreview: true,
    });
  }

  public previewVoice(fighter: FighterId, line: string): void {
    this.previewVoiceSlot(fighter, 'hit', line);
  }

  public togglePause(): void {
    if (this.matchMode === 'online') return; // Live WebRTC duels don't pause the other phone
    if (this.mode === 'playing') {
      this.mode = 'paused';
      document.body.dataset.state = 'paused';
      this.keysHeld.clear();
      this.isDragging = false;
      this.dragStartScreen = null;
      this.dragCurrentScreen = null;
      this.pushHudSnapshot(true);
    } else if (this.mode === 'paused') {
      this.mode = 'playing';
      document.body.dataset.state = 'playing';
      this.lastTimestamp = performance.now();
      this.pushHudSnapshot(true);
    }
  }

  public returnToTitle(): void {
    this.mode = 'title';
    document.body.dataset.state = 'title';
    this.keysHeld.clear();
    this.isDragging = false;
    this.arrows = [];
    this.bloodSystem.reset();
    this.woundRenderer.reset();
    this.expressionSystem.reset();
    this.fatalitySystem.reset();
    this.floatingTexts = [];
    this.speechBubbles = [];
    this.obstacles = getArenaObstacles(this.arena);
    this.matchTerrainPreset = 'default';
    setActiveMatchTerrain(JAGU_SPAWN_X, POONAM_SPAWN_X, 'default');
    this.jagu = createFighter('jagu', this.arena);
    this.poonam = createFighter('poonam', this.arena);
    this.ragdollController.reset('jagu', this.jagu.x, this.jagu.y);
    this.ragdollController.reset('poonam', this.poonam.x, this.poonam.y);
    this.turnPhase = 'jagu_aim';
    this.flowState = 'PlayerAiming';
    this.pendingNextShooter = 'poonam';
    this.lastImpactPoint = null;
    this.goldenFlashAlpha = 0;
    this.jaguStreak = 0;
    this.poonamStreak = 0;
    this.jaguShield = false;
    this.poonamShield = false;
    this.jaguDoubleDmg = false;
    this.poonamDoubleDmg = false;
    this.turnDoubleDmgActive = false;
    this.parachuteCrates = [];
    this.turnsUntilParachute = rollParachuteIntervalTurns();
    this.turnStreakUpdated = false;
    this.turnComboMultiplier = 1;
    this.finisherActive = false;
    this.finisherArrowId = null;
    this.finisherTargetId = null;
    this.finisherImpactPoint = null;
    this.finisherTimeScale = 1;
    this.finisherVignette = 0;
    this.finisherHeavyShake = false;
    this.bestShot = null;
    this.activeShotRecord = null;
    this.replayActive = false;
    this.replayShot = null;
    this.replaySavedState = null;
    this.pushHudSnapshot(true);
  }

  public toggleMute(): boolean {
    const muted = this.sfx.toggleMute();
    this.pushHudSnapshot(true);
    return muted;
  }

  public setCharacterPhotos(photos: CharacterPhotos): void {
    (['jagu', 'poonam'] as FighterId[]).forEach((id) => {
      const cfg = photos[id];
      if (!cfg) {
        delete this.characterImages[id];
        return;
      }
      const existing = this.characterImages[id];
      if (existing && existing.config.dataUrl === cfg.dataUrl) {
        existing.config = cfg;
        return;
      }
      const img = new Image();
      img.src = cfg.dataUrl;
      this.characterImages[id] = {
        image: img,
        config: cfg,
      };
    });
  }

  public setCustomLoadout(loadout: {
    p1Char: { id: string; name: string; avatarUrl: string; isCustom: boolean };
    p2Char: { id: string; name: string; avatarUrl: string; isCustom: boolean };
    weapon: { name: string; imageUrl: string | null; damageMultiplier: number; knockbackMultiplier: number };
  }): void {
    this.p1CharId = loadout.p1Char.id;
    this.p2CharId = loadout.p2Char.id;
    this.p1DisplayName = loadout.p1Char.name;
    this.p2DisplayName = loadout.p2Char.name;
    this.p1AvatarUrl = loadout.p1Char.avatarUrl;
    this.p2AvatarUrl = loadout.p2Char.avatarUrl;
    this.jagu.name = loadout.p1Char.name;
    this.poonam.name = loadout.p2Char.name;

    // P1 sprite slot: override only when a non-default character or custom PNG is selected
    const updateSlot = (
      slot: FighterId,
      defaultId: FighterId,
      cfg: { id: string; avatarUrl: string; isCustom: boolean }
    ) => {
      if (cfg.id === defaultId && !cfg.isCustom) {
        delete this.customCharacterSprites[slot];
        return;
      }
      const existing = this.customCharacterSprites[slot];
      if (existing && existing.id === cfg.id && existing.image.src === cfg.avatarUrl) {
        return;
      }
      const img = new Image();
      img.src = cfg.avatarUrl;
      this.customCharacterSprites[slot] = {
        image: img,
        id: cfg.id,
        isCustom: cfg.isCustom,
      };
    };

    updateSlot('jagu', 'jagu', loadout.p1Char);
    updateSlot('poonam', 'poonam', loadout.p2Char);

    this.activeWeaponName = loadout.weapon.name;
    this.weaponDamageMultiplier = clampWeaponMultiplier(loadout.weapon.damageMultiplier);
    this.weaponKnockbackMultiplier = clampWeaponMultiplier(loadout.weapon.knockbackMultiplier);

    if (!loadout.weapon.imageUrl) {
      this.customWeaponImage = null;
      this.customWeaponUrl = null;
    } else if (this.customWeaponUrl !== loadout.weapon.imageUrl) {
      const img = new Image();
      img.src = loadout.weapon.imageUrl;
      this.customWeaponImage = img;
      this.customWeaponUrl = loadout.weapon.imageUrl;
    }

    this.pushHudSnapshot(true);
  }

  public setInputBlocked(blocked: boolean): void {
    this.inputBlocked = blocked;
    if (blocked) {
      this.keysHeld.clear();
      this.isDragging = false;
      this.dragPointerId = null;
      this.dragStartScreen = null;
      this.dragCurrentScreen = null;
    }
  }

  private getCurrentHumanTurnFighter(): FighterState | null {
    if (this.mode !== 'playing') return null;
    if (isInputLockedForFlowState(this.flowState)) return null;
    if (this.matchMode === 'online') {
      if (this.onlineRole === 'host' && this.turnPhase === 'jagu_aim') return this.jagu;
      if (this.onlineRole === 'guest' && this.turnPhase === 'poonam_aim') return this.poonam;
      return null;
    }
    if (this.turnPhase === 'jagu_aim') return this.jagu;
    if (this.matchMode === 'local_2p' && this.turnPhase === 'poonam_aim') return this.poonam;
    return null;
  }

  private transitionFlowState(next: GameFlowState): void {
    if (this.flowState === next) return;
    if (!canTransitionFlowState(this.flowState, next)) return;
    this.flowState = next;
    if (isInputLockedForFlowState(next)) {
      this.isDragging = false;
      this.dragPointerId = null;
      this.dragStartScreen = null;
      this.dragCurrentScreen = null;
    }
  }

  private getStockFor(id: FighterId): PowerUpStock {
    return id === 'jagu' ? this.jaguStock : this.poonamStock;
  }

  public selectPowerUp(powerUp: PowerUpId): void {
    const shooter = this.getCurrentHumanTurnFighter();
    if (!shooter) return;
    const stock = this.getStockFor(shooter.id);
    if (stock[powerUp] <= 0) return;

    this.sfx.unlock();

    if (powerUp === 'heal') {
      if (shooter.hp >= shooter.maxHp) {
        this.spawnFloatingText(shooter.x, shooter.y - 165, 'FULL HP!', undefined, '#FBBF24', 0.9);
        return;
      }
      stock.heal -= 1;
      const before = shooter.hp;
      shooter.hp = applyHeal(shooter.hp, shooter.maxHp, 26);
      shooter.ghostHp = Math.max(shooter.ghostHp, shooter.hp);
      const gained = shooter.hp - before;
      shooter.expression = 'happy';
      shooter.expressionTimer = 1.2;
      shooter.emote = '♥';
      shooter.emoteTimer = 1.2;
      shooter.squashX = 1.15;
      shooter.squashY = 0.88;
      this.sfx.playHeal();
      this.spawnBurst(shooter.x, shooter.y - 75, 16, 'heart', '#EC4899', 150, -80);
      this.spawnFloatingText(shooter.x, shooter.y - 165, `+${gained} HP`, 'SWEET LADOO', '#EC4899', 1.05);
      this.lastBanner = `${shooter.name} healed +${gained} HP! Now take your shot`;
      if (this.matchMode === 'online') {
        this.callbacks.onOnlineSend?.({
          type: 'heal',
          shooter: shooter.id,
          newHp: shooter.hp,
          stockRemaining: stock.heal,
          gained,
        });
      }
      if (this.voiceSettings.banterEnabled && this.matchMode !== 'online') {
        this.callbacks.onBanterEvent({
          event: shooter.id === 'jagu' ? 'jagu_heal' : 'poonam_heal',
          jaguHp: this.jagu.hp,
          poonamHp: this.poonam.hp,
          wind: this.wind,
          round: this.round,
          arena: this.arena,
          matchMode: this.matchMode,
          powerUp: 'Ladoo Heal',
        });
      }
      this.pushHudSnapshot(true);
      return;
    }

    if (this.selectedArrow === powerUp) {
      this.selectedArrow = 'normal';
    } else {
      this.selectedArrow = powerUp;
      this.spawnBurst(shooter.x, shooter.y - 95, 10, 'spark', POWERUP_META[powerUp].accent, 110, -40);
      this.spawnFloatingText(
        shooter.x,
        shooter.y - 162,
        POWERUP_META[powerUp].label.toUpperCase(),
        POWERUP_META[powerUp].shortDesc,
        POWERUP_META[powerUp].accent,
        0.82
      );
    }
    if (this.matchMode === 'online') {
      this.callbacks.onOnlineSend?.({
        type: 'select_arrow',
        shooter: shooter.id,
        kind: this.selectedArrow,
      });
    }
    this.sfx.playSelect();
    this.pushHudSnapshot(true);
  }

  public getLiveContext(): ShotEventContext {
    return {
      event: 'match_start',
      jaguHp: this.jagu.hp,
      poonamHp: this.poonam.hp,
      wind: this.wind,
      round: this.round,
      arena: this.arena,
      matchMode: this.matchMode,
    };
  }

  public triggerQuickFire(): void {
    const shooter = this.getCurrentHumanTurnFighter();
    if (shooter) {
      this.fireHumanArrow(shooter);
    }
  }

  private bindEvents(): void {
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('orientationchange', this.onViewportResize);
    window.visualViewport?.addEventListener('resize', this.onViewportResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.addEventListener('pointerdown', this.onPointerDown, { passive: false });
    this.canvas.addEventListener('gesturestart', this.onGestureStart as EventListener, { passive: false });
    window.addEventListener('pointermove', this.onPointerMove, { passive: false });
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
  }

  private onViewportResize = (): void => {
    this.handleResize();
    this.snapCameraForCurrentState();
  };

  private onGestureStart = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize(): void {
    const rect = this.container.getBoundingClientRect();
    this.viewportW = Math.max(320, rect.width);
    this.viewportH = Math.max(320, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.viewportW * dpr);
    this.canvas.height = Math.round(this.viewportH * dpr);
    this.canvas.style.width = `${this.viewportW}px`;
    this.canvas.style.height = `${this.viewportH}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.inputBlocked || this.isTypingInInput(e.target)) return;

    const code = e.code;

    if (this.mode === 'title') {
      if ((code === 'Enter' || code === 'Space') && this.matchMode !== 'online') {
        e.preventDefault();
        this.startNewMatch();
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      if (this.mode === 'playing' || this.mode === 'paused') {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    if (
      code === 'KeyR' &&
      this.matchMode !== 'online' &&
      (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'gameover')
    ) {
      e.preventDefault();
      this.startNewMatch();
      return;
    }

    if (this.replayActive && (code === 'Enter' || code === 'Space' || code === 'Escape')) {
      e.preventDefault();
      this.skipBestShotReplay();
      return;
    }

    if (this.mode === 'gameover' && (code === 'Enter' || code === 'Space') && this.matchMode !== 'online') {
      e.preventDefault();
      this.startNewMatch();
      return;
    }

    if (this.mode !== 'playing') return;

    this.keysHeld.add(code);

    // Edge-triggered power-up hotkeys 1-5 & Space/Enter to fire (or trigger mid-air ability while flying)
    const activeHuman = this.getCurrentHumanTurnFighter();
    if (!e.repeat && activeHuman) {
      if (code === 'Digit1') this.selectPowerUp('triple');
      else if (code === 'Digit2') this.selectPowerUp('heavy');
      else if (code === 'Digit3') this.selectPowerUp('fire');
      else if (code === 'Digit4') this.selectPowerUp('eagle');
      else if (code === 'Digit5') this.selectPowerUp('heal');
      else if (code === 'Space' || code === 'Enter') {
        e.preventDefault();
        this.fireHumanArrow(activeHuman);
      }
    } else if (!e.repeat && code === 'Space' && this.getMidAirAbilityAction() !== null) {
      e.preventDefault();
      this.tryActivateMidAirAbility();
    }

    if (code.startsWith('Arrow')) {
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.keysHeld.clear();
    this.isDragging = false;
    this.dragPointerId = null;
    this.dragStartScreen = null;
    this.dragCurrentScreen = null;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysHeld.clear();
      this.isDragging = false;
      this.dragPointerId = null;
    }
  };

  private getMidAirAbilityAction(): 'split' | 'boost' | null {
    if (this.mode !== 'playing' || this.turnPhase !== 'flight' || this.replayActive || this.midAirAbilityUsed) {
      return null;
    }
    const isLocalShooter =
      this.matchMode === 'local_2p' ||
      (this.matchMode === 'vs_ai' && this.activeShooter === 'jagu') ||
      (this.matchMode === 'online' &&
        ((this.onlineRole === 'host' && this.activeShooter === 'jagu') ||
          (this.onlineRole === 'guest' && this.activeShooter === 'poonam')));
    if (!isLocalShooter) return null;
    const primary = this.arrows.find((a) => a.active && a.owner === this.activeShooter && a.age >= 0.08);
    if (!primary) return null;
    return primary.kind === 'normal' || primary.kind === 'triple' ? 'split' : 'boost';
  }

  private tryActivateMidAirAbility(): boolean {
    const action = this.getMidAirAbilityAction();
    if (!action) return false;
    const primary = this.arrows.find((a) => a.active && a.owner === this.activeShooter && a.age >= 0.08);
    if (!primary) return false;

    this.midAirAbilityUsed = true;
    this.sfx.unlock();

    if (action === 'split') {
      const speed = Math.hypot(primary.vx, primary.vy) * 0.96;
      const baseAngle = Math.atan2(primary.vy, primary.vx);
      const offsets = [-0.115, 0.115];
      for (const offset of offsets) {
        const a = baseAngle + offset;
        this.arrows.push({
          id: this.nextEntityId++,
          owner: primary.owner,
          kind: primary.kind,
          x: primary.x,
          y: primary.y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          angle: a,
          active: true,
          stuck: false,
          stuckTimer: 0,
          stuckTarget: null,
          stuckOffsetX: 0,
          stuckOffsetY: 0,
          trail: [{ x: primary.x, y: primary.y }],
          hitReported: false,
          hasDealtDamage: false,
          age: primary.age,
          isPrimary: false,
          ignitedByGeyser: primary.ignitedByGeyser,
        });
      }
      this.spawnBurst(primary.x, primary.y, 16, 'spark', '#FEF08A', 220, -60);
      this.spawnBurst(primary.x, primary.y, 1, 'shockwave', '#FDE047', 0, 0);
      this.spawnFloatingText(primary.x, primary.y - 34, 'SPLIT!', '3X VOLLEY', '#FDE047', 1.18, 0.95);
      this.sfx.playShoot(0.85, 'triple');
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.18);
    } else {
      for (const arrow of this.arrows) {
        if (arrow.active && arrow.owner === this.activeShooter) {
          arrow.vx *= 1.32;
          arrow.vy *= 1.32;
          arrow.angle = Math.atan2(arrow.vy, arrow.vx);
          arrow.midAirBoosted = true;
        }
      }
      this.spawnBurst(primary.x, primary.y, 20, 'spark', '#F97316', 250, -40);
      this.spawnBurst(primary.x, primary.y, 1, 'shockwave', '#FB923C', 0, 0);
      this.spawnFloatingText(primary.x, primary.y - 34, 'BOOST!', '+20% DMG', '#FB923C', 1.2, 0.95);
      this.sfx.playShoot(1.0, 'fire');
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.24);
    }
    this.dirtyHud = true;
    return true;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.inputBlocked) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.turnPhase === 'flight' && this.tryActivateMidAirAbility()) {
      e.preventDefault();
      return;
    }
    const shooter = this.getCurrentHumanTurnFighter();
    if (!shooter) return;

    e.preventDefault();
    this.sfx.unlock();
    const rect = this.canvas.getBoundingClientRect();
    this.isDragging = true;
    this.dragPointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unsupported
    }
    this.dragStartScreen = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    this.dragCurrentScreen = { ...this.dragStartScreen };
    shooter.expression = 'aim';
    const shooterVoiceId = shooter.id === 'jagu' ? this.p1CharId : this.p2CharId;
    if (this.aimVoiceCooldown.shouldTrigger(shooterVoiceId, performance.now())) {
      this.sfx.playCharacterVoice(shooterVoiceId, 'aim');
    }
    this.dirtyHud = true;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging || e.pointerId !== this.dragPointerId || !this.dragStartScreen) return;
    const shooter = this.getCurrentHumanTurnFighter();
    if (!shooter) return;
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    this.dragCurrentScreen = { x: e.clientX - rect.left, y: e.clientY - rect.top };

    const maxDrag = computeMobileMaxDragPx(this.viewportW, this.viewportH);
    const aim = computeSlingshotAim(this.dragStartScreen, this.dragCurrentScreen, shooter.facing, maxDrag);
    if (aim) {
      shooter.aimAngle = aim.angleRad;
      shooter.aimPower = aim.power;
      this.sfx.playBowCreak(aim.power);
      if (this.matchMode === 'online' && this.aimThrottle(performance.now())) {
        this.callbacks.onOnlineSend?.({
          type: 'aim',
          shooter: shooter.id,
          angleRad: aim.angleRad,
          power: aim.power,
        });
      }
      this.dirtyHud = true;
    }
  };

  private onPointerCancel = (e: PointerEvent): void => {
    if (!this.isDragging || e.pointerId !== this.dragPointerId) return;
    try {
      if (this.canvas.hasPointerCapture(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    this.isDragging = false;
    this.dragPointerId = null;
    this.dragStartScreen = null;
    this.dragCurrentScreen = null;
    const shooter = this.getCurrentHumanTurnFighter();
    if (shooter) shooter.expression = 'idle';
    this.dirtyHud = true;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging || e.pointerId !== this.dragPointerId) return;
    try {
      if (this.canvas.hasPointerCapture(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const start = this.dragStartScreen;
    const curr = this.dragCurrentScreen;
    this.isDragging = false;
    this.dragPointerId = null;
    this.dragStartScreen = null;
    this.dragCurrentScreen = null;

    const shooter = this.getCurrentHumanTurnFighter();
    if (!shooter) return;
    if (start && curr) {
      const maxDrag = computeMobileMaxDragPx(this.viewportW, this.viewportH);
      const aim = computeSlingshotAim(start, curr, shooter.facing, maxDrag);
      if (aim) {
        shooter.aimAngle = aim.angleRad;
        shooter.aimPower = aim.power;
        this.fireHumanArrow(shooter);
      } else {
        shooter.expression = 'idle';
      }
    }
    this.dirtyHud = true;
  };

  private fireHumanArrow(shooter: FighterState): void {
    const stock = this.getStockFor(shooter.id);
    let kind = this.selectedArrow;
    if (kind !== 'normal') {
      if (stock[kind] > 0) {
        stock[kind] -= 1;
      } else {
        kind = 'normal';
      }
    }

    this.activeShooter = shooter.id;
    if (shooter.id === 'jagu') {
      this.stats.jaguShots += 1;
    } else {
      this.stats.poonamShots += 1;
    }
    this.turnHitLanded = false;
    this.turnHeadshot = false;
    this.turnDamageTotal = 0;
    this.turnBalloonPopped = false;
    this.turnStreakUpdated = false;
    this.turnComboMultiplier = 1;
    this.turnDoubleDmgActive = this.consumeDoubleDmgFor(shooter.id);

    if (this.matchMode === 'online') {
      const target = shooter.id === 'jagu' ? this.poonam : this.jagu;
      const shotId = this.nextShotId++;
      this.processedShotIds.add(shotId);
      this.callbacks.onOnlineSend?.({
        type: 'fire',
        shotId,
        shooter: shooter.id,
        x: shooter.x,
        y: shooter.y,
        targetX: target.x,
        targetY: target.y,
        jaguHp: this.jagu.hp,
        poonamHp: this.poonam.hp,
        angleRad: shooter.aimAngle,
        power: shooter.aimPower,
        kind,
        wind: this.wind,
      });
    }

    this.launchVolley(shooter, kind);
    this.selectedArrow = 'normal';
    this.turnPhase = 'flight';
    this.lastImpactPoint = null;
    this.transitionFlowState('ProjectileInFlight');
    this.lastBanner = 'Arrow flying...';
    this.pushHudSnapshot(true);
  }

  private launchVolley(shooter: FighterState, kind: ArrowKind): void {
    if (this.fatalitySystem.isFinishHimActive()) {
      this.fatalitySystem.markBonusShotFired();
    }
    const origin = getFighterBowOrigin(shooter);
    this.midAirAbilityUsed = false;
    shooter.recoil = 1;
    shooter.squashX = 0.88;
    shooter.squashY = 1.12;
    shooter.expression = 'aim';
    shooter.expressionTimer = 0.7;

    this.sfx.playShoot(shooter.aimPower, kind);
    this.spawnBurst(origin.x, origin.y, 7, 'dot', '#FFF8EB', 90, -20);

    const spreadOffsets = kind === 'triple' ? [-0.095, 0, 0.095] : [0];
    spreadOffsets.forEach((offset, idx) => {
      const angle = shooter.aimAngle + offset;
      const vel = getLaunchVelocity(shooter.facing, angle, shooter.aimPower * (kind === 'triple' ? 0.99 + idx * 0.015 : 1));
      const arrow: ArrowEntity = {
        id: this.nextEntityId++,
        owner: shooter.id,
        kind,
        x: origin.x,
        y: origin.y,
        vx: vel.x,
        vy: vel.y,
        angle: Math.atan2(vel.y, vel.x),
        active: true,
        stuck: false,
        stuckTimer: 0,
        stuckTarget: null,
        stuckOffsetX: 0,
        stuckOffsetY: 0,
        trail: [{ x: origin.x, y: origin.y }],
        hitReported: false,
        hasDealtDamage: false,
        age: 0,
        isPrimary: idx === Math.floor(spreadOffsets.length / 2),
      };
      this.arrows.push(arrow);
      if (arrow.isPrimary) {
        const opp = shooter.id === 'jagu' ? this.poonam : this.jagu;
        this.activeShotRecord = {
          shooterId: shooter.id,
          targetId: opp.id,
          startX: shooter.x,
          startY: shooter.y,
          targetX: opp.x + opp.knockOffset,
          targetY: opp.y,
          facing: shooter.facing,
          aimAngle: angle,
          aimPower: shooter.aimPower,
          wind: this.wind,
          kind,
          weaponName: this.activeWeaponName || 'Bow',
          arrowOrigin: { x: origin.x, y: origin.y },
          vx: vel.x,
          vy: vel.y,
          cameraPath: [
            { t: 0, x: this.camera.x, y: this.camera.y, zoom: this.camera.zoom },
          ],
          lastSampleT: 0,
        };
      }
    });

    this.shakeTrauma = Math.min(1, this.shakeTrauma + (kind === 'heavy' ? 0.25 : 0.14));
  }

  private loop = (timestamp: number): void => {
    const rawDt = Math.max(0, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;
    const dt = Math.min(rawDt, 0.05);

    this.update(dt);
    const isTitle = this.mode === 'title';
    const renderJagu = isTitle
      ? { ...this.jagu, x: TITLE_JAGU_X, y: getTerrainHeight(TITLE_JAGU_X, this.arena), knockOffset: 0 }
      : this.jagu;
    const renderPoonam = isTitle
      ? { ...this.poonam, x: TITLE_POONAM_X, y: getTerrainHeight(TITLE_POONAM_X, this.arena), knockOffset: 0 }
      : this.poonam;

    this.renderer.render(this.ctx, this.viewportW, this.viewportH, {
      time: this.time,
      wind: this.wind,
      arena: this.arena,
      matchMode: this.matchMode,
      obstacles: this.obstacles,
      hazards: this.hazards,
      turnPhase: this.replayActive ? 'flight' : this.turnPhase,
      mode: this.replayActive ? 'playing' : this.mode,
      jagu: renderJagu,
      poonam: renderPoonam,
      arrows: this.arrows,
      balloons: this.balloons,
      parachuteCrates: this.parachuteCrates,
      floatingTexts: this.floatingTexts,
      speechBubbles: this.speechBubbles,
      scorchMarks: this.scorchMarks,
      selectedArrow: this.selectedArrow,
      isDragging: this.replayActive ? false : this.isDragging,
      isActivelyAiming: !this.replayActive && (this.isDragging || this.keyboardAimTimer > 0),
      difficulty: this.difficulty,
      dragStartScreen: this.replayActive ? null : this.dragStartScreen,
      dragCurrentScreen: this.replayActive ? null : this.dragCurrentScreen,
      camera: this.camera,
      particles: this.particles,
      showTrajectory: !this.replayActive,
      characterImages: this.characterImages,
      dramaticFlash: this.dramaticFlashAlpha,
      goldenFlash: this.goldenFlashAlpha,
      dramaticIntensity:
        this.dramaticZoomTotal > 0 && this.dramaticZoomTimer > 0
          ? Math.min(1, (this.dramaticZoomTimer / this.dramaticZoomTotal) * 1.45)
          : 0,
      finisherIntensity: this.finisherVignette,
      botChosenArrow: this.botChosenArrow,
      onlineRole: this.onlineRole,
      opponentArrowKind: this.opponentArrowKind,
      platformJaguX: isTitle ? TITLE_JAGU_X : this.matchSpawnJaguX,
      platformPoonamX: isTitle ? TITLE_POONAM_X : this.matchSpawnPoonamX,
      titleShowcase: isTitle,
      customCharacterSprites: this.customCharacterSprites,
      customWeaponImage: this.customWeaponImage,
      midAirHint: this.getMidAirAbilityAction(),
      bloodSystem: this.bloodSystem,
      woundRenderer: this.woundRenderer,
      expressionSystem: this.expressionSystem,
      fatalitySystem: this.fatalitySystem,
    });

    if (this.dirtyHud && timestamp - this.lastHudPushTime > 65) {
      this.pushHudSnapshot(false);
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    if (this.mode === 'paused') return;

    this.time += dt;
    this.renderer.updateAmbient(dt, this.wind);
    this.updateCameraShake(dt);

    // Arena-specific dynamic weather particles (golden pollen, canyon dust streaks, fort embers/fireflies)
    this.dandelionTimer -= dt;
    if (this.dandelionTimer <= 0) {
      if (this.arena === 'canyon') {
        this.dandelionTimer = Math.max(0.06, 0.19 - Math.abs(this.wind) * 0.009);
        this.spawnAmbientWeatherParticle(false);
      } else if (this.arena === 'fortress') {
        this.dandelionTimer = 0.24 + Math.random() * 0.14;
        this.spawnAmbientWeatherParticle(false);
      } else {
        this.dandelionTimer = Math.max(0.14, 0.34 - Math.abs(this.wind) * 0.015);
        this.spawnAmbientWeatherParticle(false);
      }
    }

    // Decay dramatic timers & camera in real time so zoom/shake stay silky 60fps during slow-mo
    if (this.dramaticFlashAlpha > 0) {
      this.dramaticFlashAlpha = Math.max(0, this.dramaticFlashAlpha - dt * 4.4);
    }
    if (this.goldenFlashAlpha > 0) {
      this.goldenFlashAlpha = Math.max(0, this.goldenFlashAlpha - dt * 2.8);
    }
    if (this.keyboardAimTimer > 0) {
      this.keyboardAimTimer = Math.max(0, this.keyboardAimTimer - dt);
    }
    if (this.dramaticZoomTimer > 0) {
      this.dramaticZoomTimer = Math.max(0, this.dramaticZoomTimer - dt);
      if (this.dramaticZoomTimer === 0) {
        this.dramaticZoomTarget = null;
        this.dramaticZoomFighter = null;
        this.dramaticZoomBoost = 0;
        this.dramaticZoomTotal = 0;
      }
    }

    // Release pre-impact finisher automatically if phase changed or tracked projectile ended without KO
    if (
      this.finisherActive &&
      (this.mode !== 'playing' ||
        this.turnPhase !== 'flight' ||
        !this.arrows.some((a) => a.active && a.id === this.finisherArrowId))
    ) {
      this.finisherActive = false;
      this.finisherArrowId = null;
      this.finisherImpactPoint = null;
    }

    // Smoothly ramp pre-impact finisher time scale & dark vignette (real dt so audio/UI stay silky)
    const targetFinisherScale = this.finisherActive ? FINISHER_TIME_SCALE : 1;
    const scaleRate = this.finisherActive ? 9.5 : 7.5;
    this.finisherTimeScale +=
      (targetFinisherScale - this.finisherTimeScale) * (1 - Math.exp(-scaleRate * dt));
    if (Math.abs(1 - this.finisherTimeScale) < 0.004 && !this.finisherActive) {
      this.finisherTimeScale = 1;
    }

    const koVignetteHold =
      this.finisherHeavyShake && this.slowMoTimer > 0 && this.slowMoTotal > 0
        ? Math.min(1, (this.slowMoTimer / this.slowMoTotal) * 1.35)
        : 0;
    const targetVignette = this.finisherActive ? 1 : koVignetteHold;
    const vigRate = targetVignette > this.finisherVignette ? 8.0 : 3.2;
    this.finisherVignette +=
      (targetVignette - this.finisherVignette) * (1 - Math.exp(-vigRate * dt));
    if (this.finisherVignette < 0.005 && targetVignette === 0) {
      this.finisherVignette = 0;
    }

    let timeScale = 1;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
      timeScale = computeEffectiveTimeScale(this.slowMoTimer, this.slowMoTotal, this.slowMoPeakScale);
      if (this.slowMoTimer === 0) {
        this.slowMoTotal = 0;
        this.slowMoPeakScale = 1;
        this.finisherHeavyShake = false;
      }
    }
    timeScale = Math.min(timeScale, this.finisherTimeScale);

    const simDt = dt * timeScale;

    // Always animate particles, BloodSystem, floating texts, speech bubbles & fighter spring recovery (slow-mo scaled!)
    const fatalityTick = this.fatalitySystem.update(dt);
    if (fatalityTick.outroCompleted && this.mode === 'playing') {
      this.finishMatch();
    }
    this.updateParticles(simDt);
    this.bloodSystem.update(simDt, {
      getTerrainHeight: (x) => getTerrainHeight(x, this.arena),
      getTerrainSlopeAngle: (x) => getTerrainSlopeAngle(x, this.arena),
      getWoundWorldPos: (fighterId, localX, localY) =>
        this.getFighterWoundWorldPos(fighterId, localX, localY),
    });
    this.updateFloatingTexts(simDt);
    this.updateSpeechBubbles(dt);
    this.updateFighterVisuals(this.jagu, simDt);
    this.updateFighterVisuals(this.poonam, simDt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      if (this.replayActive) {
        this.updateReplayCamera(dt);
      } else {
        this.updateCameraTarget(dt);
      }
      return;
    }

    if (this.replayActive) {
      this.stepBestShotReplay(dt);
      return;
    }

    if (this.mode === 'title' || this.mode === 'gameover') {
      this.updateBalloons(simDt);
      this.updateCameraTarget(dt);
      return;
    }

    // Continuous keyboard aiming for active human archer (Jagu OR Poonam in 2P!)
    const activeHuman = this.getCurrentHumanTurnFighter();
    if (activeHuman) {
      let changed = false;
      if (this.keysHeld.has('ArrowUp') || this.keysHeld.has('KeyW')) {
        activeHuman.aimAngle = Math.min(1.32, activeHuman.aimAngle + dt * 0.95);
        changed = true;
      }
      if (this.keysHeld.has('ArrowDown') || this.keysHeld.has('KeyS')) {
        activeHuman.aimAngle = Math.max(-0.08, activeHuman.aimAngle - dt * 0.95);
        changed = true;
      }
      if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD')) {
        activeHuman.aimPower = Math.min(1.0, activeHuman.aimPower + dt * 0.65);
        changed = true;
      }
      if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA')) {
        activeHuman.aimPower = Math.max(0.18, activeHuman.aimPower - dt * 0.65);
        changed = true;
      }
      if (changed) {
        this.keyboardAimTimer = 0.45;
        activeHuman.expression = 'aim';
        if (this.matchMode === 'online' && this.aimThrottle(performance.now())) {
          this.callbacks.onOnlineSend?.({
            type: 'aim',
            shooter: activeHuman.id,
            angleRad: activeHuman.aimAngle,
            power: activeHuman.aimPower,
          });
        }
        this.dirtyHud = true;
      }
    }

    // Fixed-step physics accumulator (smoothly slowed during headshot / KO dramatic zoom!)
    this.accumulator += simDt;
    while (this.accumulator >= FIXED_DT) {
      this.stepSimulation(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    stepArenaHazards(this.hazards, simDt);
    this.updateBalloons(simDt);
    this.parachuteCrates = stepParachuteCrates(this.parachuteCrates, this.wind, this.arena, simDt);
    this.updateCameraTarget(dt);
  }

  private stepSimulation(dt: number): void {
    // 1. Update live arrows
    let anyActive = false;
    for (const arrow of this.arrows) {
      if (arrow.stuck) {
        if (arrow.stuckTarget === 'ground' || arrow.stuckTarget === 'obstacle') {
          arrow.stuckTimer -= dt;
        } else if (arrow.stuckTarget === 'jagu' || arrow.stuckTarget === 'poonam') {
          const host = arrow.stuckTarget === 'jagu' ? this.jagu : this.poonam;
          const { baseX, pivotY, rotation } = this.getFighterTransform(host);
          if (Math.abs(rotation) > 0.001) {
            const rot = transformStuckArrowOffset(arrow.stuckOffsetX, arrow.stuckOffsetY, rotation);
            arrow.x = baseX + rot.x;
            arrow.y = pivotY + rot.y;
            arrow.angle = (arrow.stuckBaseAngle ?? arrow.angle) + rotation;
          } else {
            arrow.x = baseX + arrow.stuckOffsetX;
            arrow.y = pivotY + arrow.stuckOffsetY;
            arrow.angle = arrow.stuckBaseAngle ?? arrow.angle;
          }
        }
        continue;
      }

      if (!arrow.active) continue;
      anyActive = true;
      arrow.age += dt;

      const prevX = arrow.x;
      const prevY = arrow.y;
      const subSteps = 2;
      const subDt = dt / subSteps;
      let nextState = { x: arrow.x, y: arrow.y, vx: arrow.vx, vy: arrow.vy, angle: arrow.angle };
      const weatherMeta = WEATHER_MODES[this.weather];
      const gust = this.weather !== 'calm' ? Math.sin(arrow.age * 6.5) * weatherMeta.gustMultiplier * 5.0 : 0;
      const effectiveWind = this.wind + gust;
      for (let s = 0; s < subSteps; s++) {
        nextState = stepArrowPhysics(nextState, effectiveWind, arrow.kind, subDt);
      }

      arrow.x = nextState.x;
      arrow.y = nextState.y;
      arrow.vx = nextState.vx;
      arrow.vy = nextState.vy;
      arrow.angle = nextState.angle;

      // Record lush feathered glowing arrow streak history
      arrow.trail.push({ x: arrow.x, y: arrow.y });
      const maxTrail = arrow.kind === 'fire' ? 26 : arrow.kind === 'normal' ? 16 : 21;
      if (arrow.trail.length > maxTrail) {
        arrow.trail.shift();
      }

      // Interactive arena hazard physics: Neon Volcano lava geysers & Desert Dunes mini tornado
      if (this.hazards.geysers.length > 0) {
        const geyserHit = checkArrowGeyserInteraction(
          prevX,
          prevY,
          arrow.x,
          arrow.y,
          arrow,
          this.hazards.geysers
        );
        if (geyserHit.hit && geyserHit.geyser) {
          igniteArrowFromGeyser(arrow, geyserHit.geyser.id);
          this.sfx.playGeyserIgnite();
          this.spawnBurst(geyserHit.impactX, geyserHit.impactY, 18, 'spark', '#FDBA74', 240, -180);
          this.spawnBurst(geyserHit.impactX, geyserHit.impactY, 10, 'spark', '#F97316', 180, -210);
          this.spawnFloatingText(
            geyserHit.impactX,
            geyserHit.impactY - 26,
            'IGNITED! 🔥',
            `+${GEYSER_IGNITE_BONUS_DAMAGE} FIRE`,
            '#FB923C',
            1.18,
            1.15
          );
        }
      }

      if (this.hazards.tornado) {
        const tornadoRes = applyTornadoInfluence(arrow, this.hazards.tornado, dt);
        if (tornadoRes.justEntered) {
          this.sfx.playWindGust();
          this.spawnBurst(arrow.x, arrow.y, 12, 'dot', '#FDE68A', 140, -120);
          this.spawnFloatingText(
            arrow.x,
            arrow.y - 28,
            'SWIRLED!',
            'SAND TORNADO',
            '#FCD34D',
            1.02,
            0.95
          );
        } else if (tornadoRes.inside && Math.random() < 0.45) {
          this.spawnParticle({
            kind: 'dot',
            x: arrow.x + (Math.random() - 0.5) * 16,
            y: arrow.y + (Math.random() - 0.5) * 16,
            vx: (Math.random() - 0.5) * 90,
            vy: -90 - Math.random() * 80,
            size: 2.8 + Math.random() * 2.2,
            rotation: 0,
            vRot: 0,
            color: '#FCD34D',
            alpha: 0.72,
            life: 0.28 + Math.random() * 0.2,
            maxLife: 0.48,
            gravity: -20,
          });
        }
      }

      // Drifting aura sparks matching active power-up arrow (or geyser-ignited arrow) during flight
      if (arrow.kind !== 'normal' || arrow.ignitedByGeyser) {
        const visualKind = arrow.ignitedByGeyser ? 'fire' : arrow.kind;
        const pal = getArrowTrailPalette(visualKind);
        const chance = visualKind === 'fire' ? 0.82 : 0.42;
        if (Math.random() < chance) {
          this.spawnParticle({
            kind: 'spark',
            x: arrow.x - Math.cos(arrow.angle) * 12 + (Math.random() - 0.5) * 6,
            y: arrow.y - Math.sin(arrow.angle) * 12 + (Math.random() - 0.5) * 6,
            vx: -arrow.vx * 0.08 + (Math.random() - 0.5) * 68,
            vy: -arrow.vy * 0.05 - 16 - Math.random() * 44,
            size: (visualKind === 'fire' ? 3.4 : 2.6) + Math.random() * 2.6,
            rotation: arrow.angle,
            vRot: 0,
            color: visualKind === 'fire' && Math.random() < 0.5 ? '#F97316' : pal.sparkColor,
            alpha: 0.92,
            life: 0.34 + Math.random() * 0.28,
            maxLife: 0.62,
            gravity: visualKind === 'fire' ? -38 : 40,
          });
        }
      }

      // Check floating gift balloons
      for (const b of this.balloons) {
        if (!b.alive) continue;
        if (checkArrowHitBalloon(prevX, prevY, arrow.x, arrow.y, b.x, b.y, b.radius)) {
          this.handleBalloonPop(b, arrow.owner);
        }
      }

      // Check drifting parachute power-up crates
      if (this.parachuteCrates.length > 0) {
        const crateDropHit = checkArrowHitParachuteCrate(
          prevX,
          prevY,
          arrow.x,
          arrow.y,
          this.parachuteCrates
        );
        if (crateDropHit.hit && crateDropHit.crate) {
          this.handleParachuteCrateHit(crateDropHit.crate, arrow.owner);
        }
      }

      // Check opponent fighter collision
      const target = arrow.owner === 'jagu' ? this.poonam : this.jagu;
      const shooter = arrow.owner === 'jagu' ? this.jagu : this.poonam;
      const hit = checkArrowHitFighter(prevX, prevY, arrow.x, arrow.y, target, arrow.kind);

      if (hit.hit && hit.zone !== 'none') {
        const bodyPart: BodyHitPart =
          hit.bodyPart ?? classifyBodyHitPart(target, hit.zone, hit.impactX, hit.impactY);
        arrow.active = false;
        arrow.stuck = true;
        arrow.stuckTarget = target.id;
        arrow.stuckTimer = 999; // Stay visibly lodged in body/head throughout the match!
        arrow.stuckZone = hit.zone;
        arrow.stuckBodyPart = bodyPart;
        arrow.x = hit.impactX;
        arrow.y = hit.impactY;
        // Store offset relative to target's ground pivot inverse-rotated so arrows track perfectly during tumble & recovery
        const targetTf = this.getFighterTransform(target);
        const rel = transformStuckArrowOffset(
          hit.impactX - targetTf.baseX,
          hit.impactY - targetTf.pivotY,
          -targetTf.rotation
        );
        arrow.stuckOffsetX = rel.x;
        arrow.stuckOffsetY = rel.y;
        arrow.stuckBaseAngle = arrow.angle - targetTf.rotation;
        this.lastImpactPoint = { x: hit.impactX, y: hit.impactY };
        this.resolveFighterHit(shooter, target, arrow, hit.zone, bodyPart, hit.damage, hit.burnBonus);
        continue;
      }

      // Close-call proximity check (<= 80px of head or torso without hitting, once per arrow)
      if (target.hp > 0 && arrow.active) {
        const tf = this.getFighterTransform(target);
        const headY = tf.pivotY + FIGHTER_HEAD_CENTER_Y;
        const torsoY = tf.pivotY + FIGHTER_TORSO_CENTER_Y;
        const movingTowardTarget =
          (arrow.vx > 0 && arrow.x < tf.baseX) || (arrow.vx < 0 && arrow.x > tf.baseX);
        const speed = Math.hypot(arrow.vx, arrow.vy) || 1;
        const perpHeadDist =
          Math.abs(arrow.vx * (headY - arrow.y) - arrow.vy * (tf.baseX - arrow.x)) / speed;
        const directHitIncoming =
          movingTowardTarget &&
          perpHeadDist < 34 &&
          arrow.y > headY - 90 &&
          arrow.y < tf.pivotY + 20;

        if (!directHitIncoming) {
          const nearMissed = this.expressionSystem.checkAndTriggerNearMiss(target.id, {
            arrowId: arrow.id,
            prevX,
            prevY,
            currX: arrow.x,
            currY: arrow.y,
            headX: tf.baseX,
            headY,
            torsoX: tf.baseX,
            torsoY,
            radius: NEAR_MISS_RADIUS_PX,
          });
          if (nearMissed) {
            this.spawnFloatingText(
              tf.baseX,
              tf.pivotY - 248,
              'CLOSE CALL!',
              undefined,
              '#38BDF8',
              1.12,
              1.15
            );
          }
        }
      }

      // Check breakable wooden crates (Bright Rooftop)
      if (this.hazards.crates.length > 0) {
        const crateHit = checkArrowHitCrate(prevX, prevY, arrow.x, arrow.y, this.hazards.crates);
        if (crateHit.hit && crateHit.crate) {
          const pieces = shatterWoodCrate(crateHit.crate, arrow.vx, arrow.vy);
          this.hazards.crateDebris.push(...pieces);
          arrow.x = crateHit.impactX;
          arrow.y = crateHit.impactY;
          arrow.active = false;
          arrow.stuck = true;
          arrow.stuckTarget = 'ground';
          arrow.stuckTimer = 0.7;
          this.lastImpactPoint = { x: crateHit.impactX, y: crateHit.impactY };
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.34);
          this.sfx.playWoodBreak();
          this.spawnBurst(crateHit.impactX, crateHit.impactY, 12, 'smoke', '#D9B382', 120, -60);
          this.spawnBurst(crateHit.impactX, crateHit.impactY, 10, 'dot', '#9C6231', 165, -140);
          this.spawnFloatingText(
            crateHit.impactX,
            crateHit.impactY - 26,
            'SMASH!',
            'CRATE BROKEN',
            '#FDE68A',
            1.12,
            0.95
          );
          if (arrow.kind === 'fire' || arrow.ignitedByGeyser) {
            this.spawnBurst(crateHit.impactX, crateHit.impactY, 14, 'spark', '#F97316', 200, -140);
          }
          continue;
        }
      }

      // Check arena obstacle collision (Canyon pillar / Fortress watch wall)
      if (this.obstacles.length) {
        const obsHit = checkArrowHitObstacle(prevX, prevY, arrow.x, arrow.y, this.obstacles);
        if (obsHit.hit) {
          arrow.x = obsHit.impactX;
          arrow.y = obsHit.impactY;
          arrow.active = false;
          arrow.stuck = true;
          arrow.stuckTarget = 'obstacle';
          arrow.stuckTimer = 14;
          this.lastImpactPoint = { x: obsHit.impactX, y: obsHit.impactY };
          this.sfx.playStoneClank();
          this.spawnParticle({
            kind: 'shockwave',
            x: obsHit.impactX,
            y: obsHit.impactY,
            vx: 0,
            vy: 0,
            size: arrow.kind === 'heavy' ? 68 : 48,
            rotation: 1, // radial aerial/wall ring
            vRot: 0,
            color: arrow.kind === 'fire' ? '#FDBA74' : '#E7E5E4',
            alpha: 0.9,
            life: 0.36,
            maxLife: 0.36,
            gravity: 0,
          });
          this.spawnBurst(obsHit.impactX, obsHit.impactY, 9, 'dot', '#D6B898', 110, -70);
          this.spawnBurst(obsHit.impactX, obsHit.impactY, 10, 'spark', '#FEF08A', 175, -100);
          if (arrow.kind === 'fire') {
            this.spawnBurst(obsHit.impactX, obsHit.impactY, 12, 'spark', '#F97316', 180, -110);
          }
          continue;
        }
      }

      // Check terrain collision
      const groundY = getTerrainHeight(arrow.x, this.arena);
      if (arrow.y >= groundY) {
        arrow.y = groundY;
        arrow.active = false;
        arrow.stuck = true;
        arrow.stuckTarget = 'ground';
        arrow.stuckTimer = 12;
        this.lastImpactPoint = { x: arrow.x, y: groundY };
        this.sfx.playGroundThud(arrow.kind === 'heavy');
        const isBigGround = arrow.kind === 'heavy' || arrow.kind === 'fire';
        this.spawnParticle({
          kind: 'shockwave',
          x: arrow.x,
          y: groundY + 2,
          vx: 0,
          vy: 0,
          size: arrow.kind === 'heavy' ? 118 : arrow.kind === 'fire' ? 96 : 64,
          rotation: 0, // flattened ground dust ring
          vRot: 0,
          color: arrow.kind === 'fire' ? '#FDBA74' : '#FDE6C4',
          alpha: 0.92,
          life: isBigGround ? 0.54 : 0.4,
          maxLife: isBigGround ? 0.54 : 0.4,
          gravity: 0,
        });
        this.spawnBurst(arrow.x, groundY, arrow.kind === 'heavy' ? 14 : 8, 'dot', '#C89B6B', 115, -95);
        this.spawnBurst(arrow.x, groundY - 2, isBigGround ? 12 : 6, 'smoke', '#E7D3B7', 85, -45);
        if (arrow.kind === 'fire') {
          this.scorchMarks.push({ x: arrow.x, y: groundY, radius: 28, alpha: 0.9 });
          this.spawnBurst(arrow.x, groundY - 4, 18, 'spark', '#F97316', 190, -155);
        } else if (arrow.kind === 'heavy') {
          this.spawnBurst(arrow.x, groundY - 4, 12, 'spark', '#E9D5FF', 160, -135);
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.35);
        }
        continue;
      }

      // Check out-of-bounds (expanded for 40m duel + high lobs + knocked-back fighters)
      if (arrow.x < -900 || arrow.x > WORLD_WIDTH + 900 || arrow.y > 1200 || arrow.age > 14) {
        arrow.active = false;
        if (!this.lastImpactPoint) {
          this.lastImpactPoint = {
            x: Math.max(120, Math.min(WORLD_WIDTH - 120, arrow.x)),
            y: Math.max(260, Math.min(620, arrow.y)),
          };
        }
        continue;
      }

      // Read-only lethal approach lookahead: smoothly engage dramatic slow-mo finisher on fatal trajectories
      if (
        arrow.active &&
        this.turnPhase === 'flight' &&
        !this.finisherActive &&
        target.hp > 0
      ) {
        const activeShooterStreak = shooter.id === 'jagu' ? this.jaguStreak : this.poonamStreak;
        const predictedStreak = this.turnStreakUpdated ? activeShooterStreak : activeShooterStreak + 1;
        const defenderHasShield = target.id === 'jagu' ? this.jaguShield : this.poonamShield;
        const damageBuffMultiplier =
          (this.turnDoubleDmgActive ? PARACHUTE_DOUBLE_DMG_MULTIPLIER : 1) *
          (defenderHasShield ? PARACHUTE_SHIELD_MULTIPLIER : 1);
        const prediction = predictLethalProjectileApproach({
          arrow,
          target,
          wind: this.wind,
          arena: this.arena,
          obstacles: this.obstacles,
          weaponDamageMultiplier: this.weaponDamageMultiplier,
          comboMultiplier: getComboStreakBonus(predictedStreak).multiplier,
          damageBuffMultiplier,
        });
        if (prediction.isLethal) {
          this.finisherActive = true;
          this.finisherArrowId = arrow.id;
          this.finisherTargetId = target.id;
          this.finisherImpactPoint = { x: prediction.impactX, y: prediction.impactY };
        }
      }
    }

    // Prune faded ground arrows (keep max 12 stuck arrows for tidy scene)
    this.arrows = this.arrows.filter((a) => a.active || (a.stuck && a.stuckTimer > 0));
    if (this.arrows.length > 18) {
      this.arrows = this.arrows.slice(-18);
    }

    // 2. Strict Turn-Based State Machine:
    // PlayerAiming -> ProjectileInFlight -> ImpactAndDamage -> SwitchTurn -> PlayerAiming (or GameOver)
    if (this.turnPhase === 'flight' && !anyActive) {
      this.handleFlightComplete();
    } else if (this.turnPhase === 'impact_pause') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        const ragdollStillActive = this.ragdollController.isAnyNonKoActive(
          this.jagu.hp,
          this.poonam.hp
        );
        // Wait for RAGDOLL_FALLING bounce, 600ms settle check & 650ms ease-out cubic RECOVERING animation
        if (ragdollStillActive && this.phaseTimer > -5.0) {
          return;
        }
        this.beginSwitchTurn();
      }
    } else if (this.turnPhase === 'switch_turn') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.completeSwitchTurn();
      }
    } else if (this.matchMode === 'vs_ai' && this.turnPhase === 'poonam_think') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.prepareBotShot();
        this.turnPhase = 'poonam_aim';
        this.phaseTimer = 0.95; // readable windup telegraph
        this.poonam.expression = 'aim';
        this.lastBanner = 'Nova is aiming...';
        this.pushHudSnapshot(true);
      }
    } else if (this.matchMode === 'vs_ai' && this.turnPhase === 'poonam_aim') {
      this.phaseTimer -= dt;
      const t = 1 - Math.max(0, this.phaseTimer / 0.95);
      this.poonam.aimAngle += (this.botTargetAngle - this.poonam.aimAngle) * Math.min(1, dt * 6);
      this.poonam.aimPower = 0.22 + (this.botTargetPower - 0.22) * Math.min(1, t * 1.15);
      if (this.phaseTimer <= 0) {
        this.poonam.aimAngle = this.botTargetAngle;
        this.poonam.aimPower = this.botTargetPower;
        this.activeShooter = 'poonam';
        this.stats.poonamShots += 1;
        this.turnHitLanded = false;
        this.turnHeadshot = false;
        this.turnDamageTotal = 0;
        this.turnBalloonPopped = false;
        this.turnStreakUpdated = false;
        this.turnComboMultiplier = 1;
        this.turnDoubleDmgActive = this.consumeDoubleDmgFor('poonam');
        this.lastImpactPoint = null;
        this.launchVolley(this.poonam, this.botChosenArrow);
        this.turnPhase = 'flight';
        this.transitionFlowState('ProjectileInFlight');
        this.lastBanner = 'Incoming!';
        this.pushHudSnapshot(true);
      }
    } else if (this.turnPhase === 'ko_outro') {
      if (!this.fatalitySystem.isFatalityOutroActive()) {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.finishMatch();
        }
      }
    }
  }

  private resolveFighterHit(
    shooter: FighterState,
    target: FighterState,
    arrow: ArrowEntity,
    zone: 'head' | 'body',
    bodyPart: BodyHitPart,
    damage: number,
    burnBonus: number
  ): void {
    const scaledDamage = applyWeaponDamageMultiplier(damage, this.weaponDamageMultiplier);
    const scaledBurn = burnBonus > 0 ? applyWeaponDamageMultiplier(burnBonus, this.weaponDamageMultiplier) : 0;
    let isNewStreakStep = false;
    if (!this.turnStreakUpdated) {
      this.turnStreakUpdated = true;
      isNewStreakStep = true;
      if (shooter.id === 'jagu') {
        this.jaguStreak += 1;
      } else {
        this.poonamStreak += 1;
      }
      const nextStreak = shooter.id === 'jagu' ? this.jaguStreak : this.poonamStreak;
      this.turnComboMultiplier = getComboStreakBonus(nextStreak).multiplier;
    }
    const activeStreak = shooter.id === 'jagu' ? this.jaguStreak : this.poonamStreak;
    const comboInfo = getComboStreakBonus(activeStreak);
    const geyserBonus = arrow.ignitedByGeyser ? GEYSER_IGNITE_BONUS_DAMAGE : 0;
    const baseTotal = scaledDamage + scaledBurn + geyserBonus;
    const boostMult = arrow.midAirBoosted ? 1.2 : 1.0;
    const comboTotal = Math.max(1, Math.round(baseTotal * this.turnComboMultiplier * boostMult));
    const defenderShieldActive = target.id === 'jagu' ? this.jaguShield : this.poonamShield;
    const doubleDmgApplied = this.turnDoubleDmgActive;
    const total = computeBuffedDamage(comboTotal, doubleDmgApplied, defenderShieldActive);
    if (defenderShieldActive) {
      if (target.id === 'jagu') this.jaguShield = false;
      else this.poonamShield = false;
      this.spawnBurst(arrow.x, arrow.y, 16, 'spark', '#7DD3FC', 220, -140);
      this.spawnFloatingText(
        target.x + target.knockOffset,
        Math.min(target.y - 160, arrow.y - 68),
        'SHIELDED!',
        '50% BLOCKED',
        '#38BDF8',
        1.12,
        1.25
      );
    }
    if (doubleDmgApplied) {
      this.spawnBurst(arrow.x, arrow.y, 14, 'spark', '#FEF08A', 240, -170);
    }
    const isHead = zone === 'head';
    const isHeavy = arrow.kind === 'heavy';
    const isFire = arrow.kind === 'fire' || Boolean(arrow.ignitedByGeyser);

    target.hp = applyDamage(target.hp, total);
    target.ghostHoldTimer = GHOST_HP_HOLD_SECONDS;
    target.hitFlash = 0.14;
    target.expression = 'hurt';
    target.expressionTimer = 1.2;
    this.expressionSystem.triggerPain(target.id);
    target.emote = '😈';
    target.emoteTimer = 1.2;
    target.squashX = 1.3;
    target.squashY = 0.72;
    target.squashVelX = 1.8;
    target.squashVelY = -2.2;

    shooter.expression = isHead ? 'laugh' : 'happy';
    shooter.expressionTimer = 1.4;
    shooter.emote = '😁';
    shooter.emoteTimer = 1.2;
    shooter.squashX = 0.92;
    shooter.squashY = 1.1;
    shooter.squashVelX = 0.4;
    shooter.squashVelY = -0.5;

    this.turnHitLanded = true;
    if (isHead) this.turnHeadshot = true;
    this.turnDamageTotal += total;

    if (shooter.id === 'jagu') {
      if (!arrow.hasDealtDamage) {
        arrow.hasDealtDamage = true;
        this.stats.jaguHits += 1;
      }
      if (isHead) this.stats.jaguHeadshots += 1;
      this.stats.jaguDamageDealt += total;
      this.stats.jaguMaxHit = Math.max(this.stats.jaguMaxHit, total);
    } else {
      if (!arrow.hasDealtDamage) {
        arrow.hasDealtDamage = true;
        this.stats.poonamHits += 1;
      }
      if (isHead) this.stats.poonamHeadshots += 1;
      this.stats.poonamDamageDealt += total;
    }

    const isWinningHit = target.hp <= 0;
    const isBonusFatalityHit =
      this.fatalitySystem.isFinishHimActive() &&
      target.id === this.fatalitySystem.getVictimId();
    const deferToFinishHim =
      this.matchMode !== 'online' &&
      this.fatalitySystem.getPhase() === 'NORMAL' &&
      isWinningHit;
    if (isBonusFatalityHit) {
      this.fatalitySystem.triggerFatalityHit();
    }
    const showFatalityFx =
      isBonusFatalityHit || (isWinningHit && this.matchMode === 'online');
    const juice = getDramaticHitEffect({
      isHead,
      isWinningHit: showFatalityFx,
      isHeavy,
    });

    if (this.activeShotRecord && this.activeShotRecord.shooterId === shooter.id) {
      const candidate: BestShotRecord = {
        shooterId: this.activeShotRecord.shooterId,
        targetId: target.id,
        startX: this.activeShotRecord.startX,
        startY: this.activeShotRecord.startY,
        targetX: this.activeShotRecord.targetX,
        targetY: this.activeShotRecord.targetY,
        facing: this.activeShotRecord.facing,
        aimAngle: this.activeShotRecord.aimAngle,
        aimPower: this.activeShotRecord.aimPower,
        wind: this.activeShotRecord.wind,
        kind: this.activeShotRecord.kind,
        weaponName: this.activeShotRecord.weaponName,
        arrowOrigin: { ...this.activeShotRecord.arrowOrigin },
        vx: this.activeShotRecord.vx,
        vy: this.activeShotRecord.vy,
        impactX: arrow.x,
        impactY: arrow.y,
        zone,
        bodyPart,
        damage: total,
        isKo: isWinningHit,
        isHeadshot: isHead,
        cameraPath: [
          ...this.activeShotRecord.cameraPath,
          { t: arrow.age, x: this.camera.x, y: this.camera.y, zoom: this.camera.zoom },
        ],
        flightDuration: Math.max(0.25, arrow.age),
      };
      if (shouldReplaceBestShot(this.bestShot, candidate)) {
        this.bestShot = candidate;
      }
    }

    // During FINISH_HIM trigger hit, keep victim standing dizzy on their feet; otherwise trigger RagdollController tumble!
    if (deferToFinishHim) {
      this.ragdollController.reset(target.id, target.x, target.y);
      target.knockOffset = 0;
      target.knockVel = 0;
      target.ragdollVy = 0;
      target.ragdollY = 0;
      target.ragdollAngVel = 0;
      target.ragdollTimer = 0;
      target.ragdollSettleTimer = 0;
      target.ragdollRecovering = false;
      target.ragdollLimbSwing = 0;
      target.ragdollActive = false;
    } else {
      const rt = this.ragdollController.triggerHit({
        fighterId: target.id,
        x: target.x,
        groundY: target.y,
        arrowVx: arrow.vx,
        arrowVy: arrow.vy,
        shooterFacing: shooter.facing,
        bodyPart,
        isHead,
        isHeavy,
        isKo: showFatalityFx,
        knockbackMultiplier: this.weaponKnockbackMultiplier,
      });
      target.knockOffset = 0;
      target.knockVel = rt.vx;
      target.ragdollVy = rt.vy;
      target.ragdollY = rt.airOffsetY;
      target.ragdollAngVel = rt.angularVelocity;
      target.ragdollTimer = 0;
      target.ragdollSettleTimer = 0;
      target.ragdollRecovering = false;
      target.ragdollLimbSwing = 0;
      target.ragdollActive = true;
    }

    const dirX = Math.cos(arrow.angle) * target.facing;
    const dirY = Math.sin(arrow.angle);

    // Save exact local hit offset on the hit part so the localized exposed bone tear cutout
    // and continuous crimson blood dripping track the fighter accurately
    const stainLocal = this.toFighterLocal(target, arrow.x, arrow.y);
    this.bloodSystem.addBodyStain({
      fighterId: target.id,
      localX: stainLocal.localX,
      localY: stainLocal.localY,
      targetRadius: showFatalityFx ? 15 : isHead ? 12 : isHeavy ? 10.5 : 8,
      angle: Math.atan2(dirY, dirX),
      isWound: true,
    });
    this.woundRenderer.addWound({
      fighterId: target.id,
      bodyPart,
      localX: stainLocal.localX,
      localY: stainLocal.localY,
      angle: Math.atan2(dirY, dirX),
      isHeadshot: isHead,
      isFatality: showFatalityFx,
      isHeavy,
    });

    // Trigger 3.0s arcing Fatality blood fountain on bonus fatality hit (2.5s online fallback)
    if (showFatalityFx) {
      this.bloodSystem.startFatalityFountain({
        fighterId: target.id,
        localX: stainLocal.localX,
        localY: stainLocal.localY,
        facing: shooter.facing,
        duration: isBonusFatalityHit ? FATALITY_FOUNTAIN_SEC : FATALITY_FOUNTAIN_DURATION,
      });
    }

    if (showFatalityFx) {
      this.finisherActive = false;
      this.finisherArrowId = null;
      this.finisherHeavyShake = true;
      this.finisherVignette = Math.max(this.finisherVignette, 0.92);
      if (isBonusFatalityHit) {
        target.expression = 'ko';
        target.expressionTimer = 99;
        target.koVel = 3.2;
        this.expressionSystem.triggerDefeat(target.id);
        shooter.expression = 'victory';
        shooter.expressionTimer = 99;
        this.expressionSystem.triggerVictory(shooter.id);
      } else {
        this.spawnFloatingText(
          target.x + target.knockOffset,
          Math.min(target.y - 210, arrow.y - 108),
          'FATALITY!',
          isHead ? 'CRITICAL HEADSHOT KO' : 'FINISHING BLOW',
          '#FF2E54',
          1.56,
          2.15
        );
      }
    }

    this.hitstopTimer = Math.max(
      this.hitstopTimer,
      isBonusFatalityHit
        ? FATALITY_HITSTOP_SEC
        : showFatalityFx || isHead
        ? Math.max(0.052, juice.hitstopSec)
        : juice.hitstopSec
    );
    const damageShake = Math.min(1, 0.22 + total / 78);
    this.shakeTrauma = Math.min(
      1,
      Math.max(
        this.shakeTrauma,
        isBonusFatalityHit || isHead ? 1.0 : Math.max(damageShake, juice.shakeBoost)
      )
    );
    if (isHead || isBonusFatalityHit) {
      this.goldenFlashAlpha = Math.max(this.goldenFlashAlpha, isBonusFatalityHit ? 0.85 : 0.65);
    }

    // Brief slow-motion, zoom focus onto the exact hit bone, and screen shake for ALL hits (strongest on fatality!)
    if (isBonusFatalityHit) {
      this.slowMoTimer = Math.max(this.slowMoTimer, 1.0);
      this.slowMoTotal = Math.max(this.slowMoTotal, 1.0);
      this.slowMoPeakScale = Math.min(this.slowMoPeakScale, 0.24);
      this.dramaticZoomTimer = Math.max(this.dramaticZoomTimer, 2.3);
      this.dramaticZoomTotal = Math.max(this.dramaticZoomTotal, 2.3);
      this.dramaticZoomBoost = Math.max(this.dramaticZoomBoost, 0.72);
      this.dramaticZoomTarget = { x: arrow.x, y: arrow.y };
      this.dramaticZoomFighter = target.id;
    } else {
      if (juice.slowMoSec > 0) {
        this.slowMoTimer = Math.max(this.slowMoTimer, juice.slowMoSec);
        this.slowMoTotal = Math.max(this.slowMoTotal, juice.slowMoSec);
        this.slowMoPeakScale = Math.min(this.slowMoPeakScale, juice.slowMoScale);
      }
      if (juice.zoomSec > 0) {
        this.dramaticZoomTimer = Math.max(this.dramaticZoomTimer, juice.zoomSec);
        this.dramaticZoomTotal = Math.max(this.dramaticZoomTotal, juice.zoomSec);
        this.dramaticZoomBoost = Math.max(this.dramaticZoomBoost, juice.zoomBoost);
        this.dramaticZoomTarget = {
          x: arrow.x,
          y: arrow.y,
        };
        this.dramaticZoomFighter = target.id;
      }
    }
    if (juice.flashAlpha > 0) {
      this.dramaticFlashAlpha = Math.max(this.dramaticFlashAlpha, juice.flashAlpha);
    }

    this.sfx.playHit(isHead, isHeavy, isFire);

    this.lastHitVoiceTimeMs = performance.now();
    if (shooter.id === 'jagu') {
      if (juice.active) {
        this.spawnSpeechBubble(
          'poonam',
          juice.comicLabel,
          isWinningHit ? 2.8 : 2.35,
          juice.style,
          this.voiceSettings.poonamHitLine
        );
      } else {
        this.spawnSpeechBubble('poonam', this.voiceSettings.poonamHitLine, 2.35);
      }
      if (this.sfx.hasCustomVoiceClip(this.p1CharId, 'hit')) {
        this.sfx.playCharacterVoice(this.p1CharId, 'hit', { delayMs: 85 });
      } else {
        this.sfx.playPoonamVoice();
      }
    } else {
      if (juice.active) {
        this.spawnSpeechBubble(
          'jagu',
          juice.comicLabel,
          isWinningHit ? 2.8 : 2.35,
          juice.style,
          this.voiceSettings.jaguHitLine
        );
      } else {
        this.spawnSpeechBubble('jagu', this.voiceSettings.jaguHitLine, 2.35);
      }
      if (this.sfx.hasCustomVoiceClip(this.p2CharId, 'hit')) {
        this.sfx.playCharacterVoice(this.p2CharId, 'hit', { delayMs: 85 });
      } else {
        this.sfx.playJaguVoice();
      }
    }

    // Modular BloodSystem directional impact burst aligned with projectile velocity vector (25–40 droplets)
    this.bloodSystem.spawnImpactBurst({
      x: arrow.x,
      y: arrow.y,
      vx: arrow.vx,
      vy: arrow.vy,
      isHead,
      isKo: isWinningHit,
      isHeavy,
    });

    // Multi-layer Bowmasters-style comic impact FX (Starburst golden flash ring, electric blue plasma ring, and fiery thermal blast ring)
    const impactScale = isWinningHit ? 1.6 : isHead ? 1.35 : 1.0;
    
    // 1. Golden Starburst flash ring
    this.spawnParticle({
      kind: 'shockwave',
      x: arrow.x,
      y: arrow.y,
      vx: 0,
      vy: 0,
      size: 140 * impactScale,
      rotation: 1, // radial ring
      vRot: 0,
      color: '#FEF08A',
      alpha: 0.98,
      life: 0.52,
      maxLife: 0.52,
      gravity: 0,
    });

    // 2. Electric Blue plasma shock ring
    this.spawnParticle({
      kind: 'shockwave',
      x: arrow.x,
      y: arrow.y,
      vx: 0,
      vy: 0,
      size: 105 * impactScale,
      rotation: 1,
      vRot: 0,
      color: '#38BDF8',
      alpha: 0.92,
      life: 0.42,
      maxLife: 0.42,
      gravity: 0,
    });

    // 3. Fiery Thermal explosion ring
    this.spawnParticle({
      kind: 'shockwave',
      x: arrow.x,
      y: arrow.y,
      vx: 0,
      vy: 0,
      size: 72 * impactScale,
      rotation: 1,
      vRot: 0,
      color: isFire ? '#EF4444' : '#F97316',
      alpha: 0.94,
      life: 0.35,
      maxLife: 0.35,
      gravity: 0,
    });

    const accent = isFire ? '#F97316' : isHead ? '#FACC15' : '#FF5C7C';
    this.spawnBurst(arrow.x, arrow.y, Math.round(juice.burstCount * 0.65), 'spark', accent, 320, -240);
    // Drifting glowing impact sparks radiating from exact entry point on EVERY hit
    this.spawnBurst(
      arrow.x,
      arrow.y,
      isWinningHit ? 32 : isHead ? 22 : 14,
      'spark',
      isFire ? '#FDBA74' : isHead || isWinningHit ? '#FEF08A' : '#FFF8EB',
      isWinningHit ? 350 : 270,
      isWinningHit ? -240 : -180
    );
    if (isHead || isWinningHit) {
      this.spawnBurst(arrow.x, arrow.y, isWinningHit ? 16 : 10, 'feather', '#FFF8EB', 190, -145);
      this.spawnBurst(arrow.x, arrow.y, isWinningHit ? 14 : 8, 'smoke', '#FFFDF7', 130, -85);
    }

    const partLabel =
      isWinningHit
        ? 'K.O.!'
        : isHead
        ? isFire
          ? 'FIERY HEADSHOT (2x)!'
          : 'HEADSHOT (2x)!'
        : bodyPart === 'arm'
        ? 'ARM HIT (0.75x)'
        : bodyPart === 'leg'
        ? 'LEG HIT (0.75x)'
        : isFire
        ? 'BURN BONUS!'
        : 'TORSO HIT (1x)';

    this.spawnFloatingText(
      arrow.x,
      Math.min(target.y - 125, arrow.y - 42),
      `-${total} HP`,
      partLabel,
      isWinningHit ? '#FF4D6D' : isHead ? '#FACC15' : '#FF5C7C',
      isWinningHit ? 1.45 : isHead ? 1.25 : 1.05
    );

    if (isHead && !isWinningHit) {
      this.floatingTexts.push({
        id: this.nextEntityId++,
        text: 'HEADSHOT!',
        subtext: isFire ? 'BLAZING CRITICAL' : 'CRITICAL HIT',
        x: target.x + target.knockOffset,
        y: Math.min(target.y - 178, arrow.y - 84),
        vy: -42,
        scale: 1.38,
        life: 1.55,
        maxLife: 1.55,
        color: '#FACC15',
      });
    }

    if (isNewStreakStep && comboInfo.label) {
      const streakOffsetY = isWinningHit ? 248 : isHead ? 228 : 185;
      this.floatingTexts.push({
        id: this.nextEntityId++,
        text: comboInfo.label,
        subtext: `+${comboInfo.bonusPct}% BONUS DMG`,
        x: target.x + target.knockOffset,
        y: Math.min(target.y - streakOffsetY, arrow.y - (isHead ? 128 : 88)),
        vy: -46,
        scale: activeStreak >= 3 ? 1.46 : 1.34,
        life: 1.85,
        maxLife: 1.85,
        color: comboInfo.color,
      });
    }

    if (isWinningHit) {
      const finisherHeadline = isHead ? 'FINISHER!' : 'KO!';
      this.floatingTexts.push({
        id: this.nextEntityId++,
        text: finisherHeadline,
        subtext: isHead ? 'FATAL HEADSHOT' : 'DECISIVE STRIKE',
        x: target.x + target.knockOffset,
        y: Math.min(target.y - 195, arrow.y - 98),
        vy: -36,
        scale: 1.55,
        life: 2.1,
        maxLife: 2.1,
        color: '#FACC15',
      });
    }

    this.pushHudSnapshot(true);
  }

  private handleBalloonPop(b: BalloonEntity, owner: FighterId): void {
    b.alive = false;
    b.popTimer = 0.28;
    this.sfx.playBalloonPop();
    this.turnBalloonPopped = true;

    const meta = POWERUP_META[b.reward];
    this.spawnBurst(b.x, b.y, 18, 'confetti', meta.accent, 210, -120);

    const fighter = owner === 'jagu' ? this.jagu : this.poonam;
    const stock = this.getStockFor(owner);

    if (owner === 'jagu' || this.matchMode === 'local_2p') {
      if (owner === 'jagu') this.stats.balloonsPopped += 1;
      if (b.reward === 'heal') {
        fighter.hp = applyHeal(fighter.hp, fighter.maxHp, 18);
        this.spawnBurst(fighter.x, fighter.y - 80, 10, 'heart', '#EC4899', 130, -90);
        this.spawnFloatingText(b.x, b.y - 12, '+18 HP!', `${fighter.name.toUpperCase()} BONUS`, '#EC4899', 0.95);
      } else {
        stock[b.reward] = Math.min(5, stock[b.reward] + 1);
        this.spawnFloatingText(b.x, b.y - 12, `+1 ${meta.label.toUpperCase()}`, `${fighter.name.toUpperCase()}!`, meta.accent, 0.95);
      }
      if (this.voiceSettings.banterEnabled && this.matchMode !== 'online') {
        this.callbacks.onBanterEvent({
          event: 'balloon_pop',
          jaguHp: this.jagu.hp,
          poonamHp: this.poonam.hp,
          wind: this.wind,
          round: this.round,
          arena: this.arena,
          matchMode: this.matchMode,
          powerUp: meta.label,
        });
      }
    } else {
      // Smart bots keep balloon rewards inside their real power-up inventory!
      if (b.reward === 'heal') {
        fighter.hp = applyHeal(fighter.hp, fighter.maxHp, 18);
        this.spawnBurst(fighter.x, fighter.y - 80, 10, 'heart', '#EC4899', 130, -90);
        this.spawnFloatingText(b.x, b.y - 12, '+18 HP!', 'POONAM HEALED', '#EC4899', 0.9);
      } else {
        stock[b.reward] = Math.min(5, stock[b.reward] + 1);
        this.spawnFloatingText(b.x, b.y - 12, `+1 ${meta.label.toUpperCase()}`, 'POONAM GOT IT', meta.accent, 0.9);
      }
    }

    this.pushHudSnapshot(true);
  }

  private consumeDoubleDmgFor(owner: FighterId): boolean {
    if (owner === 'jagu' && this.jaguDoubleDmg) {
      this.jaguDoubleDmg = false;
      return true;
    }
    if (owner === 'poonam' && this.poonamDoubleDmg) {
      this.poonamDoubleDmg = false;
      return true;
    }
    return false;
  }

  private maybeSpawnParachuteCrate(): void {
    const aliveCount = this.parachuteCrates.filter((c) => c.alive).length;
    if (aliveCount >= PARACHUTE_MAX_ACTIVE) return;
    const dropX = pickParachuteDropX(this.jagu.x, this.poonam.x);
    const highY = this.arena === 'valley' ? 305 : 220;
    const dropY = Math.max(25, highY - 195);
    const reward = rollParachuteReward();
    this.parachuteCrates.push(createParachuteCrate(this.nextEntityId++, dropX, dropY, reward));
    this.spawnFloatingText(
      dropX,
      dropY + 46,
      'SUPPLY DROP!',
      'SHOOT THE CRATE',
      '#FDE047',
      1.15,
      1.6
    );
  }

  private handleParachuteCrateHit(crate: ParachuteCrateEntity, owner: FighterId): void {
    crate.alive = false;
    crate.shatterTimer = PARACHUTE_SHATTER_SEC;
    this.sfx.playWoodBreak();
    this.sfx.playBalloonPop();

    const meta = PARACHUTE_REWARD_META[crate.reward];
    this.spawnBurst(crate.x, crate.y, 26, 'spark', meta.glow, 290, -180);
    this.spawnBurst(crate.x, crate.y, 16, 'spark', '#FFFFFF', 240, -210);
    this.spawnBurst(crate.x, crate.y, 14, 'confetti', meta.color, 210, -160);
    this.spawnBurst(crate.x, crate.y, 10, 'dot', '#C48141', 165, -135);
    this.shakeTrauma = Math.max(this.shakeTrauma, 0.36);

    const recipient = owner === 'jagu' ? this.jagu : this.poonam;
    let bannerSubtext = meta.subtext;

    if (crate.reward === 'heal') {
      const before = recipient.hp;
      recipient.hp = applyHeal(recipient.hp, recipient.maxHp, PARACHUTE_HEAL_AMOUNT);
      recipient.ghostHp = Math.max(recipient.ghostHp, recipient.hp);
      const gained = Math.round(recipient.hp - before);
      bannerSubtext = gained > 0 ? `${recipient.name.toUpperCase()} HEALED` : `${recipient.name.toUpperCase()} FULL HP`;
      this.sfx.playHeal();
      this.spawnBurst(recipient.x + recipient.knockOffset, recipient.y - 95, 14, 'heart', '#EC4899', 150, -150);
    } else if (crate.reward === 'shield') {
      if (owner === 'jagu') this.jaguShield = true;
      else this.poonamShield = true;
      bannerSubtext = `${recipient.name.toUpperCase()} · 50% BLOCK`;
      this.spawnBurst(recipient.x + recipient.knockOffset, recipient.y - 95, 14, 'spark', '#7DD3FC', 160, -120);
    } else if (crate.reward === 'double_dmg') {
      if (owner === 'jagu') this.jaguDoubleDmg = true;
      else this.poonamDoubleDmg = true;
      bannerSubtext = `${recipient.name.toUpperCase()} · NEXT SHOT`;
      this.spawnBurst(recipient.x + recipient.knockOffset, recipient.y - 95, 14, 'spark', '#FEF08A', 175, -130);
    }

    this.spawnFloatingText(
      crate.x,
      crate.y - 18,
      meta.label,
      bannerSubtext,
      meta.color,
      1.32,
      1.7
    );
    this.lastBanner = `${recipient.name} got ${meta.label}!`;
    this.pushHudSnapshot(true);
  }

  private handleFlightComplete(): void {
    // Reset consecutive hit streak to 0 when the active shooter misses all arrows this turn
    if (!this.turnHitLanded) {
      if (this.activeShooter === 'jagu') {
        this.jaguStreak = 0;
      } else {
        this.poonamStreak = 0;
      }
    }
    const winner = checkWinner(this.jagu.hp, this.poonam.hp);
    if (winner) {
      const loser = winner === 'jagu' ? this.poonam : this.jagu;
      const champ = winner === 'jagu' ? this.jagu : this.poonam;

      // Enter FINISH_HIM bonus shot round instead of ending immediately (vs_ai & local_2p)
      if (this.matchMode !== 'online' && this.fatalitySystem.getPhase() === 'NORMAL') {
        this.fatalitySystem.enterFinishHim(winner, loser.id);
        this.ragdollController.reset(loser.id, loser.x, loser.y);
        loser.knockOffset = 0;
        loser.knockVel = 0;
        loser.ragdollY = 0;
        loser.ragdollVy = 0;
        loser.ragdollAngle = 0;
        loser.ragdollAngVel = 0;
        loser.ragdollActive = false;
        loser.expression = 'idle';
        loser.expressionTimer = 0;
        this.activeShooter = winner;
        this.pendingNextShooter = winner;
        this.selectedArrow = 'normal';
        this.specialAttackAvailable = true;
        this.transitionFlowState('ImpactAndDamage');
        this.transitionFlowState('SwitchTurn');
        this.transitionFlowState('PlayerAiming');
        if (winner === 'jagu') {
          this.jagu.aimPower = 0.55;
          this.jagu.aimAngle = 0.5;
          this.turnPhase = 'jagu_aim';
          this.lastBanner = 'FINISH HIM! 1 free bonus shot!';
        } else {
          this.poonam.aimPower = 0.55;
          this.poonam.aimAngle = 0.5;
          if (this.matchMode === 'local_2p') {
            this.turnPhase = 'poonam_aim';
            this.lastBanner = 'FINISH HIM! Nova gets 1 free bonus shot!';
          } else {
            this.turnPhase = 'poonam_think';
            this.phaseTimer = 0.55;
            this.lastBanner = 'FINISH HIM!';
          }
        }
        this.pushHudSnapshot(true);
        return;
      }

      // Resolve bonus shot outcome: fatality hit waits for FATALITY! stamp timer; miss collapses victim into ragdoll
      if (this.fatalitySystem.isFatalityOutroActive()) {
        this.stats.winner = winner;
        this.turnPhase = 'ko_outro';
        this.transitionFlowState('ImpactAndDamage');
        this.transitionFlowState('GameOver');
        this.phaseTimer = 999; // driven cleanly by FatalitySystem outroCompleted
        this.lastBanner = winner === 'jagu' ? 'FATALITY! Blaze wins!' : 'FATALITY! Nova wins!';
        this.sfx.playVictory();
        this.spawnBurst(champ.x, champ.y - 110, 38, 'confetti', '#FACC15', 280, -260);
        this.pushHudSnapshot(true);
        return;
      }

      if (this.fatalitySystem.isFinishHimActive() && this.fatalitySystem.hasBonusShotFired()) {
        this.fatalitySystem.resolveBonusFlightEnd();
        // Miss handling: collapse dizzy opponent into ragdoll tumble and proceed directly to Victory screen
        this.ragdollController.triggerHit({
          fighterId: loser.id,
          x: loser.x,
          groundY: loser.y,
          arrowVx: champ.facing * 260,
          arrowVy: -180,
          shooterFacing: champ.facing,
          bodyPart: 'torso',
          isHead: false,
          isHeavy: false,
          isKo: true,
          knockbackMultiplier: 1,
        });
        loser.ragdollActive = true;
      }

      this.stats.winner = winner;
      // Trigger cinematic Winning Shot Replay slow-mo focus & floating highlight banner
      this.floatingTexts.push({
        id: this.nextEntityId++,
        text: 'WINNING SHOT REPLAY!',
        subtext: winner === 'jagu' ? 'Blaze K.O. strike' : 'Nova K.O. strike',
        x: (this.jagu.x + this.poonam.x) * 0.5,
        y: Math.min(this.jagu.y, this.poonam.y) - 140,
        vy: -32,
        scale: 1.2,
        life: 2.2,
        maxLife: 2.2,
        color: '#FACC15',
      });
      // Special attack placeholder hook ready for next prompt instructions when health becomes 0
      this.specialAttackAvailable = true;

      loser.expression = 'ko';
      loser.expressionTimer = 99;
      loser.koVel = 3.2;
      this.expressionSystem.triggerDefeat(loser.id);
      champ.expression = 'victory';
      champ.expressionTimer = 99;
      this.expressionSystem.triggerVictory(champ.id);
      champ.emote = '★';
      champ.emoteTimer = 99;
      this.turnPhase = 'ko_outro';
      this.transitionFlowState('ImpactAndDamage');
      this.transitionFlowState('GameOver');
      this.phaseTimer = 1.25; // slightly extended slow-mo replay pause
      this.lastBanner = winner === 'jagu' ? 'Blaze wins!' : 'Nova wins!';
      const iWonOnline =
        this.matchMode === 'online' &&
        ((this.onlineRole === 'host' && winner === 'jagu') ||
          (this.onlineRole === 'guest' && winner === 'poonam'));
      if (winner === 'jagu' && this.matchMode !== 'online') {
        this.sfx.playVictory();
        this.spawnBurst(this.jagu.x, this.jagu.y - 110, 32, 'confetti', '#FACC15', 260, -240);
      } else if (this.matchMode === 'local_2p') {
        this.sfx.playVictory();
        this.spawnBurst(champ.x, champ.y - 110, 32, 'confetti', winner === 'jagu' ? '#FACC15' : '#1D8FA6', 260, -240);
      } else if (iWonOnline) {
        this.sfx.playVictory();
        this.spawnBurst(champ.x, champ.y - 110, 32, 'confetti', winner === 'jagu' ? '#FACC15' : '#1D8FA6', 260, -240);
      } else {
        this.sfx.playDefeat();
      }
      // Play winner's custom hit/victory clip if not already playing from the finishing shot
      const winnerVoiceId = winner === 'jagu' ? this.p1CharId : this.p2CharId;
      if (
        this.sfx.hasCustomVoiceClip(winnerVoiceId, 'hit') &&
        performance.now() - this.lastHitVoiceTimeMs > 1400
      ) {
        this.sfx.playCharacterVoice(winnerVoiceId, 'hit', { delayMs: 120 });
      }
      if (this.voiceSettings.banterEnabled && this.matchMode !== 'online') {
        this.callbacks.onBanterEvent({
          event: winner === 'jagu' ? 'jagu_win' : 'poonam_win',
          jaguHp: this.jagu.hp,
          poonamHp: this.poonam.hp,
          wind: this.wind,
          round: this.round,
          arena: this.arena,
          matchMode: this.matchMode,
        });
      }
      this.pushHudSnapshot(true);
      return;
    }

    // Trigger playful chatbot banter reaction for completed shot (skip AI banter in live Online PvP!)
    if (this.voiceSettings.banterEnabled && this.matchMode !== 'online') {
      if (this.activeShooter === 'jagu') {
        if (this.turnHitLanded) {
          this.callbacks.onBanterEvent({
            event: this.turnHeadshot ? 'jagu_headshot' : 'jagu_hit',
            jaguHp: this.jagu.hp,
            poonamHp: this.poonam.hp,
            wind: this.wind,
            damage: this.turnDamageTotal,
            round: this.round,
            arena: this.arena,
            matchMode: this.matchMode,
          });
        } else if (!this.turnBalloonPopped) {
          this.poonam.expression = 'laugh';
          this.poonam.expressionTimer = 1.1;
          this.callbacks.onBanterEvent({
            event: 'jagu_miss',
            jaguHp: this.jagu.hp,
            poonamHp: this.poonam.hp,
            wind: this.wind,
            round: this.round,
            arena: this.arena,
            matchMode: this.matchMode,
          });
        }
      } else {
        if (this.turnHitLanded) {
          this.callbacks.onBanterEvent({
            event: this.turnHeadshot ? 'poonam_headshot' : 'poonam_hit',
            jaguHp: this.jagu.hp,
            poonamHp: this.poonam.hp,
            wind: this.wind,
            damage: this.turnDamageTotal,
            round: this.round,
            arena: this.arena,
            matchMode: this.matchMode,
          });
        } else {
          this.jagu.expression = 'happy';
          this.jagu.expressionTimer = 0.9;
          this.callbacks.onBanterEvent({
            event: 'poonam_miss',
            jaguHp: this.jagu.hp,
            poonamHp: this.poonam.hp,
            wind: this.wind,
            round: this.round,
            arena: this.arena,
            matchMode: this.matchMode,
          });
        }
      }
    }

    this.turnPhase = 'impact_pause';
    this.transitionFlowState('ImpactAndDamage');
    this.phaseTimer = getImpactHoldDuration(this.turnHitLanded);
    this.pushHudSnapshot(true);
  }

  private beginSwitchTurn(): void {
    // In Online mode, Guest waits for Host's authoritative turn_sync so wind, positions & turns never diverge
    if (this.matchMode === 'online' && this.onlineRole === 'guest') {
      this.turnPhase = 'impact_pause';
      this.phaseTimer = 999; // cleared immediately when Host's turn_sync arrives
      this.selectedArrow = 'normal';
      this.opponentArrowKind = 'normal';
      this.lastBanner =
        this.activeShooter === 'jagu'
          ? 'Your turn (Nova) — next up...'
          : "Opponent's Turn...";
      this.pushHudSnapshot(true);
      return;
    }

    const maxWind = getArenaMeta(this.arena).maxWind;
    this.pendingNextShooter = this.activeShooter === 'jagu' ? 'poonam' : 'jagu';
    this.hazards.turnCounter += 1;
    this.turnsUntilParachute -= 1;
    if (this.turnsUntilParachute <= 0) {
      this.turnsUntilParachute = rollParachuteIntervalTurns();
      this.maybeSpawnParachuteCrate();
    }
    let triggeredGust = false;
    if (this.arena === 'valley' && this.hazards.turnCounter % ROOFTOP_GUST_INTERVAL_TURNS === 0) {
      const gustRoll = rollRooftopGustWind(this.wind, maxWind);
      this.wind = gustRoll.wind;
      this.hazards.gust = gustRoll.gust;
      triggeredGust = true;
      this.sfx.playWindGust();
    }
    if (this.pendingNextShooter === 'jagu') {
      this.round += 1;
      if (!triggeredGust) {
        this.wind = rollWind(this.wind, Math.random, maxWind);
      }
      this.maybeRespawnBalloon();
    }

    this.turnPhase = 'switch_turn';
    this.transitionFlowState('SwitchTurn');
    this.phaseTimer = SWITCH_TURN_DURATION_SECONDS;
    this.selectedArrow = 'normal';
    this.opponentArrowKind = 'normal';
    const gustNote = triggeredGust
      ? ` · Gust ${this.wind >= 0 ? '→' : '←'}!`
      : '';
    this.lastBanner =
      (this.pendingNextShooter === 'jagu'
        ? `Round ${this.round} — Switching to Blaze...`
        : 'Switching to Nova...') + gustNote;
    this.pushHudSnapshot(true);
  }

  private completeSwitchTurn(): void {
    const nextShooter = this.pendingNextShooter;
    this.activeShooter = nextShooter;
    this.transitionFlowState('PlayerAiming');

    if (nextShooter === 'poonam') {
      this.poonam.aimPower = 0.5;
      this.poonam.aimAngle = 0.55;
      if (this.matchMode === 'local_2p') {
        this.turnPhase = 'poonam_aim';
        this.poonam.expression = 'idle';
        this.lastBanner = "Nova's turn (P2) — drag to aim!";
      } else if (this.matchMode === 'online') {
        this.turnPhase = 'poonam_aim';
        this.poonam.expression = 'idle';
        this.lastBanner = "Opponent's Turn...";
      } else {
        this.turnPhase = 'poonam_think';
        this.phaseTimer = 0.45;
        this.lastBanner = `${this.p2DisplayName}'s turn`;
        if (this.aimVoiceCooldown.shouldTrigger(this.p2CharId, performance.now())) {
          this.sfx.playCharacterVoice(this.p2CharId, 'aim');
        }
      }
    } else {
      this.jagu.aimPower = 0.5;
      this.jagu.aimAngle = 0.55;
      this.turnPhase = 'jagu_aim';
      this.jagu.expression = 'idle';
      this.lastBanner =
        this.matchMode === 'local_2p'
          ? `Round ${this.round} — Blaze's turn (P1)!`
          : this.matchMode === 'online'
          ? `Round ${this.round} — Your turn (Blaze)!`
          : `Round ${this.round} — wind shifted!`;
    }

    if (this.matchMode === 'online' && this.onlineRole === 'host') {
      this.callbacks.onOnlineSend?.({
        type: 'turn_sync',
        payload: {
          syncId: this.nextSyncId++,
          round: this.round,
          wind: this.wind,
          turnPhase: this.turnPhase,
          jaguHp: this.jagu.hp,
          poonamHp: this.poonam.hp,
          jaguX: this.jagu.x,
          jaguY: this.jagu.y,
          poonamX: this.poonam.x,
          poonamY: this.poonam.y,
          jaguStock: { ...this.jaguStock },
          poonamStock: { ...this.poonamStock },
          winner: null,
        },
      });
    }

    this.pushHudSnapshot(true);
  }

  private prepareBotShot(): void {
    const decision = decideBotTurn({
      difficulty: this.difficulty,
      bot: this.poonam,
      target: this.jagu,
      stock: this.poonamStock,
      wind: this.wind,
      round: this.round,
      arena: this.arena,
    });

    const diffLabel = BOT_DIFFICULTY_META[this.difficulty].label;

    // 1. Tactical Ladoo heal using bot's real inventory
    if (decision.useHeal && this.poonamStock.heal > 0) {
      this.poonamStock.heal -= 1;
      const before = this.poonam.hp;
      this.poonam.hp = applyHeal(this.poonam.hp, this.poonam.maxHp, 26);
      this.poonam.ghostHp = Math.max(this.poonam.ghostHp, this.poonam.hp);
      const gained = this.poonam.hp - before;
      this.poonam.expression = 'happy';
      this.poonam.expressionTimer = 1.1;
      this.poonam.emote = '♥';
      this.poonam.emoteTimer = 1.1;
      this.poonam.squashX = 1.14;
      this.poonam.squashY = 0.89;
      this.sfx.playHeal();
      this.spawnBurst(this.poonam.x, this.poonam.y - 112, 16, 'heart', '#EC4899', 150, -80);
      this.spawnFloatingText(this.poonam.x, this.poonam.y - 228, `+${gained} HP`, `${diffLabel.toUpperCase()} LADOO`, '#EC4899', 1.0);
      this.lastBanner = `Nova (${diffLabel}) healed +${gained} HP!`;
    }

    // 2. Deduct chosen arrow power-up from bot's real inventory and telegraph it clearly
    let kind: ArrowKind = decision.chosenArrow;
    if (kind !== 'normal') {
      if (this.poonamStock[kind] > 0) {
        this.poonamStock[kind] -= 1;
        const meta = POWERUP_META[kind];
        this.spawnBurst(this.poonam.x, this.poonam.y - 132, 12, 'spark', meta.accent, 120, -45);
        this.spawnFloatingText(
          this.poonam.x,
          this.poonam.y - (decision.useHeal ? 268 : 226),
          meta.label.toUpperCase(),
          `${diffLabel.toUpperCase()} BOT`,
          meta.accent,
          0.9
        );
        this.lastBanner = `Nova (${diffLabel}) loaded ${meta.label}!`;
      } else {
        kind = 'normal';
      }
    } else if (!decision.useHeal) {
      this.lastBanner = `Nova (${diffLabel}) is aiming...`;
    }

    this.botChosenArrow = kind;
    this.botTargetAngle = decision.angleRad;
    this.botTargetPower = decision.power;
  }

  private finishMatch(): void {
    this.mode = 'gameover';
    this.flowState = 'GameOver';
    document.body.dataset.state = 'gameover';
    const finalScore = computeFinalScore({
      winner: this.stats.winner,
      damageDealt: this.stats.jaguDamageDealt,
      headshots: this.stats.jaguHeadshots,
      balloonsPopped: this.stats.balloonsPopped,
      hpRemaining: this.jagu.hp,
      rounds: this.round,
    });
    const best = Math.max(loadBestScore(), finalScore);
    if (best > loadBestScore()) saveBestScore(best);

    this.stats = {
      ...this.stats,
      rounds: this.round,
      poonamHpRemaining: this.poonam.hp,
      jaguHpRemaining: this.jagu.hp,
      score: finalScore,
      bestScore: best,
    };

    if (this.matchMode === 'online' && this.onlineRole === 'host') {
      this.callbacks.onOnlineSend?.({
        type: 'turn_sync',
        payload: {
          syncId: this.nextSyncId++,
          round: this.round,
          wind: this.wind,
          turnPhase: this.turnPhase,
          jaguHp: this.jagu.hp,
          poonamHp: this.poonam.hp,
          jaguX: this.jagu.x,
          jaguY: this.jagu.y,
          poonamX: this.poonam.x,
          poonamY: this.poonam.y,
          jaguStock: { ...this.jaguStock },
          poonamStock: { ...this.poonamStock },
          winner: this.stats.winner,
        },
      });
    }

    this.pushHudSnapshot(true);
  }

  private spawnInitialBalloons(): void {
    const highY = this.arena === 'valley' ? 305 : 220;
    const minX = Math.min(this.matchSpawnJaguX, this.matchSpawnPoonamX) + 180;
    const maxX = Math.max(this.matchSpawnJaguX, this.matchSpawnPoonamX) - 180;
    const span = Math.max(520, maxX - minX);
    this.balloons = [
      this.createBalloon(minX + span * 0.22, highY + 18, 'fire'),
      this.createBalloon(minX + span * 0.45, highY - 18, 'triple'),
      this.createBalloon(minX + span * 0.66, highY + 8, 'heavy'),
      this.createBalloon(minX + span * 0.85, highY - 6, 'eagle'),
    ];
  }

  private maybeRespawnBalloon(): void {
    const aliveCount = this.balloons.filter((b) => b.alive).length;
    if (aliveCount >= 3) return;
    const reward = POWERUP_ORDER[Math.floor(Math.random() * POWERUP_ORDER.length)];
    const minX = Math.min(this.jagu.x, this.poonam.x) + 150;
    const maxX = Math.max(this.jagu.x, this.poonam.x) - 150;
    const x = maxX > minX + 120 ? minX + Math.random() * (maxX - minX) : (this.jagu.x + this.poonam.x) * 0.5;
    const y = (this.arena === 'valley' ? 245 : 175) + Math.random() * 145;
    this.balloons.push(this.createBalloon(x, y, reward));
    if (this.matchMode === 'online' && this.onlineRole === 'host') {
      const b = this.balloons[this.balloons.length - 1];
      this.callbacks.onOnlineSend?.({
        type: 'balloon_spawn',
        balloon: { id: b.id, x: b.x, y: b.y, baseY: b.baseY, reward: b.reward },
      });
    }
  }

  private createBalloon(x: number, y: number, reward: PowerUpId): BalloonEntity {
    return {
      id: this.nextEntityId++,
      x,
      y,
      baseY: y,
      radius: 26,
      phase: Math.random() * Math.PI * 2,
      driftSpeed: 14 + Math.random() * 12,
      reward,
      alive: true,
      popTimer: 0,
    };
  }

  private updateBalloons(dt: number): void {
    for (const b of this.balloons) {
      if (!b.alive) {
        if (b.popTimer > 0) b.popTimer -= dt;
        continue;
      }
      b.phase += dt * 1.45;
      b.y = b.baseY + Math.sin(b.phase) * 18;
      b.x += Math.sin(b.phase * 0.45) * b.driftSpeed * dt;
      b.x = Math.max(780, Math.min(WORLD_WIDTH - 780, b.x));
    }
    this.balloons = this.balloons.filter((b) => b.alive || b.popTimer > 0);
  }

  private updateFighterVisuals(f: FighterState, dt: number): void {
    // Delayed "damage drain" ghost bar (holds briefly on hit, then drains smoothly)
    const ghost = stepGhostHp(f.hp, f.ghostHp, f.ghostHoldTimer ?? 0, dt);
    f.ghostHp = ghost.ghostHp;
    f.ghostHoldTimer = ghost.ghostHoldTimer;
    if (ghost.changed) {
      this.dirtyHud = true;
    }

    if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);
    if (f.recoil > 0) f.recoil = Math.max(0, f.recoil - dt * 4.5);

    if (f.expressionTimer > 0 && f.expression !== 'ko' && f.expression !== 'victory') {
      f.expressionTimer -= dt;
      if (f.expressionTimer <= 0) {
        f.expression = 'idle';
      }
    }
    if (f.emoteTimer > 0 && f.expression !== 'victory') {
      f.emoteTimer -= dt;
      if (f.emoteTimer <= 0) f.emote = '';
    }

    // Smooth elastic damped spring returning squash-and-stretch to (1,1)
    const sq = stepSquashSpring(
      {
        squashX: f.squashX,
        squashY: f.squashY,
        squashVelX: f.squashVelX ?? 0,
        squashVelY: f.squashVelY ?? 0,
      },
      dt
    );
    f.squashX = sq.squashX;
    f.squashY = sq.squashY;
    f.squashVelX = sq.squashVelX;
    f.squashVelY = sq.squashVelY;

    // Modular RagdollController state machine: STANDING -> RAGDOLL_FALLING -> RECOVERING (650ms ease-out cubic)
    const prevRagdollVy = f.ragdollVy ?? 0;
    if (this.ragdollController.getState(f.id) === 'STANDING') {
      this.ragdollController.syncAnchor(f.id, f.x, f.y);
    }
    const ragdoll = this.ragdollController.update(f.id, dt, {
      hp: f.hp,
      getTerrainHeight: (x) => getTerrainHeight(x, this.arena),
      getTerrainSlope: (x) => getTerrainSlope(x, this.arena),
    });
    if (Math.abs(ragdoll.x - f.x) > 0.001) {
      this.dirtyHud = true;
    }
    f.x = ragdoll.x;
    f.y = ragdoll.groundY;
    f.knockOffset = 0; // Permanent pushback is stored directly inside f.x / f.y
    f.knockVel = ragdoll.vx;
    f.ragdollY = Math.min(0, ragdoll.airOffsetY);
    f.ragdollVy = ragdoll.vy;
    f.ragdollAngle = ragdoll.angle;
    f.ragdollAngVel = ragdoll.angularVelocity;
    f.ragdollTimer = ragdoll.fallTimer;
    f.ragdollSettleTimer = ragdoll.settleTimer;
    f.ragdollRecovering = ragdoll.recovering;
    f.ragdollLimbSwing = ragdoll.limbSwing;
    f.ragdollActive = ragdoll.ragdollActive;

    // Ensure recovered fighter always stands cleanly facing their opponent
    if (ragdoll.recoveredNow) {
      const opponent = f.id === 'jagu' ? this.poonam : this.jagu;
      f.facing = opponent.x >= f.x ? 1 : -1;
    }

    // Ground bounce dust + squash-and-stretch landing thud
    const worldX = f.x;
    const groundY = f.y;
    if (ragdoll.bouncedOnGround) {
      const impact = Math.min(1, Math.abs(prevRagdollVy) / 540);
      f.squashX = 1.22 + impact * 0.14;
      f.squashY = 0.8 - impact * 0.12;
      f.squashVelX = 0.9;
      f.squashVelY = -1.1;
      this.spawnParticle({
        kind: 'shockwave',
        x: worldX,
        y: groundY + 2,
        vx: 0,
        vy: 0,
        size: 88 + impact * 52,
        rotation: 0, // flattened ground landing dust ring
        vRot: 0,
        color: '#F3DFC1',
        alpha: 0.88,
        life: 0.48,
        maxLife: 0.48,
        gravity: 0,
      });
      this.spawnBurst(worldX, groundY - 4, 12, 'dot', '#C89B6B', 130, -95);
      this.spawnBurst(worldX, groundY - 3, 6, 'spark', '#FEF3C7', 120, -80);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
    }

    // Continuous bleeding droplet trail during ragdoll tumble AND steady drips from embedded wounds
    if (this.mode === 'playing') {
      const getPos = (fighterId: FighterId, localX: number, localY: number) =>
        this.getFighterWoundWorldPos(fighterId, localX, localY);
      this.bloodSystem.emitBleedingTrail(
        f.id,
        dt,
        f.knockVel,
        (f.ragdollY ?? 0) < -4,
        getPos
      );
      this.bloodSystem.emitWoundDrips(f.id, dt, getPos);
    }

    // Sync ExpressionSystem state machine (IDLE / AIMING / NEAR_MISS / PAIN / LOW_HP / VICTORY / DEFEAT)
    const isFighterAiming =
      (f.id === 'jagu' && this.turnPhase === 'jagu_aim') ||
      (f.id === 'poonam' && this.turnPhase === 'poonam_aim');
    const isFinishHimVictim =
      this.fatalitySystem.isFinishHimActive() &&
      f.id === this.fatalitySystem.getVictimId();
    this.expressionSystem.update(f.id, dt, {
      hp: f.hp,
      maxHp: f.maxHp,
      isAiming: isFighterAiming,
      isRagdoll: this.ragdollController.getState(f.id) === 'RAGDOLL_FALLING',
      forceDizzy: isFinishHimVictim,
    });

    // KO topple rotation (only used if not actively ragdoll spinning)
    if (f.expression === 'ko' && !f.ragdollActive) {
      f.koAngle = Math.min(1.42, f.koAngle + f.koVel * dt);
      f.koVel *= Math.pow(0.45, dt);
    }
  }

  private getFighterTransform(f: FighterState): {
    baseX: number;
    pivotY: number;
    rotation: number;
  } {
    const baseX = f.x + f.knockOffset;
    const footLift = getFighterFootOffsetY(baseX, f.id);
    const footY = f.y - footLift;
    const ragdollY = f.ragdollY ?? 0;
    const ragdollAngle = f.ragdollAngle ?? 0;
    const hasRagdoll = Math.abs(ragdollY) > 0.5 || Math.abs(ragdollAngle) > 0.01;
    const onPlatform = footLift >= FIGHTER_PLATFORM_OFFSET_Y - 1;
    const slopeAngle = onPlatform ? 0 : getTerrainSlopeAngle(baseX, this.arena);
    const rotation = hasRagdoll
      ? ragdollAngle + slopeAngle * 0.45
      : f.koAngle !== 0
      ? f.koAngle * f.facing * -1 + slopeAngle * 0.5
      : 0;
    return { baseX, pivotY: footY + ragdollY, rotation };
  }

  private toFighterLocal(f: FighterState, worldX: number, worldY: number): { localX: number; localY: number } {
    const { baseX, pivotY, rotation } = this.getFighterTransform(f);
    const dx = worldX - baseX;
    const dy = worldY - pivotY;
    const cos = Math.cos(-rotation);
    const sin = Math.sin(-rotation);
    const unrotX = dx * cos - dy * sin;
    const unrotY = dx * sin + dy * cos;
    return {
      localX: unrotX * f.facing,
      localY: unrotY,
    };
  }

  private getFighterWoundWorldPos(
    fighterId: FighterId,
    localX: number,
    localY: number
  ): { x: number; y: number } {
    const f = fighterId === 'jagu' ? this.jagu : this.poonam;
    const { baseX, pivotY, rotation } = this.getFighterTransform(f);
    const unscaledX = localX * f.facing;
    const unscaledY = localY;
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    return {
      x: baseX + unscaledX * cos - unscaledY * sin,
      y: pivotY + unscaledX * sin + unscaledY * cos,
    };
  }

  private updateFloatingTexts(dt: number): void {
    for (const ft of this.floatingTexts) {
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.25, dt);
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);
  }

  private updateSpeechBubbles(dt: number): void {
    for (const b of this.speechBubbles) {
      b.life -= dt;
    }
    this.speechBubbles = this.speechBubbles.filter((b) => b.life > 0);
  }

  private spawnSpeechBubble(
    fighter: FighterId,
    text: string,
    duration = 2.3,
    style: 'normal' | 'dramatic' | 'ko' = 'normal',
    subtext?: string
  ): void {
    if (this.mode === 'gameover' || this.jagu.hp <= 0 || this.poonam.hp <= 0) return;
    const cleaned = text.trim();
    if (!cleaned) return;
    this.speechBubbles = this.speechBubbles.filter((b) => b.fighter !== fighter);
    this.speechBubbles.push({
      id: this.nextEntityId++,
      fighter,
      text: cleaned,
      life: duration,
      maxLife: duration,
      style,
      subtext: subtext?.trim() || undefined,
    });
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      if (p.kind === 'dandelion') {
        p.x += (this.wind * 12 + p.vx * 0.28) * dt;
        p.y += Math.sin(this.time * 2.1 + i) * 20 * dt;
      } else if (p.kind === 'firefly') {
        p.x += (p.vx + Math.sin(this.time * 1.4 + i) * 22) * dt;
        p.y += (p.vy + Math.cos(this.time * 1.8 + i * 0.7) * 18) * dt;
      } else if (p.kind === 'ember') {
        p.x += (this.wind * 11 + p.vx + Math.sin(this.time * 4.2 + i) * 14) * dt;
        p.y += p.vy * dt;
      } else if (p.kind === 'dust') {
        const dir = this.wind === 0 ? 1 : Math.sign(this.wind);
        const speed = Math.abs(this.wind) * 20 + 28;
        p.vx = dir * speed;
        p.x += p.vx * dt;
        p.y += (p.vy + Math.sin(this.time * 3 + i) * 8) * dt;
      } else if (p.kind === 'spark') {
        // Gentle air drag so impact sparks burst fast then drift slowly through the air
        const drag = Math.pow(0.18, dt);
        p.vx *= drag;
        p.vy *= Math.pow(0.45, dt);
        p.x += (p.vx + this.wind * 5) * dt;
        p.y += p.vy * dt;
      } else if (p.kind === 'shockwave') {
        // Stationary expanding shockwave ring (drawn from life progress)
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      p.rotation += p.vRot * dt;
      p.alpha = Math.min(1, p.life / Math.max(0.15, p.maxLife * 0.45));
    }
  }

  private spawnParticle(cfg: Omit<PooledParticle, 'active'>): void {
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
    slot.active = true;
    slot.kind = cfg.kind;
    slot.x = cfg.x;
    slot.y = cfg.y;
    slot.vx = cfg.vx;
    slot.vy = cfg.vy;
    slot.size = cfg.size;
    slot.rotation = cfg.rotation;
    slot.vRot = cfg.vRot;
    slot.color = cfg.color;
    slot.alpha = cfg.alpha;
    slot.life = cfg.life;
    slot.maxLife = cfg.maxLife;
    slot.gravity = cfg.gravity;
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    kind: ParticleKind,
    color: string,
    speed: number,
    upBias: number
  ): void {
    const palette =
      kind === 'confetti' ? ['#FACC15', '#E8436A', '#0EA5E9', '#22C55E', color] : [color];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * speed;
      this.spawnParticle({
        kind,
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd + upBias,
        size: kind === 'heart' ? 7 + Math.random() * 4 : 4 + Math.random() * 4,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        color: palette[i % palette.length],
        alpha: 1,
        life: 0.55 + Math.random() * 0.45,
        maxLife: 1,
        gravity: kind === 'heart' ? -90 : kind === 'feather' ? 110 : 380,
      });
    }
  }

  private seedAmbientWeather(): void {
    // Clear previous arena's ambient weather particles so map switches look spotless
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (p.kind === 'dandelion' || p.kind === 'dust' || p.kind === 'ember' || p.kind === 'firefly') {
        p.active = false;
      }
    }
    const count = this.arena === 'canyon' ? 22 : this.arena === 'fortress' ? 20 : 18;
    for (let i = 0; i < count; i++) {
      this.spawnAmbientWeatherParticle(true);
    }
  }

  private spawnAmbientWeatherParticle(spreadAcrossViewport: boolean): void {
    const dir = this.wind === 0 ? 1 : Math.sign(this.wind);
    if (this.arena === 'canyon' || this.arena === 'desert_dunes') {
      const speed = 120 + Math.abs(this.wind) * 24 + Math.random() * 110;
      this.spawnParticle({
        kind: 'dust',
        x: spreadAcrossViewport ? Math.random() * WORLD_WIDTH : dir > 0 ? -40 : WORLD_WIDTH + 40,
        y: 190 + Math.random() * 440,
        vx: dir * speed,
        vy: -6 + Math.random() * 16,
        size: 1.4 + Math.random() * 1.8,
        rotation: 0,
        vRot: 0,
        color:
          this.arena === 'desert_dunes'
            ? Math.random() < 0.5
              ? 'rgba(254, 243, 199, 0.56)'
              : 'rgba(252, 211, 77, 0.5)'
            : Math.random() < 0.5
            ? 'rgba(255, 237, 213, 0.58)'
            : 'rgba(253, 186, 116, 0.52)',
        alpha: 0.52 + Math.random() * 0.28,
        life: 3.5 + Math.random() * 4.5,
        maxLife: 8,
        gravity: 0,
      });
      return;
    }

    if (this.arena === 'neon_volcano') {
      this.spawnParticle({
        kind: 'ember',
        x: spreadAcrossViewport ? Math.random() * WORLD_WIDTH : dir > 0 ? -30 : WORLD_WIDTH + 30,
        y: spreadAcrossViewport ? 220 + Math.random() * 480 : 620 + Math.random() * 180,
        vx: (Math.random() - 0.5) * 28,
        vy: -36 - Math.random() * 52,
        size: 1.7 + Math.random() * 2.0,
        rotation: 0,
        vRot: 0,
        color: Math.random() < 0.45 ? '#FDE047' : Math.random() < 0.7 ? '#FB923C' : '#F97316',
        alpha: 0.85,
        life: 3.2 + Math.random() * 3.0,
        maxLife: 6.2,
        gravity: -8,
      });
      return;
    }

    if (this.arena === 'fortress') {
      // Mix of rising warm torch embers around the central fort wall and drifting twilight fireflies
      const wall = this.obstacles[0];
      const spawnEmber = wall && Math.random() < 0.55;
      if (spawnEmber) {
        const leftTorch = Math.random() < 0.5;
        const tx = leftTorch ? wall.x + 18 : wall.x + wall.w - 18;
        const ty = wall.y + 24;
        this.spawnParticle({
          kind: 'ember',
          x: tx + (Math.random() - 0.5) * 14,
          y: spreadAcrossViewport ? ty - Math.random() * 260 : ty,
          vx: (Math.random() - 0.5) * 24,
          vy: -32 - Math.random() * 46,
          size: 1.8 + Math.random() * 1.8,
          rotation: 0,
          vRot: 0,
          color: Math.random() < 0.5 ? '#FDE047' : '#FB923C',
          alpha: 0.9,
          life: 2.8 + Math.random() * 2.6,
          maxLife: 5.4,
          gravity: -10,
        });
      } else {
        this.spawnParticle({
          kind: 'firefly',
          x: Math.random() * WORLD_WIDTH,
          y: 230 + Math.random() * 380,
          vx: (Math.random() - 0.5) * 16,
          vy: -6 + Math.random() * 12,
          size: 2.0 + Math.random() * 1.8,
          rotation: 0,
          vRot: 0,
          color: '#FEF08A',
          alpha: 0.85,
          life: 4.5 + Math.random() * 6,
          maxLife: 10.5,
          gravity: 0,
        });
      }
      return;
    }

    // Sunlit Valley: golden pollen & drifting dandelion fluff
    this.spawnParticle({
      kind: 'dandelion',
      x: spreadAcrossViewport ? Math.random() * WORLD_WIDTH : dir > 0 ? -24 : WORLD_WIDTH + 24,
      y: 150 + Math.random() * 470,
      vx: this.wind * 12 + dir * (22 + Math.random() * 28),
      vy: -8 + Math.random() * 18,
      size: 2 + Math.random() * 2.4,
      rotation: 0,
      vRot: 0,
      color: '#FFFDF2',
      alpha: 0.78,
      life: 7 + Math.random() * 6,
      maxLife: 13,
      gravity: 0,
    });
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    subtext: string | undefined,
    color: string,
    scale = 1,
    life = 1.35
  ): void {
    this.floatingTexts.push({
      id: this.nextEntityId++,
      x,
      y,
      vy: -78,
      text,
      subtext,
      color,
      scale,
      life,
      maxLife: life,
    });
  }

  private updateCameraShake(dt: number): void {
    if (this.shakeTrauma > 0) {
      const decay = this.finisherHeavyShake ? 1.45 : 1.9;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * decay);
      const maxAmp = this.finisherHeavyShake ? 30 : 22;
      const amp = this.shakeTrauma * this.shakeTrauma * maxAmp;
      this.camera.shakeX = (Math.random() * 2 - 1) * amp;
      this.camera.shakeY = (Math.random() * 2 - 1) * amp;
    } else {
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
    }
  }

  private getDesiredCamera(): { x: number; y: number; zoom: number } {
    // Smooth zoom focus directly onto the exact hit area (with fast punch-in and gentle ease-out)
    if (this.dramaticZoomTimer > 0 && this.dramaticZoomTarget && this.mode === 'playing') {
      const isNarrow = this.viewportW < 760;
      const baseZoom = isNarrow ? 0.94 : 1.0;
      const total = Math.max(0.01, this.dramaticZoomTotal);
      const progress = Math.max(0, Math.min(1, 1 - this.dramaticZoomTimer / total));
      let zoomEnvelope = 1;
      if (progress < 0.14) {
        const t = progress / 0.14;
        zoomEnvelope = 1 - Math.pow(1 - t, 3);
      } else if (progress > 0.55) {
        const t = (progress - 0.55) / 0.45;
        zoomEnvelope = 1 - t * t * (3 - 2 * t);
      }
      const zoomHost = this.dramaticZoomFighter ? (this.dramaticZoomFighter === 'jagu' ? this.jagu : this.poonam) : null;
      const focusX = zoomHost
        ? this.dramaticZoomTarget.x * 0.3 + zoomHost.x * 0.7
        : this.dramaticZoomTarget.x;
      const focusY = zoomHost
        ? this.dramaticZoomTarget.y * 0.3 + (zoomHost.y + (zoomHost.ragdollY ?? 0) - 68) * 0.7
        : this.dramaticZoomTarget.y;
      return clampCameraToArenaBounds({
        x: focusX,
        y: Math.max(320, Math.min(545, focusY - 18)),
        zoom: baseZoom + this.dramaticZoomBoost * zoomEnvelope,
        viewportW: this.viewportW,
        viewportH: this.viewportH,
      });
    }

    if (this.mode === 'title') {
      const cam = computeDynamicArenaCamera({
        viewportW: this.viewportW,
        viewportH: this.viewportH,
        jaguX: TITLE_JAGU_X,
        poonamX: TITLE_POONAM_X,
        kind: 'title',
      });
      return clampCameraToArenaBounds({
        x: cam.x + Math.sin(this.time * 0.25) * 45,
        y: cam.y,
        zoom: cam.zoom,
        viewportW: this.viewportW,
        viewportH: this.viewportH,
      });
    }

    const jaguWorldX = this.jagu.x + this.jagu.knockOffset;
    const poonamWorldX = this.poonam.x + this.poonam.knockOffset;

    if (this.mode === 'gameover' || this.turnPhase === 'ko_outro') {
      const winner = this.stats.winner === 'poonam' ? this.poonam : this.jagu;
      return computeDynamicArenaCamera({
        viewportW: this.viewportW,
        viewportH: this.viewportH,
        jaguX: jaguWorldX,
        poonamX: poonamWorldX,
        kind: 'ko',
        focusX: winner.x + winner.knockOffset,
      });
    }

    if (this.turnPhase === 'flight') {
      const lead = this.arrows.find((a) => a.active && a.isPrimary) ?? this.arrows.find((a) => a.active);
      if (this.finisherActive && this.finisherTargetId && lead) {
        const target = this.finisherTargetId === 'jagu' ? this.jagu : this.poonam;
        const targetX = target.x + target.knockOffset;
        const targetY = target.y - 86;
        const focusX = targetX * 0.62 + lead.x * 0.38;
        const focusY = Math.max(260, Math.min(535, targetY * 0.62 + lead.y * 0.38));
        return clampCameraToArenaBounds({
          x: focusX,
          y: focusY,
          zoom: this.viewportW < 760 ? 1.32 : 1.44,
          viewportW: this.viewportW,
          viewportH: this.viewportH,
        });
      }
      if (lead) {
        return computeFlightCamera({
          viewportW: this.viewportW,
          viewportH: this.viewportH,
          arrowX: lead.x,
          arrowY: lead.y,
          arrowVx: lead.vx,
          arrowVy: lead.vy,
          jaguX: jaguWorldX,
          poonamX: poonamWorldX,
        });
      }
    }

    if (this.turnPhase === 'impact_pause') {
      const target = this.activeShooter === 'jagu' ? this.poonam : this.jagu;
      const targetWorldX = target.x + target.knockOffset;
      const focusX = this.turnHitLanded ? targetWorldX : (this.lastImpactPoint?.x ?? targetWorldX);
      const focusY = this.turnHitLanded ? target.y - 90 : (this.lastImpactPoint?.y ?? target.y - 40);
      return computeDynamicArenaCamera({
        viewportW: this.viewportW,
        viewportH: this.viewportH,
        jaguX: jaguWorldX,
        poonamX: poonamWorldX,
        kind: 'impact',
        focusX,
        focusY,
        impactZoomOverride: this.turnHitLanded ? 1.5 : 1.22,
      });
    }

    if (this.turnPhase === 'switch_turn') {
      return computeDynamicArenaCamera({
        viewportW: this.viewportW,
        viewportH: this.viewportH,
        jaguX: jaguWorldX,
        poonamX: poonamWorldX,
        kind: this.pendingNextShooter === 'poonam' ? 'switch_poonam' : 'switch_jagu',
      });
    }

    if (this.turnPhase === 'poonam_think' || this.turnPhase === 'poonam_aim') {
      return computeDynamicArenaCamera({
        viewportW: this.viewportW,
        viewportH: this.viewportH,
        jaguX: jaguWorldX,
        poonamX: poonamWorldX,
        kind: 'aim_poonam',
        aimAngle: this.poonam.aimAngle,
        aimPower: this.poonam.aimPower,
        isAiming:
          this.isDragging ||
          this.keyboardAimTimer > 0 ||
          (this.matchMode === 'vs_ai' && this.turnPhase === 'poonam_aim'),
      });
    }

    // Jagu aim: frames Jagu clearly on the left with wide open headroom right toward Poonam & aim arc
    return computeDynamicArenaCamera({
      viewportW: this.viewportW,
      viewportH: this.viewportH,
      jaguX: jaguWorldX,
      poonamX: poonamWorldX,
      kind: 'aim_jagu',
      aimAngle: this.jagu.aimAngle,
      aimPower: this.jagu.aimPower,
      isAiming: this.isDragging || this.keyboardAimTimer > 0,
    });
  }

  private snapCameraForCurrentState(): void {
    const desired = this.getDesiredCamera();
    this.camera.x = desired.x;
    this.camera.y = desired.y;
    this.camera.zoom = desired.zoom;
  }

  private updateCameraTarget(dt: number): void {
    const desired = this.getDesiredCamera();
    const speed =
      this.dramaticZoomTimer > 0
        ? 10.5
        : this.turnPhase === 'flight'
        ? 8.2
        : this.turnPhase === 'impact_pause'
        ? 6.0
        : this.turnPhase === 'switch_turn'
        ? 4.2
        : this.isDragging || this.keyboardAimTimer > 0
        ? 4.8
        : 3.6;
    const alpha = 1 - Math.exp(-speed * dt);
    const nextX = this.camera.x + (desired.x - this.camera.x) * alpha;
    const nextY = this.camera.y + (desired.y - this.camera.y) * alpha;
    const nextZoom = this.camera.zoom + (desired.zoom - this.camera.zoom) * alpha;
    const clamped = clampCameraToArenaBounds({
      x: nextX,
      y: nextY,
      zoom: nextZoom,
      viewportW: this.viewportW,
      viewportH: this.viewportH,
    });
    if (Math.abs(clamped.x - this.camera.x) > 0.5 && this.flowState === 'PlayerAiming') {
      this.dirtyHud = true;
    }
    this.camera.x = clamped.x;
    this.camera.y = clamped.y;
    this.camera.zoom = clamped.zoom;

    if (
      this.activeShotRecord &&
      this.turnPhase === 'flight' &&
      this.activeShotRecord.cameraPath.length < REPLAY_MAX_CAMERA_SAMPLES
    ) {
      const lead = this.arrows.find((a) => a.active && a.isPrimary) ?? this.arrows.find((a) => a.active);
      if (lead && lead.age - this.activeShotRecord.lastSampleT >= REPLAY_CAMERA_SAMPLE_INTERVAL) {
        this.activeShotRecord.lastSampleT = lead.age;
        this.activeShotRecord.cameraPath.push({
          t: lead.age,
          x: this.camera.x,
          y: this.camera.y,
          zoom: this.camera.zoom,
        });
      }
    }
  }

  public playBestShotReplay(): boolean {
    if (this.mode !== 'gameover' || !this.bestShot || this.replayActive) return false;
    const shot = this.bestShot;
    this.replaySavedState = {
      jagu: { ...this.jagu },
      poonam: { ...this.poonam },
      arrows: this.arrows.map((a) => ({ ...a, trail: a.trail.map((p) => ({ ...p })) })),
      floatingTexts: this.floatingTexts.map((f) => ({ ...f })),
      speechBubbles: this.speechBubbles.map((s) => ({ ...s })),
      wind: this.wind,
      turnPhase: this.turnPhase,
      camera: { ...this.camera },
      dramaticZoomTimer: this.dramaticZoomTimer,
      dramaticZoomTotal: this.dramaticZoomTotal,
      dramaticZoomBoost: this.dramaticZoomBoost,
      dramaticZoomTarget: this.dramaticZoomTarget ? { ...this.dramaticZoomTarget } : null,
      dramaticZoomFighter: this.dramaticZoomFighter,
      dramaticFlashAlpha: this.dramaticFlashAlpha,
      goldenFlashAlpha: this.goldenFlashAlpha,
      finisherVignette: this.finisherVignette,
      finisherHeavyShake: this.finisherHeavyShake,
      slowMoTimer: this.slowMoTimer,
      slowMoTotal: this.slowMoTotal,
      slowMoPeakScale: this.slowMoPeakScale,
      hitstopTimer: this.hitstopTimer,
      lastBanner: this.lastBanner,
    };

    this.replayActive = true;
    this.replayShot = shot;
    this.replayElapsedSim = 0;
    this.replayImpacted = false;
    this.replayPostImpactTimer = 0;
    this.floatingTexts = [];
    this.speechBubbles = [];
    this.wind = shot.wind;
    this.dramaticFlashAlpha = 0;
    this.goldenFlashAlpha = 0;
    this.dramaticZoomTimer = 0;
    this.dramaticZoomTotal = 0;
    this.dramaticZoomBoost = 0;
    this.dramaticZoomTarget = null;
    this.dramaticZoomFighter = null;
    this.finisherVignette = shot.isKo ? 0.25 : 0;
    this.finisherHeavyShake = false;
    this.slowMoTimer = 0;
    this.slowMoTotal = 0;
    this.slowMoPeakScale = 1;
    this.hitstopTimer = 0;

    // Position clean fighter clones exactly at the recorded launch locations
    const shooterBase = shot.shooterId === 'jagu' ? createFighter('jagu', this.arena) : createFighter('poonam', this.arena);
    shooterBase.x = shot.startX;
    shooterBase.y = shot.startY;
    shooterBase.facing = shot.facing;
    shooterBase.aimAngle = shot.aimAngle;
    shooterBase.aimPower = shot.aimPower;
    shooterBase.recoil = 1;
    shooterBase.expression = 'aim';
    shooterBase.expressionTimer = 0.8;

    const targetBase = shot.targetId === 'jagu' ? createFighter('jagu', this.arena) : createFighter('poonam', this.arena);
    targetBase.x = shot.targetX;
    targetBase.y = shot.targetY;
    targetBase.hp = shot.isKo ? Math.max(1, shot.damage) : Math.min(targetBase.maxHp, shot.damage + 35);
    targetBase.ghostHp = targetBase.hp;

    if (shot.shooterId === 'jagu') {
      this.jagu = shooterBase;
      this.poonam = targetBase;
    } else {
      this.poonam = shooterBase;
      this.jagu = targetBase;
    }

    const replayArrow: ArrowEntity = {
      id: this.nextEntityId++,
      owner: shot.shooterId,
      kind: shot.kind,
      x: shot.arrowOrigin.x,
      y: shot.arrowOrigin.y,
      vx: shot.vx,
      vy: shot.vy,
      angle: Math.atan2(shot.vy, shot.vx),
      active: true,
      stuck: false,
      stuckTimer: 0,
      stuckTarget: null,
      stuckOffsetX: 0,
      stuckOffsetY: 0,
      trail: [{ x: shot.arrowOrigin.x, y: shot.arrowOrigin.y }],
      hitReported: false,
      hasDealtDamage: false,
      age: 0,
      isPrimary: true,
    };
    this.arrows = [replayArrow];
    this.replayArrowId = replayArrow.id;

    const initCam = sampleReplayCameraPath(shot.cameraPath, 0, {
      x: shot.arrowOrigin.x,
      y: shot.arrowOrigin.y,
      zoom: 0.96,
    });
    this.camera.x = initCam.x;
    this.camera.y = initCam.y;
    this.camera.zoom = initCam.zoom;
    this.sfx.playShoot(shot.aimPower, shot.kind);
    this.spawnBurst(shot.arrowOrigin.x, shot.arrowOrigin.y, 8, 'dot', '#FFF8EB', 95, -25);
    this.lastBanner = `BEST SHOT · ${formatBestShotSummary(shot)}`;
    this.pushHudSnapshot(true);
    return true;
  }

  public skipBestShotReplay(): void {
    if (!this.replayActive) return;
    this.finishBestShotReplay();
  }

  private finishBestShotReplay(): void {
    const saved = this.replaySavedState;
    this.replayActive = false;
    this.replayShot = null;
    this.replayArrowId = null;
    this.replaySavedState = null;
    this.replayImpacted = false;
    this.replayPostImpactTimer = 0;

    if (saved) {
      this.jagu = saved.jagu;
      this.poonam = saved.poonam;
      this.arrows = saved.arrows;
      this.floatingTexts = saved.floatingTexts;
      this.speechBubbles = saved.speechBubbles;
      this.wind = saved.wind;
      this.turnPhase = saved.turnPhase;
      this.camera = saved.camera;
      this.dramaticZoomTimer = saved.dramaticZoomTimer;
      this.dramaticZoomTotal = saved.dramaticZoomTotal;
      this.dramaticZoomBoost = saved.dramaticZoomBoost;
      this.dramaticZoomTarget = saved.dramaticZoomTarget;
      this.dramaticZoomFighter = saved.dramaticZoomFighter;
      this.dramaticFlashAlpha = saved.dramaticFlashAlpha;
      this.goldenFlashAlpha = saved.goldenFlashAlpha;
      this.finisherVignette = saved.finisherVignette;
      this.finisherHeavyShake = saved.finisherHeavyShake;
      this.slowMoTimer = saved.slowMoTimer;
      this.slowMoTotal = saved.slowMoTotal;
      this.slowMoPeakScale = saved.slowMoPeakScale;
      this.hitstopTimer = saved.hitstopTimer;
      this.lastBanner = saved.lastBanner;
    }
    this.pushHudSnapshot(true);
  }

  private updateReplayCamera(dt: number): void {
    const shot = this.replayShot;
    if (!shot) return;
    const arrow = this.arrows.find((a) => a.id === this.replayArrowId);
    const target = shot.targetId === 'jagu' ? this.jagu : this.poonam;

    let desired = sampleReplayCameraPath(shot.cameraPath, this.replayElapsedSim, {
      x: arrow ? arrow.x : shot.impactX,
      y: arrow ? arrow.y : shot.impactY,
      zoom: 1.05,
    });

    if (this.replayImpacted) {
      desired = {
        x: shot.impactX * 0.65 + (target.x + target.knockOffset) * 0.35,
        y: shot.impactY - 22,
        zoom: shot.isKo ? 1.56 : shot.isHeadshot ? 1.48 : 1.32,
      };
    } else if (arrow) {
      const distToImpact = Math.hypot(shot.impactX - arrow.x, shot.impactY - arrow.y);
      if (distToImpact < 460) {
        const approach = 1 - distToImpact / 460;
        desired = {
          x: desired.x * (1 - approach) + (arrow.x * 0.48 + shot.impactX * 0.52) * approach,
          y: desired.y * (1 - approach) + (arrow.y * 0.45 + shot.impactY * 0.55 - 16) * approach,
          zoom: Math.max(desired.zoom, 1.0 + approach * (shot.isKo ? 0.54 : 0.4)),
        };
      } else {
        desired = {
          x: desired.x * 0.42 + arrow.x * 0.58,
          y: desired.y * 0.48 + arrow.y * 0.52,
          zoom: Math.max(0.86, Math.min(1.22, desired.zoom)),
        };
      }
    }

    const alpha = 1 - Math.exp(-9.5 * dt);
    const nextX = this.camera.x + (desired.x - this.camera.x) * alpha;
    const nextY = this.camera.y + (desired.y - this.camera.y) * alpha;
    const nextZoom = this.camera.zoom + (desired.zoom - this.camera.zoom) * alpha;
    const clamped = clampCameraToArenaBounds({
      x: nextX,
      y: nextY,
      zoom: nextZoom,
      viewportW: this.viewportW,
      viewportH: this.viewportH,
    });
    this.camera.x = clamped.x;
    this.camera.y = clamped.y;
    this.camera.zoom = clamped.zoom;
  }

  private stepBestShotReplay(dt: number): void {
    const shot = this.replayShot;
    if (!shot) {
      this.finishBestShotReplay();
      return;
    }

    if (this.replayImpacted) {
      this.replayPostImpactTimer += dt;
      this.updateReplayCamera(dt);
      if (this.replayPostImpactTimer >= REPLAY_POST_IMPACT_SEC) {
        this.finishBestShotReplay();
      }
      return;
    }

    const arrow = this.arrows.find((a) => a.id === this.replayArrowId);
    if (!arrow || !arrow.active) {
      this.finishBestShotReplay();
      return;
    }

    const distToImpact = Math.hypot(shot.impactX - arrow.x, shot.impactY - arrow.y);
    const approaching = distToImpact < 420;
    const scale = approaching ? REPLAY_APPROACH_TIME_SCALE : REPLAY_FLIGHT_TIME_SCALE;
    if (approaching && shot.isKo) {
      this.finisherVignette = Math.min(0.92, this.finisherVignette + dt * 2.8);
    }

    const simDt = dt * scale;
    const prevX = arrow.x;
    const prevY = arrow.y;
    const next = stepArrowPhysics(
      { x: arrow.x, y: arrow.y, vx: arrow.vx, vy: arrow.vy, angle: arrow.angle },
      shot.wind,
      arrow.kind,
      simDt
    );
    arrow.x = next.x;
    arrow.y = next.y;
    arrow.vx = next.vx;
    arrow.vy = next.vy;
    arrow.angle = next.angle;
    arrow.age += simDt;
    this.replayElapsedSim += simDt;

    arrow.trail.push({ x: arrow.x, y: arrow.y });
    const maxTrail = arrow.kind === 'fire' ? 28 : 22;
    if (arrow.trail.length > maxTrail) {
      arrow.trail.shift();
    }

    const target = shot.targetId === 'jagu' ? this.jagu : this.poonam;
    const hit = checkArrowHitFighter(prevX, prevY, arrow.x, arrow.y, target, arrow.kind);
    const reachedImpact = this.replayElapsedSim >= shot.flightDuration + 0.04;

    if ((hit.hit && hit.zone !== 'none') || reachedImpact) {
      const ix = hit.hit ? hit.impactX : shot.impactX;
      const iy = hit.hit ? hit.impactY : shot.impactY;
      arrow.x = ix;
      arrow.y = iy;
      arrow.active = false;
      arrow.stuck = true;
      arrow.stuckTarget = target.id;
      arrow.stuckTimer = 999;
      arrow.stuckZone = shot.zone;
      arrow.stuckBodyPart = shot.bodyPart;
      arrow.stuckBaseAngle = arrow.angle;
      const targetX = target.x + target.knockOffset;
      const targetFootY = target.y - getFighterFootOffsetY(targetX, target.id);
      arrow.stuckOffsetX = ix - targetX;
      arrow.stuckOffsetY = iy - (targetFootY + (target.ragdollY ?? 0));

      target.hp = Math.max(0, target.hp - shot.damage);
      target.hitFlash = 0.16;
      target.expression = 'hurt';
      target.expressionTimer = 1.4;
      target.emote = '😈';
      target.emoteTimer = 1.4;

      const kb = computeHitKnockbackImpulse(
        shot.facing,
        shot.isHeadshot,
        shot.kind === 'heavy',
        shot.isKo
      );
      target.knockVel = kb.vx;
      target.ragdollVy = kb.vy;
      target.ragdollY = Math.min(target.ragdollY ?? 0, -2);
      target.ragdollAngVel = kb.angVel;
      target.ragdollTimer = 0;
      target.ragdollActive = true;

      this.hitstopTimer = REPLAY_HITSTOP_SEC;
      this.shakeTrauma = shot.isKo || shot.isHeadshot ? 1.0 : 0.78;
      this.finisherHeavyShake = shot.isKo;
      this.dramaticFlashAlpha = shot.isKo ? 0.68 : 0.45;
      if (shot.isHeadshot) {
        this.goldenFlashAlpha = 0.68;
      }
      if (shot.isKo) {
        this.finisherVignette = 0.94;
      }

      this.sfx.playHit(shot.isHeadshot, shot.kind === 'heavy', shot.kind === 'fire');
      this.spawnBurst(ix, iy, shot.isKo ? 34 : 24, 'spark', '#FEF08A', 330, -210);
      this.bloodSystem.spawnImpactBurst({
        x: ix,
        y: iy,
        vx: shot.vx,
        vy: shot.vy,
        isHead: shot.isHeadshot,
        isKo: shot.isKo,
        isHeavy: shot.kind === 'heavy',
      });
      this.spawnBurst(ix, iy, 12, 'feather', '#FFF8EB', 180, -135);
      this.spawnFloatingText(
        ix,
        Math.min(target.y - 135, iy - 48),
        `-${shot.damage} HP`,
        shot.isKo ? 'FINISHER!' : shot.isHeadshot ? 'HEADSHOT!' : 'BEST SHOT!',
        shot.isKo ? '#FF4D6D' : '#FACC15',
        shot.isKo ? 1.48 : 1.32,
        1.5
      );
      this.replayImpacted = true;
      this.replayPostImpactTimer = 0;
    }

    this.updateReplayCamera(dt);
  }

  private pushHudSnapshot(force: boolean): void {
    if (!force && !this.dirtyHud) return;
    this.dirtyHud = false;
    this.lastHudPushTime = performance.now();

    const activePlayer: FighterId =
      this.turnPhase === 'switch_turn'
        ? this.pendingNextShooter
        : this.turnPhase === 'poonam_think' || this.turnPhase === 'poonam_aim'
        ? 'poonam'
        : 'jagu';
    const localPlayer: FighterId =
      this.matchMode === 'online'
        ? this.onlineRole === 'guest'
          ? 'poonam'
          : 'jagu'
        : activePlayer;
    const activeFighter = localPlayer === 'poonam' ? this.poonam : this.jagu;
    const visibleStock = this.getStockFor(localPlayer);
    const canSelectPowerUp =
      this.mode === 'playing' &&
      !isInputLockedForFlowState(this.flowState) &&
      ((this.matchMode === 'online' &&
        ((this.onlineRole === 'host' && this.turnPhase === 'jagu_aim') ||
          (this.onlineRole === 'guest' && this.turnPhase === 'poonam_aim'))) ||
        (this.matchMode !== 'online' &&
          (this.turnPhase === 'jagu_aim' ||
            (this.matchMode === 'local_2p' && this.turnPhase === 'poonam_aim'))));

    const jaguWorldX = this.jagu.x + this.jagu.knockOffset;
    const poonamWorldX = this.poonam.x + this.poonam.knockOffset;
    const distanceMeters = Math.round(Math.abs(poonamWorldX - jaguWorldX) / 100);
    let opponentOffscreenSide: 'left' | 'right' | null = null;
    if (this.mode === 'playing' && this.flowState === 'PlayerAiming') {
      const oppWorldX = activePlayer === 'jagu' ? poonamWorldX : jaguWorldX;
      const scale = computeWorldScale(this.viewportW, this.viewportH, this.camera.zoom);
      const oppScreenX = this.viewportW * 0.5 + (oppWorldX - this.camera.x) * scale;
      if (oppScreenX < 40) {
        opponentOffscreenSide = 'left';
      } else if (oppScreenX > this.viewportW - 40) {
        opponentOffscreenSide = 'right';
      }
    }

    this.callbacks.onHudUpdate({
      mode: this.mode,
      matchMode: this.matchMode,
      arena: this.arena,
      turnPhase: this.turnPhase,
      flowState: this.flowState,
      round: this.round,
      wind: this.wind,
      difficulty: this.difficulty,
      muted: this.sfx.isMuted(),
      jaguHp: Math.round(this.jagu.hp),
      jaguMaxHp: this.jagu.maxHp,
      jaguGhostHp: Math.round(this.jagu.ghostHp),
      poonamHp: Math.round(this.poonam.hp),
      poonamMaxHp: this.poonam.maxHp,
      poonamGhostHp: Math.round(this.poonam.ghostHp),
      selectedArrow: this.selectedArrow,
      stock: { ...visibleStock },
      jaguStock: { ...this.jaguStock },
      poonamStock: { ...this.poonamStock },
      aimAngleDeg: Math.round((activeFighter.aimAngle * 180) / Math.PI),
      aimPowerPct: Math.round(activeFighter.aimPower * 100),
      isAiming: this.isDragging,
      lastBanner: this.lastBanner,
      stats: { ...this.stats },
      canSelectPowerUp,
      activePlayer,
      onlineRole: this.onlineRole,
      onlineRoomCode: this.onlineRoomCode,
      distanceMeters,
      opponentOffscreenSide,
      p1Name: this.p1DisplayName,
      p2Name: this.p2DisplayName,
      p1AvatarUrl: this.p1AvatarUrl,
      p2AvatarUrl: this.p2AvatarUrl,
      activeWeaponName: this.activeWeaponName,
      jaguStreak: this.jaguStreak,
      poonamStreak: this.poonamStreak,
      jaguShield: this.jaguShield,
      poonamShield: this.poonamShield,
      jaguDoubleDmg: this.jaguDoubleDmg,
      poonamDoubleDmg: this.poonamDoubleDmg,
      hasBestShot: Boolean(this.bestShot),
      isReplayingBestShot: this.replayActive,
      bestShotSummary: formatBestShotSummary(this.bestShot),
    });
  }
}
