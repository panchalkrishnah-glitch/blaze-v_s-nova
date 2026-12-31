import type { VoiceSettings } from './types';
import { createDefaultVoiceSettings, pickBestVoice, VOICE_PROSODY } from './voice';
import type { StoredVoiceClip, VoiceEventType } from './voiceStore';

/**
 * Procedural Web Audio synthesizer + reliable Hindi-aware speech synthesis +
 * IndexedDB custom audio clip playback for Jagu, Poonam, and any future characters.
 * Handles mobile/WebView unlocks, zero-overlap stopping, and graceful error fallback.
 */
export class SoundEffects {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastCreakTime = 0;
  private voiceSettings: VoiceSettings = createDefaultVoiceSettings();
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private voicesBound = false;
  private speakDelayTimer: number | null = null;
  private voicePlaySeq = 0;
  private activeVoiceAudio: HTMLAudioElement | null = null;
  private customClipsMap = new Map<string, StoredVoiceClip[]>();
  private customClipUrls = new Map<string, string>();
  private customClipVersions = new Map<string, number>();

  public setVoiceSettings(settings: VoiceSettings): void {
    this.voiceSettings = settings;
  }

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    try {
      const synth = window.speechSynthesis;
      const list = synth.getVoices();
      if (Array.isArray(list) && list.length > 0) {
        this.cachedVoices = list;
      }
      return this.cachedVoices;
    } catch {
      return this.cachedVoices;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    } catch {
      // ignore
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  public setCustomVoiceClips(clips: StoredVoiceClip[]): void {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
    const incomingList = Array.isArray(clips) ? clips : [];
    const nextIds = new Set(incomingList.map((c) => c.id));

    // Revoke removed or replaced clip URLs cleanly
    for (const [clipId, url] of this.customClipUrls.entries()) {
      const found = incomingList.find((c) => c.id === clipId);
      const prevVer = this.customClipVersions.get(clipId);
      if (!nextIds.has(clipId) || !found || found.updatedAt !== prevVer) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
        this.customClipUrls.delete(clipId);
        this.customClipVersions.delete(clipId);
      }
    }

    // Create fresh object URLs for new/updated clips
    for (const clip of incomingList) {
      if (!clip || !clip.id || !(clip.blob instanceof Blob)) continue;
      if (this.customClipUrls.has(clip.id)) continue;
      try {
        const objUrl = URL.createObjectURL(clip.blob);
        this.customClipUrls.set(clip.id, objUrl);
        this.customClipVersions.set(clip.id, clip.updatedAt);
      } catch {
        // ignore
      }
    }

    // Rebuild character::eventType slot mapping
    this.customClipsMap.clear();
    for (const clip of incomingList) {
      if (!clip || !clip.characterId || !clip.eventType) continue;
      const slotKey = `${clip.characterId.toLowerCase()}::${clip.eventType}`;
      let list = this.customClipsMap.get(slotKey);
      if (!list) {
        list = [];
        this.customClipsMap.set(slotKey, list);
      }
      list.push(clip);
    }
  }

  public hasCustomVoiceClip(characterId: string, eventType: VoiceEventType): boolean {
    const slotKey = `${characterId.toLowerCase()}::${eventType}`;
    const list = this.customClipsMap.get(slotKey);
    return Boolean(list && list.length > 0);
  }

  /**
   * Immediately halts any playing custom clip, queued delay timer, or speech synth
   * so character voices never overlap awkwardly.
   */
  public stopCurrentVoice(): void {
    this.voicePlaySeq += 1;
    if (this.speakDelayTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.speakDelayTimer);
      this.speakDelayTimer = null;
    }
    if (this.activeVoiceAudio) {
      try {
        this.activeVoiceAudio.pause();
        this.activeVoiceAudio.currentTime = 0;
        this.activeVoiceAudio.src = '';
      } catch {
        // ignore
      }
      this.activeVoiceAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public disposeVoiceResources(): void {
    this.stopCurrentVoice();
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      for (const url of this.customClipUrls.values()) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      }
    }
    this.customClipUrls.clear();
    this.customClipVersions.clear();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopCurrentVoice();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public playBowCreak(power: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastCreakTime < 0.09) return;
    this.lastCreakTime = now;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 120 + power * 140;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.16, now + 0.05);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playShoot(power: number, kind: 'normal' | 'triple' | 'heavy' | 'fire' | 'eagle'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'heavy' ? 'sawtooth' : 'triangle';
    const startFreq = (kind === 'heavy' ? 140 : 210 + power * 130) * jitter;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + (kind === 'heavy' ? 0.24 : 0.16));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(kind === 'fire' ? 1800 : 1200, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(kind === 'heavy' ? 0.2 : 0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (kind === 'heavy' ? 0.26 : 0.18));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);

    this.playNoiseBurst(0.11, kind === 'fire' ? 1400 : 950, 0.07, 0.02);

    if (kind === 'triple') {
      setTimeout(() => this.playTone(520 * jitter, 240, 0.09, 'sine', 0.06), 35);
      setTimeout(() => this.playTone(620 * jitter, 280, 0.09, 'sine', 0.05), 75);
    } else if (kind === 'eagle') {
      this.playTone(880 * jitter, 1320, 0.18, 'sine', 0.07);
    } else if (kind === 'fire') {
      this.playNoiseBurst(0.22, 650, 0.09, 0.01);
    }
  }

  public playGroundThud(isHeavy = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isHeavy ? 110 : 145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);

    gain.gain.setValueAtTime(isHeavy ? 0.22 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playStoneClank(): void {
    this.playTone(320, 140, 0.11, 'square', 0.08);
    this.playNoiseBurst(0.07, 1900, 0.09, 0);
  }

  public playWoodBreak(): void {
    this.playTone(190, 72, 0.13, 'sawtooth', 0.11);
    this.playNoiseBurst(0.14, 980, 0.16, 0);
    this.playNoiseBurst(0.09, 2200, 0.09, 0.025);
  }

  public playGeyserIgnite(): void {
    this.playTone(210, 520, 0.22, 'sawtooth', 0.075);
    this.playNoiseBurst(0.28, 1250, 0.12, 0);
  }

  public playWindGust(): void {
    this.playNoiseBurst(0.38, 620, 0.085, 0);
    this.playTone(260, 180, 0.34, 'sine', 0.035);
  }

  public playHit(isHeadshot: boolean, isHeavy: boolean, isFire: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    // 1. Sub-bass punch so every impact feels tactile underneath the voice banter
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime((isHeavy ? 140 : 175) * jitter, now);
    sub.frequency.exponentialRampToValueAtTime(46, now + (isHeavy ? 0.19 : 0.13));
    subGain.gain.setValueAtTime(isHeavy ? 0.24 : 0.18, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.21 : 0.14));
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.22);

    // 2. Resonant arrow thwack
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const f0 = (isHeadshot ? 540 : isHeavy ? 210 : 300) * jitter;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 190 : 100, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 420 : 145, now + 0.21);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);

    // 3. Crisp slap / impact snap transient (cuts cleanly under Hindi voice)
    this.playNoiseBurst(0.042, isHeadshot ? 2900 : 2300, isHeadshot ? 0.16 : 0.12, 0);

    // 4. Optional subtle shimmer / burn crackle accents
    if (isHeadshot) {
      setTimeout(() => this.playTone(784, 1046, 0.11, 'sine', 0.1), 28);
      setTimeout(() => this.playTone(1174, 1568, 0.17, 'sine', 0.085), 82);
    }

    if (isFire) {
      this.playNoiseBurst(0.24, 980, 0.11, 0.015);
      this.playNoiseBurst(0.12, 3200, 0.06, 0.04);
    } else {
      this.playNoiseBurst(0.065, 1350, 0.055, 0.012);
    }
  }

  public playBalloonPop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoiseBurst(0.055, 2200, 0.15, 0);
    setTimeout(() => this.playTone(587, 880, 0.12, 'triangle', 0.1), 40);
    setTimeout(() => this.playTone(880, 1174, 0.16, 'sine', 0.09), 110);
  }

  public playHeal(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, n * 1.03, 0.18, 'sine', 0.09), idx * 75);
    });
  }

  public playSelect(): void {
    this.playTone(460, 620, 0.065, 'triangle', 0.065);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    const delays = [0, 90, 180, 270, 420, 520];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, n, i === notes.length - 1 ? 0.45 : 0.16, 'triangle', 0.12), delays[i]);
    });
  }

  public playDefeat(): void {
    const notes = [392, 349.23, 329.63, 261.63];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, n * 0.94, 0.28, 'triangle', 0.11), i * 160);
    });
  }

  private playComicReactionChime(isHighPitch: boolean): void {
    if (isHighPitch) {
      this.playTone(540, 740, 0.09, 'triangle', 0.08);
      setTimeout(() => this.playTone(680, 490, 0.12, 'triangle', 0.07), 85);
    } else {
      this.playTone(300, 210, 0.1, 'sawtooth', 0.06);
      setTimeout(() => this.playTone(250, 320, 0.12, 'triangle', 0.07), 90);
    }
  }

  private speakLine(
    text: string,
    character: 'jagu' | 'poonam',
    delayMs = 0
  ): void {
    if (this.muted || !this.voiceSettings.enabled) return;
    const isHighPitch = character === 'poonam';
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.playComicReactionChime(isHighPitch);
      return;
    }

    const cleaned = text.trim();
    if (!cleaned) return;

    if (this.speakDelayTimer !== null) {
      window.clearTimeout(this.speakDelayTimer);
      this.speakDelayTimer = null;
    }

    const runSpeech = () => {
      this.speakDelayTimer = null;
      if (this.muted || !this.voiceSettings.enabled) return;

      try {
        const synth = window.speechSynthesis;
        synth.cancel();
        // Unstuck paused speech queue in Chrome/Android WebViews
        if (synth.paused) {
          synth.resume();
        }

        const utter = new SpeechSynthesisUtterance(cleaned);
        const voices = this.getAvailableVoices();
        const chosen = pickBestVoice(
          voices,
          this.voiceSettings.preferredVoiceURI,
          this.voiceSettings.lang || 'hi-IN',
          character
        );
        if (chosen) {
          utter.voice = chosen;
          utter.lang = chosen.lang;
        } else {
          utter.lang = this.voiceSettings.lang || 'hi-IN';
        }

        // Apply tuned character prosody with subtle humanizing jitter so repeats sound natural
        const profile = VOICE_PROSODY[character];
        const pitchJitter = (Math.random() * 2 - 1) * 0.025;
        const rateJitter = (Math.random() * 2 - 1) * 0.02;
        utter.pitch = Math.max(0.65, Math.min(1.5, profile.pitch + pitchJitter));
        utter.rate = Math.max(0.82, Math.min(1.25, profile.rate + rateJitter));
        utter.volume = profile.volume;

        let fallbackPlayed = false;
        const playFallbackOnce = () => {
          if (fallbackPlayed) return;
          fallbackPlayed = true;
          this.playComicReactionChime(isHighPitch);
        };

        utter.onerror = () => playFallbackOnce();

        // Safety timer: if speech synth silently fails on WebView without starting within 650ms, play chime
        const guardTimer = window.setTimeout(() => {
          if (!synth.speaking && !synth.pending) {
            playFallbackOnce();
          }
        }, 650);
        utter.onstart = () => window.clearTimeout(guardTimer);
        utter.onend = () => window.clearTimeout(guardTimer);

        synth.speak(utter);
      } catch {
        this.playComicReactionChime(isHighPitch);
      }
    };

    if (delayMs > 0) {
      this.speakDelayTimer = window.setTimeout(runSpeech, delayMs);
    } else {
      runSpeech();
    }
  }

  /**
   * Plays a character's custom IndexedDB audio clip for the given slot ('aim' | 'hit'),
   * falling back safely to speech synthesis or a subtle cue when no custom clip exists.
   * Always stops any prior voice first so clips never overlap, and swallows playback errors.
   */
  public playCharacterVoice(
    characterId: string,
    eventType: VoiceEventType,
    opts?: { fallbackLine?: string; delayMs?: number; forcePreview?: boolean }
  ): void {
    const forcePreview = Boolean(opts?.forcePreview);
    if (this.muted || (!forcePreview && !this.voiceSettings.enabled)) return;

    this.stopCurrentVoice();
    const mySeq = this.voicePlaySeq;
    const delayMs = opts?.delayMs ?? 0;
    const slotKey = `${characterId.toLowerCase()}::${eventType}`;
    const clipList = this.customClipsMap.get(slotKey);
    const chosenClip =
      clipList && clipList.length > 0
        ? clipList[Math.floor(Math.random() * clipList.length)]
        : null;
    const customUrl = chosenClip ? this.customClipUrls.get(chosenClip.id) : null;
    const speechChar: 'jagu' | 'poonam' = characterId === 'poonam' ? 'poonam' : 'jagu';
    const fallbackLine = opts?.fallbackLine;

    const triggerNow = () => {
      if (this.voicePlaySeq !== mySeq) return;
      if (this.muted || (!forcePreview && !this.voiceSettings.enabled)) return;

      if (customUrl && typeof Audio !== 'undefined') {
        try {
          const audio = new Audio(customUrl);
          audio.preload = 'auto';
          audio.volume = 1.0;
          this.activeVoiceAudio = audio;

          const cleanup = () => {
            if (this.activeVoiceAudio === audio) {
              this.activeVoiceAudio = null;
            }
          };
          audio.onended = cleanup;
          audio.onerror = () => {
            cleanup();
            if (fallbackLine && (eventType === 'hit' || forcePreview)) {
              this.speakLine(fallbackLine, speechChar, 0);
            }
          };

          const playPromise = audio.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
              cleanup();
              if (fallbackLine && (eventType === 'hit' || forcePreview)) {
                this.speakLine(fallbackLine, speechChar, 0);
              }
            });
          }
          return;
        } catch {
          this.activeVoiceAudio = null;
        }
      }

      // Default behavior when no custom clip is uploaded for this slot
      if (fallbackLine && (eventType === 'hit' || forcePreview)) {
        this.speakLine(fallbackLine, speechChar, 0);
      } else if (forcePreview && eventType === 'aim') {
        this.playComicReactionChime(speechChar === 'poonam');
      }
    };

    if (delayMs > 0 && typeof window !== 'undefined') {
      this.speakDelayTimer = window.setTimeout(() => {
        this.speakDelayTimer = null;
        triggerNow();
      }, delayMs);
    } else {
      triggerNow();
    }
  }

  public playJaguVoice(overrideLine?: string, delayMs?: number): void {
    this.playCharacterVoice('jagu', 'hit', {
      fallbackLine: overrideLine ?? this.voiceSettings.jaguHitLine,
      delayMs: delayMs ?? (overrideLine ? 0 : 85),
    });
  }

  public playPoonamVoice(overrideLine?: string, delayMs?: number): void {
    this.playCharacterVoice('poonam', 'hit', {
      fallbackLine: overrideLine ?? this.voiceSettings.poonamHitLine,
      delayMs: delayMs ?? (overrideLine ? 0 : 85),
    });
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqStart !== freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(duration: number, cutoffHz: number, volume: number, delay: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoffHz;
    filter.Q.value = 0.8;

    const gain = ctx.createGain();
    const now = ctx.currentTime + delay;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }
}
