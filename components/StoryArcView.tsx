'use client';

import React, { useState } from 'react';
import { Award, BookOpen, CheckCircle2, Circle, Lock, ShieldAlert } from 'lucide-react';
import type { CodexEntry, GameMode, StoryAct } from '@/lib/types';

interface StoryArcViewProps {
  universeName: string;
  gameMode: GameMode;
  acts: StoryAct[];
  currentActNumber: number;
  storyCompleted: boolean;
  codexEntries?: CodexEntry[];
  onSwitchMode: (mode: GameMode) => void;
  onGoToFeed: () => void;
}

export default function StoryArcView({
  universeName,
  gameMode,
  acts,
  currentActNumber,
  storyCompleted,
  codexEntries = [],
  onSwitchMode,
  onGoToFeed,
}: StoryArcViewProps) {
  const [subTab, setSubTab] = useState<'acts' | 'codex'>('acts');

  const activeAct = acts.find((a) => a.actNumber === currentActNumber) ?? acts[0];
  const totalActs = acts.length;
  const completedActsCount = storyCompleted
    ? totalActs
    : Math.max(0, currentActNumber - 1);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl border border-[#2E2621] bg-[#161210] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-amber-400">
              {universeName} · {gameMode === 'goal' ? 'Goal / Story Mode' : 'Free Sandbox Mode'}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#FAF6F0]">
              {storyCompleted
                ? 'Story Resolution Unlocked'
                : gameMode === 'goal'
                  ? `Act ${currentActNumber} of ${totalActs}: ${activeAct?.title ?? ''}`
                  : 'Open-Ended Sandbox Simulation'}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#A89B8E]">
              {gameMode === 'goal'
                ? 'Complete the 4 milestone quests in each Act to unlock the next chapter of the story.'
                : 'You are currently in Free Sandbox Mode with no story restrictions. Switch to Goal Mode anytime to track Acts and quests.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {codexEntries.length > 0 && (
              <div className="inline-flex rounded-xl bg-[#201A16] p-1">
                <button
                  type="button"
                  onClick={() => setSubTab('acts')}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                    subTab === 'acts' ? 'bg-white text-zinc-950 shadow-sm' : 'text-[#A89B8E]'
                  }`}
                >
                  Story Acts ({totalActs})
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('codex')}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                    subTab === 'codex' ? 'bg-white text-zinc-950 shadow-sm' : 'text-[#A89B8E]'
                  }`}
                >
                  Lore Codex ({codexEntries.length})
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => onSwitchMode(gameMode === 'goal' ? 'sandbox' : 'goal')}
              className="min-h-[40px] rounded-xl border border-[#3D322B] bg-[#201A16] px-3.5 py-2 text-xs font-semibold text-[#FAF6F0] hover:border-[#524339]"
            >
              Switch to {gameMode === 'goal' ? 'Sandbox' : 'Goal Mode'}
            </button>
          </div>
        </div>

        {/* Overall Progress Bar */}
        {gameMode === 'goal' && totalActs > 0 && (
          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#A89B8E] tabular-nums">
              <span>Arc Progression</span>
              <span>
                {completedActsCount} / {totalActs} Acts Completed
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#261F1A]">
              <div
                className="h-full rounded-full bg-amber-500 transition-all"
                style={{ width: `${Math.round((completedActsCount / totalActs) * 100)}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Dedicated Story Resolution Screen upon Completing Final Act */}
      {storyCompleted && (
        <section className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-zinc-950">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#FAF6F0]">
                Final Story Resolution: The Storm Answered
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#EDE5DA]">
                Across {totalActs} Acts, you survived the Sovereign Council&apos;s Star-Iron and Moldavite Blade, resisted the Hollow Command, rescued your scholar father from the coastal fortress, fought alongside Evelyn Vance, Remus Lupin, and the Order of the Phoenix during the three-way climax, and reshaped the campus pulse on your own terms.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onGoToFeed}
                  className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-zinc-200"
                >
                  Continue Freeplay on Feed
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchMode('sandbox')}
                  className="rounded-xl border border-[#3D322B] bg-[#201A16] px-4 py-2 text-xs font-semibold text-[#FAF6F0] hover:border-[#524339]"
                >
                  Enter Sandbox Epilogue
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {subTab === 'codex' && codexEntries.length > 0 ? (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {codexEntries.map((entry) => {
            const unlocked = gameMode === 'sandbox' || currentActNumber >= entry.unlockAct || storyCompleted;
            return (
              <article
                key={entry.id}
                className="rounded-2xl border border-[#2E2621] bg-[#161210] p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#A89B8E]">
                    {entry.category} · Unlocks Act {entry.unlockAct}
                  </span>
                  {unlocked ? (
                    <BookOpen className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Lock className="h-4 w-4 text-[#786B5E]" />
                  )}
                </div>
                <h3 className="text-base font-bold text-[#FAF6F0]">{entry.title}</h3>
                {unlocked ? (
                  <>
                    <p className="text-xs font-semibold text-amber-300">{entry.summary}</p>
                    <p className="text-sm leading-relaxed text-[#D6C9BA]">{entry.details}</p>
                  </>
                ) : (
                  <p className="text-xs text-[#A89B8E]">
                    Reach Act {entry.unlockAct} in Goal Mode (or switch to Sandbox) to declassify this dossier.
                  </p>
                )}
              </article>
            );
          })}
        </section>
      ) : (
        <div className="space-y-6">
          {/* Active Act Spotlight */}
          {activeAct && !storyCompleted && (
            <section className="rounded-2xl border border-[#2E2621] bg-[#161210] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-amber-400">
                    {activeAct.chapterGroup} · Active Chapter
                  </p>
                  <h2 className="text-lg font-bold text-[#FAF6F0]">
                    Act {activeAct.actNumber}: {activeAct.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onGoToFeed}
                  className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-zinc-200"
                >
                  Go to Feed to Progress
                </button>
              </div>

              <p className="text-sm leading-relaxed text-[#D6C9BA]">{activeAct.summary}</p>

              {activeAct.loreReveal && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-200">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>{activeAct.loreReveal}</span>
                </div>
              )}

              <div className="space-y-2.5 pt-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#A89B8E]">
                  4 Milestone Quests to Unlock Act {Math.min(totalActs, activeAct.actNumber + 1)}
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {activeAct.quests.map((q) => (
                    <div
                      key={q.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${
                        q.completed
                          ? 'border-emerald-500/35 bg-emerald-500/10'
                          : 'border-[#2E2621] bg-[#100D0B]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {q.completed ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        ) : (
                          <Circle className="h-4 w-4 shrink-0 text-[#786B5E]" />
                        )}
                        <span
                          className={`truncate text-xs font-semibold ${
                            q.completed ? 'text-emerald-300 line-through' : 'text-[#FAF6F0]'
                          }`}
                        >
                          {q.label}
                        </span>
                      </div>
                      <span className="text-xs font-bold text-[#A89B8E] tabular-nums shrink-0">
                        {q.currentCount}/{q.targetCount}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Sequential Acts Roadmap */}
          <section className="rounded-2xl border border-[#2E2621] bg-[#161210] p-6">
            <h2 className="mb-4 text-sm font-bold text-[#FAF6F0]">
              Complete {totalActs}-Act Roadmap
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {acts.map((act) => {
                const isDone = storyCompleted || act.actNumber < currentActNumber;
                const isCurrent = !storyCompleted && act.actNumber === currentActNumber;
                const isLocked = !isDone && !isCurrent;
                return (
                  <div
                    key={act.actNumber}
                    className={`rounded-xl border p-4 ${
                      isCurrent
                        ? 'border-amber-400 bg-[#201A16]'
                        : isDone
                          ? 'border-emerald-500/30 bg-emerald-500/5'
                          : 'border-[#2E2621] bg-[#100D0B] opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-[#A89B8E] tabular-nums">Act {act.actNumber}</span>
                      <span
                        className={
                          isDone
                            ? 'text-emerald-400'
                            : isCurrent
                              ? 'text-amber-400'
                              : 'text-[#786B5E]'
                        }
                      >
                        {isDone ? 'Completed' : isCurrent ? 'In Progress' : 'Locked'}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-[#FAF6F0]">{act.title}</h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#A89B8E]">
                      {isLocked ? 'Complete previous act quests to unlock.' : act.summary}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
