'use client';

import React, { useState } from 'react';
import { Sparkles, Upload, X } from 'lucide-react';
import type { Character, DMFrequency } from '@/lib/types';
import { BUILTIN_PORTRAITS, makePortraitSvg } from '@/lib/avatars';
import {
  DM_INTENSITY_OPTIONS,
  SPECIAL_DYNAMICS,
  clampRelationship,
  getDynamicEmoji,
  getRelationshipTierInfo,
  isSafeImageUrl,
} from '@/lib/game-rules';
import AvatarImage from './AvatarImage';
import { getApiHeaders } from '@/lib/api-client';
import { DEFAULT_GALLERY_PHOTOS } from './AccountModal';
import { compressImageFile } from '@/lib/image-compression';
import { hydrateCharacterPsychology } from '@/lib/data/character-psychology';

interface CharacterCreatorModalProps {
  universeName: string;
  universeSetting: string;
  onClose: () => void;
  onCreate: (char: Character) => void;
}

export default function CharacterCreatorModal({
  universeName,
  universeSetting,
  onClose,
  onCreate,
}: CharacterCreatorModalProps) {
  const [aiConcept, setAiConcept] = useState('');
  const [generating, setGenerating] = useState(false);

  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [role, setRole] = useState('');
  const [bio, setBio] = useState('');
  const [personality, setPersonality] = useState('');
  const [coreValuesText, setCoreValuesText] = useState('');
  const [flawsAndTriggersText, setFlawsAndTriggersText] = useState('');
  const [publicMaskVsPrivateSelf, setPublicMaskVsPrivateSelf] = useState('');
  const [whatDrawsThemToPlayer, setWhatDrawsThemToPlayer] = useState('');
  const [specialDynamic, setSpecialDynamic] = useState<string>('Friends');
  const [relationshipScore, setRelationshipScore] = useState(0);
  const [dmFrequency, setDmFrequency] = useState<DMFrequency>('medium');
  const [isNewsAccount, setIsNewsAccount] = useState(false);
  const [avatar, setAvatar] = useState(BUILTIN_PORTRAITS[4].url);
  const [customAvatarUrl, setCustomAvatarUrl] = useState('');
  const [galleryPhotos, setGalleryPhotos] = useState<string[]>([...DEFAULT_GALLERY_PHOTOS]);
  const [error, setError] = useState('');

  const tierInfo = getRelationshipTierInfo(relationshipScore);

  const handleGenerateWithAi = async () => {
    if (!aiConcept.trim()) {
      setError('Describe the character idea first before generating with AI.');
      return;
    }
    setError('');
    setGenerating(true);
    try {
      const res = await fetch('/api/ai/generate-character', {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({
          universeName,
          universeSetting,
          concept: aiConcept.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate character.');
      }
      setName(data.name || '');
      setHandle(data.handle || '');
      setRole(data.role || '');
      setBio(data.bio || '');
      setPersonality(data.personality || '');
      setCoreValuesText(Array.isArray(data.coreValues) ? data.coreValues.join('\n') : '');
      setFlawsAndTriggersText(
        Array.isArray(data.flawsAndTriggers) ? data.flawsAndTriggers.join('\n') : '',
      );
      setPublicMaskVsPrivateSelf(data.publicMaskVsPrivateSelf || '');
      setWhatDrawsThemToPlayer(data.whatDrawsThemToPlayer || '');
      setSpecialDynamic(data.specialDynamic || 'Friends');
      setRelationshipScore(0);
      if (data.dmFrequency === 'low' || data.dmFrequency === 'medium' || data.dmFrequency === 'high') {
        setDmFrequency(data.dmFrequency);
      }
      setIsNewsAccount(Boolean(data.isNewsAccount));
      const initials = (data.name || 'NC')
        .split(/\s+/)
        .map((p: string) => p[0])
        .join('')
        .slice(0, 2);
      setAvatar(makePortraitSvg(initials || 'NC', '#09090B', '#000000', '#1D9BF0'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
        setAvatar(compressed);
        setError('');
      }
    } catch {
      setError('Failed to process image.');
    }
    e.target.value = '';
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
        setError('');
      }
    } catch {
      setError('Failed to process image.');
    }
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !handle.trim() || !role.trim() || !personality.trim()) {
      setError('Name, handle, role, and personality are required.');
      return;
    }
    const cleanHandle = handle.trim().startsWith('@') ? handle.trim() : `@${handle.trim()}`;
    const parseLines = (raw: string) =>
      raw
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .slice(0, 5);
    const parsedValues = parseLines(coreValuesText);
    const parsedFlaws = parseLines(flawsAndTriggersText);
    onCreate(
      hydrateCharacterPsychology({
        id: `custom-char-${Date.now()}`,
        name: name.trim(),
        handle: cleanHandle,
        role: role.trim(),
        bio: bio.trim() || `${role.trim()} in ${universeName}.`,
        avatar,
        personality: personality.trim(),
        coreValues: parsedValues.length > 0 ? parsedValues : undefined,
        flawsAndTriggers: parsedFlaws.length > 0 ? parsedFlaws : undefined,
        publicMaskVsPrivateSelf: publicMaskVsPrivateSelf.trim() || undefined,
        whatDrawsThemToPlayer: whatDrawsThemToPlayer.trim() || undefined,
        recentMemory: [],
        isNewsAccount,
        followers: Math.floor(2500 + Math.random() * 45000),
        reputation: 70,
        relationshipScore: clampRelationship(relationshipScore),
        specialDynamic: specialDynamic.trim() || 'Acquaintance',
        dmFrequency: isNewsAccount ? 'low' : dmFrequency,
        galleryPhotos: galleryPhotos.filter((u) => u.trim().length > 0).slice(0, 5),
      }),
    );
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create New Character"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-white/[0.12] bg-[#09090B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <h2 className="text-base font-bold text-white">New Character</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close character creator"
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6">
          {/* AI Generator Box */}
          <div className="rounded-2xl border border-white/[0.1] bg-black p-3.5 space-y-2">
            <label htmlFor="ai-char-concept" className="block text-xs font-bold text-white">
              Generate with AI (Optional)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="ai-char-concept"
                type="text"
                value={aiConcept}
                onChange={(e) => setAiConcept(e.target.value)}
                placeholder="e.g. Slytherin transfer who secretly works for the Order"
                className="flex-1 rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerateWithAi}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#1D9BF0] px-4 py-2 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-50 whitespace-nowrap transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{generating ? 'Generating...' : 'Generate with AI'}</span>
              </button>
            </div>
          </div>

          {/* Portrait Picker */}
          <div className="flex flex-wrap items-center gap-3">
            <AvatarImage src={avatar} name={name || 'New'} sizeClass="h-14 w-14 ring-1 ring-white/15" />
            <label className="cursor-pointer rounded-xl border border-white/[0.12] bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors">
              Upload Photo
              <input type="file" accept="image/*" onChange={handleUploadPhoto} className="sr-only" />
            </label>
            <div className="flex flex-1 gap-1.5">
              <input
                type="url"
                value={customAvatarUrl}
                onChange={(e) => setCustomAvatarUrl(e.target.value)}
                placeholder="Custom portrait URL..."
                className="min-w-0 flex-1 rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (isSafeImageUrl(customAvatarUrl)) {
                    setAvatar(customAvatarUrl.trim());
                    setCustomAvatarUrl('');
                  } else {
                    setError('Enter a valid image URL.');
                  }
                }}
                className="rounded-xl border border-white/[0.12] bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                Use
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Character name"
                className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">Handle</label>
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@handle"
                className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-300">Role / Title</label>
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Rival Seeker, Investigative Journalist"
              className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-300">Bio</label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Short social media bio..."
              className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-300">
              Personality (Shapes AI posts, comments &amp; DMs)
            </label>
            <textarea
              rows={2}
              value={personality}
              onChange={(e) => setPersonality(e.target.value)}
              placeholder="Describe their voice, flaws, secrets, and attitude..."
              className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          {!isNewsAccount && (
            <div className="space-y-3 rounded-2xl border border-white/[0.1] bg-black p-3.5">
              <p className="text-xs font-bold text-white">
                Character Depth (Optional · AI fills automatically)
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Core Values (one per line)
                  </label>
                  <textarea
                    rows={2}
                    value={coreValuesText}
                    onChange={(e) => setCoreValuesText(e.target.value)}
                    placeholder="2-3 lines they won't cross..."
                    className="w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Flaws &amp; Triggers (one per line)
                  </label>
                  <textarea
                    rows={2}
                    value={flawsAndTriggersText}
                    onChange={(e) => setFlawsAndTriggersText(e.target.value)}
                    placeholder="Insecurities, pride, blind spots..."
                    className="w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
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
                  placeholder="How they act on the feed vs. privately in DMs & Activities..."
                  className="w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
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
                  placeholder="Curiosity, rivalry spark, shared secret, protective instinct..."
                  className="w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">
                Special Dynamic
              </label>
              <select
                value={specialDynamic}
                onChange={(e) => setSpecialDynamic(e.target.value)}
                className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
              >
                {SPECIAL_DYNAMICS.map((d) => (
                  <option key={d} value={d}>
                    {getDynamicEmoji(d)} {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300 tabular-nums">
                Friendship ({tierInfo.emoji} {tierInfo.tierLabel} · {tierInfo.friendshipPercent}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={relationshipScore}
                onChange={(e) => setRelationshipScore(Number(e.target.value))}
                className="mt-2 w-full accent-sky-500"
              />
            </div>
          </div>

          {!isNewsAccount && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                DM Intensity
              </label>
              <div className="grid grid-cols-3 gap-2">
                {DM_INTENSITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDmFrequency(opt.value)}
                    className={`rounded-xl border p-2 text-left transition-colors ${
                      dmFrequency === opt.value
                        ? 'border-sky-400 bg-sky-500/15 text-white'
                        : 'border-white/[0.08] bg-black text-zinc-400 hover:border-white/25'
                    }`}
                  >
                    <p className="text-xs font-bold">{opt.label}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
            <input
              type="checkbox"
              checked={isNewsAccount}
              onChange={(e) => setIsNewsAccount(e.target.checked)}
              className="h-4 w-4 rounded accent-sky-500"
            />
            <span>Make this an Anonymous News / Leak Account</span>
          </label>

          {/* Bio Gallery Photos (5 Frames) */}
          <div className="space-y-2.5 rounded-2xl border border-white/[0.1] bg-black p-3.5">
            <div>
              <label className="block text-xs font-bold text-white">
                Bio Gallery Photos (5 Frames)
              </label>
              <p className="text-[11px] text-zinc-400">
                Upload photos from your device for this character&apos;s bio gallery.
              </p>
            </div>
            <div className="grid grid-cols-5 gap-2 pt-1">
              {[0, 1, 2, 3, 4].map((slotIdx) => (
                <div key={slotIdx} className="space-y-1.5 text-center">
                  <div className="relative aspect-square overflow-hidden rounded-xl border border-white/[0.12] bg-[#09090B]">
                    <img
                      src={galleryPhotos[slotIdx] || DEFAULT_GALLERY_PHOTOS[slotIdx]}
                      alt={`Frame ${slotIdx + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute top-1 left-1 rounded bg-black/70 px-1 text-[8px] font-bold text-white">
                      #{slotIdx + 1}
                    </span>
                  </div>
                  <label className="flex cursor-pointer items-center justify-center gap-1 rounded border border-white/[0.12] bg-zinc-900 px-1 py-1 text-[10px] font-semibold text-zinc-300 hover:border-sky-400 hover:text-white transition-colors">
                    <Upload className="h-2.5 w-2.5 text-sky-400" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadGalleryPhoto(slotIdx, e)}
                      className="sr-only"
                    />
                  </label>
                </div>
              ))}
            </div>
          </div>

          {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/[0.14] px-5 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-900"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#1D9BF0] px-6 py-2 text-xs font-bold text-white hover:bg-sky-500 transition-colors"
            >
              Add to Cast
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
