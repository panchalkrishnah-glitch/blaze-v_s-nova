import type { VoiceSettings } from './types';

export const VOICE_SETTINGS_KEY = 'jagu_poonam_voice_settings_v1';
export const MAX_VOICE_LINE_LENGTH = 64;

export const DEFAULT_JAGU_HIT_LINE = 'Poonam dobaa!';
export const DEFAULT_POONAM_HIT_LINE = 'Jagu waghri!';

export function createDefaultVoiceSettings(): VoiceSettings {
  return {
    enabled: true,
    banterEnabled: true,
    jaguHitLine: DEFAULT_JAGU_HIT_LINE,
    poonamHitLine: DEFAULT_POONAM_HIT_LINE,
    preferredVoiceURI: '',
    lang: 'hi-IN',
  };
}

export function sanitizeVoiceLine(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_VOICE_LINE_LENGTH);
  return cleaned || fallback;
}

export function normalizeVoiceSettings(raw: Partial<VoiceSettings> | null | undefined): VoiceSettings {
  const defaults = createDefaultVoiceSettings();
  if (!raw || typeof raw !== 'object') return defaults;

  const allowedLangs = ['hi-IN', 'en-IN', 'en-US'];
  const lang = typeof raw.lang === 'string' && allowedLangs.includes(raw.lang) ? raw.lang : defaults.lang;

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defaults.enabled,
    banterEnabled: typeof raw.banterEnabled === 'boolean' ? raw.banterEnabled : defaults.banterEnabled,
    jaguHitLine: sanitizeVoiceLine(raw.jaguHitLine, defaults.jaguHitLine),
    poonamHitLine: sanitizeVoiceLine(raw.poonamHitLine, defaults.poonamHitLine),
    preferredVoiceURI: typeof raw.preferredVoiceURI === 'string' ? raw.preferredVoiceURI.slice(0, 128) : '',
    lang,
  };
}

export function parseStoredVoiceSettings(rawJson: string | null): VoiceSettings {
  if (!rawJson) return createDefaultVoiceSettings();
  try {
    return normalizeVoiceSettings(JSON.parse(rawJson) as Partial<VoiceSettings>);
  } catch {
    return createDefaultVoiceSettings();
  }
}

export function serializeVoiceSettings(settings: VoiceSettings): string {
  return JSON.stringify(normalizeVoiceSettings(settings));
}

export function loadVoiceSettings(): VoiceSettings {
  try {
    return parseStoredVoiceSettings(window.localStorage.getItem(VOICE_SETTINGS_KEY));
  } catch {
    return createDefaultVoiceSettings();
  }
}

export function saveVoiceSettings(settings: VoiceSettings): boolean {
  try {
    window.localStorage.setItem(VOICE_SETTINGS_KEY, serializeVoiceSettings(settings));
    return true;
  } catch {
    return false;
  }
}

export interface VoiceCandidate {
  name: string;
  lang: string;
  voiceURI: string;
  default?: boolean;
  localService?: boolean;
}

export interface VoiceProsody {
  pitch: number;
  rate: number;
  volume: number;
}

/**
 * Character voice tuning tuned for natural-sounding Hindi speech:
 * - Jagu speaks deeper and steadier so banter feels warm and grounded
 * - Poonam speaks higher and slightly livelier for playful contrast
 */
export const VOICE_PROSODY: Record<'jagu' | 'poonam', VoiceProsody> = {
  jagu: { pitch: 0.88, rate: 0.96, volume: 1.0 },
  poonam: { pitch: 1.18, rate: 1.04, volume: 1.0 },
};

const NATURAL_VOICE_RE = /natural|neural|online|google|wavenet|enhanced|premium|studio/i;
const ROBOTIC_VOICE_RE = /espeak|festival|compact|eloquence|pico|sam\b|klatt/i;
const HINDI_FEMALE_RE = /swara|lekha|neerja|kavya|aditi|ananya|isha|female|woman/i;
const HINDI_MALE_RE = /madhur|prabhat|rishi|arjun|hemant|kalpana|male|man/i;

/**
 * Scores an installed SpeechSynthesis voice so natural Indian Hindi (hi-IN)
 * voices beat robotic desktop synthesizers.
 */
export function scoreVoiceCandidate(
  voice: VoiceCandidate,
  targetLang: string,
  character?: 'jagu' | 'poonam'
): number {
  const norm = (s: string) => s.toLowerCase().replace('_', '-');
  const vLang = norm(voice.lang || '');
  const wanted = norm(targetLang || 'hi-IN');
  const wantedPrefix = wanted.split('-')[0];
  const name = voice.name || '';

  let score = 0;

  // Language match (heavily prioritize hi-IN, then hi-*, then en-IN)
  if (vLang === wanted) {
    score += 110;
  } else if (vLang === 'hi-in') {
    score += 105;
  } else if (vLang.startsWith('hi-') || vLang === 'hi') {
    score += 88;
  } else if (wantedPrefix && (vLang.startsWith(`${wantedPrefix}-`) || vLang === wantedPrefix)) {
    score += 78;
  } else if (vLang === 'en-in') {
    score += 56;
  } else if (vLang.startsWith('en-')) {
    score += 18;
  }

  // Quality heuristics: favor neural/cloud/Google Hindi packs over robotic local synths
  if (NATURAL_VOICE_RE.test(name)) score += 30;
  if (/google.*(हिन्दी|hindi)/i.test(name) || /हिन्दी/.test(name)) score += 22;
  if (/(swara|madhur|lekha|neerja|prabhat|rishi|aditi|kavya)/i.test(name)) score += 16;
  if (voice.localService === false) score += 8;
  if (ROBOTIC_VOICE_RE.test(name)) score -= 35;

  // Subtle character timbre match when multiple voices exist
  if (character === 'jagu' && HINDI_MALE_RE.test(name) && !/kalpana/i.test(name)) {
    score += 10;
  } else if (character === 'poonam' && (HINDI_FEMALE_RE.test(name) || /kalpana/i.test(name))) {
    score += 10;
  }

  if (voice.default) score += 3;
  return score;
}

/**
 * Selects the most natural installed SpeechSynthesis voice for Hindi/Indian banter,
 * respecting user preference and falling back gracefully when Hindi packs are absent.
 */
export function pickBestVoice<T extends VoiceCandidate>(
  voices: readonly T[],
  preferredVoiceURI: string,
  targetLang: string,
  character?: 'jagu' | 'poonam'
): T | null {
  if (!voices.length) return null;

  if (preferredVoiceURI) {
    const exact = voices.find((v) => v.voiceURI === preferredVoiceURI);
    if (exact) return exact;
  }

  let best: T = voices[0];
  let bestScore = scoreVoiceCandidate(voices[0], targetLang, character);
  for (let i = 1; i < voices.length; i++) {
    const candidate = voices[i];
    const score = scoreVoiceCandidate(candidate, targetLang, character);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

export function hasHindiVoice(voices: readonly VoiceCandidate[]): boolean {
  return voices.some((v) => v.lang.toLowerCase().startsWith('hi'));
}

