import pytest
from unittest.mock import MagicMock
from bc_editor_web import database, news, carousel, system_settings

def test_supabase_site_configs_and_inquiry(monkeypatch):
    # 建立 mock supabase client
    mock_client = MagicMock()
    monkeypatch.setattr(database, "use_supabase", True)
    monkeypatch.setattr(database, "supabase_client", mock_client)
    monkeypatch.setattr(database, "SITE_CONFIG_CACHE_TTL", 0)

    # 1. 測試 get_site_config
    mock_client.table.return_value.select.return_value.eq.return_value.execute.return_value.data = [
        {"value": [{"id": "n1", "title": "Supabase 新聞", "order": 1, "enabled": True}]}
    ]
    cfg = database.get_site_config("news_config")
    assert isinstance(cfg, list)
    assert cfg[0]["title"] == "Supabase 新聞"

    # 2. 測試 set_site_config
    mock_client.table.return_value.upsert.return_value.execute.return_value = MagicMock()
    success = database.set_site_config("news_config", cfg)
    assert success is True
    mock_client.table.assert_called_with("site_configs")

    # 3. 測試 inquiry_daily_usage: get
    mock_client.table.return_value.select.return_value.eq.return_value.eq.return_value.execute.return_value.data = [
        {"count": 2}
    ]
    cnt = database.get_inquiry_daily_count("test_inquiry", "2026-11-16")
    assert cnt == 2

    # 4. 測試 inquiry_daily_usage: increment
    mock_client.table.return_value.select.return_value.eq.return_value.eq.return_value.execute.return_value.data = [
        {"count": 2}
    ]
    new_cnt = database.increment_inquiry_daily_count("test_inquiry", "2026-11-16")
    assert new_cnt == 3
    mock_client.table.return_value.update.assert_called()
    update_arg = mock_client.table.return_value.update.call_args[0][0]
    assert update_arg["last_used_at"] != "now()"
    assert "T" in update_arg["last_used_at"]

    # 5. 測試 news.py 透過 Supabase 讀取與儲存
    news_list = news.get_news_list()
    assert len(news_list) >= 1
    assert news_list[0]["title"] == "Supabase 新聞"

    # 測試 news.py 清空所有消息時不會誤被重置為預設消息
    mock_client.table.return_value.select.return_value.eq.return_value.execute.return_value.data = [
        {"value": []}
    ]
    empty_news = news.get_news_list()
    assert empty_news == []

    # 測試 carousel.py 清空所有輪播圖時不會誤被重置為預設輪播圖
    empty_carousel = carousel.get_carousel_slides()
    assert empty_carousel == []

    # 6. 測試 carousel.py 上傳圖片轉換為 Data URL (Supabase 模式下無狀態容器圖片持久化)
    test_bytes = b"fake_image_bytes"
    data_url = carousel.save_uploaded_image("cat.png", test_bytes)
    assert data_url.startswith("data:image/png;base64,")

    # 7. 測試 system_settings.py 透過 Supabase 儲存與讀取
    mock_client.table.return_value.select.return_value.eq.return_value.execute.return_value.data = [
        {"value": {"status": "maintenance", "daily_limit_count": 5, "daily_limit_enabled": True}}
    ]
    sys_cfg = system_settings.get_system_settings()
    assert sys_cfg["status"] == "maintenance"
    assert sys_cfg["daily_limit_count"] == 5

    # 測試儲存系統設定 (後台點擊保存)
    save_result = system_settings.save_system_settings({
        "status": "normal",
        "daily_limit_count": 10,
        "daily_limit_enabled": True
    })
    assert save_result["daily_limit_count"] == 10
    assert save_result["status"] == "normal"
    mock_client.table.assert_called_with("site_configs")

    # 測試重置今日次數
    system_settings.reset_limits()
    mock_client.table.assert_called_with("inquiry_daily_usage")
