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

test('parseCloudSaveDocument normalizes legacy v1 save into multi-profile array and parses v2 saves', () => {
  const gs1 = makeMinimalGameState('2026-11-28T06:00:00.000Z');
  const gs2 = makeMinimalGameState('2026-11-28T07:00:00.000Z');
  gs2.player.name = 'Marcus Sterling';

  const fromV1 = parseCloudSaveDocument({
    version: 1,
    updatedAt: gs1.updatedAt,
    gameState: gs1,
    customUniverses: [],
  });
  assert.equal(fromV1?.profiles?.length, 1);
  assert.equal(fromV1?.activeProfileId, 'default-profile');
  assert.equal(fromV1?.profiles?.[0]?.name, 'Elena Vance');

  const fromV2 = parseCloudSaveDocument({
    version: 2,
    updatedAt: '2026-11-28T07:00:00.000Z',
    activeProfileId: 'p2',
    profiles: [
      { id: 'p1', name: 'Elena Main', updatedAt: gs1.updatedAt, gameState: gs1 },
      { id: 'p2', name: 'Marcus Run', updatedAt: gs2.updatedAt, gameState: gs2 },
    ],
    customUniverses: [],
  });
  assert.equal(fromV2?.profiles?.length, 2);
  assert.equal(fromV2?.activeProfileId, 'p2');
  assert.equal(fromV2?.gameState?.player.name, 'Marcus Sterling');
});

test('mergeCloudAndLocalProfiles merges multiple profiles across devices and honors deletions', async () => {
  const {
    createProfileRecord,
    deleteProfileFromStore,
    mergeCloudAndLocalProfiles,
    renameProfileInStore,
    switchProfileInStore,
    upsertProfileInList,
  } = await import('./google-drive-sync');

  const gsA = makeMinimalGameState('2026-11-28T06:00:00.000Z');
  gsA.player.name = 'Elena Vance';
  const profileA = createProfileRecord(gsA, 'Elena Main', 'prof-a');

  const gsB = makeMinimalGameState('2026-11-28T07:00:00.000Z');
  gsB.player.name = 'Marcus Sterling';
  const profileB = createProfileRecord(gsB, 'Marcus Run', 'prof-b');

  // Local device has Profile A (older) and Profile C (new local profile)
  const gsC = makeMinimalGameState('2026-11-28T08:00:00.000Z');
  gsC.player.name = 'Lyra Black';
  const profileC = createProfileRecord(gsC, 'Lyra Run', 'prof-c');

  const localStore = {
    activeProfileId: 'prof-c',
    profiles: upsertProfileInList([profileA], profileC),
    deletedProfileIds: [],
    updatedAt: '2026-11-28T08:00:00.000Z',
  };

  // Cloud has newer Profile A and Profile B
  const gsANewer = makeMinimalGameState('2026-11-28T07:30:00.000Z');
  gsANewer.player.name = 'Elena Vance';
  gsANewer.dayNumber = 9;
  const cloudProfileA = createProfileRecord(gsANewer, 'Elena Main', 'prof-a');

  const res = mergeCloudAndLocalProfiles(localStore, {
    version: 2,
    updatedAt: '2026-11-28T07:30:00.000Z',
    activeProfileId: 'prof-b',
    profiles: [cloudProfileA, profileB],
    deletedProfileIds: [],
    gameState: gsB,
    customUniverses: [],
  });

  // All 3 profiles preserved, Profile A took newer Day 9 version, active stayed prof-c (newer local store)
  assert.equal(res.merged.profiles.length, 3);
  assert.equal(res.merged.profiles.find((p) => p.id === 'prof-a')?.gameState.dayNumber, 9);
  assert.equal(res.merged.activeProfileId, 'prof-c');
  assert.equal(res.shouldPushToCloud, true);

  // Switch, rename, delete lifecycle
  const switched = switchProfileInStore(res.merged, 'prof-b', '2026-11-28T08:05:00.000Z');
  assert.equal(switched.activeProfileId, 'prof-b');

  const renamed = renameProfileInStore(switched, 'prof-b', 'Marcus Hogwarts', '2026-11-28T08:06:00.000Z');
  assert.equal(renamed.profiles.find((p) => p.id === 'prof-b')?.name, 'Marcus Hogwarts');

  const afterDelete = deleteProfileFromStore(renamed, 'prof-b', '2026-11-28T08:10:00.000Z');
  assert.equal(afterDelete.profiles.length, 2);
  assert.notEqual(afterDelete.activeProfileId, 'prof-b');

  // Reconciling with stale cloud that still has prof-b must NOT resurrect prof-b
  const afterStaleMerge = mergeCloudAndLocalProfiles(afterDelete, {
    version: 2,
    updatedAt: '2026-11-28T07:30:00.000Z',
    activeProfileId: 'prof-b',
    profiles: [cloudProfileA, profileB],
    deletedProfileIds: [],
    gameState: gsB,
    customUniverses: [],
  });
  assert.equal(afterStaleMerge.merged.profiles.some((p) => p.id === 'prof-b'), false);
});

test('parseStoredGoogleUser restores valid non-secret profile metadata and rejects invalid strings', async () => {
  const { parseStoredGoogleUser } = await import('./google-drive-sync');
  assert.equal(parseStoredGoogleUser(null), null);
  assert.equal(parseStoredGoogleUser('not-json'), null);
  assert.equal(parseStoredGoogleUser('{}'), null);

  const restored = parseStoredGoogleUser(
    JSON.stringify({
      sub: 'sub-123',
      name: 'Alex Tester',
      email: 'alex@example.com',
      picture: 'https://example.com/a.jpg',
    }),
  );
  assert.deepEqual(restored, {
    sub: 'sub-123',
    name: 'Alex Tester',
    email: 'alex@example.com',
    picture: 'https://example.com/a.jpg',
  });
});

test('GoogleDriveSync.loadLatestSave merges profiles across duplicate Drive save files and preserves newest', async () => {
  const { createProfileRecord } = await import('./google-drive-sync');
  const gsPc = makeMinimalGameState('2026-11-28T09:00:00.000Z');
  gsPc.player.name = 'PC Hero';
  const gsPhone = makeMinimalGameState('2026-11-28T10:00:00.000Z');
  gsPhone.player.name = 'Phone Hero';

  const pcProfile = createProfileRecord(gsPc, 'PC Profile', 'prof-pc');
  const phoneProfile = createProfileRecord(gsPhone, 'Phone Profile', 'prof-phone');

  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('spaces=appDataFolder')) {
      return new Response(
        JSON.stringify({
          files: [
            {
              id: 'file-older',
              name: DRIVE_SAVE_FILENAME,
              modifiedTime: '2026-11-28T09:00:00.000Z',
            },
            {
              id: 'file-newer',
              name: DRIVE_SAVE_FILENAME,
              modifiedTime: '2026-11-28T10:00:00.000Z',
            },
          ],
        }),
        { status: 200 },
      );
    }
    if (url.includes('/files/file-newer?alt=media')) {
      return new Response(
        JSON.stringify({
          version: 2,
          updatedAt: '2026-11-28T10:00:00.000Z',
          activeProfileId: 'prof-phone',
          profiles: [phoneProfile],
          deletedProfileIds: [],
          gameState: gsPhone,
          customUniverses: [],
        }),
        { status: 200 },
      );
    }
    if (url.includes('/files/file-older?alt=media')) {
      return new Response(
        JSON.stringify({
          version: 2,
          updatedAt: '2026-11-28T09:00:00.000Z',
          activeProfileId: 'prof-pc',
          profiles: [pcProfile],
          deletedProfileIds: [],
          gameState: gsPc,
          customUniverses: [],
        }),
        { status: 200 },
      );
    }
    return new Response('Not found', { status: 404 });
  }) as typeof fetch;

  const sync = new GoogleDriveSync(mockFetch);
  const loaded = await sync.loadLatestSave('token-xyz');
  assert.equal(loaded?.file.id, 'file-newer');
  assert.equal(loaded?.hadDuplicateFiles, true);
  assert.equal(loaded?.payload.profiles?.length, 2);
  assert.ok(loaded?.payload.profiles?.some((p) => p.id === 'prof-pc'));
  assert.ok(loaded?.payload.profiles?.some((p) => p.id === 'prof-phone'));
  assert.equal(loaded?.payload.activeProfileId, 'prof-phone');
});

test('mergeCloudAndLocalProfiles syncs gameplay progress inside an existing profile across devices even under clock skew', async () => {
  const { createProfileRecord, getGameStateProgressScore, mergeCloudAndLocalProfiles } =
    await import('./google-drive-sync');

  // PC has profile 'prof-shared' at Day 1 with 0 posts/DMs, but PC clock was slightly ahead
  const gsPcStale = makeMinimalGameState('2026-11-28T10:00:05.000Z');
  gsPcStale.dayNumber = 1;
  const pcProfile = createProfileRecord(gsPcStale, 'Shared Run', 'prof-shared');

  // Phone played the same profile 'prof-shared' up to Day 2, sent DMs with images, posted comments with images, and gained relationship %
  const gsPhoneProgressed = makeMinimalGameState('2026-11-28T10:00:02.000Z');
  gsPhoneProgressed.dayNumber = 2;
  gsPhoneProgressed.posts = [
    {
      id: 'p-1',
      authorId: 'player',
      content: 'Late night in the common room',
      timestamp: 'Just now',
      likes: 42,
      isScandal: false,
      comments: [
        {
          id: 'c-1',
          authorId: 'player',
          authorName: 'Elena Vance',
          authorHandle: '@elenavance',
          authorAvatar: 'https://example.com/a.jpg',
          text: 'Proof from the corridor',
          image: 'https://i.pinimg.com/originals/ab/5f/28/ab5f283bf40aebbc8f8b9986f227ceec.jpg',
          timestamp: 'Just now',
        },
      ],
    },
  ];
  gsPhoneProgressed.dmThreads = [
    {
      characterId: 'hp-draco',
      unreadCount: 0,
      messages: [
        {
          id: 'm-1',
          senderId: 'player',
          text: 'Look at this photo',
          image: 'https://i.pinimg.com/originals/ab/5f/28/ab5f283bf40aebbc8f8b9986f227ceec.jpg',
          timestamp: 'Just now',
        },
      ],
    },
  ];
  const phoneProfile = createProfileRecord(gsPhoneProgressed, 'Shared Run', 'prof-shared');

  assert.ok(getGameStateProgressScore(gsPhoneProgressed) > getGameStateProgressScore(gsPcStale));

  const localStore = {
    activeProfileId: 'prof-shared',
    profiles: [pcProfile],
    deletedProfileIds: [],
    updatedAt: '2026-11-28T10:00:05.000Z',
  };

  const mergedResult = mergeCloudAndLocalProfiles(localStore, {
    version: 2,
    updatedAt: '2026-11-28T10:00:02.000Z',
    activeProfileId: 'prof-shared',
    profiles: [phoneProfile],
    deletedProfileIds: [],
    gameState: gsPhoneProgressed,
    customUniverses: [],
  });

  const syncedProfile = mergedResult.merged.profiles.find((p) => p.id === 'prof-shared');
  assert.equal(syncedProfile?.gameState.dayNumber, 2);
  assert.equal(syncedProfile?.gameState.posts.length, 1);
  assert.equal(
    syncedProfile?.gameState.posts[0]?.comments[0]?.image,
    'https://i.pinimg.com/originals/ab/5f/28/ab5f283bf40aebbc8f8b9986f227ceec.jpg',
  );
  assert.equal(
    syncedProfile?.gameState.dmThreads[0]?.messages[0]?.image,
    'https://i.pinimg.com/originals/ab/5f/28/ab5f283bf40aebbc8f8b9986f227ceec.jpg',
  );
});

test('mergeCloudAndLocalProfiles syncs character and bio (popisek) edits across devices on the same profile', async () => {
  const { createProfileRecord, mergeCloudAndLocalProfiles } = await import('./google-drive-sync');

  const gsDeviceB = makeMinimalGameState('2026-11-28T11:00:00.000Z');
  gsDeviceB.characters = [
    {
      id: 'hp-draco',
      name: 'Draco Malfoy',
      handle: '@d_malfoy',
      role: 'Slytherin Prince',
      bio: 'Original bio on Device B.',
      avatar: 'https://example.com/draco.jpg',
      personality: 'Arrogant, sharp-tongued',
      isNewsAccount: false,
      followers: 4200,
      reputation: 85,
      relationshipScore: 20,
      specialDynamic: 'Rivals',
      dmFrequency: 'medium',
    },
  ];
  const localProfileOnB = createProfileRecord(gsDeviceB, 'Hogwarts Main', 'prof-hogwarts');

  // Device A edits character bio (popisek), name, role, bond dynamic, and player bio on the same Day 3
  const gsDeviceAEdited = makeMinimalGameState('2026-11-28T11:00:15.000Z');
  gsDeviceAEdited.player = {
    ...gsDeviceAEdited.player,
    bio: 'Updated player popisek from hosted app.',
  };
  gsDeviceAEdited.characters = [
    {
      ...gsDeviceB.characters[0],
      name: 'Draco Lucius Malfoy',
      bio: 'Nový upravený popisek postavy uložený na Drive.',
      specialDynamic: 'Secret Crush',
      relationshipScore: 0,
      galleryPhotos: [
        'https://example.com/g1.jpg',
        'https://example.com/g2.jpg',
        'https://example.com/g3.jpg',
        'https://example.com/g4.jpg',
        'https://example.com/g5.jpg',
      ],
    },
  ];
  const cloudProfileFromA = createProfileRecord(gsDeviceAEdited, 'Hogwarts Main', 'prof-hogwarts');

  const mergedResult = mergeCloudAndLocalProfiles(
    {
      activeProfileId: 'prof-hogwarts',
      profiles: [localProfileOnB],
      deletedProfileIds: [],
      updatedAt: '2026-11-28T11:00:00.000Z',
    },
    {
      version: 2,
      updatedAt: '2026-11-28T11:00:15.000Z',
      activeProfileId: 'prof-hogwarts',
      profiles: [cloudProfileFromA],
      deletedProfileIds: [],
      gameState: gsDeviceAEdited,
      customUniverses: [],
    },
  );

  assert.equal(mergedResult.switchedFromCloud, true);
  const syncedProfile = mergedResult.merged.profiles.find((p) => p.id === 'prof-hogwarts');
  assert.equal(syncedProfile?.gameState.player.bio, 'Updated player popisek from hosted app.');
  assert.equal(syncedProfile?.gameState.characters[0]?.name, 'Draco Lucius Malfoy');
  assert.equal(
    syncedProfile?.gameState.characters[0]?.bio,
    'Nový upravený popisek postavy uložený na Drive.',
  );
  assert.equal(syncedProfile?.gameState.characters[0]?.specialDynamic, 'Secret Crush');
  assert.equal(syncedProfile?.gameState.characters[0]?.galleryPhotos?.[0], 'https://example.com/g1.jpg');
});

test('propagateUniverseMediaAcrossProfiles shares saved player photos across all profiles and propagates Universe NPC avatars', async () => {
  const { createProfileRecord, propagateUniverseMediaAcrossProfiles } =
    await import('./google-drive-sync');

  const gsProfile1 = makeMinimalGameState('2026-11-28T12:10:00.000Z');
  gsProfile1.player.galleryPhotos = ['https://i.pinimg.com/originals/11/22/33/shared-player-photo.jpg'];
  gsProfile1.posts = [
    {
      id: 'post-1',
      authorId: 'player',
      content: 'Slytherin common room tonight',
      image: 'https://i.pinimg.com/originals/44/55/66/post-attachment.jpg',
      timestamp: 'Just now',
      likes: 18,
      isScandal: false,
      comments: [],
    },
  ];
  gsProfile1.characters = [
    {
      id: 'hp-draco',
      name: 'Draco Malfoy',
      handle: '@d_malfoy',
      role: 'Slytherin Prince',
      bio: 'Pure-blood loyalty.',
      avatar: 'https://i.pinimg.com/originals/aa/bb/cc/custom-draco-avatar.jpg',
      galleryPhotos: ['https://i.pinimg.com/originals/dd/ee/ff/draco-gallery-1.jpg'],
      personality: 'Arrogant',
      isNewsAccount: false,
      followers: 5000,
      reputation: 90,
      relationshipScore: 35,
      specialDynamic: 'Inner Circle',
      dmFrequency: 'high',
    },
  ];

  const gsProfile2 = makeMinimalGameState('2026-11-28T12:00:00.000Z');
  gsProfile2.player.galleryPhotos = [];
  gsProfile2.characters = [
    {
      id: 'hp-draco',
      name: 'Draco Malfoy',
      handle: '@d_malfoy',
      role: 'Slytherin Prince',
      bio: 'Pure-blood loyalty.',
      avatar: 'https://picsum.photos/seed/hp-draco/200/200',
      personality: 'Arrogant',
      isNewsAccount: false,
      followers: 5000,
      reputation: 90,
      relationshipScore: 10,
      specialDynamic: 'Friends',
      dmFrequency: 'medium',
    },
  ];

  const p1 = createProfileRecord(gsProfile1, 'Blair Run 1', 'prof-1');
  const p2 = createProfileRecord(gsProfile2, 'Blair Run 2', 'prof-2');

  const propagated = propagateUniverseMediaAcrossProfiles([p1, p2], 'prof-1');
  const updatedP2 = propagated.find((p) => p.id === 'prof-2')!;

  // NPC avatar and gallery from Universe in Profile 1 propagated into Profile 2
  assert.equal(
    updatedP2.gameState.characters[0]?.avatar,
    'https://i.pinimg.com/originals/aa/bb/cc/custom-draco-avatar.jpg',
  );
  assert.deepEqual(updatedP2.gameState.characters[0]?.galleryPhotos, [
    'https://i.pinimg.com/originals/dd/ee/ff/draco-gallery-1.jpg',
  ]);

  // Player photos from Profile 1 are also saved on Profile 2
  assert.ok(
    updatedP2.gameState.player.galleryPhotos?.includes(
      'https://i.pinimg.com/originals/11/22/33/shared-player-photo.jpg',
    ),
  );
  assert.ok(
    updatedP2.gameState.player.galleryPhotos?.includes(
      'https://i.pinimg.com/originals/44/55/66/post-attachment.jpg',
    ),
  );
});

test('newly created Harry Potter profile inherits custom NPC avatars from older Blair Waldorf profile over built-in portrait seeds', async () => {
  const {
    applyUniverseMediaRegistryToGameState,
    createProfileRecord,
    extractUniverseMediaRegistry,
    propagateUniverseMediaAcrossProfiles,
  } = await import('./google-drive-sync');

  const blairOld = makeMinimalGameState('2026-11-28T10:00:00.000Z');
  blairOld.player.name = 'Blair Waldorf';
  blairOld.characters = [
    {
      id: 'hp-draco',
      name: 'Draco Malfoy',
      handle: '@draco.malfoy',
      role: 'Slytherin Prefect',
      bio: 'Pure-blood heir.',
      avatar: 'data:image/jpeg;base64,/9j/customDracoPhoto',
      personality: 'Sharp',
      isNewsAccount: false,
      followers: 5000,
      reputation: 90,
      relationshipScore: 25,
      specialDynamic: 'Rivals',
      dmFrequency: 'high',
    },
    {
      id: 'hp-harry',
      name: 'Harry Potter',
      handle: '@hp.seeker',
      role: 'Gryffindor Seeker',
      bio: 'Quidditch captain.',
      avatar: 'https://i.pinimg.com/originals/99/88/77/custom-harry.jpg',
      personality: 'Loyal',
      isNewsAccount: false,
      followers: 6000,
      reputation: 92,
      relationshipScore: 15,
      specialDynamic: 'Friends',
      dmFrequency: 'medium',
    },
  ];
  const blairProfile = createProfileRecord(blairOld, 'Blair Waldorf', 'prof-blair');

  // Newly created HP profile has a NEWER timestamp and built-in /images/portrait_* default avatars
  const freshNewRun = makeMinimalGameState('2026-11-28T14:30:00.000Z');
  freshNewRun.player.name = 'New Student';
  freshNewRun.characters = [
    {
      ...blairOld.characters[0],
      avatar: '/images/portrait_draco_genz.jpg',
      relationshipScore: 0,
    },
    {
      ...blairOld.characters[1],
      avatar: '/images/portrait_harry_genz.jpg',
      relationshipScore: 0,
    },
  ];
  // 1. Direct registry extraction & application on creation
  const registry = extractUniverseMediaRegistry([blairProfile]);
  const hydratedFresh = applyUniverseMediaRegistryToGameState(freshNewRun, registry);
  assert.equal(
    hydratedFresh.characters.find((c) => c.id === 'hp-draco')?.avatar,
    'data:image/jpeg;base64,/9j/customDracoPhoto',
  );
  assert.equal(
    hydratedFresh.characters.find((c) => c.id === 'hp-harry')?.avatar,
    'https://i.pinimg.com/originals/99/88/77/custom-harry.jpg',
  );

  // 2. Propagation across profiles must NOT let newer fresh profile overwrite older Blair custom avatars with default seeds
  const freshProfile = createProfileRecord(freshNewRun, 'New HP Profile', 'prof-new');
  const propagated = propagateUniverseMediaAcrossProfiles([blairProfile, freshProfile], 'prof-new');
  const updatedNew = propagated.find((p) => p.id === 'prof-new')!;
  const updatedBlair = propagated.find((p) => p.id === 'prof-blair')!;
  assert.equal(
    updatedNew.gameState.characters.find((c) => c.id === 'hp-draco')?.avatar,
    'data:image/jpeg;base64,/9j/customDracoPhoto',
  );
  assert.equal(
    updatedNew.gameState.characters.find((c) => c.id === 'hp-harry')?.avatar,
    'https://i.pinimg.com/originals/99/88/77/custom-harry.jpg',
  );
  assert.equal(
    updatedBlair.gameState.characters.find((c) => c.id === 'hp-draco')?.avatar,
    'data:image/jpeg;base64,/9j/customDracoPhoto',
  );
});

