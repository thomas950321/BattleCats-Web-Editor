import sqlite3
import json
import os
from datetime import datetime, timezone
from typing import Any
from bc_editor_web.crypto import encryptor

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "bc_editor.db")

# Supabase integration
use_supabase = False
supabase_client = None

supabase_url = os.environ.get("SUPABASE_URL")
supabase_key = os.environ.get("SUPABASE_KEY")

if supabase_url and supabase_key:
    # 規格化 URL：去除可能多餘的 /rest/v1 與結尾斜線
    cleaned_url = supabase_url.strip()
    if "/rest/v1/" in cleaned_url:
        cleaned_url = cleaned_url.replace("/rest/v1/", "")
    elif "/rest/v1" in cleaned_url:
        cleaned_url = cleaned_url.replace("/rest/v1", "")
    cleaned_url = cleaned_url.rstrip("/")

    try:
        from supabase import create_client
        supabase_client = create_client(cleaned_url, supabase_key)
        use_supabase = True
        print(f"[DATABASE] Connected to Supabase at: {cleaned_url}", flush=True)
    except Exception as e:
        print(f"[DATABASE] Failed to initialize Supabase client: {e}. Falling back to SQLite.", flush=True)
else:
    print("[DATABASE] Supabase credentials not configured. Using local SQLite (bc_editor.db).", flush=True)


def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_sqlite_tables():
    """
    初始化本地 SQLite 資料庫表格。
    無論是否使用 Supabase，本地 SQLite 均需具備完整的表格結構，
    以作為離線暫存與每日使用次數（inquiry_daily_usage）的安全儲存。
    """
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS save_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                inquiry_code TEXT,
                transfer_code TEXT,
                confirmation_code TEXT,
                country_code TEXT,
                game_version TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                save_data_b64 TEXT,
                summary TEXT
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS inquiry_daily_usage (
                inquiry_code TEXT NOT NULL,
                usage_date TEXT NOT NULL,
                count INTEGER DEFAULT 1,
                last_used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (inquiry_code, usage_date)
            )
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS site_configs (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"[DATABASE] SQLite init tables failed: {e}", flush=True)

def init_db():
    # 永遠確保本地 SQLite 表格已被建立（離線備用）
    init_sqlite_tables()
    if use_supabase:
        print("[DATABASE] Supabase active. Target tables: 'save_history', 'inquiry_daily_usage', 'site_configs'.", flush=True)

# 模組載入時立即初始化本地資料庫表
init_db()

# --- 全站設定與快取儲存 (Site Configs: news, carousel, system_settings) ---

def get_site_config(key: str, default: Any = None) -> Any:
    """
    從資料庫讀取指定 key 的配置資料。
    優先使用 Supabase 儲存的 site_configs 資料表；
    若未啟用 Supabase 或讀取失敗，則讀取本地 SQLite 或預設值。
    """
    if use_supabase:
        try:
            response = supabase_client.table("site_configs").select("value").eq("key", key).execute()
            if response.data and len(response.data) > 0:
                val = response.data[0].get("value")
                if val is not None:
                    # 同步快取至本地 SQLite
                    try:
                        conn = get_db_connection()
                        cur = conn.cursor()
                        cur.execute("""
                            INSERT INTO site_configs (key, value, updated_at)
                            VALUES (?, ?, CURRENT_TIMESTAMP)
                            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
                        """, (key, json.dumps(val, ensure_ascii=False)))
                        conn.commit()
                        conn.close()
                    except Exception:
                        pass
                    return val
            return default
        except Exception as e:
            print(f"[DATABASE] Supabase get_site_config for '{key}' failed: {e}. Falling back to SQLite/default.", flush=True)

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT value FROM site_configs WHERE key = ?", (key,))
        row = cursor.fetchone()
        conn.close()
        if row and row["value"]:
            return json.loads(row["value"])
    except Exception as e:
        print(f"[DATABASE] SQLite get_site_config for '{key}' failed: {e}", flush=True)
    return default

def set_site_config(key: str, value: Any) -> bool:
    """
    將指定 key 的配置資料存入資料庫。
    優先寫入 Supabase site_configs，同時備份至本地 SQLite。
    """
    success = False
    if use_supabase:
        try:
            supabase_client.table("site_configs").upsert({
                "key": key,
                "value": value
            }).execute()
            success = True
        except Exception as e:
            print(f"[DATABASE] Supabase upsert site_config for '{key}' failed: {e}. Trying select/update/insert.", flush=True)
            try:
                chk = supabase_client.table("site_configs").select("key").eq("key", key).execute()
                if chk.data and len(chk.data) > 0:
                    supabase_client.table("site_configs").update({"value": value}).eq("key", key).execute()
                else:
                    supabase_client.table("site_configs").insert({"key": key, "value": value}).execute()
                success = True
            except Exception as e2:
                print(f"[DATABASE] Supabase fallback set_site_config for '{key}' failed: {e2}", flush=True)

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO site_configs (key, value, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(key) DO UPDATE SET
                value = excluded.value,
                updated_at = CURRENT_TIMESTAMP
        """, (key, json.dumps(value, ensure_ascii=False)))
        conn.commit()
        conn.close()
        if not use_supabase:
            success = True
    except Exception as e:
        print(f"[DATABASE] SQLite set_site_config for '{key}' failed: {e}", flush=True)

    return success

def insert_save_history(inquiry_code: str, transfer_code: str, confirmation_code: str, country_code: str, game_version: str, save_data_b64: str, summary: dict):
    enc_transfer = encryptor.encrypt(transfer_code)
    enc_confirmation = encryptor.encrypt(confirmation_code)
    enc_save_b64 = encryptor.encrypt(save_data_b64)
    if use_supabase:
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
    else:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO save_history (inquiry_code, transfer_code, confirmation_code, country_code, game_version, save_data_b64, summary)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (inquiry_code, enc_transfer, enc_confirmation, country_code, game_version, enc_save_b64, json.dumps(summary)))
        conn.commit()
        conn.close()

def get_save_history():
    if use_supabase:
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
    else:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT id, inquiry_code, transfer_code, confirmation_code, country_code, game_version, created_at, summary
            FROM save_history
            ORDER BY created_at DESC
        """)
        rows = cursor.fetchall()
        conn.close()
        
        result = []
        for row in rows:
            summary_val = {}
            if row["summary"]:
                try:
                    summary_val = json.loads(row["summary"])
                except Exception:
                    pass
            result.append({
                "id": row["id"],
                "inquiry_code": row["inquiry_code"],
                "transfer_code": encryptor.decrypt(row["transfer_code"]),
                "confirmation_code": encryptor.decrypt(row["confirmation_code"]),
                "country_code": row["country_code"],
                "game_version": row["game_version"],
                "created_at": row["created_at"],
                "summary": summary_val
            })
        return result

def get_save_record(record_id: int):
    if use_supabase:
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
    else:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT id, inquiry_code, transfer_code, confirmation_code, country_code, game_version, created_at, save_data_b64, summary
            FROM save_history
            WHERE id = ?
        """, (record_id,))
        row = cursor.fetchone()
        conn.close()
        if not row:
            return None
        summary_val = {}
        if row["summary"]:
            try:
                summary_val = json.loads(row["summary"])
            except Exception:
                pass
        return {
            "id": row["id"],
            "inquiry_code": row["inquiry_code"],
            "transfer_code": encryptor.decrypt(row["transfer_code"]),
            "confirmation_code": encryptor.decrypt(row["confirmation_code"]),
            "country_code": row["country_code"],
            "game_version": row["game_version"],
            "created_at": row["created_at"],
            "save_data_b64": encryptor.decrypt(row["save_data_b64"]),
            "summary": summary_val
        }

def delete_save_record(record_id: int):
    if use_supabase:
        try:
            supabase_client.table("save_history").delete().eq("id", record_id).execute()
        except Exception as e:
            print(f"[DATABASE] Supabase delete failed: {e}", flush=True)
            raise e
    else:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM save_history WHERE id = ?", (record_id,))
        conn.commit()
        conn.close()

def toggle_pin_record(record_id: int):
    record = get_save_record(record_id)
    if not record:
        raise Exception("找不到指定的存檔紀錄")
    summary = record.get("summary", {})
    new_pinned = not summary.get("is_pinned", False)
    summary["is_pinned"] = new_pinned
    
    if use_supabase:
        try:
            supabase_client.table("save_history").update({"summary": summary}).eq("id", record_id).execute()
        except Exception as e:
            print(f"[DATABASE] Supabase update pin failed: {e}", flush=True)
            raise e
    else:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("UPDATE save_history SET summary = ? WHERE id = ?", (json.dumps(summary), record_id))
        conn.commit()
        conn.close()
    return new_pinned


# --- 詢問碼每日使用次數限制 (Inquiry Code Daily Limit) ---

def get_inquiry_daily_count(inquiry_code: str, date_str: str) -> int:
    if not inquiry_code:
        return 0
    if use_supabase:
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

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "SELECT count FROM inquiry_daily_usage WHERE inquiry_code = ? AND usage_date = ?",
            (inquiry_code, date_str)
        )
        row = cursor.fetchone()
        conn.close()
        return int(row["count"]) if row else 0
    except sqlite3.OperationalError as e:
        if "no such table" in str(e).lower():
            init_sqlite_tables()
        print(f"[DATABASE] get_inquiry_daily_count warning: {e}", flush=True)
        return 0
    except Exception as e:
        print(f"[DATABASE] get_inquiry_daily_count unexpected warning: {e}", flush=True)
        return 0

def increment_inquiry_daily_count(inquiry_code: str, date_str: str) -> int:
    if not inquiry_code:
        return 1
    if use_supabase:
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

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO inquiry_daily_usage (inquiry_code, usage_date, count, last_used_at)
            VALUES (?, ?, 1, CURRENT_TIMESTAMP)
            ON CONFLICT(inquiry_code, usage_date) DO UPDATE SET
                count = count + 1,
                last_used_at = CURRENT_TIMESTAMP
        """, (inquiry_code, date_str))
        conn.commit()
        cursor.execute(
            "SELECT count FROM inquiry_daily_usage WHERE inquiry_code = ? AND usage_date = ?",
            (inquiry_code, date_str)
        )
        row = cursor.fetchone()
        conn.close()
        return int(row["count"]) if row else 1
    except sqlite3.OperationalError as e:
        if "no such table" in str(e).lower():
            init_sqlite_tables()
        print(f"[DATABASE] increment_inquiry_daily_count warning: {e}", flush=True)
        return 1
    except Exception as e:
        print(f"[DATABASE] increment_inquiry_daily_count unexpected warning: {e}", flush=True)
        return 1

def get_today_inquiry_usage(date_str: str) -> list:
    if use_supabase:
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

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "SELECT inquiry_code, usage_date, count, last_used_at FROM inquiry_daily_usage WHERE usage_date = ? ORDER BY last_used_at DESC",
            (date_str,)
        )
        rows = cursor.fetchall()
        conn.close()
        return [
            {
                "inquiry_code": r["inquiry_code"],
                "usage_date": r["usage_date"],
                "count": r["count"],
                "last_used_at": r["last_used_at"]
            }
            for r in rows
        ]
    except sqlite3.OperationalError as e:
        if "no such table" in str(e).lower():
            init_sqlite_tables()
        print(f"[DATABASE] get_today_inquiry_usage warning: {e}", flush=True)
        return []
    except Exception as e:
        print(f"[DATABASE] get_today_inquiry_usage unexpected warning: {e}", flush=True)
        return []

def reset_inquiry_daily_usage(inquiry_code: str = None, date_str: str = None):
    if use_supabase:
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

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        if inquiry_code and date_str:
            cursor.execute("DELETE FROM inquiry_daily_usage WHERE inquiry_code = ? AND usage_date = ?", (inquiry_code, date_str))
        elif date_str:
            cursor.execute("DELETE FROM inquiry_daily_usage WHERE usage_date = ?", (date_str,))
        elif inquiry_code:
            cursor.execute("DELETE FROM inquiry_daily_usage WHERE inquiry_code = ?", (inquiry_code,))
        else:
            cursor.execute("DELETE FROM inquiry_daily_usage")
        conn.commit()
        conn.close()
    except sqlite3.OperationalError as e:
        if "no such table" in str(e).lower():
            init_sqlite_tables()
        print(f"[DATABASE] reset_inquiry_daily_usage warning: {e}", flush=True)
    except Exception as e:
        print(f"[DATABASE] reset_inquiry_daily_usage unexpected warning: {e}", flush=True)
