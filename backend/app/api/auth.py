import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_current_user, require_csrf
from app.core.rate_limit import rate_limit
from app.core.security import (
    create_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.db.session import get_db
from app.models.user import (
    EmailVerificationToken,
    PasswordResetToken,
    RefreshToken,
    User,
)
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    ResendVerificationRequest,
    ResetPasswordRequest,
    SignupRequest,
    UserResponse,
    VerifyEmailRequest,
)
from app.services.email import get_email_service

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_auth_cookies(
    response: Response,
    access_token: str,
    refresh_token: str,
    remember_me: bool,
) -> None:
    settings = get_settings()
    refresh_days = (
        settings.REFRESH_TOKEN_REMEMBER_DAYS if remember_me else settings.REFRESH_TOKEN_EXPIRE_DAYS
    )
    csrf_token = generate_opaque_token(24)

    response.set_cookie(
        key=settings.ACCESS_COOKIE_NAME,
        value=access_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )
    response.set_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=refresh_days * 86400,
        path="/api/v1/auth",
    )
    # Non-HttpOnly CSRF cookie read by frontend and echoed in X-CSRF-Token header
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=refresh_days * 86400,
        path="/",
    )


def _clear_auth_cookies(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(settings.ACCESS_COOKIE_NAME, path="/")
    response.delete_cookie(settings.REFRESH_COOKIE_NAME, path="/api/v1/auth")
    response.delete_cookie(settings.CSRF_COOKIE_NAME, path="/")


def _issue_session(
    db: Session,
    response: Response,
    user: User,
    remember_me: bool = False,
    family_id: str | None = None,
) -> None:
    settings = get_settings()
    access_token = create_access_token(user.id, {"email": user.email})
    raw_refresh = generate_opaque_token(32)
    refresh_days = (
        settings.REFRESH_TOKEN_REMEMBER_DAYS if remember_me else settings.REFRESH_TOKEN_EXPIRE_DAYS
    )
    rt = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(raw_refresh),
        family_id=family_id or str(uuid.uuid4()),
        remember_me=remember_me,
        expires_at=datetime.now(timezone.utc) + timedelta(days=refresh_days),
    )
    db.add(rt)
    db.commit()
    _set_auth_cookies(response, access_token, raw_refresh, remember_me)


def _create_verification_token(db: Session, user: User) -> str:
    settings = get_settings()
    raw_token = generate_opaque_token(32)
    record = EmailVerificationToken(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        expires_at=datetime.now(timezone.utc)
        + timedelta(hours=settings.EMAIL_VERIFY_TOKEN_EXPIRE_HOURS),
    )
    db.add(record)
    db.commit()
    return raw_token


@router.post(
    "/signup",
    response_model=MessageResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("auth_signup", max_requests=5, window_seconds=60))],
)
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> MessageResponse:
    settings = get_settings()
    email_norm = payload.email.lower().strip()
    existing = db.scalar(select(User).where(User.email == email_norm))

    if existing:
        # Anti-user-enumeration: return generic success message without revealing account existence
        return MessageResponse(
            message="If this email is not already registered, we have sent a verification link."
        )

    user = User(
        full_name=payload.full_name,
        email=email_norm,
        password_hash=hash_password(payload.password),
        is_verified=False,
        accepted_terms_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    raw_token = _create_verification_token(db, user)
    get_email_service().send_verification_email(user.email, user.full_name, raw_token)

    return MessageResponse(
        message="Account created. Please check your email to verify your address.",
        dev_token=raw_token if settings.ENVIRONMENT in ("development", "test") else None,
    )


@router.post(
    "/login",
    response_model=UserResponse,
    dependencies=[Depends(rate_limit("auth_login", max_requests=10, window_seconds=60))],
)
def login(
    payload: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> UserResponse:
    email_norm = payload.email.lower().strip()
    user = db.scalar(select(User).where(User.email == email_norm))

    # Constant-shape error message to prevent user enumeration
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    _issue_session(db, response, user, remember_me=payload.remember_me)
    return UserResponse.model_validate(user)


@router.post(
    "/refresh",
    response_model=UserResponse,
    dependencies=[Depends(rate_limit("auth_refresh", max_requests=20, window_seconds=60))],
)
def refresh_session(
    response: Response,
    db: Session = Depends(get_db),
    refresh_cookie: str | None = Cookie(default=None, alias="pdf2audio_refresh"),
) -> UserResponse:
    if not refresh_cookie:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token missing.",
        )

    token_hash = hash_token(refresh_cookie)
    record = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
    now = datetime.now(timezone.utc)

    if not record:
        _clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token.",
        )

    # Reuse detection: if a revoked token is presented again, revoke the entire token family
    if record.revoked_at is not None:
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.family_id == record.family_id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        db.commit()
        _clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token reuse detected. Please log in again.",
        )

    expires_at = record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        record.revoked_at = now
        db.commit()
        _clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token expired.",
        )

    user = db.get(User, record.user_id)
    if not user or not user.is_active:
        _clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive.",
        )

    # Rotate refresh token
    settings = get_settings()
    new_raw = generate_opaque_token(32)
    new_hash = hash_token(new_raw)
    refresh_days = (
        settings.REFRESH_TOKEN_REMEMBER_DAYS
        if record.remember_me
        else settings.REFRESH_TOKEN_EXPIRE_DAYS
    )
    record.revoked_at = now
    record.replaced_by_hash = new_hash

    new_record = RefreshToken(
        user_id=user.id,
        token_hash=new_hash,
        family_id=record.family_id,
        remember_me=record.remember_me,
        expires_at=now + timedelta(days=refresh_days),
    )
    db.add(new_record)
    db.commit()

    access_token = create_access_token(user.id, {"email": user.email})
    _set_auth_cookies(response, access_token, new_raw, record.remember_me)
    return UserResponse.model_validate(user)


@router.post("/logout", response_model=MessageResponse, dependencies=[Depends(require_csrf)])
def logout(
    response: Response,
    db: Session = Depends(get_db),
    refresh_cookie: str | None = Cookie(default=None, alias="pdf2audio_refresh"),
) -> MessageResponse:
    if refresh_cookie:
        token_hash = hash_token(refresh_cookie)
        record = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
        if record and record.revoked_at is None:
            record.revoked_at = datetime.now(timezone.utc)
            db.commit()

    _clear_auth_cookies(response)
    return MessageResponse(message="Logged out successfully.")


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)


@router.post(
    "/verify-email",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit("auth_verify", max_requests=10, window_seconds=60))],
)
def verify_email(payload: VerifyEmailRequest, db: Session = Depends(get_db)) -> MessageResponse:
    token_hash = hash_token(payload.token)
    record = db.scalar(
        select(EmailVerificationToken).where(EmailVerificationToken.token_hash == token_hash)
    )
    now = datetime.now(timezone.utc)

    if not record or record.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification link is invalid or has already been used.",
        )

    expires_at = record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification link has expired. Please request a new one.",
        )

    user = db.get(User, record.user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid token.")

    user.is_verified = True
    record.used_at = now
    db.commit()
    return MessageResponse(message="Email verified successfully. You can now log in.")


@router.post(
    "/resend-verification",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit("auth_resend_verify", max_requests=5, window_seconds=60))],
)
def resend_verification(
    payload: ResendVerificationRequest, db: Session = Depends(get_db)
) -> MessageResponse:
    settings = get_settings()
    email_norm = payload.email.lower().strip()
    user = db.scalar(select(User).where(User.email == email_norm))
    dev_token = None
    if user and not user.is_verified:
        raw_token = _create_verification_token(db, user)
        get_email_service().send_verification_email(user.email, user.full_name, raw_token)
        if settings.ENVIRONMENT in ("development", "test"):
            dev_token = raw_token

    # Anti-user-enumeration: always return generic 200
    return MessageResponse(
        message="If an unverified account exists for that email, a new verification link has been sent.",
        dev_token=dev_token,
    )


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit("auth_forgot", max_requests=5, window_seconds=60))],
)
def forgot_password(
    payload: ForgotPasswordRequest, db: Session = Depends(get_db)
) -> MessageResponse:
    settings = get_settings()
    email_norm = payload.email.lower().strip()
    user = db.scalar(select(User).where(User.email == email_norm))
    dev_token = None
    if user and user.is_active:
        raw_token = generate_opaque_token(32)
        record = PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=datetime.now(timezone.utc)
            + timedelta(minutes=settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES),
        )
        db.add(record)
        db.commit()
        get_email_service().send_password_reset_email(user.email, user.full_name, raw_token)
        if settings.ENVIRONMENT in ("development", "test"):
            dev_token = raw_token

    return MessageResponse(
        message="If an account exists for that email, a password reset link has been sent.",
        dev_token=dev_token,
    )


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit("auth_reset", max_requests=5, window_seconds=60))],
)
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)) -> MessageResponse:
    token_hash = hash_token(payload.token)
    record = db.scalar(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
    )
    now = datetime.now(timezone.utc)

    if not record or record.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password reset link is invalid or has already been used.",
        )

    expires_at = record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password reset link has expired. Please request a new one.",
        )

    user = db.get(User, record.user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid token.")

    user.password_hash = hash_password(payload.new_password)
    record.used_at = now

    # Revoke all active refresh tokens on password reset
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    db.commit()
    return MessageResponse(message="Password updated successfully. You can now log in.")
