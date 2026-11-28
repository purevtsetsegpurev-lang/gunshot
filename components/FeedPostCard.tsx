'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Heart, ImagePlus, Link2, MessageSquare, Send, X } from 'lucide-react';
import type { Character, FeedPost } from '@/lib/types';
import {
  DEFAULT_COMMENT_BATCH_SIZE,
  formatCompactNumber,
  getCommentThreadSlice,
  isSafeImageUrl,
} from '@/lib/game-rules';
import { compressImageFile } from '@/lib/image-compression';
import AvatarImage from './AvatarImage';

interface FeedPostCardProps {
  post: FeedPost;
  player: Character;
  characters: Character[];
  isReplying?: boolean;
  onToggleLike: (postId: string) => void;
  onReplyToPost: (postId: string, text: string, replyToHandle?: string, image?: string) => void;
  onOpenAccount: (characterId: string) => void;
}

export default function FeedPostCard({
  post,
  player,
  characters,
  isReplying = false,
  onToggleLike,
  onReplyToPost,
  onOpenAccount,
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

  const resolveAuthor = (authorId: string): Character | undefined => {
    if (authorId === 'player' || authorId === player.id) return player;
    return characters.find((c) => c.id === authorId);
  };

  const author = resolveAuthor(post.authorId);
  if (!author || author.isBlocked) return null;

  const visibleComments = post.comments.filter((comment) => {
    const cAuthor = resolveAuthor(comment.authorId);
    return Boolean(cAuthor && !cAuthor.isBlocked);
  });

  const { displayed: displayedComments, remainingCount, nextBatchSize } =
    getCommentThreadSlice(visibleComments, commentsOpen, visibleLimit, DEFAULT_COMMENT_BATCH_SIZE);

  const handleToggleComments = () => {
    if (visibleComments.length === 0) {
      setReplyOpen((v) => !v);
      setReplyTargetHandle(undefined);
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
    onReplyToPost(post.id, cleanText, replyTargetHandle, replyImage || undefined);
    setReplyText('');
    setReplyImage('');
    setReplyImageUrlDraft('');
    setReplyImageError('');
    setShowUrlInput(false);
    setReplyTargetHandle(undefined);
    setCommentsOpen(true);
    setVisibleLimit((prev) => Math.max(prev, visibleComments.length + 10));
  };

  const hasExpandedThread = (commentsOpen && visibleComments.length > 0) || replyOpen;

  return (
    <article
      className={`border-b border-white/[0.08] px-3.5 py-4 sm:px-5 sm:py-4 transition-colors ${
        post.isLeak
          ? 'bg-gradient-to-r from-amber-500/[0.045] via-[#0B0908] to-[#0B0908] hover:from-amber-500/[0.07]'
          : 'bg-[#0B0908] hover:bg-white/[0.015]'
      }`}
    >
      {/* X-style Two-Column Layout: Left Avatar Column + Right Content Stream */}
      <div className="flex items-start gap-3 sm:gap-3.5">
        <div className="flex flex-col items-center shrink-0">
          <button
            type="button"
            onClick={() => onOpenAccount(author.id)}
            aria-label={`Open ${author.name} profile`}
            className="rounded-full focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <AvatarImage
              src={author.avatar}
              name={author.name}
              sizeClass={`h-10 w-10 sm:h-11 sm:w-11 shrink-0 ${
                author.isNewsAccount
                  ? 'ring-1 ring-amber-400/50'
                  : 'ring-1 ring-white/[0.12]'
              }`}
            />
          </button>
          {hasExpandedThread && (
            <div className="mt-2 w-[1.5px] flex-1 min-h-[24px] bg-white/[0.1]" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          {/* Header Row: Name · @handle · Day & Time */}
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpenAccount(author.id)}
              className="group min-w-0 flex-1 text-left"
            >
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                <span className="truncate text-[14.5px] sm:text-[15px] font-bold text-[#FAF7F2] group-hover:underline">
                  {author.name}
                </span>
                <span className="truncate text-xs text-[#8C7F73]">{author.handle}</span>
                {author.isNewsAccount && (
                  <>
                    <span aria-hidden="true" className="text-xs text-[#52473E]">·</span>
                    <span className="text-[11px] font-semibold tracking-wide text-amber-400 whitespace-nowrap">
                      Anonymous Wire
                    </span>
                  </>
                )}
              </div>
              <p className="truncate text-[11px] text-[#7A6E63] tabular-nums">
                Day {post.dayNumber} · {post.timestamp} · {formatCompactNumber(author.followers)} followers
              </p>
            </button>

            {post.followerDelta ? (
              <span className="text-[11px] font-bold text-emerald-400 tabular-nums whitespace-nowrap shrink-0">
                +{formatCompactNumber(post.followerDelta)}
              </span>
            ) : null}
          </div>

          {/* Optional Leak Headline */}
          {post.isLeak && post.leakHeadline && (
            <p className="mt-2 text-[14.5px] sm:text-[15px] font-bold tracking-tight text-amber-300">
              {post.leakHeadline}
            </p>
          )}

          {/* Body Text */}
          <p className="mt-1.5 text-[14.5px] sm:text-[15px] leading-[1.55] text-[#EFE8DF] whitespace-pre-line break-words">
            {post.content}
          </p>

          {/* Post Media (X / Instagram Rounded Media Frame) */}
          {post.image && (
            <div className="mt-3 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#080706]">
              <img
                src={post.image}
                alt={post.leakHeadline || `Post by ${author.name}`}
                referrerPolicy="no-referrer"
                className="max-h-80 sm:max-h-[420px] w-full object-cover"
              />
            </div>
          )}

          {/* Action Bar (X / Instagram Minimal Icon Row) */}
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-5 sm:gap-7 -ml-2">
              <button
                type="button"
                onClick={() => onToggleLike(post.id)}
                aria-label={`Like post (${formatCompactNumber(post.likes)})`}
                className={`group inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-colors tabular-nums ${
                  post.isLikedByPlayer
                    ? 'text-rose-400'
                    : 'text-[#8C7F73] hover:bg-rose-500/10 hover:text-rose-400'
                }`}
              >
                <Heart
                  className={`h-[17px] w-[17px] transition-transform group-active:scale-125 ${
                    post.isLikedByPlayer ? 'fill-rose-400' : ''
                  }`}
                />
                <span>{formatCompactNumber(post.likes)}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleComments}
                aria-expanded={visibleComments.length > 0 ? commentsOpen : replyOpen}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-colors tabular-nums ${
                  commentsOpen
                    ? 'text-amber-300'
                    : 'text-[#8C7F73] hover:bg-amber-500/10 hover:text-amber-300'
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
            </div>

            {visibleComments.length > 0 && !commentsOpen && (
              <button
                type="button"
                onClick={() => {
                  setCommentsOpen(true);
                  setReplyOpen(true);
                }}
                className="inline-flex min-h-[32px] items-center rounded-full px-3 text-xs font-semibold text-[#A3968A] transition-colors hover:bg-white/[0.06] hover:text-[#FAF7F2]"
              >
                Reply
              </button>
            )}
          </div>

          {/* Collapsed-by-default Paginated Comment Thread */}
          {commentsOpen && visibleComments.length > 0 && (
            <div className="mt-2.5 space-y-2 border-t border-white/[0.07] pt-3">
              {displayedComments.map((comment) => {
                const cAuthor = resolveAuthor(comment.authorId);
                if (!cAuthor) return null;
                return (
                  <div
                    key={comment.id}
                    className={`rounded-2xl border border-white/[0.07] px-3.5 py-2.5 transition-colors ${
                      comment.replyToHandle
                        ? 'ml-3 sm:ml-6 bg-[#13100E]'
                        : 'bg-[#100D0B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenAccount(cAuthor.id)}
                        className="group flex min-w-0 items-center gap-2 text-left"
                      >
                        <AvatarImage
                          src={cAuthor.avatar}
                          name={cAuthor.name}
                          sizeClass="h-6 w-6 ring-1 ring-white/[0.1] shrink-0"
                        />
                        <span className="truncate text-xs font-bold text-[#FAF7F2] group-hover:underline">
                          {cAuthor.name}
                        </span>
                        <span className="truncate text-[11px] text-[#8C7F73]">
                          {cAuthor.handle}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCommentsOpen(true);
                          setReplyOpen(true);
                          setReplyTargetHandle(cAuthor.handle);
                        }}
                        className="min-h-[28px] rounded-full px-2 text-[11px] font-semibold text-[#8C7F73] hover:bg-white/[0.06] hover:text-[#FAF7F2] shrink-0"
                      >
                        Reply
                      </button>
                    </div>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-[#EFE8DF] break-words">
                      {comment.replyToHandle && (
                        <span className="mr-1.5 font-semibold text-amber-400">
                          {comment.replyToHandle}
                        </span>
                      )}
                      {comment.replyToHandle &&
                      comment.text.toLowerCase().startsWith(comment.replyToHandle.toLowerCase())
                        ? comment.text.slice(comment.replyToHandle.length).trimStart()
                        : comment.text}
                    </p>
                    {comment.image && (
                      <div className="mt-2 overflow-hidden rounded-xl border border-white/[0.09] bg-[#080706]">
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
                  className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:border-amber-400/40 hover:bg-white/[0.06]"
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
                    className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.02] px-3 py-1.5 text-xs font-semibold text-[#8C7F73] hover:text-[#FAF7F2]"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                    <span>Collapse replies</span>
                  </button>
                )
              )}

              {isReplying && (
                <p className="px-1 pt-1 text-[11px] font-medium italic text-amber-300">
                  Cast members are typing replies...
                </p>
              )}
            </div>
          )}

          {!commentsOpen && isReplying && (
            <p className="mt-2 px-1 text-[11px] font-medium italic text-amber-300">
              Cast members are typing replies...
            </p>
          )}

          {/* Player Comment Input with Photo Attachment */}
          {(replyOpen || (commentsOpen && visibleComments.length > 0)) && (
            <form onSubmit={handleReplySubmit} className="mt-3 space-y-2">
              {replyTargetHandle && (
                <div className="flex items-center justify-between rounded-full border border-white/[0.08] bg-[#120F0D] px-3 py-1 text-[11px] text-[#8C7F73]">
                  <span>
                    Replying to <strong className="text-amber-300">{replyTargetHandle}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTargetHandle(undefined)}
                    className="text-[#8C7F73] hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {replyImage && (
                <div className="relative inline-block overflow-hidden rounded-xl border border-amber-500/40 bg-[#080706]">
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
                    className="min-w-0 flex-1 rounded-full border border-white/[0.12] bg-[#080706] px-3 py-1.5 text-xs text-[#FAF7F2] placeholder:text-[#6E6258]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyImageUrl}
                    className="rounded-full bg-amber-400 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-300"
                  >
                    Attach
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowUrlInput(false);
                      setReplyImageError('');
                    }}
                    className="rounded-full border border-white/[0.12] px-2.5 py-1.5 text-xs text-[#8C7F73] hover:text-white"
                  >
                    Close
                  </button>
                </div>
              )}

              {replyImageError && (
                <p className="text-[11px] font-medium text-rose-400">{replyImageError}</p>
              )}

              <div className="flex items-center gap-1.5 sm:gap-2">
                <AvatarImage
                  src={player.avatar}
                  name={player.name}
                  sizeClass="h-8 w-8 ring-1 ring-white/[0.1] shrink-0"
                />
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={
                    replyTargetHandle
                      ? `Replying to ${replyTargetHandle}...`
                      : 'Add your reply or photo to the thread...'
                  }
                  aria-label="Reply to post"
                  className="min-w-0 flex-1 rounded-full border border-white/[0.1] bg-[#120F0D] px-3.5 py-2 text-base sm:text-xs text-[#FAF7F2] placeholder:text-[#6E6258] focus:border-amber-400/70 focus:outline-none"
                />
                <label
                  title="Upload photo to comment"
                  aria-label="Upload photo to comment"
                  className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.04] text-amber-300 hover:border-amber-400/60 hover:bg-white/[0.08]"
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
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.04] text-[#D6C9BA] hover:border-amber-400/60 hover:text-white"
                >
                  <Link2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="submit"
                  disabled={!replyText.trim() && !replyImage}
                  aria-label="Send reply"
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#FAF7F2] px-3.5 text-xs font-bold text-[#080706] hover:bg-amber-300 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Reply</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </article>
  );
}
