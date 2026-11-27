import copy
import json
import os
import threading
import time
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Tuple
from bc_editor_web.crypto import encryptor

# =============================================================================
# BattleCats-Web-Editor 資料庫層：純 Supabase，不再使用 SQLite。
# - Supabase 是唯一資料來源；不再建立 bc_editor.db，也沒有任何 fallback。
# - 若 SUPABASE_URL / SUPABASE_KEY 未設定，或 Supabase 連不上，
#   應用程式啟動時就會直接報錯，不會靜默降級成本地資料庫。
# =============================================================================

# Supabase integration (required — no SQLite fallback)
supabase_url = os.environ.get("SUPABASE_URL")
supabase_key = os.environ.get("SUPABASE_KEY")

if not supabase_url or not supabase_key:
    raise RuntimeError(
        "[DATABASE] SUPABASE_URL / SUPABASE_KEY 未設定，無法啟動。"
        "本專案已改為純 Supabase，不再使用 SQLite。"
    )

# 規格化 URL：去除可能多餘的 /rest/v1 與結尾斜線
cleaned_url = supabase_url.strip()
if "/rest/v1/" in cleaned_url:
    cleaned_url = cleaned_url.replace("/rest/v1/", "")
elif "/rest/v1" in cleaned_url:
    cleaned_url = cleaned_url.replace("/rest/v1", "")
cleaned_url = cleaned_url.rstrip("/")

from supabase import create_client
supabase_client = create_client(cleaned_url, supabase_key)

# 其他模組（carousel.py / news.py / system_settings.py）會檢查這個旗標，
# 保持為 True 代表 Supabase 為唯一後端。
use_supabase = True
print(f"[DATABASE] Connected to Supabase at: {cleaned_url}", flush=True)


def init_db():
    """啟動時檢查 Supabase 連通性與必要資料表。連不上就直接報錯。"""
    try:
        supabase_client.table("site_configs").select("key").limit(1).execute()
        supabase_client.table("save_history").select("id").limit(1).execute()
        supabase_client.table("inquiry_daily_usage").select("inquiry_code").limit(1).execute()
    except Exception as e:
        raise RuntimeError(
            "[DATABASE] Supabase 連通性檢查失敗，請確認專案已恢復且 "
            "site_configs / save_history / inquiry_daily_usage 三張表都存在 "
            "（執行 scripts/supabase_schema.sql）："
            f" {e}"
        ) from e
    
    # 初始化預設設定（僅在資料庫中該 key 完全不存在時才補寫初始值，絕不覆蓋使用者既有設定）
    init_default_configs_if_missing()
    print("[DATABASE] Supabase active. Target tables: 'save_history', 'inquiry_daily_usage', 'site_configs'.", flush=True)


def init_default_configs_if_missing():
    """確保 site_configs 擁有初始設定。若 key 已存在於 Supabase 則絕對保留，絕不覆蓋。"""
    try:
        existing_keys = set()
        res = supabase_client.table("site_configs").select("key").execute()
        if res.data:
            existing_keys = {row["key"] for row in res.data if "key" in row}

        from bc_editor_web.carousel import DEFAULT_SLIDES
        from bc_editor_web.news import DEFAULT_NEWS
        from bc_editor_web.system_settings import DEFAULT_SYSTEM_SETTINGS

        if "carousel_config" not in existing_keys:
            set_site_config("carousel_config", DEFAULT_SLIDES)
            print("[DATABASE] Initialized carousel_config in Supabase with defaults.", flush=True)

        if "news_config" not in existing_keys:
            set_site_config("news_config", DEFAULT_NEWS)
            print("[DATABASE] Initialized news_config in Supabase with defaults.", flush=True)

        if "system_settings" not in existing_keys:
            set_site_config("system_settings", DEFAULT_SYSTEM_SETTINGS)
            print("[DATABASE] Initialized system_settings in Supabase with defaults.", flush=True)
    except Exception as e:
        print(f"[DATABASE] init_default_configs_if_missing notice: {e}", flush=True)


# --- 全站設定與快取儲存 (Site Configs: news, carousel, system_settings) ---

SITE_CONFIG_CACHE_TTL = float(os.environ.get("SITE_CONFIG_CACHE_TTL", "30"))
_site_config_cache: Dict[str, Tuple[float, Any]] = {}
_site_config_lock = threading.Lock()


def invalidate_site_config_cache(key: Optional[str] = None) -> None:
    """清除指定或全部 site_configs 記憶體快取。"""
    with _site_config_lock:
        if key is None:
            _site_config_cache.clear()
        else:
            _site_config_cache.pop(key, None)


def get_site_config(key: str, default: Any = None, *, use_cache: bool = True) -> Any:
    """
    從 Supabase site_configs 資料表讀取指定 key 的配置資料。
    附帶短效記憶體 TTL 快取（預設 30 秒）以降低跨網延遲；
    僅做唯讀查詢，絕不在此函式中自動寫入或覆蓋資料庫。
    """
    if use_cache and SITE_CONFIG_CACHE_TTL > 0:
        now = time.monotonic()
        with _site_config_lock:
            cached = _site_config_cache.get(key)
            if cached is not None and (now - cached[0]) < SITE_CONFIG_CACHE_TTL:
                return copy.deepcopy(cached[1])

    try:
        response = supabase_client.table("site_configs").select("value").eq("key", key).execute()
        if response.data and len(response.data) > 0:
            val = response.data[0].get("value")
            if val is not None:
                if SITE_CONFIG_CACHE_TTL > 0:
                    with _site_config_lock:
                        _site_config_cache[key] = (time.monotonic(), copy.deepcopy(val))
                return val
        return default
    except Exception as e:
        print(f"[DATABASE] Supabase get_site_config for '{key}' failed: {e}. Returning default.", flush=True)
        return default

def set_site_config(key: str, value: Any) -> bool:
    """
    將指定 key 的配置資料寫入 Supabase site_configs 資料表，並同步更新記憶體快取。
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        supabase_client.table("site_configs").upsert({
            "key": key,
            "value": value,
            "updated_at": now_iso
        }).execute()
        if SITE_CONFIG_CACHE_TTL > 0:
            with _site_config_lock:
                _site_config_cache[key] = (time.monotonic(), copy.deepcopy(value))
        return True
    except Exception as e:
        print(f"[DATABASE] Supabase upsert site_config for '{key}' failed: {e}. Trying select/update/insert.", flush=True)
        try:
            chk = supabase_client.table("site_configs").select("key").eq("key", key).execute()
            if chk.data and len(chk.data) > 0:
                supabase_client.table("site_configs").update({
                    "value": value,
                    "updated_at": now_iso
                }).eq("key", key).execute()
            else:
                supabase_client.table("site_configs").insert({
                    "key": key,
                    "value": value,
                    "updated_at": now_iso
                }).execute()
            if SITE_CONFIG_CACHE_TTL > 0:
                with _site_config_lock:
                    _site_config_cache[key] = (time.monotonic(), copy.deepcopy(value))
            return True
        except Exception as e2:
            print(f"[DATABASE] Supabase fallback set_site_config for '{key}' failed: {e2}", flush=True)
            return False

def insert_save_history(inquiry_code: str, transfer_code: str, confirmation_code: str, country_code: str, game_version: str, save_data_b64: str, summary: dict):
    enc_transfer = encryptor.encrypt(transfer_code)
    enc_confirmation = encryptor.encrypt(confirmation_code)
    enc_save_b64 = encryptor.encrypt(save_data_b64)
    try:
        supabase_client.table("save_history").insert({
            "inquiry_code": inquiry_code,
            "transfer_code": enc_transfer,
            "confirmation_code": enc_confirmation,
            "country_code": country_code,
            "game_version": game_version,
            "save_data_b64": enc_save_b64,
            "summary": summary
        }).execute()
    except Exception as e:
        print(f"[DATABASE] Supabase insert failed: {e}", flush=True)
        raise e

def get_save_history():
    try:
        response = supabase_client.table("save_history") \
            .select("id, inquiry_code, transfer_code, confirmation_code, country_code, game_version, created_at, summary") \
            .order("created_at", desc=True) \
            .execute()

        result = []
        for row in (response.data or []):
            created_at = row.get("created_at", "")
            if "T" in created_at:
                created_at = created_at.replace("T", " ").split(".")[0].split("+")[0]
            result.append({
                "id": row["id"],
                "inquiry_code": row["inquiry_code"],
                "transfer_code": encryptor.decrypt(row.get("transfer_code")),
                "confirmation_code": encryptor.decrypt(row.get("confirmation_code")),
                "country_code": row["country_code"],
                "game_version": row["game_version"],
                "created_at": created_at,
                "summary": row["summary"] or {}
            })
        return result
    except Exception as e:
        print(f"[DATABASE] Supabase select failed: {e}", flush=True)
        raise e

def get_save_record(record_id: int):
    try:
        response = supabase_client.table("save_history") \
            .select("*") \
            .eq("id", record_id) \
            .execute()
        if not response.data:
            return None
        row = response.data[0]
        created_at = row.get("created_at", "")
        if "T" in created_at:
            created_at = created_at.replace("T", " ").split(".")[0].split("+")[0]
        return {
            "id": row["id"],
            "inquiry_code": row["inquiry_code"],
            "transfer_code": encryptor.decrypt(row.get("transfer_code")),
            "confirmation_code": encryptor.decrypt(row.get("confirmation_code")),
            "country_code": row["country_code"],
            "game_version": row["game_version"],
            "created_at": created_at,
            "save_data_b64": encryptor.decrypt(row.get("save_data_b64")),
            "summary": row["summary"] or {}
        }
    except Exception as e:
        print(f"[DATABASE] Supabase select single record failed: {e}", flush=True)
        return None

def delete_save_record(record_id: int):
    try:
        supabase_client.table("save_history").delete().eq("id", record_id).execute()
    except Exception as e:
        print(f"[DATABASE] Supabase delete failed: {e}", flush=True)
        raise e

def toggle_pin_record(record_id: int):
    record = get_save_record(record_id)
    if not record:
        raise Exception("找不到指定的存檔紀錄")
    summary = record.get("summary", {})
    new_pinned = not summary.get("is_pinned", False)
    summary["is_pinned"] = new_pinned

    try:
        supabase_client.table("save_history").update({"summary": summary}).eq("id", record_id).execute()
    except Exception as e:
        print(f"[DATABASE] Supabase update pin failed: {e}", flush=True)
        raise e
    return new_pinned


# --- 詢問碼每日使用次數限制 (Inquiry Code Daily Limit) ---

def get_inquiry_daily_count(inquiry_code: str, date_str: str) -> int:
    if not inquiry_code:
        return 0
    try:
        response = supabase_client.table("inquiry_daily_usage") \
            .select("count") \
            .eq("inquiry_code", inquiry_code) \
            .eq("usage_date", date_str) \
            .execute()
        if response.data and len(response.data) > 0:
            return int(response.data[0].get("count", 0))
        return 0
    except Exception as e:
        print(f"[DATABASE] Supabase get_inquiry_daily_count warning: {e}", flush=True)
        return 0

def increment_inquiry_daily_count(inquiry_code: str, date_str: str) -> int:
    if not inquiry_code:
        return 1
    try:
        chk = supabase_client.table("inquiry_daily_usage") \
            .select("count") \
            .eq("inquiry_code", inquiry_code) \
            .eq("usage_date", date_str) \
            .execute()
        if chk.data and len(chk.data) > 0:
            current_cnt = int(chk.data[0].get("count", 0))
            new_cnt = current_cnt + 1
            supabase_client.table("inquiry_daily_usage").update({
                "count": new_cnt,
                "last_used_at": datetime.now(timezone.utc).isoformat()
            }).eq("inquiry_code", inquiry_code).eq("usage_date", date_str).execute()
            return new_cnt
        else:
            supabase_client.table("inquiry_daily_usage").insert({
                "inquiry_code": inquiry_code,
                "usage_date": date_str,
                "count": 1,
                "last_used_at": datetime.now(timezone.utc).isoformat()
            }).execute()
            return 1
    except Exception as e:
        print(f"[DATABASE] Supabase increment_inquiry_daily_count warning: {e}", flush=True)
        return 1

def get_today_inquiry_usage(date_str: str) -> list:
    try:
        response = supabase_client.table("inquiry_daily_usage") \
            .select("inquiry_code, usage_date, count, last_used_at") \
            .eq("usage_date", date_str) \
            .order("last_used_at", desc=True) \
            .execute()
        return response.data or []
    except Exception as e:
        print(f"[DATABASE] Supabase get_today_inquiry_usage warning: {e}", flush=True)
        return []

def reset_inquiry_daily_usage(inquiry_code: str = None, date_str: str = None):
    try:
        query = supabase_client.table("inquiry_daily_usage").delete()
        if inquiry_code and date_str:
            query = query.eq("inquiry_code", inquiry_code).eq("usage_date", date_str)
        elif date_str:
            query = query.eq("usage_date", date_str)
        elif inquiry_code:
            query = query.eq("inquiry_code", inquiry_code)
        else:
            query = query.neq("inquiry_code", "__non_existing__")
        query.execute()
        return
    except Exception as e:
        print(f"[DATABASE] Supabase reset_inquiry_daily_usage warning: {e}", flush=True)
        return


# --- IP 安全鎖定狀態持久化 (ip_lockouts) ---

def get_ip_lockout(ip: str) -> Optional[dict]:
    try:
        response = supabase_client.table("ip_lockouts").select("*").eq("ip", ip).execute()
        if response.data and len(response.data) > 0:
            return response.data[0]
        return None
    except Exception:
        return None

def set_ip_lockout(ip: str, failed_attempts: int, locked_until: float):
    try:
        supabase_client.table("ip_lockouts").upsert({
            "ip": ip,
            "failed_attempts": failed_attempts,
            "locked_until": locked_until,
            "last_failed": time.time()
        }).execute()
    except Exception as e:
        print(f"[DATABASE] set_ip_lockout failed: {e}", flush=True)

def clear_ip_lockout(ip: str):
    try:
        supabase_client.table("ip_lockouts").delete().eq("ip", ip).execute()
    except Exception as e:
        print(f"[DATABASE] clear_ip_lockout failed: {e}", flush=True)

