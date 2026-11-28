'use client';

import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Send, X } from 'lucide-react';
import type { Character, StoryItem } from '@/lib/types';
import AvatarImage from './AvatarImage';

interface StoryViewerModalProps {
  stories: StoryItem[];
  activeStoryId: string;
  player: Character;
  characters: Character[];
  onClose: () => void;
  onSelectStory: (storyId: string) => void;
  onOpenAccount: (characterId: string) => void;
  onQuickReplyDm: (characterId: string, text: string) => Promise<void>;
}

export default function StoryViewerModal({
  stories,
  activeStoryId,
  player,
  characters,
  onClose,
  onSelectStory,
  onOpenAccount,
  onQuickReplyDm,
}: StoryViewerModalProps) {
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [sentNotice, setSentNotice] = useState('');

  const visibleStories = stories.filter((s) => {
    if (s.authorId === 'player' || s.authorId === player.id) return true;
    const c = characters.find((ch) => ch.id === s.authorId);
    return Boolean(c && !c.isBlocked);
  });

  const idx = visibleStories.findIndex((s) => s.id === activeStoryId);
  const story = visibleStories[idx] ?? visibleStories[0];
  if (!story) return null;

  const author =
    story.authorId === 'player' || story.authorId === player.id
      ? player
      : characters.find((c) => c.id === story.authorId);

  const goPrev = () => {
    if (idx > 0) onSelectStory(visibleStories[idx - 1].id);
  };
  const goNext = () => {
    if (idx < visibleStories.length - 1) onSelectStory(visibleStories[idx + 1].id);
    else onClose();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !author || author.isPlayer) return;
    setSending(true);
    try {
      await onQuickReplyDm(author.id, `[Story Reply: "${story.caption}"] ${replyText.trim()}`);
      setReplyText('');
      setSentNotice('Reply sent to DMs');
      setTimeout(() => setSentNotice(''), 2500);
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Story viewer"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3 sm:p-6 backdrop-blur-sm"
    >
      <div className="relative flex h-full max-h-[740px] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#232634] bg-[#0D0F15] text-white shadow-2xl">
        {/* Progress Bars */}
        <div className="absolute left-0 right-0 top-0 z-20 flex gap-1.5 px-4 pt-3">
          {visibleStories.map((s, sIdx) => (
            <div key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
              <div
                className={`h-full rounded-full bg-white transition-all ${
                  sIdx <= idx ? 'w-full' : 'w-0'
                }`}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="absolute left-0 right-0 top-5 z-20 flex items-center justify-between px-4 py-2">
          {author && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAccount(author.id);
              }}
              className="flex items-center gap-2.5 rounded-lg py-1 pr-2 text-left hover:bg-white/10"
            >
              <AvatarImage src={author.avatar} name={author.name} sizeClass="h-9 w-9 ring-1 ring-white/40" />
              <div>
                <p className="text-sm font-semibold leading-tight text-white">{author.name}</p>
                <p className="text-xs text-slate-300">
                  {author.handle} · {story.timestamp}
                </p>
              </div>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close story viewer"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/75"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Story Media */}
        <div className="relative flex-1 bg-[#09090B]">
          <img
            src={story.image}
            alt={story.caption}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/85" />

          {/* Prev / Next Navigation Buttons */}
          {idx > 0 && (
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous story"
              className="absolute left-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/70"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={goNext}
            aria-label="Next story"
            className="absolute right-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/70"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {/* Caption */}
          <div className="absolute bottom-20 left-5 right-5">
            <p className="text-base font-medium leading-relaxed text-white">{story.caption}</p>
          </div>
        </div>

        {/* Quick DM Reply */}
        {author && !author.isPlayer && !author.isNewsAccount && (
          <form
            onSubmit={handleSend}
            className="relative z-20 flex items-center gap-2 border-t border-white/10 bg-[#09090B] px-4 py-3"
          >
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Reply to ${author.name.split(' ')[0]}...`}
              aria-label="Reply to story via DM"
              className="flex-1 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !replyText.trim()}
              aria-label="Send story reply"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
            {sentNotice && (
              <span className="absolute -top-8 right-4 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white">
                {sentNotice}
              </span>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
