from abc import ABC, abstractmethod
from pathlib import Path
from typing import BinaryIO

from app.core.config import get_settings


class StorageService(ABC):
    """Provider-independent object storage interface."""

    @abstractmethod
    def save_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        ...

    @abstractmethod
    def save_file(self, key: str, file_path: Path, content_type: str = "application/octet-stream") -> str:
        ...

    @abstractmethod
    def read_bytes(self, key: str) -> bytes:
        ...

    @abstractmethod
    def get_local_path(self, key: str) -> Path | None:
        ...

    @abstractmethod
    def delete(self, key: str) -> None:
        ...


class LocalStorageService(StorageService):
    def __init__(self, root: str | Path) -> None:
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _resolve(self, key: str) -> Path:
        clean_key = key.lstrip("/").replace("..", "")
        target = (self.root / clean_key).resolve()
        if not str(target).startswith(str(self.root)):
            raise ValueError("Invalid storage key")
        target.parent.mkdir(parents=True, exist_ok=True)
        return target

    def save_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        target = self._resolve(key)
        target.write_bytes(data)
        return key

    def save_file(self, key: str, file_path: Path, content_type: str = "application/octet-stream") -> str:
        target = self._resolve(key)
        target.write_bytes(file_path.read_bytes())
        return key

    def read_bytes(self, key: str) -> bytes:
        return self._resolve(key).read_bytes()

    def get_local_path(self, key: str) -> Path | None:
        path = self._resolve(key)
        return path if path.exists() else None

    def delete(self, key: str) -> None:
        target = self._resolve(key)
        if target.exists():
            target.unlink()


class S3StorageService(StorageService):
    def __init__(self) -> None:
        import boto3

        settings = get_settings()
        self.bucket = settings.S3_BUCKET
        self.client = boto3.client(
            "s3",
            region_name=settings.S3_REGION,
            endpoint_url=settings.S3_ENDPOINT_URL or None,
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
        )

    def save_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type)
        return key

    def save_file(self, key: str, file_path: Path, content_type: str = "application/octet-stream") -> str:
        with file_path.open("rb") as f:
            self.client.upload_fileobj(f, self.bucket, key, ExtraArgs={"ContentType": content_type})
        return key

    def read_bytes(self, key: str) -> bytes:
        obj = self.client.get_object(Bucket=self.bucket, Key=key)
        return obj["Body"].read()

    def get_local_path(self, key: str) -> Path | None:
        return None

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)


def get_storage_service() -> StorageService:
    settings = get_settings()
    if settings.STORAGE_BACKEND == "s3":
        return S3StorageService()
    return LocalStorageService(settings.LOCAL_STORAGE_PATH)
