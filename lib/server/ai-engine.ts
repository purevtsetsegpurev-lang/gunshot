import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { hydrateCharacterPsychology } from '../data/character-psychology';
import {
  MAX_NEWS_AUTO_COMMENTS,
  MAX_STUDENT_AUTO_COMMENTS,
  calculateRealisticFollowerGain,
  clampRelationshipPercentDelta,
  getTargetCommentCount,
  normalizeHandle,
  parseActivitySegments,
  parseLeakedReplyMetadata,
  pickNpcForAutonomousDm,
  relationshipScoreToPercent,
  sanitizeAiCommentText,
} from '../game-rules';
import type { ActivitySegment, Character, FeedComment } from '../types';
import { fetchSingleInternetPhoto } from './pinterest-photos';

// Fastest low-latency model first with minimal thinking overhead
const MODEL_CHAIN = [
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
  'gemini-4-hydrogen',
] as const;

let runtimeApiKey: string | null = null;

export function setRuntimeApiKey(key?: string) {
  if (key && key.trim().length > 5) {
    runtimeApiKey = key.trim();
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = runtimeApiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your key in Settings > Secrets or paste it in game Settings.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateJsonWithFallback<T>(params: {
  prompt: string;
  systemInstruction: string;
  schema: Record<string, unknown>;
  maxOutputTokens?: number;
}): Promise<T> {
  const ai = getAiClient();
  let lastError: unknown = null;

  for (const model of MODEL_CHAIN) {
    try {
      const thinkingConfig =
        model === 'gemini-3.1-flash-lite'
          ? { thinkingLevel: ThinkingLevel.MINIMAL }
          : model === 'gemini-4-hydrogen'
            ? { thinkingLevel: ThinkingLevel.LOW }
            : undefined;

      const response = await ai.models.generateContent({
        model,
        contents: params.prompt,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.schema,
          maxOutputTokens: params.maxOutputTokens ?? 8192,
          ...(thinkingConfig ? { thinkingConfig } : {}),
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error(`Empty response from ${model}`);
      }
      return JSON.parse(rawText) as T;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        throw new Error('Gemini API key is invalid or unauthorized. Check Settings > Secrets.');
      }
    }
  }

  throw new Error(
    lastError instanceof Error
      ? `AI engine error: ${lastError.message}`
      : 'AI engine temporarily unavailable.',
  );
}

const INTERNET_VOICE_RULE =
  'Write in 100% authentic Gen-Z TikTok / Instagram / X internet voice in English for most students: natural casual phrasing ("no bc", "lowkey", "ngl", "tbh", "rn", "be so serious", "deadass", "sending me", "not you...", "peak", "ate", dry lowercase cadence, playful roasts, quick ratio replies, subtle shade, inside jokes), naturally adapted to each character’s specific vibe—EXCEPT for characters explicitly marked as NON-GEN-Z (Theodore Nott and Cedric Diggory), who MUST NEVER use Gen-Z slang. Every comment "text" MUST be a clean natural-language sentence ONLY—NEVER put reply indexes, numbers, character IDs, or phrases like "0, replying to pansy-p," inside "text" (put reply index ONLY in replyToIndex). Every comment MUST use an exact authorId from the Active Cast list below and vary speakers so no single NPC floods a thread.';

const NON_GENZ_CHARACTER_VOICE_RULE = `STRICT NON-GEN-Z VOICE EXCEPTIONS (MANDATORY — ZERO SLANG):
- THEODORE NOTT (hp-theo / @theo.nott): Cold, reserved, darkly perceptive, terrifyingly intelligent ("scarily smart"), distinctly dark and quiet—he watches everything from the shadows and misses nothing. He speaks in crisp, icy, understated, dark articulate English. HE MUST NEVER USE GEN-Z SLANG (strictly FORBIDDEN for Theo: "lowkey", "ngl", "no bc", "tbh", "rn", "fr", "ate", "bestie", "y'all", "pressed", "cringe", "it's giving", "be so serious", "deadass", "lmao", "peak", "energy").
- CEDRIC DIGGORY (hp-cedric / @cedric.diggory): Warm, composed, articulate, poised, gentlemanly classic English. HE MUST NEVER USE GEN-Z SLANG (strictly FORBIDDEN for Cedric: "lowkey", "ngl", "tbh", "rn", "fr", "lmao", "feral", "bruh", "ate", "no bc", "be so serious", "cringe", "y'all", "pressed", "deadass").`;

function isNonGenZCharacter(c: Pick<Character, 'id' | 'name'>): boolean {
  return (
    c.id === 'hp-theo' ||
    c.id === 'hp-cedric' ||
    /theodore\s+nott|cedric\s+diggory/i.test(c.name)
  );
}

function getIndividualVoiceOverride(c: Character): string {
  if (c.id === 'hp-theo' || /theodore\s+nott/i.test(c.name)) {
    return 'VOICE OVERRIDE FOR THEODORE NOTT: Cold, reserved, razor-sharp, scarily intelligent, distinctly dark, and quietly observant. Use composed, understated, dark articulate English ONLY. ZERO Gen-Z slang (no "lowkey", "ngl", "tbh", "rn", "y\'all", "cringe", "pressed", "be so serious", "it\'s giving", "deadass", "lmao").';
  }
  if (c.id === 'hp-cedric' || /cedric\s+diggory/i.test(c.name)) {
    return 'VOICE OVERRIDE FOR CEDRIC DIGGORY: Warm, composed, gentlemanly, and articulate classic English ONLY. ZERO Gen-Z slang (no "lowkey", "ngl", "tbh", "rn", "lmao", "feral", "no bc", "be so serious", "cringe", "y\'all").';
  }
  return '';
}

const GROUNDED_CHEMISTRY_RULES = `GROUNDED INTEREST & HUMAN CHEMISTRY RULES:
- GENUINE GRAVITY WITHOUT HOLLOW CHEERLEADING: Characters naturally notice the protagonist, check her posts, slide into DMs, and want to be in her orbit—but NEVER use generic hollow flattery ("You're so amazing!", "I support everything you do!", "You're perfection!"). Express interest through realistic human behavior: curiosity, playful banter, dry teasing, genuine concern after drama, subtle jealousy, or pointed questions.
- CARE SHOWN THROUGH CHARACTER: Friends, mentors, and love interests show care in-character—calling out a reckless move because they're worried, checking in privately after public chaos, or bringing up specific details from their Recent Memory.
- MAGNETIC TENSION WITH RIVALS & GUARDED CHARACTERS: Skeptical characters, rivals, or enemies do NOT ignore the player—they keep tabs on her, test her boundaries, drop sharp backhanded compliments, or show grudging intrigue when she surprises them.
- PUBLIC MASK VS. PRIVATE VULNERABILITY: On the public feed and comments, characters stay image-conscious (witty, guarded, sarcastic, or subtle—following their Public Mask). In private DMs and 1-on-1 Activities, they drop the act and show their Private Self (real thoughts, mixed feelings, vulnerabilities, or personal stakes).
- NATURAL EMOTIONAL PACING & FLEXIBILITY: Characters can soften, catch feelings, forgive, or grow closer over time, and can push back when the player clashes with their Core Values or hits their Flaws/Triggers—always staying consistent with who they are at their core.`;

const ANONYMOUS_NEWS_TRUTH_RULE = `ANONYMOUS NEWS & SCHOOL NEWSPAPER TRUTH RULE (CRITICAL):
- ZERO FABRICATION ABOUT THE PLAYER: Anonymous news, gossip wire, and school newspaper accounts (e.g. Hogwarts Tea, Hogwarts Gazette, Gossip Girl, Expres Pulse, Forks Whisper, etc.) MUST NEVER invent, fabricate, or hallucinate fake sightings, midnight walks, secret meetings, quotes, or off-screen actions about the player that did NOT actually happen!
- COVER REAL GENERAL SCHOOL / CAMPUS LIFE: Anonymous news and campus paper posts MUST focus on general school/campus life:
  * Sports & Competitions (Quidditch drills, match upsets, tryouts, House Cup standings, team rivalries — or universe-equivalent competitions)
  * Professors, Classes & Rules (brutal Potions essays, strict grading, detention spikes, O.W.L./exam panic, Educational Decrees, weird lectures)
  * Everyday Campus Life & Other Students (Great Hall food, curfews, Hogsmeade/weekend plans, weather, dorm chaos, pranks, crushes or rivalries between OTHER students)
- STRICT FACTUALITY IF MENTIONING THE PLAYER: Only mention the player in a news post if the player explicitly published a dramatic public post/comment or finalized an Activity listed in the prompt — and stick 100% to the actual facts of what happened, NEVER inventing extra sightings or rumors.`;

const NPC_COMMENT_INTERACTION_RULE = `NPC-TO-NPC COMMENT INTERACTION RULE:
- Characters MUST actively react to EACH OTHER'S comments using replyToIndex (aim for ~40-50% of comments in a thread to be direct replies to earlier comments).
- EVERY comment in a thread MUST come from a DIFFERENT speaker (use exact authorId values from Active Cast; NEVER repeat the same character twice in a row or flood a thread with one speaker, and NEVER make a character reply to themselves).
- NEVER write "0, replying to ..." or any character ID/index inside the "text" field. Put the 0-based index ONLY in "replyToIndex".
- Mix all three authentic social reactions between characters:
  1. SUPPORTING / BACKING UP (agreeing, hyping up a friend, defending someone who got roasted),
  2. MOCKING / ROASTING / TEASING (sarcastic ratio replies, playful jabs, calling out cap/delusion),
  3. ARGUING / DEBATING (house/faction clashes, disagreeing over sports, professors, or drama, clashing Core Values).`;

function normalizeLookupToken(value: string): string {
  return value.toLowerCase().replace(/^@/, '').replace(/[^a-z0-9]/g, '');
}

function matchCharacterByFuzzyRef(
  rawRef: string | undefined,
  candidates: Character[],
): Character | undefined {
  if (!rawRef) return undefined;
  const trimmed = rawRef.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();

  // 1. Exact id match
  const exact = candidates.find((c) => c.id === trimmed || c.id.toLowerCase() === lower);
  if (exact) return exact;

  // 2. Handle match (with or without @)
  const strippedAt = lower.replace(/^@/, '');
  const byHandle = candidates.find(
    (c) => c.handle.toLowerCase().replace(/^@/, '') === strippedAt,
  );
  if (byHandle) return byHandle;

  // 3. Normalized token match against id, handle, full name, or first/last name slug (e.g. "pansy-p" -> Pansy Parkinson)
  const norm = normalizeLookupToken(trimmed);
  if (norm.length < 2) return undefined;

  const byNormExact = candidates.find((c) => {
    const idNorm = normalizeLookupToken(c.id);
    const handleNorm = normalizeLookupToken(c.handle);
    const nameNorm = normalizeLookupToken(c.name);
    const shortIdNorm = normalizeLookupToken(c.id.replace(/^[a-z]+-/, ''));
    return (
      idNorm === norm ||
      handleNorm === norm ||
      nameNorm === norm ||
      (shortIdNorm.length >= 3 && shortIdNorm === norm)
    );
  });
  if (byNormExact) return byNormExact;

  // 4. Token prefix match on first/last name (handles "pansy-p", "draco-m", "theo-nott-fan")
  const rawTokens = trimmed
    .toLowerCase()
    .replace(/^@/, '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !['fan', 'real', 'official', 'hp', 'the', 'user'].includes(t));

  if (rawTokens.length > 0) {
    let best: { char: Character; score: number } | null = null;
    for (const c of candidates) {
      const nameParts = c.name
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((p) => p.length >= 2);
      const handleParts = c.handle
        .toLowerCase()
        .replace(/^@/, '')
        .split(/[^a-z0-9]+/)
        .filter((p) => p.length >= 2);
      const allParts = [...nameParts, ...handleParts];
      let score = 0;
      for (const token of rawTokens) {
        if (allParts.some((p) => p === token)) {
          score += 3;
        } else if (token.length >= 3 && allParts.some((p) => p.startsWith(token) || token.startsWith(p))) {
          score += 2;
        }
      }
      if (score > 0 && (!best || score > best.score)) {
        best = { char: c, score };
      }
    }
    if (best && best.score >= 2) return best.char;
  }

  return undefined;
}

function pickFreshSpeaker(
  pool: Character[],
  usedCounts: Map<string, number>,
  seedIndex: number,
  excludeIds?: Set<string>,
): Character | undefined {
  if (pool.length === 0) return undefined;
  const eligible = excludeIds
    ? pool.filter((c) => !excludeIds.has(c.id))
    : pool;
  const searchPool = eligible.length > 0 ? eligible : pool;

  let minCount = Infinity;
  for (const c of searchPool) {
    const count = usedCounts.get(c.id) ?? 0;
    if (count < minCount) minCount = count;
  }
  const leastUsed = searchPool.filter((c) => (usedCounts.get(c.id) ?? 0) === minCount);
  return leastUsed[seedIndex % leastUsed.length] ?? searchPool[0];
}

function resolveCommentSpeaker(params: {
  rawAuthorId?: string;
  activeChars: Character[];
  fallbackPool: Character[];
  usedCounts: Map<string, number>;
  lastAuthorId?: string;
  replyTargetAuthorId?: string;
  seedIndex: number;
  maxPerSpeaker: number;
}): Character | undefined {
  const {
    rawAuthorId,
    activeChars,
    fallbackPool,
    usedCounts,
    lastAuthorId,
    replyTargetAuthorId,
    seedIndex,
    maxPerSpeaker,
  } = params;

  const excludeIds = new Set<string>();
  if (lastAuthorId) excludeIds.add(lastAuthorId);
  if (replyTargetAuthorId) excludeIds.add(replyTargetAuthorId);

  const matched = matchCharacterByFuzzyRef(rawAuthorId, fallbackPool) ??
    matchCharacterByFuzzyRef(rawAuthorId, activeChars);

  if (matched && !matched.isNewsAccount && !excludeIds.has(matched.id)) {
    const currentCount = usedCounts.get(matched.id) ?? 0;
    const hasUnusedFallback = fallbackPool.some(
      (c) => !excludeIds.has(c.id) && (usedCounts.get(c.id) ?? 0) === 0,
    );
    if (currentCount < maxPerSpeaker || !hasUnusedFallback) {
      return matched;
    }
  }

  return pickFreshSpeaker(fallbackPool, usedCounts, seedIndex, excludeIds);
}

function buildSanitizedCommentBatch(params: {
  rawList: Array<{ authorId?: string; text?: string; replyToIndex?: number }>;
  activeChars: Character[];
  fallbackPool: Character[];
  prefix: string;
  maxComments: number;
  fallbackPlayer?: Character;
}): {
  feedComments: FeedComment[];
  indexedComments: Array<{ authorId: string; text: string; replyToIndex?: number }>;
} {
  const { rawList, activeChars, fallbackPool, prefix, maxComments, fallbackPlayer } = params;
  const usedCounts = new Map<string, number>();
  const maxPerSpeaker = fallbackPool.length >= Math.max(6, maxComments) ? 1 : 2;

  const feedComments: FeedComment[] = [];
  const indexedComments: Array<{ authorId: string; text: string; replyToIndex?: number }> = [];
  const rawIndexToBuiltIndex = new Map<number, number>();
  let lastAuthorId: string | undefined;

  for (let i = 0; i < rawList.length && feedComments.length < maxComments; i++) {
    const raw = rawList[i];
    if (!raw?.text) continue;

    const leaked = parseLeakedReplyMetadata(raw.text);

    // Resolve target reply index (prefer explicit replyToIndex, then leaked index, then leaked handle/id match)
    let targetBuiltIndex: number | undefined;
    const candidateIdx =
      typeof raw.replyToIndex === 'number' && Number.isInteger(raw.replyToIndex)
        ? raw.replyToIndex
        : leaked.replyToIndex;

    if (typeof candidateIdx === 'number' && candidateIdx >= 0) {
      const mapped = rawIndexToBuiltIndex.get(candidateIdx);
      if (mapped !== undefined && mapped < feedComments.length) {
        targetBuiltIndex = mapped;
      } else if (candidateIdx < feedComments.length) {
        targetBuiltIndex = candidateIdx;
      }
    }

    if (targetBuiltIndex === undefined && leaked.replyToRawTarget && feedComments.length > 0) {
      const targetChar = matchCharacterByFuzzyRef(leaked.replyToRawTarget, activeChars);
      if (targetChar) {
        for (let b = feedComments.length - 1; b >= 0; b--) {
          if (feedComments[b].authorId === targetChar.id) {
            targetBuiltIndex = b;
            break;
          }
        }
      }
      if (targetBuiltIndex === undefined) {
        targetBuiltIndex = feedComments.length - 1;
      }
    }

    const preliminaryTarget =
      targetBuiltIndex !== undefined ? feedComments[targetBuiltIndex] : undefined;

    const resolvedAuthor = resolveCommentSpeaker({
      rawAuthorId: raw.authorId,
      activeChars,
      fallbackPool,
      usedCounts,
      lastAuthorId,
      replyTargetAuthorId: preliminaryTarget?.authorId,
      seedIndex: i,
      maxPerSpeaker,
    });

    const authorId = resolvedAuthor?.id ?? fallbackPlayer?.id ?? 'player';

    // Never allow a character to reply to themselves
    const finalTargetIndex =
      targetBuiltIndex !== undefined && feedComments[targetBuiltIndex]?.authorId !== authorId
        ? targetBuiltIndex
        : undefined;
    const replyTarget =
      finalTargetIndex !== undefined ? feedComments[finalTargetIndex] : undefined;
    const replyAuthor = replyTarget
      ? activeChars.find((c) => c.id === replyTarget.authorId)
      : undefined;
    const replyHandle = normalizeHandle(replyAuthor?.handle);

    const cleanText = sanitizeAiCommentText(raw.text, replyHandle);
    if (!cleanText) continue;

    const builtIndex = feedComments.length;
    rawIndexToBuiltIndex.set(i, builtIndex);
    usedCounts.set(authorId, (usedCounts.get(authorId) ?? 0) + 1);
    lastAuthorId = authorId;

    feedComments.push({
      id: `${prefix}-${Date.now()}-${builtIndex}`,
      authorId,
      text: cleanText,
      timestamp: 'Just now',
      replyToCommentId: replyTarget?.id,
      replyToHandle: replyHandle,
      likes: Math.floor(14 + Math.random() * 240),
    });
    indexedComments.push({
      authorId,
      text: cleanText,
      replyToIndex: finalTargetIndex,
    });
  }

  return { feedComments, indexedComments };
}

function buildUniverseLoreRules(universeName: string, currentActTitle?: string): string {
  if (!/harry potter/i.test(universeName)) {
    return GROUNDED_CHEMISTRY_RULES;
  }
  const lateReveal =
    currentActTitle && /Act (2[2-9]|30)\b/i.test(currentActTitle)
      ? 'Late-story awakening has begun: rumors of her ancient wandless Boiohaemum power are circulating alongside her pure-blood heritage.'
      : 'To every classmate at Hogwarts, Blair Waldorf wields her wand naturally while quietly investigating her mother\'s disappearance.';

  return `${GROUNDED_CHEMISTRY_RULES}
${NON_GENZ_CHARACTER_VOICE_RULE}
HOGWARTS PLATFORM & HOUSE OF WALDORF LORE RULES:
- PROTAGONIST BACKGROUND (PURE-BLOOD HEIRESS BLAIR WALDORF): The protagonist is Blair Waldorf (@blairwaldorf), a Pure-Blood Heiress whose surname "Waldorf" goes deep into ancient wizarding history.
- NATURAL SLYTHERIN RECOGNITION (NOT SUBSERVIENCE): Draco Malfoy, Pansy Parkinson, Blaise Zabini, Theodore Nott, Daphne & Astoria Greengrass, Crabbe, Goyle, and other Slytherins know the House of Waldorf's pure-blood prestige and treat her as a peer of real standing they can't ignore—while keeping their own pride, dry wit, edge, and boundaries (nobody grovels or bows).
- STUDENTS-ONLY PLATFORM: This platform is strictly for Hogwarts students and student-run school newspapers. Non-students (professors like Snape, Umbridge, McGonagall, Dumbledore, Lupin, Voldemort) NEVER have accounts, never post, and never DM—students may talk ABOUT professors, classes, homework, and campus life!
- ${lateReveal}`;
}

function formatCharacterPsychologyBlock(raw: Character, includePrivate: boolean): string {
  const c = hydrateCharacterPsychology(raw);
  const values = (c.coreValues ?? []).slice(0, 3).join('; ');
  const flaws = (c.flawsAndTriggers ?? []).slice(0, 3).join('; ');
  const memory = (c.recentMemory ?? []).slice(-5);
  const lines = [
    `Core Values: ${values || 'Loyalty and self-respect'}`,
    `Flaws & Triggers: ${flaws || 'Pride and reading too much into silence'}`,
    `What Draws Them To Player: ${c.whatDrawsThemToPlayer || 'Genuine curiosity about the protagonist'}`,
  ];
  if (includePrivate && c.publicMaskVsPrivateSelf) {
    lines.push(`Public Mask vs. Private Self: ${c.publicMaskVsPrivateSelf}`);
  }
  if (memory.length > 0) {
    lines.push(`Recent Memory With Player:\n${memory.map((m) => `  - ${m}`).join('\n')}`);
  }
  return lines.join('\n');
}

function formatCompactCastList(chars: Character[], richBioIds?: Set<string>): string {
  return chars
    .map((raw) => {
      const c = hydrateCharacterPsychology(raw);
      const tag = c.isNewsAccount ? 'NEWS' : `DM:${c.dmFrequency}`;
      const friendshipPct = relationshipScoreToPercent(c.relationshipScore);
      const base = `${c.id} | ${c.name} (${c.handle}) | ${c.role} | ${tag} | Bond:${c.specialDynamic} (Friendship:${friendshipPct}%) | Personality: ${c.personality}`;
      if (richBioIds?.has(c.id) || chars.length <= 20) {
        const values = (c.coreValues ?? []).slice(0, 3).join('; ');
        const flaws = (c.flawsAndTriggers ?? []).slice(0, 2).join('; ');
        const mem = (c.recentMemory ?? []).slice(-3).join(' | ');
        return `${base} | Bio: ${c.bio} | Values: ${values} | Triggers: ${flaws} | Mask/Private: ${c.publicMaskVsPrivateSelf ?? ''} | DrawnToPlayer: ${c.whatDrawsThemToPlayer ?? ''}${mem ? ` | Memory: ${mem}` : ''}`;
      }
      if (!c.isNewsAccount && c.whatDrawsThemToPlayer) {
        return `${base} | DrawnToPlayer: ${c.whatDrawsThemToPlayer}`;
      }
      return base;
    })
    .join('\n');
}

function shuffleSlice<T>(items: T[], count: number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

export async function generatePostReactions(input: {
  universeName: string;
  universeSetting: string;
  player: Character;
  postContent: string;
  hasImage: boolean;
  characters: Character[];
  dayNumber: number;
  currentActTitle?: string;
  postedAsGossipGirl?: boolean;
  gossipHeadline?: string;
}): Promise<{
  comments: FeedComment[];
  followerDelta: number;
  repDelta: number;
  relationshipChanges: Array<{ characterId: string; delta: number }>;
  thoughtUpdates: Array<{ characterId: string; thought: string }>;
  newsLeak: { authorId: string; headline: string; content: string; comments: FeedComment[] } | null;
  proactiveDm: { characterId: string; text: string } | null;
}> {
  const activeChars = input.characters.filter((c) => !c.isBlocked);
  const nonNews = activeChars.filter((c) => !c.isNewsAccount);
  const newsAccounts = activeChars.filter((c) => c.isNewsAccount);
  const isGossipGirlPost = Boolean(input.postedAsGossipGirl);

  const isScandal =
    isGossipGirlPost ||
    /leak|secret|exposed|scandal|fight|blade|council|voldemort|boiohaemum|silvertongue|betray|kiss|arrest|new york|mother|snape|umbridge|spotted|xoxo|gossip/i.test(
      input.postContent,
    );
  const newsTargetComments = Math.min(
    MAX_NEWS_AUTO_COMMENTS,
    nonNews.length >= 20
      ? getTargetCommentCount(newsAccounts[0]?.followers ?? 130000, true, true, nonNews.length)
      : Math.max(4, nonNews.length),
  );
  const targetComments = isGossipGirlPost
    ? newsTargetComments
    : Math.min(MAX_STUDENT_AUTO_COMMENTS, getTargetCommentCount(input.player.followers, isScandal));

  // Pick a weighted NPC who might slide into DMs reacting to this post
  const dmCandidate = Math.random() < 0.55 ? pickNpcForAutonomousDm(nonNews, Math.random()) : null;

  const loreRules = buildUniverseLoreRules(input.universeName, input.currentActTitle);
  const mentionLower = input.postContent.toLowerCase();
  const richBioIds = new Set<string>();
  for (const c of activeChars) {
    if (
      c.id === dmCandidate?.id ||
      mentionLower.includes(c.name.toLowerCase().split(' ')[0]) ||
      mentionLower.includes(c.handle.toLowerCase())
    ) {
      richBioIds.add(c.id);
    }
  }
  const castSummary = formatCompactCastList(activeChars, richBioIds);

  const schema = {
    type: Type.OBJECT,
    properties: {
      comments: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            authorId: { type: Type.STRING },
            text: {
              type: Type.STRING,
              description: 'Natural English comment text (full reaction sentence, never a bare number or index).',
            },
            replyToIndex: {
              type: Type.INTEGER,
              description: 'Optional 0-based index of an earlier comment being replied to. Never put this integer in text.',
            },
          },
          required: ['authorId', 'text'],
        },
      },
      engagementQuality: { type: Type.NUMBER },
      repDelta: { type: Type.INTEGER },
      relationshipChanges: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            characterId: { type: Type.STRING },
            delta: { type: Type.INTEGER },
          },
          required: ['characterId', 'delta'],
        },
      },
      thoughtUpdates: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            characterId: { type: Type.STRING },
            thought: { type: Type.STRING },
          },
          required: ['characterId', 'thought'],
        },
      },
      shouldTriggerNewsLeak: { type: Type.BOOLEAN },
      newsLeakAuthorId: { type: Type.STRING },
      newsLeakHeadline: { type: Type.STRING },
      newsLeakContent: { type: Type.STRING },
      newsLeakReactions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            authorId: { type: Type.STRING },
            text: {
              type: Type.STRING,
              description: 'Natural English reaction text (never a bare number or index).',
            },
            replyToIndex: {
              type: Type.INTEGER,
              description: 'Optional 0-based index of an earlier comment being replied to. Never put this integer in text.',
            },
          },
          required: ['authorId', 'text'],
        },
      },
      proactiveDmText: { type: Type.STRING },
    },
    required: ['comments', 'engagementQuality', 'repDelta', 'shouldTriggerNewsLeak'],
  };

  const result = await generateJsonWithFallback<{
    comments: Array<{ authorId: string; text: string; replyToIndex?: number }>;
    engagementQuality: number;
    repDelta: number;
    relationshipChanges?: Array<{ characterId: string; delta: number }>;
    thoughtUpdates?: Array<{ characterId: string; thought: string }>;
    shouldTriggerNewsLeak: boolean;
    newsLeakAuthorId?: string;
    newsLeakHeadline?: string;
    newsLeakContent?: string;
    newsLeakReactions?: Array<{ authorId: string; text: string; replyToIndex?: number }>;
    proactiveDmText?: string;
  }>({
    systemInstruction: `You are the fast social simulation engine for STATUS: PULSE. ${INTERNET_VOICE_RULE}
${loreRules}
${ANONYMOUS_NEWS_TRUTH_RULE}
${NPC_COMMENT_INTERACTION_RULE}
Generate realistic comment threads where cast members react authentically based on their Character Personality, Bio, and Bond Tag, AND actively reply to each other (supporting, mocking, or arguing via replyToIndex). Do not include @handle inside text when replyToIndex is set.
${
  isGossipGirlPost
    ? `CRITICAL GOSSIP GIRL SECRET IDENTITY RULE:
- This post was published on the open anonymous "Gossip Girl" (@gossipgirl) account!
- The player (${input.player.name}) secretly posted this blast using the open Gossip Girl account, BUT NONE OF THE NPCs KNOW OR SUSPECT THAT ${input.player.name} POSTED IT!
- NPCs treat this as an official, shocking anonymous Gossip Girl blast (@gossipgirl). They react to the rumor/people mentioned in the blast, speculate who sent the tip to Gossip Girl, defend, mock, or argue with each other across ${targetComments} comments! Never say or imply that ${input.player.name} is Gossip Girl.`
    : `School newspapers only break a newsLeak if the player's public post itself is genuinely huge/scandalous, and MUST stick strictly to what the player actually posted (NEVER fabricate sightings!). When shouldTriggerNewsLeak is true, generate up to ${newsTargetComments} distinct non-news cast replies under newsLeakReactions debating, supporting, and mocking each other!`
}
RELATIONSHIP RULE: For relationshipChanges, evaluate whether the post significantly touches specific characters. Shift delta strictly in [-3, +3] (% on Friendship bar): 0 = minor/unrelated, +/-1 = light shoutout or shade, +/-2 = heartfelt defense/call-out, +/-3 = ONLY major public revelations, betrayals, or dramatic confessions.`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting})
Day: ${input.dayNumber}${input.currentActTitle ? ` | Act: ${input.currentActTitle}` : ''}
${
  isGossipGirlPost
    ? `Author on Timeline: Gossip Girl (@gossipgirl) — Anonymous Gossip Blast (Secretly posted by ${input.player.name}, but NO NPC knows it was ${input.player.name}!)
Blast Headline: "${input.gossipHeadline || 'SPOTTED: Gossip Girl Exclusive Blast'}"
Blast Content: "${input.postContent}" ${input.hasImage ? '[Includes photo evidence]' : ''}`
    : `Player (from New York): ${input.player.name} (${input.player.handle}), Followers: ${input.player.followers}, Rep: ${input.player.reputation}
Post: "${input.postContent}" ${input.hasImage ? '[Includes photo]' : ''}`
}

Active Unblocked Cast (${activeChars.length} accounts — vary across the whole cast!):
${castSummary}

Instructions:
1. Generate EXACTLY ${targetComments} (and NEVER more than ${isGossipGirlPost ? MAX_NEWS_AUTO_COMMENTS : MAX_STUDENT_AUTO_COMMENTS}) lively TikTok/Gen-Z comments from distinct cast members reflecting each speaker's Personality, Public Mask, Core Values, and What Draws Them To Player, with at least ${isGossipGirlPost ? 8 : 2} direct replies between NPCs (replyToIndex >= 0) where they support, mock, or argue with each other.${isGossipGirlPost ? ' Remember: NPCs think the anonymous Gossip Girl (@gossipgirl) posted this and have zero idea the player wrote it!' : ''}
2. Compute repDelta (-6 to +8) and engagementQuality (0.2 to 1.0).
3. Include relationshipChanges ONLY for characters meaningfully affected by this post, with delta strictly between -3 and +3 depending on situation gravity (e.g. aligning with or clashing with their Core Values/Triggers).
4. Include thoughtUpdates for 2-4 reacting non-news characters giving their short private inner thought (1-2 sentences) strictly reacting to ${isGossipGirlPost ? 'this public Gossip Girl blast' : `what ${input.player.name} just publicly posted`}.
5. ${isGossipGirlPost ? 'Because this post is ALREADY an anonymous Gossip Girl blast, set shouldTriggerNewsLeak=false.' : `ONLY if the player's actual public post is truly scandalous or campus-shaking (set shouldTriggerNewsLeak=false for ordinary everyday posts), set shouldTriggerNewsLeak=true using a News account (${newsAccounts.map((n) => n.id).join(', ') || 'none'}) reporting STRICTLY on what the player actually posted (ZERO invented sightings!), AND generate up to ${newsTargetComments} (NEVER more than ${MAX_NEWS_AUTO_COMMENTS}) distinct cast comments in newsLeakReactions debating, supporting, and roasting each other with replyToIndex.`}
${dmCandidate ? `6. Also write proactiveDmText: a quick 1-2 sentence private DM from ${dmCandidate.name} (${dmCandidate.id}, Bond: ${dmCandidate.specialDynamic}, DM intensity: ${dmCandidate.dmFrequency}) showing their Private Self (guard down, realistic interest/concern/teasing rather than hollow praise) ${isGossipGirlPost ? `messaging ${input.player.name} privately to talk about the new Gossip Girl blast without knowing ${input.player.name} wrote it.` : "reacting privately to the player's post."}` : ''}`,
    schema,
    maxOutputTokens: 8192,
  });

  const validIds = new Set(activeChars.map((c) => c.id));
  const fallbackPool = nonNews.length > 0 ? nonNews : activeChars;

  const maxPrimaryComments = isGossipGirlPost ? MAX_NEWS_AUTO_COMMENTS : MAX_STUDENT_AUTO_COMMENTS;
  const builtComments = buildSanitizedCommentBatch({
    rawList: result.comments ?? [],
    activeChars,
    fallbackPool,
    prefix: 'cmt',
    maxComments: maxPrimaryComments,
    fallbackPlayer: input.player,
  }).feedComments;

  const followerDelta = calculateRealisticFollowerGain({
    currentFollowers: input.player.followers,
    isScandal,
    engagementQuality: Number.isFinite(result.engagementQuality) ? result.engagementQuality : 0.6,
    seed: Math.random(),
  });

  const newsLeak =
    !isGossipGirlPost &&
    result.shouldTriggerNewsLeak &&
    newsAccounts.length > 0 &&
    result.newsLeakContent &&
    result.newsLeakHeadline
      ? {
          authorId: validIds.has(result.newsLeakAuthorId ?? '')
            ? (result.newsLeakAuthorId as string)
            : newsAccounts[0].id,
          headline: result.newsLeakHeadline,
          content: result.newsLeakContent,
          comments: buildSanitizedCommentBatch({
            rawList: result.newsLeakReactions ?? [],
            activeChars,
            fallbackPool,
            prefix: 'leak-cmt',
            maxComments: MAX_NEWS_AUTO_COMMENTS,
            fallbackPlayer: input.player,
          }).feedComments,
        }
      : null;

  const proactiveDm =
    dmCandidate && result.proactiveDmText?.trim()
      ? { characterId: dmCandidate.id, text: result.proactiveDmText.trim() }
      : null;

  const nonNewsIds = new Set(nonNews.map((n) => n.id));
  const relationshipChanges = (result.relationshipChanges ?? [])
    .filter((rc) => nonNewsIds.has(rc.characterId))
    .map((rc) => ({
      characterId: rc.characterId,
      delta: clampRelationshipPercentDelta(rc.delta),
    }))
    .filter((rc) => rc.delta !== 0);

  const thoughtUpdates = (result.thoughtUpdates ?? [])
    .filter((tu) => nonNewsIds.has(tu.characterId) && Boolean(tu.thought?.trim()))
    .map((tu) => ({
      characterId: tu.characterId,
      thought: tu.thought.trim(),
    }));

  return {
    comments: builtComments,
    followerDelta,
    repDelta: Math.max(-8, Math.min(10, result.repDelta || 2)),
    relationshipChanges,
    thoughtUpdates,
    newsLeak,
    proactiveDm,
  };
}

export async function generateDmReply(input: {
  universeName: string;
  player: Character;
  recipient: Character;
  history: Array<{ isFromPlayer: boolean; text: string; image?: string }>;
  userMessage: string;
  hasImage?: boolean;
  currentActTitle?: string;
}): Promise<{
  replyText: string;
  relationshipDelta: number;
  thoughtBubble?: string;
  gossipLeak?: {
    authorId: string;
    headline: string;
    content: string;
  } | null;
}> {
  if (input.recipient.isBlocked) {
    throw new Error(`You blocked ${input.recipient.name}. Unblock them to exchange messages.`);
  }

  const schema = {
    type: Type.OBJECT,
    properties: {
      replyText: { type: Type.STRING },
      relationshipDelta: { type: Type.INTEGER },
      thoughtBubble: { type: Type.STRING },
    },
    required: ['replyText', 'relationshipDelta', 'thoughtBubble'],
  };

  const recentHistory = input.history
    .slice(-8)
    .map(
      (m) =>
        `${m.isFromPlayer ? input.player.name : input.recipient.name}: ${m.image ? '[Sent a photo] ' : ''}${m.text}`,
    )
    .join('\n');

  const loreRules = buildUniverseLoreRules(input.universeName, input.currentActTitle);
  const friendshipPct = relationshipScoreToPercent(input.recipient.relationshipScore);
  const recipientPsychology = formatCharacterPsychologyBlock(input.recipient, true);
  const voiceOverride = getIndividualVoiceOverride(input.recipient);
  const recipientIsNonGenZ = isNonGenZCharacter(input.recipient);

  const res = await generateJsonWithFallback<{
    replyText: string;
    relationshipDelta: number;
    thoughtBubble?: string;
  }>({
    systemInstruction: `Write realistic, fast, in-character private DMs for STATUS: PULSE. ${recipientIsNonGenZ ? voiceOverride : INTERNET_VOICE_RULE}
${loreRules}
PRIVATE DM DEPTH RULE:
- Match ${input.recipient.name}'s Bio, Personality, Core Values, Flaws & Triggers, Private Self, What Draws Them To Player, DM intensity (${input.recipient.dmFrequency}), and Bond Tag (${input.recipient.specialDynamic}) strictly.
- Because this is a PRIVATE DM, let ${input.recipient.name} drop part of their public mask—be real, candid, teasing, guardedly vulnerable, or bluntly honest depending on trust, and naturally recall their Recent Memory if relevant.
- STRICT KNOWLEDGE BOUNDARY: ${input.recipient.name} ONLY knows what is in this DM conversation, their own Recent Memory, and public campus life. NEVER reference private DMs the player had with other characters.
RELATIONSHIP RULE: Evaluate the situational significance of this exchange carefully. relationshipDelta is in PERCENT (strictly -3 to +3 max):
- 0 for dry/neutral small talk
- +/-1 for light warmth, humor, or minor friction
- +/-2 for genuine emotional vulnerability, support, or clashing with their Core Values / Flaws
- +/-3 ONLY if something truly major happened (big secret trusted, huge apology/betrayal, romantic/dramatic breakthrough).`,
    prompt: `Universe: ${input.universeName}${input.currentActTitle ? ` | Act: ${input.currentActTitle}` : ''}
Recipient: ${input.recipient.name} (${input.recipient.handle}) | ${input.recipient.role}
Character Description (Bio): ${input.recipient.bio}
Personality: ${input.recipient.personality}
${recipientPsychology}
Specific Bond Tag: ${input.recipient.specialDynamic} | Unified Friendship: ${friendshipPct}%
Player (from New York): ${input.player.name} (${input.player.handle})

Recent DMs (ONLY between ${input.player.name} and ${input.recipient.name}):
${recentHistory || '(First DM)'}

Player sent: "${input.userMessage}"${input.hasImage ? ' [Player attached a photo in this DM]' : ''}

Write:
1. replyText: ${input.recipient.name}'s ${recipientIsNonGenZ ? 'authentic articulate non-Gen-Z' : 'TikTok/Gen-Z'} text reply (1-3 punchy sentences strictly matching their private self, values, and personality${input.hasImage ? ', explicitly reacting to the photo they just received' : ''}).
2. relationshipDelta: integer strictly from -3 to +3 based on situation weight.
3. thoughtBubble: ${input.recipient.name}'s private unfiltered inner thought right now (1-2 short sentences) reacting STRICTLY to this DM exchange with ${input.player.name}.`,
    schema,
  });

  return {
    replyText: res.replyText,
    relationshipDelta: clampRelationshipPercentDelta(res.relationshipDelta),
    thoughtBubble: res.thoughtBubble?.trim() || undefined,
    gossipLeak: null,
  };
}

export async function generateActivityScene(input: {
  universeName: string;
  universeSetting: string;
  player: Character;
  attendees: Character[];
  newsAccounts: Character[];
  timeSetting: string;
  prompt: string;
  mode?: 'player' | 'surprise';
  playerReaction?: string;
  playerAction?: string;
  playerDialogue?: string;
  revisionPrompt?: string;
  previousSummary?: string;
  previousSegments?: ActivitySegment[];
  currentActTitle?: string;
}): Promise<{
  segments: ActivitySegment[];
  summary: string;
  generatedPremise?: string;
  repDelta: number;
  relationshipChanges: Array<{ characterId: string; delta: number }>;
  thoughtUpdates: Array<{ characterId: string; thought: string }>;
  leakHeadline: string;
  leakPostBody: string;
  leakAuthorId: string;
  leakComments: FeedComment[];
}> {
  const activeAttendees = input.attendees.filter((a) => !a.isBlocked);
  const activeNews = input.newsAccounts.filter((n) => !n.isBlocked);
  const attendeeText = activeAttendees
    .map(
      (a) =>
        `${a.id} | ${a.name} | ${a.role} | Bond:${a.specialDynamic} (Friendship:${relationshipScoreToPercent(a.relationshipScore)}%) | Personality: ${a.personality} | Bio: ${a.bio}\n${formatCharacterPsychologyBlock(a, true)}`,
    )
    .join('\n---\n');

  const newsOptions = activeNews.map((n) => `${n.id} (${n.name})`).join(', ');
  const observerPool = activeAttendees.slice(0, 12).map((a) => `${a.id} (${a.name})`).join(', ');
  const loreRules = buildUniverseLoreRules(input.universeName, input.currentActTitle);
  const unifiedReaction =
    input.playerReaction?.trim() ||
    [input.playerAction?.trim(), input.playerDialogue?.trim()].filter(Boolean).join(' — ');
  const hasPreviousPlayerDialogue = Boolean(
    input.previousSegments?.some(
      (s) =>
        s.type === 'dialogue' &&
        (s.speakerId === input.player.id ||
          s.speakerId === 'player' ||
          s.speakerName?.toLowerCase() === input.player.name.toLowerCase()),
    ),
  );
  const allowPlayerDialogue = Boolean(unifiedReaction) || hasPreviousPlayerDialogue;
  const isSurprise =
    input.mode === 'surprise' &&
    !input.prompt?.trim() &&
    !unifiedReaction &&
    !input.revisionPrompt?.trim();

  const previousScriptText =
    Array.isArray(input.previousSegments) && input.previousSegments.length > 0
      ? input.previousSegments
          .map((s, i) =>
            s.type === 'dialogue'
              ? `[${i + 1}] DIALOGUE (${s.speakerName || 'Speaker'}): "${s.text}"`
              : `[${i + 1}] NARRATION: ${s.text}`,
          )
          .join('\n')
      : '';

  const schema = {
    type: Type.OBJECT,
    properties: {
      generatedPremise: { type: Type.STRING },
      segments: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            type: { type: Type.STRING },
            speakerName: { type: Type.STRING },
            speakerId: { type: Type.STRING },
            text: { type: Type.STRING },
          },
          required: ['type', 'text'],
        },
      },
      summary: { type: Type.STRING },
      repDelta: { type: Type.INTEGER },
      relationshipChanges: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            characterId: { type: Type.STRING },
            delta: { type: Type.INTEGER },
          },
          required: ['characterId', 'delta'],
        },
      },
      thoughtUpdates: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            characterId: { type: Type.STRING },
            thought: { type: Type.STRING },
          },
          required: ['characterId', 'thought'],
        },
      },
      leakHeadline: { type: Type.STRING },
      leakPostBody: { type: Type.STRING },
      leakAuthorId: { type: Type.STRING },
      leakReactions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            authorId: { type: Type.STRING },
            text: { type: Type.STRING },
            replyToIndex: { type: Type.INTEGER },
          },
          required: ['authorId', 'text'],
        },
      },
    },
    required: [
      'generatedPremise',
      'segments',
      'summary',
      'repDelta',
      'relationshipChanges',
      'leakHeadline',
      'leakPostBody',
      'leakAuthorId',
    ],
  };

  const protagonistDialogueRule = allowPlayerDialogue
    ? `PROTAGONIST CHARACTER CONTROL RULE (PLAYER PROVIDED REACTION):
- The player (${input.player.name}) plays as themselves (addressed as "you" in second-person narration).
- The player wrote their character's reaction (what they say and/or do): "${unifiedReaction}".
- Weave everything the player wrote into the scene! If their reaction includes something ${input.player.name} says, include it as a type="dialogue" segment (speakerName="${input.player.name}", speakerId="${input.player.id}"), and describe what ${input.player.name} does in second-person "narration" segments. Have the attending NPCs react directly to ${input.player.name}'s reaction!`
    : `CRITICAL PROTAGONIST RULE (NO UNPROMPTED AI DIALOGUE FOR PLAYER):
- The player (${input.player.name}) plays as themselves (addressed as "you" in second-person narration).
- Because the player left "Your Reaction" blank for this beat, NEVER invent spoken dialogue for ${input.player.name}! Do not create a segment with type="dialogue" for ${input.player.name}, "${input.player.handle}", "You", or "Player".
- Only the attending NPCs speak in type="dialogue" segments. Describe everything ${input.player.name} does in second-person "narration" segments.`;

  const res = await generateJsonWithFallback<{
    generatedPremise?: string;
    segments: Array<{ type: string; speakerName?: string; speakerId?: string; text: string }>;
    summary: string;
    repDelta: number;
    relationshipChanges: Array<{ characterId: string; delta: number }>;
    thoughtUpdates?: Array<{ characterId: string; thought: string }>;
    leakHeadline: string;
    leakPostBody: string;
    leakAuthorId: string;
    leakReactions?: Array<{ authorId: string; text: string; replyToIndex?: number }>;
  }>({
    systemInstruction: `You are the scene director for STATUS: PULSE. ${INTERNET_VOICE_RULE}
${loreRules}
${NPC_COMMENT_INTERACTION_RULE}
Return vivid English scenes split into alternating "narration" blocks and "dialogue" blocks.
1-ON-1 / PRIVATE ACTIVITY DEPTH RULE:
- In Activities, attendees drop their polished public masks and show their Private Self, Core Values, Flaws & Triggers, and what genuinely draws them to ${input.player.name}—letting real chemistry, friction, care, banter, or vulnerability play out naturally.
- Reference their Recent Memory with the player organically when it fits the moment.
${protagonistDialogueRule}
Also write an Anonymous Gossip / News Account report STRICTLY grounded in what actually happened in this Activity scene (never invent extra fake incidents that didn't happen in the scene) AND 6-10 realistic TikTok/Gen-Z internet reactions from onlookers who support, mock, or argue with each other via replyToIndex (NEVER more than ${MAX_NEWS_AUTO_COMMENTS}).
RELATIONSHIP RULE:
- Evaluate how significant the scene is for each attendee. Set delta in PERCENT strictly from -3 to +3 (0 = uneventful, +/-1 = pleasant or awkward chat, +/-2 = genuine bonding, vulnerability, or value clash, +/-3 = ONLY huge turning points like saving someone, betrayals, deep confessions).`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting})${input.currentActTitle ? ` | Act: ${input.currentActTitle}` : ''}
Protagonist (Player Character): ${input.player.name} (${input.player.role}, ID: ${input.player.id})
Time & Setting: ${input.timeSetting}
Attendees:
${attendeeText}

Mode: ${isSurprise ? 'SURPRISE ME (AI invents an unexpected, dramatic twist or encounter for the player and attendees!)' : 'PLAYER-DIRECTED STORY (Weave the player character reaction and scene direction into the story)'}
${input.prompt?.trim() ? `Scene Premise / Story: "${input.prompt.trim()}"` : 'Scene Premise: Open / AI Surprise scene fitting the attendees and setting.'}
${unifiedReaction ? `Your Reaction (What ${input.player.name} says and/or does in the story): "${unifiedReaction}"` : ''}
${previousScriptText ? `Current Story Script Being Altered:\n${previousScriptText}` : ''}
${input.revisionPrompt ? `Additional Scene Direction: "${input.revisionPrompt}"\nPrevious summary: ${input.previousSummary ?? ''}` : ''}

Produce:
1. generatedPremise: a concise 1-sentence title/premise summarizing this scene.
2. 6-9 crisp segments alternating second-person "narration" (describing what happens and what "you" do) and "dialogue" (spoken by attending NPCs in natural Gen-Z/character voice${allowPlayerDialogue ? `, PLUS ${input.player.name}'s spoken lines from Your Reaction if they spoke` : ''}).
3. relationshipChanges (-3 to +3 per attendee based on gravity). Leave thoughtUpdates empty [].
4. Choose an Anonymous News / Gossip Account from [${newsOptions || 'news'}] for leakAuthorId reporting ONLY what actually happened in this scene, plus 6-10 TikTok/Gen-Z internet comment reactions (${observerPool}) where commenters actively support, mock, or argue with each other via replyToIndex.`,
    schema,
  });

  const segments = parseActivitySegments(res.segments, {
    id: input.player.id,
    name: input.player.name,
    handle: input.player.handle,
    allowPlayerDialogue,
  });
  const validNewsIds = new Set(activeNews.map((n) => n.id));
  const leakAuthorId = validNewsIds.has(res.leakAuthorId)
    ? res.leakAuthorId
    : activeNews[0]?.id ?? activeAttendees[0]?.id ?? 'player';

  const leakComments = buildSanitizedCommentBatch({
    rawList: res.leakReactions ?? [],
    activeChars: [...activeAttendees, ...activeNews],
    fallbackPool: activeAttendees.length > 0 ? activeAttendees : activeNews,
    prefix: 'act-leak-cmt',
    maxComments: MAX_NEWS_AUTO_COMMENTS,
    fallbackPlayer: input.player,
  }).feedComments;

  return {
    segments:
      segments.length > 0
        ? segments
        : [{ type: 'narration', text: res.summary || 'The encounter unfolds quietly.' }],
    summary: res.summary,
    generatedPremise: res.generatedPremise?.trim() || res.summary,
    repDelta: Math.max(-10, Math.min(12, res.repDelta || 3)),
    relationshipChanges: (res.relationshipChanges ?? []).map((rc) => ({
      characterId: rc.characterId,
      delta: clampRelationshipPercentDelta(rc.delta),
    })),
    // Thought bubbles strictly originate from public feed posts & direct DMs only.
    thoughtUpdates: [],
    leakHeadline: res.leakHeadline,
    leakPostBody: res.leakPostBody,
    leakAuthorId,
    leakComments: leakComments.slice(0, MAX_NEWS_AUTO_COMMENTS),
  };
}

export async function generateNextDayPulse(input: {
  universeName: string;
  universeSetting: string;
  dayNumber: number;
  player: Character;
  characters: Character[];
  recentPlayerActions?: string[];
  currentActTitle?: string;
}): Promise<{
  posts: Array<{
    authorId: string;
    content: string;
    image?: string;
    isLeak: boolean;
    leakHeadline?: string;
    comments: Array<{ authorId: string; text: string; replyToIndex?: number }>;
  }>;
  story: { authorId: string; caption: string; image: string };
  unpromptedDms: Array<{ characterId: string; text: string }>;
}> {
  const activeChars = input.characters.filter((c) => !c.isBlocked);
  const npcs = activeChars.filter((c) => !c.isNewsAccount);
  const news = activeChars.filter((c) => c.isNewsAccount);

  // Pick 2 NPCs weighted by DM Intensity (never blocked, never news)
  const dmCandidate1 = pickNpcForAutonomousDm(npcs, Math.random());
  const remainingForDm = npcs.filter((n) => n.id !== dmCandidate1?.id);
  const dmCandidate2 =
    remainingForDm.length > 0 ? pickNpcForAutonomousDm(remainingForDm, Math.random()) : null;

  const newsTargetCount = Math.min(
    MAX_NEWS_AUTO_COMMENTS,
    npcs.length >= 20
      ? getTargetCommentCount(news[0]?.followers ?? 130000, true, true, npcs.length)
      : Math.max(4, npcs.length),
  );

  const castSummary = formatCompactCastList(activeChars);
  const loreRules = buildUniverseLoreRules(input.universeName, input.currentActTitle);
  const featuredNpcAuthors = shuffleSlice(npcs, 4).map((n) => `${n.id} (${n.name})`);
  const playerActionsSummary =
    input.recentPlayerActions && input.recentPlayerActions.length > 0
      ? input.recentPlayerActions.map((a, i) => `${i + 1}. ${a}`).join('\n')
      : 'Just arrived on campus and observed the timeline.';

  const schema = {
    type: Type.OBJECT,
    properties: {
      posts: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            authorId: { type: Type.STRING },
            content: { type: Type.STRING },
            imageQuery: { type: Type.STRING },
            isLeak: { type: Type.BOOLEAN },
            leakHeadline: { type: Type.STRING },
            comments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  authorId: { type: Type.STRING },
                  text: { type: Type.STRING },
                  replyToIndex: { type: Type.INTEGER },
                },
                required: ['authorId', 'text'],
              },
            },
          },
          required: ['authorId', 'content', 'isLeak', 'comments'],
        },
      },
      story: {
        type: Type.OBJECT,
        properties: {
          authorId: { type: Type.STRING },
          caption: { type: Type.STRING },
          imageQuery: { type: Type.STRING },
        },
        required: ['authorId', 'caption', 'imageQuery'],
      },
      unpromptedDms: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            characterId: { type: Type.STRING },
            text: { type: Type.STRING },
          },
          required: ['characterId', 'text'],
        },
      },
    },
    required: ['posts', 'story', 'unpromptedDms'],
  };

  const dmTargets = [dmCandidate1, dmCandidate2]
    .filter((d): d is Character => Boolean(d))
    .map((d) => `${d.id} (${d.name}, Dynamic:${d.specialDynamic}, DM:${d.dmFrequency})`);

  const res = await generateJsonWithFallback<{
    posts: Array<{
      authorId: string;
      content: string;
      imageQuery?: string;
      isLeak: boolean;
      leakHeadline?: string;
      comments: Array<{ authorId: string; text: string; replyToIndex?: number }>;
    }>;
    story: { authorId: string; caption: string; imageQuery?: string };
    unpromptedDms: Array<{ characterId: string; text: string }>;
  }>({
    systemInstruction: `Advance STATUS: PULSE to Day ${input.dayNumber}. ${INTERNET_VOICE_RULE}
${loreRules}
${ANONYMOUS_NEWS_TRUTH_RULE}
${NPC_COMMENT_INTERACTION_RULE}
NPC DAILY LIFE RULE: NPCs post frequently about EVERYTHING—daily life, what they are doing right now, sports & training, school subjects, professors, essays, dorm food, crushes, and hallway drama.
PHOTO RULE: For both feed posts and stories, include a concise 3-5 word Pinterest aesthetic imageQuery that strictly matches the post content or story caption and fits ${input.universeName} logically (e.g. potions bottles, quidditch pitch, LA rooftop, forest fog).
SCHOOL NEWSPAPER & CAMPUS LIFE RULE: Anonymous news accounts (${news.map((n) => `${n.name} (${n.id})`).join(' / ')}) MUST cover general school/campus life (sports matches/tryouts, professors, exams, strict decrees, House Cup standings, campus events, or drama between OTHER NPCs). NEVER fabricate sightings, curfew breaks, or fake actions about ${input.player.name}! Post 0 MUST be a campus-life news/gazette/wire post by ${news[0]?.id ?? 'news'} with up to ${newsTargetCount} (NEVER more than ${MAX_NEWS_AUTO_COMMENTS}) distinct non-news student comments where characters actively reply to each other (supporting, mocking, and arguing via replyToIndex).`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting})
Day ${input.dayNumber}${input.currentActTitle ? ` | Act: ${input.currentActTitle}` : ''}
Protagonist (from New York): ${input.player.name} (${input.player.handle}), Followers: ${input.player.followers}, Rep: ${input.player.reputation}

Recent Verified Public Feed Activity (for optional natural context ONLY — NEVER invent sightings or rumors about the player!):
${playerActionsSummary}

Active Cast (${activeChars.length} accounts — pull diverse commentators across all houses/roles!):
${castSummary}

Instructions:
1. Generate 4 posts with matching Pinterest imageQuery:
   - Post 0: Campus-life report from ${news[0]?.id ?? 'news'} (${news[0]?.name ?? 'Campus Wire'}) with isLeak=true, leakHeadline, and content covering REAL general school/campus life (sports/Quidditch drama, professors & classes, exam/rule announcements, dining hall/campus events, or rivalries between OTHER students — NEVER invent fake sightings about ${input.player.name}!), plus up to ${newsTargetCount} (NEVER more than ${MAX_NEWS_AUTO_COMMENTS}) distinct Gen-Z/TikTok student comments where characters support, mock, and argue with each other via replyToIndex!
   - Posts 1-3: Everyday autonomous posts from diverse cast members (consider ${featuredNpcAuthors.join(', ')}) posting about sports, training, classes, professors, homework, food, or daily life (isLeak=false), each with 4-${MAX_STUDENT_AUTO_COMMENTS} (STRICTLY max ${MAX_STUDENT_AUTO_COMMENTS}) lively TikTok/Gen-Z replies where characters actively support, mock, or argue with each other (use replyToIndex on at least 2 replies per post).
2. Generate 1 Story update from an active non-news character with caption and matching imageQuery fitting ${input.universeName}.
3. Generate unpromptedDms from: ${dmTargets.join(', ') || npcs[0]?.id}. Make sure at least ${dmTargets.length || 1} proactive DM(s) are included—written in their Private Self with genuine interest, banter, teasing, or check-in energy (never hollow cheerleading)!`,
    schema,
    maxOutputTokens: 8192,
  });

  const validIds = new Set(activeChars.map((c) => c.id));
  const fallbackNpc = npcs[0]?.id ?? activeChars[0]?.id ?? 'player';

  const rawPosts = res.posts ?? [];
  const storyCaption = res.story?.caption || 'New day, new chaos.';
  const storyAuthor =
    validIds.has(res.story?.authorId) && !news.some((n) => n.id === res.story?.authorId)
      ? res.story.authorId
      : fallbackNpc;

  const [storyImage, ...postImages] = await Promise.all([
    fetchSingleInternetPhoto(
      res.story?.imageQuery?.trim() || storyCaption,
      input.universeName,
      storyCaption,
    ),
    ...rawPosts.map((p) =>
      p.imageQuery?.trim()
        ? fetchSingleInternetPhoto(p.imageQuery.trim(), input.universeName, p.content)
        : fetchSingleInternetPhoto(`${input.universeName} aesthetic`, input.universeName, p.content),
    ),
  ]);

  const newsIdSet = new Set(news.map((n) => n.id));

  const fallbackPool = npcs.length > 0 ? npcs : activeChars;

  return {
    posts: rawPosts.map((p, idx) => {
      const resolvedAuthorId = validIds.has(p.authorId)
        ? p.authorId
        : idx === 0 && news[0]
          ? news[0].id
          : npcs[idx % Math.max(1, npcs.length)]?.id ?? fallbackNpc;
      const maxComments =
        newsIdSet.has(resolvedAuthorId) || Boolean(p.isLeak)
          ? MAX_NEWS_AUTO_COMMENTS
          : MAX_STUDENT_AUTO_COMMENTS;
      const { indexedComments } = buildSanitizedCommentBatch({
        rawList: p.comments ?? [],
        activeChars,
        fallbackPool,
        prefix: `nd-cmt-${idx}`,
        maxComments,
        fallbackPlayer: input.player,
      });
      return {
        authorId: resolvedAuthorId,
        content: p.content,
        image: postImages[idx],
        isLeak: Boolean(p.isLeak),
        leakHeadline: p.leakHeadline,
        comments: indexedComments,
      };
    }),
    story: {
      authorId: storyAuthor,
      caption: storyCaption,
      image: storyImage,
    },
    unpromptedDms: (res.unpromptedDms ?? [])
      .filter((d) => validIds.has(d.characterId) && !news.some((n) => n.id === d.characterId))
      .map((d) => ({ characterId: d.characterId, text: d.text })),
  };
}

export async function generateAutonomousFeedBurst(input: {
  universeName: string;
  universeSetting: string;
  dayNumber: number;
  player: Character;
  characters: Character[];
  recentPostsSummary: string;
  recentPlayerActions?: string[];
  currentActTitle?: string;
}): Promise<{
  newPosts: Array<{
    authorId: string;
    content: string;
    isLeak: boolean;
    leakHeadline?: string;
    comments: Array<{ authorId: string; text: string; replyToIndex?: number }>;
  }>;
  story?: { authorId: string; caption: string; image: string };
  reactionsToExistingPosts: Array<{
    postIndex: number;
    authorId: string;
    text: string;
  }>;
  unpromptedDms: Array<{ characterId: string; text: string }>;
}> {
  const activeChars = input.characters.filter((c) => !c.isBlocked);
  const npcs = activeChars.filter((c) => !c.isNewsAccount);
  const news = activeChars.filter((c) => c.isNewsAccount);
  const dmCandidate = pickNpcForAutonomousDm(npcs, Math.random());

  const newsTargetCount = Math.min(
    MAX_NEWS_AUTO_COMMENTS,
    npcs.length >= 20
      ? getTargetCommentCount(news[0]?.followers ?? 130000, true, true, npcs.length)
      : Math.max(4, npcs.length),
  );

  const castSummary = formatCompactCastList(activeChars);
  const loreRules = buildUniverseLoreRules(input.universeName, input.currentActTitle);
  const suggestedSpeakers = shuffleSlice(npcs, 3).map((n) => `${n.id} (${n.name})`);
  const playerActionsSummary =
    input.recentPlayerActions && input.recentPlayerActions.length > 0
      ? input.recentPlayerActions.map((a, i) => `${i + 1}. ${a}`).join('\n')
      : 'Active on the campus timeline.';

  const schema = {
    type: Type.OBJECT,
    properties: {
      newPosts: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            authorId: { type: Type.STRING },
            content: { type: Type.STRING },
            imageQuery: { type: Type.STRING },
            isLeak: { type: Type.BOOLEAN },
            leakHeadline: { type: Type.STRING },
            comments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  authorId: { type: Type.STRING },
                  text: { type: Type.STRING },
                  replyToIndex: { type: Type.INTEGER },
                },
                required: ['authorId', 'text'],
              },
            },
          },
          required: ['authorId', 'content', 'isLeak', 'comments'],
        },
      },
      story: {
        type: Type.OBJECT,
        properties: {
          authorId: { type: Type.STRING },
          caption: { type: Type.STRING },
          imageQuery: { type: Type.STRING },
        },
        required: ['authorId', 'caption', 'imageQuery'],
      },
      reactionsToExistingPosts: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            postIndex: { type: Type.INTEGER },
            authorId: { type: Type.STRING },
            text: { type: Type.STRING },
          },
          required: ['postIndex', 'authorId', 'text'],
        },
      },
      unpromptedDms: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            characterId: { type: Type.STRING },
            text: { type: Type.STRING },
          },
          required: ['characterId', 'text'],
        },
      },
    },
    required: ['newPosts', 'story', 'reactionsToExistingPosts', 'unpromptedDms'],
  };

  const res = await generateJsonWithFallback<{
    newPosts: Array<{
      authorId: string;
      content: string;
      imageQuery?: string;
      isLeak: boolean;
      leakHeadline?: string;
      comments: Array<{ authorId: string; text: string; replyToIndex?: number }>;
    }>;
    story?: { authorId: string; caption: string; imageQuery?: string };
    reactionsToExistingPosts: Array<{ postIndex: number; authorId: string; text: string }>;
    unpromptedDms: Array<{ characterId: string; text: string }>;
  }>({
    systemInstruction: `Simulate live autonomous internet activity on STATUS: PULSE. ${INTERNET_VOICE_RULE}
${loreRules}
${ANONYMOUS_NEWS_TRUTH_RULE}
${NPC_COMMENT_INTERACTION_RULE}
NPCs post constantly about everything: daily life, sports & training, subjects, professors, essays, dining hall chaos, and school events.
PHOTO RULE: For both newPosts and story, provide a concise 3-5 word Pinterest aesthetic imageQuery that strictly matches the post content or story caption and fits ${input.universeName} logically.
CAMPUS NEWS WIRE RULE: Anonymous news/school newspaper accounts (${news.map((n) => `${n.name} (${n.id})`).join(' / ')}) MUST post about overall school/campus life (sports, Quidditch/team rivalries, professors, classes, exam/curfew announcements, campus events, or drama between OTHER NPCs). NEVER invent fake sightings, rumors, or off-screen actions about ${input.player.name}! Post 2 MUST be a campus-life news update (isLeak=true) with up to ${newsTargetCount} (NEVER more than ${MAX_NEWS_AUTO_COMMENTS}) distinct cast replies where characters actively support, mock, and argue with each other via replyToIndex.`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting}) | Day ${input.dayNumber}
Player (from New York): ${input.player.name} (${input.player.handle})

Recent Verified Public Feed Activity (NEVER invent fake sightings or rumors about the player!):
${playerActionsSummary}

Recent Feed Posts (0-based index):
${input.recentPostsSummary}

Active Cast (${activeChars.length} accounts — vary commentators across the full cast!):
${castSummary}

Instructions:
1. Generate 3 brand-new posts with matching Pinterest imageQuery:
   - Posts 0 & 1: Everyday life/sports/class/professor posts by diverse NPCs (try ${suggestedSpeakers.join(', ')}), isLeak=false, each with 4-${MAX_STUDENT_AUTO_COMMENTS} (STRICTLY max ${MAX_STUDENT_AUTO_COMMENTS}) TikTok/Gen-Z comments where characters actively support, mock, and argue with each other via replyToIndex.
   - Post 2: Campus-life report from ${news[0]?.id ?? news[1]?.id ?? 'news'} (${news[0]?.name ?? 'Campus Wire'}), isLeak=true with leakHeadline, covering REAL general school life (sports/matches, professors/classes, rules, campus events, or other students' drama — NEVER fabricating sightings about ${input.player.name}!), plus up to ${newsTargetCount} (NEVER more than ${MAX_NEWS_AUTO_COMMENTS}) distinct Gen-Z student replies supporting, mocking, and arguing with each other via replyToIndex!
2. Generate 1 Story update from a non-news NPC with caption and matching imageQuery fitting ${input.universeName}.
3. Generate 4 new reactionsToExistingPosts (postIndex 0..3) from different cast members reacting to the post or supporting/roasting/arguing with the thread.
${dmCandidate ? `4. Generate 1 proactive unpromptedDm from ${dmCandidate.id} (${dmCandidate.name}, DM:${dmCandidate.dmFrequency}) texting the player unprompted in their Private Self with grounded curiosity, banter, concern, or teasing (never hollow flattery).` : '4. Optionally include 1 proactive DM from an active NPC.'}`,
    schema,
    maxOutputTokens: 8192,
  });

  const validIds = new Set(activeChars.map((c) => c.id));
  const fallbackNpc = npcs[0]?.id ?? activeChars[0]?.id ?? 'player';

  const rawNewPosts = res.newPosts ?? [];
  const resolvedImages = await Promise.all(
    rawNewPosts.map((p) =>
      p.imageQuery?.trim()
        ? fetchSingleInternetPhoto(p.imageQuery.trim(), input.universeName, p.content)
        : fetchSingleInternetPhoto(`${input.universeName} aesthetic`, input.universeName, p.content),
    ),
  );

  let resolvedStory: { authorId: string; caption: string; image: string } | undefined;
  if (res.story?.caption) {
    const storyAuthor =
      validIds.has(res.story.authorId) && !news.some((n) => n.id === res.story?.authorId)
        ? res.story.authorId
        : fallbackNpc;
    const storyImg = await fetchSingleInternetPhoto(
      res.story.imageQuery?.trim() || res.story.caption,
      input.universeName,
      res.story.caption,
    );
    resolvedStory = {
      authorId: storyAuthor,
      caption: res.story.caption,
      image: storyImg,
    };
  }

  const newsIdSet = new Set(news.map((n) => n.id));

  const fallbackPool = npcs.length > 0 ? npcs : activeChars;
  const reactionCounts = new Map<string, number>();

  return {
    newPosts: rawNewPosts.map((p, idx) => {
      const resolvedAuthorId = validIds.has(p.authorId)
        ? p.authorId
        : idx === 2 && news[0]
          ? news[0].id
          : npcs[idx % Math.max(1, npcs.length)]?.id ?? fallbackNpc;
      const maxComments =
        newsIdSet.has(resolvedAuthorId) || Boolean(p.isLeak)
          ? MAX_NEWS_AUTO_COMMENTS
          : MAX_STUDENT_AUTO_COMMENTS;
      const { indexedComments } = buildSanitizedCommentBatch({
        rawList: p.comments ?? [],
        activeChars,
        fallbackPool,
        prefix: `pulse-cmt-${idx}`,
        maxComments,
        fallbackPlayer: input.player,
      });
      return {
        authorId: resolvedAuthorId,
        content: p.content,
        image: resolvedImages[idx],
        isLeak: Boolean(p.isLeak),
        leakHeadline: p.leakHeadline,
        comments: indexedComments,
      };
    }),
    story: resolvedStory,
    reactionsToExistingPosts: (res.reactionsToExistingPosts ?? [])
      .map((r, idx) => {
        const cleanText = sanitizeAiCommentText(r.text);
        if (!cleanText) return null;
        const speaker = resolveCommentSpeaker({
          rawAuthorId: r.authorId,
          activeChars,
          fallbackPool,
          usedCounts: reactionCounts,
          seedIndex: idx,
          maxPerSpeaker: 1,
        });
        const authorId = speaker?.id ?? fallbackNpc;
        reactionCounts.set(authorId, (reactionCounts.get(authorId) ?? 0) + 1);
        return {
          postIndex: Math.max(0, r.postIndex || 0),
          authorId,
          text: cleanText,
        };
      })
      .filter((r): r is { postIndex: number; authorId: string; text: string } => Boolean(r)),
    unpromptedDms: (res.unpromptedDms ?? [])
      .filter((d) => validIds.has(d.characterId) && !news.some((n) => n.id === d.characterId))
      .map((d) => ({ characterId: d.characterId, text: d.text })),
  };
}

export async function generateCustomCharacter(input: {
  universeName: string;
  universeSetting: string;
  concept: string;
}): Promise<{
  name: string;
  handle: string;
  role: string;
  bio: string;
  personality: string;
  coreValues: string[];
  flawsAndTriggers: string[];
  publicMaskVsPrivateSelf: string;
  whatDrawsThemToPlayer: string;
  specialDynamic: string;
  relationshipScore: number;
  dmFrequency: 'low' | 'medium' | 'high';
  isNewsAccount: boolean;
}> {
  const schema = {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING },
      handle: { type: Type.STRING },
      role: { type: Type.STRING },
      bio: { type: Type.STRING },
      personality: { type: Type.STRING },
      coreValues: { type: Type.ARRAY, items: { type: Type.STRING } },
      flawsAndTriggers: { type: Type.ARRAY, items: { type: Type.STRING } },
      publicMaskVsPrivateSelf: { type: Type.STRING },
      whatDrawsThemToPlayer: { type: Type.STRING },
      specialDynamic: { type: Type.STRING },
      relationshipScore: { type: Type.INTEGER },
      dmFrequency: { type: Type.STRING },
      isNewsAccount: { type: Type.BOOLEAN },
    },
    required: [
      'name',
      'handle',
      'role',
      'bio',
      'personality',
      'coreValues',
      'flawsAndTriggers',
      'publicMaskVsPrivateSelf',
      'whatDrawsThemToPlayer',
      'specialDynamic',
      'relationshipScore',
      'dmFrequency',
      'isNewsAccount',
    ],
  };

  return generateJsonWithFallback({
    systemInstruction:
      'Create a vivid, psychologically grounded, original character profile in 100% English for STATUS: PULSE. Include 2-3 authentic coreValues, 2-3 realistic flawsAndTriggers, a sharp publicMaskVsPrivateSelf contrast, and a compelling whatDrawsThemToPlayer hook (avoid generic flattery).',
    prompt: `Universe: ${input.universeName} (${input.universeSetting})
Concept: "${input.concept}"
Return name, @handle, role, punchy Gen-Z social bio, personality, coreValues (2-3 principles), flawsAndTriggers (2-3 insecurities/blind spots), publicMaskVsPrivateSelf, whatDrawsThemToPlayer, specialDynamic, relationshipScore (-80 to 80), dmFrequency ("low" | "medium" | "high"), and isNewsAccount boolean.`,
    schema,
  });
}

export async function generateCustomUniverse(input: {
  concept: string;
}): Promise<{
  name: string;
  tagline: string;
  setting: string;
  themeDescription: string;
  defaultPlayerName: string;
  defaultPlayerHandle: string;
  defaultPlayerRole: string;
  defaultPlayerBio: string;
  characters: Array<{
    name: string;
    handle: string;
    role: string;
    bio: string;
    personality: string;
    coreValues: string[];
    flawsAndTriggers: string[];
    publicMaskVsPrivateSelf: string;
    whatDrawsThemToPlayer: string;
    specialDynamic: string;
    relationshipScore: number;
    dmFrequency: 'low' | 'medium' | 'high';
    isNewsAccount: boolean;
  }>;
  openingLeakHeadline: string;
  openingLeakBody: string;
}> {
  const schema = {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING },
      tagline: { type: Type.STRING },
      setting: { type: Type.STRING },
      themeDescription: { type: Type.STRING },
      defaultPlayerName: { type: Type.STRING },
      defaultPlayerHandle: { type: Type.STRING },
      defaultPlayerRole: { type: Type.STRING },
      defaultPlayerBio: { type: Type.STRING },
      characters: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            handle: { type: Type.STRING },
            role: { type: Type.STRING },
            bio: { type: Type.STRING },
            personality: { type: Type.STRING },
            coreValues: { type: Type.ARRAY, items: { type: Type.STRING } },
            flawsAndTriggers: { type: Type.ARRAY, items: { type: Type.STRING } },
            publicMaskVsPrivateSelf: { type: Type.STRING },
            whatDrawsThemToPlayer: { type: Type.STRING },
            specialDynamic: { type: Type.STRING },
            relationshipScore: { type: Type.INTEGER },
            dmFrequency: { type: Type.STRING },
            isNewsAccount: { type: Type.BOOLEAN },
          },
          required: [
            'name',
            'handle',
            'role',
            'bio',
            'personality',
            'coreValues',
            'flawsAndTriggers',
            'publicMaskVsPrivateSelf',
            'whatDrawsThemToPlayer',
            'specialDynamic',
            'relationshipScore',
            'dmFrequency',
            'isNewsAccount',
          ],
        },
      },
      openingLeakHeadline: { type: Type.STRING },
      openingLeakBody: { type: Type.STRING },
    },
    required: [
      'name',
      'tagline',
      'setting',
      'themeDescription',
      'defaultPlayerName',
      'defaultPlayerHandle',
      'defaultPlayerRole',
      'defaultPlayerBio',
      'characters',
      'openingLeakHeadline',
      'openingLeakBody',
    ],
  };

  return generateJsonWithFallback({
    systemInstruction:
      'Create a complete playable social media life-simulator universe in 100% English for STATUS: PULSE. Protagonist comes from New York. Include 6 characters: 5 psychologically grounded cast members (each with 2-3 coreValues, 2-3 flawsAndTriggers, publicMaskVsPrivateSelf, and whatDrawsThemToPlayer) + 1 Anonymous News Account (isNewsAccount=true).',
    prompt: `User Universe Idea: "${input.concept}"
Generate universe name, tagline, setting, themeDescription, default protagonist from New York, 6 characters (with dmFrequency "low"|"medium"|"high" and deep character psychology fields), and an opening gossip post.`,
    schema,
  });
}

export async function generateThreadReply(input: {
  universeName: string;
  universeSetting: string;
  player: Character;
  postContent: string;
  postAuthorId?: string;
  replyToHandle?: string;
  replyToCommentId?: string;
  playerCommentId?: string;
  existingComments: FeedComment[];
  playerCommentText: string;
  hasImage?: boolean;
  characters: Character[];
  currentActTitle?: string;
}): Promise<{
  comments: FeedComment[];
  relationshipChanges: Array<{ characterId: string; delta: number }>;
  thoughtUpdates: Array<{ characterId: string; thought: string }>;
  gossipLeak?: {
    authorId: string;
    headline: string;
    content: string;
    comments: FeedComment[];
  } | null;
}> {
  const activeChars = input.characters.filter((c) => !c.isBlocked);
  const nonNews = activeChars.filter((c) => !c.isNewsAccount);
  const newsAccounts = activeChars.filter((c) => c.isNewsAccount);

  // Identify focused characters whose full Bio + Personality must be surfaced:
  // post author, replied-to character, recent thread participants, and characters mentioned by name/handle.
  const richBioIds = new Set<string>();
  if (input.postAuthorId) richBioIds.add(input.postAuthorId);
  if (input.replyToHandle) {
    const target = activeChars.find(
      (c) => c.handle.toLowerCase() === input.replyToHandle!.toLowerCase(),
    );
    if (target) richBioIds.add(target.id);
  }
  for (const existing of input.existingComments.slice(-8)) {
    richBioIds.add(existing.authorId);
  }
  const commentLower = input.playerCommentText.toLowerCase();
  for (const c of nonNews) {
    if (
      commentLower.includes(c.name.toLowerCase().split(' ')[0]) ||
      commentLower.includes(c.handle.toLowerCase())
    ) {
      richBioIds.add(c.id);
    }
  }
  // Ensure at least a handful of non-news cast members always have rich bio context
  for (const c of nonNews.slice(0, 12)) {
    richBioIds.add(c.id);
  }

  const castSummary = formatCompactCastList(activeChars, richBioIds);
  const loreRules = buildUniverseLoreRules(input.universeName, input.currentActTitle);

  const recentThreadContext = input.existingComments
    .slice(-8)
    .map((c) => {
      const author =
        c.authorId === input.player.id || c.authorId === 'player'
          ? input.player
          : activeChars.find((ch) => ch.id === c.authorId);
      const replyPrefix = c.replyToHandle ? ` [replying to ${c.replyToHandle}]` : '';
      return `- ${author?.name ?? c.authorId} (${author?.handle ?? ''})${replyPrefix}: ${c.image ? '[Attached photo] ' : ''}"${c.text}"`;
    })
    .join('\n');

  const postAuthor = activeChars.find((c) => c.id === input.postAuthorId);
  const repliedToChar = input.replyToHandle
    ? activeChars.find((c) => c.handle.toLowerCase() === input.replyToHandle!.toLowerCase())
    : undefined;

  const schema = {
    type: Type.OBJECT,
    properties: {
      comments: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            authorId: { type: Type.STRING },
            text: {
              type: Type.STRING,
              description: 'Natural English Gen-Z reply text (never a bare number or index).',
            },
            replyToIndex: {
              type: Type.INTEGER,
              description: 'Optional 0-based index of an earlier reply in this batch when chaining onto another NPC reply.',
            },
            replyingToPlayer: {
              type: Type.BOOLEAN,
              description: 'True when replying directly to the player comment.',
            },
          },
          required: ['authorId', 'text'],
        },
      },
      relationshipChanges: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            characterId: { type: Type.STRING },
            delta: { type: Type.INTEGER },
          },
          required: ['characterId', 'delta'],
        },
      },
      thoughtUpdates: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            characterId: { type: Type.STRING },
            thought: { type: Type.STRING },
          },
          required: ['characterId', 'thought'],
        },
      },
      shouldTriggerGossip: { type: Type.BOOLEAN },
      gossipAuthorId: { type: Type.STRING },
      gossipHeadline: { type: Type.STRING },
      gossipBody: { type: Type.STRING },
    },
    required: ['comments'],
  };

  const res = await generateJsonWithFallback<{
    comments: Array<{
      authorId: string;
      text: string;
      replyToIndex?: number;
      replyingToPlayer?: boolean;
    }>;
    relationshipChanges?: Array<{ characterId: string; delta: number }>;
    thoughtUpdates?: Array<{ characterId: string; thought: string }>;
    shouldTriggerGossip?: boolean;
    gossipAuthorId?: string;
    gossipHeadline?: string;
    gossipBody?: string;
  }>({
    systemInstruction: `You are the live conversation simulation engine for STATUS: PULSE. ${INTERNET_VOICE_RULE}
${loreRules}
${ANONYMOUS_NEWS_TRUTH_RULE}
${NPC_COMMENT_INTERACTION_RULE}
CRITICAL REPLY CHAIN RULE:
- You MUST generate 2-4 active NPC replies that form a real back-and-forth REPLY CHAIN stemming directly from ${input.player.name}'s comment${input.hasImage ? ' (and attached photo!)' : ''}!
- Comment 0 MUST have replyingToPlayer=true and reply directly to ${input.player.name} (${input.player.handle})${repliedToChar && !repliedToChar.isNewsAccount ? ` — ideally from ${repliedToChar.name} (${repliedToChar.id}) since the player replied to them!` : postAuthor && !postAuthor.isNewsAccount ? ` — ideally from ${postAuthor.name} (${postAuthor.id}) or an active thread participant!` : ''}.
- Subsequent replies (Comments 1-3) MUST either reply directly to ${input.player.name} (replyingToPlayer=true) OR chain onto Comment 0 / an earlier reply in this batch (replyingToPlayer=false, replyToIndex=0 or 1) to SUPPORT, MOCK, or ARGUE with what ${input.player.name} or the previous NPC just said!
- Do NOT include @handle inside text; the UI renders @handle automatically from reply targeting.
RELATIONSHIP & THOUGHT RULE:
- In relationshipChanges, evaluate whether the player's comment meaningfully shifted things with specific NPCs (e.g. defending them, flirting, publicly roasting/exposing them, making a huge confession). Delta is in PERCENT strictly [-3, +3]: 0 = ordinary remark, +/-1 = light warmth or jab, +/-2 = heartfelt defense/support or sharp burn, +/-3 = ONLY huge dramatic bombshell or deep confession.
- In thoughtUpdates, write the private inner thought (1-2 short sentences) for each replying character right after reading the player's public comment.
ANONYMOUS GOSSIP RULE:
- Set shouldTriggerGossip=false for normal comments. ONLY set shouldTriggerGossip=true if the player's actual comment drops a massive public bombshell/scandal, and report STRICTLY on what the player actually wrote (NEVER invent off-screen sightings!).`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting})
${postAuthor ? `Post Author: ${postAuthor.name} (${postAuthor.handle})` : ''}
Post: "${input.postContent}"
${recentThreadContext ? `Recent Thread:\n${recentThreadContext}\n` : ''}
Player ${input.player.name} (${input.player.handle})${input.replyToHandle ? ` replying to ${input.replyToHandle}` : ''} just commented${input.hasImage ? ' [WITH ATTACHED PHOTO]' : ''}:
"${input.playerCommentText}"

Active Cast (check Personality + Bio + Values + Bond strictly for authentic Gen-Z voice):
${castSummary}

Generate 2-4 active NPC replies forming a real reply chain off ${input.player.name}'s comment${input.hasImage ? ' and photo' : ''} (where Comment 0 replies directly to ${input.player.handle}, and other NPCs jump in to reply to ${input.player.handle} or support/mock/argue with each other via replyToIndex), plus situational relationshipChanges (-3 to +3) and thoughtUpdates.`,
    schema,
  });

  const nonNewsPool = nonNews.length > 0 ? nonNews : activeChars;
  const fallbackPool = nonNewsPool.length > 0 ? nonNewsPool : [input.player];

  const comments: FeedComment[] = [];
  const usedCounts = new Map<string, number>();
  const rawIndexToBuiltIndex = new Map<number, number>();
  let lastAuthorId: string | undefined;
  const rawList = res.comments ?? [];

  for (let i = 0; i < rawList.length; i++) {
    const raw = rawList[i];
    if (!raw?.text) continue;

    const leaked = parseLeakedReplyMetadata(raw.text);
    const candidateIdx =
      typeof raw.replyToIndex === 'number' && Number.isInteger(raw.replyToIndex)
        ? raw.replyToIndex
        : leaked.replyToIndex;

    let targetBuiltIndex: number | undefined;
    if (i > 0 && !raw.replyingToPlayer && typeof candidateIdx === 'number' && candidateIdx >= 0) {
      const mapped = rawIndexToBuiltIndex.get(candidateIdx);
      if (mapped !== undefined && mapped < comments.length) {
        targetBuiltIndex = mapped;
      } else if (candidateIdx < comments.length) {
        targetBuiltIndex = candidateIdx;
      }
    }

    const preliminaryTarget =
      targetBuiltIndex !== undefined ? comments[targetBuiltIndex] : undefined;

    const resolvedSpeaker = resolveCommentSpeaker({
      rawAuthorId: raw.authorId,
      activeChars,
      fallbackPool,
      usedCounts,
      lastAuthorId,
      replyTargetAuthorId: preliminaryTarget?.authorId,
      seedIndex: i,
      maxPerSpeaker: 1,
    });
    const authorId = resolvedSpeaker?.id ?? fallbackPool[i % fallbackPool.length].id;

    // Never allow self-reply; fall back to chaining onto the player's comment
    const replyTarget =
      preliminaryTarget && preliminaryTarget.authorId !== authorId
        ? preliminaryTarget
        : undefined;
    const replyAuthor = replyTarget
      ? activeChars.find((c) => c.id === replyTarget.authorId)
      : undefined;
    const chainsToPlayer = !replyTarget;
    const replyHandle = normalizeHandle(
      chainsToPlayer ? input.player.handle : replyAuthor?.handle,
    );
    const replyToCommentId = chainsToPlayer ? input.playerCommentId : replyTarget?.id;

    const cleanText = sanitizeAiCommentText(raw.text, replyHandle);
    if (!cleanText) continue;

    rawIndexToBuiltIndex.set(i, comments.length);
    usedCounts.set(authorId, (usedCounts.get(authorId) ?? 0) + 1);
    lastAuthorId = authorId;

    comments.push({
      id: `thread-reply-${Date.now()}-${i}`,
      authorId,
      text: cleanText,
      timestamp: 'Just now',
      replyToCommentId,
      replyToHandle: replyHandle,
      likes: Math.floor(10 + Math.random() * 80),
    });
  }

  const nonNewsIds = new Set(nonNews.map((n) => n.id));
  const relationshipChanges = (res.relationshipChanges ?? [])
    .filter((rc) => nonNewsIds.has(rc.characterId))
    .map((rc) => ({
      characterId: rc.characterId,
      delta: clampRelationshipPercentDelta(rc.delta),
    }))
    .filter((rc) => rc.delta !== 0);

  const thoughtUpdates = (res.thoughtUpdates ?? [])
    .filter((tu) => nonNewsIds.has(tu.characterId) && Boolean(tu.thought?.trim()))
    .map((tu) => ({
      characterId: tu.characterId,
      thought: tu.thought.trim(),
    }));

  const gossipLeak =
    res.shouldTriggerGossip &&
    newsAccounts.length > 0 &&
    res.gossipHeadline?.trim() &&
    res.gossipBody?.trim()
      ? {
          authorId:
            res.gossipAuthorId && newsAccounts.some((n) => n.id === res.gossipAuthorId)
              ? res.gossipAuthorId
              : newsAccounts[0].id,
          headline: res.gossipHeadline.trim(),
          content: res.gossipBody.trim(),
          comments: comments.slice(0, 2).map((c, idx) => ({
            ...c,
            id: `gossip-reply-${Date.now()}-${idx}`,
            replyToCommentId: undefined,
            replyToHandle: undefined,
          })),
        }
      : null;

  return { comments, relationshipChanges, thoughtUpdates, gossipLeak };
}

export async function generateCharacterThought(input: {
  universeName: string;
  universeSetting: string;
  player: Character;
  character: Character;
  recentPlayerActions: string[];
  recentConversationSummary?: string;
  dayNumber: number;
  currentActTitle?: string;
}): Promise<{ thought: string }> {
  const loreRules = buildUniverseLoreRules(input.universeName, input.currentActTitle);
  const friendshipPct = relationshipScoreToPercent(input.character.relationshipScore);
  const psychBlock = formatCharacterPsychologyBlock(input.character, true);

  const schema = {
    type: Type.OBJECT,
    properties: {
      thought: { type: Type.STRING },
    },
    required: ['thought'],
  };

  const actionsBlock =
    input.recentPlayerActions.length > 0
      ? input.recentPlayerActions.slice(0, 8).map((a) => `- ${a}`).join('\n')
      : '- No recent public feed posts yet; just observing the timeline.';

  const voiceOverride = getIndividualVoiceOverride(input.character);
  const charIsNonGenZ = isNonGenZCharacter(input.character);

  const res = await generateJsonWithFallback<{ thought: string }>({
    systemInstruction: `You write a short, raw, unfiltered inner monologue Thought Bubble for a character in STATUS: PULSE. ${charIsNonGenZ ? voiceOverride : INTERNET_VOICE_RULE}
${loreRules}
STRICT KNOWLEDGE ISOLATION RULE (CRITICAL):
- ${input.character.name} ONLY knows what is explicitly provided below: (1) public feed posts/comments everyone on campus can see, and (2) direct DMs sent specifically between ${input.player.name} and ${input.character.name}.
- ${input.character.name} MUST NEVER know, guess, or reference any private DM ${input.player.name} sent to another character, any secret anonymous post ${input.player.name} made as Gossip Girl, or any private off-feed scene ${input.character.name} was not told about in posts or their own DMs!
- Write in first person ("I..." or internal fragment), 1-2 crisp sentences max (under 180 characters preferred so it fits cleanly inside a profile thought bubble next to their avatar).
- Sound unmistakably like ${input.character.name}'s Private Self (grounded curiosity, dry humor, tension, worry, or intrigue—never hollow flattery), shaped by their Core Values, Flaws/Triggers, What Draws Them To Player, Bond Tag (${input.character.specialDynamic}), and Friendship (${friendshipPct}%).`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting}) | Day ${input.dayNumber}${input.currentActTitle ? ` | ${input.currentActTitle}` : ''}
Character: ${input.character.name} (${input.character.handle}) | Role: ${input.character.role}
Character Bio / Description: ${input.character.bio}
Personality: ${input.character.personality}
${psychBlock}
Specific Bond Tag with ${input.player.name}: ${input.character.specialDynamic}
Unified Friendship Level: ${friendshipPct}%

Player: ${input.player.name} (${input.player.handle}), Rep: ${input.player.reputation}, Followers: ${input.player.followers}
Public Feed Posts & Comments Visible To Everyone:
${actionsBlock}
${input.recentConversationSummary ? `\nDirect DM Thread STRICTLY Between ${input.player.name} and ${input.character.name}:\n${input.recentConversationSummary}` : '\nDirect DM Thread: (No direct DMs exchanged between you two yet.)'}

Write ${input.character.name}'s current inner Thought Bubble based ONLY on the public feed posts/comments and direct DMs with ${input.character.name} above.`,
    schema,
  });

  return {
    thought:
      res.thought?.trim() ||
      `Keeping an eye on ${input.player.name}'s next post on the feed.`,
  };
}

