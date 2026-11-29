import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CHARACTER_RECENT_MEMORY,
  MAX_NEWS_AUTO_COMMENTS,
  MAX_STUDENT_AUTO_COMMENTS,
  STANDARD_REPUTATION_TARGET,
  advanceQuestProgress,
  appendRecentMemory,
  applyRelationshipPercentDelta,
  buildCommentChainList,
  calculateRealisticFollowerGain,
  canAddAutonomousComment,
  clampRelationship,
  clampRelationshipPercentDelta,
  clampReputation,
  formatCompactNumber,
  getDynamicEmoji,
  getRelationshipTierInfo,
  getTargetCommentCount,
  isSafeImageUrl,
  parseActivitySegments,
  pickNpcForAutonomousDm,
  relationshipScoreToPercent,
  SPECIAL_DYNAMICS,
} from './game-rules';
import {
  GOSSIP_GIRL_CHARACTER,
  HP_CHARACTERS,
  HP_INITIAL_POSTS,
  HP_INITIAL_STORIES,
} from './data/hp-story';
import {
  PREBUILT_UNIVERSES,
  createInitialGameState,
  ensureGossipGirlInCharacters,
} from './data/universes';
import { CURATED_SCENE_PINS, pickBestCuratedScene } from './server/pinterest-photos';
import type { StoryAct } from './types';

test('unified friendship bar starts at 0 (0% Stranger), scales 0-100%, enforces ±3% situational cap, and initializes all relationships to 0', () => {
  const stranger = getRelationshipTierInfo(0);
  assert.equal(stranger.tierLabel, 'Stranger');
  assert.equal(stranger.emoji, '👋');
  assert.equal(stranger.friendshipPercent, 0);
  assert.equal(stranger.nextTierLabel, 'Acquaintance');
  assert.equal(stranger.pointsToNextTier, 15);

  const acquaintance = getRelationshipTierInfo(15);
  assert.equal(acquaintance.tierLabel, 'Acquaintance');
  assert.equal(acquaintance.emoji, '🙂');
  assert.equal(acquaintance.friendshipPercent, 15);
  assert.equal(acquaintance.nextTierLabel, 'Close');
  assert.equal(acquaintance.pointsToNextTier, 20);

  const close = getRelationshipTierInfo(35);
  assert.equal(close.tierLabel, 'Close');
  assert.equal(close.emoji, '🤝');
  assert.equal(close.friendshipPercent, 35);
  assert.equal(close.nextTierLabel, 'Trusted');
  assert.equal(close.pointsToNextTier, 25);

  const trusted = getRelationshipTierInfo(60);
  assert.equal(trusted.tierLabel, 'Trusted');
  assert.equal(trusted.emoji, '✨');
  assert.equal(trusted.friendshipPercent, 60);
  assert.equal(trusted.nextTierLabel, 'Unbreakable');
  assert.equal(trusted.pointsToNextTier, 25);

  const unbreakable = getRelationshipTierInfo(85);
  assert.equal(unbreakable.tierLabel, 'Unbreakable');
  assert.equal(unbreakable.emoji, '🌟');
  assert.equal(unbreakable.nextTierLabel, null);
  assert.equal(unbreakable.pointsToNextTier, 0);
  assert.equal(relationshipScoreToPercent(100), 100);
  assert.equal(relationshipScoreToPercent(0), 0);

  // Strict ±3% cap per situation
  assert.equal(clampRelationshipPercentDelta(12), 3);
  assert.equal(clampRelationshipPercentDelta(-9), -3);
  assert.equal(clampRelationshipPercentDelta(2.4), 2);
  assert.equal(clampRelationshipPercentDelta(-1.2), -1);
  assert.equal(clampRelationshipPercentDelta(0), 0);

  // Applying +3% from 0% (score 0) yields 3% (score 3), applying -3% from 10% yields 7%
  const up = applyRelationshipPercentDelta(0, 10);
  assert.equal(up.nextScore, 3);
  assert.equal(up.appliedPercentDelta, 3);
  assert.equal(up.nextPercent, 3);

  const down = applyRelationshipPercentDelta(10, -10);
  assert.equal(down.nextScore, 7);
  assert.equal(down.appliedPercentDelta, -3);
  assert.equal(down.nextPercent, 7);

  // All relationships automatically start at 0 at the beginning of a game
  const initialGs = createInitialGameState({
    universe: PREBUILT_UNIVERSES[0],
    gameMode: 'goal',
  });
  assert.ok(initialGs.characters.length > 0);
  for (const c of initialGs.characters) {
    assert.equal(c.relationshipScore, 0, `Character ${c.name} should start at 0 relationshipScore`);
  }

  // Bond tags remain distinct from unified Friendship Bar
  assert.ok(SPECIAL_DYNAMICS.includes('Crush'));
  assert.ok(SPECIAL_DYNAMICS.includes('Found Family'));
  assert.ok(SPECIAL_DYNAMICS.includes('Situationship'));
  assert.equal(getDynamicEmoji('Enemies'), '🔥');
  assert.equal(getDynamicEmoji('Mentor'), '🦉');
  assert.equal(getDynamicEmoji('Crush'), '💗');
  assert.equal(clampRelationship(140), 100);
  assert.equal(clampRelationship(-250), 0);
});

test('Reputation standard target is 100 and clampReputation allows exceeding 100 while preventing negative values', () => {
  assert.equal(STANDARD_REPUTATION_TARGET, 100);
  assert.equal(clampReputation(52), 52);
  assert.equal(clampReputation(100), 100);
  assert.equal(clampReputation(135), 135);
  assert.equal(clampReputation(-12), 0);
});

test('DM intensity weighting prioritizes high-frequency non-news unblocked NPCs', () => {
  const sample = [
    { id: 'news', isNewsAccount: true, dmFrequency: 'high' as const },
    { id: 'blocked-npc', isNewsAccount: false, isBlocked: true, dmFrequency: 'high' as const },
    { id: 'low-npc', isNewsAccount: false, dmFrequency: 'low' as const },
    { id: 'high-npc', isNewsAccount: false, dmFrequency: 'high' as const },
  ];
  // Total weight = 1 + 6 = 7 (news & blocked excluded)
  const picked = pickNpcForAutonomousDm(sample, 0.5);
  assert.equal(picked?.id, 'high-npc');

  const lowPicked = pickNpcForAutonomousDm(sample, 0.01);
  assert.equal(lowPicked?.id, 'low-npc');
});

test('follower gain remains strictly realistic within 85 to 1850', () => {
  const lowGain = calculateRealisticFollowerGain({
    currentFollowers: 100,
    isScandal: false,
    engagementQuality: 0,
    seed: 0,
  });
  assert.ok(lowGain >= 85 && lowGain <= 1850);

  const highScandalGain = calculateRealisticFollowerGain({
    currentFollowers: 2500000,
    isScandal: true,
    engagementQuality: 1,
    seed: 1,
  });
  assert.ok(highScandalGain >= 85 && highScandalGain <= 1850);
  assert.equal(highScandalGain, 1850);
});

test('comment counts cap at max 6 for student posts and max 26 for news posts (overridable only when player joins)', () => {
  assert.equal(MAX_STUDENT_AUTO_COMMENTS, 6);
  assert.equal(MAX_NEWS_AUTO_COMMENTS, 26);

  assert.ok(getTargetCommentCount(800, false) <= MAX_STUDENT_AUTO_COMMENTS);
  assert.ok(getTargetCommentCount(10000, false) <= MAX_STUDENT_AUTO_COMMENTS);
  assert.ok(getTargetCommentCount(40000, false) <= MAX_STUDENT_AUTO_COMMENTS);
  assert.ok(getTargetCommentCount(120000, false) <= MAX_STUDENT_AUTO_COMMENTS);
  assert.ok(getTargetCommentCount(12000, true) <= MAX_STUDENT_AUTO_COMMENTS);
  assert.equal(getTargetCommentCount(90000, true), 6);
  assert.equal(getTargetCommentCount(132000, true, true, 72), 26);

  // Student post: blocks adding a 7th autonomous comment unless player participated
  const sixNpcComments = Array.from({ length: 6 }, (_, i) => ({ authorId: `npc-${i}` }));
  assert.equal(canAddAutonomousComment({ comments: sixNpcComments }, false, 'player'), false);
  assert.equal(
    canAddAutonomousComment({ comments: [...sixNpcComments, { authorId: 'player' }] }, false, 'player'),
    true,
  );

  // News post: blocks adding a 27th autonomous comment unless player participated
  const twentySixNpcComments = Array.from({ length: 26 }, (_, i) => ({ authorId: `npc-${i}` }));
  assert.equal(canAddAutonomousComment({ comments: twentySixNpcComments }, true, 'player'), false);
  assert.equal(
    canAddAutonomousComment(
      { comments: [...twentySixNpcComments, { authorId: 'player' }] },
      true,
      'player',
    ),
    true,
  );
});

test('4-quest milestones unlock next act sequentially up to story completion', () => {
  const sampleActs: StoryAct[] = [
    {
      actNumber: 1,
      title: 'Act 1',
      chapterGroup: 'Book I',
      summary: 'Arrival',
      quests: [
        { id: 'q1', label: 'Post once', type: 'post', targetCount: 1, currentCount: 0, completed: false },
        { id: 'q2', label: 'Reply once', type: 'reply', targetCount: 1, currentCount: 0, completed: false },
        { id: 'q3', label: 'Send DM', type: 'dm', targetCount: 1, currentCount: 0, completed: false },
        { id: 'q4', label: 'Run Activity', type: 'activity', targetCount: 1, currentCount: 0, completed: false },
      ],
    },
    {
      actNumber: 2,
      title: 'Act 2',
      chapterGroup: 'Book I',
      summary: 'Aftermath',
      quests: [
        { id: 'q5', label: 'Share Story', type: 'story', targetCount: 1, currentCount: 0, completed: false },
        { id: 'q6', label: 'Like post', type: 'like', targetCount: 1, currentCount: 0, completed: false },
        { id: 'q7', label: 'Post update', type: 'post', targetCount: 1, currentCount: 0, completed: false },
        { id: 'q8', label: 'DM ally', type: 'dm', targetCount: 1, currentCount: 0, completed: false },
      ],
    },
  ];

  let res = advanceQuestProgress(sampleActs, 1, 'post');
  assert.equal(res.currentActNumber, 1);
  assert.equal(res.actUnlocked, false);

  res = advanceQuestProgress(res.acts, res.currentActNumber, 'reply');
  res = advanceQuestProgress(res.acts, res.currentActNumber, 'dm');
  res = advanceQuestProgress(res.acts, res.currentActNumber, 'activity');

  assert.equal(res.actUnlocked, true);
  assert.equal(res.currentActNumber, 2);
  assert.equal(res.storyCompleted, false);

  res = advanceQuestProgress(res.acts, res.currentActNumber, 'story');
  res = advanceQuestProgress(res.acts, res.currentActNumber, 'like');
  res = advanceQuestProgress(res.acts, res.currentActNumber, 'post');
  res = advanceQuestProgress(res.acts, res.currentActNumber, 'dm');
  assert.equal(res.storyCompleted, true);
});

test('activity segment parser converts unprompted AI player dialogue to narration by default, and preserves player dialogue when allowPlayerDialogue is true', () => {
  const sampleSegments = [
    { type: 'narration', text: 'Rain hits the stone battlements.' },
    { type: 'dialogue', speakerName: 'Draco Malfoy', text: 'Where did you learn that cadence?' },
    { type: 'dialogue', speakerId: 'player', speakerName: 'Clara Vance', text: 'Right here in the courtyard.' },
    { type: 'dialogue', speakerName: 'You', text: 'I am not backing down.' },
    { type: 'narration', text: '   ' },
  ];

  const defaultParsed = parseActivitySegments(sampleSegments, {
    id: 'player',
    name: 'Clara Vance',
    handle: '@claravance',
  });
  assert.equal(defaultParsed.length, 4);
  assert.equal(defaultParsed[0].type, 'narration');
  assert.equal(defaultParsed[1].type, 'dialogue');
  assert.equal(defaultParsed[1].speakerName, 'Draco Malfoy');
  // Unprompted player dialogue converted to narration by default
  assert.equal(defaultParsed[2].type, 'narration');
  assert.equal(defaultParsed[2].speakerName, undefined);
  assert.equal(defaultParsed[3].type, 'narration');
  assert.equal(defaultParsed[3].speakerName, undefined);

  // When player explicitly writes/alters what their character says (allowPlayerDialogue: true), it is preserved as dialogue
  const playerDialogueAllowed = parseActivitySegments(sampleSegments, {
    id: 'player',
    name: 'Clara Vance',
    handle: '@claravance',
    allowPlayerDialogue: true,
  });
  assert.equal(playerDialogueAllowed.length, 4);
  assert.equal(playerDialogueAllowed[2].type, 'dialogue');
  assert.equal(playerDialogueAllowed[2].speakerName, 'Clara Vance');
  assert.equal(playerDialogueAllowed[2].speakerId, 'player');
  assert.equal(playerDialogueAllowed[3].type, 'dialogue');
  assert.equal(playerDialogueAllowed[3].speakerName, 'Clara Vance');
});

test('image URL validator rejects unsafe protocols and allows valid paths', () => {
  assert.equal(isSafeImageUrl('/images/portrait_protagonist.jpg'), true);
  assert.equal(isSafeImageUrl('https://example.com/photo.jpg'), true);
  assert.equal(isSafeImageUrl('data:image/png;base64,AAA'), true);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl(''), false);
  assert.equal(formatCompactNumber(14250), '14.3K');
});

test('Hogwarts platform enforces 70+ students-only cast, includes Gossip Girl (@gossipgirl), and 50%+ replies on school newspapers', () => {
  const students = HP_CHARACTERS.filter((c) => !c.isNewsAccount);
  const papers = HP_CHARACTERS.filter((c) => c.isNewsAccount);

  assert.ok(students.length >= 70, `Expected at least 70 students, got ${students.length}`);
  assert.equal(papers.length, 3);
  assert.ok(
    papers.some((p) => p.id === GOSSIP_GIRL_CHARACTER.id && p.handle === '@gossipgirl'),
    'Gossip Girl (@gossipgirl) anonymous gossip account must be present',
  );

  // ensureGossipGirlInCharacters injects Gossip Girl into any character list missing it
  const injected = ensureGossipGirlInCharacters([]);
  assert.equal(injected.length, 1);
  assert.equal(injected[0].handle, '@gossipgirl');
  assert.equal(injected[0].isNewsAccount, true);

  const bannedNonStudents = [
    'Remus Lupin',
    'Evelyn Vance',
    'Albus Dumbledore',
    'Sirius Black',
    'Gellert Grindelwald',
    'Cassian Vane',
    'Lord Voldemort',
    'Arthur Vance',
    'Oliver Wood',
  ];
  for (const name of bannedNonStudents) {
    assert.equal(
      HP_CHARACTERS.some((c) => c.name === name),
      false,
      `Non-student ${name} should not have a platform account`,
    );
  }

  const newsPosts = HP_INITIAL_POSTS.filter((p) =>
    papers.some((paper) => paper.id === p.authorId),
  );
  const studentPosts = HP_INITIAL_POSTS.filter(
    (p) => !papers.some((paper) => paper.id === p.authorId),
  );
  assert.ok(newsPosts.length >= 2);
  for (const np of newsPosts) {
    assert.ok(
      np.comments.length > 0 && np.comments.length <= MAX_NEWS_AUTO_COMMENTS,
      `School newspaper post ${np.id} must have 1..${MAX_NEWS_AUTO_COMMENTS} comments (got ${np.comments.length})`,
    );
  }
  for (const sp of studentPosts) {
    assert.ok(
      sp.comments.length <= MAX_STUDENT_AUTO_COMMENTS,
      `Student post ${sp.id} must have at most ${MAX_STUDENT_AUTO_COMMENTS} comments (got ${sp.comments.length})`,
    );
  }
});

test('NPC feed posts contain zero photos while stories and presets use matching Pinterest photos', () => {
  for (const post of HP_INITIAL_POSTS) {
    assert.equal(post.image, undefined, `NPC post ${post.id} must be text-only (photos only in stories)`);
  }
  for (const story of HP_INITIAL_STORIES) {
    assert.ok(story.image.startsWith('https://i.pinimg.com/'), `HP story ${story.id} should use Pinterest image`);
  }
  for (const uni of PREBUILT_UNIVERSES) {
    for (const post of uni.initialPosts) {
      assert.equal(post.image, undefined, `Universe ${uni.id} NPC post ${post.id} must be text-only`);
    }
    for (const preset of uni.storyPresets) {
      assert.ok(
        preset.image.startsWith('https://i.pinimg.com/'),
        `Universe ${uni.id} preset "${preset.label}" should use Pinterest image`,
      );
    }
    for (const story of uni.initialStories) {
      assert.ok(
        story.image.startsWith('https://i.pinimg.com/'),
        `Universe ${uni.id} story ${story.id} should use Pinterest image`,
      );
    }
  }
});

test('curated Pinterest scene matcher strictly aligns with caption text and active universe', () => {
  const hpPotions = pickBestCuratedScene(
    'cauldron potions bottles',
    'Harry Potter Universe',
    'Late brewing in Potions dungeon before Snape inspects.',
  );
  const hpQuidditch = pickBestCuratedScene(
    'quidditch morning drills',
    'Harry Potter Universe',
    '6am broom drills on the misty pitch.',
  );
  const twilightBeach = pickBestCuratedScene(
    'driftwood foggy coast',
    'Twilight Universe',
    'Bonfire weather down at La Push beach.',
  );
  const esportsArena = pickBestCuratedScene(
    'lan major crowd stage',
    'Esports & Stream Hype',
    'Crowd mics at Berlin arena tonight.',
  );

  assert.notEqual(hpPotions, hpQuidditch);
  assert.ok(
    CURATED_SCENE_PINS.some((p) => p.universe === 'harry-potter' && p.url === hpPotions),
  );
  assert.ok(
    CURATED_SCENE_PINS.some((p) => p.universe === 'harry-potter' && p.url === hpQuidditch),
  );
  assert.ok(
    CURATED_SCENE_PINS.some((p) => p.universe === 'twilight' && p.url === twilightBeach),
  );
  assert.ok(
    CURATED_SCENE_PINS.some((p) => p.universe === 'esports' && p.url === esportsArena),
  );
});

test('getCommentThreadSlice keeps comments collapsed by default and reveals 5 per batch', async () => {
  const { getCommentThreadSlice } = await import('./game-rules');
  const items = Array.from({ length: 13 }, (_, i) => ({ id: i + 1 }));

  const closed = getCommentThreadSlice(items, false, 5);
  assert.equal(closed.displayed.length, 0);
  assert.equal(closed.remainingCount, 13);

  const firstPage = getCommentThreadSlice(items, true, 5);
  assert.equal(firstPage.displayed.length, 5);
  assert.equal(firstPage.remainingCount, 8);
  assert.equal(firstPage.nextBatchSize, 5);

  const secondPage = getCommentThreadSlice(items, true, 10);
  assert.equal(secondPage.displayed.length, 10);
  assert.equal(secondPage.remainingCount, 3);
  assert.equal(secondPage.nextBatchSize, 3);

  const thirdPage = getCommentThreadSlice(items, true, 15);
  assert.equal(thirdPage.displayed.length, 13);
  assert.equal(thirdPage.remainingCount, 0);
  assert.equal(thirdPage.nextBatchSize, 0);
});

test('sanitizeAiCommentText rejects bare numbers and @mention + index leaks while preserving natural replies', async () => {
  const { sanitizeAiCommentText } = await import('./game-rules');

  assert.equal(sanitizeAiCommentText('0'), null);
  assert.equal(sanitizeAiCommentText('3'), null);
  assert.equal(sanitizeAiCommentText(' 12 '), null);
  assert.equal(sanitizeAiCommentText('#2'), null);
  assert.equal(sanitizeAiCommentText('(0)'), null);
  assert.equal(sanitizeAiCommentText('@lav.astrology 0', '@lav.astrology'), null);
  assert.equal(sanitizeAiCommentText('@pansy.velvet 3', '@pansy.velvet'), null);
  assert.equal(sanitizeAiCommentText('@pansy.velvet   42'), null);
  assert.equal(sanitizeAiCommentText('...'), null);
  assert.equal(sanitizeAiCommentText('null'), null);
  assert.equal(sanitizeAiCommentText('undefined'), null);
  assert.equal(sanitizeAiCommentText(''), null);

  assert.equal(
    sanitizeAiCommentText('Literally same, I hope she has a good wardrobe.'),
    'Literally same, I hope she has a good wardrobe.',
  );
  assert.equal(
    sanitizeAiCommentText('@lav.astrology wait which house did she get?', '@lav.astrology'),
    '@lav.astrology wait which house did she get?',
  );
  assert.equal(
    sanitizeAiCommentText('10/10 chaos in the Great Hall today'),
    '10/10 chaos in the Great Hall today',
  );
});

test('all prebuilt universe characters include populated psychology depth and appendRecentMemory keeps rolling max-5 notes', () => {
  for (const uni of PREBUILT_UNIVERSES) {
    for (const c of uni.characters) {
      assert.ok(
        Array.isArray(c.coreValues) && c.coreValues.length >= 2,
        `${uni.id}/${c.name} should have at least 2 coreValues`,
      );
      assert.ok(
        Array.isArray(c.flawsAndTriggers) && c.flawsAndTriggers.length >= 2,
        `${uni.id}/${c.name} should have at least 2 flawsAndTriggers`,
      );
      assert.ok(
        typeof c.publicMaskVsPrivateSelf === 'string' && c.publicMaskVsPrivateSelf.trim().length > 10,
        `${uni.id}/${c.name} should have publicMaskVsPrivateSelf`,
      );
      assert.ok(
        typeof c.whatDrawsThemToPlayer === 'string' && c.whatDrawsThemToPlayer.trim().length > 10,
        `${uni.id}/${c.name} should have whatDrawsThemToPlayer`,
      );
      assert.ok(Array.isArray(c.recentMemory), `${uni.id}/${c.name} should initialize recentMemory array`);
    }
  }

  let mem: string[] = [];
  for (let i = 1; i <= 7; i++) {
    mem = appendRecentMemory(mem, `Day ${i}: Notable interaction #${i}`);
  }
  assert.equal(mem.length, MAX_CHARACTER_RECENT_MEMORY);
  assert.equal(mem[0], 'Day 3: Notable interaction #3');
  assert.equal(mem[mem.length - 1], 'Day 7: Notable interaction #7');

  // Deduplicates identical consecutive/existing note
  const deduped = appendRecentMemory(mem, 'Day 7: Notable interaction #7');
  assert.equal(deduped.length, MAX_CHARACTER_RECENT_MEMORY);
  assert.equal(deduped[deduped.length - 1], 'Day 7: Notable interaction #7');
});

test('buildCommentChainList groups replies beneath their parent into multi-level chains with depth cap', () => {
  const flat = [
    { id: 'c1', text: 'First top-level comment' },
    { id: 'c2', text: 'Second top-level comment' },
    { id: 'p1', text: 'Player replies to c1', replyToCommentId: 'c1', replyToHandle: '@pansy' },
    { id: 'n1', text: 'NPC replies to player', replyToCommentId: 'p1', replyToHandle: '@blairwaldorf' },
    { id: 'n2', text: 'Another NPC roasts n1', replyToCommentId: 'n1', replyToHandle: '@draco' },
    { id: 'n3', text: 'Deep reply capped at depth 3', replyToCommentId: 'n2', replyToHandle: '@ginny' },
  ];

  const ordered = buildCommentChainList(flat, 3);
  assert.deepEqual(
    ordered.map((x) => [x.comment.id, x.depth]),
    [
      ['c1', 0],
      ['p1', 1],
      ['n1', 2],
      ['n2', 3],
      ['n3', 3],
      ['c2', 0],
    ],
  );
});

test('parseLeakedReplyMetadata, normalizeHandle, and sanitizeAiCommentText recover and clean leaked index/reply prefixes', async () => {
  const { normalizeHandle, parseLeakedReplyMetadata, sanitizeAiCommentText } = await import(
    './game-rules'
  );

  assert.equal(normalizeHandle('pansy.velvet'), '@pansy.velvet');
  assert.equal(normalizeHandle('@theo.nott'), '@theo.nott');
  assert.equal(normalizeHandle('  '), undefined);

  const leak1 = "0, replying to pansy-p, lowkey they think they're in a dark academia aesthetic movie.";
  assert.deepEqual(parseLeakedReplyMetadata(leak1), {
    replyToIndex: 0,
    replyToRawTarget: 'pansy-p',
  });
  assert.equal(
    sanitizeAiCommentText(leak1, '@pansy.velvet'),
    "lowkey they think they're in a dark academia aesthetic movie.",
  );

  const leak2 = '3, replying to theo-nott-fan, literally no one is pressed.';
  assert.deepEqual(parseLeakedReplyMetadata(leak2), {
    replyToIndex: 3,
    replyToRawTarget: 'theo-nott-fan',
  });
  assert.equal(sanitizeAiCommentText(leak2, '@theo.nott'), 'literally no one is pressed.');

  const leak3 = 'Replying to @draco.malfoy: you always say that.';
  assert.deepEqual(parseLeakedReplyMetadata(leak3), {
    replyToRawTarget: '@draco.malfoy',
  });
  assert.equal(sanitizeAiCommentText(leak3, '@draco.malfoy'), 'you always say that.');
});

test('Theodore Nott and Cedric Diggory profiles enforce dark/reserved and articulate non-Gen-Z voices', () => {
  const theo = HP_CHARACTERS.find((c) => c.id === 'hp-theo');
  const cedric = HP_CHARACTERS.find((c) => c.id === 'hp-cedric');

  assert.ok(theo, 'Theodore Nott must exist in HP_CHARACTERS');
  assert.ok(cedric, 'Cedric Diggory must exist in HP_CHARACTERS');
  assert.match(theo.personality, /never uses gen-z slang/i);
  assert.match(theo.personality, /dark|cold|reserved/i);
  assert.match(cedric.personality, /never uses gen-z slang/i);

  const theoAndCedricComments = HP_INITIAL_POSTS.flatMap((p) => p.comments).filter(
    (c) => c.authorId === 'hp-theo' || c.authorId === 'hp-cedric',
  );
  for (const c of theoAndCedricComments) {
    assert.doesNotMatch(
      c.text,
      /\b(lmao|tbh|ngl|lowkey|feral|no bc|deadass|cringe|y'all)\b/i,
      `Initial comment by ${c.authorId} must not contain Gen-Z slang: "${c.text}"`,
    );
  }
});

test('3-tier AI model routing matches exact tier priorities, thinking levels, and excludes all 0-quota models', async () => {
  const {
    MODEL_TIERS,
    PROHIBITED_ZERO_QUOTA_MODELS,
    getThinkingConfigForModel,
  } = await import('./server/ai-engine');

  assert.deepEqual(
    MODEL_TIERS.tier1_social.models,
    ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'],
  );
  assert.deepEqual(
    MODEL_TIERS.tier2_conversations.models,
    ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
  );
  assert.deepEqual(
    MODEL_TIERS.tier3_narrative.models,
    [
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3-flash',
      'gemini-2.5-flash',
      'gemini-3.5-flash-lite',
    ],
  );

  // Never call any 0-quota model in any tier
  const allConfiguredModels = [
    ...MODEL_TIERS.tier1_social.models,
    ...MODEL_TIERS.tier2_conversations.models,
    ...MODEL_TIERS.tier3_narrative.models,
  ];
  for (const forbidden of [
    'gemini-3.1-pro',
    'gemini-2.5-pro',
    'gemini-2-flash',
    'gemini-4-carbon',
    'gemini-4-argon',
  ]) {
    assert.ok(PROHIBITED_ZERO_QUOTA_MODELS.has(forbidden));
    assert.equal(allConfiguredModels.includes(forbidden), false, `Tier list must never include ${forbidden}`);
  }

  // Thinking level routing: MINIMAL on Tier 1/2 Gemini 3+, LOW on Tier 3 (and gemini-4-hydrogen), omitted on Gemini 2.5
  assert.deepEqual(getThinkingConfigForModel('gemini-3.5-flash-lite', 'MINIMAL'), {
    thinkingLevel: 'MINIMAL',
  });
  assert.deepEqual(getThinkingConfigForModel('gemini-3.8-flash', 'MINIMAL'), {
    thinkingLevel: 'MINIMAL',
  });
  assert.deepEqual(getThinkingConfigForModel('gemini-4-hydrogen', 'LOW'), {
    thinkingLevel: 'LOW',
  });
  assert.equal(getThinkingConfigForModel('gemini-2.5-flash-lite', 'MINIMAL'), undefined);
  assert.equal(getThinkingConfigForModel('gemini-2.5-flash', 'LOW'), undefined);
});

test('isDuplicateCommentText blocks repeated verbatim and near-duplicate replies while allowing fresh responses', async () => {
  const { isDuplicateCommentText } = await import('./game-rules');

  const prior = [
    'The arrogance is actually refreshing, even if you are just bluffing to save face in front of these commoners.',
    "As if you could code a network that doesn't even exist, please give it a rest because it's getting embarrassing for everyone involved.",
    "Pansy, you've been spiraling all night and it's honestly just sad at this point, go drink some pumpkin juice.",
  ];

  // Exact verbatim repeat
  assert.equal(
    isDuplicateCommentText(
      'The arrogance is actually refreshing, even if you are just bluffing to save face in front of these commoners.',
      prior,
    ),
    true,
  );
  // Repeat with @handle prefix
  assert.equal(
    isDuplicateCommentText(
      "@b.waldorf As if you could code a network that doesn't even exist, please give it a rest because it's getting embarrassing for everyone involved.",
      prior,
    ),
    true,
  );
  // Near-duplicate rephrasing with same wording
  assert.equal(
    isDuplicateCommentText(
      "Pansy, you've been spiraling all night and it's honestly just sad at this point, go drink pumpkin juice!",
      prior,
    ),
    true,
  );
  // Genuinely new follow-up comment
  assert.equal(
    isDuplicateCommentText(
      "Wait if you actually have an admin delete button, prove it and wipe Draco's post history right now.",
      prior,
    ),
    false,
  );
});

test('buildThreadContextWindow preserves full ancestor chain even in long comment threads', async () => {
  const { buildThreadContextWindow } = await import('./game-rules');

  const comments = [
    { id: 'c0', authorId: 'player', text: 'do you want me to delete you?' },
    { id: 'c1', authorId: 'hp-draco', text: 'Bluffing.', replyToCommentId: 'c0' },
    ...Array.from({ length: 18 }, (_, i) => ({
      id: `filler-${i}`,
      authorId: `npc-${i}`,
      text: `Unrelated comment ${i}`,
    })),
    { id: 'c2', authorId: 'player', text: 'well as an admin I can click delete', replyToCommentId: 'c1' },
  ];

  const windowed = buildThreadContextWindow(comments, 'c2', 8);
  assert.equal(windowed.length, 8);
  const ids = windowed.map((c) => c.id);
  assert.ok(ids.includes('c0'), 'Root ancestor c0 must be preserved');
  assert.ok(ids.includes('c1'), 'Direct parent c1 must be preserved');
  assert.ok(ids.includes('c2'), 'Target player comment c2 must be preserved');
  assert.equal(ids[0], 'c0');
  assert.equal(ids[ids.length - 1], 'c2');
});

test('pruneCastForAiContext keeps participating and mentioned characters plus up to N relevant cast members', async () => {
  const { pruneCastForAiContext } = await import('./game-rules');

  const pruned = pruneCastForAiContext({
    characters: HP_CHARACTERS,
    participatingIds: ['hp-pansy', 'hp-ginny'],
    referenceText: 'Wait why is @theo.nott quiet about this?',
    maxAdditionalRelevant: 4,
    maxNewsAccounts: 2,
  });

  const ids = new Set(pruned.map((c) => c.id));
  assert.ok(ids.has('hp-pansy'), 'Participating character must be kept');
  assert.ok(ids.has('hp-ginny'), 'Participating character must be kept');
  assert.ok(ids.has('hp-theo'), 'Mentioned character by handle must be kept');
  assert.ok(pruned.length <= 9, `Pruned cast should be compact (got ${pruned.length})`);
  assert.ok(pruned.length < HP_CHARACTERS.length / 4, 'Pruned cast must sharply reduce 70+ cast size');
});

test('buildCharacterFeedAwarenessContext gives NPCs awareness of their own feed posts and public exchanges without exposing anonymous gossip identity', async () => {
  const { buildCharacterFeedAwarenessContext } = await import('./game-rules');

  const player = { id: 'player', name: 'Blair Waldorf', handle: '@b.waldorf' };
  const posts = [
    {
      id: 'p-potions',
      authorId: 'hp-hermione',
      dayNumber: 2,
      content: 'Anyone stuck on Snape’s Potions essay? DM me if you need help structuring it.',
      comments: [
        { id: 'c1', authorId: 'player', text: 'omw to your DMs right now', replyToHandle: '@hermione.archive' },
      ],
    },
    {
      id: 'p-gg',
      authorId: 'hp-news-gossip-girl',
      dayNumber: 2,
      isLeak: true,
      leakHeadline: 'SPOTTED IN THE DUNGEONS',
      content: 'Someone almost melted a cauldron before breakfast.',
      comments: [],
    },
    {
      id: 'p-player',
      authorId: 'player',
      dayNumber: 1,
      content: 'First morning in the Great Hall and the coffee situation is tragic.',
      comments: [
        { id: 'c2', authorId: 'hp-hermione', text: 'We drink tea here, honestly.', replyToHandle: '@b.waldorf' },
      ],
    },
  ];

  const awareness = buildCharacterFeedAwarenessContext({
    posts,
    characters: HP_CHARACTERS,
    player,
    focusCharacterIds: ['hp-hermione'],
  });

  assert.equal(awareness.ownRecentPosts.length, 1);
  assert.match(awareness.ownRecentPosts[0], /Potions essay/i);
  assert.match(awareness.ownRecentPosts[0], /Blair Waldorf commented/i);
  assert.ok(awareness.recentPublicInteractionsWithPlayer.length >= 1);
  assert.ok(
    awareness.recentPublicCampusFeed.some((line) => /Gossip Girl/i.test(line) && !/Blair Waldorf.*SPOTTED/i.test(line)),
    'Anonymous Gossip Girl posts must stay attributed to Gossip Girl, not the player',
  );
  assert.ok(
    awareness.recentPublicCampusFeed.some((line) => /Blair Waldorf posted:/i.test(line)),
    'Player public posts should be visible in campus feed context',
  );
});
