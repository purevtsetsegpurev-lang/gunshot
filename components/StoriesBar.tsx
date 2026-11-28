'use client';

import React from 'react';
import { Plus } from 'lucide-react';
import type { Character, StoryItem } from '@/lib/types';
import AvatarImage from './AvatarImage';

interface StoriesBarProps {
  player: Character;
  stories: StoryItem[];
  characters: Character[];
  onOpenStory: (storyId: string) => void;
  onOpenShareStory: () => void;
}

export default function StoriesBar({
  player,
  stories,
  characters,
  onOpenStory,
  onOpenShareStory,
}: StoriesBarProps) {
  const resolveAuthor = (authorId: string): Character | undefined => {
    if (authorId === 'player' || authorId === player.id) return player;
    return characters.find((c) => c.id === authorId);
  };

  return (
    <section
      aria-label="Stories"
      className="border-b border-white/[0.08] bg-[#0B0908] px-3.5 py-3.5 sm:px-5 sm:py-4"
    >
      <div className="no-scrollbar flex items-center gap-3.5 sm:gap-4.5 overflow-x-auto">
        {/* Share Story Trigger (Instagram Web style) */}
        <button
          type="button"
          onClick={onOpenShareStory}
          className="group flex w-16 shrink-0 flex-col items-center gap-1.5 text-center"
        >
          <span className="relative flex h-[60px] w-[60px] items-center justify-center rounded-full p-[2px] ring-1 ring-white/[0.12] transition-transform duration-150 group-hover:scale-[1.03] group-hover:ring-amber-400/60">
            <span className="flex h-full w-full items-center justify-center rounded-full bg-[#080706] p-[2px]">
              <AvatarImage
                src={player.avatar}
                name={player.name}
                sizeClass="h-full w-full opacity-95"
              />
            </span>
            <span className="absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-zinc-950 ring-2 ring-[#0B0908] shadow-sm">
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            </span>
          </span>
          <span className="w-full truncate text-[11px] font-medium tracking-tight text-[#A3968A] group-hover:text-[#FAF7F2]">
            Your Story
          </span>
        </button>

        {/* Active Stories with Instagram multi-stop warm gradient rings */}
        {stories.map((story) => {
          const author = resolveAuthor(story.authorId);
          if (!author || author.isBlocked) return null;
          const unseen = !story.viewedByPlayer;
          return (
            <button
              key={story.id}
              type="button"
              onClick={() => onOpenStory(story.id)}
              className="group flex w-16 shrink-0 flex-col items-center gap-1.5 text-center"
            >
              <span
                className={`flex h-[60px] w-[60px] items-center justify-center rounded-full p-[2.25px] transition-transform duration-150 group-hover:scale-[1.04] ${
                  unseen
                    ? 'bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-500 shadow-[0_0_16px_rgba(245,158,11,0.18)]'
                    : 'bg-white/[0.14]'
                }`}
              >
                <span className="flex h-full w-full items-center justify-center rounded-full bg-[#080706] p-[2.5px]">
                  <AvatarImage
                    src={author.avatar}
                    name={author.name}
                    sizeClass="h-full w-full"
                  />
                </span>
              </span>
              <span
                className={`w-full truncate text-[11px] tracking-tight ${
                  unseen ? 'font-semibold text-[#FAF7F2]' : 'font-medium text-[#8C7F73]'
                }`}
              >
                {author.isPlayer ? 'You' : author.name.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
