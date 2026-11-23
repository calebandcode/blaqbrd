"use client";

import React, { useState } from "react";
import { UserProfile } from "@/lib/blackboard/cloudSync";
import {
  TUTOR_PERSONAS,
  TUTOR_VOICES,
  TutorPersonaId,
  TutorPreferences,
  TutorVoiceName,
} from "@/lib/blackboard/tutorPrefs";

interface DropdownOption<T extends string> {
  id: T;
  label: string;
  tagline: string;
}

interface SettingsDropdownProps<T extends string> {
  value: T;
  options: readonly DropdownOption<T>[];
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSelect: (id: T) => void;
  ariaLabel: string;
}

function SettingsDropdown<T extends string>({
  value,
  options,
  isOpen,
  onToggle,
  onClose,
  onSelect,
  ariaLabel,
}: SettingsDropdownProps<T>) {
  const current = options.find((o) => o.id === value) ?? options[0];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-medium text-zinc-200 transition hover:bg-zinc-900 hover:text-white"
      >
        <span>{current.label}</span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`text-zinc-500 transition-transform ${
            isOpen ? "rotate-180 text-zinc-300" : ""
          }`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={onClose} />
          <div className="absolute right-0 z-50 mt-2 w-60 rounded-2xl border border-zinc-800 bg-zinc-950/95 p-1.5 shadow-[0_16px_48px_rgba(0,0,0,0.9)] backdrop-blur-md">
            {options.map((opt) => {
              const active = opt.id === value;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onSelect(opt.id);
                    onClose();
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition ${
                    active
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-300 hover:bg-zinc-900/70 hover:text-white"
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium leading-tight">
                      {opt.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {opt.tagline}
                    </p>
                  </div>
                  {active && (
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="shrink-0 text-white"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

interface SettingsScreenProps {
  authUser: { id: string; email: string };
  userProfile: UserProfile | null;
  tutorPrefs: TutorPreferences;
  onChangeVoice: (voice: TutorVoiceName) => void;
  onChangePersona: (persona: TutorPersonaId) => void;
  onUpgradePro: () => Promise<void>;
  upgradingPro?: boolean;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

export default function SettingsScreen({
  authUser,
  userProfile,
  tutorPrefs,
  onChangeVoice,
  onChangePersona,
  onUpgradePro,
  upgradingPro = false,
  onSignOut,
  onClose,
}: SettingsScreenProps) {
  const [openMenu, setOpenMenu] = useState<"voice" | "persona" | null>(null);

  const limitSec = userProfile?.monthlyLimitSeconds ?? 15 * 60;
  const usedSec = userProfile?.monthlyLiveSecondsUsed ?? 0;
  const remainingSec = Math.max(0, limitSec - usedSec);
  const remMin = Math.floor(remainingSec / 60);
  const remRemSec = remainingSec % 60;
  const remainingLabel =
    remRemSec === 0 ? `${remMin}m` : `${remMin}m ${remRemSec}s`;
  const totalMin = Math.round(limitSec / 60);
  const usedPct = Math.min(
    100,
    Math.round((usedSec / Math.max(1, limitSec)) * 100)
  );

  return (
    <div className="blaqbrd-scroll fixed inset-0 z-30 overflow-y-auto bg-black px-6 pb-16 pt-6">
      {/* Top-left Back Button (matches Open Notebook screen) */}
      <button
        type="button"
        onClick={onClose}
        title="Back"
        aria-label="Back"
        className="fixed left-5 top-5 z-40 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-zinc-900/90 text-sm text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
      >
        ←
      </button>

      <div className="mx-auto flex w-full max-w-2xl flex-col">
        {/* Centered Header */}
        <h1 className="mb-10 text-center text-base font-semibold tracking-tight text-white">
          Settings
        </h1>

        {/* Tutor Section */}
        <section className="mb-8">
          <h2 className="mb-3 px-1 text-sm font-semibold text-zinc-200">
            Tutor
          </h2>
          <div className="divide-y divide-zinc-800/80 rounded-2xl border border-zinc-800/90 bg-zinc-950/90">
            {/* Voice Row */}
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-zinc-100">Voice</p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Choose the live Gemini voice your tutor speaks with.
                </p>
              </div>
              <SettingsDropdown
                value={tutorPrefs.voice}
                options={TUTOR_VOICES}
                isOpen={openMenu === "voice"}
                onToggle={() =>
                  setOpenMenu((m) => (m === "voice" ? null : "voice"))
                }
                onClose={() => setOpenMenu(null)}
                onSelect={onChangeVoice}
                ariaLabel="Tutor voice"
              />
            </div>

            {/* Teaching Style Row */}
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-zinc-100">
                  Teaching style
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {TUTOR_PERSONAS.find((p) => p.id === tutorPrefs.persona)
                    ?.tagline ?? "Patient, shows every step"}
                </p>
              </div>
              <SettingsDropdown
                value={tutorPrefs.persona}
                options={TUTOR_PERSONAS}
                isOpen={openMenu === "persona"}
                onToggle={() =>
                  setOpenMenu((m) => (m === "persona" ? null : "persona"))
                }
                onClose={() => setOpenMenu(null)}
                onSelect={onChangePersona}
                ariaLabel="Teaching style"
              />
            </div>
          </div>
        </section>

        {/* Account & Usage Section */}
        <section className="mb-8">
          <h2 className="mb-3 px-1 text-sm font-semibold text-zinc-200">
            Account &amp; Plan
          </h2>
          <div className="divide-y divide-zinc-800/80 rounded-2xl border border-zinc-800/90 bg-zinc-950/90">
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-zinc-100">Email</p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Your notebooks and saved replays sync to this account.
                </p>
              </div>
              <span className="truncate text-sm text-zinc-300">
                {authUser.email}
              </span>
            </div>

            <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-zinc-100">Current plan</p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {userProfile?.plan === "pro"
                    ? "200 live tutor minutes/month & unlimited notebooks."
                    : "15 free live tutor minutes/month. Upgrade to Pro ($19/mo) for 200 min/month."}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                <span className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 font-mono text-xs uppercase text-zinc-200">
                  {userProfile?.plan ?? "free"}
                </span>
                {userProfile?.plan !== "pro" && (
                  <button
                    type="button"
                    disabled={upgradingPro}
                    onClick={() => void onUpgradePro()}
                    className="cursor-pointer rounded-full bg-white px-4 py-1.5 text-xs font-medium text-black transition hover:bg-zinc-200 disabled:opacity-50"
                  >
                    {upgradingPro ? "Opening..." : "Upgrade — $19/mo"}
                  </button>
                )}
              </div>
            </div>

            <div className="px-5 py-4">
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm font-medium text-zinc-100">
                  Live tutor minutes
                </p>
                <span className="font-mono text-xs text-zinc-300">
                  {remainingLabel} / {totalMin}m left
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                <div
                  className="h-full rounded-full bg-white transition-all"
                  style={{ width: `${usedPct}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Session Section */}
        <section>
          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-950/90">
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div>
                <p className="text-sm font-medium text-zinc-100">Sign out</p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Sign out of blaqbrd on this device.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="cursor-pointer rounded-full border border-zinc-800 bg-zinc-900 px-4 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-white"
              >
                Sign out
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
