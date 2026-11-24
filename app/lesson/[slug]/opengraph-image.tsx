import { ImageResponse } from "next/og";
import { fetchPublicSharedLesson } from "@/lib/blackboard/publicLessons";

export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

interface Props {
  params: Promise<{ slug: string }>;
}

export default async function OpenGraphImage({ params }: Props) {
  const { slug } = await params;
  const shared = await fetchPublicSharedLesson(slug);

  const title = shared?.lesson.title || "Interactive AI Math Blackboard";
  const stepCount = shared?.lesson.steps.length ?? 0;
  const hasVoice = Boolean(shared?.audioUrl);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#000000",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          color: "#ffffff",
          fontFamily: "sans-serif",
          border: "1px solid #27272a",
        }}
      >
        {/* Top brand row */}
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <svg width="46" height="46" viewBox="0 0 38 38" fill="none">
            <path d="M6 32L27 11" stroke="#ef4444" strokeWidth="5.2" strokeLinecap="round" />
            <path d="M19.6 13.6L24.4 18.4" stroke="#000000" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M12 6.5V13.5M8.5 10H15.5" stroke="#ef4444" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M26 23H33" stroke="#ef4444" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M22.2 3.7L25.8 7.3M25.8 3.7L22.2 7.3" stroke="#ef4444" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
          <span
            style={{
              fontSize: 34,
              fontWeight: 700,
              letterSpacing: "0.1em",
              color: "#ffffff",
            }}
          >
            BLAQBRD
          </span>
        </div>

        {/* Center lesson title */}
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: 58,
              fontWeight: 700,
              lineHeight: 1.15,
              color: "#f8fafc",
              maxWidth: "1040px",
              overflow: "hidden",
            }}
          >
            {title.length > 72 ? `${title.slice(0, 70)}…` : title}
          </div>
          <div style={{ fontSize: 26, color: "#a1a1aa" }}>
            {stepCount > 0
              ? `${stepCount}-step chalk blackboard replay${hasVoice ? " with AI voice" : ""}`
              : "Your AI math teacher on an infinite blackboard"}
          </div>
        </div>

        {/* Bottom CTA pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              background: "#ffffff",
              color: "#000000",
              padding: "14px 28px",
              borderRadius: "999px",
              fontSize: 24,
              fontWeight: 700,
            }}
          >
            <span>▶</span>
            <span>Watch interactive replay</span>
          </div>
          <span style={{ fontSize: 22, color: "#71717a" }}>
            blaqbrd-ai.vercel.app
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
