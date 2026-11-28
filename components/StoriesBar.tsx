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
      className="rounded-2xl border border-[#2E2621] bg-[#161210] px-3 py-3 sm:px-4 sm:py-3.5"
    >
      <div className="no-scrollbar flex items-center gap-3 sm:gap-4 overflow-x-auto">
        {/* Share Story Trigger */}
        <button
          type="button"
          onClick={onOpenShareStory}
          className="group flex w-16 shrink-0 flex-col items-center gap-1.5 text-center"
        >
          <span className="relative flex h-14 w-14 items-center justify-center rounded-full border border-dashed border-[#3D322B] bg-[#201A16] transition-colors group-hover:border-amber-400">
            <AvatarImage
              src={player.avatar}
              name={player.name}
              sizeClass="h-12 w-12 opacity-90"
            />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-zinc-950 ring-2 ring-[#161210]">
              <Plus className="h-3.5 w-3.5" />
            </span>
          </span>
          <span className="w-full truncate text-xs font-medium text-[#D6C9BA]">
            Your Story
          </span>
        </button>

        {/* Active Stories */}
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
                className={`flex h-14 w-14 items-center justify-center rounded-full p-[2.5px] transition-transform group-hover:scale-[1.03] ${
                  unseen
                    ? 'bg-gradient-to-tr from-amber-400 via-rose-500 to-amber-500'
                    : 'bg-[#3D322B]'
                }`}
              >
                <span className="flex h-full w-full items-center justify-center rounded-full bg-[#161210] p-[2px]">
                  <AvatarImage
                    src={author.avatar}
                    name={author.name}
                    sizeClass="h-full w-full"
                  />
                </span>
              </span>
              <span className="w-full truncate text-xs font-medium text-[#D6C9BA]">
                {author.isPlayer ? 'You' : author.name.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
