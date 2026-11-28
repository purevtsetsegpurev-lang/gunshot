'use client';

import React from 'react';
import { Bell, BookOpen, Clapperboard, Flame, Key, MessageCircle, Users } from 'lucide-react';
import type { Character } from '@/lib/types';
import AvatarImage from './AvatarImage';

export type ActiveTab = 'feed' | 'dms' | 'activities' | 'alerts' | 'story' | 'cast';

interface TopNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  player: Character;
  onOpenPlayerProfile: () => void;
  onNextDay: () => void;
  isAdvancingDay: boolean;
  unreadDmCount: number;
  unreadAlertsCount: number;
  activitiesCount: number;
  dayNumber: number;
  onOpenSettings: () => void;
}

export default function TopNav({
  activeTab,
  onSelectTab,
  player,
  onOpenPlayerProfile,
  onNextDay,
  isAdvancingDay,
  unreadDmCount,
  unreadAlertsCount,
  activitiesCount,
  dayNumber,
  onOpenSettings,
}: TopNavProps) {
  const navItems: Array<{ id: ActiveTab; label: string; badge?: number }> = [
    { id: 'feed', label: 'Feed' },
    { id: 'dms', label: 'DMs', badge: unreadDmCount > 0 ? unreadDmCount : undefined },
    { id: 'activities', label: 'Activities', badge: activitiesCount > 0 ? activitiesCount : undefined },
    { id: 'alerts', label: 'Alerts', badge: unreadAlertsCount > 0 ? unreadAlertsCount : undefined },
    { id: 'story', label: 'Story' },
    { id: 'cast', label: 'Cast' },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#232634] bg-[#09090B]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('feed')}
            className="text-left text-base sm:text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
          >
            STATUS: PULSE
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-6">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-[#F8FAFC] underline decoration-indigo-400 decoration-2 underline-offset-8'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {item.label}
                  {item.badge !== undefined && (
                    <span
                      className={`ml-1.5 text-xs font-bold tabular-nums ${
                        item.id === 'alerts' || item.id === 'dms'
                          ? 'text-indigo-400'
                          : 'text-[#94A3B8]'
                      }`}
                    >
                      ({item.badge})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Clickable Player Avatar + Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              title="API Key Settings"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#141721] text-[#94A3B8] transition-colors hover:bg-[#1E2235] hover:text-[#F8FAFC]"
            >
              <Key className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onOpenPlayerProfile}
              aria-label={`Open ${player.name} account profile`}
              title="Your Account Page"
              className="flex min-h-[40px] items-center gap-2 rounded-xl px-2 py-1 text-left transition-colors hover:bg-[#181B26] whitespace-nowrap shrink-0"
            >
              <AvatarImage
                src={player.avatar}
                name={player.name}
                sizeClass="h-8 w-8 ring-1 ring-[#2E3348]"
              />
              <span className="hidden sm:inline text-sm font-semibold text-[#F8FAFC] max-w-[120px] truncate">
                {player.name}
              </span>
            </button>

            <button
              type="button"
              onClick={onNextDay}
              disabled={isAdvancingDay}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white px-3.5 sm:px-4 py-2 text-xs font-bold text-zinc-950 transition-colors hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap shrink-0 tabular-nums"
            >
              <span>{isAdvancingDay ? 'Advancing...' : `Next Day (${dayNumber + 1})`}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Thumb-Zone Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-6 items-center border-t border-[#232634] bg-[#09090B]/95 backdrop-blur-md lg:hidden"
      >
        <button
          type="button"
          onClick={() => onSelectTab('feed')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'feed' ? 'text-[#F8FAFC]' : 'text-[#94A3B8]'
          }`}
        >
          <Flame className={`h-4 w-4 ${activeTab === 'feed' ? 'text-indigo-400' : ''}`} />
          <span>Feed</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('dms')}
          className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'dms' ? 'text-[#F8FAFC]' : 'text-[#94A3B8]'
          }`}
        >
          <MessageCircle className={`h-4 w-4 ${activeTab === 'dms' ? 'text-indigo-400' : ''}`} />
          <span>DMs{unreadDmCount > 0 ? ` (${unreadDmCount})` : ''}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('activities')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'activities' ? 'text-[#F8FAFC]' : 'text-[#94A3B8]'
          }`}
        >
          <Clapperboard className={`h-4 w-4 ${activeTab === 'activities' ? 'text-indigo-400' : ''}`} />
          <span>Acts</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('alerts')}
          className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'alerts' ? 'text-[#F8FAFC]' : 'text-[#94A3B8]'
          }`}
        >
          <Bell className={`h-4 w-4 ${activeTab === 'alerts' ? 'text-indigo-400' : ''}`} />
          <span>Alerts{unreadAlertsCount > 0 ? ` (${unreadAlertsCount})` : ''}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('story')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'story' ? 'text-[#F8FAFC]' : 'text-[#94A3B8]'
          }`}
        >
          <BookOpen className={`h-4 w-4 ${activeTab === 'story' ? 'text-indigo-400' : ''}`} />
          <span>Story</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('cast')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'cast' ? 'text-[#F8FAFC]' : 'text-[#94A3B8]'
          }`}
        >
          <Users className={`h-4 w-4 ${activeTab === 'cast' ? 'text-indigo-400' : ''}`} />
          <span>Cast</span>
        </button>
      </nav>
    </>
  );
}
