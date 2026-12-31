import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  Plus,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_P1_CHAR_ID,
  DEFAULT_P2_CHAR_ID,
  shouldFlipFighterSprite,
  type CustomLoadoutSelection,
  type WeaponOption,
} from '../game/customStore';
import type { CharacterRosterEntry } from '../game/roster';

interface CustomizeModalProps {
  roster: readonly CharacterRosterEntry[];
  weapons: readonly WeaponOption[];
  selection: CustomLoadoutSelection;
  onSelectP1: (characterId: string) => void;
  onSelectP2: (characterId: string) => void;
  onSwapSides: () => void;
  onSelectWeapon: (weaponId: string) => void;
  onAddCharacter: (name: string, file: File) => Promise<void>;
  onDeleteCharacter: (characterId: string) => Promise<void>;
  onAddWeapon: (
    name: string,
    file: File,
    damageMultiplier: number,
    knockbackMultiplier: number
  ) => Promise<void>;
  onDeleteWeapon: (weaponId: string) => Promise<void>;
  onClose: () => void;
}

type CustomizeTab = 'characters' | 'weapons';

function DefaultBowIcon() {
  return (
    <svg viewBox="0 0 80 80" className="h-14 w-14" fill="none" aria-hidden="true">
      {/* Curved wooden bow */}
      <path
        d="M28 14 C50 28, 50 52, 28 66"
        stroke="#3B2316"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M28 14 C50 28, 50 52, 28 66"
        stroke="#A16236"
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      <line x1="28" y1="15" x2="28" y2="65" stroke="#3B2316" strokeWidth="1.8" opacity="0.7" />
      {/* Arrow */}
      <line x1="16" y1="40" x2="64" y2="40" stroke="#3B2316" strokeWidth="5.5" strokeLinecap="round" />
      <line x1="16" y1="40" x2="62" y2="40" stroke="#C08457" strokeWidth="2.8" strokeLinecap="round" />
      <polygon points="69,40 57,33 57,47" fill="#E5E7EB" stroke="#3B2316" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="14,40 24,33 21,40 24,47" fill="#E8436A" stroke="#3B2316" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

const CHECKER_BG = {
  backgroundImage:
    'linear-gradient(45deg, #F3E6D1 25%, transparent 25%), linear-gradient(-45deg, #F3E6D1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #F3E6D1 75%), linear-gradient(-45deg, transparent 75%, #F3E6D1 75%)',
  backgroundSize: '14px 14px',
  backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0',
};

export function CustomizeModal({
  roster,
  weapons,
  selection,
  onSelectP1,
  onSelectP2,
  onSwapSides,
  onSelectWeapon,
  onAddCharacter,
  onDeleteCharacter,
  onAddWeapon,
  onDeleteWeapon,
  onClose,
}: CustomizeModalProps) {
  const [tab, setTab] = useState<CustomizeTab>('characters');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Add character form
  const [addingChar, setAddingChar] = useState(false);
  const [charName, setCharName] = useState('');
  const [charFile, setCharFile] = useState<File | null>(null);
  const [charPreviewUrl, setCharPreviewUrl] = useState<string | null>(null);
  const charFileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmDeleteCharId, setConfirmDeleteCharId] = useState<string | null>(null);

  // Add weapon form
  const [addingWeapon, setAddingWeapon] = useState(false);
  const [weaponName, setWeaponName] = useState('');
  const [weaponFile, setWeaponFile] = useState<File | null>(null);
  const [weaponPreviewUrl, setWeaponPreviewUrl] = useState<string | null>(null);
  const [weaponDmg, setWeaponDmg] = useState(1.2);
  const [weaponKb, setWeaponKb] = useState(1.2);
  const weaponFileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmDeleteWeaponId, setConfirmDeleteWeaponId] = useState<string | null>(null);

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

  useEffect(() => {
    return () => {
      if (charPreviewUrl) URL.revokeObjectURL(charPreviewUrl);
    };
  }, [charPreviewUrl]);

  useEffect(() => {
    return () => {
      if (weaponPreviewUrl) URL.revokeObjectURL(weaponPreviewUrl);
    };
  }, [weaponPreviewUrl]);

  const resetCharForm = () => {
    setCharName('');
    setCharFile(null);
    if (charPreviewUrl) URL.revokeObjectURL(charPreviewUrl);
    setCharPreviewUrl(null);
    setAddingChar(false);
  };

  const resetWeaponForm = () => {
    setWeaponName('');
    setWeaponFile(null);
    if (weaponPreviewUrl) URL.revokeObjectURL(weaponPreviewUrl);
    setWeaponPreviewUrl(null);
    setWeaponDmg(1.2);
    setWeaponKb(1.2);
    setAddingWeapon(false);
  };

  const handlePickCharFile = (file: File | null) => {
    if (!file) return;
    if (charPreviewUrl) URL.revokeObjectURL(charPreviewUrl);
    setCharFile(file);
    setCharPreviewUrl(URL.createObjectURL(file));
    setErrorMsg('');
  };

  const handlePickWeaponFile = (file: File | null) => {
    if (!file) return;
    if (weaponPreviewUrl) URL.revokeObjectURL(weaponPreviewUrl);
    setWeaponFile(file);
    setWeaponPreviewUrl(URL.createObjectURL(file));
    setErrorMsg('');
  };

  const handleSaveCharacter = async () => {
    if (!charName.trim()) {
      setErrorMsg('Please enter a character name.');
      return;
    }
    if (!charFile) {
      setErrorMsg('Please upload a transparent PNG sprite for your character.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      await onAddCharacter(charName, charFile);
      resetCharForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save character.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWeapon = async () => {
    if (!weaponName.trim()) {
      setErrorMsg('Please enter a weapon name.');
      return;
    }
    if (!weaponFile) {
      setErrorMsg('Please upload a transparent PNG image for your weapon.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      await onAddWeapon(weaponName, weaponFile, weaponDmg, weaponKb);
      resetWeaponForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save weapon.');
    } finally {
      setSaving(false);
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
        aria-labelledby="customize-modal-title"
        data-testid="customize-modal"
        className="arcade-glass-modal flex max-h-[90dvh] w-full max-w-[700px] flex-col gap-3 overflow-hidden rounded-3xl border-[4px] border-[#3B2316] p-4 sm:p-5"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="customize-modal-title"
              className="font-display flex items-center gap-2 text-2xl font-extrabold leading-tight text-[#3B2316] sm:text-3xl"
            >
              <Sparkles className="h-6 w-6 shrink-0 text-[#D97706] sm:h-7 sm:w-7" aria-hidden="true" />
              Customize
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-[#7A563C]">
              Pick your fighters and weapon, or upload custom PNGs saved on this device.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customize modal"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border-[2.5px] border-[#3B2316] bg-white text-[#3B2316] shadow-[0_3px_0_#3B2316] transition-colors hover:bg-[#F7EBD5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Two Tabs */}
        <div
          role="tablist"
          aria-label="Customization sections"
          className="grid shrink-0 grid-cols-2 gap-2 rounded-2xl border-[2.5px] border-[#3B2316] bg-[#F3E4CC] p-1"
        >
          <button
            type="button"
            role="tab"
            data-testid="tab-characters"
            aria-selected={tab === 'characters'}
            onClick={() => {
              setTab('characters');
              setErrorMsg('');
              setConfirmDeleteWeaponId(null);
            }}
            className={`font-display flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl text-sm font-extrabold transition-colors sm:text-base ${
              tab === 'characters'
                ? 'border-2 border-[#3B2316] bg-[#E8436A] text-[#FFF8EB] shadow-[0_2px_0_#3B2316]'
                : 'text-[#6B4A35] hover:bg-[#FFF4DC]'
            }`}
          >
            <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Characters ({roster.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            data-testid="tab-weapons"
            aria-selected={tab === 'weapons'}
            onClick={() => {
              setTab('weapons');
              setErrorMsg('');
              setConfirmDeleteCharId(null);
            }}
            className={`font-display flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl text-sm font-extrabold transition-colors sm:text-base ${
              tab === 'weapons'
                ? 'border-2 border-[#3B2316] bg-[#1D8FA6] text-[#FFF8EB] shadow-[0_2px_0_#3B2316]'
                : 'text-[#6B4A35] hover:bg-[#FFF4DC]'
            }`}
          >
            <Swords className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Weapons ({weapons.length})</span>
          </button>
        </div>

        {/* Inline Error */}
        {errorMsg && (
          <div
            role="alert"
            data-testid="customize-error"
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

        {/* Scrollable Tab Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
          {tab === 'characters' && (() => {
            const p1Entry =
              roster.find((r) => r.id === selection.p1CharacterId) || roster[0];
            const p2Entry =
              roster.find((r) => r.id === selection.p2CharacterId) || roster[1] || roster[0];
            const flipP1Avatar = p1Entry
              ? shouldFlipFighterSprite(p1Entry.id, Boolean(p1Entry.isCustom), 1)
              : false;
            const flipP2Avatar = p2Entry
              ? shouldFlipFighterSprite(p2Entry.id, Boolean(p2Entry.isCustom), -1)
              : false;

            return (
            <>
              {/* Current Matchup & One-Click Swap Bar */}
              <div
                data-testid="matchup-swap-bar"
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-[2.5px] border-[#3B2316] bg-[#FFF4DC] px-3 py-2 shadow-[0_3px_0_#3B2316]"
              >
                {/* P1 Side */}
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="shrink-0 rounded-md border-[1.5px] border-[#3B2316] bg-[#E8436A] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white">
                    P1
                  </span>
                  {p1Entry && (
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[#E8436A] bg-white"
                      style={CHECKER_BG}
                    >
                      <img
                        src={p1Entry.avatarUrl}
                        alt={p1Entry.name}
                        className={`h-full w-full object-contain p-0.5 ${
                          flipP1Avatar ? 'scale-x-[-1]' : ''
                        }`}
                      />
                    </div>
                  )}
                  <span
                    data-testid="matchup-p1-name"
                    className="font-display max-w-[82px] truncate text-sm font-extrabold text-[#E8436A] sm:max-w-[115px] sm:text-base"
                  >
                    {p1Entry?.name || 'Blaze'}
                  </span>
                </div>

                {/* Center Swap Button */}
                <div className="flex shrink-0 flex-col items-center gap-0.5">
                  <button
                    type="button"
                    data-testid="swap-sides-btn"
                    onClick={onSwapSides}
                    className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border-[2.5px] border-[#3B2316] bg-[#FFD166] px-2.5 py-1.5 text-[11px] font-extrabold text-[#3B2316] shadow-[0_2px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 sm:px-3 sm:text-xs"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Swap P1 ↔ P2</span>
                  </button>
                </div>

                {/* P2 Side */}
                <div className="flex min-w-0 items-center justify-end gap-1.5">
                  <span
                    data-testid="matchup-p2-name"
                    className="font-display max-w-[82px] truncate text-sm font-extrabold text-[#1D8FA6] sm:max-w-[115px] sm:text-base"
                  >
                    {p2Entry?.name || 'Nova'}
                  </span>
                  {p2Entry && (
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[#1D8FA6] bg-white"
                      style={CHECKER_BG}
                    >
                      <img
                        src={p2Entry.avatarUrl}
                        alt={p2Entry.name}
                        className={`h-full w-full object-contain p-0.5 ${
                          flipP2Avatar ? 'scale-x-[-1]' : ''
                        }`}
                      />
                    </div>
                  )}
                  <span className="shrink-0 rounded-md border-[1.5px] border-[#3B2316] bg-[#1D8FA6] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white">
                    P2
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#6B4A35]">
                  P1 always faces <span className="text-[#E8436A]">right</span>, P2 always faces{' '}
                  <span className="text-[#1D8FA6]">left</span>. New fighters auto-appear in Voices!
                </p>
                {!addingChar && (
                  <button
                    type="button"
                    data-testid="add-character-btn"
                    onClick={() => {
                      setAddingChar(true);
                      setErrorMsg('');
                    }}
                    className="flex cursor-pointer items-center gap-1.5 rounded-xl border-[2.5px] border-[#3B2316] bg-[#FFD166] px-3 py-1.5 text-xs font-extrabold text-[#3B2316] shadow-[0_2px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>+ Add Character</span>
                  </button>
                )}
              </div>

              {/* Inline Add Character Form */}
              {addingChar && (
                <div
                  data-testid="add-character-form"
                  className="flex flex-col gap-3 rounded-2xl border-[3px] border-[#3B2316] bg-[#FFF4DC] p-3.5 shadow-[0_4px_0_#3B2316]"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-extrabold text-[#3B2316]">
                      New Custom Character
                    </h3>
                    <button
                      type="button"
                      onClick={resetCharForm}
                      aria-label="Cancel adding character"
                      className="cursor-pointer rounded-lg p-1 text-[#6B4A35] hover:bg-[#EEDBB8]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[110px_1fr]">
                    <div
                      className="flex h-[110px] items-center justify-center overflow-hidden rounded-xl border-2 border-[#3B2316] bg-white"
                      style={CHECKER_BG}
                    >
                      {charPreviewUrl ? (
                        <img
                          src={charPreviewUrl}
                          alt="Character preview"
                          className="h-full w-full object-contain p-1"
                        />
                      ) : (
                        <span className="px-2 text-center text-[10px] font-bold text-[#7A563C]">
                          PNG Sprite Preview
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-2">
                      <input
                        data-testid="char-name-input"
                        type="text"
                        maxLength={22}
                        placeholder="Character Name (e.g., Arjun)"
                        value={charName}
                        onChange={(e) => setCharName(e.target.value)}
                        className="w-full rounded-xl border-2 border-[#3B2316] bg-white px-3 py-2 text-sm font-bold text-[#3B2316] focus:outline-none focus:ring-2 focus:ring-[#E8436A]"
                      />
                      <input
                        ref={charFileInputRef}
                        data-testid="char-file-input"
                        type="file"
                        accept=".png,.webp,.jpg,.jpeg,image/*"
                        className="hidden"
                        onChange={(e) => handlePickCharFile(e.currentTarget.files?.[0] ?? null)}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => charFileInputRef.current?.click()}
                          className="flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#3B2316] bg-white px-3 py-1.5 text-xs font-extrabold text-[#3B2316] shadow-[0_2px_0_#3B2316] hover:bg-[#FAF0DF]"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{charFile ? 'Change PNG' : 'Upload PNG'}</span>
                        </button>
                        {charFile && (
                          <span className="max-w-[160px] truncate text-[11px] font-bold text-[#0F766E]">
                            {charFile.name}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] font-semibold text-[#7A563C]">
                        Automatically matched to Blaze &amp; Nova&rsquo;s exact height, ground anchor, and hitbox.
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={resetCharForm}
                      className="cursor-pointer rounded-xl border-2 border-[#3B2316] bg-white px-3 py-1.5 text-xs font-extrabold text-[#6B4A35]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      data-testid="save-character-btn"
                      onClick={() => void handleSaveCharacter()}
                      className="cursor-pointer rounded-xl border-2 border-[#3B2316] bg-[#E8436A] px-4 py-1.5 text-xs font-extrabold text-[#FFF8EB] shadow-[0_2px_0_#3B2316] disabled:opacity-60"
                    >
                      {saving ? 'Saving…' : 'Save Character'}
                    </button>
                  </div>
                </div>
              )}

              {/* Characters Grid */}
              <div
                data-testid="characters-grid"
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3"
              >
                {roster.map((entry) => {
                  const isP1 = selection.p1CharacterId === entry.id;
                  const isP2 = selection.p2CharacterId === entry.id;
                  const isDefault =
                    entry.id === DEFAULT_P1_CHAR_ID || entry.id === DEFAULT_P2_CHAR_ID;
                  const pendingDelete = confirmDeleteCharId === entry.id;

                  return (
                    <div
                      key={entry.id}
                      data-testid={`custom-char-card-${entry.id}`}
                      className={`relative flex flex-col gap-2 rounded-2xl border-[3px] bg-[#FFF9ED] p-2.5 shadow-[0_4px_0_#3B2316] transition-colors ${
                        isP1 && isP2
                          ? 'border-[#7C3AED] ring-2 ring-[#C4B5FD]'
                          : isP1
                          ? 'border-[#E8436A] ring-2 ring-[#FBCFE8]'
                          : isP2
                          ? 'border-[#1D8FA6] ring-2 ring-[#BAE6FD]'
                          : 'border-[#3B2316]'
                      }`}
                    >
                      {/* Active P1 (left) / P2 (right) Badges */}
                      <div className="flex min-h-[24px] items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          {isP1 ? (
                            <span
                              data-testid={`badge-p1-${entry.id}`}
                              className="rounded-md border-[1.5px] border-[#3B2316] bg-[#E8436A] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white"
                            >
                              P1
                            </span>
                          ) : !isP2 ? (
                            <span className="rounded-md border-[1.5px] border-[#C9B396] bg-[#FAF0DF] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-[#7A563C]">
                              {isDefault ? 'Default' : 'Custom'}
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1">
                          {isP2 && (
                            <span
                              data-testid={`badge-p2-${entry.id}`}
                              className="rounded-md border-[1.5px] border-[#3B2316] bg-[#1D8FA6] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white"
                            >
                              P2
                            </span>
                          )}
                          {!isDefault && !pendingDelete && (
                            <button
                              type="button"
                              data-testid={`delete-char-${entry.id}`}
                              aria-label={`Delete ${entry.name}`}
                              onClick={() => setConfirmDeleteCharId(entry.id)}
                              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border-[1.5px] border-[#3B2316]/60 bg-white text-[#B91C1C] hover:bg-[#FEE2E2]"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Sprite Preview */}
                      <div
                        className="flex h-24 items-center justify-center overflow-hidden rounded-xl border-2 border-[#3B2316]/80 bg-white sm:h-28"
                        style={CHECKER_BG}
                      >
                        <img
                          src={entry.avatarUrl}
                          alt={entry.name}
                          className="h-full w-full object-contain p-1"
                        />
                      </div>

                      <div className="min-w-0 text-center">
                        <h3
                          className="font-display truncate text-base font-extrabold leading-tight sm:text-lg"
                          style={{ color: entry.accent }}
                        >
                          {entry.name}
                        </h3>
                      </div>

                      {pendingDelete ? (
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            data-testid={`confirm-delete-char-${entry.id}`}
                            onClick={() => {
                              setConfirmDeleteCharId(null);
                              void onDeleteCharacter(entry.id);
                            }}
                            className="flex-1 cursor-pointer rounded-lg border-2 border-[#3B2316] bg-[#DC2626] py-1 text-[10px] font-extrabold text-white"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCharId(null)}
                            className="flex-1 cursor-pointer rounded-lg border-2 border-[#3B2316] bg-white py-1 text-[10px] font-extrabold text-[#6B4A35]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          <button
                            type="button"
                            data-testid={`select-p1-${entry.id}`}
                            aria-pressed={isP1}
                            onClick={() => onSelectP1(entry.id)}
                            className={`flex h-7 w-full cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-lg border-2 border-[#3B2316] text-[11px] font-extrabold transition-colors ${
                              isP1
                                ? 'bg-[#E8436A] text-white'
                                : 'bg-white text-[#E8436A] hover:bg-[#FFF1F4]'
                            }`}
                          >
                            {isP1 && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                            <span>My Side (P1)</span>
                          </button>
                          <button
                            type="button"
                            data-testid={`select-p2-${entry.id}`}
                            aria-pressed={isP2}
                            onClick={() => onSelectP2(entry.id)}
                            className={`flex h-7 w-full cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-lg border-2 border-[#3B2316] text-[11px] font-extrabold transition-colors ${
                              isP2
                                ? 'bg-[#1D8FA6] text-white'
                                : 'bg-white text-[#1D8FA6] hover:bg-[#EFF9FC]'
                            }`}
                          >
                            {isP2 && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                            <span>Opponent (P2)</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
            );
          })()}

          {tab === 'weapons' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#6B4A35]">
                  Choose the active projectile for your duel. Custom PNGs rotate along the arc!
                </p>
                {!addingWeapon && (
                  <button
                    type="button"
                    data-testid="add-weapon-btn"
                    onClick={() => {
                      setAddingWeapon(true);
                      setErrorMsg('');
                    }}
                    className="flex cursor-pointer items-center gap-1.5 rounded-xl border-[2.5px] border-[#3B2316] bg-[#FFD166] px-3 py-1.5 text-xs font-extrabold text-[#3B2316] shadow-[0_2px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>+ Add Weapon</span>
                  </button>
                )}
              </div>

              {/* Inline Add Weapon Form */}
              {addingWeapon && (
                <div
                  data-testid="add-weapon-form"
                  className="flex flex-col gap-3 rounded-2xl border-[3px] border-[#3B2316] bg-[#FFF4DC] p-3.5 shadow-[0_4px_0_#3B2316]"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-extrabold text-[#3B2316]">
                      New Custom Weapon
                    </h3>
                    <button
                      type="button"
                      onClick={resetWeaponForm}
                      aria-label="Cancel adding weapon"
                      className="cursor-pointer rounded-lg p-1 text-[#6B4A35] hover:bg-[#EEDBB8]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[110px_1fr]">
                    <div
                      className="flex h-[110px] items-center justify-center overflow-hidden rounded-xl border-2 border-[#3B2316] bg-white"
                      style={CHECKER_BG}
                    >
                      {weaponPreviewUrl ? (
                        <img
                          src={weaponPreviewUrl}
                          alt="Weapon preview"
                          className="h-full w-full object-contain p-2"
                        />
                      ) : (
                        <span className="px-2 text-center text-[10px] font-bold text-[#7A563C]">
                          Projectile PNG
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-2">
                      <input
                        data-testid="weapon-name-input"
                        type="text"
                        maxLength={22}
                        placeholder="Weapon Name (e.g., Golden Trident)"
                        value={weaponName}
                        onChange={(e) => setWeaponName(e.target.value)}
                        className="w-full rounded-xl border-2 border-[#3B2316] bg-white px-3 py-2 text-sm font-bold text-[#3B2316] focus:outline-none focus:ring-2 focus:ring-[#1D8FA6]"
                      />
                      <input
                        ref={weaponFileInputRef}
                        data-testid="weapon-file-input"
                        type="file"
                        accept=".png,.webp,.jpg,.jpeg,image/*"
                        className="hidden"
                        onChange={(e) => handlePickWeaponFile(e.currentTarget.files?.[0] ?? null)}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => weaponFileInputRef.current?.click()}
                          className="flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#3B2316] bg-white px-3 py-1.5 text-xs font-extrabold text-[#3B2316] shadow-[0_2px_0_#3B2316] hover:bg-[#FAF0DF]"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{weaponFile ? 'Change PNG' : 'Upload PNG'}</span>
                        </button>
                        {weaponFile && (
                          <span className="max-w-[160px] truncate text-[11px] font-bold text-[#0F766E]">
                            {weaponFile.name}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <label className="flex flex-col gap-1 text-[11px] font-extrabold text-[#3B2316]">
                          <span className="flex justify-between">
                            <span>Damage</span>
                            <span className="text-[#E8436A]">{weaponDmg.toFixed(1)}×</span>
                          </span>
                          <input
                            data-testid="weapon-dmg-slider"
                            type="range"
                            min={0.5}
                            max={2.5}
                            step={0.1}
                            value={weaponDmg}
                            onChange={(e) => setWeaponDmg(Number(e.target.value))}
                            className="accent-[#E8436A]"
                          />
                        </label>
                        <label className="flex flex-col gap-1 text-[11px] font-extrabold text-[#3B2316]">
                          <span className="flex justify-between">
                            <span>Knockback</span>
                            <span className="text-[#1D8FA6]">{weaponKb.toFixed(1)}×</span>
                          </span>
                          <input
                            data-testid="weapon-kb-slider"
                            type="range"
                            min={0.5}
                            max={2.5}
                            step={0.1}
                            value={weaponKb}
                            onChange={(e) => setWeaponKb(Number(e.target.value))}
                            className="accent-[#1D8FA6]"
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={resetWeaponForm}
                      className="cursor-pointer rounded-xl border-2 border-[#3B2316] bg-white px-3 py-1.5 text-xs font-extrabold text-[#6B4A35]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      data-testid="save-weapon-btn"
                      onClick={() => void handleSaveWeapon()}
                      className="cursor-pointer rounded-xl border-2 border-[#3B2316] bg-[#1D8FA6] px-4 py-1.5 text-xs font-extrabold text-[#FFF8EB] shadow-[0_2px_0_#3B2316] disabled:opacity-60"
                    >
                      {saving ? 'Saving…' : 'Save Weapon'}
                    </button>
                  </div>
                </div>
              )}

              {/* Weapons Grid */}
              <div
                data-testid="weapons-grid"
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3"
              >
                {weapons.map((wpn) => {
                  const isActive = selection.weaponId === wpn.id;
                  const pendingDelete = confirmDeleteWeaponId === wpn.id;

                  return (
                    <div
                      key={wpn.id}
                      data-testid={`custom-weapon-card-${wpn.id}`}
                      className={`flex flex-col gap-2 rounded-2xl border-[3px] bg-[#FFF9ED] p-2.5 shadow-[0_4px_0_#3B2316] transition-colors ${
                        isActive
                          ? 'border-[#1D8FA6] ring-2 ring-[#BAE6FD]'
                          : 'border-[#3B2316]'
                      }`}
                    >
                      <div className="flex min-h-[20px] items-center justify-between gap-1">
                        <span
                          data-testid={`weapon-badge-${wpn.id}`}
                          className={`rounded-md border-[1.5px] px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                            isActive
                              ? 'border-[#3B2316] bg-[#1D8FA6] text-white'
                              : 'border-[#C9B396] bg-[#FAF0DF] text-[#7A563C]'
                          }`}
                        >
                          {isActive ? 'Equipped' : wpn.isDefault ? 'Default' : 'Custom'}
                        </span>
                        {!wpn.isDefault && !pendingDelete && (
                          <button
                            type="button"
                            data-testid={`delete-weapon-${wpn.id}`}
                            aria-label={`Delete ${wpn.name}`}
                            onClick={() => setConfirmDeleteWeaponId(wpn.id)}
                            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border-[1.5px] border-[#3B2316]/60 bg-white text-[#B91C1C] hover:bg-[#FEE2E2]"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      <div
                        className="flex h-20 items-center justify-center overflow-hidden rounded-xl border-2 border-[#3B2316]/80 bg-white sm:h-24"
                        style={CHECKER_BG}
                      >
                        {wpn.imageUrl ? (
                          <img
                            src={wpn.imageUrl}
                            alt={wpn.name}
                            className="h-full w-full object-contain p-2"
                          />
                        ) : (
                          <DefaultBowIcon />
                        )}
                      </div>

                      <div className="min-w-0 text-center">
                        <h3 className="font-display truncate text-sm font-extrabold leading-tight text-[#3B2316] sm:text-base">
                          {wpn.name}
                        </h3>
                        <div className="mt-0.5 flex items-center justify-center gap-1.5 text-[10px] font-extrabold">
                          <span className="text-[#E8436A]">DMG {wpn.damageMultiplier.toFixed(1)}×</span>
                          <span className="text-[#3B2316]/30">·</span>
                          <span className="text-[#1D8FA6]">KB {wpn.knockbackMultiplier.toFixed(1)}×</span>
                        </div>
                      </div>

                      {pendingDelete ? (
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            data-testid={`confirm-delete-weapon-${wpn.id}`}
                            onClick={() => {
                              setConfirmDeleteWeaponId(null);
                              void onDeleteWeapon(wpn.id);
                            }}
                            className="flex-1 cursor-pointer rounded-lg border-2 border-[#3B2316] bg-[#DC2626] py-1 text-[10px] font-extrabold text-white"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteWeaponId(null)}
                            className="flex-1 cursor-pointer rounded-lg border-2 border-[#3B2316] bg-white py-1 text-[10px] font-extrabold text-[#6B4A35]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid={`select-weapon-${wpn.id}`}
                          aria-pressed={isActive}
                          onClick={() => onSelectWeapon(wpn.id)}
                          className={`flex h-7 w-full cursor-pointer items-center justify-center gap-1 rounded-lg border-2 border-[#3B2316] text-[11px] font-extrabold transition-colors ${
                            isActive
                              ? 'bg-[#1D8FA6] text-white'
                              : 'bg-white text-[#3B2316] hover:bg-[#EFF9FC]'
                          }`}
                        >
                          {isActive && <Check className="h-3 w-3" aria-hidden="true" />}
                          <span>{isActive ? 'Selected' : 'Select'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-[#E9D7BC] pt-2.5">
          <div className="text-[11px] font-bold text-[#7A563C]">
            Match Loadout: <span className="text-[#E8436A]">{roster.find((r) => r.id === selection.p1CharacterId)?.name || 'Blaze'}</span> vs{' '}
            <span className="text-[#1D8FA6]">{roster.find((r) => r.id === selection.p2CharacterId)?.name || 'Nova'}</span>
          </div>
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
