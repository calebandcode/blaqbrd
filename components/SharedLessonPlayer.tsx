"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { compileLesson } from "@/lib/blackboard/strokeEngine";
import {
  ExcalidrawStrokeCache,
  isAiElementId,
} from "@/lib/blackboard/excalidrawAdapter";
import {
  LessonAnimationRunner,
  RunnerFrameState,
} from "@/lib/blackboard/animationRunner";
import { BlackboardCameraController } from "@/lib/blackboard/cameraController";
import { BoardRect } from "@/lib/blackboard/layoutEngine";
import { VoiceNarrator } from "@/lib/blackboard/voiceNarrator";
import { BlackboardLesson, CompiledLesson, LessonStep } from "@/lib/blackboard/types";

const ExcalidrawBlackboard = dynamic(
  () => import("@/components/ExcalidrawBlackboard"),
  { ssr: false }
);

const SPEEDS = [0.75, 1, 1.25, 1.5] as const;

interface SharedLessonPlayerProps {
  lesson: BlackboardLesson;
  audioUrl: string | null;
}

export default function SharedLessonPlayer({
  lesson,
  audioUrl,
}: SharedLessonPlayerProps) {
  const compiled = useMemo(() => compileLesson(lesson), [lesson]);

  const excalidrawApiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const runnerRef = useRef<LessonAnimationRunner | null>(null);
  const strokeCacheRef = useRef<ExcalidrawStrokeCache>(new ExcalidrawStrokeCache());
  const cameraRef = useRef<BlackboardCameraController>(
    new BlackboardCameraController()
  );
  const narratorRef = useRef<VoiceNarrator | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const lastRenderedSigRef = useRef("");
  const lastFollowedIdRef = useRef("");
  const lastActiveRectRef = useRef<BoardRect | undefined>(undefined);
  const lastUiSyncRef = useRef(0);
  const autoFollowRef = useRef(true);
  const voiceEnabledRef = useRef(true);
  const speedIdxRef = useRef(1);

  const [started, setStarted] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speedIdx, setSpeedIdx] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const [frameState, setFrameState] = useState<RunnerFrameState>({
    currentTime: 0,
    totalDuration: compiled.totalDuration,
    isPlaying: false,
    speed: 1,
    currentStepIndex: 0,
  });

  const getNarrator = useCallback(() => {
    if (!narratorRef.current) {
      narratorRef.current = new VoiceNarrator();
    }
    return narratorRef.current;
  }, []);

  const pushCompiledToExcalidraw = useCallback(
    (
      targetCompiled: CompiledLesson,
      timeMs: number,
      cache: ExcalidrawStrokeCache
    ) => {
      const api = excalidrawApiRef.current;
      if (!api) return;

      const { elements: aiElements, activeElement, completedCount } =
        cache.buildElementsAtTime(targetCompiled, timeMs);

      const sig = `${completedCount}:${activeElement?.id ?? ""}:${activeElement?.version ?? 0}`;
      if (sig === lastRenderedSigRef.current) return;
      lastRenderedSigRef.current = sig;

      const existing = api.getSceneElements();
      const userElements = existing.filter((el) => !isAiElementId(el.id));

      api.updateScene({
        elements: [...(aiElements as unknown as typeof existing), ...userElements],
      });

      const focusEl = activeElement ?? aiElements[aiElements.length - 1];
      if (focusEl) {
        const rect: BoardRect = {
          x: focusEl.x,
          y: focusEl.y,
          w: Math.max(40, focusEl.width),
          h: Math.max(40, focusEl.height),
        };
        lastActiveRectRef.current = rect;
        if (autoFollowRef.current && focusEl.id !== lastFollowedIdRef.current) {
          lastFollowedIdRef.current = focusEl.id;
          cameraRef.current.ensureRectVisible(api, rect);
        }
      }
    },
    []
  );

  const handleManualScroll = useCallback(() => {
    if (cameraRef.current.isProgrammaticScroll()) return;
    autoFollowRef.current = false;
  }, []);

  const handleStepStart = useCallback(
    (step: LessonStep) => {
      if (audioUrl) return;
      if (step.explanation) {
        getNarrator().speak(step.explanation);
      }
    },
    [audioUrl, getNarrator]
  );

  const shouldHoldAtStepEnd = useCallback(() => {
    if (audioUrl) return false;
    const narrator = getNarrator();
    if (narrator.isEnabled() && narrator.isSpeaking()) {
      narrator.waitUntilFinished().then(() => {
        runnerRef.current?.releaseGate();
      });
      return true;
    }
    return false;
  }, [audioUrl, getNarrator]);

  // Sync mute & playback speed
  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
    getNarrator().setEnabled(voiceEnabled);
    if (!voiceEnabled) runnerRef.current?.releaseGate();
    if (audioRef.current) {
      audioRef.current.muted = !voiceEnabled;
    }
  }, [getNarrator, voiceEnabled]);

  useEffect(() => {
    speedIdxRef.current = speedIdx;
    const rate = SPEEDS[speedIdx];
    getNarrator().setRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
    runnerRef.current?.setSpeed(rate);
  }, [getNarrator, speedIdx]);

  // Mount runner & optional recorded Gemini audio
  useEffect(() => {
    strokeCacheRef.current.clear();
    lastRenderedSigRef.current = "";

    let audio: HTMLAudioElement | null = null;
    if (audioUrl) {
      audio = new Audio(audioUrl);
      audio.preload = "auto";
      audio.muted = !voiceEnabledRef.current;
      audio.playbackRate = SPEEDS[speedIdxRef.current];
      audioRef.current = audio;
    }

    const runner = new LessonAnimationRunner(compiled, {
      onFrame: (state) => {
        pushCompiledToExcalidraw(
          compiled,
          state.currentTime,
          strokeCacheRef.current
        );

        if (audio) {
          const targetSec = state.currentTime / 1000;
          if (Math.abs(audio.currentTime - targetSec) > 0.35) {
            try {
              audio.currentTime = targetSec;
            } catch {
              // ignore seek before metadata ready
            }
          }
          if (
            state.isPlaying &&
            audio.paused &&
            state.currentTime < state.totalDuration - 100
          ) {
            void audio.play().catch(() => {});
          } else if (!state.isPlaying && !audio.paused) {
            audio.pause();
          }
        }

        const now = performance.now();
        if (
          !state.isPlaying ||
          state.currentTime === 0 ||
          state.currentTime >= state.totalDuration ||
          now - lastUiSyncRef.current > 50
        ) {
          lastUiSyncRef.current = now;
          setFrameState(state);
        }
      },
      onStepStart: handleStepStart,
      shouldHoldAtStepEnd,
    });

    runner.setSpeed(SPEEDS[speedIdxRef.current]);
    runnerRef.current = runner;

    return () => {
      if (audio) {
        audio.pause();
        audio.src = "";
        audioRef.current = null;
      }
      getNarrator().stop();
      runner.destroy();
      if (runnerRef.current === runner) {
        runnerRef.current = null;
      }
    };
  }, [
    audioUrl,
    compiled,
    getNarrator,
    handleStepStart,
    pushCompiledToExcalidraw,
    shouldHoldAtStepEnd,
  ]);

  const handleApiReady = useCallback(
    (api: ExcalidrawImperativeAPI) => {
      excalidrawApiRef.current = api;
      lastRenderedSigRef.current = "";
      cameraRef.current.fitBoard(api);
      const current = runnerRef.current?.getState().currentTime ?? 0;
      pushCompiledToExcalidraw(compiled, current, strokeCacheRef.current);
    },
    [compiled, pushCompiledToExcalidraw]
  );

  const handleStartReplay = useCallback(() => {
    setStarted(true);
    autoFollowRef.current = true;
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.muted = !voiceEnabledRef.current;
      void audioRef.current.play().catch(() => {});
    }
    runnerRef.current?.replay();
  }, []);

  const handleCopyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore clipboard error
    }
  }, []);

  const activeStep = lesson.steps[frameState.currentStepIndex];
  const tryLiveHref = `/?prompt=${encodeURIComponent(lesson.problem || lesson.title)}`;
  const totalDuration = Math.max(1, frameState.totalDuration);
  const isFinished =
    started &&
    !frameState.isPlaying &&
    frameState.currentTime >= totalDuration - 80;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black text-white select-none">
      {/* Full-Screen Excalidraw Blackboard */}
      <ExcalidrawBlackboard
        showTools={false}
        onApiReady={handleApiReady}
        onManualScroll={handleManualScroll}
      />

      {/* Top Bar: Brand + Title on Left, Viral CTA on Right */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link
          href="/"
          className="pointer-events-auto flex min-w-0 items-center gap-2.5 rounded-full border border-zinc-800/90 bg-zinc-950/90 px-3.5 py-2 backdrop-blur-md transition hover:border-zinc-700 hover:bg-zinc-900"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 38 38"
            fill="none"
            aria-hidden="true"
            className="shrink-0 -translate-y-0.5 text-red-500"
          >
            <path d="M6 32L27 11" stroke="currentColor" strokeWidth="5.2" strokeLinecap="round" />
            <path d="M19.6 13.6L24.4 18.4" stroke="#000000" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M12 6.5V13.5M8.5 10H15.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M26 23H33" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M22.2 3.7L25.8 7.3M25.8 3.7L22.2 7.3" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
          <span className="font-excalifont text-sm tracking-wider text-white">
            BLAQBRD
          </span>
          <span className="hidden h-3.5 w-px bg-zinc-800 sm:inline-block" />
          <span className="hidden max-w-[260px] truncate font-excalifont text-sm text-zinc-300 sm:inline">
            {lesson.title}
          </span>
        </Link>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="cursor-pointer rounded-full border border-zinc-800/90 bg-zinc-950/90 px-3 py-2 text-xs font-medium text-zinc-300 backdrop-blur-md transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-white"
          >
            {copiedLink ? "Link copied!" : "Copy link"}
          </button>
          <Link
            href={tryLiveHref}
            className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-zinc-200"
          >
            Try live on blaqbrd →
          </Link>
        </div>
      </header>

      {/* Initial Tap-to-Play Overlay (satisfies browser audio autoplay rules) */}
      {!started && (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-center bg-black/75 px-6 text-center backdrop-blur-[2px]">
          <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
            Shared Chalk Replay · {lesson.steps.length} steps
          </p>
          <h1 className="mt-3 max-w-2xl font-excalifont text-3xl leading-snug text-white sm:text-5xl">
            {lesson.title}
          </h1>
          <button
            type="button"
            onClick={handleStartReplay}
            className="mt-7 flex cursor-pointer items-center gap-3 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-black shadow-[0_8px_32px_rgba(255,255,255,0.16)] transition hover:scale-[1.02] hover:bg-zinc-200"
          >
            <span>▶</span>
            <span>{audioUrl ? "Play lesson with voice" : "Play chalk replay"}</span>
          </button>
        </div>
      )}

      {/* End-of-Replay Conversion Overlay */}
      {isFinished && (
        <div className="pointer-events-none fixed inset-x-0 bottom-28 z-30 flex justify-center px-4">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/95 px-4 py-3 shadow-[0_12px_40px_rgba(0,0,0,0.85)] backdrop-blur-md">
            <span className="font-excalifont text-sm text-zinc-300">
              Want to ask a follow-up or solve your own problem?
            </span>
            <button
              type="button"
              onClick={handleStartReplay}
              className="cursor-pointer rounded-full border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 hover:text-white"
            >
              ↺ Replay
            </button>
            <Link
              href={tryLiveHref}
              className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black transition hover:bg-zinc-200"
            >
              Ask blaqbrd live →
            </Link>
          </div>
        </div>
      )}

      {/* Bottom Caption + Monochrome Transport Dock */}
      {started && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex flex-col items-center gap-3 px-4">
          {activeStep && !isFinished && (
            <div className="pointer-events-auto flex max-w-2xl items-start gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-950/90 px-4 py-2 backdrop-blur-md">
              <span className="mt-0.5 shrink-0 rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-300">
                {frameState.currentStepIndex + 1}/{lesson.steps.length}
              </span>
              <p className="line-clamp-2 font-excalifont text-sm leading-snug tracking-wide text-zinc-200 sm:text-base">
                <span className="text-white">{activeStep.title}: </span>
                {activeStep.explanation}
              </p>
            </div>
          )}

          <div className="pointer-events-auto flex w-full max-w-2xl items-center gap-2 rounded-full border border-zinc-800/90 bg-[#18181b]/95 px-3 py-2 shadow-[0_12px_40px_rgba(0,0,0,0.85)] backdrop-blur-md sm:px-4">
            <button
              type="button"
              onClick={() => {
                getNarrator().stop();
                runnerRef.current?.jumpToStep(frameState.currentStepIndex - 1);
              }}
              title="Previous step"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-xs text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
            >
              ⏮
            </button>

            <button
              type="button"
              onClick={() => {
                if (runnerRef.current?.getState().isPlaying) {
                  getNarrator().stop();
                }
                runnerRef.current?.togglePlay();
              }}
              title="Play / Pause"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-xs font-bold text-black transition hover:bg-zinc-200"
            >
              {frameState.isPlaying ? "❚❚" : "▶"}
            </button>

            <button
              type="button"
              onClick={() => {
                getNarrator().stop();
                runnerRef.current?.jumpToStep(frameState.currentStepIndex + 1);
              }}
              title="Next step"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-xs text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
            >
              ⏭
            </button>

            <div className="relative flex flex-1 items-center px-1">
              <input
                type="range"
                min={0}
                max={totalDuration}
                step={10}
                value={Math.min(frameState.currentTime, totalDuration)}
                onChange={(e) => {
                  getNarrator().stop();
                  runnerRef.current?.pause();
                  runnerRef.current?.seek(Number(e.target.value));
                }}
                aria-label="Lesson timeline"
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-zinc-700 accent-white"
              />
            </div>

            <button
              type="button"
              onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
              title="Playback speed"
              className="flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-zinc-800/90 px-2.5 font-mono text-[11px] text-zinc-200 transition hover:bg-zinc-700"
            >
              {SPEEDS[speedIdx]}x
            </button>

            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              title={voiceEnabled ? "Mute voice" : "Unmute voice"}
              className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition ${
                voiceEnabled
                  ? "bg-zinc-200 text-black hover:bg-white"
                  : "bg-zinc-800/90 text-zinc-400 hover:bg-zinc-700 hover:text-white"
              }`}
            >
              {voiceEnabled ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              )}
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
