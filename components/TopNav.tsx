'use client';

import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Bell,
  BookOpen,
  CheckCircle2,
  Clapperboard,
  Cloud,
  Flame,
  Key,
  LogOut,
  MessageCircle,
  RefreshCw,
  Users,
} from 'lucide-react';
import type { Character } from '@/lib/types';
import type { DriveSyncStatus, GoogleUserProfile } from '@/lib/google-drive-sync';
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
  profilesCount?: number;
  onOpenProfiles?: () => void;
  googleUser?: GoogleUserProfile | null;
  googleClientId?: string;
  driveSyncStatus?: DriveSyncStatus;
  onSyncNow?: () => void;
  onReconnectDrive?: () => void;
  onSignOutGoogle?: () => void;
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
  profilesCount = 1,
  onOpenProfiles,
  googleUser = null,
  googleClientId = '',
  driveSyncStatus = 'idle',
  onSyncNow,
  onReconnectDrive,
  onSignOutGoogle,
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
      <header className="sticky top-0 z-30 border-b border-white/[0.1] bg-black/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6">
          {/* Zone 1: Brand Wordmark (X / Instagram Gradient Ring Lockup) */}
          <button
            type="button"
            onClick={() => onSelectTab('feed')}
            className="group flex items-center gap-2.5 text-left text-[13px] sm:text-base font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 p-[1.5px] shadow-[0_0_16px_rgba(236,72,153,0.3)]">
              <span className="flex h-full w-full items-center justify-center rounded-full bg-black text-xs font-black text-white">
                S
              </span>
            </span>
            <span>STATUS: PULSE</span>
          </button>

          {/* Zone 2: X / Instagram Web Flush Navigation Tabs */}
          <nav aria-label="Primary navigation" className="hidden lg:flex h-full items-center gap-1">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative flex h-full items-center px-4 text-[13.5px] transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'font-bold text-white'
                      : 'font-medium text-zinc-400 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`ml-1.5 text-[11px] font-bold tabular-nums ${
                        item.id === 'alerts' || item.id === 'dms'
                          ? 'text-sky-400'
                          : 'text-zinc-400'
                      }`}
                    >
                      ({item.badge})
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute bottom-0 left-3.5 right-3.5 h-[3px] rounded-full bg-[#1D9BF0]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Settings, Cloud Sync, Profiles Switcher, Account & Next Day */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="API Key Settings"
              title="API Key Settings"
              className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-white/[0.1] bg-zinc-900/90 text-zinc-400 transition-colors hover:border-white/[0.2] hover:bg-zinc-800 hover:text-white shrink-0"
            >
              <Key className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>

            {googleUser ? (
              <div className="flex items-center gap-1 rounded-full border border-white/[0.1] bg-zinc-900/90 px-1.5 py-1 whitespace-nowrap shrink-0">
                <div
                  title={`${googleUser.name} (${googleUser.email})`}
                  className="flex items-center gap-1.5 px-1"
                >
                  <AvatarImage
                    src={googleUser.picture || ''}
                    name={googleUser.name}
                    sizeClass="h-5 w-5"
                  />
                  {driveSyncStatus === 'expired' ? (
                    <button
                      type="button"
                      onClick={onReconnectDrive}
                      aria-label="Reconnect Google Drive"
                      title="Session expired — click to reconnect Google Drive"
                      className="inline-flex h-6 sm:h-auto items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/30"
                    >
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      <span className="hidden sm:inline">Reconnect Google Drive</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                      {driveSyncStatus === 'syncing' ? (
                        <>
                          <RefreshCw className="h-3 w-3 animate-spin text-sky-400" />
                          <span className="hidden md:inline text-sky-300">Syncing...</span>
                        </>
                      ) : driveSyncStatus === 'error' ? (
                        <>
                          <AlertTriangle className="h-3 w-3 text-rose-400" />
                          <span className="hidden md:inline text-rose-300">Sync Error</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                          <span className="hidden md:inline">Drive Synced</span>
                        </>
                      )}
                    </span>
                  )}
                </div>

                {driveSyncStatus !== 'expired' && onSyncNow && (
                  <button
                    type="button"
                    onClick={onSyncNow}
                    disabled={driveSyncStatus === 'syncing'}
                    aria-label="Sync Now"
                    title="Sync Now"
                    className="hidden sm:inline-flex h-6 items-center gap-1 rounded-full bg-white/[0.08] px-2 text-[11px] font-semibold text-zinc-200 transition-colors hover:bg-white/[0.15] hover:text-white disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${driveSyncStatus === 'syncing' ? 'animate-spin' : ''}`}
                    />
                    <span className="hidden xl:inline">Sync Now</span>
                  </button>
                )}

                {onSignOutGoogle && (
                  <button
                    type="button"
                    onClick={onSignOutGoogle}
                    aria-label="Sign Out"
                    title="Sign Out of Google Drive"
                    className="hidden sm:inline-flex h-6 items-center gap-1 rounded-full px-1.5 text-[11px] font-semibold text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-rose-300"
                  >
                    <LogOut className="h-3 w-3" />
                    <span className="hidden xl:inline">Sign Out</span>
                  </button>
                )}
              </div>
            ) : (
              googleClientId &&
              onReconnectDrive && (
                <button
                  type="button"
                  onClick={onReconnectDrive}
                  aria-label="Sign in with Google Cloud Sync"
                  title="Sign in with Google (Cloud Sync)"
                  className="inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-full border border-white/[0.1] bg-zinc-900/90 px-2.5 sm:px-3 text-[11px] font-semibold text-zinc-200 transition-colors hover:border-sky-400/60 hover:bg-zinc-800 hover:text-white whitespace-nowrap shrink-0"
                >
                  <Cloud className="h-3.5 w-3.5 text-sky-400" />
                  <span className="hidden md:inline">Cloud Sync</span>
                </button>
              )
            )}

            {onOpenProfiles && (
              <button
                type="button"
                onClick={onOpenProfiles}
                aria-label={`Switch save profile (${profilesCount})`}
                title="Switch or manage saved profiles"
                className="inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-full border border-white/[0.1] bg-zinc-900/90 px-2.5 sm:px-3 text-[11px] font-semibold text-zinc-200 transition-colors hover:border-sky-400/60 hover:bg-zinc-800 hover:text-white whitespace-nowrap shrink-0"
              >
                <ArrowRightLeft className="h-3.5 w-3.5 text-sky-400" />
                <span className="md:hidden text-[10px] font-bold tabular-nums">{profilesCount}</span>
                <span className="hidden md:inline tabular-nums">Profiles ({profilesCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenPlayerProfile}
              aria-label={`Open ${player.name} account profile`}
              title="Your Account Page"
              className="flex min-h-[34px] sm:min-h-[36px] items-center gap-2 rounded-full border border-transparent px-1 sm:px-2 py-0.5 text-left transition-colors hover:border-white/[0.1] hover:bg-zinc-900 whitespace-nowrap shrink-0"
            >
              <AvatarImage
                src={player.avatar}
                name={player.name}
                sizeClass="h-7 w-7 sm:h-8 sm:w-8 ring-1 ring-white/[0.2]"
              />
              <span className="hidden sm:inline text-xs font-bold text-white max-w-[110px] truncate">
                {player.name}
              </span>
            </button>

            <button
              type="button"
              onClick={onNextDay}
              disabled={isAdvancingDay}
              className="inline-flex min-h-[34px] sm:min-h-[36px] items-center gap-1.5 rounded-full bg-white px-3.5 sm:px-4 py-1.5 text-[11px] sm:text-xs font-bold text-black transition-all hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap shrink-0 tabular-nums shadow-sm"
            >
              <span className="sm:hidden">
                {isAdvancingDay ? '...' : `Next (${dayNumber + 1})`}
              </span>
              <span className="hidden sm:inline">
                {isAdvancingDay ? 'Advancing...' : `Next Day (${dayNumber + 1})`}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Thumb-Zone Bottom Tab Bar (X / Instagram Dark App Bar) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid min-h-[3.5rem] grid-cols-6 items-center border-t border-white/[0.1] bg-black/90 backdrop-blur-xl pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <button
          type="button"
          onClick={() => onSelectTab('feed')}
          className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'feed' ? 'text-white' : 'text-zinc-500'
          }`}
        >
          <Flame className={`h-4 w-4 ${activeTab === 'feed' ? 'text-sky-400' : ''}`} />
          <span>Feed</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('dms')}
          className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'dms' ? 'text-white' : 'text-zinc-500'
          }`}
        >
          <MessageCircle className={`h-4 w-4 ${activeTab === 'dms' ? 'text-sky-400' : ''}`} />
          <span>DMs{unreadDmCount > 0 ? ` (${unreadDmCount})` : ''}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('activities')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'activities' ? 'text-white' : 'text-zinc-500'
          }`}
        >
          <Clapperboard className={`h-4 w-4 ${activeTab === 'activities' ? 'text-sky-400' : ''}`} />
          <span>Acts</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('alerts')}
          className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'alerts' ? 'text-white' : 'text-zinc-500'
          }`}
        >
          <Bell className={`h-4 w-4 ${activeTab === 'alerts' ? 'text-sky-400' : ''}`} />
          <span>Alerts{unreadAlertsCount > 0 ? ` (${unreadAlertsCount})` : ''}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('story')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'story' ? 'text-white' : 'text-zinc-500'
          }`}
        >
          <BookOpen className={`h-4 w-4 ${activeTab === 'story' ? 'text-sky-400' : ''}`} />
          <span>Story</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('cast')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'cast' ? 'text-white' : 'text-zinc-500'
          }`}
        >
          <Users className={`h-4 w-4 ${activeTab === 'cast' ? 'text-sky-400' : ''}`} />
          <span>Cast</span>
        </button>
      </nav>
    </>
  );
}
