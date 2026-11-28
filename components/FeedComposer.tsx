'use client';

import React, { useState } from 'react';
import { ImagePlus, RefreshCw, Search, Send, Sparkles, Users, X } from 'lucide-react';
import type { ActivityDraft, Character } from '@/lib/types';
import { isSafeImageUrl } from '@/lib/game-rules';
import AvatarImage from './AvatarImage';
import { compressImageFile } from '@/lib/image-compression';

interface FeedComposerProps {
  universeName?: string;
  player: Character;
  characters: Character[];
  presets: Array<{ label: string; image: string; caption: string }>;
  onPublishPost: (content: string, image?: string) => Promise<void>;
  onGenerateActivity: (params: {
    attendeeIds: string[];
    timeSetting: string;
    prompt: string;
    revisionPrompt?: string;
    previousSummary?: string;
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
  const [activityPrompt, setActivityPrompt] = useState('');
  const [revisionPrompt, setRevisionPrompt] = useState('');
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
    if (!postText.trim()) {
      setPostError('Write something before posting.');
      return;
    }
    setPostError('');
    setIsPosting(true);
    try {
      await onPublishPost(postText.trim(), postImage || undefined);
      setPostText('');
      setPostImage('');
      setCustomImageUrl('');
      setShowImageInputs(false);
    } catch (err) {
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

  const handleGenerateScene = async (isRevision = false) => {
    if (selectedIds.length === 0) {
      setActivityError('Select at least one character to attend.');
      return;
    }
    if (!activityPrompt.trim()) {
      setActivityError('Describe what happens in this scene.');
      return;
    }
    if (isRevision && !revisionPrompt.trim()) {
      setActivityError('Enter instructions on how to alter the scene.');
      return;
    }

    setActivityError('');
    setIsGeneratingActivity(true);
    try {
      const nextDraft = await onGenerateActivity({
        attendeeIds: selectedIds,
        timeSetting: timeSetting.trim() || 'Evening · Campus Grounds',
        prompt: activityPrompt.trim(),
        revisionPrompt: isRevision ? revisionPrompt.trim() : undefined,
        previousSummary: isRevision ? draft?.summary : undefined,
      });
      setDraft(nextDraft);
      if (isRevision) setRevisionPrompt('');
    } catch (err) {
      setActivityError(err instanceof Error ? err.message : 'Could not generate activity scene.');
    } finally {
      setIsGeneratingActivity(false);
    }
  };

  const handleFinalize = () => {
    if (!draft) return;
    onFinalizeActivity(draft);
    setDraft(null);
    setActivityPrompt('');
    setRevisionPrompt('');
    setTab('post');
  };

  return (
    <section
      aria-label="Feed composer"
      className="border-b border-white/[0.08] bg-[#0B0908] px-3.5 py-3.5 sm:px-5 sm:py-4"
    >
      {/* X-style Segmented Mode Tabs */}
      <div className="mb-3.5 flex items-center justify-between gap-3 border-b border-white/[0.07] pb-2.5">
        <div role="tablist" aria-label="Composer mode" className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] p-1 border border-white/[0.06]">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'post'}
            onClick={() => setTab('post')}
            className={`min-h-[32px] rounded-full px-4 py-1 text-xs font-bold tracking-wide transition-all whitespace-nowrap ${
              tab === 'post'
                ? 'bg-[#FAF7F2] text-[#080706] shadow-sm'
                : 'text-[#8C7F73] hover:text-[#FAF7F2]'
            }`}
          >
            POST
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'activity'}
            onClick={() => setTab('activity')}
            className={`min-h-[32px] rounded-full px-4 py-1 text-xs font-bold tracking-wide transition-all whitespace-nowrap ${
              tab === 'activity'
                ? 'bg-[#FAF7F2] text-[#080706] shadow-sm'
                : 'text-[#8C7F73] hover:text-[#FAF7F2]'
            }`}
          >
            ACTIVITY
          </button>
        </div>
        <span className="text-[11px] font-medium text-[#7A6E63] whitespace-nowrap">
          Unlimited actions
        </span>
      </div>

      {tab === 'post' ? (
        <form onSubmit={handlePostSubmit} className="space-y-3">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => onOpenAccount(player.id)}
              aria-label="Open your profile"
              className="shrink-0 pt-0.5"
            >
              <AvatarImage
                src={player.avatar}
                name={player.name}
                sizeClass="h-10 w-10 ring-1 ring-white/[0.12]"
              />
            </button>
            <div className="min-w-0 flex-1">
              <textarea
                rows={2}
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                placeholder={`What's happening, ${player.name.split(' ')[0]}?`}
                aria-label="Compose status post"
                className="w-full resize-none rounded-xl border border-white/[0.08] bg-[#110E0C] px-3.5 py-2.5 text-[15px] leading-relaxed text-[#FAF7F2] placeholder:text-[#6E6258] focus:border-amber-400/60 focus:bg-[#14110E] focus:outline-none"
              />
            </div>
          </div>

          {showImageInputs && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#110E0C] p-3.5 space-y-3">
              {/* Pinterest & Internet Photo Search */}
              <div className="space-y-2">
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A6E63]" />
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
                      className="w-full rounded-full border border-white/[0.1] bg-[#080706] py-1.5 pl-8 pr-3 text-xs text-[#FAF7F2] placeholder:text-[#6E6258] focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={searchingPhotos}
                    onClick={handleSearchPinterestPhotos}
                    className="min-h-[34px] rounded-full bg-[#FAF7F2] px-3.5 py-1.5 text-xs font-bold text-[#080706] hover:bg-amber-300 disabled:opacity-50 whitespace-nowrap"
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
                            ? 'border-amber-400 ring-2 ring-amber-400'
                            : 'border-white/[0.08] hover:border-white/[0.22]'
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

              <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-2.5">
                <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-[#FAF7F2] hover:border-amber-400/50 hover:bg-white/[0.08]">
                  <ImagePlus className="h-3.5 w-3.5 text-amber-400" />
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
                  className="min-w-[160px] flex-1 rounded-full border border-white/[0.1] bg-[#080706] px-3 py-1.5 text-xs text-[#FAF7F2] placeholder:text-[#6E6258] focus:border-amber-400 focus:outline-none"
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
                  className="min-h-[34px] rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-[#FAF7F2] hover:border-white/[0.25]"
                >
                  Apply
                </button>
              </div>
              {presets.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {presets.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setPostImage(p.image)}
                      className="rounded-full border border-white/[0.1] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-[#D6C9BA] hover:border-amber-400/60 hover:text-white"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {postImage && (
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#080706]">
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
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-amber-400 transition-colors hover:bg-amber-400/10"
            >
              <ImagePlus className="h-4 w-4" />
              <span>{showImageInputs ? 'Hide Photo Options' : 'Attach Photo'}</span>
            </button>

            <button
              type="submit"
              disabled={isPosting}
              className="inline-flex min-h-[36px] items-center gap-2 rounded-full bg-[#FAF7F2] px-5 py-1.5 text-xs font-bold text-[#080706] transition-all hover:bg-amber-300 disabled:opacity-50 shadow-sm"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{isPosting ? 'Posting...' : 'Publish Post'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          {!draft ? (
            <>
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#D6C9BA]">
                  <Users className="h-3.5 w-3.5 text-amber-400" />
                  <span>Select Attending Characters ({selectedIds.length})</span>
                </p>
                <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-white/[0.08] bg-[#110E0C] p-2.5">
                  {selectableNpcs.map((npc) => {
                    const active = selectedIds.includes(npc.id);
                    return (
                      <button
                        key={npc.id}
                        type="button"
                        onClick={() => toggleAttendee(npc.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 text-white'
                            : 'border-white/[0.08] bg-white/[0.03] text-[#D6C9BA] hover:border-white/[0.2]'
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
                    className="mb-1 block text-xs font-semibold text-[#D6C9BA]"
                  >
                    Time & Setting
                  </label>
                  <input
                    id="activity-time"
                    type="text"
                    value={timeSetting}
                    onChange={(e) => setTimeSetting(e.target.value)}
                    placeholder="e.g. Rainy Night · Astronomy Tower"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#110E0C] px-3.5 py-2 text-sm text-[#FAF7F2] focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <p className="text-xs leading-relaxed text-[#8C7F73]">
                    Finalized activities update Reputation and Relationships, save to Activities History, and leak exclusively through Anonymous News Accounts.
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="activity-prompt"
                  className="mb-1 block text-xs font-semibold text-[#D6C9BA]"
                >
                  What Happens in This Scene?
                </label>
                <textarea
                  id="activity-prompt"
                  rows={3}
                  value={activityPrompt}
                  onChange={(e) => setActivityPrompt(e.target.value)}
                  placeholder="Describe the confrontation, secret meetup, duel, or late-night conversation..."
                  className="w-full resize-none rounded-xl border border-white/[0.1] bg-[#110E0C] p-3 text-sm text-[#FAF7F2] placeholder:text-[#6E6258] focus:border-amber-400 focus:outline-none"
                />
              </div>

              {activityError && (
                <p className="text-xs font-medium text-rose-400">{activityError}</p>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isGeneratingActivity}
                  onClick={() => handleGenerateScene(false)}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-full bg-[#FAF7F2] px-5 py-2 text-xs font-bold text-[#080706] hover:bg-amber-300 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{isGeneratingActivity ? 'Directing Scene...' : 'Generate Activity Scene'}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#FAF7F2]">Activity Scene Draft</h3>
                  <p className="text-xs text-[#8C7F73]">{draft.timeSetting}</p>
                </div>
                <div className="text-xs font-semibold text-[#D6C9BA] tabular-nums">
                  Reputation {draft.repDelta >= 0 ? `+${draft.repDelta}` : draft.repDelta}
                </div>
              </div>

              <div className="max-h-[440px] space-y-3.5 overflow-y-auto pr-1">
                {draft.segments.map((seg, idx) =>
                  seg.type === 'dialogue' ? (
                    <div
                      key={`seg-${idx}`}
                      className="rounded-2xl border border-white/[0.08] bg-[#14110E] px-4 py-3"
                    >
                      <p className="mb-1 text-xs font-bold tracking-wide text-amber-300">
                        {seg.speakerName || 'Speaker'}
                      </p>
                      <p className="text-sm leading-relaxed text-[#FAF7F2]">
                        &ldquo;{seg.text}&rdquo;
                      </p>
                    </div>
                  ) : (
                    <p
                      key={`seg-${idx}`}
                      className="px-1 py-1 text-sm leading-7 text-[#D6C9BA]"
                    >
                      {seg.text}
                    </p>
                  ),
                )}
              </div>

              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.07] p-3.5">
                <p className="text-xs font-bold text-amber-300">
                  Upcoming Anonymous Leak Preview
                </p>
                <p className="mt-1 text-xs font-semibold text-[#FAF7F2]">{draft.leakHeadline}</p>
                <p className="mt-1 text-xs leading-relaxed text-[#D6C9BA]">
                  {draft.leakPostBody}
                </p>
              </div>

              <div className="space-y-2 border-t border-white/[0.08] pt-3">
                <label
                  htmlFor="activity-revision"
                  className="block text-xs font-semibold text-[#D6C9BA]"
                >
                  Alter or Revise Scene Before Finalizing (Optional)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="activity-revision"
                    type="text"
                    value={revisionPrompt}
                    onChange={(e) => setRevisionPrompt(e.target.value)}
                    placeholder="e.g. Make Draco apologize quietly, or add more tension..."
                    className="flex-1 rounded-full border border-white/[0.1] bg-[#110E0C] px-3.5 py-2 text-sm text-[#FAF7F2] placeholder:text-[#6E6258] focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isGeneratingActivity}
                    onClick={() => handleGenerateScene(true)}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 py-2 text-xs font-semibold text-[#FAF7F2] hover:bg-white/[0.08] disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{isGeneratingActivity ? 'Revising...' : 'Revise Scene'}</span>
                  </button>
                </div>
              </div>

              {activityError && (
                <p className="text-xs font-medium text-rose-400">{activityError}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="min-h-[38px] rounded-full border border-white/[0.12] px-4 py-1.5 text-xs font-semibold text-[#D6C9BA] hover:bg-white/[0.05]"
                >
                  Discard Draft
                </button>
                <button
                  type="button"
                  onClick={handleFinalize}
                  className="min-h-[38px] rounded-full bg-[#FAF7F2] px-5 py-1.5 text-xs font-bold text-[#080706] hover:bg-amber-300"
                >
                  Finalize Activity & Trigger Leak
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
