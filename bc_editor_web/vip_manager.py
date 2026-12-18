import secrets
import string
import threading
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from bc_editor_web import database

VIP_CONFIG_KEY = "vip_licenses"
VIP_AUTO_DELETE_GRACE_DAYS = 2
_vip_lock = threading.Lock()


def _is_exhausted(rec: Dict[str, Any]) -> bool:
    max_total = int(rec.get("max_total_uses") or 0)
    total_used = int(rec.get("total_used") or 0)
    return max_total > 0 and total_used >= max_total


def _cleanup_licenses_inplace(
    licenses: Dict[str, Dict[str, Any]],
    now: float,
    grace_days: int = VIP_AUTO_DELETE_GRACE_DAYS,
) -> Tuple[int, bool]:
    """
    就地檢查並清理 VIP 序號：
    - 已過期滿 grace_days 天 → 刪除
    - 額度已用完滿 grace_days 天 → 刪除
    - 額度已用完但舊資料尚未記錄 exhausted_at → 先補上 exhausted_at = now，保留完整緩衝期
    回傳：(刪除數量, 是否有變更需要寫回資料庫)
    """
    grace_seconds = max(0, int(grace_days)) * 86400
    to_delete: List[str] = []
    dirty = False

    for code, rec in licenses.items():
        if not isinstance(rec, dict):
            continue
        expires_at = float(rec.get("expires_at") or 0)
        if expires_at > 0 and now >= expires_at + grace_seconds:
            to_delete.append(code)
            continue

        if _is_exhausted(rec):
            exhausted_at = float(rec.get("exhausted_at") or 0)
            if exhausted_at <= 0:
                rec["exhausted_at"] = now
                dirty = True
            elif now >= exhausted_at + grace_seconds:
                to_delete.append(code)

    for code in to_delete:
        del licenses[code]
        dirty = True

    return len(to_delete), dirty


def purge_expired_vip_codes(
    grace_days: int = VIP_AUTO_DELETE_GRACE_DAYS,
    now: Optional[float] = None,
) -> int:
    """掃描並自動刪除過期或額度用完已滿 grace_days 天的 VIP 序號。"""
    ts = time.time() if now is None else float(now)
    with _vip_lock:
        licenses = _load_all_licenses(use_cache=False)
        deleted_count, dirty = _cleanup_licenses_inplace(licenses, ts, grace_days=grace_days)
        if dirty:
            if not _save_all_licenses(licenses):
                raise RuntimeError("自動清理 VIP 序號寫回資料庫失敗")
        return deleted_count


def _load_all_licenses(use_cache: bool = True) -> Dict[str, Dict[str, Any]]:
    data = database.get_site_config(VIP_CONFIG_KEY, default={}, use_cache=use_cache)
    if not isinstance(data, dict):
        return {}
    return dict(data)


def _save_all_licenses(licenses: Dict[str, Dict[str, Any]]) -> bool:
    return database.set_site_config(VIP_CONFIG_KEY, licenses)


def _generate_random_code(prefix: str = "BCVIP") -> str:
    alphabet = string.ascii_uppercase + string.digits
    part1 = "".join(secrets.choice(alphabet) for _ in range(4))
    part2 = "".join(secrets.choice(alphabet) for _ in range(4))
    return f"{prefix}-{part1}-{part2}"


def generate_vip_code(
    valid_days: int = 30,
    daily_limit: int = 10,
    max_total_uses: int = 0,
    max_inquiries: int = 1,
    note: str = "",
) -> Dict[str, Any]:
    """生成一組新的 VIP 序號並寫入 Supabase site_configs。daily_limit=0 代表每日不限次數。"""
    valid_days = max(0, int(valid_days))
    daily_limit = max(0, int(daily_limit))
    max_total_uses = max(0, int(max_total_uses))
    max_inquiries = max(0, int(max_inquiries))
    now = time.time()
    expires_at = (now + valid_days * 86400) if valid_days > 0 else 0.0

    with _vip_lock:
        licenses = _load_all_licenses(use_cache=False)
        code = _generate_random_code()
        while code in licenses:
            code = _generate_random_code()

        record: Dict[str, Any] = {
            "code": code,
            "valid_days": valid_days,
            "daily_limit": daily_limit,
            "max_total_uses": max_total_uses,
            "total_used": 0,
            "max_inquiries": max_inquiries,
            "bound_inquiries": [],
            "note": (note or "").strip()[:100],
            "active": True,
            "created_at": now,
            "expires_at": expires_at,
        }
        licenses[code] = record
        if not _save_all_licenses(licenses):
            raise RuntimeError("寫入 VIP 序號至資料庫失敗")
        return dict(record)


def list_vip_codes() -> List[Dict[str, Any]]:
    """列出所有 VIP 序號（依建立時間新到舊排序），並自動清理過期／用完滿兩天的序號。"""
    now = time.time()
    with _vip_lock:
        licenses = _load_all_licenses(use_cache=False)
        _, dirty = _cleanup_licenses_inplace(licenses, now, grace_days=VIP_AUTO_DELETE_GRACE_DAYS)
        if dirty:
            _save_all_licenses(licenses)
        snapshot = {k: dict(v) for k, v in licenses.items() if isinstance(v, dict)}

    result: List[Dict[str, Any]] = []
    for code, rec in snapshot.items():
        item = dict(rec)
        item.setdefault("code", code)
        expires_at = float(item.get("expires_at") or 0)
        item["is_expired"] = (expires_at > 0 and now > expires_at)
        item["is_exhausted"] = _is_exhausted(item)
        raw_bound = item.get("bound_inquiries") or []
        item["bound_inquiries_masked"] = [
            (str(c)[:4] + "****") if len(str(c)) >= 4 else "****"
            for c in raw_bound
        ]
        result.append(item)
    result.sort(key=lambda x: float(x.get("created_at") or 0), reverse=True)
    return result


def toggle_vip_code(code: str) -> Optional[Dict[str, Any]]:
    clean = (code or "").strip().upper()
    with _vip_lock:
        licenses = _load_all_licenses(use_cache=False)
        if clean not in licenses:
            return None
        licenses[clean]["active"] = not bool(licenses[clean].get("active", True))
        if not _save_all_licenses(licenses):
            raise RuntimeError("更新 VIP 序號狀態至資料庫失敗")
        return dict(licenses[clean])


def delete_vip_code(code: str) -> bool:
    clean = (code or "").strip().upper()
    with _vip_lock:
        licenses = _load_all_licenses(use_cache=False)
        if clean not in licenses:
            return False
        del licenses[clean]
        if not _save_all_licenses(licenses):
            raise RuntimeError("自資料庫刪除 VIP 序號失敗")
        return True


def sync_bound_inquiry(code: str, old_inquiry_code: str, new_inquiry_code: str) -> bool:
    """當上傳過程因憑證重建導致 inquiry_code 變更時，將 VIP 綁定清單中的舊詢問碼同步替換為新詢問碼。"""
    clean = (code or "").strip().upper()
    old_inq = (old_inquiry_code or "").strip().lower()
    new_inq = (new_inquiry_code or "").strip().lower()
    if not clean or not old_inq or not new_inq or old_inq == new_inq:
        return False

    with _vip_lock:
        licenses = _load_all_licenses(use_cache=False)
        rec = licenses.get(clean)
        if not isinstance(rec, dict):
            return False

        bound = list(rec.get("bound_inquiries") or [])
        updated: List[str] = []
        replaced = False
        seen = set()
        for entry in bound:
            norm = str(entry).strip().lower()
            if norm == old_inq:
                replaced = True
                target = new_inq
            else:
                target = norm
            if target and target not in seen:
                seen.add(target)
                updated.append(target)

        if not replaced:
            return False

        rec["bound_inquiries"] = updated
        licenses[clean] = rec
        if not _save_all_licenses(licenses):
            raise RuntimeError("同步更新 VIP 綁定詢問碼至資料庫失敗")
        return True


def validate_vip_code(
    code: Optional[str],
    inquiry_code: Optional[str] = None,
    consume: bool = False,
) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
    """
    驗證 VIP 序號是否有效。
    - 若傳入 inquiry_code 且 max_inquiries > 0，會檢查/綁定詢問碼防止多人共用。
    - 若 consume=True，會將 total_used + 1 並持久化（用於正式登入成功後）。
    """
    clean = (code or "").strip().upper()
    if not clean:
        return False, "未提供 VIP 序號", None

    with _vip_lock:
        # 涉及消耗次數或綁定詢問碼時強制繞過快取，避免多進程/併發讀取舊狀態
        need_fresh = bool(consume or (inquiry_code or "").strip())
        licenses = _load_all_licenses(use_cache=not need_fresh)
        rec = licenses.get(clean)
        if not isinstance(rec, dict):
            return False, "VIP 序號無效或不存在", None

        if not rec.get("active", True):
            return False, "此 VIP 序號已被停用", None

        now = time.time()
        expires_at = float(rec.get("expires_at") or 0)
        if expires_at > 0 and now > expires_at:
            return False, "此 VIP 序號已過期", None

        max_total = int(rec.get("max_total_uses") or 0)
        total_used = int(rec.get("total_used") or 0)
        if max_total > 0 and total_used >= max_total:
            return False, "此 VIP 序號已達總使用次數上限", None

        dirty = False
        inq = (inquiry_code or "").strip().lower()
        if inq:
            max_inq = int(rec.get("max_inquiries") or 0)
            bound = list(rec.get("bound_inquiries") or [])
            bound_norm = {str(b).strip().lower() for b in bound}
            if inq not in bound_norm:
                if max_inq > 0 and len(bound) >= max_inq:
                    return False, f"此 VIP 序號已綁定達上限（最多 {max_inq} 個遊戲帳號）", None
                bound.append(inq)
                rec["bound_inquiries"] = bound
                dirty = True

        if consume:
            rec["total_used"] = total_used + 1
            if _is_exhausted(rec) and float(rec.get("exhausted_at") or 0) <= 0:
                rec["exhausted_at"] = now
            dirty = True

        if dirty:
            licenses[clean] = rec
            if not _save_all_licenses(licenses):
                return False, "VIP 序號狀態寫入失敗，請稍後再試", None

        created_at = float(rec.get("created_at") or 0)
        created_str = "--"
        if created_at > 0:
            created_str = datetime.fromtimestamp(created_at, tz=timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M")

        expires_str = "永久有效"
        remaining_days = None
        if expires_at > 0:
            expires_str = datetime.fromtimestamp(expires_at, tz=timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M")
            remaining_days = max(0, int((expires_at - now) // 86400))

        raw_daily = rec.get("daily_limit")
        daily_limit = max(0, int(10 if raw_daily is None else raw_daily))
        bound_list = list(rec.get("bound_inquiries") or [])
        today_used = 0
        try:
            from bc_editor_web.system_settings import get_today_str
            today_str = get_today_str()
            if inq:
                today_used = database.get_inquiry_daily_count(inq, today_str)
            elif bound_list:
                today_used = max(database.get_inquiry_daily_count(b, today_str) for b in bound_list)
        except Exception:
            today_used = 0

        today_remaining = max(0, daily_limit - today_used) if daily_limit > 0 else None
        new_total_used = int(rec.get("total_used") or 0)
        total_remaining = max(0, max_total - new_total_used) if max_total > 0 else None

        info = {
            "code": clean,
            "daily_limit": daily_limit,
            "today_used": today_used,
            "today_remaining": today_remaining,
            "max_total_uses": max_total,
            "total_used": new_total_used,
            "total_remaining": total_remaining,
            "valid_days": int(rec.get("valid_days") or 0),
            "remaining_days": remaining_days,
            "created_at": created_at,
            "created_str": created_str,
            "expires_at": expires_at,
            "expires_str": expires_str,
            "max_inquiries": int(rec.get("max_inquiries") or 0),
            "bound_count": len(bound_list),
        }
        return True, "VIP 序號有效", info
