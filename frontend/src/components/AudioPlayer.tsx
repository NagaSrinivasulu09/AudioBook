import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlignLeft,
  Download,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { apiFetch, getAudioStreamUrl } from "@/lib/api";
import { formatDuration } from "@/lib/utils";
import type { DocumentDetail, DocumentSummary } from "@/types/api";
import { LyricsReader } from "@/components/LyricsReader";
import { Button } from "@/components/ui/Button";

interface AudioPlayerProps {
  document: DocumentSummary | null;
  onClose?: () => void;
  onProgressSaved?: (docId: string, position: number, rate: number) => void;
  onTimeUpdate?: (currentTime: number, duration: number, isPlaying: boolean) => void;
  seekRequest?: { time: number; seq: number } | null;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

export function AudioPlayer({
  document: doc,
  onClose,
  onProgressSaved,
  onTimeUpdate,
  seekRequest,
}: AudioPlayerProps) {
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const [playbackRate, setPlaybackRate] = React.useState(1);
  const [isMuted, setIsMuted] = React.useState(false);
  const [showReader, setShowReader] = React.useState(false);
  const lastSavedRef = React.useRef<number>(0);

  const { data: detailDoc, isLoading: loadingText } = useQuery<DocumentDetail>({
    queryKey: ["document", doc?.id],
    queryFn: () => apiFetch<DocumentDetail>(`/documents/${doc?.id}`),
    enabled: Boolean(doc?.id) && showReader,
  });

  const saveProgress = React.useCallback(
    async (position: number, rate: number, completed = false) => {
      if (!doc) return;
      try {
        await apiFetch(`/documents/${doc.id}/progress`, {
          method: "PUT",
          body: JSON.stringify({
            position_seconds: Math.max(0, position),
            playback_rate: rate,
            completed,
          }),
        });
        onProgressSaved?.(doc.id, position, rate);
      } catch {
        // non-blocking progress save
      }
    },
    [doc, onProgressSaved],
  );

  // Restore saved position and playback rate when document changes
  React.useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !doc) return;

    const savedPos = doc.listening_progress?.position_seconds ?? 0;
    const savedRate = doc.listening_progress?.playback_rate ?? 1;
    setPlaybackRate(savedRate);
    setCurrentTime(savedPos);
    setDuration(doc.duration_seconds ?? 0);
    setIsPlaying(false);

    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      if (savedPos > 0 && savedPos < (audio.duration || Infinity)) {
        audio.currentTime = savedPos;
      }
      audio.playbackRate = savedRate;
    };

    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    return () => {
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
    };
  }, [doc?.id]);

  React.useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !seekRequest) return;
    const clamped = Math.max(0, Math.min(duration || audio.duration || seekRequest.time, seekRequest.time));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
    onTimeUpdate?.(clamped, duration || audio.duration || 0, isPlaying);
  }, [seekRequest?.seq]);

  if (!doc) return null;

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      await saveProgress(audio.currentTime, playbackRate);
    } else {
      await audio.play();
      setIsPlaying(true);
    }
  };

  const seekBy = (delta: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const target = Math.max(0, Math.min(duration || audio.duration || 0, audio.currentTime + delta));
    audio.currentTime = target;
    setCurrentTime(target);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const target = Number(e.target.value);
    audio.currentTime = target;
    setCurrentTime(target);
  };

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    setPlaybackRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
    void saveProgress(currentTime, next);
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    audioRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const seekTo = (target: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(duration || audio.duration || target, target));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
    onTimeUpdate?.(clamped, duration || audio.duration || 0, isPlaying);
  };

  const extractedText = detailDoc?.extracted_text ?? (doc as DocumentDetail).extracted_text;

  return (
    <>
      {showReader && (
        <div className="fixed inset-x-0 bottom-[76px] top-0 z-50 flex flex-col bg-[#181512] p-4 sm:p-6">
          <div className="mx-auto flex h-full w-full max-w-4xl flex-col">
            {loadingText && !extractedText ? (
              <div className="flex flex-1 items-center justify-center text-sm text-white/70">
                Loading reading view…
              </div>
            ) : extractedText ? (
              <LyricsReader
                text={extractedText}
                currentTime={currentTime}
                duration={duration}
                isPlaying={isPlaying}
                isPartial={doc.status !== "ready"}
                progressPercent={doc.progress_percent}
                onSeek={seekTo}
                onClose={() => setShowReader(false)}
                fillHeight
              />
            ) : (
              <div className="flex flex-1 items-center justify-center text-sm text-white/70">
                Text is not available yet.
              </div>
            )}
          </div>
        </div>
      )}

      <div
        role="region"
        aria-label="Audiobook player"
        className="fixed inset-x-0 bottom-0 z-[60] border-t border-border bg-surface/95 backdrop-blur-md shadow-player"
      >
      <audio
        ref={audioRef}
        src={getAudioStreamUrl(doc.id)}
        preload="metadata"
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          const d = Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0
            ? e.currentTarget.duration
            : duration;
          setCurrentTime(t);
          onTimeUpdate?.(t, d, true);
          const now = Date.now();
          if (now - lastSavedRef.current > 5000) {
            lastSavedRef.current = now;
            void saveProgress(t, playbackRate);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          onTimeUpdate?.(duration, duration, false);
          void saveProgress(duration, playbackRate, true);
        }}
      />

      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-6 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center justify-between gap-3 sm:max-w-xs">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{doc.title}</p>
            <p className="truncate text-xs text-ink-muted">
              {doc.tts_voice}
              {doc.status !== "ready" ? ` · Generating ${doc.progress_percent}%` : ""}
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close player"
              className="rounded p-1 text-ink-muted hover:bg-surface-warm hover:text-ink sm:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-1.5">
          <div className="flex items-center justify-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => seekBy(-15)}
              aria-label="Rewind 15 seconds"
              title="Rewind 15s"
            >
              <RotateCcw className="h-4 w-4" />
            </Button>

            <Button
              variant="primary"
              size="icon"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="h-10 w-10 rounded-full"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4 translate-x-0.5" />
              )}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => seekBy(15)}
              aria-label="Forward 15 seconds"
              title="Forward 15s"
            >
              <RotateCw className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex items-center gap-2.5 text-xs tabular-nums text-ink-muted">
            <span className="w-10 text-right">{formatDuration(currentTime)}</span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.5}
              value={Math.min(currentTime, duration || 100)}
              onChange={handleSeek}
              aria-label="Seek audio position"
              className="h-1.5 flex-1 cursor-pointer accent-accent"
            />
            <span className="w-10">{formatDuration(duration)}</span>
          </div>
        </div>

        <div className="hidden items-center gap-2 sm:flex">
          <Button
            variant="secondary"
            size="sm"
            onClick={cycleSpeed}
            aria-label="Change playback speed"
            className="w-14 tabular-nums"
          >
            {playbackRate}x
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleMute}
            aria-label={isMuted ? "Unmute" : "Mute"}
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </Button>
          <Button
            variant={showReader ? "secondary" : "ghost"}
            size="icon"
            onClick={() => setShowReader((v) => !v)}
            aria-label={showReader ? "Close reading screen" : "Open reading screen"}
            title={showReader ? "Close reading screen" : "Open reading screen"}
            className={showReader ? "bg-accent/15 text-accent" : ""}
          >
            <AlignLeft className="h-4 w-4" />
          </Button>
          <a
            href={getAudioStreamUrl(doc.id, true)}
            download
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-ink-muted hover:bg-surface-warm hover:text-ink"
            aria-label="Download MP3"
            title="Download MP3"
          >
            <Download className="h-4 w-4" />
          </a>
          {onClose && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close player"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
      </div>
    </>
  );
}
