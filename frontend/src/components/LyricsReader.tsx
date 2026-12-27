import * as React from "react";
import { Maximize2, Minimize2, Sparkles } from "lucide-react";

interface LyricsLine {
  text: string;
  startRatio: number;
  endRatio: number;
}

interface LyricsReaderProps {
  text: string;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  isPartial?: boolean;
  progressPercent?: number;
  onSeek?: (seconds: number) => void;
  onClose?: () => void;
  fillHeight?: boolean;
}

function splitIntoLyricsLines(text: string): LyricsLine[] {
  const rawParagraphs = text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const lines: string[] = [];
  for (const para of rawParagraphs) {
    // Split long paragraphs into sentence-sized lines like song lyrics
    const sentences = para.split(/(?<=[.!?])\s+/).filter(Boolean);
    for (const s of sentences) {
      if (s.length <= 140) {
        lines.push(s);
      } else {
        // Wrap very long sentences into ~110-char phrases
        const words = s.split(/\s+/);
        let buf = "";
        for (const w of words) {
          if (buf.length + w.length + 1 > 110 && buf) {
            lines.push(buf);
            buf = w;
          } else {
            buf = buf ? `${buf} ${w}` : w;
          }
        }
        if (buf) lines.push(buf);
      }
    }
  }

  const totalChars = lines.reduce((sum, l) => sum + Math.max(1, l.length), 0) || 1;
  let cursor = 0;
  return lines.map((line) => {
    const startRatio = cursor / totalChars;
    cursor += Math.max(1, line.length);
    const endRatio = cursor / totalChars;
    return { text: line, startRatio, endRatio };
  });
}

export function LyricsReader({
  text,
  currentTime,
  duration,
  isPlaying,
  isPartial = false,
  progressPercent = 100,
  onSeek,
  onClose,
  fillHeight = false,
}: LyricsReaderProps) {
  const [expanded, setExpanded] = React.useState(false);
  const [autoScroll, setAutoScroll] = React.useState(true);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const activeLineRef = React.useRef<HTMLButtonElement | null>(null);

  const lines = React.useMemo(() => splitIntoLyricsLines(text), [text]);

  // When listening to partial audio during synthesis (35%..85%), map audio duration
  // to the synthesized fraction of the text so the highlighted line tracks accurately.
  const synthesizedFraction = isPartial
    ? Math.max(0.05, Math.min(1, (progressPercent - 35) / 50))
    : 1;
  const effectiveFullDuration =
    duration > 0 ? duration / synthesizedFraction : 0;

  const progressRatio =
    effectiveFullDuration > 0
      ? Math.max(0, Math.min(1, currentTime / effectiveFullDuration))
      : 0;

  const activeIndex = React.useMemo(() => {
    if (lines.length === 0) return -1;
    if (currentTime <= 0 && !isPlaying) return 0;
    const idx = lines.findIndex(
      (line) => progressRatio >= line.startRatio && progressRatio <= line.endRatio,
    );
    return idx >= 0 ? idx : lines.length - 1;
  }, [lines, progressRatio, currentTime, isPlaying]);

  React.useEffect(() => {
    if (!autoScroll || !activeLineRef.current) return;
    activeLineRef.current.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, [activeIndex, autoScroll]);

  return (
    <div
      className={
        expanded
          ? "fixed inset-0 z-50 flex flex-col bg-[#181512] text-[#f5efe6]"
          : fillHeight
            ? "relative flex h-full flex-col overflow-hidden rounded-xl bg-[#181512] text-[#f5efe6]"
            : "relative flex flex-col overflow-hidden rounded-xl bg-[#181512] text-[#f5efe6] shadow-lg"
      }
    >
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#e07a5f]" />
          <span className="text-xs font-semibold uppercase tracking-wider text-white/80">
            Live Reading View
          </span>
          {isPartial && (
            <span className="rounded-full bg-[#e07a5f]/20 px-2 py-0.5 text-[11px] font-medium text-[#f2a68d]">
              Generating {progressPercent}%
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoScroll((v) => !v)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              autoScroll
                ? "bg-white/15 text-white"
                : "text-white/60 hover:bg-white/10 hover:text-white"
            }`}
          >
            {autoScroll ? "Auto-scroll on" : "Auto-scroll off"}
          </button>
          {!fillHeight && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? "Exit full screen reader" : "Expand reader"}
              className="rounded-md p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
            >
              {expanded ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white"
            >
              Close
            </button>
          )}
        </div>
      </div>

      <div
        ref={containerRef}
        className={`overflow-y-auto px-6 py-10 sm:px-10 ${
          expanded || fillHeight ? "flex-1 pb-24" : "max-h-[480px]"
        }`}
      >
        <div className="mx-auto max-w-2xl space-y-5">
          {lines.map((line, idx) => {
            const isActive = idx === activeIndex;
            const isPast = idx < activeIndex;
            const targetTime = line.startRatio * effectiveFullDuration;
            const canSeek =
              Boolean(onSeek) &&
              effectiveFullDuration > 0 &&
              targetTime <= (duration || 0);

            return (
              <button
                key={idx}
                ref={isActive ? activeLineRef : undefined}
                type="button"
                disabled={!canSeek}
                onClick={() => {
                  if (canSeek && onSeek) onSeek(targetTime);
                }}
                className={`block w-full text-left font-serif transition-all duration-300 ${
                  isActive
                    ? "scale-[1.01] text-xl font-semibold leading-relaxed text-white sm:text-2xl"
                    : isPast
                      ? "text-lg leading-relaxed text-white/40 hover:text-white/70 sm:text-xl"
                      : "text-lg leading-relaxed text-white/60 hover:text-white/85 sm:text-xl"
                } ${canSeek ? "cursor-pointer" : "cursor-default"}`}
              >
                {line.text}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
