'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  Camera,
  CheckCircle2,
  Cloud,
  HardDrive,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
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
    <div className="min-h-screen bg-[#09090B] text-[#F8FAFC]">
      {/* Clean 3-Zone Top Bar */}
      <header className="border-b border-[#232634] bg-[#09090B]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between gap-3 sm:gap-8 px-3.5 sm:px-6">
          <span className="text-base sm:text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0">
            STATUS: PULSE
          </span>
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#94A3B8]">
            <a href="#universes" className="hover:text-[#F8FAFC] whitespace-nowrap shrink-0">
              Universes
            </a>
            <a href="#modes" className="hover:text-[#F8FAFC] whitespace-nowrap shrink-0">
              Game Modes
            </a>
            <a href="#identity" className="hover:text-[#F8FAFC] whitespace-nowrap shrink-0">
              Protagonist
            </a>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            {googleUser && (
              <div className="hidden sm:flex items-center gap-2 rounded-xl border border-[#232634] bg-[#12141C] px-3 py-1.5 text-xs">
                <AvatarImage
                  src={googleUser.picture || ''}
                  name={googleUser.name}
                  sizeClass="h-5 w-5"
                />
                <span className="max-w-[120px] truncate font-semibold text-[#F8FAFC]">
                  {googleUser.name}
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    driveSyncStatus === 'expired'
                      ? 'text-amber-300'
                      : driveSyncStatus === 'syncing'
                        ? 'text-indigo-300'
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
                className="inline-flex min-h-[38px] sm:min-h-[40px] items-center gap-1.5 rounded-xl border border-[#2A2E3F] bg-[#12141C] px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-indigo-400/70 whitespace-nowrap shrink-0 tabular-nums"
              >
                <ArrowRightLeft className="h-3.5 w-3.5 text-indigo-400" />
                <span>Profiles ({profilesCount})</span>
              </button>
            )}
            {savedRun ? (
              <button
                type="button"
                onClick={onContinueSaved}
                className="inline-flex min-h-[38px] sm:min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-3 sm:px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Continue Run</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenCreateUniverse}
                className="inline-flex min-h-[38px] sm:min-h-[40px] items-center gap-1.5 rounded-xl border border-[#2A2E3F] bg-[#12141C] px-3 sm:px-4 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#3D435C] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Universe</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3.5 py-5 sm:px-6 sm:py-8 lg:py-10 space-y-7 sm:space-y-10">
        {/* Hero Split */}
        <section className="grid grid-cols-1 items-stretch gap-5 sm:gap-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-2xl border border-[#232634] bg-[#12141C] p-5 sm:p-9 lg:col-span-7">
            <div>
              <p className="text-xs font-semibold text-indigo-400">
                AI Social Media & Fandom Life Simulator · Unlimited Actions
              </p>
              <h1
                className="mt-3 text-3xl font-bold tracking-tight text-[#F8FAFC] sm:text-5xl"
                style={{ textWrap: 'balance' }}
              >
                Shape the feed. Survive the leaks. Own every universe.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-[#94A3B8]">
                Arrive fresh from New York, post statuses, drop Stories, direct multi-character scenes, build alliances or rivalries, and outmaneuver autonomous NPCs and anonymous leak wires across five living worlds.
              </p>
            </div>

            <div className="mt-6 sm:mt-8 space-y-4">
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
                {savedRun && (
                  <button
                    type="button"
                    onClick={onContinueSaved}
                    className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 hover:bg-zinc-200"
                  >
                    <Play className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      Continue Saved Run (Day {savedRun.dayNumber} ·{' '}
                      {formatCompactNumber(savedRun.player.followers)} followers)
                    </span>
                  </button>
                )}
                <a
                  href="#setup"
                  className={`inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition-colors ${
                    savedRun
                      ? 'border border-[#2A2E3F] bg-[#181B26] text-[#F8FAFC] hover:border-[#3D435C]'
                      : 'bg-white text-zinc-950 hover:bg-zinc-200'
                  }`}
                >
                  <span>{savedRun ? 'New Profile' : 'Start New Game'}</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                {profilesCount > 0 && onOpenProfiles && (
                  <button
                    type="button"
                    onClick={onOpenProfiles}
                    className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-indigo-400/40 bg-indigo-500/15 px-4 py-3 text-sm font-bold text-indigo-200 hover:bg-indigo-500/25 tabular-nums"
                  >
                    <ArrowRightLeft className="h-4 w-4" />
                    <span>Switch Profile ({profilesCount})</span>
                  </button>
                )}
              </div>

              {/* Google Cloud Sync & Play Offline / Local Save Bar */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 border-t border-[#232634] pt-4">
                {googleUser ? (
                  <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-[#0D1614] px-3.5 py-2 text-xs">
                    <AvatarImage
                      src={googleUser.picture || ''}
                      name={googleUser.name}
                      sizeClass="h-6 w-6"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#F8FAFC] truncate max-w-[180px]">
                        {googleUser.name}
                      </p>
                      <p className="text-[11px] text-[#94A3B8] truncate max-w-[180px]">
                        {googleUser.email}
                      </p>
                    </div>
                    {driveSyncStatus === 'expired' && onSignInGoogle ? (
                      <button
                        type="button"
                        onClick={onSignInGoogle}
                        disabled={isGoogleAuthLoading}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30 disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${isGoogleAuthLoading ? 'animate-spin' : ''}`}
                        />
                        <span>{isGoogleAuthLoading ? 'Connecting...' : 'Reconnect'}</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-300">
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
                        className="inline-flex items-center gap-1 rounded-lg border border-[#2A2E3F] bg-[#181B26] px-2.5 py-1 text-[11px] font-semibold text-[#CBD5E1] hover:text-white"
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
                    className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#2E354D] bg-[#161B2B] px-4 py-2 text-xs font-bold text-[#F8FAFC] transition-colors hover:border-indigo-400/70 hover:bg-[#1B2236] disabled:opacity-60"
                  >
                    {isGoogleAuthLoading ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                    ) : (
                      <Cloud className="h-3.5 w-3.5 text-indigo-400" />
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
                    className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#2A2E3F] bg-[#0D0F15] px-4 py-2 text-xs font-semibold text-[#CBD5E1] transition-colors hover:border-[#3D435C] hover:text-[#F8FAFC]"
                  >
                    <HardDrive className="h-3.5 w-3.5 text-[#94A3B8]" />
                    <span>Play Offline / Local Save</span>
                  </button>
                ) : (
                  <a
                    href="#setup"
                    className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#2A2E3F] bg-[#0D0F15] px-4 py-2 text-xs font-semibold text-[#CBD5E1] transition-colors hover:border-[#3D435C] hover:text-[#F8FAFC]"
                  >
                    <HardDrive className="h-3.5 w-3.5 text-[#94A3B8]" />
                    <span>Play Offline / Local Save</span>
                  </a>
                )}
              </div>

              {(googleAuthNotice || (!googleClientId && !googleUser)) && (
                <p className="text-[11px] leading-relaxed text-[#94A3B8]">
                  {googleAuthNotice ||
                    'Local Save is always active. Add GOOGLE_CLIENT_ID on the server to enable cross-device Google Drive appDataFolder sync.'}
                </p>
              )}
            </div>
          </div>

          <div className="relative min-h-[260px] overflow-hidden rounded-2xl border border-[#232634] bg-[#12141C] lg:col-span-5">
            <img
              src="/images/hero_pulse_universe.jpg"
              alt="Twilight gothic courtyard illuminated by lantern light and smartphone glow"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 text-white">
              <p className="text-xs font-semibold text-amber-300">
                Featured Story · 30 Playable Acts
              </p>
              <p className="mt-1 text-lg font-bold">
                Harry Potter Universe: Hogwarts Student Pulse
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-200">
                74-account students-only cast (72 Hogwarts students + 2 school newspapers). Arrive from New York as an ordinary witch searching for your missing mother while hidden abilities slowly awaken.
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
                <h2 className="text-xl font-bold text-[#F8FAFC]">1. Choose Your Universe</h2>
                <p className="text-xs text-[#94A3B8]">
                  Pick a pre-built world or build your own with AI.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCreateUniverse}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#2A2E3F] bg-[#12141C] px-4 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#3D435C]"
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                <span>Create Universe</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {universes.map((uni) => {
                const selected = uni.id === selectedUniverse.id;
                return (
                  <button
                    key={uni.id}
                    type="button"
                    onClick={() => handleSelectUniverse(uni)}
                    className={`flex flex-col justify-between rounded-2xl border p-5 text-left transition-all ${
                      selected
                        ? 'border-indigo-400 bg-[#1B1F30] text-[#F8FAFC] shadow-sm'
                        : 'border-[#232634] bg-[#12141C] text-[#CBD5E1] hover:border-[#3D435C]'
                    }`}
                  >
                    <div>
                      <p
                        className={`text-xs font-semibold tabular-nums ${
                          selected ? 'text-indigo-300' : 'text-[#94A3B8]'
                        }`}
                      >
                        {uni.characters.length} characters · {uni.acts.length} acts
                      </p>
                      <h3 className="mt-1.5 text-base font-bold text-[#F8FAFC]">{uni.name}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                        {uni.tagline}
                      </p>
                    </div>
                    <p className="mt-4 text-[11px] font-medium text-[#64748B]">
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
              className="rounded-2xl border border-[#232634] bg-[#12141C] p-6 lg:col-span-5 space-y-4"
            >
              <div>
                <h2 className="text-lg font-bold text-[#F8FAFC]">2. Select Game Mode</h2>
                <p className="text-xs text-[#94A3B8]">
                  Switchable anytime inside Career Settings.
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setGameMode('goal')}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    gameMode === 'goal'
                      ? 'border-indigo-400 bg-[#1B1F30] text-[#F8FAFC]'
                      : 'border-[#232634] bg-[#0D0F15] text-[#CBD5E1] hover:border-[#3D435C]'
                  }`}
                >
                  <p className="text-sm font-bold">Goal / Story Mode</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                    Play through the structured {selectedUniverse.acts.length}-Act narrative with 4 milestone quests per Act and a final Story Resolution.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setGameMode('sandbox')}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    gameMode === 'sandbox'
                      ? 'border-indigo-400 bg-[#1B1F30] text-[#F8FAFC]'
                      : 'border-[#232634] bg-[#0D0F15] text-[#CBD5E1] hover:border-[#3D435C]'
                  }`}
                >
                  <p className="text-sm font-bold">Free Sandbox Mode</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                    Open-ended social simulation with unlimited posts, custom cast editing, and zero story locks.
                  </p>
                </button>
              </div>
            </section>

            {/* Protagonist Customization */}
            <section
              id="identity"
              className="rounded-2xl border border-[#232634] bg-[#12141C] p-6 lg:col-span-7 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#F8FAFC]">3. Protagonist Profile</h2>
                  <p className="text-xs text-[#94A3B8]">
                    Customize your New York protagonist&apos;s name, handle, bio, and portrait for {selectedUniverse.name}.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <AvatarImage
                    src={playerAvatar}
                    name={playerName}
                    sizeClass="h-12 w-12 ring-1 ring-[#2A2E3F]"
                  />
                  <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#2A2E3F] bg-[#181B26] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#3D435C]">
                    <Camera className="h-3.5 w-3.5" />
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
                      playerAvatar === p.url ? 'ring-2 ring-indigo-400' : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    <AvatarImage src={p.url} name={p.label} sizeClass="h-9 w-9" />
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="start-profile-name" className="mb-1 block text-xs font-semibold text-[#CBD5E1]">
                    Save Profile Name (Optional)
                  </label>
                  <input
                    id="start-profile-name"
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder={`e.g. ${playerName || selectedUniverse.defaultPlayerName} (${selectedUniverse.name.split(' ')[0]})`}
                    className="w-full rounded-xl border border-[#2A2E3F] bg-[#0D0F15] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-indigo-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="start-name" className="mb-1 block text-xs font-semibold text-[#CBD5E1]">
                    Character Name
                  </label>
                  <input
                    id="start-name"
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    className="w-full rounded-xl border border-[#2A2E3F] bg-[#0D0F15] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-indigo-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="start-handle" className="mb-1 block text-xs font-semibold text-[#CBD5E1]">
                  Social Handle
                </label>
                <input
                  id="start-handle"
                  type="text"
                  value={playerHandle}
                  onChange={(e) => setPlayerHandle(e.target.value)}
                  className="w-full rounded-xl border border-[#2A2E3F] bg-[#0D0F15] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-indigo-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="start-bio" className="mb-1 block text-xs font-semibold text-[#CBD5E1]">
                  Bio
                </label>
                <textarea
                  id="start-bio"
                  rows={2}
                  value={playerBio}
                  onChange={(e) => setPlayerBio(e.target.value)}
                  className="w-full rounded-xl border border-[#2A2E3F] bg-[#0D0F15] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-indigo-400 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-[#94A3B8]">
                  {profilesCount > 0
                    ? `Creates a new save profile alongside your ${profilesCount} existing ${profilesCount === 1 ? 'profile' : 'profiles'}.`
                    : 'Your run saves locally and syncs to Google Drive when signed in.'}
                </p>
                <button
                  type="submit"
                  className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-zinc-950 hover:bg-zinc-200"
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
