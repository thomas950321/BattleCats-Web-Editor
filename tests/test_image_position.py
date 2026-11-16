import os
import json
import pytest
from fastapi.testclient import TestClient
from bc_editor_web.main import app
from bc_editor_web import carousel, news

client = TestClient(app)

def test_carousel_image_position_persistence(tmp_path, monkeypatch):
    test_config = str(tmp_path / "test_carousel.json")
    monkeypatch.setattr(carousel, "CONFIG_FILE", test_config)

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

def test_news_image_position_persistence(tmp_path, monkeypatch):
    test_config = str(tmp_path / "test_news.json")
    monkeypatch.setattr(news, "CONFIG_FILE", test_config)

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

def test_public_api_includes_image_position():
    res_carousel = client.get("/api/carousel")
    assert res_carousel.status_code == 200
    data_c = res_carousel.json()
    assert "slides" in data_c
    if len(data_c["slides"]) > 0:
        assert "image_position" in data_c["slides"][0]

    res_news = client.get("/api/news")
    assert res_news.status_code == 200
    data_n = res_news.json()
    assert "news" in data_n
    if len(data_n["news"]) > 0:
        assert "image_position" in data_n["news"][0]
