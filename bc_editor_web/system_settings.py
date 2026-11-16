import os
import json
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Tuple, List
from bc_editor_web import database

CONFIG_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "system_config.json")

DEFAULT_SYSTEM_SETTINGS: Dict[str, Any] = {
    "status": "normal",  # "normal" | "maintenance" | "closed"
    "maintenance_message": "伺服器維護中，修改器暫停開放，請稍後再試。",
    "daily_limit_enabled": True,
    "daily_limit_count": 3,
    "daily_limit_message": "今日此帳號免費修改次數已達上限，請明日再試。",
    "enable_item_mod": True,
    "enable_advanced_mod": True,
    "item_mod_disabled_message": "道具修改功能維護中，暫停開放。",
    "advanced_mod_disabled_message": "進階功能維護中，暫停開放。"
}

# 統一以台灣/台北時區 (UTC+8) 作為「今日」的日切基準
TZ_TW = timezone(timedelta(hours=8))

def get_today_str() -> str:
    return datetime.now(TZ_TW).strftime("%Y-%m-%d")

def get_system_settings() -> Dict[str, Any]:
    data = None
    if database.use_supabase:
        remote = database.get_site_config("system_settings")
        if isinstance(remote, dict) and len(remote) > 0:
            data = remote
        elif remote is None:
            database.set_site_config("system_settings", DEFAULT_SYSTEM_SETTINGS)
            data = dict(DEFAULT_SYSTEM_SETTINGS)

    if data is None:
        if not os.path.exists(CONFIG_FILE):
            save_system_settings(DEFAULT_SYSTEM_SETTINGS)
            return dict(DEFAULT_SYSTEM_SETTINGS)

        try:
            with open(CONFIG_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
            if not isinstance(data, dict):
                data = DEFAULT_SYSTEM_SETTINGS
        except Exception:
            data = DEFAULT_SYSTEM_SETTINGS

    merged = dict(DEFAULT_SYSTEM_SETTINGS)
    merged.update(data)
    return merged

def save_system_settings(settings: Dict[str, Any]) -> Dict[str, Any]:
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
    }
    if clean["status"] not in ("normal", "maintenance", "closed"):
        clean["status"] = "normal"

    if database.use_supabase:
        database.set_site_config("system_settings", clean)

    try:
        temp_file = CONFIG_FILE + ".tmp"
        with open(temp_file, "w", encoding="utf-8") as f:
            json.dump(clean, f, ensure_ascii=False, indent=2)
        os.replace(temp_file, CONFIG_FILE)
    except Exception as e:
        print(f"[SYSTEM_SETTINGS] Local cache save failed: {e}", flush=True)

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

    # pyrefly: ignore [missing-import]
    from bc_editor_web import database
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
    # pyrefly: ignore [missing-import]
    from bc_editor_web import database
    today_str = get_today_str()
    return database.increment_inquiry_daily_count(inquiry_code.strip(), today_str)

def get_today_usage_list() -> List[Dict[str, Any]]:
    # pyrefly: ignore [missing-import]
    from bc_editor_web import database
    today_str = get_today_str()
    return database.get_today_inquiry_usage(today_str)

def reset_limits(inquiry_code: str = None) -> bool:
    # pyrefly: ignore [missing-import]
    from bc_editor_web import database
    today_str = get_today_str()
    database.reset_inquiry_daily_usage(inquiry_code=inquiry_code, date_str=today_str)
    return True
