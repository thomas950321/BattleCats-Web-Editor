import os
import json
import uuid
import re
import base64
import mimetypes
from typing import List, Dict, Any
from bc_editor_web import database

DEFAULT_SLIDES = [
    {
        "id": "slide-1",
        "title": "GO!GO! 貓咪大彈跳",
        "image_url": "/static/images/img_game05_tw.webp",
        "link_url": "",
        "enabled": True,
        "order": 1,
    },
    {
        "id": "slide-2",
        "title": "貓咪大戰爭",
        "image_url": "/static/images/img_game02_tw.webp",
        "link_url": "",
        "enabled": True,
        "order": 2,
    },
    {
        "id": "slide-3",
        "title": "Let’s Go Mightycat!",
        "image_url": "/static/images/img_game01_tw.webp",
        "link_url": "",
        "enabled": True,
        "order": 3,
    },
    {
        "id": "slide-4",
        "title": "兩人一起！ 貓咪大戰爭",
        "image_url": "/static/images/img_game07_tw.webp",
        "link_url": "",
        "enabled": True,
        "order": 4,
    },
]

CONFIG_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "carousel_config.json")
UPLOADS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static", "images", "uploads")

ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}

def get_carousel_slides(active_only: bool = False) -> List[Dict[str, Any]]:
    slides = None
    if database.use_supabase:
        remote_slides = database.get_site_config("carousel_config")
        if isinstance(remote_slides, list) and len(remote_slides) > 0:
            slides = remote_slides
        elif remote_slides is None:
            # 尚未在 Supabase 初始化，自動寫入預設值
            database.set_site_config("carousel_config", DEFAULT_SLIDES)
            slides = list(DEFAULT_SLIDES)

    if slides is None:
        if not os.path.exists(CONFIG_FILE):
            save_carousel_slides(DEFAULT_SLIDES)
            return [s for s in DEFAULT_SLIDES if s["enabled"]] if active_only else list(DEFAULT_SLIDES)

        try:
            with open(CONFIG_FILE, "r", encoding="utf-8") as f:
                slides = json.load(f)
            if not isinstance(slides, list):
                slides = DEFAULT_SLIDES
        except Exception:
            slides = DEFAULT_SLIDES

    # 確保每個 slide 具備預設 image_position
    for s in slides:
        if isinstance(s, dict) and "image_position" not in s:
            s["image_position"] = "center"

    # 排序
    slides.sort(key=lambda x: x.get("order", 0))

    if active_only:
        slides = [s for s in slides if s.get("enabled", True)]
    return slides

def save_carousel_slides(slides: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    clean_slides = []
    for idx, s in enumerate(slides):
        slide_id = str(s.get("id") or f"slide-{uuid.uuid4().hex[:8]}")
        title = str(s.get("title") or "未命名活動").strip()
        img_url = str(s.get("image_url") or "").strip()
        img_pos = str(s.get("image_position") or "center").strip()
        link_url = str(s.get("link_url") or "").strip()
        enabled = bool(s.get("enabled", True))
        order = int(s.get("order") if s.get("order") is not None else (idx + 1))
        clean_slides.append({
            "id": slide_id,
            "title": title,
            "image_url": img_url,
            "image_position": img_pos,
            "link_url": link_url,
            "enabled": enabled,
            "order": order,
        })

    clean_slides.sort(key=lambda x: x["order"])

    if database.use_supabase:
        database.set_site_config("carousel_config", clean_slides)

    try:
        temp_file = CONFIG_FILE + ".tmp"
        with open(temp_file, "w", encoding="utf-8") as f:
            json.dump(clean_slides, f, ensure_ascii=False, indent=2)
        os.replace(temp_file, CONFIG_FILE)
    except Exception as e:
        print(f"[CAROUSEL] Local cache save failed: {e}", flush=True)

    return clean_slides

def reset_carousel_slides() -> List[Dict[str, Any]]:
    return save_carousel_slides(DEFAULT_SLIDES)

def save_uploaded_image(file_name: str, content: bytes) -> str:
    os.makedirs(UPLOADS_DIR, exist_ok=True)
    ext = os.path.splitext(file_name)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(f"不支援的圖片格式: {ext}。僅支援 {', '.join(sorted(ALLOWED_EXTENSIONS))}")

    if len(content) > 5 * 1024 * 1024:
        raise ValueError("圖片檔案過大，請勿超過 5MB")

    base_name = re.sub(r'[^a-zA-Z0-9_\-\.]', '_', os.path.splitext(file_name)[0])[:30]
    unique_name = f"{base_name}_{uuid.uuid4().hex[:8]}{ext}"
    target_path = os.path.join(UPLOADS_DIR, unique_name)

    try:
        with open(target_path, "wb") as f:
            f.write(content)
    except Exception as e:
        print(f"[UPLOAD] Write local image file warning: {e}", flush=True)

    # 若使用 Supabase (線上無狀態容器環境)，將圖片轉換為 Data URL 永久存儲於資料庫中，防止容器重啟銷毀本地檔案
    if database.use_supabase:
        mime_type, _ = mimetypes.guess_type(file_name)
        if not mime_type:
            mime_type = "image/png"
        b64_str = base64.b64encode(content).decode("utf-8")
        return f"data:{mime_type};base64,{b64_str}"

    return f"/static/images/uploads/{unique_name}"
