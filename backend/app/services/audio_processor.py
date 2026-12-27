import logging
import shutil
from pathlib import Path

logger = logging.getLogger("pdf2audio.audio")


def merge_mp3_chunks(chunk_paths: list[Path], output_path: Path) -> float | None:
    """
    Merge MP3 chunk files into a single audiobook MP3 and return duration in seconds.
    Uses Pydub/FFmpeg when available; falls back to direct MP3 frame concatenation if FFmpeg is absent.
    """
    if not chunk_paths:
        raise ValueError("No audio chunks to merge.")

    output_path.parent.mkdir(parents=True, exist_ok=True)

    ffmpeg_available = shutil.which("ffmpeg") is not None
    if ffmpeg_available:
        try:
            from pydub import AudioSegment

            combined = AudioSegment.empty()
            pause = AudioSegment.silent(duration=350)
            for idx, chunk in enumerate(chunk_paths):
                segment = AudioSegment.from_mp3(str(chunk))
                combined += segment
                if idx < len(chunk_paths) - 1:
                    combined += pause
            combined.export(str(output_path), format="mp3", bitrate="128k")
            return round(len(combined) / 1000.0, 2)
        except Exception as exc:
            logger.warning("Pydub/FFmpeg merge failed, falling back to binary concat: %s", exc)

    # Fallback: concatenate MP3 byte streams directly (works for uniform Edge TTS MP3 chunks)
    with output_path.open("wb") as out_f:
        for chunk in chunk_paths:
            out_f.write(chunk.read_bytes())

    # Estimate duration from file size at ~48kbps if FFmpeg/mutagen unavailable
    size_bytes = output_path.stat().st_size
    estimated_seconds = round((size_bytes * 8) / 48000.0, 2)
    return estimated_seconds
