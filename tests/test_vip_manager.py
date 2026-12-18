import sys
import types
import time
import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def fake_db(monkeypatch):
    if "bc_editor_web.database" not in sys.modules:
        stub = types.ModuleType("bc_editor_web.database")
        sys.modules["bc_editor_web.database"] = stub
    from bc_editor_web import database

    store = {}

    def get_site_config(key, default=None, *, use_cache=True):
        return store.get(key, default)

    def set_site_config(key, value):
        store[key] = value
        return True

    def get_inquiry_daily_count(inquiry_code, date_str):
        return store.get(f"usage:{inquiry_code}:{date_str}", 0)

    monkeypatch.setattr(database, "use_supabase", True, raising=False)
    monkeypatch.setattr(database, "get_site_config", get_site_config, raising=False)
    monkeypatch.setattr(database, "set_site_config", set_site_config, raising=False)
    monkeypatch.setattr(database, "get_inquiry_daily_count", get_inquiry_daily_count, raising=False)
    return store


def test_vip_generate_validate_toggle_delete(fake_db):

    from bc_editor_web import vip_manager

    rec = vip_manager.generate_vip_code(
        valid_days=30,
        daily_limit=10,
        max_total_uses=2,
        max_inquiries=1,
        note="IG:@test_user",
    )
    code = rec["code"]
    assert code.startswith("BCVIP-")
    assert rec["daily_limit"] == 10
    assert rec["valid_days"] == 30
    assert rec["expires_at"] > time.time()

    # 驗證有效但不消耗
    ok, msg, info = vip_manager.validate_vip_code(code, consume=False)
    assert ok is True
    assert info["daily_limit"] == 10
    assert info["total_used"] == 0

    # 綁定第一個詢問碼並消耗一次
    ok, _, info = vip_manager.validate_vip_code(code, inquiry_code="inq_1111", consume=True)
    assert ok is True
    assert info["total_used"] == 1
    assert info["bound_count"] == 1

    # 綁定第二個詢問碼應被拒絕（max_inquiries=1）
    ok, err, _ = vip_manager.validate_vip_code(code, inquiry_code="inq_2222", consume=False)
    assert ok is False
    assert "綁定達上限" in err

    # 同一詢問碼（含大小寫差異）再消耗一次（達 max_total_uses=2）
    ok, _, info = vip_manager.validate_vip_code(code, inquiry_code="INQ_1111", consume=True)
    assert ok is True
    assert info["total_used"] == 2

    # 後台列表應包含遮罩後的綁定詢問碼
    listed = vip_manager.list_vip_codes()
    target_item = next(x for x in listed if x["code"] == code)
    assert target_item["bound_inquiries_masked"] == ["inq_****"]

    # 第 3 次應達總次數上限
    ok, err, _ = vip_manager.validate_vip_code(code, inquiry_code="inq_1111", consume=False)
    assert ok is False
    assert "總使用次數上限" in err

    # 測試停用與啟用（含 daily_limit=0 每日不限）
    rec2 = vip_manager.generate_vip_code(valid_days=0, daily_limit=0, max_total_uses=2, max_inquiries=1)
    assert rec2["daily_limit"] == 0
    toggled = vip_manager.toggle_vip_code(rec2["code"])
    assert toggled["active"] is False
    ok, err, _ = vip_manager.validate_vip_code(rec2["code"])
    assert ok is False
    assert "停用" in err

    vip_manager.toggle_vip_code(rec2["code"])
    ok, _, info2 = vip_manager.validate_vip_code(rec2["code"])
    assert ok is True
    assert info2["expires_str"] == "永久有效"
    assert info2["daily_limit"] == 0
    assert info2["today_remaining"] is None

    # 測試過期
    fake_db[vip_manager.VIP_CONFIG_KEY][rec2["code"]]["expires_at"] = time.time() - 10
    ok, err, _ = vip_manager.validate_vip_code(rec2["code"])
    assert ok is False
    assert "過期" in err

    # 測試刪除
    assert vip_manager.delete_vip_code(rec2["code"]) is True
    assert vip_manager.delete_vip_code(rec2["code"]) is False


def test_vip_custom_daily_limit_override(fake_db):
    fake_db["system_settings"] = {
        "daily_limit_enabled": True,
        "daily_limit_count": 1,
        "daily_limit_message": "已達免費上限",
    }
    from bc_editor_web import system_settings

    today = system_settings.get_today_str()
    fake_db[f"usage:inq_abc:{today}"] = 3

    # 免費版上限 1 次，已用 3 次 -> 阻擋
    allowed, _, _, max_free = system_settings.check_inquiry_daily_limit("inq_abc")
    assert allowed is False
    assert max_free == 1

    # VIP 上限 10 次，已用 3 次 -> 放行
    allowed_vip, _, _, max_vip = system_settings.check_inquiry_daily_limit("inq_abc", custom_max_limit=10)
    assert allowed_vip is True
    assert max_vip == 10


def test_incremental_add_respects_admin_limit_and_safe_cap(fake_db):
    fake_db["system_settings"] = {
        "item_limits": {
            "xp": 1000000,
            "normal_tickets": 50,
            "rare_tickets": 100,
        }
    }
    from bcsfe import core
    core.core_data.init_data()
    from bc_editor_web.service import BCSFE_Service

    svc = BCSFE_Service()
    svc.is_vip = False

    class DummySave:
        xp = 500000
        normal_tickets = 10
        rare_tickets = 250

    svc.current_save = DummySave()
    svc.patch_items({
        "xp_add": 5000000,            # 超過後台 1,000,000 -> 應被限制為 +1,000,000 -> 1,500,000
        "normal_tickets_add": 30,     # 未超過 50 -> +30 -> 40
        "rare_tickets_add": 100,      # 原 250 + 100 = 350 -> 應被安全總上限 299 限制
    })
    assert svc.current_save.xp == 1500000
    assert svc.current_save.normal_tickets == 40
    assert svc.current_save.rare_tickets == 299


def test_vip_verify_rate_limited(fake_db, monkeypatch):
    from bc_editor_web import main

    monkeypatch.setattr(main.login_limiter, "is_allowed", lambda ip: False)
    client = TestClient(main.app)
    res = client.post("/api/vip/verify", json={"vip_code": "BCVIP-AAAA-BBBB"})
    assert res.status_code == 429


def test_login_rejects_when_vip_consume_fails_on_race(fake_db, monkeypatch):
    from bc_editor_web import main, vip_manager, system_settings

    fake_db["system_settings"] = {"status": "normal", "daily_limit_enabled": True, "daily_limit_count": 3}
    monkeypatch.setattr(main.login_limiter, "is_allowed", lambda ip: True)
    monkeypatch.setattr(system_settings, "record_inquiry_usage", lambda inq: 1)

    rec = vip_manager.generate_vip_code(valid_days=30, daily_limit=10, max_total_uses=1, max_inquiries=1)
    code = rec["code"]

    async def fake_login_and_fetch(self, transfer_code, confirmation_code, country_code, game_version):
        class DummySave:
            inquiry_code = "inq_race_1"
        self.current_save = DummySave()
        # 模擬在 login_and_fetch 期間被另一筆併發請求消耗完最後 1 次額度
        vip_manager.validate_vip_code(code, inquiry_code="inq_other", consume=True)
        return True, "ok"

    monkeypatch.setattr(main.BCSFE_Service, "login_and_fetch", fake_login_and_fetch)

    client = TestClient(main.app)
    res = client.post(
        "/login",
        json={
            "transfer_code": "abc123456",
            "confirmation_code": "1234",
            "country_code": "tw",
            "game_version": "15.5.0",
            "vip_code": code,
        },
    )
    assert res.status_code == 403
    assert "上限" in res.json()["detail"]


def test_vip_validate_bypasses_cache_on_consume_and_checks_save(fake_db, monkeypatch):
    from bc_editor_web import database, vip_manager

    rec = vip_manager.generate_vip_code(valid_days=30, daily_limit=10, max_total_uses=2, max_inquiries=1)
    code = rec["code"]

    seen_use_cache = []
    orig_get = database.get_site_config

    def spy_get(key, default=None, *, use_cache=True):
        seen_use_cache.append(use_cache)
        return orig_get(key, default=default, use_cache=use_cache)

    monkeypatch.setattr(database, "get_site_config", spy_get)
    ok, _, _ = vip_manager.validate_vip_code(code, inquiry_code="inq_1", consume=True)
    assert ok is True
    assert seen_use_cache[-1] is False

    monkeypatch.setattr(database, "set_site_config", lambda k, v: False)
    ok2, err2, _ = vip_manager.validate_vip_code(code, inquiry_code="inq_1", consume=True)
    assert ok2 is False
    assert "寫入失敗" in err2


def test_vip_sync_bound_inquiry(fake_db):
    from bc_editor_web import vip_manager

    rec = vip_manager.generate_vip_code(valid_days=1, daily_limit=0, max_total_uses=2, max_inquiries=1)
    code = rec["code"]

    ok, _, _ = vip_manager.validate_vip_code(code, inquiry_code="old_inq_11", consume=True)
    assert ok is True

    # 未綁定的舊詢問碼不應被替換
    assert vip_manager.sync_bound_inquiry(code, "other_inq", "new_inq_22") is False

    # 同步替換為新詢問碼後，新詢問碼應可直接通過驗證而不觸發綁定上限
    assert vip_manager.sync_bound_inquiry(code, "OLD_INQ_11", "new_inq_22") is True
    ok2, err2, info2 = vip_manager.validate_vip_code(code, inquiry_code="new_inq_22", consume=True)
    assert ok2 is True, err2
    assert info2["bound_count"] == 1
    assert info2["total_used"] == 2


def test_upload_syncs_vip_bound_inquiry_when_inquiry_changes(fake_db, monkeypatch):
    import asyncio
    from bc_editor_web import database, vip_manager
    from bc_editor_web.service import BCSFE_Service

    monkeypatch.setattr(database, "insert_save_history", lambda **kwargs: None, raising=False)

    rec = vip_manager.generate_vip_code(valid_days=1, daily_limit=0, max_total_uses=2, max_inquiries=1)
    code = rec["code"]
    ok, _, _ = vip_manager.validate_vip_code(code, inquiry_code="old_inq_aa", consume=True)
    assert ok is True

    class FakeData:
        def to_base_64(self):
            return "ZmFrZQ=="

    class FakeSave:
        inquiry_code = "old_inq_aa"
        catfood = 0
        xp = 0
        np = 0
        leadership = 0
        normal_tickets = 0
        rare_tickets = 0
        platinum_tickets = 0
        legend_tickets = 0

        def to_data(self):
            return FakeData()

    class FakeHandler:
        def __init__(self, save):
            self.save = save

        def get_codes(self):
            # 模擬上傳時因憑證重建導致 inquiry_code 被更換
            self.save.inquiry_code = "new_inq_bb"
            return ("NEWTC1234", "5678")

    svc = BCSFE_Service()
    svc.current_save = FakeSave()
    svc.server_handler = FakeHandler(svc.current_save)
    svc.is_vip = True
    svc.vip_code = code

    codes, msg = asyncio.run(svc.upload())
    assert codes == {"transfer_code": "NEWTC1234", "confirmation_code": "5678"}
    assert msg == "成功"

    # 使用新詢問碼再次登入驗證，應成功通過
    ok2, err2, info2 = vip_manager.validate_vip_code(code, inquiry_code="new_inq_bb", consume=True)
    assert ok2 is True, err2
    assert info2["bound_count"] == 1
    assert info2["total_used"] == 2


def test_vip_auto_purge_after_two_days_expired(fake_db):
    from bc_editor_web import vip_manager

    rec = vip_manager.generate_vip_code(valid_days=1, daily_limit=0, max_total_uses=0)
    code = rec["code"]
    expires_at = rec["expires_at"]

    # 過期 1 天（未滿 2 天緩衝）：應保留
    assert vip_manager.purge_expired_vip_codes(grace_days=2, now=expires_at + 86400) == 0
    assert code in fake_db["vip_licenses"]

    # 過期滿 2 天：應自動刪除
    assert vip_manager.purge_expired_vip_codes(grace_days=2, now=expires_at + 2 * 86400) == 1
    assert code not in fake_db["vip_licenses"]


def test_vip_auto_purge_after_two_days_exhausted(fake_db):
    from bc_editor_web import vip_manager

    rec = vip_manager.generate_vip_code(valid_days=30, daily_limit=0, max_total_uses=1)
    code = rec["code"]

    ok, err, info = vip_manager.validate_vip_code(code, inquiry_code="inq_a", consume=True)
    assert ok is True, err
    assert info["total_used"] == 1
    exhausted_at = fake_db["vip_licenses"][code].get("exhausted_at")
    assert exhausted_at and exhausted_at > 0

    # 用完 1 天後：仍保留
    assert vip_manager.purge_expired_vip_codes(grace_days=2, now=exhausted_at + 86400) == 0
    assert code in fake_db["vip_licenses"]

    # 用完滿 2 天後：自動刪除
    assert vip_manager.purge_expired_vip_codes(grace_days=2, now=exhausted_at + 2 * 86400) == 1
    assert code not in fake_db["vip_licenses"]


def test_vip_auto_purge_legacy_exhausted_gets_grace_period(fake_db):
    from bc_editor_web import vip_manager

    # 模擬更新前的舊資料：已用完但沒有 exhausted_at
    fake_db["vip_licenses"] = {
        "BCVIP-OLD1-0001": {
            "code": "BCVIP-OLD1-0001",
            "valid_days": 0,
            "daily_limit": 0,
            "max_total_uses": 2,
            "total_used": 2,
            "max_inquiries": 1,
            "bound_inquiries": ["inq_old"],
            "active": True,
            "created_at": 1000.0,
            "expires_at": 0.0,
        }
    }
    t0 = 1_800_000_000.0
    # 首次掃描：先補上 exhausted_at，不秒刪
    assert vip_manager.purge_expired_vip_codes(grace_days=2, now=t0) == 0
    assert fake_db["vip_licenses"]["BCVIP-OLD1-0001"]["exhausted_at"] == t0

    # 2 天後再次掃描：自動刪除
    assert vip_manager.purge_expired_vip_codes(grace_days=2, now=t0 + 2 * 86400) == 1
    assert "BCVIP-OLD1-0001" not in fake_db["vip_licenses"]


