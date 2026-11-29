'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  BadgeCheck,
  CheckCircle2,
  Circle,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import type {
  ActivityDraft,
  ActivitySegment,
  AppNotification,
  Character,
  CompletedActivity,
  FeedPost,
  GameMode,
  GameState,
  NotificationToast,
  ProfileStoreState,
  QuestActionType,
  SaveProfile,
  UniverseConfig,
} from '@/lib/types';
import {
  PREBUILT_UNIVERSES,
  createInitialGameState,
  ensureGossipGirlInCharacters,
} from '@/lib/data/universes';
import { getApiHeaders } from '@/lib/api-client';
import ApiKeySettingsModal from './ApiKeySettingsModal';
import { hydrateCharacterPsychology } from '@/lib/data/character-psychology';
import {
  MAX_NEWS_AUTO_COMMENTS,
  MAX_STUDENT_AUTO_COMMENTS,
  STANDARD_REPUTATION_TARGET,
  advanceQuestProgress,
  appendRecentMemory,
  applyRelationshipPercentDelta,
  buildCharacterFeedAwarenessContext,
  buildThreadContextWindow,
  calculateRealisticFollowerGain,
  canAddAutonomousComment,
  clampRelationshipPercentDelta,
  clampReputation,
  formatCompactNumber,
  getDynamicEmoji,
  getRelationshipTierInfo,
  normalizeHandle,
  pruneCastForAiContext,
  sanitizeAiCommentText,
} from '@/lib/game-rules';
import {
  DriveTokenExpiredError,
  EMPTY_SHARED_UNIVERSE_MEDIA,
  GOOGLE_DRIVE_SCOPES,
  GOOGLE_USER_STORAGE_KEY,
  applyUniverseMediaRegistryToGameState,
  createProfileRecord,
  deleteProfileFromStore,
  extractUniverseMediaRegistry,
  fetchAppConfig,
  fetchGoogleUserInfo,
  googleDriveSync,
  isCustomMediaUrl,
  loadGoogleIdentityServices,
  mergeCloudAndLocalProfiles,
  mergeCustomUniverses,
  parseStoredGoogleUser,
  propagateUniverseMediaAcrossProfiles,
  renameProfileInStore,
  switchProfileInStore,
  upsertProfileInList,
  type CloudSavePayload,
  type DriveSyncStatus,
  type GoogleTokenClient,
  type GoogleUserProfile,
  type SharedUniverseMediaRegistry,
} from '@/lib/google-drive-sync';
import AvatarImage from './AvatarImage';
import TopNav, { type ActiveTab } from './TopNav';
import StoriesBar from './StoriesBar';
import StoryViewerModal from './StoryViewerModal';
import ShareStoryModal from './ShareStoryModal';
import FeedComposer from './FeedComposer';
import FeedPostCard from './FeedPostCard';
import AccountModal from './AccountModal';
import DMsView from './DMsView';
import ActivitiesHistoryView from './ActivitiesHistoryView';
import NotificationsView from './NotificationsView';
import StoryArcView from './StoryArcView';
import CastManager from './CastManager';
import CharacterCreatorModal from './CharacterCreatorModal';
import CreateUniverseModal from './CreateUniverseModal';
import StartScreen from './StartScreen';
import ProfileSwitcherModal from './ProfileSwitcherModal';

const STORAGE_KEY_RUN = 'status_pulse_saved_run_v1';
const STORAGE_KEY_PROFILES = 'status_pulse_profiles_v1';
const STORAGE_KEY_UNIVERSES = 'status_pulse_custom_universes_v1';
const STORAGE_KEY_UNIVERSE_MEDIA = 'status_pulse_universe_media_v1';

const EMPTY_PROFILE_STORE: ProfileStoreState = {
  activeProfileId: null,
  profiles: [],
  deletedProfileIds: [],
  updatedAt: '',
};

/**
 * Strips heavy base64 portraits & photo galleries before sending character context to AI routes
 * to keep payload sizes minimal and response latency as low as possible.
 */
function stripCharacterForAi(c: Character): Character {
  return {
    ...c,
    avatar: '',
    galleryPhotos: undefined,
  };
}

function migrateSavedRun(raw: GameState): GameState {
  const hpUniverse = PREBUILT_UNIVERSES.find((u) => u.id === 'harry-potter');
  const isHp = raw.activeUniverseId === 'harry-potter';
  const isLegacyDefaultProtagonist =
    isHp &&
    (raw.player?.name === 'Clara Vance' ||
      raw.player?.name === 'Elena Vance' ||
      raw.player?.handle === '@claravance' ||
      raw.player?.handle === '@elenavance');

  const migratedPlayer: Character = {
    ...raw.player,
    ...(isLegacyDefaultProtagonist
      ? {
          name: 'Blair Waldorf',
          handle: '@blairwaldorf',
          role: 'Pure-Blood Heiress · Ancient House of Waldorf',
          bio: 'pure-blood heiress of the ancient House of Waldorf. old magic, deep wizarding history, and everyone at Hogwarts wants a seat at my table.',
        }
      : isHp && raw.player?.name === 'Blair Waldorf' && !raw.player?.role?.includes('Waldorf')
        ? {
            role: 'Pure-Blood Heiress · Ancient House of Waldorf',
          }
        : {}),
    dmFrequency: raw.player.dmFrequency ?? 'medium',
    galleryPhotos:
      Array.isArray(raw.player?.galleryPhotos) && raw.player.galleryPhotos.length > 0
        ? raw.player.galleryPhotos
        : [
            'https://i.pinimg.com/736x/48/a6/9e/48a69e3a2bb373e86aa21370fa83ed84.jpg',
            'https://i.pinimg.com/736x/77/03/6c/77036c43c54f0fe9d6e5f39390775ee6.jpg',
            'https://i.pinimg.com/originals/c2/f7/c6/c2f7c6a82f34bb3f3c9c96682e992687.jpg',
            'https://i.pinimg.com/736x/7c/34/49/7c34491a3250a393813b5d42c6583ad8.jpg',
            'https://i.pinimg.com/736x/f5/37/64/f537641d4ef73df08eefb55aaad6fede.jpg',
          ],
  };

  const hpSeedMap = new Map<string, Character>(
    (hpUniverse?.characters ?? []).map((c) => [c.id, c]),
  );

  const migratedPosts = Array.isArray(raw.posts)
    ? raw.posts.map((p) => {
        const cleanedComments = Array.isArray(p.comments)
          ? p.comments.filter((c) => {
              if (!c) return false;
              if (c.image || c.authorId === migratedPlayer.id || c.authorId === 'player') {
                return true;
              }
              return sanitizeAiCommentText(c.text, c.replyToHandle) !== null;
            })
          : [];
        if (isHp && p.id === 'hp-post-1' && p.content.includes('new transfer arrived')) {
          return {
            ...p,
            content:
              'SCOOP: Our sources at Hogsmeade Station spotted Blair Waldorf (@blairwaldorf)—pure-blood heiress of the old House of Waldorf—stepping off the carriages in sharp New York tailoring. Her surname goes way back in wizarding history, and from Draco Malfoy\'s table in Slytherin to half of Gryffindor, everyone in fifth year is already curious to see what she\'s really like.',
            comments: cleanedComments,
          };
        }
        return {
          ...p,
          comments: cleanedComments,
        };
      })
    : [];

  return {
    ...raw,
    version: 4,
    player: migratedPlayer,
    posts: migratedPosts,
    characters: ensureGossipGirlInCharacters(raw.characters ?? []).map((c) => {
      let nextRelScore = Number(c.relationshipScore) || 0;
      if ((raw.version ?? 1) < 4) {
        nextRelScore = 0;
      } else {
        nextRelScore = Math.max(0, Math.min(100, Math.round(nextRelScore)));
      }
      const hpSeed = isHp ? hpSeedMap.get(c.id) : undefined;
      const shouldUpgradeHpLore =
        Boolean(hpSeed) &&
        typeof hpSeed?.personality === 'string' &&
        hpSeed.personality.includes('Waldorf') &&
        !c.personality.includes('Waldorf');

      return hydrateCharacterPsychology({
        ...c,
        ...(shouldUpgradeHpLore && hpSeed
          ? {
              personality: hpSeed.personality,
              thoughtBubble: hpSeed.thoughtBubble || c.thoughtBubble,
            }
          : {}),
        relationshipScore: nextRelScore,
        dmFrequency: c.dmFrequency ?? (c.isNewsAccount ? 'low' : 'medium'),
        isBlocked: Boolean(c.isBlocked),
        galleryPhotos:
          Array.isArray(c.galleryPhotos) && c.galleryPhotos.length > 0
            ? c.galleryPhotos
            : [
                'https://i.pinimg.com/736x/48/a6/9e/48a69e3a2bb373e86aa21370fa83ed84.jpg',
                'https://i.pinimg.com/736x/77/03/6c/77036c43c54f0fe9d6e5f39390775ee6.jpg',
                'https://i.pinimg.com/originals/c2/f7/c6/c2f7c6a82f34bb3f3c9c96682e992687.jpg',
                'https://i.pinimg.com/736x/7c/34/49/7c34491a3250a393813b5d42c6583ad8.jpg',
                'https://i.pinimg.com/736x/f5/37/64/f537641d4ef73df08eefb55aaad6fede.jpg',
              ],
      });
    }),
    dmThreads: Array.isArray(raw.dmThreads) ? raw.dmThreads : [],
    activityHistory: Array.isArray(raw.activityHistory) ? raw.activityHistory : [],
    notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
  };
}

export default function StatusPulseApp() {
  const [hydrated, setHydrated] = useState(false);
  const [savedRun, setSavedRun] = useState<GameState | null>(null);
  const [profileStore, setProfileStore] = useState<ProfileStoreState>(EMPTY_PROFILE_STORE);
  const [customUniverses, setCustomUniverses] = useState<UniverseConfig[]>([]);
  const [gameState, setGameState] = useState<GameState | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('feed');
  const [selectedDmCharId, setSelectedDmCharId] = useState<string | null>(null);
  const [accountModalId, setAccountModalId] = useState<string | null>(null);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [shareStoryOpen, setShareStoryOpen] = useState(false);
  const [charCreatorOpen, setCharCreatorOpen] = useState(false);
  const [createUniverseOpen, setCreateUniverseOpen] = useState(false);
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState(false);
  const [isAdvancingDay, setIsAdvancingDay] = useState(false);
  const [isPulsingLive, setIsPulsingLive] = useState(false);
  const [replyingPostIds, setReplyingPostIds] = useState<string[]>([]);
  const [refreshingThoughtCharId, setRefreshingThoughtCharId] = useState<string | null>(null);
  const [showApiKeySettings, setShowApiKeySettings] = useState(false);
  const [toasts, setToasts] = useState<NotificationToast[]>([]);
  const [undoInfo, setUndoInfo] = useState<{ count: number; lastLabel: string }>({
    count: 0,
    lastLabel: '',
  });
  const undoStackRef = useRef<Array<{ label: string; state: GameState }>>([]);

  // Google Sign-In & Drive appDataFolder sync state (access token strictly in memory)
  const [googleClientId, setGoogleClientId] = useState('');
  const [googleUser, setGoogleUser] = useState<GoogleUserProfile | null>(null);
  const [driveSyncStatus, setDriveSyncStatus] = useState<DriveSyncStatus>('idle');
  const [isGoogleAuthLoading, setIsGoogleAuthLoading] = useState(false);
  const [googleAuthNotice, setGoogleAuthNotice] = useState<string | null>(null);

  const accessTokenRef = useRef<string | null>(null);
  const tokenExpiresAtRef = useRef<number>(0);
  const tokenClientRef = useRef<GoogleTokenClient | null>(null);
  const driveFileIdRef = useRef<string | null>(null);
  const lastCloudModifiedTimeRef = useRef<string | null>(null);
  const hasDirtyLocalChangesRef = useRef<boolean>(false);
  const isApplyingCloudRunRef = useRef<boolean>(false);
  const syncInFlightRef = useRef<Promise<boolean> | null>(null);
  const pendingImmediateSyncRef = useRef<boolean>(false);
  // Strictly PUBLIC feed actions (never private DMs or private un-leaked scenes)
  const recentPlayerActionsRef = useRef<string[]>([]);
  const lastPlayerActionAtRef = useRef<string>('');
  // Per-character timestamp for direct DMs so DMing NPC B never refreshes/leaks into NPC A's thought bubble
  const lastDmAtByCharRef = useRef<Record<string, string>>({});
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCloudCheckAtRef = useRef<number>(0);
  const isApplyingCloudRef = useRef<boolean>(false);
  const tokenExpiredNotifiedRef = useRef<boolean>(false);
  const silentReconnectAttemptedRef = useRef<boolean>(false);
  const hasActiveSessionInTabRef = useRef<boolean>(false);

  const gameStateRef = useRef<GameState | null>(null);
  const savedRunRef = useRef<GameState | null>(null);
  const profileStoreRef = useRef<ProfileStoreState>(EMPTY_PROFILE_STORE);
  const [sharedUniverseMedia, setSharedUniverseMedia] = useState<SharedUniverseMediaRegistry>(
    EMPTY_SHARED_UNIVERSE_MEDIA,
  );
  const sharedUniverseMediaRef = useRef<SharedUniverseMediaRegistry>(EMPTY_SHARED_UNIVERSE_MEDIA);
  const customUniversesRef = useRef<UniverseConfig[]>([]);
  const googleUserRef = useRef<GoogleUserProfile | null>(null);
  const googleClientIdRef = useRef<string>('');

  const readStoredUniverseMedia = useCallback((): SharedUniverseMediaRegistry => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_UNIVERSE_MEDIA);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SharedUniverseMediaRegistry>;
        if (parsed && typeof parsed === 'object') {
          return {
            npcAvatarsByUniverse: parsed.npcAvatarsByUniverse ?? {},
            npcGalleriesByUniverse: parsed.npcGalleriesByUniverse ?? {},
            playerPhotos: Array.isArray(parsed.playerPhotos) ? parsed.playerPhotos : [],
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
          };
        }
      }
    } catch {
      // Ignore corrupt storage
    }
    return sharedUniverseMediaRef.current;
  }, []);

  const persistUniverseMediaRegistry = useCallback((registry: SharedUniverseMediaRegistry) => {
    sharedUniverseMediaRef.current = registry;
    queueMicrotask(() => {
      setSharedUniverseMedia(registry);
    });
    try {
      localStorage.setItem(STORAGE_KEY_UNIVERSE_MEDIA, JSON.stringify(registry));
    } catch {
      // If quota is tight, prioritize saving NPC avatars first without player gallery overflow
      try {
        localStorage.setItem(
          STORAGE_KEY_UNIVERSE_MEDIA,
          JSON.stringify({
            ...registry,
            npcGalleriesByUniverse: {},
            playerPhotos: registry.playerPhotos.slice(0, 12),
          }),
        );
      } catch {
        // Ignore quota errors
      }
    }
  }, []);

  const writeProfileStoreQuotaSafe = useCallback(
    (store: ProfileStoreState, activeRun: GameState | null) => {
      const registry = extractUniverseMediaRegistry(
        store.profiles,
        sharedUniverseMediaRef.current,
        store.activeProfileId,
      );
      persistUniverseMediaRegistry(registry);

      try {
        if (activeRun) {
          localStorage.setItem(STORAGE_KEY_RUN, JSON.stringify(activeRun));
        } else {
          localStorage.removeItem(STORAGE_KEY_RUN);
        }
      } catch {
        // Ignore quota errors on secondary single-run mirror
      }

      try {
        localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(store));
      } catch {
        // Quota fallback: keep active profile full & strip redundant inline base64 NPC avatars from
        // inactive profiles since STORAGE_KEY_UNIVERSE_MEDIA holds the canonical copy for rehydration!
        try {
          const compacted: ProfileStoreState = {
            ...store,
            profiles: store.profiles.map((p) => {
              if (p.id === store.activeProfileId) return p;
              return {
                ...p,
                gameState: {
                  ...p.gameState,
                  characters: (p.gameState.characters ?? []).map((c) =>
                    c.avatar?.startsWith('data:image/') && !c.avatar.startsWith('data:image/svg+xml')
                      ? { ...c, avatar: '' }
                      : c,
                  ),
                },
              };
            }),
          };
          localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(compacted));
        } catch {
          // Ignore quota errors
        }
      }
    },
    [persistUniverseMediaRegistry],
  );

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);
  useEffect(() => {
    savedRunRef.current = savedRun;
  }, [savedRun]);
  useEffect(() => {
    profileStoreRef.current = profileStore;
  }, [profileStore]);
  useEffect(() => {
    customUniversesRef.current = customUniverses;
  }, [customUniverses]);
  useEffect(() => {
    googleUserRef.current = googleUser;
  }, [googleUser]);
  useEffect(() => {
    googleClientIdRef.current = googleClientId;
  }, [googleClientId]);

  const pushToast = useCallback(
    (
      title: string,
      detail: string,
      tone: NotificationToast['tone'] = 'neutral',
      action?: { label: string; onAction: () => void },
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [
        ...prev.slice(-2),
        {
          id,
          title,
          detail,
          tone,
          actionLabel: action?.label,
          onAction: action?.onAction,
        },
      ]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, action ? 9000 : 4500);
    },
    [],
  );

  const clearUndoStack = useCallback(() => {
    undoStackRef.current = [];
    setUndoInfo({ count: 0, lastLabel: '' });
  }, []);

  const pushUndoSnapshot = useCallback((label: string, explicitState?: GameState | null) => {
    const snapSource = explicitState ?? gameStateRef.current;
    if (!snapSource) return;
    try {
      const cloned = JSON.parse(JSON.stringify(snapSource)) as GameState;
      const nextStack = [...undoStackRef.current.slice(-14), { label, state: cloned }];
      undoStackRef.current = nextStack;
      setUndoInfo({
        count: nextStack.length,
        lastLabel: label,
      });
    } catch {
      // Ignore cloning errors
    }
  }, []);

  const handleUndoMove = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const popped = stack[stack.length - 1];
    const remaining = stack.slice(0, -1);
    undoStackRef.current = remaining;
    setUndoInfo({
      count: remaining.length,
      lastLabel: remaining[remaining.length - 1]?.label ?? '',
    });

    const nowIso = new Date().toISOString();
    const restored: GameState = {
      ...popped.state,
      updatedAt: nowIso,
    };
    pendingImmediateSyncRef.current = true;
    hasDirtyLocalChangesRef.current = true;
    gameStateRef.current = restored;
    setGameState(restored);
    pushToast('Move Undone', `Reverted: ${popped.label}`, 'positive');
  }, [pushToast]);

  // Load saved state, multi-profile store, /api/config, & ?autostart=1 on mount
  useEffect(() => {
    let loadedRun: GameState | null = null;
    let loadedCustom: UniverseConfig[] = [];
    let loadedStore: ProfileStoreState = EMPTY_PROFILE_STORE;
    let loadedGoogleUser: GoogleUserProfile | null = null;
    let loadedRegistry: SharedUniverseMediaRegistry = EMPTY_SHARED_UNIVERSE_MEDIA;
    try {
      loadedGoogleUser = parseStoredGoogleUser(localStorage.getItem(GOOGLE_USER_STORAGE_KEY));
      loadedRegistry = readStoredUniverseMedia();

      const rawCustom = localStorage.getItem(STORAGE_KEY_UNIVERSES);
      if (rawCustom) {
        const parsed = JSON.parse(rawCustom);
        if (Array.isArray(parsed)) loadedCustom = parsed;
      }

      const rawProfiles = localStorage.getItem(STORAGE_KEY_PROFILES);
      if (rawProfiles) {
        const parsedStore = JSON.parse(rawProfiles) as Partial<ProfileStoreState>;
        if (parsedStore && Array.isArray(parsedStore.profiles)) {
          const rawMigratedProfiles: SaveProfile[] = parsedStore.profiles
            .filter((p) => p && typeof p.id === 'string' && p.gameState?.player)
            .map((p) => ({
              ...p,
              gameState: migrateSavedRun(p.gameState),
            }));
          const resolvedActiveId =
            parsedStore.activeProfileId &&
            rawMigratedProfiles.some((p) => p.id === parsedStore.activeProfileId)
              ? parsedStore.activeProfileId
              : rawMigratedProfiles[0]?.id ?? null;
          loadedRegistry = extractUniverseMediaRegistry(
            rawMigratedProfiles,
            loadedRegistry,
            resolvedActiveId,
          );
          const migratedProfiles = propagateUniverseMediaAcrossProfiles(
            rawMigratedProfiles,
            resolvedActiveId,
            loadedRegistry,
          );
          loadedStore = {
            activeProfileId: resolvedActiveId,
            profiles: migratedProfiles,
            deletedProfileIds: Array.isArray(parsedStore.deletedProfileIds)
              ? parsedStore.deletedProfileIds
              : [],
            updatedAt:
              typeof parsedStore.updatedAt === 'string'
                ? parsedStore.updatedAt
                : migratedProfiles[0]?.updatedAt || '',
          };
          loadedRun =
            migratedProfiles.find((p) => p.id === resolvedActiveId)?.gameState ??
            migratedProfiles[0]?.gameState ??
            null;
        }
      }

      if (loadedStore.profiles.length === 0) {
        const rawRun = localStorage.getItem(STORAGE_KEY_RUN);
        if (rawRun) {
          const parsedRun = JSON.parse(rawRun) as GameState;
          if (parsedRun && parsedRun.player && Array.isArray(parsedRun.characters)) {
            loadedRun = applyUniverseMediaRegistryToGameState(
              migrateSavedRun(parsedRun),
              loadedRegistry,
            );
            const defaultProfile = createProfileRecord(
              loadedRun,
              loadedRun.player.name,
              'default-profile',
            );
            loadedRegistry = extractUniverseMediaRegistry(
              [defaultProfile],
              loadedRegistry,
              defaultProfile.id,
            );
            loadedStore = {
              activeProfileId: defaultProfile.id,
              profiles: [defaultProfile],
              deletedProfileIds: [],
              updatedAt: defaultProfile.updatedAt,
            };
          }
        }
      }
      persistUniverseMediaRegistry(loadedRegistry);
    } catch {
      // Ignore corrupt localStorage entries gracefully
    }

    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';

    queueMicrotask(() => {
      if (loadedGoogleUser) {
        googleUserRef.current = loadedGoogleUser;
        setGoogleUser(loadedGoogleUser);
        setDriveSyncStatus('syncing');
      }
      setCustomUniverses(loadedCustom);
      if (autostart && !loadedRun) {
        const initialRun = createInitialGameState({
          universe: PREBUILT_UNIVERSES[0],
          gameMode: 'goal',
          existingCustomUniverses: loadedCustom,
        });
        const initialProfile = createProfileRecord(
          initialRun,
          initialRun.player.name,
        );
        const autostartStore: ProfileStoreState = {
          activeProfileId: initialProfile.id,
          profiles: [initialProfile],
          deletedProfileIds: loadedStore.deletedProfileIds,
          updatedAt: initialProfile.updatedAt,
        };
        profileStoreRef.current = autostartStore;
        setProfileStore(autostartStore);
        setSavedRun(initialRun);
        setGameState(initialRun);
      } else {
        profileStoreRef.current = loadedStore;
        setProfileStore(loadedStore);
        setSavedRun(loadedRun);
        if (autostart && loadedRun) {
          setGameState(loadedRun);
        }
      }
      setHydrated(true);
    });

    fetchAppConfig().then(({ googleClientId: cid }) => {
      setGoogleClientId(cid);
      if (cid) {
        loadGoogleIdentityServices().catch(() => {
          // Will retry lazily when the user clicks Sign In
        });
      }
    });
  }, [persistUniverseMediaRegistry, readStoredUniverseMedia]);

  // Keep a live view of profiles where the active profile always reflects in-memory gameState
  const effectiveProfileStore = useMemo<ProfileStoreState>(() => {
    if (!gameState) return profileStore;
    const activeId = profileStore.activeProfileId;
    if (!activeId) return profileStore;
    const existing = profileStore.profiles.find((p) => p.id === activeId);
    if (!existing) return profileStore;
    const updatedProfile: SaveProfile = {
      ...existing,
      gameState,
      updatedAt: gameState.updatedAt || existing.updatedAt,
    };
    const upserted = upsertProfileInList(profileStore.profiles, updatedProfile);
    return {
      ...profileStore,
      profiles: propagateUniverseMediaAcrossProfiles(
        upserted,
        activeId,
        sharedUniverseMedia,
      ),
    };
  }, [gameState, profileStore, sharedUniverseMedia]);

  // Automatically save every gameState update to localStorage & active profile slot immediately
  useEffect(() => {
    if (!hydrated || !gameState) return;
    const fromCloud = isApplyingCloudRunRef.current;
    isApplyingCloudRunRef.current = false;
    try {
      const nowIso = fromCloud && gameState.updatedAt ? gameState.updatedAt : new Date().toISOString();
      const updated = fromCloud ? gameState : { ...gameState, updatedAt: nowIso };

      const currentStore = profileStoreRef.current;
      const targetId = currentStore.activeProfileId || 'default-profile';
      const existing = currentStore.profiles.find((p) => p.id === targetId);
      const nextProfile: SaveProfile = {
        id: targetId,
        name: existing?.name || updated.player.name || 'Player Profile',
        updatedAt: fromCloud && existing?.updatedAt ? existing.updatedAt : nowIso,
        gameState: updated,
      };
      const upserted = upsertProfileInList(currentStore.profiles, nextProfile);
      const registry = extractUniverseMediaRegistry(
        upserted,
        sharedUniverseMediaRef.current,
        targetId,
      );
      const propagatedProfiles = propagateUniverseMediaAcrossProfiles(
        upserted,
        targetId,
        registry,
      );
      const nextStore: ProfileStoreState = {
        ...currentStore,
        activeProfileId: targetId,
        profiles: propagatedProfiles,
        updatedAt: fromCloud && currentStore.updatedAt ? currentStore.updatedAt : nowIso,
      };
      profileStoreRef.current = nextStore;
      setProfileStore(nextStore);
      const syncedActive =
        propagatedProfiles.find((p) => p.id === targetId)?.gameState ?? updated;
      savedRunRef.current = syncedActive;
      setSavedRun(syncedActive);
      writeProfileStoreQuotaSafe(nextStore, syncedActive);
      if (!fromCloud) {
        hasDirtyLocalChangesRef.current = true;
      }
    } catch {
      // Ignore quota errors
    }
  }, [gameState, hydrated, writeProfileStoreQuotaSafe]);

  const handleTokenExpired = useCallback(
    (reconnectFn: () => void) => {
      accessTokenRef.current = null;
      tokenExpiresAtRef.current = 0;
      setDriveSyncStatus('expired');
      if (!tokenExpiredNotifiedRef.current) {
        tokenExpiredNotifiedRef.current = true;
        pushToast(
          'Google Drive Session Expired',
          'Your 1-hour cloud session expired. Local progress is safe — reconnect in 1 click.',
          'warning',
          {
            label: 'Reconnect Google Drive',
            onAction: reconnectFn,
          },
        );
      }
    },
    [pushToast],
  );

  const getValidAccessToken = useCallback((): string | null => {
    const token = accessTokenRef.current;
    if (!token) return null;
    if (tokenExpiresAtRef.current > 0 && Date.now() >= tokenExpiresAtRef.current) {
      return null;
    }
    return token;
  }, []);

  const buildSyncedProfileStore = useCallback((): ProfileStoreState => {
    const baseStore = profileStoreRef.current;
    const liveRun = gameStateRef.current ?? savedRunRef.current;
    if (!liveRun) return baseStore;

    const activeId = baseStore.activeProfileId || 'default-profile';
    const existing = baseStore.profiles.find((p) => p.id === activeId);
    const nowIso = new Date().toISOString();
    const updatedAt = hasDirtyLocalChangesRef.current
      ? nowIso
      : liveRun.updatedAt || existing?.updatedAt || nowIso;
    const updatedProfile: SaveProfile = {
      id: activeId,
      name: existing?.name || liveRun.player.name || 'Player Profile',
      updatedAt,
      gameState: { ...liveRun, updatedAt },
    };
    const storeUpdatedAt =
      hasDirtyLocalChangesRef.current || !baseStore.updatedAt
        ? updatedAt
        : Math.max(Date.parse(baseStore.updatedAt) || 0, Date.parse(updatedAt) || 0) ===
            (Date.parse(updatedAt) || 0)
          ? updatedAt
          : baseStore.updatedAt;
    const upserted = upsertProfileInList(baseStore.profiles, updatedProfile);
    return {
      ...baseStore,
      activeProfileId: activeId,
      profiles: propagateUniverseMediaAcrossProfiles(
        upserted,
        activeId,
        sharedUniverseMediaRef.current,
      ),
      updatedAt: storeUpdatedAt,
    };
  }, []);

  const applyMergedStore = useCallback(
    (
      nextStore: ProfileStoreState,
      mergedCustom: UniverseConfig[],
      fileId: string,
      options?: { openRun?: boolean; updateActiveRun?: boolean; modifiedTime?: string | null },
    ) => {
      driveFileIdRef.current = fileId;
      if (options?.modifiedTime) {
        lastCloudModifiedTimeRef.current = options.modifiedTime;
      }
      isApplyingCloudRef.current = true;

      customUniversesRef.current = mergedCustom;
      setCustomUniverses(mergedCustom);
      try {
        localStorage.setItem(STORAGE_KEY_UNIVERSES, JSON.stringify(mergedCustom));
      } catch {
        // Ignore quota errors
      }

      const rawMigratedProfiles: SaveProfile[] = nextStore.profiles.map((p) => ({
        ...p,
        gameState: migrateSavedRun(p.gameState),
      }));
      const mergedRegistry = extractUniverseMediaRegistry(
        rawMigratedProfiles,
        sharedUniverseMediaRef.current,
        nextStore.activeProfileId,
      );
      const migratedProfiles = propagateUniverseMediaAcrossProfiles(
        rawMigratedProfiles,
        nextStore.activeProfileId,
        mergedRegistry,
      );
      const migratedStore: ProfileStoreState = {
        ...nextStore,
        profiles: migratedProfiles,
      };
      profileStoreRef.current = migratedStore;
      setProfileStore(migratedStore);

      const activeProfile =
        migratedProfiles.find((p) => p.id === migratedStore.activeProfileId) ??
        migratedProfiles[0] ??
        null;

      if (activeProfile) {
        savedRunRef.current = activeProfile.gameState;
        setSavedRun(activeProfile.gameState);
        if (options?.openRun || (options?.updateActiveRun && gameStateRef.current)) {
          isApplyingCloudRunRef.current = true;
          gameStateRef.current = activeProfile.gameState;
          setGameState(activeProfile.gameState);
        }
      } else {
        savedRunRef.current = null;
        setSavedRun(null);
        if (gameStateRef.current) {
          isApplyingCloudRunRef.current = true;
          gameStateRef.current = null;
          setGameState(null);
        }
      }

      writeProfileStoreQuotaSafe(migratedStore, activeProfile?.gameState ?? null);
    },
    [writeProfileStoreQuotaSafe],
  );

  const runSerializedSync = useCallback(async (task: () => Promise<boolean>): Promise<boolean> => {
    const prev = syncInFlightRef.current;
    if (prev) {
      await prev.catch(() => false);
    }
    const next = task().finally(() => {
      if (syncInFlightRef.current === next) {
        syncInFlightRef.current = null;
      }
    });
    syncInFlightRef.current = next;
    return next;
  }, []);

  const pushMergedPayloadToDrive = useCallback(
    async (
      token: string,
      store: ProfileStoreState,
      customList: UniverseConfig[],
    ): Promise<boolean> => {
      const currentRun =
        store.profiles.find((p) => p.id === store.activeProfileId)?.gameState ??
        gameStateRef.current ??
        savedRunRef.current ??
        null;

      if (
        store.profiles.length === 0 &&
        store.deletedProfileIds.length === 0 &&
        customList.length === 0
      ) {
        hasDirtyLocalChangesRef.current = false;
        setDriveSyncStatus('synced');
        return true;
      }

      const nowIso = new Date().toISOString();
      const sharedRegistry = extractUniverseMediaRegistry(
        store.profiles,
        sharedUniverseMediaRef.current,
        store.activeProfileId,
      );
      const payload: CloudSavePayload = {
        version: 2,
        updatedAt: store.updatedAt || currentRun?.updatedAt || nowIso,
        activeProfileId: store.activeProfileId,
        profiles: store.profiles,
        deletedProfileIds: store.deletedProfileIds,
        sharedUniverseMedia: sharedRegistry,
        gameState: currentRun ? { ...currentRun, updatedAt: currentRun.updatedAt || nowIso } : null,
        customUniverses: customList,
      };
      const meta = await googleDriveSync.saveGameState(token, payload, driveFileIdRef.current);
      driveFileIdRef.current = meta.id;
      lastCloudModifiedTimeRef.current = meta.modifiedTime ?? lastCloudModifiedTimeRef.current;
      hasDirtyLocalChangesRef.current = false;
      setDriveSyncStatus('synced');
      return true;
    },
    [],
  );

  const pushStateToDrive = useCallback(
    async (token: string, reconnectFn: () => void): Promise<boolean> => {
      return runSerializedSync(async () => {
        setDriveSyncStatus('syncing');
        try {
          let storeToSave = buildSyncedProfileStore();
          let customToSave = customUniversesRef.current;

          // Pull & merge remote changes first if Drive was updated by another device (e.g. phone)
          const remoteFile = await googleDriveSync.findSaveFile(token);
          if (
            remoteFile &&
            (remoteFile.id !== driveFileIdRef.current ||
              !lastCloudModifiedTimeRef.current ||
              remoteFile.modifiedTime !== lastCloudModifiedTimeRef.current)
          ) {
            const latestCloud = await googleDriveSync.loadLatestSave(token);
            if (latestCloud) {
              const { merged, customUniverses: cloudCustom, switchedFromCloud } =
                mergeCloudAndLocalProfiles(
                  storeToSave,
                  latestCloud.payload,
                  latestCloud.file.modifiedTime,
                );
              const mergedCustom = mergeCustomUniverses(customToSave, cloudCustom);
              applyMergedStore(merged, mergedCustom, latestCloud.file.id, {
                openRun: false,
                updateActiveRun: switchedFromCloud,
                modifiedTime: latestCloud.file.modifiedTime,
              });
              storeToSave = merged;
              customToSave = mergedCustom;
            }
          }

          return await pushMergedPayloadToDrive(token, storeToSave, customToSave);
        } catch (err) {
          if (err instanceof DriveTokenExpiredError) {
            handleTokenExpired(reconnectFn);
            return false;
          }
          setDriveSyncStatus('error');
          return false;
        }
      });
    },
    [
      applyMergedStore,
      buildSyncedProfileStore,
      handleTokenExpired,
      pushMergedPayloadToDrive,
      runSerializedSync,
    ],
  );

  const reconcileWithDrive = useCallback(
    async (
      token: string,
      reconnectFn: () => void,
      options?: {
        openRunOnCloudLoad?: boolean;
        showToast?: boolean;
        alwaysNotifyOnSuccess?: boolean;
        onlyIfChanged?: boolean;
      },
    ): Promise<boolean> => {
      return runSerializedSync(async () => {
        if (!options?.onlyIfChanged) {
          setDriveSyncStatus('syncing');
        }
        try {
          if (options?.onlyIfChanged && !hasDirtyLocalChangesRef.current && lastCloudModifiedTimeRef.current) {
            const remoteHead = await googleDriveSync.findSaveFile(token);
            if (
              remoteHead &&
              remoteHead.id === driveFileIdRef.current &&
              remoteHead.modifiedTime === lastCloudModifiedTimeRef.current
            ) {
              setDriveSyncStatus('synced');
              return true;
            }
          }

          setDriveSyncStatus('syncing');
          const cloud = await googleDriveSync.loadLatestSave(token);
          const localStore = buildSyncedProfileStore();

          if (!cloud) {
            if (localStore.profiles.length > 0 || customUniversesRef.current.length > 0) {
              await pushMergedPayloadToDrive(token, localStore, customUniversesRef.current);
            } else {
              hasDirtyLocalChangesRef.current = false;
              setDriveSyncStatus('synced');
            }
            if (options?.alwaysNotifyOnSuccess) {
              pushToast(
                'Drive Synced',
                `All ${localStore.profiles.length} ${localStore.profiles.length === 1 ? 'profile is' : 'profiles are'} backed up to Google Drive.`,
                'positive',
              );
            }
            return true;
          }

          driveFileIdRef.current = cloud.file.id;
          lastCloudModifiedTimeRef.current = cloud.file.modifiedTime ?? lastCloudModifiedTimeRef.current;

          const { merged, customUniverses: cloudCustom, shouldPushToCloud, switchedFromCloud } =
            mergeCloudAndLocalProfiles(localStore, cloud.payload, cloud.file.modifiedTime);
          const mergedCustom = mergeCustomUniverses(customUniversesRef.current, cloudCustom);

          applyMergedStore(merged, mergedCustom, cloud.file.id, {
            openRun: switchedFromCloud && options?.openRunOnCloudLoad,
            updateActiveRun: switchedFromCloud,
            modifiedTime: cloud.file.modifiedTime,
          });

          if (shouldPushToCloud || cloud.hadDuplicateFiles || hasDirtyLocalChangesRef.current) {
            await pushMergedPayloadToDrive(token, merged, mergedCustom);
          } else {
            hasDirtyLocalChangesRef.current = false;
            setDriveSyncStatus('synced');
          }

          if (options?.alwaysNotifyOnSuccess || (switchedFromCloud && options?.showToast)) {
            pushToast(
              'Cloud Profiles Synced',
              `Synced ${merged.profiles.length} ${merged.profiles.length === 1 ? 'profile' : 'profiles'} with Google Drive.`,
              'positive',
            );
          }
          return true;
        } catch (err) {
          if (err instanceof DriveTokenExpiredError) {
            handleTokenExpired(reconnectFn);
            return false;
          }
          setDriveSyncStatus('error');
          return false;
        }
      });
    },
    [
      applyMergedStore,
      buildSyncedProfileStore,
      handleTokenExpired,
      pushMergedPayloadToDrive,
      pushToast,
      runSerializedSync,
    ],
  );

  const signInGoogleRef = useRef<() => void>(() => {});

  const handleSignInGoogle = useCallback(async () => {
    const clientId = googleClientIdRef.current;
    if (!clientId) {
      const msg =
        'Google Client ID is not configured on this server (GOOGLE_CLIENT_ID is empty). Playing with Offline / Local Save.';
      setGoogleAuthNotice(msg);
      pushToast('Offline / Local Save Active', msg, 'neutral');
      return;
    }

    setIsGoogleAuthLoading(true);
    setGoogleAuthNotice(null);
    try {
      await loadGoogleIdentityServices();
      const oauth2 = window.google?.accounts?.oauth2;
      if (!oauth2?.initTokenClient) {
        throw new Error('Google Identity Services failed to initialize.');
      }

      const hintedEmail = googleUserRef.current?.email || undefined;
      const client = oauth2.initTokenClient({
        client_id: clientId,
        scope: GOOGLE_DRIVE_SCOPES,
        login_hint: hintedEmail,
        hint: hintedEmail,
        callback: async (tokenResponse) => {
          if (tokenResponse.error || !tokenResponse.access_token) {
            setIsGoogleAuthLoading(false);
            setDriveSyncStatus(googleUserRef.current ? 'expired' : 'error');
            pushToast(
              'Google Sign-In Cancelled',
              tokenResponse.error_description || 'Could not obtain Google Drive permission.',
              'warning',
            );
            return;
          }

          const token = tokenResponse.access_token;
          const expiresInSec =
            typeof tokenResponse.expires_in === 'number' ? tokenResponse.expires_in : 3600;
          accessTokenRef.current = token;
          tokenExpiresAtRef.current = Date.now() + Math.max(60, expiresInSec - 90) * 1000;
          tokenExpiredNotifiedRef.current = false;
          hasActiveSessionInTabRef.current = true;

          try {
            const profile = await fetchGoogleUserInfo(token);
            setGoogleUser(profile);
            try {
              localStorage.setItem(GOOGLE_USER_STORAGE_KEY, JSON.stringify(profile));
            } catch {
              // Ignore quota errors
            }
            await reconcileWithDrive(token, () => signInGoogleRef.current(), {
              openRunOnCloudLoad: !gameStateRef.current,
              showToast: true,
            });
          } catch (err) {
            setDriveSyncStatus('error');
            pushToast(
              'Cloud Sync Failed',
              err instanceof Error ? err.message : 'Could not load Google Drive profile.',
              'warning',
            );
          } finally {
            setIsGoogleAuthLoading(false);
          }
        },
        error_callback: () => {
          setIsGoogleAuthLoading(false);
          if (googleUserRef.current) {
            setDriveSyncStatus('expired');
          }
        },
      });

      tokenClientRef.current = client;
      client.requestAccessToken({
        prompt: googleUserRef.current ? '' : 'consent',
        login_hint: hintedEmail,
        hint: hintedEmail,
      });
    } catch (err) {
      setIsGoogleAuthLoading(false);
      pushToast(
        'Google Sign-In Unavailable',
        err instanceof Error ? err.message : 'Could not load Google Identity Services.',
        'warning',
      );
    }
  }, [pushToast, reconcileWithDrive]);

  useEffect(() => {
    signInGoogleRef.current = handleSignInGoogle;
  }, [handleSignInGoogle]);

  // Attempt silent background Google Drive session restore once on page refresh
  useEffect(() => {
    if (!hydrated || !googleClientId || !googleUser) return;
    if (accessTokenRef.current || silentReconnectAttemptedRef.current) return;
    silentReconnectAttemptedRef.current = true;

    let cancelled = false;
    const timeoutId = setTimeout(() => {
      if (!cancelled && !accessTokenRef.current && googleUserRef.current) {
        setDriveSyncStatus('expired');
      }
    }, 5000);

    (async () => {
      try {
        await loadGoogleIdentityServices();
        if (cancelled) return;
        const oauth2 = window.google?.accounts?.oauth2;
        if (!oauth2?.initTokenClient) {
          setDriveSyncStatus('expired');
          return;
        }
        const hintedEmail = googleUser.email || undefined;
        const silentClient = oauth2.initTokenClient({
          client_id: googleClientId,
          scope: GOOGLE_DRIVE_SCOPES,
          login_hint: hintedEmail,
          hint: hintedEmail,
          prompt: 'none',
          callback: async (tokenResponse) => {
            clearTimeout(timeoutId);
            if (cancelled) return;
            if (tokenResponse.error || !tokenResponse.access_token) {
              setDriveSyncStatus('expired');
              return;
            }
            const token = tokenResponse.access_token;
            const expiresInSec =
              typeof tokenResponse.expires_in === 'number' ? tokenResponse.expires_in : 3600;
            accessTokenRef.current = token;
            tokenExpiresAtRef.current = Date.now() + Math.max(60, expiresInSec - 90) * 1000;
            tokenExpiredNotifiedRef.current = false;
            hasActiveSessionInTabRef.current = true;

            try {
              const refreshedProfile = await fetchGoogleUserInfo(token);
              if (cancelled) return;
              setGoogleUser(refreshedProfile);
              try {
                localStorage.setItem(GOOGLE_USER_STORAGE_KEY, JSON.stringify(refreshedProfile));
              } catch {
                // Ignore quota errors
              }
              await reconcileWithDrive(token, () => signInGoogleRef.current(), {
                openRunOnCloudLoad: false,
                showToast: false,
              });
            } catch {
              if (!cancelled) setDriveSyncStatus('expired');
            }
          },
          error_callback: () => {
            clearTimeout(timeoutId);
            if (!cancelled) {
              setDriveSyncStatus('expired');
            }
          },
        });
        silentClient.requestAccessToken({
          prompt: 'none',
          login_hint: hintedEmail,
          hint: hintedEmail,
        });
      } catch {
        clearTimeout(timeoutId);
        if (!cancelled) {
          setDriveSyncStatus('expired');
        }
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [googleClientId, googleUser, hydrated, reconcileWithDrive]);

  const handleSignOutGoogle = useCallback(() => {
    const token = accessTokenRef.current;
    if (token) {
      try {
        window.google?.accounts?.oauth2?.revoke?.(token);
      } catch {
        // Ignore revoke error
      }
    }
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    try {
      localStorage.removeItem(GOOGLE_USER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    accessTokenRef.current = null;
    tokenExpiresAtRef.current = 0;
    driveFileIdRef.current = null;
    lastCloudModifiedTimeRef.current = null;
    hasDirtyLocalChangesRef.current = false;
    tokenExpiredNotifiedRef.current = false;
    hasActiveSessionInTabRef.current = false;
    silentReconnectAttemptedRef.current = false;
    setGoogleUser(null);
    setDriveSyncStatus('idle');
    pushToast('Signed Out', 'Google Drive sync disconnected. Your local save remains intact.', 'neutral');
  }, [pushToast]);

  const handleManualSyncNow = useCallback(async () => {
    const token = getValidAccessToken();
    if (!token) {
      handleSignInGoogle();
      return;
    }
    await reconcileWithDrive(token, handleSignInGoogle, {
      openRunOnCloudLoad: false,
      showToast: true,
      alwaysNotifyOnSuccess: true,
    });
  }, [getValidAccessToken, handleSignInGoogle, reconcileWithDrive]);

  // 2-second debounced auto-sync (+ immediate sync on critical game actions)
  useEffect(() => {
    if (!hydrated || !googleUser) return;
    if (isApplyingCloudRef.current) {
      isApplyingCloudRef.current = false;
      pendingImmediateSyncRef.current = false;
      return;
    }

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const isImmediate = pendingImmediateSyncRef.current;
    pendingImmediateSyncRef.current = false;
    const delayMs = isImmediate ? 0 : 2000;

    debounceTimerRef.current = setTimeout(() => {
      const latestToken = getValidAccessToken();
      if (!latestToken) {
        if (hasActiveSessionInTabRef.current) {
          handleTokenExpired(() => signInGoogleRef.current());
        } else {
          setDriveSyncStatus('expired');
        }
        return;
      }
      pushStateToDrive(latestToken, () => signInGoogleRef.current());
    }, delayMs);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [
    gameState,
    profileStore,
    customUniverses,
    googleUser,
    hydrated,
    getValidAccessToken,
    handleTokenExpired,
    pushStateToDrive,
  ]);

  // Periodic background sync (every 30s) to propagate new profiles and progress across devices
  useEffect(() => {
    if (!hydrated || !googleUser) return;
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      const token = getValidAccessToken();
      if (!token) return;
      reconcileWithDrive(token, () => signInGoogleRef.current(), {
        openRunOnCloudLoad: false,
        showToast: false,
        onlyIfChanged: true,
      });
    }, 30_000);
    return () => clearInterval(intervalId);
  }, [getValidAccessToken, googleUser, hydrated, reconcileWithDrive]);

  // Check Google Drive for newer cross-device save when refocusing the tab
  useEffect(() => {
    const checkCloudOnFocus = () => {
      if (document.visibilityState === 'hidden') return;
      if (!googleUserRef.current) return;
      const now = Date.now();
      if (now - lastCloudCheckAtRef.current < 10_000) return;
      lastCloudCheckAtRef.current = now;

      const token = getValidAccessToken();
      if (!token) {
        if (hasActiveSessionInTabRef.current) {
          handleTokenExpired(handleSignInGoogle);
        } else {
          setDriveSyncStatus('expired');
        }
        return;
      }
      reconcileWithDrive(token, handleSignInGoogle, {
        openRunOnCloudLoad: false,
        showToast: true,
      });
    };

    window.addEventListener('focus', checkCloudOnFocus);
    document.addEventListener('visibilitychange', checkCloudOnFocus);
    return () => {
      window.removeEventListener('focus', checkCloudOnFocus);
      document.removeEventListener('visibilitychange', checkCloudOnFocus);
    };
  }, [getValidAccessToken, handleSignInGoogle, handleTokenExpired, reconcileWithDrive]);

  const allUniverses = useMemo(
    () => [
      ...PREBUILT_UNIVERSES,
      ...customUniverses.filter((cu) => !PREBUILT_UNIVERSES.some((pu) => pu.id === cu.id)),
    ],
    [customUniverses],
  );

  const activeUniverse = useMemo(
    () =>
      allUniverses.find((u) => u.id === gameState?.activeUniverseId) ??
      gameState?.universes.find((u) => u.id === gameState?.activeUniverseId) ??
      PREBUILT_UNIVERSES[0],
    [allUniverses, gameState],
  );

  const makeNotification = (
    params: Omit<AppNotification, 'id' | 'read' | 'timestamp'>,
  ): AppNotification => ({
    ...params,
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: 'Just now',
    read: false,
  });

  const applyQuestAction = (state: GameState, action: QuestActionType): GameState => {
    if (state.gameMode !== 'goal' || state.storyCompleted) return state;
    const res = advanceQuestProgress(state.acts, state.currentActNumber, action);
    let notifications = state.notifications;

    if (res.actUnlocked) {
      pendingImmediateSyncRef.current = true;
      const nextAct = res.acts.find((a) => a.actNumber === res.currentActNumber);
      const actTitle = nextAct ? nextAct.title : 'New chapter available in Story Arc.';
      pushToast(`Act ${res.currentActNumber} Unlocked`, actTitle, 'positive');
      notifications = [
        makeNotification({
          category: 'act',
          title: `Act ${res.currentActNumber} Unlocked`,
          body: actTitle,
          dayNumber: state.dayNumber,
        }),
        ...notifications,
      ];
    } else if (res.storyCompleted && !state.storyCompleted) {
      pushToast(
        'Story Resolution Unlocked',
        'You completed all Acts! Open Story Arc to view the Resolution.',
        'positive',
      );
      notifications = [
        makeNotification({
          category: 'act',
          title: 'Story Resolution Unlocked',
          body: 'You completed every Act in Goal Mode. Open Story Arc to view your ending.',
          dayNumber: state.dayNumber,
        }),
        ...notifications,
      ];
    }

    return {
      ...state,
      acts: res.acts,
      currentActNumber: res.currentActNumber,
      storyCompleted: res.storyCompleted,
      notifications,
    };
  };

  const persistProfileStoreLocal = (nextStore: ProfileStoreState, activeRun: GameState | null) => {
    hasDirtyLocalChangesRef.current = true;
    profileStoreRef.current = nextStore;
    setProfileStore(nextStore);
    savedRunRef.current = activeRun;
    setSavedRun(activeRun);
    writeProfileStoreQuotaSafe(nextStore, activeRun);
  };

  const prependPlayerGalleryPhoto = (
    gallery: string[] | undefined,
    newUrl?: string,
  ): string[] => {
    const existing = Array.isArray(gallery) ? gallery : [];
    if (!isCustomMediaUrl(newUrl)) return existing;
    const trimmed = newUrl.trim();
    return [trimmed, ...existing.filter((u) => u !== trimmed)].slice(0, 40);
  };

  const handleStartNewGame = (params: {
    universe: UniverseConfig;
    gameMode: GameMode;
    playerName: string;
    playerHandle: string;
    playerBio: string;
    playerAvatar: string;
    profileName?: string;
  }) => {
    const currentStore = buildSyncedProfileStore();
    // Build authoritative media registry from ALL existing profiles + persisted registry
    // BEFORE introducing the newly minted profile so custom NPC avatars ALWAYS carry over!
    const existingProfilesPool: SaveProfile[] = [...currentStore.profiles];
    if (savedRunRef.current && !existingProfilesPool.some((p) => p.gameState === savedRunRef.current)) {
      existingProfilesPool.push(
        createProfileRecord(savedRunRef.current, savedRunRef.current.player.name, '__saved_run__'),
      );
    }
    const existingRegistry = extractUniverseMediaRegistry(
      existingProfilesPool,
      readStoredUniverseMedia(),
      currentStore.activeProfileId,
    );

    const rawFresh = createInitialGameState({
      ...params,
      existingCustomUniverses: customUniverses,
    });
    const hydratedFresh = applyUniverseMediaRegistryToGameState(rawFresh, existingRegistry);
    const newProfile = createProfileRecord(
      hydratedFresh,
      params.profileName || hydratedFresh.player.name,
    );
    const upserted = upsertProfileInList(currentStore.profiles, newProfile);
    const propagated = propagateUniverseMediaAcrossProfiles(
      upserted,
      currentStore.activeProfileId,
      existingRegistry,
    );
    const hydratedNewProfile = propagated.find((p) => p.id === newProfile.id) ?? newProfile;
    const nextStore: ProfileStoreState = {
      ...currentStore,
      activeProfileId: hydratedNewProfile.id,
      profiles: propagated,
      updatedAt: hydratedNewProfile.updatedAt,
    };

    clearUndoStack();
    pendingImmediateSyncRef.current = true;
    persistProfileStoreLocal(nextStore, hydratedNewProfile.gameState);
    setGameState(hydratedNewProfile.gameState);
    setSelectedDmCharId(null);
    setAccountModalId(null);
    setActiveStoryId(null);
    setActiveTab('feed');
    pushToast(
      'Profile Created',
      `${hydratedNewProfile.name} is active with shared Universe NPC avatars & saved photos.`,
      'positive',
    );
  };

  const handleSwitchProfile = (profileId: string) => {
    const currentStore = buildSyncedProfileStore();
    const target = currentStore.profiles.find((p) => p.id === profileId);
    if (!target) return;

    const nowIso = new Date().toISOString();
    const latestRegistry = extractUniverseMediaRegistry(
      currentStore.profiles,
      readStoredUniverseMedia(),
      currentStore.activeProfileId,
    );
    const switchedStore = switchProfileInStore(currentStore, profileId, nowIso);
    const migratedRun = applyUniverseMediaRegistryToGameState(
      migrateSavedRun(target.gameState),
      latestRegistry,
    );

    clearUndoStack();
    pendingImmediateSyncRef.current = true;
    persistProfileStoreLocal(switchedStore, migratedRun);
    setGameState(migratedRun);
    setSelectedDmCharId(null);
    setAccountModalId(null);
    setActiveStoryId(null);
    setActiveTab('feed');
    setProfileSwitcherOpen(false);
    pushToast(
      'Switched Profile',
      `Now playing "${target.name}" (${migratedRun.player.name} · Day ${migratedRun.dayNumber}).`,
      'positive',
    );
  };

  const handleRenameProfile = (profileId: string, newName: string) => {
    const currentStore = buildSyncedProfileStore();
    const nextStore = renameProfileInStore(currentStore, profileId, newName);
    const activeRun =
      nextStore.profiles.find((p) => p.id === nextStore.activeProfileId)?.gameState ??
      gameStateRef.current ??
      savedRunRef.current ??
      null;
    pendingImmediateSyncRef.current = true;
    persistProfileStoreLocal(nextStore, activeRun);
    pushToast('Profile Renamed', `Updated profile name to "${newName.trim()}".`, 'neutral');
  };

  const handleDeleteProfile = (profileId: string) => {
    const currentStore = buildSyncedProfileStore();
    const removed = currentStore.profiles.find((p) => p.id === profileId);
    const wasActive = currentStore.activeProfileId === profileId;
    const nextStore = deleteProfileFromStore(currentStore, profileId);
    const nextActiveProfile =
      nextStore.profiles.find((p) => p.id === nextStore.activeProfileId) ?? null;
    const nextActiveRun = nextActiveProfile ? migrateSavedRun(nextActiveProfile.gameState) : null;

    pendingImmediateSyncRef.current = true;
    persistProfileStoreLocal(nextStore, nextActiveRun);

    if (wasActive) {
      clearUndoStack();
      setSelectedDmCharId(null);
      setAccountModalId(null);
      setActiveStoryId(null);
      if (nextActiveRun && gameStateRef.current) {
        setGameState(nextActiveRun);
      } else if (!nextActiveRun) {
        setGameState(null);
        setProfileSwitcherOpen(false);
      }
    }

    if (removed) {
      pushToast(
        'Profile Deleted',
        `"${removed.name}" was removed${googleUserRef.current ? ' locally and queued to sync with Google Drive' : ''}.`,
        'warning',
      );
    }
  };

  const handleCreateNewProfileFlow = () => {
    const currentStore = buildSyncedProfileStore();
    const activeRun =
      currentStore.profiles.find((p) => p.id === currentStore.activeProfileId)?.gameState ??
      savedRunRef.current ??
      null;
    persistProfileStoreLocal(currentStore, activeRun);
    setProfileSwitcherOpen(false);
    setGameState(null);
    setTimeout(() => {
      document.getElementById('setup')?.scrollIntoView({ behavior: 'smooth' });
    }, 80);
  };

  const handleCreateUniverse = (universe: UniverseConfig) => {
    const nextCustom = [...customUniverses, universe];
    setCustomUniverses(nextCustom);
    try {
      localStorage.setItem(STORAGE_KEY_UNIVERSES, JSON.stringify(nextCustom));
    } catch {
      // Ignore quota errors
    }
    if (gameState) {
      setGameState((prev) =>
        prev ? { ...prev, universes: [...prev.universes, universe] } : prev,
      );
    }
    pushToast('Universe Created', `${universe.name} is ready to play.`, 'positive');
  };

  const recordPlayerAction = useCallback((summary: string) => {
    lastPlayerActionAtRef.current = new Date().toISOString();
    recentPlayerActionsRef.current = [summary, ...recentPlayerActionsRef.current].slice(0, 12);
  }, []);

  const handleDeletePost = useCallback(
    (postId: string) => {
      const current = gameStateRef.current;
      if (!current) return;
      const targetPost = current.posts.find((p) => p.id === postId);
      if (!targetPost) return;

      pushUndoSnapshot('Delete Post', current);
      pendingImmediateSyncRef.current = true;
      hasDirtyLocalChangesRef.current = true;
      const nowIso = new Date().toISOString();
      setGameState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          posts: prev.posts.filter((p) => p.id !== postId),
          updatedAt: nowIso,
        };
      });
      pushToast('Post Deleted', 'Post removed from the timeline.', 'neutral', {
        label: 'Undo',
        onAction: handleUndoMove,
      });
    },
    [handleUndoMove, pushToast, pushUndoSnapshot],
  );

  // Publish Feed Post -> 0ms optimistic publish + background /api/ai/post-reactions call
  const handlePublishPost = async (
    content: string,
    image?: string,
    options?: { asGossipGirl?: boolean; leakHeadline?: string },
  ) => {
    const liveState = gameStateRef.current ?? gameState;
    if (!liveState) return;
    const asGossipGirl = Boolean(options?.asGossipGirl);
    const gossipGirlChar = liveState.characters.find(
      (c) => c.id === 'hp-news-gossip-girl' || c.handle.toLowerCase() === '@gossipgirl',
    );
    const effectiveAsGossipGirl = asGossipGirl && Boolean(gossipGirlChar);
    const leakHeadline =
      options?.leakHeadline?.trim() || 'SPOTTED: Gossip Girl Exclusive Blast';

    // Only record PUBLIC posts into shared feed history (secret Gossip Girl blasts stay anonymous)
    if (!effectiveAsGossipGirl) {
      recordPlayerAction(`Published feed post: "${content.slice(0, 100)}"`);
    }

    const postId = `post-${Date.now()}`;
    const optimisticPost: FeedPost = {
      id: postId,
      authorId: effectiveAsGossipGirl && gossipGirlChar ? gossipGirlChar.id : liveState.player.id,
      content,
      image,
      isLeak: effectiveAsGossipGirl ? true : undefined,
      leakHeadline: effectiveAsGossipGirl ? leakHeadline : undefined,
      timestamp: 'Just now',
      dayNumber: liveState.dayNumber,
      likes: effectiveAsGossipGirl ? 42 : 1,
      isLikedByPlayer: false,
      comments: [],
    };

    // 0ms Optimistic UI insertion so the post lands on the feed instantaneously
    pushUndoSnapshot(effectiveAsGossipGirl ? 'Gossip Girl Blast' : 'Publish Post', liveState);
    pendingImmediateSyncRef.current = true;
    setGameState((prev) => {
      if (!prev) return prev;
      return applyQuestAction(
        {
          ...prev,
          player: {
            ...prev.player,
            galleryPhotos: prependPlayerGalleryPhoto(prev.player.galleryPhotos, image),
          },
          posts: [optimisticPost, ...prev.posts],
        },
        'post',
      );
    });
    setReplyingPostIds((prev) => (prev.includes(postId) ? prev : [...prev, postId]));

    if (effectiveAsGossipGirl) {
      pushToast(
        'Gossip Girl Blast Sent',
        'Published anonymously from @gossipgirl. Cast reactions are rolling in...',
        'positive',
      );
    }

    const currentAct = liveState.acts.find((a) => a.actNumber === liveState.currentActNumber);
    const prunedCast = pruneCastForAiContext({
      characters: liveState.characters,
      referenceText: [content, effectiveAsGossipGirl ? leakHeadline : ''].filter(Boolean).join(' '),
      maxAdditionalRelevant: 6,
      maxNewsAccounts: 3,
    }).map(stripCharacterForAi);
    const strippedPlayer = stripCharacterForAi(liveState.player);
    const snapshotUniverse = activeUniverse;
    const snapshotDay = liveState.dayNumber;
    const snapshotFollowers = liveState.player.followers;
    const snapshotGgFollowers = gossipGirlChar?.followers ?? 245000;
    const snapshotGgId = gossipGirlChar?.id;

    // Fetch single-pass Tier 1 reactions asynchronously without blocking the 0ms composer reset
    void (async () => {
      try {
        const res = await fetch('/api/ai/post-reactions', {
          method: 'POST',
          headers: getApiHeaders(),
          body: JSON.stringify({
            universeName: snapshotUniverse.name,
            universeSetting: snapshotUniverse.setting,
            player: strippedPlayer,
            postContent: content,
            hasImage: Boolean(image),
            characters: prunedCast,
            dayNumber: snapshotDay,
            postedAsGossipGirl: effectiveAsGossipGirl,
            gossipHeadline: effectiveAsGossipGirl ? leakHeadline : undefined,
            currentActTitle:
              liveState.gameMode === 'goal' && currentAct
                ? `Act ${currentAct.actNumber}: ${currentAct.title}`
                : undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not reach the AI engine.');
        }

        const followerDelta =
          typeof data.followerDelta === 'number'
            ? Math.max(85, Math.min(1850, data.followerDelta))
            : calculateRealisticFollowerGain({
                currentFollowers: effectiveAsGossipGirl ? snapshotGgFollowers : snapshotFollowers,
                isScandal: effectiveAsGossipGirl,
                engagementQuality: 0.72,
              });

        const resolvedComments: FeedPost['comments'] = (data.comments ?? []).slice(
          0,
          effectiveAsGossipGirl ? MAX_NEWS_AUTO_COMMENTS : MAX_STUDENT_AUTO_COMMENTS,
        );
        const resolvedLikes = effectiveAsGossipGirl
          ? Math.floor(420 + Math.random() * 880)
          : Math.floor(45 + followerDelta * 0.25);

        const extraLeakPost: FeedPost | null =
          !effectiveAsGossipGirl && data.newsLeak
            ? {
                id: `leak-${Date.now()}`,
                authorId: data.newsLeak.authorId,
                content: data.newsLeak.content,
                isLeak: true,
                leakHeadline: data.newsLeak.headline,
                timestamp: 'Just now',
                dayNumber: snapshotDay,
                likes: Math.floor(240 + Math.random() * 600),
                isLikedByPlayer: false,
                comments: (data.newsLeak.comments ?? []).slice(0, MAX_NEWS_AUTO_COMMENTS),
              }
            : null;

        let dmToastSenderName = '';
        let dmToastText = '';

        pendingImmediateSyncRef.current = true;
        setGameState((prev) => {
          if (!prev) return prev;
          const postStillExists = prev.posts.some((p) => p.id === postId);
          const updatedPosts = prev.posts.map((p) => {
            if (p.id !== postId) return p;
            // Preserve any player comments added while reactions were loading
            const existingIds = new Set(p.comments.map((c) => c.id));
            const mergedComments = [
              ...p.comments,
              ...resolvedComments.filter((c) => !existingIds.has(c.id)),
            ];
            return {
              ...p,
              likes: Math.max(p.likes, resolvedLikes),
              comments: mergedComments,
              followerDelta,
            };
          });
          const nextPosts =
            extraLeakPost && postStillExists ? [extraLeakPost, ...updatedPosts] : updatedPosts;

          const newNotifs: AppNotification[] = [];
          if (postStillExists && resolvedComments.length > 0) {
            newNotifs.push(
              makeNotification({
                category: effectiveAsGossipGirl ? 'leak' : 'reply',
                title: effectiveAsGossipGirl
                  ? `Gossip Girl Blast went viral (${resolvedComments.length} reactions)`
                  : `${resolvedComments.length} new replies on your post`,
                body: `"${resolvedComments[0].text}"`,
                dayNumber: prev.dayNumber,
                relatedCharacterId: resolvedComments[0].authorId,
                relatedPostId: postId,
              }),
            );
          }
          if (extraLeakPost && postStillExists) {
            newNotifs.push(
              makeNotification({
                category: 'leak',
                title: extraLeakPost.leakHeadline || 'Anonymous Wire Picked Up Your Post',
                body: extraLeakPost.content.slice(0, 140),
                dayNumber: prev.dayNumber,
                relatedCharacterId: extraLeakPost.authorId,
                relatedPostId: extraLeakPost.id,
              }),
            );
          }

          const proactiveDmSender =
            data.proactiveDm?.characterId && data.proactiveDm?.text
              ? prev.characters.find(
                  (c) => c.id === data.proactiveDm.characterId && !c.isBlocked && !c.isNewsAccount,
                )
              : undefined;

          let nextThreads = prev.dmThreads;
          if (proactiveDmSender) {
            dmToastSenderName = proactiveDmSender.name;
            dmToastText = data.proactiveDm.text;
            const dmMsg = {
              id: `post-dm-${Date.now()}-${proactiveDmSender.id}`,
              senderId: proactiveDmSender.id,
              text: data.proactiveDm.text,
              timestamp: 'Just now',
              isFromPlayer: false,
            };
            const hasThread = nextThreads.some((t) => t.characterId === proactiveDmSender.id);
            nextThreads = hasThread
              ? nextThreads.map((t) =>
                  t.characterId === proactiveDmSender.id
                    ? { ...t, unreadCount: t.unreadCount + 1, messages: [...t.messages, dmMsg] }
                    : t,
                )
              : [
                  { characterId: proactiveDmSender.id, unreadCount: 1, messages: [dmMsg] },
                  ...nextThreads,
                ];

            newNotifs.push(
              makeNotification({
                category: 'dm',
                title: `New DM from ${proactiveDmSender.name}`,
                body: data.proactiveDm.text,
                dayNumber: prev.dayNumber,
                relatedCharacterId: proactiveDmSender.id,
              }),
            );
          }

          const thoughtTimestamp = new Date().toISOString();
          const thoughtMap = new Map<string, string>();
          for (const tu of (data.thoughtUpdates ?? []) as Array<{
            characterId: string;
            thought: string;
          }>) {
            if (tu?.characterId && tu?.thought?.trim()) {
              thoughtMap.set(tu.characterId, tu.thought.trim());
            }
          }
          const relMap = new Map<string, number>();
          for (const rc of (data.relationshipChanges ?? []) as Array<{
            characterId: string;
            delta: number;
          }>) {
            const clamped = clampRelationshipPercentDelta(rc?.delta ?? 0);
            if (rc?.characterId && clamped !== 0) {
              relMap.set(rc.characterId, clamped);
            }
          }

          const nextCharacters = prev.characters.map((c) => {
            const isGgTarget = effectiveAsGossipGirl && Boolean(snapshotGgId) && c.id === snapshotGgId;
            const deltaPct = relMap.get(c.id);
            const thought = thoughtMap.get(c.id);
            const isProactiveDm = !effectiveAsGossipGirl && proactiveDmSender?.id === c.id;
            const shouldRecordPostMemory =
              !effectiveAsGossipGirl && !c.isNewsAccount && (Boolean(deltaPct) || isProactiveDm);
            if (!deltaPct && !thought && !isGgTarget && !shouldRecordPostMemory) return c;
            let nextScore = c.relationshipScore;
            if (deltaPct) {
              const applied = applyRelationshipPercentDelta(c.relationshipScore, deltaPct);
              nextScore = applied.nextScore;
              if (applied.appliedPercentDelta !== 0) {
                newNotifs.push(
                  makeNotification({
                    category: 'relationship',
                    title: `${c.name} ${applied.appliedPercentDelta > 0 ? `+${applied.appliedPercentDelta}%` : `${applied.appliedPercentDelta}%`} Friendship`,
                    body: `Reacted to ${effectiveAsGossipGirl ? 'the Gossip Girl blast' : 'your post'}. Friendship is now ${applied.nextPercent}%.`,
                    dayNumber: prev.dayNumber,
                    relatedCharacterId: c.id,
                    relatedPostId: postId,
                  }),
                );
              }
            }
            return {
              ...c,
              ...(isGgTarget ? { followers: c.followers + followerDelta } : {}),
              relationshipScore: nextScore,
              ...(thought ? { thoughtBubble: thought, thoughtUpdatedAt: thoughtTimestamp } : {}),
              ...(shouldRecordPostMemory
                ? {
                    recentMemory: appendRecentMemory(
                      c.recentMemory,
                      `Day ${prev.dayNumber} post: Reacted to your post "${content.slice(0, 68)}"`,
                    ),
                  }
                : {}),
            };
          });

          return {
            ...prev,
            player: {
              ...prev.player,
              followers: effectiveAsGossipGirl
                ? prev.player.followers
                : prev.player.followers + followerDelta,
              reputation: clampReputation(prev.player.reputation + (data.repDelta || 1)),
            },
            characters: nextCharacters,
            posts: nextPosts,
            dmThreads: nextThreads,
            notifications: [...newNotifs, ...prev.notifications].slice(0, 60),
          };
        });

        if (dmToastSenderName && dmToastText) {
          pushToast(`New DM from ${dmToastSenderName}`, dmToastText, 'neutral');
        }
      } catch (err) {
        pushToast(
          'Reactions Delayed',
          err instanceof Error ? err.message : 'Your post is live, but cast reactions could not load.',
          'warning',
        );
      } finally {
        setReplyingPostIds((prev) => prev.filter((id) => id !== postId));
      }
    })();
  };

  // Activity Scene Generator -> calls /api/ai/activity (Tier 3 narrative routing)
  const handleGenerateActivity = async (params: {
    attendeeIds: string[];
    timeSetting: string;
    prompt: string;
    mode?: 'player' | 'surprise';
    playerReaction?: string;
    playerAction?: string;
    playerDialogue?: string;
    revisionPrompt?: string;
    previousSummary?: string;
    previousSegments?: ActivitySegment[];
  }): Promise<ActivityDraft> => {
    if (!gameState) throw new Error('No active game.');
    const attendees = gameState.characters
      .filter((c) => params.attendeeIds.includes(c.id))
      .map(stripCharacterForAi);
    const newsAccounts = gameState.characters
      .filter((c) => c.isNewsAccount)
      .slice(0, 3)
      .map(stripCharacterForAi);
    const currentAct = gameState.acts.find((a) => a.actNumber === gameState.currentActNumber);
    const activityAwareness = buildCharacterFeedAwarenessContext({
      posts: gameState.posts,
      stories: gameState.stories,
      characters: gameState.characters,
      player: gameState.player,
      focusCharacterIds: params.attendeeIds,
      maxOwnPosts: 4,
      maxSharedInteractions: 3,
      maxCampusPosts: 3,
    });
    const recentPublicFeedContext = [
      ...activityAwareness.ownRecentPosts,
      ...activityAwareness.recentPublicInteractionsWithPlayer,
      ...activityAwareness.recentPublicCampusFeed,
    ].slice(0, 6);

    const res = await fetch('/api/ai/activity', {
      method: 'POST',
      headers: getApiHeaders(),
      body: JSON.stringify({
        universeName: activeUniverse.name,
        universeSetting: activeUniverse.setting,
        player: stripCharacterForAi(gameState.player),
        attendees,
        newsAccounts,
        timeSetting: params.timeSetting,
        prompt: params.prompt,
        mode: params.mode,
        playerReaction: params.playerReaction,
        playerAction: params.playerAction,
        playerDialogue: params.playerDialogue,
        revisionPrompt: params.revisionPrompt,
        previousSummary: params.previousSummary,
        previousSegments: params.previousSegments,
        recentPublicFeedContext,
        currentActTitle:
          gameState.gameMode === 'goal' && currentAct
            ? `Act ${currentAct.actNumber}: ${currentAct.title}`
            : undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Could not generate activity scene.');
    }

    const relDeltas: Record<string, number> = {};
    for (const item of data.relationshipChanges ?? []) {
      const clamped = clampRelationshipPercentDelta(item.delta);
      if (clamped !== 0) {
        relDeltas[item.characterId] = clamped;
      }
    }

    return {
      id: `act-${Date.now()}`,
      attendeeIds: params.attendeeIds,
      timeSetting: params.timeSetting,
      prompt: params.prompt.trim() || data.generatedPremise || data.summary || 'Surprise Encounter',
      segments: data.segments ?? [],
      summary: data.summary ?? '',
      repDelta: data.repDelta ?? 3,
      relationshipDeltas: relDeltas,
      thoughtUpdates: Array.isArray(data.thoughtUpdates) ? data.thoughtUpdates : [],
      leakHeadline: data.leakHeadline ?? 'BREAKING: Secret Campus Sighting',
      leakPostBody: data.leakPostBody ?? data.summary ?? '',
      leakAuthorId: data.leakAuthorId,
      leakComments: data.leakComments ?? [],
    };
  };

  // Finalizing Activity updates Reputation, Unified Friendship (+/-3% max), Attendee recentMemory & Activity History, and leaks ONLY through Anonymous News Accounts.
  // Note: NPC thought bubbles strictly come from public feed Posts and direct DMs (never mutated from private Activity scenes).
  const handleFinalizeActivity = (draft: ActivityDraft) => {
    pushUndoSnapshot(`Activity (${draft.timeSetting})`);
    pendingImmediateSyncRef.current = true;
    setGameState((prev) => {
      if (!prev) return prev;
      const newsAccounts = prev.characters.filter((c) => c.isNewsAccount);
      const leakAuthor =
        prev.characters.find((c) => c.id === draft.leakAuthorId) ??
        newsAccounts[0] ??
        prev.characters[0];

      const leakFollowerGain = calculateRealisticFollowerGain({
        currentFollowers: prev.player.followers,
        isScandal: true,
        engagementQuality: 0.78,
      });

      const leakPost: FeedPost = {
        id: `leak-act-${Date.now()}`,
        authorId: leakAuthor.id,
        isLeak: true,
        leakHeadline: draft.leakHeadline,
        content: draft.leakPostBody,
        leakSourceActivityId: draft.id,
        timestamp: 'Just now',
        dayNumber: prev.dayNumber,
        likes: Math.floor(420 + Math.random() * 900),
        isLikedByPlayer: false,
        followerDelta: leakFollowerGain,
        comments: (draft.leakComments ?? []).slice(0, MAX_NEWS_AUTO_COMMENTS),
      };

      const historyEntry: CompletedActivity = {
        id: draft.id,
        dayNumber: prev.dayNumber,
        timestamp: 'Just now',
        attendeeIds: draft.attendeeIds,
        timeSetting: draft.timeSetting,
        prompt: draft.prompt,
        segments: draft.segments,
        summary: draft.summary,
        repDelta: draft.repDelta,
        relationshipDeltas: draft.relationshipDeltas,
        leakHeadline: draft.leakHeadline,
        leakAuthorId: leakAuthor.id,
      };

      const attendeeIdSet = new Set(draft.attendeeIds);
      const shiftNotifs: AppNotification[] = [];
      const nextCharacters = prev.characters.map((c) => {
        const deltaPct = draft.relationshipDeltas[c.id];
        const attended = attendeeIdSet.has(c.id) && !c.isNewsAccount;
        if (!deltaPct && !attended) return c;
        let nextScore = c.relationshipScore;
        if (deltaPct) {
          const applied = applyRelationshipPercentDelta(c.relationshipScore, deltaPct);
          nextScore = applied.nextScore;
          if (applied.appliedPercentDelta !== 0) {
            shiftNotifs.push(
              makeNotification({
                category: 'relationship',
                title: `${c.name} ${applied.appliedPercentDelta > 0 ? `+${applied.appliedPercentDelta}%` : `${applied.appliedPercentDelta}%`} Friendship`,
                body: `Following "${draft.timeSetting}", your friendship with ${c.name} is now ${applied.nextPercent}%.`,
                dayNumber: prev.dayNumber,
                relatedCharacterId: c.id,
              }),
            );
          }
        }
        return {
          ...c,
          relationshipScore: nextScore,
          ...(attended
            ? {
                recentMemory: appendRecentMemory(
                  c.recentMemory,
                  `Day ${prev.dayNumber} (${draft.timeSetting}): ${draft.summary.slice(0, 88)}`,
                ),
              }
            : {}),
        };
      });

      const activityNotifs: AppNotification[] = [
        makeNotification({
          category: 'leak',
          title: draft.leakHeadline,
          body: `${leakAuthor.name} leaked your ${draft.timeSetting} scene to the timeline.`,
          dayNumber: prev.dayNumber,
          relatedCharacterId: leakAuthor.id,
          relatedPostId: leakPost.id,
        }),
        makeNotification({
          category: 'activity',
          title: `Scene Logged: ${draft.timeSetting}`,
          body: `Reputation ${draft.repDelta >= 0 ? `+${draft.repDelta}` : draft.repDelta}. Saved to Activities History.`,
          dayNumber: prev.dayNumber,
        }),
        ...shiftNotifs,
      ];

      const updated: GameState = {
        ...prev,
        player: {
          ...prev.player,
          followers: prev.player.followers + leakFollowerGain,
          reputation: clampReputation(prev.player.reputation + draft.repDelta),
        },
        characters: nextCharacters,
        posts: [leakPost, ...prev.posts],
        activityHistory: [historyEntry, ...prev.activityHistory],
        notifications: [...activityNotifs, ...prev.notifications].slice(0, 60),
        completedActivitiesCount: prev.completedActivitiesCount + 1,
      };
      return applyQuestAction(updated, 'activity');
    });

    pushToast(
      'Activity Finalized',
      'Reputation & Relationships updated, saved to Activities History, and Anonymous News broke the leak.',
      'positive',
    );
  };

  const handleToggleLike = (postId: string) => {
    const likedPost = gameState?.posts.find((p) => p.id === postId);
    if (likedPost && !likedPost.isLikedByPlayer) {
      const author = gameState?.characters.find((c) => c.id === likedPost.authorId);
      recordPlayerAction(
        `Liked post by ${author?.name ?? likedPost.authorId}: "${likedPost.content.slice(0, 70)}"`,
      );
    }
    setGameState((prev) => {
      if (!prev) return prev;
      let likedNow = false;
      const posts = prev.posts.map((p) => {
        if (p.id !== postId) return p;
        const nextLiked = !p.isLikedByPlayer;
        if (nextLiked) likedNow = true;
        return {
          ...p,
          isLikedByPlayer: nextLiked,
          likes: nextLiked ? p.likes + 1 : Math.max(0, p.likes - 1),
        };
      });
      const updated = { ...prev, posts };
      return likedNow ? applyQuestAction(updated, 'like') : updated;
    });
  };

  const handleReplyToPost = async (
    postId: string,
    text: string,
    replyToHandle?: string,
    image?: string,
    replyToCommentId?: string,
  ) => {
    const liveState = gameStateRef.current ?? gameState;
    const targetPost = liveState?.posts.find((p) => p.id === postId);
    const localPlayer = liveState?.player;
    const localChars = liveState?.characters;
    const localUniverse = activeUniverse;

    if (!targetPost || !localPlayer || !localChars) return;

    const playerCommentId = `cmt-player-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const playerComment = {
      id: playerCommentId,
      authorId: localPlayer.id,
      text,
      ...(image ? { image } : {}),
      timestamp: 'Just now',
      replyToCommentId,
      replyToHandle,
      likes: 1,
    };

    recordPlayerAction(
      `Commented${replyToHandle ? ` to ${replyToHandle}` : ''}${image ? ' [with photo]' : ''}: "${text.slice(0, 90)}"`,
    );

    pushUndoSnapshot('Comment Reply');
    pendingImmediateSyncRef.current = true;
    setGameState((prev) => {
      if (!prev) return prev;
      const posts = prev.posts.map((p) => {
        if (p.id !== postId) return p;
        return {
          ...p,
          comments: [...p.comments, playerComment],
        };
      });
      return applyQuestAction(
        {
          ...prev,
          player: {
            ...prev.player,
            galleryPhotos: prependPlayerGalleryPhoto(prev.player.galleryPhotos, image),
          },
          posts,
        },
        'reply',
      );
    });

    setReplyingPostIds((prev) => (prev.includes(postId) ? prev : [...prev, postId]));
    try {
      const currentAct = liveState.acts.find((a) => a.actNumber === liveState.currentActNumber);
      const windowedComments = buildThreadContextWindow(
        [...targetPost.comments, playerComment],
        playerCommentId,
        12,
      ).map((c) => ({
        ...c,
        image: c.image ? '[photo]' : undefined,
      }));
      const prunedThreadCast = pruneCastForAiContext({
        characters: localChars,
        participatingIds: [targetPost.authorId, ...windowedComments.map((c) => c.authorId)],
        referenceText: [targetPost.content, text, replyToHandle ?? ''].join(' '),
        maxAdditionalRelevant: 4,
        maxNewsAccounts: 2,
      }).map(stripCharacterForAi);

      const res = await fetch('/api/ai/thread-reply', {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({
          universeName: localUniverse.name,
          universeSetting: localUniverse.setting,
          player: stripCharacterForAi(localPlayer),
          postContent: targetPost.content,
          postAuthorId: targetPost.authorId,
          replyToHandle,
          replyToCommentId,
          playerCommentId,
          existingComments: windowedComments,
          playerCommentText: text,
          hasImage: Boolean(image),
          characters: prunedThreadCast,
          currentActTitle: currentAct ? `Act ${currentAct.actNumber}: ${currentAct.title}` : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(
          'Reply Engine Busy',
          data?.error || 'Cast replies could not load right now — try commenting again.',
          'warning',
        );
        return;
      }
      if (Array.isArray(data.comments) && data.comments.length > 0) {
        pendingImmediateSyncRef.current = true;
        const thoughtTimestamp = new Date().toISOString();
        const thoughtMap = new Map<string, string>();
        for (const tu of (data.thoughtUpdates ?? []) as Array<{ characterId: string; thought: string }>) {
          if (tu?.characterId && tu?.thought?.trim()) {
            thoughtMap.set(tu.characterId, tu.thought.trim());
          }
        }
        const relMap = new Map<string, number>();
        for (const rc of (data.relationshipChanges ?? []) as Array<{ characterId: string; delta: number }>) {
          const clamped = clampRelationshipPercentDelta(rc?.delta ?? 0);
          if (rc?.characterId && clamped !== 0) {
            relMap.set(rc.characterId, clamped);
          }
        }

        const chainedComments = (data.comments as FeedPost['comments']).map((c) =>
          c.replyToCommentId
            ? c
            : {
                ...c,
                replyToCommentId: playerCommentId,
                replyToHandle: c.replyToHandle || localPlayer.handle,
              },
        );

        setGameState((prev) => {
          if (!prev) return prev;
          let posts = prev.posts.map((p) => {
            if (p.id !== postId) return p;
            return {
              ...p,
              comments: [...p.comments, ...chainedComments],
            };
          });
          const shiftNotifs: AppNotification[] = [];

          if (data.gossipLeak?.headline && data.gossipLeak?.content) {
            const wire =
              prev.characters.find((c) => c.id === data.gossipLeak.authorId && c.isNewsAccount) ??
              prev.characters.find((c) => c.isNewsAccount && !c.isBlocked);
            if (wire) {
              const gossipPost: FeedPost = {
                id: `leak-cmt-${Date.now()}`,
                authorId: wire.id,
                isLeak: true,
                leakHeadline: data.gossipLeak.headline,
                content: data.gossipLeak.content,
                timestamp: 'Just now',
                dayNumber: prev.dayNumber,
                likes: Math.floor(180 + Math.random() * 520),
                isLikedByPlayer: false,
                comments: Array.isArray(data.gossipLeak.comments) ? data.gossipLeak.comments : [],
              };
              posts = [gossipPost, ...posts];
              shiftNotifs.push(
                makeNotification({
                  category: 'leak',
                  title: gossipPost.leakHeadline || `${wire.name} Gossip Update`,
                  body: gossipPost.content.slice(0, 140),
                  dayNumber: prev.dayNumber,
                  relatedCharacterId: wire.id,
                  relatedPostId: gossipPost.id,
                }),
              );
            }
          }

          const normalizedReplyHandle = replyToHandle?.trim().toLowerCase();
          const postAuthorId = targetPost.authorId;
          const characters = prev.characters.map((c) => {
            const deltaPct = relMap.get(c.id);
            const thought = thoughtMap.get(c.id);
            const wasDirectlyAddressed =
              !c.isNewsAccount &&
              (Boolean(deltaPct) ||
                c.id === postAuthorId ||
                (Boolean(normalizedReplyHandle) &&
                  c.handle.trim().toLowerCase() === normalizedReplyHandle));
            if (!deltaPct && !thought && !wasDirectlyAddressed) return c;
            let nextScore = c.relationshipScore;
            if (deltaPct) {
              const applied = applyRelationshipPercentDelta(c.relationshipScore, deltaPct);
              nextScore = applied.nextScore;
              if (applied.appliedPercentDelta !== 0) {
                shiftNotifs.push(
                  makeNotification({
                    category: 'relationship',
                    title: `${c.name} ${applied.appliedPercentDelta > 0 ? `+${applied.appliedPercentDelta}%` : `${applied.appliedPercentDelta}%`} Friendship`,
                    body: `Reacted to your comment. Friendship is now ${applied.nextPercent}%.`,
                    dayNumber: prev.dayNumber,
                    relatedCharacterId: c.id,
                    relatedPostId: postId,
                  }),
                );
              }
            }
            return {
              ...c,
              relationshipScore: nextScore,
              ...(thought ? { thoughtBubble: thought, thoughtUpdatedAt: thoughtTimestamp } : {}),
              ...(wasDirectlyAddressed
                ? {
                    recentMemory: appendRecentMemory(
                      c.recentMemory,
                      `Day ${prev.dayNumber} comments: You replied "${text.slice(0, 74)}"`,
                    ),
                  }
                : {}),
            };
          });
          return {
            ...prev,
            posts,
            characters,
            notifications: [...shiftNotifs, ...prev.notifications].slice(0, 60),
          };
        });
      }
    } catch (err) {
      pushToast(
        'Reply Engine Unavailable',
        err instanceof Error ? err.message : 'Could not fetch cast replies right now.',
        'warning',
      );
    } finally {
      setReplyingPostIds((prev) => prev.filter((id) => id !== postId));
    }
  };

  const handleShareStory = (image: string, caption: string) => {
    recordPlayerAction(`Shared story: "${caption.slice(0, 80)}"`);
    pushUndoSnapshot('Share Story');
    pendingImmediateSyncRef.current = true;
    setGameState((prev) => {
      if (!prev) return prev;
      const newStory = {
        id: `story-player-${Date.now()}`,
        authorId: prev.player.id,
        image,
        caption,
        timestamp: 'Just now',
        viewedByPlayer: true,
      };
      return applyQuestAction(
        {
          ...prev,
          player: {
            ...prev.player,
            galleryPhotos: prependPlayerGalleryPhoto(prev.player.galleryPhotos, image),
          },
          stories: [newStory, ...prev.stories],
        },
        'story',
      );
    });
    pushToast('Story Shared', 'Your Story is live on the campus bar.', 'positive');
  };

  const handleOpenStory = (storyId: string) => {
    setActiveStoryId(storyId);
    setGameState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        stories: prev.stories.map((s) =>
          s.id === storyId ? { ...s, viewedByPlayer: true } : s,
        ),
      };
    });
  };

  // Add a character into dmThreads on demand (DMs start empty until added or messaged)
  const handleAddDmContact = (characterId: string) => {
    setSelectedDmCharId(characterId);
    setGameState((prev) => {
      if (!prev) return prev;
      const exists = prev.dmThreads.some((t) => t.characterId === characterId);
      if (exists) {
        return {
          ...prev,
          dmThreads: prev.dmThreads.map((t) =>
            t.characterId === characterId ? { ...t, unreadCount: 0 } : t,
          ),
        };
      }
      return {
        ...prev,
        dmThreads: [{ characterId, unreadCount: 0, messages: [] }, ...prev.dmThreads],
      };
    });
  };

  const handleSendDm = async (characterId: string, text: string, image?: string) => {
    if (!gameState) return;
    const recipient = gameState.characters.find((c) => c.id === characterId);
    if (!recipient) return;
    if (recipient.isBlocked) {
      throw new Error(`You blocked ${recipient.name}. Unblock them to message.`);
    }

    const existingThread = gameState.dmThreads.find((t) => t.characterId === characterId);
    const playerMsg = {
      id: `dm-p-${Date.now()}`,
      senderId: gameState.player.id,
      text,
      ...(image ? { image } : {}),
      timestamp: 'Just now',
      isFromPlayer: true,
    };

    // Track direct DM timestamp strictly per character (NEVER push private DMs into global public recentPlayerActionsRef!)
    lastDmAtByCharRef.current[characterId] = new Date().toISOString();

    // Optimistically add player's message and add contact if not yet in dmThreads
    pushUndoSnapshot(`DM to ${recipient.name}`);
    pendingImmediateSyncRef.current = true;
    setGameState((prev) => {
      if (!prev) return prev;
      const exists = prev.dmThreads.some((t) => t.characterId === characterId);
      const dmThreads = exists
        ? prev.dmThreads.map((t) =>
            t.characterId === characterId
              ? { ...t, unreadCount: 0, messages: [...t.messages, playerMsg] }
              : t,
          )
        : [
            { characterId, unreadCount: 0, messages: [playerMsg] },
            ...prev.dmThreads,
          ];
      return applyQuestAction(
        {
          ...prev,
          player: {
            ...prev.player,
            galleryPhotos: prependPlayerGalleryPhoto(prev.player.galleryPhotos, image),
          },
          dmThreads,
        },
        'dm',
      );
    });

    const currentAct = gameState.acts.find((a) => a.actNumber === gameState.currentActNumber);
    const prunedDmHistory = (existingThread?.messages ?? []).slice(-8).map((m) => ({
      ...m,
      image: m.image ? '[photo]' : undefined,
    }));
    const dmFeedContext = buildCharacterFeedAwarenessContext({
      posts: gameState.posts,
      stories: gameState.stories,
      characters: gameState.characters,
      player: gameState.player,
      focusCharacterIds: [recipient.id],
      maxOwnPosts: 5,
      maxSharedInteractions: 4,
      maxCampusPosts: 4,
    });
    const res = await fetch('/api/ai/dm', {
      method: 'POST',
      headers: getApiHeaders(),
      body: JSON.stringify({
        universeName: activeUniverse.name,
        player: stripCharacterForAi(gameState.player),
        recipient: stripCharacterForAi(recipient),
        history: prunedDmHistory,
        userMessage: text,
        hasImage: Boolean(image),
        feedContext: dmFeedContext,
        currentActTitle:
          gameState.gameMode === 'goal' && currentAct
            ? `Act ${currentAct.actNumber}: ${currentAct.title}`
            : undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Could not reach AI engine for DM reply.');
    }

    const npcMsg = {
      id: `dm-n-${Date.now()}`,
      senderId: recipient.id,
      text: data.replyText,
      timestamp: 'Just now',
      isFromPlayer: false,
    };

    pendingImmediateSyncRef.current = true;
    const thoughtTimestamp = new Date().toISOString();
    const nextThought = typeof data.thoughtBubble === 'string' ? data.thoughtBubble.trim() : '';

    setGameState((prev) => {
      if (!prev) return prev;
      const dmThreads = prev.dmThreads.map((t) =>
        t.characterId === characterId
          ? { ...t, messages: [...t.messages, npcMsg] }
          : t,
      );
      const rawPctDelta = clampRelationshipPercentDelta(data.relationshipDelta ?? 0);
      const dmMemoryNote = `Day ${prev.dayNumber} DM: You sent "${text.slice(0, 48)}" — they replied "${String(data.replyText ?? '').slice(0, 52)}"`;
      const characters = prev.characters.map((c) => {
        if (c.id !== characterId) return c;
        const applied = applyRelationshipPercentDelta(c.relationshipScore, rawPctDelta);
        return {
          ...c,
          relationshipScore: applied.nextScore,
          recentMemory: appendRecentMemory(c.recentMemory, dmMemoryNote),
          ...(nextThought ? { thoughtBubble: nextThought, thoughtUpdatedAt: thoughtTimestamp } : {}),
        };
      });
      const newNotifs: AppNotification[] = [
        makeNotification({
          category: 'dm',
          title: `DM from ${recipient.name}`,
          body: data.replyText,
          dayNumber: prev.dayNumber,
          relatedCharacterId: recipient.id,
        }),
      ];

      return {
        ...prev,
        dmThreads,
        characters,
        notifications: [...newNotifs, ...prev.notifications].slice(0, 60),
      };
    });
  };

  // Live Autonomous Pulse -> NPCs post unprompted & debate existing posts / news wires
  const handleSimulateLivePulse = async () => {
    if (!gameState || isPulsingLive) return;
    setIsPulsingLive(true);
    try {
      const recentPostsSummary = gameState.posts
        .slice(0, 6)
        .map((p, idx) => {
          const author =
            p.authorId === gameState.player.id
              ? gameState.player
              : gameState.characters.find((c) => c.id === p.authorId);
          return `[${idx}] ${author?.name ?? p.authorId}: "${p.content.slice(0, 140)}"`;
        })
        .join('\n');

      const currentAct = gameState.acts.find((a) => a.actNumber === gameState.currentActNumber);
      const prunedPulseCast = pruneCastForAiContext({
        characters: gameState.characters,
        participatingIds: gameState.posts.slice(0, 6).map((p) => p.authorId),
        referenceText: recentPostsSummary,
        maxAdditionalRelevant: 6,
        maxNewsAccounts: 3,
      }).map(stripCharacterForAi);

      const res = await fetch('/api/ai/autonomous-pulse', {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({
          universeName: activeUniverse.name,
          universeSetting: activeUniverse.setting,
          dayNumber: gameState.dayNumber,
          player: stripCharacterForAi(gameState.player),
          characters: prunedPulseCast,
          recentPostsSummary,
          recentPlayerActions: recentPlayerActionsRef.current.slice(0, 6),
          currentActTitle:
            gameState.gameMode === 'goal' && currentAct
              ? `Act ${currentAct.actNumber}: ${currentAct.title}`
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not simulate live pulse.');
      }

      const newPosts: FeedPost[] = (data.newPosts ?? []).map(
        (
          p: {
            authorId: string;
            content: string;
            isLeak: boolean;
            leakHeadline?: string;
            comments: Array<{ authorId: string; text: string; replyToIndex?: number }>;
          },
          pIdx: number,
        ) => {
          const comments: FeedPost['comments'] = [];
          for (let cIdx = 0; cIdx < (p.comments ?? []).length; cIdx++) {
            const rawC = p.comments[cIdx];
            const candidateTarget =
              typeof rawC.replyToIndex === 'number' &&
              rawC.replyToIndex >= 0 &&
              rawC.replyToIndex < comments.length
                ? comments[rawC.replyToIndex]
                : undefined;
            const target =
              candidateTarget && candidateTarget.authorId !== rawC.authorId
                ? candidateTarget
                : undefined;
            const targetAuthor = target
              ? gameState.characters.find((c) => c.id === target.authorId)
              : undefined;
            const replyHandle = normalizeHandle(targetAuthor?.handle);
            const cleanText = sanitizeAiCommentText(rawC.text, replyHandle);
            if (!cleanText) continue;
            comments.push({
              id: `pulse-cmt-${Date.now()}-${pIdx}-${cIdx}`,
              authorId: rawC.authorId,
              text: cleanText,
              timestamp: 'Just now',
              replyToCommentId: target?.id,
              replyToHandle: replyHandle,
              likes: Math.floor(18 + Math.random() * 140),
            });
          }

          const authorChar = gameState.characters.find((c) => c.id === p.authorId);
          const maxComments =
            Boolean(authorChar?.isNewsAccount) || Boolean(p.isLeak)
              ? MAX_NEWS_AUTO_COMMENTS
              : MAX_STUDENT_AUTO_COMMENTS;

          return {
            id: `pulse-post-${Date.now()}-${pIdx}`,
            authorId: p.authorId,
            content: p.content,
            isLeak: Boolean(p.isLeak),
            leakHeadline: p.leakHeadline,
            timestamp: 'Just now',
            dayNumber: gameState.dayNumber,
            likes: Math.floor(140 + Math.random() * 880),
            isLikedByPlayer: false,
            comments: comments.slice(0, maxComments),
          };
        },
      );

      const pulseStoryAuthor = data.story?.authorId
        ? gameState.characters.find(
            (c) => c.id === data.story.authorId && !c.isBlocked && !c.isNewsAccount,
          )
        : undefined;
      const pulseStory =
        pulseStoryAuthor && data.story?.image
          ? {
              id: `pulse-story-${Date.now()}`,
              authorId: pulseStoryAuthor.id,
              image: data.story.image,
              caption: data.story.caption || 'Live campus update.',
              timestamp: 'Just now',
              viewedByPlayer: false,
            }
          : null;

      const incomingPulseDms: Array<{ sender: Character; text: string }> = (
        data.unpromptedDms ?? []
      )
        .map((d: { characterId: string; text: string }) => {
          const sender = gameState.characters.find(
            (c) => c.id === d.characterId && !c.isBlocked && !c.isNewsAccount,
          );
          return sender && d.text ? { sender, text: d.text } : null;
        })
        .filter(
          (item: { sender: Character; text: string } | null): item is { sender: Character; text: string } =>
            Boolean(item),
        );

      pushUndoSnapshot('Live Pulse');
      setGameState((prev) => {
        if (!prev) return prev;
        const updatedExisting = prev.posts.map((post, idx) => {
          const extra = (data.reactionsToExistingPosts ?? []).filter(
            (r: { postIndex: number }) => r.postIndex === idx,
          );
          if (extra.length === 0) return post;
          const postAuthor = prev.characters.find((c) => c.id === post.authorId);
          const isNewsPost = Boolean(postAuthor?.isNewsAccount) || Boolean(post.isLeak);
          const nextComments = [...post.comments];
          for (let rIdx = 0; rIdx < extra.length; rIdx++) {
            const r = extra[rIdx] as { authorId: string; text: string };
            if (
              !canAddAutonomousComment(
                { comments: nextComments },
                isNewsPost,
                prev.player.id,
              )
            ) {
              break;
            }
            nextComments.push({
              id: `pulse-react-${Date.now()}-${idx}-${rIdx}`,
              authorId: r.authorId,
              text: r.text,
              timestamp: 'Just now',
              likes: Math.floor(10 + Math.random() * 90),
            });
          }
          if (nextComments.length === post.comments.length) return post;
          return {
            ...post,
            comments: nextComments,
          };
        });

        let nextThreads = [...prev.dmThreads];
        const dmNotifs: AppNotification[] = [];
        for (const dm of incomingPulseDms) {
          const msg = {
            id: `pulse-dm-${Date.now()}-${dm.sender.id}`,
            senderId: dm.sender.id,
            text: dm.text,
            timestamp: 'Just now',
            isFromPlayer: false,
          };
          const exists = nextThreads.some((t) => t.characterId === dm.sender.id);
          nextThreads = exists
            ? nextThreads.map((t) =>
                t.characterId === dm.sender.id
                  ? { ...t, unreadCount: t.unreadCount + 1, messages: [...t.messages, msg] }
                  : t,
              )
            : [{ characterId: dm.sender.id, unreadCount: 1, messages: [msg] }, ...nextThreads];

          dmNotifs.push(
            makeNotification({
              category: 'dm',
              title: `New DM from ${dm.sender.name}`,
              body: dm.text,
              dayNumber: prev.dayNumber,
              relatedCharacterId: dm.sender.id,
            }),
          );
        }

        const pulseNotifs: AppNotification[] = newPosts.map((np) => {
          const author = prev.characters.find((c) => c.id === np.authorId);
          return makeNotification({
            category: np.isLeak ? 'leak' : 'reply',
            title: np.isLeak
              ? np.leakHeadline || 'Breaking Wire Update'
              : `${author?.name ?? 'Cast Member'} posted`,
            body: np.content.slice(0, 140),
            dayNumber: prev.dayNumber,
            relatedCharacterId: np.authorId,
            relatedPostId: np.id,
          });
        });

        return {
          ...prev,
          posts: [...newPosts, ...updatedExisting],
          stories: pulseStory ? [pulseStory, ...prev.stories] : prev.stories,
          dmThreads: nextThreads,
          notifications: [...dmNotifs, ...pulseNotifs, ...prev.notifications].slice(0, 60),
        };
      });

      if (incomingPulseDms.length > 0) {
        pushToast(
          `New DM from ${incomingPulseDms[0].sender.name}`,
          incomingPulseDms[0].text,
          'neutral',
        );
      } else {
        pushToast(
          'Live Pulse Active',
          `${newPosts.length} autonomous posts and live replies just landed on the feed.`,
          'positive',
        );
      }
    } catch (err) {
      pushToast(
        'Live Pulse Failed',
        err instanceof Error ? err.message : 'AI engine unavailable.',
        'warning',
      );
    } finally {
      setIsPulsingLive(false);
    }
  };

  const handleNextDay = async () => {
    if (!gameState || isAdvancingDay) return;
    setIsAdvancingDay(true);
    const nextDay = gameState.dayNumber + 1;
    const currentAct = gameState.acts.find((a) => a.actNumber === gameState.currentActNumber);

    try {
      const prunedNextDayCast = pruneCastForAiContext({
        characters: gameState.characters,
        participatingIds: gameState.posts.slice(0, 6).map((p) => p.authorId),
        referenceText: recentPlayerActionsRef.current.slice(0, 6).join(' '),
        maxAdditionalRelevant: 8,
        maxNewsAccounts: 3,
      }).map(stripCharacterForAi);
      const res = await fetch('/api/ai/next-day', {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({
          universeName: activeUniverse.name,
          universeSetting: activeUniverse.setting,
          dayNumber: nextDay,
          player: stripCharacterForAi(gameState.player),
          characters: prunedNextDayCast,
          recentPlayerActions: recentPlayerActionsRef.current.slice(0, 6),
          currentActTitle:
            gameState.gameMode === 'goal' && currentAct
              ? `Act ${currentAct.actNumber}: ${currentAct.title}`
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not advance day.');
      }

      const generatedPosts: FeedPost[] = (data.posts ?? []).map(
        (
          p: {
            authorId: string;
            content: string;
            isLeak: boolean;
            leakHeadline?: string;
            comments: Array<{ authorId: string; text: string; replyToIndex?: number }>;
          },
          pIdx: number,
        ) => {
          const comments: FeedPost['comments'] = [];
          for (let cIdx = 0; cIdx < (p.comments ?? []).length; cIdx++) {
            const rawC = p.comments[cIdx];
            const candidateTarget =
              typeof rawC.replyToIndex === 'number' &&
              rawC.replyToIndex >= 0 &&
              rawC.replyToIndex < comments.length
                ? comments[rawC.replyToIndex]
                : undefined;
            const target =
              candidateTarget && candidateTarget.authorId !== rawC.authorId
                ? candidateTarget
                : undefined;
            const targetAuthor = target
              ? gameState.characters.find((c) => c.id === target.authorId)
              : undefined;
            const replyHandle = normalizeHandle(targetAuthor?.handle);
            const cleanText = sanitizeAiCommentText(rawC.text, replyHandle);
            if (!cleanText) continue;
            comments.push({
              id: `nd-cmt-${Date.now()}-${pIdx}-${cIdx}`,
              authorId: rawC.authorId,
              text: cleanText,
              timestamp: 'Just now',
              replyToCommentId: target?.id,
              replyToHandle: replyHandle,
              likes: Math.floor(15 + Math.random() * 190),
            });
          }

          const authorChar = gameState.characters.find((c) => c.id === p.authorId);
          const maxComments =
            Boolean(authorChar?.isNewsAccount) || Boolean(p.isLeak)
              ? MAX_NEWS_AUTO_COMMENTS
              : MAX_STUDENT_AUTO_COMMENTS;

          return {
            id: `nd-post-${Date.now()}-${pIdx}`,
            authorId: p.authorId,
            content: p.content,
            isLeak: p.isLeak,
            leakHeadline: p.leakHeadline,
            timestamp: 'Just now',
            dayNumber: nextDay,
            likes: Math.floor(180 + Math.random() * 1100),
            isLikedByPlayer: false,
            comments: comments.slice(0, maxComments),
          };
        },
      );

      const storyAuthor = gameState.characters.find((c) => c.id === data.story?.authorId);
      const nextStory = storyAuthor
        ? {
            id: `nd-story-${Date.now()}`,
            authorId: storyAuthor.id,
            image:
              data.story?.image ||
              activeUniverse.storyPresets[0]?.image ||
              'https://i.pinimg.com/736x/f5/37/64/f537641d4ef73df08eefb55aaad6fede.jpg',
            caption: data.story.caption,
            timestamp: 'Just now',
            viewedByPlayer: false,
          }
        : null;

      const incomingDms: Array<{ sender: Character; text: string }> = (
        data.unpromptedDms ?? []
      )
        .map((d: { characterId: string; text: string }) => {
          const sender = gameState.characters.find(
            (c) => c.id === d.characterId && !c.isBlocked && !c.isNewsAccount,
          );
          return sender && d.text ? { sender, text: d.text } : null;
        })
        .filter((item: { sender: Character; text: string } | null): item is { sender: Character; text: string } =>
          Boolean(item),
        );

      pushUndoSnapshot(`Advance to Day ${nextDay}`);
      setGameState((prev) => {
        if (!prev) return prev;
        let nextThreads = [...prev.dmThreads];
        const dayNotifs: AppNotification[] = [];

        for (const dm of incomingDms) {
          const msg = {
            id: `nd-dm-${Date.now()}-${dm.sender.id}`,
            senderId: dm.sender.id,
            text: dm.text,
            timestamp: 'Just now',
            isFromPlayer: false,
          };
          const exists = nextThreads.some((t) => t.characterId === dm.sender.id);
          nextThreads = exists
            ? nextThreads.map((t) =>
                t.characterId === dm.sender.id
                  ? { ...t, unreadCount: t.unreadCount + 1, messages: [...t.messages, msg] }
                  : t,
              )
            : [{ characterId: dm.sender.id, unreadCount: 1, messages: [msg] }, ...nextThreads];

          dayNotifs.push(
            makeNotification({
              category: 'dm',
              title: `New DM from ${dm.sender.name}`,
              body: dm.text,
              dayNumber: nextDay,
              relatedCharacterId: dm.sender.id,
            }),
          );
        }

        for (const gp of generatedPosts) {
          if (gp.isLeak) {
            const author = prev.characters.find((c) => c.id === gp.authorId);
            dayNotifs.push(
              makeNotification({
                category: 'leak',
                title: gp.leakHeadline || `${author?.name ?? 'News Wire'} Leak`,
                body: gp.content.slice(0, 140),
                dayNumber: nextDay,
                relatedCharacterId: gp.authorId,
                relatedPostId: gp.id,
              }),
            );
          }
        }

        return {
          ...prev,
          dayNumber: nextDay,
          posts: [...generatedPosts, ...prev.posts],
          stories: nextStory ? [nextStory, ...prev.stories] : prev.stories,
          dmThreads: nextThreads,
          notifications: [...dayNotifs, ...prev.notifications].slice(0, 60),
        };
      });

      if (incomingDms.length > 0) {
        pushToast(
          `Day ${nextDay} · New DM from ${incomingDms[0].sender.name}`,
          incomingDms[0].text,
          'neutral',
        );
      } else {
        pushToast(`Day ${nextDay}`, 'New autonomous posts and stories hit the feed.', 'neutral');
      }
    } catch (err) {
      pushToast(
        'Could not advance day',
        err instanceof Error ? err.message : 'AI engine unavailable.',
        'warning',
      );
    } finally {
      setIsAdvancingDay(false);
    }
  };

  const refreshCharacterThought = useCallback(
    async (characterId: string) => {
      const currentState = gameStateRef.current;
      if (!currentState) return;
      const target = currentState.characters.find(
        (c) => c.id === characterId && !c.isNewsAccount && !c.isPlayer,
      );
      if (!target) return;

      setRefreshingThoughtCharId(characterId);
      try {
        // STRICT KNOWLEDGE ISOLATION: Thought bubbles ONLY see:
        // (1) Direct DMs strictly between the player and THIS character, and
        // (2) Public feed posts/comments visible to everyone on campus.
        // Never include other NPCs' DMs, secret anonymous posts, or private off-feed Activities.
        const dmThread = currentState.dmThreads.find((t) => t.characterId === characterId);
        const recentDmLines = (dmThread?.messages ?? [])
          .slice(-6)
          .map((m) => `${m.isFromPlayer ? currentState.player.name : target.name}: ${m.text}`);
        const recentConversationSummary = recentDmLines.join('\n');

        const publicPosts = currentState.posts
          .filter((p) => p.authorId === currentState.player.id)
          .slice(0, 4)
          .map((p) => `Public post by ${currentState.player.name}: "${p.content.slice(0, 90)}"`);
        const publicFeedActions = recentPlayerActionsRef.current.filter(
          (entry) =>
            !entry.startsWith('Sent DM') &&
            !entry.startsWith('Activity (') &&
            !entry.startsWith('Secretly posted'),
        );
        const recentPlayerActions =
          publicFeedActions.length > 0 ? publicFeedActions : publicPosts;

        const currentAct = currentState.acts.find(
          (a) => a.actNumber === currentState.currentActNumber,
        );

        const thoughtAwareness = buildCharacterFeedAwarenessContext({
          posts: currentState.posts,
          stories: currentState.stories,
          characters: currentState.characters,
          player: currentState.player,
          focusCharacterIds: [target.id],
          maxOwnPosts: 3,
          maxSharedInteractions: 3,
          maxCampusPosts: 3,
        });
        const res = await fetch('/api/ai/thought', {
          method: 'POST',
          headers: getApiHeaders(),
          body: JSON.stringify({
            universeName: activeUniverse.name,
            universeSetting: activeUniverse.setting,
            player: stripCharacterForAi(currentState.player),
            character: stripCharacterForAi(target),
            recentPlayerActions:
              recentPlayerActions.length > 0
                ? recentPlayerActions
                : thoughtAwareness.recentPublicCampusFeed,
            ownRecentPosts: thoughtAwareness.ownRecentPosts,
            recentConversationSummary: recentConversationSummary || undefined,
            dayNumber: currentState.dayNumber,
            currentActTitle:
              currentState.gameMode === 'goal' && currentAct
                ? `Act ${currentAct.actNumber}: ${currentAct.title}`
                : undefined,
          }),
        });
        const data = await res.json();
        if (res.ok && typeof data.thought === 'string' && data.thought.trim()) {
          const thought = data.thought.trim();
          const nowIso = new Date().toISOString();
          setGameState((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              characters: prev.characters.map((c) =>
                c.id === characterId
                  ? { ...c, thoughtBubble: thought, thoughtUpdatedAt: nowIso }
                  : c,
              ),
            };
          });
        }
      } catch {
        // Graceful fallback leaves existing/default thought intact
      } finally {
        setRefreshingThoughtCharId((curr) => (curr === characterId ? null : curr));
      }
    },
    [activeUniverse.name, activeUniverse.setting],
  );

  const handleOpenAccount = useCallback(
    (charId: string) => {
      setAccountModalId(charId);
      const currentState = gameStateRef.current;
      if (!currentState || charId === currentState.player.id || charId === 'player') return;
      const target = currentState.characters.find((c) => c.id === charId);
      if (!target || target.isNewsAccount || target.isBlocked) return;

      const needsInitialThought = !target.thoughtBubble;
      const lastDirectDmAt = lastDmAtByCharRef.current[charId] ?? '';
      const latestRelevantAt =
        [lastPlayerActionAtRef.current, lastDirectDmAt].filter(Boolean).sort().pop() ?? '';
      const hasNewRelevantActivity = Boolean(
        latestRelevantAt && (!target.thoughtUpdatedAt || target.thoughtUpdatedAt < latestRelevantAt),
      );
      if (needsInitialThought || hasNewRelevantActivity) {
        void refreshCharacterThought(charId);
      }
    },
    [refreshCharacterThought],
  );

  const handleUpdateCharacter = (updated: Character) => {
    pushUndoSnapshot(`Edit ${updated.name}`);
    pendingImmediateSyncRef.current = true;
    hasDirtyLocalChangesRef.current = true;
    const nowIso = new Date().toISOString();

    // Immediately record any customized NPC avatar / gallery photo into the shared Universe registry
    const currentGs = gameStateRef.current;
    if (currentGs && !updated.isPlayer && updated.id !== currentGs.player.id) {
      const universeId = currentGs.activeUniverseId || 'default';
      const prevReg = readStoredUniverseMedia();
      const nextAvatars = { ...(prevReg.npcAvatarsByUniverse[universeId] ?? {}) };
      if (isCustomMediaUrl(updated.avatar)) {
        nextAvatars[updated.id] = updated.avatar.trim();
        if (updated.handle) {
          nextAvatars[`handle:${updated.handle.trim().toLowerCase()}`] = updated.avatar.trim();
        }
      }
      const nextGalleries = { ...(prevReg.npcGalleriesByUniverse[universeId] ?? {}) };
      if (Array.isArray(updated.galleryPhotos) && updated.galleryPhotos.length > 0) {
        nextGalleries[updated.id] = updated.galleryPhotos.filter((u) => isCustomMediaUrl(u));
      }
      persistUniverseMediaRegistry({
        ...prevReg,
        npcAvatarsByUniverse: {
          ...prevReg.npcAvatarsByUniverse,
          [universeId]: nextAvatars,
        },
        npcGalleriesByUniverse: {
          ...prevReg.npcGalleriesByUniverse,
          [universeId]: nextGalleries,
        },
        updatedAt: nowIso,
      });
    }

    setGameState((prev) => {
      if (!prev) return prev;
      if (updated.id === prev.player.id || updated.isPlayer) {
        return {
          ...prev,
          player: { ...updated, isPlayer: true },
          updatedAt: nowIso,
        };
      }
      return {
        ...prev,
        characters: prev.characters.map((c) => (c.id === updated.id ? updated : c)),
        updatedAt: nowIso,
      };
    });
  };

  const handleToggleBlockCharacter = (characterId: string) => {
    const target = gameState?.characters.find((c) => c.id === characterId);
    if (!target) return;
    const willBlock = !target.isBlocked;

    pushUndoSnapshot(`${willBlock ? 'Block' : 'Unblock'} ${target.name}`);
    pendingImmediateSyncRef.current = true;
    hasDirtyLocalChangesRef.current = true;
    const nowIso = new Date().toISOString();
    setGameState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        characters: prev.characters.map((c) =>
          c.id === characterId ? { ...c, isBlocked: willBlock } : c,
        ),
        dmThreads: willBlock
          ? prev.dmThreads.map((t) =>
              t.characterId === characterId ? { ...t, unreadCount: 0 } : t,
            )
          : prev.dmThreads,
        updatedAt: nowIso,
      };
    });

    pushToast(
      willBlock ? `Blocked ${target.name}` : `Unblocked ${target.name}`,
      willBlock
        ? 'Their posts, replies, and DMs are hidden until you unblock them.'
        : 'They can interact with you on the feed and in DMs again.',
      willBlock ? 'warning' : 'positive',
    );
  };

  const handleDeleteCharacter = (characterId: string) => {
    const target = gameState?.characters.find((c) => c.id === characterId);
    if (!target) return;

    pushUndoSnapshot(`Delete ${target.name}`);
    pendingImmediateSyncRef.current = true;
    hasDirtyLocalChangesRef.current = true;
    const nowIso = new Date().toISOString();
    setGameState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        characters: prev.characters.filter((c) => c.id !== characterId),
        dmThreads: prev.dmThreads.filter((t) => t.characterId !== characterId),
        stories: prev.stories.filter((s) => s.authorId !== characterId),
        updatedAt: nowIso,
      };
    });

    if (accountModalId === characterId) {
      setAccountModalId(null);
    }
    if (selectedDmCharId === characterId) {
      setSelectedDmCharId(null);
    }

    pushToast(
      'Character Deleted',
      `${target.name} was removed from ${activeUniverse.name}.`,
      'warning',
      {
        label: 'Undo',
        onAction: handleUndoMove,
      },
    );
  };

  const handleAddCharacter = (newChar: Character) => {
    pushUndoSnapshot(`Add ${newChar.name}`);
    pendingImmediateSyncRef.current = true;
    hasDirtyLocalChangesRef.current = true;
    const nowIso = new Date().toISOString();
    setGameState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        characters: [newChar, ...prev.characters],
        updatedAt: nowIso,
      };
    });
    pushToast('Character Added', `${newChar.name} joined ${activeUniverse.name}.`, 'positive');
  };

  const handleSelectDmThread = (characterId: string | null) => {
    setSelectedDmCharId(characterId);
    if (!characterId) return;
    setGameState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        dmThreads: prev.dmThreads.map((t) =>
          t.characterId === characterId ? { ...t, unreadCount: 0 } : t,
        ),
      };
    });
  };

  const handleMarkAllNotificationsRead = () => {
    setGameState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, read: true })),
      };
    });
  };

  const handleSelectNotification = (notif: AppNotification) => {
    setGameState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === notif.id ? { ...n, read: true } : n,
        ),
      };
    });

    if (notif.category === 'dm' && notif.relatedCharacterId) {
      const stillExists = gameState?.characters.some((c) => c.id === notif.relatedCharacterId);
      if (stillExists) {
        handleAddDmContact(notif.relatedCharacterId);
        setActiveTab('dms');
      }
    } else if (notif.category === 'activity') {
      setActiveTab('activities');
    } else if (notif.category === 'act') {
      setActiveTab('story');
    } else if (notif.category === 'relationship' && notif.relatedCharacterId) {
      const stillExists = gameState?.characters.some((c) => c.id === notif.relatedCharacterId);
      if (stillExists) handleOpenAccount(notif.relatedCharacterId);
    } else {
      setActiveTab('feed');
    }
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0C0A09] text-sm font-medium text-[#A89B8E]">
        Loading STATUS: PULSE...
      </div>
    );
  }

  if (!gameState) {
    return (
      <>
        <StartScreen
          universes={allUniverses}
          savedRun={savedRun}
          onContinueSaved={() => savedRun && setGameState(savedRun)}
          onStartNewGame={handleStartNewGame}
          onOpenCreateUniverse={() => setCreateUniverseOpen(true)}
          profilesCount={effectiveProfileStore.profiles.length}
          onOpenProfiles={() => setProfileSwitcherOpen(true)}
          googleClientId={googleClientId}
          googleUser={googleUser}
          driveSyncStatus={driveSyncStatus}
          isGoogleAuthLoading={isGoogleAuthLoading}
          googleAuthNotice={googleAuthNotice}
          onSignInGoogle={handleSignInGoogle}
          onSignOutGoogle={handleSignOutGoogle}
        />
        {profileSwitcherOpen && (
          <ProfileSwitcherModal
            profiles={effectiveProfileStore.profiles}
            activeProfileId={effectiveProfileStore.activeProfileId}
            universes={allUniverses}
            inActiveGame={false}
            googleClientId={googleClientId}
            googleUser={googleUser}
            driveSyncStatus={driveSyncStatus}
            onClose={() => setProfileSwitcherOpen(false)}
            onSwitchProfile={handleSwitchProfile}
            onRenameProfile={handleRenameProfile}
            onDeleteProfile={handleDeleteProfile}
            onCreateNewProfile={handleCreateNewProfileFlow}
            onSignInGoogle={handleSignInGoogle}
            onSyncNow={handleManualSyncNow}
            onSignOutGoogle={handleSignOutGoogle}
          />
        )}
        {createUniverseOpen && (
          <CreateUniverseModal
            onClose={() => setCreateUniverseOpen(false)}
            onCreateUniverse={handleCreateUniverse}
          />
        )}
        {toasts.length > 0 && (
          <div
            aria-live="polite"
            className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:right-4 z-50 flex sm:w-full sm:max-w-sm flex-col gap-2"
          >
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-xl ${
                  t.tone === 'warning'
                    ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
                    : t.tone === 'positive'
                      ? 'border-emerald-500/40 bg-emerald-950/90 text-white'
                      : 'border-white/[0.14] bg-zinc-900/95 text-white'
                }`}
              >
                <p className="text-xs font-bold">{t.title}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-zinc-300">{t.detail}</p>
                {t.actionLabel && t.onAction && (
                  <button
                    type="button"
                    onClick={t.onAction}
                    className="mt-2 inline-flex items-center rounded-full bg-white px-3 py-1 text-[11px] font-bold text-black hover:bg-zinc-200"
                  >
                    {t.actionLabel}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </>
    );
  }

  const unreadDmCount = gameState.dmThreads.reduce((sum, t) => sum + t.unreadCount, 0);
  const unreadAlertsCount = gameState.notifications.filter((n) => !n.read).length;
  const currentAct = gameState.acts.find((a) => a.actNumber === gameState.currentActNumber);
  const accountModalCharacter = accountModalId
    ? accountModalId === gameState.player.id || accountModalId === 'player'
      ? gameState.player
      : gameState.characters.find((c) => c.id === accountModalId) ?? null
    : null;

  const nonNewsRoster = gameState.characters.filter((c) => !c.isNewsAccount && !c.isBlocked);
  const newsWires = gameState.characters.filter((c) => c.isNewsAccount && !c.isBlocked);

  return (
    <div className="flex min-h-dvh w-full max-w-[100vw] flex-col overflow-x-clip bg-black text-zinc-50 selection:bg-sky-500/30 selection:text-sky-200">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        player={gameState.player}
        onOpenPlayerProfile={() => handleOpenAccount(gameState.player.id)}
        onNextDay={handleNextDay}
        isAdvancingDay={isAdvancingDay}
        unreadDmCount={unreadDmCount}
        unreadAlertsCount={unreadAlertsCount}
        activitiesCount={gameState.activityHistory.length}
        dayNumber={gameState.dayNumber}
        onOpenSettings={() => setShowApiKeySettings(true)}
        profilesCount={effectiveProfileStore.profiles.length}
        onOpenProfiles={() => setProfileSwitcherOpen(true)}
        googleUser={googleUser}
        googleClientId={googleClientId}
        driveSyncStatus={driveSyncStatus}
        onSyncNow={handleManualSyncNow}
        onReconnectDrive={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
        canUndo={undoInfo.count > 0}
        undoLabel={undoInfo.lastLabel}
        onUndoMove={handleUndoMove}
      />

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:right-4 z-50 flex sm:w-full sm:max-w-sm flex-col gap-2 lg:bottom-5"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-xl ${
                t.tone === 'warning'
                  ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
                  : t.tone === 'positive'
                    ? 'border-emerald-500/40 bg-emerald-950/90 text-white'
                    : 'border-white/[0.14] bg-zinc-900/95 text-white'
              }`}
            >
              <p className="text-xs font-bold">{t.title}</p>
              <p className="mt-0.5 line-clamp-2 text-xs text-zinc-300">{t.detail}</p>
              {t.actionLabel && t.onAction && (
                <button
                  type="button"
                  onClick={t.onAction}
                  className="mt-2 inline-flex items-center rounded-full bg-white px-3 py-1 text-[11px] font-bold text-black hover:bg-zinc-200"
                >
                  {t.actionLabel}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Native document vertical scrolling on mobile & desktop while horizontal clip locks left-right wobble */}
      <div className="flex-1 w-full pb-[calc(72px+env(safe-area-inset-bottom))] lg:pb-8">
        <main className="mx-auto w-full max-w-7xl overflow-x-clip px-0 py-0 sm:px-6 sm:py-5">
          {activeTab === 'feed' && (
            <div className="grid w-full max-w-full grid-cols-1 gap-0 sm:gap-6 lg:grid-cols-12 items-start">
              {/* Left Sidebar: X / Instagram Web Profile Dock + Active Story Act Quests */}
              <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-20 space-y-4 min-w-0">
                <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-[#09090B]">
                  <div className="h-14 bg-gradient-to-r from-sky-500/30 via-fuchsia-500/25 to-amber-500/20" />
                  <div className="px-5 pb-5">
                    <div className="-mt-7 flex items-end justify-between">
                      <button
                        type="button"
                        onClick={() => handleOpenAccount(gameState.player.id)}
                        className="inline-flex rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 p-[2px] transition-transform hover:scale-105"
                      >
                        <span className="rounded-full bg-black p-[2px]">
                          <AvatarImage
                            src={gameState.player.avatar}
                            name={gameState.player.name}
                            sizeClass="h-12 w-12"
                          />
                        </span>
                      </button>
                      <span className="rounded-full border border-white/[0.12] bg-zinc-900 px-2.5 py-0.5 text-[11px] font-bold text-zinc-300 tabular-nums">
                        Day {gameState.dayNumber}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenAccount(gameState.player.id)}
                      className="group mt-2.5 block w-full text-left"
                    >
                      <p className="flex items-center gap-1 text-[15px] font-extrabold text-white group-hover:underline">
                        <span className="truncate">{gameState.player.name}</span>
                        <BadgeCheck className="h-4 w-4 shrink-0 fill-[#1D9BF0] text-black" />
                      </p>
                      <p className="truncate text-xs text-zinc-500">{gameState.player.handle}</p>
                    </button>

                    <p className="mt-2.5 text-xs leading-relaxed text-zinc-300">
                      {gameState.player.bio}
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-3.5">
                      <div>
                        <p className="text-base font-extrabold text-white tabular-nums">
                          {formatCompactNumber(gameState.player.followers)}
                        </p>
                        <p className="text-[11px] text-zinc-500">Followers</p>
                      </div>
                      <div>
                        <p className="text-base font-extrabold text-sky-400 tabular-nums">
                          {gameState.player.reputation} / {STANDARD_REPUTATION_TARGET}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          Reputation (Standard {STANDARD_REPUTATION_TARGET}+)
                        </p>
                      </div>
                    </div>

                    {/* Sleek Reputation Progress Bar */}
                    <div className="mt-3">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#1D9BF0] via-fuchsia-500 to-rose-500 transition-all"
                          style={{ width: `${Math.max(4, Math.min(100, gameState.player.reputation))}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setProfileSwitcherOpen(true)}
                      className="mt-4 flex w-full items-center justify-between gap-2 rounded-full border border-white/[0.1] bg-zinc-900/90 px-3.5 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-sky-400/60 hover:bg-zinc-800 hover:text-white"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                        <span className="truncate">
                          {effectiveProfileStore.profiles.find(
                            (p) => p.id === effectiveProfileStore.activeProfileId,
                          )?.name ?? gameState.player.name}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] font-bold text-sky-400 tabular-nums">
                        Switch ({effectiveProfileStore.profiles.length})
                      </span>
                    </button>
                  </div>
                </div>

                {/* Active Act Tracker */}
                {gameState.gameMode === 'goal' && currentAct && (
                  <div className="rounded-2xl border border-white/[0.1] bg-[#09090B] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-400 tabular-nums">
                        Act {currentAct.actNumber} / {gameState.acts.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('story')}
                        className="text-xs font-semibold text-zinc-300 hover:text-white hover:underline"
                      >
                        Open Arc
                      </button>
                    </div>
                    <h2 className="text-sm font-extrabold text-white">{currentAct.title}</h2>
                    <p className="text-xs leading-relaxed text-zinc-400 line-clamp-3">
                      {currentAct.summary}
                    </p>
                    <ul className="space-y-2 border-t border-white/[0.08] pt-3">
                      {currentAct.quests.map((q) => (
                        <li key={q.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex items-center gap-1.5 min-w-0">
                            {q.completed ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            ) : (
                              <Circle className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
                            )}
                            <span
                              className={`truncate ${
                                q.completed ? 'text-zinc-500 line-through' : 'text-zinc-200'
                              }`}
                            >
                              {q.label}
                            </span>
                          </span>
                          <span className="font-semibold text-zinc-400 tabular-nums shrink-0">
                            {q.currentCount}/{q.targetCount}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </aside>

              {/* Center Timeline Column (Flush Edge-to-Edge on iPhone 13 Pro 390px) */}
              <div className="min-w-0 w-full max-w-full lg:col-span-6 overflow-x-clip rounded-none border-0 sm:rounded-2xl sm:border sm:border-white/[0.1] bg-black">
                {/* Compact Mobile Player Stats & Act Strip (shown below lg where sidebars hide) */}
                <div className="border-b border-white/[0.1] bg-[#09090B] px-3.5 py-3 lg:hidden space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenAccount(gameState.player.id)}
                      className="flex min-w-0 items-center gap-2.5 text-left"
                    >
                      <AvatarImage
                        src={gameState.player.avatar}
                        name={gameState.player.name}
                        sizeClass="h-10 w-10 ring-1 ring-white/[0.2] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1 truncate text-sm font-bold text-white">
                          <span className="truncate">{gameState.player.name}</span>
                          <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-[#1D9BF0] text-black" />
                        </p>
                        <p className="truncate text-[11px] text-zinc-400">
                          {gameState.player.handle} · Day {gameState.dayNumber}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-3 shrink-0 text-right tabular-nums">
                      <div>
                        <p className="text-sm font-bold text-white">
                          {formatCompactNumber(gameState.player.followers)}
                        </p>
                        <p className="text-[10px] text-zinc-500">Followers</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-sky-400">
                          {gameState.player.reputation} / {STANDARD_REPUTATION_TARGET}
                        </p>
                        <p className="text-[10px] text-zinc-500">Rep (100+)</p>
                      </div>
                    </div>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#1D9BF0] via-fuchsia-500 to-rose-500 transition-all"
                      style={{ width: `${Math.max(4, Math.min(100, gameState.player.reputation))}%` }}
                    />
                  </div>

                  {gameState.gameMode === 'goal' && currentAct && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('story')}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.1] bg-zinc-900/80 px-3 py-2 text-left transition-colors hover:border-sky-400/50"
                    >
                      <span className="min-w-0 truncate text-xs font-semibold text-zinc-200">
                        <span className="text-sky-400">
                          Act {currentAct.actNumber}/{gameState.acts.length}:
                        </span>{' '}
                        {currentAct.title}
                      </span>
                      <span className="shrink-0 text-[11px] font-bold text-sky-400 tabular-nums">
                        {currentAct.quests.filter((q) => q.completed).length}/{currentAct.quests.length} · Open Arc
                      </span>
                    </button>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                    <span className="truncate text-zinc-500">
                      Profile:{' '}
                      <span className="font-semibold text-zinc-200">
                        {effectiveProfileStore.profiles.find(
                          (p) => p.id === effectiveProfileStore.activeProfileId,
                        )?.name ?? gameState.player.name}
                      </span>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleUndoMove}
                        disabled={undoInfo.count === 0}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/25 disabled:border-white/[0.08] disabled:bg-zinc-900 disabled:text-zinc-600 disabled:opacity-50"
                      >
                        <span>Undo Move</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileSwitcherOpen(true)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/[0.12] bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-sky-400 hover:border-sky-400/60 tabular-nums"
                      >
                        <ArrowRightLeft className="h-3 w-3" />
                        <span>Switch ({effectiveProfileStore.profiles.length})</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Instagram Web Style Stories Strip */}
                <StoriesBar
                  player={gameState.player}
                  stories={gameState.stories}
                  characters={gameState.characters}
                  onOpenStory={handleOpenStory}
                  onOpenShareStory={() => setShareStoryOpen(true)}
                />

                {/* X Style Inline Feed Composer */}
                <FeedComposer
                  universeName={activeUniverse.name}
                  player={gameState.player}
                  characters={gameState.characters}
                  presets={activeUniverse.storyPresets}
                  onPublishPost={handlePublishPost}
                  onGenerateActivity={handleGenerateActivity}
                  onFinalizeActivity={handleFinalizeActivity}
                  onOpenAccount={handleOpenAccount}
                />

                {/* Flush X-style For You / Live Timeline Pulse Bar */}
                <div className="flex items-center justify-between gap-3 border-b border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#1D9BF0]" />
                      <p className="text-xs font-extrabold text-white">For You · Live Internet Pulse</p>
                    </div>
                    <p className="line-clamp-1 text-[11px] text-zinc-400">
                      Trigger autonomous NPC posts, replies to News Wires, and banter now.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isPulsingLive}
                    onClick={handleSimulateLivePulse}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/15 px-3.5 py-1.5 text-xs font-bold text-sky-300 transition-colors hover:bg-sky-500/25 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Zap className="h-3.5 w-3.5 text-sky-400" />
                    <span>{isPulsingLive ? 'Simulating...' : 'Live Pulse'}</span>
                  </button>
                </div>

                {/* Continuous X / Instagram Hairline Post Stream */}
                <div>
                  {gameState.posts.map((post) => (
                    <FeedPostCard
                      key={post.id}
                      post={post}
                      player={gameState.player}
                      characters={gameState.characters}
                      isReplying={replyingPostIds.includes(post.id)}
                      onToggleLike={handleToggleLike}
                      onReplyToPost={handleReplyToPost}
                      onOpenAccount={handleOpenAccount}
                      onDeletePost={handleDeletePost}
                    />
                  ))}
                </div>
              </div>

              {/* Right Sidebar: X / Instagram Discovery Panel (Anonymous Wires & Cast Pulse) */}
              <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-20 space-y-4">
                {newsWires.length > 0 && (
                  <div className="rounded-2xl border border-white/[0.1] bg-[#09090B] p-4 space-y-3">
                    <div className="flex items-center gap-2 px-1">
                      <TrendingUp className="h-4 w-4 text-rose-500" />
                      <h2 className="text-sm font-extrabold tracking-tight text-white">Anonymous Wires</h2>
                    </div>
                    <div className="space-y-1">
                      {newsWires.map((wire) => (
                        <button
                          key={wire.id}
                          type="button"
                          onClick={() => handleOpenAccount(wire.id)}
                          className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04]"
                        >
                          <AvatarImage
                            src={wire.avatar}
                            name={wire.name}
                            sizeClass="h-9 w-9 ring-2 ring-rose-500/60"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1 truncate text-xs font-bold text-white">
                              <span className="truncate">{wire.name}</span>
                              <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-black" />
                            </p>
                            <p className="truncate text-[11px] text-zinc-500 tabular-nums">
                              {wire.handle} · {formatCompactNumber(wire.followers)}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-2xl border border-white/[0.1] bg-[#09090B] p-4 space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-sky-400" />
                      <h2 className="text-sm font-extrabold tracking-tight text-white">Cast Pulse</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('cast')}
                      className="text-xs font-semibold text-sky-400 hover:underline tabular-nums"
                    >
                      See all ({nonNewsRoster.length})
                    </button>
                  </div>

                  <div className="space-y-1">
                    {nonNewsRoster.slice(0, 8).map((char) => {
                      const tier = getRelationshipTierInfo(char.relationshipScore);
                      return (
                        <button
                          key={char.id}
                          type="button"
                          onClick={() => handleOpenAccount(char.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <AvatarImage
                              src={char.avatar}
                              name={char.name}
                              sizeClass="h-8 w-8 ring-1 ring-white/[0.15]"
                            />
                            <div className="min-w-0">
                              <p className="flex items-center gap-1 truncate text-xs font-bold text-white">
                                <span className="truncate">{char.name}</span>
                                <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-[#1D9BF0] text-black" />
                              </p>
                              <p className="truncate text-[11px] text-zinc-500">
                                {getDynamicEmoji(char.specialDynamic)} {char.specialDynamic} ·{' '}
                                🤝 {tier.tierLabel}
                              </p>
                            </div>
                          </div>
                          <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-[11px] font-bold text-zinc-300 tabular-nums shrink-0 border border-white/[0.08]">
                            {tier.friendshipPercent}%
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </aside>
            </div>
          )}

          {activeTab === 'dms' && (
            <div className="px-0 py-0">
              <DMsView
                player={gameState.player}
                characters={gameState.characters}
                threads={gameState.dmThreads}
                selectedCharacterId={selectedDmCharId}
                onSelectCharacter={handleSelectDmThread}
                onAddContact={handleAddDmContact}
                onSendDm={handleSendDm}
                onOpenAccount={handleOpenAccount}
                onToggleBlock={handleToggleBlockCharacter}
              />
            </div>
          )}

          {activeTab === 'activities' && (
            <div className="px-2 py-2.5 sm:px-0 sm:py-0">
              <ActivitiesHistoryView
                activities={gameState.activityHistory}
                characters={gameState.characters}
                onOpenAccount={handleOpenAccount}
                onGoToFeedComposer={() => setActiveTab('feed')}
              />
            </div>
          )}

          {activeTab === 'alerts' && (
            <div className="px-2 py-2.5 sm:px-0 sm:py-0">
              <NotificationsView
                notifications={gameState.notifications}
                characters={gameState.characters}
                onMarkAllRead={handleMarkAllNotificationsRead}
                onSelectNotification={handleSelectNotification}
              />
            </div>
          )}

          {activeTab === 'story' && (
            <div className="px-2 py-2.5 sm:px-0 sm:py-0">
              <StoryArcView
                universeName={activeUniverse.name}
                gameMode={gameState.gameMode}
                acts={gameState.acts}
                currentActNumber={gameState.currentActNumber}
                storyCompleted={gameState.storyCompleted}
                codexEntries={activeUniverse.codexEntries}
                onSwitchMode={(mode) =>
                  setGameState((prev) => (prev ? { ...prev, gameMode: mode } : prev))
                }
                onGoToFeed={() => setActiveTab('feed')}
              />
            </div>
          )}

          {activeTab === 'cast' && (
            <div className="px-2 py-2.5 sm:px-0 sm:py-0">
              <CastManager
                player={gameState.player}
                characters={gameState.characters}
                gameMode={gameState.gameMode}
                universeName={activeUniverse.name}
                onOpenAccount={handleOpenAccount}
                onOpenNewCharacter={() => setCharCreatorOpen(true)}
                onSwitchGameMode={(mode) =>
                  setGameState((prev) => (prev ? { ...prev, gameMode: mode } : prev))
                }
                onReturnToStart={() => {
                  setSavedRun(gameState);
                  setGameState(null);
                }}
                profilesCount={effectiveProfileStore.profiles.length}
                onOpenProfiles={() => setProfileSwitcherOpen(true)}
              />
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      {accountModalCharacter && (
        <AccountModal
          character={accountModalCharacter}
          isPlayer={
            accountModalCharacter.id === gameState.player.id ||
            Boolean(accountModalCharacter.isPlayer)
          }
          posts={gameState.posts}
          isRefreshingThought={refreshingThoughtCharId === accountModalCharacter.id}
          onRefreshThought={refreshCharacterThought}
          onClose={() => setAccountModalId(null)}
          onUpdateCharacter={handleUpdateCharacter}
          onStartDm={(charId) => {
            handleAddDmContact(charId);
            setActiveTab('dms');
          }}
          onToggleBlock={handleToggleBlockCharacter}
          onDeleteCharacter={handleDeleteCharacter}
          onOpenProfiles={() => setProfileSwitcherOpen(true)}
          onPublishGossipGirlPost={async (content, headline, image) => {
            await handlePublishPost(content, image, {
              asGossipGirl: true,
              leakHeadline: headline,
            });
            setActiveTab('feed');
          }}
        />
      )}

      {profileSwitcherOpen && (
        <ProfileSwitcherModal
          profiles={effectiveProfileStore.profiles}
          activeProfileId={effectiveProfileStore.activeProfileId}
          universes={allUniverses}
          inActiveGame
          googleClientId={googleClientId}
          googleUser={googleUser}
          driveSyncStatus={driveSyncStatus}
          onClose={() => setProfileSwitcherOpen(false)}
          onSwitchProfile={handleSwitchProfile}
          onRenameProfile={handleRenameProfile}
          onDeleteProfile={handleDeleteProfile}
          onCreateNewProfile={handleCreateNewProfileFlow}
          onSignInGoogle={handleSignInGoogle}
          onSyncNow={handleManualSyncNow}
          onSignOutGoogle={handleSignOutGoogle}
        />
      )}

      {activeStoryId && (
        <StoryViewerModal
          stories={gameState.stories}
          activeStoryId={activeStoryId}
          player={gameState.player}
          characters={gameState.characters}
          onClose={() => setActiveStoryId(null)}
          onSelectStory={handleOpenStory}
          onOpenAccount={handleOpenAccount}
          onQuickReplyDm={handleSendDm}
        />
      )}

      {shareStoryOpen && (
        <ShareStoryModal
          universeName={activeUniverse.name}
          presets={activeUniverse.storyPresets}
          onClose={() => setShareStoryOpen(false)}
          onShare={handleShareStory}
        />
      )}

      {charCreatorOpen && (
        <CharacterCreatorModal
          universeName={activeUniverse.name}
          universeSetting={activeUniverse.setting}
          onClose={() => setCharCreatorOpen(false)}
          onCreate={handleAddCharacter}
        />
      )}

      {showApiKeySettings && (
        <ApiKeySettingsModal onClose={() => setShowApiKeySettings(false)} />
      )}
    </div>
  );
}
