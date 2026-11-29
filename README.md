# blaqbrd

**A live 1-on-1 AI math tutor that teaches out loud while handwriting step-by-step solutions stroke-by-stroke on an infinite blackboard — powered by Gemini Live.**

Live Demo: **[blaqbrd-ai.vercel.app](https://blaqbrd-ai.vercel.app)**

---

## Why blaqbrd?

Videos from **Khan Academy** and **The Organic Chemistry Tutor** make math click because of the blackboard experience: a calm teacher walking through every single sign and operation out loud while handwriting each step on a clean black board.

When you're stuck on **your own specific homework problem, class worksheet, or past exam question**, there's no video for that exact problem—and standard AI chatbots just dump static walls of text. **blaqbrd** brings that live, visual 1-on-1 blackboard experience to *any* math problem on demand.

---

## Key Features

- **Live Voice + Stroke-by-Stroke Chalk Sync:** Ask any math question by typing, speaking, or uploading a photo. The tutor speaks naturally in real time while handwriting equations, stacked fractions, matrices, graphs, triangles, unit circles, number lines, red cancellation slashes, and red-boxed final answers.
- **Homework Photo & Diagram Vision:** Upload photos of typed problems, handwritten work, or geometry diagrams—blaqbrd reads the diagram and walks through the solution step by step.
- **Raise Hand & Circle-to-Ask:** Raise your hand to politely pause the teacher, or **circle anything right on the blackboard** and ask about it—blaqbrd sees your annotation and explains that exact step.
- **Active Practice Mode:** Request a practice problem to get interactive multiple-choice questions with realistic mistake diagnosis and targeted board hints instead of instant spoilers.
- **Replayable Saved Lessons & Notebooks:** Live lessons are automatically recorded with the real Gemini voice and synced stroke timeline so you can scrub, replay, and organize lessons into study notebooks.

---

## Architecture

blaqbrd uses a **hybrid two-brain architecture** combining structured pre-verified math planning with real-time bidirectional live voice:

```mermaid
flowchart LR
  U["Student (Text / Voice / Homework Photo)"] --> P["/api/plan-lesson\ngemini-3.8-flash\n(fallback: 2.5-flash / 2.5-pro)"]
  T["Standard Class Templates\n(lessonTemplates.ts)"] --> P
  P --> S["Deterministic Sanitizers\n(blueprint.ts)"]
  S --> L["Gemini Live Session\n(gemini-3.8-live via /api/live-token)"]
  L -- "show_planned_step()" --> E["Semantic Layout & Glyph Engine\n(layoutEngine.ts + glyphs.ts)"]
  E --> B["Excalidraw Pure-Black Canvas\n(liveBoardStreamer.ts)"]
  L -- "24 kHz PCM Audio" --> A["Web Audio Player & Recorder\n(liveAudio.ts)"]
```

- **Verified Lesson Planner (`app/api/plan-lesson/route.ts`):** Uses `gemini-3.8-flash` (`ThinkingLevel.LOW` for text, `ThinkingLevel.MEDIUM` for photos, with automatic fallback to `gemini-2.5-flash` / `gemini-2.5-pro`) guided by a **4-Stage Gold-Standard Class Template** (*Frame & Givens → Strategy/Rule → Play-by-Play Operation → Result → Box & Check*).
- **Deterministic Visual Sanitizers (`lib/blackboard/blueprint.ts`):** Enforces opposite signs on `stackedCancel` blocks, deduplicates final red-boxed answers, unwraps LaTeX (`\text{}`, nested `\frac{}{}`, `\sqrt{}`), splits multi-line `\quad` equations vertically, and keeps main derivations in crisp white chalk while reserving cyan/yellow for side formulas and scratchpad notes.
- **Live Voice Engine (`lib/blackboard/liveTutor.ts`):** Connects to `gemini-3.8-live` over WebSockets with ephemeral tokens, synchronizing `show_planned_step` tool calls with real-time 24 kHz audio playback, a 700ms deterministic stall auto-advance guard, and active-block preservation on barge-in interrupts.
- **Synced Offline Replays (`lib/blackboard/liveAudio.ts` & `lessonAudioStore.ts`):** Uses a silent `ConstantSourceNode` keep-alive carrier on `MediaStreamAudioDestinationNode` and lazy recording start so saved `.webm` audio stays locked in sync with chalk strokes.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- **AI:** Google Gemini API (`@google/genai`) — `gemini-3.8-live`, `gemini-3.8-flash`, `gemini-2.5-pro`, `gemini-2.5-flash`
- **Canvas & Drawing:** Excalidraw (`@excalidraw/excalidraw`) + custom stroke/glyph & semantic layout engine
- **Audio:** Web Audio API (`AudioWorklet` 16 kHz PCM mic capture, 24 kHz PCM playback, `MediaRecorder`)
- **Backend & Storage:** Supabase (Auth, Postgres, Storage)
- **Deployment:** Vercel

---

## Project Structure

```text
app/
  api/
    live-token/route.ts       # Ephemeral token minting & quota checks for Gemini Live
    plan-lesson/route.ts      # Verified Lesson Blueprint planner (3.8-flash + 2.5 fallback)
components/
  BlackboardApp.tsx           # Main classroom workspace, controls, replay & notebooks
  ExcalidrawBlackboard.tsx    # Pure-black infinite Excalidraw canvas wrapper
lib/blackboard/
  lessonTemplates.ts          # 4-Stage Class Arc + typed few-shot templates
  blueprint.ts                # MathBlock sanitizers, LaTeX normalizer & sign guards
  liveTutor.ts                # Gemini Live WebSocket controller, tools & stall guard
  liveAudio.ts                # AudioWorklet mic capture & jitter-free 24 kHz playback
  layoutEngine.ts             # Semantic multi-column blackboard layout cursor
  glyphs.ts                   # Handwritten vector stroke generator for math glyphs
  liveBoardStreamer.ts        # Real-time stroke-by-stroke Excalidraw animation streamer
  animationRunner.ts          # Timeline playback & scrubbing engine for saved lessons
```

---

## Getting Started Locally

### 1. Clone & install dependencies

```bash
git clone <your-repo-url>
cd blaqbrd
npm install
```

### 2. Configure environment variables

Create a `.env.local` file in the project root:

```env
# Required — Google Gemini API key
GOOGLE_GENERATIVE_AI_API_KEY=your_gemini_api_key

# Optional — Supabase (for user accounts, cloud notebooks, and saved lesson audio)
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
```

### 3. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser, allow microphone access (or type / upload a math problem), and start a live lesson.
