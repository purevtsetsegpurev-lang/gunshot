'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  ChevronRight,
  ImagePlus,
  Link2,
  MessageCircle,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { Character, DMThread } from '@/lib/types';
import { getDynamicEmoji, getRelationshipTierInfo, isSafeImageUrl } from '@/lib/game-rules';
import { compressImageFile } from '@/lib/image-compression';
import AvatarImage from './AvatarImage';

interface DMsViewProps {
  player: Character;
  characters: Character[];
  threads: DMThread[];
  selectedCharacterId: string | null;
  onSelectCharacter: (characterId: string | null) => void;
  onAddContact: (characterId: string) => void;
  onSendDm: (characterId: string, text: string, image?: string) => Promise<void>;
  onOpenAccount: (characterId: string) => void;
  onToggleBlock?: (characterId: string) => void;
}

export default function DMsView({
  player,
  characters,
  threads,
  selectedCharacterId,
  onSelectCharacter,
  onAddContact,
  onSendDm,
  onOpenAccount,
  onToggleBlock,
}: DMsViewProps) {
  const [messageText, setMessageText] = useState('');
  const [attachedImage, setAttachedImage] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [imageUrlDraft, setImageUrlDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Only show contacts that have been added into dmThreads during gameplay!
  const threadIds = new Set(threads.map((t) => t.characterId));
  const addedContacts = threads
    .map((t) => characters.find((c) => c.id === t.characterId))
    .filter((c): c is Character => Boolean(c && !c.isNewsAccount));

  // On mobile, only show the active chat screen when a specific contact is selected.
  // On desktop (lg+), fall back to the first contact so the right pane isn't empty.
  const hasExplicitSelection = Boolean(selectedCharacterId && threadIds.has(selectedCharacterId));
  const activeId = hasExplicitSelection
    ? selectedCharacterId
    : addedContacts[0]?.id ?? null;

  const activeCharacter = addedContacts.find((c) => c.id === activeId) ?? null;
  const activeCharacterId = activeCharacter?.id ?? null;
  const activeThread = threads.find((t) => t.characterId === activeId) ?? null;
  const activeMessageCount = activeThread?.messages.length ?? 0;

  useEffect(() => {
    if (activeCharacterId && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'auto', block: 'end' });
    }
  }, [activeCharacterId, activeMessageCount, sending]);

  // Characters eligible to be added as new DM contacts (exclude news & blocked)
  const availableToAdd = characters.filter((c) => {
    if (c.isNewsAccount || c.isBlocked || threadIds.has(c.id)) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.handle.toLowerCase().includes(q) ||
      c.role.toLowerCase().includes(q)
    );
  });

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
        setAttachedImage(compressed);
        setError('');
        setShowUrlInput(false);
      }
    } catch {
      setError('Could not process photo.');
    }
    e.target.value = '';
  };

  const handleApplyImageUrl = () => {
    const trimmed = imageUrlDraft.trim();
    if (!isSafeImageUrl(trimmed)) {
      setError('Enter a valid http(s) image URL.');
      return;
    }
    setAttachedImage(trimmed);
    setImageUrlDraft('');
    setError('');
    setShowUrlInput(false);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCharacter || (!messageText.trim() && !attachedImage)) return;
    setError('');
    setSending(true);
    try {
      const payloadText = messageText.trim() || 'Sent a photo';
      const payloadImg = attachedImage || undefined;
      setMessageText('');
      setAttachedImage('');
      setImageUrlDraft('');
      setShowUrlInput(false);
      await onSendDm(activeCharacter.id, payloadText, payloadImg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send DM.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-0 sm:space-y-4">
      <div className="grid grid-cols-1 overflow-hidden rounded-none border-0 sm:rounded-2xl sm:border border-white/[0.1] bg-black lg:grid-cols-12">
        {/* Left Conversation Contacts List — hidden on mobile while a chat is open */}
        <aside
          className={`${
            hasExplicitSelection ? 'hidden lg:block' : 'block'
          } border-b border-white/[0.1] bg-[#09090B] p-3.5 lg:col-span-4 lg:border-b-0 lg:border-r`}
        >
          <div className="mb-3 flex items-center justify-between gap-2 px-1 pt-0.5">
            <div>
              <h2 className="text-sm font-extrabold tracking-tight text-white">Direct Messages</h2>
              <p className="text-[11px] text-zinc-500 tabular-nums">
                {addedContacts.length} {addedContacts.length === 1 ? 'contact' : 'contacts'} added
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setPickerOpen(true);
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-black transition-all hover:bg-zinc-200 whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add Contact</span>
            </button>
          </div>

          {addedContacts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.12] bg-black p-6 text-center">
              <MessageCircle className="mx-auto h-7 w-7 text-zinc-500" />
              <p className="mt-2.5 text-xs font-bold text-white">Your Inbox Is Empty</p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                Contacts are not pre-loaded. Add characters as you meet them, click Message on a profile, or wait for someone to slide into your DMs.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPickerOpen(true);
                }}
                className="mt-4 inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/[0.14] bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:border-sky-400/60"
              >
                <UserPlus className="h-3.5 w-3.5 text-sky-400" />
                <span>Add First Contact</span>
              </button>
            </div>
          ) : (
            <div className="max-h-[540px] space-y-1 overflow-y-auto">
              {addedContacts.map((char) => {
                const thread = threads.find((t) => t.characterId === char.id);
                const lastMsg = thread?.messages[thread.messages.length - 1];
                const isSelected = activeCharacter?.id === char.id;
                const tier = getRelationshipTierInfo(char.relationshipScore);
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => onSelectCharacter(char.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border border-sky-400/40 bg-zinc-900 text-white'
                        : 'border border-transparent text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    <AvatarImage
                      src={char.avatar}
                      name={char.name}
                      sizeClass="h-10 w-10 ring-1 ring-white/[0.16]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 truncate text-xs font-bold">
                          <span>{char.isBlocked ? '🚫' : tier.emoji}</span>
                          <span className="truncate">{char.name}</span>
                          <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-[#1D9BF0] text-black" />
                        </span>
                        {thread && thread.unreadCount > 0 && !char.isBlocked && (
                          <span className="rounded-full bg-[#1D9BF0] px-2 py-0.5 text-[10px] font-bold text-white tabular-nums shrink-0">
                            {thread.unreadCount} new
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-zinc-400">
                        {char.isBlocked
                          ? 'Blocked'
                          : lastMsg
                            ? `${lastMsg.image ? '📷 ' : ''}${lastMsg.text}`
                            : `${getDynamicEmoji(char.specialDynamic)} ${char.specialDynamic} · Tap to chat`}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600 lg:hidden" />
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Active Thread — opens directly on mobile when a profile is tapped (no scrolling down) */}
        <section
          className={`${
            hasExplicitSelection ? 'flex' : 'hidden lg:flex'
          } h-[calc(100dvh-136px)] min-h-[460px] sm:h-[640px] flex-col bg-black lg:col-span-8`}
        >
          {activeCharacter ? (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.1] bg-[#09090B] px-3 py-2.5 sm:px-5 sm:py-3.5">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectCharacter(null)}
                    aria-label="Back to Direct Messages list"
                    className="inline-flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-zinc-900 text-white hover:bg-zinc-800"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAccount(activeCharacter.id)}
                    className="group flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3 text-left"
                  >
                    <AvatarImage
                      src={activeCharacter.avatar}
                      name={activeCharacter.name}
                      sizeClass="h-9 w-9 sm:h-10 sm:w-10 ring-1 ring-white/[0.18] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 truncate text-sm font-bold text-white group-hover:underline">
                        <span className="truncate">{activeCharacter.name}</span>
                        <BadgeCheck className="h-4 w-4 shrink-0 fill-[#1D9BF0] text-black" />
                      </p>
                      <p className="truncate text-[11px] sm:text-xs text-zinc-400 tabular-nums">
                        {activeCharacter.handle} · {getDynamicEmoji(activeCharacter.specialDynamic)}{' '}
                        {activeCharacter.specialDynamic} ·{' '}
                        {getRelationshipTierInfo(activeCharacter.relationshipScore).friendshipPercent}%
                      </p>
                    </div>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {onToggleBlock && (
                    <button
                      type="button"
                      onClick={() => onToggleBlock(activeCharacter.id)}
                      className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold whitespace-nowrap ${
                        activeCharacter.isBlocked
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                          : 'border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                      }`}
                    >
                      {activeCharacter.isBlocked ? (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Unblock</span>
                        </>
                      ) : (
                        <>
                          <Ban className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Block</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenAccount(activeCharacter.id)}
                    className="min-h-[32px] rounded-full border border-white/[0.14] bg-zinc-900 px-3 sm:px-3.5 py-1 text-[11px] sm:text-xs font-semibold text-white hover:bg-zinc-800 whitespace-nowrap"
                  >
                    Profile
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-3.5 sm:p-5">
                {!activeThread || activeThread.messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <MessageCircle className="h-8 w-8 text-zinc-600" />
                    <p className="mt-2 text-sm font-semibold text-white">
                      Message {activeCharacter.name}
                    </p>
                    <p className="mt-1 max-w-xs text-xs text-zinc-400">
                      Send a direct message or photo shaped by your {activeCharacter.specialDynamic} dynamic.
                    </p>
                  </div>
                ) : (
                  activeThread.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.isFromPlayer ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          msg.isFromPlayer
                            ? 'bg-[#1D9BF0] text-white font-medium shadow-sm'
                            : 'border border-white/[0.1] bg-[#09090B] text-zinc-100'
                        }`}
                      >
                        {msg.image && (
                          <div className="mb-2 overflow-hidden rounded-xl border border-black/20 bg-black">
                            <img
                              src={msg.image}
                              alt="Direct message attachment"
                              referrerPolicy="no-referrer"
                              className="max-h-60 w-full object-cover"
                            />
                          </div>
                        )}
                        <p>{msg.text}</p>
                        <p
                          className={`mt-1 text-[10px] ${
                            msg.isFromPlayer ? 'text-sky-100/80' : 'text-zinc-500'
                          }`}
                        >
                          {msg.isFromPlayer ? player.name : activeCharacter.name} · {msg.timestamp}
                        </p>
                      </div>
                    </div>
                  ))
                )}
                {sending && (
                  <div className="flex justify-start">
                    <div className="inline-flex items-center gap-2 rounded-2xl border border-white/[0.1] bg-[#09090B] px-4 py-2.5 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1" aria-hidden="true">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400" />
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400/75 [animation-delay:150ms]" />
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400/50 [animation-delay:300ms]" />
                      </span>
                      <span className="italic">{activeCharacter.name} is typing...</span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {error && <p className="px-5 pb-2 text-xs font-medium text-rose-400">{error}</p>}

              {activeCharacter.isBlocked ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.1] bg-black p-4">
                  <p className="text-xs font-medium text-rose-200">
                    You blocked {activeCharacter.name}. Unblock to send or receive messages.
                  </p>
                  {onToggleBlock && (
                    <button
                      type="button"
                      onClick={() => onToggleBlock(activeCharacter.id)}
                      className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-4 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      Unblock
                    </button>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={handleSend}
                  className="space-y-2 border-t border-white/[0.1] bg-[#09090B] p-3 sm:p-4"
                >
                  {attachedImage && (
                    <div className="relative inline-block overflow-hidden rounded-xl border border-sky-500/40 bg-black">
                      <img
                        src={attachedImage}
                        alt="DM attachment preview"
                        referrerPolicy="no-referrer"
                        className="h-24 w-auto max-w-[200px] object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setAttachedImage('')}
                        aria-label="Remove DM photo"
                        className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/80 text-white hover:bg-black"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {showUrlInput && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={imageUrlDraft}
                        onChange={(e) => setImageUrlDraft(e.target.value)}
                        placeholder="Paste image URL (https://...)..."
                        aria-label="DM image URL"
                        className="min-w-0 flex-1 rounded-full border border-white/[0.14] bg-black px-3 py-1.5 text-xs text-white placeholder:text-zinc-500"
                      />
                      <button
                        type="button"
                        onClick={handleApplyImageUrl}
                        className="rounded-full bg-[#1D9BF0] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1A8CD8]"
                      >
                        Attach
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowUrlInput(false);
                          setError('');
                        }}
                        className="rounded-full border border-white/[0.14] px-2.5 py-1.5 text-xs text-zinc-400 hover:text-white"
                      >
                        Close
                      </button>
                    </div>
                  )}

                  <div className="space-y-2">
                    <textarea
                      rows={2}
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                          e.preventDefault();
                          if (!sending && (messageText.trim() || attachedImage)) {
                            void handleSend(e as unknown as React.FormEvent);
                          }
                        }
                      }}
                      placeholder={`Message ${activeCharacter.name}...`}
                      aria-label="Direct message input"
                      className="block w-full min-h-[58px] resize-y rounded-2xl border border-white/[0.12] bg-black px-3.5 py-2.5 text-base sm:text-sm leading-relaxed text-white placeholder:text-zinc-500 focus:border-sky-400/70 focus:outline-none"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <label
                          title="Upload photo to DM"
                          aria-label="Upload photo to DM"
                          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/[0.12] bg-zinc-900 text-sky-400 hover:border-sky-400/60 hover:bg-zinc-800"
                        >
                          <ImagePlus className="h-4 w-4" />
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleFileUpload}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowUrlInput((v) => !v)}
                          title="Paste image URL"
                          aria-label="Paste DM image URL"
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-zinc-900 text-zinc-300 hover:border-sky-400/60 hover:text-white"
                        >
                          <Link2 className="h-4 w-4" />
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={sending || (!messageText.trim() && !attachedImage)}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-full bg-[#1D9BF0] px-5 py-2 text-xs font-bold text-white hover:bg-[#1A8CD8] disabled:opacity-40"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{sending ? 'Sending...' : 'Send'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <UserPlus className="h-10 w-10 text-zinc-600" />
              <h3 className="mt-3 text-base font-bold text-white">No DM Contacts Added Yet</h3>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-zinc-400">
                Your DMs start blank like a real phone. Add a cast member to start texting, or open any profile in the Feed or Cast directory and tap Message.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPickerOpen(true);
                }}
                className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#1D9BF0] px-5 py-2 text-xs font-bold text-white hover:bg-[#1A8CD8]"
              >
                <UserPlus className="h-4 w-4" />
                <span>Add Contact</span>
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Add Contact Picker Modal */}
      {pickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add DM Contact"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
        >
          <div className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#09090B] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.1] px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-white">Add Contact to DMs</h3>
                <p className="text-xs text-zinc-400">
                  Choose someone from the universe to unlock direct messaging.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Close contact picker"
                className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-white/[0.1] p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search cast member..."
                  aria-label="Search contacts to add"
                  className="w-full rounded-full border border-white/[0.12] bg-black py-2 pl-9 pr-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto p-3">
              {availableToAdd.length === 0 ? (
                <p className="p-6 text-center text-xs text-zinc-400">
                  No remaining characters match your search.
                </p>
              ) : (
                availableToAdd.map((char) => {
                  const tier = getRelationshipTierInfo(char.relationshipScore);
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => {
                        onAddContact(char.id);
                        setPickerOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-transparent p-2.5 text-left transition-colors hover:border-white/[0.1] hover:bg-white/[0.04]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarImage
                          src={char.avatar}
                          name={char.name}
                          sizeClass="h-10 w-10 ring-1 ring-white/[0.15]"
                        />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 truncate text-xs font-bold text-white">
                            <span>{tier.emoji}</span>
                            <span className="truncate">{char.name}</span>
                            <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-[#1D9BF0] text-black" />
                          </p>
                          <p className="truncate text-[11px] text-zinc-400">
                            {char.handle} · {getDynamicEmoji(char.specialDynamic)}{' '}
                            {char.specialDynamic}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-full border border-white/[0.14] bg-zinc-900 px-3 py-1 text-[11px] font-bold text-sky-400 shrink-0">
                        + Add
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
