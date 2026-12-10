"""
bc_editor_web/scanner.py
帳號安全性深度診斷模組
基於 account-security-analyzer Skill 的診斷協議實作
"""
from __future__ import annotations
from bcsfe import core
from datetime import datetime
import time
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    pass


# ── PONOS statusCode 對照表（與 service.py 共用邏輯）
PONOS_ERROR_MAP = {
    101: "認證失敗：轉移碼或認證碼錯誤",
    111: "帳號驗證失敗：地區或版本不符",
    104: "帳號不存在：轉移碼已失效",
    107: "伺服器維護中",
    400: "請求格式錯誤",
    429: "請求過於頻繁",
}

# ── 安全閾值常數
CATFOOD_CRITICAL = 45_000
CATFOOD_WARNING  = 40_000
RARE_TICKET_LIMIT = 299
NORMAL_TICKET_LIMIT = 999
PLATINUM_SHARD_LIMIT = 99
PLATINUM_TICKET_LIMIT = 9
LEGEND_TICKET_LIMIT = 4
XP_LIMIT = 99_999_999
LEADERSHIP_LIMIT = 999
BASE_MATERIAL_LIMIT = 9_999
TALENT_ORB_LIMIT = 998
NP_WARNING = 9_999
PLAY_HOURS_WARNING = 50_000
CAT_LEVEL_WARNING = 900
FUTURE_TIMESTAMP_GRACE_SEC = 30 * 86400
HOURS_PER_DAY_CRITICAL = 18
HOURS_PER_DAY_WARNING  = 8


def _check_gold_pass(sf: core.SaveFile, now_ts: float, issues: list[dict]) -> None:
    """Check Gold Pass (NyankoClub) and login 5100 consistency."""
    officer_pass = getattr(sf, "officer_pass", None)
    club = getattr(officer_pass, "gold_pass", None) if officer_pass is not None else None
    if club is None:
        return

    renewal_times = getattr(club, "total_renewal_times", 0) or 0
    officer_id = getattr(club, "officer_id", -1)
    state_updates = getattr(club, "total_state_updates", 0) or 0
    claimed_rewards = getattr(club, "claimed_rewards", None) or {}
    login_bonus_date = getattr(club, "login_bonus_date", 0.0) or 0.0
    time_error_end = getattr(club, "time_error_end", 0.0) or 0.0
    remaing_days_popup = getattr(club, "remaing_days_popup", 0.0) or 0.0
    first_popup_flag = bool(getattr(club, "first_popup_flag", False))
    badge_flag = bool(getattr(club, "badge_flag", False))

    date_fields = (
        "start_date_now", "end_date_now",
        "start_date_next", "end_date_next",
        "start_date_total", "end_date_total",
    )
    has_active_dates = any((getattr(club, f, 0.0) or 0.0) > 0.0 for f in date_fields)

    login_5100_count = 0
    logins_obj = getattr(sf, "logins", None)
    if logins_obj is not None and hasattr(logins_obj, "get_login"):
        try:
            login_5100 = logins_obj.get_login(5100)
            if login_5100 is not None:
                login_5100_count = getattr(login_5100, "count", 0) or 0
        except Exception:
            pass

    if renewal_times <= 0:
        if has_active_dates:
            issues.append({
                "level": "CRITICAL",
                "category": "黃金會員",
                "message": "total_renewal_times <= 0 但會員日期仍有效，可能導致遊戲異常或不顯示購買按鈕。",
            })
        residuals = []
        if officer_id > 0:
            residuals.append(f"officer_id={officer_id}")
        if state_updates != 0:
            residuals.append(f"total_state_updates={state_updates}")
        if claimed_rewards:
            residuals.append(f"claimed_rewards={claimed_rewards}")
        if login_bonus_date > 0:
            residuals.append("login_bonus_date>0")
        if time_error_end > 0:
            residuals.append("time_error_end>0")
        if remaing_days_popup > 0:
            residuals.append("remaing_days_popup>0")
        if first_popup_flag or badge_flag:
            residuals.append("popup/badge_flag=True")
        if login_5100_count > 0:
            residuals.append(f"login_5100={login_5100_count}")
        if residuals:
            issues.append({
                "level": "WARNING",
                "category": "黃金會員",
                "message": f"未持有會員但仍有殘留狀態（{', '.join(residuals)}），可能導致進度條顯示已領完。",
            })
    else:
        start_now = getattr(club, "start_date_now", 0.0) or 0.0
        end_now = getattr(club, "end_date_now", 0.0) or 0.0
        end_total = getattr(club, "end_date_total", 0.0) or 0.0
        if officer_id <= 0:
            issues.append({
                "level": "WARNING",
                "category": "黃金會員",
                "message": f"total_renewal_times={renewal_times} 但 officer_id={officer_id} 無效。",
            })
        if end_now < start_now or end_total < end_now:
            issues.append({
                "level": "WARNING",
                "category": "黃金會員",
                "message": "黃金會員日期區間矛盾（end_date_now < start_date_now 或 end_date_total < end_date_now）。",
            })
        if state_updates != renewal_times:
            issues.append({
                "level": "WARNING",
                "category": "黃金會員",
                "message": f"total_state_updates ({state_updates}) 與 total_renewal_times ({renewal_times}) 未對齊。",
            })
        if login_bonus_date > now_ts + 86400 and claimed_rewards:
            issues.append({
                "level": "CRITICAL",
                "category": "黃金會員",
                "message": "login_bonus_date 落在未來且 claimed_rewards 非空，可能導致每日會員獎勵無法領取。",
            })


def _check_future_timestamps(sf: core.SaveFile, now_ts: float, issues: list[dict]) -> None:
    """Detect timestamps abnormally far in the future (> 30 days)."""
    fields = (
        "timestamp", "g_timestamp", "g_servertimestamp",
        "energy_penalty_timestamp", "last_checked_energy_recovery_time",
        "last_checked_reward_time", "last_checked_expedition_time",
        "last_checked_zombie_time", "last_checked_castle_time",
    )
    future_hits = []
    for field in fields:
        val = getattr(sf, field, None)
        if isinstance(val, (int, float)) and not isinstance(val, bool) and val > now_ts + FUTURE_TIMESTAMP_GRACE_SEC:
            days_ahead = round((val - now_ts) / 86400, 1)
            future_hits.append(f"{field}(+{days_ahead}天)")
    if future_hits:
        issues.append({
            "level": "WARNING",
            "category": "時間戳異常",
            "message": f"偵測到未來時間戳超過 30 天：{', '.join(future_hits)}。",
        })


def _check_cats_and_materials(sf: core.SaveFile, issues: list[dict]) -> int:
    """Check cat unlock/level anomalies, base materials, and talent orbs. Returns unlocked cat count."""
    unlocked_cats = 0
    cats_obj = getattr(sf, "cats", None)
    cat_list = getattr(cats_obj, "cats", None) if cats_obj is not None else None
    if cat_list:
        contradiction_count = 0
        overlevel_count = 0
        for cat in cat_list:
            unlocked = bool(getattr(cat, "unlocked", 0))
            upgrade = getattr(cat, "upgrade", None)
            base = getattr(upgrade, "base", 0) or 0
            plus = getattr(upgrade, "plus", 0) or 0
            unlocked_forms = getattr(cat, "unlocked_forms", 0) or 0
            current_form = getattr(cat, "current_form", 0) or 0
            if unlocked:
                unlocked_cats += 1
            elif base > 0 or plus > 0 or unlocked_forms > 0 or current_form > 0:
                contradiction_count += 1
            if (base + 1 + plus) > CAT_LEVEL_WARNING:
                overlevel_count += 1

        if contradiction_count > 0:
            issues.append({
                "level": "WARNING",
                "category": "貓咪資料",
                "message": f"有 {contradiction_count} 隻未解鎖貓咪仍帶有升級或型態資料。",
            })
        if overlevel_count > 5:
            issues.append({
                "level": "CRITICAL",
                "category": "貓咪資料",
                "message": f"有 {overlevel_count} 隻貓咪總等級超過 {CAT_LEVEL_WARNING}。",
            })
        elif overlevel_count > 0:
            issues.append({
                "level": "WARNING",
                "category": "貓咪資料",
                "message": f"有 {overlevel_count} 隻貓咪總等級超過 {CAT_LEVEL_WARNING}。",
            })

    ototo = getattr(sf, "ototo", None)
    base_mats = getattr(ototo, "base_materials", None) if ototo is not None else None
    mat_list = getattr(base_mats, "materials", None) if base_mats is not None else None
    if mat_list:
        over_mats = [getattr(m, "amount", 0) or 0 for m in mat_list if (getattr(m, "amount", 0) or 0) > BASE_MATERIAL_LIMIT]
        if over_mats:
            issues.append({
                "level": "WARNING",
                "category": "基地素材",
                "message": f"有 {len(over_mats)} 項基地素材超過安全上限 {BASE_MATERIAL_LIMIT}。",
            })

    talent_orbs = getattr(sf, "talent_orbs", None)
    orbs_dict = getattr(talent_orbs, "orbs", None) if talent_orbs is not None else None
    if isinstance(orbs_dict, dict):
        over_orbs = [getattr(o, "value", 0) or 0 for o in orbs_dict.values() if (getattr(o, "value", 0) or 0) > TALENT_ORB_LIMIT]
        if over_orbs:
            issues.append({
                "level": "WARNING",
                "category": "本能珠",
                "message": f"有 {len(over_orbs)} 種本能珠數量超過上限 {TALENT_ORB_LIMIT}。",
            })

    return unlocked_cats


def run_diagnosis(sf: core.SaveFile) -> dict:
    """
    對一個已載入的 SaveFile 執行完整的安全性診斷。
    回傳結構化字典，方便 API 序列化或 CLI 輸出。
    """
    report = {
        "identity": {},
        "resources": [],
        "activity": {},
        "flags": [],
        "verdict": "SAFE",   # SAFE | WARNING | CRITICAL
    }
    issues = []  # List[dict]：{level, category, message}

    # ── 1. Identity & Timestamps ──────────────────────────────────────────
    identity = {
        "inquiry_code": getattr(sf, "inquiry_code", "N/A"),
        "internal_save_date": str(getattr(sf, "date", "N/A")),
        "unix_timestamp": getattr(sf, "timestamp", 0),
        "game_version": sf.game_version.to_string() if hasattr(sf, "game_version") else "N/A",
    }

    # Nyanko Club 加入時間（帳號真實出生日期）
    try:
        club = sf.officer_pass.gold_pass
        if club and club.start_date_total > 0:
            identity["nyanko_club_join_date"] = datetime.fromtimestamp(
                club.start_date_total
            ).strftime("%Y-%m-%d %H:%M:%S")
        else:
            identity["nyanko_club_join_date"] = "N/A（未加入或資料缺失）"
    except (AttributeError, OSError, OverflowError):
        identity["nyanko_club_join_date"] = "N/A"

    # Inquiry Code 類型推斷
    iq = identity["inquiry_code"]
    if iq.startswith(("0", "1", "2", "3")):
        identity["account_type_hint"] = "老帳（查詢碼開頭為舊格式）"
    else:
        identity["account_type_hint"] = "新帳"

    report["identity"] = identity

    # ── 2. 遊玩時間計算 ───────────────────────────────────────────────────
    play_time_seconds = 0
    try:
        from bcsfe.core.game.catbase.playtime import PlayTime
        play_time_seconds = PlayTime(sf.officer_pass.play_time).seconds
    except (AttributeError, ImportError):
        pass
    play_hours = play_time_seconds / 3600

    # ── 3. 累計登入天數 ───────────────────────────────────────────────────
    total_logins = 0
    if hasattr(sf, "logins") and sf.logins.logins:
        try:
            login_1 = sf.logins.get_login(1)
            if login_1:
                total_logins = login_1.count
            else:
                counts = [l.count for l in sf.logins.logins.values()]
                total_logins = max(counts) if counts else 0
        except Exception:
            pass

    # 強度比對（Intensity Ratio）
    hours_per_day = play_hours / total_logins if total_logins > 0 else 0
    estimated_age_years = round(total_logins / 365, 2) if total_logins > 0 else 0

    report["activity"] = {
        "play_time_hours": round(play_hours, 1),
        "total_logins_days": total_logins,
        "estimated_age_years": estimated_age_years,
        "avg_hours_per_day": round(hours_per_day, 1),
    }

    now_ts = time.time()

    if play_hours > PLAY_HOURS_WARNING:
        issues.append({
            "level": "WARNING",
            "category": "遊玩時間",
            "message": f"累計遊玩時數 {round(play_hours, 1)}h 超過合理上限 {PLAY_HOURS_WARNING}h。",
        })

    if hours_per_day > HOURS_PER_DAY_CRITICAL:
        issues.append({
            "level": "CRITICAL",
            "category": "遊玩強度比對",
            "message": f"平均每日 {round(hours_per_day, 1)}h — 超越人類極限，疑為加速器或存檔移植。"
        })
    elif hours_per_day > HOURS_PER_DAY_WARNING:
        issues.append({
            "level": "WARNING",
            "category": "遊玩強度比對",
            "message": f"平均每日 {round(hours_per_day, 1)}h — 極高強度，易引起人工審查。"
        })

    # ── 4. 資源安全性檢查 ─────────────────────────────────────────────────
    cf = getattr(sf, "catfood", 0)
    cf_level = "CRITICAL" if cf >= CATFOOD_CRITICAL else ("WARNING" if cf >= CATFOOD_WARNING else "SAFE")
    report["resources"].append({"name": "貓罐頭", "value": cf, "limit": CATFOOD_CRITICAL, "level": cf_level})
    if cf_level != "SAFE":
        issues.append({"level": cf_level, "category": "貓罐頭", "message": f"貓罐頭 {cf}（上限 {CATFOOD_CRITICAL}）"})

    rt = getattr(sf, "rare_tickets", 0)
    rt_level = "WARNING" if rt > RARE_TICKET_LIMIT else "SAFE"
    report["resources"].append({"name": "金券", "value": rt, "limit": RARE_TICKET_LIMIT, "level": rt_level})
    if rt_level != "SAFE":
        issues.append({"level": "WARNING", "category": "金券", "message": f"金券 {rt} 超過建議上限 {RARE_TICKET_LIMIT}"})

    nt = getattr(sf, "normal_tickets", 0)
    nt_level = "WARNING" if nt > NORMAL_TICKET_LIMIT else "SAFE"
    report["resources"].append({"name": "銀券", "value": nt, "limit": NORMAL_TICKET_LIMIT, "level": nt_level})

    ps = getattr(sf, "platinum_shards", 0)
    ps_level = "CRITICAL" if ps > PLATINUM_SHARD_LIMIT else "SAFE"
    report["resources"].append({"name": "白金碎片", "value": ps, "limit": PLATINUM_SHARD_LIMIT, "level": ps_level})
    if ps_level != "SAFE":
        issues.append({"level": "CRITICAL", "category": "白金碎片", "message": f"白金碎片 {ps} 超過上限 {PLATINUM_SHARD_LIMIT}"})

    np_val = getattr(sf, "np", 0)
    np_level = "WARNING" if np_val > NP_WARNING else "SAFE"
    report["resources"].append({"name": "NP", "value": np_val, "limit": NP_WARNING, "level": np_level})
    if np_level != "SAFE":
        issues.append({"level": "WARNING", "category": "NP", "message": f"NP {np_val} 超過建議上限 {NP_WARNING}"})

    xp_val = getattr(sf, "xp", 0)
    xp_level = "WARNING" if xp_val > XP_LIMIT else "SAFE"
    report["resources"].append({"name": "XP", "value": xp_val, "limit": XP_LIMIT, "level": xp_level})
    if xp_level != "SAFE":
        issues.append({"level": "WARNING", "category": "XP", "message": f"XP {xp_val} 超過建議上限 {XP_LIMIT}"})

    lead_val = getattr(sf, "leadership", 0)
    lead_level = "WARNING" if lead_val > LEADERSHIP_LIMIT else "SAFE"
    report["resources"].append({"name": "統率力", "value": lead_val, "limit": LEADERSHIP_LIMIT, "level": lead_level})
    if lead_level != "SAFE":
        issues.append({"level": "WARNING", "category": "統率力", "message": f"統率力 {lead_val} 超過建議上限 {LEADERSHIP_LIMIT}"})

    pt_val = getattr(sf, "platinum_tickets", 0)
    pt_level = "WARNING" if pt_val > PLATINUM_TICKET_LIMIT else "SAFE"
    report["resources"].append({"name": "白金券", "value": pt_val, "limit": PLATINUM_TICKET_LIMIT, "level": pt_level})
    if pt_level != "SAFE":
        issues.append({"level": "WARNING", "category": "白金券", "message": f"白金券 {pt_val} 超過建議上限 {PLATINUM_TICKET_LIMIT}"})

    lt_val = getattr(sf, "legend_tickets", 0)
    lt_level = "WARNING" if lt_val > LEGEND_TICKET_LIMIT else "SAFE"
    report["resources"].append({"name": "傳說券", "value": lt_val, "limit": LEGEND_TICKET_LIMIT, "level": lt_level})
    if lt_level != "SAFE":
        issues.append({"level": "WARNING", "category": "傳說券", "message": f"傳說券 {lt_val} 超過建議上限 {LEGEND_TICKET_LIMIT}"})

    # ── 5. 封號標記 ───────────────────────────────────────────────────────
    is_banned = getattr(sf, "banned", False)
    show_ban  = getattr(sf, "show_ban_message", False)
    if is_banned:
        issues.append({"level": "CRITICAL", "category": "封號標記", "message": "硬封標記 (banned=True) 已存在！帳號已被封鎖。"})
    if show_ban:
        issues.append({"level": "WARNING", "category": "封號標記", "message": "軟封標記 (show_ban_message=True)，已收到官方警告。"})

    report["flags"] = {
        "banned": is_banned,
        "show_ban_message": show_ban,
    }

    # ── 6. 進度矛盾檢查 ───────────────────────────────────────────────────
    chapters_cleared = sum(
        1 for ch in sf.story.chapters if getattr(ch, "progress", 0) > 0
    ) if hasattr(sf, "story") else 0

    if play_hours < 10 and chapters_cleared >= 9:
        issues.append({
            "level": "CRITICAL",
            "category": "進度矛盾",
            "message": f"遊玩時數僅 {round(play_hours, 1)}h，卻已通關 {chapters_cleared} 個章節，邏輯崩潰。",
        })

    # ── 7. 黃金會員、時間戳、貓咪/素材與帳號年齡交叉檢查 ──────────────────
    _check_gold_pass(sf, now_ts, issues)
    _check_future_timestamps(sf, now_ts, issues)
    unlocked_cats = _check_cats_and_materials(sf, issues)

    tutorial_state = getattr(sf, "tutorial_state", 1)
    if tutorial_state == 0 and (chapters_cleared > 0 or unlocked_cats > 10):
        issues.append({
            "level": "CRITICAL",
            "category": "教學矛盾",
            "message": f"tutorial_state=0（未完成教學），但已有 {chapters_cleared} 個章節進度與 {unlocked_cats} 隻解鎖貓咪。",
        })

    if hasattr(sf, "logins") and getattr(sf.logins, "logins", None):
        login_dict = sf.logins.logins
        login_total_count = sum((getattr(l, "count", 0) or 0) for l in login_dict.values())
        if len(login_dict) < 5 and login_total_count < 20 and chapters_cleared >= 3:
            issues.append({
                "level": "WARNING",
                "category": "登入分布",
                "message": f"登入活動紀錄極少（login_id={len(login_dict)}, 合計={login_total_count}），但主線進度已達 {chapters_cleared} 章。",
            })

    age_timestamps = []
    nwt = getattr(sf, "next_week_timestamp", 0) or 0
    if isinstance(nwt, (int, float)) and 946684800 <= nwt <= 4102444800:
        age_timestamps.append(float(nwt))
    try:
        for k, v in vars(sf).items():
            if k.startswith("ud") and k[2:].isdigit() and isinstance(v, (int, float)) and 946684800 <= v <= 4102444800:
                age_timestamps.append(float(v))
    except TypeError:
        pass
    if age_timestamps and (now_ts - min(age_timestamps)) < 30 * 86400 and chapters_cleared >= 6:
        issues.append({
            "level": "WARNING",
            "category": "帳號年齡",
            "message": f"最早活躍時間戳（next_week/ud*）距今不足 30 天，但已推進 {chapters_cleared} 個章節。",
        })

    # ── 7. 最終裁決 ───────────────────────────────────────────────────────
    if any(i["level"] == "CRITICAL" for i in issues):
        report["verdict"] = "CRITICAL"
    elif any(i["level"] == "WARNING" for i in issues):
        report["verdict"] = "WARNING"
    else:
        report["verdict"] = "SAFE"

    report["issues"] = issues
    return report
