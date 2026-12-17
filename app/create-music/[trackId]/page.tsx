import { Suspense } from "react";
import { MusicifyStudio } from "@/components/MusicifyStudio";

async function TrackStudioLoader({
  params,
}: {
  params: Promise<{ trackId: string }>;
}) {
  const { trackId } = await params;
  return <MusicifyStudio trackId={trackId} />;
}

export default function CreateMusicTrackPage({
  params,
}: {
  params: Promise<{ trackId: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-page)]" />}>
      <TrackStudioLoader params={params} />
    </Suspense>
  );
}
