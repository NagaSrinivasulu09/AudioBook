from app.services.tts.base import TTSProvider, VoiceInfo
from app.services.tts.edge_tts_provider import EdgeTTSProvider

_PROVIDERS: dict[str, TTSProvider] = {
    "edge": EdgeTTSProvider(),
}


def get_tts_provider(provider_name: str = "edge") -> TTSProvider:
    provider = _PROVIDERS.get(provider_name)
    if not provider:
        raise ValueError(f"Unsupported TTS provider: {provider_name}")
    return provider


def list_all_voices() -> list[VoiceInfo]:
    voices: list[VoiceInfo] = []
    for provider in _PROVIDERS.values():
        voices.extend(provider.list_voices())
    return voices
