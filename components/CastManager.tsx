'use client';

import React, { useState } from 'react';
import { ArrowRightLeft, RotateCcw, Search, SlidersHorizontal, UserPlus } from 'lucide-react';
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
      <section className="rounded-2xl border border-[#232634] bg-[#12141C] p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <AvatarImage
              src={player.avatar}
              name={player.name}
              sizeClass="h-14 w-14 ring-1 ring-[#2A2E3F]"
            />
            <div>
              <h2 className="text-lg font-bold text-[#F8FAFC]">Career & Universe Settings</h2>
              <p className="text-xs text-[#94A3B8]">
                {universeName} · Playing as {player.name} ({player.handle})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenProfiles && (
              <button
                type="button"
                onClick={onOpenProfiles}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-400/50 bg-indigo-500/15 px-3.5 py-2 text-xs font-bold text-indigo-200 hover:bg-indigo-500/25 tabular-nums"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span>Switch Profile ({profilesCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAccount(player.id)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#2A2E3F] bg-[#181B26] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#3D435C]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Edit Player Profile</span>
            </button>
            <button
              type="button"
              onClick={onReturnToStart}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#2A2E3F] bg-[#181B26] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#3D435C]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Switch Universe / Start Screen</span>
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#232634] pt-5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onSwitchGameMode('goal')}
            className={`rounded-xl border p-4 text-left transition-colors ${
              gameMode === 'goal'
                ? 'border-indigo-400 bg-[#1B1F30] text-[#F8FAFC]'
                : 'border-[#232634] bg-[#0D0F15] text-[#CBD5E1] hover:border-[#3D435C]'
            }`}
          >
            <p className="text-sm font-bold">Goal / Story Mode</p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Play through sequential multi-act chapters and unlock 4 milestone quests per Act.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSwitchGameMode('sandbox')}
            className={`rounded-xl border p-4 text-left transition-colors ${
              gameMode === 'sandbox'
                ? 'border-indigo-400 bg-[#1B1F30] text-[#F8FAFC]'
                : 'border-[#232634] bg-[#0D0F15] text-[#CBD5E1] hover:border-[#3D435C]'
            }`}
          >
            <p className="text-sm font-bold">Free Sandbox Mode</p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Open-ended social simulation, unlimited drama, custom characters, and zero win/loss limits.
            </p>
          </button>
        </div>
      </section>

      {/* Cast Directory */}
      <section className="rounded-2xl border border-[#232634] bg-[#12141C] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#F8FAFC]">
              Universe Cast ({characters.length})
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Click any character to open their Account Page, adjust DM intensity, change portraits, or edit AI personality.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenNewCharacter}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-4 w-4" />
            <span>New Character</span>
          </button>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, @handle, role, or faction..."
              aria-label="Search cast"
              className="w-full rounded-xl border border-[#2A2E3F] bg-[#0D0F15] py-2.5 pl-10 pr-4 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-indigo-400 focus:outline-none"
            />
          </div>

          <div className="no-scrollbar flex w-full sm:w-auto overflow-x-auto rounded-xl bg-[#181B26] p-1">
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
                className={`flex-1 sm:flex-initial rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  filter === tab.id ? 'bg-white text-zinc-950 shadow-sm' : 'text-[#94A3B8]'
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
                className="flex items-start gap-3.5 rounded-xl border border-[#232634] bg-[#0D0F15] p-4 text-left transition-colors hover:border-indigo-400/70 hover:bg-[#161924]"
              >
                <AvatarImage
                  src={char.avatar}
                  name={char.name}
                  sizeClass="h-12 w-12 ring-1 ring-[#2A2E3F]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-bold text-[#F8FAFC]">
                      {char.name}
                      {char.isBlocked ? ' · Blocked' : ''}
                    </p>
                    <span className="text-xs font-semibold text-[#94A3B8] tabular-nums shrink-0">
                      {formatCompactNumber(char.followers)} followers
                    </span>
                  </div>
                  <p className="truncate text-xs text-[#94A3B8]">
                    {char.handle} · {char.role}
                  </p>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#CBD5E1]">
                    {char.bio}
                  </p>
                  {!char.isNewsAccount && (
                    <p
                      className={`mt-2 text-[11px] font-semibold tabular-nums ${
                        char.isBlocked ? 'text-rose-400' : 'text-indigo-300'
                      }`}
                    >
                      {char.isBlocked
                        ? '🚫 Blocked · Click to unblock'
                        : `${getDynamicEmoji(char.specialDynamic)} ${char.specialDynamic} · ${tier.emoji} ${tier.tierLabel} (${tier.score >= 0 ? `+${tier.score}` : tier.score}) · DM: ${char.dmFrequency}`}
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
