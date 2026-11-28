'use client';

import React, { useState } from 'react';
import { CalendarDays, ChevronDown, ChevronUp, Clapperboard, MapPin, Radio, Users } from 'lucide-react';
import type { Character, CompletedActivity } from '@/lib/types';
import AvatarImage from './AvatarImage';

interface ActivitiesHistoryViewProps {
  activities: CompletedActivity[];
  characters: Character[];
  onOpenAccount: (characterId: string) => void;
  onGoToFeedComposer: () => void;
}

export default function ActivitiesHistoryView({
  activities,
  characters,
  onOpenAccount,
  onGoToFeedComposer,
}: ActivitiesHistoryViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(activities[0]?.id ?? null);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Header Card */}
      <section className="rounded-2xl border border-[#232634] bg-[#12141C] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-400">
              <Clapperboard className="h-4 w-4" />
              <span>Player Activity Archive</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F8FAFC]">
              Activities History
            </h1>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Every scene you directed, who showed up, how Reputation and Relationships shifted, and what Anonymous Wires leaked.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-semibold text-[#94A3B8] tabular-nums">
              {activities.length} {activities.length === 1 ? 'scene' : 'scenes'} logged
            </span>
            <button
              type="button"
              onClick={onGoToFeedComposer}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-zinc-950 transition-colors hover:bg-zinc-200 whitespace-nowrap"
            >
              <span>Create Activity</span>
            </button>
          </div>
        </div>
      </section>

      {/* Empty State or Chronological Archive */}
      {activities.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#2A2E3F] bg-[#12141C] p-10 text-center">
          <Clapperboard className="mx-auto h-9 w-9 text-[#64748B]" />
          <h2 className="mt-3 text-base font-bold text-[#F8FAFC]">No Completed Activities Yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#94A3B8]">
            Switch to the ACTIVITY tab in the Feed composer to stage a meetup, confrontation, duel, or secret conversation. Finalized scenes are preserved here permanently.
          </p>
          <button
            type="button"
            onClick={onGoToFeedComposer}
            className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white px-5 py-2 text-xs font-bold text-zinc-950 hover:bg-zinc-200"
          >
            Go to Feed Composer
          </button>
        </section>
      ) : (
        <div className="space-y-4">
          {activities.map((activity) => {
            const isExpanded = expandedId === activity.id;
            const attendees = activity.attendeeIds
              .map((id) => characters.find((c) => c.id === id))
              .filter((c): c is Character => Boolean(c));
            const leakAuthor = activity.leakAuthorId
              ? characters.find((c) => c.id === activity.leakAuthorId)
              : undefined;

            return (
              <article
                key={activity.id}
                className="overflow-hidden rounded-2xl border border-[#232634] bg-[#12141C]"
              >
                {/* Activity Summary Header */}
                <div className="p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#94A3B8] tabular-nums">
                        <span className="inline-flex items-center gap-1 font-semibold text-indigo-400">
                          <CalendarDays className="h-3.5 w-3.5" />
                          Day {activity.dayNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {activity.timeSetting}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{activity.timestamp}</span>
                      </div>
                      <h2 className="text-base font-bold text-[#F8FAFC]">{activity.prompt}</h2>
                      {activity.summary && (
                        <p className="text-sm leading-relaxed text-[#CBD5E1]">{activity.summary}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          activity.repDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        Rep {activity.repDelta >= 0 ? `+${activity.repDelta}` : activity.repDelta}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : activity.id)}
                        aria-expanded={isExpanded}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#2A2E3F] bg-[#181B26] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#3D435C]"
                      >
                        <span>{isExpanded ? 'Hide Scene' : 'Read Scene'}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Attendees & Relationship Deltas */}
                  <div className="flex flex-wrap items-center gap-3 border-t border-[#1D202C] pt-3">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#94A3B8]">
                      <Users className="h-3.5 w-3.5" />
                      Cast:
                    </span>
                    {attendees.map((char) => {
                      const delta = activity.relationshipDeltas[char.id] ?? 0;
                      return (
                        <button
                          key={char.id}
                          type="button"
                          onClick={() => onOpenAccount(char.id)}
                          className="inline-flex items-center gap-2 rounded-xl border border-[#232634] bg-[#181B26] px-2.5 py-1 text-xs text-[#F8FAFC] hover:border-[#3E445B]"
                        >
                          <AvatarImage src={char.avatar} name={char.name} sizeClass="h-5 w-5" />
                          <span className="font-semibold">{char.name}</span>
                          {delta !== 0 && (
                            <span
                              className={`font-bold tabular-nums ${
                                delta > 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {delta > 0 ? `+${delta}` : delta}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Leak Headline Line */}
                  {activity.leakHeadline && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                      <Radio className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <div>
                        <span className="font-bold text-amber-300">
                          {leakAuthor ? `${leakAuthor.name} Leak` : 'Anonymous Leak'}:{' '}
                        </span>
                        <span className="text-[#F8FAFC]">{activity.leakHeadline}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Expanded Scene Replay with Separated Narration & Spoken Dialogue Cards */}
                {isExpanded && (
                  <div className="space-y-3.5 border-t border-[#232634] bg-[#0D0F15] p-5">
                    {activity.segments.map((seg, idx) =>
                      seg.type === 'dialogue' ? (
                        <div
                          key={`hist-seg-${activity.id}-${idx}`}
                          className="rounded-xl border border-[#262A3B] bg-[#151822] px-4 py-3.5"
                        >
                          <p className="mb-1 text-xs font-bold tracking-wide text-indigo-300">
                            {seg.speakerName || 'Speaker'}
                          </p>
                          <p className="text-sm leading-relaxed text-[#F8FAFC]">
                            &ldquo;{seg.text}&rdquo;
                          </p>
                        </div>
                      ) : (
                        <p
                          key={`hist-seg-${activity.id}-${idx}`}
                          className="px-1 py-0.5 text-sm leading-7 text-[#CBD5E1]"
                        >
                          {seg.text}
                        </p>
                      ),
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
