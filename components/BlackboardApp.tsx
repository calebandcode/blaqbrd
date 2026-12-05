"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { DEMO_LESSONS } from "@/lib/blackboard/demoLessons";
import { getCalc1LessonById } from "@/lib/courses/calc1";
import { compileLesson } from "@/lib/blackboard/strokeEngine";
import {
  ExcalidrawStrokeCache,
  isAiElementId,
} from "@/lib/blackboard/excalidrawAdapter";
import {
  LessonAnimationRunner,
  RunnerFrameState,
} from "@/lib/blackboard/animationRunner";
import {
  BlackboardLesson,
  CompiledLesson,
  INK_HEX,
  InkColor,
  LessonStep,
} from "@/lib/blackboard/types";
import { BlackboardCameraController } from "@/lib/blackboard/cameraController";
import { BoardRect } from "@/lib/blackboard/layoutEngine";
import { VoiceNarrator } from "@/lib/blackboard/voiceNarrator";
import { VerifiedLessonBlueprint } from "@/lib/blackboard/blueprint";
import {
  GeminiLiveTutor,
  LiveConnectionState,
  LiveLessonPlan,
  PracticeChoice,
  PracticeQuiz,
} from "@/lib/blackboard/liveTutor";
import { LiveBoardStreamer } from "@/lib/blackboard/liveBoardStreamer";
import { BlackboardLessonRecorder } from "@/lib/blackboard/lessonRecorder";
import {
  WorksheetNotebook,
  WorksheetProblem,
  getNotebooksServerSnapshot,
  getNotebooksSnapshot,
  markBuiltInCourseDismissed,
  subscribeNotebooks,
  updateNotebooks,
} from "@/lib/blackboard/notebooks";
import {
  SavedLesson,
  addSavedLesson,
  deleteSavedLesson,
  formatSavedDate,
  getSavedLessonsServerSnapshot,
  getSavedLessonsSnapshot,
  subscribeSavedLessons,
} from "@/lib/blackboard/savedLessons";
import {
  LiveAudioSessionRecorder,
  loadLessonAudio,
  saveLessonAudio,
} from "@/lib/blackboard/lessonAudioStore";
import {
  getTutorPrefsServerSnapshot,
  getTutorPrefsSnapshot,
  subscribeTutorPrefs,
  updateTutorPrefs,
} from "@/lib/blackboard/tutorPrefs";
import {
  UserProfile,
  deleteCloudNotebook,
  deleteCloudSavedLesson,
  downloadCloudLessonAudio,
  fetchCloudProfile,
  syncFromCloud,
  updateCloudTutorPrefs,
  uploadCloudLessonAudio,
  upsertCloudNotebook,
  upsertCloudSavedLesson,
} from "@/lib/blackboard/cloudSync";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import AuthModal from "./AuthModal";
import SettingsScreen from "./SettingsScreen";

const ExcalidrawBlackboard = dynamic(
  () => {
    if (typeof window !== "undefined") {
      (
        window as unknown as { EXCALIDRAW_ASSET_PATH?: string }
      ).EXCALIDRAW_ASSET_PATH = "/excalidraw-assets/";
    }
    return import("./ExcalidrawBlackboard");
  },
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-black font-excalifont text-sm text-zinc-500">
        Loading blackboard...
      </div>
    ),
  }
);

const SPEEDS = [0.5, 1, 1.5, 2] as const;

/** Keep live captions compact (latest 1–2 lines) like real subtitles so they never cover the board. */
function getRollingCaption(text: string, maxChars = 135): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const tail = clean.slice(clean.length - maxChars);
  const sentenceBreak = tail.search(/[.!?]\s+/);
  if (sentenceBreak >= 0 && sentenceBreak < maxChars * 0.55) {
    return tail.slice(sentenceBreak + 2).trim();
  }
  const spaceIdx = tail.indexOf(" ");
  return spaceIdx > 0 ? `…${tail.slice(spaceIdx + 1).trim()}` : `…${tail.trim()}`;
}
const CHALK_COLORS: InkColor[] = ["white", "red", "yellow", "cyan", "green"];
const CHALK_SIZES = [
  { label: "Thin", width: 1, dotClass: "h-1.5 w-1.5" },
  { label: "Medium", width: 2, dotClass: "h-2.5 w-2.5" },
  { label: "Thick", width: 4, dotClass: "h-3.5 w-3.5" },
] as const;

export default function BlackboardApp() {
  // Mode 1: Prebuilt / Demo lesson playback
  const [lesson, setLesson] = useState<BlackboardLesson | null>(null);
  // Mode 2: Real-time Gemini 3.8 Live voice + blackboard session
  const [liveState, setLiveState] = useState<LiveConnectionState>("idle");
  const [liveCaption, setLiveCaption] = useState("");
  const [micMuted, setMicMuted] = useState(false);

  const [fontReady, setFontReady] = useState(false);

  useEffect(() => {
    if (typeof document === "undefined" || !document.fonts) return;
    let active = true;
    document.fonts.load('48px "Excalifont"').then(() => {
      if (active) setFontReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const compiled = useMemo(
    () => (lesson ? compileLesson(lesson) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lesson, fontReady]
  );

  const [frameState, setFrameState] = useState<RunnerFrameState>({
    currentTime: 0,
    totalDuration: 1000,
    isPlaying: false,
    speed: 1,
    currentStepIndex: 0,
  });

  const [speedIdx, setSpeedIdx] = useState(1);
  const [problemInput, setProblemInput] = useState("");
  const [uploadedPhoto, setUploadedPhoto] = useState<{
    dataUrl: string;
    name: string;
  } | null>(null);
  const notebooks = useSyncExternalStore(
    subscribeNotebooks,
    getNotebooksSnapshot,
    getNotebooksServerSnapshot
  );
  const savedLessons = useSyncExternalStore(
    subscribeSavedLessons,
    getSavedLessonsSnapshot,
    getSavedLessonsServerSnapshot
  );
  const tutorPrefs = useSyncExternalStore(
    subscribeTutorPrefs,
    getTutorPrefsSnapshot,
    getTutorPrefsServerSnapshot
  );
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [showTutorSettings, setShowTutorSettings] = useState(false);
  const [exportedPng, setExportedPng] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"signin" | "signup" | null>(
    null
  );
  const [authUser, setAuthUser] = useState<{ id: string; email: string } | null>(
    null
  );
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [upgradingPro, setUpgradingPro] = useState(false);
  const [checkoutSuccessToast, setCheckoutSuccessToast] = useState(false);
  const [sharingLessonId, setSharingLessonId] = useState<string | null>(null);
  const [copiedLessonId, setCopiedLessonId] = useState<string | null>(null);
  const [sharedToast, setSharedToast] = useState<string | null>(null);
  const authUserIdRef = useRef<string | null>(null);
  const liveConnectedAtRef = useRef<number | null>(null);
  const [openNotebookId, setOpenNotebookId] = useState<string | null>(null);
  const [notebookInput, setNotebookInput] = useState("");
  const [isExtractingWorksheet, setIsExtractingWorksheet] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // UI state
  const [showTools, setShowTools] = useState(false);
  const [chalkColor, setChalkColor] = useState<InkColor>("yellow");
  const [chalkWidth, setChalkWidth] = useState<number>(2);
  const [showCaption, setShowCaption] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [handRaised, setHandRaised] = useState(false);
  const [handQuestion, setHandQuestion] = useState("");
  const [boardSharedToast, setBoardSharedToast] = useState(false);
  const [hasSelection, setHasSelection] = useState(false);
  const [autoFollow, setAutoFollow] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [practiceQuiz, setPracticeQuiz] = useState<PracticeQuiz | null>(null);
  const [wrongChoiceLabels, setWrongChoiceLabels] = useState<string[]>([]);
  const [practiceSolved, setPracticeSolved] = useState(false);
  const [isRequestingPractice, setIsRequestingPractice] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [livePlan, setLivePlan] = useState<LiveLessonPlan | null>(null);
  const [planExpanded, setPlanExpanded] = useState(false);

  const excalidrawApiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const runnerRef = useRef<LessonAnimationRunner | null>(null);
  const strokeCacheRef = useRef(new ExcalidrawStrokeCache());
  const narratorRef = useRef<VoiceNarrator | null>(null);
  const liveTutorRef = useRef<GeminiLiveTutor | null>(null);
  const liveStreamerRef = useRef<LiveBoardStreamer | null>(null);
  const cameraRef = useRef(new BlackboardCameraController());
  const recorderRef = useRef(new BlackboardLessonRecorder());
  const autoFollowRef = useRef(true);
  const lastActiveRectRef = useRef<BoardRect | undefined>(undefined);
  const lastFollowedElementIdRef = useRef("");
  const lastUiSyncRef = useRef(0);
  const lastRenderedSignatureRef = useRef("");
  const drawSnapshotTimerRef = useRef<number | null>(null);
  const lastSharedUserSignatureRef = useRef("");
  const liveAudioRecorderRef = useRef<LiveAudioSessionRecorder | null>(null);
  const replayAudioRef = useRef<{ audio: HTMLAudioElement; url: string } | null>(
    null
  );
  const voiceEnabledRef = useRef(voiceEnabled);
  const speedIdxRef = useRef(speedIdx);
  const liveRecordingRef = useRef<{
    id: string;
    title: string;
    problem: string;
    layout: "single" | "two-column";
    notebookId?: string;
    steps: LessonStep[];
    lastAiTranscript: string;
    hasCustomTitle: boolean;
  } | null>(null);

  const cleanupReplayAudio = useCallback(() => {
    const active = replayAudioRef.current;
    replayAudioRef.current = null;
    if (active) {
      active.audio.pause();
      URL.revokeObjectURL(active.url);
    }
  }, []);

  const flushLiveRecording = useCallback(() => {
    const rec = liveRecordingRef.current;
    liveRecordingRef.current = null;
    const audioRec = liveAudioRecorderRef.current;
    liveAudioRecorderRef.current = null;

    if (!rec || rec.steps.length === 0) {
      if (audioRec) {
        void audioRec.stop();
      }
      return;
    }

    const approxDurationMs = audioRec ? Math.round(audioRec.getElapsedMs()) : 0;
    const saved: SavedLesson = {
      id: rec.id,
      title: rec.title,
      problem: rec.problem,
      topic: "Saved Live Session",
      layout: rec.layout,
      steps: rec.steps,
      savedAt: Date.now(),
      notebookId: rec.notebookId,
      audioDurationMs: approxDurationMs > 0 ? approxDurationMs : undefined,
    };
    addSavedLesson(saved);

    const uid = authUserIdRef.current;
    if (uid) {
      void upsertCloudSavedLesson(uid, saved);
    }

    if (audioRec) {
      void audioRec.stop().then(async ({ blob, durationMs }) => {
        if (blob && blob.size > 0) {
          void saveLessonAudio(saved.id, blob);
          let audioPath: string | undefined;
          if (uid) {
            const uploadedPath = await uploadCloudLessonAudio(
              uid,
              saved.id,
              blob
            );
            if (uploadedPath) audioPath = uploadedPath;
          }
          const updatedSaved: SavedLesson = {
            ...saved,
            audioDurationMs:
              durationMs > 0 ? Math.max(durationMs, 1000) : saved.audioDurationMs,
            ...(audioPath ? { audioPath } : {}),
          };
          addSavedLesson(updatedSaved);
          if (uid) {
            void upsertCloudSavedLesson(uid, updatedSaved);
          }
        }
      });
    }
  }, []);

  const isLiveActive = liveState === "connecting" || liveState === "connected";
  const isSessionActive = Boolean(lesson) || isLiveActive;

  const getNarrator = useCallback(() => {
    if (!narratorRef.current) {
      narratorRef.current = new VoiceNarrator();
    }
    return narratorRef.current;
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    const camera = cameraRef.current;
    const recorder = recorderRef.current;
    return () => {
      if (drawSnapshotTimerRef.current !== null) {
        window.clearTimeout(drawSnapshotTimerRef.current);
      }
      if (recorder.isRecording()) {
        recorder.stop();
      }
      camera.cancel();
      narratorRef.current?.stop();
      liveTutorRef.current?.disconnect();
      liveStreamerRef.current?.stop();
    };
  }, []);

  // Supabase Auth session listener & initial cloud hydration
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let active = true;
    const applyUser = async (
      user: { id: string; email?: string | null } | null
    ) => {
      if (!active) return;
      if (user) {
        const email = user.email ?? "";
        authUserIdRef.current = user.id;
        setAuthUser({ id: user.id, email });
        const profile = await syncFromCloud(user.id, email);
        if (active && profile) {
          setUserProfile(profile);
        }
      } else {
        authUserIdRef.current = null;
        setAuthUser(null);
        setUserProfile(null);
      }
    };

    void supabase.auth.getUser().then(({ data }) => {
      void applyUser(data.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void applyUser(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Handle URL handoffs (?checkout=success from Polar, ?prompt=... from shared /lesson/[slug] CTA)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const isCheckoutSuccess = params.get("checkout") === "success";
    const incomingPrompt = params.get("prompt")?.trim() ?? "";

    if (!isCheckoutSuccess && !incomingPrompt) return;

    if (isCheckoutSuccess) params.delete("checkout");
    if (incomingPrompt) params.delete("prompt");
    const nextUrl =
      window.location.pathname +
      (params.toString() ? `?${params.toString()}` : "");
    window.history.replaceState({}, "", nextUrl);

    const timers: number[] = [];
    if (incomingPrompt) {
      timers.push(window.setTimeout(() => setProblemInput(incomingPrompt), 0));
    }
    if (isCheckoutSuccess) {
      timers.push(window.setTimeout(() => setCheckoutSuccessToast(true), 0));
      timers.push(window.setTimeout(() => setCheckoutSuccessToast(false), 6000));
    }
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  const handleShareSavedLesson = useCallback(async (item: SavedLesson) => {
    if (!authUserIdRef.current) {
      setAuthModalMode("signup");
      return;
    }

    setSharingLessonId(item.id);
    setErrorMsg(null);
    try {
      let lessonToShare: SavedLesson = item;
      // Ensure recorded Gemini audio is uploaded before publishing the share link
      if (!item.audioPath) {
        const localBlob = await loadLessonAudio(item.id);
        if (localBlob) {
          const uploadedPath = await uploadCloudLessonAudio(
            authUserIdRef.current,
            item.id,
            localBlob
          );
          if (uploadedPath) {
            lessonToShare = { ...item, audioPath: uploadedPath };
          }
        }
      }

      const res = await fetch("/api/lessons/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lesson: lessonToShare }),
      });
      const data = (await res.json()) as {
        shareSlug?: string;
        sharePath?: string;
        error?: string;
      };
      if (!res.ok || !data.sharePath || !data.shareSlug) {
        setErrorMsg(data.error || "Could not create share link.");
        return;
      }

      const updated: SavedLesson = {
        ...lessonToShare,
        isPublic: true,
        shareSlug: data.shareSlug,
      };
      addSavedLesson(updated);

      const fullUrl = `${window.location.origin}${data.sharePath}`;
      try {
        await navigator.clipboard.writeText(fullUrl);
      } catch {
        // ignore clipboard error on restricted contexts
      }

      setCopiedLessonId(item.id);
      setSharedToast("Share link copied to clipboard!");
      window.setTimeout(() => {
        setCopiedLessonId((curr) => (curr === item.id ? null : curr));
      }, 2400);
      window.setTimeout(() => {
        setSharedToast((curr) =>
          curr === "Share link copied to clipboard!" ? null : curr
        );
      }, 3600);
    } catch {
      setErrorMsg("Network error creating share link.");
    } finally {
      setSharingLessonId(null);
    }
  }, []);

  const handleUpgradePro = useCallback(async () => {
    if (!authUserIdRef.current) {
      setAuthModalMode("signup");
      return;
    }
    setUpgradingPro(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/checkout/polar", { method: "POST" });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setErrorMsg(data.error || "Could not open checkout.");
        return;
      }
      window.location.href = data.url;
    } catch {
      setErrorMsg("Network error starting checkout.");
    } finally {
      setUpgradingPro(false);
    }
  }, []);

  // Server-side live usage heartbeat (logs every 30s while connected)
  const reportLiveUsage = useCallback(async (seconds: number) => {
    const rounded = Math.round(seconds);
    if (rounded <= 0 || !authUserIdRef.current) return;
    try {
      const res = await fetch("/api/usage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seconds: rounded }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        plan?: "free" | "pro";
        monthlyLiveSecondsUsed?: number;
        monthlyLimitSeconds?: number;
      };
      if (data.ok && typeof data.monthlyLiveSecondsUsed === "number") {
        setUserProfile((prev) =>
          prev
            ? {
                ...prev,
                plan: data.plan ?? prev.plan,
                monthlyLiveSecondsUsed: data.monthlyLiveSecondsUsed!,
                monthlyLimitSeconds:
                  data.monthlyLimitSeconds ?? prev.monthlyLimitSeconds,
              }
            : authUserIdRef.current
            ? {
                id: authUserIdRef.current,
                email: "",
                plan: data.plan ?? "free",
                voice: tutorPrefs.voice,
                persona: tutorPrefs.persona,
                monthlyLiveSecondsUsed: data.monthlyLiveSecondsUsed!,
                monthlyLimitSeconds: data.monthlyLimitSeconds ?? 15 * 60,
                usageResetAt: new Date().toISOString(),
              }
            : null
        );
      }
    } catch {
      // ignore usage network errors
    }
  }, [tutorPrefs.persona, tutorPrefs.voice]);

  useEffect(() => {
    if (liveState !== "connected") {
      if (liveConnectedAtRef.current !== null) {
        const elapsed = (Date.now() - liveConnectedAtRef.current) / 1000;
        liveConnectedAtRef.current = null;
        void reportLiveUsage(elapsed);
      }
      return;
    }

    liveConnectedAtRef.current = Date.now();
    const id = window.setInterval(() => {
      if (liveConnectedAtRef.current === null) return;
      const now = Date.now();
      const elapsed = (now - liveConnectedAtRef.current) / 1000;
      liveConnectedAtRef.current = now;
      void reportLiveUsage(elapsed);
    }, 15_000);

    const onBeforeUnload = () => {
      if (liveConnectedAtRef.current === null || !authUserIdRef.current) return;
      const elapsed = Math.round((Date.now() - liveConnectedAtRef.current) / 1000);
      liveConnectedAtRef.current = null;
      if (elapsed > 0 && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([JSON.stringify({ seconds: elapsed })], {
          type: "application/json",
        });
        navigator.sendBeacon("/api/usage", blob);
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      window.clearInterval(id);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [liveState, reportLiveUsage]);

  // Live recording timer
  useEffect(() => {
    if (!isRecording) {
      return;
    }
    const id = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  // Sync speaker mute to demo narrator, recorded replay audio & Live player
  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
    const narrator = getNarrator();
    narrator.setEnabled(voiceEnabled);
    if (!voiceEnabled) {
      runnerRef.current?.releaseGate();
    }
    if (replayAudioRef.current) {
      replayAudioRef.current.audio.muted = !voiceEnabled;
    }
    liveTutorRef.current?.setSpeakerMuted(!voiceEnabled);
  }, [getNarrator, voiceEnabled]);

  useEffect(() => {
    speedIdxRef.current = speedIdx;
    const rate = SPEEDS[speedIdx];
    getNarrator().setRate(rate);
    if (replayAudioRef.current) {
      replayAudioRef.current.audio.playbackRate = rate;
    }
  }, [getNarrator, speedIdx]);

  // Sync our compact Chalk Pill (color + thickness) directly into Excalidraw's active pen style
  useEffect(() => {
    const api = excalidrawApiRef.current;
    if (!api || !showTools) return;
    api.updateScene({
      appState: {
        currentItemStrokeColor: INK_HEX[chalkColor],
        currentItemStrokeWidth: chalkWidth,
      },
    });
  }, [chalkColor, chalkWidth, showTools]);

  // Push compiled AI elements into Excalidraw while preserving user-drawn strokes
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
      if (sig === lastRenderedSignatureRef.current) return;
      lastRenderedSignatureRef.current = sig;

      const existing = api.getSceneElements();
      const userElements = existing.filter((el) => !isAiElementId(el.id));

      api.updateScene({
        elements: [...(aiElements as unknown as typeof existing), ...userElements],
      });

      // Auto-Follow Camera: smoothly glide to keep newly written AI strokes in the safe zone
      const focusEl = activeElement ?? aiElements[aiElements.length - 1];
      if (focusEl) {
        const rect: BoardRect = {
          x: focusEl.x,
          y: focusEl.y,
          w: Math.max(40, focusEl.width),
          h: Math.max(40, focusEl.height),
        };
        lastActiveRectRef.current = rect;

        if (
          autoFollowRef.current &&
          focusEl.id !== lastFollowedElementIdRef.current
        ) {
          lastFollowedElementIdRef.current = focusEl.id;
          cameraRef.current.ensureRectVisible(api, rect);
        }
      }
    },
    []
  );

  // Recenter blackboard & re-engage Auto-Follow Camera
  const fitBoard = useCallback(() => {
    const api = excalidrawApiRef.current;
    if (!api) return;
    autoFollowRef.current = true;
    setAutoFollow(true);
    cameraRef.current.fitBoard(api, lastActiveRectRef.current);
  }, []);

  // Yield Auto-Follow immediately whenever the user manually pans or zooms
  const handleManualScroll = useCallback(() => {
    if (cameraRef.current.isProgrammaticScroll()) return;
    if (autoFollowRef.current) {
      autoFollowRef.current = false;
      setAutoFollow(false);
    }
  }, []);

  // Demo step lifecycle hooks (skipped when replaying real recorded Gemini audio)
  const handleStepStart = useCallback(
    (step: LessonStep, _stepIndex: number) => {
      void _stepIndex;
      if (replayAudioRef.current) return;
      if (step.explanation) {
        getNarrator().speak(step.explanation);
      }
    },
    [getNarrator]
  );

  const shouldHoldAtStepEnd = useCallback(
    (_stepIndex: number) => {
      void _stepIndex;
      if (replayAudioRef.current) return false;
      const narrator = getNarrator();
      if (narrator.isEnabled() && narrator.isSpeaking()) {
        narrator.waitUntilFinished().then(() => {
          runnerRef.current?.releaseGate();
        });
        return true;
      }
      return false;
    },
    [getNarrator]
  );

  // Mount LessonAnimationRunner when a demo or saved lesson is active
  useEffect(() => {
    strokeCacheRef.current.clear();
    lastRenderedSignatureRef.current = "";
    cleanupReplayAudio();

    if (!compiled) {
      runnerRef.current?.destroy();
      runnerRef.current = null;
      return;
    }

    let cancelled = false;
    const runner = new LessonAnimationRunner(compiled, {
      onFrame: (state) => {
        pushCompiledToExcalidraw(
          compiled,
          state.currentTime,
          strokeCacheRef.current
        );

        // Keep recorded Gemini Aoede audio tightly locked to the replay timeline
        const activeReplay = replayAudioRef.current;
        if (activeReplay) {
          const audio = activeReplay.audio;
          const targetSec = state.currentTime / 1000;
          if (Math.abs(audio.currentTime - targetSec) > 0.35) {
            try {
              audio.currentTime = targetSec;
            } catch {
              // ignore seek before metadata ready
            }
          }
          if (state.isPlaying && audio.paused && state.currentTime < state.totalDuration - 100) {
            void audio.play().catch(() => { });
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

    const savedLessonMeta = compiled.lesson as SavedLesson;
    if (compiled.lesson.audioDurationMs || savedLessonMeta.audioPath) {
      void loadLessonAudio(compiled.lesson.id)
        .then(async (localBlob) => {
          if (localBlob) return localBlob;
          if (savedLessonMeta.audioPath) {
            return downloadCloudLessonAudio(
              compiled.lesson.id,
              savedLessonMeta.audioPath
            );
          }
          return null;
        })
        .then((blob) => {
          if (cancelled) return;
          if (blob) {
            const url = URL.createObjectURL(blob);
            const audio = new Audio(url);
            audio.muted = !voiceEnabledRef.current;
            audio.playbackRate = SPEEDS[speedIdxRef.current];
            replayAudioRef.current = { audio, url };
            void audio.play().catch(() => { });
          }
          runner.play();
        });
    } else {
      runner.play();
    }

    return () => {
      cancelled = true;
      cleanupReplayAudio();
      getNarrator().stop();
      runner.destroy();
      if (runnerRef.current === runner) {
        runnerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compiled, cleanupReplayAudio, handleStepStart, pushCompiledToExcalidraw, shouldHoldAtStepEnd]);

  const handleApiReady = useCallback(
    (api: ExcalidrawImperativeAPI) => {
      excalidrawApiRef.current = api;
      lastRenderedSignatureRef.current = "";
      if (compiled) {
        const current = runnerRef.current?.getState().currentTime ?? 0;
        pushCompiledToExcalidraw(compiled, current, strokeCacheRef.current);
      }
    },
    [compiled, pushCompiledToExcalidraw]
  );

  // Start a real-time Gemini 3.8 Live voice + blackboard tutoring session
  const startLiveSession = useCallback(
    async (
      initialPrompt?: string,
      initialImageJpeg?: string,
      meta?: {
        title?: string;
        notebookId?: string;
        verifiedBlueprint?: VerifiedLessonBlueprint;
      }
    ) => {
      // Save any previous live board before starting a fresh session
      flushLiveRecording();

      // Stop any running demo lesson
      getNarrator().stop();
      runnerRef.current?.destroy();
      runnerRef.current = null;
      setLesson(null);

      // Tear down any previous live session
      liveTutorRef.current?.disconnect();
      liveStreamerRef.current?.stop();

      const isInternalPractice = Boolean(
        initialPrompt?.includes("present_practice_choices")
      );
      const rawTitle = meta?.title?.trim()
        ? meta.title.trim().slice(0, 80)
        : !isInternalPractice && initialPrompt?.trim()
          ? initialPrompt.trim().slice(0, 80)
          : initialImageJpeg
            ? "Homework Photo Session"
            : isInternalPractice
              ? "Practice Session"
              : "Live Math Session";

      liveRecordingRef.current = {
        id: `saved-${Date.now()}`,
        title: rawTitle,
        problem: rawTitle,
        layout: "single",
        notebookId: meta?.notebookId,
        steps: [],
        lastAiTranscript: "",
        hasCustomTitle: Boolean(
          meta?.title?.trim() || (!isInternalPractice && initialPrompt?.trim())
        ),
      };

      setErrorMsg(null);
      setHandRaised(false);
      setHandQuestion("");
      setMicMuted(false);
      setLiveCaption(
        initialImageJpeg
          ? "Connecting live tutor & reading your math photo..."
          : initialPrompt
            ? `Connecting live tutor for "${initialPrompt}"...`
            : "Connecting live AI math tutor..."
      );

      lastRenderedSignatureRef.current = "";
      lastFollowedElementIdRef.current = "";
      lastActiveRectRef.current = undefined;
      autoFollowRef.current = true;
      setAutoFollow(true);
      const api = excalidrawApiRef.current;
      if (api) {
        api.updateScene({ elements: [] });
        cameraRef.current.fitBoard(api);
      }

      const streamer = new LiveBoardStreamer((liveCompiled, timeMs, cache) => {
        pushCompiledToExcalidraw(liveCompiled, timeMs, cache);
      });
      liveStreamerRef.current = streamer;

      const tutor = new GeminiLiveTutor({
        onStateChange: (state, err) => {
          setLiveState(state);
          if (state === "connected") {
            const isPracticePrompt = Boolean(
              initialPrompt?.includes("present_practice_choices")
            );
            setLiveCaption(
              initialImageJpeg
                ? "Connected — reading your homework photo..."
                : isPracticePrompt
                  ? "Connected — writing a fresh practice problem..."
                  : initialPrompt
                    ? `Connected — teaching "${initialPrompt}"`
                    : "Connected — speak any math problem to begin!"
            );
          } else if (state === "error" && err) {
            setErrorMsg(err);
            setLiveState("idle");
            setIsRequestingPractice(false);
            if (!authUserIdRef.current && err.includes("free guest sessions")) {
              setAuthModalMode("signup");
            }
          } else if (state === "idle") {
            setIsRequestingPractice(false);
          }
        },
        onDrawBlocks: (blocks, layout, delayMs) => {
          // Lazily start audio recording at the exact moment the lesson begins (not during connect/blueprint wait)
          if (!liveAudioRecorderRef.current && liveTutorRef.current) {
            const audioRec = new LiveAudioSessionRecorder();
            audioRec.start(liveTutorRef.current.getAudioStream());
            liveAudioRecorderRef.current = audioRec;
          }
          // Record semantic steps + exact audio timestamp so replay uses the real Gemini voice
          const rec = liveRecordingRef.current;
          if (rec && blocks.length > 0) {
            if (layout && rec.steps.length === 0) {
              rec.layout = layout;
            }
            const audioOffsetMs = liveAudioRecorderRef.current
              ? Math.max(
                0,
                Math.round(
                  liveAudioRecorderRef.current.getElapsedMs() + (delayMs ?? 0)
                )
              )
              : undefined;
            rec.steps.push({
              id: `step-${rec.steps.length + 1}`,
              title: `Step ${rec.steps.length + 1}`,
              explanation:
                rec.lastAiTranscript || "Working through this step on the board.",
              blocks,
              audioOffsetMs,
            });
          }

          // Pass all user-drawn highlights/circles as obstacles so the AI never writes under them!
          const boardApi = excalidrawApiRef.current;
          if (boardApi) {
            const userObstacles = boardApi
              .getSceneElements()
              .filter((el) => !isAiElementId(el.id) && !el.isDeleted)
              .map((el) => ({
                x: el.x,
                y: el.y,
                w: Math.max(10, el.width),
                h: Math.max(10, el.height),
              }));
            streamer.setUserObstacles(userObstacles);
          }
          streamer.appendBlocks(blocks, layout, delayMs);
        },
        onInterrupted: () => {
          streamer.cancelPending();
        },
        onClearBoard: (layout) => {
          lastRenderedSignatureRef.current = "";
          setPracticeQuiz(null);
          setWrongChoiceLabels([]);
          setPracticeSolved(false);

          // If a multi-step board was completed before clearing for a new problem, save it first
          const prevRec = liveRecordingRef.current;
          if (prevRec) {
            if (prevRec.steps.length >= 2) {
              flushLiveRecording();
            } else if (liveAudioRecorderRef.current) {
              void liveAudioRecorderRef.current.stop();
              liveAudioRecorderRef.current = null;
            }
            liveRecordingRef.current = {
              id: `saved-${Date.now()}`,
              title: prevRec.title,
              problem: prevRec.problem,
              layout,
              notebookId: prevRec.notebookId,
              steps: [],
              lastAiTranscript: "",
              hasCustomTitle: prevRec.hasCustomTitle,
            };
            if (liveTutorRef.current) {
              const freshAudioRec = new LiveAudioSessionRecorder();
              freshAudioRec.start(liveTutorRef.current.getAudioStream());
              liveAudioRecorderRef.current = freshAudioRec;
            }
          }

          const boardApi = excalidrawApiRef.current;
          if (boardApi) {
            const userEls = boardApi
              .getSceneElements()
              .filter((el) => !isAiElementId(el.id));
            boardApi.updateScene({ elements: userEls });
          }
          streamer.reset(layout);
        },
        onTranscript: (speaker, text) => {
          const rec = liveRecordingRef.current;
          if (speaker === "ai" && text) {
            setLiveCaption(text);
            if (rec) {
              rec.lastAiTranscript = text;
              // Attach the live explanation to the most recent drawn step
              const lastStep = rec.steps[rec.steps.length - 1];
              if (lastStep) {
                lastStep.explanation = text;
              }
            }
          } else if (speaker === "user" && text && rec && !rec.hasCustomTitle) {
            const cleaned = text.trim().slice(0, 80);
            if (cleaned.length >= 4) {
              rec.title = cleaned;
              rec.problem = cleaned;
              rec.hasCustomTitle = true;
            }
          }
        },
        onPracticeQuiz: (quiz) => {
          setPracticeQuiz(quiz);
          setWrongChoiceLabels([]);
          setPracticeSolved(false);
          setIsRequestingPractice(false);
        },
        onLessonPlan: (plan) => {
          setLivePlan(plan);
          if (!plan) {
            setPlanExpanded(false);
          } else {
            const rec = liveRecordingRef.current;
            if (rec && !rec.hasCustomTitle && plan.title.trim()) {
              rec.title = plan.title.trim().slice(0, 80);
              rec.problem = plan.title.trim().slice(0, 80);
              rec.hasCustomTitle = true;
            }
          }
        },
        onAiSpeakingChange: (speaking) => {
          if (speaking && !liveAudioRecorderRef.current && liveTutorRef.current) {
            const audioRec = new LiveAudioSessionRecorder();
            audioRec.start(liveTutorRef.current.getAudioStream());
            liveAudioRecorderRef.current = audioRec;
          }
          setAiSpeaking(speaking);
        },
        onHandAutoLowered: () => {
          setHandRaised(false);
        },
      });

      tutor.setSpeakerMuted(!voiceEnabled);
      liveTutorRef.current = tutor;
      // Clear any previous recorder; it will start lazily on first speech or draw so t=0 matches the audio file
      liveAudioRecorderRef.current = null;

      setShowTutorSettings(false);

      // If a pre-verified course blueprint is supplied (Guided Course Mode),
      // resolve it immediately (0ms, zero /api/plan-lesson latency or drift).
      // Otherwise, pre-solve typed prompts / worksheet items / homework photos
      // in parallel with Gemini 3.8 Live WebSocket handshake + mic warm-up.
      const shouldPlanBlueprint =
        !meta?.verifiedBlueprint &&
        !isInternalPractice &&
        (Boolean(initialPrompt?.trim()) || Boolean(initialImageJpeg));
      const blueprintPromise: Promise<VerifiedLessonBlueprint | null> | undefined =
        meta?.verifiedBlueprint
          ? (() => {
              console.info(
                `[blaqbrd] Verified Course Blueprint loaded instantly: "${meta.verifiedBlueprint.title}" (${meta.verifiedBlueprint.steps.length} steps)`
              );
              return Promise.resolve(meta.verifiedBlueprint);
            })()
          : shouldPlanBlueprint
          ? fetch("/api/plan-lesson", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                prompt: initialPrompt?.trim() || undefined,
                imageBase64: initialImageJpeg || undefined,
                persona: tutorPrefs.persona,
              }),
            })
              .then(async (res) => {
                if (!res.ok) {
                  console.warn("[blaqbrd] Blueprint request failed:", res.status);
                  return null;
                }
                const data = (await res.json()) as {
                  blueprint?: VerifiedLessonBlueprint | null;
                  fallbackReason?: string;
                  fallbackDetail?: string;
                };
                if (!data.blueprint && data.fallbackReason) {
                  console.warn(
                    "[blaqbrd][PLANNER FALLBACK — running freehand without blueprint!]",
                    data.fallbackReason,
                    data.fallbackDetail ?? ""
                  );
                } else if (data.blueprint) {
                  console.groupCollapsed(
                    `[blaqbrd][PLANNER → LIVE] "${data.blueprint.title}" (${data.blueprint.steps.length} steps)`
                  );
                  console.log("Full VerifiedLessonBlueprint:", data.blueprint);
                  data.blueprint.steps.forEach((st) => {
                    console.log(`Step ${st.stepNumber}: ${st.label}`, {
                      blocks: st.blocks,
                      narrationGuide: st.narrationGuide,
                    });
                  });
                  console.groupEnd();
                }
                return data.blueprint ?? null;
              })
              .catch((err) => {
                console.warn("[blaqbrd] Blueprint fetch error:", err);
                return null;
              })
          : undefined;

      await tutor.connect(
        initialPrompt,
        initialImageJpeg,
        tutorPrefs,
        blueprintPromise
      );
    },
    [flushLiveRecording, getNarrator, pushCompiledToExcalidraw, tutorPrefs, voiceEnabled]
  );

  const startDemoLesson = useCallback(
    (nextLesson: BlackboardLesson) => {
      liveTutorRef.current?.disconnect();
      liveTutorRef.current = null;
      liveStreamerRef.current?.stop();
      liveStreamerRef.current = null;
      setLiveState("idle");
      setLiveCaption("");

      setLesson(nextLesson);
      setHandRaised(false);
      setHandQuestion("");
      setPracticeQuiz(null);
      setWrongChoiceLabels([]);
      setPracticeSolved(false);
      setIsRequestingPractice(false);
      setAiSpeaking(false);
      setLivePlan(null);
      setPlanExpanded(false);
      setErrorMsg(null);
      const api = excalidrawApiRef.current;
      if (api) {
        api.updateScene({ elements: [] });
        fitBoard();
      }
    },
    [fitBoard]
  );

  // Red hang-up button: ends Live session OR Demo lesson and returns home
  const endSession = useCallback(() => {
    flushLiveRecording();

    if (recorderRef.current.isRecording()) {
      recorderRef.current.stop();
      setIsRecording(false);
      setRecordSeconds(0);
    }
    getNarrator().stop();
    runnerRef.current?.destroy();
    runnerRef.current = null;

    liveTutorRef.current?.disconnect();
    liveTutorRef.current = null;
    liveStreamerRef.current?.stop();
    liveStreamerRef.current = null;

    setLiveState("idle");
    setLiveCaption("");
    setLesson(null);
    setShowTools(false);
    setHandRaised(false);
    setHandQuestion("");
    setPracticeQuiz(null);
    setWrongChoiceLabels([]);
    setPracticeSolved(false);
    setIsRequestingPractice(false);
    setAiSpeaking(false);
    setLivePlan(null);
    setPlanExpanded(false);
    setMicMuted(false);
    setErrorMsg(null);

    const api = excalidrawApiRef.current;
    if (api) {
      api.updateScene({ elements: [] });
    }
  }, [flushLiveRecording, getNarrator]);

  const toggleRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder.isRecording()) {
      recorder.stop();
      setIsRecording(false);
      setRecordSeconds(0);
      return;
    }

    let audioStream: MediaStream | null = null;
    if (isLiveActive && liveTutorRef.current) {
      audioStream = liveTutorRef.current.getAudioStream();
    } else if (replayAudioRef.current?.audio) {
      const audioEl = replayAudioRef.current.audio as HTMLAudioElement & {
        captureStream?: () => MediaStream;
        mozCaptureStream?: () => MediaStream;
      };
      try {
        audioStream =
          audioEl.captureStream?.() ?? audioEl.mozCaptureStream?.() ?? null;
      } catch {
        audioStream = null;
      }
    }

    const started = recorder.start({
      audioStream,
      filenamePrefix: lesson ? lesson.title : "blaqbrd-live-lesson",
      onStop: () => {
        setIsRecording(false);
        setRecordSeconds(0);
      },
    });

    if (started) {
      setRecordSeconds(0);
      setIsRecording(true);
    } else {
      setErrorMsg("Video recording is not supported in this browser.");
    }
  }, [isLiveActive, lesson]);

  const toggleLiveMic = useCallback(() => {
    setMicMuted((prev) => {
      const next = !prev;
      liveTutorRef.current?.setMicMuted(next);
      return next;
    });
  }, []);

  const toggleRaiseHand = useCallback(() => {
    setHandRaised((prev) => {
      const next = !prev;
      if (isLiveActive) {
        liveTutorRef.current?.setHandRaised(next);
      }
      if (lesson) {
        if (next) {
          getNarrator().stop();
          runnerRef.current?.pause();
        } else {
          setHandQuestion("");
          runnerRef.current?.play();
        }
      }
      return next;
    });
  }, [getNarrator, isLiveActive, lesson]);

  const deleteSelectedElements = useCallback(() => {
    const api = excalidrawApiRef.current;
    if (!api) return;
    const selectedIds = api.getAppState().selectedElementIds ?? {};
    const idsToDelete = Object.keys(selectedIds).filter((id) => selectedIds[id]);
    if (idsToDelete.length === 0) return;

    const idSet = new Set(idsToDelete);
    const remaining = api.getSceneElements().filter((el) => !idSet.has(el.id));
    api.updateScene({
      elements: remaining,
      appState: { selectedElementIds: {} },
    });
  }, []);

  const clearUserAnnotations = useCallback(() => {
    const api = excalidrawApiRef.current;
    if (!api) return;
    const aiOnly = api.getSceneElements().filter((el) => isAiElementId(el.id));
    api.updateScene({
      elements: aiOnly,
      appState: { selectedElementIds: {} },
    });
    lastSharedUserSignatureRef.current = "";
  }, []);

  // Capture JPEG snapshot of the current Excalidraw board for live "Circle & Ask" vision
  const captureBoardJpeg = useCallback(async (): Promise<string | undefined> => {
    try {
      const api = excalidrawApiRef.current;
      if (!api) return undefined;
      const allElements = api.getSceneElements();
      if (allElements.length === 0) return undefined;
      const { exportToBlob } = await import("@excalidraw/excalidraw");
      const blob = await exportToBlob({
        elements: allElements,
        appState: {
          ...api.getAppState(),
          exportBackground: true,
          viewBackgroundColor: "#000000",
        },
        files: api.getFiles(),
        mimeType: "image/jpeg",
        quality: 0.85,
      });
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Snapshot failed"));
        reader.readAsDataURL(blob);
      });
    } catch {
      return undefined;
    }
  }, []);

  // Export the current pure-black blackboard (AI math + user chalk) as a crisp PNG cheat sheet
  const handleExportBoardPng = useCallback(async () => {
    try {
      const api = excalidrawApiRef.current;
      if (!api) return;
      const allElements = api
        .getSceneElements()
        .filter((el) => !el.isDeleted);
      if (allElements.length === 0) {
        setErrorMsg("Nothing on the blackboard to export yet.");
        return;
      }
      const { exportToBlob } = await import("@excalidraw/excalidraw");
      const blob = await exportToBlob({
        elements: allElements,
        appState: {
          ...api.getAppState(),
          exportBackground: true,
          viewBackgroundColor: "#000000",
        },
        files: api.getFiles(),
        mimeType: "image/png",
        exportPadding: 48,
      });
      const rawName =
        lesson?.title || liveRecordingRef.current?.title || "blackboard";
      const slug = rawName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 48);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `blaqbrd-${slug || "notes"}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setExportedPng(true);
      window.setTimeout(() => setExportedPng(false), 1600);
    } catch {
      setErrorMsg("Could not export blackboard PNG.");
    }
  }, [lesson]);

  // Auto-stream a board snapshot to Gemini Live ~700ms after the user finishes drawing/circling
  // so they can just circle something and ask out loud with their voice!
  const handleUserDrawEnd = useCallback(() => {
    if (liveState !== "connected" || !liveTutorRef.current) return;

    if (drawSnapshotTimerRef.current !== null) {
      window.clearTimeout(drawSnapshotTimerRef.current);
    }

    drawSnapshotTimerRef.current = window.setTimeout(async () => {
      drawSnapshotTimerRef.current = null;
      const api = excalidrawApiRef.current;
      const tutor = liveTutorRef.current;
      if (!api || !tutor) return;

      const userElements = api
        .getSceneElements()
        .filter((el) => !isAiElementId(el.id) && !el.isDeleted);
      if (userElements.length === 0) return;

      const sig = userElements.map((el) => `${el.id}:${el.version}`).join("|");
      if (sig === lastSharedUserSignatureRef.current) return;
      lastSharedUserSignatureRef.current = sig;

      const jpeg = await captureBoardJpeg();
      if (jpeg && liveTutorRef.current) {
        liveTutorRef.current.sendBoardSnapshot(
          jpeg,
          "I just circled or marked something on the blackboard. Look closely at my annotation and explain that exact part!"
        );
        setBoardSharedToast(true);
        window.setTimeout(() => setBoardSharedToast(false), 1800);
      }
    }, 700);
  }, [captureBoardJpeg, liveState]);

  const extractToNotebook = useCallback(
    async (fileBase64: string, mimeType: string, fileName: string) => {
      setIsExtractingWorksheet(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/extract-worksheet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileBase64, mimeType, fileName }),
        });
        const data = (await res.json()) as {
          notebook?: WorksheetNotebook;
          error?: string;
        };
        if (!res.ok || !data.notebook) {
          setErrorMsg(data.error || "Could not extract worksheet problems.");
          return;
        }
        const created = data.notebook;
        updateNotebooks((prev) => [created, ...prev]);
        if (authUserIdRef.current) {
          void upsertCloudNotebook(authUserIdRef.current, created);
        }
        setUploadedPhoto(null);
        setOpenNotebookId(created.id);
      } catch {
        setErrorMsg("Network error extracting worksheet.");
      } finally {
        setIsExtractingWorksheet(false);
      }
    },
    []
  );

  // Handle PDF worksheet (auto-creates Notebook) or homework photo (preview + option to save as Notebook)
  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result ?? "");
        if (dataUrl) {
          void extractToNotebook(dataUrl, "application/pdf", file.name);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.85);
        setUploadedPhoto({ dataUrl: jpegDataUrl, name: file.name });
      };
      img.src = String(reader.result ?? "");
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteNotebook = useCallback((id: string) => {
    markBuiltInCourseDismissed(id);
    updateNotebooks((prev) => prev.filter((nb) => nb.id !== id));
    if (authUserIdRef.current) {
      void deleteCloudNotebook(authUserIdRef.current, id);
    }
    setOpenNotebookId((curr) => (curr === id ? null : curr));
  }, []);

  const handleDeleteSavedLesson = useCallback((item: SavedLesson) => {
    deleteSavedLesson(item.id);
    if (authUserIdRef.current) {
      void deleteCloudSavedLesson(
        authUserIdRef.current,
        item.id,
        item.audioPath
      );
    }
  }, []);

  const handleStartNotebookProblem = useCallback(
    (notebook: WorksheetNotebook, problem: WorksheetProblem) => {
      const updatedNotebook: WorksheetNotebook = {
        ...notebook,
        problems: notebook.problems.map((p) =>
          p.id === problem.id ? { ...p, completed: true } : p
        ),
      };
      updateNotebooks((prev) =>
        prev.map((nb) => (nb.id === notebook.id ? updatedNotebook : nb))
      );
      if (authUserIdRef.current) {
        void upsertCloudNotebook(authUserIdRef.current, updatedNotebook);
      }
      const verifiedLesson = problem.verifiedLessonId
        ? getCalc1LessonById(problem.verifiedLessonId)
        : undefined;
      void startLiveSession(
        verifiedLesson
          ? verifiedLesson.problem
          : `From worksheet "${notebook.title}", Problem ${problem.number}: ${problem.statement}`,
        undefined,
        {
          title: verifiedLesson ? verifiedLesson.title : problem.statement,
          notebookId: notebook.id,
          verifiedBlueprint: verifiedLesson?.blueprint,
        }
      );
    },
    [startLiveSession]
  );

  const openNotebook = useMemo(
    () => notebooks.find((nb) => nb.id === openNotebookId) ?? null,
    [notebooks, openNotebookId]
  );

  const openNotebookLessons = useMemo(
    () =>
      openNotebook
        ? savedLessons.filter((l) => l.notebookId === openNotebook.id)
        : [],
    [openNotebook, savedLessons]
  );

  // Ask anything grounded in the currently open Worksheet Notebook
  const handleAskInNotebook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!openNotebook) return;
    const q = notebookInput.trim();
    if (!q) return;
    setNotebookInput("");
    const summary = openNotebook.problems
      .map((p) => `${p.number}. ${p.statement}`)
      .join(" | ");
    void startLiveSession(
      `Using worksheet "${openNotebook.title}" (${summary}), answer the student's request: ${q}`,
      undefined,
      { title: q, notebookId: openNotebook.id }
    );
  };

  const handleStartLiveInNotebook = () => {
    if (!openNotebook) return;
    const summary = openNotebook.problems
      .map((p) => `${p.number}. ${p.statement}`)
      .join(" | ");
    void startLiveSession(
      `The student opened their worksheet "${openNotebook.title}" containing: ${summary}. Greet them briefly and ask which problem they'd like to work on first.`,
      undefined,
      { title: openNotebook.title, notebookId: openNotebook.id }
    );
  };

  // Submit from Welcome Screen pill -> starts a Gemini 3.8 Live session (with optional homework photo)!
  const handleAskLiveFromWelcome = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = problemInput.trim();
    const photo = uploadedPhoto?.dataUrl;
    if (!trimmed && !photo) return;
    setProblemInput("");
    setUploadedPhoto(null);
    void startLiveSession(trimmed || undefined, photo);
  };

  // Submit Raised-Hand question (sends live board snapshot + question!)
  const handleSubmitHandQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = handQuestion.trim();
    if (!q) return;

    const jpeg = await captureBoardJpeg();

    if (isLiveActive && liveTutorRef.current) {
      liveTutorRef.current.setHandRaised(false);
      if (jpeg) {
        liveTutorRef.current.sendBoardSnapshot(jpeg, q);
      } else {
        liveTutorRef.current.sendText(q);
      }
      setHandQuestion("");
      setHandRaised(false);
      return;
    }

    // If watching an offline demo and raising hand, escalate straight into a Live Tutor session with context!
    const ctx = lesson ? `About "${lesson.problem}": ${q}` : q;
    setHandQuestion("");
    setHandRaised(false);
    await startLiveSession(ctx);
    if (jpeg && liveTutorRef.current) {
      liveTutorRef.current.sendBoardSnapshot(jpeg);
    }
  };

  // Active Practice Mode: ask Gemini Live for a fresh similar problem + 4 multiple-choice options
  const handleRequestPractice = useCallback(() => {
    setPracticeQuiz(null);
    setWrongChoiceLabels([]);
    setPracticeSolved(false);
    setHandRaised(false);
    setIsRequestingPractice(true);

    const practicePrompt =
      "Give me a fresh similar practice problem to solve on paper! Call clear_blackboard, use draw_on_blackboard to write ONLY the new problem on the board (do NOT solve it), and call present_practice_choices with 4 options (A, B, C, D) where the 3 wrong options reflect realistic common mistakes.";

    if (isLiveActive && liveTutorRef.current) {
      liveTutorRef.current.sendText(practicePrompt);
      return;
    }

    const demoContext = lesson
      ? `I just watched the lesson on "${lesson.problem}". ${practicePrompt}`
      : practicePrompt;
    void startLiveSession(demoContext);
  }, [isLiveActive, lesson, startLiveSession]);

  const handleSelectPracticeChoice = useCallback(
    (choice: PracticeChoice) => {
      if (practiceSolved || wrongChoiceLabels.includes(choice.label)) return;

      if (choice.isCorrect) {
        setPracticeSolved(true);
        liveTutorRef.current?.sendText(
          `The student chose ${choice.label} (${choice.text}), which is CORRECT! Celebrate briefly, box the final answer on the board if helpful, and offer another practice problem.`
        );
        return;
      }

      setWrongChoiceLabels((prev) => [...prev, choice.label]);
      const diagnosis = choice.mistakeDiagnosis
        ? ` Likely mistake: ${choice.mistakeDiagnosis}.`
        : "";
      liveTutorRef.current?.sendText(
        `The student chose ${choice.label} (${choice.text}), which is INCORRECT.${diagnosis} Gently explain the likely mistake and write a brief hint on the board without giving away the final answer so they can try again.`
      );
    },
    [practiceSolved, wrongChoiceLabels]
  );

  const handlePracticeHint = useCallback(() => {
    liveTutorRef.current?.sendText(
      "The student clicked Hint for this practice problem. Give one brief verbal hint and write just the first setup step on the board without revealing the final answer."
    );
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isSessionActive) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;

      if (e.key.toLowerCase() === "t" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShowTools((v) => !v);
      } else if (e.key.toLowerCase() === "f" && !e.ctrlKey && !e.metaKey && !showTools) {
        e.preventDefault();
        fitBoard();
      } else if (e.key.toLowerCase() === "h" && !e.ctrlKey && !e.metaKey && !showTools) {
        e.preventDefault();
        toggleRaiseHand();
      } else if (e.key.toLowerCase() === "m" && !e.ctrlKey && !e.metaKey && !showTools) {
        e.preventDefault();
        if (isLiveActive) {
          toggleLiveMic();
        } else {
          setVoiceEnabled((v) => !v);
        }
      } else if (lesson && !showTools) {
        if (e.code === "Space") {
          e.preventDefault();
          if (runnerRef.current?.getState().isPlaying) getNarrator().stop();
          runnerRef.current?.togglePlay();
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          getNarrator().stop();
          const curr = runnerRef.current?.getState().currentStepIndex ?? 0;
          runnerRef.current?.jumpToStep(curr + 1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          getNarrator().stop();
          const curr = runnerRef.current?.getState().currentStepIndex ?? 0;
          runnerRef.current?.jumpToStep(curr - 1);
        } else if (e.key.toLowerCase() === "r" && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          getNarrator().stop();
          runnerRef.current?.replay();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    fitBoard,
    getNarrator,
    isLiveActive,
    isSessionActive,
    lesson,
    showTools,
    toggleLiveMic,
    toggleRaiseHand,
  ]);

  const activeStep = lesson
    ? lesson.steps[frameState.currentStepIndex] ?? lesson.steps[0]
    : null;
  const totalDuration = compiled?.totalDuration ?? 1000;
  const progressPct =
    totalDuration > 0
      ? Math.min(100, (frameState.currentTime / totalDuration) * 100)
      : 0;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black text-zinc-100">
      {/* Excalidraw Pure-Black Infinite Canvas */}
      <ExcalidrawBlackboard
        showTools={showTools}
        onApiReady={handleApiReady}
        onUserDrawEnd={handleUserDrawEnd}
        onSelectionChange={setHasSelection}
        onManualScroll={handleManualScroll}
      />

      {/* Subtle confirmation when a circled board snapshot is shared with the Live tutor */}
      {boardSharedToast && (
        <div className="pointer-events-none fixed right-5 top-4 z-40 flex items-center gap-2 rounded-full border border-emerald-500/30 bg-zinc-950/90 px-3.5 py-1.5 text-xs text-emerald-300 shadow-lg backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Board shared with tutor
        </div>
      )}

      {/* Subtle Live Lesson Plan Progress Pill (top-left, collapsible) */}
      {isLiveActive && livePlan && !showTools && (
        <div className="fixed left-5 top-5 z-30 flex flex-col items-start">
          <button
            type="button"
            onClick={() => setPlanExpanded((v) => !v)}
            className="flex max-w-[280px] cursor-pointer items-center gap-2 rounded-full border border-zinc-800/90 bg-zinc-950/90 px-3 py-1.5 text-xs text-zinc-200 backdrop-blur-md transition hover:border-zinc-700 hover:text-white sm:max-w-sm"
          >
            <span className="shrink-0 font-mono text-[11px] text-zinc-400">
              {Math.max(1, livePlan.currentStep)}/{livePlan.steps.length}
            </span>
            <span className="truncate font-medium">
              {livePlan.steps[Math.max(0, livePlan.currentStep - 1)] ??
                livePlan.title}
            </span>
            <span className="shrink-0 text-[10px] text-zinc-500">
              {planExpanded ? "▴" : "▾"}
            </span>
          </button>

          {planExpanded && (
            <div className="mt-2 w-72 rounded-2xl border border-zinc-800/90 bg-zinc-950/95 p-3 text-left shadow-[0_12px_36px_rgba(0,0,0,0.85)] backdrop-blur-md">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                {livePlan.title}
              </p>
              <ol className="flex flex-col gap-1.5">
                {livePlan.steps.map((stepText, idx) => {
                  const num = idx + 1;
                  const done = num < livePlan.currentStep;
                  const active = num === Math.max(1, livePlan.currentStep);
                  return (
                    <li
                      key={`${num}-${stepText}`}
                      className={`flex items-start gap-2 text-xs ${
                        active
                          ? "text-white"
                          : done
                          ? "text-zinc-500"
                          : "text-zinc-400"
                      }`}
                    >
                      <span className="mt-0.5 shrink-0 font-mono text-[10px]">
                        {done ? "✓" : active ? "●" : `${num}.`}
                      </span>
                      <span>{stepText}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      )}

      {/* Compact Chalk Color & Pen Thickness Pill (replaces Excalidraw's bulky left panel) */}
      {isSessionActive && showTools && (
        <div className="pointer-events-auto fixed left-1/2 top-[70px] z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border border-zinc-800/90 bg-[#18181b]/95 px-3.5 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.75)] backdrop-blur-md">
          <div className="flex items-center gap-1.5">
            {CHALK_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setChalkColor(c)}
                title={`Chalk: ${c}`}
                aria-label={`Chalk color ${c}`}
                style={{ backgroundColor: INK_HEX[c] }}
                className={`h-4 w-4 cursor-pointer rounded-full transition ${chalkColor === c
                  ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#18181b]"
                  : "opacity-70 hover:opacity-100"
                  }`}
              />
            ))}
          </div>

          <div className="h-4 w-px bg-zinc-800" />

          <div className="flex items-center gap-1">
            {CHALK_SIZES.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setChalkWidth(s.width)}
                title={`Pen size: ${s.label}`}
                aria-label={`Pen size ${s.label}`}
                className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition ${chalkWidth === s.width
                  ? "bg-zinc-700 text-white"
                  : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                  }`}
              >
                <span className={`rounded-full bg-current ${s.dotClass}`} />
              </button>
            ))}
          </div>

          <div className="h-4 w-px bg-zinc-800" />

          {/* Delete Selected & Clear My Ink */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!hasSelection}
              onClick={deleteSelectedElements}
              title={
                hasSelection
                  ? "Delete selected item (Del / Backspace)"
                  : "Select an item to delete"
              }
              aria-label="Delete selected item"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-zinc-200 transition hover:bg-red-500/20 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-zinc-200"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6M14 11v6" />
                <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
              </svg>
            </button>

            <button
              type="button"
              onClick={clearUserAnnotations}
              title="Clear all my drawings (keeps AI math)"
              className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {sharedToast && (
        <div className="pointer-events-none fixed inset-x-0 top-5 z-50 flex justify-center px-4">
          <div className="rounded-full border border-zinc-700 bg-zinc-950/95 px-4 py-2 text-xs font-medium text-white shadow-[0_8px_30px_rgba(0,0,0,0.85)] backdrop-blur-md">
            ✓ {sharedToast}
          </div>
        </div>
      )}

      {/* Top-right Auth Buttons (signed out) or Settings Gear (signed in) */}
      {!isSessionActive && !showTutorSettings && (
        <div className="fixed right-8 top-6 z-30 flex items-center gap-4 sm:right-12">
          {!authUser ? (
            <>
              <button
                type="button"
                onClick={() => setAuthModalMode("signin")}
                className="flex h-10 cursor-pointer items-center px-2.5 text-sm font-medium text-zinc-200 transition hover:text-white"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => setAuthModalMode("signup")}
                className="flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-white px-5 text-sm font-medium text-black transition hover:bg-zinc-200"
              >
                <span>Get Started</span>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShowTutorSettings(true);
                if (authUser) {
                  void fetchCloudProfile(authUser.id, authUser.email).then(
                    (fresh) => {
                      if (fresh) setUserProfile(fresh);
                    }
                  );
                }
              }}
              title="Settings"
              aria-label="Settings"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-zinc-800/90 bg-zinc-900/90 text-zinc-300 backdrop-blur-md transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-white"
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* Full-page Settings Screen */}
      {!isSessionActive && showTutorSettings && authUser && (
        <SettingsScreen
          authUser={authUser}
          userProfile={userProfile}
          tutorPrefs={tutorPrefs}
          onChangeVoice={(voice) => {
            updateTutorPrefs({ voice });
            if (authUserIdRef.current) {
              void updateCloudTutorPrefs(authUserIdRef.current, { voice });
            }
          }}
          onChangePersona={(persona) => {
            updateTutorPrefs({ persona });
            if (authUserIdRef.current) {
              void updateCloudTutorPrefs(authUserIdRef.current, { persona });
            }
          }}
          onUpgradePro={handleUpgradePro}
          upgradingPro={upgradingPro}
          onSignOut={async () => {
            const supabase = getSupabaseBrowserClient();
            if (supabase) await supabase.auth.signOut();
            setShowTutorSettings(false);
          }}
          onClose={() => setShowTutorSettings(false)}
        />
      )}

      {authModalMode && (
        <AuthModal
          key={authModalMode}
          open={true}
          initialMode={authModalMode}
          onClose={() => setAuthModalMode(null)}
        />
      )}

      {/* Open Worksheet Notebook — Centered Workspace matching Welcome Screen rhythm */}
      {!isSessionActive && openNotebook && (
        <>
          <button
            type="button"
            onClick={() => {
              setOpenNotebookId(null);
              setNotebookInput("");
            }}
            title="Back to home"
            className="fixed left-5 top-5 z-30 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-zinc-900/90 text-sm text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
          >
            ←
          </button>

          <main className="blaqbrd-scroll fixed inset-0 z-20 flex flex-col items-center overflow-y-auto bg-black px-6 py-14">
            <div className="my-auto flex w-full max-w-2xl flex-col items-center text-center">
              {/* Centered Title (matches Welcome Screen header) */}
              <h1 className="font-excalifont text-3xl leading-tight tracking-wide text-white sm:text-4xl">
                {openNotebook.title}
              </h1>

              {/* Scoped Gemini/Claude-Style Prompt Box with Attached File Chip */}
              <form
                onSubmit={handleAskInNotebook}
                className="mt-7 flex w-full flex-col rounded-3xl border border-zinc-800/90 bg-zinc-900/95 shadow-[0_8px_32px_rgba(0,0,0,0.75)] transition focus-within:border-zinc-700"
              >
                {/* Attached Source File Chip */}
                <div className="flex items-center px-3.5 pt-3 pb-1">
                  <div
                    title={openNotebook.sourceName}
                    className="inline-flex max-w-[260px] items-center gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/90 px-2.5 py-2 text-left"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-800/90 text-zinc-200">
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <line x1="9" y1="13" x2="15" y2="13" />
                        <line x1="9" y1="17" x2="13" y2="17" />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-zinc-100">
                        {openNotebook.sourceName}
                      </p>
                      <p className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                        {openNotebook.sourceName.includes(".")
                          ? openNotebook.sourceName.split(".").pop()
                          : "FILE"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Input Row */}
                <div className="flex w-full items-center gap-2 px-3 py-2">
                  <button
                    type="button"
                    title="Upload another worksheet"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
                  >
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </button>

                  <input
                    type="text"
                    value={notebookInput}
                    onChange={(e) => setNotebookInput(e.target.value)}
                    placeholder="Ask about this worksheet..."
                    className="w-full bg-transparent text-base text-white placeholder:text-zinc-500 focus:outline-none"
                  />

                  {notebookInput.trim() ? (
                    <button
                      type="submit"
                      title="Ask about this worksheet"
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-black transition hover:bg-zinc-200"
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 19V5M5 12l7-7 7 7" />
                      </svg>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStartLiveInNotebook}
                      title="Start live voice session for this worksheet"
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
                    >
                      <svg
                        width="19"
                        height="19"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="9" y="2" width="6" height="11" rx="3" />
                        <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" />
                      </svg>
                    </button>
                  )}
                </div>
              </form>

              {/* Indented Problems List (exact same alignment & rhythm as Welcome Screen) */}
              <div className="mt-5 flex w-full flex-col gap-1 px-6 text-left sm:px-10">
                <div className="mb-1 flex items-center justify-between px-3">
                  <span className="text-[11px] font-medium text-zinc-500">
                    Problems
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteNotebook(openNotebook.id)}
                    className="cursor-pointer text-[11px] text-zinc-600 transition hover:text-zinc-300"
                  >
                    Delete folder
                  </button>
                </div>

                {openNotebook.problems.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleStartNotebookProblem(openNotebook, p)}
                    className="group flex w-full cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:bg-zinc-900/90 hover:text-white"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="text-xs text-zinc-600 group-hover:text-white">
                        {p.completed ? "✓" : "▶"}
                      </span>
                      <span className="truncate font-excalifont text-base">
                        {p.statement}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-zinc-600">
                      {p.completed ? "Solved" : `#${p.number}`}
                    </span>
                  </button>
                ))}
              </div>

              {/* Past Saved Lessons inside this Worksheet Notebook */}
              {openNotebookLessons.length > 0 && (
                <div className="mt-5 flex w-full flex-col gap-1 px-6 text-left sm:px-10">
                  <div className="mb-1 px-3">
                    <span className="text-[11px] font-medium text-zinc-500">
                      Past lessons
                    </span>
                  </div>
                  {openNotebookLessons.map((item) => (
                    <div
                      key={item.id}
                      className="group flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:bg-zinc-900/90 hover:text-white"
                    >
                      <button
                        type="button"
                        onClick={() => startDemoLesson(item)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-4 text-left"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <span className="text-xs text-zinc-600 group-hover:text-white">
                            ↺
                          </span>
                          <span className="truncate font-excalifont text-base">
                            {item.title}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-zinc-600">
                          {formatSavedDate(item.savedAt)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleShareSavedLesson(item)}
                        disabled={sharingLessonId === item.id}
                        title={
                          copiedLessonId === item.id
                            ? "Share link copied!"
                            : "Copy shareable replay link"
                        }
                        className={`ml-2 shrink-0 cursor-pointer text-xs transition ${
                          copiedLessonId === item.id
                            ? "text-white opacity-100"
                            : "text-zinc-500 opacity-0 group-hover:opacity-100 hover:text-white"
                        } disabled:opacity-40`}
                      >
                        {copiedLessonId === item.id ? (
                          "✓"
                        ) : sharingLessonId === item.id ? (
                          "..."
                        ) : (
                          <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <circle cx="18" cy="5" r="3" />
                            <circle cx="6" cy="12" r="3" />
                            <circle cx="18" cy="19" r="3" />
                            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                          </svg>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedLesson(item)}
                        title="Delete saved lesson"
                        className="ml-2 shrink-0 cursor-pointer text-xs text-zinc-600 opacity-0 transition group-hover:opacity-100 hover:text-white"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </main>

          <p className="fixed inset-x-0 bottom-4 z-20 text-center text-[11px] text-zinc-500">
            blaqbrd is AI and can make mistakes.{" · "}
            <a href="/terms" className="transition hover:text-zinc-300">
              Terms
            </a>
            {" · "}
            <a href="/privacy" className="transition hover:text-zinc-300">
              Privacy
            </a>
          </p>
        </>
      )}

      {!isSessionActive && !openNotebook && (
        <>
          <main className="blaqbrd-scroll fixed inset-0 z-20 flex flex-col items-center overflow-y-auto px-6 pt-24 pb-16">
            <div className="my-auto flex w-full max-w-2xl flex-col items-center text-center">
              {/* Brand Mark — Bold Red Magic Wand with Math Sparkles (+, −, ×) */}
              <div className="flex items-center gap-3">
                <svg
                  width="40"
                  height="40"
                  viewBox="0 0 38 38"
                  fill="none"
                  aria-hidden="true"
                  className="-translate-y-1.5 text-red-500"
                >
                  {/* Thick diagonal magic wand body */}
                  <path
                    d="M6 32L27 11"
                    stroke="currentColor"
                    strokeWidth="5.2"
                    strokeLinecap="round"
                  />
                  {/* Wand tip collar cutout */}
                  <path
                    d="M19.6 13.6L24.4 18.4"
                    stroke="#000000"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  {/* Bold + math sparkle (top-left of tip) */}
                  <path
                    d="M12 6.5V13.5M8.5 10H15.5"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                  {/* Bold − math sparkle (right of tip) */}
                  <path
                    d="M26 23H33"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                  {/* Small × math sparkle (above tip) */}
                  <path
                    d="M22.2 3.7L25.8 7.3M25.8 3.7L22.2 7.3"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
                <h1 className="font-excalifont text-4xl tracking-wider text-white sm:text-5xl">
                  BLAQBRD
                </h1>
              </div>

              {/* Handwritten Subtitle */}
              <p className="mt-4 font-excalifont text-sm leading-relaxed text-zinc-400 sm:text-base">
                Your AI math teacher on an infinite blackboard.
              </p>

              {/* Extracting Worksheet Progress Pill */}
              {isExtractingWorksheet && (
                <div className="mt-5 flex items-center gap-2.5 rounded-full border border-zinc-800 bg-zinc-950/90 px-4 py-1.5 text-xs text-zinc-300">
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Reading worksheet into a notebook...
                </div>
              )}

              {/* Attached Homework Photo Preview Chip */}
              {uploadedPhoto && !isExtractingWorksheet && (
                <div className="mt-5 flex items-center gap-2.5 self-start rounded-xl border border-zinc-800 bg-zinc-950/90 px-3 py-1.5 text-xs text-zinc-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={uploadedPhoto.dataUrl}
                    alt="Uploaded math problem"
                    className="h-8 w-8 rounded-md object-cover"
                  />
                  <span className="max-w-[160px] truncate font-mono text-[11px] text-zinc-300">
                    {uploadedPhoto.name}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void extractToNotebook(
                        uploadedPhoto.dataUrl,
                        "image/jpeg",
                        uploadedPhoto.name
                      )
                    }
                    className="cursor-pointer rounded-full border border-zinc-700 px-2.5 py-0.5 text-[11px] font-medium text-zinc-200 transition hover:bg-white hover:text-black"
                  >
                    Save as Notebook
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadedPhoto(null)}
                    title="Remove photo"
                    className="ml-0.5 cursor-pointer text-zinc-500 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Hidden File Input for Homework Photo OR PDF Worksheet */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                onChange={handleFileSelected}
                className="hidden"
              />

              {/* Gemini-Style Pill Input -> launches Gemini 3.8 Live */}
              <form
                onSubmit={handleAskLiveFromWelcome}
                className={`${uploadedPhoto || isExtractingWorksheet ? "mt-3" : "mt-7"
                  } flex w-full items-center gap-2 rounded-full border border-zinc-800/90 bg-zinc-900/95 px-3 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.75)] backdrop-blur-md transition focus-within:border-zinc-700`}
              >
                <button
                  type="button"
                  title="Upload a PDF worksheet or homework photo"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </button>

                <input
                  type="text"
                  value={problemInput}
                  onChange={(e) => setProblemInput(e.target.value)}
                  placeholder={
                    uploadedPhoto
                      ? "Add a note (optional) or press Enter to solve photo..."
                      : "Ask blaqbrd"
                  }
                  className="w-full bg-transparent text-base text-white placeholder:text-zinc-500 focus:outline-none"
                />

                {problemInput.trim() || uploadedPhoto ? (
                  <button
                    type="submit"
                    title="Start live lesson with Gemini"
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-black transition hover:bg-zinc-200"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 19V5M5 12l7-7 7 7" />
                    </svg>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startLiveSession()}
                    title="Start live Gemini voice session"
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
                  >
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="9" y="2" width="6" height="11" rx="3" />
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" />
                    </svg>
                  </button>
                )}
              </form>

              {/* Saved Worksheet Notebook Folders (only shown if user has notebooks) */}
              {notebooks.length > 0 && (
                <div className="mt-5 flex w-full flex-col gap-1 px-6 text-left sm:px-10">
                  {notebooks.map((nb) => {
                    const doneCount = nb.problems.filter((p) => p.completed).length;
                    return (
                      <div
                        key={nb.id}
                        className="group flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-900/90 hover:text-white"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenNotebookId(nb.id)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="shrink-0 text-zinc-400 group-hover:text-white"
                          >
                            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                          </svg>
                          <span className="truncate font-excalifont text-base">
                            {nb.title}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                            {doneCount}/{nb.problems.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNotebook(nb.id)}
                          title="Delete notebook"
                          className="ml-2 shrink-0 cursor-pointer text-xs text-zinc-600 opacity-0 transition group-hover:opacity-100 hover:text-white"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                  <div className="my-1.5 h-px w-full bg-zinc-900" />
                </div>
              )}

              {/* Saved Live Lesson History (Replayable stroke-by-stroke) */}
              {savedLessons.length > 0 && (
                <div
                  className={`${notebooks.length > 0 ? "mt-1" : "mt-5"
                    } flex w-full flex-col gap-1 px-6 text-left sm:px-10`}
                >
                  <div className="mb-0.5 flex items-center justify-between px-3">
                    <span className="text-[11px] font-medium text-zinc-500">
                      Recent lessons
                    </span>
                    {savedLessons.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setShowAllRecent((v) => !v)}
                        className="cursor-pointer text-[11px] text-zinc-600 transition hover:text-zinc-300"
                      >
                        {showAllRecent ? "Show less" : `All (${savedLessons.length})`}
                      </button>
                    )}
                  </div>
                  {(showAllRecent ? savedLessons : savedLessons.slice(0, 4)).map(
                    (item) => (
                      <div
                        key={item.id}
                        className="group flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-900/90 hover:text-white"
                      >
                        <button
                          type="button"
                          onClick={() => startDemoLesson(item)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-4 text-left"
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span className="text-xs text-zinc-500 group-hover:text-white">
                              ↺
                            </span>
                            <span className="truncate font-excalifont text-base">
                              {item.title}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-zinc-600">
                            {formatSavedDate(item.savedAt)}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleShareSavedLesson(item)}
                          disabled={sharingLessonId === item.id}
                          title={
                            copiedLessonId === item.id
                              ? "Share link copied!"
                              : "Copy shareable replay link"
                          }
                          className={`ml-2 shrink-0 cursor-pointer text-xs transition ${
                            copiedLessonId === item.id
                              ? "text-white opacity-100"
                              : "text-zinc-500 opacity-0 group-hover:opacity-100 hover:text-white"
                          } disabled:opacity-40`}
                        >
                          {copiedLessonId === item.id ? (
                            "✓"
                          ) : sharingLessonId === item.id ? (
                            "..."
                          ) : (
                            <svg
                              width="13"
                              height="13"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <circle cx="18" cy="5" r="3" />
                              <circle cx="6" cy="12" r="3" />
                              <circle cx="18" cy="19" r="3" />
                              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                            </svg>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedLesson(item)}
                          title="Delete saved lesson"
                          className="ml-2 shrink-0 cursor-pointer text-xs text-zinc-600 opacity-0 transition group-hover:opacity-100 hover:text-white"
                        >
                          ✕
                        </button>
                      </div>
                    )
                  )}
                  <div className="my-1.5 h-px w-full bg-zinc-900" />
                </div>
              )}

              {/* Starter Live Demo Prompts */}
              <div
                className={`${notebooks.length > 0 || savedLessons.length > 0
                  ? "mt-2"
                  : "mt-5"
                  } flex w-full flex-col gap-1 px-6 text-left sm:px-10`}
              >
                {DEMO_LESSONS.filter((d) =>
                  [
                    "zero-product-demo",
                    "power-rule-demo",
                    "pythagorean-triangle-demo",
                    "parabola-graph-demo",
                  ].includes(d.id)
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      void startLiveSession(d.problem, undefined, {
                        title: d.problem,
                      })
                    }
                    className="group flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:bg-zinc-900/90 hover:text-white"
                  >
                    <span className="text-xs text-zinc-600 group-hover:text-red-400">
                      ▶
                    </span>
                    <span className="truncate font-excalifont text-base">
                      {d.problem}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </main>

          <p className="fixed inset-x-0 bottom-4 z-20 text-center text-[11px] text-zinc-500">
            blaqbrd is AI and can make mistakes.{" · "}
            <a href="/terms" className="transition hover:text-zinc-300">
              Terms
            </a>
            {" · "}
            <a href="/privacy" className="transition hover:text-zinc-300">
              Privacy
            </a>
          </p>
        </>
      )}

      {/* Polar Checkout Success Toast */}
      {checkoutSuccessToast && (
        <div className="fixed left-1/2 top-5 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border border-zinc-700 bg-zinc-950/95 px-5 py-2.5 text-xs text-white shadow-xl backdrop-blur-md">
          <span>
            Welcome to blaqbrd Pro — 200 live tutor minutes/month unlocked!
          </span>
          <button
            type="button"
            onClick={() => setCheckoutSuccessToast(false)}
            className="cursor-pointer text-zinc-400 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Error Banner */}
      {errorMsg && (
        <div className="fixed left-1/2 top-5 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-red-500/40 bg-red-950/95 px-4 py-2 text-xs text-red-200 shadow-lg backdrop-blur-md">
          <span>{errorMsg}</span>
          {errorMsg.includes("Upgrade to Pro") && (
            <button
              type="button"
              disabled={upgradingPro}
              onClick={() => void handleUpgradePro()}
              className="shrink-0 cursor-pointer rounded-full bg-white px-3 py-1 text-[11px] font-medium text-black transition hover:bg-zinc-200 disabled:opacity-50"
            >
              {upgradingPro ? "Opening..." : "Upgrade"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="cursor-pointer text-red-300 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Bottom Floating Classroom Dock (Live Session OR Demo Lesson) */}
      {isSessionActive && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2.5 px-4 pb-4">
          {/* Raised-Hand / Circle & Ask Prompt Bar */}
          {handRaised && (
            <form
              onSubmit={handleSubmitHandQuestion}
              className="pointer-events-auto flex w-full max-w-xl items-center gap-2 rounded-full border border-zinc-700 bg-zinc-950/95 px-3.5 py-2 shadow-2xl backdrop-blur-md"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 11V6a2 2 0 0 0-4 0v4" />
                  <path d="M14 10V4a2 2 0 0 0-4 0v6" />
                  <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
                  <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
                </svg>
              </span>
              <input
                type="text"
                autoFocus
                value={handQuestion}
                onChange={(e) => setHandQuestion(e.target.value)}
                placeholder={
                  isLiveActive && aiSpeaking
                    ? "Hand raised — she'll call on you in a moment, or type here..."
                    : "Ask a question or circle something on the board..."
                }
                className="w-full bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!handQuestion.trim()}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-black transition hover:bg-zinc-200 disabled:opacity-35"
                title="Send question + board snapshot"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 19V5M5 12l7-7 7 7" />
                </svg>
              </button>
            </form>
          )}

          {/* Active Practice Mode: Multiple-Choice Answer Card */}
          {practiceQuiz && !handRaised && (
            <div className="pointer-events-auto w-full max-w-2xl rounded-2xl border border-zinc-800/90 bg-zinc-950/95 p-3 shadow-[0_12px_40px_rgba(0,0,0,0.85)] backdrop-blur-md">
              <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`text-[11px] font-medium uppercase tracking-wider ${practiceSolved ? "text-emerald-400" : "text-zinc-400"
                      }`}
                  >
                    {practiceSolved
                      ? "Correct!"
                      : wrongChoiceLabels.length > 0
                        ? "Try again"
                        : "Solve on paper & pick"}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {practiceSolved ? (
                    <button
                      type="button"
                      onClick={handleRequestPractice}
                      className="cursor-pointer rounded-full bg-white px-3 py-1 text-xs font-medium text-black transition hover:bg-zinc-200"
                    >
                      Next problem →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handlePracticeHint}
                      className="cursor-pointer rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-zinc-700 hover:text-white"
                    >
                      Hint
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPracticeQuiz(null)}
                    title="Dismiss choices"
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-xs text-zinc-500 transition hover:bg-zinc-800 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {practiceQuiz.choices.map((choice) => {
                  const isWrong = wrongChoiceLabels.includes(choice.label);
                  const isCorrectRevealed = practiceSolved && choice.isCorrect;

                  return (
                    <button
                      key={choice.label}
                      type="button"
                      disabled={isWrong || practiceSolved}
                      onClick={() => handleSelectPracticeChoice(choice)}
                      className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-left transition ${isCorrectRevealed
                        ? "border-emerald-500/70 bg-emerald-950/40 text-emerald-100"
                        : isWrong
                          ? "cursor-not-allowed border-red-500/35 bg-red-950/25 text-zinc-500 line-through"
                          : practiceSolved
                            ? "border-zinc-800/60 bg-zinc-900/40 text-zinc-500"
                            : "cursor-pointer border-zinc-800 bg-zinc-900/90 text-zinc-100 hover:border-zinc-600 hover:bg-zinc-800/90"
                        }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold ${isCorrectRevealed
                          ? "bg-emerald-500 text-black"
                          : isWrong
                            ? "bg-red-500/20 text-red-400"
                            : "bg-zinc-800 text-zinc-300"
                          }`}
                      >
                        {isCorrectRevealed ? "✓" : choice.label}
                      </span>
                      <span className="truncate font-excalifont text-base">
                        {choice.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live / Step Explanation Caption in Excalifont (compact 2-line rolling subtitle) */}
          {showCaption && !handRaised && (
            <>
              {isLiveActive && liveCaption && (
                <div className="pointer-events-auto flex max-w-2xl items-center gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-950/90 px-4 py-2 backdrop-blur-md">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${liveState === "connected"
                      ? "animate-pulse bg-emerald-400"
                      : "animate-pulse bg-amber-400"
                      }`}
                  />
                  <p className="line-clamp-2 font-excalifont text-sm leading-snug tracking-wide text-zinc-200 sm:text-base">
                    {getRollingCaption(liveCaption)}
                  </p>
                </div>
              )}

              {!isLiveActive && lesson && activeStep && (
                <div className="pointer-events-auto flex max-w-2xl items-start gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-950/90 px-4 py-2 backdrop-blur-md">
                  <span className="mt-0.5 shrink-0 rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-300">
                    {frameState.currentStepIndex + 1}/{lesson.steps.length}
                  </span>
                  <p className="line-clamp-2 font-excalifont text-sm leading-snug tracking-wide text-zinc-200 sm:text-base">
                    <span className="text-white">{activeStep.title}: </span>
                    {getRollingCaption(activeStep.explanation, 150)}
                  </p>
                </div>
              )}
            </>
          )}

          {/* Main Google Meet-Style Control Pill (2 tidy rows on mobile/tablet, single pill on desktop) */}
          <div className="pointer-events-auto flex w-full max-w-[96vw] flex-col items-center gap-2 rounded-3xl border border-zinc-800/90 bg-[#18181b]/95 px-3 py-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.85)] backdrop-blur-md lg:w-auto lg:max-w-6xl lg:flex-row lg:flex-nowrap lg:gap-2.5 lg:rounded-full lg:px-4 lg:py-2">
            {/* Live Mode Controls */}
            {isLiveActive ? (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 px-1.5">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${liveState === "connected"
                      ? "animate-pulse bg-emerald-400 shadow-[0_0_8px_#34d399]"
                      : "animate-pulse bg-amber-400"
                      }`}
                  />
                  <span className="font-mono text-xs font-medium text-zinc-200">
                    {liveState === "connected" ? "Live" : "Connecting"}
                  </span>
                </div>

                {/* Live Mic Mute / Unmute (auto-gated while teacher is speaking unless hand is raised) */}
                <button
                  type="button"
                  onClick={toggleLiveMic}
                  title={
                    micMuted
                      ? "Unmute microphone (M)"
                      : aiSpeaking
                        ? handRaised
                          ? "Hand raised — she'll call on you once she finishes this thought"
                          : "Teacher is speaking — raise hand (H) to ask a question"
                        : "Mute microphone (M)"
                  }
                  className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition sm:h-10 sm:w-10 ${micMuted
                    ? "bg-red-500/20 text-red-400 ring-1 ring-red-500/40 hover:bg-red-500/30"
                    : aiSpeaking
                      ? "bg-zinc-900 text-zinc-500 ring-1 ring-zinc-800 hover:bg-zinc-800 hover:text-zinc-300"
                      : "bg-zinc-800/90 text-zinc-100 hover:bg-zinc-700"
                    }`}
                >
                  {micMuted ? (
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="1" y1="1" x2="23" y2="23" />
                      <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" />
                      <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23" />
                      <line x1="12" y1="19" x2="12" y2="23" />
                    </svg>
                  ) : (
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="9" y="2" width="6" height="11" rx="3" />
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" />
                    </svg>
                  )}
                </button>
              </div>
            ) : (
              /* Demo Lesson Transport + Timeline (clean top row on mobile/tablet) */
              compiled && (
                <div className="flex w-full items-center gap-2 lg:w-auto lg:flex-1">
                  <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        getNarrator().stop();
                        runnerRef.current?.jumpToStep(
                          frameState.currentStepIndex - 1
                        );
                      }}
                      title="Previous step (←)"
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-xs text-zinc-300 transition hover:bg-zinc-800 hover:text-white sm:h-9 sm:w-9"
                    >
                      ⏮
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (handRaised) setHandRaised(false);
                        if (runnerRef.current?.getState().isPlaying) {
                          getNarrator().stop();
                        }
                        runnerRef.current?.togglePlay();
                      }}
                      title="Play / Pause (Space)"
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-xs font-bold text-black transition hover:bg-zinc-200 sm:h-10 sm:w-10"
                    >
                      {frameState.isPlaying ? "❚❚" : "▶"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        getNarrator().stop();
                        runnerRef.current?.jumpToStep(
                          frameState.currentStepIndex + 1
                        );
                      }}
                      title="Next step (→)"
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-xs text-zinc-300 transition hover:bg-zinc-800 hover:text-white sm:h-9 sm:w-9"
                    >
                      ⏭
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setHandRaised(false);
                        getNarrator().stop();
                        runnerRef.current?.replay();
                      }}
                      title="Replay from start (R)"
                      className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full text-sm text-zinc-400 transition hover:bg-zinc-800 hover:text-white sm:flex"
                    >
                      ↺
                    </button>
                  </div>

                  <div className="relative flex flex-1 items-center px-1 lg:min-w-[140px] xl:min-w-[200px]">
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
                    <div className="pointer-events-none absolute inset-x-1 flex h-1.5 items-center">
                      {compiled.stepTimings.map((st) => {
                        const leftPct = (st.startTime / totalDuration) * 100;
                        return (
                          <span
                            key={st.stepIndex}
                            style={{ left: `${leftPct}%` }}
                            className="absolute h-2 w-0.5 -translate-x-1/2 rounded-full bg-zinc-400/80"
                          />
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
                    title="Playback speed"
                    className="flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-zinc-800/90 px-2.5 font-mono text-[11px] text-zinc-200 transition hover:bg-zinc-700 sm:h-9 sm:px-3 sm:text-xs"
                  >
                    {SPEEDS[speedIdx]}x
                  </button>
                </div>
              )
            )}

            <div className="hidden h-6 w-px bg-zinc-800 lg:block" />

            {/* Shared Classroom Action Buttons (clean single row on mobile & desktop) */}
            <div className="flex w-full shrink-0 flex-wrap items-center justify-center gap-1.5 lg:w-auto lg:flex-nowrap">
              {/* Speaker Mute / Unmute */}
              <button
                type="button"
                onClick={() => setVoiceEnabled((v) => !v)}
                title={voiceEnabled ? "Mute teacher voice" : "Unmute teacher voice"}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition sm:h-10 sm:w-10 ${voiceEnabled
                  ? "bg-zinc-200 text-black hover:bg-white"
                  : "bg-zinc-800/90 text-zinc-400 hover:bg-zinc-700 hover:text-white"
                  }`}
              >
                {voiceEnabled ? (
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                ) : (
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <line x1="23" y1="9" x2="17" y2="15" />
                    <line x1="17" y1="9" x2="23" y2="15" />
                  </svg>
                )}
              </button>

              {/* Captions Toggle */}
              <button
                type="button"
                onClick={() => setShowCaption((v) => !v)}
                title={showCaption ? "Hide captions" : "Show captions"}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[11px] font-semibold transition sm:h-10 sm:w-10 sm:text-xs ${showCaption
                  ? "bg-zinc-200 text-black hover:bg-white"
                  : "bg-zinc-800/90 text-zinc-300 hover:bg-zinc-700 hover:text-white"
                  }`}
              >
                CC
              </button>

              {/* Try One Yourself — Active Practice Mode */}
              <button
                type="button"
                onClick={handleRequestPractice}
                disabled={isRequestingPractice}
                title="Try a similar practice problem (multiple choice)"
                className={`flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium transition sm:h-10 ${practiceQuiz
                  ? "bg-white text-black hover:bg-zinc-200"
                  : "bg-zinc-800/90 text-zinc-200 hover:bg-zinc-700 hover:text-white"
                  } disabled:opacity-60`}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9 11l3 3L22 4" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                </svg>
                <span className="hidden xl:inline">
                  {isRequestingPractice ? "Loading..." : "Try one"}
                </span>
              </button>

              {/* Raise Hand / Circle & Ask */}
              <button
                type="button"
                onClick={toggleRaiseHand}
                title={handRaised ? "Lower hand (H)" : "Raise hand / send board snapshot (H)"}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition sm:h-10 sm:w-10 ${handRaised
                  ? "bg-white text-black shadow-[0_0_14px_rgba(255,255,255,0.3)] hover:bg-zinc-200"
                  : "bg-zinc-800/90 text-zinc-200 hover:bg-zinc-700 hover:text-white"
                  }`}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 11V6a2 2 0 0 0-4 0v4" />
                  <path d="M14 10V4a2 2 0 0 0-4 0v6" />
                  <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
                  <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
                </svg>
              </button>

              {/* Fit View / Re-engage Auto-Follow Camera */}
              <button
                type="button"
                onClick={fitBoard}
                title={
                  autoFollow
                    ? "Auto-Follow Camera ON — click to recenter (F)"
                    : "Camera paused — click to recenter & follow AI (F)"
                }
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-sm transition sm:h-10 sm:w-10 ${autoFollow
                  ? "bg-zinc-800/90 text-emerald-400 ring-1 ring-emerald-500/40 hover:bg-zinc-700"
                  : "bg-zinc-800/90 text-zinc-400 hover:bg-zinc-700 hover:text-white"
                  }`}
              >
                ⌖
              </button>

              {/* Excalidraw Drawing Tools */}
              <button
                type="button"
                onClick={() => setShowTools((v) => !v)}
                title="Toggle drawing tools (T)"
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-sm transition sm:h-10 sm:w-10 ${showTools
                  ? "bg-zinc-200 text-black hover:bg-white"
                  : "bg-zinc-800/90 text-zinc-200 hover:bg-zinc-700 hover:text-white"
                  }`}
              >
                ✎
              </button>

              {/* Share Replay Link (for saved lessons) */}
              {!isLiveActive &&
                lesson &&
                "savedAt" in lesson && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleShareSavedLesson(lesson as SavedLesson)
                    }
                    disabled={sharingLessonId === lesson.id}
                    title={
                      copiedLessonId === lesson.id
                        ? "Share link copied!"
                        : "Copy shareable replay link"
                    }
                    className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition sm:h-10 sm:w-10 ${
                      copiedLessonId === lesson.id
                        ? "bg-white text-black"
                        : "bg-zinc-800/90 text-zinc-200 hover:bg-zinc-700 hover:text-white"
                    } disabled:opacity-50`}
                  >
                    {copiedLessonId === lesson.id ? (
                      <span className="text-xs font-bold">✓</span>
                    ) : (
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <circle cx="18" cy="5" r="3" />
                        <circle cx="6" cy="12" r="3" />
                        <circle cx="18" cy="19" r="3" />
                        <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                        <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                      </svg>
                    )}
                  </button>
                )}

              {/* Export Board as PNG Cheat Sheet */}
              <button
                type="button"
                onClick={() => void handleExportBoardPng()}
                title="Download blackboard cheat sheet (.png)"
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition sm:h-10 sm:w-10 ${exportedPng
                  ? "bg-white text-black"
                  : "bg-zinc-800/90 text-zinc-200 hover:bg-zinc-700 hover:text-white"
                  }`}
              >
                {exportedPng ? (
                  <span className="text-xs font-bold">✓</span>
                ) : (
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                )}
              </button>

              {/* Record & Export Lesson Video (.webm) */}
              <button
                type="button"
                onClick={toggleRecording}
                title={
                  isRecording
                    ? "Stop recording & download .webm video"
                    : "Record lesson video (.webm)"
                }
                className={`flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full transition sm:h-10 ${isRecording
                  ? "bg-white px-2.5 text-black hover:bg-zinc-200 sm:px-3"
                  : "w-9 bg-zinc-800/90 text-zinc-200 hover:bg-zinc-700 hover:text-white sm:w-10"
                  }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${isRecording ? "animate-pulse bg-red-600" : "bg-current"
                    }`}
                />
                {isRecording && (
                  <span className="font-mono text-[11px] font-semibold">
                    {Math.floor(recordSeconds / 60)}:
                    {String(recordSeconds % 60).padStart(2, "0")}
                  </span>
                )}
              </button>

              {/* End Live Call / End Lesson */}
              <button
                type="button"
                onClick={endSession}
                title={isLiveActive ? "End live call" : "End lesson & return home"}
                className="ml-0.5 flex h-9 w-12 cursor-pointer items-center justify-center rounded-full bg-red-600 text-white transition hover:bg-red-500 sm:h-10 sm:w-14"
              >
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.996.996 0 0 1 0-1.41c2.87-2.85 6.82-4.67 11.71-4.67s8.84 1.82 11.71 4.67c.39.39.39 1.02 0 1.41l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z" />
                </svg>
              </button>
            </div>

            {!isLiveActive && (
              <span className="hidden font-mono text-[11px] text-zinc-500 xl:inline">
                {Math.round(progressPct)}%
              </span>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}
