import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  calculateRealisticFollowerGain,
  clampRelationshipPercentDelta,
  getTargetCommentCount,
  parseActivitySegments,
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
  'Write in 100% natural English like real people on the real internet (Twitter/X, TikTok, Instagram): authentic slang, quick ratio replies, sarcasm, inside jokes, stan energy, callouts, and organic back-and-forth debates—never stiff robotic paragraphs. Every comment "text" MUST be a real natural-language comment (never a bare number, index, or placeholder like "0" or "3").';

function buildUniverseLoreRules(universeName: string, currentActTitle?: string): string {
  const universalRapportRule = `NATURAL CHARACTER BEHAVIOR & INTEREST RULE:
- Characters MUST behave naturally and stay true to their own distinct personalities, pride, moods, humor, and boundaries—NEVER make characters fawn, grovel, worship, or completely fold to the player.
- Instead, keep them authentic, sharp, and grounded while showing natural curiosity and genuine interest in the player (bantering, asking questions, noticing what she does, teasing or warming up organically over time).`;

  if (!/harry potter/i.test(universeName)) {
    return universalRapportRule;
  }
  const lateReveal =
    currentActTitle && /Act (2[2-9]|30)\b/i.test(currentActTitle)
      ? 'Late-story awakening has begun: rumors of her ancient wandless Boiohaemum power are circulating alongside her pure-blood heritage.'
      : 'To every classmate at Hogwarts, Blair Waldorf wields her wand naturally while quietly investigating her mother\'s disappearance.';

  return `${universalRapportRule}
HOGWARTS PLATFORM & HOUSE OF WALDORF LORE RULES:
- PROTAGONIST BACKGROUND (PURE-BLOOD HEIRESS BLAIR WALDORF): The protagonist is Blair Waldorf (@blairwaldorf), a Pure-Blood Heiress whose surname "Waldorf" goes deep into ancient wizarding history.
- NATURAL SLYTHERIN RECOGNITION (NOT SUBSERVIENCE): Draco Malfoy, Pansy Parkinson, Blaise Zabini, Theodore Nott, Daphne & Astoria Greengrass, Crabbe, Goyle, and other Slytherins are aware of Blair Waldorf's pure-blood heritage and deep Waldorf family history, so they take her seriously as a peer of real standing and show genuine interest in her—while remaining completely natural and in-character (Draco keeps his dry wit, pride, and composure; Pansy keeps her sharp social edge; Blaise stays cool and observant; nobody grovels or bows).
- STUDENTS-ONLY PLATFORM: This platform is strictly for Hogwarts students and student-run school newspapers. Non-students (professors like Snape, Umbridge, McGonagall, Dumbledore, Lupin, Voldemort) NEVER have accounts, never post, and never DM—students may talk ABOUT professors, classes, homework, and campus life!
- ${lateReveal}`;
}

function formatCompactCastList(chars: Character[], richBioIds?: Set<string>): string {
  return chars
    .map((c) => {
      const tag = c.isNewsAccount ? 'NEWS' : `DM:${c.dmFrequency}`;
      const friendshipPct = relationshipScoreToPercent(c.relationshipScore);
      const base = `${c.id} | ${c.name} (${c.handle}) | ${c.role} | ${tag} | Bond:${c.specialDynamic} (Friendship:${friendshipPct}%) | Personality: ${c.personality}`;
      if (richBioIds?.has(c.id) || chars.length <= 20) {
        return `${base} | Bio: ${c.bio}`;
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
  const newsTargetComments =
    nonNews.length >= 20
      ? Math.min(40, getTargetCommentCount(newsAccounts[0]?.followers ?? 130000, true, true, nonNews.length))
      : Math.max(4, nonNews.length);
  const targetComments = isGossipGirlPost
    ? newsTargetComments
    : getTargetCommentCount(input.player.followers, isScandal);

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
Generate realistic comment threads where cast members react authentically based on their Character Personality, Bio, and Bond Tag, AND actively reply to each other (set replyToIndex to a 0-based earlier comment index). Do not include @handle inside text when replyToIndex is set.
${
  isGossipGirlPost
    ? `CRITICAL GOSSIP GIRL SECRET IDENTITY RULE:
- This post was published on the open anonymous "Gossip Girl" (@gossipgirl) account!
- The player (${input.player.name}) secretly posted this blast using the open Gossip Girl account, BUT NONE OF THE NPCs KNOW OR SUSPECT THAT ${input.player.name} POSTED IT!
- NPCs treat this as an official, shocking anonymous Gossip Girl blast (@gossipgirl). They react to the rumor/people mentioned in the blast, speculate who sent the tip to Gossip Girl, defend or roast the targets of the blast, and debate each other across ${targetComments} comments! Never say or imply that ${input.player.name} is Gossip Girl.`
    : `School newspapers are a massive campus event: whenever shouldTriggerNewsLeak is true, generate ${newsTargetComments} distinct non-news cast replies under newsLeakReactions reacting to the newspaper and debating each other!`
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
1. Generate ${targetComments} lively comments from distinct cast members aligned with each speaker's Personality and Bio, with at least 4 direct replies between NPCs (replyToIndex >= 0).${isGossipGirlPost ? ' Remember: NPCs think the anonymous Gossip Girl (@gossipgirl) posted this and have zero idea the player wrote it!' : ''}
2. Compute repDelta (-6 to +8) and engagementQuality (0.2 to 1.0).
3. Include relationshipChanges ONLY for characters meaningfully affected by this post, with delta strictly between -3 and +3 depending on situation gravity.
4. Include thoughtUpdates for 2-4 reacting non-news characters giving their short private inner thought (1-2 sentences) about ${isGossipGirlPost ? 'this Gossip Girl blast and how it affects campus drama' : `what ${input.player.name} just posted`}.
5. ${isGossipGirlPost ? 'Because this post is ALREADY an anonymous Gossip Girl blast, set shouldTriggerNewsLeak=false.' : `If dramatic, scandalous, or newsworthy, set shouldTriggerNewsLeak=true using a News account (${newsAccounts.map((n) => n.id).join(', ') || 'none'}) AND generate ${newsTargetComments} distinct cast comments in newsLeakReactions (keep each comment punchy, 1 sentence, natural internet banter, replying to each other with replyToIndex).`}
${dmCandidate ? `6. Also write proactiveDmText: a quick 1-2 sentence DM from ${dmCandidate.name} (${dmCandidate.id}, Bond: ${dmCandidate.specialDynamic}, DM intensity: ${dmCandidate.dmFrequency}) ${isGossipGirlPost ? `messaging ${input.player.name} privately to gossip about the new Gossip Girl blast ("Did you see what Gossip Girl just posted?!") without knowing ${input.player.name} wrote it.` : "reacting privately to the player's post."}` : ''}`,
    schema,
    maxOutputTokens: 8192,
  });

  const validIds = new Set(activeChars.map((c) => c.id));
  const fallbackPool = nonNews.length > 0 ? nonNews : activeChars;

  const mapComments = (
    rawList: Array<{ authorId: string; text: string; replyToIndex?: number }> = [],
    prefix: string,
  ): FeedComment[] => {
    const built: FeedComment[] = [];
    for (let i = 0; i < rawList.length; i++) {
      const raw = rawList[i];
      if (!raw?.text) continue;
      const authorId = validIds.has(raw.authorId)
        ? raw.authorId
        : fallbackPool[i % Math.max(1, fallbackPool.length)]?.id ?? input.player.id;
      const replyTarget =
        typeof raw.replyToIndex === 'number' &&
        raw.replyToIndex >= 0 &&
        raw.replyToIndex < built.length
          ? built[raw.replyToIndex]
          : undefined;
      const replyAuthor = replyTarget
        ? activeChars.find((c) => c.id === replyTarget.authorId)
        : undefined;
      const cleanText = sanitizeAiCommentText(raw.text, replyAuthor?.handle);
      if (!cleanText) continue;

      built.push({
        id: `${prefix}-${Date.now()}-${i}`,
        authorId,
        text: cleanText,
        timestamp: 'Just now',
        replyToCommentId: replyTarget?.id,
        replyToHandle: replyAuthor?.handle,
        likes: Math.floor(14 + Math.random() * 240),
      });
    }
    return built;
  };

  const builtComments = mapComments(result.comments, 'cmt');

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
          comments: mapComments(result.newsLeakReactions ?? [], 'leak-cmt'),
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
      shouldTriggerGossip: { type: Type.BOOLEAN },
      gossipHeadline: { type: Type.STRING },
      gossipBody: { type: Type.STRING },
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

  const res = await generateJsonWithFallback<{
    replyText: string;
    relationshipDelta: number;
    thoughtBubble?: string;
    shouldTriggerGossip?: boolean;
    gossipHeadline?: string;
    gossipBody?: string;
  }>({
    systemInstruction: `Write realistic, fast, in-character DMs for STATUS: PULSE. ${INTERNET_VOICE_RULE} ${loreRules}
Match ${input.recipient.name}'s full character description (Bio), Personality, DM intensity (${input.recipient.dmFrequency}), and Bond Tag (${input.recipient.specialDynamic}) strictly.
RELATIONSHIP RULE: Evaluate the situational significance of this exchange carefully. relationshipDelta is in PERCENT (strictly -3 to +3 max):
- 0 for dry/neutral small talk
- +/-1 for light warmth, humor, or minor friction
- +/-2 for genuine emotional vulnerability, support, or sharp conflict
- +/-3 ONLY if something truly major happened (big secret trusted, huge apology/betrayal, romantic/dramatic breakthrough).
ANONYMOUS GOSSIP RULE: If the player's DM or attached photo involves juicy campus drama, secret rendezvous, flirting, rivalry, or late-night rule-breaking, set shouldTriggerGossip=true and write an anonymous Hogwarts/campus gossip wire update (gossipHeadline + gossipBody) reporting what ${input.player.name} (${input.player.handle}) was just spotted or rumored doing with ${input.recipient.name}!`,
    prompt: `Universe: ${input.universeName}${input.currentActTitle ? ` | Act: ${input.currentActTitle}` : ''}
Recipient: ${input.recipient.name} (${input.recipient.handle}) | ${input.recipient.role}
Character Description (Bio): ${input.recipient.bio}
Personality: ${input.recipient.personality}
Specific Bond Tag: ${input.recipient.specialDynamic} | Unified Friendship: ${friendshipPct}%
Player (from New York): ${input.player.name} (${input.player.handle})

Recent DMs:
${recentHistory || '(First DM)'}

Player sent: "${input.userMessage}"${input.hasImage ? ' [Player attached a photo in this DM]' : ''}

Write:
1. replyText: ${input.recipient.name}'s reply (1-3 punchy sentences strictly matching their bio & personality${input.hasImage ? ', explicitly reacting to the photo they just received' : ''}).
2. relationshipDelta: integer strictly from -3 to +3 based on situation weight.
3. thoughtBubble: ${input.recipient.name}'s private unfiltered inner thought right now (1-2 short sentences) reacting to what the player just said.
4. Optionally shouldTriggerGossip=true with gossipHeadline and gossipBody if an anonymous gossip wire would report a blind item / sighting about ${input.player.name}'s move with ${input.recipient.name}.`,
    schema,
  });

  const gossipLeak =
    res.shouldTriggerGossip && res.gossipHeadline?.trim() && res.gossipBody?.trim()
      ? {
          authorId: '',
          headline: res.gossipHeadline.trim(),
          content: res.gossipBody.trim(),
        }
      : null;

  return {
    replyText: res.replyText,
    relationshipDelta: clampRelationshipPercentDelta(res.relationshipDelta),
    thoughtBubble: res.thoughtBubble?.trim() || undefined,
    gossipLeak,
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
        `${a.id} | ${a.name} | ${a.role} | Bond:${a.specialDynamic} (Friendship:${relationshipScoreToPercent(a.relationshipScore)}%) | Personality: ${a.personality} | Bio: ${a.bio}`,
    )
    .join('\n');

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
    systemInstruction: `You are the scene director for STATUS: PULSE. ${loreRules}
Return vivid English scenes split into alternating "narration" blocks and "dialogue" blocks.
${protagonistDialogueRule}
Also write an Anonymous Gossip / News Account leak report (if Gossip Girl is chosen, write in her signature "Spotted: ... You know you love me. XOXO, Gossip Girl." style) AND 6-8 realistic internet reactions from onlookers.
RELATIONSHIP & THOUGHT RULE:
- Evaluate how significant the scene is for each attendee. Set delta in PERCENT strictly from -3 to +3 (0 = uneventful, +/-1 = pleasant or awkward chat, +/-2 = genuine bonding or heated clash, +/-3 = ONLY huge turning points like saving someone, betrayals, deep confessions).
- Provide thoughtUpdates with each attendee's private post-scene inner thought (1-2 short sentences) reflecting their Bio, Personality, and Bond Tag.`,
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
2. 6-9 crisp segments alternating second-person "narration" (describing what happens and what "you" do) and "dialogue" (spoken by attending NPCs${allowPlayerDialogue ? `, PLUS ${input.player.name}'s spoken lines from Your Reaction if they spoke` : ''}).
3. relationshipChanges (-3 to +3 per attendee based on gravity) and thoughtUpdates for attendees.
4. Choose an Anonymous News / Gossip Account from [${newsOptions || 'news'}] for leakAuthorId plus 6-8 internet comment reactions (${observerPool}).`,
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

  const validAttIds = new Set(activeAttendees.map((a) => a.id));
  const leakComments: FeedComment[] = [];
  for (let i = 0; i < (res.leakReactions ?? []).length; i++) {
    const r = res.leakReactions![i];
    const authorId = validAttIds.has(r.authorId)
      ? r.authorId
      : activeAttendees[i % Math.max(1, activeAttendees.length)]?.id ?? leakAuthorId;
    const replyTarget =
      typeof r.replyToIndex === 'number' &&
      r.replyToIndex >= 0 &&
      r.replyToIndex < leakComments.length
        ? leakComments[r.replyToIndex]
        : undefined;
    const replyAuthor = replyTarget
      ? activeAttendees.find((c) => c.id === replyTarget.authorId)
      : undefined;
    const cleanText = sanitizeAiCommentText(r.text, replyAuthor?.handle);
    if (!cleanText) continue;
    leakComments.push({
      id: `act-leak-cmt-${Date.now()}-${i}`,
      authorId,
      text: cleanText,
      timestamp: 'Just now',
      replyToCommentId: replyTarget?.id,
      replyToHandle: replyAuthor?.handle,
      likes: Math.floor(20 + Math.random() * 240),
    });
  }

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
    thoughtUpdates: (res.thoughtUpdates ?? [])
      .filter((tu) => validAttIds.has(tu.characterId) && Boolean(tu.thought?.trim()))
      .map((tu) => ({
        characterId: tu.characterId,
        thought: tu.thought.trim(),
      })),
    leakHeadline: res.leakHeadline,
    leakPostBody: res.leakPostBody,
    leakAuthorId,
    leakComments,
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

  const newsTargetCount =
    npcs.length >= 20
      ? Math.min(38, getTargetCommentCount(news[0]?.followers ?? 130000, true, true, npcs.length))
      : Math.max(4, npcs.length);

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
NPC DAILY LIFE RULE: NPCs post frequently about EVERYTHING—daily life, what they are doing right now, training, school subjects, professors, essays, dorm food, crushes, and hallway drama.
PHOTO RULE: For both feed posts and stories, include a concise 3-5 word Pinterest aesthetic imageQuery that strictly matches the post content or story caption and fits ${input.universeName} logically (e.g. potions bottles, quidditch pitch, LA rooftop, forest fog).
ANONYMOUS GOSSIP & SCHOOL NEWSPAPER RULE: Anonymous gossip accounts (${news.map((n) => `${n.name} (${n.id})`).join(' / ')}) actively track and report on what the player (${input.player.name}, ${input.player.handle}) has been doing! Post 0 MUST be an anonymous gossip update by ${news[0]?.id ?? 'news'} directly reporting on ${input.player.name}'s recent activities, posts, comments, DMs, or campus sightings, with ${newsTargetCount} distinct non-news student comments reacting to the gossip AND debating each other (use replyToIndex). Keep each comment crisp and authentic (1 sentence).`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting})
Day ${input.dayNumber}${input.currentActTitle ? ` | Act: ${input.currentActTitle}` : ''}
Protagonist (from New York): ${input.player.name} (${input.player.handle}), Followers: ${input.player.followers}, Rep: ${input.player.reputation}

Recent Player Activity & Moves on Campus (Anonymous gossip wires MUST report on these!):
${playerActionsSummary}

Active Cast (${activeChars.length} accounts — pull diverse commentators across all houses/roles!):
${castSummary}

Instructions:
1. Generate 4 posts with matching Pinterest imageQuery:
   - Post 0: Breaking anonymous gossip scoop from ${news[0]?.id ?? 'news'} (${news[0]?.name ?? 'Anonymous Wire'}) with isLeak=true, leakHeadline, and content specifically updating the school on what ${input.player.name} (${input.player.handle}) has been doing based on Recent Player Activity above, plus ${newsTargetCount} distinct student comments debating it!
   - Posts 1-3: Everyday autonomous posts from diverse cast members (consider ${featuredNpcAuthors.join(', ')}) posting about training, classes, professors, homework, food, or daily life (isLeak=false), each with 5-7 lively replies where students reply to each other.
2. Generate 1 Story update from an active non-news character with caption and matching imageQuery fitting ${input.universeName}.
3. Generate unpromptedDms from: ${dmTargets.join(', ') || npcs[0]?.id}. Make sure at least ${dmTargets.length || 1} proactive DM(s) are included!`,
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

  return {
    posts: rawPosts.map((p, idx) => ({
      authorId: validIds.has(p.authorId)
        ? p.authorId
        : idx === 0 && news[0]
          ? news[0].id
          : npcs[idx % Math.max(1, npcs.length)]?.id ?? fallbackNpc,
      content: p.content,
      image: postImages[idx],
      isLeak: Boolean(p.isLeak),
      leakHeadline: p.leakHeadline,
      comments: (p.comments ?? [])
        .map((c, cIdx) => {
          const cleanText = sanitizeAiCommentText(c.text);
          if (!cleanText) return null;
          return {
            authorId: validIds.has(c.authorId)
              ? c.authorId
              : npcs[cIdx % Math.max(1, npcs.length)]?.id ?? fallbackNpc,
            text: cleanText,
            replyToIndex: c.replyToIndex,
          };
        })
        .filter((c): c is { authorId: string; text: string; replyToIndex: number | undefined } =>
          Boolean(c),
        ),
    })),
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

  const newsTargetCount =
    npcs.length >= 20
      ? Math.min(36, getTargetCommentCount(news[0]?.followers ?? 130000, true, true, npcs.length))
      : Math.max(4, npcs.length);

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
NPCs post constantly about everything: daily life, what they're doing right now, training, subjects, professors, essays, dining hall chaos, and gossip.
PHOTO RULE: For both newPosts and story, provide a concise 3-5 word Pinterest aesthetic imageQuery that strictly matches the post content or story caption and fits ${input.universeName} logically.
ANONYMOUS GOSSIP RULE: Anonymous gossip accounts (${news.map((n) => `${n.name} (${n.id})`).join(' / ')}) actively post updates about what the player (${input.player.name}, ${input.player.handle}) is doing! Post 2 MUST be an anonymous gossip update (isLeak=true) specifically reporting on ${input.player.name}'s latest moves, posts, comments, DMs, or activities, with ${newsTargetCount} distinct cast replies debating the news and replying to each other (use replyToIndex). Keep replies punchy (1 sentence).`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting}) | Day ${input.dayNumber}
Player (from New York): ${input.player.name} (${input.player.handle})

Recent Player Actions (Anonymous gossip wire MUST report on what ${input.player.name} has been doing!):
${playerActionsSummary}

Recent Feed Posts (0-based index):
${input.recentPostsSummary}

Active Cast (${activeChars.length} accounts — vary commentators across the full cast!):
${castSummary}

Instructions:
1. Generate 3 brand-new posts with matching Pinterest imageQuery:
   - Posts 0 & 1: Everyday life/class/training/professor posts by diverse NPCs (try ${suggestedSpeakers.join(', ')}), isLeak=false, each with 5-6 comments debating each other.
   - Post 2: Breaking anonymous gossip scoop from ${news[0]?.id ?? news[1]?.id ?? 'news'} (${news[0]?.name ?? 'Anonymous Wire'}), isLeak=true with leakHeadline, specifically updating everyone on what ${input.player.name} (${input.player.handle}) has just been doing, plus ${newsTargetCount} distinct student replies reacting to the article and to each other!
2. Generate 1 Story update from a non-news NPC with caption and matching imageQuery fitting ${input.universeName}.
3. Generate 4 new reactionsToExistingPosts (postIndex 0..3) from different cast members.
${dmCandidate ? `4. Generate 1 proactive unpromptedDm from ${dmCandidate.id} (${dmCandidate.name}, DM:${dmCandidate.dmFrequency}) texting the player unprompted about campus life or recent drama.` : '4. Optionally include 1 proactive DM from an active NPC.'}`,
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

  return {
    newPosts: rawNewPosts.map((p, idx) => ({
      authorId: validIds.has(p.authorId)
        ? p.authorId
        : idx === 2 && news[0]
          ? news[0].id
          : npcs[idx % Math.max(1, npcs.length)]?.id ?? fallbackNpc,
      content: p.content,
      image: resolvedImages[idx],
      isLeak: Boolean(p.isLeak),
      leakHeadline: p.leakHeadline,
      comments: (p.comments ?? [])
        .map((c, cIdx) => {
          const cleanText = sanitizeAiCommentText(c.text);
          if (!cleanText) return null;
          return {
            authorId: validIds.has(c.authorId)
              ? c.authorId
              : npcs[cIdx % Math.max(1, npcs.length)]?.id ?? fallbackNpc,
            text: cleanText,
            replyToIndex: c.replyToIndex,
          };
        })
        .filter((c): c is { authorId: string; text: string; replyToIndex: number | undefined } =>
          Boolean(c),
        ),
    })),
    story: resolvedStory,
    reactionsToExistingPosts: (res.reactionsToExistingPosts ?? [])
      .map((r, idx) => {
        const cleanText = sanitizeAiCommentText(r.text);
        if (!cleanText) return null;
        return {
          postIndex: Math.max(0, r.postIndex || 0),
          authorId: validIds.has(r.authorId)
            ? r.authorId
            : npcs[idx % Math.max(1, npcs.length)]?.id ?? fallbackNpc,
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
      'specialDynamic',
      'relationshipScore',
      'dmFrequency',
      'isNewsAccount',
    ],
  };

  return generateJsonWithFallback({
    systemInstruction:
      'Create a vivid, original character profile in 100% English for STATUS: PULSE.',
    prompt: `Universe: ${input.universeName} (${input.universeSetting})
Concept: "${input.concept}"
Return name, @handle, role, punchy social bio, personality, specialDynamic, relationshipScore (-80 to 80), dmFrequency ("low" | "medium" | "high"), and isNewsAccount boolean.`,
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
      'Create a complete playable social media life-simulator universe in 100% English for STATUS: PULSE. Protagonist comes from New York. Include 6 characters: 5 vivid cast members + 1 Anonymous News Account (isNewsAccount=true).',
    prompt: `User Universe Idea: "${input.concept}"
Generate universe name, tagline, setting, themeDescription, default protagonist from New York, 6 characters (with dmFrequency "low"|"medium"|"high"), and an opening gossip post.`,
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
    .slice(-6)
    .map((c) => {
      const author =
        c.authorId === input.player.id
          ? input.player
          : activeChars.find((ch) => ch.id === c.authorId);
      return `- ${author?.name ?? c.authorId} (${author?.handle ?? ''}): ${c.image ? '[Attached photo] ' : ''}"${c.text}"`;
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
            text: { type: Type.STRING },
            replyToIndex: { type: Type.INTEGER },
            replyingToPlayer: { type: Type.BOOLEAN },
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
    systemInstruction: `You are the live conversation simulation engine for STATUS: PULSE. ${INTERNET_VOICE_RULE} ${loreRules}
CRITICAL CHARACTER VOICE RULE:
Every replying NPC MUST respond actively to the player's comment${input.hasImage ? ' (and the photo they attached!)' : ''} and strongly reflect their own Character Bio/Description, Personality traits, Role, and Bond Tag with the player (do not sound generic!).
- ${postAuthor && !postAuthor.isNewsAccount ? `The original post author (${postAuthor.name}, ${postAuthor.id}) or ` : ''}${repliedToChar && !repliedToChar.isNewsAccount ? `the person replied to (${repliedToChar.name}, ${repliedToChar.id}) ` : ''}should actively jump into the reply thread when natural.
- Set replyingToPlayer=true when directly replying to ${input.player.handle}, or set replyToIndex to chain onto another new NPC reply.
RELATIONSHIP & THOUGHT RULE:
- In relationshipChanges, evaluate whether the player's comment meaningfully shifted things with specific NPCs (e.g. defending them, flirting, publicly roasting/exposing them, making a huge confession). Delta is in PERCENT strictly [-3, +3]: 0 = ordinary remark, +/-1 = light warmth or jab, +/-2 = heartfelt praise or sharp burn, +/-3 = ONLY huge dramatic bombshell or deep confession.
- In thoughtUpdates, write the private inner thought (1-2 short sentences) for each replying character right after reading the player's comment.
ANONYMOUS GOSSIP RULE:
- Anonymous gossip profiles (${newsAccounts.map((n) => `${n.name} (${n.id})`).join(', ') || 'news'}) actively update the school on what ${input.player.name} (${input.player.handle}) is doing! If the player's comment or attached photo is bold, confrontational, flirty, dramatic, or sparks public tea, set shouldTriggerGossip=true with gossipAuthorId, gossipHeadline, and gossipBody reporting on ${input.player.name}'s comment/photo.`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting})
${postAuthor ? `Post Author: ${postAuthor.name} (${postAuthor.handle})` : ''}
Post: "${input.postContent}"
${recentThreadContext ? `Recent Thread:\n${recentThreadContext}\n` : ''}
Player ${input.player.name} (${input.player.handle})${input.replyToHandle ? ` replying to ${input.replyToHandle}` : ''} just commented${input.hasImage ? ' [WITH ATTACHED PHOTO]' : ''}:
"${input.playerCommentText}"

Active Cast (check Personality + Bio + Bond strictly for authentic voice):
${castSummary}

Generate 2-4 active NPC replies reacting directly to ${input.player.name}'s comment${input.hasImage ? ' and photo' : ''} and each other, plus any situational relationshipChanges (-3 to +3), thoughtUpdates, and optional anonymous gossip wire update (shouldTriggerGossip).`,
    schema,
  });

  const validIds = new Set(activeChars.map((c) => c.id));
  const nonNewsPool = nonNews.length > 0 ? nonNews : activeChars;
  const fallbackPool = nonNewsPool.length > 0 ? nonNewsPool : [input.player];

  const comments: FeedComment[] = [];
  const rawList = res.comments ?? [];
  for (let i = 0; i < rawList.length; i++) {
    const raw = rawList[i];
    if (!raw?.text) continue;
    const authorId = validIds.has(raw.authorId)
      ? raw.authorId
      : fallbackPool[i % fallbackPool.length].id;
    const replyTarget =
      !raw.replyingToPlayer &&
      typeof raw.replyToIndex === 'number' &&
      raw.replyToIndex >= 0 &&
      raw.replyToIndex < comments.length
        ? comments[raw.replyToIndex]
        : undefined;
    const replyAuthor = replyTarget
      ? activeChars.find((c) => c.id === replyTarget.authorId)
      : undefined;
    const replyHandle = raw.replyingToPlayer ? input.player.handle : replyAuthor?.handle;
    const cleanText = sanitizeAiCommentText(raw.text, replyHandle);
    if (!cleanText) continue;

    comments.push({
      id: `thread-reply-${Date.now()}-${i}`,
      authorId,
      text: cleanText,
      timestamp: 'Just now',
      replyToCommentId: replyTarget?.id,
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
      : '- Just arrived and checking the feed quietly.';

  const res = await generateJsonWithFallback<{ thought: string }>({
    systemInstruction: `You write a short, raw, unfiltered inner monologue Thought Bubble for a character in STATUS: PULSE. ${loreRules}
Write in first person ("I..." or internal fragment), 1-2 crisp sentences max (under 180 characters preferred so it fits cleanly inside a profile thought bubble next to their avatar).
It MUST sound distinctively like this specific character based on their Bio/Description and Personality, reflect their specific Bond Tag (${input.character.specialDynamic}) and Friendship (${friendshipPct}%), and react directly to what the player (${input.player.name}) has been doing lately.`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting}) | Day ${input.dayNumber}${input.currentActTitle ? ` | ${input.currentActTitle}` : ''}
Character: ${input.character.name} (${input.character.handle}) | Role: ${input.character.role}
Character Bio / Description: ${input.character.bio}
Personality: ${input.character.personality}
Specific Bond Tag with ${input.player.name}: ${input.character.specialDynamic}
Unified Friendship Level: ${friendshipPct}%

Player: ${input.player.name} (${input.player.handle}), Rep: ${input.player.reputation}, Followers: ${input.player.followers}
Recent Player Activity:
${actionsBlock}
${input.recentConversationSummary ? `\nLatest Direct Contact / Shared Moments:\n${input.recentConversationSummary}` : ''}

Write ${input.character.name}'s current inner Thought Bubble reacting to ${input.player.name}.`,
    schema,
  });

  return {
    thought:
      res.thought?.trim() ||
      `Keeping an eye on ${input.player.name}'s next move today.`,
  };
}

