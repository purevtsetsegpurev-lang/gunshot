'use client';

import React, { useState } from 'react';
import {
  Check,
  Edit3,
  ImagePlus,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { ActivityDraft, ActivitySegment, Character } from '@/lib/types';
import { isSafeImageUrl } from '@/lib/game-rules';
import AvatarImage from './AvatarImage';
import { compressImageFile } from '@/lib/image-compression';

interface FeedComposerProps {
  universeName?: string;
  player: Character;
  characters: Character[];
  presets: Array<{ label: string; image: string; caption: string }>;
  onPublishPost: (
    content: string,
    image?: string,
    options?: { asGossipGirl?: boolean; leakHeadline?: string },
  ) => Promise<void>;
  onGenerateActivity: (params: {
    attendeeIds: string[];
    timeSetting: string;
    prompt: string;
    mode?: 'player' | 'surprise';
    playerReaction?: string;
    playerAction?: string;
    playerDialogue?: string;
    revisionPrompt?: string;
    previousSummary?: string;
    previousSegments?: ActivitySegment[];
  }) => Promise<ActivityDraft>;
  onFinalizeActivity: (draft: ActivityDraft) => void;
  onOpenAccount: (characterId: string) => void;
}

export default function FeedComposer({
  universeName = '',
  player,
  characters,
  presets,
  onPublishPost,
  onGenerateActivity,
  onFinalizeActivity,
  onOpenAccount,
}: FeedComposerProps) {
  const [tab, setTab] = useState<'post' | 'activity'>('post');

  // Post state
  const gossipGirlAccount = characters.find(
    (c) => c.id === 'hp-news-gossip-girl' || c.handle.toLowerCase() === '@gossipgirl',
  );
  const [postAsGossipGirl, setPostAsGossipGirl] = useState(false);
  const [gossipHeadline, setGossipHeadline] = useState('');
  const [postText, setPostText] = useState('');
  const [postImage, setPostImage] = useState<string>('');
  const [showImageInputs, setShowImageInputs] = useState(false);
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [photoQuery, setPhotoQuery] = useState('');
  const [photoResults, setPhotoResults] = useState<Array<{ url: string; source: 'pinterest' | 'web' }>>([]);
  const [searchingPhotos, setSearchingPhotos] = useState(false);
  const [postError, setPostError] = useState('');
  const [isPosting, setIsPosting] = useState(false);

  // Activity state
  const selectableNpcs = characters.filter((c) => !c.isNewsAccount && !c.isBlocked);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    selectableNpcs.slice(0, 2).map((c) => c.id),
  );
  const [timeSetting, setTimeSetting] = useState('Midnight · Stone Courtyard');
  const [activityMode, setActivityMode] = useState<'player' | 'surprise'>('player');
  const [activityPrompt, setActivityPrompt] = useState('');
  const [yourReactionInput, setYourReactionInput] = useState('');
  const [draftReactionInput, setDraftReactionInput] = useState('');
  const [revisionPrompt, setRevisionPrompt] = useState('');
  const [editingSegmentIdx, setEditingSegmentIdx] = useState<number | null>(null);
  const [editingSegmentType, setEditingSegmentType] = useState<'narration' | 'dialogue'>('narration');
  const [editingSegmentSpeaker, setEditingSegmentSpeaker] = useState('');
  const [editingSegmentText, setEditingSegmentText] = useState('');
  const [draft, setDraft] = useState<ActivityDraft | null>(null);
  const [activityError, setActivityError] = useState('');
  const [isGeneratingActivity, setIsGeneratingActivity] = useState(false);

  const handleUploadPostImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
        setPostImage(compressed);
        setCustomImageUrl('');
        setPostError('');
      }
    } catch {
      setPostError('Failed to process image.');
    }
    e.target.value = '';
  };

  const handleSearchPinterestPhotos = async () => {
    const q = photoQuery.trim() || `${universeName || 'dark academia'} aesthetic`;
    setSearchingPhotos(true);
    setPostError('');
    try {
      const res = await fetch(
        `/api/photos/search?q=${encodeURIComponent(q)}&universe=${encodeURIComponent(universeName)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Photo search failed.');
      setPhotoResults(Array.isArray(data.photos) ? data.photos : []);
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'Could not search photos.');
    } finally {
      setSearchingPhotos(false);
    }
  };

  const handlePostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedContent = postText.trim();
    if (!trimmedContent) {
      setPostError('Write something before posting.');
      return;
    }
    const imageToSend = postImage || undefined;
    const asGossipGirl = postAsGossipGirl && Boolean(gossipGirlAccount);
    const headlineToSend = postAsGossipGirl ? gossipHeadline.trim() || undefined : undefined;

    setPostError('');
    setIsPosting(true);
    // Clear composer immediately for 0ms optimistic publishing feel
    setPostText('');
    setGossipHeadline('');
    setPostImage('');
    setCustomImageUrl('');
    setShowImageInputs(false);

    try {
      await onPublishPost(trimmedContent, imageToSend, {
        asGossipGirl,
        leakHeadline: headlineToSend,
      });
    } catch (err) {
      setPostText(trimmedContent);
      setPostError(err instanceof Error ? err.message : 'Could not publish post.');
    } finally {
      setIsPosting(false);
    }
  };

  const toggleAttendee = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleGenerateScene = async (
    isRevision = false,
    overrideMode?: 'player' | 'surprise',
  ) => {
    const effectiveMode = overrideMode ?? activityMode;
    if (selectedIds.length === 0) {
      setActivityError('Select at least one character to attend.');
      return;
    }
    const hasInitialInput =
      Boolean(activityPrompt.trim()) || Boolean(yourReactionInput.trim());
    if (!isRevision && effectiveMode === 'player' && !hasInitialInput) {
      setActivityError(
        'Write your story premise or Your Reaction — or click "Surprise Me with AI".',
      );
      return;
    }
    const hasRevisionInput =
      Boolean(draftReactionInput.trim()) || Boolean(revisionPrompt.trim());
    if (isRevision && !hasRevisionInput) {
      setActivityError(
        'Write Your Reaction (what your character says and does) to alter the story.',
      );
      return;
    }

    const reactionToSend = isRevision ? draftReactionInput.trim() : yourReactionInput.trim();

    setActivityError('');
    setIsGeneratingActivity(true);
    try {
      const nextDraft = await onGenerateActivity({
        attendeeIds: selectedIds,
        timeSetting: timeSetting.trim() || 'Evening · Campus Grounds',
        prompt: activityPrompt.trim(),
        mode: effectiveMode,
        playerReaction: reactionToSend || undefined,
        revisionPrompt: isRevision ? revisionPrompt.trim() || undefined : undefined,
        previousSummary: isRevision ? draft?.summary : undefined,
        previousSegments: isRevision ? draft?.segments : undefined,
      });
      setDraft(nextDraft);
      setEditingSegmentIdx(null);
      if (isRevision) {
        setRevisionPrompt('');
        setDraftReactionInput('');
      }
    } catch (err) {
      setActivityError(err instanceof Error ? err.message : 'Could not generate activity scene.');
    } finally {
      setIsGeneratingActivity(false);
    }
  };

  const handleInsertPlayerTurnDirectly = () => {
    if (!draft) return;
    const rawReaction = draftReactionInput.trim();
    if (!rawReaction) {
      setActivityError('Write Your Reaction (what your character says or does) to insert it into the story.');
      return;
    }
    const newSegments: ActivitySegment[] = [...draft.segments];
    // Extract quoted spoken lines if present, otherwise check if the whole line is spoken or action
    const quoteMatch = rawReaction.match(/["“]([^"”]+)["”]/);
    if (quoteMatch) {
      const spokenPart = quoteMatch[1].trim();
      const actionPart = rawReaction.replace(quoteMatch[0], '').replace(/^[\s,—–-]+|[\s,—–-]+$/g, '').trim();
      if (actionPart) {
        newSegments.push({
          type: 'narration',
          text: actionPart,
        });
      }
      if (spokenPart) {
        newSegments.push({
          type: 'dialogue',
          speakerName: player.name,
          speakerId: player.id,
          text: spokenPart,
        });
      }
    } else {
      newSegments.push({
        type: 'narration',
        text: rawReaction,
      });
    }
    setDraft({
      ...draft,
      segments: newSegments,
    });
    setDraftReactionInput('');
    setActivityError('');
  };

  const startEditingSegment = (idx: number, seg: ActivitySegment) => {
    setEditingSegmentIdx(idx);
    setEditingSegmentType(seg.type);
    setEditingSegmentSpeaker(seg.speakerName || player.name);
    setEditingSegmentText(seg.text);
  };

  const saveEditedSegment = (idx: number) => {
    if (!draft) return;
    const cleanedText = editingSegmentText.trim();
    if (!cleanedText) return;
    const nextSegments = draft.segments.map((seg, i) => {
      if (i !== idx) return seg;
      if (editingSegmentType === 'narration') {
        return {
          type: 'narration' as const,
          text: cleanedText,
        };
      }
      const matchedChar =
        editingSegmentSpeaker.trim().toLowerCase() === player.name.toLowerCase()
          ? player
          : characters.find(
              (c) => c.name.toLowerCase() === editingSegmentSpeaker.trim().toLowerCase(),
            );
      return {
        type: 'dialogue' as const,
        speakerName: editingSegmentSpeaker.trim() || player.name,
        speakerId: matchedChar?.id,
        text: cleanedText.replace(/^["“”]+|["“”]+$/g, ''),
      };
    });
    setDraft({
      ...draft,
      segments: nextSegments,
    });
    setEditingSegmentIdx(null);
  };

  const deleteSegment = (idx: number) => {
    if (!draft || draft.segments.length <= 1) return;
    setDraft({
      ...draft,
      segments: draft.segments.filter((_, i) => i !== idx),
    });
    if (editingSegmentIdx === idx) {
      setEditingSegmentIdx(null);
    }
  };

  const handleFinalize = () => {
    if (!draft) return;
    onFinalizeActivity(draft);
    setDraft(null);
    setActivityPrompt('');
    setYourReactionInput('');
    setDraftReactionInput('');
    setRevisionPrompt('');
    setEditingSegmentIdx(null);
    setTab('post');
  };

  const activePostAccount =
    postAsGossipGirl && gossipGirlAccount ? gossipGirlAccount : player;

  return (
    <section
      aria-label="Feed composer"
      className="border-b border-white/[0.1] bg-black px-3.5 py-3.5 sm:px-5 sm:py-4"
    >
      {/* X-style Segmented Mode Tabs */}
      <div className="mb-3 flex items-center justify-between gap-3 border-b border-white/[0.08] pb-2.5">
        <div role="tablist" aria-label="Composer mode" className="inline-flex items-center gap-1 rounded-full bg-zinc-900 p-1 border border-white/[0.08]">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'post'}
            onClick={() => setTab('post')}
            className={`min-h-[30px] rounded-full px-4 py-1 text-xs font-bold tracking-wide transition-all whitespace-nowrap ${
              tab === 'post'
                ? 'bg-white text-black shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            POST
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'activity'}
            onClick={() => setTab('activity')}
            className={`min-h-[30px] rounded-full px-4 py-1 text-xs font-bold tracking-wide transition-all whitespace-nowrap ${
              tab === 'activity'
                ? 'bg-white text-black shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            ACTIVITY
          </button>
        </div>
        <span className="text-[11px] font-medium text-zinc-500 whitespace-nowrap">
          Unlimited actions
        </span>
      </div>

      {tab === 'post' ? (
        <form onSubmit={handlePostSubmit} className="space-y-3">
          {/* Post As Switcher: Player Profile vs Open Gossip Girl Account */}
          {gossipGirlAccount && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-[#09090B] px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Post As:
                </span>
                <div
                  role="group"
                  aria-label="Choose posting account"
                  className="inline-flex flex-wrap items-center gap-1 rounded-2xl sm:rounded-full border border-white/[0.1] bg-black p-0.5 max-w-full"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPostAsGossipGirl(false);
                      setPostError('');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 sm:px-3 py-1 text-xs font-bold transition-colors ${
                      !postAsGossipGirl
                        ? 'bg-[#1D9BF0] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <AvatarImage src={player.avatar} name={player.name} sizeClass="h-4 w-4 shrink-0" />
                    <span className="truncate max-w-[120px] sm:max-w-none">{player.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPostAsGossipGirl(true);
                      setPostError('');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 sm:px-3 py-1 text-xs font-bold transition-colors ${
                      postAsGossipGirl
                        ? 'bg-gradient-to-r from-amber-500 via-rose-500 to-fuchsia-600 text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <AvatarImage
                      src={gossipGirlAccount.avatar}
                      name={gossipGirlAccount.name}
                      sizeClass="h-4 w-4 shrink-0"
                    />
                    <span>Gossip Girl (@gossipgirl)</span>
                  </button>
                </div>
              </div>

              {postAsGossipGirl && (
                <span className="text-[11px] font-semibold text-rose-400">
                  Open Account · NPCs don&apos;t know it&apos;s you
                </span>
              )}
            </div>
          )}

          {postAsGossipGirl && (
            <div>
              <input
                type="text"
                value={gossipHeadline}
                onChange={(e) => setGossipHeadline(e.target.value)}
                placeholder="Optional Gossip Girl Blast Headline (e.g. SPOTTED: Midnight Secret in the Courtyard)..."
                aria-label="Gossip Girl blast headline"
                className="w-full rounded-xl border border-rose-500/35 bg-[#09090B] px-3.5 py-2 text-xs font-semibold text-white placeholder:text-zinc-500 focus:border-rose-400 focus:outline-none"
              />
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onOpenAccount(activePostAccount.id)}
              aria-label={`Open ${activePostAccount.name} profile`}
              className="hidden sm:inline-flex shrink-0 pt-0.5"
            >
              <AvatarImage
                src={activePostAccount.avatar}
                name={activePostAccount.name}
                sizeClass={`h-10 w-10 ${
                  postAsGossipGirl ? 'ring-2 ring-rose-500/70' : 'ring-1 ring-white/[0.16]'
                }`}
              />
            </button>
            <div className="min-w-0 flex-1">
              <textarea
                rows={3}
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                placeholder={
                  postAsGossipGirl
                    ? 'Spotted: Drop an anonymous Gossip Girl blast... (NPCs have no idea you are posting this) XOXO, Gossip Girl'
                    : `What is happening, ${player.name.split(' ')[0]}?!`
                }
                aria-label="Compose status post"
                className={`block w-full min-h-[88px] resize-y rounded-xl border bg-[#09090B] px-3.5 py-2.5 text-base sm:text-[15px] leading-relaxed text-white placeholder:text-zinc-500 focus:bg-zinc-950 focus:outline-none ${
                  postAsGossipGirl
                    ? 'border-rose-500/35 focus:border-rose-400'
                    : 'border-white/[0.08] focus:border-sky-400/70'
                }`}
              />
            </div>
          </div>

          {showImageInputs && (
            <div className="rounded-2xl border border-white/[0.1] bg-[#09090B] p-3.5 space-y-3">
              {/* Pinterest & Internet Photo Search */}
              <div className="space-y-2">
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      value={photoQuery}
                      onChange={(e) => setPhotoQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSearchPinterestPhotos();
                        }
                      }}
                      placeholder="Search Pinterest & web photos (e.g. hogwarts library, quidditch)..."
                      aria-label="Search Pinterest and internet photos"
                      className="w-full rounded-full border border-white/[0.12] bg-black py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={searchingPhotos}
                    onClick={handleSearchPinterestPhotos}
                    className="min-h-[34px] rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-black hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap"
                  >
                    {searchingPhotos ? 'Searching...' : 'Search'}
                  </button>
                </div>

                {photoResults.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {photoResults.map((item) => (
                      <button
                        key={item.url}
                        type="button"
                        onClick={() => {
                          setPostImage(item.url);
                          setPostError('');
                        }}
                        className={`group relative overflow-hidden rounded-xl border transition-all ${
                          postImage === item.url
                            ? 'border-sky-400 ring-2 ring-sky-400'
                            : 'border-white/[0.1] hover:border-white/[0.25]'
                        }`}
                      >
                        <img
                          src={item.url}
                          alt="Search result"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setPhotoResults((prev) => prev.filter((p) => p.url !== item.url))
                          }
                          className="h-20 w-full object-cover"
                        />
                        <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {item.source === 'pinterest' ? 'Pinterest' : 'Web'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.08] pt-2.5">
                <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border border-white/[0.14] bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:border-sky-400/60 hover:bg-zinc-800">
                  <ImagePlus className="h-3.5 w-3.5 text-sky-400" />
                  <span>Upload Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadPostImage}
                    className="sr-only"
                  />
                </label>
                <input
                  type="url"
                  value={customImageUrl}
                  onChange={(e) => setCustomImageUrl(e.target.value)}
                  placeholder="Or paste image URL..."
                  className="min-w-[160px] flex-1 rounded-full border border-white/[0.12] bg-black px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (isSafeImageUrl(customImageUrl)) {
                      setPostImage(customImageUrl.trim());
                      setPostError('');
                    } else {
                      setPostError('Enter a valid http(s) image URL.');
                    }
                  }}
                  className="min-h-[34px] rounded-full border border-white/[0.14] bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:border-white/[0.25]"
                >
                  Apply
                </button>
              </div>
              {Array.isArray(player.galleryPhotos) && player.galleryPhotos.length > 0 && (
                <div className="space-y-1.5 border-t border-white/[0.08] pt-2.5">
                  <p className="text-[11px] font-bold text-zinc-400">
                    Saved Photos (Shared Across All Profiles)
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {player.galleryPhotos.slice(0, 12).map((url, idx) => (
                      <button
                        key={`${url}-${idx}`}
                        type="button"
                        onClick={() => {
                          setPostImage(url);
                          setPostError('');
                        }}
                        className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border transition-all ${
                          postImage === url
                            ? 'border-sky-400 ring-2 ring-sky-400'
                            : 'border-white/[0.12] hover:border-white/[0.3]'
                        }`}
                      >
                        <img
                          src={url}
                          alt={`Saved photo ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {presets.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {presets.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setPostImage(p.image)}
                      className="rounded-full border border-white/[0.1] bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-sky-400/60 hover:text-white"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {postImage && (
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.12] bg-black">
              <img
                src={postImage}
                alt="Post attachment preview"
                referrerPolicy="no-referrer"
                className="max-h-64 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setPostImage('')}
                aria-label="Remove attached photo"
                className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/80 text-white backdrop-blur-sm hover:bg-black"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {postError && <p className="text-xs font-medium text-rose-400">{postError}</p>}

          <div className="flex items-center justify-between pl-0 sm:pl-13 pt-0.5">
            <button
              type="button"
              onClick={() => setShowImageInputs((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-sky-400 transition-colors hover:bg-sky-500/10"
            >
              <ImagePlus className="h-4 w-4" />
              <span>{showImageInputs ? 'Hide Photo Options' : 'Attach Photo'}</span>
            </button>

            <button
              type="submit"
              disabled={isPosting}
              className={`inline-flex min-h-[36px] items-center gap-2 rounded-full px-5 py-1.5 text-xs font-bold text-white transition-all disabled:opacity-50 shadow-sm ${
                postAsGossipGirl
                  ? 'bg-gradient-to-r from-amber-500 via-rose-500 to-fuchsia-600 hover:opacity-95'
                  : 'bg-[#1D9BF0] hover:bg-[#1A8CD8]'
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {isPosting
                  ? 'Publishing...'
                  : postAsGossipGirl
                    ? 'Send Gossip Girl Blast'
                    : 'Publish Post'}
              </span>
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          {!draft ? (
            <>
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
                  <Users className="h-3.5 w-3.5 text-sky-400" />
                  <span>Select Attending Characters ({selectedIds.length})</span>
                </p>
                <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#09090B] p-2.5">
                  {selectableNpcs.map((npc) => {
                    const active = selectedIds.includes(npc.id);
                    return (
                      <button
                        key={npc.id}
                        type="button"
                        onClick={() => toggleAttendee(npc.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'border-sky-400 bg-sky-500/20 text-white'
                            : 'border-white/[0.1] bg-zinc-900 text-zinc-300 hover:border-white/[0.25]'
                        }`}
                      >
                        <AvatarImage src={npc.avatar} name={npc.name} sizeClass="h-4 w-4" />
                        <span>{npc.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="activity-time"
                    className="mb-1 block text-xs font-semibold text-zinc-300"
                  >
                    Time &amp; Setting
                  </label>
                  <input
                    id="activity-time"
                    type="text"
                    value={timeSetting}
                    onChange={(e) => setTimeSetting(e.target.value)}
                    placeholder="e.g. Rainy Night · Astronomy Tower"
                    className="w-full rounded-xl border border-white/[0.12] bg-[#09090B] px-3.5 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <p className="text-xs leading-relaxed text-zinc-400">
                    Finalized activities update Reputation and Relationships, save to Activities History, and leak exclusively through Anonymous News Accounts.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="group"
                    aria-label="Activity story mode"
                    className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#09090B] p-1"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActivityMode('player');
                        setActivityError('');
                      }}
                      className={`rounded-full px-3.5 py-1 text-xs font-bold transition-colors ${
                        activityMode === 'player'
                          ? 'bg-[#1D9BF0] text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Write My Story
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActivityMode('surprise');
                        setActivityError('');
                      }}
                      className={`rounded-full px-3.5 py-1 text-xs font-bold transition-colors ${
                        activityMode === 'surprise'
                          ? 'bg-gradient-to-r from-amber-500 via-rose-500 to-fuchsia-600 text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      AI Surprise Me
                    </button>
                  </div>

                  <span className="text-[11px] font-medium text-sky-400">
                    You play as {player.name} · Control what you say &amp; do
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="activity-prompt"
                    className="mb-1 block text-xs font-semibold text-zinc-300"
                  >
                    {activityMode === 'player'
                      ? 'Story Premise / What Unfolds in This Scene'
                      : 'Optional Hint for AI Surprise (or leave blank for a complete surprise)'}
                  </label>
                  <textarea
                    id="activity-prompt"
                    rows={3}
                    value={activityPrompt}
                    onChange={(e) => setActivityPrompt(e.target.value)}
                    placeholder={
                      activityMode === 'player'
                        ? 'Describe the scene premise or situation...'
                        : 'Optional: add a quick vibe or leave completely empty and let AI surprise you...'
                    }
                    className="block w-full min-h-[84px] resize-y rounded-xl border border-white/[0.12] bg-[#09090B] p-3 text-base sm:text-sm leading-relaxed text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>

                {/* Single Unified Text Window: Your Reaction */}
                <div className="rounded-2xl border border-sky-500/25 bg-[#09090B] p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="your-reaction-input"
                      className="flex items-center gap-2 text-xs font-bold text-white"
                    >
                      <AvatarImage src={player.avatar} name={player.name} sizeClass="h-5 w-5" />
                      <span>Your Reaction</span>
                    </label>
                    <span className="text-[11px] text-zinc-400">
                      Write what your character ({player.name}) says and does in one place
                    </span>
                  </div>
                  <textarea
                    id="your-reaction-input"
                    rows={3}
                    value={yourReactionInput}
                    onChange={(e) => setYourReactionInput(e.target.value)}
                    placeholder={`Your reaction: write what ${player.name} says and does (e.g. I cross my arms, step closer, and say "Tell me the truth right now.")...`}
                    className="block w-full min-h-[84px] resize-y rounded-xl border border-white/[0.12] bg-black p-3 text-base sm:text-sm leading-relaxed text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>

              {activityError && (
                <p className="text-xs font-medium text-rose-400">{activityError}</p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isGeneratingActivity}
                  onClick={() => {
                    setActivityMode('surprise');
                    void handleGenerateScene(false, 'surprise');
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-fuchsia-500/40 bg-gradient-to-r from-amber-500/15 via-rose-500/15 to-fuchsia-600/15 px-4 py-2 text-xs font-bold text-rose-200 hover:border-fuchsia-400 hover:text-white disabled:opacity-50 transition-all"
                >
                  <Sparkles className="h-3.5 w-3.5 text-rose-400" />
                  <span>
                    {isGeneratingActivity && activityMode === 'surprise'
                      ? 'Surprising You...'
                      : 'Surprise Me with AI'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isGeneratingActivity}
                  onClick={() => void handleGenerateScene(false, activityMode)}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-full bg-[#1D9BF0] px-5 py-2 text-xs font-bold text-white hover:bg-[#1A8CD8] disabled:opacity-50 transition-all"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {isGeneratingActivity
                      ? 'Directing Scene...'
                      : activityMode === 'surprise'
                        ? 'Generate Surprise Scene'
                        : 'Generate My Story Scene'}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.1] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white">Activity Scene Draft</h3>
                  <p className="text-xs text-zinc-400">
                    {draft.timeSetting} · Click any story block to edit what happens or what is said
                  </p>
                </div>
                <div className="text-xs font-semibold text-zinc-300 tabular-nums">
                  Reputation {draft.repDelta >= 0 ? `+${draft.repDelta}` : draft.repDelta}
                </div>
              </div>

              <div className="max-h-[440px] space-y-3 overflow-y-auto pr-1">
                {draft.segments.map((seg, idx) => {
                  const isEditingThis = editingSegmentIdx === idx;
                  const isPlayerLine =
                    seg.type === 'dialogue' &&
                    (seg.speakerId === player.id ||
                      seg.speakerId === 'player' ||
                      seg.speakerName?.toLowerCase() === player.name.toLowerCase());

                  if (isEditingThis) {
                    return (
                      <div
                        key={`seg-edit-${idx}`}
                        className="rounded-2xl border border-sky-400/60 bg-[#09090B] p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-black p-1">
                            <button
                              type="button"
                              onClick={() => setEditingSegmentType('narration')}
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                editingSegmentType === 'narration'
                                  ? 'bg-[#1D9BF0] text-white'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              Action / Narration
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSegmentType('dialogue');
                                if (!editingSegmentSpeaker) setEditingSegmentSpeaker(player.name);
                              }}
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                editingSegmentType === 'dialogue'
                                  ? 'bg-[#1D9BF0] text-white'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              Spoken Dialogue
                            </button>
                          </div>

                          {editingSegmentType === 'dialogue' && (
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] text-zinc-400">Speaker:</span>
                              <select
                                aria-label="Select dialogue speaker"
                                value={editingSegmentSpeaker}
                                onChange={(e) => setEditingSegmentSpeaker(e.target.value)}
                                className="rounded-lg border border-white/[0.14] bg-black px-2.5 py-1 text-xs font-semibold text-white focus:border-sky-400 focus:outline-none"
                              >
                                <option value={player.name}>{player.name} (Your Character)</option>
                                {characters
                                  .filter((c) => selectedIds.includes(c.id))
                                  .map((c) => (
                                    <option key={c.id} value={c.name}>
                                      {c.name}
                                    </option>
                                  ))}
                              </select>
                            </div>
                          )}
                        </div>

                        <textarea
                          rows={2}
                          value={editingSegmentText}
                          onChange={(e) => setEditingSegmentText(e.target.value)}
                          className="w-full resize-none rounded-xl border border-white/[0.14] bg-black p-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                        />

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingSegmentIdx(null)}
                            className="rounded-full border border-white/[0.12] px-3 py-1 text-xs font-semibold text-zinc-400 hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditedSegment(idx)}
                            className="inline-flex items-center gap-1 rounded-full bg-[#1D9BF0] px-3.5 py-1 text-xs font-bold text-white hover:bg-[#1A8CD8]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Save Block</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return seg.type === 'dialogue' ? (
                    <div
                      key={`seg-${idx}`}
                      className={`group relative rounded-2xl border px-4 py-3 transition-colors ${
                        isPlayerLine
                          ? 'border-sky-500/40 bg-sky-500/[0.08]'
                          : 'border-white/[0.1] bg-[#09090B]'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <p className="text-xs font-bold tracking-wide text-sky-400">
                          {seg.speakerName || 'Speaker'}
                          {isPlayerLine ? ' (You)' : ''}
                        </p>
                        <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => startEditingSegment(idx, seg)}
                            aria-label={`Edit segment ${idx + 1}`}
                            className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-black/60 px-2 py-0.5 text-[11px] font-medium text-zinc-300 hover:border-sky-400 hover:text-white"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
                          {draft.segments.length > 1 && (
                            <button
                              type="button"
                              onClick={() => deleteSegment(idx)}
                              aria-label={`Delete segment ${idx + 1}`}
                              className="rounded-full border border-white/[0.1] bg-black/60 p-1 text-zinc-400 hover:border-rose-400 hover:text-rose-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-sm leading-relaxed text-white">
                        &ldquo;{seg.text}&rdquo;
                      </p>
                    </div>
                  ) : (
                    <div
                      key={`seg-${idx}`}
                      className="group relative flex items-start justify-between gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-white/[0.03]"
                    >
                      <p className="flex-1 text-sm leading-7 text-zinc-300">{seg.text}</p>
                      <div className="flex shrink-0 items-center gap-1 pt-1 opacity-80 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => startEditingSegment(idx, seg)}
                          aria-label={`Edit segment ${idx + 1}`}
                          className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#09090B] px-2 py-0.5 text-[11px] font-medium text-zinc-300 hover:border-sky-400 hover:text-white"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        {draft.segments.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deleteSegment(idx)}
                            aria-label={`Delete segment ${idx + 1}`}
                            className="rounded-full border border-white/[0.1] bg-[#09090B] p-1 text-zinc-400 hover:border-rose-400 hover:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Single Unified Text Window in Story Draft: Your Reaction */}
              <div className="rounded-2xl border border-sky-500/30 bg-[#09090B] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="draft-your-reaction"
                    className="flex items-center gap-2 text-xs font-extrabold text-white"
                  >
                    <AvatarImage src={player.avatar} name={player.name} sizeClass="h-6 w-6" />
                    <span>Your Reaction</span>
                  </label>
                  <span className="text-[11px] text-zinc-400">
                    Write what your character ({player.name}) says and does in the story
                  </span>
                </div>

                <textarea
                  id="draft-your-reaction"
                  rows={2}
                  value={draftReactionInput}
                  onChange={(e) => setDraftReactionInput(e.target.value)}
                  placeholder={`Your reaction: write what ${player.name} says and does (e.g. I pull out the letter, look directly at them, and say "You really thought I wouldn't find out?")...`}
                  className="w-full resize-none rounded-xl border border-white/[0.12] bg-black p-3 text-xs leading-relaxed text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handleInsertPlayerTurnDirectly}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/10 px-3.5 py-1.5 text-xs font-bold text-sky-300 hover:border-sky-400 hover:bg-sky-500/20 hover:text-white transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Your Reaction Directly</span>
                  </button>

                  <button
                    type="button"
                    disabled={isGeneratingActivity}
                    onClick={() => void handleGenerateScene(true)}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-full bg-[#1D9BF0] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#1A8CD8] disabled:opacity-50 transition-colors"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>
                      {isGeneratingActivity
                        ? 'Altering Story...'
                        : 'Alter Story & Let NPCs React (AI)'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/[0.08] p-3.5">
                <p className="text-xs font-bold text-rose-400">
                  Upcoming Anonymous Leak Preview
                </p>
                <p className="mt-1 text-xs font-semibold text-white">{draft.leakHeadline}</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                  {draft.leakPostBody}
                </p>
              </div>

              {activityError && (
                <p className="text-xs font-medium text-rose-400">{activityError}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="min-h-[38px] rounded-full border border-white/[0.14] px-4 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-900"
                >
                  Discard Draft
                </button>
                <button
                  type="button"
                  onClick={handleFinalize}
                  className="min-h-[38px] rounded-full bg-[#1D9BF0] px-5 py-1.5 text-xs font-bold text-white hover:bg-[#1A8CD8]"
                >
                  Finalize Activity &amp; Trigger Leak
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
