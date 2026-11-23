import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { BoardRect } from "./layoutEngine";
import { BOARD_HEIGHT, BOARD_WIDTH } from "./types";

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Smooth camera controller for Excalidraw's infinite blackboard.
 * Glides scrollX/scrollY to keep new AI strokes comfortably inside the visible
 * safe zone (above the caption & classroom dock) without fighting manual user panning.
 */
export class BlackboardCameraController {
  private rafId: number | null = null;
  private programmaticUntil = 0;

  /** True while the controller is actively gliding (or just finished a frame). */
  public isProgrammaticScroll(): boolean {
    return this.rafId !== null || performance.now() < this.programmaticUntil;
  }

  public cancel() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public glideTo(
    api: ExcalidrawImperativeAPI,
    targetScrollX: number,
    targetScrollY: number,
    targetZoom?: number,
    durationMs = 420
  ) {
    this.cancel();

    const appState = api.getAppState();
    const startX = appState.scrollX;
    const startY = appState.scrollY;
    const startZoom = appState.zoom.value;
    const endZoom = targetZoom ?? startZoom;

    if (
      Math.abs(targetScrollX - startX) < 2 &&
      Math.abs(targetScrollY - startY) < 2 &&
      Math.abs(endZoom - startZoom) < 0.005
    ) {
      return;
    }

    const startTime = performance.now();
    this.programmaticUntil = startTime + durationMs + 140;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = easeOutCubic(t);

      const nextX = startX + (targetScrollX - startX) * eased;
      const nextY = startY + (targetScrollY - startY) * eased;
      const nextZoom = startZoom + (endZoom - startZoom) * eased;

      this.programmaticUntil = performance.now() + 140;
      api.updateScene({
        appState: {
          scrollX: nextX,
          scrollY: nextY,
          zoom: { value: nextZoom as never },
        },
      });

      if (t < 1) {
        this.rafId = requestAnimationFrame(step);
      } else {
        this.rafId = null;
      }
    };

    this.rafId = requestAnimationFrame(step);
  }

  /**
   * Checks if `rect` (in scene coords) falls outside the comfortable visible safe zone.
   * If so, smoothly glides the viewport to frame it with breathing room above the bottom dock.
   */
  public ensureRectVisible(api: ExcalidrawImperativeAPI, rect: BoardRect) {
    const appState = api.getAppState();
    const zoom = appState.zoom.value || 1;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Comfortable safe zone leaving room for top toolbar & bottom caption + dock
    const safeTop = 76;
    const safeBottom = Math.max(260, vh - 215);
    const safeLeft = 48;
    const safeRight = Math.max(300, vw - 48);

    const screenLeft = (rect.x + appState.scrollX) * zoom;
    const screenTop = (rect.y + appState.scrollY) * zoom;
    const screenRight = screenLeft + rect.w * zoom;
    const screenBottom = screenTop + rect.h * zoom;

    let nextScrollX = appState.scrollX;
    let nextScrollY = appState.scrollY;
    let needsMove = false;

    if (screenBottom > safeBottom) {
      // Shift upward with extra 90px look-ahead headroom so upcoming lines stay visible
      const deltaPx = screenBottom - safeBottom + 90;
      nextScrollY -= deltaPx / zoom;
      needsMove = true;
    } else if (screenTop < safeTop) {
      const deltaPx = safeTop - screenTop + 40;
      nextScrollY += deltaPx / zoom;
      needsMove = true;
    }

    if (screenRight > safeRight) {
      const deltaPx = screenRight - safeRight + 60;
      nextScrollX -= deltaPx / zoom;
      needsMove = true;
    } else if (screenLeft < safeLeft) {
      const deltaPx = safeLeft - screenLeft + 60;
      nextScrollX += deltaPx / zoom;
      needsMove = true;
    }

    if (needsMove) {
      this.glideTo(api, nextScrollX, nextScrollY, undefined, 420);
    }
  }

  /** Smoothly fits the default 1200x700 board (or current active bounding box) cleanly into view. */
  public fitBoard(api: ExcalidrawImperativeAPI, activeRect?: BoardRect) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const padX = 48;
    const padY = 152;

    const zoom = Math.max(
      0.35,
      Math.min(
        1.35,
        Math.min((vw - padX * 2) / BOARD_WIDTH, (vh - padY * 2) / BOARD_HEIGHT)
      )
    );

    let scrollX = (vw / zoom - BOARD_WIDTH) / 2;
    let scrollY = (vh / zoom - BOARD_HEIGHT) / 2;

    // If the active writing has grown past the first screen, center vertically around the active area
    if (activeRect && activeRect.y + activeRect.h > BOARD_HEIGHT - 60) {
      const targetBottomSceneY = activeRect.y + activeRect.h + 120;
      const visibleHeightScene = (vh - 210) / zoom;
      scrollY = -(targetBottomSceneY - visibleHeightScene);
      scrollX = (vw / zoom - BOARD_WIDTH) / 2;
    }

    this.glideTo(api, scrollX, scrollY, zoom, 380);
  }
}
