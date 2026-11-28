import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  calculateRealisticFollowerGain,
  getTargetCommentCount,
  parseActivitySegments,
  pickNpcForAutonomousDm,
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
  'Write in 100% natural English like real people on the real internet (Twitter/X, TikTok, Instagram): authentic slang, quick ratio replies, sarcasm, inside jokes, stan energy, callouts, and organic back-and-forth debates—never stiff robotic paragraphs.';

function buildUniverseLoreRules(universeName: string, currentActTitle?: string): string {
  if (!/harry potter/i.test(universeName)) {
    return '';
  }
  const lateReveal =
    currentActTitle && /Act (2[2-9]|30)\b/i.test(currentActTitle)
      ? 'Late-story awakening has begun: rumors of her hidden wandless resistance are circulating.'
      : 'CRITICAL LORE: To every classmate at Hogwarts, the New York protagonist uses a wand normally and appears to be an ordinary fifth-year witch. Nobody knows her hidden abilities yet—do NOT treat her as openly superpowered or wandless in regular campus chatter. Also, she is quietly searching for her missing mother (Evelyn Vance), who has NO account on this app and only appears much later during battle.';

  return `HOGWARTS PLATFORM RULES:
- This platform is strictly for Hogwarts students and student-run school newspapers. Non-students (professors like Snape, Umbridge, McGonagall, Dumbledore, Lupin, Voldemort, Evelyn Vance) NEVER have accounts, never post, and never DM—students may talk ABOUT professors, classes, homework, and campus life!
- ${lateReveal}`;
}

function formatCompactCastList(chars: Character[]): string {
  return chars
    .map((c) => {
      const tag = c.isNewsAccount ? 'NEWS' : `DM:${c.dmFrequency}`;
      return `${c.id} | ${c.name} (${c.handle}) | ${c.role} | ${tag} | ${c.specialDynamic}(${c.relationshipScore}) | ${c.personality.slice(0, 90)}`;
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
}): Promise<{
  comments: FeedComment[];
  followerDelta: number;
  repDelta: number;
  newsLeak: { authorId: string; headline: string; content: string; comments: FeedComment[] } | null;
  proactiveDm: { characterId: string; text: string } | null;
}> {
  const activeChars = input.characters.filter((c) => !c.isBlocked);
  const nonNews = activeChars.filter((c) => !c.isNewsAccount);
  const newsAccounts = activeChars.filter((c) => c.isNewsAccount);

  const isScandal =
    /leak|secret|exposed|scandal|fight|blade|council|voldemort|boiohaemum|silvertongue|betray|kiss|arrest|new york|mother|snape|umbridge/i.test(
      input.postContent,
    );
  const targetComments = getTargetCommentCount(input.player.followers, isScandal);
  const newsTargetComments =
    nonNews.length >= 20
      ? Math.min(40, getTargetCommentCount(newsAccounts[0]?.followers ?? 130000, true, true, nonNews.length))
      : Math.max(4, nonNews.length);

  // Pick a weighted NPC who might slide into DMs reacting to this post
  const dmCandidate = Math.random() < 0.55 ? pickNpcForAutonomousDm(nonNews, Math.random()) : null;

  const loreRules = buildUniverseLoreRules(input.universeName, input.currentActTitle);
  const castSummary = formatCompactCastList(activeChars);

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
          },
          required: ['authorId', 'text'],
        },
      },
      engagementQuality: { type: Type.NUMBER },
      repDelta: { type: Type.INTEGER },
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
            text: { type: Type.STRING },
            replyToIndex: { type: Type.INTEGER },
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
    shouldTriggerNewsLeak: boolean;
    newsLeakAuthorId?: string;
    newsLeakHeadline?: string;
    newsLeakContent?: string;
    newsLeakReactions?: Array<{ authorId: string; text: string; replyToIndex?: number }>;
    proactiveDmText?: string;
  }>({
    systemInstruction: `You are the fast social simulation engine for STATUS: PULSE. ${INTERNET_VOICE_RULE}
${loreRules}
Generate realistic comment threads where cast members react to the post AND actively reply to each other (set replyToIndex to a 0-based earlier comment index). Do not include @handle inside text when replyToIndex is set.
School newspapers are a massive campus event: whenever shouldTriggerNewsLeak is true, generate ${newsTargetComments} distinct non-news cast replies under newsLeakReactions reacting to the newspaper and debating each other!`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting})
Day: ${input.dayNumber}${input.currentActTitle ? ` | Act: ${input.currentActTitle}` : ''}
Player (from New York): ${input.player.name} (${input.player.handle}), Followers: ${input.player.followers}, Rep: ${input.player.reputation}
Post: "${input.postContent}" ${input.hasImage ? '[Includes photo]' : ''}

Active Unblocked Cast (${activeChars.length} accounts — vary across the whole cast!):
${castSummary}

Instructions:
1. Generate ${targetComments} lively comments from distinct cast members with at least 3 direct replies between NPCs (replyToIndex >= 0).
2. Compute repDelta (-6 to +8) and engagementQuality (0.2 to 1.0).
3. If dramatic, scandalous, or newsworthy, set shouldTriggerNewsLeak=true using a News account (${newsAccounts.map((n) => n.id).join(', ') || 'none'}) AND generate ${newsTargetComments} distinct cast comments in newsLeakReactions (keep each comment punchy, 1 sentence, natural internet banter, replying to each other with replyToIndex).
${dmCandidate ? `4. Also write proactiveDmText: a quick 1-2 sentence DM from ${dmCandidate.name} (${dmCandidate.id}, ${dmCandidate.specialDynamic}, DM intensity: ${dmCandidate.dmFrequency}) reacting privately to the player's post.` : ''}`,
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

      built.push({
        id: `${prefix}-${Date.now()}-${i}`,
        authorId,
        text: raw.text,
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

  return {
    comments: builtComments,
    followerDelta,
    repDelta: Math.max(-8, Math.min(10, result.repDelta || 2)),
    newsLeak,
    proactiveDm,
  };
}

export async function generateDmReply(input: {
  universeName: string;
  player: Character;
  recipient: Character;
  history: Array<{ isFromPlayer: boolean; text: string }>;
  userMessage: string;
  currentActTitle?: string;
}): Promise<{ replyText: string; relationshipDelta: number }> {
  if (input.recipient.isBlocked) {
    throw new Error(`You blocked ${input.recipient.name}. Unblock them to exchange messages.`);
  }

  const schema = {
    type: Type.OBJECT,
    properties: {
      replyText: { type: Type.STRING },
      relationshipDelta: { type: Type.INTEGER },
    },
    required: ['replyText', 'relationshipDelta'],
  };

  const recentHistory = input.history
    .slice(-8)
    .map((m) => `${m.isFromPlayer ? input.player.name : input.recipient.name}: ${m.text}`)
    .join('\n');

  const loreRules = buildUniverseLoreRules(input.universeName, input.currentActTitle);

  const res = await generateJsonWithFallback<{
    replyText: string;
    relationshipDelta: number;
  }>({
    systemInstruction: `Write realistic, fast, in-character DMs for STATUS: PULSE. ${INTERNET_VOICE_RULE} ${loreRules} Match the recipient's personality, DM intensity (${input.recipient.dmFrequency}), and dynamic strictly.`,
    prompt: `Universe: ${input.universeName}${input.currentActTitle ? ` | Act: ${input.currentActTitle}` : ''}
Recipient: ${input.recipient.name} (${input.recipient.handle}) | ${input.recipient.role}
Personality: ${input.recipient.personality}
Dynamic: ${input.recipient.specialDynamic} (${input.recipient.relationshipScore}/100)
Player (from New York): ${input.player.name}

Recent DMs:
${recentHistory || '(First DM)'}

Player sent: "${input.userMessage}"

Write ${input.recipient.name}'s reply (1-3 punchy sentences) and relationshipDelta (-6 to +8).`,
    schema,
  });

  return {
    replyText: res.replyText,
    relationshipDelta: Math.max(-8, Math.min(10, res.relationshipDelta || 2)),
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
  revisionPrompt?: string;
  previousSummary?: string;
  currentActTitle?: string;
}): Promise<{
  segments: ActivitySegment[];
  summary: string;
  repDelta: number;
  relationshipChanges: Array<{ characterId: string; delta: number }>;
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
        `${a.id} | ${a.name} | ${a.role} | Dynamic:${a.specialDynamic} (${a.relationshipScore}) | ${a.personality}`,
    )
    .join('\n');

  const newsOptions = activeNews.map((n) => `${n.id} (${n.name})`).join(', ');
  const observerPool = activeAttendees.slice(0, 12).map((a) => `${a.id} (${a.name})`).join(', ');
  const loreRules = buildUniverseLoreRules(input.universeName, input.currentActTitle);

  const schema = {
    type: Type.OBJECT,
    properties: {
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
      'segments',
      'summary',
      'repDelta',
      'relationshipChanges',
      'leakHeadline',
      'leakPostBody',
      'leakAuthorId',
    ],
  };

  const res = await generateJsonWithFallback<{
    segments: Array<{ type: string; speakerName?: string; speakerId?: string; text: string }>;
    summary: string;
    repDelta: number;
    relationshipChanges: Array<{ characterId: string; delta: number }>;
    leakHeadline: string;
    leakPostBody: string;
    leakAuthorId: string;
    leakReactions?: Array<{ authorId: string; text: string; replyToIndex?: number }>;
  }>({
    systemInstruction: `You are the scene director for STATUS: PULSE. ${loreRules}
Return vivid English scenes split into alternating "narration" blocks and "dialogue" blocks. CRITICAL: Every spoken line MUST be its own segment with type="dialogue", speakerName, and speakerId—never bury spoken quotes inside narration paragraphs. Also write an Anonymous News Account leak report AND 6-8 realistic internet reactions from onlookers.`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting})${input.currentActTitle ? ` | Act: ${input.currentActTitle}` : ''}
Protagonist (from New York): ${input.player.name} (${input.player.role})
Time & Setting: ${input.timeSetting}
Attendees:
${attendeeText}

Premise: "${input.prompt}"
${input.revisionPrompt ? `Revision Request: "${input.revisionPrompt}"\nPrevious summary: ${input.previousSummary ?? ''}` : ''}

Produce 6-8 crisp segments alternating "narration" and "dialogue". Choose an Anonymous News Account from [${newsOptions || 'news'}] for leakAuthorId, plus 6-8 internet comment reactions (${observerPool}).`,
    schema,
  });

  const segments = parseActivitySegments(res.segments);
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
    leakComments.push({
      id: `act-leak-cmt-${Date.now()}-${i}`,
      authorId,
      text: r.text,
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
    repDelta: Math.max(-10, Math.min(12, res.repDelta || 3)),
    relationshipChanges: (res.relationshipChanges ?? []).map((rc) => ({
      characterId: rc.characterId,
      delta: Math.max(-15, Math.min(18, rc.delta || 0)),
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
SCHOOL NEWSPAPER RULE: School newspapers (${news.map((n) => n.name).join(' / ')}) are a HUGE deal on campus! Whenever a post is by a News Account (isLeak=true), generate ${newsTargetCount} distinct non-news student comments reacting to the paper AND debating each other (use replyToIndex). Keep each comment crisp and authentic (1 sentence).`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting})
Day ${input.dayNumber}${input.currentActTitle ? ` | Act: ${input.currentActTitle}` : ''}
Protagonist (from New York): ${input.player.name} (${input.player.handle}), Followers: ${input.player.followers}, Rep: ${input.player.reputation}

Active Cast (${activeChars.length} accounts — pull diverse commentators across all houses/roles!):
${castSummary}

Instructions:
1. Generate 4 posts with matching Pinterest imageQuery:
   - Post 0: Breaking issue from a School Newspaper (${news[0]?.id ?? 'news'}) with isLeak=true, leakHeadline, and ${newsTargetCount} distinct student comments debating it!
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
      comments: (p.comments ?? []).map((c, cIdx) => ({
        authorId: validIds.has(c.authorId)
          ? c.authorId
          : npcs[cIdx % Math.max(1, npcs.length)]?.id ?? fallbackNpc,
        text: c.text,
        replyToIndex: c.replyToIndex,
      })),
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
When a School Newspaper posts (isLeak=true), generate ${newsTargetCount} distinct cast replies debating the news and replying to each other (use replyToIndex). Keep replies punchy (1 sentence).`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting}) | Day ${input.dayNumber}
Player (from New York): ${input.player.name} (${input.player.handle})

Recent Feed Posts (0-based index):
${input.recentPostsSummary}

Active Cast (${activeChars.length} accounts — vary commentators across the full cast!):
${castSummary}

Instructions:
1. Generate 3 brand-new posts with matching Pinterest imageQuery:
   - Posts 0 & 1: Everyday life/class/training/professor posts by diverse NPCs (try ${suggestedSpeakers.join(', ')}), isLeak=false, each with 5-6 comments debating each other.
   - Post 2: Breaking scoop from a School Newspaper (${news[0]?.id ?? news[1]?.id ?? 'news'}), isLeak=true with leakHeadline, and ${newsTargetCount} distinct student replies reacting to the article and to each other!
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
      comments: (p.comments ?? []).map((c, cIdx) => ({
        authorId: validIds.has(c.authorId)
          ? c.authorId
          : npcs[cIdx % Math.max(1, npcs.length)]?.id ?? fallbackNpc,
        text: c.text,
        replyToIndex: c.replyToIndex,
      })),
    })),
    story: resolvedStory,
    reactionsToExistingPosts: (res.reactionsToExistingPosts ?? []).map((r, idx) => ({
      postIndex: Math.max(0, r.postIndex || 0),
      authorId: validIds.has(r.authorId)
        ? r.authorId
        : npcs[idx % Math.max(1, npcs.length)]?.id ?? fallbackNpc,
      text: r.text,
    })),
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
  existingComments: FeedComment[];
  playerCommentText: string;
  characters: Character[];
  currentActTitle?: string;
}): Promise<{ comments: FeedComment[] }> {
  const activeChars = input.characters.filter((c) => !c.isBlocked);
  const castSummary = formatCompactCastList(activeChars);
  const loreRules = buildUniverseLoreRules(input.universeName, input.currentActTitle);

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
          },
          required: ['authorId', 'text'],
        },
      },
    },
    required: ['comments'],
  };

  const res = await generateJsonWithFallback<{
    comments: Array<{ authorId: string; text: string; replyToIndex?: number }>;
  }>({
    systemInstruction: `You are the live conversation simulation engine for STATUS: PULSE. ${INTERNET_VOICE_RULE} ${loreRules}
The player just replied on a feed thread. Cast members should lively jump in, reply to the player's comment, and reply to each other in real-time back-and-forth debate.`,
    prompt: `Universe: ${input.universeName} (${input.universeSetting})
Post: "${input.postContent}"
Player (${input.player.name}) just commented: "${input.playerCommentText}"

Active Cast:
${castSummary}

Generate 2-3 fast NPC replies reacting live to the player and to each other (use replyToIndex to chain replies).`,
    schema,
  });

  const validIds = new Set(activeChars.map((c) => c.id));
  const fallbackPool = activeChars.length > 0 ? activeChars : [input.player];

  const comments: FeedComment[] = [];
  const rawList = res.comments ?? [];
  for (let i = 0; i < rawList.length; i++) {
    const raw = rawList[i];
    if (!raw?.text) continue;
    const authorId = validIds.has(raw.authorId)
      ? raw.authorId
      : fallbackPool[i % fallbackPool.length].id;
    const replyTarget =
      typeof raw.replyToIndex === 'number' &&
      raw.replyToIndex >= 0 &&
      raw.replyToIndex < comments.length
        ? comments[raw.replyToIndex]
        : undefined;
    const replyAuthor = replyTarget ? activeChars.find((c) => c.id === replyTarget.authorId) : undefined;

    comments.push({
      id: `thread-reply-${Date.now()}-${i}`,
      authorId,
      text: raw.text,
      timestamp: 'Just now',
      replyToCommentId: replyTarget?.id,
      replyToHandle: replyAuthor?.handle,
      likes: Math.floor(10 + Math.random() * 80),
    });
  }

  return { comments };
}

