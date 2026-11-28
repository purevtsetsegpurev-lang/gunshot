'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Heart, MessageSquare, Send } from 'lucide-react';
import type { Character, FeedPost } from '@/lib/types';
import {
  DEFAULT_COMMENT_BATCH_SIZE,
  formatCompactNumber,
  getCommentThreadSlice,
} from '@/lib/game-rules';
import AvatarImage from './AvatarImage';

interface FeedPostCardProps {
  post: FeedPost;
  player: Character;
  characters: Character[];
  onToggleLike: (postId: string) => void;
  onReplyToPost: (postId: string, text: string, replyToHandle?: string) => void;
  onOpenAccount: (characterId: string) => void;
}

export default function FeedPostCard({
  post,
  player,
  characters,
  onToggleLike,
  onReplyToPost,
  onOpenAccount,
}: FeedPostCardProps) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(DEFAULT_COMMENT_BATCH_SIZE);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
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

  const handleReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    onReplyToPost(post.id, replyText.trim(), replyTargetHandle);
    setReplyText('');
    setReplyTargetHandle(undefined);
    setCommentsOpen(true);
    setVisibleLimit((prev) => Math.max(prev, visibleComments.length + 10));
  };

  return (
    <article
      className={`rounded-2xl border p-3.5 sm:p-5 transition-colors ${
        post.isLeak
          ? 'border-amber-500/35 bg-[#14151D]'
          : 'border-[#232634] bg-[#12141C]'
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
            sizeClass="h-10 w-10 sm:h-11 sm:w-11 ring-1 ring-[#2A2E3F] shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-1.5">
              <span className="truncate text-sm font-bold text-[#F8FAFC] group-hover:underline">
                {author.name}
              </span>
              <span className="truncate text-xs text-[#94A3B8]">{author.handle}</span>
              {author.isNewsAccount && (
                <>
                  <span aria-hidden="true" className="text-xs text-[#475569]">·</span>
                  <span className="text-[11px] sm:text-xs font-semibold text-amber-400 whitespace-nowrap">
                    Anonymous Wire
                  </span>
                </>
              )}
            </div>
            <p className="truncate text-[11px] sm:text-xs text-[#94A3B8] tabular-nums">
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
      <p className="mt-2 sm:mt-2.5 text-[14.5px] sm:text-[15px] leading-relaxed text-[#E2E8F0] whitespace-pre-line break-words">
        {post.content}
      </p>

      {/* Post Media */}
      {post.image && (
        <div className="mt-3 overflow-hidden rounded-xl border border-[#232634] bg-[#0D0F15]">
          <img
            src={post.image}
            alt={post.leakHeadline || `Post by ${author.name}`}
            referrerPolicy="no-referrer"
            className="max-h-80 sm:max-h-96 w-full object-cover"
          />
        </div>
      )}

      {/* Actions */}
      <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-[#1D202C] pt-2">
        <div className="flex items-center gap-4 sm:gap-6">
          <button
            type="button"
            onClick={() => onToggleLike(post.id)}
            aria-label={`Like post (${formatCompactNumber(post.likes)})`}
            className={`inline-flex min-h-[44px] items-center gap-1.5 px-1 text-xs font-semibold transition-colors tabular-nums ${
              post.isLikedByPlayer ? 'text-rose-400' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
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
              commentsOpen ? 'text-indigo-300' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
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
            className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-xs font-semibold text-indigo-300 hover:bg-[#1A1E2E]"
          >
            Reply
          </button>
        )}
      </div>

      {/* Collapsed-by-default Paginated Comment Thread */}
      {commentsOpen && visibleComments.length > 0 && (
        <div className="mt-2 space-y-2 border-t border-[#1D202C] pt-3">
          {displayedComments.map((comment) => {
            const cAuthor = resolveAuthor(comment.authorId);
            if (!cAuthor) return null;
            return (
              <div
                key={comment.id}
                className={`rounded-xl border border-[#202432] px-3 py-2.5 ${
                  comment.replyToHandle ? 'ml-2.5 sm:ml-6 bg-[#161924]' : 'bg-[#0E1017]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenAccount(cAuthor.id)}
                    className="group flex min-w-0 items-center gap-2 text-left"
                  >
                    <AvatarImage src={cAuthor.avatar} name={cAuthor.name} sizeClass="h-6 w-6 shrink-0" />
                    <span className="truncate text-xs font-bold text-[#F8FAFC] group-hover:underline">
                      {cAuthor.name}
                    </span>
                    <span className="truncate text-[11px] sm:text-xs text-[#94A3B8]">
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
                    className="min-h-[32px] px-1.5 text-[11px] font-semibold text-[#94A3B8] hover:text-[#F8FAFC] shrink-0"
                  >
                    Reply
                  </button>
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-[#E2E8F0] break-words">
                  {comment.replyToHandle && (
                    <span className="mr-1.5 font-semibold text-indigo-400">
                      {comment.replyToHandle}
                    </span>
                  )}
                  {comment.replyToHandle &&
                  comment.text.toLowerCase().startsWith(comment.replyToHandle.toLowerCase())
                    ? comment.text.slice(comment.replyToHandle.length).trimStart()
                    : comment.text}
                </p>
              </div>
            );
          })}

          {remainingCount > 0 ? (
            <button
              type="button"
              onClick={() => setVisibleLimit((prev) => prev + DEFAULT_COMMENT_BATCH_SIZE)}
              className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#252A3A] bg-[#161924] px-3 py-2 text-xs font-semibold text-indigo-300 transition-colors hover:border-indigo-400/50 hover:bg-[#1B2030]"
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
                className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#202432] bg-[#0D0F15] px-3 py-1.5 text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Collapse replies</span>
              </button>
            )
          )}
        </div>
      )}

      {/* Player Comment Input */}
      {(replyOpen || (commentsOpen && visibleComments.length > 0)) && (
        <form onSubmit={handleReplySubmit} className="mt-3 flex items-center gap-2">
          <AvatarImage src={player.avatar} name={player.name} sizeClass="h-8 w-8 shrink-0" />
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder={
              replyTargetHandle
                ? `Replying to ${replyTargetHandle}...`
                : 'Add your reply to the thread...'
            }
            aria-label="Reply to post"
            className="min-w-0 flex-1 rounded-xl border border-[#2A2E3F] bg-[#0D0F15] px-3 py-2 text-base sm:text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-indigo-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!replyText.trim()}
            aria-label="Send reply"
            className="inline-flex h-10 sm:h-9 shrink-0 items-center gap-1 rounded-xl bg-white px-3.5 text-xs font-bold text-zinc-950 hover:bg-zinc-200 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Reply</span>
          </button>
        </form>
      )}
    </article>
  );
}
