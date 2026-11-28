import type {
  Character,
  DeletedProfileRecord,
  GameState,
  ProfileStoreState,
  SaveProfile,
  UniverseConfig,
} from './types';
import { compressDataUrl } from './image-compression';

export const GOOGLE_DRIVE_SCOPES =
  'https://www.googleapis.com/auth/drive.appdata openid profile email';
export const DRIVE_SAVE_FILENAME = 'status_pulse_save.json';
export const GSI_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
export const GOOGLE_USER_STORAGE_KEY = 'status_pulse_google_user_v1';

export interface GoogleUserProfile {
  sub?: string;
  name: string;
  email: string;
  picture?: string;
}

export function parseStoredGoogleUser(raw: string | null): GoogleUserProfile | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GoogleUserProfile> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const email = typeof parsed.email === 'string' ? parsed.email.trim() : '';
    const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
    if (!email && !name) return null;
    return {
      sub: typeof parsed.sub === 'string' ? parsed.sub : undefined,
      name: name || email || 'Google Player',
      email,
      picture: typeof parsed.picture === 'string' ? parsed.picture : undefined,
    };
  } catch {
    return null;
  }
}

export interface DriveFileMetadata {
  id: string;
  name: string;
  modifiedTime?: string;
}

export interface SharedUniverseMediaRegistry {
  npcAvatarsByUniverse: Record<string, Record<string, string>>;
  npcGalleriesByUniverse: Record<string, Record<string, string[]>>;
  playerPhotos: string[];
  updatedAt: string;
}

export const EMPTY_SHARED_UNIVERSE_MEDIA: SharedUniverseMediaRegistry = {
  npcAvatarsByUniverse: {},
  npcGalleriesByUniverse: {},
  playerPhotos: [],
  updatedAt: '',
};

export interface CloudSavePayload {
  version: number;
  updatedAt: string;
  activeProfileId?: string | null;
  profiles?: SaveProfile[];
  deletedProfileIds?: DeletedProfileRecord[];
  sharedUniverseMedia?: SharedUniverseMediaRegistry;
  gameState: GameState | null;
  customUniverses: UniverseConfig[];
}

export type DriveSyncStatus = 'idle' | 'syncing' | 'synced' | 'expired' | 'error';

export class DriveTokenExpiredError extends Error {
  constructor(message = 'Google Drive session expired. Please reconnect.') {
    super(message);
    this.name = 'DriveTokenExpiredError';
  }
}

export interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
  scope?: string;
}

export interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: {
    prompt?: string;
    login_hint?: string;
    hint?: string;
  }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            login_hint?: string;
            hint?: string;
            callback: (response: GoogleTokenResponse) => void;
            error_callback?: (error: { type?: string; message?: string }) => void;
          }) => GoogleTokenClient;
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

let gsiLoadPromise: Promise<void> | null = null;

export async function fetchAppConfig(): Promise<{ googleClientId: string }> {
  try {
    const res = await fetch('/api/config', { cache: 'no-store' });
    if (!res.ok) return { googleClientId: '' };
    const data = (await res.json()) as { googleClientId?: string };
    return {
      googleClientId: typeof data.googleClientId === 'string' ? data.googleClientId.trim() : '',
    };
  } catch {
    return { googleClientId: '' };
  }
}

export function loadGoogleIdentityServices(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Identity Services requires a browser environment.'));
  }

  if (window.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }

  if (gsiLoadPromise) {
    return gsiLoadPromise;
  }

  gsiLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GSI_SCRIPT_URL}"]`,
    );
    if (existing) {
      if (window.google?.accounts?.oauth2?.initTokenClient) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gsiLoadPromise = null;
          reject(new Error('Failed to load Google Identity Services script.'));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GSI_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(new Error('Failed to load Google Identity Services script.'));
    };
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

export async function fetchGoogleUserInfo(
  accessToken: string,
  fetchFn: typeof fetch = fetch,
): Promise<GoogleUserProfile> {
  const res = await fetchFn('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401) {
    throw new DriveTokenExpiredError();
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch Google user profile (${res.status}).`);
  }
  const data = (await res.json()) as Partial<GoogleUserProfile>;
  return {
    sub: data.sub,
    name: data.name || data.email || 'Google Player',
    email: data.email || '',
    picture: data.picture,
  };
}

export function parseCloudSaveDocument(raw: unknown): CloudSavePayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  // CloudSavePayload envelope (v1 or v2 multi-profile)
  if ('gameState' in obj || 'customUniverses' in obj || 'profiles' in obj) {
    const rawGameState =
      obj.gameState && typeof obj.gameState === 'object'
        ? (obj.gameState as GameState)
        : null;
    const customUniverses = Array.isArray(obj.customUniverses)
      ? (obj.customUniverses as UniverseConfig[])
      : [];
    const deletedProfileIds = Array.isArray(obj.deletedProfileIds)
      ? (obj.deletedProfileIds as DeletedProfileRecord[]).filter(
          (d) => d && typeof d.id === 'string' && typeof d.deletedAt === 'string',
        )
      : [];

    let profiles: SaveProfile[] = [];
    if (Array.isArray(obj.profiles)) {
      profiles = (obj.profiles as SaveProfile[]).filter(
        (p) => p && typeof p.id === 'string' && p.gameState && p.gameState.player,
      );
    } else if (rawGameState && rawGameState.player) {
      profiles = [
        {
          id:
            typeof obj.activeProfileId === 'string' && obj.activeProfileId
              ? obj.activeProfileId
              : 'default-profile',
          name: rawGameState.player.name || 'Main Profile',
          updatedAt:
            typeof obj.updatedAt === 'string'
              ? obj.updatedAt
              : rawGameState.updatedAt || new Date(0).toISOString(),
          gameState: rawGameState,
        },
      ];
    }

    const activeProfileId =
      typeof obj.activeProfileId === 'string' && profiles.some((p) => p.id === obj.activeProfileId)
        ? obj.activeProfileId
        : profiles[0]?.id ?? null;

    const activeGameState =
      rawGameState ??
      profiles.find((p) => p.id === activeProfileId)?.gameState ??
      profiles[0]?.gameState ??
      null;

    const updatedAt =
      typeof obj.updatedAt === 'string'
        ? obj.updatedAt
        : activeGameState?.updatedAt || profiles[0]?.updatedAt || new Date(0).toISOString();

    const sharedUniverseMedia =
      obj.sharedUniverseMedia && typeof obj.sharedUniverseMedia === 'object'
        ? (obj.sharedUniverseMedia as SharedUniverseMediaRegistry)
        : undefined;

    return {
      version: typeof obj.version === 'number' ? obj.version : profiles.length > 0 ? 2 : 1,
      updatedAt,
      activeProfileId,
      profiles,
      deletedProfileIds,
      ...(sharedUniverseMedia ? { sharedUniverseMedia } : {}),
      gameState: activeGameState,
      customUniverses,
    };
  }

  // Fallback if raw GameState JSON was saved directly
  if ('player' in obj && 'characters' in obj) {
    const gs = obj as unknown as GameState;
    const ts = gs.updatedAt || new Date(0).toISOString();
    return {
      version: 1,
      updatedAt: ts,
      activeProfileId: 'default-profile',
      profiles: [
        {
          id: 'default-profile',
          name: gs.player?.name || 'Main Profile',
          updatedAt: ts,
          gameState: gs,
        },
      ],
      deletedProfileIds: [],
      gameState: gs,
      customUniverses: [],
    };
  }

  return null;
}

export function buildDriveMultipartBody(
  metadata: Record<string, unknown>,
  payloadJson: string,
  boundary = `status_pulse_${Date.now().toString(36)}`,
): { contentType: string; body: string } {
  const delimiter = `--${boundary}`;
  const closeDelimiter = `--${boundary}--`;
  const body = [
    delimiter,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    delimiter,
    'Content-Type: application/json; charset=UTF-8',
    '',
    payloadJson,
    closeDelimiter,
  ].join('\r\n');

  return {
    contentType: `multipart/related; boundary=${boundary}`,
    body,
  };
}

export function getTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Computes a monotonically increasing gameplay progress score for a GameState
 * so that if two devices have clock skew or an older profile wrapper timestamp,
 * the profile with actual new gameplay progress (days, posts, comments, DMs,
 * completed activities, quests, relationship progress) is preserved.
 */
export function getGameStateProgressScore(gs?: GameState | null): number {
  if (!gs || typeof gs !== 'object') return 0;
  const dayScore = Math.max(1, Number(gs.dayNumber) || 1) * 10_000;
  const actScore = Math.max(1, Number(gs.currentActNumber) || 1) * 2_000;
  const completedQuests = (gs.acts ?? []).reduce(
    (sum, act) => sum + (act.quests ?? []).reduce((qSum, q) => qSum + (Number(q.currentCount) || 0), 0),
    0,
  );
  const postsCount = (gs.posts ?? []).length;
  const commentsCount = (gs.posts ?? []).reduce(
    (sum, p) => sum + (Array.isArray(p.comments) ? p.comments.length : 0),
    0,
  );
  const dmMessagesCount = (gs.dmThreads ?? []).reduce(
    (sum, t) => sum + (Array.isArray(t.messages) ? t.messages.length : 0),
    0,
  );
  const activitiesCount = Math.max(
    Number(gs.completedActivitiesCount) || 0,
    Array.isArray(gs.activityHistory) ? gs.activityHistory.length : 0,
  );
  const storiesCount = Array.isArray(gs.stories) ? gs.stories.length : 0;
  return (
    dayScore +
    actScore +
    completedQuests * 150 +
    activitiesCount * 200 +
    dmMessagesCount * 40 +
    postsCount * 25 +
    commentsCount * 10 +
    storiesCount * 15
  );
}

export function getEffectiveProfileTimestampMs(profile?: SaveProfile | null): number {
  if (!profile) return 0;
  return Math.max(
    getTimestampMs(profile.updatedAt),
    getTimestampMs(profile.gameState?.updatedAt),
  );
}

export function resolveCloudVsLocalSave(params: {
  localUpdatedAt?: string | null;
  hasLocalGameState: boolean;
  cloudUpdatedAt?: string | null;
  cloudModifiedTime?: string | null;
  hasCloudGameState: boolean;
}): 'use_cloud' | 'use_local' | 'equal' {
  const {
    localUpdatedAt,
    hasLocalGameState,
    cloudUpdatedAt,
    cloudModifiedTime,
    hasCloudGameState,
  } = params;

  if (!hasCloudGameState && !hasLocalGameState) return 'equal';
  if (hasCloudGameState && !hasLocalGameState) return 'use_cloud';
  if (!hasCloudGameState && hasLocalGameState) return 'use_local';

  const localMs = getTimestampMs(localUpdatedAt ?? undefined);
  const cloudMs = Math.max(
    getTimestampMs(cloudUpdatedAt ?? undefined),
    getTimestampMs(cloudModifiedTime ?? undefined),
  );

  // Use a 1-second tolerance window for clock/serialization jitter
  if (cloudMs - localMs > 1000) return 'use_cloud';
  if (localMs - cloudMs > 1000) return 'use_local';
  return 'equal';
}

export function mergeCustomUniverses(
  localList: UniverseConfig[],
  cloudList: UniverseConfig[],
): UniverseConfig[] {
  const map = new Map<string, UniverseConfig>();
  for (const u of localList) {
    if (u?.id) map.set(u.id, u);
  }
  for (const u of cloudList) {
    if (u?.id) map.set(u.id, u);
  }
  return Array.from(map.values());
}

export function createProfileRecord(
  gameState: GameState,
  customName?: string,
  id?: string,
): SaveProfile {
  const updatedAt = gameState.updatedAt || new Date().toISOString();
  const profileId =
    id || `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const resolvedName = (customName ?? gameState.player.name ?? '').trim() || 'Player Profile';
  return {
    id: profileId,
    name: resolvedName,
    updatedAt,
    gameState,
  };
}

export function upsertProfileInList(
  profiles: SaveProfile[],
  profile: SaveProfile,
): SaveProfile[] {
  const idx = profiles.findIndex((p) => p.id === profile.id);
  const next =
    idx >= 0
      ? profiles.map((p, i) => (i === idx ? profile : p))
      : [profile, ...profiles];
  return [...next].sort((a, b) => getTimestampMs(b.updatedAt) - getTimestampMs(a.updatedAt));
}

export function renameProfileInStore(
  store: ProfileStoreState,
  profileId: string,
  newName: string,
  nowIso = new Date().toISOString(),
): ProfileStoreState {
  const trimmed = newName.trim();
  if (!trimmed) return store;
  const profiles = store.profiles.map((p) =>
    p.id === profileId
      ? {
          ...p,
          name: trimmed,
          updatedAt: nowIso,
        }
      : p,
  );
  return {
    ...store,
    profiles,
    updatedAt: nowIso,
  };
}

export function switchProfileInStore(
  store: ProfileStoreState,
  profileId: string,
  nowIso = new Date().toISOString(),
): ProfileStoreState {
  if (!store.profiles.some((p) => p.id === profileId)) {
    return store;
  }
  return {
    ...store,
    activeProfileId: profileId,
    updatedAt: nowIso,
  };
}

export function deleteProfileFromStore(
  store: ProfileStoreState,
  profileId: string,
  nowIso = new Date().toISOString(),
): ProfileStoreState {
  const remaining = store.profiles.filter((p) => p.id !== profileId);
  const deletedMap = new Map<string, string>();
  for (const d of store.deletedProfileIds) {
    deletedMap.set(d.id, d.deletedAt);
  }
  deletedMap.set(profileId, nowIso);

  const nextActive =
    store.activeProfileId === profileId
      ? remaining[0]?.id ?? null
      : store.activeProfileId;

  return {
    activeProfileId: nextActive,
    profiles: remaining,
    deletedProfileIds: Array.from(deletedMap.entries()).map(([id, deletedAt]) => ({
      id,
      deletedAt,
    })),
    updatedAt: nowIso,
  };
}

export function isDefaultSeedAvatarUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('data:image/svg+xml')) return true;
  if (trimmed.startsWith('/images/portrait_')) return true;
  if (/^https?:\/\/picsum\.photos\/seed\//i.test(trimmed)) return true;
  return false;
}

export function isCustomMediaUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return !isDefaultSeedAvatarUrl(trimmed);
}

const DEFAULT_PLACEHOLDER_GALLERY_URLS = new Set<string>([
  'https://i.pinimg.com/736x/48/a6/9e/48a69e3a2bb373e86aa21370fa83ed84.jpg',
  'https://i.pinimg.com/736x/77/03/6c/77036c43c54f0fe9d6e5f39390775ee6.jpg',
  'https://i.pinimg.com/originals/c2/f7/c6/c2f7c6a82f34bb3f3c9c96682e992687.jpg',
  'https://i.pinimg.com/736x/7c/34/49/7c34491a3250a393813b5d42c6583ad8.jpg',
  'https://i.pinimg.com/736x/f5/37/64/f537641d4ef73df08eefb55aaad6fede.jpg',
]);

export function extractUniverseMediaRegistry(
  profiles: SaveProfile[],
  existingRegistry?: SharedUniverseMediaRegistry | null,
  preferredSourceProfileId?: string | null,
): SharedUniverseMediaRegistry {
  const ordered = [...(profiles ?? [])].sort((a, b) => {
    if (preferredSourceProfileId) {
      if (a.id === preferredSourceProfileId && b.id !== preferredSourceProfileId) return -1;
      if (b.id === preferredSourceProfileId && a.id !== preferredSourceProfileId) return 1;
    }
    return getEffectiveProfileTimestampMs(b) - getEffectiveProfileTimestampMs(a);
  });

  const sharedPlayerPhotos: string[] = [];
  const seenPlayerPhotos = new Set<string>();
  const addPlayerPhoto = (url?: string | null, skipDefaultPlaceholders = false) => {
    if (!isCustomMediaUrl(url)) return;
    const trimmed = url.trim();
    if (skipDefaultPlaceholders && DEFAULT_PLACEHOLDER_GALLERY_URLS.has(trimmed)) return;
    if (seenPlayerPhotos.has(trimmed)) return;
    seenPlayerPhotos.add(trimmed);
    sharedPlayerPhotos.push(trimmed);
  };

  const npcAvatarsByUniverse: Record<string, Record<string, string>> = {};
  const npcGalleriesByUniverse: Record<string, Record<string, string[]>> = {};

  const recordNpcAvatar = (universeId: string, charId: string, handle: string | undefined, url?: string | null) => {
    if (!isCustomMediaUrl(url)) return;
    const trimmed = url.trim();
    if (!npcAvatarsByUniverse[universeId]) {
      npcAvatarsByUniverse[universeId] = {};
    }
    if (!npcAvatarsByUniverse[universeId][charId]) {
      npcAvatarsByUniverse[universeId][charId] = trimmed;
    }
    if (handle) {
      const handleKey = `handle:${handle.trim().toLowerCase()}`;
      if (!npcAvatarsByUniverse[universeId][handleKey]) {
        npcAvatarsByUniverse[universeId][handleKey] = trimmed;
      }
    }
  };

  const recordNpcGallery = (universeId: string, charId: string, urls?: string[]) => {
    if (!Array.isArray(urls) || urls.length === 0) return;
    if (!npcGalleriesByUniverse[universeId]) {
      npcGalleriesByUniverse[universeId] = {};
    }
    const existing = npcGalleriesByUniverse[universeId][charId] ?? [];
    const seen = new Set(existing);
    for (const url of urls) {
      if (isCustomMediaUrl(url) && !seen.has(url.trim())) {
        seen.add(url.trim());
        existing.push(url.trim());
      }
    }
    if (existing.length > 0) {
      npcGalleriesByUniverse[universeId][charId] = existing.slice(0, 30);
    }
  };

  // First pass: scan ordered profiles for custom NPC avatars & player photos
  for (const prof of ordered) {
    const gs = prof.gameState;
    if (!gs?.player) continue;
    const universeId = gs.activeUniverseId || 'default';

    // Prioritize player's non-default uploaded/posted photos first
    for (const post of gs.posts ?? []) {
      if ((post.authorId === gs.player.id || post.authorId === 'player') && post.image) {
        addPlayerPhoto(post.image, true);
      }
      for (const cmt of post.comments ?? []) {
        if ((cmt.authorId === gs.player.id || cmt.authorId === 'player') && cmt.image) {
          addPlayerPhoto(cmt.image, true);
        }
      }
    }
    for (const story of gs.stories ?? []) {
      if ((story.authorId === gs.player.id || story.authorId === 'player') && story.image) {
        addPlayerPhoto(story.image, true);
      }
    }
    for (const thread of gs.dmThreads ?? []) {
      for (const msg of thread.messages ?? []) {
        if (msg.isFromPlayer && msg.image) {
          addPlayerPhoto(msg.image, true);
        }
      }
    }
    for (const url of gs.player.galleryPhotos ?? []) {
      addPlayerPhoto(url, true);
    }

    for (const char of gs.characters ?? []) {
      if (!char?.id || char.isPlayer) continue;
      recordNpcAvatar(universeId, char.id, char.handle, char.avatar);
      recordNpcGallery(universeId, char.id, char.galleryPhotos);
    }
  }

  // Second pass: merge any persisted registry entries not already overridden by preferred/newer profiles
  if (existingRegistry) {
    for (const [universeId, avatarMap] of Object.entries(existingRegistry.npcAvatarsByUniverse ?? {})) {
      for (const [charKey, url] of Object.entries(avatarMap ?? {})) {
        if (!isCustomMediaUrl(url)) continue;
        if (!npcAvatarsByUniverse[universeId]) {
          npcAvatarsByUniverse[universeId] = {};
        }
        if (!npcAvatarsByUniverse[universeId][charKey]) {
          npcAvatarsByUniverse[universeId][charKey] = url.trim();
        }
      }
    }
    for (const [universeId, galleryMap] of Object.entries(existingRegistry.npcGalleriesByUniverse ?? {})) {
      for (const [charId, urls] of Object.entries(galleryMap ?? {})) {
        recordNpcGallery(universeId, charId, urls);
      }
    }
    for (const url of existingRegistry.playerPhotos ?? []) {
      addPlayerPhoto(url, true);
    }
  }

  // Third pass: fill remaining player gallery slots with default gallery photos only if any profile had them
  for (const prof of ordered) {
    for (const url of prof.gameState?.player?.galleryPhotos ?? []) {
      addPlayerPhoto(url, false);
    }
  }

  return {
    npcAvatarsByUniverse,
    npcGalleriesByUniverse,
    playerPhotos: sharedPlayerPhotos.slice(0, 40),
    updatedAt: new Date().toISOString(),
  };
}

export function applyUniverseMediaRegistryToGameState(
  gs: GameState,
  registry: SharedUniverseMediaRegistry,
): GameState {
  if (!gs?.player) return gs;
  const universeId = gs.activeUniverseId || 'default';
  const avatarMap = registry.npcAvatarsByUniverse[universeId] ?? {};
  const galleryMap = registry.npcGalleriesByUniverse[universeId] ?? {};

  const nextPlayerGallery =
    registry.playerPhotos.length > 0 ? registry.playerPhotos : gs.player.galleryPhotos ?? [];

  let changed = nextPlayerGallery !== gs.player.galleryPhotos;

  const nextCharacters = (gs.characters ?? []).map((char) => {
    if (!char?.id || char.isPlayer) return char;
    const byId = avatarMap[char.id];
    const byHandle = char.handle ? avatarMap[`handle:${char.handle.trim().toLowerCase()}`] : undefined;
    const sharedAvatar = byId || byHandle;
    const sharedGallery = galleryMap[char.id];

    const resolvedAvatar =
      sharedAvatar && isCustomMediaUrl(sharedAvatar) ? sharedAvatar : char.avatar;
    const resolvedGallery =
      sharedGallery && sharedGallery.length > 0 ? sharedGallery : char.galleryPhotos;

    if (resolvedAvatar === char.avatar && resolvedGallery === char.galleryPhotos) {
      return char;
    }
    changed = true;
    return {
      ...char,
      avatar: resolvedAvatar,
      ...(resolvedGallery ? { galleryPhotos: resolvedGallery } : {}),
    };
  });

  if (!changed) return gs;
  return {
    ...gs,
    player: {
      ...gs.player,
      galleryPhotos: nextPlayerGallery,
    },
    characters: nextCharacters,
  };
}

/**
 * Propagates customized NPC profile pictures (`avatar`), NPC `galleryPhotos`,
 * and player-saved photos (`player.galleryPhotos` + photos posted in feed/comments/stories/DMs)
 * across all player profiles so that:
 * 1) NPC avatars and galleries in a Universe are shared across all profiles in that Universe.
 * 2) Photos saved or used on one player profile are available on every other player profile.
 */
export function propagateUniverseMediaAcrossProfiles(
  profiles: SaveProfile[],
  preferredSourceProfileId?: string | null,
  existingRegistry?: SharedUniverseMediaRegistry | null,
): SaveProfile[] {
  if (!Array.isArray(profiles) || profiles.length === 0) return profiles;
  const registry = extractUniverseMediaRegistry(
    profiles,
    existingRegistry,
    preferredSourceProfileId,
  );
  return profiles.map((prof) => ({
    ...prof,
    gameState: applyUniverseMediaRegistryToGameState(prof.gameState, registry),
  }));
}

export function mergeCloudAndLocalProfiles(
  local: ProfileStoreState,
  cloud: CloudSavePayload,
  cloudModifiedTime?: string | null,
): {
  merged: ProfileStoreState;
  customUniverses: UniverseConfig[];
  shouldPushToCloud: boolean;
  switchedFromCloud: boolean;
} {
  const deletedMap = new Map<string, string>();
  for (const d of local.deletedProfileIds ?? []) {
    if (d?.id) deletedMap.set(d.id, d.deletedAt);
  }
  for (const d of cloud.deletedProfileIds ?? []) {
    if (!d?.id) continue;
    const prev = deletedMap.get(d.id);
    if (!prev || getTimestampMs(d.deletedAt) > getTimestampMs(prev)) {
      deletedMap.set(d.id, d.deletedAt);
    }
  }

  const cloudProfiles: SaveProfile[] =
    cloud.profiles && cloud.profiles.length > 0
      ? cloud.profiles
      : cloud.gameState
        ? [
            {
              id: cloud.activeProfileId || 'default-profile',
              name: cloud.gameState.player?.name || 'Main Profile',
              updatedAt: cloud.updatedAt || cloud.gameState.updatedAt || new Date(0).toISOString(),
              gameState: cloud.gameState,
            },
          ]
        : [];

  const mergedMap = new Map<string, SaveProfile>();
  for (const lp of local.profiles) {
    const deletedAt = deletedMap.get(lp.id);
    if (deletedAt && getTimestampMs(deletedAt) > getTimestampMs(lp.updatedAt)) {
      continue;
    }
    mergedMap.set(lp.id, lp);
  }

  let cloudWonAnyProfile = false;
  let localWonAnyProfile = false;

  for (const cp of cloudProfiles) {
    const deletedAt = deletedMap.get(cp.id);
    if (deletedAt && getTimestampMs(deletedAt) > getTimestampMs(cp.updatedAt)) {
      localWonAnyProfile = true;
      continue;
    }
    const existingLocal = mergedMap.get(cp.id);
    if (!existingLocal) {
      mergedMap.set(cp.id, cp);
      cloudWonAnyProfile = true;
    } else {
      const cloudMs = getEffectiveProfileTimestampMs(cp);
      const localMs = getEffectiveProfileTimestampMs(existingLocal);
      const cloudProgress = getGameStateProgressScore(cp.gameState);
      const localProgress = getGameStateProgressScore(existingLocal.gameState);

      if (cloudProgress > localProgress && cloudMs >= localMs - 60_000) {
        mergedMap.set(cp.id, {
          ...cp,
          updatedAt:
            cloudMs >= localMs ? cp.updatedAt : existingLocal.updatedAt || cp.updatedAt,
        });
        cloudWonAnyProfile = true;
      } else if (localProgress > cloudProgress && localMs >= cloudMs - 60_000) {
        localWonAnyProfile = true;
      } else if (cloudMs > localMs) {
        mergedMap.set(cp.id, cp);
        cloudWonAnyProfile = true;
      } else if (localMs > cloudMs) {
        localWonAnyProfile = true;
      } else if (cloudProgress > localProgress) {
        mergedMap.set(cp.id, cp);
        cloudWonAnyProfile = true;
      } else if (localProgress > cloudProgress) {
        localWonAnyProfile = true;
      }
    }
  }

  for (const lp of mergedMap.values()) {
    if (!cloudProfiles.some((cp) => cp.id === lp.id)) {
      localWonAnyProfile = true;
    }
  }

  const rawMergedProfiles = Array.from(mergedMap.values()).sort(
    (a, b) => getTimestampMs(b.updatedAt) - getTimestampMs(a.updatedAt),
  );
  const mergedProfiles = propagateUniverseMediaAcrossProfiles(
    rawMergedProfiles,
    undefined,
    cloud.sharedUniverseMedia,
  );

  const cloudOverallMs = Math.max(
    getTimestampMs(cloud.updatedAt),
    getTimestampMs(cloudModifiedTime ?? undefined),
  );
  const localOverallMs = getTimestampMs(local.updatedAt);
  const cloudStoreNewer = cloudOverallMs - localOverallMs > 1000;
  const localStoreNewer = localOverallMs - cloudOverallMs > 1000;

  let activeProfileId: string | null = null;
  if (local.profiles.length === 0 && cloudProfiles.length > 0) {
    activeProfileId =
      cloud.activeProfileId && mergedMap.has(cloud.activeProfileId)
        ? cloud.activeProfileId
        : mergedProfiles[0]?.id ?? null;
  } else if (cloudStoreNewer && cloud.activeProfileId && mergedMap.has(cloud.activeProfileId)) {
    activeProfileId = cloud.activeProfileId;
  } else if (local.activeProfileId && mergedMap.has(local.activeProfileId)) {
    activeProfileId = local.activeProfileId;
  } else if (cloud.activeProfileId && mergedMap.has(cloud.activeProfileId)) {
    activeProfileId = cloud.activeProfileId;
  } else {
    activeProfileId = mergedProfiles[0]?.id ?? null;
  }

  const newestMs = Math.max(
    localOverallMs,
    cloudOverallMs,
    ...mergedProfiles.map((p) => getTimestampMs(p.updatedAt)),
    ...Array.from(deletedMap.values()).map((d) => getTimestampMs(d)),
  );
  const newestIso = newestMs > 0 ? new Date(newestMs).toISOString() : new Date().toISOString();

  const mergedCustom = mergeCustomUniverses([], cloud.customUniverses ?? []);
  const activeChangedToCloud =
    Boolean(activeProfileId) &&
    activeProfileId !== local.activeProfileId &&
    (local.profiles.length === 0 || cloudStoreNewer);

  const shouldPushToCloud =
    localWonAnyProfile ||
    (cloud.version ?? 1) < 2 ||
    (localStoreNewer && activeProfileId !== cloud.activeProfileId) ||
    mergedProfiles.length > cloudProfiles.length;

  return {
    merged: {
      activeProfileId,
      profiles: mergedProfiles,
      deletedProfileIds: Array.from(deletedMap.entries()).map(([id, deletedAt]) => ({
        id,
        deletedAt,
      })),
      updatedAt: newestIso,
    },
    customUniverses: mergedCustom,
    shouldPushToCloud,
    switchedFromCloud: cloudWonAnyProfile || activeChangedToCloud,
  };
}

async function compactCharacterImages(char: Character): Promise<Character> {
  const avatar = await compressDataUrl(char.avatar, {
    maxWidth: 256,
    maxHeight: 256,
    quality: 0.8,
    mimeType: 'image/jpeg',
  });
  let galleryPhotos = char.galleryPhotos;
  if (Array.isArray(char.galleryPhotos) && char.galleryPhotos.length > 0) {
    galleryPhotos = await Promise.all(
      char.galleryPhotos.map((url) =>
        compressDataUrl(url, {
          maxWidth: 800,
          maxHeight: 800,
          quality: 0.8,
          mimeType: 'image/jpeg',
        }),
      ),
    );
  }
  return {
    ...char,
    avatar,
    ...(galleryPhotos ? { galleryPhotos } : {}),
  };
}

async function compactGameStateImages(gs: GameState): Promise<GameState> {
  const [player, characters, posts, stories, dmThreads] = await Promise.all([
    compactCharacterImages(gs.player),
    Promise.all(gs.characters.map((c) => compactCharacterImages(c))),
    Promise.all(
      gs.posts.map(async (p) => {
        const compactedPostImage = p.image
          ? await compressDataUrl(p.image, {
              maxWidth: 800,
              maxHeight: 800,
              quality: 0.8,
              mimeType: 'image/jpeg',
            })
          : p.image;
        const compactedComments = await Promise.all(
          (p.comments ?? []).map(async (c) =>
            c.image
              ? {
                  ...c,
                  image: await compressDataUrl(c.image, {
                    maxWidth: 800,
                    maxHeight: 800,
                    quality: 0.8,
                    mimeType: 'image/jpeg',
                  }),
                }
              : c,
          ),
        );
        return {
          ...p,
          ...(compactedPostImage ? { image: compactedPostImage } : {}),
          comments: compactedComments,
        };
      }),
    ),
    Promise.all(
      gs.stories.map(async (s) => ({
        ...s,
        image: await compressDataUrl(s.image, {
          maxWidth: 800,
          maxHeight: 800,
          quality: 0.8,
          mimeType: 'image/jpeg',
        }),
      })),
    ),
    Promise.all(
      (gs.dmThreads ?? []).map(async (t) => ({
        ...t,
        messages: await Promise.all(
          t.messages.map(async (m) =>
            m.image
              ? {
                  ...m,
                  image: await compressDataUrl(m.image, {
                    maxWidth: 800,
                    maxHeight: 800,
                    quality: 0.8,
                    mimeType: 'image/jpeg',
                  }),
                }
              : m,
          ),
        ),
      })),
    ),
  ]);

  return {
    ...gs,
    player,
    characters,
    posts,
    stories,
    dmThreads,
  };
}

/**
 * Ensures any base64 images inside the save payload obey lightweight caps:
 * max 256px for avatars and max 800px JPEG for posts/stories/gallery photos.
 */
export async function compactSavePayloadImages(
  payload: CloudSavePayload,
): Promise<CloudSavePayload> {
  const compactedProfiles = payload.profiles
    ? await Promise.all(
        payload.profiles.map(async (profile) => ({
          ...profile,
          gameState: await compactGameStateImages(profile.gameState),
        })),
      )
    : undefined;

  const activeFromProfiles =
    compactedProfiles?.find((p) => p.id === payload.activeProfileId)?.gameState ??
    compactedProfiles?.[0]?.gameState ??
    null;

  const gameState = payload.gameState
    ? activeFromProfiles && payload.activeProfileId
      ? activeFromProfiles
      : await compactGameStateImages(payload.gameState)
    : activeFromProfiles;

  return {
    ...payload,
    gameState,
    ...(compactedProfiles ? { profiles: compactedProfiles } : {}),
  };
}

export class GoogleDriveSync {
  private readonly fetchFn: typeof fetch;

  constructor(fetchFn?: typeof fetch) {
    this.fetchFn = fetchFn ?? ((input, init) => globalThis.fetch(input, init));
  }

  private async request(
    url: string,
    accessToken: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const fn = this.fetchFn;
    const res = await fn(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(init.headers ?? {}),
      },
    });

    if (res.status === 401) {
      throw new DriveTokenExpiredError();
    }

    if (!res.ok) {
      let detail = '';
      try {
        detail = await res.text();
      } catch {
        detail = '';
      }
      throw new Error(
        `Google Drive API error (${res.status})${detail ? `: ${detail.slice(0, 180)}` : ''}`,
      );
    }

    return res;
  }

  async findAllSaveFiles(accessToken: string): Promise<DriveFileMetadata[]> {
    const q = encodeURIComponent(`name='${DRIVE_SAVE_FILENAME}' and trashed=false`);
    const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&orderBy=modifiedTime%20desc&fields=files(id,name,modifiedTime)`;
    const res = await this.request(url, accessToken, { method: 'GET' });
    const data = (await res.json()) as { files?: DriveFileMetadata[] };
    const files = Array.isArray(data.files) ? [...data.files] : [];
    files.sort((a, b) => getTimestampMs(b.modifiedTime) - getTimestampMs(a.modifiedTime));
    return files;
  }

  async findSaveFile(accessToken: string): Promise<DriveFileMetadata | null> {
    const files = await this.findAllSaveFiles(accessToken);
    return files.length > 0 ? files[0] : null;
  }

  async readSaveFile(accessToken: string, fileId: string): Promise<CloudSavePayload | null> {
    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
    const res = await this.request(url, accessToken, { method: 'GET' });
    const json = (await res.json()) as unknown;
    return parseCloudSaveDocument(json);
  }

  async createSaveFile(
    accessToken: string,
    payload: CloudSavePayload,
  ): Promise<DriveFileMetadata> {
    const compact = await compactSavePayloadImages(payload);
    const { contentType, body } = buildDriveMultipartBody(
      {
        name: DRIVE_SAVE_FILENAME,
        parents: ['appDataFolder'],
      },
      JSON.stringify(compact),
    );

    const url =
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime';
    const res = await this.request(url, accessToken, {
      method: 'POST',
      headers: {
        'Content-Type': contentType,
      },
      body,
    });
    return (await res.json()) as DriveFileMetadata;
  }

  async updateSaveFile(
    accessToken: string,
    fileId: string,
    payload: CloudSavePayload,
  ): Promise<DriveFileMetadata> {
    const compact = await compactSavePayloadImages(payload);
    const { contentType, body } = buildDriveMultipartBody(
      {
        name: DRIVE_SAVE_FILENAME,
      },
      JSON.stringify(compact),
    );

    const url = `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=multipart&fields=id,name,modifiedTime`;
    const res = await this.request(url, accessToken, {
      method: 'PATCH',
      headers: {
        'Content-Type': contentType,
      },
      body,
    });
    return (await res.json()) as DriveFileMetadata;
  }

  async saveGameState(
    accessToken: string,
    payload: CloudSavePayload,
    knownFileId?: string | null,
  ): Promise<DriveFileMetadata> {
    const targetId = knownFileId ?? (await this.findSaveFile(accessToken))?.id;
    if (targetId) {
      return this.updateSaveFile(accessToken, targetId, payload);
    }
    return this.createSaveFile(accessToken, payload);
  }

  async loadLatestSave(
    accessToken: string,
  ): Promise<{ file: DriveFileMetadata; payload: CloudSavePayload; hadDuplicateFiles?: boolean } | null> {
    const files = await this.findAllSaveFiles(accessToken);
    if (files.length === 0) return null;

    const primary = files[0];
    const primaryPayload = await this.readSaveFile(accessToken, primary.id);
    if (!primaryPayload) return null;

    if (files.length === 1) {
      return { file: primary, payload: primaryPayload, hadDuplicateFiles: false };
    }

    // Merge profiles/universes from any older duplicate save files so concurrent devices never lose a profile
    let combinedStore: ProfileStoreState = {
      activeProfileId: primaryPayload.activeProfileId ?? primaryPayload.profiles?.[0]?.id ?? null,
      profiles: primaryPayload.profiles ?? [],
      deletedProfileIds: primaryPayload.deletedProfileIds ?? [],
      updatedAt: primaryPayload.updatedAt || primary.modifiedTime || new Date(0).toISOString(),
    };
    let combinedCustom = primaryPayload.customUniverses ?? [];
    let mergedExtra = false;

    for (const extraFile of files.slice(1, 5)) {
      try {
        const extraPayload = await this.readSaveFile(accessToken, extraFile.id);
        if (!extraPayload) continue;
        const mergeRes = mergeCloudAndLocalProfiles(
          combinedStore,
          extraPayload,
          extraFile.modifiedTime,
        );
        combinedStore = mergeRes.merged;
        combinedCustom = mergeCustomUniverses(combinedCustom, mergeRes.customUniverses);
        if (mergeRes.switchedFromCloud || mergeRes.shouldPushToCloud) {
          mergedExtra = true;
        }
      } catch {
        // Ignore unreadable secondary duplicate file
      }
    }

    const activeRun =
      combinedStore.profiles.find((p) => p.id === combinedStore.activeProfileId)?.gameState ??
      primaryPayload.gameState ??
      null;

    return {
      file: primary,
      hadDuplicateFiles: mergedExtra,
      payload: {
        version: 2,
        updatedAt: combinedStore.updatedAt,
        activeProfileId: combinedStore.activeProfileId,
        profiles: combinedStore.profiles,
        deletedProfileIds: combinedStore.deletedProfileIds,
        gameState: activeRun,
        customUniverses: combinedCustom,
      },
    };
  }
}

export const googleDriveSync = new GoogleDriveSync();
