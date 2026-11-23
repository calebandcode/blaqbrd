import { BlackboardLesson, CompiledLesson, LessonStep } from "./types";

export interface RunnerFrameState {
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  speed: number;
  currentStepIndex: number;
}

export interface LessonRunnerCallbacks {
  onFrame: (state: RunnerFrameState) => void;
  /** Fires when playback enters a step — triggers synced voice narration. */
  onStepStart?: (step: LessonStep, stepIndex: number) => void;
  /** Fires when all strokes for a step finish drawing. */
  onStepComplete?: (step: LessonStep, stepIndex: number) => void;
  /** Optional gate checked at step completion: if it returns true, runner holds until resumeFromGate() is called. */
  shouldHoldAtStepEnd?: (stepIndex: number) => boolean;
  /** Fires when the final step of the lesson completes. */
  onLessonComplete?: (lesson: BlackboardLesson) => void;
}

export class LessonAnimationRunner {
  private compiled: CompiledLesson;
  private callbacks: LessonRunnerCallbacks;

  private rafId: number | null = null;
  private lastTick = 0;
  private currentTime = 0;
  private isPlaying = false;
  private holdingForGate = false;
  private speed = 1;

  private startedSteps = new Set<number>();
  private completedSteps = new Set<number>();
  private lessonCompleted = false;

  constructor(compiled: CompiledLesson, callbacks: LessonRunnerCallbacks) {
    this.compiled = compiled;
    this.callbacks = callbacks;
  }

  public getState(): RunnerFrameState {
    return {
      currentTime: this.currentTime,
      totalDuration: this.compiled.totalDuration,
      isPlaying: this.isPlaying,
      speed: this.speed,
      currentStepIndex: this.resolveStepIndex(this.currentTime),
    };
  }

  public setSpeed(speed: number) {
    this.speed = speed;
    this.emitFrame();
  }

  public play() {
    if (this.currentTime >= this.compiled.totalDuration - 10) {
      this.resetLifecycle();
      this.currentTime = 0;
    }
    this.holdingForGate = false;
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.lastTick = performance.now();
    this.checkStepLifecycle();
    this.emitFrame();
    this.scheduleNext();
  }

  public pause() {
    this.holdingForGate = false;
    if (!this.isPlaying) return;
    this.isPlaying = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.emitFrame();
  }

  public togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  /** Releases a speech-pacing hold once voice narration for the current step finishes. */
  public releaseGate() {
    if (!this.holdingForGate || !this.isPlaying) return;
    this.holdingForGate = false;
    this.lastTick = performance.now();
    this.scheduleNext();
  }

  public seek(ms: number) {
    this.holdingForGate = false;
    const clamped = Math.max(0, Math.min(this.compiled.totalDuration, ms));
    this.currentTime = clamped;
    this.syncLifecycleAfterSeek(clamped);
    this.emitFrame();
  }

  public jumpToStep(stepIndex: number) {
    const timings = this.compiled.stepTimings;
    if (timings.length === 0) return;
    const clamped = Math.max(0, Math.min(timings.length - 1, stepIndex));
    const timing = timings[clamped];
    this.seek(timing.startTime);
    const step = this.compiled.lesson.steps[clamped];
    if (step) {
      this.startedSteps.add(clamped);
      this.callbacks.onStepStart?.(step, clamped);
    }
  }

  public replay() {
    this.pause();
    this.resetLifecycle();
    this.currentTime = 0;
    this.play();
  }

  public destroy() {
    this.isPlaying = false;
    this.holdingForGate = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private resetLifecycle() {
    this.startedSteps.clear();
    this.completedSteps.clear();
    this.lessonCompleted = false;
    this.holdingForGate = false;
  }

  private syncLifecycleAfterSeek(ms: number) {
    this.startedSteps.clear();
    this.completedSteps.clear();
    this.lessonCompleted = ms >= this.compiled.totalDuration;

    for (const timing of this.compiled.stepTimings) {
      if (ms >= timing.startTime) {
        this.startedSteps.add(timing.stepIndex);
      }
      if (ms >= timing.endTime) {
        this.completedSteps.add(timing.stepIndex);
      }
    }
  }

  private resolveStepIndex(ms: number): number {
    const timings = this.compiled.stepTimings;
    if (timings.length === 0) return 0;
    for (let i = timings.length - 1; i >= 0; i--) {
      if (ms >= timings[i].startTime) return i;
    }
    return 0;
  }

  private checkStepLifecycle(): boolean {
    const { stepTimings, lesson } = this.compiled;
    let shouldHold = false;

    for (const timing of stepTimings) {
      const step = lesson.steps[timing.stepIndex];
      if (!step) continue;

      if (
        this.currentTime >= timing.startTime &&
        !this.startedSteps.has(timing.stepIndex)
      ) {
        this.startedSteps.add(timing.stepIndex);
        this.callbacks.onStepStart?.(step, timing.stepIndex);
      }

      if (
        this.currentTime >= timing.endTime &&
        !this.completedSteps.has(timing.stepIndex)
      ) {
        this.completedSteps.add(timing.stepIndex);
        this.callbacks.onStepComplete?.(step, timing.stepIndex);
        if (this.callbacks.shouldHoldAtStepEnd?.(timing.stepIndex)) {
          // Clamp at the step end so the next step doesn't start until narration finishes
          this.currentTime = timing.endTime;
          shouldHold = true;
        }
      }
    }

    if (
      this.currentTime >= this.compiled.totalDuration &&
      !this.lessonCompleted
    ) {
      this.lessonCompleted = true;
      this.callbacks.onLessonComplete?.(lesson);
    }

    return shouldHold;
  }

  private emitFrame() {
    this.callbacks.onFrame(this.getState());
  }

  private scheduleNext() {
    this.rafId = requestAnimationFrame((now) => {
      if (!this.isPlaying || this.holdingForGate) return;
      const dt = Math.min(80, Math.max(0, now - this.lastTick));
      this.lastTick = now;

      const nextTime = this.currentTime + dt * this.speed;
      if (nextTime >= this.compiled.totalDuration) {
        this.currentTime = this.compiled.totalDuration;
        this.isPlaying = false;
        this.rafId = null;
        this.checkStepLifecycle();
        this.emitFrame();
        return;
      }

      this.currentTime = nextTime;
      const hold = this.checkStepLifecycle();
      this.emitFrame();

      if (hold) {
        this.holdingForGate = true;
        this.rafId = null;
        return;
      }

      this.scheduleNext();
    });
  }
}
