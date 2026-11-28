import pytest
import os
import tempfile
from fastapi.testclient import TestClient
from bc_editor_web.main import app
from bc_editor_web import database
from bc_editor_web import system_settings

client = TestClient(app)

@pytest.fixture(autouse=True)
def isolate_system_settings_db(monkeypatch):
    """隔離測試環境，避免測試寫入或清空正式 Supabase 資料庫"""
    memory_store = {
        "system_settings": {
            "status": "normal",
            "daily_limit_enabled": True,
            "daily_limit_count": 3,
            "enable_item_mod": True,
            "enable_advanced_mod": True,
            "maintenance_message": "伺服器維護暫停開放，請稍後再試。",
            "daily_limit_message": "今日此免費修改次數達上限，請明日再試或聯絡管理員。",
            "item_mod_disabled_message": "道具修改功能維護中，暫停開放。",
            "advanced_mod_disabled_message": "進階功能維護中，暫停開放。"
        }
    }
    inquiry_usage = {}

    monkeypatch.setattr(database, "get_site_config", lambda k, default=None: memory_store.get(k, default))
    monkeypatch.setattr(database, "set_site_config", lambda k, v: memory_store.update({k: v}) or True)
    monkeypatch.setattr(database, "get_inquiry_daily_count", lambda inq, dt: inquiry_usage.get((inq, dt), 0))
    monkeypatch.setattr(database, "increment_inquiry_daily_count", lambda inq, dt: inquiry_usage.update({(inq, dt): inquiry_usage.get((inq, dt), 0) + 1}) or inquiry_usage[(inq, dt)])
    def fake_reset(inquiry_code=None, date_str=None):
        if inquiry_code:
            inquiry_usage.pop((inquiry_code, date_str), None)
        else:
            inquiry_usage.clear()
        return True
    monkeypatch.setattr(database, "reset_inquiry_daily_usage", fake_reset)
    monkeypatch.setattr(database, "get_today_inquiry_usage", lambda dt: [
        {"inquiry_code": k[0], "count": v, "last_used_at": "2026-11-17T00:00:00Z"}
        for k, v in inquiry_usage.items() if k[1] == dt
    ])

def test_public_system_status():
    res = client.get("/api/system/status")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "success"
    assert "system" in data
    assert "status" in data["system"]
    assert "daily_limit_enabled" in data["system"]
    assert "daily_limit_count" in data["system"]
    assert "enable_item_mod" in data["system"]
    assert "enable_advanced_mod" in data["system"]

def test_module_feature_toggle():
    admin_headers = {"X-Admin-Password": os.environ.get("ADMIN_PASSWORD", "admin123")}
    
    # 關閉道具修改功能
    res = client.post("/admin/system/settings", json={
        "status": "normal",
        "enable_item_mod": False,
        "enable_advanced_mod": True,
        "item_mod_disabled_message": "道具修改維護中！"
    }, headers=admin_headers)
    assert res.status_code == 200
    assert res.json()["settings"]["enable_item_mod"] is False

    # 驗證公開狀態
    pub_res = client.get("/api/system/status")
    assert pub_res.json()["system"]["enable_item_mod"] is False

    # 嘗試 patch items 應回傳 403
    patch_res = client.post("/save/patch", json={
        "items": {"catfood": 100}
    }, headers={"X-Session-Token": "dummy"})
    assert patch_res.status_code == 403
    assert "道具修改維護中" in patch_res.json()["detail"]

    # 恢復設定
    client.post("/admin/system/settings", json={
        "enable_item_mod": True,
        "enable_advanced_mod": True
    }, headers=admin_headers)
    res = client.get("/api/system/status")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "success"
    assert "system" in data
    assert "status" in data["system"]
    assert "daily_limit_enabled" in data["system"]
    assert "daily_limit_count" in data["system"]

def test_admin_system_settings_unauthorized():
    res = client.get("/admin/system/settings")
    assert res.status_code in (401, 403)

def test_admin_system_settings_workflow():
    admin_headers = {"X-Admin-Password": os.environ.get("ADMIN_PASSWORD", "admin123")}
    
    # 1. 取得設定
    res = client.get("/admin/system/settings", headers=admin_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "success"
    assert "settings" in data
    assert "today_usage" in data

    # 2. 修改狀態為維護中
    update_payload = {
        "status": "maintenance",
        "maintenance_message": "測試維護中公告：系統緊急升級維護，暫停使用",
        "daily_limit_enabled": True,
        "daily_limit_count": 2,
        "daily_limit_message": "測試達上限訊息"
    }
    update_res = client.post("/admin/system/settings", json=update_payload, headers=admin_headers)
    assert update_res.status_code == 200
    assert update_res.json()["settings"]["status"] == "maintenance"

    # 3. 驗證公開 API 反映維護中
    pub_res = client.get("/api/system/status")
    assert pub_res.status_code == 200
    assert pub_res.json()["system"]["status"] == "maintenance"
    assert pub_res.json()["system"]["maintenance_message"] == "測試維護中公告：系統緊急升級維護，暫停使用"

    # 4. 驗證 /login 攔截維護並回傳 503
    login_res = client.post("/login", json={
        "transfer_code": "test12345",
        "confirmation_code": "5678",
        "country_code": "tw",
        "game_version": "13.0.0"
    })
    assert login_res.status_code == 503
    assert "測試維護中公告" in login_res.json()["detail"]

    # 5. 驗證 /save/patch 攔截維護並回傳 503
    patch_res = client.post("/save/patch", json={}, headers={"X-Session-Token": "non-existent"})
    assert patch_res.status_code == 503

    # 6. 恢復狀態為正常營運
    restore_payload = {
        "status": "normal",
        "maintenance_message": "伺服器維護暫停開放，請稍後再試。",
        "daily_limit_enabled": True,
        "daily_limit_count": 2,
        "daily_limit_message": "今日此免費修改次數達上限，請明日再試或聯絡管理員。"
    }
    restore_res = client.post("/admin/system/settings", json=restore_payload, headers=admin_headers)
    assert restore_res.status_code == 200
    assert restore_res.json()["settings"]["status"] == "normal"

def test_daily_limit_tracking_and_reset():
    test_inquiry = "9fd1testcode"
    
    # 測試計數累計
    count1 = system_settings.record_inquiry_usage(test_inquiry)
    assert count1 >= 1
    
    # 測試上限檢查
    # 當上限為 1 時，再次檢查應被拒絕
    allowed, msg, cur, max_l = system_settings.check_inquiry_daily_limit(test_inquiry)
    # 目前 count1 >= 1，如果設定 max_limit=1 應該被拒絕
    
    # 測試重設
    admin_headers = {"X-Admin-Password": os.environ.get("ADMIN_PASSWORD", "admin123")}
    reset_res = client.post("/admin/system/reset-limits", headers=admin_headers)
    assert reset_res.status_code == 200
    assert reset_res.json()["status"] == "success"

    # 重設後檢查次數應歸零
    today_str = system_settings.get_today_str()
    count_after = database.get_inquiry_daily_count(test_inquiry, today_str)
    assert count_after == 0


def test_admin_item_limits_settings_and_patch_clamping():
    from types import SimpleNamespace
    from bc_editor_web.service import BCSFE_Service

    admin_headers = {"X-Admin-Password": os.environ.get("ADMIN_PASSWORD", "admin123")}

    # 1. 預設公開 API 應包含 item_limits
    pub_res = client.get("/api/system/status")
    assert pub_res.status_code == 200
    assert pub_res.json()["system"]["item_limits"]["catfood"] == 45000
    assert pub_res.json()["system"]["item_limits"]["battle_items"] == 9999

    # 2. 後台調整一般道具上限（含負數清理為 0）
    res = client.post("/admin/system/settings", json={
        "item_limits": {
            "catfood": 12000,
            "rare_tickets": 50,
            "battle_items": 500,
            "catfruit": 100,
            "np": -5,
        }
    }, headers=admin_headers)
    assert res.status_code == 200
    saved_limits = res.json()["settings"]["item_limits"]
    assert saved_limits["catfood"] == 12000
    assert saved_limits["rare_tickets"] == 50
    assert saved_limits["battle_items"] == 500
    assert saved_limits["catfruit"] == 100
    assert saved_limits["np"] == 0
    # 未指定的欄位維持預設
    assert saved_limits["xp"] == 99999999

    # 3. 公開 API 應同步回傳新上限
    pub_res2 = client.get("/api/system/status")
    assert pub_res2.status_code == 200
    assert pub_res2.json()["system"]["item_limits"]["catfood"] == 12000

    # 4. BCSFE_Service.patch_items 應依後台上限截斷
    from bcsfe import core
    core.core_data.init_data()
    svc = BCSFE_Service()
    svc.current_save = SimpleNamespace(
        catfood=0,
        rare_tickets=0,
        np=10,
        battle_items=SimpleNamespace(items=[SimpleNamespace(amount=0), SimpleNamespace(amount=0)]),
        catfruit=[0, 0],
    )
    svc.patch_items({
        "catfood": 30000,
        "rare_tickets": 200,
        "np": 999,
        "battle_items": [9999, 120],
        "catfruit": [998, 50],
    })
    assert svc.current_save.catfood == 12000
    assert svc.current_save.rare_tickets == 50
    assert svc.current_save.np == 0
    assert [i.amount for i in svc.current_save.battle_items.items] == [500, 120]
    assert svc.current_save.catfruit == [100, 50]
