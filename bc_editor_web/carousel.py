import os
import uuid
import base64
import mimetypes
from typing import List, Dict, Any
from bc_editor_web import database

# =============================================================================
# BattleCats-Web-Editor 首頁輪播圖管理：純 Supabase 架構
# - 資料一律從 Supabase `site_configs` (key: "carousel_config") 讀取與儲存
# - 讀取時絕不自動覆蓋或寫入資料庫，防止網路瞬斷導致自訂輪播圖被洗掉
# - 上傳圖片自動轉換為 Base64 Data URL 寫入資料庫，確保容器重啟或 Git Push 不丟圖
# =============================================================================

DEFAULT_SLIDES = [
    {
        "id": "slide-1",
        "title": "GO!GO! 貓咪大彈跳",
        "image_url": "/static/images/img_game05_tw.webp",
        "image_position": "center",
        "link_url": "",
        "enabled": True,
        "order": 1,
    },
    {
        "id": "slide-2",
        "title": "貓咪大戰爭",
        "image_url": "/static/images/img_game02_tw.webp",
        "image_position": "center",
        "link_url": "",
        "enabled": True,
        "order": 2,
    },
    {
        "id": "slide-3",
        "title": "Let’s Go Mightycat!",
        "image_url": "/static/images/img_game01_tw.webp",
        "image_position": "center",
        "link_url": "",
        "enabled": True,
        "order": 3,
    },
    {
        "id": "slide-4",
        "title": "兩人一起！ 貓咪大戰爭",
        "image_url": "/static/images/img_game07_tw.webp",
        "image_position": "center",
        "link_url": "",
        "enabled": True,
        "order": 4,
    },
]

ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}


def get_carousel_slides(active_only: bool = False) -> List[Dict[str, Any]]:
    """
    從 Supabase site_configs 資料表讀取首頁輪播圖設定。
    純唯讀，絕不在此處寫入或洗掉資料庫。
    """
    slides = None
    if database.use_supabase:
        remote_slides = database.get_site_config("carousel_config")
        if isinstance(remote_slides, list):
            slides = remote_slides

    if slides is None:
        slides = [dict(s) for s in DEFAULT_SLIDES]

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
    """
    將輪播圖設定寫入 Supabase site_configs 資料表。
    """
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

    return clean_slides


def reset_carousel_slides() -> List[Dict[str, Any]]:
    """管理員明確重設輪播圖為預設清單"""
    return save_carousel_slides(DEFAULT_SLIDES)


def save_uploaded_image(file_name: str, content: bytes) -> str:
    """
    上傳圖片處理：
    1. 使用 Pillow 自動將圖片等比縮小至 1200px 寬以內
    2. 轉為 WebP 格式進行高效率壓縮 (82% 品質，體積縮小 90% 以上)
    3. 編碼為 Data URL 儲存於 Supabase JSONB，杜絕超大體積導致的載入卡頓
    """
    ext = os.path.splitext(file_name)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(f"不支援的圖片格式: {ext}。僅支援 {', '.join(sorted(ALLOWED_EXTENSIONS))}")

    if len(content) > 10 * 1024 * 1024:
        raise ValueError("圖片檔案過大，請勿超過 10MB")

    try:
        from PIL import Image
        import io
        im = Image.open(io.BytesIO(content))
        max_width = 1200
        if im.width > max_width:
            new_h = int(im.height * max_width / im.width)
            im = im.resize((max_width, new_h), Image.Resampling.LANCZOS)

        buf = io.BytesIO()
        # RGBA 若有透明通道可用 WEBP 保持透明，若無轉 RGB 獲得最佳壓縮率
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            im.save(buf, format="WEBP", quality=82)
        else:
            im.convert("RGB").save(buf, format="WEBP", quality=82)

        b64_str = base64.b64encode(buf.getvalue()).decode("utf-8")
        return f"data:image/webp;base64,{b64_str}"
    except Exception as e:
        mime_type, _ = mimetypes.guess_type(file_name)
        if not mime_type:
            mime_type = "image/png"
        b64_str = base64.b64encode(content).decode("utf-8")
        return f"data:{mime_type};base64,{b64_str}"
