import sys
import types
from unittest.mock import MagicMock

import pytest


@pytest.fixture
def analytics_mod(monkeypatch):
    if "bc_editor_web.database" not in sys.modules:
        stub = types.ModuleType("bc_editor_web.database")
        stub.use_supabase = True
        stub.supabase_client = MagicMock()
        sys.modules["bc_editor_web.database"] = stub
    from bc_editor_web import analytics

    return analytics


def test_is_bot_detection(analytics_mod):
    assert analytics_mod.is_bot("") is True
    assert analytics_mod.is_bot("Googlebot/2.1 (+http://www.google.com/bot.html)") is True
    assert analytics_mod.is_bot("curl/8.0.1") is True
    assert analytics_mod.is_bot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15") is False


def test_hash_actor_privacy_and_scope(analytics_mod):
    raw_ip = "203.0.113.10|Mozilla/5.0"
    h_day1 = analytics_mod.hash_actor("visitor", raw_ip, "2026-12-18")
    h_day2 = analytics_mod.hash_actor("visitor", raw_ip, "2026-12-19")
    assert h_day1 != h_day2
    assert "203.0.113.10" not in h_day1
    assert len(h_day1) == 24

    # 非 visitor 跨日保持一致，才能算 7/14/30 天不重複帳號數
    u_day1 = analytics_mod.hash_actor("login", "ABC123456", "2026-12-18")
    u_day2 = analytics_mod.hash_actor("login", "abc123456", "2026-12-19")
    assert u_day1 == u_day2
    assert "abc123456" not in u_day1


def test_track_event_calls_rpcs_and_never_raises(analytics_mod, monkeypatch):
    fake_client = MagicMock()
    fake_client.rpc.return_value.execute.return_value = MagicMock()
    monkeypatch.setattr(analytics_mod.database, "supabase_client", fake_client, raising=False)

    ok = analytics_mod.track_event(
        "login_ok",
        bucket="login",
        actor_raw="INQ-001",
        extra_metrics=["vip_login_ok"],
        extra_uniques=[("vip_user", "INQ-001"), ("vip_code", "BCVIP-1111-2222")],
        date_str="2026-12-19",
    )
    assert ok is True
    assert fake_client.rpc.call_count == 5

    # 模擬 Supabase 例外，確保絕不阻斷主流程
    broken_client = MagicMock()
    broken_client.rpc.side_effect = RuntimeError("db down")
    monkeypatch.setattr(analytics_mod.database, "supabase_client", broken_client, raising=False)
    assert analytics_mod.track_event("pv_home", date_str="2026-12-19") is False


def test_get_analytics_summary_aggregates_uniques_and_funnel(analytics_mod, monkeypatch):
    dates = analytics_mod._date_range_list(3)
    d1, d2, d3 = dates

    metrics_rows = [
        {"stat_date": d1, "metric_key": "pv_home", "count": 10},
        {"stat_date": d2, "metric_key": "pv_home", "count": 20},
        {"stat_date": d2, "metric_key": "pv_faq", "count": 5},
        {"stat_date": d2, "metric_key": "login_ok", "count": 4},
        {"stat_date": d2, "metric_key": "upload_ok", "count": 3},
        {"stat_date": d2, "metric_key": "vip_upload_ok", "count": 1},
        {"stat_date": d2, "metric_key": "login_blocked_limit", "count": 2},
        {"stat_date": d3, "metric_key": "vip_modal_open", "count": 4},
        {"stat_date": d3, "metric_key": "vip_click_ig", "count": 1},
        {"stat_date": d3, "metric_key": "vip_click_line", "count": 1},
        {"stat_date": d3, "metric_key": "vip_verify_ok", "count": 1},
    ]
    uniques_rows = [
        {"stat_date": d1, "bucket": "visitor", "actor_hash": "v1"},
        {"stat_date": d2, "bucket": "visitor", "actor_hash": "v2"},
        {"stat_date": d2, "bucket": "visitor", "actor_hash": "v3"},
        {"stat_date": d1, "bucket": "login", "actor_hash": "u1"},
        {"stat_date": d2, "bucket": "login", "actor_hash": "u1"},  # 跨日同一人去重
        {"stat_date": d2, "bucket": "login", "actor_hash": "u2"},
        {"stat_date": d2, "bucket": "upload", "actor_hash": "u1"},
        {"stat_date": d2, "bucket": "vip_user", "actor_hash": "u1"},
        {"stat_date": d2, "bucket": "vip_code", "actor_hash": "c1"},
    ]

    def _fake_table(name):
        t = MagicMock()
        data = metrics_rows if name == "analytics_daily_metrics" else uniques_rows
        t.select.return_value.gte.return_value.execute.return_value = MagicMock(data=data)
        return t

    fake_client = MagicMock()
    fake_client.table.side_effect = _fake_table
    monkeypatch.setattr(analytics_mod.database, "supabase_client", fake_client, raising=False)

    res = analytics_mod.get_analytics_summary(days=3)

    k = res["kpis"]
    assert k["total_pv"] == 35
    assert k["total_uv"] == 3
    assert k["unique_logins"] == 2
    assert k["unique_uploads"] == 1
    assert k["unique_vip_users"] == 1
    assert k["unique_vip_codes"] == 1
    assert k["vip_upload_share"] == 33.3
    assert k["vip_total_clicks"] == 2
    assert k["blocked_limit"] == 2
    assert len(res["daily_series"]) == 3
    assert res["funnel"][0]["count"] == 3
    assert res["funnel"][1]["count"] == 2
    assert res["funnel"][5]["count"] == 1
