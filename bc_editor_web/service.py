import sys
import os
import uuid
import time
import threading
import asyncio

# 確保能加載 src 中的 bcsfe 模組 (相對於目前檔案路徑)
current_dir = os.path.dirname(os.path.abspath(__file__))
src_path = os.path.join(current_dir, "..", "src")
if src_path not in sys.path:
    sys.path.append(src_path)

try:
    from bcsfe import core
except ImportError as e:
    print(f"Error: Could not import bcsfe. If the path is correct ({src_path}), check for missing dependencies.")
    print(f"Traceback: {e}")

# 限制向 PONOS 遊戲伺服器同時發起的最大連線數，防止伺服器出口 IP 被 PONOS 防火牆封鎖
PONOS_SEMAPHORE = asyncio.Semaphore(int(os.environ.get("MAX_PONOS_CONCURRENCY", "10")))

class BCSFE_Service:
    def __init__(self):
        self.current_save: core.SaveFile | None = None
        self.server_handler: core.ServerHandler | None = None
        self.tutorial_auto_skipped = False
        self.is_vip: bool = False
        self.vip_code: str | None = None

    async def login_and_fetch(self, transfer_code: str, confirmation_code: str, country_code: str, game_version: str):
        self.tutorial_auto_skipped = False
        if transfer_code == "TEST" and confirmation_code == "0000":
            # 僅在開發/測試環境啟用
            if os.environ.get("ENABLE_TEST_MODE", "false").lower() != "true":
                return False, "測試模式已停用。"
            # 優先搜尋專案內的測試數據 (適用於雲端部署)
            test_save_path = core.Path(os.path.join(current_dir, "test_data", "SAVE_DATA"))
            # 退而求其次搜尋本地存檔路徑 (相容本地運行)
            local_save_path = core.Path.get_data_folder().add("saves").add("SAVE_DATA")
            
            target_path = test_save_path if test_save_path.exists() else local_save_path
            
            if target_path.exists():
                try:
                    data = target_path.read()
                    # 模擬模式下，如果解析失敗，提供更詳細的錯誤資訊
                    self.current_save = core.SaveFile(dt=data)
                    self.server_handler = None  # 模擬模式不連接伺服器
                    return True, "模擬測試存檔已載入"
                except Exception as e:
                    print(f"Simulation Load Error: {type(e).__name__}", flush=True)
                    return False, f"載入測試存檔失敗 (存檔可能已損毀或版本不相容): {str(e)}"
            else:
                return False, f"找不到測試用的 SAVE_DATA 檔案 (請確認路徑: {target_path})"

        cc = core.CountryCode.from_code(country_code)
        gv = core.GameVersion.from_string(game_version)
        
        # 呼叫核心下載邏輯（使用 Semaphore 限制並發連線 + to_thread 移出主 Event Loop 防止阻塞）
        async with PONOS_SEMAPHORE:
            server_handler, result = await asyncio.to_thread(
                core.ServerHandler.from_codes,
                transfer_code, 
                confirmation_code, 
                cc, 
                gv, 
                False, 
                False # 在 Render 上不保存備份檔案
            )
        
        if server_handler is None:
            if result is None:
                # response is None → 無法連線到伺服器
                reason = "無法連線至遊戲伺服器（網路逾時或防火牆阻擋）"
            else:
                # HTTP 回應不是 octet-stream → 伺服器拒絕請求（T-011：statusCode 中文對照）
                resp = result.response
                status = getattr(resp, 'status_code', '?')
                try:
                    body_json = resp.json() if resp else {}
                    ponos_code = body_json.get('statusCode', 0)
                except Exception:
                    ponos_code = 0

                # PONOS statusCode 中文對照表
                PONOS_ERROR_MAP = {
                    101: "認證失敗：轉移碼或認證碼錯誤，請重新確認後再試。",
                    111: "帳號驗證失敗：請確認地區（TW/JP/EN/KR）與遊戲版本是否正確。",
                    104: "帳號不存在：此轉移碼已失效或從未被使用過。",
                    107: "伺服器維護中：請稍後再試。",
                    400: "請求格式錯誤：請確認代碼格式（轉移碼為9位英數字）。",
                    429: "請求過於頻繁：請稍等幾分鐘後再試（防刷機制）。",
                }
                zh_reason = PONOS_ERROR_MAP.get(
                    ponos_code,
                    f"伺服器拒絕（HTTP {status}，代碼 {ponos_code}）"
                )
                reason = zh_reason
            print(f"[login] FAILED: {reason}", flush=True)
            return False, f"登入失敗：{reason}"
            
        self.server_handler = server_handler
        self.current_save = server_handler.save_file

        # 自動跳過新手教學邏輯
        if self.current_save and getattr(self.current_save, "tutorial_state", 0) == 0:
            core.StoryChapters.clear_tutorial(self.current_save)
            self.tutorial_auto_skipped = True
            print("[login] Tutorial auto-skipped for new account.", flush=True)

        return True, "成功"

    def get_talent_orbs_list(self):
        talent_orbs_list = []
        try:
            from bcsfe.core.game.catbase.talent_orbs import OrbInfoList
            orb_info_list = OrbInfoList.create(self.current_save)
            if orb_info_list:
                # ── 屬性限定 S 級本能珠（依目標種族分組） ──────────────
                groups = {}
                for i, orb in enumerate(orb_info_list.orb_info_list):
                    if not orb.target or orb.rank != "S":
                        continue

                    target = orb.target
                    target_clean = target.replace("%@", "").strip() if target else target
                    if target not in groups:
                        groups[target] = {
                            "name": f"全 S【{target_clean}】本能珠",
                            "amount": 0
                        }

                    if hasattr(self.current_save.talent_orbs, "orbs") and i in self.current_save.talent_orbs.orbs:
                        if groups[target]["amount"] == 0:
                            groups[target]["amount"] = self.current_save.talent_orbs.orbs[i].value

                for target, info in groups.items():
                    talent_orbs_list.append({
                        "id": f"ATTR_{target}",
                        "name": info["name"],
                        "amount": info["amount"]
                    })

                # ── 通用 S 級本能珠（無目標屬性，依效果名稱分組） ─────
                univ_groups = {}
                for i, orb in enumerate(orb_info_list.orb_info_list):
                    if orb.rank != "S" or orb.target:
                        continue

                    effect = orb.effect
                    effect_clean = effect.replace("%@", "").strip() if effect else effect
                    if effect not in univ_groups:
                        univ_groups[effect] = {
                            "name": f"全 S【通用】{effect_clean}",
                            "amount": 0
                        }

                    if hasattr(self.current_save.talent_orbs, "orbs") and i in self.current_save.talent_orbs.orbs:
                        if univ_groups[effect]["amount"] == 0:
                            univ_groups[effect]["amount"] = self.current_save.talent_orbs.orbs[i].value

                for effect, info in univ_groups.items():
                    talent_orbs_list.append({
                        "id": f"UNIV_{effect}",
                        "name": info["name"],
                        "amount": info["amount"]
                    })

                talent_orbs_list.sort(key=lambda x: x["name"])

        except Exception as e:
            print(f"Exception in get_talent_orbs_list: {type(e).__name__}", flush=True)
        return talent_orbs_list

    def get_save_data(self):
        if not self.current_save:
            return None
            
        return {
            "inquiry_code": getattr(self.current_save, "inquiry_code", ""),
            "catfood": getattr(self.current_save, "catfood", 0),
            "xp": getattr(self.current_save, "xp", 0),
            "np": getattr(self.current_save, "np", 0),
            "leadership": getattr(self.current_save, "leadership", 0),
            "normal_tickets": getattr(self.current_save, "normal_tickets", 0),
            "rare_tickets": getattr(self.current_save, "rare_tickets", 0),
            "platinum_tickets": getattr(self.current_save, "platinum_tickets", 0),
            "legend_tickets": getattr(self.current_save, "legend_tickets", 0),
            "platinum_shards": getattr(self.current_save, "platinum_shards", 0),
            "tutorial_cleared": getattr(self.current_save, "tutorial_state", 0) > 0,
            "battle_items": [item.amount for item in getattr(self.current_save.battle_items, "items", [])] if hasattr(self.current_save, "battle_items") else [],
            "battle_items_endless": [bool(getattr(getattr(item, "endless_item", None), "active", False)) for item in getattr(self.current_save.battle_items, "items", [])] if hasattr(self.current_save, "battle_items") else [],
            "catamins": list(getattr(self.current_save, "catamins", []) or []),
            "catseyes": list(getattr(self.current_save, "catseyes", []) or []),
            "catfruit": list(getattr(self.current_save, "catfruit", []) or []),
            "base_materials": [item.amount for item in self.current_save.ototo.base_materials.materials] if hasattr(self.current_save, "ototo") and self.current_save.ototo and hasattr(self.current_save.ototo, "base_materials") and self.current_save.ototo.base_materials else [],
            "talent_orbs": self.get_talent_orbs_list(),
            "labyrinth_medals": (
                list(getattr(self.current_save, "labyrinth_medals", []) or []) + [0, 0, 0, 0]
            )[:4] if len(getattr(self.current_save, "labyrinth_medals", []) or []) < 4 else list(self.current_save.labyrinth_medals),
            "event_lucky_tickets": getattr(self.current_save, "lucky_tickets", [0])[0] if getattr(self.current_save, "lucky_tickets", None) else 0,
            "lucky_tickets": list(getattr(self.current_save, "lucky_tickets", []) or []),
            "event_capsules": list(getattr(self.current_save, "event_capsules", []) or []),
            "event_capsules_2": list(getattr(self.current_save, "event_capsules_2", []) or []),
            "play_time": getattr(self.current_save.officer_pass, "play_time", 0) // 30 // 3600 if hasattr(self.current_save, "officer_pass") else 0,
            "gamatoto_level": getattr(getattr(self.current_save, "gamatoto", None), "level", 1),
            "shrine_level": self._get_shrine_level(),
            "gold_pass_renewal_times": getattr(
                getattr(getattr(self.current_save, "officer_pass", None), "gold_pass", None),
                "total_renewal_times",
                0,
            ),
            "banned": getattr(self.current_save, "show_ban_message", False),
            "tutorial_auto_skipped": self.tutorial_auto_skipped
        }

    def _get_shrine_level(self) -> int:
        shrine = getattr(self.current_save, "cat_shrine", None)
        if not shrine:
            return 1
        try:
            data = core.core_data.get_cat_shrine_levels(self.current_save)
            lv = data.get_level_from_xp(getattr(shrine, "xp_offering", 0))
            return int(lv) if lv else 1
        except Exception:
            return max(1, int(getattr(shrine, "dialogs", 0)) + 1)

    def _clamp(self, val, max_val, min_val=0):
        """核心安全性限制器，確保數值不溢出且不小於最小值"""
        try:
            v = int(val)
            mv = int(max_val)
            if v > mv:
                return mv
            if v < min_val:
                return min_val
            return v
        except (ValueError, TypeError):
            return min_val

    def patch_items(self, updates: dict):
        if not self.current_save:
            return False
            
        from bc_editor_web.system_settings import get_system_settings, DEFAULT_ITEM_LIMITS
        max_vals = core.core_data.max_value_manager
        sys_settings = get_system_settings()
        free_limits = sys_settings.get("item_limits") or {}
        vip_limits = sys_settings.get("vip_item_limits") or dict(DEFAULT_ITEM_LIMITS)
        if self.is_vip:
            item_limits = vip_limits
        else:
            item_limits = free_limits

        def _limit(key: str, fallback: int) -> int:
            val = item_limits.get(key)
            if val is None:
                return fallback
            try:
                return max(0, int(val))
            except (ValueError, TypeError):
                return fallback

        def _free_add_limit(key: str, fallback: int) -> int:
            val = free_limits.get(key)
            if val is None:
                return fallback
            try:
                return max(0, int(val))
            except (ValueError, TypeError):
                return fallback

        def _apply_add_limit(attr: str, add_key: str, limit_key: str) -> None:
            add_val = self._clamp(updates[add_key], _free_add_limit(limit_key, DEFAULT_ITEM_LIMITS[limit_key]))
            if add_val > 0:
                safe_cap = max(DEFAULT_ITEM_LIMITS[limit_key], int(free_limits.get(limit_key, 0) or 0))
                setattr(self.current_save, attr, min(safe_cap, max(0, int(getattr(self.current_save, attr))) + add_val))

        # 基礎物資與貨幣
        if "catfood" in updates and updates["catfood"] is not None:
            self.current_save.catfood = self._clamp(updates["catfood"], _limit("catfood", max_vals.catfood))

        if "xp" in updates and updates["xp"] is not None:
            self.current_save.xp = self._clamp(updates["xp"], _limit("xp", max_vals.xp))
        elif "xp_add" in updates and updates["xp_add"] is not None:
            _apply_add_limit("xp", "xp_add", "xp")

        if "np" in updates and updates["np"] is not None:
            self.current_save.np = self._clamp(updates["np"], _limit("np", max_vals.np))
        if "leadership" in updates and updates["leadership"] is not None:
            self.current_save.leadership = self._clamp(updates["leadership"], _limit("leadership", max_vals.leadership))

        if "normal_tickets" in updates and updates["normal_tickets"] is not None:
            self.current_save.normal_tickets = self._clamp(updates["normal_tickets"], _limit("normal_tickets", max_vals.normal_tickets))
        elif "normal_tickets_add" in updates and updates["normal_tickets_add"] is not None:
            _apply_add_limit("normal_tickets", "normal_tickets_add", "normal_tickets")

        if "rare_tickets" in updates and updates["rare_tickets"] is not None:
            self.current_save.rare_tickets = self._clamp(updates["rare_tickets"], _limit("rare_tickets", 299))
        elif "rare_tickets_add" in updates and updates["rare_tickets_add"] is not None:
            _apply_add_limit("rare_tickets", "rare_tickets_add", "rare_tickets")
        if "platinum_tickets" in updates and updates["platinum_tickets"] is not None:
            self.current_save.platinum_tickets = self._clamp(updates["platinum_tickets"], _limit("platinum_tickets", max_vals.platinum_tickets))
        if "legend_tickets" in updates and updates["legend_tickets"] is not None:
            self.current_save.legend_tickets = self._clamp(updates["legend_tickets"], _limit("legend_tickets", max_vals.legend_tickets))
        if "platinum_shards" in updates and updates["platinum_shards"] is not None:
            self.current_save.platinum_shards = self._clamp(updates["platinum_shards"], _limit("platinum_shards", 99))
            
        if "battle_items" in updates and updates["battle_items"]:
            limit = _limit("battle_items", max_vals.battle_items)
            for i, val in enumerate(updates["battle_items"]):
                if i < len(self.current_save.battle_items.items):
                    self.current_save.battle_items.items[i].amount = self._clamp(val, limit)

        if "battle_items_endless" in updates and updates["battle_items_endless"] is not None:
            if hasattr(self.current_save, "battle_items") and self.current_save.battle_items:
                from bcsfe.core.game.battle.battle_items import EndlessItem
                for i, enabled in enumerate(updates["battle_items_endless"]):
                    if i < len(self.current_save.battle_items.items):
                        item = self.current_save.battle_items.items[i]
                        if not hasattr(item, "endless_item") or item.endless_item is None:
                            item.endless_item = EndlessItem.init()
                        if enabled:
                            item.endless_item.set_duration_mins(float("inf"), 0)
                        elif item.endless_item.active:
                            item.endless_item.active = False
                            item.endless_item.unknown = False
                            item.endless_item.end = 0.0
                    
        if "catseyes" in updates and updates["catseyes"]:
            limit = _limit("catseyes", max_vals.catseyes)
            self.current_save.catseyes = [self._clamp(val, limit) for val in updates["catseyes"]]
            
        if "catfruit" in updates and updates["catfruit"]:
            limit = _limit("catfruit", max_vals.catfruit_new)
            self.current_save.catfruit = [self._clamp(val, limit) for val in updates["catfruit"]]
            
        if "catamins" in updates and updates["catamins"]:
            limit = _limit("catamins", max_vals.catamins)
            self.current_save.catamins = [self._clamp(val, limit) for val in updates["catamins"]]

        if "base_materials" in updates and updates["base_materials"]:
            from bcsfe.core.game.gamoto.base_materials import Material
            materials = self.current_save.ototo.base_materials.materials
            limit = _limit("base_materials", max_vals.base_materials)
            while len(materials) < len(updates["base_materials"]):
                materials.append(Material(0))
            for i, val in enumerate(updates["base_materials"]):
                materials[i].amount = self._clamp(val, limit)
                    
        if "talent_orbs" in updates and updates["talent_orbs"]:
            from bcsfe.core.game.catbase.talent_orbs import OrbInfoList
            orb_info_list = OrbInfoList.create(self.current_save)
            limit = _limit("talent_orbs", max_vals.talent_orbs)
            
            for key, val in updates["talent_orbs"].items():
                if isinstance(key, str) and key.startswith("ATTR_"):
                    # 屬性分組處理（種族限定 S 級）
                    target_attr = key.replace("ATTR_", "")
                    for i, orb in enumerate(orb_info_list.orb_info_list):
                        if orb.rank == "S" and orb.target == target_attr:
                            if hasattr(self.current_save, "talent_orbs"):
                                self.current_save.talent_orbs.set_orb(i, self._clamp(val, limit))
                elif isinstance(key, str) and key.startswith("UNIV_"):
                    # 通用 S 級本能珠（無目標屬性，依效果名稱匹配）
                    effect_name = key.replace("UNIV_", "")
                    for i, orb in enumerate(orb_info_list.orb_info_list):
                        if orb.rank == "S" and not orb.target and orb.effect == effect_name:
                            if hasattr(self.current_save, "talent_orbs"):
                                self.current_save.talent_orbs.set_orb(i, self._clamp(val, limit))
                else:
                    # 原始 ID 處理 (相容性)
                    if hasattr(self.current_save, "talent_orbs"):
                        try:
                            self.current_save.talent_orbs.set_orb(int(key), self._clamp(val, limit))
                        except (ValueError, TypeError):
                            continue
                        
        if "labyrinth_medals" in updates and updates["labyrinth_medals"] is not None:
            limit = max_vals.labyrinth_medals
            self.current_save.labyrinth_medals = [self._clamp(val, limit) for val in updates["labyrinth_medals"]]
            
        if "event_lucky_tickets" in updates and updates["event_lucky_tickets"] is not None:
            limit = max_vals.event_tickets
            self.current_save.lucky_tickets = [self._clamp(updates["event_lucky_tickets"], limit)]

        for ticket_attr in ("lucky_tickets", "event_capsules", "event_capsules_2"):
            if ticket_attr in updates and updates[ticket_attr] is not None:
                limit = max_vals.event_tickets
                arr = list(getattr(self.current_save, ticket_attr, []) or [])
                incoming = updates[ticket_attr]
                while len(arr) < len(incoming):
                    arr.append(0)
                for i, val in enumerate(incoming):
                    arr[i] = self._clamp(val, limit)
                setattr(self.current_save, ticket_attr, arr)
        
        if "play_time" in updates and updates["play_time"] is not None:
            # Convert hours back to frames (1 hour = 3600 seconds * 30 FPS)
            if hasattr(self.current_save, "officer_pass"):
                # 設定遊玩時間安全上限 (例如 99999 小時)
                self.current_save.officer_pass.play_time = self._clamp(updates["play_time"], 99999) * 3600 * 30
            
        if (
            "gold_pass_renewal_times" in updates
            and updates["gold_pass_renewal_times"] is not None
            and hasattr(self.current_save, "officer_pass")
            and hasattr(self.current_save.officer_pass, "gold_pass")
            and self.current_save.officer_pass.gold_pass is not None
        ):
            club = self.current_save.officer_pass.gold_pass
            try:
                val = int(updates["gold_pass_renewal_times"])
            except (ValueError, TypeError):
                val = 0
            
            if val <= 0:
                if hasattr(club, "remove_gold_pass"):
                    club.remove_gold_pass(self.current_save)
            else:
                club.total_renewal_times = self._clamp(val, 99999)
                
                officer_id = getattr(club, "officer_id", -1)
                if officer_id <= 0:
                    club.officer_id = core.NyankoClub.get_random_officer_id()
                
                import time
                import datetime
                start_date_now = int(time.time())
                total_days = 30
                end_date_now = start_date_now + int(datetime.timedelta(days=total_days).total_seconds())
                end_date_total = start_date_now + int(datetime.timedelta(days=total_days * 2).total_seconds())
                
                club.start_date_now = float(start_date_now)
                club.end_date_now = float(end_date_now)
                club.start_date_next = float(end_date_now)
                club.end_date_next = float(end_date_total)
                club.start_date_total = float(start_date_now)
                club.end_date_total = float(end_date_total)
                club.time_error_end = float(start_date_now)
                club.total_state_updates = club.total_renewal_times
                
                club.login_bonus_date = 0.0
                club.remaing_days_popup = 0.0
                club.first_popup_flag = True
                club.badge_flag = False
                club.claimed_rewards = {}
                
                if hasattr(self.current_save, "logins") and self.current_save.logins is not None:
                    login = self.current_save.logins.get_login(5100)
                    if login is not None:
                        login.count = 0

        return True

    async def patch_advanced(self, advanced: dict):
        if not self.current_save:
            return False
            
        cat_opts = advanced.get("cats")
        if cat_opts:
            if cat_opts.get("unlock_all"):
                for cat in self.current_save.cats.cats:
                    if cat.id == 673:
                        continue
                    cat.unlock(self.current_save)
            if cat_opts.get("max_level"):
                max_lv = core.Upgrade(base=80, plus=0)
                for cat in self.current_save.cats.cats:
                    if cat.id == 673:
                        continue
                    if cat.unlocked:
                        cat.set_upgrade(self.current_save, max_lv)
            if cat_opts.get("true_form"):
                cats_to_modify = [cat for cat in self.current_save.cats.cats if cat.unlocked and cat.id != 673]
                self.current_save.cats.true_form_cats(self.current_save, cats_to_modify, force=False, set_current_forms=True)
            if cat_opts.get("fourth_form"):
                cats_to_modify = [cat for cat in self.current_save.cats.cats if cat.unlocked and cat.id != 673]
                self.current_save.cats.fourth_form_cats(self.current_save, cats_to_modify, force=False, set_current_forms=True)
            if cat_opts.get("max_talents"):
                for cat in self.current_save.cats.cats:
                    if cat.id == 673:
                        continue
                    if cat.unlocked and cat.talents:
                        for talent in cat.talents:
                            talent.level = 10
            
            # 獲得特定貓咪 (批次) — T-010：加入結構化驗證與錯誤回報，並支援單隻滿等 / 本能滿等
            cat_ids_to_unlock = cat_opts.get("unlock_cat_ids")
            single_cat_opts = cat_opts.get("single_cat_options") or {}
            if cat_ids_to_unlock and isinstance(cat_ids_to_unlock, list):
                total_cats = len(self.current_save.cats.cats)
                unlock_results = []  # 收集每個 ID 的處理結果

                single_max_lv = bool(single_cat_opts.get("max_level"))
                single_max_talents = bool(single_cat_opts.get("max_talents"))
                raw_base = single_cat_opts.get("base_level")
                raw_plus = single_cat_opts.get("plus_level")
                custom_base = self._clamp(raw_base, 80, min_val=1) if raw_base is not None else 80
                custom_plus = self._clamp(raw_plus, 90, min_val=0) if raw_plus is not None else 0

                for raw_entry in cat_ids_to_unlock:
                    raw_str = str(raw_entry).strip()
                    if not raw_str:
                        continue

                    try:
                        # 驗證格式：只允許 "數字" 或 "數字-數字"
                        parts = raw_str.split("-")
                        if not parts[0].isdigit():
                            unlock_results.append({"id": raw_str, "ok": False, "msg": "格式錯誤（應為 ID 或 ID-形態）"})
                            continue

                        cat_id = int(parts[0])
                        target_form = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else 1

                        # 驗證 ID 範圍
                        if cat_id < 0 or cat_id >= total_cats:
                            unlock_results.append({
                                "id": raw_str, "ok": False,
                                "msg": f"ID {cat_id} 超出範圍（此存檔最大為 {total_cats - 1}）"
                            })
                            continue

                        # 驗證形態範圍
                        if target_form < 1 or target_form > 4:
                            unlock_results.append({"id": raw_str, "ok": False, "msg": f"形態 {target_form} 無效（需為 1~4）"})
                            continue

                        cat = self.current_save.cats.cats[cat_id]
                        cat.unlock(self.current_save)

                        # 同步等級與形態
                        if single_max_lv:
                            cat.set_upgrade(self.current_save, core.Upgrade(base=custom_base, plus=custom_plus))
                        elif target_form >= 4:
                            cat.set_upgrade(self.current_save, core.Upgrade(base=60, plus=0))
                        elif target_form >= 3:
                            cat.set_upgrade(self.current_save, core.Upgrade(base=30, plus=0))
                        elif target_form >= 2:
                            cat.set_upgrade(self.current_save, core.Upgrade(base=10, plus=0))

                        if target_form > 1:
                            cat.set_form(target_form - 1, self.current_save)

                        if single_max_talents and getattr(cat, "talents", None):
                            for talent in cat.talents:
                                talent.level = 10

                        unlock_results.append({"id": raw_str, "ok": True, "msg": f"ID {cat_id} 解鎖成功（形態 {target_form}）"})

                    except Exception as e:
                        unlock_results.append({"id": raw_str, "ok": False, "msg": f"未知錯誤：{str(e)}"})

                # 記錄結果至 instance 供 API 層讀取
                self._last_unlock_results = unlock_results
                failed = [r for r in unlock_results if not r["ok"]]
                if failed:
                    print(f"[patch_advanced] 以下貓咪解鎖失敗：{failed}", flush=True)

        tech_opts = advanced.get("tech") or {}
        prog_opts = advanced.get("progress")
        if prog_opts:
            if prog_opts.get("max_gamatoto"):
                # 校準 Gamatoto 上限至 130
                self.current_save.gamatoto.level = 130
                self.current_save.gamatoto.xp = 99999999
            elif "gamatoto_level" in prog_opts and prog_opts["gamatoto_level"] is not None:
                self.current_save.gamatoto.level = self._clamp(prog_opts["gamatoto_level"], 130, min_val=1)
            if prog_opts.get("best_gamatoto_members"):
                from bcsfe.core.game.gamoto.gamatoto import Helper, Helpers
                members_name = core.GamatotoMembersName(self.current_save)
                legend_members = members_name.get_all_rarity(4)
                helpers = []
                if legend_members:
                    # 取前 10 個傳說級隊員
                    for member in legend_members[:10]:
                        helpers.append(Helper(member.member_id))
                self.current_save.gamatoto.helpers = Helpers(helpers)
            else:
                add_gold = int(prog_opts.get("add_gold_helpers") or 0)
                add_legend = int(prog_opts.get("add_legend_helpers") or 0)
                if (add_gold > 0 or add_legend > 0) and hasattr(self.current_save, "gamatoto"):
                    from bcsfe.core.game.gamoto.gamatoto import Helper, Helpers
                    members_name = core.GamatotoMembersName(self.current_save)
                    current_helpers = list(getattr(getattr(self.current_save.gamatoto, "helpers", None), "helpers", []) or [])
                    new_helpers = []
                    if add_legend > 0:
                        legend_pool = members_name.get_all_rarity(4) or []
                        for i in range(min(10, add_legend)):
                            if legend_pool:
                                new_helpers.append(Helper(legend_pool[i % len(legend_pool)].member_id))
                    if add_gold > 0:
                        gold_pool = members_name.get_all_rarity(3) or []
                        for i in range(min(10, add_gold)):
                            if gold_pool:
                                new_helpers.append(Helper(gold_pool[i % len(gold_pool)].member_id))
                    merged = (new_helpers + current_helpers)[:10]
                    self.current_save.gamatoto.helpers = Helpers(merged)

        shrine_opts = advanced.get("shrine") or {}
        if shrine_opts and hasattr(self.current_save, "cat_shrine") and self.current_save.cat_shrine is not None:
            shrine = self.current_save.cat_shrine
            if shrine_opts.get("max_shrine") or shrine_opts.get("shrine_level") is not None:
                shrine.appear()
                target_lv = None
                xp_val = None
                try:
                    shrine_data = core.core_data.get_cat_shrine_levels(self.current_save)
                    max_lv = shrine_data.get_max_level() or 100
                    if shrine_opts.get("max_shrine"):
                        target_lv = max_lv
                    else:
                        target_lv = self._clamp(shrine_opts.get("shrine_level"), max_lv, min_val=1)
                    xp_val = shrine_data.get_xp_from_level(target_lv)
                except Exception:
                    max_lv = 100
                    target_lv = max_lv if shrine_opts.get("max_shrine") else self._clamp(shrine_opts.get("shrine_level"), max_lv, min_val=1)
                if xp_val is not None:
                    shrine.xp_offering = xp_val
                shrine.dialogs = max(0, (target_lv or 1) - 1)

        ototo_opts = advanced.get("ototo") or {}
        if ototo_opts and hasattr(self.current_save, "ototo") and self.current_save.ototo is not None:
            cannons_obj = getattr(self.current_save.ototo, "cannons", None)
            if cannons_obj and getattr(cannons_obj, "cannons", None):
                do_max = bool(ototo_opts.get("max_all_cannons"))
                raw_lv = ototo_opts.get("cannon_level")
                if do_max or raw_lv is not None:
                    recipe = None
                    try:
                        from bcsfe.core.game.gamoto.ototo import CastleRecipeUnlock
                        recipe = CastleRecipeUnlock(self.current_save)
                    except Exception:
                        recipe = None
                    for cid, cannon in cannons_obj.cannons.items():
                        cannon.development = max(getattr(cannon, "development", 0), 3)
                        for pid in range(len(cannon.levels)):
                            part_max = None
                            if recipe is not None:
                                try:
                                    part_max = recipe.get_max_level(cid, pid)
                                except Exception:
                                    part_max = None
                            if not part_max:
                                part_max = 30
                            if do_max:
                                cannon.levels[pid] = part_max
                            else:
                                cannon.levels[pid] = self._clamp(raw_lv, part_max, min_val=1)

        special_opts = advanced.get("special") or {}
        if special_opts.get("all_cat_full"):
            max_lv = core.Upgrade(base=80, plus=0)
            cats_to_modify = []
            for cat in self.current_save.cats.cats:
                if cat.id == 673:
                    continue
                cat.unlock(self.current_save)
                cat.set_upgrade(self.current_save, max_lv)
                cats_to_modify.append(cat)
            self.current_save.cats.fourth_form_cats(self.current_save, cats_to_modify, force=False, set_current_forms=True)

        if tech_opts.get("max_all_tech") or special_opts.get("max_tech_full"):
            max_tech = core.Upgrade(base=30, plus=10)
            for skill in self.current_save.special_skills.skills:
                skill.upgrade = max_tech
        elif tech_opts.get("max_skill_ids") and hasattr(self.current_save, "special_skills"):
            valid_skills = self.current_save.special_skills.get_valid_skills()
            max_tech = core.Upgrade(base=30, plus=10)
            for raw_sid in tech_opts["max_skill_ids"]:
                try:
                    sid = int(raw_sid)
                except (ValueError, TypeError):
                    continue
                if 0 <= sid < len(valid_skills):
                    self.current_save.special_skills.set_upgrade(
                        sid, max_tech, max_base=30, max_plus=10
                    )

        return True

    def patch_stages(self, updates: dict):
        if not self.current_save:
            return False
        if updates.get("clear_tutorial"):
            core.StoryChapters.clear_tutorial(self.current_save)
            
        if updates.get("clear_world"):
            for i in range(3):
                if i < len(self.current_save.story.chapters):
                    self.current_save.story.chapters[i].clear_chapter()
                    
        if updates.get("clear_future"):
            for i in range(4, 7):
                if i < len(self.current_save.story.chapters):
                    self.current_save.story.chapters[i].clear_chapter()
                    
        if updates.get("clear_cosmos"):
            for i in range(7, 10):
                if i < len(self.current_save.story.chapters):
                    self.current_save.story.chapters[i].clear_chapter()
                
        if updates.get("clear_aku"):
            if hasattr(self.current_save, "aku"):
                aku = self.current_save.aku
                for chapters_stars in aku.chapters:
                    for chapter in chapters_stars.chapters:
                        for stage in chapter.stages:
                            stage.clear_stage()

        if updates.get("max_treasures_world"):
            for i in range(3):
                if i < len(self.current_save.story.chapters):
                    chapter = self.current_save.story.chapters[i]
                    for stage in chapter.get_valid_treasure_stages():
                        stage.set_treasure(3)
                        
        if updates.get("max_treasures_future"):
            for i in range(4, 7):
                if i < len(self.current_save.story.chapters):
                    chapter = self.current_save.story.chapters[i]
                    for stage in chapter.get_valid_treasure_stages():
                        stage.set_treasure(3)

        if updates.get("max_treasures_cosmos"):
            for i in range(7, 10):
                if i < len(self.current_save.story.chapters):
                    chapter = self.current_save.story.chapters[i]
                    for stage in chapter.get_valid_treasure_stages():
                        stage.set_treasure(3)

        clear_story_chapters = updates.get("clear_story_chapters") or []
        max_treasures_chapters = updates.get("max_treasures_chapters") or []
        if (clear_story_chapters or max_treasures_chapters) and hasattr(self.current_save, "story"):
            real_chapters = self.current_save.story.get_real_chapters()
            for idx in clear_story_chapters:
                if isinstance(idx, int) and 0 <= idx < len(real_chapters):
                    real_chapters[idx].clear_chapter()
            for idx in max_treasures_chapters:
                if isinstance(idx, int) and 0 <= idx < len(real_chapters):
                    for stage in real_chapters[idx].get_valid_treasure_stages():
                        stage.set_treasure(3)

        if updates.get("unlock_aku_realm") and hasattr(self.current_save, "event_stages"):
            for stage_id in (255, 256, 257, 258, 265, 266, 268):
                try:
                    self.current_save.event_stages.clear_map(1, stage_id, 0, False)
                except Exception:
                    pass

        if updates.get("clear_sol_all") and hasattr(self.current_save, "event_stages"):
            sol_group = self.current_save.event_stages.chapters[0] if len(self.current_save.event_stages.chapters) > 0 else None
            if sol_group and getattr(sol_group, "chapters", None):
                for map_idx in range(len(sol_group.chapters)):
                    sol_group.clear_chapter(map_idx, increment=False)
        elif updates.get("clear_sol_chapters") and hasattr(self.current_save, "event_stages"):
            sol_group = self.current_save.event_stages.chapters[0] if len(self.current_save.event_stages.chapters) > 0 else None
            if sol_group and getattr(sol_group, "chapters", None):
                for map_idx in updates["clear_sol_chapters"]:
                    if isinstance(map_idx, int) and 0 <= map_idx < len(sol_group.chapters):
                        sol_group.clear_chapter(map_idx, increment=False)

        if updates.get("clear_event_all") and hasattr(self.current_save, "event_stages"):
            ev_group = self.current_save.event_stages.chapters[1] if len(self.current_save.event_stages.chapters) > 1 else None
            if ev_group and getattr(ev_group, "chapters", None):
                for map_idx in range(len(ev_group.chapters)):
                    ev_group.clear_chapter(map_idx, increment=False)
        elif updates.get("clear_event_chapters") and hasattr(self.current_save, "event_stages"):
            ev_group = self.current_save.event_stages.chapters[1] if len(self.current_save.event_stages.chapters) > 1 else None
            if ev_group and getattr(ev_group, "chapters", None):
                for map_idx in updates["clear_event_chapters"]:
                    if isinstance(map_idx, int) and 0 <= map_idx < len(ev_group.chapters):
                        ev_group.clear_chapter(map_idx, increment=False)

        for attr_name, all_key, list_key in (
            ("uncanny", "clear_uncanny_all", "clear_uncanny_chapters"),
            ("zero_legends", "clear_zero_legends_all", "clear_zero_legends_chapters"),
        ):
            if hasattr(self.current_save, attr_name):
                chapters_obj = getattr(self.current_save, attr_name)
                chap_list = getattr(chapters_obj, "chapters", None)
                if chap_list is not None:
                    target_indices = None
                    if updates.get(all_key):
                        target_indices = range(len(chap_list))
                    elif updates.get(list_key):
                        target_indices = [
                            idx for idx in updates[list_key]
                            if isinstance(idx, int) and 0 <= idx < len(chap_list)
                        ]
                    if target_indices is not None:
                        for m_idx in target_indices:
                            chap_stars = chap_list[m_idx]
                            for star_chap in getattr(chap_stars, "chapters", []):
                                for stg in getattr(star_chap, "stages", []):
                                    stg.clear_stage(1)

        if updates.get("clear_outbreaks_chapters") and hasattr(self.current_save, "outbreaks"):
            outbreaks = self.current_save.outbreaks
            for cid in updates["clear_outbreaks_chapters"]:
                if isinstance(cid, int):
                    chap = outbreaks.get_chapter_from_true_id(cid)
                    if chap and getattr(chap, "outbreaks", None):
                        for stg_id in list(chap.outbreaks.keys()):
                            outbreaks.clear_outbreak(cid, stg_id, True)

        if updates.get("unlock_medals"):
            medal_names = core.core_data.get_medal_names(self.current_save)
            if medal_names and medal_names.medal_names:
                total_medals = len(medal_names.medal_names)
                for i in range(total_medals):
                    # 再次確認 medals 物件存在
                    if hasattr(self.current_save, "medals") and self.current_save.medals:
                        self.current_save.medals.add_medal(i)

        if updates.get("unlock_enemy_guide") and hasattr(self.current_save, "enemy_guide"):
            for eid in range(len(self.current_save.enemy_guide)):
                core.Enemy(eid).unlock_enemy_guide(self.current_save)

        return True

    async def upload(self):
        ret_codes = None
        old_inquiry_code = getattr(self.current_save, "inquiry_code", "") or ""
        if not self.server_handler:
            if self.current_save:
                # 模擬上傳成功
                ret_codes = ("TEST-SUCCESS", "0000")
            else:
                return None, "目前無活動工作階段 (請重新登入)"
        else:
            async with PONOS_SEMAPHORE:
                ret_codes = await asyncio.to_thread(self.server_handler.get_codes)
            
        if ret_codes:
            new_inquiry_code = getattr(self.current_save, "inquiry_code", "") or ""
            if (
                self.is_vip
                and self.vip_code
                and old_inquiry_code
                and new_inquiry_code
                and old_inquiry_code.strip().lower() != new_inquiry_code.strip().lower()
            ):
                try:
                    from bc_editor_web import vip_manager
                    synced = await asyncio.to_thread(
                        vip_manager.sync_bound_inquiry,
                        self.vip_code,
                        old_inquiry_code,
                        new_inquiry_code,
                    )
                    if synced:
                        old_m = (old_inquiry_code[:4] + "****") if len(old_inquiry_code) >= 4 else "****"
                        new_m = (new_inquiry_code[:4] + "****") if len(new_inquiry_code) >= 4 else "****"
                        print(f"[VIP] 詢問碼於上傳時變更，已同步更新 VIP 綁定: {old_m} -> {new_m}", flush=True)
                except Exception as sync_err:
                    print(f"[VIP] 同步更新綁定詢問碼失敗: {sync_err}", flush=True)

            masked_tc = (ret_codes[0][:4] + "****") if len(ret_codes[0]) >= 4 else "****"
            print(f"[SUCCESS] 存檔上傳成功！轉移碼: {masked_tc}", flush=True)
            
            # 將每次修改/上傳後的存檔完全儲存至資料庫中（移入 thread pool 執行，防止阻塞主 loop）
            def _persist_history():
                try:
                    from bc_editor_web.database import insert_save_history
                    save_file = self.current_save
                    save_data_b64 = save_file.to_data().to_base_64()
                    inquiry_code = getattr(save_file, "inquiry_code", "")
                    cc = save_file.cc.get_code() if hasattr(save_file, "cc") else "tw"
                    gv = save_file.game_version.to_string() if hasattr(save_file, "game_version") else "15.5.0"
                    
                    # 建立歷史存檔摘要以供後台展示
                    summary = {
                        "catfood": getattr(save_file, "catfood", 0),
                        "xp": getattr(save_file, "xp", 0),
                        "np": getattr(save_file, "np", 0),
                        "user_rank": save_file.calculate_user_rank() if hasattr(save_file, "calculate_user_rank") else 0,
                        "leadership": getattr(save_file, "leadership", 0),
                        "normal_tickets": getattr(save_file, "normal_tickets", 0),
                        "rare_tickets": getattr(save_file, "rare_tickets", 0),
                        "platinum_tickets": getattr(save_file, "platinum_tickets", 0),
                        "legend_tickets": getattr(save_file, "legend_tickets", 0),
                        "play_time": getattr(save_file.officer_pass, "play_time", 0) // 30 // 3600 if hasattr(save_file, "officer_pass") else 0,
                        "cats_count": len([c for c in save_file.cats.cats if c.unlocked]) if hasattr(save_file, "cats") else 0,
                        "medals_count": len(save_file.medals.medal_data_1) if hasattr(save_file, "medals") and hasattr(save_file.medals, "medal_data_1") else 0,
                    }

                    insert_save_history(
                        inquiry_code=inquiry_code,
                        transfer_code=ret_codes[0],
                        confirmation_code=ret_codes[1],
                        country_code=cc,
                        game_version=gv,
                        save_data_b64=save_data_b64,
                        summary=summary
                    )
                except Exception as db_err:
                    print(f"Error saving save history to DB: {db_err}", flush=True)

            await asyncio.to_thread(_persist_history)

            return {"transfer_code": ret_codes[0], "confirmation_code": ret_codes[1]}, "成功"
        return None, "上傳至遊戲伺服器失敗，請稍後再試"


    @staticmethod
    def _reset_gold_pass_for_clone(target_save: core.SaveFile) -> None:
        """Reset gold pass and login 5100 state so cloned accounts start with unused membership."""
        officer_pass = getattr(target_save, "officer_pass", None)
        gold_pass = getattr(officer_pass, "gold_pass", None) if officer_pass is not None else None
        if gold_pass is not None and hasattr(gold_pass, "remove_gold_pass"):
            gold_pass.remove_gold_pass(target_save)

    def _clone_save_progress(self, source_save: core.SaveFile, target_save: core.SaveFile, log_prefix: str) -> None:
        """Copy progress fields from source_save to target_save while preserving identity and scrubbing timestamps."""
        import copy
        import datetime

        identity_fields = {
            "inquiry_code", "password_refresh_token", "player_id", "os_value",
            "full_gameversion", "save_data_4_hash", "backup_counter", "backup_frame",
            "order_ids", "usl1", "usl2", "transfer_code", "confirmation_code",
            "data", "save_path", "package_name", "cc", "game_version",
            "energy_penalty_timestamp", "last_checked_energy_recovery_time", "date_int",
            "server_handler",
        }
        time_fields = {
            "timestamp", "g_timestamp", "g_servertimestamp", "date", "server_timestamp",
            "g_timestamp_2", "g_servertimestamp_2", "m_gettimesave", "m_gettimesave_2",
            "m_dGetTimeSave2", "m_dGetTimeSave3", "unknown_timestamp", "last_checked_reward_time",
            "last_checked_expedition_time", "last_checked_zombie_time", "last_checked_castle_time",
            "year", "month", "day",
        }
        excluded_fields = identity_fields | time_fields

        for field, src_val in vars(source_save).items():
            if field in excluded_fields:
                continue
            try:
                setattr(target_save, field, copy.deepcopy(src_val))
            except Exception as e:
                print(f"[{log_prefix}] skip copying field '{field}': {e}", flush=True)

        for field in list(vars(target_save).keys()):
            if field not in excluded_fields and not hasattr(source_save, field):
                try:
                    delattr(target_save, field)
                except Exception:
                    pass

        current_time = time.time()
        now = datetime.datetime.fromtimestamp(current_time)
        for t_field in time_fields - {"year", "month", "day"}:
            if hasattr(target_save, t_field):
                old_val = getattr(target_save, t_field)
                if isinstance(old_val, float):
                    setattr(target_save, t_field, float(current_time))
                elif isinstance(old_val, int):
                    setattr(target_save, t_field, int(current_time))
                elif hasattr(old_val, "year") and hasattr(old_val, "month"):
                    setattr(target_save, t_field, now)

        if hasattr(target_save, "year"):
            target_save.year = now.year
            target_save.month = now.month
            target_save.day = now.day

        if hasattr(target_save, "show_ban_message"):
            target_save.show_ban_message = False
        if hasattr(target_save, "banned"):
            target_save.banned = False

        if getattr(source_save, "tutorial_state", 0) > 0:
            core.StoryChapters.clear_tutorial(target_save)

        if hasattr(target_save, "stamp_data") and target_save.stamp_data is not None:
            src_stamp = getattr(source_save, "stamp_data", None)
            if src_stamp is not None and src_stamp.current_stamp >= 30:
                target_save.stamp_data.current_stamp = 30
                target_save.stamp_data.collected_stamp = [1] * 30
            elif src_stamp is not None:
                target_save.stamp_data.current_stamp = src_stamp.current_stamp
                target_save.stamp_data.collected_stamp = copy.deepcopy(src_stamp.collected_stamp)

        self._reset_gold_pass_for_clone(target_save)
        target_save.set_hash()

    async def transplant_account(
        self,
        source_tc: str, source_cc: str,
        target_tc: str, target_cc: str,
        country_code: str, game_version: str,
    ):
        """下載來源帳與目標帳，保留目標身分指紋並移植來源進度後上傳。"""
        success, msg = await self.login_and_fetch(source_tc, source_cc, country_code, game_version)
        if not success:
            return None, f"來源帳號登入失敗：{msg}"
        source_save = self.current_save

        success, msg = await self.login_and_fetch(target_tc, target_cc, country_code, game_version)
        if not success:
            return None, f"目標帳號登入失敗：{msg}"
        target_save = self.current_save
        target_handler = self.server_handler

        self._clone_save_progress(source_save, target_save, "transplant")

        self.current_save = target_save
        if target_handler:
            target_handler.save_file = target_save
            self.server_handler = target_handler

        codes, msg_up = await self.upload()
        if not codes:
            return None, f"移植後上傳失敗：{msg_up}"

        return {
            "new_transfer_code": codes["transfer_code"],
            "new_confirmation_code": codes["confirmation_code"],
        }, "數據內容移植成功！進度已完全轉移至目標帳號。"

    async def restore_save_to_account(
        self,
        record_id: int,
        target_tc: str, target_cc: str,
        country_code: str, game_version: str,
    ):
        """還原資料庫中的存檔紀錄到指定目標帳號或自動註冊全新空殼帳號。"""
        import copy
        import base64
        from bc_editor_web.database import get_save_record

        record = get_save_record(record_id)
        if not record:
            return None, "找不到指定的存檔紀錄"

        try:
            save_bytes = base64.b64decode(record["save_data_b64"])
            source_save = core.SaveFile(dt=core.Data(save_bytes))
        except Exception as e:
            return None, f"解析歷史存檔失敗 (資料可能已損壞): {str(e)}"

        if target_tc and target_cc:
            success, msg = await self.login_and_fetch(target_tc, target_cc, country_code, game_version)
            if not success:
                return None, f"目標帳號登入失敗：{msg}"
            target_save = self.current_save
            target_handler = self.server_handler
        else:
            target_save = copy.deepcopy(source_save)
            target_save.cc = core.CountryCode.from_code(country_code)
            target_save.game_version = core.GameVersion.from_string(game_version)
            target_handler = core.ServerHandler(target_save)
            if not target_handler.create_new_account():
                return None, "自動註冊全新空殼帳號失敗，請稍後再試"

        self._clone_save_progress(source_save, target_save, "restore")

        self.current_save = target_save
        if target_handler:
            target_handler.save_file = target_save
            self.server_handler = target_handler

        codes, msg_up = await self.upload()
        if not codes:
            return None, f"還原後上傳失敗：{msg_up}"

        return {
            "new_transfer_code": codes["transfer_code"],
            "new_confirmation_code": codes["confirmation_code"],
        }, "存檔還原成功！"

class SessionManager:
    def __init__(self, timeout_minutes: float | None = None, max_sessions: int | None = None):
        self._sessions: dict[str, dict] = {}
        self._lock = threading.Lock()
        t_min = timeout_minutes if timeout_minutes is not None else float(os.environ.get("SESSION_TIMEOUT_MINUTES", 15))
        self._timeout = t_min * 60
        self._max_sessions = max_sessions if max_sessions is not None else int(os.environ.get("MAX_SESSIONS", 500))

    def create(self) -> str:
        session_id = str(uuid.uuid4())
        now = time.time()
        with self._lock:
            # 滿額自動修剪過期與最舊 session，避免記憶體暴增 (OOM)
            if len(self._sessions) >= self._max_sessions:
                expired = [
                    sid for sid, s in self._sessions.items()
                    if now - s["last_access"] > self._timeout
                ]
                for sid in expired:
                    s = self._sessions.pop(sid, None)
                    if s and s.get("service"):
                        s["service"].current_save = None
                        s["service"].server_handler = None
                # 若清理後仍超過上限，淘汰最久未存取的 10%
                if len(self._sessions) >= self._max_sessions:
                    sorted_sessions = sorted(self._sessions.items(), key=lambda x: x[1]["last_access"])
                    purge_count = max(1, int(self._max_sessions * 0.1))
                    for sid, s in sorted_sessions[:purge_count]:
                        del self._sessions[sid]
                        if s.get("service"):
                            s["service"].current_save = None
                            s["service"].server_handler = None

            self._sessions[session_id] = {
                "service": BCSFE_Service(),
                "created_at": now,
                "last_access": now,
            }
        return session_id

    def get(self, session_id: str) -> BCSFE_Service | None:
        with self._lock:
            session = self._sessions.get(session_id)
            if session is None:
                return None
            session["last_access"] = time.time()
            return session["service"]

    def delete(self, session_id: str) -> bool:
        with self._lock:
            session = self._sessions.pop(session_id, None)
            if session:
                svc = session.get("service")
                if svc:
                    svc.current_save = None
                    svc.server_handler = None
                return True
            return False

    def cleanup_expired(self) -> int:
        now = time.time()
        with self._lock:
            expired = [
                sid for sid, s in self._sessions.items()
                if now - s["last_access"] > self._timeout
            ]
            for sid in expired:
                session = self._sessions.pop(sid, None)
                if session:
                    svc = session.get("service")
                    if svc:
                        svc.current_save = None
                        svc.server_handler = None
        return len(expired)

session_manager = SessionManager()
