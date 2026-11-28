'use client';

import React, { useState } from 'react';
import { Heart, MessageSquare, Send } from 'lucide-react';
import type { Character, FeedPost } from '@/lib/types';
import { formatCompactNumber } from '@/lib/game-rules';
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

  const handleReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    onReplyToPost(post.id, replyText.trim(), replyTargetHandle);
    setReplyText('');
    setReplyTargetHandle(undefined);
  };

  return (
    <article
      className={`rounded-2xl border p-5 transition-colors ${
        post.isLeak
          ? 'border-amber-500/35 bg-[#14151D]'
          : 'border-[#232634] bg-[#12141C]'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onOpenAccount(author.id)}
          className="group flex items-center gap-3 text-left"
        >
          <AvatarImage
            src={author.avatar}
            name={author.name}
            sizeClass="h-11 w-11 ring-1 ring-[#2A2E3F]"
          />
          <div>
            <div className="flex flex-wrap items-center gap-x-1.5">
              <span className="text-sm font-bold text-[#F8FAFC] group-hover:underline">
                {author.name}
              </span>
              <span className="text-xs text-[#94A3B8]">{author.handle}</span>
              {author.isNewsAccount && (
                <>
                  <span aria-hidden="true" className="text-xs text-[#475569]">·</span>
                  <span className="text-xs font-semibold text-amber-400">Anonymous Wire</span>
                </>
              )}
            </div>
            <p className="text-xs text-[#94A3B8] tabular-nums">
              Day {post.dayNumber} · {post.timestamp} · {formatCompactNumber(author.followers)} followers
            </p>
          </div>
        </button>

        {post.followerDelta ? (
          <span className="text-xs font-semibold text-emerald-400 tabular-nums whitespace-nowrap">
            +{formatCompactNumber(post.followerDelta)} followers
          </span>
        ) : null}
      </div>

      {/* Optional Leak Headline */}
      {post.isLeak && post.leakHeadline && (
        <p className="mt-3 text-sm font-bold tracking-tight text-amber-300">
          {post.leakHeadline}
        </p>
      )}

      {/* Body */}
      <p className="mt-2.5 text-[15px] leading-relaxed text-[#E2E8F0] whitespace-pre-line">
        {post.content}
      </p>

      {/* Post Media */}
      {post.image && (
        <div className="mt-3.5 overflow-hidden rounded-xl border border-[#232634] bg-[#0D0F15]">
          <img
            src={post.image}
            alt={post.leakHeadline || `Post by ${author.name}`}
            referrerPolicy="no-referrer"
            className="max-h-96 w-full object-cover"
          />
        </div>
      )}

      {/* Actions */}
      <div className="mt-4 flex items-center gap-6 border-t border-[#1D202C] pt-3">
        <button
          type="button"
          onClick={() => onToggleLike(post.id)}
          className={`inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold transition-colors tabular-nums ${
            post.isLikedByPlayer ? 'text-rose-400' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
          }`}
        >
          <Heart className={`h-4 w-4 ${post.isLikedByPlayer ? 'fill-rose-400' : ''}`} />
          <span>{formatCompactNumber(post.likes)}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setReplyOpen((v) => !v);
            setReplyTargetHandle(undefined);
          }}
          className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] tabular-nums"
        >
          <MessageSquare className="h-4 w-4" />
          <span>{visibleComments.length} replies</span>
        </button>
      </div>

      {/* Swarming Comment Thread */}
      {visibleComments.length > 0 && (
        <div className="mt-3 space-y-2.5 border-t border-[#1D202C] pt-3.5">
          {visibleComments.map((comment) => {
            const cAuthor = resolveAuthor(comment.authorId);
            if (!cAuthor) return null;
            return (
              <div
                key={comment.id}
                className={`rounded-xl border border-[#202432] px-3.5 py-2.5 ${
                  comment.replyToHandle ? 'ml-4 sm:ml-7 bg-[#161924]' : 'bg-[#0E1017]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenAccount(cAuthor.id)}
                    className="group flex items-center gap-2 text-left"
                  >
                    <AvatarImage src={cAuthor.avatar} name={cAuthor.name} sizeClass="h-6 w-6" />
                    <span className="text-xs font-bold text-[#F8FAFC] group-hover:underline">
                      {cAuthor.name}
                    </span>
                    <span className="text-xs text-[#94A3B8]">{cAuthor.handle}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyOpen(true);
                      setReplyTargetHandle(cAuthor.handle);
                    }}
                    className="text-[11px] font-semibold text-[#94A3B8] hover:text-[#F8FAFC]"
                  >
                    Reply
                  </button>
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#E2E8F0]">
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
        </div>
      )}

      {/* Player Comment Input */}
      {replyOpen && (
        <form onSubmit={handleReplySubmit} className="mt-3 flex items-center gap-2">
          <AvatarImage src={player.avatar} name={player.name} sizeClass="h-8 w-8" />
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
            className="flex-1 rounded-xl border border-[#2A2E3F] bg-[#0D0F15] px-3.5 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-indigo-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!replyText.trim()}
            aria-label="Send reply"
            className="inline-flex h-9 items-center gap-1 rounded-xl bg-white px-3.5 text-xs font-bold text-zinc-950 hover:bg-zinc-200 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Reply</span>
          </button>
        </form>
      )}
    </article>
  );
}
