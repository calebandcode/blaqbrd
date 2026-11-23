"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { BOARD_HEIGHT, BOARD_WIDTH } from "@/lib/blackboard/types";

// Point Excalidraw to our locally hosted Excalifont / Virgil font assets
if (typeof window !== "undefined") {
  (window as unknown as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH =
    "/excalidraw-assets/";
}

interface ExcalidrawBlackboardProps {
  showTools: boolean;
  onApiReady: (api: ExcalidrawImperativeAPI) => void;
  onUserDrawEnd?: () => void;
  onSelectionChange?: (hasSelection: boolean) => void;
  onManualScroll?: () => void;
}

export default function ExcalidrawBlackboard({
  showTools,
  onApiReady,
  onUserDrawEnd,
  onSelectionChange,
  onManualScroll,
}: ExcalidrawBlackboardProps) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const onApiReadyRef = useRef(onApiReady);
  const onUserDrawEndRef = useRef(onUserDrawEnd);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const onManualScrollRef = useRef(onManualScroll);
  const lastHasSelectionRef = useRef(false);

  useEffect(() => {
    onApiReadyRef.current = onApiReady;
  }, [onApiReady]);

  useEffect(() => {
    onUserDrawEndRef.current = onUserDrawEnd;
  }, [onUserDrawEnd]);

  useEffect(() => {
    onSelectionChangeRef.current = onSelectionChange;
  }, [onSelectionChange]);

  useEffect(() => {
    onManualScrollRef.current = onManualScroll;
  }, [onManualScroll]);

  // Compute initial viewport fit once so we pass it via initialData
  // instead of calling api.updateScene() before Excalidraw mounts.
  const initialViewport = useMemo(() => {
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const padX = 48;
    const padY = 148;
    const zoom = Math.max(
      0.35,
      Math.min(
        1.35,
        Math.min((vw - padX * 2) / BOARD_WIDTH, (vh - padY * 2) / BOARD_HEIGHT)
      )
    );
    const scrollX = (vw / zoom - BOARD_WIDTH) / 2;
    const scrollY = (vh / zoom - BOARD_HEIGHT) / 2;
    return { zoom, scrollX, scrollY };
  }, []);

  // Notify parent only AFTER Excalidraw has mounted (avoids setState-before-mount warning)
  useEffect(() => {
    if (!api) return;
    const rafId = requestAnimationFrame(() => {
      onApiReadyRef.current(api);
    });
    return () => cancelAnimationFrame(rafId);
  }, [api]);

  // Lock to Hand (pan/zoom) in view mode when tools are hidden; switch to Pen when Tools are opened
  useEffect(() => {
    if (!api) return;
    if (!showTools) {
      api.setActiveTool({ type: "hand" });
    } else {
      api.setActiveTool({ type: "freedraw" });
    }
  }, [api, showTools]);

  return (
    <div
      onContextMenuCapture={(e) => {
        if (!showTools) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      className={`blaqbrd-excalidraw h-full w-full ${
        showTools ? "blaqbrd-show-tools" : "blaqbrd-hide-chrome"
      }`}
    >
      <Excalidraw
        // theme="light" bypasses Excalidraw's dark-mode invert() filter so chalk
        // hex codes (#f8fafc, #ef4444, #facc15, #38bdf8, #4ade80) render accurately on #000000.
        theme="light"
        viewModeEnabled={!showTools}
        excalidrawAPI={(nextApi) => {
          setApi((prev) => (prev === nextApi ? prev : nextApi));
        }}
        onPointerUpdate={(payload) => {
          if (showTools && payload.button === "up") {
            onUserDrawEndRef.current?.();
          }
        }}
        onScrollChange={() => {
          onManualScrollRef.current?.();
        }}
        onChange={(_elements, appState) => {
          const ids = appState.selectedElementIds ?? {};
          const nextHasSelection = Object.values(ids).some(Boolean);
          if (nextHasSelection !== lastHasSelectionRef.current) {
            lastHasSelectionRef.current = nextHasSelection;
            onSelectionChangeRef.current?.(nextHasSelection);
          }
        }}
        initialData={{
          elements: [],
          appState: {
            viewBackgroundColor: "#000000",
            activeTool: {
              type: "hand",
              customType: null,
              locked: true,
              lastActiveTool: null,
            },
            zoom: { value: initialViewport.zoom as never },
            scrollX: initialViewport.scrollX,
            scrollY: initialViewport.scrollY,
            currentItemStrokeColor: "#f8fafc",
            currentItemBackgroundColor: "transparent",
            currentItemStrokeWidth: 2,
            currentItemRoughness: 0,
            currentItemOpacity: 100,
            currentItemFontFamily: 5, // Excalifont
          },
        }}
        UIOptions={{
          tools: {
            image: false,
          },
          canvasActions: {
            changeViewBackgroundColor: false,
            toggleTheme: false,
            loadScene: false,
            saveToActiveFile: false,
          },
        }}
      />
    </div>
  );
}
