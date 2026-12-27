import * as React from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Play } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { AudioPlayer } from "@/components/AudioPlayer";
import { LyricsReader } from "@/components/LyricsReader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { apiFetch, getAudioStreamUrl } from "@/lib/api";
import { formatBytes, formatDuration } from "@/lib/utils";
import type { DocumentDetail } from "@/types/api";

export function DocumentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [playing, setPlaying] = React.useState(false);
  const [readerMode, setReaderMode] = React.useState<"lyrics" | "text">("lyrics");
  const [playbackState, setPlaybackState] = React.useState({
    currentTime: 0,
    duration: 0,
    isPlaying: false,
  });
  const [seekRequest, setSeekRequest] = React.useState<{ time: number; seq: number } | null>(
    null,
  );

  const { data: doc, isLoading, error } = useQuery<DocumentDetail>({
    queryKey: ["document", id],
    queryFn: () => apiFetch<DocumentDetail>(`/documents/${id}`),
    enabled: Boolean(id),
    refetchInterval: (query) => {
      const d = query.state.data;
      if (!d) return false;
      return d.status !== "ready" && d.status !== "failed" ? 2000 : false;
    },
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          to="/library"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to library
        </Link>

        {isLoading && (
          <Card className="h-64 animate-pulse bg-surface-warm/60 p-6" />
        )}

        {error && (
          <Card className="p-6 text-sm text-danger">
            Could not load this document.
          </Card>
        )}

        {doc && (
          <>
            <Card className="p-6 sm:p-8">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={doc.status === "ready" ? "success" : "accent"}>
                      {doc.status}
                    </Badge>
                    {doc.ocr_used && <Badge tone="neutral">OCR applied</Badge>}
                  </div>
                  <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
                    {doc.title}
                  </h1>
                  <p className="text-sm text-ink-muted">
                    {doc.original_filename} · {formatBytes(doc.file_size_bytes)}
                    {doc.page_count ? ` · ${doc.page_count} pages` : ""}
                    {doc.word_count ? ` · ${doc.word_count.toLocaleString()} words` : ""}
                    {doc.duration_seconds
                      ? ` · ${formatDuration(doc.duration_seconds)}`
                      : ""}
                  </p>
                </div>

                {(doc.status === "ready" ||
                  (doc.audio_available && doc.progress_percent >= 25)) && (
                  <div className="flex items-center gap-2">
                    <Button onClick={() => setPlaying(true)}>
                      <Play className="h-4 w-4" />
                      {doc.status !== "ready"
                        ? `Listen (${doc.progress_percent}% ready)`
                        : doc.listening_progress && doc.listening_progress.position_seconds > 5
                          ? `Resume (${formatDuration(doc.listening_progress.position_seconds)})`
                          : "Listen now"}
                    </Button>
                    {doc.status === "ready" && (
                      <a
                        href={getAudioStreamUrl(doc.id, true)}
                        download
                        className="inline-flex h-[42px] items-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-warm"
                      >
                        <Download className="h-4 w-4" />
                        MP3
                      </a>
                    )}
                  </div>
                )}
              </div>

              {doc.status !== "ready" && doc.status !== "failed" && (
                <div className="mt-5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>Generating audiobook in background…</span>
                    <span>{doc.progress_percent}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-warm">
                    <div
                      className="h-full bg-accent transition-all duration-normal"
                      style={{ width: `${doc.progress_percent}%` }}
                    />
                  </div>
                </div>
              )}
            </Card>

            <Card className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted">
                  {readerMode === "lyrics" ? "Read Along" : "Extracted Text"}
                </h2>
                {doc.extracted_text && (
                  <div className="inline-flex rounded-lg border border-border bg-surface-warm p-0.5 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => setReaderMode("lyrics")}
                      className={`rounded-md px-3 py-1 transition-colors ${
                        readerMode === "lyrics"
                          ? "bg-surface text-ink shadow-sm"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      Lyrics View
                    </button>
                    <button
                      type="button"
                      onClick={() => setReaderMode("text")}
                      className={`rounded-md px-3 py-1 transition-colors ${
                        readerMode === "text"
                          ? "bg-surface text-ink shadow-sm"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      Full Text
                    </button>
                  </div>
                )}
              </div>

              {doc.extracted_text ? (
                readerMode === "lyrics" ? (
                  <div className="mt-4">
                    <LyricsReader
                      text={doc.extracted_text}
                      currentTime={
                        playing
                          ? playbackState.currentTime
                          : (doc.listening_progress?.position_seconds ?? 0)
                      }
                      duration={
                        playbackState.duration || (doc.duration_seconds ?? 0)
                      }
                      isPlaying={playbackState.isPlaying}
                      isPartial={doc.status !== "ready"}
                      progressPercent={doc.progress_percent}
                      onSeek={(seconds) => {
                        if (!playing) setPlaying(true);
                        setSeekRequest((prev) => ({
                          time: seconds,
                          seq: (prev?.seq ?? 0) + 1,
                        }));
                      }}
                    />
                  </div>
                ) : (
                  <div className="mt-4 max-h-[520px] overflow-y-auto whitespace-pre-wrap font-serif text-base leading-relaxed text-ink">
                    {doc.extracted_text}
                  </div>
                )
              ) : (
                <p className="mt-4 text-sm text-ink-muted">
                  Text will appear here once extraction completes.
                </p>
              )}
            </Card>
          </>
        )}
      </div>

      {playing && doc && (
        <AudioPlayer
          document={doc}
          seekRequest={seekRequest}
          onTimeUpdate={(currentTime, duration, isPlaying) => {
            setPlaybackState({ currentTime, duration, isPlaying });
          }}
          onClose={() => setPlaying(false)}
          onProgressSaved={() => {
            void queryClient.invalidateQueries({ queryKey: ["document", id] });
          }}
        />
      )}
    </AppShell>
  );
}
