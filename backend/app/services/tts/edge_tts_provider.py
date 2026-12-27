from pathlib import Path
import edge_tts

from app.services.tts.base import TTSProvider, VoiceInfo


DEFAULT_EDGE_VOICES: list[VoiceInfo] = [
    VoiceInfo(
        id="en-US-AriaNeural",
        name="Aria (US English, Warm & Natural)",
        locale="en-US",
        gender="Female",
        provider="edge",
    ),
    VoiceInfo(
        id="en-US-GuyNeural",
        name="Guy (US English, Clear & Steady)",
        locale="en-US",
        gender="Male",
        provider="edge",
    ),
    VoiceInfo(
        id="en-US-JennyNeural",
        name="Jenny (US English, Conversational)",
        locale="en-US",
        gender="Female",
        provider="edge",
    ),
    VoiceInfo(
        id="en-GB-SoniaNeural",
        name="Sonia (UK English, Crisp)",
        locale="en-GB",
        gender="Female",
        provider="edge",
    ),
    VoiceInfo(
        id="en-GB-RyanNeural",
        name="Ryan (UK English, Narrative)",
        locale="en-GB",
        gender="Male",
        provider="edge",
    ),
    VoiceInfo(
        id="en-AU-NatashaNeural",
        name="Natasha (Australian English)",
        locale="en-AU",
        gender="Female",
        provider="edge",
    ),
]


class EdgeTTSProvider(TTSProvider):
    provider_name = "edge"

    def list_voices(self) -> list[VoiceInfo]:
        return DEFAULT_EDGE_VOICES

    async def synthesize_to_file(self, text: str, voice_id: str, output_path: Path) -> Path:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        communicate = edge_tts.Communicate(text=text, voice=voice_id)
        await communicate.save(str(output_path))
        return output_path
