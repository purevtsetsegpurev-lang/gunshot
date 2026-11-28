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

  return (
    <article
      className={`rounded-2xl border p-3.5 sm:p-5 transition-colors ${
        post.isLeak
          ? 'border-amber-500/35 bg-[#161210]'
          : 'border-[#2E2621] bg-[#161210]'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => onOpenAccount(author.id)}
          className="group flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3 text-left"
        >
          <AvatarImage
            src={author.avatar}
            name={author.name}
            sizeClass="h-10 w-10 sm:h-11 sm:w-11 ring-1 ring-[#3D322B] shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-1.5">
              <span className="truncate text-sm font-bold text-[#FAF6F0] group-hover:underline">
                {author.name}
              </span>
              <span className="truncate text-xs text-[#A89B8E]">{author.handle}</span>
              {author.isNewsAccount && (
                <>
                  <span aria-hidden="true" className="text-xs text-[#524339]">·</span>
                  <span className="text-[11px] sm:text-xs font-semibold text-amber-400 whitespace-nowrap">
                    Anonymous Wire
                  </span>
                </>
              )}
            </div>
            <p className="truncate text-[11px] sm:text-xs text-[#A89B8E] tabular-nums">
              Day {post.dayNumber} · {post.timestamp} · {formatCompactNumber(author.followers)} followers
            </p>
          </div>
        </button>

        {post.followerDelta ? (
          <span className="text-[11px] sm:text-xs font-semibold text-emerald-400 tabular-nums whitespace-nowrap shrink-0">
            +{formatCompactNumber(post.followerDelta)}
          </span>
        ) : null}
      </div>

      {/* Optional Leak Headline */}
      {post.isLeak && post.leakHeadline && (
        <p className="mt-2.5 sm:mt-3 text-sm font-bold tracking-tight text-amber-300">
          {post.leakHeadline}
        </p>
      )}

      {/* Body */}
      <p className="mt-2 sm:mt-2.5 text-[14.5px] sm:text-[15px] leading-relaxed text-[#EDE5DA] whitespace-pre-line break-words">
        {post.content}
      </p>

      {/* Post Media */}
      {post.image && (
        <div className="mt-3 overflow-hidden rounded-xl border border-[#2E2621] bg-[#100D0B]">
          <img
            src={post.image}
            alt={post.leakHeadline || `Post by ${author.name}`}
            referrerPolicy="no-referrer"
            className="max-h-80 sm:max-h-96 w-full object-cover"
          />
        </div>
      )}

      {/* Actions */}
      <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-[#201A16] pt-2">
        <div className="flex items-center gap-4 sm:gap-6">
          <button
            type="button"
            onClick={() => onToggleLike(post.id)}
            aria-label={`Like post (${formatCompactNumber(post.likes)})`}
            className={`inline-flex min-h-[44px] items-center gap-1.5 px-1 text-xs font-semibold transition-colors tabular-nums ${
              post.isLikedByPlayer ? 'text-rose-400' : 'text-[#A89B8E] hover:text-[#FAF6F0]'
            }`}
          >
            <Heart className={`h-4 w-4 ${post.isLikedByPlayer ? 'fill-rose-400' : ''}`} />
            <span>{formatCompactNumber(post.likes)}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleComments}
            aria-expanded={visibleComments.length > 0 ? commentsOpen : replyOpen}
            className={`inline-flex min-h-[44px] items-center gap-1.5 px-1 text-xs font-semibold transition-colors tabular-nums ${
              commentsOpen ? 'text-amber-300' : 'text-[#A89B8E] hover:text-[#FAF6F0]'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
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
            className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-xs font-semibold text-amber-300 hover:bg-[#201A16]"
          >
            Reply
          </button>
        )}
      </div>

      {/* Collapsed-by-default Paginated Comment Thread */}
      {commentsOpen && visibleComments.length > 0 && (
        <div className="mt-2 space-y-2 border-t border-[#201A16] pt-3">
          {displayedComments.map((comment) => {
            const cAuthor = resolveAuthor(comment.authorId);
            if (!cAuthor) return null;
            return (
              <div
                key={comment.id}
                className={`rounded-xl border border-[#261F1A] px-3 py-2.5 ${
                  comment.replyToHandle ? 'ml-2.5 sm:ml-6 bg-[#1C1713]' : 'bg-[#161210]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenAccount(cAuthor.id)}
                    className="group flex min-w-0 items-center gap-2 text-left"
                  >
                    <AvatarImage src={cAuthor.avatar} name={cAuthor.name} sizeClass="h-6 w-6 shrink-0" />
                    <span className="truncate text-xs font-bold text-[#FAF6F0] group-hover:underline">
                      {cAuthor.name}
                    </span>
                    <span className="truncate text-[11px] sm:text-xs text-[#A89B8E]">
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
                    className="min-h-[32px] px-1.5 text-[11px] font-semibold text-[#A89B8E] hover:text-[#FAF6F0] shrink-0"
                  >
                    Reply
                  </button>
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-[#EDE5DA] break-words">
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
                  <div className="mt-2 overflow-hidden rounded-lg border border-[#2E2621] bg-[#100D0B]">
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
              className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#2E2621] bg-[#1C1713] px-3 py-2 text-xs font-semibold text-amber-300 transition-colors hover:border-amber-400/50 hover:bg-[#261F1A]"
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
                className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#261F1A] bg-[#100D0B] px-3 py-1.5 text-xs font-semibold text-[#A89B8E] hover:text-[#FAF6F0]"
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
            <div className="flex items-center justify-between rounded-lg border border-[#2E2621] bg-[#100D0B] px-2.5 py-1 text-[11px] text-[#A89B8E]">
              <span>
                Replying to <strong className="text-amber-300">{replyTargetHandle}</strong>
              </span>
              <button
                type="button"
                onClick={() => setReplyTargetHandle(undefined)}
                className="text-[#A89B8E] hover:text-white"
              >
                Cancel
              </button>
            </div>
          )}

          {replyImage && (
            <div className="relative inline-block overflow-hidden rounded-xl border border-amber-500/40 bg-[#100D0B]">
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
                className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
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
                className="min-w-0 flex-1 rounded-lg border border-[#3D322B] bg-[#100D0B] px-2.5 py-1.5 text-xs text-[#FAF6F0] placeholder:text-[#786B5E]"
              />
              <button
                type="button"
                onClick={handleApplyImageUrl}
                className="rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400"
              >
                Attach
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUrlInput(false);
                  setReplyImageError('');
                }}
                className="rounded-lg border border-[#3D322B] px-2 py-1.5 text-xs text-[#A89B8E] hover:text-white"
              >
                Close
              </button>
            </div>
          )}

          {replyImageError && (
            <p className="text-[11px] font-medium text-rose-400">{replyImageError}</p>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2">
            <AvatarImage src={player.avatar} name={player.name} sizeClass="h-8 w-8 shrink-0" />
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
              className="min-w-0 flex-1 rounded-xl border border-[#3D322B] bg-[#100D0B] px-3 py-2 text-base sm:text-xs text-[#FAF6F0] placeholder:text-[#786B5E] focus:border-amber-400 focus:outline-none"
            />
            <label
              title="Upload photo to comment"
              aria-label="Upload photo to comment"
              className="inline-flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#3D322B] bg-[#201A16] text-amber-300 hover:border-amber-400 hover:bg-[#261F1A]"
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
              className="inline-flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border border-[#3D322B] bg-[#201A16] text-[#D6C9BA] hover:border-amber-400 hover:text-white"
            >
              <Link2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="submit"
              disabled={!replyText.trim() && !replyImage}
              aria-label="Send reply"
              className="inline-flex h-10 sm:h-9 shrink-0 items-center gap-1 rounded-xl bg-white px-3.5 text-xs font-bold text-zinc-950 hover:bg-zinc-200 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Reply</span>
            </button>
          </div>
        </form>
      )}
    </article>
  );
}
