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
      <header className="sticky top-0 z-30 border-b border-[#2E2621] bg-[#0C0A09]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-1 sm:gap-3 px-2 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('feed')}
            className="text-left text-[12px] sm:text-lg font-bold tracking-tight text-[#FAF6F0] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
          >
            STATUS: PULSE
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-5">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-[#FAF6F0] underline decoration-amber-400 decoration-2 underline-offset-8'
                      : 'text-[#A89B8E] hover:text-[#FAF6F0]'
                  }`}
                >
                  {item.label}
                  {item.badge !== undefined && (
                    <span
                      className={`ml-1.5 text-xs font-bold tabular-nums ${
                        item.id === 'alerts' || item.id === 'dms'
                          ? 'text-amber-400'
                          : 'text-[#A89B8E]'
                      }`}
                    >
                      ({item.badge})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Settings, Google Cloud Sync Badge, Profiles Switcher, Player Profile, Next Day */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="API Key Settings"
              title="API Key Settings"
              className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-[#161210] text-[#A89B8E] transition-colors hover:bg-[#29211B] hover:text-[#FAF6F0] shrink-0"
            >
              <Key className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>

            {googleUser ? (
              <div className="flex items-center gap-0.5 sm:gap-1 rounded-xl border border-[#2E2621] bg-[#161210] p-0.5 sm:p-1 whitespace-nowrap shrink-0">
                <div
                  title={`${googleUser.name} (${googleUser.email})`}
                  className="flex items-center gap-1 sm:gap-1.5 px-1 sm:px-1.5"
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
                      className="inline-flex h-6 sm:h-auto items-center gap-1 rounded-lg bg-amber-500/15 px-1.5 sm:px-2 py-0.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25"
                    >
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      <span className="hidden sm:inline">Reconnect Google Drive</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                      {driveSyncStatus === 'syncing' ? (
                        <>
                          <RefreshCw className="h-3 w-3 animate-spin text-amber-400" />
                          <span className="hidden md:inline text-amber-300">Syncing...</span>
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
                    className="hidden sm:inline-flex h-7 items-center gap-1 rounded-lg bg-[#201A16] px-2 text-[11px] font-semibold text-[#D6C9BA] transition-colors hover:bg-[#3D322B] hover:text-white disabled:opacity-50"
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
                    className="hidden sm:inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-[#A89B8E] transition-colors hover:bg-[#29211B] hover:text-rose-300"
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
                  className="inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-xl border border-[#2E2621] bg-[#161210] px-2 sm:px-2.5 text-[11px] font-semibold text-[#D6C9BA] transition-colors hover:border-amber-400/60 hover:text-white whitespace-nowrap shrink-0"
                >
                  <Cloud className="h-3.5 w-3.5 text-amber-400" />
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
                className="inline-flex h-8 sm:h-9 items-center gap-1 sm:gap-1.5 rounded-xl border border-[#2E2621] bg-[#161210] px-1.5 sm:px-2.5 text-[11px] font-semibold text-[#D6C9BA] transition-colors hover:border-amber-400/60 hover:text-white whitespace-nowrap shrink-0"
              >
                <ArrowRightLeft className="h-3.5 w-3.5 text-amber-400" />
                <span className="md:hidden text-[10px] font-bold tabular-nums">{profilesCount}</span>
                <span className="hidden md:inline tabular-nums">Profiles ({profilesCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenPlayerProfile}
              aria-label={`Open ${player.name} account profile`}
              title="Your Account Page"
              className="flex min-h-[34px] sm:min-h-[38px] items-center gap-2 rounded-xl px-0.5 sm:px-2 py-0.5 sm:py-1 text-left transition-colors hover:bg-[#201A16] whitespace-nowrap shrink-0"
            >
              <AvatarImage
                src={player.avatar}
                name={player.name}
                sizeClass="h-7 w-7 sm:h-8 sm:w-8 ring-1 ring-[#3D322B]"
              />
              <span className="hidden sm:inline text-sm font-semibold text-[#FAF6F0] max-w-[110px] truncate">
                {player.name}
              </span>
            </button>

            <button
              type="button"
              onClick={onNextDay}
              disabled={isAdvancingDay}
              className="inline-flex min-h-[34px] sm:min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-zinc-950 transition-colors hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap shrink-0 tabular-nums"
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

      {/* Mobile & Tablet Thumb-Zone Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid min-h-[3.5rem] grid-cols-6 items-center border-t border-[#2E2621] bg-[#0C0A09]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <button
          type="button"
          onClick={() => onSelectTab('feed')}
          className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold ${
            activeTab === 'feed' ? 'text-[#FAF6F0]' : 'text-[#A89B8E]'
          }`}
        >
          <Flame className={`h-4 w-4 ${activeTab === 'feed' ? 'text-amber-400' : ''}`} />
          <span>Feed</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('dms')}
          className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'dms' ? 'text-[#FAF6F0]' : 'text-[#A89B8E]'
          }`}
        >
          <MessageCircle className={`h-4 w-4 ${activeTab === 'dms' ? 'text-amber-400' : ''}`} />
          <span>DMs{unreadDmCount > 0 ? ` (${unreadDmCount})` : ''}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('activities')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'activities' ? 'text-[#FAF6F0]' : 'text-[#A89B8E]'
          }`}
        >
          <Clapperboard className={`h-4 w-4 ${activeTab === 'activities' ? 'text-amber-400' : ''}`} />
          <span>Acts</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('alerts')}
          className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'alerts' ? 'text-[#FAF6F0]' : 'text-[#A89B8E]'
          }`}
        >
          <Bell className={`h-4 w-4 ${activeTab === 'alerts' ? 'text-amber-400' : ''}`} />
          <span>Alerts{unreadAlertsCount > 0 ? ` (${unreadAlertsCount})` : ''}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('story')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'story' ? 'text-[#FAF6F0]' : 'text-[#A89B8E]'
          }`}
        >
          <BookOpen className={`h-4 w-4 ${activeTab === 'story' ? 'text-amber-400' : ''}`} />
          <span>Story</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('cast')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'cast' ? 'text-[#FAF6F0]' : 'text-[#A89B8E]'
          }`}
        >
          <Users className={`h-4 w-4 ${activeTab === 'cast' ? 'text-amber-400' : ''}`} />
          <span>Cast</span>
        </button>
      </nav>
    </>
  );
}
