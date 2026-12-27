import logging
import smtplib
from abc import ABC, abstractmethod
from email.message import EmailMessage

from app.core.config import get_settings

logger = logging.getLogger("pdf2audio.email")


class EmailService(ABC):
    @abstractmethod
    def send_verification_email(self, to_email: str, full_name: str, token: str) -> None:
        ...

    @abstractmethod
    def send_password_reset_email(self, to_email: str, full_name: str, token: str) -> None:
        ...


class ConsoleEmailService(EmailService):
    """Logs email links to stdout/logger for local development."""

    def send_verification_email(self, to_email: str, full_name: str, token: str) -> None:
        settings = get_settings()
        link = f"{settings.FRONTEND_URL}/verify-email?token={token}"
        logger.info("[DEV EMAIL] Verify email for %s (%s): %s", full_name, to_email, link)

    def send_password_reset_email(self, to_email: str, full_name: str, token: str) -> None:
        settings = get_settings()
        link = f"{settings.FRONTEND_URL}/reset-password?token={token}"
        logger.info("[DEV EMAIL] Password reset for %s (%s): %s", full_name, to_email, link)


class SMTPEmailService(EmailService):
    """Sends transactional emails over SMTP."""

    def _send(self, to_email: str, subject: str, body: str) -> None:
        settings = get_settings()
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.EMAIL_FROM
        msg["To"] = to_email
        msg.set_content(body)

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
            server.starttls()
            if settings.SMTP_USER and settings.SMTP_PASSWORD:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)

    def send_verification_email(self, to_email: str, full_name: str, token: str) -> None:
        settings = get_settings()
        link = f"{settings.FRONTEND_URL}/verify-email?token={token}"
        body = (
            f"Hi {full_name},\n\n"
            f"Welcome to PDF2Audio! Please verify your email address by visiting:\n{link}\n\n"
            f"This link expires in {settings.EMAIL_VERIFY_TOKEN_EXPIRE_HOURS} hours.\n"
        )
        self._send(to_email, "Verify your PDF2Audio email", body)

    def send_password_reset_email(self, to_email: str, full_name: str, token: str) -> None:
        settings = get_settings()
        link = f"{settings.FRONTEND_URL}/reset-password?token={token}"
        body = (
            f"Hi {full_name},\n\n"
            f"We received a request to reset your PDF2Audio password. Reset it here:\n{link}\n\n"
            f"This link expires in {settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES} minutes. "
            "If you didn't request this, you can safely ignore this email.\n"
        )
        self._send(to_email, "Reset your PDF2Audio password", body)


def get_email_service() -> EmailService:
    settings = get_settings()
    if settings.EMAIL_BACKEND == "smtp":
        return SMTPEmailService()
    return ConsoleEmailService()
