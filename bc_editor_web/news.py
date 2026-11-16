import os
import json
import uuid
from typing import List, Dict, Any
from bc_editor_web import database

DEFAULT_NEWS = [
    {
        "id": "news-1",
        "category": "活動",
        "date": "2026.11.02",
        "title": "【OPEN! 大氣球遊行】 貓咪，飛向天際！延伸企劃「LUCKY 貓戰大遊行」開幕！",
        "image_url": "/static/images/news_lucky.jpg",
        "link_url": "",
        "enabled": True,
        "order": 1,
    },
    {
        "id": "news-2",
        "category": "公告",
        "date": "2026.11.10",
        "title": "【版本更新】 15.5.0 最新章節、魔界篇與超絕轉蛋祭典同步展開！",
        "image_url": "/static/images/img_game02_tw.webp",
        "link_url": "",
        "enabled": True,
        "order": 2,
    },
    {
        "id": "news-3",
        "category": "活動",
        "date": "2026.11.15",
        "title": "【周邊商品】 貓咪大商店全新限定周邊與紀念抱枕正式開賣！",
        "image_url": "/static/images/img_game01_tw.webp",
        "link_url": "",
        "enabled": True,
        "order": 3,
    },
]

CONFIG_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "news_config.json")

def get_news_list(active_only: bool = False) -> List[Dict[str, Any]]:
    news = None
    if database.use_supabase:
        remote_news = database.get_site_config("news_config")
        if isinstance(remote_news, list) and len(remote_news) > 0:
            news = remote_news
        elif remote_news is None:
            # 尚未在 Supabase 初始化，自動寫入預設值
            database.set_site_config("news_config", DEFAULT_NEWS)
            news = list(DEFAULT_NEWS)

    if news is None:
        if not os.path.exists(CONFIG_FILE):
            save_news_list(DEFAULT_NEWS)
            return [n for n in DEFAULT_NEWS if n["enabled"]] if active_only else list(DEFAULT_NEWS)

        try:
            with open(CONFIG_FILE, "r", encoding="utf-8") as f:
                news = json.load(f)
            if not isinstance(news, list):
                news = DEFAULT_NEWS
        except Exception:
            news = DEFAULT_NEWS

    # 確保每個 news 具備預設 image_position
    for n in news:
        if isinstance(n, dict) and "image_position" not in n:
            n["image_position"] = "center"

    news.sort(key=lambda x: x.get("order", 0))

    if active_only:
        news = [n for n in news if n.get("enabled", True)]
    return news

def save_news_list(news_items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    clean_items = []
    for idx, item in enumerate(news_items):
        item_id = str(item.get("id") or f"news-{uuid.uuid4().hex[:8]}")
        category = str(item.get("category") or "活動").strip()
        date = str(item.get("date") or "").strip()
        title = str(item.get("title") or "未命名消息").strip()
        img_url = str(item.get("image_url") or "").strip()
        img_pos = str(item.get("image_position") or "center").strip()
        link_url = str(item.get("link_url") or "").strip()
        enabled = bool(item.get("enabled", True))
        order = int(item.get("order") if item.get("order") is not None else (idx + 1))
        clean_items.append({
            "id": item_id,
            "category": category,
            "date": date,
            "title": title,
            "image_url": img_url,
            "image_position": img_pos,
            "link_url": link_url,
            "enabled": enabled,
            "order": order,
        })

    clean_items.sort(key=lambda x: x["order"])

    if database.use_supabase:
        database.set_site_config("news_config", clean_items)

    try:
        temp_file = CONFIG_FILE + ".tmp"
        with open(temp_file, "w", encoding="utf-8") as f:
            json.dump(clean_items, f, ensure_ascii=False, indent=2)
        os.replace(temp_file, CONFIG_FILE)
    except Exception as e:
        print(f"[NEWS] Local cache save failed: {e}", flush=True)

    return clean_items

def reset_news_list() -> List[Dict[str, Any]]:
    return save_news_list(DEFAULT_NEWS)
