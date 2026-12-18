import hashlib
import os
import re
import threading
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Set, Tuple

from bc_editor_web import database
from bc_editor_web.system_settings import TZ_TW, get_today_str

# 允許前端主動上報的輕量轉換事件白名單
ALLOWED_CLIENT_EVENTS: Dict[str, str] = {
    "vip_modal_open": "vip_modal_open",
    "vip_click_ig": "vip_click_ig",
    "vip_click_line": "vip_click_line",
    "start_mod_click": "start_mod_click",
    "free_limit_prompt": "free_limit_prompt",
}

# 頁面 PV 指標鍵值對照
PAGE_METRIC_LABELS: List[Tuple[str, str]] = [
    ("pv_home", "首頁 / 修改器"),
    ("pv_guide_transfer", "引繼碼教學頁"),
    ("pv_guide_safety", "安全上限說明頁"),
    ("pv_faq", "常見問題 FAQ"),
]

_PV_KEYS: Set[str] = {k for k, _ in PAGE_METRIC_LABELS}

_BOT_UA_RE = re.compile(
    r"(bot|crawl|spider|slurp|mediapartners|facebookexternalhit|bingpreview|lighthouse|curl/|wget/|python-requests|httpx|go-http-client|headlesschrome|uptimerobot|pingdom)",
    re.IGNORECASE,
)

_HASH_SALT = os.environ.get("ANALYTICS_SALT", "bcsfe-web-analytics-v1")


def is_bot(user_agent: Optional[str]) -> bool:
    """判斷 User-Agent 是否為常見爬蟲或自動化工具，避免瀏覽數虛高。"""
    if not user_agent:
        return True
    return bool(_BOT_UA_RE.search(user_agent))


def hash_actor(kind: str, raw_value: str, date_str: Optional[str] = None) -> str:
    """
    產生單向雜湊識別碼，絕不儲存明文 IP、詢問碼或 VIP 序號。
    - visitor 類會包含 date_str（跨日自動換 hash，降低長期追蹤風險）。
    - login / upload / vip_user / vip_code 不含 date_str，以便計算 7/14/30 天跨日不重複人數。
    """
    clean_val = (raw_value or "").strip().lower()
    if kind == "visitor":
        payload = f"{_HASH_SALT}|visitor|{date_str or get_today_str()}|{clean_val}"
    else:
        payload = f"{_HASH_SALT}|{kind}|{clean_val}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:24]


def _increment_metric_sync(stat_date: str, metric_key: str, delta: int = 1) -> None:
    if delta <= 0 or not metric_key:
        return
    database.supabase_client.rpc(
        "increment_analytics_metric",
        {"p_stat_date": stat_date, "p_metric_key": metric_key, "p_delta": int(delta)},
    ).execute()


def _record_unique_sync(stat_date: str, bucket: str, actor_hash: str) -> None:
    if not bucket or not actor_hash:
        return
    database.supabase_client.rpc(
        "record_analytics_unique",
        {"p_stat_date": stat_date, "p_bucket": bucket, "p_actor_hash": actor_hash},
    ).execute()


def track_event(
    metric_key: str,
    *,
    bucket: Optional[str] = None,
    actor_raw: Optional[str] = None,
    extra_metrics: Optional[List[str]] = None,
    extra_uniques: Optional[List[Tuple[str, str]]] = None,
    date_str: Optional[str] = None,
    delta: int = 1,
) -> bool:
    """
    同步寫入統計事件至 Supabase（完全容錯，失敗僅印警告，絕不拋錯影響主流程）。
    """
    stat_date = date_str or get_today_str()
    try:
        keys = [metric_key] + list(extra_metrics or [])
        for k in keys:
            if k:
                _increment_metric_sync(stat_date, k, delta)

        if bucket and actor_raw:
            _record_unique_sync(stat_date, bucket, hash_actor(bucket, actor_raw, stat_date))

        for u_bucket, u_raw in (extra_uniques or []):
            if u_bucket and u_raw:
                _record_unique_sync(stat_date, u_bucket, hash_actor(u_bucket, u_raw, stat_date))
        return True
    except Exception as e:
        print(f"[ANALYTICS] track_event warning ({metric_key}): {e}", flush=True)
        return False


def schedule_track_event(
    metric_key: str,
    *,
    bucket: Optional[str] = None,
    actor_raw: Optional[str] = None,
    extra_metrics: Optional[List[str]] = None,
    extra_uniques: Optional[List[Tuple[str, str]]] = None,
    date_str: Optional[str] = None,
    delta: int = 1,
) -> None:
    """以 daemon 執行緒背景寫入統計，確保不增加任何 API 延遲。"""
    t = threading.Thread(
        target=track_event,
        kwargs={
            "metric_key": metric_key,
            "bucket": bucket,
            "actor_raw": actor_raw,
            "extra_metrics": extra_metrics,
            "extra_uniques": extra_uniques,
            "date_str": date_str,
            "delta": delta,
        },
        daemon=True,
    )
    t.start()


def _date_range_list(days: int, end_date_str: Optional[str] = None) -> List[str]:
    days = max(1, min(90, int(days)))
    if end_date_str:
        end_dt = datetime.strptime(end_date_str, "%Y-%m-%d").replace(tzinfo=TZ_TW)
    else:
        end_dt = datetime.now(TZ_TW)
    return [(end_dt - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(days - 1, -1, -1)]


def _pct(num: int, denom: int) -> float:
    if denom <= 0:
        return 0.0
    return round((num / denom) * 100.0, 1)


def get_analytics_summary(days: int = 7) -> Dict[str, Any]:
    """
    彙總近 N 天的流量、實際修改人數、VIP 使用人數與轉換漏斗。
    """
    days = max(1, min(90, int(days)))
    dates = _date_range_list(days)
    start_date = dates[0]

    # 初始化每日結構
    daily_metrics: Dict[str, Dict[str, int]] = {d: {} for d in dates}
    daily_uniques: Dict[str, Dict[str, Set[str]]] = {
        d: {"visitor": set(), "login": set(), "upload": set(), "vip_user": set(), "vip_code": set()}
        for d in dates
    }
    overall_uniques: Dict[str, Set[str]] = {
        "visitor": set(),
        "login": set(),
        "upload": set(),
        "vip_user": set(),
        "vip_code": set(),
    }

    # 讀取彙總表
    try:
        m_resp = (
            database.supabase_client.table("analytics_daily_metrics")
            .select("stat_date, metric_key, count")
            .gte("stat_date", start_date)
            .execute()
        )
        for row in (m_resp.data or []):
            sd = row.get("stat_date")
            mk = row.get("metric_key")
            cnt = int(row.get("count") or 0)
            if sd in daily_metrics and mk:
                daily_metrics[sd][mk] = daily_metrics[sd].get(mk, 0) + cnt
    except Exception as e:
        print(f"[ANALYTICS] read metrics warning: {e}", flush=True)

    # 讀取去重表（計算每日 UV/人數與區間內不重複總人數）
    try:
        u_resp = (
            database.supabase_client.table("analytics_daily_uniques")
            .select("stat_date, bucket, actor_hash")
            .gte("stat_date", start_date)
            .execute()
        )
        for row in (u_resp.data or []):
            sd = row.get("stat_date")
            b = row.get("bucket")
            ah = row.get("actor_hash")
            if not sd or not b or not ah:
                continue
            if sd in daily_uniques and b in daily_uniques[sd]:
                daily_uniques[sd][b].add(ah)
            if b in overall_uniques:
                overall_uniques[b].add(ah)
    except Exception as e:
        print(f"[ANALYTICS] read uniques warning: {e}", flush=True)

    totals: Dict[str, int] = {}
    daily_series: List[Dict[str, Any]] = []

    for d in dates:
        dm = daily_metrics[d]
        du = daily_uniques[d]
        for k, v in dm.items():
            totals[k] = totals.get(k, 0) + v

        pv_day = sum(dm.get(pk, 0) for pk in _PV_KEYS)
        vip_clicks_day = dm.get("vip_click_ig", 0) + dm.get("vip_click_line", 0)
        daily_series.append({
            "date": d,
            "label": d[5:],  # MM-DD
            "pv": pv_day,
            "uv": len(du["visitor"]),
            "logins": len(du["login"]),
            "login_count": dm.get("login_ok", 0),
            "uploads": len(du["upload"]),
            "upload_count": dm.get("upload_ok", 0),
            "vip_users": len(du["vip_user"]),
            "vip_uploads": dm.get("vip_upload_ok", 0),
            "blocked_limit": dm.get("login_blocked_limit", 0),
            "vip_clicks": vip_clicks_day,
        })

    total_pv = sum(totals.get(pk, 0) for pk in _PV_KEYS)
    total_uv = len(overall_uniques["visitor"])
    unique_logins = len(overall_uniques["login"])
    unique_uploads = len(overall_uniques["upload"])
    unique_vip_users = len(overall_uniques["vip_user"])
    unique_vip_codes = len(overall_uniques["vip_code"])

    upload_count = totals.get("upload_ok", 0)
    vip_upload_count = totals.get("vip_upload_ok", 0)
    vip_click_ig = totals.get("vip_click_ig", 0)
    vip_click_line = totals.get("vip_click_line", 0)
    vip_total_clicks = vip_click_ig + vip_click_line
    vip_modal_open = totals.get("vip_modal_open", 0)
    vip_verify_ok = totals.get("vip_verify_ok", 0)
    vip_verify_fail = totals.get("vip_verify_fail", 0)
    blocked_limit = totals.get("login_blocked_limit", 0)
    blocked_maint = totals.get("login_blocked_maint", 0)
    login_fail = totals.get("login_fail", 0)
    free_limit_prompt = totals.get("free_limit_prompt", 0)

    funnel = [
        {"key": "uv", "label": "獨立訪客 (UV)", "count": total_uv, "rate_from_prev": 100.0},
        {"key": "login", "label": "成功登入帳號", "count": unique_logins, "rate_from_prev": _pct(unique_logins, total_uv)},
        {"key": "upload", "label": "實際修改帳號", "count": unique_uploads, "rate_from_prev": _pct(unique_uploads, unique_logins)},
        {"key": "vip_modal", "label": "打開 VIP 彈窗", "count": vip_modal_open, "rate_from_prev": _pct(vip_modal_open, total_uv)},
        {"key": "vip_click", "label": "點擊 IG / LINE 購買", "count": vip_total_clicks, "rate_from_prev": _pct(vip_total_clicks, vip_modal_open)},
        {"key": "vip_verify", "label": "VIP 序號驗證成功", "count": vip_verify_ok, "rate_from_prev": _pct(vip_verify_ok, vip_total_clicks)},
    ]

    pages = [
        {"key": k, "label": label, "count": totals.get(k, 0), "share": _pct(totals.get(k, 0), total_pv)}
        for k, label in PAGE_METRIC_LABELS
    ]

    return {
        "days": days,
        "start_date": start_date,
        "end_date": dates[-1],
        "kpis": {
            "total_pv": total_pv,
            "total_uv": total_uv,
            "unique_logins": unique_logins,
            "login_count": totals.get("login_ok", 0),
            "unique_uploads": unique_uploads,
            "upload_count": upload_count,
            "unique_vip_users": unique_vip_users,
            "unique_vip_codes": unique_vip_codes,
            "vip_upload_count": vip_upload_count,
            "vip_upload_share": _pct(vip_upload_count, upload_count),
            "vip_modal_open": vip_modal_open,
            "vip_click_ig": vip_click_ig,
            "vip_click_line": vip_click_line,
            "vip_total_clicks": vip_total_clicks,
            "vip_verify_ok": vip_verify_ok,
            "vip_verify_fail": vip_verify_fail,
            "blocked_limit": blocked_limit,
            "blocked_maint": blocked_maint,
            "login_fail": login_fail,
            "free_limit_prompt": free_limit_prompt,
            "start_mod_click": totals.get("start_mod_click", 0),
            "diagnose_free": totals.get("diagnose_free", 0),
            "diagnose_vip": totals.get("diagnose_vip", 0),
            "patch_ok": totals.get("patch_ok", 0),
        },
        "daily_series": daily_series,
        "funnel": funnel,
        "pages": pages,
    }
