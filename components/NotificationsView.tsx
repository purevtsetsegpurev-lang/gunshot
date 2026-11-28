'use client';

import React, { useState } from 'react';
import {
  Bell,
  CheckCheck,
  Clapperboard,
  HeartHandshake,
  MessageCircle,
  MessageSquare,
  Radio,
  Sparkles,
} from 'lucide-react';
import type { AppNotification, Character, NotificationCategory } from '@/lib/types';
import AvatarImage from './AvatarImage';

interface NotificationsViewProps {
  notifications: AppNotification[];
  characters: Character[];
  onMarkAllRead: () => void;
  onSelectNotification: (notification: AppNotification) => void;
}

const CATEGORY_META: Record<
  NotificationCategory,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  dm: { label: 'Direct Message', colorClass: 'text-amber-400', Icon: MessageCircle },
  leak: { label: 'Anonymous Leak', colorClass: 'text-amber-400', Icon: Radio },
  reply: { label: 'Feed Activity', colorClass: 'text-amber-300', Icon: MessageSquare },
  relationship: { label: 'Relationship Shift', colorClass: 'text-rose-400', Icon: HeartHandshake },
  act: { label: 'Story Milestone', colorClass: 'text-emerald-400', Icon: Sparkles },
  activity: { label: 'Scene Finalized', colorClass: 'text-orange-300', Icon: Clapperboard },
};

export default function NotificationsView({
  notifications,
  characters,
  onMarkAllRead,
  onSelectNotification,
}: NotificationsViewProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Header */}
      <section className="rounded-2xl border border-[#2E2621] bg-[#161210] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
              <Bell className="h-4 w-4" />
              <span>Pulse Alerts</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#FAF6F0]">
              Notifications
            </h1>
            <p className="mt-1 text-sm text-[#A89B8E]">
              Real-time alerts for incoming DMs, viral leaks, comment threads, and relationship swings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-xl bg-[#201A16] p-1">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === 'all' ? 'bg-white text-zinc-950' : 'text-[#A89B8E] hover:text-white'
                }`}
              >
                All ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === 'unread' ? 'bg-white text-zinc-950' : 'text-[#A89B8E] hover:text-white'
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#3D322B] bg-[#201A16] px-3.5 py-1.5 text-xs font-semibold text-[#FAF6F0] hover:border-[#524339]"
              >
                <CheckCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span>Mark all read</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Notification List */}
      {visible.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#3D322B] bg-[#161210] p-10 text-center">
          <Bell className="mx-auto h-9 w-9 text-[#786B5E]" />
          <h2 className="mt-3 text-base font-bold text-[#FAF6F0]">
            {filter === 'unread' ? 'All Caught Up' : 'No Notifications Yet'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-[#A89B8E]">
            {filter === 'unread'
              ? 'You have read every alert. Advance the day or trigger a Live Pulse to see fresh campus chatter.'
              : 'As NPCs slide into your DMs, reply on threads, or leak scandals, alerts will stream in here.'}
          </p>
        </section>
      ) : (
        <div className="space-y-2.5">
          {visible.map((item) => {
            const meta = CATEGORY_META[item.category] ?? CATEGORY_META.reply;
            const Icon = meta.Icon;
            const relatedChar = item.relatedCharacterId
              ? characters.find((c) => c.id === item.relatedCharacterId)
              : undefined;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNotification(item)}
                className={`flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition-colors ${
                  item.read
                    ? 'border-[#2E2621] bg-[#161210] hover:border-[#3D322B]'
                    : 'border-amber-500/40 bg-[#1C1713] hover:border-amber-400/70'
                }`}
              >
                {relatedChar ? (
                  <AvatarImage
                    src={relatedChar.avatar}
                    name={relatedChar.name}
                    sizeClass="h-10 w-10 ring-1 ring-[#3D322B]"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#201A16] ring-1 ring-[#3D322B]">
                    <Icon className={`h-4 w-4 ${meta.colorClass}`} />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`text-[11px] font-bold ${meta.colorClass}`}>
                        {meta.label}
                      </span>
                      <span aria-hidden="true" className="text-[11px] text-[#524339]">
                        ·
                      </span>
                      <span className="text-[11px] text-[#A89B8E] tabular-nums">
                        Day {item.dayNumber} · {item.timestamp}
                      </span>
                    </div>
                    {!item.read && (
                      <span className="text-[11px] font-bold text-amber-400">Unread</span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-[#FAF6F0]">{item.title}</p>
                  <p className="text-xs leading-relaxed text-[#D6C9BA]">{item.body}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
