'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  BadgeCheck,
  Ban,
  Camera,
  ChevronLeft,
  ChevronRight,
  Edit3,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import type { Character, DMFrequency, FeedPost } from '@/lib/types';
import { BUILTIN_PORTRAITS } from '@/lib/avatars';
import { hydrateCharacterPsychology } from '@/lib/data/character-psychology';
import {
  DM_INTENSITY_OPTIONS,
  MAX_CHARACTER_RECENT_MEMORY,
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
  onPublishGossipGirlPost?: (content: string, headline?: string, image?: string) => Promise<void>;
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
  onPublishGossipGirlPost,
}: AccountModalProps) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showPortraitPicker, setShowPortraitPicker] = useState(false);
  const [editingBondTag, setEditingBondTag] = useState(false);
  const [bondCustomInput, setBondCustomInput] = useState('');
  const hydratedCharacter = hydrateCharacterPsychology(character);
  const [name, setName] = useState(character.name);
  const [handle, setHandle] = useState(character.handle);
  const [role, setRole] = useState(character.role);
  const [bio, setBio] = useState(character.bio);
  const [personality, setPersonality] = useState(character.personality);
  const [coreValuesText, setCoreValuesText] = useState(
    (hydratedCharacter.coreValues ?? []).join('\n'),
  );
  const [flawsAndTriggersText, setFlawsAndTriggersText] = useState(
    (hydratedCharacter.flawsAndTriggers ?? []).join('\n'),
  );
  const [publicMaskVsPrivateSelf, setPublicMaskVsPrivateSelf] = useState(
    hydratedCharacter.publicMaskVsPrivateSelf ?? '',
  );
  const [whatDrawsThemToPlayer, setWhatDrawsThemToPlayer] = useState(
    hydratedCharacter.whatDrawsThemToPlayer ?? '',
  );
  const [recentMemoryText, setRecentMemoryText] = useState(
    (hydratedCharacter.recentMemory ?? []).join('\n'),
  );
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

  const isGossipGirlAccount =
    character.id === 'hp-news-gossip-girl' ||
    character.handle.toLowerCase() === '@gossipgirl';
  const [ggBlastHeadline, setGgBlastHeadline] = useState('');
  const [ggBlastText, setGgBlastText] = useState('');
  const [ggBlastSubmitting, setGgBlastSubmitting] = useState(false);
  const [ggBlastError, setGgBlastError] = useState('');

  const handlePublishGgBlast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onPublishGossipGirlPost) return;
    if (!ggBlastText.trim()) {
      setGgBlastError('Write a Gossip Girl blast before publishing.');
      return;
    }
    setGgBlastError('');
    setGgBlastSubmitting(true);
    try {
      await onPublishGossipGirlPost(
        ggBlastText.trim(),
        ggBlastHeadline.trim() || undefined,
      );
      setGgBlastText('');
      setGgBlastHeadline('');
      onClose();
    } catch (err) {
      setGgBlastError(err instanceof Error ? err.message : 'Failed to publish Gossip Girl blast.');
    } finally {
      setGgBlastSubmitting(false);
    }
  };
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
    const parseLines = (raw: string, max: number) =>
      raw
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .slice(0, max);

    onUpdateCharacter({
      ...character,
      name: name.trim() || character.name,
      handle: handle.trim() || character.handle,
      role: role.trim() || character.role,
      bio: bio.trim() || character.bio,
      personality: personality.trim() || character.personality,
      coreValues: !isPlayer && !character.isNewsAccount ? parseLines(coreValuesText, 5) : character.coreValues,
      flawsAndTriggers:
        !isPlayer && !character.isNewsAccount
          ? parseLines(flawsAndTriggersText, 5)
          : character.flawsAndTriggers,
      publicMaskVsPrivateSelf:
        !isPlayer && !character.isNewsAccount
          ? publicMaskVsPrivateSelf.trim()
          : character.publicMaskVsPrivateSelf,
      whatDrawsThemToPlayer:
        !isPlayer && !character.isNewsAccount
          ? whatDrawsThemToPlayer.trim()
          : character.whatDrawsThemToPlayer,
      recentMemory:
        !isPlayer && !character.isNewsAccount
          ? parseLines(recentMemoryText, MAX_CHARACTER_RECENT_MEMORY)
          : character.recentMemory,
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
        maxWidth: 200,
        maxHeight: 200,
        quality: 0.72,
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
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-md"
      >
        <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/[0.12] bg-[#09090B] shadow-2xl">
          {/* Header Bar */}
          <div className="flex items-center justify-between border-b border-white/[0.1] bg-black/80 px-4 py-3.5 sm:px-6 sm:py-4 backdrop-blur-xl">
            <div className="flex items-center gap-2">
              <div>
                <h2 className="flex items-center gap-1.5 text-base font-extrabold text-white">
                  <span>
                    {isPlayer
                      ? 'Your Account'
                      : character.isNewsAccount
                        ? 'Anonymous News Wire'
                        : character.name}
                  </span>
                  <BadgeCheck
                    className={`h-4 w-4 shrink-0 ${
                      character.isNewsAccount
                        ? 'fill-amber-400 text-black'
                        : 'fill-[#1D9BF0] text-black'
                    }`}
                  />
                </h2>
                <p className="text-xs text-zinc-400">
                  {character.handle} · {accountPosts.length} {accountPosts.length === 1 ? 'post' : 'posts'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close account modal"
              className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto">
            {/* X / Instagram Web Cover Banner */}
            <div className="h-24 sm:h-28 bg-gradient-to-r from-sky-500/30 via-fuchsia-500/25 to-rose-500/25 border-b border-white/[0.08]" />

            <div className="p-4 sm:p-6 space-y-5 sm:space-y-6">
              {/* Profile Identity + NPC Reactive Thought Bubble (Instagram Notes / X Profile Style) */}
              <div className="space-y-3">
                {!isPlayer && !character.isNewsAccount && (
                  <div
                    aria-label={`${character.name} thought bubble`}
                    className="relative flex items-start gap-2.5 pl-1"
                  >
                    <div className="mt-4 flex flex-col items-center gap-1 shrink-0" aria-hidden="true">
                      <span className="h-2.5 w-2.5 rounded-full border border-white/[0.2] bg-zinc-900" />
                      <span className="h-1.5 w-1.5 rounded-full border border-white/[0.2] bg-zinc-900 -ml-1.5" />
                    </div>

                    <div className="flex-1 rounded-2xl border border-sky-400/35 bg-zinc-900/90 px-3.5 py-2.5 shadow-lg">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                          💭 Thinking right now
                        </span>
                        {onRefreshThought && (
                          <button
                            type="button"
                            onClick={() => onRefreshThought(character.id)}
                            disabled={isRefreshingThought}
                            aria-label={`Refresh ${character.name}'s thought`}
                            title="Refresh live thought based on your recent activity"
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-zinc-400 hover:bg-white/[0.08] hover:text-white disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${isRefreshingThought ? 'animate-spin text-sky-400' : ''}`}
                            />
                            <span>{isRefreshingThought ? 'Updating...' : 'Refresh'}</span>
                          </button>
                        )}
                      </div>
                      <p className="mt-1 text-xs italic leading-relaxed text-zinc-100">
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
                      <span className="inline-flex rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 p-[2.5px]">
                        <span className="rounded-full bg-black p-[2px]">
                          <AvatarImage
                            src={character.avatar}
                            name={character.name}
                            sizeClass="h-20 w-20"
                          />
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowPortraitPicker((v) => !v)}
                        aria-label="Change profile picture"
                        title="Change Profile Picture"
                        className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.2] bg-zinc-900 text-white shadow-sm hover:bg-zinc-800"
                      >
                        <Camera className="h-4 w-4 text-sky-400" />
                      </button>
                    </div>
                    <div>
                      <h3 className="flex items-center gap-1.5 text-xl font-extrabold text-white">
                        <span>{character.name}</span>
                        <BadgeCheck
                          className={`h-5 w-5 shrink-0 ${
                            character.isNewsAccount
                              ? 'fill-amber-400 text-black'
                              : 'fill-[#1D9BF0] text-black'
                          }`}
                        />
                      </h3>
                      <p className="text-xs font-medium text-zinc-400">
                        {character.handle} · {character.role}
                        {character.faction ? ` · ${character.faction}` : ''}
                      </p>
                      <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-200">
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
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-sky-400/50 bg-sky-500/15 px-3.5 py-1.5 text-xs font-bold text-sky-300 hover:bg-sky-500/25"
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
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/[0.14] bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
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
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#1D9BF0] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#1A8CD8]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Message</span>
                      </button>
                    )}
                    {!isPlayer && onToggleBlock && (
                      <button
                        type="button"
                        onClick={() => onToggleBlock(character.id)}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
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
                <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
                  You blocked {character.name}. Their posts, replies, and DMs are hidden until you unblock them.
                </div>
              )}

              {/* Portrait Picker Drawer */}
              {showPortraitPicker && (
                <div className="rounded-2xl border border-white/[0.1] bg-black p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-white">Change Profile Picture</p>
                    <button
                      type="button"
                      onClick={() => setShowPortraitPicker(false)}
                      className="text-xs font-medium text-zinc-400 hover:text-white"
                    >
                      Close
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-full border border-white/[0.14] bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-800">
                      <span>Upload Local Photo</span>
                      <input type="file" accept="image/*" onChange={handleFileAvatar} className="sr-only" />
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={avatarUrlInput}
                        onChange={(e) => setAvatarUrlInput(e.target.value)}
                        placeholder="Custom image URL..."
                        className="min-w-0 flex-1 rounded-full border border-white/[0.14] bg-zinc-900 px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                      />
                      <button
                        type="button"
                        onClick={handleApplyAvatarUrl}
                        className="rounded-full bg-white px-3.5 py-2 text-xs font-bold text-black hover:bg-zinc-200"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                  {avatarError && <p className="text-xs font-medium text-rose-400">{avatarError}</p>}
                  <div>
                    <p className="mb-2 text-[11px] font-semibold text-zinc-400">Built-In Portraits</p>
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
                          className="overflow-hidden rounded-xl border border-white/[0.1] bg-zinc-900 p-1 hover:border-sky-400"
                        >
                          <AvatarImage src={preset.url} name={preset.label} sizeClass="h-12 w-full rounded-lg" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Key Stats Row (Followers & Reputation ONLY) */}
              <div className="grid grid-cols-2 gap-4 border-y border-white/[0.1] py-4 text-center">
                <div>
                  <p className="text-lg font-extrabold text-white tabular-nums">
                    {formatCompactNumber(character.followers)}
                  </p>
                  <p className="text-xs text-zinc-400">Followers</p>
                </div>
                <div>
                  <p className="text-lg font-extrabold text-sky-400 tabular-nums">
                    {character.reputation} / 100
                  </p>
                  <p className="text-xs text-zinc-400">Reputation (Standard 100+)</p>
                </div>
              </div>

              {/* Open Gossip Girl Account Composer (Player can post anonymously from Gossip Girl; NPCs don't know) */}
              {isGossipGirlAccount && onPublishGossipGirlPost && (
                <form
                  onSubmit={handlePublishGgBlast}
                  className="rounded-2xl border border-rose-500/40 bg-gradient-to-b from-rose-500/[0.12] to-black p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-rose-400" />
                      <h4 className="text-xs font-extrabold text-white">
                        Open Gossip Account — Post as Gossip Girl (@gossipgirl)
                      </h4>
                    </div>
                    <span className="rounded-full border border-rose-400/40 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-300">
                      Secret Identity · NPCs Don&apos;t Know It&apos;s You
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">
                    Anyone with access can drop an anonymous blast from Gossip Girl. The entire campus will react to your rumor without ever knowing you wrote it.
                  </p>
                  <input
                    type="text"
                    value={ggBlastHeadline}
                    onChange={(e) => setGgBlastHeadline(e.target.value)}
                    placeholder="Optional Blast Headline (e.g. SPOTTED: Secret Affair in the Astronomy Tower)..."
                    className="w-full rounded-xl border border-white/[0.14] bg-black px-3 py-2 text-xs font-semibold text-white placeholder:text-zinc-500 focus:border-rose-400 focus:outline-none"
                  />
                  <textarea
                    rows={3}
                    value={ggBlastText}
                    onChange={(e) => setGgBlastText(e.target.value)}
                    placeholder="Spotted: Write your anonymous Gossip Girl blast here... You know you love me. XOXO, Gossip Girl"
                    className="w-full resize-none rounded-xl border border-white/[0.14] bg-black p-3 text-xs leading-relaxed text-white placeholder:text-zinc-500 focus:border-rose-400 focus:outline-none"
                  />
                  {ggBlastError && (
                    <p className="text-xs font-medium text-rose-400">{ggBlastError}</p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={ggBlastSubmitting}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500 via-rose-500 to-fuchsia-600 px-4 py-1.5 text-xs font-bold text-white hover:opacity-95 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>
                        {ggBlastSubmitting ? 'Sending Blast...' : 'Send Anonymous Gossip Girl Blast'}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              {/* Unified Friendship Bar & Specific Bond Tag Selector (for non-player) */}
              {!isPlayer && (
                <div className="rounded-2xl border border-white/[0.1] bg-black p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        Unified Friendship Bar
                      </p>
                      <p className="mt-0.5 text-sm font-extrabold text-white tabular-nums">
                        🤝 Friendship: {tierInfo.friendshipPercent}% · {tierInfo.emoji} {tierInfo.tierLabel}
                      </p>
                    </div>
                    <p className="text-[11px] font-medium text-zinc-400 tabular-nums">
                      Moves up to ±3% per major moment
                      {!character.isNewsAccount && ` · DM: ${dmFrequency.toUpperCase()}`}
                    </p>
                  </div>

                  {/* Unified 0% to 100% Friendship Bar */}
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-900">
                    <div
                      className={`h-full transition-all ${
                        tierInfo.friendshipPercent >= 60
                          ? 'bg-emerald-500'
                          : tierInfo.friendshipPercent <= 35
                            ? 'bg-rose-500'
                            : 'bg-[#1D9BF0]'
                      }`}
                      style={{ width: `${tierInfo.friendshipPercent}%` }}
                    />
                  </div>

                  {/* Unified Tier Milestones */}
                  <div className="flex flex-wrap justify-between gap-2 text-[11px] text-zinc-500 tabular-nums">
                    {RELATIONSHIP_TIERS.map((t) => (
                      <span
                        key={t.label}
                        className={
                          tierInfo.tierLabel === t.label ? 'font-bold text-white' : ''
                        }
                      >
                        {t.emoji} {relationshipScoreToPercent(t.min)}% {t.label}
                      </span>
                    ))}
                  </div>

                  {/* Dedicated Selectable Specific Bond Tag */}
                  <div className="border-t border-white/[0.08] pt-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-400">
                          <Tag className="h-3.5 w-3.5 text-sky-400" />
                          Specific Bond Tag:
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/50 bg-sky-500/15 px-3 py-0.5 text-xs font-bold text-sky-300">
                          <span>{getDynamicEmoji(character.specialDynamic)}</span>
                          <span>{character.specialDynamic}</span>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingBondTag((v) => !v)}
                        className="rounded-full border border-white/[0.14] bg-zinc-900 px-3 py-1 text-[11px] font-semibold text-white hover:border-sky-400"
                      >
                        {editingBondTag ? 'Done' : 'Choose Bond Tag'}
                      </button>
                    </div>

                    {editingBondTag && (
                      <div className="space-y-2 rounded-2xl border border-white/[0.1] bg-[#09090B] p-3">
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
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                  active
                                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                                    : 'border-white/[0.1] bg-zinc-900 text-zinc-300 hover:border-sky-400/60 hover:text-white'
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
                            className="min-w-0 flex-1 rounded-full border border-white/[0.14] bg-black px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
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
                            className="rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-black hover:bg-zinc-200 disabled:opacity-40"
                          >
                            Set Tag
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Character Psychology & Memory Profile (for non-player, non-news) */}
              {!isPlayer && !character.isNewsAccount && !editing && (
                <div className="rounded-2xl border border-white/[0.1] bg-black p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      Psychology &amp; Recent Memory
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setCoreValuesText((hydratedCharacter.coreValues ?? []).join('\n'));
                        setFlawsAndTriggersText(
                          (hydratedCharacter.flawsAndTriggers ?? []).join('\n'),
                        );
                        setPublicMaskVsPrivateSelf(
                          hydratedCharacter.publicMaskVsPrivateSelf ?? '',
                        );
                        setWhatDrawsThemToPlayer(hydratedCharacter.whatDrawsThemToPlayer ?? '');
                        setRecentMemoryText((hydratedCharacter.recentMemory ?? []).join('\n'));
                        setEditing(true);
                      }}
                      className="text-[11px] font-semibold text-sky-400 hover:underline"
                    >
                      Edit Depth
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                        Core Values
                      </p>
                      <ul className="mt-1.5 space-y-1 text-xs text-zinc-200">
                        {(hydratedCharacter.coreValues ?? []).map((val, idx) => (
                          <li key={idx} className="leading-snug">
                            • {val}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                        Flaws &amp; Triggers
                      </p>
                      <ul className="mt-1.5 space-y-1 text-xs text-zinc-200">
                        {(hydratedCharacter.flawsAndTriggers ?? []).map((flaw, idx) => (
                          <li key={idx} className="leading-snug">
                            • {flaw}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#09090B] p-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                        Public vs. Private Persona
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-200">
                        {hydratedCharacter.publicMaskVsPrivateSelf}
                      </p>
                    </div>
                    <div className="border-t border-white/[0.06] pt-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-400">
                        Why They&apos;re Drawn to You
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-200">
                        {hydratedCharacter.whatDrawsThemToPlayer}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Recent Memory ({(hydratedCharacter.recentMemory ?? []).length}/
                      {MAX_CHARACTER_RECENT_MEMORY})
                    </p>
                    {(hydratedCharacter.recentMemory ?? []).length === 0 ? (
                      <p className="mt-1 text-xs text-zinc-500">
                        No shared moments logged yet—DM, comment back-and-forth, or run an Activity
                        together to build memory.
                      </p>
                    ) : (
                      <ul className="mt-1.5 space-y-1 text-xs text-zinc-300">
                        {(hydratedCharacter.recentMemory ?? []).map((note, idx) => (
                          <li key={idx} className="leading-snug">
                            • {note}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* Inline Character Editor */}
              {editing && (
                <form
                  onSubmit={handleSaveDetails}
                  className="space-y-3.5 rounded-2xl border border-white/[0.1] bg-black p-4"
                >
                  <p className="text-xs font-bold text-white">Edit Profile &amp; AI Personality</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-zinc-300">Name</label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-zinc-300">Handle</label>
                      <input
                        type="text"
                        value={handle}
                        onChange={(e) => setHandle(e.target.value)}
                        className="w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-sm text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-300">Role / Title</label>
                    <input
                      type="text"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-300">Bio</label>
                    <textarea
                      rows={2}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      className="w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-300">
                      Personality (Directly guides AI posts, comments &amp; DMs)
                    </label>
                    <textarea
                      rows={2}
                      value={personality}
                      onChange={(e) => setPersonality(e.target.value)}
                      className="w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-sm text-white"
                    />
                  </div>

                  {!isPlayer && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-zinc-300">
                            Specific Bond Tag
                          </label>
                          <select
                            value={
                              SPECIAL_DYNAMICS.includes(specialDynamic as (typeof SPECIAL_DYNAMICS)[number])
                                ? specialDynamic
                                : '__custom__'
                            }
                            onChange={(e) => setSpecialDynamic(e.target.value)}
                            className="w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-sm text-white"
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
                              className="mt-2 w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-xs text-white"
                            />
                          )}
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-zinc-300 tabular-nums">
                            Friendship Bar ({relationshipScoreToPercent(relationshipScore)}%)
                          </label>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={relationshipScore}
                            onChange={(e) => setRelationshipScore(Number(e.target.value))}
                            className="mt-2 w-full accent-sky-400"
                          />
                        </div>
                      </div>

                      {!character.isNewsAccount && (
                        <div className="space-y-3 rounded-2xl border border-white/[0.1] bg-[#09090B] p-3.5">
                          <p className="text-xs font-bold text-white">
                            Character Depth &amp; Memory
                          </p>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-zinc-300">
                                Core Values (one per line)
                              </label>
                              <textarea
                                rows={3}
                                value={coreValuesText}
                                onChange={(e) => setCoreValuesText(e.target.value)}
                                placeholder="e.g. Never betrays inner circle"
                                className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-zinc-300">
                                Flaws &amp; Triggers (one per line)
                              </label>
                              <textarea
                                rows={3}
                                value={flawsAndTriggersText}
                                onChange={(e) => setFlawsAndTriggersText(e.target.value)}
                                placeholder="e.g. Defensive when embarrassed in public"
                                className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-zinc-300">
                              Public vs. Private Persona
                            </label>
                            <textarea
                              rows={2}
                              value={publicMaskVsPrivateSelf}
                              onChange={(e) => setPublicMaskVsPrivateSelf(e.target.value)}
                              placeholder="How their guarded public feed persona contrasts with private DMs & Activities..."
                              className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-zinc-300">
                              Why They&apos;re Drawn to You
                            </label>
                            <textarea
                              rows={2}
                              value={whatDrawsThemToPlayer}
                              onChange={(e) => setWhatDrawsThemToPlayer(e.target.value)}
                              placeholder="What makes the protagonist intriguing, compelling, or hard to ignore..."
                              className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-zinc-300">
                              Recent Memory (one note per line, max {MAX_CHARACTER_RECENT_MEMORY})
                            </label>
                            <textarea
                              rows={3}
                              value={recentMemoryText}
                              onChange={(e) => setRecentMemoryText(e.target.value)}
                              placeholder="Automatically records notable DMs, callouts, and Activities..."
                              className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                            />
                          </div>
                        </div>
                      )}

                      {!character.isNewsAccount && (
                        <div>
                          <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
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
                                    ? 'border-sky-400 bg-sky-500/15 text-white'
                                    : 'border-white/[0.1] bg-[#09090B] text-zinc-400 hover:border-white/[0.25]'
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
                  <div className="space-y-3 rounded-2xl border border-white/[0.1] bg-[#09090B] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-200">
                          Profile Gallery Photos (5 Frames)
                        </label>
                        <p className="text-[11px] text-zinc-400">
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
                            className="flex flex-col gap-2 rounded-xl border border-white/[0.1] bg-black p-2.5 sm:flex-row sm:items-center"
                          >
                            <div className="flex items-center gap-2.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setLightboxIndex(slotIdx)}
                                className="group relative h-12 w-12 overflow-hidden rounded-lg border border-white/[0.14] bg-zinc-900 shrink-0 text-left focus:outline-none focus:ring-1 focus:ring-sky-400"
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
                              <span className="text-xs font-bold text-white w-16">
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
                                className="min-w-0 flex-1 rounded-full border border-white/[0.12] bg-[#09090B] px-3 py-1.5 text-xs text-white placeholder:text-zinc-500"
                              />

                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/[0.14] bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:border-sky-400 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0">
                                <Upload className="h-3.5 w-3.5 text-sky-400" />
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
                                className="rounded-full border border-white/[0.14] px-2.5 py-1.5 text-[11px] font-medium text-zinc-400 hover:bg-zinc-900 hover:text-white whitespace-nowrap"
                              >
                                Reset
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.1]">
                    {!isPlayer && onDeleteCharacter ? (
                      confirmDelete ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-rose-300">
                            Delete permanently?
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteCharacter(character.id)}
                            className="rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="rounded-full border border-white/[0.14] px-3.5 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-900"
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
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
                        className="rounded-full border border-white/[0.14] px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-900"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="rounded-full bg-white px-4 py-2 text-xs font-bold text-black hover:bg-zinc-200"
                      >
                        Save Changes
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Profile Gallery Grid (5 Frames · Instagram Grid Style) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      Profile Gallery (5 Frames)
                    </h4>
                    <p className="text-[11px] text-zinc-500">Click any photo to open full view</p>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/[0.14] bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:border-sky-400 hover:bg-zinc-800 transition-colors">
                    <Upload className="h-3.5 w-3.5 text-sky-400" />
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

                <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                  {activeGalleryPhotos.map((photoUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      className="group relative aspect-square overflow-hidden rounded-xl border border-white/[0.1] bg-black text-left transition-all hover:border-sky-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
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
                <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Post History ({accountPosts.length})
                </h4>
                {accountPosts.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-white/[0.12] bg-black p-4 text-center text-xs text-zinc-500">
                    No posts published on the feed yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {accountPosts.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-2xl border border-white/[0.1] bg-black p-3.5"
                      >
                        <p className="text-xs text-zinc-500 tabular-nums">
                          Day {p.dayNumber} · {p.timestamp} · {formatCompactNumber(p.likes)} likes ·{' '}
                          {p.comments.length} replies
                        </p>
                        {p.leakHeadline && (
                          <p className="mt-1 text-xs font-bold text-rose-400">{p.leakHeadline}</p>
                        )}
                        <p className="mt-1 text-sm text-zinc-100">{p.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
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
                  <h3 className="text-sm font-bold text-white">{character.name}</h3>
                  <span className="text-xs text-zinc-400">{character.handle}</span>
                </div>
                <p className="text-xs font-medium text-sky-400">
                  Gallery Frame {lightboxIndex + 1} of {activeGalleryPhotos.length}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors">
                <Upload className="h-3.5 w-3.5 text-sky-400" />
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
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20 transition-colors"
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
                      ? 'border-sky-400 scale-110 ring-2 ring-sky-400/50 shadow-lg'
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
            <p className="text-[11px] text-zinc-400">
              Use ← and → keys or click thumbnails to browse · Press Esc to close
            </p>
          </div>
        </div>
      )}
    </>
  );
}
