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

DEFAULT_ADVANCED_FEATURE_TOGGLES: Dict[str, bool] = {
    # 進階資源與自由輸入
    "catfood": True,
    "xp": True,
    "np": True,
    "leadership": True,
    "normal_tickets": True,
    "rare_tickets": True,
    "platinum_tickets": True,
    "platinum_shards": True,
    "legend_tickets": True,
    # 各類素材與道具
    "battle_items": True,
    "battle_items_endless": True,
    "catamins": True,
    "catseyes": True,
    "catfruit": True,
    "base_materials": True,
    "talent_orbs": True,
    "event_tickets": True,
    # 關卡解鎖
    "clear_tutorial": True,
    "clear_world": True,
    "clear_future": True,
    "clear_cosmos": True,
    "clear_aku": True,
    "unlock_aku_realm": True,
    "clear_sol": True,
    "clear_uncanny": True,
    "clear_zero_legends": True,
    "clear_event_stages": True,
    "clear_outbreaks": True,
    # 主線進度
    "max_treasures_world": True,
    "max_treasures_future": True,
    "max_treasures_cosmos": True,
    "unlock_medals": True,
    "unlock_enemy_guide": True,
    # 貓咪全項套餐
    "unlock_all_cats": True,
    "max_level": True,
    "true_form": True,
    "fourth_form": True,
    "max_talents": True,
    # 獲得特定貓咪 (批次)
    "cats_batch": True,
    # 科技等級
    "max_all_tech": True,
    # 加碼多多 / 神社 / 城堡
    "max_gamatoto": True,
    "best_members": True,
    "cat_shrine": True,
    "ototo_cannons": True,
    # 其他參數設定
    "labyrinth_medals": True,
    "play_time": True,
    "gold_pass_renewal": True,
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
    "vip_ig_url": "https://www.instagram.com/meom.9423966",
    "item_limits": dict(DEFAULT_ITEM_LIMITS),
    "vip_item_limits": dict(DEFAULT_ITEM_LIMITS),
    "advanced_feature_toggles": dict(DEFAULT_ADVANCED_FEATURE_TOGGLES),
}


def _sanitize_advanced_feature_toggles(raw_toggles: Any) -> Dict[str, bool]:
    """清理並補齊進階功能細項開關設定，確保皆為布林值。"""
    clean_toggles = dict(DEFAULT_ADVANCED_FEATURE_TOGGLES)
    if not isinstance(raw_toggles, dict):
        return clean_toggles
    for key, default_val in DEFAULT_ADVANCED_FEATURE_TOGGLES.items():
        if key in raw_toggles and raw_toggles[key] is not None:
            clean_toggles[key] = bool(raw_toggles[key])
        else:
            clean_toggles[key] = default_val
    return clean_toggles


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
    merged["vip_item_limits"] = _sanitize_item_limits(merged.get("vip_item_limits"))
    merged["advanced_feature_toggles"] = _sanitize_advanced_feature_toggles(merged.get("advanced_feature_toggles"))
    return merged


def save_system_settings(settings: Dict[str, Any]) -> Dict[str, Any]:
    """
    將系統營運設定寫入 Supabase site_configs 資料表。
    """
    raw_item_limits = settings.get("item_limits")
    if raw_item_limits is None:
        raw_item_limits = get_system_settings().get("item_limits")
    raw_vip_item_limits = settings.get("vip_item_limits")
    if raw_vip_item_limits is None:
        raw_vip_item_limits = get_system_settings().get("vip_item_limits")
    raw_adv_toggles = settings.get("advanced_feature_toggles")
    if raw_adv_toggles is None:
        raw_adv_toggles = get_system_settings().get("advanced_feature_toggles")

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
        "vip_ig_url": str(settings.get("vip_ig_url") or DEFAULT_SYSTEM_SETTINGS["vip_ig_url"]).strip(),
        "item_limits": _sanitize_item_limits(raw_item_limits),
        "vip_item_limits": _sanitize_item_limits(raw_vip_item_limits),
        "advanced_feature_toggles": _sanitize_advanced_feature_toggles(raw_adv_toggles),
    }
    if clean["status"] not in ("normal", "maintenance", "closed"):
        clean["status"] = "normal"

    if database.use_supabase:
        database.set_site_config("system_settings", clean)

    return clean


def check_inquiry_daily_limit(inquiry_code: str, custom_max_limit: int = None) -> Tuple[bool, str, int, int]:
    """
    檢查指定詢問碼今日是否已達上限。
    若傳入 custom_max_limit（例如 VIP 序號的每日上限），則優先採用該上限。
    回傳：(是否允許, 提示訊息, 今日已使用次數, 最大上限次數)
    """
    settings = get_system_settings()
    if custom_max_limit is None and not settings.get("daily_limit_enabled", True):
        return True, "", 0, 0

    max_limit = int(custom_max_limit) if custom_max_limit is not None else int(settings.get("daily_limit_count", 3))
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
