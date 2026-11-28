export type GameMode = 'goal' | 'sandbox';

export type DMFrequency = 'low' | 'medium' | 'high';

export type SpecialDynamic =
  | 'Friends'
  | 'Best Friends'
  | 'Crush'
  | 'Secret Crush'
  | 'Lovers'
  | 'Rivals'
  | 'Enemies'
  | 'Frenemies'
  | 'Exes'
  | 'Mentor'
  | 'Found Family'
  | 'Situationship'
  | string;

export interface Character {
  id: string;
  name: string;
  handle: string;
  role: string;
  bio: string;
  avatar: string;
  personality: string;
  isNewsAccount: boolean;
  isPlayer?: boolean;
  followers: number;
  reputation: number;
  relationshipScore: number; // -100 to +100 (0..100% unified Friendship Bar)
  specialDynamic: SpecialDynamic;
  dmFrequency: DMFrequency;
  isBlocked?: boolean;
  faction?: string;
  galleryPhotos?: string[];
  thoughtBubble?: string;
  thoughtUpdatedAt?: string;
  coreValues?: string[];
  flawsAndTriggers?: string[];
  publicMaskVsPrivateSelf?: string;
  whatDrawsThemToPlayer?: string;
  recentMemory?: string[];
}

export interface FeedComment {
  id: string;
  authorId: string;
  text: string;
  image?: string;
  timestamp: string;
  replyToCommentId?: string;
  replyToHandle?: string;
  likes: number;
}

export interface FeedPost {
  id: string;
  authorId: string;
  content: string;
  image?: string;
  timestamp: string;
  dayNumber: number;
  likes: number;
  isLikedByPlayer: boolean;
  comments: FeedComment[];
  followerDelta?: number;
  isLeak?: boolean;
  leakHeadline?: string;
  leakSourceActivityId?: string;
}

export interface StoryItem {
  id: string;
  authorId: string;
  image: string;
  caption: string;
  timestamp: string;
  viewedByPlayer: boolean;
}

export interface DMMessage {
  id: string;
  senderId: string;
  text: string;
  image?: string;
  timestamp: string;
  isFromPlayer: boolean;
}

export interface DMThread {
  characterId: string;
  messages: DMMessage[];
  unreadCount: number;
}

export interface ActivitySegment {
  type: 'narration' | 'dialogue';
  speakerName?: string;
  speakerId?: string;
  text: string;
}

export interface ActivityDraft {
  id: string;
  attendeeIds: string[];
  timeSetting: string;
  prompt: string;
  segments: ActivitySegment[];
  summary: string;
  repDelta: number;
  relationshipDeltas: Record<string, number>;
  thoughtUpdates?: Array<{ characterId: string; thought: string }>;
  leakHeadline: string;
  leakPostBody: string;
  leakAuthorId?: string;
  leakComments?: FeedComment[];
}

export interface CompletedActivity {
  id: string;
  dayNumber: number;
  timestamp: string;
  attendeeIds: string[];
  timeSetting: string;
  prompt: string;
  segments: ActivitySegment[];
  summary: string;
  repDelta: number;
  relationshipDeltas: Record<string, number>;
  leakHeadline: string;
  leakAuthorId?: string;
}

export type NotificationCategory = 'dm' | 'leak' | 'reply' | 'relationship' | 'act' | 'activity';

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  timestamp: string;
  dayNumber: number;
  read: boolean;
  relatedCharacterId?: string;
  relatedPostId?: string;
}

export type QuestActionType = 'post' | 'reply' | 'dm' | 'like' | 'story' | 'activity';

export interface QuestItem {
  id: string;
  label: string;
  type: QuestActionType;
  targetCount: number;
  currentCount: number;
  completed: boolean;
}

export interface StoryAct {
  actNumber: number;
  title: string;
  chapterGroup: string;
  summary: string;
  loreReveal?: string;
  quests: QuestItem[];
}

export interface CodexEntry {
  id: string;
  title: string;
  category: string;
  summary: string;
  details: string;
  unlockAct: number;
}

export interface UniverseConfig {
  id: string;
  name: string;
  tagline: string;
  setting: string;
  aestheticAccent: string;
  themeDescription: string;
  defaultPlayerName: string;
  defaultPlayerHandle: string;
  defaultPlayerBio: string;
  defaultPlayerRole: string;
  storyPresets: Array<{ label: string; image: string; caption: string }>;
  characters: Character[];
  initialPosts: FeedPost[];
  initialStories: StoryItem[];
  acts: StoryAct[];
  codexEntries?: CodexEntry[];
  isCustom?: boolean;
}

export interface NotificationToast {
  id: string;
  title: string;
  detail: string;
  tone: 'neutral' | 'positive' | 'warning';
  actionLabel?: string;
  onAction?: () => void;
}

export interface GameState {
  version: number;
  activeUniverseId: string;
  gameMode: GameMode;
  dayNumber: number;
  player: Character;
  universes: UniverseConfig[];
  characters: Character[];
  posts: FeedPost[];
  stories: StoryItem[];
  dmThreads: DMThread[];
  activityHistory: CompletedActivity[];
  notifications: AppNotification[];
  currentActNumber: number;
  acts: StoryAct[];
  storyCompleted: boolean;
  completedActivitiesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RelationshipTierInfo {
  score: number;
  friendshipPercent: number;
  tierLabel: string;
  emoji: string;
  tierThreshold: number;
  nextTierLabel: string | null;
  nextEmoji: string | null;
  nextThreshold: number | null;
  pointsToNextTier: number;
  progressPercent: number;
}

export interface SaveProfile {
  id: string;
  name: string;
  updatedAt: string;
  gameState: GameState;
}

export interface DeletedProfileRecord {
  id: string;
  deletedAt: string;
}

export interface ProfileStoreState {
  activeProfileId: string | null;
  profiles: SaveProfile[];
  deletedProfileIds: DeletedProfileRecord[];
  updatedAt: string;
}
