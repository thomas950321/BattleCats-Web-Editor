import pytest
from fastapi.testclient import TestClient
from bc_editor_web.main import app
from bc_editor_web import carousel, news, database

client = TestClient(app)

def test_carousel_image_position_persistence(monkeypatch):
    memory_store = {}
    monkeypatch.setattr(database, "set_site_config", lambda k, v: memory_store.update({k: v}) or True)
    monkeypatch.setattr(database, "get_site_config", lambda k, default=None: memory_store.get(k, default))

    slides = [
        {
            "id": "test-slide-pos",
            "title": "測試位置輪播圖",
            "image_url": "/static/images/test.png",
            "image_position": "top",
            "link_url": "",
            "enabled": True,
            "order": 1,
        }
    ]
    saved = carousel.save_carousel_slides(slides)
    assert saved[0]["image_position"] == "top"

    loaded = carousel.get_carousel_slides(active_only=False)
    target = next((s for s in loaded if s["id"] == "test-slide-pos"), None)
    assert target is not None
    assert target["image_position"] == "top"

def test_news_image_position_persistence(monkeypatch):
    memory_store = {}
    monkeypatch.setattr(database, "set_site_config", lambda k, v: memory_store.update({k: v}) or True)
    monkeypatch.setattr(database, "get_site_config", lambda k, default=None: memory_store.get(k, default))

    items = [
        {
            "id": "test-news-pos",
            "category": "活動",
            "date": "2026.11.16",
            "title": "測試位置即時消息",
            "image_url": "/static/images/test_news.png",
            "image_position": "bottom",
            "link_url": "",
            "enabled": True,
            "order": 1,
        }
    ]
    saved = news.save_news_list(items)
    assert saved[0]["image_position"] == "bottom"

    loaded = news.get_news_list(active_only=False)
    target = next((n for n in loaded if n["id"] == "test-news-pos"), None)
    assert target is not None
    assert target["image_position"] == "bottom"

def test_public_api_includes_image_position(monkeypatch):
    test_slides = [{
        "id": "api-slide-1",
        "title": "測試",
        "image_url": "/static/images/test.png",
        "image_position": "top",
        "link_url": "",
        "enabled": True,
        "order": 1
    }]
    test_news = [{
        "id": "api-news-1",
        "category": "公告",
        "date": "2026.11.17",
        "title": "測試消息",
        "image_url": "/static/images/test.png",
        "image_position": "bottom",
        "link_url": "",
        "enabled": True,
        "order": 1
    }]
    memory_store = {
        "carousel_config": test_slides,
        "news_config": test_news
    }
    monkeypatch.setattr(database, "get_site_config", lambda k, default=None: memory_store.get(k, default))

    res_carousel = client.get("/api/carousel")
    assert res_carousel.status_code == 200
    data_c = res_carousel.json()
    assert "slides" in data_c
    assert len(data_c["slides"]) > 0
    assert data_c["slides"][0]["image_position"] == "top"

    res_news = client.get("/api/news")
    assert res_news.status_code == 200
    data_n = res_news.json()
    assert "news" in data_n
    assert len(data_n["news"]) > 0
    assert data_n["news"][0]["image_position"] == "bottom"
