import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import SharedLessonPlayer from "@/components/SharedLessonPlayer";
import { fetchPublicSharedLesson } from "@/lib/blackboard/publicLessons";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const shared = await fetchPublicSharedLesson(slug);

  if (!shared) {
    return {
      title: "Lesson not found — blaqbrd",
      description: "Your AI math teacher on an infinite blackboard.",
    };
  }

  const title = `${shared.lesson.title} — blaqbrd`;
  const description = `Watch this ${shared.lesson.steps.length}-step interactive chalk math replay${
    shared.audioUrl ? " with AI voice" : ""
  } on blaqbrd.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

async function SharedLessonLoader({ params }: PageProps) {
  await connection();
  const { slug } = await params;
  const shared = await fetchPublicSharedLesson(slug);

  if (!shared) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center text-white">
        <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
          404 · Lesson not found
        </p>
        <h1 className="mt-3 font-excalifont text-3xl text-white sm:text-4xl">
          This chalk replay isn&apos;t available
        </h1>
        <p className="mt-2 max-w-md text-sm text-zinc-400">
          The link may have expired or been removed by its creator.
        </p>
        <Link
          href="/"
          className="mt-6 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition hover:bg-zinc-200"
        >
          Open blaqbrd →
        </Link>
      </main>
    );
  }

  return (
    <SharedLessonPlayer lesson={shared.lesson} audioUrl={shared.audioUrl} />
  );
}

export default function SharedLessonPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-black text-zinc-400">
          <span className="font-excalifont text-base">
            Loading chalk replay...
          </span>
        </main>
      }
    >
      <SharedLessonLoader params={params} />
    </Suspense>
  );
}
