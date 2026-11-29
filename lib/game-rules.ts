import type {
  ActivitySegment,
  DMFrequency,
  QuestActionType,
  RelationshipTierInfo,
  StoryAct,
} from './types';

export const MAX_RELATIONSHIP_PERCENT_DELTA = 3;
export const STANDARD_REPUTATION_TARGET = 100;
export const MAX_STUDENT_AUTO_COMMENTS = 6;
export const MAX_NEWS_AUTO_COMMENTS = 26;
export const MAX_CHARACTER_RECENT_MEMORY = 5;

/**
 * Reputation has a floor of 0 and NO upper cap at 100.
 * 100 is the standard target benchmark players strive for, and reputation can exceed 100.
 */
export function clampReputation(reputation: number): number {
  if (!Number.isFinite(reputation)) return 0;
  return Math.max(0, Math.round(reputation));
}

export const RELATIONSHIP_TIERS = [
  { min: 0, label: 'Stranger', emoji: '👋' },
  { min: 15, label: 'Acquaintance', emoji: '🙂' },
  { min: 35, label: 'Close', emoji: '🤝' },
  { min: 60, label: 'Trusted', emoji: '✨' },
  { min: 85, label: 'Unbreakable', emoji: '🌟' },
] as const;

export const SPECIAL_DYNAMICS = [
  'Friends',
  'Best Friends',
  'Crush',
  'Secret Crush',
  'Lovers',
  'Rivals',
  'Enemies',
  'Frenemies',
  'Exes',
  'Mentor',
  'Found Family',
  'Situationship',
] as const;

export const DYNAMIC_EMOJIS: Record<string, string> = {
  Friends: '💫',
  'Best Friends': '🫶',
  Crush: '💗',
  'Secret Crush': '🤫',
  Lovers: '💘',
  Rivals: '⚡',
  Enemies: '🔥',
  Frenemies: '🎭',
  Exes: '💔',
  Mentor: '🦉',
  'Found Family': '🏡',
  Situationship: '🫧',
  Acquaintance: '👋',
  Self: '⭐',
};

export function getDynamicEmoji(dynamic: string): string {
  return DYNAMIC_EMOJIS[dynamic] ?? '✦';
}

export const DM_INTENSITY_OPTIONS: Array<{
  value: DMFrequency;
  label: string;
  description: string;
  weight: number;
}> = [
  { value: 'low', label: 'Low · Rare', description: 'Messages only during major turns', weight: 1 },
  { value: 'medium', label: 'Medium · Natural', description: 'Checks in naturally across days', weight: 3 },
  { value: 'high', label: 'High · Frequent', description: 'Frequently slides into your DMs', weight: 6 },
];

export function pickNpcForAutonomousDm<
  T extends { id: string; isNewsAccount: boolean; isBlocked?: boolean; dmFrequency?: DMFrequency },
>(characters: T[], seed = Math.random()): T | null {
  const pool = characters.filter((c) => !c.isNewsAccount && !c.isBlocked);
  if (pool.length === 0) return null;

  const weighted: Array<{ item: T; weight: number }> = pool.map((item) => {
    const freq = item.dmFrequency ?? 'medium';
    const weight = freq === 'high' ? 6 : freq === 'low' ? 1 : 3;
    return { item, weight };
  });

  const total = weighted.reduce((sum, w) => sum + w.weight, 0);
  let target = Math.max(0, Math.min(0.999999, seed)) * total;
  for (const entry of weighted) {
    target -= entry.weight;
    if (target <= 0) return entry.item;
  }
  return weighted[weighted.length - 1].item;
}

export function clampRelationship(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Converts legacy (-100..+100) relationship scores from older saves into 0..100%.
 */
export function migrateLegacyRelationshipScore(rawScore: number): number {
  if (!Number.isFinite(rawScore)) return 0;
  const clampedLegacy = Math.max(-100, Math.min(100, Math.round(rawScore)));
  return clampRelationship(((clampedLegacy + 100) / 200) * 100);
}

/**
 * Converts relationshipScore (0..100) into unified Friendship percentage (0..100%).
 */
export function relationshipScoreToPercent(rawScore: number): number {
  return clampRelationship(rawScore);
}

/**
 * Clamps any per-interaction relationship shift strictly to [-3, +3] percent.
 */
export function clampRelationshipPercentDelta(rawPercentDelta: number): number {
  if (!Number.isFinite(rawPercentDelta)) return 0;
  return Math.max(
    -MAX_RELATIONSHIP_PERCENT_DELTA,
    Math.min(MAX_RELATIONSHIP_PERCENT_DELTA, Math.round(rawPercentDelta)),
  );
}

/**
 * Applies a [-3, +3] percent change onto an existing relationshipScore (0..100).
 */
export function applyRelationshipPercentDelta(
  currentScore: number,
  rawPercentDelta: number,
): {
  nextScore: number;
  appliedPercentDelta: number;
  nextPercent: number;
} {
  const beforePct = relationshipScoreToPercent(currentScore);
  const clampedDeltaPct = clampRelationshipPercentDelta(rawPercentDelta);
  const nextScore = clampRelationship(beforePct + clampedDeltaPct);
  const nextPercent = relationshipScoreToPercent(nextScore);
  return {
    nextScore,
    appliedPercentDelta: nextPercent - beforePct,
    nextPercent,
  };
}

export function getRelationshipTierInfo(rawScore: number): RelationshipTierInfo {
  const score = clampRelationship(rawScore);
  const friendshipPercent = relationshipScoreToPercent(score);

  let currentIndex = 0;
  for (let i = 0; i < RELATIONSHIP_TIERS.length; i++) {
    if (score >= RELATIONSHIP_TIERS[i].min) {
      currentIndex = i;
    }
  }

  const current = RELATIONSHIP_TIERS[currentIndex];
  const next = RELATIONSHIP_TIERS[currentIndex + 1] ?? null;

  const pointsToNextTier = next ? Math.max(0, next.min - score) : 0;
  const bandStart = current.min;
  const bandEnd = next ? next.min : 100;
  const bandSpan = Math.max(1, bandEnd - bandStart);
  const progressPercent = next
    ? Math.max(0, Math.min(100, Math.round(((score - bandStart) / bandSpan) * 100)))
    : 100;

  return {
    score,
    friendshipPercent,
    tierLabel: current.label,
    emoji: current.emoji,
    tierThreshold: current.min,
    nextTierLabel: next ? next.label : null,
    nextEmoji: next ? next.emoji : null,
    nextThreshold: next ? next.min : null,
    pointsToNextTier,
    progressPercent,
  };
}

/**
 * Keeps follower gains strictly realistic (+85 to +1,850 per post/leak).
 * Never produces unrealistic +8,000+ jumps.
 */
export function calculateRealisticFollowerGain(params: {
  currentFollowers: number;
  isScandal?: boolean;
  engagementQuality?: number; // 0 to 1
  seed?: number;
}): number {
  const { currentFollowers, isScandal = false, engagementQuality = 0.5, seed = 0.5 } = params;
  const normalizedQuality = Math.max(0, Math.min(1, engagementQuality));
  const normalizedSeed = Math.max(0, Math.min(1, seed));

  const scaleFactor = Math.min(1, Math.log10(Math.max(100, currentFollowers)) / 6);
  const baseMin = isScandal ? 240 : 85;
  const baseMax = isScandal ? 1850 : 980;

  const weighted =
    baseMin +
    (baseMax - baseMin) * (0.45 * normalizedQuality + 0.35 * scaleFactor + 0.2 * normalizedSeed);

  return Math.max(85, Math.min(1850, Math.round(weighted)));
}

/**
 * Scales autonomous comment counts with strict caps:
 * - Regular student/player posts: max 6 comments (can only exceed when player joins the comment section).
 * - News / school newspaper / Gossip Girl posts: max 26 comments (can only exceed when player joins the comment section).
 */
export function getTargetCommentCount(
  authorFollowers: number,
  isScandal: boolean,
  isNewsPost = false,
  activeCastCount = 0,
): number {
  if (isNewsPost) {
    if (activeCastCount > 0) {
      return Math.min(MAX_NEWS_AUTO_COMMENTS, Math.max(4, Math.ceil(activeCastCount * 0.45)));
    }
    return isScandal ? MAX_NEWS_AUTO_COMMENTS : 16;
  }
  if (isScandal) {
    return MAX_STUDENT_AUTO_COMMENTS;
  }
  if (authorFollowers >= 25000) return MAX_STUDENT_AUTO_COMMENTS;
  if (authorFollowers >= 5000) return 5;
  return 4;
}

/**
 * Checks whether an autonomous NPC comment can be appended to an existing post without
 * exceeding the cap (6 for student posts, 26 for news posts).
 * If the player has already commented on the post, the cap may be exceeded.
 */
export function canAddAutonomousComment(
  post: { comments: Array<{ authorId: string }> },
  isNewsPost: boolean,
  playerId: string,
): boolean {
  const playerParticipated = post.comments.some(
    (c) => c.authorId === playerId || c.authorId === 'player',
  );
  if (playerParticipated) return true;
  const maxAllowed = isNewsPost ? MAX_NEWS_AUTO_COMMENTS : MAX_STUDENT_AUTO_COMMENTS;
  return post.comments.length < maxAllowed;
}

/**
 * Appends a concise 1-line memory note to a character's rolling recentMemory log (max 5 items).
 */
export function appendRecentMemory(
  existing: string[] | undefined,
  rawNote: string,
  maxItems = MAX_CHARACTER_RECENT_MEMORY,
): string[] {
  const cleaned = rawNote.replace(/\s+/g, ' ').trim().slice(0, 180);
  const base = Array.isArray(existing)
    ? existing.map((item) => String(item).trim()).filter(Boolean)
    : [];
  if (!cleaned) return base.slice(-maxItems);
  const deduped = base.filter((item) => item.toLowerCase() !== cleaned.toLowerCase());
  return [...deduped, cleaned].slice(-maxItems);
}

export function advanceQuestProgress(
  acts: StoryAct[],
  currentActNumber: number,
  actionType: QuestActionType,
): {
  acts: StoryAct[];
  currentActNumber: number;
  actUnlocked: boolean;
  storyCompleted: boolean;
} {
  const actIndex = acts.findIndex((a) => a.actNumber === currentActNumber);
  if (actIndex === -1) {
    return {
      acts,
      currentActNumber,
      actUnlocked: false,
      storyCompleted: false,
    };
  }

  let updatedAny = false;
  const nextActs = acts.map((act, idx) => {
    if (idx !== actIndex) return act;
    const nextQuests = act.quests.map((q) => {
      if (!q.completed && q.type === actionType && !updatedAny) {
        updatedAny = true;
        const nextCount = Math.min(q.targetCount, q.currentCount + 1);
        return {
          ...q,
          currentCount: nextCount,
          completed: nextCount >= q.targetCount,
        };
      }
      return q;
    });

    if (!updatedAny) {
      return act;
    }

    return {
      ...act,
      quests: nextQuests,
    };
  });

  const activeAct = nextActs[actIndex];
  const allCompleted = activeAct.quests.every((q) => q.completed);

  if (allCompleted) {
    const maxAct = nextActs.reduce((max, a) => Math.max(max, a.actNumber), 1);
    if (currentActNumber >= maxAct) {
      return {
        acts: nextActs,
        currentActNumber,
        actUnlocked: false,
        storyCompleted: true,
      };
    }
    return {
      acts: nextActs,
      currentActNumber: currentActNumber + 1,
      actUnlocked: true,
      storyCompleted: false,
    };
  }

  return {
    acts: nextActs,
    currentActNumber,
    actUnlocked: false,
    storyCompleted: false,
  };
}

function isPlayerSpeaker(
  speakerId: string | undefined,
  speakerName: string | undefined,
  playerInfo?: { id?: string; name?: string; handle?: string },
): boolean {
  const normId = (speakerId ?? '').trim().toLowerCase();
  const normName = (speakerName ?? '').trim().toLowerCase();

  if (normId === 'player' || (playerInfo?.id && normId === playerInfo.id.trim().toLowerCase())) {
    return true;
  }
  if (normName === 'you' || normName === 'player' || normName === 'protagonist') {
    return true;
  }
  if (playerInfo?.name) {
    const fullPlayerName = playerInfo.name.trim().toLowerCase();
    const firstPlayerName = fullPlayerName.split(/\s+/)[0];
    if (
      normName === fullPlayerName ||
      (firstPlayerName.length >= 2 && normName === firstPlayerName)
    ) {
      return true;
    }
  }
  if (playerInfo?.handle) {
    const cleanHandle = playerInfo.handle.trim().toLowerCase().replace(/^@/, '');
    const cleanSpeaker = normName.replace(/^@/, '');
    if (cleanHandle && cleanSpeaker === cleanHandle) {
      return true;
    }
  }
  return false;
}

/**
 * Parses activity scene segments. By default, unprompted AI-generated dialogue for the player
 * is converted into narration (player plays as themselves without auto-scripted dialogue),
 * unless allowPlayerDialogue is true (when the player explicitly wrote/altered what their character says).
 */
export function parseActivitySegments(
  raw: unknown,
  playerInfo?: { id?: string; name?: string; handle?: string; allowPlayerDialogue?: boolean },
): ActivitySegment[] {
  if (!Array.isArray(raw)) return [];
  const result: ActivitySegment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const text = typeof record.text === 'string' ? record.text.trim() : '';
    if (!text) continue;
    const rawType = record.type === 'dialogue' ? 'dialogue' : 'narration';
    const speakerName =
      typeof record.speakerName === 'string' && record.speakerName.trim()
        ? record.speakerName.trim()
        : undefined;
    const speakerId =
      typeof record.speakerId === 'string' && record.speakerId.trim()
        ? record.speakerId.trim()
        : undefined;

    if (rawType === 'dialogue' && isPlayerSpeaker(speakerId, speakerName, playerInfo)) {
      if (playerInfo?.allowPlayerDialogue) {
        result.push({
          type: 'dialogue',
          speakerName: playerInfo.name || speakerName || 'You',
          speakerId: playerInfo.id || speakerId || 'player',
          text,
        });
      } else {
        result.push({
          type: 'narration',
          text,
        });
      }
      continue;
    }

    result.push({
      type: rawType,
      speakerName: rawType === 'dialogue' ? speakerName : undefined,
      speakerId: rawType === 'dialogue' ? speakerId : undefined,
      text,
    });
  }
  return result;
}

export function formatCompactNumber(num: number): string {
  if (!Number.isFinite(num)) return '0';
  const abs = Math.abs(num);
  if (abs >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 1_000) {
    return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return num.toLocaleString('en-US');
}

export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  if (trimmed.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const DEFAULT_COMMENT_BATCH_SIZE = 5;

export function getCommentThreadSlice<T>(
  comments: T[],
  isOpen: boolean,
  visibleLimit: number = DEFAULT_COMMENT_BATCH_SIZE,
  batchSize: number = DEFAULT_COMMENT_BATCH_SIZE,
): {
  displayed: T[];
  remainingCount: number;
  nextBatchSize: number;
} {
  if (!isOpen || comments.length === 0) {
    return {
      displayed: [],
      remainingCount: comments.length,
      nextBatchSize: Math.min(batchSize, comments.length),
    };
  }
  const safeLimit = Math.max(1, visibleLimit);
  const displayed = comments.slice(0, safeLimit);
  const remainingCount = Math.max(0, comments.length - displayed.length);
  return {
    displayed,
    remainingCount,
    nextBatchSize: Math.min(batchSize, remainingCount),
  };
}

export interface ThreadedCommentNode<T> {
  comment: T;
  depth: number;
}

/**
 * Organizes a flat list of comments into threaded conversation chains so replies
 * appear directly beneath the comment they replied to, preserving chronological
 * sibling order and capping visual depth at maxDepth (default 3) for mobile readability.
 */
export function buildCommentChainList<
  T extends { id: string; replyToCommentId?: string; replyToHandle?: string },
>(comments: T[], maxDepth = 3): ThreadedCommentNode<T>[] {
  if (comments.length === 0) return [];

  const byId = new Map<string, T>();
  for (const c of comments) {
    byId.set(c.id, c);
  }

  const childrenByParent = new Map<string, T[]>();
  const roots: T[] = [];

  for (const c of comments) {
    const parentId = c.replyToCommentId;
    if (parentId && parentId !== c.id && byId.has(parentId)) {
      const list = childrenByParent.get(parentId);
      if (list) {
        list.push(c);
      } else {
        childrenByParent.set(parentId, [c]);
      }
    } else {
      roots.push(c);
    }
  }

  const ordered: ThreadedCommentNode<T>[] = [];
  const visited = new Set<string>();

  const visit = (comment: T, depth: number) => {
    if (visited.has(comment.id)) return;
    visited.add(comment.id);
    const visualDepth =
      depth === 0 && comment.replyToHandle && !comment.replyToCommentId
        ? 1
        : Math.min(maxDepth, depth);
    ordered.push({ comment, depth: visualDepth });
    const children = childrenByParent.get(comment.id);
    if (children) {
      for (const child of children) {
        visit(child, depth + 1);
      }
    }
  };

  for (const root of roots) {
    visit(root, 0);
  }

  // Fallback for any unexpected cycle so no comment is ever dropped
  for (const c of comments) {
    if (!visited.has(c.id)) {
      visit(c, 0);
    }
  }

  return ordered;
}

export function normalizeHandle(handle?: string): string | undefined {
  if (!handle) return undefined;
  const trimmed = handle.trim();
  if (!trimmed) return undefined;
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}

/**
 * Extracts leaked structured-output reply metadata if an LLM accidentally prefixes
 * comment text with e.g. "0, replying to pansy-p, ..." or "3: replying to @handle - ...".
 */
export function parseLeakedReplyMetadata(rawText: string): {
  replyToIndex?: number;
  replyToRawTarget?: string;
} {
  if (typeof rawText !== 'string') return {};
  const trimmed = rawText.trim();
  const fullMatch = trimmed.match(
    /^#?(\d+)\s*[,:-]?\s*replying\s+to\s+(@?[a-z0-9._-]+)\s*[,:-]?\s*/i,
  );
  if (fullMatch) {
    const idx = Number.parseInt(fullMatch[1], 10);
    return {
      replyToIndex: Number.isFinite(idx) ? idx : undefined,
      replyToRawTarget: fullMatch[2],
    };
  }
  const targetOnlyMatch = trimmed.match(/^replying\s+to\s+(@?[a-z0-9._-]+)\s*[,:-]\s*/i);
  if (targetOnlyMatch) {
    return { replyToRawTarget: targetOnlyMatch[1] };
  }
  return {};
}

/**
 * Sanitizes AI-generated or stored comment text:
 * - Strips leaked LLM prefixes like "0, replying to pansy-p, ..." or "3, replying to theo-nott-fan, "
 * - Rejects nonsensical bare numbers (e.g. "0", "3", "#2", "@handle 0")
 */
export function sanitizeAiCommentText(rawText: unknown, replyToHandle?: string): string | null {
  if (typeof rawText !== 'string') return null;
  let cleaned = rawText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;

  // Strip leaked structured-output reply prefixes like "0, replying to pansy-p, ..."
  cleaned = cleaned
    .replace(/^#?\d+\s*[,:-]?\s*replying\s+to\s+@?[a-z0-9._-]+\s*[,:-]?\s*/i, '')
    .replace(/^replying\s+to\s+@?[a-z0-9._-]+\s*[,:-]\s*/i, '')
    .replace(/^#?\d+\s*[:,-]\s+(?=[a-z@"'‘“])/i, '')
    .trim();

  if (!cleaned) return null;

  // Strip a duplicated leading @handle if present so we inspect the actual message body
  let bodyForCheck = cleaned;
  if (replyToHandle && bodyForCheck.toLowerCase().startsWith(replyToHandle.toLowerCase())) {
    bodyForCheck = bodyForCheck.slice(replyToHandle.length).trim();
  }
  bodyForCheck = bodyForCheck.replace(/^@[a-z0-9._-]+\s*/i, '').trim();

  if (!bodyForCheck) return null;

  // Reject bare numbers, index references, or pure punctuation/numbers (e.g. "0", "3", "-1", "#0", "12.")
  if (/^[\s\d#.,:;!?()[\]{}\-_/+*]+$/.test(bodyForCheck)) {
    return null;
  }

  // Reject literal sentinel strings
  if (/^(null|undefined|nan|none|n\/a)$/i.test(bodyForCheck)) {
    return null;
  }

  // Also reject standalone digits
  if (/^\d+$/.test(cleaned)) {
    return null;
  }

  return cleaned;
}

/**
 * Normalizes comment text for duplicate detection by stripping leading @mentions,
 * punctuation, and collapsing whitespace.
 */
export function normalizeCommentForDedup(text: string): string {
  return text
    .toLowerCase()
    .replace(/@[a-z0-9._-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns true if candidateText is an exact or near-duplicate (high word overlap)
 * of any comment in existingTexts — preventing LLMs from parroting prior thread replies.
 */
export function isDuplicateCommentText(candidateText: string, existingTexts: string[]): boolean {
  const normCandidate = normalizeCommentForDedup(candidateText);
  if (!normCandidate) return true;

  const candidateTokens = normCandidate.split(' ').filter((w) => w.length >= 3);
  const candidateSet = new Set(candidateTokens);

  for (const existing of existingTexts) {
    const normExisting = normalizeCommentForDedup(existing);
    if (!normExisting) continue;
    if (normCandidate === normExisting) return true;

    // Substring containment for longer sentences
    if (
      normCandidate.length >= 24 &&
      normExisting.length >= 24 &&
      (normCandidate.includes(normExisting) || normExisting.includes(normCandidate))
    ) {
      return true;
    }

    if (candidateSet.size >= 4) {
      const existingTokens = normExisting.split(' ').filter((w) => w.length >= 3);
      const existingSet = new Set(existingTokens);
      if (existingSet.size >= 4) {
        let overlap = 0;
        for (const token of candidateSet) {
          if (existingSet.has(token)) overlap++;
        }
        const minSize = Math.min(candidateSet.size, existingSet.size);
        const unionSize = candidateSet.size + existingSet.size - overlap;
        const jaccard = unionSize > 0 ? overlap / unionSize : 0;
        const containment = minSize > 0 ? overlap / minSize : 0;
        if (jaccard >= 0.7 || containment >= 0.85) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Retains full conversational context for a comment thread by keeping:
 * 1. The complete ancestor chain of `replyToCommentId` (walking up to root), PLUS
 * 2. The most recent comments in the thread up to `maxTotal` (default 12),
 * returned in original chronological order without duplicates.
 */
export function buildThreadContextWindow<
  T extends { id: string; replyToCommentId?: string },
>(comments: T[], replyToCommentId?: string, maxTotal = 12): T[] {
  if (comments.length <= maxTotal) return [...comments];

  const byId = new Map<string, T>();
  for (const c of comments) {
    byId.set(c.id, c);
  }

  const keepIds = new Set<string>();

  // Walk ancestor chain of the comment being replied to so conversation context is never lost
  let cursorId = replyToCommentId;
  let guard = 0;
  while (cursorId && guard < maxTotal) {
    const node = byId.get(cursorId);
    if (!node || keepIds.has(node.id)) break;
    keepIds.add(node.id);
    cursorId = node.replyToCommentId;
    guard++;
  }

  // Fill remaining slots from the most recent comments
  for (let i = comments.length - 1; i >= 0 && keepIds.size < maxTotal; i--) {
    keepIds.add(comments[i].id);
  }

  return comments.filter((c) => keepIds.has(c.id));
}

/**
 * Prunes the full universe cast down to only the characters needed for a fast,
 * high-signal AI request:
 * - Mentioned characters (by name or @handle in `referenceText`)
 * - Participating characters (`participatingIds`: post author, thread commenters, DM targets)
 * - Up to `maxAdditionalRelevant` most relevant cast members (ranked by relationshipScore)
 * - Optional active news accounts (capped at `maxNewsAccounts`)
 */
export function pruneCastForAiContext<
  T extends {
    id: string;
    name: string;
    handle: string;
    isBlocked?: boolean;
    isNewsAccount?: boolean;
    relationshipScore?: number;
  },
>(params: {
  characters: T[];
  referenceText?: string;
  participatingIds?: string[];
  maxAdditionalRelevant?: number;
  minNonNewsCount?: number;
  includeNewsAccounts?: boolean;
  maxNewsAccounts?: number;
}): T[] {
  const {
    characters,
    referenceText = '',
    participatingIds = [],
    maxAdditionalRelevant = 4,
    minNonNewsCount = 6,
    includeNewsAccounts = true,
    maxNewsAccounts = 2,
  } = params;

  const active = characters.filter((c) => !c.isBlocked);
  const nonNews = active.filter((c) => !c.isNewsAccount);
  const news = active.filter((c) => c.isNewsAccount);

  const lowerText = referenceText.toLowerCase();
  const participatingSet = new Set(participatingIds);
  const selectedIds = new Set<string>();
  const selectedNonNews: T[] = [];

  const addChar = (c: T) => {
    if (!selectedIds.has(c.id)) {
      selectedIds.add(c.id);
      selectedNonNews.push(c);
    }
  };

  // 1. Participating characters first
  for (const c of nonNews) {
    if (participatingSet.has(c.id)) {
      addChar(c);
    }
  }

  // 2. Characters mentioned by name or @handle in the post/comment text
  if (lowerText.trim()) {
    for (const c of nonNews) {
      if (selectedIds.has(c.id)) continue;
      const firstName = c.name.toLowerCase().split(/\s+/)[0];
      const lastName = c.name.toLowerCase().split(/\s+/).slice(-1)[0];
      const cleanHandle = c.handle.toLowerCase().replace(/^@/, '');
      if (
        (cleanHandle.length >= 3 && lowerText.includes(cleanHandle)) ||
        (firstName.length >= 3 && lowerText.includes(firstName)) ||
        (lastName && lastName.length >= 4 && lowerText.includes(lastName))
      ) {
        addChar(c);
      }
    }
  }

  // 3. Up to maxAdditionalRelevant (or enough to reach minNonNewsCount) most relevant cast members
  const remaining = nonNews
    .filter((c) => !selectedIds.has(c.id))
    .sort((a, b) => (b.relationshipScore ?? 0) - (a.relationshipScore ?? 0));

  const targetExtras = Math.max(
    maxAdditionalRelevant,
    Math.max(0, minNonNewsCount - selectedNonNews.length),
  );
  for (const c of remaining.slice(0, targetExtras)) {
    addChar(c);
  }

  // 4. Include relevant news accounts (preferring participating ones)
  const selectedNews: T[] = [];
  if (includeNewsAccounts && news.length > 0 && maxNewsAccounts > 0) {
    const orderedNews = [...news].sort((a, b) => {
      const aPart = participatingSet.has(a.id) ? 1 : 0;
      const bPart = participatingSet.has(b.id) ? 1 : 0;
      return bPart - aPart;
    });
    selectedNews.push(...orderedNews.slice(0, maxNewsAccounts));
  }

  return [...selectedNonNews, ...selectedNews];
}

export interface CharacterFeedAwareness {
  ownRecentPosts: string[];
  recentPublicInteractionsWithPlayer: string[];
  recentPublicCampusFeed: string[];
}

/**
 * Builds a compact, token-efficient summary of what one or more NPCs can realistically see
 * on the public feed:
 * 1. Their OWN recent public posts and stories (so they never forget what they posted!).
 * 2. Recent public comment exchanges between them and the player.
 * 3. Recent public campus/player/news feed posts (without leaking private DMs or anonymous Gossip Girl identity).
 */
export function buildCharacterFeedAwarenessContext(params: {
  posts: Array<{
    id: string;
    authorId: string;
    content: string;
    dayNumber: number;
    isLeak?: boolean;
    leakHeadline?: string;
    comments: Array<{
      id: string;
      authorId: string;
      text: string;
      replyToHandle?: string;
    }>;
  }>;
  stories?: Array<{
    authorId: string;
    caption: string;
  }>;
  characters: Array<{
    id: string;
    name: string;
    handle: string;
    isNewsAccount?: boolean;
  }>;
  player: {
    id: string;
    name: string;
    handle: string;
  };
  focusCharacterIds: string[];
  maxOwnPosts?: number;
  maxSharedInteractions?: number;
  maxCampusPosts?: number;
}): CharacterFeedAwareness {
  const {
    posts,
    stories = [],
    characters,
    player,
    focusCharacterIds,
    maxOwnPosts = 5,
    maxSharedInteractions = 4,
    maxCampusPosts = 4,
  } = params;

  const focusSet = new Set(focusCharacterIds);
  const charById = new Map(characters.map((c) => [c.id, c]));
  const isPlayerId = (id: string) => id === player.id || id === 'player';

  const getAuthorName = (authorId: string) => {
    if (isPlayerId(authorId)) return player.name;
    return charById.get(authorId)?.name ?? authorId;
  };

  const ownRecentPosts: string[] = [];
  const ownPostIds = new Set<string>();

  // 1. Focus characters' own recent public posts (newest first)
  for (const post of posts) {
    if (ownRecentPosts.length >= maxOwnPosts) break;
    if (!focusSet.has(post.authorId)) continue;
    ownPostIds.add(post.id);
    const authorName = getAuthorName(post.authorId);
    const playerComment = post.comments.find((c) => isPlayerId(c.authorId));
    const snippet = post.content.replace(/\s+/g, ' ').trim().slice(0, 220);
    const playerNote = playerComment
      ? ` [${player.name} commented: "${playerComment.text.replace(/\s+/g, ' ').trim().slice(0, 100)}"]`
      : '';
    ownRecentPosts.push(`Day ${post.dayNumber} — ${authorName} posted: "${snippet}"${playerNote}`);
  }

  // Include active story captions by focus characters
  let storyCount = 0;
  for (const story of stories) {
    if (storyCount >= 2) break;
    if (!focusSet.has(story.authorId)) continue;
    const caption = story.caption?.replace(/\s+/g, ' ').trim();
    if (!caption) continue;
    ownRecentPosts.push(`${getAuthorName(story.authorId)} posted a Story: "${caption.slice(0, 140)}"`);
    storyCount += 1;
  }

  // 2. Recent public comment interactions between focus characters and the player
  const recentPublicInteractionsWithPlayer: string[] = [];
  const focusHandles = new Set(
    focusCharacterIds
      .map((id) => normalizeHandle(charById.get(id)?.handle)?.toLowerCase())
      .filter((h): h is string => Boolean(h)),
  );
  const playerHandleLower = normalizeHandle(player.handle)?.toLowerCase();

  for (const post of posts.slice(0, 20)) {
    if (recentPublicInteractionsWithPlayer.length >= maxSharedInteractions) break;
    const postByPlayer = isPlayerId(post.authorId);
    const postByFocus = focusSet.has(post.authorId);

    const focusComments = post.comments.filter((c) => focusSet.has(c.authorId));
    const playerComments = post.comments.filter((c) => isPlayerId(c.authorId));

    const directExchange =
      (postByPlayer && focusComments.length > 0) ||
      (postByFocus && playerComments.length > 0) ||
      focusComments.some(
        (c) => playerHandleLower && normalizeHandle(c.replyToHandle)?.toLowerCase() === playerHandleLower,
      ) ||
      playerComments.some(
        (c) => c.replyToHandle && focusHandles.has(normalizeHandle(c.replyToHandle)!.toLowerCase()),
      );

    if (!directExchange) continue;

    const topic = post.content.replace(/\s+/g, ' ').trim().slice(0, 95);
    const lastFocus = focusComments[focusComments.length - 1];
    const lastPlayer = playerComments[playerComments.length - 1];
    const parts: string[] = [`Day ${post.dayNumber} on ${getAuthorName(post.authorId)}'s post ("${topic}"):`];
    if (lastPlayer) {
      parts.push(`${player.name} said "${lastPlayer.text.replace(/\s+/g, ' ').trim().slice(0, 100)}"`);
    }
    if (lastFocus) {
      parts.push(`${getAuthorName(lastFocus.authorId)} said "${lastFocus.text.replace(/\s+/g, ' ').trim().slice(0, 100)}"`);
    }
    recentPublicInteractionsWithPlayer.push(parts.join(' '));
  }

  // 3. Recent public campus feed (player's public posts + latest campus/news buzz)
  // Anonymous Gossip Girl / news posts are attributed strictly to the news account, NEVER the player.
  const recentPublicCampusFeed: string[] = [];
  const addedCampusIds = new Set<string>(ownPostIds);

  // First include up to 2 recent public posts authored by the player
  let playerPublicAdded = 0;
  for (const post of posts) {
    if (playerPublicAdded >= 2 || recentPublicCampusFeed.length >= maxCampusPosts) break;
    if (!isPlayerId(post.authorId) || addedCampusIds.has(post.id)) continue;
    addedCampusIds.add(post.id);
    playerPublicAdded += 1;
    const snippet = post.content.replace(/\s+/g, ' ').trim().slice(0, 160);
    recentPublicCampusFeed.push(`Day ${post.dayNumber} — ${player.name} posted: "${snippet}"`);
  }

  // Fill remaining slots with newest public campus / news posts
  for (const post of posts) {
    if (recentPublicCampusFeed.length >= maxCampusPosts) break;
    if (addedCampusIds.has(post.id)) continue;
    addedCampusIds.add(post.id);
    const authorName = getAuthorName(post.authorId);
    const headlinePrefix = post.leakHeadline ? `[${post.leakHeadline}] ` : '';
    const snippet = post.content.replace(/\s+/g, ' ').trim().slice(0, 150);
    recentPublicCampusFeed.push(`Day ${post.dayNumber} — ${authorName}: ${headlinePrefix}"${snippet}"`);
  }

  return {
    ownRecentPosts,
    recentPublicInteractionsWithPlayer,
    recentPublicCampusFeed,
  };
}



