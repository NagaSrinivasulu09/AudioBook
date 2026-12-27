def test_signup_verify_login_refresh_and_logout(client):
    # 1. Signup
    resp = client.post(
        "/api/v1/auth/signup",
        json={
            "full_name": "Ada Lovelace",
            "email": "ada@example.com",
            "password": "correct horse battery staple",
            "confirm_password": "correct horse battery staple",
            "accept_terms": True,
        },
    )
    assert resp.status_code == 201
    verify_token = resp.json()["dev_token"]
    assert verify_token

    # 2. Anti-enumeration on duplicate signup
    dup = client.post(
        "/api/v1/auth/signup",
        json={
            "full_name": "Ada Lovelace",
            "email": "ada@example.com",
            "password": "correct horse battery staple",
            "confirm_password": "correct horse battery staple",
            "accept_terms": True,
        },
    )
    assert dup.status_code == 201
    assert dup.json().get("dev_token") is None

    # 3. Verify email
    v_resp = client.post("/api/v1/auth/verify-email", json={"token": verify_token})
    assert v_resp.status_code == 200

    # 4. Login
    login_resp = client.post(
        "/api/v1/auth/login",
        json={
            "email": "ada@example.com",
            "password": "correct horse battery staple",
            "remember_me": True,
        },
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["email"] == "ada@example.com"
    assert login_resp.json()["is_verified"] is True
    assert "pdf2audio_access" in client.cookies
    assert "pdf2audio_csrf" in client.cookies

    # 5. Authenticated /me
    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["full_name"] == "Ada Lovelace"

    # 6. Refresh token rotation
    old_refresh = client.cookies.get("pdf2audio_refresh")
    ref = client.post("/api/v1/auth/refresh")
    assert ref.status_code == 200
    new_refresh = client.cookies.get("pdf2audio_refresh")
    assert new_refresh and new_refresh != old_refresh

    # 7. Logout requires CSRF
    bad_logout = client.post("/api/v1/auth/logout")
    assert bad_logout.status_code == 403

    csrf = client.cookies.get("pdf2audio_csrf")
    good_logout = client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf})
    assert good_logout.status_code == 200


def test_forgot_and_reset_password(client):
    client.post(
        "/api/v1/auth/signup",
        json={
            "full_name": "Grace Hopper",
            "email": "grace@example.com",
            "password": "initial-pass-phrase",
            "confirm_password": "initial-pass-phrase",
            "accept_terms": True,
        },
    )

    forgot = client.post("/api/v1/auth/forgot-password", json={"email": "grace@example.com"})
    assert forgot.status_code == 200
    reset_token = forgot.json()["dev_token"]
    assert reset_token

    reset = client.post(
        "/api/v1/auth/reset-password",
        json={
            "token": reset_token,
            "new_password": "updated-pass-phrase",
            "confirm_new_password": "updated-pass-phrase",
        },
    )
    assert reset.status_code == 200

    # Old password fails, new password succeeds
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "grace@example.com", "password": "initial-pass-phrase"},
    )
    assert bad_login.status_code == 401

    good_login = client.post(
        "/api/v1/auth/login",
        json={"email": "grace@example.com", "password": "updated-pass-phrase"},
    )
    assert good_login.status_code == 200
