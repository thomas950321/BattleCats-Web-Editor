import os
import pytest
from fastapi.testclient import TestClient

# Mock the environment passwords before importing main
os.environ["EDITOR_PASSWORD"] = "test_editor_pwd"
os.environ["ADMIN_PASSWORD"] = "test_admin_pwd"

from bc_editor_web.main import app

client = TestClient(app)

# 修改頁密碼機制暫時註解，測試跳過驗證
# def test_login_auth_fail():
#     # Login with wrong or missing password header should fail with 401
#     response = client.post(
#         "/login",
#         json={
#             "transfer_code": "TEST",
#             "confirmation_code": "0000",
#             "country_code": "tw",
#             "game_version": "15.5.0"
#         },
#         headers={"X-Editor-Password": "wrong_password"}
#     )
#     assert response.status_code == 401
#     assert response.json()["detail"] == "密碼錯誤，拒絕存取"

def test_login_auth_success():
    # Login with correct password header should pass auth (though it might fail on test_data not existing,
    # but the authentication check should succeed first).
    # Since TEST/0000 will try to read local test data, let's see:
    response = client.post(
        "/login",
        json={
            "transfer_code": "TEST",
            "confirmation_code": "0000",
            "country_code": "tw",
            "game_version": "15.5.0"
        },
        headers={"X-Editor-Password": "test_editor_pwd"}
    )
    # The auth itself passed, and we expect 200 or 400 (if test data is missing), but NOT 401.
    assert response.status_code != 401

def test_admin_auth_fail_missing_header():
    response = client.get("/admin/history")
    assert response.status_code == 401
    assert response.json()["detail"] == "密碼錯誤，拒絕存取"

def test_admin_auth_fail_wrong_password():
    from bc_editor_web.main import admin_lockout
    admin_lockout.reset()
    response = client.get("/admin/history", headers={"X-Admin-Password": "wrong"})
    assert response.status_code == 401
    assert "密碼錯誤，拒絕存取" in response.json()["detail"]
    admin_lockout.reset()

def test_admin_auth_lockout_three_failures():
    from bc_editor_web.main import admin_lockout
    admin_lockout.reset()

    # 第 1 次錯誤：401，剩餘 2 次
    r1 = client.get("/admin/history", headers={"X-Admin-Password": "bad1"})
    assert r1.status_code == 401
    assert "1/3" in r1.json()["detail"]
    assert r1.headers.get("X-Admin-Remaining-Attempts") == "2"

    # 第 2 次錯誤：401，剩餘 1 次
    r2 = client.get("/admin/history", headers={"X-Admin-Password": "bad2"})
    assert r2.status_code == 401
    assert "2/3" in r2.json()["detail"]
    assert r2.headers.get("X-Admin-Remaining-Attempts") == "1"

    # 第 3 次錯誤：觸發 429 安全鎖定
    r3 = client.get("/admin/history", headers={"X-Admin-Password": "bad3"})
    assert r3.status_code == 429
    assert "安全鎖定" in r3.json()["detail"]
    assert "Retry-After" in r3.headers

    # 鎖定中即便輸入正確密碼：依然回傳 429
    r4 = client.get("/admin/history", headers={"X-Admin-Password": "test_admin_pwd"})
    assert r4.status_code == 429
    assert "暫時鎖定" in r4.json()["detail"]

    # 測試完畢清理鎖定狀態
    admin_lockout.reset()

def test_admin_auth_success():
    # Mock database get_save_history to avoid DB dependency issues
    from bc_editor_web import database
    original_get_history = database.get_save_history
    database.get_save_history = lambda: []
    try:
        response = client.get("/admin/history", headers={"X-Admin-Password": "test_admin_pwd"})
        assert response.status_code == 200
        assert response.json()["status"] == "success"
    finally:
        database.get_save_history = original_get_history

def test_robots_txt():
    response = client.get("/robots.txt")
    assert response.status_code == 200
    assert "User-agent:" in response.text

def test_sitemap_xml():
    response = client.get("/sitemap.xml")
    assert response.status_code == 200
    assert "<urlset" in response.text

def test_cf_connecting_ip_and_anti_spoofing():
    from bc_editor_web.main import admin_lockout
    admin_lockout.reset()

    # 1. 驗證 CF-Connecting-IP 優先級 (防止攻擊者隨機 X-Forwarded-For 逃逸)
    # 連續在同一個 CF-Connecting-IP 失敗 3 次，即使 X-Forwarded-For 隨機變換，依然必須被鎖定
    client.get("/admin/history", headers={"X-Admin-Password": "bad", "CF-Connecting-IP": "198.51.100.10", "X-Forwarded-For": "1.1.1.1"})
    client.get("/admin/history", headers={"X-Admin-Password": "bad", "CF-Connecting-IP": "198.51.100.10", "X-Forwarded-For": "2.2.2.2"})
    r3 = client.get("/admin/history", headers={"X-Admin-Password": "bad", "CF-Connecting-IP": "198.51.100.10", "X-Forwarded-For": "3.3.3.3"})
    assert r3.status_code == 429
    assert "安全鎖定" in r3.json()["detail"]

    # 另一個 CF-Connecting-IP 訪客不受影響
    r_other = client.get("/admin/history", headers={"X-Admin-Password": "test_admin_pwd", "CF-Connecting-IP": "198.51.100.20"})
    assert r_other.status_code == 200

    admin_lockout.reset()

def test_transplant_rate_limit_and_maintenance(monkeypatch):
    # 測試移植端點在進階功能關閉時能正確拒絕（隔離記憶體，避免寫入正式 Supabase）
    from bc_editor_web import database
    memory_store = {
        "system_settings": {
            "status": "normal",
            "enable_advanced_mod": False,
            "advanced_mod_disabled_message": "進階功能維護中，暫停開放。"
        }
    }
    monkeypatch.setattr(database, "get_site_config", lambda k, default=None: memory_store.get(k, default))
    monkeypatch.setattr(database, "set_site_config", lambda k, v: memory_store.update({k: v}) or True)

    res = client.post(
        "/save/transplant",
        json={
            "source_transfer_code": "SRC123456",
            "source_confirmation_code": "1111",
            "target_transfer_code": "TGT123456",
            "target_confirmation_code": "2222",
            "country_code": "tw",
            "game_version": "15.5.0"
        }
    )
    assert res.status_code == 403
    assert "進階功能維護中" in res.json()["detail"]
