import {
  DEFAULT_JAGU_PHOTO_URL,
  DEFAULT_POONAM_PHOTO_URL,
} from './photos';
import { DEFAULT_JAGU_HIT_LINE, DEFAULT_POONAM_HIT_LINE } from './voice';

export interface CharacterRosterEntry {
  id: string;
  name: string;
  roleLabel: string;
  accent: string;
  accentSoftBg: string;
  avatarUrl: string;
  avatarOffsetX: string; // CSS object-position hint so face frames cleanly
  defaultAimLine: string;
  defaultHitLine: string;
  isCustom?: boolean;
}

/**
 * Single source of truth for active playable characters.
 * Adding a new character here automatically generates a card in the Voices modal
 * and registers IndexedDB voice clip slots without any UI hardcoding.
 */
export const ACTIVE_CHARACTER_ROSTER: readonly CharacterRosterEntry[] = [
  {
    id: 'jagu',
    name: 'Jagu',
    roleLabel: 'Player 1 · Left',
    accent: '#E8436A',
    accentSoftBg: '#FFF1F4',
    avatarUrl: DEFAULT_JAGU_PHOTO_URL,
    avatarOffsetX: '38%',
    defaultAimLine: 'Ready!',
    defaultHitLine: DEFAULT_JAGU_HIT_LINE,
  },
  {
    id: 'poonam',
    name: 'Poonam',
    roleLabel: 'Opponent · Right',
    accent: '#1D8FA6',
    accentSoftBg: '#EFF9FC',
    avatarUrl: DEFAULT_POONAM_PHOTO_URL,
    avatarOffsetX: '62%',
    defaultAimLine: 'Watch this!',
    defaultHitLine: DEFAULT_POONAM_HIT_LINE,
  },
];
