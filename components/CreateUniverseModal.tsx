'use client';

import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { DMFrequency, StoryAct, UniverseConfig } from '@/lib/types';
import { makePortraitSvg } from '@/lib/avatars';
import { getApiHeaders } from '@/lib/api-client';
import { hydrateCharacterPsychology } from '@/lib/data/character-psychology';

interface CreateUniverseModalProps {
  onClose: () => void;
  onCreateUniverse: (universe: UniverseConfig) => void;
}

function buildFallbackActs(universeName: string): StoryAct[] {
  return Array.from({ length: 5 }, (_, idx) => {
    const actNumber = idx + 1;
    return {
      actNumber,
      title: `Act ${actNumber}: Rising Stakes`,
      chapterGroup: `${universeName} · Arc`,
      summary: `Navigate new alliances, rival leaks, and spotlight pressure in ${universeName}.`,
      quests: [
        { id: `cu-${actNumber}-q1`, label: 'Publish a feed post', type: 'post', targetCount: 1, currentCount: 0, completed: false },
        { id: `cu-${actNumber}-q2`, label: 'Reply to a comment', type: 'reply', targetCount: 1, currentCount: 0, completed: false },
        { id: `cu-${actNumber}-q3`, label: 'Send a DM', type: 'dm', targetCount: 1, currentCount: 0, completed: false },
        { id: `cu-${actNumber}-q4`, label: 'Complete an Activity', type: 'activity', targetCount: 1, currentCount: 0, completed: false },
      ],
    };
  });
}

export default function CreateUniverseModal({
  onClose,
  onCreateUniverse,
}: CreateUniverseModalProps) {
  const [aiConcept, setAiConcept] = useState('');
  const [generating, setGenerating] = useState(false);

  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [setting, setSetting] = useState('');
  const [themeDescription, setThemeDescription] = useState('');
  const [playerName, setPlayerName] = useState('Jordan Cross');
  const [playerHandle, setPlayerHandle] = useState('@jordan.cross');
  const [playerRole, setPlayerRole] = useState('New York Transfer');
  const [generatedCast, setGeneratedCast] = useState<UniverseConfig['characters'] | null>(null);
  const [openingHeadline, setOpeningHeadline] = useState('');
  const [openingBody, setOpeningBody] = useState('');
  const [error, setError] = useState('');

  const handleGenerateWithAi = async () => {
    if (!aiConcept.trim()) {
      setError('Describe your universe idea first.');
      return;
    }
    setError('');
    setGenerating(true);
    try {
      const res = await fetch('/api/ai/generate-universe', {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({ concept: aiConcept.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate universe.');

      setName(data.name || '');
      setTagline(data.tagline || '');
      setSetting(data.setting || '');
      setThemeDescription(data.themeDescription || '');
      setPlayerName(data.defaultPlayerName || 'Jordan Cross');
      setPlayerHandle(data.defaultPlayerHandle || '@jordan.cross');
      setPlayerRole(data.defaultPlayerRole || 'New York Transfer');
      setOpeningHeadline(data.openingLeakHeadline || '');
      setOpeningBody(data.openingLeakBody || '');

      const mappedCast = (data.characters ?? []).map(
        (
          c: {
            name: string;
            handle: string;
            role: string;
            bio: string;
            personality: string;
            coreValues?: string[];
            flawsAndTriggers?: string[];
            publicMaskVsPrivateSelf?: string;
            whatDrawsThemToPlayer?: string;
            specialDynamic: string;
            relationshipScore: number;
            dmFrequency?: DMFrequency;
            isNewsAccount: boolean;
          },
          i: number,
        ) =>
          hydrateCharacterPsychology({
            id: `cu-char-${Date.now()}-${i}`,
            name: c.name,
            handle: c.handle.startsWith('@') ? c.handle : `@${c.handle}`,
            role: c.role,
            bio: c.bio,
            avatar: makePortraitSvg(
              c.name
                .split(/\s+/)
                .map((p) => p[0])
                .join('')
                .slice(0, 2),
              '#09090B',
              '#000000',
              c.isNewsAccount ? '#FBBF24' : '#1D9BF0',
            ),
            personality: c.personality,
            coreValues: Array.isArray(c.coreValues) ? c.coreValues : undefined,
            flawsAndTriggers: Array.isArray(c.flawsAndTriggers) ? c.flawsAndTriggers : undefined,
            publicMaskVsPrivateSelf: c.publicMaskVsPrivateSelf || undefined,
            whatDrawsThemToPlayer: c.whatDrawsThemToPlayer || undefined,
            recentMemory: [],
            isNewsAccount: Boolean(c.isNewsAccount),
            followers: c.isNewsAccount ? 120000 : 18500 + i * 7200,
            reputation: 72,
            relationshipScore: 0,
            specialDynamic: c.specialDynamic || 'Acquaintance',
            dmFrequency:
              c.isNewsAccount
                ? ('low' as const)
                : c.dmFrequency === 'high' || c.dmFrequency === 'low' || c.dmFrequency === 'medium'
                  ? c.dmFrequency
                  : ('medium' as const),
          }),
      );
      setGeneratedCast(mappedCast);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Universe generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !tagline.trim() || !setting.trim()) {
      setError('Universe name, tagline, and setting are required.');
      return;
    }

    const cast = (
      generatedCast && generatedCast.length > 0
        ? generatedCast
        : [
            {
              id: `cu-rival-${Date.now()}`,
              name: 'Morgan Vale',
              handle: '@morgan.vale',
              role: 'Reigning Scene Icon',
              bio: 'never off the clock, never off the trending tab.',
              avatar: makePortraitSvg('MV', '#09090B', '#000000', '#F472B6'),
              personality: 'Sharp, ambitious, fiercely competitive, secretly curious about you.',
              isNewsAccount: false,
              followers: 48200,
              reputation: 74,
              relationshipScore: 0,
              specialDynamic: 'Rivals',
              dmFrequency: 'high' as const,
            },
            {
              id: `cu-ally-${Date.now()}`,
              name: 'Riley Brooks',
              handle: '@riley.brooks',
              role: 'Confidant & Insider',
              bio: 'keep your notifications on.',
              avatar: makePortraitSvg('RB', '#09090B', '#000000', '#34D399'),
              personality: 'Warm, quick-witted, loyal ally who always knows who is plotting what.',
              isNewsAccount: false,
              followers: 21500,
              reputation: 85,
              relationshipScore: 0,
              specialDynamic: 'Best Friends',
              dmFrequency: 'medium' as const,
            },
            {
              id: `cu-news-${Date.now()}`,
              name: `${name.trim()} Pulse`,
              handle: '@scenepulse',
              role: 'Anonymous Leak Account',
              bio: 'Anonymous tips and breaking scene leaks.',
              avatar: makePortraitSvg('SP', '#09090B', '#000000', '#FBBF24'),
              personality: 'Fast-breaking anonymous gossip wire amplifying every rumor.',
              isNewsAccount: true,
              followers: 95000,
              reputation: 45,
              relationshipScore: 0,
              specialDynamic: 'Frenemies',
              dmFrequency: 'low' as const,
            },
          ]
    ).map((c) => hydrateCharacterPsychology(c));

    const newsAccount = cast.find((c) => c.isNewsAccount) ?? cast[cast.length - 1];

    const universe: UniverseConfig = {
      id: `custom-uni-${Date.now()}`,
      name: name.trim(),
      tagline: tagline.trim(),
      setting: setting.trim(),
      aestheticAccent: '#09090B',
      themeDescription: themeDescription.trim() || tagline.trim(),
      defaultPlayerName: playerName.trim() || 'Jordan Cross',
      defaultPlayerHandle: playerHandle.trim() || '@jordan.cross',
      defaultPlayerRole: playerRole.trim() || 'New York Arrival',
      defaultPlayerBio: `from New York · navigating ${name.trim()} one status at a time.`,
      storyPresets: [
        {
          label: 'Opening Scene',
          image: 'https://i.pinimg.com/originals/ab/5f/28/ab5f283bf40aebbc8f8b9986f227ceec.jpg',
          caption: `First night in ${name.trim()}.`,
        },
      ],
      characters: cast,
      initialPosts: [
        {
          id: `cu-post-${Date.now()}`,
          authorId: newsAccount.id,
          isLeak: true,
          leakHeadline: openingHeadline || `BREAKING: Newcomer from New York Shakes Up ${name.trim()}`,
          content:
            openingBody ||
            `Sources inside ${setting.trim()} say ${playerName.trim()} just arrived from New York and already turned half the cast's group chats upside down.`,
          timestamp: 'Just now',
          dayNumber: 1,
          likes: 640,
          isLikedByPlayer: false,
          comments: [],
        },
      ],
      initialStories: [],
      acts: buildFallbackActs(name.trim()),
      isCustom: true,
    };

    onCreateUniverse(universe);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Custom Universe"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-white/[0.12] bg-[#09090B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <h2 className="text-base font-bold text-white">Create Universe</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create universe modal"
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6">
          <div className="rounded-2xl border border-white/[0.1] bg-black p-3.5 space-y-2">
            <label htmlFor="ai-uni-concept" className="block text-xs font-bold text-white">
              Generate Full Universe & Cast with AI (Optional)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="ai-uni-concept"
                type="text"
                value={aiConcept}
                onChange={(e) => setAiConcept(e.target.value)}
                placeholder="e.g. Formula 1 paddock rivalries & glamorous Monaco weekends"
                className="flex-1 rounded-xl border border-white/[0.12] bg-[#09090B] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerateWithAi}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#1D9BF0] px-4 py-2 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-50 whitespace-nowrap transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{generating ? 'Building...' : 'Generate with AI'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">Universe Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Monaco Paddock Club"
                className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">Setting</label>
              <input
                type="text"
                value={setting}
                onChange={(e) => setSetting(e.target.value)}
                placeholder="e.g. Monte Carlo · Silverstone"
                className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-300">Tagline</label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="High-stakes motorsport drama and paddock gossip"
              className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-300">Premise</label>
            <textarea
              rows={2}
              value={themeDescription}
              onChange={(e) => setThemeDescription(e.target.value)}
              placeholder="Describe the stakes, factions, and protagonist role..."
              className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">
                Default Player Name
              </label>
              <input
                type="text"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">
                Default Player Handle
              </label>
              <input
                type="text"
                value={playerHandle}
                onChange={(e) => setPlayerHandle(e.target.value)}
                className="w-full rounded-xl border border-white/[0.12] bg-black px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          {generatedCast && (
            <p className="text-xs font-semibold text-emerald-400">
              AI prepared {generatedCast.length} custom characters and an opening leak.
            </p>
          )}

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
              Save Universe
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
