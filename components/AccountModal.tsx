'use client';

import React, { useState } from 'react';
import { Ban, Camera, Edit3, MessageCircle, ShieldCheck, Trash2, X } from 'lucide-react';
import type { Character, DMFrequency, FeedPost } from '@/lib/types';
import { BUILTIN_PORTRAITS } from '@/lib/avatars';
import {
  DM_INTENSITY_OPTIONS,
  RELATIONSHIP_TIERS,
  SPECIAL_DYNAMICS,
  clampRelationship,
  formatCompactNumber,
  getDynamicEmoji,
  getRelationshipTierInfo,
  isSafeImageUrl,
} from '@/lib/game-rules';
import AvatarImage from './AvatarImage';

interface AccountModalProps {
  character: Character;
  isPlayer: boolean;
  posts: FeedPost[];
  onClose: () => void;
  onUpdateCharacter: (updated: Character) => void;
  onStartDm: (characterId: string) => void;
  onToggleBlock?: (characterId: string) => void;
  onDeleteCharacter?: (characterId: string) => void;
}

export default function AccountModal({
  character,
  isPlayer,
  posts,
  onClose,
  onUpdateCharacter,
  onStartDm,
  onToggleBlock,
  onDeleteCharacter,
}: AccountModalProps) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showPortraitPicker, setShowPortraitPicker] = useState(false);
  const [name, setName] = useState(character.name);
  const [handle, setHandle] = useState(character.handle);
  const [role, setRole] = useState(character.role);
  const [bio, setBio] = useState(character.bio);
  const [personality, setPersonality] = useState(character.personality);
  const [specialDynamic, setSpecialDynamic] = useState(character.specialDynamic);
  const [relationshipScore, setRelationshipScore] = useState(character.relationshipScore);
  const [dmFrequency, setDmFrequency] = useState<DMFrequency>(character.dmFrequency ?? 'medium');
  const [customDynamic, setCustomDynamic] = useState('');
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [avatarError, setAvatarError] = useState('');

  const tierInfo = getRelationshipTierInfo(relationshipScore);
  const accountPosts = posts.filter((p) => p.authorId === character.id);

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedDynamic =
      specialDynamic === '__custom__' && customDynamic.trim()
        ? customDynamic.trim()
        : specialDynamic;
    onUpdateCharacter({
      ...character,
      name: name.trim() || character.name,
      handle: handle.trim() || character.handle,
      role: role.trim() || character.role,
      bio: bio.trim() || character.bio,
      personality: personality.trim() || character.personality,
      specialDynamic: resolvedDynamic,
      relationshipScore: clampRelationship(relationshipScore),
      dmFrequency,
    });
    setEditing(false);
  };

  const handleFileAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setAvatarError('Photo must be under 3MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateCharacter({ ...character, avatar: reader.result });
        setAvatarError('');
        setShowPortraitPicker(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyAvatarUrl = () => {
    if (!isSafeImageUrl(avatarUrlInput)) {
      setAvatarError('Enter a valid http(s) image URL.');
      return;
    }
    onUpdateCharacter({ ...character, avatar: avatarUrlInput.trim() });
    setAvatarUrlInput('');
    setAvatarError('');
    setShowPortraitPicker(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${character.name} account page`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#232634] bg-[#12141C] shadow-2xl">
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-[#232634] px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-[#F8FAFC]">
              {isPlayer
                ? 'Your Account'
                : character.isNewsAccount
                  ? 'Anonymous News Wire'
                  : 'Character Account'}
            </h2>
            <p className="text-xs text-[#94A3B8]">{character.handle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#181B26] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Profile Identity */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="relative shrink-0">
                <AvatarImage
                  src={character.avatar}
                  name={character.name}
                  sizeClass="h-20 w-20 ring-2 ring-[#2E3348]"
                />
                <button
                  type="button"
                  onClick={() => setShowPortraitPicker((v) => !v)}
                  aria-label="Change profile picture"
                  title="Change Profile Picture"
                  className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-[#2E3348] bg-[#181B26] text-[#F8FAFC] shadow-sm hover:bg-[#232738]"
                >
                  <Camera className="h-4 w-4" />
                </button>
              </div>
              <div>
                <h3 className="text-xl font-bold text-[#F8FAFC]">{character.name}</h3>
                <p className="text-xs font-medium text-[#94A3B8]">
                  {character.handle} · {character.role}
                  {character.faction ? ` · ${character.faction}` : ''}
                </p>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-[#CBD5E1]">
                  {character.bio}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditing((v) => !v);
                  setConfirmDelete(false);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#2A2E3F] bg-[#181B26] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#3D435C]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{editing ? 'Cancel Edit' : 'Edit Character'}</span>
              </button>
              {!isPlayer && !character.isNewsAccount && !character.isBlocked && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartDm(character.id);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-zinc-200"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Message</span>
                </button>
              )}
              {!isPlayer && onToggleBlock && (
                <button
                  type="button"
                  onClick={() => onToggleBlock(character.id)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                    character.isBlocked
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                  }`}
                >
                  {character.isBlocked ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Unblock</span>
                    </>
                  ) : (
                    <>
                      <Ban className="h-3.5 w-3.5" />
                      <span>Block</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {!isPlayer && character.isBlocked && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
              You blocked {character.name}. Their posts, replies, and DMs are hidden until you unblock them.
            </div>
          )}

          {/* Portrait Picker Drawer */}
          {showPortraitPicker && (
            <div className="rounded-xl border border-[#232634] bg-[#0D0F15] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#F8FAFC]">Change Profile Picture</p>
                <button
                  type="button"
                  onClick={() => setShowPortraitPicker(false)}
                  className="text-xs font-medium text-[#94A3B8] hover:text-white"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#2A2E3F] bg-[#181B26] px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#3D435C]">
                  <span>Upload Local Photo</span>
                  <input type="file" accept="image/*" onChange={handleFileAvatar} className="sr-only" />
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="url"
                    value={avatarUrlInput}
                    onChange={(e) => setAvatarUrlInput(e.target.value)}
                    placeholder="Custom image URL..."
                    className="min-w-0 flex-1 rounded-lg border border-[#2A2E3F] bg-[#12141C] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyAvatarUrl}
                    className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-zinc-950"
                  >
                    Save
                  </button>
                </div>
              </div>
              {avatarError && <p className="text-xs font-medium text-rose-400">{avatarError}</p>}
              <div>
                <p className="mb-2 text-[11px] font-semibold text-[#94A3B8]">Built-In Portraits</p>
                <div className="grid grid-cols-5 gap-2">
                  {BUILTIN_PORTRAITS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        onUpdateCharacter({ ...character, avatar: preset.url });
                        setShowPortraitPicker(false);
                      }}
                      title={preset.label}
                      className="overflow-hidden rounded-xl border border-[#2A2E3F] bg-[#181B26] p-1 hover:border-indigo-400"
                    >
                      <AvatarImage src={preset.url} name={preset.label} sizeClass="h-12 w-full rounded-lg" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Key Stats Row (Followers & Reputation ONLY — No Aura) */}
          <div className="grid grid-cols-2 gap-4 border-y border-[#232634] py-4 text-center">
            <div>
              <p className="text-lg font-bold text-[#F8FAFC] tabular-nums">
                {formatCompactNumber(character.followers)}
              </p>
              <p className="text-xs text-[#94A3B8]">Followers</p>
            </div>
            <div>
              <p className="text-lg font-bold text-[#F8FAFC] tabular-nums">
                {character.reputation} / 100
              </p>
              <p className="text-xs text-[#94A3B8]">Reputation</p>
            </div>
          </div>

          {/* Relationship Thresholds, Emoji & DM Intensity (for non-player) */}
          {!isPlayer && (
            <div className="rounded-xl border border-[#232634] bg-[#0D0F15] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#94A3B8]">
                    {getDynamicEmoji(character.specialDynamic)} Dynamic: {character.specialDynamic}
                    {!character.isNewsAccount && ` · DM Intensity: ${dmFrequency.toUpperCase()}`}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#F8FAFC] tabular-nums">
                    {tierInfo.emoji} {tierInfo.tierLabel} (
                    {tierInfo.score >= 0 ? `+${tierInfo.score}` : tierInfo.score})
                  </p>
                </div>
                <p className="text-xs font-medium text-[#CBD5E1] tabular-nums">
                  {tierInfo.nextTierLabel
                    ? `${tierInfo.pointsToNextTier} pts to ${tierInfo.nextEmoji} ${tierInfo.nextTierLabel} (${tierInfo.nextThreshold! >= 0 ? `+${tierInfo.nextThreshold}` : tierInfo.nextThreshold})`
                    : 'Highest Relationship Tier Reached'}
                </p>
              </div>

              {/* Progress Bar across -100 to +100 */}
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#1D2130]">
                <div
                  className={`h-full transition-all ${
                    tierInfo.score >= 20
                      ? 'bg-emerald-500'
                      : tierInfo.score <= -20
                        ? 'bg-rose-500'
                        : 'bg-indigo-400'
                  }`}
                  style={{ width: `${Math.round(((tierInfo.score + 100) / 200) * 100)}%` }}
                />
              </div>

              {/* Exact Boundaries Legend with Emojis */}
              <div className="flex flex-wrap justify-between gap-2 text-[11px] text-[#94A3B8] tabular-nums">
                {RELATIONSHIP_TIERS.map((t) => (
                  <span
                    key={t.label}
                    className={
                      tierInfo.tierLabel === t.label ? 'font-bold text-[#F8FAFC]' : ''
                    }
                  >
                    {t.emoji} {t.min >= 0 ? `+${t.min}` : t.min} {t.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Inline Character Editor */}
          {editing && (
            <form
              onSubmit={handleSaveDetails}
              className="space-y-3.5 rounded-xl border border-[#232634] bg-[#0D0F15] p-4"
            >
              <p className="text-xs font-bold text-[#F8FAFC]">Edit Profile & AI Personality</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#CBD5E1]">Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-[#2A2E3F] bg-[#12141C] px-3 py-2 text-sm text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#CBD5E1]">Handle</label>
                  <input
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    className="w-full rounded-lg border border-[#2A2E3F] bg-[#12141C] px-3 py-2 text-sm text-[#F8FAFC]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#CBD5E1]">Role / Title</label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-lg border border-[#2A2E3F] bg-[#12141C] px-3 py-2 text-sm text-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#CBD5E1]">Bio</label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-lg border border-[#2A2E3F] bg-[#12141C] px-3 py-2 text-sm text-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#CBD5E1]">
                  Personality (Directly guides AI posts, comments & DMs)
                </label>
                <textarea
                  rows={2}
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                  className="w-full rounded-lg border border-[#2A2E3F] bg-[#12141C] px-3 py-2 text-sm text-[#F8FAFC]"
                />
              </div>

              {!isPlayer && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#CBD5E1]">
                        Special Dynamic
                      </label>
                      <select
                        value={
                          SPECIAL_DYNAMICS.includes(specialDynamic as (typeof SPECIAL_DYNAMICS)[number])
                            ? specialDynamic
                            : '__custom__'
                        }
                        onChange={(e) => setSpecialDynamic(e.target.value)}
                        className="w-full rounded-lg border border-[#2A2E3F] bg-[#12141C] px-3 py-2 text-sm text-[#F8FAFC]"
                      >
                        {SPECIAL_DYNAMICS.map((d) => (
                          <option key={d} value={d}>
                            {getDynamicEmoji(d)} {d}
                          </option>
                        ))}
                        <option value="__custom__">Custom Dynamic...</option>
                      </select>
                      {specialDynamic === '__custom__' && (
                        <input
                          type="text"
                          value={customDynamic}
                          onChange={(e) => setCustomDynamic(e.target.value)}
                          placeholder="Enter custom dynamic..."
                          className="mt-2 w-full rounded-lg border border-[#2A2E3F] bg-[#12141C] px-3 py-2 text-xs text-[#F8FAFC]"
                        />
                      )}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#CBD5E1] tabular-nums">
                        Relationship Score ({tierInfo.emoji} {relationshipScore})
                      </label>
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        value={relationshipScore}
                        onChange={(e) => setRelationshipScore(Number(e.target.value))}
                        className="mt-2 w-full accent-indigo-500"
                      />
                    </div>
                  </div>

                  {!character.isNewsAccount && (
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]">
                        DM Intensity (How often they proactively message you)
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {DM_INTENSITY_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setDmFrequency(opt.value)}
                            className={`rounded-xl border p-2.5 text-left transition-colors ${
                              dmFrequency === opt.value
                                ? 'border-indigo-400 bg-indigo-500/15 text-[#F8FAFC]'
                                : 'border-[#232634] bg-[#12141C] text-[#94A3B8] hover:border-[#3D435C]'
                            }`}
                          >
                            <p className="text-xs font-bold">{opt.label}</p>
                            <p className="mt-0.5 text-[10px] leading-snug opacity-80">
                              {opt.description}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1D202C]">
                {!isPlayer && onDeleteCharacter ? (
                  confirmDelete ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-rose-300">
                        Delete permanently?
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteCharacter(character.id)}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="rounded-lg border border-[#2A2E3F] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:bg-[#181B26]"
                      >
                        Keep
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete Character</span>
                    </button>
                  )
                ) : (
                  <span />
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
                      setConfirmDelete(false);
                    }}
                    className="rounded-lg border border-[#2A2E3F] px-4 py-2 text-xs font-semibold text-[#CBD5E1]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-zinc-200"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Post History */}
          <div>
            <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
              Post History ({accountPosts.length})
            </h4>
            {accountPosts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#2A2E3F] p-4 text-center text-xs text-[#94A3B8]">
                No posts published on the feed yet.
              </p>
            ) : (
              <div className="space-y-3">
                {accountPosts.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-[#232634] bg-[#0D0F15] p-3.5"
                  >
                    <p className="text-xs text-[#94A3B8] tabular-nums">
                      Day {p.dayNumber} · {p.timestamp} · {formatCompactNumber(p.likes)} likes ·{' '}
                      {p.comments.length} replies
                    </p>
                    {p.leakHeadline && (
                      <p className="mt-1 text-xs font-bold text-amber-300">{p.leakHeadline}</p>
                    )}
                    <p className="mt-1 text-sm text-[#E2E8F0]">{p.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
