'use client';

import React, { useState } from 'react';
import {
  BadgeCheck,
  ChevronDown,
  ChevronUp,
  Heart,
  ImagePlus,
  Link2,
  MessageSquare,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { Character, FeedPost } from '@/lib/types';
import {
  DEFAULT_COMMENT_BATCH_SIZE,
  buildCommentChainList,
  formatCompactNumber,
  getCommentThreadSlice,
  isSafeImageUrl,
  normalizeHandle,
  parseLeakedReplyMetadata,
  sanitizeAiCommentText,
} from '@/lib/game-rules';
import { compressImageFile } from '@/lib/image-compression';
import AvatarImage from './AvatarImage';

interface FeedPostCardProps {
  post: FeedPost;
  player: Character;
  characters: Character[];
  isReplying?: boolean;
  onToggleLike: (postId: string) => void;
  onReplyToPost: (
    postId: string,
    text: string,
    replyToHandle?: string,
    image?: string,
    replyToCommentId?: string,
  ) => void;
  onOpenAccount: (characterId: string) => void;
  onDeletePost?: (postId: string) => void;
}

export default function FeedPostCard({
  post,
  player,
  characters,
  isReplying = false,
  onToggleLike,
  onReplyToPost,
  onOpenAccount,
  onDeletePost,
}: FeedPostCardProps) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(DEFAULT_COMMENT_BATCH_SIZE);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyImage, setReplyImage] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [replyImageUrlDraft, setReplyImageUrlDraft] = useState('');
  const [replyImageError, setReplyImageError] = useState('');
  const [replyTargetHandle, setReplyTargetHandle] = useState<string | undefined>(undefined);
  const [replyTargetCommentId, setReplyTargetCommentId] = useState<string | undefined>(undefined);

  const unblockedNonNews = characters.filter((c) => !c.isBlocked && !c.isNewsAccount);

  const matchCharacterFuzzy = (rawRef?: string): Character | undefined => {
    if (!rawRef) return undefined;
    const trimmed = rawRef.trim();
    if (!trimmed) return undefined;
    const lower = trimmed.toLowerCase();
    if (
      lower === 'player' ||
      trimmed === player.id ||
      lower.replace(/^@/, '') === player.handle.toLowerCase().replace(/^@/, '')
    ) {
      return player;
    }

    const exact = characters.find((c) => c.id === trimmed || c.id.toLowerCase() === lower);
    if (exact) return exact;

    const strippedAt = lower.replace(/^@/, '');
    const byHandle = characters.find(
      (c) => c.handle.toLowerCase().replace(/^@/, '') === strippedAt,
    );
    if (byHandle) return byHandle;

    const tokens = strippedAt
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2 && !['fan', 'real', 'official', 'hp', 'the', 'user'].includes(t));
    if (tokens.length === 0) return undefined;

    let best: { char: Character; score: number } | null = null;
    for (const c of characters) {
      const parts = [
        ...c.name.toLowerCase().split(/[^a-z0-9]+/),
        ...c.handle.toLowerCase().replace(/^@/, '').split(/[^a-z0-9]+/),
      ].filter((p) => p.length >= 2);
      let score = 0;
      for (const t of tokens) {
        if (parts.some((p) => p === t)) score += 3;
        else if (t.length >= 3 && parts.some((p) => p.startsWith(t) || t.startsWith(p))) score += 2;
      }
      if (score > 0 && (!best || score > best.score)) {
        best = { char: c, score };
      }
    }
    return best && best.score >= 2 ? best.char : undefined;
  };

  const resolveAuthor = (authorId: string, fallbackIndex?: number): Character | undefined => {
    const matched = matchCharacterFuzzy(authorId);
    if (matched) return matched;
    if (typeof fallbackIndex === 'number' && unblockedNonNews.length > 0) {
      return unblockedNonNews[fallbackIndex % unblockedNonNews.length];
    }
    return undefined;
  };

  const author = resolveAuthor(post.authorId);
  if (!author || author.isBlocked) return null;

  // Normalize comments so legacy/leaked reply prefixes are cleaned, every visible reply gets
  // a real @handle and parent link, and non-blocked comments never silently disappear.
  const normalizedComments: Array<
    FeedPost['comments'][number] & { resolvedAuthor: Character; displayText: string }
  > = [];

  for (let idx = 0; idx < post.comments.length; idx++) {
    const comment = post.comments[idx];
    const cAuthor = resolveAuthor(comment.authorId, idx);
    if (!cAuthor || cAuthor.isBlocked) continue;

    const isPlayerComment =
      comment.authorId === player.id || comment.authorId === 'player' || cAuthor.id === player.id;
    const leaked = isPlayerComment ? {} : parseLeakedReplyMetadata(comment.text);

    // Resolve parent comment (explicit replyToCommentId, or recovered from leaked index/target)
    let parentComment = comment.replyToCommentId
      ? normalizedComments.find((c) => c.id === comment.replyToCommentId)
      : undefined;

    if (
      !parentComment &&
      typeof leaked.replyToIndex === 'number' &&
      leaked.replyToIndex >= 0 &&
      leaked.replyToIndex < normalizedComments.length &&
      normalizedComments[leaked.replyToIndex].resolvedAuthor.id !== cAuthor.id
    ) {
      parentComment = normalizedComments[leaked.replyToIndex];
    }

    if (!parentComment && leaked.replyToRawTarget) {
      const targetChar = matchCharacterFuzzy(leaked.replyToRawTarget);
      if (targetChar && targetChar.id !== cAuthor.id) {
        for (let b = normalizedComments.length - 1; b >= 0; b--) {
          if (normalizedComments[b].resolvedAuthor.id === targetChar.id) {
            parentComment = normalizedComments[b];
            break;
          }
        }
      }
    }

    const rawHandleCandidate =
      parentComment?.resolvedAuthor.handle ??
      (comment.replyToHandle
        ? matchCharacterFuzzy(comment.replyToHandle)?.handle ?? comment.replyToHandle
        : undefined) ??
      (leaked.replyToRawTarget
        ? matchCharacterFuzzy(leaked.replyToRawTarget)?.handle ?? leaked.replyToRawTarget
        : undefined);
    const resolvedReplyHandle = normalizeHandle(rawHandleCandidate);

    let displayText = comment.text;
    if (!isPlayerComment && !comment.image) {
      const cleaned = sanitizeAiCommentText(comment.text, resolvedReplyHandle);
      if (!cleaned) continue;
      displayText = cleaned;
    }

    normalizedComments.push({
      ...comment,
      authorId: cAuthor.id,
      replyToCommentId: parentComment?.id ?? comment.replyToCommentId,
      replyToHandle: resolvedReplyHandle,
      resolvedAuthor: cAuthor,
      displayText,
    });
  }

  const visibleComments = normalizedComments;

  const threadedComments = buildCommentChainList(visibleComments, 3);
  const { displayed: displayedComments, remainingCount, nextBatchSize } =
    getCommentThreadSlice(threadedComments, commentsOpen, visibleLimit, DEFAULT_COMMENT_BATCH_SIZE);

  const handleToggleComments = () => {
    if (visibleComments.length === 0) {
      setReplyOpen((v) => !v);
      setReplyTargetHandle(undefined);
      setReplyTargetCommentId(undefined);
      return;
    }
    setCommentsOpen((prev) => {
      const next = !prev;
      if (next) {
        setVisibleLimit(DEFAULT_COMMENT_BATCH_SIZE);
        setReplyOpen(true);
      } else {
        setReplyOpen(false);
      }
      setReplyTargetHandle(undefined);
      setReplyTargetCommentId(undefined);
      return next;
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 800,
        maxHeight: 800,
        quality: 0.8,
        mimeType: 'image/jpeg',
      });
      if (compressed) {
        setReplyImage(compressed);
        setReplyImageError('');
        setShowUrlInput(false);
      }
    } catch {
      setReplyImageError('Could not process photo.');
    }
    e.target.value = '';
  };

  const handleApplyImageUrl = () => {
    const trimmed = replyImageUrlDraft.trim();
    if (!isSafeImageUrl(trimmed)) {
      setReplyImageError('Enter a valid http(s) image URL.');
      return;
    }
    setReplyImage(trimmed);
    setReplyImageUrlDraft('');
    setReplyImageError('');
    setShowUrlInput(false);
  };

  const handleReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() && !replyImage) return;
    const cleanText = replyText.trim() || 'Shared a photo';
    onReplyToPost(
      post.id,
      cleanText,
      replyTargetHandle,
      replyImage || undefined,
      replyTargetCommentId,
    );
    setReplyText('');
    setReplyImage('');
    setReplyImageUrlDraft('');
    setReplyImageError('');
    setShowUrlInput(false);
    setReplyTargetHandle(undefined);
    setReplyTargetCommentId(undefined);
    setCommentsOpen(true);
    setVisibleLimit((prev) => Math.max(prev, visibleComments.length + 12));
  };

  const hasExpandedThread = (commentsOpen && visibleComments.length > 0) || replyOpen;

  return (
    <article
      className={`border-b border-white/[0.1] px-3.5 py-4 sm:px-5 sm:py-4 transition-colors ${
        post.isLeak
          ? 'bg-gradient-to-r from-rose-500/[0.06] via-black to-black hover:from-rose-500/[0.09]'
          : 'bg-black hover:bg-white/[0.02]'
      }`}
    >
      {/* X-style Two-Column Layout: Left Avatar Column + Right Content Stream */}
      <div className="flex items-start gap-3 sm:gap-3.5">
        <div className="flex flex-col items-center shrink-0">
          <button
            type="button"
            onClick={() => onOpenAccount(author.id)}
            aria-label={`Open ${author.name} profile`}
            className="rounded-full focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <AvatarImage
              src={author.avatar}
              name={author.name}
              sizeClass={`h-10 w-10 sm:h-11 sm:w-11 shrink-0 ${
                author.isNewsAccount
                  ? 'ring-2 ring-rose-500/70'
                  : 'ring-1 ring-white/[0.16]'
              }`}
            />
          </button>
          {hasExpandedThread && (
            <div className="mt-2 w-[2px] flex-1 min-h-[24px] rounded-full bg-zinc-800" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          {/* Header Row: Name + Verified Check · @handle · Day & Time */}
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpenAccount(author.id)}
              className="group min-w-0 flex-1 text-left"
            >
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="truncate text-[14.5px] sm:text-[15px] font-bold text-white group-hover:underline">
                  {author.name}
                </span>
                <BadgeCheck
                  className={`h-4 w-4 shrink-0 ${
                    author.isNewsAccount
                      ? 'fill-amber-400 text-black'
                      : 'fill-[#1D9BF0] text-black'
                  }`}
                />
                <span className="truncate text-xs text-zinc-500">{author.handle}</span>
                {author.isNewsAccount && (
                  <>
                    <span aria-hidden="true" className="text-xs text-zinc-600">·</span>
                    <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-rose-400 whitespace-nowrap">
                      Gossip Wire
                    </span>
                  </>
                )}
              </div>
              <p className="truncate text-[11px] text-zinc-500 tabular-nums">
                Day {post.dayNumber} · {post.timestamp} · {formatCompactNumber(author.followers)} followers
              </p>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {post.followerDelta ? (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-400 tabular-nums whitespace-nowrap shrink-0">
                  +{formatCompactNumber(post.followerDelta)}
                </span>
              ) : null}
              {onDeletePost && (
                <button
                  type="button"
                  onClick={() => onDeletePost(post.id)}
                  aria-label="Delete post"
                  title="Delete post"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-rose-500/15 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Optional Leak Headline */}
          {post.isLeak && post.leakHeadline && (
            <p className="mt-2 text-[14.5px] sm:text-[15px] font-extrabold tracking-tight text-rose-400">
              {post.leakHeadline}
            </p>
          )}

          {/* Body Text */}
          <p className="mt-1.5 text-[14.5px] sm:text-[15px] leading-[1.55] text-zinc-100 whitespace-pre-line break-words">
            {post.content}
          </p>

          {/* Post Media (X / Instagram Rounded Media Frame) */}
          {post.image && (
            <div className="mt-3 overflow-hidden rounded-2xl border border-white/[0.12] bg-[#09090B]">
              <img
                src={post.image}
                alt={post.leakHeadline || `Post by ${author.name}`}
                referrerPolicy="no-referrer"
                className="max-h-80 sm:max-h-[420px] w-full object-cover"
              />
            </div>
          )}

          {/* Action Bar (X / Instagram Minimal Icon Row) */}
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-4 sm:gap-7 -ml-2">
              <button
                type="button"
                onClick={() => onToggleLike(post.id)}
                aria-label={`Like post (${formatCompactNumber(post.likes)})`}
                className={`group inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-colors tabular-nums ${
                  post.isLikedByPlayer
                    ? 'text-rose-500'
                    : 'text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400'
                }`}
              >
                <Heart
                  className={`h-[17px] w-[17px] transition-transform group-active:scale-125 ${
                    post.isLikedByPlayer ? 'fill-rose-500' : ''
                  }`}
                />
                <span>{formatCompactNumber(post.likes)}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleComments}
                aria-expanded={visibleComments.length > 0 ? commentsOpen : replyOpen}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-colors tabular-nums ${
                  commentsOpen
                    ? 'text-sky-400'
                    : 'text-zinc-500 hover:bg-sky-500/10 hover:text-sky-400'
                }`}
              >
                <MessageSquare className="h-[17px] w-[17px]" />
                <span>
                  {visibleComments.length === 0
                    ? 'Reply'
                    : commentsOpen
                      ? `Hide replies (${visibleComments.length})`
                      : `View replies (${visibleComments.length})`}
                </span>
              </button>

              {onDeletePost && (
                <button
                  type="button"
                  onClick={() => onDeletePost(post.id)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-zinc-500 transition-colors hover:bg-rose-500/10 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>

            {visibleComments.length > 0 && !commentsOpen && (
              <button
                type="button"
                onClick={() => {
                  setCommentsOpen(true);
                  setReplyOpen(true);
                }}
                className="inline-flex min-h-[32px] items-center rounded-full px-3 text-xs font-semibold text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                Reply
              </button>
            )}
          </div>

          {/* Collapsed-by-default Paginated Comment Thread */}
          {commentsOpen && visibleComments.length > 0 && (
            <div className="mt-2.5 space-y-2 border-t border-white/[0.08] pt-3">
              {displayedComments.map(({ comment, depth }) => {
                const cAuthor = comment.resolvedAuthor;
                if (!cAuthor) return null;
                const isPlayerComment =
                  comment.authorId === player.id || comment.authorId === 'player';
                const displayReplyHandle = normalizeHandle(comment.replyToHandle);
                const isReplyingToPlayer =
                  Boolean(displayReplyHandle) &&
                  displayReplyHandle!.toLowerCase() ===
                    (normalizeHandle(player.handle) ?? player.handle).toLowerCase();
                const bodyText =
                  displayReplyHandle &&
                  comment.displayText.toLowerCase().startsWith(displayReplyHandle.toLowerCase())
                    ? comment.displayText.slice(displayReplyHandle.length).trimStart()
                    : comment.displayText;
                const indentClass =
                  depth === 0
                    ? ''
                    : depth === 1
                      ? 'ml-3 sm:ml-6'
                      : depth === 2
                        ? 'ml-6 sm:ml-10'
                        : 'ml-8 sm:ml-12';
                const chainBorderClass =
                  depth > 0
                    ? isPlayerComment || isReplyingToPlayer
                      ? 'border-l-2 border-l-sky-400/60 bg-zinc-900/80'
                      : 'border-l-2 border-l-white/[0.2] bg-zinc-900/75'
                    : isPlayerComment
                      ? 'border-sky-400/35 bg-sky-500/[0.06]'
                      : 'bg-[#09090B]';
                return (
                  <div
                    key={comment.id}
                    className={`rounded-2xl border border-white/[0.08] px-3 sm:px-3.5 py-2.5 transition-colors ${indentClass} ${chainBorderClass}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenAccount(cAuthor.id)}
                        className="group flex min-w-0 items-center gap-1.5 text-left"
                      >
                        <AvatarImage
                          src={cAuthor.avatar}
                          name={cAuthor.name}
                          sizeClass="h-6 w-6 ring-1 ring-white/[0.14] shrink-0"
                        />
                        <span className="truncate text-xs font-bold text-white group-hover:underline">
                          {cAuthor.name}
                        </span>
                        <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-[#1D9BF0] text-black" />
                        <span className="truncate text-[11px] text-zinc-500">
                          {normalizeHandle(cAuthor.handle) ?? cAuthor.handle}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCommentsOpen(true);
                          setReplyOpen(true);
                          setReplyTargetHandle(normalizeHandle(cAuthor.handle) ?? cAuthor.handle);
                          setReplyTargetCommentId(comment.id);
                        }}
                        className="min-h-[28px] rounded-full px-2 text-[11px] font-semibold text-zinc-400 hover:bg-white/[0.08] hover:text-white shrink-0"
                      >
                        Reply
                      </button>
                    </div>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-zinc-200 break-words">
                      {displayReplyHandle && (
                        <span className="mr-1.5 font-semibold text-sky-400">
                          {displayReplyHandle}
                        </span>
                      )}
                      {bodyText}
                    </p>
                    {comment.image && (
                      <div className="mt-2 overflow-hidden rounded-xl border border-white/[0.1] bg-black">
                        <img
                          src={comment.image}
                          alt={`Comment photo by ${cAuthor.name}`}
                          referrerPolicy="no-referrer"
                          className="max-h-56 w-full object-cover"
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              {remainingCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + DEFAULT_COMMENT_BATCH_SIZE)}
                  className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full border border-white/[0.1] bg-zinc-900/70 px-3 py-1.5 text-xs font-semibold text-sky-400 transition-colors hover:border-sky-400/50 hover:bg-zinc-900"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>
                    Show {nextBatchSize} more {nextBatchSize === 1 ? 'reply' : 'replies'} ({remainingCount} left)
                  </span>
                </button>
              ) : (
                visibleComments.length > DEFAULT_COMMENT_BATCH_SIZE && (
                  <button
                    type="button"
                    onClick={() => {
                      setCommentsOpen(false);
                      setVisibleLimit(DEFAULT_COMMENT_BATCH_SIZE);
                    }}
                    className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-full border border-white/[0.08] bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-400 hover:text-white"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                    <span>Collapse replies</span>
                  </button>
                )
              )}

              {isReplying && (
                <div className="flex items-center gap-2 px-1 pt-1 text-[11px] font-medium text-sky-400">
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400" />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400/75 [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400/50 [animation-delay:300ms]" />
                  </span>
                  <span className="italic">Cast members are typing...</span>
                </div>
              )}
            </div>
          )}

          {(!commentsOpen || visibleComments.length === 0) && isReplying && (
            <div className="mt-2 flex items-center gap-2 px-1 text-[11px] font-medium text-sky-400">
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400/75 [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400/50 [animation-delay:300ms]" />
              </span>
              <span className="italic">Cast members are typing...</span>
            </div>
          )}

          {/* Player Comment Input with Photo Attachment */}
          {(replyOpen || (commentsOpen && visibleComments.length > 0)) && (
            <form onSubmit={handleReplySubmit} className="mt-3 space-y-2">
              {replyTargetHandle && (
                <div className="flex items-center justify-between rounded-full border border-white/[0.1] bg-zinc-900 px-3 py-1 text-[11px] text-zinc-400">
                  <span>
                    Replying to <strong className="text-sky-400">{replyTargetHandle}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTargetHandle(undefined);
                      setReplyTargetCommentId(undefined);
                    }}
                    className="text-zinc-400 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {replyImage && (
                <div className="relative inline-block overflow-hidden rounded-xl border border-sky-500/40 bg-black">
                  <img
                    src={replyImage}
                    alt="Comment attachment preview"
                    referrerPolicy="no-referrer"
                    className="h-24 w-auto max-w-[200px] object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setReplyImage('')}
                    aria-label="Remove attached comment image"
                    className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/80 text-white hover:bg-black"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {showUrlInput && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="url"
                    value={replyImageUrlDraft}
                    onChange={(e) => setReplyImageUrlDraft(e.target.value)}
                    placeholder="Paste image URL (https://...)..."
                    aria-label="Comment image URL"
                    className="min-w-0 flex-1 rounded-full border border-white/[0.14] bg-black px-3 py-1.5 text-xs text-white placeholder:text-zinc-500"
                  />
                  <button
                    type="button"
                    onClick={handleApplyImageUrl}
                    className="rounded-full bg-[#1D9BF0] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1A8CD8]"
                  >
                    Attach
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowUrlInput(false);
                      setReplyImageError('');
                    }}
                    className="rounded-full border border-white/[0.14] px-2.5 py-1.5 text-xs text-zinc-400 hover:text-white"
                  >
                    Close
                  </button>
                </div>
              )}

              {replyImageError && (
                <p className="text-[11px] font-medium text-rose-400">{replyImageError}</p>
              )}

              <div className="space-y-2 rounded-2xl border border-white/[0.12] bg-[#09090B] p-2.5">
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      if (replyText.trim() || replyImage) {
                        handleReplySubmit(e as unknown as React.FormEvent);
                      }
                    }
                  }}
                  placeholder={
                    replyTargetHandle
                      ? `Replying to ${replyTargetHandle}...`
                      : 'Write your reply or attach a photo...'
                  }
                  aria-label="Reply to post"
                  className="block w-full min-h-[58px] resize-y rounded-xl border border-white/[0.08] bg-black px-3.5 py-2.5 text-base sm:text-sm leading-relaxed text-white placeholder:text-zinc-500 focus:border-sky-400/70 focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <AvatarImage
                      src={player.avatar}
                      name={player.name}
                      sizeClass="h-7 w-7 ring-1 ring-white/[0.16] shrink-0"
                    />
                    <label
                      title="Upload photo to comment"
                      aria-label="Upload photo to comment"
                      className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/[0.12] bg-zinc-900 text-sky-400 hover:border-sky-400/60 hover:bg-zinc-800"
                    >
                      <ImagePlus className="h-4 w-4" />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowUrlInput((v) => !v)}
                      title="Paste image URL"
                      aria-label="Paste comment image URL"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-zinc-900 text-zinc-300 hover:border-sky-400/60 hover:text-white"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={!replyText.trim() && !replyImage}
                    aria-label="Send reply"
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#1D9BF0] px-4 text-xs font-bold text-white hover:bg-[#1A8CD8] disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Reply</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </article>
  );
}
