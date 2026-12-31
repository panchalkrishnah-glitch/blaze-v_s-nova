import { solveBotShot } from './physics';
import type { ArenaId, ArrowKind, Difficulty, FighterState, PowerUpStock } from './types';

export interface BotDifficultyMeta {
  id: Difficulty;
  label: string;
  shortDesc: string;
  accent: string;
  textColor: string;
}

export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'hard', 'pro'];

export const BOT_DIFFICULTY_META: Record<Difficulty, BotDifficultyMeta> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    shortDesc: 'Relaxed aim · rare power-ups',
    accent: '#FBBF24',
    textColor: '#3B2316',
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    shortDesc: 'Reads wind · smart power-ups',
    accent: '#1D8FA6',
    textColor: '#FFF8EB',
  },
  pro: {
    id: 'pro',
    label: 'Pro',
    shortDesc: 'Headshot sniper · tactical arsenal',
    accent: '#E8436A',
    textColor: '#FFF8EB',
  },
};

export interface BotTurnInput {
  difficulty: Difficulty;
  bot: Pick<FighterState, 'x' | 'y' | 'facing' | 'hp' | 'maxHp' | 'knockOffset'>;
  target: Pick<FighterState, 'x' | 'y' | 'hp' | 'maxHp' | 'knockOffset'>;
  stock: PowerUpStock;
  wind: number;
  round: number;
  arena: ArenaId;
  rng?: () => number;
}

export interface BotTurnDecision {
  useHeal: boolean;
  chosenArrow: ArrowKind;
  angleRad: number;
  power: number;
  predictedError: number;
  aimForHead: boolean;
}

/**
 * Decides whether the bot heals with Ladoo, which arrow power-up from its REAL stock
 * best fits the current wind, knockback distance, and opponent HP, and computes the
 * ballistic launch angle/power for the chosen arrow.
 */
export function decideBotTurn(input: BotTurnInput): BotTurnDecision {
  const { difficulty, bot, target, stock, wind, round, arena } = input;
  const rng = input.rng ?? Math.random;

  const headwindAgainstBot = -(wind * bot.facing); // positive = wind blowing in bot's face
  const dist = Math.abs(target.x + target.knockOffset - (bot.x + bot.knockOffset));

  // 1. Tactical heal check (never wastes a heal if opponent can be finished right now!)
  let useHeal = false;
  if (stock.heal > 0 && bot.hp < bot.maxHp) {
    if (difficulty === 'pro') {
      const canProbablyFinish = target.hp <= 42 && (stock.heavy > 0 || stock.fire > 0 || target.hp <= 34);
      if (!canProbablyFinish && ((bot.hp <= 56 && target.hp > 42) || bot.hp <= 38)) {
        useHeal = true;
      }
    } else if (difficulty === 'hard') {
      const easyKill = target.hp <= 26;
      if (!easyKill && bot.hp <= 52) {
        useHeal = true;
      }
    } else {
      // Easy bot occasionally remembers to eat a Ladoo when hurt
      if (bot.hp <= 44 && rng() < 0.35) {
        useHeal = true;
      }
    }
  }

  // 2. Smart power-up arrow selection (strictly bounded by actual stock!)
  let chosenArrow: ArrowKind = 'normal';

  if (difficulty === 'pro') {
    if (headwindAgainstBot >= 9 && stock.heavy > 0) {
      // Cut right through nasty headwinds with low-drift Heavy arrow
      chosenArrow = 'heavy';
    } else if (target.hp <= 14 && stock.triple > 0) {
      // Guaranteed wide-spread finisher
      chosenArrow = 'triple';
    } else if (target.hp <= 48 && stock.heavy > 0) {
      // High single-hit lethal (48 headshot / 35 body)
      chosenArrow = 'heavy';
    } else if (target.hp <= 50 && stock.fire > 0) {
      // Burn bonus lethal (50 headshot / 37 body)
      chosenArrow = 'fire';
    } else if (dist > 1460 && stock.heavy > 0 && headwindAgainstBot >= 3) {
      // Long permanent-knockback shot with wind resistance
      chosenArrow = 'heavy';
    } else if (arena !== 'valley' && Math.abs(wind) >= 10 && stock.eagle > 0 && rng() < 0.5) {
      // Lock in precision over canyon pillar / fortress wall
      chosenArrow = 'eagle';
    } else if (stock.fire > 0 && rng() < 0.55) {
      chosenArrow = 'fire';
    } else if (stock.heavy > 0 && rng() < 0.5) {
      chosenArrow = 'heavy';
    } else if (stock.eagle > 0 && Math.abs(wind) >= 8 && rng() < 0.45) {
      chosenArrow = 'eagle';
    } else if (stock.triple > 0 && arena === 'valley' && rng() < 0.4) {
      chosenArrow = 'triple';
    }
  } else if (difficulty === 'hard') {
    if (headwindAgainstBot >= 10 && stock.heavy > 0) {
      chosenArrow = 'heavy';
    } else if (target.hp <= 38 && stock.fire > 0) {
      chosenArrow = 'fire';
    } else if (target.hp <= 35 && stock.heavy > 0) {
      chosenArrow = 'heavy';
    } else if (round >= 2) {
      const r = rng();
      if (r < 0.28 && stock.fire > 0) chosenArrow = 'fire';
      else if (r < 0.5 && stock.heavy > 0) chosenArrow = 'heavy';
      else if (r < 0.66 && stock.triple > 0) chosenArrow = 'triple';
      else if (r < 0.78 && Math.abs(wind) >= 8 && stock.eagle > 0) chosenArrow = 'eagle';
    }
  } else {
    // Easy bot mostly shoots normal arrows, rarely uses a power-up after round 1
    if (round >= 2 && rng() < 0.28) {
      const r = rng();
      if (r < 0.35 && stock.triple > 0) chosenArrow = 'triple';
      else if (r < 0.65 && stock.fire > 0) chosenArrow = 'fire';
      else if (stock.heavy > 0) chosenArrow = 'heavy';
    }
  }

  // 3. Target bone choice: Pro hunts headshots; Hard aims head on later rounds / Eagle; Easy aims body
  const aimForHead =
    difficulty === 'pro'
      ? chosenArrow !== 'triple'
      : difficulty === 'hard'
      ? chosenArrow === 'eagle' || (round >= 3 && rng() < 0.4)
      : false;

  const sol = solveBotShot(
    bot,
    target,
    wind,
    difficulty,
    round,
    chosenArrow,
    rng,
    arena,
    aimForHead
  );

  return {
    useHeal,
    chosenArrow,
    angleRad: sol.angleRad,
    power: sol.power,
    predictedError: sol.predictedError,
    aimForHead,
  };
}
