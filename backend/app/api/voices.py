from fastapi import APIRouter

from app.schemas.document import VoiceOption
from app.services.tts.registry import list_all_voices

router = APIRouter(prefix="/voices", tags=["voices"])


@router.get("", response_model=list[VoiceOption])
def get_voices() -> list[VoiceOption]:
    return [
        VoiceOption(
            id=v.id,
            name=v.name,
            locale=v.locale,
            gender=v.gender,
            provider=v.provider,
        )
        for v in list_all_voices()
    ]
