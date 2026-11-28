'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  BadgeCheck,
  Camera,
  CheckCircle2,
  Cloud,
  Flame,
  HardDrive,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import type { GameMode, GameState, UniverseConfig } from '@/lib/types';
import type { DriveSyncStatus, GoogleUserProfile } from '@/lib/google-drive-sync';
import { BUILTIN_PORTRAITS } from '@/lib/avatars';
import { formatCompactNumber } from '@/lib/game-rules';
import AvatarImage from './AvatarImage';
import { compressImageFile } from '@/lib/image-compression';

interface StartScreenProps {
  universes: UniverseConfig[];
  savedRun: GameState | null;
  onContinueSaved: () => void;
  onStartNewGame: (params: {
    universe: UniverseConfig;
    gameMode: GameMode;
    playerName: string;
    playerHandle: string;
    playerBio: string;
    playerAvatar: string;
    profileName?: string;
  }) => void;
  onOpenCreateUniverse: () => void;
  profilesCount?: number;
  onOpenProfiles?: () => void;
  googleClientId?: string;
  googleUser?: GoogleUserProfile | null;
  driveSyncStatus?: DriveSyncStatus;
  isGoogleAuthLoading?: boolean;
  googleAuthNotice?: string | null;
  onSignInGoogle?: () => void;
  onSignOutGoogle?: () => void;
}

export default function StartScreen({
  universes,
  savedRun,
  onContinueSaved,
  onStartNewGame,
  onOpenCreateUniverse,
  profilesCount = 0,
  onOpenProfiles,
  googleClientId = '',
  googleUser = null,
  driveSyncStatus = 'idle',
  isGoogleAuthLoading = false,
  googleAuthNotice = null,
  onSignInGoogle,
  onSignOutGoogle,
}: StartScreenProps) {
  const [selectedUniverseId, setSelectedUniverseId] = useState(
    universes[0]?.id ?? 'harry-potter',
  );
  const selectedUniverse =
    universes.find((u) => u.id === selectedUniverseId) ?? universes[0];

  const [gameMode, setGameMode] = useState<GameMode>('goal');
  const [profileName, setProfileName] = useState('');
  const [playerName, setPlayerName] = useState(selectedUniverse.defaultPlayerName);
  const [playerHandle, setPlayerHandle] = useState(selectedUniverse.defaultPlayerHandle);
  const [playerBio, setPlayerBio] = useState(selectedUniverse.defaultPlayerBio);
  const [playerAvatar, setPlayerAvatar] = useState(BUILTIN_PORTRAITS[4].url);

  const handleSelectUniverse = (uni: UniverseConfig) => {
    setSelectedUniverseId(uni.id);
    setPlayerName(uni.defaultPlayerName);
    setPlayerHandle(uni.defaultPlayerHandle);
    setPlayerBio(uni.defaultPlayerBio);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 256,
        maxHeight: 256,
        quality: 0.8,
        mimeType: 'image/jpeg',
      });
      if (compressed) {
        setPlayerAvatar(compressed);
      }
    } catch {
      // Ignore fallback
    }
    e.target.value = '';
  };

  const handleLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedName = playerName.trim() || selectedUniverse.defaultPlayerName;
    onStartNewGame({
      universe: selectedUniverse,
      gameMode,
      playerName: resolvedName,
      playerHandle: playerHandle.trim() || selectedUniverse.defaultPlayerHandle,
      playerBio: playerBio.trim() || selectedUniverse.defaultPlayerBio,
      playerAvatar,
      profileName: profileName.trim() || resolvedName,
    });
  };

  return (
    <div className="min-h-dvh w-full max-w-[100vw] overflow-x-hidden bg-black text-zinc-50 selection:bg-sky-500/30 selection:text-sky-200">
      {/* Subtle Top Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-96 bg-[radial-gradient(ellipse_75%_50%_at_50%_-15%,rgba(29,155,240,0.14),rgba(236,72,153,0.06),transparent)]"
      />

      {/* Sticky X / Instagram Web Top Header */}
      <header className="sticky top-0 z-30 w-full max-w-[100vw] overflow-x-hidden border-b border-white/[0.1] bg-black/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 sm:h-16 w-full max-w-7xl items-center justify-between gap-2 sm:gap-8 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 shrink-0">
            <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 p-[1.5px] shadow-[0_0_20px_rgba(236,72,153,0.28)]">
              <span className="flex h-full w-full items-center justify-center rounded-full bg-black text-xs font-black tracking-tighter text-white">
                S
              </span>
            </span>
            <span className="truncate text-sm sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
              STATUS: PULSE
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-400">
            <a href="#universes" className="transition-colors hover:text-white whitespace-nowrap shrink-0">
              Universes
            </a>
            <a href="#modes" className="transition-colors hover:text-white whitespace-nowrap shrink-0">
              Game Modes
            </a>
            <a href="#identity" className="transition-colors hover:text-white whitespace-nowrap shrink-0">
              Creator Profile
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {googleUser && (
              <div className="hidden sm:flex items-center gap-2 rounded-full border border-white/[0.1] bg-zinc-900/90 px-3 py-1.5 text-xs">
                <AvatarImage
                  src={googleUser.picture || ''}
                  name={googleUser.name}
                  sizeClass="h-5 w-5"
                />
                <span className="max-w-[120px] truncate font-semibold text-white">
                  {googleUser.name}
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    driveSyncStatus === 'expired'
                      ? 'text-amber-400'
                      : driveSyncStatus === 'syncing'
                        ? 'text-sky-400'
                        : 'text-emerald-400'
                  }`}
                >
                  {driveSyncStatus === 'syncing'
                    ? 'Syncing...'
                    : driveSyncStatus === 'expired'
                      ? 'Reconnect'
                      : 'Drive Synced'}
                </span>
              </div>
            )}
            {profilesCount > 0 && onOpenProfiles && (
              <button
                type="button"
                onClick={onOpenProfiles}
                className="inline-flex min-h-[34px] sm:min-h-[38px] items-center gap-1 sm:gap-1.5 rounded-full border border-white/[0.12] bg-zinc-900 px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold text-zinc-100 transition-colors hover:border-sky-400/60 hover:bg-zinc-800 whitespace-nowrap shrink-0 tabular-nums"
              >
                <ArrowRightLeft className="h-3.5 w-3.5 text-sky-400" />
                <span>Profiles ({profilesCount})</span>
              </button>
            )}
            {savedRun ? (
              <button
                type="button"
                onClick={onContinueSaved}
                className="inline-flex min-h-[34px] sm:min-h-[38px] items-center gap-1.5 rounded-full bg-white px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-bold text-black transition-colors hover:bg-zinc-200 whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5 fill-black" />
                <span>Continue Run</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenCreateUniverse}
                className="inline-flex min-h-[34px] sm:min-h-[38px] items-center gap-1.5 rounded-full border border-white/[0.12] bg-zinc-900 px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-semibold text-white transition-colors hover:border-white/[0.25] hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5 text-sky-400" />
                <span>Create Universe</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-7xl overflow-x-hidden px-3 py-5 sm:px-6 sm:py-8 lg:py-10 space-y-8 sm:space-y-10">
        {/* Hero Split */}
        <section className="grid w-full max-w-full grid-cols-1 items-stretch gap-5 sm:gap-6 lg:grid-cols-12">
          <div className="min-w-0 flex flex-col justify-between rounded-3xl border border-white/[0.1] bg-[#09090B] p-5 sm:p-9 lg:col-span-7 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
            <div>
              <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1 text-[11px] sm:text-xs font-semibold text-sky-400">
                <Flame className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                <span className="truncate">Social Network &amp; Fandom Life Simulator · Unlimited Actions</span>
              </div>
              <h1
                className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-[1.08]"
                style={{ textWrap: 'balance' }}
              >
                Post to the timeline. Survive the leaks. Rule every universe.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-400">
                Arrive fresh from New York, drop Stories, publish threads, slide into DMs with photo attachments, direct multi-character scenes, and outmaneuver anonymous gossip wires across five living worlds.
              </p>
            </div>

            <div className="mt-7 sm:mt-8 space-y-4">
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
                {savedRun && (
                  <button
                    type="button"
                    onClick={onContinueSaved}
                    className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#1D9BF0] px-6 py-3 text-sm font-bold text-white shadow-[0_0_24px_rgba(29,155,240,0.35)] transition-all hover:bg-[#1A8CD8]"
                  >
                    <Play className="h-4 w-4 shrink-0 fill-white" />
                    <span className="truncate">
                      Continue Saved Run (Day {savedRun.dayNumber} ·{' '}
                      {formatCompactNumber(savedRun.player.followers)} followers)
                    </span>
                  </button>
                )}
                <a
                  href="#setup"
                  className={`inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-bold transition-colors ${
                    savedRun
                      ? 'border border-white/[0.14] bg-zinc-900 text-white hover:bg-zinc-800'
                      : 'bg-white text-black hover:bg-zinc-200'
                  }`}
                >
                  <span>{savedRun ? 'New Profile' : 'Start New Game'}</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                {profilesCount > 0 && onOpenProfiles && (
                  <button
                    type="button"
                    onClick={onOpenProfiles}
                    className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/10 px-5 py-3 text-sm font-bold text-sky-300 transition-colors hover:bg-sky-500/20 tabular-nums"
                  >
                    <ArrowRightLeft className="h-4 w-4" />
                    <span>Switch Profile ({profilesCount})</span>
                  </button>
                )}
              </div>

              {/* Google Cloud Sync & Play Offline / Local Save Bar */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 border-t border-white/[0.08] pt-4">
                {googleUser ? (
                  <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-950/25 px-3.5 py-2 text-xs">
                    <AvatarImage
                      src={googleUser.picture || ''}
                      name={googleUser.name}
                      sizeClass="h-6 w-6"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-white truncate max-w-[180px]">
                        {googleUser.name}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate max-w-[180px]">
                        {googleUser.email}
                      </p>
                    </div>
                    {driveSyncStatus === 'expired' && onSignInGoogle ? (
                      <button
                        type="button"
                        onClick={onSignInGoogle}
                        disabled={isGoogleAuthLoading}
                        className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/30 disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${isGoogleAuthLoading ? 'animate-spin' : ''}`}
                        />
                        <span>{isGoogleAuthLoading ? 'Connecting...' : 'Reconnect'}</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                        {driveSyncStatus === 'syncing' ? (
                          <RefreshCw className="h-3 w-3 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        {driveSyncStatus === 'syncing' ? 'Syncing...' : 'Drive Synced'}
                      </span>
                    )}
                    {onSignOutGoogle && (
                      <button
                        type="button"
                        onClick={onSignOutGoogle}
                        className="inline-flex items-center gap-1 rounded-full border border-white/[0.12] bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:text-white"
                      >
                        <LogOut className="h-3 w-3" />
                        <span>Sign Out</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onSignInGoogle}
                    disabled={isGoogleAuthLoading}
                    className="inline-flex min-h-[42px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-white/[0.12] bg-zinc-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:border-sky-400/60 hover:bg-zinc-800 disabled:opacity-60"
                  >
                    {isGoogleAuthLoading ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin text-sky-400" />
                    ) : (
                      <Cloud className="h-3.5 w-3.5 text-sky-400" />
                    )}
                    <span>
                      {isGoogleAuthLoading
                        ? 'Connecting Google Drive...'
                        : 'Sign in with Google (Cloud Sync)'}
                    </span>
                  </button>
                )}

                {savedRun ? (
                  <button
                    type="button"
                    onClick={onContinueSaved}
                    className="inline-flex min-h-[42px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-white/[0.1] bg-black px-4 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-white/[0.2] hover:text-white"
                  >
                    <HardDrive className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Play Offline / Local Save</span>
                  </button>
                ) : (
                  <a
                    href="#setup"
                    className="inline-flex min-h-[42px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-white/[0.1] bg-black px-4 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-white/[0.2] hover:text-white"
                  >
                    <HardDrive className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Play Offline / Local Save</span>
                  </a>
                )}
              </div>

              {(googleAuthNotice || (!googleClientId && !googleUser)) && (
                <p className="text-[11px] leading-relaxed text-zinc-500">
                  {googleAuthNotice ||
                    'Local Save is always active. Add GOOGLE_CLIENT_ID on the server to enable cross-device Google Drive appDataFolder sync.'}
                </p>
              )}
            </div>
          </div>

          <div className="relative min-h-[280px] overflow-hidden rounded-3xl border border-white/[0.1] bg-[#09090B] lg:col-span-5 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
            <img
              src="/images/hero_pulse_universe.jpg"
              alt="Twilight gothic courtyard illuminated by lantern light and smartphone glow"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/10" />
            <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                LIVE FEED
              </span>
              <span className="rounded-full border border-white/15 bg-black/70 px-3 py-1 text-[11px] font-semibold text-zinc-200 backdrop-blur-md tabular-nums">
                {selectedUniverse.characters.length} Verified Accounts
              </span>
            </div>
            <div className="absolute bottom-5 left-5 right-5 text-white">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-400">
                <BadgeCheck className="h-4 w-4 fill-sky-400 text-black" />
                <span>Featured Universe · {selectedUniverse.acts.length} Playable Acts</span>
              </div>
              <p className="mt-1 text-xl font-extrabold tracking-tight">
                {selectedUniverse.name}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                {selectedUniverse.tagline} Every character starts at 0% (Stranger) — build real bonds, rivalries, or secret romances post by post.
              </p>
            </div>
          </div>
        </section>

        {/* Setup Form */}
        <form id="setup" onSubmit={handleLaunch} className="space-y-8">
          {/* Universe Selection */}
          <section id="universes" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-white">
                  1. Choose Your Universe
                </h2>
                <p className="text-xs text-zinc-400">
                  Select a living social feed or generate your own custom universe with AI.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCreateUniverse}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/[0.12] bg-[#09090B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-sky-400/60 hover:bg-zinc-900"
              >
                <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                <span>Create Universe</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {universes.map((uni) => {
                const selected = uni.id === selectedUniverse.id;
                return (
                  <button
                    key={uni.id}
                    type="button"
                    onClick={() => handleSelectUniverse(uni)}
                    className={`group relative flex flex-col justify-between rounded-2xl border p-5 text-left transition-all ${
                      selected
                        ? 'border-sky-400 bg-zinc-900/90 text-white shadow-[0_0_25px_rgba(29,155,240,0.18)] ring-1 ring-sky-400/50'
                        : 'border-white/[0.09] bg-[#09090B] text-zinc-300 hover:border-white/[0.22] hover:bg-zinc-900/40'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
                            selected ? 'text-sky-400' : 'text-zinc-400'
                          }`}
                        >
                          <Users className="h-3.5 w-3.5" />
                          <span>
                            {uni.characters.length} accounts · {uni.acts.length} acts
                          </span>
                        </span>
                        {selected && (
                          <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                            Selected
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 flex items-center gap-1.5 text-base font-extrabold text-white">
                        <span>{uni.name}</span>
                        <BadgeCheck className="h-4 w-4 shrink-0 fill-sky-400 text-black" />
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                        {uni.tagline}
                      </p>
                    </div>
                    <p className="mt-4 border-t border-white/[0.06] pt-2.5 text-[11px] font-medium text-zinc-500">
                      {uni.setting}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Game Mode & Protagonist Identity */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Game Mode */}
            <section
              id="modes"
              className="rounded-3xl border border-white/[0.1] bg-[#09090B] p-6 lg:col-span-5 space-y-4"
            >
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-white">
                  2. Select Game Mode
                </h2>
                <p className="text-xs text-zinc-400">
                  Switchable anytime inside Cast &amp; Career Settings.
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setGameMode('goal')}
                  className={`w-full rounded-2xl border p-4 text-left transition-all ${
                    gameMode === 'goal'
                      ? 'border-sky-400 bg-zinc-900 text-white ring-1 ring-sky-400/40'
                      : 'border-white/[0.09] bg-black text-zinc-300 hover:border-white/[0.2]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-white">Goal / Story Mode</p>
                    {gameMode === 'goal' && (
                      <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-bold text-sky-300">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    Play through the structured {selectedUniverse.acts.length}-Act narrative with 4 milestone quests per Act and a final Story Resolution.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setGameMode('sandbox')}
                  className={`w-full rounded-2xl border p-4 text-left transition-all ${
                    gameMode === 'sandbox'
                      ? 'border-sky-400 bg-zinc-900 text-white ring-1 ring-sky-400/40'
                      : 'border-white/[0.09] bg-black text-zinc-300 hover:border-white/[0.2]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-white">Free Sandbox Mode</p>
                    {gameMode === 'sandbox' && (
                      <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-bold text-sky-300">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    Open-ended social simulation with unlimited posts, custom cast editing, and zero story locks.
                  </p>
                </button>
              </div>

              {/* Live X / Instagram Profile Preview Card */}
              <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-black">
                <div className="h-14 bg-gradient-to-r from-sky-500/30 via-fuchsia-500/25 to-amber-500/25" />
                <div className="px-4 pb-4">
                  <div className="-mt-7 flex items-end justify-between">
                    <span className="inline-flex rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 p-[2px]">
                      <span className="rounded-full bg-black p-[2px]">
                        <AvatarImage
                          src={playerAvatar}
                          name={playerName}
                          sizeClass="h-12 w-12"
                        />
                      </span>
                    </span>
                    <span className="rounded-full border border-white/[0.12] bg-zinc-900 px-2.5 py-0.5 text-[10px] font-bold text-zinc-300">
                      0% Stranger Baseline
                    </span>
                  </div>
                  <div className="mt-2">
                    <p className="flex items-center gap-1 text-sm font-extrabold text-white">
                      <span className="truncate">{playerName || selectedUniverse.defaultPlayerName}</span>
                      <BadgeCheck className="h-4 w-4 shrink-0 fill-sky-400 text-black" />
                    </p>
                    <p className="truncate text-xs text-zinc-500">
                      {playerHandle || selectedUniverse.defaultPlayerHandle}
                    </p>
                    <p className="mt-1.5 line-clamp-2 text-xs text-zinc-300">
                      {playerBio || selectedUniverse.defaultPlayerBio}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Protagonist Customization */}
            <section
              id="identity"
              className="rounded-3xl border border-white/[0.1] bg-[#09090B] p-6 lg:col-span-7 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-white">
                    3. Creator Profile
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Customize your protagonist&apos;s display name, @handle, bio, and avatar for {selectedUniverse.name}.
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 p-[2px]">
                    <span className="rounded-full bg-black p-[2px]">
                      <AvatarImage
                        src={playerAvatar}
                        name={playerName}
                        sizeClass="h-11 w-11"
                      />
                    </span>
                  </span>
                  <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-white/[0.14] bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:border-sky-400/60 hover:bg-zinc-800">
                    <Camera className="h-3.5 w-3.5 text-sky-400" />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {BUILTIN_PORTRAITS.slice(0, 6).map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setPlayerAvatar(p.url)}
                    title={p.label}
                    className={`rounded-full p-0.5 transition-all ${
                      playerAvatar === p.url
                        ? 'bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 scale-105'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    <AvatarImage src={p.url} name={p.label} sizeClass="h-9 w-9 ring-2 ring-black" />
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="start-profile-name" className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    Save Slot Label (Optional)
                  </label>
                  <input
                    id="start-profile-name"
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder={`e.g. ${playerName || selectedUniverse.defaultPlayerName} (${selectedUniverse.name.split(' ')[0]})`}
                    className="w-full rounded-xl border border-white/[0.12] bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="start-name" className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    Display Name
                  </label>
                  <input
                    id="start-name"
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.12] bg-black px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="start-handle" className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Social Handle
                </label>
                <input
                  id="start-handle"
                  type="text"
                  value={playerHandle}
                  onChange={(e) => setPlayerHandle(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.12] bg-black px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="start-bio" className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Profile Bio
                </label>
                <textarea
                  id="start-bio"
                  rows={2}
                  value={playerBio}
                  onChange={(e) => setPlayerBio(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.12] bg-black px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <p className="text-[11px] text-zinc-400">
                  {profilesCount > 0
                    ? `Creates a new save profile alongside your ${profilesCount} existing ${profilesCount === 1 ? 'profile' : 'profiles'}.`
                    : 'Your run saves locally and syncs to Google Drive when signed in.'}
                </p>
                <button
                  type="submit"
                  className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-white px-7 py-3 text-sm font-bold text-black transition-all hover:bg-zinc-200"
                >
                  <span>Enter {selectedUniverse.name}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </section>
          </div>
        </form>
      </main>
    </div>
  );
}
