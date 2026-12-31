import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { CharacterRosterEntry } from '../game/roster';
import type { CharacterPhotos, FighterId, VoiceSettings } from '../game/types';
import { createDefaultVoiceSettings, hasHindiVoice, MAX_VOICE_LINE_LENGTH } from '../game/voice';
import {
  formatAudioFileName,
  type StoredVoiceClip,
  type VoiceEventType,
} from '../game/voiceStore';

interface VoiceModalProps {
  roster: readonly CharacterRosterEntry[];
  photos: CharacterPhotos;
  clips: StoredVoiceClip[];
  settings: VoiceSettings;
  voices: SpeechSynthesisVoice[];
  onChangeSettings: (next: VoiceSettings) => void;
  onUploadClip: (characterId: string, eventType: VoiceEventType, file: File) => Promise<void>;
  onDeleteClip: (clipId: string) => Promise<void>;
  onResetAllClips: () => Promise<void>;
  onPreviewSlot: (characterId: string, eventType: VoiceEventType, fallbackLine?: string) => void;
  onPreview: (fighter: FighterId, line: string) => void;
  onClose: () => void;
}

const SLOT_META: readonly {
  eventType: VoiceEventType;
  label: string;
  hint: string;
}[] = [
  {
    eventType: 'aim',
    label: 'Aim / Before Shot',
    hint: 'Plays once when aiming starts',
  },
  {
    eventType: 'hit',
    label: 'Hit / Headshot / Victory',
    hint: 'Plays on hit, headshot, or win',
  },
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function VoiceModal({
  roster,
  photos,
  clips,
  settings,
  voices,
  onChangeSettings,
  onUploadClip,
  onDeleteClip,
  onResetAllClips,
  onPreviewSlot,
  onPreview,
  onClose,
}: VoiceModalProps) {
  const [draft, setDraft] = useState<VoiceSettings>(settings);
  const [errorMsg, setErrorMsg] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [showSpeechOptions, setShowSpeechOptions] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const customClipCount = clips.length;
  const hindiAvailable = hasHindiVoice(voices);
  const sortedVoices = [...voices].sort((a, b) => {
    const aHi = a.lang.toLowerCase().startsWith('hi') ? 0 : a.lang.toLowerCase().includes('en-in') ? 1 : 2;
    const bHi = b.lang.toLowerCase().startsWith('hi') ? 0 : b.lang.toLowerCase().includes('en-in') ? 1 : 2;
    if (aHi !== bHi) return aHi - bHi;
    return a.name.localeCompare(b.name);
  });

  const updateSettings = (partial: Partial<VoiceSettings>) => {
    const next = { ...draft, ...partial };
    setDraft(next);
    onChangeSettings(next);
  };

  const getFallbackLine = (entry: CharacterRosterEntry, eventType: VoiceEventType): string => {
    if (eventType === 'aim') return entry.defaultAimLine;
    if (entry.id === 'jagu') return draft.jaguHitLine || entry.defaultHitLine;
    if (entry.id === 'poonam') return draft.poonamHitLine || entry.defaultHitLine;
    return entry.defaultHitLine;
  };

  const getAvatarSrc = (entry: CharacterRosterEntry): string => {
    if (entry.id === 'jagu' && photos.jagu?.dataUrl) return photos.jagu.dataUrl;
    if (entry.id === 'poonam' && photos.poonam?.dataUrl) return photos.poonam.dataUrl;
    return entry.avatarUrl;
  };

  const handleFileChange = async (
    characterId: string,
    eventType: VoiceEventType,
    input: HTMLInputElement | null
  ) => {
    const file = input?.files?.[0];
    if (input) input.value = '';
    if (!file) return;

    const actionKey = `${characterId}::${eventType}`;
    setErrorMsg('');
    setBusyKey(actionKey);
    try {
      await onUploadClip(characterId, eventType, file);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not save that audio clip. Please try another file.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteOne = async (clipId: string) => {
    setErrorMsg('');
    setBusyKey(clipId);
    try {
      await onDeleteClip(clipId);
    } catch {
      setErrorMsg('Could not remove that clip right now. Please try again.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmResetAll = async () => {
    setErrorMsg('');
    setConfirmResetAll(false);
    try {
      await onResetAllClips();
      const defaults = createDefaultVoiceSettings();
      setDraft(defaults);
      onChangeSettings(defaults);
    } catch {
      setErrorMsg('Could not reset saved voices right now.');
    }
  };

  return (
    <div
      className="arcade-scrim safe-modal-pad fixed inset-0 z-40 flex items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="voice-modal-title"
        data-testid="voice-modal"
        className="arcade-glass-modal flex max-h-[90dvh] w-full max-w-[700px] flex-col gap-3.5 overflow-hidden rounded-3xl border-[4px] border-[#3B2316] p-4 sm:p-5"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="voice-modal-title"
                className="font-display flex items-center gap-2 text-2xl font-extrabold leading-tight text-[#3B2316] sm:text-3xl"
              >
                <Volume2 className="h-6 w-6 shrink-0 text-[#1D8FA6] sm:h-7 sm:w-7" aria-hidden="true" />
                Voices
              </h2>
              <span className="rounded-lg border-2 border-[#3B2316] bg-[#FFF4DC] px-2 py-0.5 text-[11px] font-extrabold text-[#6B4A35]">
                {customClipCount > 0 ? `${customClipCount} Custom Clips` : 'All Default'}
              </span>
            </div>
            <p className="mt-0.5 text-xs font-semibold text-[#7A563C]">
              Upload multiple clips (.mp3, .wav, .ogg, .m4a) per character. Games pick randomly from each character&rsquo;s list!
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice settings"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border-[2.5px] border-[#3B2316] bg-white text-[#3B2316] shadow-[0_3px_0_#3B2316] transition-colors hover:bg-[#F7EBD5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Inline Error */}
        {errorMsg && (
          <div
            role="alert"
            data-testid="voice-error"
            className="flex shrink-0 items-center gap-2 rounded-2xl border-2 border-[#B91C1C] bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#991B1B]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              aria-label="Dismiss error"
              className="shrink-0 cursor-pointer rounded-md p-0.5 hover:bg-[#FECACA]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Scrollable Dynamic Roster Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
          <div
            data-testid="voice-roster-grid"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {roster.map((entry) => {
              const charClips = clips.filter((c) => c.characterId === entry.id.toLowerCase());

              return (
                <section
                  key={entry.id}
                  data-testid={`voice-card-${entry.id}`}
                  aria-label={`${entry.name} voices`}
                  className="flex flex-col gap-2.5 rounded-2xl border-[3px] border-[#3B2316] bg-[#FFF9ED] p-3 shadow-[0_4px_0_#3B2316]"
                >
                  {/* Character Header */}
                  <div className="flex items-center gap-2.5 border-b-2 border-[#E9D7BC] pb-2">
                    <div
                      className="h-11 w-11 shrink-0 overflow-hidden rounded-full border-[2.5px] border-[#3B2316]"
                      style={{ backgroundColor: entry.accentSoftBg }}
                    >
                      <img
                        src={getAvatarSrc(entry)}
                        alt={entry.name}
                        className="h-full w-full object-cover"
                        style={{ objectPosition: `${entry.avatarOffsetX} 18%` }}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3
                        className="font-display truncate text-xl font-extrabold leading-tight"
                        style={{ color: entry.accent }}
                      >
                        {entry.name}
                      </h3>
                      <p className="truncate text-[11px] font-bold text-[#7A563C]">
                        {entry.roleLabel} · {charClips.length} custom clip{charClips.length === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>

                  {/* Two Voice Slots */}
                  <div className="flex flex-col gap-2">
                    {SLOT_META.map((slot) => {
                      const slotClips = charClips.filter((c) => c.eventType === slot.eventType);
                      const actionKey = `${entry.id}::${slot.eventType}`;
                      const isBusy = busyKey === actionKey;
                      const fileInputKey = `${entry.id}_${slot.eventType}`;

                      return (
                        <div
                          key={slot.eventType}
                          data-testid={`voice-slot-${entry.id}-${slot.eventType}`}
                          className="flex flex-col gap-2 rounded-xl border-2 border-[#3B2316]/80 bg-white p-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-extrabold leading-snug text-[#3B2316]">
                                {slot.label}
                              </div>
                              <div className="text-[10px] font-semibold text-[#8A674C]">
                                {slot.hint}
                              </div>
                            </div>
                            <span
                              data-testid={`voice-status-${entry.id}-${slot.eventType}`}
                              className={`shrink-0 rounded-md border-[1.5px] px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                                slotClips.length > 0
                                  ? 'border-[#0F766E] bg-[#CCFBF1] text-[#115E59]'
                                  : 'border-[#C9B396] bg-[#FAF0DF] text-[#7A563C]'
                              }`}
                            >
                              {slotClips.length > 0 ? `${slotClips.length} Custom` : 'Default'}
                            </span>
                          </div>

                          {/* Uploaded Clips List */}
                          {slotClips.length > 0 && (
                            <div className="flex flex-col gap-1.5">
                              {slotClips.map((clip) => {
                                const clipBusy = busyKey === clip.id;
                                return (
                                  <div
                                    key={clip.id}
                                    className="flex items-center justify-between gap-2 rounded-lg bg-[#F0FDFA] px-2 py-1 text-[11px] font-bold text-[#0F766E]"
                                  >
                                    <span className="truncate" title={clip.fileName}>
                                      {formatAudioFileName(clip.fileName, 20)} ({formatFileSize(clip.size)})
                                    </span>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={clipBusy}
                                        data-testid={`test-clip-${clip.id}`}
                                        aria-label={`Test clip ${clip.fileName}`}
                                        onClick={() =>
                                          onPreviewSlot(
                                            entry.id,
                                            slot.eventType,
                                            getFallbackLine(entry, slot.eventType)
                                          )
                                        }
                                        className="flex h-6 cursor-pointer items-center gap-0.5 rounded border border-[#0F766E] bg-white px-1.5 text-[10px] font-extrabold text-[#0F766E] hover:bg-[#CCFBF1]"
                                      >
                                        <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                                        <span>Test</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={clipBusy}
                                        data-testid={`delete-clip-${clip.id}`}
                                        aria-label={`Delete clip ${clip.fileName}`}
                                        onClick={() => void handleDeleteOne(clip.id)}
                                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[#B91C1C] bg-white text-[#B91C1C] hover:bg-[#FEE2E2]"
                                      >
                                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <input
                            ref={(el) => {
                              fileInputRefs.current[fileInputKey] = el;
                            }}
                            data-testid={`voice-file-input-${entry.id}-${slot.eventType}`}
                            type="file"
                            accept=".mp3,.wav,.ogg,.m4a,audio/*"
                            className="hidden"
                            onChange={(e) => void handleFileChange(entry.id, slot.eventType, e.currentTarget)}
                          />

                          <div className="grid grid-cols-[1fr_auto] gap-1.5 pt-0.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              data-testid={`voice-add-${entry.id}-${slot.eventType}`}
                              onClick={() => fileInputRefs.current[fileInputKey]?.click()}
                              className="flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border-2 border-[#3B2316] bg-[#FFF4DC] px-3 text-[11px] font-extrabold text-[#3B2316] shadow-[0_2px_0_#3B2316] transition-transform hover:bg-[#FFE9BE] active:translate-y-0.5 active:shadow-none disabled:cursor-wait disabled:opacity-60"
                            >
                              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{isBusy ? 'Saving…' : '+ Add Voice'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              data-testid={`voice-test-${entry.id}-${slot.eventType}`}
                              aria-label={`Test ${entry.name} ${slot.label}`}
                              onClick={() =>
                                onPreviewSlot(
                                  entry.id,
                                  slot.eventType,
                                  getFallbackLine(entry, slot.eventType)
                                )
                              }
                              className="flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border-2 border-[#3B2316] px-3 text-[11px] font-extrabold text-white shadow-[0_2px_0_#3B2316] transition-transform hover:brightness-105 active:translate-y-0.5 active:shadow-none disabled:opacity-60"
                              style={{ backgroundColor: entry.accent }}
                            >
                              <Play className="h-3 w-3 shrink-0 fill-current" aria-hidden="true" />
                              <span>Test Slot</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          {/* Compact Voice Toggles */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={draft.enabled}
              onClick={() => updateSettings({ enabled: !draft.enabled })}
              className={`flex cursor-pointer items-center justify-between rounded-2xl border-[2.5px] border-[#3B2316] px-3 py-2 text-left transition-colors ${
                draft.enabled ? 'bg-[#DCFCE7] text-[#14532D]' : 'bg-[#F3E7D3] text-[#6B4A35]'
              }`}
            >
              <span className="text-[11px] font-extrabold uppercase tracking-wide">
                Voice Clips
              </span>
              <span className="font-display text-base font-extrabold leading-none">
                {draft.enabled ? 'ON' : 'OFF'}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={draft.banterEnabled}
              onClick={() => updateSettings({ banterEnabled: !draft.banterEnabled })}
              className={`flex cursor-pointer items-center justify-between rounded-2xl border-[2.5px] border-[#3B2316] px-3 py-2 text-left transition-colors ${
                draft.banterEnabled ? 'bg-[#DFF4F8] text-[#0E4A5C]' : 'bg-[#F3E7D3] text-[#6B4A35]'
              }`}
            >
              <span className="text-[11px] font-extrabold uppercase tracking-wide">
                Match Banter
              </span>
              <span className="font-display text-base font-extrabold leading-none">
                {draft.banterEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          {/* Collapsible Default Speech Lines & Device Voice */}
          <div className="rounded-2xl border-[2.5px] border-[#3B2316] bg-[#FFF4DC]">
            <button
              type="button"
              aria-expanded={showSpeechOptions}
              onClick={() => setShowSpeechOptions((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left"
            >
              <span className="text-xs font-extrabold text-[#5A3A24]">
                Default Speech Lines &amp; Device Voice
              </span>
              {showSpeechOptions ? (
                <ChevronUp className="h-4 w-4 text-[#5A3A24]" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#5A3A24]" aria-hidden="true" />
              )}
            </button>

            {showSpeechOptions && (
              <div className="flex flex-col gap-2.5 border-t-2 border-[#E9D7BC] px-3.5 pb-3.5 pt-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="jagu-hit-line" className="text-[11px] font-extrabold text-[#E8436A]">
                    Default Blaze Hit Line (fallback):
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="jagu-hit-line"
                      type="text"
                      maxLength={MAX_VOICE_LINE_LENGTH}
                      value={draft.jaguHitLine}
                      onChange={(e) => updateSettings({ jaguHitLine: e.target.value })}
                      className="min-w-0 flex-1 rounded-xl border-2 border-[#3B2316] bg-white px-3 py-1.5 text-xs font-bold text-[#3B2316] focus:outline-none focus:ring-2 focus:ring-[#E8436A]"
                    />
                    <button
                      type="button"
                      onClick={() => onPreview('jagu', draft.jaguHitLine)}
                      aria-label="Test Blaze fallback line"
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-[#3B2316] bg-[#E8436A] text-white shadow-[0_2px_0_#3B2316]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="poonam-hit-line" className="text-[11px] font-extrabold text-[#1D8FA6]">
                    Default Nova Hit Line (fallback):
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="poonam-hit-line"
                      type="text"
                      maxLength={MAX_VOICE_LINE_LENGTH}
                      value={draft.poonamHitLine}
                      onChange={(e) => updateSettings({ poonamHitLine: e.target.value })}
                      className="min-w-0 flex-1 rounded-xl border-2 border-[#3B2316] bg-white px-3 py-1.5 text-xs font-bold text-[#3B2316] focus:outline-none focus:ring-2 focus:ring-[#1D8FA6]"
                    />
                    <button
                      type="button"
                      onClick={() => onPreview('poonam', draft.poonamHitLine)}
                      aria-label="Test Nova fallback line"
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-[#3B2316] bg-[#1D8FA6] text-white shadow-[0_2px_0_#3B2316]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="voice-select" className="text-[11px] font-extrabold text-[#5A3A24]">
                    Device Speaking Voice
                  </label>
                  <select
                    id="voice-select"
                    value={draft.preferredVoiceURI}
                    onChange={(e) => updateSettings({ preferredVoiceURI: e.target.value })}
                    className="w-full cursor-pointer rounded-xl border-2 border-[#3B2316] bg-white px-3 py-1.5 text-xs font-bold text-[#3B2316] focus:outline-none focus:ring-2 focus:ring-[#1D8FA6]"
                  >
                    <option value="">Auto (Best Hindi / Indian / System Voice)</option>
                    {sortedVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                  {voices.length > 0 && !hindiAvailable && (
                    <p className="rounded-xl border-2 border-[#D97706] bg-[#FEF3C7] px-2.5 py-1 text-[10px] font-bold text-[#92400E]">
                      No Hindi voice pack detected — using your best installed voice plus speech bubbles.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[#E9D7BC] pt-2.5">
          {confirmResetAll ? (
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-extrabold text-[#B91C1C]">Reset all clips?</span>
              <button
                type="button"
                data-testid="voice-confirm-reset-all"
                onClick={() => void handleConfirmResetAll()}
                className="cursor-pointer rounded-xl border-2 border-[#3B2316] bg-[#DC2626] px-2.5 py-1.5 text-xs font-extrabold text-white shadow-[0_2px_0_#3B2316]"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetAll(false)}
                className="cursor-pointer rounded-xl border-2 border-[#3B2316] bg-white px-2.5 py-1.5 text-xs font-extrabold text-[#6B4A35]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="voice-reset-all"
              onClick={() => setConfirmResetAll(true)}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl border-[2.5px] border-[#3B2316] bg-white px-3 py-2 text-xs font-extrabold text-[#6B4A35] hover:bg-[#F7EBD5]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset All
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="arcade-gloss font-display cursor-pointer rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#FF6187] to-[#D63258] px-7 py-2 text-lg font-extrabold text-[#FFF8EB] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316]"
          >
            <span className="relative z-10">Done</span>
          </button>
        </div>
      </div>
    </div>
  );
}
