import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRIVE_SAVE_FILENAME,
  DriveTokenExpiredError,
  GoogleDriveSync,
  buildDriveMultipartBody,
  mergeCustomUniverses,
  parseCloudSaveDocument,
  resolveCloudVsLocalSave,
} from './google-drive-sync';
import type { GameState, UniverseConfig } from './types';

function makeMinimalGameState(updatedAt: string): GameState {
  return {
    version: 1,
    activeUniverseId: 'harry-potter',
    gameMode: 'goal',
    dayNumber: 3,
    player: {
      id: 'player',
      name: 'Elena Vance',
      handle: '@elenavance',
      role: 'New Student',
      bio: 'From NYC.',
      avatar: 'https://example.com/a.jpg',
      personality: 'Bold',
      isNewsAccount: false,
      isPlayer: true,
      followers: 1200,
      reputation: 64,
      relationshipScore: 0,
      specialDynamic: 'Friends',
      dmFrequency: 'medium',
    },
    universes: [],
    characters: [],
    posts: [],
    stories: [],
    dmThreads: [],
    activityHistory: [],
    notifications: [],
    currentActNumber: 1,
    acts: [],
    storyCompleted: false,
    completedActivitiesCount: 0,
    createdAt: '2026-11-28T00:00:00.000Z',
    updatedAt,
  };
}

test('resolveCloudVsLocalSave picks the newest save across devices', () => {
  assert.equal(
    resolveCloudVsLocalSave({
      hasLocalGameState: false,
      hasCloudGameState: true,
      cloudUpdatedAt: '2026-11-28T05:00:00.000Z',
    }),
    'use_cloud',
  );

  assert.equal(
    resolveCloudVsLocalSave({
      hasLocalGameState: true,
      localUpdatedAt: '2026-11-28T05:00:00.000Z',
      hasCloudGameState: false,
    }),
    'use_local',
  );

  assert.equal(
    resolveCloudVsLocalSave({
      hasLocalGameState: true,
      localUpdatedAt: '2026-11-28T05:00:00.000Z',
      hasCloudGameState: true,
      cloudUpdatedAt: '2026-11-28T05:05:00.000Z',
    }),
    'use_cloud',
  );

  assert.equal(
    resolveCloudVsLocalSave({
      hasLocalGameState: true,
      localUpdatedAt: '2026-11-28T05:10:00.000Z',
      hasCloudGameState: true,
      cloudUpdatedAt: '2026-11-28T05:05:00.000Z',
      cloudModifiedTime: '2026-11-28T05:05:00.000Z',
    }),
    'use_local',
  );

  // Within 1 second tolerance should treat as equal
  assert.equal(
    resolveCloudVsLocalSave({
      hasLocalGameState: true,
      localUpdatedAt: '2026-11-28T05:05:00.400Z',
      hasCloudGameState: true,
      cloudUpdatedAt: '2026-11-28T05:05:00.900Z',
    }),
    'equal',
  );
});

test('buildDriveMultipartBody constructs valid appDataFolder multipart payload', () => {
  const { contentType, body } = buildDriveMultipartBody(
    { name: DRIVE_SAVE_FILENAME, parents: ['appDataFolder'] },
    JSON.stringify({ hello: 'world' }),
    'test_boundary',
  );
  assert.equal(contentType, 'multipart/related; boundary=test_boundary');
  assert.ok(body.includes('--test_boundary'));
  assert.ok(body.includes('"parents":["appDataFolder"]'));
  assert.ok(body.includes('"hello":"world"'));
  assert.ok(body.endsWith('--test_boundary--'));
});

test('parseCloudSaveDocument handles envelope and raw GameState formats', () => {
  const gs = makeMinimalGameState('2026-11-28T06:00:00.000Z');
  const envelope = parseCloudSaveDocument({
    version: 1,
    updatedAt: gs.updatedAt,
    gameState: gs,
    customUniverses: [],
  });
  assert.equal(envelope?.gameState?.dayNumber, 3);
  assert.equal(envelope?.updatedAt, '2026-11-28T06:00:00.000Z');

  const raw = parseCloudSaveDocument(gs);
  assert.equal(raw?.gameState?.player.name, 'Elena Vance');
});

test('mergeCustomUniverses deduplicates by id preserving updates', () => {
  const u1 = { id: 'u-1', name: 'Old' } as UniverseConfig;
  const u1Updated = { id: 'u-1', name: 'New' } as UniverseConfig;
  const u2 = { id: 'u-2', name: 'Second' } as UniverseConfig;

  const merged = mergeCustomUniverses([u1], [u1Updated, u2]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((u) => u.id === 'u-1')?.name, 'New');
  assert.equal(merged.find((u) => u.id === 'u-2')?.name, 'Second');
});

test('GoogleDriveSync calls Drive REST v3 endpoints and throws DriveTokenExpiredError on 401', async () => {
  const calls: Array<{ url: string; method: string }> = [];
  const gs = makeMinimalGameState('2026-11-28T07:00:00.000Z');

  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';
    calls.push({ url, method });

    if (url.includes('spaces=appDataFolder') && method === 'GET') {
      return new Response(
        JSON.stringify({
          files: [{ id: 'file-123', name: DRIVE_SAVE_FILENAME, modifiedTime: gs.updatedAt }],
        }),
        { status: 200 },
      );
    }
    if (url.includes('/files/file-123?alt=media')) {
      return new Response(
        JSON.stringify({
          version: 1,
          updatedAt: gs.updatedAt,
          gameState: gs,
          customUniverses: [],
        }),
        { status: 200 },
      );
    }
    if (url.includes('/upload/drive/v3/files/file-123') && method === 'PATCH') {
      return new Response(
        JSON.stringify({ id: 'file-123', name: DRIVE_SAVE_FILENAME, modifiedTime: gs.updatedAt }),
        { status: 200 },
      );
    }
    if (url.includes('/upload/drive/v3/files?') && method === 'POST') {
      return new Response(
        JSON.stringify({ id: 'file-new', name: DRIVE_SAVE_FILENAME, modifiedTime: gs.updatedAt }),
        { status: 200 },
      );
    }
    return new Response('Unauthorized', { status: 401 });
  }) as typeof fetch;

  const sync = new GoogleDriveSync(mockFetch);
  const loaded = await sync.loadLatestSave('token-abc');
  assert.equal(loaded?.file.id, 'file-123');
  assert.equal(loaded?.payload.gameState?.player.name, 'Elena Vance');

  const patched = await sync.saveGameState(
    'token-abc',
    { version: 1, updatedAt: gs.updatedAt, gameState: gs, customUniverses: [] },
    'file-123',
  );
  assert.equal(patched.id, 'file-123');

  const created = await sync.createSaveFile('token-abc', {
    version: 1,
    updatedAt: gs.updatedAt,
    gameState: gs,
    customUniverses: [],
  });
  assert.equal(created.id, 'file-new');

  // Verify 401 triggers DriveTokenExpiredError
  const expiredSync = new GoogleDriveSync(
    (async () => new Response('Token expired', { status: 401 })) as typeof fetch,
  );
  await assert.rejects(
    () => expiredSync.findSaveFile('expired-token'),
    (err: unknown) => err instanceof DriveTokenExpiredError,
  );

  assert.ok(calls.some((c) => c.method === 'GET' && c.url.includes('spaces=appDataFolder')));
  assert.ok(calls.some((c) => c.method === 'PATCH' && c.url.includes('uploadType=multipart')));
  assert.ok(calls.some((c) => c.method === 'POST' && c.url.includes('uploadType=multipart')));
});
