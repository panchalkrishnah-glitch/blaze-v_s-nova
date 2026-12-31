export type GameMode = 'title' | 'playing' | 'paused' | 'gameover';

export type MatchMode = 'vs_ai' | 'local_2p' | 'online';

export type ArenaId =
  | 'valley'
  | 'canyon'
  | 'fortress'
  | 'neon_volcano'
  | 'bowmasters_pits'
  | 'mountain_road'
  | 'desert_dunes';

export type FighterId = 'jagu' | 'poonam';

export type TurnPhase =
  | 'jagu_aim'
  | 'flight'
  | 'impact_pause'
  | 'switch_turn'
  | 'poonam_think'
  | 'poonam_aim'
  | 'ko_outro';

export type Difficulty = 'easy' | 'hard' | 'pro';

export type PowerUpId = 'triple' | 'heavy' | 'fire' | 'eagle' | 'heal';

export type ArrowKind = 'normal' | 'triple' | 'heavy' | 'fire' | 'eagle';

export type BodyHitPart = 'head' | 'torso' | 'arm' | 'leg';

export type FighterExpression =
  | 'idle'
  | 'aim'
  | 'happy'
  | 'hurt'
  | 'surprised'
  | 'laugh'
  | 'ko'
  | 'victory';

export interface Vec2 {
  x: number;
  y: number;
}

export interface ArenaObstacle {
  id: string;
  x: number; // left x
  y: number; // top y
  w: number;
  h: number;
  kind: 'pillar' | 'wall';
  label?: string;
}

export interface ArenaMeta {
  id: ArenaId;
  name: string;
  shortDesc: string;
  maxWind: number;
  accent: string;
  skyTop: string;
  skyMid: string;
  skyLow: string;
  skyBottom: string;
  farHill: string;
  midHill: string;
  grassTop: string;
  grassMid: string;
  earthTop: string;
  earthMid: string;
  earthDeep: string;
}

export interface FighterState {
  id: FighterId;
  name: string;
  x: number;
  y: number; // ground contact y
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  ghostHp: number; // trailing damage bar
  ghostHoldTimer?: number; // brief hold delay before ghost bar drains
  aimAngle: number; // radians, relative to horizontal facing direction (positive = up)
  aimPower: number; // 0.15 .. 1.0
  expression: FighterExpression;
  expressionTimer: number;
  hitFlash: number; // seconds remaining
  squashX: number;
  squashY: number;
  squashVelX?: number;
  squashVelY?: number;
  recoil: number; // 0..1 bow recoil
  hitCount: number;
  headshotCount: number;
  burnFlash: number;
  breathPhase: number;
  knockOffset: number; // visual slide/hop offset on hit
  knockVel: number;
  koAngle: number; // topple angle on defeat
  koVel: number;
  emote: '' | '!' | '★' | '♥' | '♪' | 'ouch' | 'nice' | '😈' | '😁';
  emoteTimer: number;
  // Bowmasters-style ragdoll knockback & 1s full-body part-specific X-ray flash state
  ragdollActive?: boolean;
  ragdollY?: number;
  ragdollVy?: number;
  ragdollAngle?: number;
  ragdollAngVel?: number;
  ragdollTimer?: number;
  ragdollSettleTimer?: number;
  ragdollRecovering?: boolean;
  ragdollLimbSwing?: number;
  xrayTimer?: number;
  xrayPart?: BodyHitPart | null;
  xrayArrowLocalX?: number;
  xrayArrowLocalY?: number;
  xrayArrowLocalAngle?: number;
  xrayHitLocalX?: number;
  xrayHitLocalY?: number;
}

export type MatchTerrainPreset = 'default' | 'deep_pit' | 'twin_hills';

export interface ArrowEntity {
  id: number;
  owner: FighterId;
  kind: ArrowKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  active: boolean;
  stuck: boolean;
  stuckTimer: number;
  stuckTarget: 'ground' | 'obstacle' | 'jagu' | 'poonam' | null;
  stuckOffsetX: number;
  stuckOffsetY: number;
  stuckBaseAngle?: number;
  stuckZone?: 'head' | 'body';
  stuckBodyPart?: BodyHitPart;
  trail: Vec2[];
  hitReported: boolean;
  hasDealtDamage: boolean;
  age: number;
  isPrimary: boolean;
  ignitedByGeyser?: boolean;
  geyserHitIds?: string[];
  tornadoTouched?: boolean;
  tornadoLiftApplied?: number;
  midAirBoosted?: boolean;
}

export interface BalloonEntity {
  id: number;
  x: number;
  y: number;
  baseY: number;
  radius: number;
  phase: number;
  driftSpeed: number;
  reward: PowerUpId;
  alive: boolean;
  popTimer: number;
}

export type ParachuteCrateReward = 'heal' | 'shield' | 'double_dmg';

export interface ParachuteCrateEntity {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  swayPhase: number;
  swayAmp: number;
  reward: ParachuteCrateReward;
  alive: boolean;
  landed: boolean;
  groundLife: number;
  shatterTimer: number;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface SpeechBubble {
  id: number;
  fighter: FighterId;
  text: string;
  life: number;
  maxLife: number;
  style?: 'normal' | 'dramatic' | 'ko';
  subtext?: string;
}

export interface ScorchMark {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  kind?: 'scorch';
}

export interface PowerUpStock {
  triple: number;
  heavy: number;
  fire: number;
  eagle: number;
  heal: number;
}

export interface MatchStats {
  winner: FighterId | null;
  rounds: number;
  jaguShots: number;
  jaguHits: number;
  jaguHeadshots: number;
  jaguMaxHit: number;
  jaguDamageDealt: number;
  poonamShots: number;
  poonamHits: number;
  poonamHeadshots: number;
  poonamDamageDealt: number;
  poonamHpRemaining: number;
  jaguHpRemaining: number;
  balloonsPopped: number;
  bestScore: number;
  score: number;
}

export interface ShotEventContext {
  event:
    | 'match_start'
    | 'jagu_hit'
    | 'jagu_headshot'
    | 'jagu_miss'
    | 'balloon_pop'
    | 'poonam_hit'
    | 'poonam_headshot'
    | 'poonam_miss'
    | 'jagu_win'
    | 'poonam_win'
    | 'jagu_heal'
    | 'poonam_heal'
    | 'powerup_pick';
  jaguHp: number;
  poonamHp: number;
  wind: number;
  damage?: number;
  powerUp?: string;
  round: number;
  arena?: ArenaId;
  matchMode?: MatchMode;
  playerMessage?: string;
}

export interface ChatLine {
  id: number;
  sender: 'jagu' | 'poonam';
  text: string;
  timestamp: number;
}

export interface VoiceSettings {
  enabled: boolean;
  banterEnabled: boolean;
  jaguHitLine: string; // spoken when Poonam hits Jagu
  poonamHitLine: string; // spoken when Jagu hits Poonam
  preferredVoiceURI: string; // '' = auto-pick best Hindi/Indian/system voice
  lang: string; // 'hi-IN' | 'en-IN' | 'en-US'
}

export interface HudSnapshot {
  mode: GameMode;
  matchMode: MatchMode;
  arena: ArenaId;
  turnPhase: TurnPhase;
  flowState?: 'PlayerAiming' | 'ProjectileInFlight' | 'ImpactAndDamage' | 'SwitchTurn' | 'GameOver';
  round: number;
  wind: number;
  difficulty: Difficulty;
  muted: boolean;
  jaguHp: number;
  jaguMaxHp: number;
  jaguGhostHp: number;
  poonamHp: number;
  poonamMaxHp: number;
  poonamGhostHp: number;
  selectedArrow: ArrowKind;
  stock: PowerUpStock; // active human player's stock
  jaguStock: PowerUpStock;
  poonamStock: PowerUpStock;
  aimAngleDeg: number;
  aimPowerPct: number;
  isAiming: boolean;
  lastBanner: string;
  stats: MatchStats;
  canSelectPowerUp: boolean;
  activePlayer: FighterId;
  onlineRole?: 'host' | 'guest' | null;
  onlineRoomCode?: string;
  distanceMeters?: number;
  opponentOffscreenSide?: 'left' | 'right' | null;
  p1Name?: string;
  p2Name?: string;
  p1AvatarUrl?: string;
  p2AvatarUrl?: string;
  activeWeaponName?: string;
  jaguStreak?: number;
  poonamStreak?: number;
  jaguShield?: boolean;
  poonamShield?: boolean;
  jaguDoubleDmg?: boolean;
  poonamDoubleDmg?: boolean;
  hasBestShot?: boolean;
  isReplayingBestShot?: boolean;
  bestShotSummary?: string;
}

export interface HitResult {
  hit: boolean;
  zone: 'head' | 'body' | 'none';
  bodyPart?: BodyHitPart;
  damage: number;
  burnBonus: number;
  impactX: number;
  impactY: number;
}

export interface TrajectoryPoint {
  x: number;
  y: number;
  t: number;
}

export interface CharacterPhotoConfig {
  dataUrl: string;
  zoom: number; // 1.0 .. 2.8
  offsetX: number; // -0.5 .. 0.5 normalized relative to portrait diameter
  offsetY: number; // -0.5 .. 0.5 normalized relative to portrait diameter
  flipX: boolean;
}

export type CharacterPhotos = Record<FighterId, CharacterPhotoConfig | null>;
