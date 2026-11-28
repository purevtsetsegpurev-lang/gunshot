'use client';

import React, { useState } from 'react';
import { Key, ShieldCheck, X } from 'lucide-react';

interface ApiKeySettingsModalProps {
  onClose: () => void;
}

export default function ApiKeySettingsModal({ onClose }: ApiKeySettingsModalProps) {
  const [apiKeyInput, setApiKeyInput] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('status_pulse_custom_api_key') || '';
    }
    return '';
  });
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof window !== 'undefined') {
      if (apiKeyInput.trim()) {
        localStorage.setItem('status_pulse_custom_api_key', apiKeyInput.trim());
      } else {
        localStorage.removeItem('status_pulse_custom_api_key');
      }
    }
    setSaved(true);
    setTimeout(() => {
      onClose();
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-3xl border border-white/[0.12] bg-[#09090B] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Key className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Gemini API Key Settings</h2>
              <p className="text-xs text-zinc-400">Configure your API key for AI generation</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
              Gemini API Key
            </label>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full rounded-2xl border border-white/[0.12] bg-black px-4 py-3 text-sm text-white placeholder-zinc-600 focus:border-sky-400 focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-zinc-400">
              Your key is securely stored only in your browser&apos;s localStorage and sent directly to the simulation engine.
            </p>
          </div>

          {saved && (
            <div className="flex items-center gap-2 rounded-2xl bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-400">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>API key saved successfully!</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2.5 text-xs font-semibold text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#1D9BF0] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-sky-500 shadow-lg shadow-sky-500/20"
            >
              Save Key
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
