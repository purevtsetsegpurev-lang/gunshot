'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Ban,
  Camera,
  ChevronLeft,
  ChevronRight,
  Edit3,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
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
  relationshipScoreToPercent,
} from '@/lib/game-rules';
import AvatarImage from './AvatarImage';
import { compressImageFile } from '@/lib/image-compression';

export const DEFAULT_GALLERY_PHOTOS = [
  'https://i.pinimg.com/736x/48/a6/9e/48a69e3a2bb373e86aa21370fa83ed84.jpg',
  'https://i.pinimg.com/736x/77/03/6c/77036c43c54f0fe9d6e5f39390775ee6.jpg',
  'https://i.pinimg.com/originals/c2/f7/c6/c2f7c6a82f34bb3f3c9c96682e992687.jpg',
  'https://i.pinimg.com/736x/7c/34/49/7c34491a3250a393813b5d42c6583ad8.jpg',
  'https://i.pinimg.com/736x/f5/37/64/f537641d4ef73df08eefb55aaad6fede.jpg',
];

export function getEffectiveGalleryPhotos(photos?: string[]): string[] {
  const result: string[] = [];
  for (let i = 0; i < 5; i++) {
    result.push(photos?.[i] || DEFAULT_GALLERY_PHOTOS[i]);
  }
  return result;
}

interface AccountModalProps {
  character: Character;
  isPlayer: boolean;
  posts: FeedPost[];
  isRefreshingThought?: boolean;
  onRefreshThought?: (characterId: string) => void;
  onClose: () => void;
  onUpdateCharacter: (updated: Character) => void;
  onStartDm: (characterId: string) => void;
  onToggleBlock?: (characterId: string) => void;
  onDeleteCharacter?: (characterId: string) => void;
  onOpenProfiles?: () => void;
}

export default function AccountModal({
  character,
  isPlayer,
  posts,
  isRefreshingThought = false,
  onRefreshThought,
  onClose,
  onUpdateCharacter,
  onStartDm,
  onToggleBlock,
  onDeleteCharacter,
  onOpenProfiles,
}: AccountModalProps) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showPortraitPicker, setShowPortraitPicker] = useState(false);
  const [editingBondTag, setEditingBondTag] = useState(false);
  const [bondCustomInput, setBondCustomInput] = useState('');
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

  const [galleryPhotos, setGalleryPhotos] = useState<string[]>(() =>
    getEffectiveGalleryPhotos(character.galleryPhotos),
  );
  const [galleryError, setGalleryError] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const activeGalleryPhotos = getEffectiveGalleryPhotos(
    editing ? galleryPhotos : character.galleryPhotos ?? galleryPhotos,
  );

  const tierInfo = getRelationshipTierInfo(editing ? relationshipScore : character.relationshipScore);
  const accountPosts = posts.filter((p) => p.authorId === character.id);

  // Keyboard navigation for Lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : 4));
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev !== null && prev < 4 ? prev + 1 : 0));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex]);

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedDynamic =
      specialDynamic === '__custom__' && customDynamic.trim()
        ? customDynamic.trim()
        : specialDynamic;
    const sanitizedPhotos = galleryPhotos.map(
      (u, idx) => (u && u.trim() ? u.trim() : DEFAULT_GALLERY_PHOTOS[idx]),
    );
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
      galleryPhotos: sanitizedPhotos,
    });
    setEditing(false);
  };

  const handleUploadGalleryPhoto = async (
    slotIdx: number,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 800,
        maxHeight: 800,
        quality: 0.8,
        mimeType: 'image/jpeg',
      });
      if (compressed) {
        const next = [...galleryPhotos];
        next[slotIdx] = compressed;
        setGalleryPhotos(next);
        setGalleryError('');
        // Also auto-save if uploading outside of edit mode
        if (!editing) {
          onUpdateCharacter({
            ...character,
            galleryPhotos: next,
          });
        }
      }
    } catch {
      setGalleryError('Failed to process image.');
    }
    e.target.value = '';
  };

  const handleDirectUploadToGallery = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 800,
        maxHeight: 800,
        quality: 0.8,
        mimeType: 'image/jpeg',
      });
      if (compressed) {
        const current = getEffectiveGalleryPhotos(character.galleryPhotos ?? galleryPhotos);
        const next = [...current];
        const targetIndex = lightboxIndex !== null ? lightboxIndex : 0;
        next[targetIndex] = compressed;
        setGalleryPhotos(next);
        onUpdateCharacter({
          ...character,
          galleryPhotos: next,
        });
        setGalleryError('');
      }
    } catch {
      setGalleryError('Failed to process image.');
    }
    e.target.value = '';
  };

  const handleFileAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
        onUpdateCharacter({ ...character, avatar: compressed });
        setAvatarError('');
        setShowPortraitPicker(false);
      }
    } catch {
      setAvatarError('Failed to process photo.');
    }
    e.target.value = '';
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
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${character.name} account page`}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm"
      >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#2E2621] bg-[#161210] shadow-2xl">
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-[#2E2621] px-4 py-3.5 sm:px-6 sm:py-4">
          <div>
            <h2 className="text-base font-bold text-[#FAF6F0]">
              {isPlayer
                ? 'Your Account'
                : character.isNewsAccount
                  ? 'Anonymous News Wire'
                  : 'Character Account'}
            </h2>
            <p className="text-xs text-[#A89B8E]">{character.handle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#A89B8E] hover:bg-[#201A16] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
          {/* Profile Identity + NPC Reactive Thought Bubble */}
          <div className="space-y-3">
            {!isPlayer && !character.isNewsAccount && (
              <div
                aria-label={`${character.name} thought bubble`}
                className="relative flex items-start gap-2.5 pl-1"
              >
                {/* Trailing thought circles connecting toward avatar below */}
                <div className="mt-4 flex flex-col items-center gap-1 shrink-0" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full border border-[#3D322B] bg-[#201A16]" />
                  <span className="h-1.5 w-1.5 rounded-full border border-[#3D322B] bg-[#201A16] -ml-1.5" />
                </div>

                <div className="flex-1 rounded-2xl border border-amber-500/35 bg-[#201A16] px-3.5 py-2.5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      💭 Thinking right now
                    </span>
                    {onRefreshThought && (
                      <button
                        type="button"
                        onClick={() => onRefreshThought(character.id)}
                        disabled={isRefreshingThought}
                        aria-label={`Refresh ${character.name}'s thought`}
                        title="Refresh live thought based on your recent activity"
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-[#A89B8E] hover:bg-[#2E2621] hover:text-[#FAF6F0] disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${isRefreshingThought ? 'animate-spin text-amber-400' : ''}`}
                        />
                        <span>{isRefreshingThought ? 'Updating...' : 'Refresh'}</span>
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-xs italic leading-relaxed text-[#FAF6F0]">
                    {isRefreshingThought && !character.thoughtBubble
                      ? 'Processing what you just did...'
                      : `“${
                          character.thoughtBubble ||
                          `Keeping an eye on your moves around here (${character.specialDynamic}).`
                        }”`}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-4">
                <div className="relative shrink-0">
                  <AvatarImage
                    src={character.avatar}
                    name={character.name}
                    sizeClass="h-20 w-20 ring-2 ring-[#3D322B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPortraitPicker((v) => !v)}
                    aria-label="Change profile picture"
                    title="Change Profile Picture"
                    className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-[#3D322B] bg-[#201A16] text-[#FAF6F0] shadow-sm hover:bg-[#2E2621]"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                </div>
                <div>
                  <h3 className="text-xl font-bold text-[#FAF6F0]">{character.name}</h3>
                  <p className="text-xs font-medium text-[#A89B8E]">
                    {character.handle} · {character.role}
                    {character.faction ? ` · ${character.faction}` : ''}
                  </p>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-[#D6C9BA]">
                    {character.bio}
                  </p>
                </div>
              </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              {isPlayer && onOpenProfiles && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfiles();
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  <span>Switch Profile</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditing((v) => !v);
                  setConfirmDelete(false);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#3D322B] bg-[#201A16] px-3.5 py-2 text-xs font-semibold text-[#FAF6F0] hover:border-[#524339]"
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
          </div>

          {!isPlayer && character.isBlocked && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
              You blocked {character.name}. Their posts, replies, and DMs are hidden until you unblock them.
            </div>
          )}

          {/* Portrait Picker Drawer */}
          {showPortraitPicker && (
            <div className="rounded-xl border border-[#2E2621] bg-[#100D0B] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#FAF6F0]">Change Profile Picture</p>
                <button
                  type="button"
                  onClick={() => setShowPortraitPicker(false)}
                  className="text-xs font-medium text-[#A89B8E] hover:text-white"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#3D322B] bg-[#201A16] px-3 py-2 text-xs font-semibold text-[#FAF6F0] hover:border-[#524339]">
                  <span>Upload Local Photo</span>
                  <input type="file" accept="image/*" onChange={handleFileAvatar} className="sr-only" />
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="url"
                    value={avatarUrlInput}
                    onChange={(e) => setAvatarUrlInput(e.target.value)}
                    placeholder="Custom image URL..."
                    className="min-w-0 flex-1 rounded-lg border border-[#3D322B] bg-[#161210] px-3 py-2 text-xs text-[#FAF6F0] placeholder:text-[#786B5E]"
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
                <p className="mb-2 text-[11px] font-semibold text-[#A89B8E]">Built-In Portraits</p>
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
                      className="overflow-hidden rounded-xl border border-[#3D322B] bg-[#201A16] p-1 hover:border-amber-400"
                    >
                      <AvatarImage src={preset.url} name={preset.label} sizeClass="h-12 w-full rounded-lg" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Key Stats Row (Followers & Reputation ONLY — No Aura) */}
          <div className="grid grid-cols-2 gap-4 border-y border-[#2E2621] py-4 text-center">
            <div>
              <p className="text-lg font-bold text-[#FAF6F0] tabular-nums">
                {formatCompactNumber(character.followers)}
              </p>
              <p className="text-xs text-[#A89B8E]">Followers</p>
            </div>
            <div>
              <p className="text-lg font-bold text-[#FAF6F0] tabular-nums">
                {character.reputation} / 100
              </p>
              <p className="text-xs text-[#A89B8E]">Reputation</p>
            </div>
          </div>

          {/* Unified Friendship Bar & Specific Bond Tag Selector (for non-player) */}
          {!isPlayer && (
            <div className="rounded-xl border border-[#2E2621] bg-[#100D0B] p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A89B8E]">
                    Unified Friendship Bar
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#FAF6F0] tabular-nums">
                    🤝 Friendship: {tierInfo.friendshipPercent}% · {tierInfo.emoji} {tierInfo.tierLabel}
                  </p>
                </div>
                <p className="text-[11px] font-medium text-[#A89B8E] tabular-nums">
                  Moves up to ±3% per major moment
                  {!character.isNewsAccount && ` · DM: ${dmFrequency.toUpperCase()}`}
                </p>
              </div>

              {/* Unified 0% to 100% Friendship Bar (same bar regardless of bond type) */}
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#261F1A]">
                <div
                  className={`h-full transition-all ${
                    tierInfo.friendshipPercent >= 60
                      ? 'bg-emerald-500'
                      : tierInfo.friendshipPercent <= 35
                        ? 'bg-rose-500'
                        : 'bg-amber-400'
                  }`}
                  style={{ width: `${tierInfo.friendshipPercent}%` }}
                />
              </div>

              {/* Unified Tier Milestones */}
              <div className="flex flex-wrap justify-between gap-2 text-[11px] text-[#A89B8E] tabular-nums">
                {RELATIONSHIP_TIERS.map((t) => (
                  <span
                    key={t.label}
                    className={
                      tierInfo.tierLabel === t.label ? 'font-bold text-[#FAF6F0]' : ''
                    }
                  >
                    {t.emoji} {relationshipScoreToPercent(t.min)}% {t.label}
                  </span>
                ))}
              </div>

              {/* Dedicated Selectable Specific Bond Tag */}
              <div className="border-t border-[#2E2621] pt-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A89B8E]">
                      <Tag className="h-3.5 w-3.5 text-amber-400" />
                      Specific Bond Tag:
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                      <span>{getDynamicEmoji(character.specialDynamic)}</span>
                      <span>{character.specialDynamic}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingBondTag((v) => !v)}
                    className="rounded-lg border border-[#3D322B] bg-[#201A16] px-2.5 py-1 text-[11px] font-semibold text-[#FAF6F0] hover:border-amber-400"
                  >
                    {editingBondTag ? 'Done' : 'Choose Bond Tag'}
                  </button>
                </div>

                {editingBondTag && (
                  <div className="space-y-2 rounded-xl border border-[#2E2621] bg-[#161210] p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {SPECIAL_DYNAMICS.map((bond) => {
                        const active = character.specialDynamic === bond;
                        return (
                          <button
                            key={bond}
                            type="button"
                            onClick={() => {
                              setSpecialDynamic(bond);
                              onUpdateCharacter({ ...character, specialDynamic: bond });
                              setEditingBondTag(false);
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                : 'border-[#3D322B] bg-[#201A16] text-[#D6C9BA] hover:border-amber-400/60 hover:text-white'
                            }`}
                          >
                            <span>{getDynamicEmoji(bond)}</span>
                            <span>{bond}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={bondCustomInput}
                        onChange={(e) => setBondCustomInput(e.target.value)}
                        placeholder="Or type your own custom bond tag (e.g. Childhood Promise)..."
                        aria-label="Custom bond tag"
                        className="min-w-0 flex-1 rounded-lg border border-[#3D322B] bg-[#100D0B] px-3 py-1.5 text-xs text-[#FAF6F0] placeholder:text-[#786B5E] focus:border-amber-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!bondCustomInput.trim()}
                        onClick={() => {
                          const nextBond = bondCustomInput.trim();
                          if (!nextBond) return;
                          setSpecialDynamic(nextBond);
                          onUpdateCharacter({ ...character, specialDynamic: nextBond });
                          setBondCustomInput('');
                          setEditingBondTag(false);
                        }}
                        className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-zinc-200 disabled:opacity-40"
                      >
                        Set Tag
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Inline Character Editor */}
          {editing && (
            <form
              onSubmit={handleSaveDetails}
              className="space-y-3.5 rounded-xl border border-[#2E2621] bg-[#100D0B] p-4"
            >
              <p className="text-xs font-bold text-[#FAF6F0]">Edit Profile & AI Personality</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#D6C9BA]">Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-[#3D322B] bg-[#161210] px-3 py-2 text-sm text-[#FAF6F0]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#D6C9BA]">Handle</label>
                  <input
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    className="w-full rounded-lg border border-[#3D322B] bg-[#161210] px-3 py-2 text-sm text-[#FAF6F0]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#D6C9BA]">Role / Title</label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-lg border border-[#3D322B] bg-[#161210] px-3 py-2 text-sm text-[#FAF6F0]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#D6C9BA]">Bio</label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-lg border border-[#3D322B] bg-[#161210] px-3 py-2 text-sm text-[#FAF6F0]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#D6C9BA]">
                  Personality (Directly guides AI posts, comments & DMs)
                </label>
                <textarea
                  rows={2}
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                  className="w-full rounded-lg border border-[#3D322B] bg-[#161210] px-3 py-2 text-sm text-[#FAF6F0]"
                />
              </div>

              {!isPlayer && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#D6C9BA]">
                        Specific Bond Tag
                      </label>
                      <select
                        value={
                          SPECIAL_DYNAMICS.includes(specialDynamic as (typeof SPECIAL_DYNAMICS)[number])
                            ? specialDynamic
                            : '__custom__'
                        }
                        onChange={(e) => setSpecialDynamic(e.target.value)}
                        className="w-full rounded-lg border border-[#3D322B] bg-[#161210] px-3 py-2 text-sm text-[#FAF6F0]"
                      >
                        {SPECIAL_DYNAMICS.map((d) => (
                          <option key={d} value={d}>
                            {getDynamicEmoji(d)} {d}
                          </option>
                        ))}
                        <option value="__custom__">Custom Bond Tag...</option>
                      </select>
                      {specialDynamic === '__custom__' && (
                        <input
                          type="text"
                          value={customDynamic}
                          onChange={(e) => setCustomDynamic(e.target.value)}
                          placeholder="Enter custom bond tag..."
                          className="mt-2 w-full rounded-lg border border-[#3D322B] bg-[#161210] px-3 py-2 text-xs text-[#FAF6F0]"
                        />
                      )}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#D6C9BA] tabular-nums">
                        Friendship Bar ({relationshipScoreToPercent(relationshipScore)}%)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={relationshipScore}
                        onChange={(e) => setRelationshipScore(Number(e.target.value))}
                        className="mt-2 w-full accent-amber-500"
                      />
                    </div>
                  </div>

                  {!character.isNewsAccount && (
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#D6C9BA]">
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
                                ? 'border-amber-400 bg-amber-500/15 text-[#FAF6F0]'
                                : 'border-[#2E2621] bg-[#161210] text-[#A89B8E] hover:border-[#524339]'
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

              {/* Profile Gallery Photos (5 Frames) */}
              <div className="space-y-3 rounded-xl border border-[#2E2621] bg-[#161210] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#D6C9BA]">
                      Profile Gallery Photos (5 Frames)
                    </label>
                    <p className="text-[11px] text-[#A89B8E]">
                      Upload photos directly from your device or paste aesthetic image URLs.
                    </p>
                  </div>
                </div>

                {galleryError && (
                  <p className="text-xs font-medium text-rose-400">{galleryError}</p>
                )}

                <div className="space-y-2.5">
                  {[0, 1, 2, 3, 4].map((slotIdx) => {
                    const currentUrl =
                      galleryPhotos[slotIdx] || DEFAULT_GALLERY_PHOTOS[slotIdx];
                    return (
                      <div
                        key={slotIdx}
                        className="flex flex-col gap-2 rounded-xl border border-[#2E2621] bg-[#161210] p-2.5 sm:flex-row sm:items-center"
                      >
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setLightboxIndex(slotIdx)}
                            className="group relative h-12 w-12 overflow-hidden rounded-lg border border-[#3D322B] bg-[#201A16] shrink-0 text-left focus:outline-none focus:ring-1 focus:ring-amber-400"
                            title="Click to preview full photo"
                          >
                            <img
                              src={currentUrl}
                              alt={`Frame ${slotIdx + 1}`}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition-transform group-hover:scale-105"
                            />
                            <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                              <ZoomIn className="h-3.5 w-3.5 text-white" />
                            </div>
                          </button>
                          <span className="text-xs font-bold text-[#FAF6F0] w-16">
                            Frame {slotIdx + 1}
                          </span>
                        </div>

                        <div className="flex flex-wrap flex-1 items-center gap-2 min-w-0">
                          <input
                            type="url"
                            value={galleryPhotos[slotIdx] ?? ''}
                            onChange={(e) => {
                              const next = [...galleryPhotos];
                              next[slotIdx] = e.target.value;
                              setGalleryPhotos(next);
                            }}
                            placeholder="Image URL or upload from device →"
                            className="min-w-0 flex-1 rounded-lg border border-[#3D322B] bg-[#100D0B] px-3 py-1.5 text-xs text-[#FAF6F0] placeholder:text-[#786B5E]"
                          />

                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#3D322B] bg-[#201A16] px-3 py-1.5 text-xs font-semibold text-[#FAF6F0] hover:border-amber-400 hover:bg-[#261F1A] transition-colors whitespace-nowrap shrink-0">
                            <Upload className="h-3.5 w-3.5 text-amber-400" />
                            <span>From Device</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleUploadGalleryPhoto(slotIdx, e)}
                              className="sr-only"
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() => {
                              const next = [...galleryPhotos];
                              next[slotIdx] = DEFAULT_GALLERY_PHOTOS[slotIdx];
                              setGalleryPhotos(next);
                            }}
                            title="Reset to default Pinterest aesthetic"
                            className="rounded-lg border border-[#3D322B] px-2 py-1.5 text-[11px] font-medium text-[#A89B8E] hover:bg-[#201A16] hover:text-[#FAF6F0] whitespace-nowrap"
                          >
                            Reset
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#201A16]">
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
                        className="rounded-lg border border-[#3D322B] px-3 py-1.5 text-xs font-semibold text-[#D6C9BA] hover:bg-[#201A16]"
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
                    className="rounded-lg border border-[#3D322B] px-4 py-2 text-xs font-semibold text-[#D6C9BA]"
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

          {/* Profile Gallery Grid (5 Frames) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#A89B8E]">
                  Profile Gallery (5 Frames)
                </h4>
                <p className="text-[11px] text-[#786B5E]">Click any photo to open full view</p>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#3D322B] bg-[#201A16] px-3 py-1.5 text-xs font-semibold text-[#FAF6F0] hover:border-amber-400 hover:bg-[#261F1A] transition-colors">
                <Upload className="h-3.5 w-3.5 text-amber-400" />
                <span>Upload from Device</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleDirectUploadToGallery(e)}
                  className="sr-only"
                />
              </label>
            </div>

            {galleryError && (
              <p className="text-xs font-medium text-rose-400">{galleryError}</p>
            )}

            <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
              {activeGalleryPhotos.map((photoUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className="group relative aspect-square overflow-hidden rounded-xl border border-[#2E2621] bg-[#100D0B] text-left transition-all hover:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  title={`Open Frame ${idx + 1} in full view`}
                >
                  <img
                    src={photoUrl}
                    alt={`${character.name} gallery frame ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/45 opacity-0 backdrop-blur-[1px] transition-opacity group-hover:opacity-100">
                    <ZoomIn className="h-5 w-5 text-white drop-shadow" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white drop-shadow">
                      Expand
                    </span>
                  </div>
                  <span className="pointer-events-none absolute top-1 left-1 rounded bg-black/70 px-1 py-0.5 text-[9px] font-bold text-white/90 backdrop-blur-sm">
                    #{idx + 1}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Post History */}
          <div>
            <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#A89B8E]">
              Post History ({accountPosts.length})
            </h4>
            {accountPosts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#3D322B] p-4 text-center text-xs text-[#A89B8E]">
                No posts published on the feed yet.
              </p>
            ) : (
              <div className="space-y-3">
                {accountPosts.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-[#2E2621] bg-[#100D0B] p-3.5"
                  >
                    <p className="text-xs text-[#A89B8E] tabular-nums">
                      Day {p.dayNumber} · {p.timestamp} · {formatCompactNumber(p.likes)} likes ·{' '}
                      {p.comments.length} replies
                    </p>
                    {p.leakHeadline && (
                      <p className="mt-1 text-xs font-bold text-amber-300">{p.leakHeadline}</p>
                    )}
                    <p className="mt-1 text-sm text-[#EDE5DA]">{p.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>

      {/* Lightbox / Expanded Photo Viewer */}
      {lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Expanded Gallery Photo"
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-[70] flex flex-col items-center justify-between bg-black/95 p-4 sm:p-6 backdrop-blur-md animate-in fade-in duration-150"
        >
          {/* Lightbox Top Header */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-4xl items-center justify-between gap-4 border-b border-white/10 pb-3"
          >
            <div className="flex items-center gap-3">
              <AvatarImage
                src={character.avatar}
                name={character.name}
                sizeClass="h-9 w-9 ring-1 ring-white/20"
              />
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[#FAF6F0]">{character.name}</h3>
                  <span className="text-xs text-[#A89B8E]">{character.handle}</span>
                </div>
                <p className="text-xs font-medium text-amber-400">
                  Gallery Frame {lightboxIndex + 1} of {activeGalleryPhotos.length}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors">
                <Upload className="h-3.5 w-3.5 text-amber-300" />
                <span className="hidden sm:inline">Replace from Device</span>
                <span className="sm:hidden">Replace</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadGalleryPhoto(lightboxIndex, e)}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close enlarged photo"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white/20 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Lightbox Center Image & Navigation */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex flex-1 w-full max-w-4xl items-center justify-center py-4 my-auto overflow-hidden"
          >
            <button
              type="button"
              onClick={() =>
                setLightboxIndex((prev) =>
                  prev !== null && prev > 0 ? prev - 1 : activeGalleryPhotos.length - 1,
                )
              }
              aria-label="Previous photo"
              className="absolute left-2 sm:left-4 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white backdrop-blur-sm hover:bg-black/90 hover:scale-105 transition-all shadow-2xl"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>

            <div className="flex items-center justify-center max-h-[72vh] max-w-full">
              <img
                src={activeGalleryPhotos[lightboxIndex]}
                alt={`${character.name} enlarged photo ${lightboxIndex + 1}`}
                referrerPolicy="no-referrer"
                className="max-h-[72vh] max-w-[85vw] rounded-2xl object-contain shadow-2xl ring-1 ring-white/15"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setLightboxIndex((prev) =>
                  prev !== null && prev < activeGalleryPhotos.length - 1 ? prev + 1 : 0,
                )
              }
              aria-label="Next photo"
              className="absolute right-2 sm:right-4 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white backdrop-blur-sm hover:bg-black/90 hover:scale-105 transition-all shadow-2xl"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>

          {/* Lightbox Bottom Thumbnails & Hints */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-2 pt-2 border-t border-white/10 w-full max-w-4xl"
          >
            <div className="flex items-center gap-2">
              {activeGalleryPhotos.map((photoUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  aria-label={`Jump to frame ${idx + 1}`}
                  className={`h-11 w-11 overflow-hidden rounded-lg border-2 transition-all ${
                    idx === lightboxIndex
                      ? 'border-amber-400 scale-110 ring-2 ring-amber-400/50 shadow-lg'
                      : 'border-white/20 opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={photoUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#A89B8E]">
              Use ← and → keys or click thumbnails to browse · Press Esc to close
            </p>
          </div>
        </div>
      )}
    </>
  );
}
