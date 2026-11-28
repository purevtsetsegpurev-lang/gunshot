import type { Character, GameState, UniverseConfig } from './types';
import { compressDataUrl } from './image-compression';

export const GOOGLE_DRIVE_SCOPES =
  'https://www.googleapis.com/auth/drive.appdata openid profile email';
export const DRIVE_SAVE_FILENAME = 'status_pulse_save.json';
export const GSI_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

export interface GoogleUserProfile {
  sub?: string;
  name: string;
  email: string;
  picture?: string;
}

export interface DriveFileMetadata {
  id: string;
  name: string;
  modifiedTime?: string;
}

export interface CloudSavePayload {
  version: number;
  updatedAt: string;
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
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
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

  // Direct CloudSavePayload envelope
  if ('gameState' in obj || 'customUniverses' in obj) {
    const gameState =
      obj.gameState && typeof obj.gameState === 'object'
        ? (obj.gameState as GameState)
        : null;
    const customUniverses = Array.isArray(obj.customUniverses)
      ? (obj.customUniverses as UniverseConfig[])
      : [];
    const updatedAt =
      typeof obj.updatedAt === 'string'
        ? obj.updatedAt
        : gameState?.updatedAt || new Date(0).toISOString();
    return {
      version: typeof obj.version === 'number' ? obj.version : 1,
      updatedAt,
      gameState,
      customUniverses,
    };
  }

  // Fallback if raw GameState JSON was saved directly
  if ('player' in obj && 'characters' in obj) {
    const gs = obj as unknown as GameState;
    return {
      version: 1,
      updatedAt: gs.updatedAt || new Date(0).toISOString(),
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

/**
 * Ensures any base64 images inside the save payload obey lightweight caps:
 * max 256px for avatars and max 800px JPEG for posts/stories/gallery photos.
 */
export async function compactSavePayloadImages(
  payload: CloudSavePayload,
): Promise<CloudSavePayload> {
  if (!payload.gameState) return payload;
  const gs = payload.gameState;

  const [player, characters, posts, stories] = await Promise.all([
    compactCharacterImages(gs.player),
    Promise.all(gs.characters.map((c) => compactCharacterImages(c))),
    Promise.all(
      gs.posts.map(async (p) =>
        p.image
          ? {
              ...p,
              image: await compressDataUrl(p.image, {
                maxWidth: 800,
                maxHeight: 800,
                quality: 0.8,
                mimeType: 'image/jpeg',
              }),
            }
          : p,
      ),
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
  ]);

  return {
    ...payload,
    gameState: {
      ...gs,
      player,
      characters,
      posts,
      stories,
    },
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

  async findSaveFile(accessToken: string): Promise<DriveFileMetadata | null> {
    const q = encodeURIComponent(`name='${DRIVE_SAVE_FILENAME}' and trashed=false`);
    const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)`;
    const res = await this.request(url, accessToken, { method: 'GET' });
    const data = (await res.json()) as { files?: DriveFileMetadata[] };
    const files = Array.isArray(data.files) ? data.files : [];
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
  ): Promise<{ file: DriveFileMetadata; payload: CloudSavePayload } | null> {
    const file = await this.findSaveFile(accessToken);
    if (!file) return null;
    const payload = await this.readSaveFile(accessToken, file.id);
    if (!payload) return null;
    return { file, payload };
  }
}

export const googleDriveSync = new GoogleDriveSync();
