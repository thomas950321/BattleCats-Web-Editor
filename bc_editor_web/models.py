import re
from pydantic import BaseModel, field_validator
from typing import Optional, List, Dict, Any

SAFE_URL_PATTERN = re.compile(r"^https?://", re.IGNORECASE)

def validate_safe_url(v: Optional[str]) -> str:
    if v is None:
        return ""
    val = str(v).strip()
    if not val:
        return ""
    if not SAFE_URL_PATTERN.match(val):
        raise ValueError("link_url 必須以 http:// 或 https:// 開頭")
    return val

def check_transfer_code(v: str, allow_test: bool = True) -> str:
    val = (v or "").strip()
    if allow_test and val == "TEST":
        return val
    if not re.match(r"^[a-zA-Z0-9]{9}$", val):
        raise ValueError("轉移碼必須為 9 位英數字")
    return val

def check_confirmation_code(v: str) -> str:
    val = (v or "").strip()
    if not re.match(r"^\d{4}$", val):
        raise ValueError("認證碼必須為 4 位數字")
    return val

def check_country_code(v: str) -> str:
    val = (v or "").strip().lower()
    if val not in ("tw", "en", "jp", "kr"):
        raise ValueError("國家碼必須為 tw/en/jp/kr")
    return val

class SaveLogin(BaseModel):
    transfer_code: str
    confirmation_code: str
    country_code: str = "en"
    game_version: str = "15.5.0"
    vip_code: Optional[str] = None

    @field_validator("transfer_code")
    @classmethod
    def validate_transfer_code(cls, v: str) -> str:
        return check_transfer_code(v, allow_test=True)

    @field_validator("confirmation_code")
    @classmethod
    def validate_confirmation_code(cls, v: str) -> str:
        return check_confirmation_code(v)

    @field_validator("country_code")
    @classmethod
    def validate_country_code(cls, v: str) -> str:
        return check_country_code(v)

class TransplantRequest(BaseModel):
    """移植帳號請求：把來源帳的進度移植到目標帳（空殼）中"""
    source_transfer_code: str
    source_confirmation_code: str
    target_transfer_code: str
    target_confirmation_code: str
    country_code: str = "en"
    game_version: str = "15.5.0"

    @field_validator("source_transfer_code", "target_transfer_code")
    @classmethod
    def validate_transplant_codes(cls, v: str) -> str:
        return check_transfer_code(v, allow_test=True)

    @field_validator("source_confirmation_code", "target_confirmation_code")
    @classmethod
    def validate_transplant_confirmations(cls, v: str) -> str:
        return check_confirmation_code(v)

    @field_validator("country_code")
    @classmethod
    def validate_country_code(cls, v: str) -> str:
        return check_country_code(v)

class RestoreRequest(BaseModel):
    record_id: int
    target_transfer_code: Optional[str] = None
    target_confirmation_code: Optional[str] = None
    country_code: str = "en"
    game_version: str = "15.5.0"

    @field_validator("target_transfer_code")
    @classmethod
    def validate_restore_transfer(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v != "":
            return check_transfer_code(v, allow_test=True)
        return v

    @field_validator("target_confirmation_code")
    @classmethod
    def validate_restore_confirmation(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v != "":
            return check_confirmation_code(v)
        return v

    @field_validator("country_code")
    @classmethod
    def validate_country_code(cls, v: str) -> str:
        return check_country_code(v)


class ItemUpdate(BaseModel):
    catfood: Optional[int] = None
    xp: Optional[int] = None
    xp_add: Optional[int] = None
    np: Optional[int] = None
    leadership: Optional[int] = None
    normal_tickets: Optional[int] = None
    normal_tickets_add: Optional[int] = None
    rare_tickets: Optional[int] = None
    rare_tickets_add: Optional[int] = None
    platinum_tickets: Optional[int] = None
    legend_tickets: Optional[int] = None
    platinum_shards: Optional[int] = None
    battle_items: Optional[List[int]] = None
    catamins: Optional[List[int]] = None
    catseyes: Optional[List[int]] = None
    catfruit: Optional[List[int]] = None
    base_materials: Optional[List[int]] = None
    labyrinth_medals: Optional[List[int]] = None
    talent_orbs: Optional[Dict[str, int]] = None
    event_lucky_tickets: Optional[int] = None
    lucky_tickets: Optional[List[int]] = None
    event_capsules: Optional[List[int]] = None
    event_capsules_2: Optional[List[int]] = None
    battle_items_endless: Optional[List[bool]] = None
    play_time: Optional[int] = None
    gold_pass_renewal_times: Optional[int] = None

class AdvancedOptions(BaseModel):
    cats: Optional[Dict[str, Any]] = None
    tech: Optional[Dict[str, Any]] = None
    progress: Optional[Dict[str, Any]] = None
    shrine: Optional[Dict[str, Any]] = None
    ototo: Optional[Dict[str, Any]] = None
    special: Optional[Dict[str, Any]] = None
    talent_orbs_option: Optional[str] = None

class StageOptions(BaseModel):
    clear_tutorial: Optional[bool] = None
    clear_world: Optional[bool] = None
    clear_future: Optional[bool] = None
    clear_cosmos: Optional[bool] = None
    clear_aku: Optional[bool] = None
    unlock_aku_realm: Optional[bool] = None
    max_treasures_world: Optional[bool] = None
    max_treasures_future: Optional[bool] = None
    max_treasures_cosmos: Optional[bool] = None
    clear_story_chapters: Optional[List[int]] = None
    max_treasures_chapters: Optional[List[int]] = None
    clear_sol_all: Optional[bool] = None
    clear_sol_chapters: Optional[List[int]] = None
    clear_uncanny_all: Optional[bool] = None
    clear_uncanny_chapters: Optional[List[int]] = None
    clear_zero_legends_all: Optional[bool] = None
    clear_zero_legends_chapters: Optional[List[int]] = None
    clear_event_all: Optional[bool] = None
    clear_event_chapters: Optional[List[int]] = None
    clear_outbreaks_chapters: Optional[List[int]] = None
    unlock_medals: Optional[bool] = None
    unlock_enemy_guide: Optional[bool] = None
    clear_legend: Optional[bool] = None
    clear_true_leg: Optional[bool] = None
    clear_aku_gates: Optional[bool] = None

class SavePatchRequest(BaseModel):
    items: Optional[ItemUpdate] = None
    stages: Optional[StageOptions] = None
    advanced: Optional[AdvancedOptions] = None


class CarouselSlide(BaseModel):
    id: Optional[str] = None
    title: str = "未命名活動"
    image_url: str
    image_position: Optional[str] = "center"
    link_url: Optional[str] = ""
    enabled: bool = True
    order: Optional[int] = 0

    @field_validator("link_url", mode="before")
    @classmethod
    def check_link_url(cls, v: Any) -> str:
        return validate_safe_url(v)

class CarouselUpdateRequest(BaseModel):
    slides: List[CarouselSlide]

class NewsItem(BaseModel):
    id: Optional[str] = None
    category: str = "活動"
    date: str = ""
    title: str = "未命名消息"
    image_url: str
    image_position: Optional[str] = "center"
    link_url: Optional[str] = ""
    enabled: bool = True
    order: Optional[int] = 0

    @field_validator("link_url", mode="before")
    @classmethod
    def check_link_url(cls, v: Any) -> str:
        return validate_safe_url(v)

class NewsUpdateRequest(BaseModel):
    items: List[NewsItem]

class SystemSettingsUpdateRequest(BaseModel):
    status: Optional[str] = "normal"
    maintenance_message: Optional[str] = None
    daily_limit_enabled: Optional[bool] = True
    daily_limit_count: Optional[int] = 3
    daily_limit_message: Optional[str] = None
    enable_item_mod: Optional[bool] = True
    enable_advanced_mod: Optional[bool] = True
    item_mod_disabled_message: Optional[str] = None
    advanced_mod_disabled_message: Optional[str] = None
    welcome_popup_enabled: Optional[bool] = False
    welcome_popup_title: Optional[str] = None
    welcome_popup_message: Optional[str] = None
    vip_ig_url: Optional[str] = None
    item_limits: Optional[Dict[str, int]] = None
    vip_item_limits: Optional[Dict[str, int]] = None
    advanced_feature_toggles: Optional[Dict[str, bool]] = None

    @field_validator("vip_ig_url", mode="before")
    @classmethod
    def check_vip_ig_url(cls, v: Any) -> Optional[str]:
        if v is None:
            return None
        return validate_safe_url(v)

class VipVerifyRequest(BaseModel):
    vip_code: str

class VipGenerateRequest(BaseModel):
    valid_days: int = 30
    daily_limit: int = 10
    max_total_uses: int = 0
    max_inquiries: int = 1
    note: str = ""

class AnalyticsEventRequest(BaseModel):
    event: str
