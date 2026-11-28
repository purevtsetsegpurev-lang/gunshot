'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  BadgeCheck,
  Check,
  CheckCircle2,
  Cloud,
  Edit3,
  HardDrive,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { SaveProfile, UniverseConfig } from '@/lib/types';
import type { DriveSyncStatus, GoogleUserProfile } from '@/lib/google-drive-sync';
import { formatCompactNumber } from '@/lib/game-rules';
import AvatarImage from './AvatarImage';

interface ProfileSwitcherModalProps {
  profiles: SaveProfile[];
  activeProfileId: string | null;
  universes: UniverseConfig[];
  inActiveGame: boolean;
  googleClientId?: string;
  googleUser?: GoogleUserProfile | null;
  driveSyncStatus?: DriveSyncStatus;
  onClose: () => void;
  onSwitchProfile: (profileId: string) => void;
  onRenameProfile: (profileId: string, newName: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onCreateNewProfile: () => void;
  onSignInGoogle?: () => void;
  onSyncNow?: () => void;
  onSignOutGoogle?: () => void;
}

function formatUpdatedLabel(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms) || ms <= 0) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  try {
    return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return 'Earlier';
  }
}

export default function ProfileSwitcherModal({
  profiles,
  activeProfileId,
  universes,
  inActiveGame,
  googleClientId = '',
  googleUser = null,
  driveSyncStatus = 'idle',
  onClose,
  onSwitchProfile,
  onRenameProfile,
  onDeleteProfile,
  onCreateNewProfile,
  onSignInGoogle,
  onSyncNow,
  onSignOutGoogle,
}: ProfileSwitcherModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const resolveUniverseName = (universeId: string) =>
    universes.find((u) => u.id === universeId)?.name ?? universeId;

  const startRename = (profile: SaveProfile) => {
    setConfirmDeleteId(null);
    setEditingId(profile.id);
    setEditValue(profile.name);
  };

  const commitRename = (profileId: string) => {
    if (editValue.trim()) {
      onRenameProfile(profileId, editValue.trim());
    }
    setEditingId(null);
    setEditValue('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Save Profiles & Cloud Switcher"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-white/[0.12] bg-[#09090B] shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-white">
              Profiles & Cloud Saves ({profiles.length})
            </h2>
            <p className="text-xs text-zinc-400">
              Switch between multiple characters and stories on one Google Cloud account.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profiles switcher"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Google Cloud Sync Account Status Banner */}
        <div className="border-b border-white/[0.08] bg-black px-4 py-3 sm:px-6">
          {googleUser ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <AvatarImage
                  src={googleUser.picture || ''}
                  name={googleUser.name}
                  sizeClass="h-8 w-8 shrink-0"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">
                    {googleUser.name}
                  </p>
                  <p className="truncate text-[11px] text-zinc-400">{googleUser.email}</p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#09090B] px-2.5 py-1 text-[11px] font-semibold">
                  {driveSyncStatus === 'syncing' ? (
                    <>
                      <RefreshCw className="h-3 w-3 animate-spin text-sky-400" />
                      <span className="text-sky-300">Syncing...</span>
                    </>
                  ) : driveSyncStatus === 'expired' ? (
                    <>
                      <AlertTriangle className="h-3 w-3 text-amber-400" />
                      <span className="text-amber-300">Session Expired</span>
                    </>
                  ) : driveSyncStatus === 'error' ? (
                    <>
                      <AlertTriangle className="h-3 w-3 text-rose-400" />
                      <span className="text-rose-300">Sync Error</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                      <span className="text-emerald-300">Drive Synced</span>
                    </>
                  )}
                </span>
                {driveSyncStatus === 'expired' && onSignInGoogle ? (
                  <button
                    type="button"
                    onClick={onSignInGoogle}
                    className="min-h-[32px] rounded-full bg-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30"
                  >
                    Reconnect
                  </button>
                ) : (
                  onSyncNow && (
                    <button
                      type="button"
                      onClick={onSyncNow}
                      disabled={driveSyncStatus === 'syncing'}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-white/[0.12] bg-zinc-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${driveSyncStatus === 'syncing' ? 'animate-spin' : ''}`}
                      />
                      <span>Sync Now</span>
                    </button>
                  )
                )}
                {onSignOutGoogle && (
                  <button
                    type="button"
                    onClick={onSignOutGoogle}
                    aria-label="Sign out of Google Drive"
                    title="Sign Out"
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-white/[0.12] bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-400 hover:text-rose-300"
                  >
                    <LogOut className="h-3 w-3" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <HardDrive className="h-4 w-4 shrink-0 text-zinc-400" />
                <span>
                  Local browser storage active. Sign in to sync all profiles across devices.
                </span>
              </div>
              {googleClientId && onSignInGoogle && (
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#1D9BF0]/15 border border-sky-400/40 px-3.5 py-1.5 text-xs font-bold text-sky-300 hover:bg-[#1D9BF0]/25 shrink-0"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  <span>Sign in with Google</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Profile List */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-6">
          {profiles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.14] bg-black p-6 text-center">
              <p className="text-sm font-bold text-white">No Saved Profiles Yet</p>
              <p className="mt-1 text-xs text-zinc-400">
                Create your first protagonist profile to start playing and syncing across devices.
              </p>
            </div>
          ) : (
            profiles.map((profile) => {
              const isActive = profile.id === activeProfileId;
              const isEditing = editingId === profile.id;
              const isConfirmingDelete = confirmDeleteId === profile.id;
              const gs = profile.gameState;
              const universeName = resolveUniverseName(gs.activeUniverseId);

              return (
                <div
                  key={profile.id}
                  data-testid={`profile-card-${profile.id}`}
                  className={`rounded-2xl border p-3.5 sm:p-4 transition-colors ${
                    isActive
                      ? 'border-sky-400/60 bg-sky-500/[0.08]'
                      : 'border-white/[0.08] bg-black hover:border-white/[0.18]'
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 p-[1.5px] shrink-0">
                        <div className="rounded-full bg-black p-[1.5px]">
                          <AvatarImage
                            src={gs.player.avatar}
                            name={gs.player.name}
                            sizeClass="h-11 w-11"
                          />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              commitRename(profile.id);
                            }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              aria-label={`New name for ${profile.name}`}
                              autoFocus
                              className="min-w-0 flex-1 rounded-xl border border-sky-400 bg-[#09090B] px-2.5 py-1 text-xs font-semibold text-white focus:outline-none"
                            />
                            <button
                              type="submit"
                              aria-label="Save profile name"
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1D9BF0] text-white hover:bg-sky-500"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="Cancel rename"
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/[0.12] text-zinc-400 hover:text-white"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </form>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-white">
                              {profile.name}
                            </p>
                            <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-[#1D9BF0] text-black" />
                            {isActive && (
                              <span className="rounded-full bg-[#1D9BF0]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                                Active
                              </span>
                            )}
                          </div>
                        )}

                        <p className="truncate text-xs text-zinc-400">
                          {gs.player.name} ({gs.player.handle}) · {universeName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                          Day {gs.dayNumber} · {formatCompactNumber(gs.player.followers)} followers ·{' '}
                          Rep {gs.player.reputation} · Updated {formatUpdatedLabel(profile.updatedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 shrink-0">
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => startRename(profile)}
                          aria-label={`Rename profile ${profile.name}`}
                          title="Rename profile"
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.12] bg-zinc-900 text-zinc-400 hover:border-white/25 hover:text-white transition-colors"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setConfirmDeleteId((prev) => (prev === profile.id ? null : profile.id));
                        }}
                        aria-label={`Delete profile ${profile.name}`}
                        title="Delete profile"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>

                      {(!isActive || !inActiveGame) && (
                        <button
                          type="button"
                          onClick={() => onSwitchProfile(profile.id)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black hover:bg-zinc-200 whitespace-nowrap transition-colors"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                          <span>{isActive ? 'Continue' : 'Switch'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Mandatory Confirmation Dialog for Deleting End-User Save Data */}
                  {isConfirmingDelete && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5">
                      <p className="text-xs font-medium text-rose-100">
                        Delete profile &ldquo;{profile.name}&rdquo;? This permanently removes its saved progress
                        {googleUser ? ' from local storage and Google Drive' : ''}.
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] rounded-full border border-white/[0.14] bg-[#09090B] px-3 py-1 text-xs font-semibold text-zinc-300 hover:text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProfile(profile.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[34px] rounded-full bg-rose-600 px-3.5 py-1 text-xs font-bold text-white hover:bg-rose-500"
                        >
                          Confirm Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-black px-4 py-3.5 sm:px-6">
          <p className="text-[11px] text-zinc-400">
            Creating a new profile keeps all existing profiles safe.
          </p>
          <button
            type="button"
            onClick={onCreateNewProfile}
            className="inline-flex min-h-[42px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-full bg-[#1D9BF0] px-5 py-2 text-xs font-bold text-white hover:bg-sky-500 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>New Profile</span>
          </button>
        </div>
      </div>
    </div>
  );
}
