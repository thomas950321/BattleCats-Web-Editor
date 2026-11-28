import os
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Tuple, List
from bc_editor_web import database

# =============================================================================
# BattleCats-Web-Editor 系統營運設定與使用限制：純 Supabase 架構
# - 設定一律儲存於 Supabase `site_configs` (key: "system_settings")
# - 使用限制計數一律記錄於 Supabase `inquiry_daily_usage` 資料表
# - 讀取時絕不自動覆蓋或寫入資料庫，防止網路瞬斷導致營運設定被洗掉
# =============================================================================

DEFAULT_ITEM_LIMITS: Dict[str, int] = {
    "catfood": 45000,
    "xp": 99999999,
    "np": 9999,
    "leadership": 999,
    "normal_tickets": 999,
    "rare_tickets": 299,
    "platinum_tickets": 9,
    "platinum_shards": 99,
    "legend_tickets": 4,
    "battle_items": 9999,
    "catamins": 9999,
    "catseyes": 9999,
    "catfruit": 998,
    "base_materials": 9999,
    "talent_orbs": 998,
}

DEFAULT_SYSTEM_SETTINGS: Dict[str, Any] = {
    "status": "normal",  # "normal" | "maintenance" | "closed"
    "maintenance_message": "伺服器維護中，修改器暫停開放，請稍後再試。",
    "daily_limit_enabled": True,
    "daily_limit_count": 3,
    "daily_limit_message": "今日此帳號免費修改次數已達上限，請明日再試。",
    "enable_item_mod": True,
    "enable_advanced_mod": True,
    "item_mod_disabled_message": "道具修改功能維護中，暫停開放。",
    "advanced_mod_disabled_message": "進階功能維護中，暫停開放。",
    "welcome_popup_enabled": False,
    "welcome_popup_title": "公告通知",
    "welcome_popup_message": "",
    "item_limits": dict(DEFAULT_ITEM_LIMITS),
}


def _sanitize_item_limits(raw_limits: Any) -> Dict[str, int]:
    """清理並補齊一般道具數量上限設定，確保皆為非負整數。"""
    clean_limits = dict(DEFAULT_ITEM_LIMITS)
    if not isinstance(raw_limits, dict):
        return clean_limits
    for key, default_val in DEFAULT_ITEM_LIMITS.items():
        if key in raw_limits and raw_limits[key] is not None:
            try:
                clean_limits[key] = max(0, int(raw_limits[key]))
            except (ValueError, TypeError):
                clean_limits[key] = default_val
    return clean_limits

# 統一以台灣/台北時區 (UTC+8) 作為「今日」的日切基準
TZ_TW = timezone(timedelta(hours=8))


def get_today_str() -> str:
    return datetime.now(TZ_TW).strftime("%Y-%m-%d")


def get_system_settings() -> Dict[str, Any]:
    """
    從 Supabase site_configs 讀取系統設定。
    純唯讀，絕不在此處寫入或洗掉資料庫。
    """
    data = None
    if database.use_supabase:
        remote = database.get_site_config("system_settings")
        if isinstance(remote, dict):
            data = remote

    merged = dict(DEFAULT_SYSTEM_SETTINGS)
    if isinstance(data, dict):
        merged.update(data)
    merged["item_limits"] = _sanitize_item_limits(merged.get("item_limits"))
    return merged


def save_system_settings(settings: Dict[str, Any]) -> Dict[str, Any]:
    """
    將系統營運設定寫入 Supabase site_configs 資料表。
    """
    raw_item_limits = settings.get("item_limits")
    if raw_item_limits is None:
        raw_item_limits = get_system_settings().get("item_limits")

    clean: Dict[str, Any] = {
        "status": str(settings.get("status") or "normal").strip().lower(),
        "maintenance_message": str(settings.get("maintenance_message") or DEFAULT_SYSTEM_SETTINGS["maintenance_message"]).strip(),
        "daily_limit_enabled": bool(settings.get("daily_limit_enabled", True)),
        "daily_limit_count": max(0, int(settings.get("daily_limit_count", 3))),
        "daily_limit_message": str(settings.get("daily_limit_message") or DEFAULT_SYSTEM_SETTINGS["daily_limit_message"]).strip(),
        "enable_item_mod": bool(settings.get("enable_item_mod", True)),
        "enable_advanced_mod": bool(settings.get("enable_advanced_mod", True)),
        "item_mod_disabled_message": str(settings.get("item_mod_disabled_message") or DEFAULT_SYSTEM_SETTINGS["item_mod_disabled_message"]).strip(),
        "advanced_mod_disabled_message": str(settings.get("advanced_mod_disabled_message") or DEFAULT_SYSTEM_SETTINGS["advanced_mod_disabled_message"]).strip(),
        "welcome_popup_enabled": bool(settings.get("welcome_popup_enabled", False)),
        "welcome_popup_title": str(settings.get("welcome_popup_title") or DEFAULT_SYSTEM_SETTINGS["welcome_popup_title"]).strip(),
        "welcome_popup_message": str(settings.get("welcome_popup_message") or "").strip(),
        "item_limits": _sanitize_item_limits(raw_item_limits),
    }
    if clean["status"] not in ("normal", "maintenance", "closed"):
        clean["status"] = "normal"

    if database.use_supabase:
        database.set_site_config("system_settings", clean)

    return clean


def check_inquiry_daily_limit(inquiry_code: str) -> Tuple[bool, str, int, int]:
    """
    檢查指定詢問碼今日是否已達上限。
    回傳：(是否允許, 提示訊息, 今日已使用次數, 最大上限次數)
    """
    settings = get_system_settings()
    if not settings.get("daily_limit_enabled", True):
        return True, "", 0, 0

    max_limit = int(settings.get("daily_limit_count", 3))
    if max_limit <= 0:
        return True, "", 0, 0

    if not inquiry_code or not inquiry_code.strip():
        return True, "", 0, max_limit

    today_str = get_today_str()
    current_count = database.get_inquiry_daily_count(inquiry_code.strip(), today_str)

    if current_count >= max_limit:
        msg = settings.get("daily_limit_message") or "今日此帳號免費修改次數已達上限，請明日再試。"
        return False, msg, current_count, max_limit

    return True, "", current_count, max_limit


def record_inquiry_usage(inquiry_code: str) -> int:
    """累計該詢問碼今日使用次數"""
    if not inquiry_code or not inquiry_code.strip():
        return 0
    today_str = get_today_str()
    return database.increment_inquiry_daily_count(inquiry_code.strip(), today_str)


def get_today_usage_list() -> List[Dict[str, Any]]:
    today_str = get_today_str()
    return database.get_today_inquiry_usage(today_str)


def reset_limits(inquiry_code: str = None) -> bool:
    today_str = get_today_str()
    database.reset_inquiry_daily_usage(inquiry_code=inquiry_code, date_str=today_str)
    return True
