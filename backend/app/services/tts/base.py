from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class VoiceInfo:
    id: str
    name: str
    locale: str
    gender: str
    provider: str


def split_text_into_chunks(text: str, max_chars: int = 2500) -> list[str]:
    """Split text into natural sentence/paragraph-aligned chunks for TTS synthesis."""
    if not text.strip():
        return []

    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    chunks: list[str] = []
    current = ""

    for para in paragraphs:
        if len(current) + len(para) + 2 <= max_chars:
            current = f"{current}\n\n{para}".strip() if current else para
            continue

        if current:
            chunks.append(current)
            current = ""

        if len(para) <= max_chars:
            current = para
        else:
            # Split long paragraph by sentence boundaries
            import re

            sentences = re.split(r"(?<=[.!?])\s+", para)
            for sentence in sentences:
                if len(current) + len(sentence) + 1 <= max_chars:
                    current = f"{current} {sentence}".strip() if current else sentence
                else:
                    if current:
                        chunks.append(current)
                    if len(sentence) <= max_chars:
                        current = sentence
                    else:
                        # Hard-wrap ultra-long sentence
                        for i in range(0, len(sentence), max_chars):
                            chunks.append(sentence[i : i + max_chars])
                        current = ""

    if current:
        chunks.append(current)

    return chunks


class TTSProvider(ABC):
    """Provider-independent Text-to-Speech interface."""

    provider_name: str

    @abstractmethod
    def list_voices(self) -> list[VoiceInfo]:
        ...

    @abstractmethod
    async def synthesize_to_file(self, text: str, voice_id: str, output_path: Path) -> Path:
        ...
