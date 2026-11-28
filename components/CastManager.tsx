'use client';

import React, { useState } from 'react';
import {
  ArrowRightLeft,
  BadgeCheck,
  RotateCcw,
  Search,
  SlidersHorizontal,
  UserPlus,
} from 'lucide-react';
import type { Character, GameMode } from '@/lib/types';
import { formatCompactNumber, getDynamicEmoji, getRelationshipTierInfo } from '@/lib/game-rules';
import AvatarImage from './AvatarImage';

interface CastManagerProps {
  player: Character;
  characters: Character[];
  gameMode: GameMode;
  universeName: string;
  onOpenAccount: (characterId: string) => void;
  onOpenNewCharacter: () => void;
  onSwitchGameMode: (mode: GameMode) => void;
  onReturnToStart: () => void;
  profilesCount?: number;
  onOpenProfiles?: () => void;
}

export default function CastManager({
  player,
  characters,
  gameMode,
  universeName,
  onOpenAccount,
  onOpenNewCharacter,
  onSwitchGameMode,
  onReturnToStart,
  profilesCount = 1,
  onOpenProfiles,
}: CastManagerProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'cast' | 'news' | 'blocked'>('all');

  const blockedCount = characters.filter((c) => c.isBlocked).length;

  const filtered = characters.filter((c) => {
    if (filter === 'cast' && c.isNewsAccount) return false;
    if (filter === 'news' && !c.isNewsAccount) return false;
    if (filter === 'blocked' && !c.isBlocked) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.handle.toLowerCase().includes(q) ||
      c.role.toLowerCase().includes(q) ||
      (c.faction ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Career & Game Mode Settings */}
      <section className="rounded-3xl border border-white/[0.1] bg-[#09090B] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <span className="inline-flex rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 p-[2px]">
              <span className="rounded-full bg-black p-[2px]">
                <AvatarImage
                  src={player.avatar}
                  name={player.name}
                  sizeClass="h-13 w-13"
                />
              </span>
            </span>
            <div>
              <h2 className="flex items-center gap-1.5 text-lg font-extrabold text-white">
                <span>Career &amp; Universe Settings</span>
                <BadgeCheck className="h-4 w-4 fill-[#1D9BF0] text-black" />
              </h2>
              <p className="text-xs text-zinc-400">
                {universeName} · Playing as {player.name} ({player.handle})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenProfiles && (
              <button
                type="button"
                onClick={onOpenProfiles}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-sky-400/50 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/25 tabular-nums"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span>Switch Profile ({profilesCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAccount(player.id)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/[0.14] bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
              <span>Edit Player Profile</span>
            </button>
            <button
              type="button"
              onClick={onReturnToStart}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/[0.14] bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Switch Universe / Start Screen</span>
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-white/[0.08] pt-5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onSwitchGameMode('goal')}
            className={`rounded-2xl border p-4 text-left transition-all ${
              gameMode === 'goal'
                ? 'border-sky-400 bg-zinc-900 text-white ring-1 ring-sky-400/40'
                : 'border-white/[0.09] bg-black text-zinc-300 hover:border-white/[0.2]'
            }`}
          >
            <p className="text-sm font-bold text-white">Goal / Story Mode</p>
            <p className="mt-1 text-xs text-zinc-400">
              Play through sequential multi-act chapters and unlock 4 milestone quests per Act.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSwitchGameMode('sandbox')}
            className={`rounded-2xl border p-4 text-left transition-all ${
              gameMode === 'sandbox'
                ? 'border-sky-400 bg-zinc-900 text-white ring-1 ring-sky-400/40'
                : 'border-white/[0.09] bg-black text-zinc-300 hover:border-white/[0.2]'
            }`}
          >
            <p className="text-sm font-bold text-white">Free Sandbox Mode</p>
            <p className="mt-1 text-xs text-zinc-400">
              Open-ended social simulation, unlimited drama, custom characters, and zero win/loss limits.
            </p>
          </button>
        </div>
      </section>

      {/* Cast Directory */}
      <section className="rounded-3xl border border-white/[0.1] bg-[#09090B] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-white">
              Universe Cast ({characters.length})
            </h2>
            <p className="text-xs text-zinc-400">
              Click any character to open their Account Page, adjust DM intensity, change portraits, or edit AI personality.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenNewCharacter}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-black hover:bg-zinc-200 whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-4 w-4" />
            <span>New Character</span>
          </button>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, @handle, role, or faction..."
              aria-label="Search cast"
              className="w-full rounded-full border border-white/[0.12] bg-black py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="no-scrollbar flex w-full sm:w-auto overflow-x-auto rounded-full bg-zinc-900 p-1 border border-white/[0.08]">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'cast', label: 'Characters' },
                { id: 'news', label: 'News Wires' },
                { id: 'blocked', label: `Blocked (${blockedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`flex-1 sm:flex-initial rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  filter === tab.id ? 'bg-white text-black shadow-sm' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Cast Grid */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((char) => {
            const tier = getRelationshipTierInfo(char.relationshipScore);
            return (
              <button
                key={char.id}
                type="button"
                onClick={() => onOpenAccount(char.id)}
                className="flex items-start gap-3.5 rounded-2xl border border-white/[0.09] bg-black p-4 text-left transition-all hover:border-sky-400/60 hover:bg-zinc-950"
              >
                <AvatarImage
                  src={char.avatar}
                  name={char.name}
                  sizeClass="h-12 w-12 ring-1 ring-white/[0.16]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1 truncate text-sm font-bold text-white">
                      <span className="truncate">
                        {char.name}
                        {char.isBlocked ? ' · Blocked' : ''}
                      </span>
                      <BadgeCheck
                        className={`h-4 w-4 shrink-0 ${
                          char.isNewsAccount
                            ? 'fill-amber-400 text-black'
                            : 'fill-[#1D9BF0] text-black'
                        }`}
                      />
                    </p>
                    <span className="text-xs font-semibold text-zinc-400 tabular-nums shrink-0">
                      {formatCompactNumber(char.followers)} followers
                    </span>
                  </div>
                  <p className="truncate text-xs text-zinc-500">
                    {char.handle} · {char.role}
                  </p>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-300">
                    {char.bio}
                  </p>
                  {!char.isNewsAccount && (
                    <p
                      className={`mt-2 text-[11px] font-semibold tabular-nums ${
                        char.isBlocked ? 'text-rose-400' : 'text-sky-400'
                      }`}
                    >
                      {char.isBlocked
                        ? '🚫 Blocked · Click to unblock'
                        : `${getDynamicEmoji(char.specialDynamic)} ${char.specialDynamic} · 🤝 Friendship ${tier.friendshipPercent}% (${tier.tierLabel}) · DM: ${char.dmFrequency}`}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
