'use client';

import React, { useState } from 'react';
import { ImagePlus, Search, X } from 'lucide-react';
import { isSafeImageUrl } from '@/lib/game-rules';
import { compressImageFile } from '@/lib/image-compression';

interface ShareStoryModalProps {
  universeName?: string;
  presets: Array<{ label: string; image: string; caption: string }>;
  onClose: () => void;
  onShare: (image: string, caption: string) => void;
}

export default function ShareStoryModal({
  universeName = '',
  presets,
  onClose,
  onShare,
}: ShareStoryModalProps) {
  const [selectedImage, setSelectedImage] = useState(presets[0]?.image ?? '');
  const [customUrl, setCustomUrl] = useState('');
  const [caption, setCaption] = useState(presets[0]?.caption ?? '');
  const [photoQuery, setPhotoQuery] = useState('');
  const [photoResults, setPhotoResults] = useState<Array<{ url: string; source: 'pinterest' | 'web' }>>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
        setSelectedImage(compressed);
        setCustomUrl('');
        setError('');
      }
    } catch {
      setError('Failed to process image.');
    }
    e.target.value = '';
  };

  const handleApplyUrl = () => {
    if (!isSafeImageUrl(customUrl)) {
      setError('Enter a valid http(s) or image path.');
      return;
    }
    setSelectedImage(customUrl.trim());
    setError('');
  };

  const handleSearchPhotos = async () => {
    const q = photoQuery.trim() || `${universeName || 'dark academia'} aesthetic`;
    setSearching(true);
    setError('');
    try {
      const res = await fetch(
        `/api/photos/search?q=${encodeURIComponent(q)}&universe=${encodeURIComponent(universeName)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not search photos.');
      setPhotoResults(Array.isArray(data.photos) ? data.photos : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedImage) {
      setError('Choose a preset, upload a photo, or paste an image URL.');
      return;
    }
    if (!caption.trim()) {
      setError('Write a caption for your story.');
      return;
    }
    onShare(selectedImage, caption.trim());
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share a Story"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#232634] bg-[#12141C] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#232634] pb-4 shrink-0">
          <h2 className="text-lg font-bold text-[#F8FAFC]">Share Story</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share story modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#181B26] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex-1 space-y-4 overflow-y-auto pr-0.5">
          {/* Scene Presets */}
          <div>
            <p className="mb-2 text-xs font-semibold text-[#94A3B8]">Scene Presets</p>
            <div className="grid grid-cols-3 gap-2">
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setSelectedImage(preset.image);
                    if (!caption.trim() || presets.some((p) => p.caption === caption)) {
                      setCaption(preset.caption);
                    }
                    setError('');
                  }}
                  className={`overflow-hidden rounded-xl border text-left transition-all ${
                    selectedImage === preset.image
                      ? 'border-indigo-400 ring-2 ring-indigo-400'
                      : 'border-[#232634] hover:border-[#3D435C]'
                  }`}
                >
                  <img
                    src={preset.image}
                    alt={preset.label}
                    referrerPolicy="no-referrer"
                    className="h-16 w-full object-cover"
                  />
                  <span className="block truncate bg-[#181B26] px-2 py-1 text-[11px] font-medium text-[#F8FAFC]">
                    {preset.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Search Pinterest & Internet Photos */}
          <div className="space-y-2 rounded-xl border border-[#232634] bg-[#0D0F15] p-3">
            <p className="text-xs font-semibold text-[#CBD5E1]">Find on Pinterest &amp; Internet</p>
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={photoQuery}
                  onChange={(e) => setPhotoQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSearchPhotos();
                    }
                  }}
                  placeholder="e.g. rainy castle window, starry tower..."
                  aria-label="Search Pinterest story photos"
                  className="w-full rounded-lg border border-[#2A2E3F] bg-[#12141C] py-1.5 pl-8 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-indigo-400 focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={searching}
                onClick={handleSearchPhotos}
                className="rounded-lg bg-white px-3.5 py-1.5 text-xs font-bold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap"
              >
                {searching ? 'Searching...' : 'Search'}
              </button>
            </div>
            {photoResults.length > 0 && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                {photoResults.map((item) => (
                  <button
                    key={item.url}
                    type="button"
                    onClick={() => {
                      setSelectedImage(item.url);
                      setError('');
                    }}
                    className={`relative overflow-hidden rounded-lg border transition-all ${
                      selectedImage === item.url
                        ? 'border-indigo-400 ring-2 ring-indigo-400'
                        : 'border-[#232634] hover:border-[#3D435C]'
                    }`}
                  >
                    <img
                      src={item.url}
                      alt="Pinterest result"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setPhotoResults((prev) => prev.filter((p) => p.url !== item.url))
                      }
                      className="h-16 w-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {item.source === 'pinterest' ? 'Pinterest' : 'Web'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Local Upload & Custom URL */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#2A2E3F] bg-[#181B26] px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#3D435C]">
              <ImagePlus className="h-4 w-4" />
              <span>Upload Photo</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
            <div className="flex gap-1.5">
              <input
                type="url"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="Or paste image URL..."
                className="min-w-0 flex-1 rounded-xl border border-[#2A2E3F] bg-[#0D0F15] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-indigo-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleApplyUrl}
                className="rounded-xl border border-[#2A2E3F] bg-[#181B26] px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#3D435C]"
              >
                Use
              </button>
            </div>
          </div>

          {/* Preview */}
          {selectedImage && (
            <div className="overflow-hidden rounded-xl border border-[#232634] bg-[#09090B]">
              <img
                src={selectedImage}
                alt="Story preview"
                referrerPolicy="no-referrer"
                className="h-40 w-full object-cover"
              />
            </div>
          )}

          {/* Caption */}
          <div>
            <label htmlFor="story-caption" className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]">
              Story Caption
            </label>
            <input
              id="story-caption"
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="What's happening right now?"
              className="w-full rounded-xl border border-[#2A2E3F] bg-[#0D0F15] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-indigo-400 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-[#2A2E3F] px-4 py-2 text-sm font-semibold text-[#CBD5E1] hover:bg-[#181B26]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-white px-5 py-2 text-sm font-bold text-zinc-950 hover:bg-zinc-200"
            >
              Share Story
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
