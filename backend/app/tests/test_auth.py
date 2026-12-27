from app.tests.conftest import signup


def test_register_login_me(client):
    headers = signup(client)
    assert client.get("/api/auth/me", headers=headers).json()["email"] == "a@example.com"
    ok = client.post("/api/auth/login", json={"email": "a@example.com", "password": "password123"})
    assert ok.status_code == 200


def test_rejects_duplicates_bad_password_and_no_token(client):
    signup(client)
    again = client.post("/api/auth/register", json={"name": "B", "email": "a@example.com", "password": "password123"})
    assert again.status_code == 409
    assert client.post("/api/auth/login", json={"email": "a@example.com", "password": "nope"}).status_code == 401
    assert client.get("/api/recordings").status_code == 401
    assert client.get("/api/recordings", headers={"Authorization": "Bearer junk"}).status_code == 401
