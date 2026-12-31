/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { CustomizeModal } from './components/CustomizeModal';
import { CustomMapModal } from './components/CustomMapModal';
import { GameHud } from './components/GameHud';
import { OnlineModal } from './components/OnlineModal';
import { PhotoModal } from './components/PhotoModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ReviewModal } from './components/ReviewModal';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { VoiceModal } from './components/VoiceModal';
import { ArcheryGameEngine } from './game/engine';
import type { WeatherMode } from './game/weather';
import type { NetMessage, OnlineSnapshot } from './game/online';
import { PeerMatchClient } from './game/peerClient';
import { loadCharacterPhotos, saveCharacterPhotos } from './game/photos';
import {
  deleteMapId,
  getVisibleArenas,
  loadDeletedMaps,
  resolveActiveArena,
  saveDeletedMaps,
} from './game/maps';
import { createInitialStock, MAX_HP, ARENA_META } from './game/physics';
import { loadVoiceSettings, saveVoiceSettings } from './game/voice';
import {
  buildUnifiedRoster,
  buildWeaponOptions,
  DEFAULT_P1_CHAR_ID,
  DEFAULT_P2_CHAR_ID,
  DEFAULT_WEAPON_ID,
  DEFAULT_WEAPON_OPTION,
  deleteCustomCharacterFromDb,
  deleteCustomWeaponFromDb,
  loadCustomCharactersFromDb,
  loadCustomWeaponsFromDb,
  loadStoredSelection,
  resolveSelection,
  saveCustomCharacterToDb,
  saveCustomWeaponToDb,
  saveStoredSelection,
  swapLoadoutSides,
  type CustomCharacterRecord,
  type CustomLoadoutSelection,
  type CustomWeaponRecord,
} from './game/customStore';
import {
  clearAllVoiceClipsFromDb,
  deleteVoiceClipFromDb,
  loadAllVoiceClipsFromDb,
  saveVoiceClipToDb,
  type StoredVoiceClip,
  type VoiceEventType,
} from './game/voiceStore';
import type {
  ArenaId,
  CharacterPhotoConfig,
  CharacterPhotos,
  ChatLine,
  Difficulty,
  FighterId,
  HudSnapshot,
  MatchMode,
  PowerUpId,
  ShotEventContext,
  VoiceSettings,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  matchMode: 'vs_ai',
  arena: 'valley',
  turnPhase: 'jagu_aim',
  flowState: 'PlayerAiming',
  round: 1,
  wind: 4,
  difficulty: 'easy',
  muted: false,
  jaguHp: MAX_HP,
  jaguMaxHp: MAX_HP,
  jaguGhostHp: MAX_HP,
  poonamHp: MAX_HP,
  poonamMaxHp: MAX_HP,
  poonamGhostHp: MAX_HP,
  selectedArrow: 'normal',
  stock: createInitialStock(),
  jaguStock: createInitialStock(),
  poonamStock: createInitialStock(),
  aimAngleDeg: 36,
  aimPowerPct: 68,
  isAiming: false,
  lastBanner: 'Your turn — drag to aim!',
  stats: {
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
  },
  canSelectPowerUp: false,
  activePlayer: 'jagu',
  distanceMeters: 40,
  opponentOffscreenSide: null,
};

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ArcheryGameEngine | null>(null);
  const peerClientRef = useRef<PeerMatchClient | null>(null);
  const banterTimerRef = useRef<number | null>(null);
  const nextChatIdRef = useRef(1);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [deletedMaps, setDeletedMaps] = useState<ArenaId[]>(() => loadDeletedMaps());
  const availableArenas = getVisibleArenas(deletedMaps);
  const [photos, setPhotos] = useState<CharacterPhotos>(() => loadCharacterPhotos());
  const [photosModalOpen, setPhotosModalOpen] = useState(false);
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(() => loadVoiceSettings());
  const [voiceClips, setVoiceClips] = useState<StoredVoiceClip[]>([]);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [customizeModalOpen, setCustomizeModalOpen] = useState(false);
  const [customMapModalOpen, setCustomMapModalOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [weather, setWeather] = useState<WeatherMode>('breezy');
  const [isPostMatchReview, setIsPostMatchReview] = useState(false);
  const [customChars, setCustomChars] = useState<CustomCharacterRecord[]>([]);
  const [customWeapons, setCustomWeapons] = useState<CustomWeaponRecord[]>([]);
  const [customCharUrls, setCustomCharUrls] = useState<Record<string, string>>({});
  const [customWeaponUrls, setCustomWeaponUrls] = useState<Record<string, string>>({});
  const [loadoutSelection, setLoadoutSelection] = useState<CustomLoadoutSelection>(() =>
    loadStoredSelection()
  );
  const [onlineModalOpen, setOnlineModalOpen] = useState(false);
  const [onlineSnapshot, setOnlineSnapshot] = useState<OnlineSnapshot>({
    status: 'idle',
    role: null,
    roomCode: '',
    error: '',
  });
  const [onlineDisconnectMsg, setOnlineDisconnectMsg] = useState('');
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [storageWarning, setStorageWarning] = useState('');
  const [latestBanter, setLatestBanter] = useState('');
  const [banterVisible, setBanterVisible] = useState(false);
  const [banterError, setBanterError] = useState('');
  const [chatPending, setChatPending] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatLine[]>([]);

  const hudRef = useRef(hud);
  hudRef.current = hud;
  const onlineSnapshotRef = useRef(onlineSnapshot);
  onlineSnapshotRef.current = onlineSnapshot;

  // Unregister stale dev service workers and clear old cached builds/sprites; keep PWA active in prod
  useEffect(() => {
    const CACHE_BUST_MARKER = 'jagu_poonam_cache_bust_v5';
    const clearLegacyLocalPhotos = () => {
      try {
        window.localStorage.removeItem('jagu_poonam_character_photos_v1');
        window.localStorage.removeItem('jagu_poonam_character_photos_v2');
        window.localStorage.removeItem('jagu_poonam_character_photos_v3');
        window.localStorage.removeItem('jagu_poonam_character_photos_v4');
      } catch {
        // ignore storage errors
      }
    };

    const clearCaches = async () => {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((key) => window.caches.delete(key)));
      }
    };

    if (import.meta.env.DEV) {
      clearLegacyLocalPhotos();
      void (async () => {
        try {
          const hadController = Boolean(navigator.serviceWorker?.controller);
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((reg) => reg.unregister()));
          }
          await clearCaches();
          if (hadController && !window.sessionStorage.getItem('sw_cleared_v3')) {
            window.sessionStorage.setItem('sw_cleared_v3', '1');
            window.location.reload();
          }
        } catch {
          // ignore if SW/caches unavailable
        }
      })();
      return;
    }

    void (async () => {
      try {
        const alreadyBusted = window.localStorage.getItem(CACHE_BUST_MARKER) === '1';
        if (!alreadyBusted) {
          clearLegacyLocalPhotos();
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((reg) => reg.unregister()));
          }
          await clearCaches();
          window.localStorage.setItem(CACHE_BUST_MARKER, '1');
        }
      } catch {
        // ignore storage/SW errors
      }
      try {
        registerSW({ immediate: true });
      } catch {
        // ignore if SW unsupported
      }
    })();
  }, []);

  const showBubble = useCallback((reply: string) => {
    setLatestBanter(reply);
    setBanterVisible(true);
    if (banterTimerRef.current !== null) {
      window.clearTimeout(banterTimerRef.current);
    }
    banterTimerRef.current = window.setTimeout(() => {
      setBanterVisible(false);
      banterTimerRef.current = null;
    }, 5000);
  }, []);

  const requestBanter = useCallback(
    async (ctx: ShotEventContext, isManualChat = false) => {
      if (isManualChat) {
        setChatPending(true);
        setBanterError('');
      }
      try {
        const res = await fetch('/api/banter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ctx),
        });
        const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
        if (!res.ok || !data.reply) {
          if (isManualChat) {
            setBanterError(data.error || 'Nova chat is unavailable right now.');
          }
          return;
        }
        showBubble(data.reply);
        if (isManualChat) {
          setChatHistory((prev) => [
            ...prev.slice(-14),
            { id: nextChatIdRef.current++, sender: 'poonam', text: data.reply!, timestamp: Date.now() },
          ]);
        }
      } catch {
        if (isManualChat) {
          setBanterError('Offline — banter resumes when back online!');
        }
      } finally {
        if (isManualChat) {
          setChatPending(false);
        }
      }
    },
    [showBubble]
  );

  const requestBanterRef = useRef(requestBanter);
  requestBanterRef.current = requestBanter;

  const showBubbleRef = useRef(showBubble);
  showBubbleRef.current = showBubble;

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const peerClient = new PeerMatchClient({
      onStatus: (snapshot) => {
        onlineSnapshotRef.current = snapshot;
        setOnlineSnapshot(snapshot);
        if (snapshot.status === 'waiting' && snapshot.role === 'host') {
          engineRef.current?.setOnlineRoomMeta('host', snapshot.roomCode);
        } else if (snapshot.status === 'connected' && snapshot.role) {
          engineRef.current?.setOnlineRoomMeta(snapshot.role, snapshot.roomCode);
          setOnlineDisconnectMsg('');
        } else if (
          snapshot.status === 'disconnected' &&
          hudRef.current.matchMode === 'online' &&
          hudRef.current.mode !== 'title'
        ) {
          setOnlineDisconnectMsg(snapshot.error || 'Opponent left the online room.');
        }
      },
      onMessage: (msg: NetMessage) => {
        const engine = engineRef.current;
        const snap = onlineSnapshotRef.current;
        switch (msg.type) {
          case 'hello': {
            if (snap.role === 'host' && msg.sender === 'guest' && engine) {
              const payload = engine.createOnlineMatchPayload();
              peerClient.send({ type: 'match_start', payload });
              setChatHistory([]);
              setBanterError('');
              setBanterVisible(false);
              setOnlineDisconnectMsg('');
              setOnlineModalOpen(false);
              engine.startOnlineMatch('host', snap.roomCode, payload);
            }
            break;
          }
          case 'match_start': {
            if (engine) {
              setChatHistory([]);
              setBanterError('');
              setBanterVisible(false);
              setOnlineDisconnectMsg('');
              setOnlineModalOpen(false);
              engine.startOnlineMatch('guest', snap.roomCode, msg.payload);
            }
            break;
          }
          case 'rematch_request': {
            if (snap.role === 'host' && engine) {
              const payload = engine.createOnlineMatchPayload();
              peerClient.send({ type: 'match_start', payload });
              setChatHistory([]);
              setBanterError('');
              setBanterVisible(false);
              setOnlineDisconnectMsg('');
              engine.startOnlineMatch('host', snap.roomCode, payload);
            }
            break;
          }
          case 'chat': {
            setChatHistory((prev) => [
              ...prev.slice(-14),
              {
                id: nextChatIdRef.current++,
                sender: msg.sender,
                text: msg.text,
                timestamp: msg.timestamp,
              },
            ]);
            showBubbleRef.current(msg.text);
            break;
          }
          case 'leave': {
            setOnlineDisconnectMsg('Opponent left the online room.');
            break;
          }
          default: {
            engine?.applyRemoteMessage(msg);
            break;
          }
        }
      },
    });
    peerClientRef.current = peerClient;

    const engine = new ArcheryGameEngine(container, canvas, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onBanterEvent: (ctx) => {
        if (ctx.matchMode === 'online') return;
        void requestBanterRef.current(ctx, false);
      },
      onOnlineSend: (msg) => {
        peerClientRef.current?.send(msg);
      },
    });
    engine.setCharacterPhotos(loadCharacterPhotos());
    engine.setVoiceSettings(loadVoiceSettings());
    const initialDeleted = loadDeletedMaps();
    const initialArena = resolveActiveArena('valley', initialDeleted);
    if (initialArena !== 'valley') {
      engine.setArena(initialArena);
    }
    engineRef.current = engine;

    return () => {
      peerClient.destroy();
      peerClientRef.current = null;
      engine.destroy();
      engineRef.current = null;
      if (banterTimerRef.current !== null) {
        window.clearTimeout(banterTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    void loadAllVoiceClipsFromDb().then((loaded) => {
      if (!active) return;
      setVoiceClips(loaded);
      engineRef.current?.setCustomVoiceClips(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  // Hydrate custom characters & weapons from IndexedDB on mount
  useEffect(() => {
    let active = true;
    void Promise.all([loadCustomCharactersFromDb(), loadCustomWeaponsFromDb()]).then(
      ([chars, weapons]) => {
        if (!active) return;
        setCustomChars(chars);
        setCustomWeapons(weapons);
        setLoadoutSelection((prev) => {
          const resolved = resolveSelection(
            prev,
            chars.map((c) => c.id),
            weapons.map((w) => w.id)
          );
          saveStoredSelection(resolved);
          return resolved;
        });
      }
    );
    return () => {
      active = false;
    };
  }, []);

  // Maintain object URLs for custom character sprites
  useEffect(() => {
    const next: Record<string, string> = {};
    for (const c of customChars) {
      next[c.id] = URL.createObjectURL(c.blob);
    }
    setCustomCharUrls(next);
    return () => {
      Object.values(next).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [customChars]);

  // Maintain object URLs for custom weapon sprites
  useEffect(() => {
    const next: Record<string, string> = {};
    for (const w of customWeapons) {
      next[w.id] = URL.createObjectURL(w.blob);
    }
    setCustomWeaponUrls(next);
    return () => {
      Object.values(next).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [customWeapons]);

  const unifiedRoster = useMemo(
    () => buildUnifiedRoster(customChars, customCharUrls),
    [customChars, customCharUrls]
  );
  const weaponOptions = useMemo(
    () => buildWeaponOptions(customWeapons, customWeaponUrls),
    [customWeapons, customWeaponUrls]
  );

  useEffect(() => {
    engineRef.current?.setCharacterPhotos(photos);
  }, [photos]);

  useEffect(() => {
    engineRef.current?.setVoiceSettings(voiceSettings);
  }, [voiceSettings]);

  useEffect(() => {
    engineRef.current?.setCustomVoiceClips(voiceClips);
  }, [voiceClips]);

  // Push active selected characters + weapon into game engine
  useEffect(() => {
    const p1Entry = unifiedRoster.find((r) => r.id === loadoutSelection.p1CharacterId) || unifiedRoster[0];
    const p2Entry = unifiedRoster.find((r) => r.id === loadoutSelection.p2CharacterId) || unifiedRoster[1];
    const activeWpn =
      weaponOptions.find((w) => w.id === loadoutSelection.weaponId) || DEFAULT_WEAPON_OPTION;

    engineRef.current?.setCustomLoadout({
      p1Char: {
        id: p1Entry.id,
        name: p1Entry.name,
        avatarUrl: p1Entry.avatarUrl,
        isCustom: Boolean(p1Entry.isCustom),
      },
      p2Char: {
        id: p2Entry.id,
        name: p2Entry.name,
        avatarUrl: p2Entry.avatarUrl,
        isCustom: Boolean(p2Entry.isCustom),
      },
      weapon: {
        name: activeWpn.name,
        imageUrl: activeWpn.imageUrl,
        damageMultiplier: activeWpn.damageMultiplier,
        knockbackMultiplier: activeWpn.knockbackMultiplier,
      },
    });
  }, [unifiedRoster, weaponOptions, loadoutSelection]);

  useEffect(() => {
    engineRef.current?.setInputBlocked(
      photosModalOpen ||
        voiceModalOpen ||
        customizeModalOpen ||
        reviewModalOpen ||
        onlineModalOpen ||
        Boolean(onlineDisconnectMsg)
    );
  }, [photosModalOpen, voiceModalOpen, customizeModalOpen, reviewModalOpen, onlineModalOpen, onlineDisconnectMsg]);

  const handleStart = useCallback(() => {
    const currentHud = hudRef.current;
    if (currentHud.matchMode === 'online') {
      const peer = peerClientRef.current;
      const snap = onlineSnapshotRef.current;
      if (peer?.isConnected() && currentHud.mode === 'gameover') {
        if (snap.role === 'host' && engineRef.current) {
          const payload = engineRef.current.createOnlineMatchPayload();
          peer.send({ type: 'match_start', payload });
          setChatHistory([]);
          setBanterError('');
          setBanterVisible(false);
          setOnlineDisconnectMsg('');
          engineRef.current.startOnlineMatch('host', snap.roomCode, payload);
        } else if (snap.role === 'guest') {
          peer.send({ type: 'rematch_request', sender: 'guest' });
          showBubble('Waiting for host to start rematch...');
        }
        return;
      }
      setOnlineDisconnectMsg('');
      setOnlineModalOpen(true);
      return;
    }

    setChatHistory([]);
    setBanterError('');
    setBanterVisible(false);
    engineRef.current?.setWeather(weather);
    engineRef.current?.startNewMatch();
  }, [showBubble, weather]);

  const handleCreateRoom = useCallback(() => {
    setOnlineDisconnectMsg('');
    peerClientRef.current?.createRoom();
  }, []);

  const handleJoinRoom = useCallback((code: string) => {
    setOnlineDisconnectMsg('');
    peerClientRef.current?.joinRoom(code);
  }, []);

  const handleCancelOnline = useCallback(() => {
    peerClientRef.current?.leave();
    engineRef.current?.setOnlineRoomMeta(null, '');
  }, []);

  const handleLeaveOnline = useCallback(() => {
    peerClientRef.current?.leave();
    setOnlineModalOpen(false);
    setOnlineDisconnectMsg('');
    setBanterVisible(false);
    setChatHistory([]);
    engineRef.current?.setOnlineRoomMeta(null, '');
    engineRef.current?.returnToTitle();
  }, []);

  const handleSelectDifficulty = useCallback((diff: Difficulty) => {
    engineRef.current?.setDifficulty(diff);
  }, []);

  const handleSelectMatchMode = useCallback((mode: MatchMode) => {
    engineRef.current?.setMatchMode(mode);
  }, []);

  const handleSelectArena = useCallback((arena: ArenaId) => {
    engineRef.current?.setArena(arena);
  }, []);

  const handleDeleteArena = useCallback((id: ArenaId) => {
    setDeletedMaps((prev) => {
      const next = deleteMapId(prev, id);
      if (next.length === prev.length) return prev;
      saveDeletedMaps(next);
      const nextActive = resolveActiveArena(hudRef.current.arena, next);
      if (nextActive !== hudRef.current.arena) {
        engineRef.current?.setArena(nextActive);
      }
      return next;
    });
  }, []);

  const handleResetArenas = useCallback(() => {
    setDeletedMaps([]);
    saveDeletedMaps([]);
  }, []);

  const handleSelectPowerUp = useCallback((id: PowerUpId) => {
    engineRef.current?.selectPowerUp(id);
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleTitle = useCallback(() => {
    setBanterVisible(false);
    setOnlineDisconnectMsg('');
    if (hudRef.current.matchMode === 'online') {
      peerClientRef.current?.leave();
      engineRef.current?.setOnlineRoomMeta(null, '');
    }
    engineRef.current?.returnToTitle();
  }, []);

  const handleQuickFire = useCallback(() => {
    engineRef.current?.triggerQuickFire();
  }, []);

  const handleUpdatePhoto = useCallback((id: FighterId, next: CharacterPhotoConfig | null) => {
    setPhotos((prev) => {
      const updated: CharacterPhotos = { ...prev, [id]: next };
      const saved = saveCharacterPhotos(updated);
      setStorageWarning(
        saved ? '' : 'Your browser storage is full, so this photo will last for this session only.'
      );
      return updated;
    });
  }, []);

  const handleUpdateVoiceSettings = useCallback((next: VoiceSettings) => {
    setVoiceSettings(next);
    saveVoiceSettings(next);
  }, []);

  const handleOpenPhotos = useCallback(() => {
    setStorageWarning('');
    setPhotosModalOpen(true);
  }, []);

  const handleOpenVoices = useCallback(() => {
    const list = engineRef.current?.getAvailableVoices() ?? [];
    setAvailableVoices(list);
    setVoiceModalOpen(true);
  }, []);

  const handleCloseVoices = useCallback(() => {
    engineRef.current?.stopVoices();
    setVoiceModalOpen(false);
  }, []);

  const handleUploadVoiceClip = useCallback(
    async (characterId: string, eventType: VoiceEventType, file: File) => {
      const saved = await saveVoiceClipToDb(characterId, eventType, file);
      setVoiceClips((prev) => {
        const next = [...prev, saved];
        engineRef.current?.setCustomVoiceClips(next);
        return next;
      });
    },
    []
  );

  const handleDeleteVoiceClip = useCallback(
    async (clipId: string) => {
      engineRef.current?.stopVoices();
      await deleteVoiceClipFromDb(clipId);
      setVoiceClips((prev) => {
        const next = prev.filter((c) => c.id !== clipId);
        engineRef.current?.setCustomVoiceClips(next);
        return next;
      });
    },
    []
  );

  const handleResetAllVoiceClips = useCallback(async () => {
    engineRef.current?.stopVoices();
    await clearAllVoiceClipsFromDb();
    setVoiceClips([]);
    engineRef.current?.setCustomVoiceClips([]);
  }, []);

  const handlePreviewVoiceSlot = useCallback(
    (characterId: string, eventType: VoiceEventType, fallbackLine?: string) => {
      engineRef.current?.previewVoiceSlot(characterId, eventType, fallbackLine);
    },
    []
  );

  const handlePreviewVoice = useCallback((fighter: FighterId, line: string) => {
    engineRef.current?.previewVoice(fighter, line);
  }, []);

  const handleSelectP1Char = useCallback((characterId: string) => {
    setLoadoutSelection((prev) => {
      const next = { ...prev, p1CharacterId: characterId };
      saveStoredSelection(next);
      return next;
    });
  }, []);

  const handleSelectP2Char = useCallback((characterId: string) => {
    setLoadoutSelection((prev) => {
      const next = { ...prev, p2CharacterId: characterId };
      saveStoredSelection(next);
      return next;
    });
  }, []);

  const handleSwapSides = useCallback(() => {
    setLoadoutSelection((prev) => {
      const next = swapLoadoutSides(prev);
      saveStoredSelection(next);
      return next;
    });
  }, []);

  const handleSelectWeapon = useCallback((weaponId: string) => {
    setLoadoutSelection((prev) => {
      const next = { ...prev, weaponId };
      saveStoredSelection(next);
      return next;
    });
  }, []);

  const handleAddCustomCharacter = useCallback(
    async (name: string, file: File) => {
      const saved = await saveCustomCharacterToDb(name, file, customChars.length);
      setCustomChars((prev) => [...prev, saved]);
    },
    [customChars.length]
  );

  const handleDeleteCustomCharacter = useCallback(async (id: string) => {
    await deleteCustomCharacterFromDb(id);
    setCustomChars((prev) => {
      const nextChars = prev.filter((c) => c.id !== id);
      setLoadoutSelection((sel) => {
        const resolved = resolveSelection(
          sel,
          nextChars.map((c) => c.id),
          []
        );
        // Keep weapon selection intact when deleting a character
        const kept = {
          p1CharacterId: resolved.p1CharacterId,
          p2CharacterId: resolved.p2CharacterId,
          weaponId: sel.weaponId,
        };
        saveStoredSelection(kept);
        return kept;
      });
      return nextChars;
    });
  }, []);

  const handleAddCustomWeapon = useCallback(
    async (
      name: string,
      file: File,
      damageMultiplier: number,
      knockbackMultiplier: number
    ) => {
      const saved = await saveCustomWeaponToDb(name, file, damageMultiplier, knockbackMultiplier);
      setCustomWeapons((prev) => [...prev, saved]);
      setLoadoutSelection((sel) => {
        const next = { ...sel, weaponId: saved.id };
        saveStoredSelection(next);
        return next;
      });
    },
    []
  );

  const handleDeleteCustomWeapon = useCallback(async (id: string) => {
    await deleteCustomWeaponFromDb(id);
    setCustomWeapons((prev) => prev.filter((w) => w.id !== id));
    setLoadoutSelection((sel) => {
      if (sel.weaponId !== id) return sel;
      const next = { ...sel, weaponId: DEFAULT_WEAPON_ID };
      saveStoredSelection(next);
      return next;
    });
  }, []);

  const handleSendChat = useCallback(
    (text: string) => {
      if (hud.matchMode === 'online') {
        const sender: FighterId = hud.onlineRole === 'guest' ? 'poonam' : 'jagu';
        const timestamp = Date.now();
        setChatHistory((prev) => [
          ...prev.slice(-14),
          { id: nextChatIdRef.current++, sender, text, timestamp },
        ]);
        const sent = peerClientRef.current?.send({
          type: 'chat',
          sender,
          text,
          timestamp,
        });
        setBanterError(sent ? '' : 'Not connected to opponent right now.');
        return;
      }

      setChatHistory((prev) => [
        ...prev.slice(-14),
        { id: nextChatIdRef.current++, sender: 'jagu', text, timestamp: Date.now() },
      ]);
      const base = engineRef.current?.getLiveContext() ?? {
        event: 'match_start' as const,
        jaguHp: hud.jaguHp,
        poonamHp: hud.poonamHp,
        wind: hud.wind,
        round: hud.round,
        arena: hud.arena,
        matchMode: hud.matchMode,
      };
      void requestBanter({ ...base, playerMessage: text }, true);
    },
    [hud.arena, hud.jaguHp, hud.matchMode, hud.onlineRole, hud.poonamHp, hud.round, hud.wind, requestBanter]
  );

  const anyModalOpen =
    photosModalOpen ||
    voiceModalOpen ||
    customizeModalOpen ||
    reviewModalOpen ||
    onlineModalOpen ||
    Boolean(onlineDisconnectMsg);
  const hasCustomLoadout =
    loadoutSelection.p1CharacterId !== DEFAULT_P1_CHAR_ID ||
    loadoutSelection.p2CharacterId !== DEFAULT_P2_CHAR_ID ||
    loadoutSelection.weaponId !== DEFAULT_WEAPON_ID;
  const isOnlineOpponentTurn =
    hud.matchMode === 'online' &&
    hud.mode === 'playing' &&
    ((hud.onlineRole === 'host' && hud.turnPhase === 'poonam_aim') ||
      (hud.onlineRole === 'guest' && hud.turnPhase === 'jagu_aim'));

  return (
    <main className="fixed inset-0 h-dvh w-screen overflow-hidden overscroll-none bg-[#4DA8DA] touch-none">
      <div ref={containerRef} className="fixed inset-0 h-full w-full touch-none">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          data-opponent-turn={isOnlineOpponentTurn ? 'true' : 'false'}
          aria-label="Blaze vs Nova archery battlefield"
          className={`block h-full w-full touch-none ${
            isOnlineOpponentTurn ? 'cursor-not-allowed' : 'cursor-crosshair'
          }`}
        />
      </div>

      {hud.mode === 'title' && (
        <TitleOverlay
          matchMode={hud.matchMode}
          arena={hud.arena}
          availableArenas={availableArenas}
          deletedMapCount={deletedMaps.length}
          difficulty={hud.difficulty}
          weather={weather}
          onSelectMatchMode={handleSelectMatchMode}
          onSelectArena={handleSelectArena}
          onDeleteArena={handleDeleteArena}
          onResetArenas={handleResetArenas}
          onSelectDifficulty={handleSelectDifficulty}
          onSelectWeather={setWeather}
          onStart={handleStart}
          onOpenPhotos={handleOpenPhotos}
          onOpenVoices={handleOpenVoices}
          onOpenCustomize={() => setCustomizeModalOpen(true)}
          onOpenCustomMapModal={() => setCustomMapModalOpen(true)}
          onOpenReview={() => {
            setIsPostMatchReview(false);
            setReviewModalOpen(true);
          }}
          customPhotoCount={(photos.jagu ? 1 : 0) + (photos.poonam ? 1 : 0)}
          hasCustomLoadout={hasCustomLoadout}
        />
      )}

      {hud.mode !== 'title' && !hud.isReplayingBestShot && (
        <GameHud
          hud={hud}
          photos={photos}
          onOpenPhotos={handleOpenPhotos}
          onOpenVoices={handleOpenVoices}
          onSelectPowerUp={handleSelectPowerUp}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onRestart={handleStart}
          onLeaveOnline={handleLeaveOnline}
          onQuickFire={handleQuickFire}
          latestBanter={latestBanter}
          banterVisible={banterVisible}
          banterError={banterError}
          chatPending={chatPending}
          chatHistory={chatHistory}
          onSendChat={handleSendChat}
        />
      )}

      {hud.isReplayingBestShot && (
        <div className="safe-hud-pad pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-between py-4">
          <div className="inline-flex items-center gap-2 rounded-full border-[3px] border-[#3B2316] bg-[#3B2316]/90 px-4 py-1.5 text-xs font-black uppercase tracking-wider text-[#FDE047] shadow-[0_4px_0_rgba(0,0,0,0.35)] sm:text-sm">
            <span>Slow-Mo Replay</span>
            {hud.bestShotSummary && (
              <>
                <span className="text-white/50">·</span>
                <span className="text-white">{hud.bestShotSummary}</span>
              </>
            )}
          </div>
          <button
            type="button"
            data-testid="skip-replay-btn"
            onClick={() => engineRef.current?.skipBestShotReplay()}
            className="pointer-events-auto arcade-gloss font-display cursor-pointer rounded-full border-[3px] border-[#3B2316] bg-gradient-to-b from-white to-[#F7EBD5] px-5 py-1.5 text-sm font-extrabold text-[#3B2316] shadow-[0_3px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
          >
            <span className="relative z-10">Skip Replay</span>
          </button>
        </div>
      )}

      {(hud.mode === 'paused' || hud.mode === 'gameover') && !hud.isReplayingBestShot && !anyModalOpen && (
        <StatusModal
          hud={hud}
          onResume={handleTogglePause}
          onRestart={handleStart}
          onTitle={handleTitle}
          onLeaveOnline={handleLeaveOnline}
          onWatchBestShot={() => engineRef.current?.playBestShotReplay()}
          onOpenReview={() => {
            setIsPostMatchReview(true);
            setReviewModalOpen(true);
          }}
        />
      )}

      {onlineModalOpen && (
        <OnlineModal
          snapshot={onlineSnapshot}
          arena={hud.arena}
          availableArenas={availableArenas}
          onSelectArena={handleSelectArena}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onCancel={handleCancelOnline}
          onClose={() => setOnlineModalOpen(false)}
        />
      )}

      {onlineDisconnectMsg && (
        <div className="safe-modal-pad fixed inset-0 z-40 flex items-center justify-center bg-[#3B2316]/50">
          <div
            className="flex w-full max-w-[360px] flex-col items-center gap-4 rounded-3xl border-[4px] border-[#3B2316] bg-[#FFF8EB] p-6 text-center shadow-[0_10px_0_#3B2316]"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="online-disconnect-title"
          >
            <h2 id="online-disconnect-title" className="font-display text-3xl font-extrabold text-[#B91C1C]">
              Room Closed
            </h2>
            <p className="text-sm font-semibold text-[#6B4A35]">{onlineDisconnectMsg}</p>
            <button
              type="button"
              onClick={handleLeaveOnline}
              className="font-display w-full cursor-pointer rounded-2xl border-[3px] border-[#3B2316] bg-[#E8436A] py-2.5 text-xl font-extrabold text-[#FFF8EB] shadow-[0_4px_0_#3B2316] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
            >
              Back to Title
            </button>
          </div>
        </div>
      )}

      {photosModalOpen && (
        <PhotoModal
          photos={photos}
          onUpdatePhoto={handleUpdatePhoto}
          onClose={() => setPhotosModalOpen(false)}
          storageWarning={storageWarning}
        />
      )}

      {customizeModalOpen && (
        <CustomizeModal
          roster={unifiedRoster}
          weapons={weaponOptions}
          selection={loadoutSelection}
          onSelectP1={handleSelectP1Char}
          onSelectP2={handleSelectP2Char}
          onSwapSides={handleSwapSides}
          onSelectWeapon={handleSelectWeapon}
          onAddCharacter={handleAddCustomCharacter}
          onDeleteCharacter={handleDeleteCustomCharacter}
          onAddWeapon={handleAddCustomWeapon}
          onDeleteWeapon={handleDeleteCustomWeapon}
          onClose={() => setCustomizeModalOpen(false)}
        />
      )}

      {customMapModalOpen && (
        <CustomMapModal
          isOpen={customMapModalOpen}
          onClose={() => setCustomMapModalOpen(false)}
          onMapCreated={(arena) => handleSelectArena(arena)}
        />
      )}

      {reviewModalOpen && (
        <ReviewModal
          isOpen={reviewModalOpen}
          isPostMatch={isPostMatchReview}
          matchupSummary={`${hud.p1Name || 'Blaze'} vs ${hud.p2Name || 'Nova'} (${ARENA_META[hud.arena]?.name || 'Sunlit Valley'})`}
          onClose={() => setReviewModalOpen(false)}
        />
      )}

      {voiceModalOpen && (
        <VoiceModal
          roster={unifiedRoster}
          photos={photos}
          clips={voiceClips}
          settings={voiceSettings}
          voices={availableVoices}
          onChangeSettings={handleUpdateVoiceSettings}
          onUploadClip={handleUploadVoiceClip}
          onDeleteClip={handleDeleteVoiceClip}
          onResetAllClips={handleResetAllVoiceClips}
          onPreviewSlot={handlePreviewVoiceSlot}
          onPreview={handlePreviewVoice}
          onClose={handleCloseVoices}
        />
      )}

      <OfflineIndicator />
    </main>
  );
}
