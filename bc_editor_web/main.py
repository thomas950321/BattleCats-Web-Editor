import os
import secrets
from dotenv import load_dotenv
load_dotenv()

from typing import Optional
from fastapi import FastAPI, HTTPException, Request, Header, Depends, UploadFile, File
from datetime import datetime, timezone
from fastapi.responses import JSONResponse, FileResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
# pyrefly: ignore [missing-import]
from bc_editor_web.models import SaveLogin, SavePatchRequest, TransplantRequest, RestoreRequest, CarouselUpdateRequest, NewsUpdateRequest, SystemSettingsUpdateRequest, VipVerifyRequest, VipGenerateRequest, AnalyticsEventRequest
from bc_editor_web import analytics
# pyrefly: ignore [missing-import]
from bc_editor_web.service import session_manager, BCSFE_Service
from bc_editor_web import scanner
import uvicorn
import sys

# 確保能加載 src 中的 bcsfe 模組
current_dir = os.path.dirname(os.path.abspath(__file__))
src_path = os.path.join(current_dir, "..", "src")
if src_path not in sys.path:
    sys.path.append(src_path)

from bcsfe import core

ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD")
if not ADMIN_PASSWORD:
    raise RuntimeError("ADMIN_PASSWORD must be configured")

from collections import defaultdict
import time
import threading

def get_client_ip(request: Request) -> str:
    # HF Spaces / Render 等平台在反向代理後方。
    # 僅當請求來自受信任代理時才信任 X-Forwarded-For 等 header。
    # 否則直接使用 TCP 連線來源 IP。
    client_host = request.client.host if request.client else "unknown"

    is_trusted_proxy = (
        client_host in ("127.0.0.1", "localhost", "testclient", "::1")
        or client_host.startswith("10.")
        or client_host.startswith("172.")
        or client_host.startswith("192.168.")
    )

    if not is_trusted_proxy:
        return client_host

    # 受信任代理：使用 X-Forwarded-For（取最後一個 IP，即代理添加的真實 IP）
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        ips = [ip.strip() for ip in forwarded.split(",") if ip.strip()]
        if ips:
            return ips[-1]

    # Cloudflare 環境（若使用 Cloudflare Tunnel）
    cf_ip = request.headers.get("cf-connecting-ip")
    if cf_ip and cf_ip.strip():
        return cf_ip.strip()

    true_client_ip = request.headers.get("true-client-ip")
    if true_client_ip and true_client_ip.strip():
        return true_client_ip.strip()

    return client_host

class AdminLockoutManager:
    """
    管理員密碼防暴力破解鎖定管理器 (遵循 OWASP 規範)
    - 預設連續錯誤達 3 次觸發安全鎖定
    - 預設鎖定 15 分鐘 (900 秒)，可經由 ADMIN_LOCKOUT_SECONDS 環境變數調整
    - 支援 Supabase 持久化儲存，重啟不失效；具備記憶體容錯回退
    - 依來源 IP 隔離鎖定，避免單一來源惡意嘗試導致正常管理員被阻斷 (DoS 防禦)
    """
    def __init__(self, max_attempts: int = 3, lockout_seconds: int = 900):
        self.max_attempts = max_attempts
        self.lockout_seconds = lockout_seconds
        self.records: dict[str, dict] = defaultdict(lambda: {"failed_attempts": 0, "locked_until": 0.0, "last_failed": 0.0})
        self.lock = threading.Lock()

    def _get_record(self, ip: str) -> dict:
        try:
            from bc_editor_web import database
            rec = database.get_ip_lockout(ip)
            if rec:
                return dict(rec)
        except Exception:
            pass
        return self.records.get(ip) or {"failed_attempts": 0, "locked_until": 0.0, "last_failed": 0.0}

    def _save_record(self, ip: str, rec: dict):
        self.records[ip] = rec
        try:
            from bc_editor_web import database
            database.set_ip_lockout(ip, rec["failed_attempts"], rec["locked_until"])
        except Exception:
            pass

    def check_lockout(self, ip: str) -> tuple[bool, int]:
        with self.lock:
            rec = self._get_record(ip)
            if not rec:
                return False, 0
            now = time.time()
            if rec.get("locked_until", 0) > now:
                remaining = int(rec["locked_until"] - now) + 1
                return True, remaining
            if rec.get("locked_until", 0) > 0:
                self.record_success(ip)
            return False, 0

    def record_failure(self, ip: str) -> tuple[int, int, bool]:
        """
        記錄一次密碼錯誤。
        回傳：(累積錯誤次數, 剩餘嘗試次數, 是否觸發鎖定)
        """
        now = time.time()
        with self.lock:
            rec = self._get_record(ip)
            if rec.get("failed_attempts", 0) > 0 and (now - rec.get("last_failed", 0) > self.lockout_seconds):
                rec["failed_attempts"] = 0
                rec["locked_until"] = 0.0

            rec["failed_attempts"] = rec.get("failed_attempts", 0) + 1
            rec["last_failed"] = now

            if rec["failed_attempts"] >= self.max_attempts:
                rec["locked_until"] = now + self.lockout_seconds
                self._save_record(ip, rec)
                return rec["failed_attempts"], 0, True
            else:
                remaining = self.max_attempts - rec["failed_attempts"]
                self._save_record(ip, rec)
                return rec["failed_attempts"], remaining, False

    def record_success(self, ip: str):
        """驗證成功後清除該 IP 錯誤紀錄"""
        with self.lock:
            if ip in self.records:
                del self.records[ip]
            try:
                from bc_editor_web import database
                database.clear_ip_lockout(ip)
            except Exception:
                pass

    def reset(self):
        """重設所有鎖定紀錄 (供測試或重置使用)"""
        with self.lock:
            self.records.clear()
            try:
                from bc_editor_web import database
                if hasattr(database, "supabase_client"):
                    database.supabase_client.table("ip_lockouts").delete().neq("ip", "__none__").execute()
            except Exception:
                pass

admin_lockout = AdminLockoutManager(
    max_attempts=int(os.environ.get("ADMIN_MAX_FAILED_ATTEMPTS", "3")),
    lockout_seconds=int(os.environ.get("ADMIN_LOCKOUT_SECONDS", "900"))
)

def verify_admin_password(request: Request, x_admin_password: Optional[str] = Header(None)):
    ip = get_client_ip(request)

    # 1. 檢查該 IP 是否處於鎖定狀態
    is_locked, remaining_sec = admin_lockout.check_lockout(ip)
    if is_locked:
        remaining_min = max(1, (remaining_sec + 59) // 60)
        raise HTTPException(
            status_code=429,
            detail=f"管理員密碼連續錯誤達 {admin_lockout.max_attempts} 次，該 IP 已被暫時鎖定。請於 {remaining_min} 分鐘後（約 {remaining_sec} 秒）再試。",
            headers={"Retry-After": str(remaining_sec)}
        )

    # 2. 驗證密碼
    if not x_admin_password or not secrets.compare_digest(x_admin_password, ADMIN_PASSWORD):
        if x_admin_password:
            attempts, remaining, just_locked = admin_lockout.record_failure(ip)
            if just_locked:
                lockout_min = admin_lockout.lockout_seconds // 60
                raise HTTPException(
                    status_code=429,
                    detail=f"管理員密碼連續錯誤達 {admin_lockout.max_attempts} 次！該 IP 已被安全鎖定 {lockout_min} 分鐘，期間內拒絕所有後台請求。",
                    headers={"Retry-After": str(admin_lockout.lockout_seconds)}
                )
            raise HTTPException(
                status_code=401,
                detail=f"密碼錯誤，拒絕存取（連續錯誤 {attempts}/{admin_lockout.max_attempts} 次，剩餘 {remaining} 次機會）",
                headers={"X-Admin-Remaining-Attempts": str(remaining)}
            )
        raise HTTPException(status_code=401, detail="密碼錯誤，拒絕存取")

    # 3. 驗證成功，清除錯誤計數
    admin_lockout.record_success(ip)

app = FastAPI(title="BCSFE Web Interface API")

# Same-origin requests do not need CORS. Cross-origin access is opt-in via an
# explicit allowlist, never by reflecting the request Origin header.
_allowed_origins = [
    origin.strip()
    for origin in os.environ.get("ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]
if _allowed_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Editor-Password", "X-Admin-Password", "X-Session-Token", "X-VIP-Code"],
        expose_headers=[],
    )
app.add_middleware(GZipMiddleware, minimum_size=1000)

@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path.startswith("/static/"):
        if request.query_params.get("v"):
            response.headers.setdefault("Cache-Control", "public, max-age=2592000, immutable")
        else:
            response.headers.setdefault("Cache-Control", "public, max-age=86400")
    elif path in ("/", "/faq") or path.startswith("/guide/"):
        response.headers.setdefault("Cache-Control", "no-cache")
    elif path in ("/robots.txt", "/sitemap.xml", "/manifest.json"):
        response.headers.setdefault("Cache-Control", "public, max-age=3600")
    elif path.startswith("/api/public/"):
        response.headers.setdefault("Cache-Control", "public, max-age=60")

    response.headers.setdefault("Content-Security-Policy", "default-src 'self'; script-src 'self' https://cloud.umami.is; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://cloud.umami.is https://gateway.umami.is https://api-gateway.umami.dev; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response

# --- 高並發防刷與 IP 速率限制器 ---
from collections import defaultdict
import time
import threading

class IPRateLimiter:
    def __init__(self, max_requests: int = 20, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.requests: dict[str, list[float]] = defaultdict(list)
        self.lock = threading.Lock()

    def is_allowed(self, ip: str) -> bool:
        if not ip or ip in ("127.0.0.1", "testclient", "localhost"):
            return True
        now = time.time()
        with self.lock:
            cutoff = now - self.window_seconds
            timestamps = [t for t in self.requests[ip] if t > cutoff]
            if len(timestamps) >= self.max_requests:
                self.requests[ip] = timestamps
                return False
            timestamps.append(now)
            self.requests[ip] = timestamps
            return True

    def cleanup(self):
        now = time.time()
        cutoff = now - self.window_seconds
        with self.lock:
            dead_ips = [ip for ip, ts in self.requests.items() if not ts or ts[-1] <= cutoff]
            for ip in dead_ips:
                del self.requests[ip]

login_limiter = IPRateLimiter(max_requests=int(os.environ.get("RATE_LIMIT_LOGIN", "20")), window_seconds=60)

def get_service_or_404(session_token: str) -> BCSFE_Service:
    svc = session_manager.get(session_token)
    if svc is None:
        raise HTTPException(status_code=401, detail="Session 已過期或無效，請重新登入")
    return svc

# 全域異常處理器
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    err_str = str(exc)
    user_msg = "伺服器發生未預期的錯誤。"
    if "sqlite" in err_str.lower() or "database" in err_str.lower() or "no such table" in err_str.lower():
        user_msg = "資料庫發生錯誤（可能是 Supabase 連線異常）。"
    elif "FailedToLoadError" in err_str or "ValueError" in err_str:
        user_msg = "存檔解析失敗 (可能是遊戲版本不符或存檔已損毀)。"
    
    request_id = request.headers.get("X-Request-ID", "not-provided")
    # 僅記錄錯誤類型與路徑，不記錄完整堆疊或敏感細節
    print(f"[ERROR] request_id={request_id} path={request.url.path} type={type(exc).__name__}", flush=True)
    return JSONResponse(
        status_code=500,
        content={"detail": user_msg, "request_id": request_id},
    )

# 初始化核心數據與資料庫
@app.on_event("startup")
async def startup_event():
    core.core_data.init_data()
    from bc_editor_web import database
    database.init_db()
    # 預熱首頁常用的 site_configs 快取，避免第一位訪客承擔冷查延遲
    try:
        from bc_editor_web.carousel import get_carousel_slides
        from bc_editor_web.news import get_news_list
        from bc_editor_web.system_settings import get_system_settings
        get_carousel_slides(active_only=True)
        get_news_list(active_only=True)
        get_system_settings()
    except Exception as e:
        print(f"[startup] site_configs cache warmup skipped: {e}", flush=True)

# 定期清理過期 session、IP 限制計數器（每 2 分鐘）與過期／用完滿 2 天的 VIP 序號（每 1 小時）
@app.on_event("startup")
async def schedule_session_cleanup():
    import asyncio
    async def cleanup_loop():
        tick = 0
        # 啟動時先嘗試清理一次過期／額度耗盡滿 2 天的 VIP 序號
        try:
            from bc_editor_web import vip_manager
            purged = vip_manager.purge_expired_vip_codes()
            if purged:
                print(f"[vip] startup purged {purged} expired/exhausted codes", flush=True)
        except Exception as e:
            print(f"[vip] startup purge warning: {e}", flush=True)
        while True:
            await asyncio.sleep(120)
            tick += 1
            expired = session_manager.cleanup_expired()
            if expired:
                print(f"[session] cleaned {expired} expired sessions", flush=True)
            login_limiter.cleanup()
            if tick % 30 == 0:
                try:
                    from bc_editor_web import vip_manager
                    purged = vip_manager.purge_expired_vip_codes()
                    if purged:
                        print(f"[vip] purged {purged} expired/exhausted codes", flush=True)
                except Exception as e:
                    print(f"[vip] periodic purge warning: {e}", flush=True)
    asyncio.create_task(cleanup_loop())

# 掛載靜態檔案 (使用相對路徑)
static_path = os.path.join(current_dir, "static")
app.mount("/static", StaticFiles(directory=static_path), name="static")

def _track_page_view(request: Request, metric_key: str) -> None:
    ua = request.headers.get("user-agent", "")
    if analytics.is_bot(ua):
        return
    ip = get_client_ip(request)
    analytics.schedule_track_event(metric_key, bucket="visitor", actor_raw=f"{ip}|{ua[:120]}")

@app.get("/")
async def root(request: Request):
    _track_page_view(request, "pv_home")
    return FileResponse(os.path.join(static_path, "index.html"))

@app.get("/robots.txt", include_in_schema=False)
async def robots_txt():
    return FileResponse(os.path.join(static_path, "robots.txt"), media_type="text/plain")

SITE_BASE_URL = "https://battlecats-web-editor.malaysiawest.cloudapp.azure.com"

PUBLIC_SITEMAP_PAGES = [
    ("/", "index.html", "weekly", "1.0"),
    ("/guide/transfer-code", os.path.join("guides", "transfer-code.html"), "monthly", "0.8"),
    ("/faq", os.path.join("guides", "faq.html"), "monthly", "0.8"),
    ("/guide/safety", os.path.join("guides", "safety.html"), "monthly", "0.8"),
]


def _get_file_lastmod(filepath: str) -> str:
    today = datetime.now(timezone.utc).date()
    try:
        mtime = os.path.getmtime(filepath)
        file_date = datetime.fromtimestamp(mtime, tz=timezone.utc).date()
        return min(file_date, today).isoformat()
    except OSError:
        return today.isoformat()


@app.get("/sitemap.xml", include_in_schema=False)
async def sitemap_xml():
    url_entries = []
    for route_path, rel_file, changefreq, priority in PUBLIC_SITEMAP_PAGES:
        full_path = os.path.join(static_path, rel_file)
        lastmod = _get_file_lastmod(full_path)
        url_entries.append(
            "  <url>\n"
            f"    <loc>{SITE_BASE_URL}{route_path}</loc>\n"
            f"    <lastmod>{lastmod}</lastmod>\n"
            f"    <changefreq>{changefreq}</changefreq>\n"
            f"    <priority>{priority}</priority>\n"
            "  </url>"
        )
    xml_body = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(url_entries)
        + "\n</urlset>\n"
    )
    return Response(content=xml_body, media_type="application/xml")

@app.get("/guide/transfer-code", include_in_schema=False)
async def guide_transfer_code(request: Request):
    _track_page_view(request, "pv_guide_transfer")
    return FileResponse(os.path.join(static_path, "guides", "transfer-code.html"))

@app.get("/guide/safety", include_in_schema=False)
async def guide_safety(request: Request):
    _track_page_view(request, "pv_guide_safety")
    return FileResponse(os.path.join(static_path, "guides", "safety.html"))

@app.get("/faq", include_in_schema=False)
async def faq(request: Request):
    _track_page_view(request, "pv_faq")
    return FileResponse(os.path.join(static_path, "guides", "faq.html"))
    
@app.get("/sw.js", include_in_schema=False)
async def service_worker():
    return FileResponse(
        os.path.join(static_path, "sw.js"),
        media_type="application/javascript",
        headers={"Service-Worker-Allowed": "/", "Cache-Control": "no-cache"}
    )

@app.get("/manifest.json", include_in_schema=False)
async def manifest_json():
    return FileResponse(
        os.path.join(static_path, "manifest.json"),
        media_type="application/manifest+json"
    )

@app.post("/login")
async def login(
    credentials: SaveLogin,
    request: Request,
    x_editor_password: Optional[str] = Header(None),
    x_vip_code: Optional[str] = Header(None),
):
    client_ip = get_client_ip(request)
    if not login_limiter.is_allowed(client_ip):
        raise HTTPException(status_code=429, detail="連線頻率過高，為保護系統請稍候 1 分鐘後再試。")

    from bc_editor_web.system_settings import get_system_settings, check_inquiry_daily_limit, record_inquiry_usage, DEFAULT_ITEM_LIMITS
    from bc_editor_web import vip_manager

    raw_vip_code = (credentials.vip_code or x_vip_code or "").strip()
    vip_info = None
    if raw_vip_code:
        ok, vip_err, vip_info = vip_manager.validate_vip_code(raw_vip_code, consume=False)
        if not ok:
            raise HTTPException(status_code=403, detail=vip_err)

    sys_settings = get_system_settings()
    if sys_settings.get("status") != "normal" and not vip_info:
        analytics.schedule_track_event("login_blocked_maint")
        msg = sys_settings.get("maintenance_message") or "伺服器維護中，修改器暫停開放，請稍後再試。"
        raise HTTPException(status_code=503, detail=msg)

    session_id = session_manager.create()
    svc = session_manager.get(session_id)
    success, message = await svc.login_and_fetch(
        credentials.transfer_code,
        credentials.confirmation_code,
        credentials.country_code,
        credentials.game_version
    )
    if not success:
        session_manager.delete(session_id)
        analytics.schedule_track_event("login_fail")
        raise HTTPException(status_code=400, detail=message)

    # 檢查同詢問碼（同隻帳號）每日修改次數限制
    inquiry_code = getattr(svc.current_save, "inquiry_code", "") or ""
    if vip_info:
        ok_inq, vip_inq_err, vip_info = vip_manager.validate_vip_code(raw_vip_code, inquiry_code=inquiry_code, consume=False)
        if not ok_inq:
            session_manager.delete(session_id)
            raise HTTPException(status_code=403, detail=vip_inq_err)
        allowed, limit_msg, current_count, max_limit = check_inquiry_daily_limit(
            inquiry_code, custom_max_limit=vip_info["daily_limit"]
        )
        if not allowed:
            session_manager.delete(session_id)
            raise HTTPException(status_code=429, detail=f"今日此 VIP 帳號使用次數已達上限 ({max_limit} 次)，請明日再試。")
        ok_consume, vip_consume_err, vip_info = vip_manager.validate_vip_code(
            raw_vip_code, inquiry_code=inquiry_code, consume=True
        )
        if not ok_consume or not vip_info:
            session_manager.delete(session_id)
            raise HTTPException(status_code=403, detail=vip_consume_err)
        svc.is_vip = True
        svc.vip_code = vip_info["code"]
    else:
        allowed, limit_msg, current_count, max_limit = check_inquiry_daily_limit(inquiry_code)
        if not allowed:
            session_manager.delete(session_id)
            analytics.schedule_track_event("login_blocked_limit")
            raise HTTPException(status_code=429, detail=limit_msg)

    # 累計使用次數
    new_count = record_inquiry_usage(inquiry_code)
    _extra_login_metrics = ["vip_login_ok"] if svc.is_vip else None
    _extra_login_uniques = (
        [("vip_user", inquiry_code), ("vip_code", svc.vip_code)]
        if (svc.is_vip and svc.vip_code)
        else ([("vip_user", inquiry_code)] if svc.is_vip else None)
    )
    analytics.schedule_track_event(
        "login_ok",
        bucket="login",
        actor_raw=inquiry_code,
        extra_metrics=_extra_login_metrics,
        extra_uniques=_extra_login_uniques,
    )

    return {
        "status": "success",
        "message": message,
        "session_token": session_id,
        "is_vip": svc.is_vip,
        "vip_info": vip_info,
        "vip_item_limits": (sys_settings.get("vip_item_limits") or DEFAULT_ITEM_LIMITS) if svc.is_vip else None,
        "daily_usage": {
            "current_count": new_count,
            "max_limit": max_limit
        }
    }

@app.get("/save/get")
async def get_save(x_session_token: str = Header(...)):
    svc = get_service_or_404(x_session_token)
    data = svc.get_save_data()
    if not data:
        raise HTTPException(status_code=404, detail="存檔未載入")
    return data

def check_maintenance_or_raise(is_vip: bool = False):
    if is_vip:
        return
    from bc_editor_web.system_settings import get_system_settings
    sys_settings = get_system_settings()
    if sys_settings.get("status") != "normal":
        msg = sys_settings.get("maintenance_message") or "伺服器維護中，修改器暫停開放，請稍後再試。"
        raise HTTPException(status_code=503, detail=msg)

def _has_effective_change(options) -> bool:
    """判斷一個修改選項物件是否真的要求任何變更。

    前端在每次儲存時都會送出完整的 advanced / stages 物件（裡面全部是 false），
    Pydantic 模型本身永遠是 truthy，不能直接用 `if updates.advanced` 判斷，
    否則關閉進階功能後連沒用進階功能的存檔也會被擋下。
    只有當其中有任何「真正啟用的值」才算有要求：
    - bool True、非空字串 / list / dict；
    - 明確指定的數字（含 0，例如把貓罐頭改成 0）。
    """
    if options is None:
        return False
    data = options.model_dump(exclude_none=True)

    def _effective(value) -> bool:
        if isinstance(value, bool):
            return value
        if isinstance(value, (int, float)):
            return True
        if isinstance(value, str):
            return value.strip() != ""
        if isinstance(value, (list, tuple, set)):
            return any(_effective(v) for v in value)
        if isinstance(value, dict):
            return any(_effective(v) for v in value.values())
        return value is not None

    return _effective(data)

@app.post("/save/patch")
async def patch_save(updates: SavePatchRequest, x_session_token: str = Header(...)):
    svc = get_service_or_404(x_session_token)
    check_maintenance_or_raise(svc.is_vip)
    from bc_editor_web.system_settings import get_system_settings
    sys_settings = get_system_settings()
    if not svc.is_vip:
        items_dict = updates.items.model_dump(exclude_unset=True) if updates.items else {}
        basic_keys = {"xp_add", "normal_tickets_add", "rare_tickets_add"}
        has_basic_items = any(v is not None for k, v in items_dict.items() if k in basic_keys)
        has_adv_items = any(v is not None for k, v in items_dict.items() if k not in basic_keys)

        if has_basic_items and not sys_settings.get("enable_item_mod", True):
            msg = sys_settings.get("item_mod_disabled_message") or "道具修改功能維護中，暫停開放。"
            raise HTTPException(status_code=403, detail=msg)
        if (has_adv_items or _has_effective_change(updates.stages) or _has_effective_change(updates.advanced)) and not sys_settings.get("enable_advanced_mod", True):
            msg = sys_settings.get("advanced_mod_disabled_message") or "此為 VIP 專屬進階功能，請升級 VIP 解鎖。"
            raise HTTPException(status_code=403, detail=msg)
    adv_toggles = sys_settings.get("advanced_feature_toggles") or {}

    if _has_effective_change(updates.items):
        items_payload = updates.items.model_dump(exclude_unset=True)
        # 依後台進階功能開關過濾已關閉的進階欄位（保留基礎頁 *_add 增量修改）
        item_toggle_map = {
            "catfood": "catfood",
            "xp": "xp",
            "np": "np",
            "leadership": "leadership",
            "normal_tickets": "normal_tickets",
            "rare_tickets": "rare_tickets",
            "platinum_tickets": "platinum_tickets",
            "platinum_shards": "platinum_shards",
            "legend_tickets": "legend_tickets",
            "battle_items": "battle_items",
            "battle_items_endless": "battle_items_endless",
            "catamins": "catamins",
            "catseyes": "catseyes",
            "catfruit": "catfruit",
            "base_materials": "base_materials",
            "talent_orbs": "talent_orbs",
            "lucky_tickets": "event_tickets",
            "event_capsules": "event_tickets",
            "event_capsules_2": "event_tickets",
            "labyrinth_medals": "labyrinth_medals",
            "play_time": "play_time",
            "gold_pass_renewal_times": "gold_pass_renewal",
        }
        for field_key, toggle_key in item_toggle_map.items():
            if not adv_toggles.get(toggle_key, True):
                items_payload.pop(field_key, None)
        if items_payload:
            svc.patch_items(items_payload)

    if _has_effective_change(updates.stages):
        stages_payload = updates.stages.model_dump(exclude_unset=True)
        for stage_key in (
            "clear_tutorial", "clear_world", "clear_future", "clear_cosmos", "clear_aku",
            "unlock_aku_realm",
            "max_treasures_world", "max_treasures_future", "max_treasures_cosmos",
            "unlock_medals", "unlock_enemy_guide",
        ):
            if not adv_toggles.get(stage_key, True):
                stages_payload[stage_key] = False
        if not adv_toggles.get("clear_sol", True):
            stages_payload["clear_sol_all"] = False
            stages_payload["clear_sol_chapters"] = None
        if not adv_toggles.get("clear_uncanny", True):
            stages_payload["clear_uncanny_all"] = False
            stages_payload["clear_uncanny_chapters"] = None
        if not adv_toggles.get("clear_zero_legends", True):
            stages_payload["clear_zero_legends_all"] = False
            stages_payload["clear_zero_legends_chapters"] = None
        if not adv_toggles.get("clear_event_stages", True):
            stages_payload["clear_event_all"] = False
            stages_payload["clear_event_chapters"] = None
        if not adv_toggles.get("clear_outbreaks", True):
            stages_payload["clear_outbreaks_chapters"] = None
        if stages_payload.get("clear_story_chapters"):
            stages_payload["clear_story_chapters"] = [
                c for c in stages_payload["clear_story_chapters"]
                if (0 <= c <= 2 and adv_toggles.get("clear_world", True))
                or (3 <= c <= 5 and adv_toggles.get("clear_future", True))
                or (6 <= c <= 8 and adv_toggles.get("clear_cosmos", True))
            ]
        if stages_payload.get("max_treasures_chapters"):
            stages_payload["max_treasures_chapters"] = [
                c for c in stages_payload["max_treasures_chapters"]
                if (0 <= c <= 2 and adv_toggles.get("max_treasures_world", True))
                or (3 <= c <= 5 and adv_toggles.get("max_treasures_future", True))
                or (6 <= c <= 8 and adv_toggles.get("max_treasures_cosmos", True))
            ]
        svc.patch_stages(stages_payload)

    if _has_effective_change(updates.advanced):
        adv_payload = updates.advanced.model_dump(exclude_unset=True)
        cats_dict = adv_payload.get("cats")
        if isinstance(cats_dict, dict):
            cats_toggle_map = {
                "unlock_all": "unlock_all_cats",
                "max_level": "max_level",
                "true_form": "true_form",
                "fourth_form": "fourth_form",
                "max_talents": "max_talents",
            }
            for cat_key, toggle_key in cats_toggle_map.items():
                if not adv_toggles.get(toggle_key, True):
                    cats_dict[cat_key] = False
            if not adv_toggles.get("cats_batch", True):
                cats_dict["unlock_cat_ids"] = None
                cats_dict["single_cat_options"] = None
        tech_dict = adv_payload.get("tech")
        if isinstance(tech_dict, dict) and not adv_toggles.get("max_all_tech", True):
            tech_dict["max_all_tech"] = False
            tech_dict["max_skill_ids"] = None
        prog_dict = adv_payload.get("progress")
        if isinstance(prog_dict, dict):
            if not adv_toggles.get("max_gamatoto", True):
                prog_dict["max_gamatoto"] = False
                prog_dict["gamatoto_level"] = None
            if not adv_toggles.get("best_members", True):
                prog_dict["best_gamatoto_members"] = False
                prog_dict["add_gold_helpers"] = 0
                prog_dict["add_legend_helpers"] = 0
        shrine_dict = adv_payload.get("shrine")
        if isinstance(shrine_dict, dict) and not adv_toggles.get("cat_shrine", True):
            shrine_dict["max_shrine"] = False
            shrine_dict["shrine_level"] = None
        ototo_dict = adv_payload.get("ototo")
        if isinstance(ototo_dict, dict) and not adv_toggles.get("ototo_cannons", True):
            ototo_dict["max_all_cannons"] = False
            ototo_dict["cannon_level"] = None
        await svc.patch_advanced(adv_payload)

    # T-010：回傳批次解鎖的逐一結果
    unlock_results = getattr(svc, "_last_unlock_results", None)
    response = {"status": "success", "message": "Save patched in memory"}
    if unlock_results is not None:
        failed = [r for r in unlock_results if not r["ok"]]
        response["unlock_results"] = unlock_results
        response["unlock_failed_count"] = len(failed)
        # 清除避免殘留
        svc._last_unlock_results = None
    analytics.schedule_track_event("patch_ok")
    return response

@app.get("/save/diagnose")
async def diagnose_save(x_session_token: str = Header(...)):
    """
    T-024：帳號安全性深度診斷
    對目前記憶體中的存檔執行完整安全審計（基於 account-security-analyzer Skill）。
    回傳結構化 JSON，包含身世、資源、活動強度比對與封號標記。
    """
    svc = get_service_or_404(x_session_token)
    if not svc.current_save:
        raise HTTPException(status_code=404, detail="存檔未載入，請先登入。")
    try:
        report = scanner.run_diagnosis(svc.current_save)
        analytics.schedule_track_event("diagnose_vip" if svc.is_vip else "diagnose_free")
        return {"status": "success", "report": report}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"診斷失敗 (可能是存檔格式異常或資料不齊全)：{str(e)}")

@app.post("/save/upload")
async def upload_save(x_session_token: str = Header(...)):
    svc = get_service_or_404(x_session_token)
    check_maintenance_or_raise(svc.is_vip)
    inquiry_code = getattr(svc.current_save, "inquiry_code", "") or ""
    is_vip = bool(svc.is_vip)
    result, message = await svc.upload()
    if not result:
        raise HTTPException(status_code=400, detail=message)
    analytics.schedule_track_event(
        "upload_ok",
        bucket="upload",
        actor_raw=inquiry_code or result.get("transfer_code", ""),
        extra_metrics=["vip_upload_ok"] if is_vip else None,
        extra_uniques=[("vip_user", inquiry_code)] if (is_vip and inquiry_code) else None,
    )
    # 上傳成功後清除 session（一次性使用）
    session_manager.delete(x_session_token)
    return {
        "status": "success",
        "new_transfer_code": result["transfer_code"],
        "new_confirmation_code": result["confirmation_code"]
    }


@app.post("/save/transplant", dependencies=[Depends(verify_admin_password)])
async def transplant_save(req: TransplantRequest, request: Request, x_admin_password: Optional[str] = Header(None)):
    """
    移植帳號：把來源帳的進度移植到目標帳（空殼），保留目標帳的 Inquiry Code。
    使用獨立 session 避免干擾已登入的使用者。回傳目標帳上傳後的新引繼碼。
    """
    client_ip = get_client_ip(request)
    if not login_limiter.is_allowed(client_ip):
        raise HTTPException(status_code=429, detail="連線頻率過高，為保護系統請稍候 1 分鐘後再試。")

    check_maintenance_or_raise()
    from bc_editor_web.system_settings import get_system_settings
    sys_settings = get_system_settings()
    if not sys_settings.get("enable_advanced_mod", True):
        msg = sys_settings.get("advanced_mod_disabled_message") or "進階功能維護中，暫停開放。"
        raise HTTPException(status_code=403, detail=msg)

    # 建立臨時 session 執行移植，不影響使用者當前 session
    session_id = session_manager.create()
    svc = session_manager.get(session_id)
    try:
        result, message = await svc.transplant_account(
            req.source_transfer_code, req.source_confirmation_code,
            req.target_transfer_code, req.target_confirmation_code,
            req.country_code, req.game_version,
        )
        if not result:
            raise HTTPException(status_code=400, detail=message)
        return {
            "status": "success",
            "new_transfer_code":    result["new_transfer_code"],
            "new_confirmation_code": result["new_confirmation_code"],
        }
    finally:
        session_manager.delete(session_id)


@app.get("/admin/history", dependencies=[Depends(verify_admin_password)])
async def get_history():
    try:
        # pyrefly: ignore [missing-import]
        from bc_editor_web.database import get_save_history
        history = get_save_history()
        return {"status": "success", "history": history}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"讀取紀錄失敗 (資料庫可能尚未初始化或檔案損毀): {str(e)}")

@app.post("/admin/history/{record_id}/pin", dependencies=[Depends(verify_admin_password)])
async def toggle_pin(record_id: int):
    try:
        from bc_editor_web.database import toggle_pin_record
        is_pinned = toggle_pin_record(record_id)
        return {"status": "success", "is_pinned": is_pinned}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"切換釘選狀態失敗 (資料庫錯誤): {str(e)}")

@app.post("/admin/restore", dependencies=[Depends(verify_admin_password)])
async def restore_save(req: RestoreRequest):
    session_id = session_manager.create()
    svc = session_manager.get(session_id)
    try:
        result, message = await svc.restore_save_to_account(
            req.record_id,
            req.target_transfer_code,
            req.target_confirmation_code,
            req.country_code,
            req.game_version
        )
        if not result:
            raise HTTPException(status_code=400, detail=message)
        return {
            "status": "success",
            "new_transfer_code": result["new_transfer_code"],
            "new_confirmation_code": result["new_confirmation_code"]
        }
    finally:
        session_manager.delete(session_id)

@app.delete("/admin/history/{record_id}", dependencies=[Depends(verify_admin_password)])
async def delete_record(record_id: int):
    try:
        # pyrefly: ignore [missing-import]
        from bc_editor_web.database import delete_save_record
        delete_save_record(record_id)
        return {"status": "success", "message": "紀錄已刪除"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"刪除紀錄失敗 (資料庫錯誤): {str(e)}")


# --- 首頁活動輪播圖 (Carousel) API ---

@app.get("/api/carousel")
def get_public_carousel(active_only: bool = True):
    from bc_editor_web.carousel import get_carousel_slides
    slides = get_carousel_slides(active_only=active_only)
    return {"status": "success", "slides": slides}

@app.get("/admin/carousel", dependencies=[Depends(verify_admin_password)])
async def get_admin_carousel():
    from bc_editor_web.carousel import get_carousel_slides
    slides = get_carousel_slides(active_only=False)
    return {"status": "success", "slides": slides}

@app.post("/admin/carousel", dependencies=[Depends(verify_admin_password)])
async def update_admin_carousel(req: CarouselUpdateRequest):
    from bc_editor_web.carousel import save_carousel_slides
    slides_dict = [s.model_dump() for s in req.slides]
    saved = save_carousel_slides(slides_dict)
    return {"status": "success", "slides": saved}

@app.post("/admin/carousel/reset", dependencies=[Depends(verify_admin_password)])
async def reset_admin_carousel():
    from bc_editor_web.carousel import reset_carousel_slides
    slides = reset_carousel_slides()
    return {"status": "success", "slides": slides}

@app.post("/admin/carousel/upload", dependencies=[Depends(verify_admin_password)])
async def upload_carousel_image(file: UploadFile = File(...)):
    from bc_editor_web.carousel import save_uploaded_image
    try:
        content = await file.read()
        url = save_uploaded_image(file.filename, content)
        return {"status": "success", "url": url}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"上傳圖片失敗: {str(e)}")


# --- 即時活動消息 (News) API ---

@app.get("/api/news")
def get_public_news(active_only: bool = True):
    from bc_editor_web.news import get_news_list
    items = get_news_list(active_only=active_only)
    return {"status": "success", "news": items}

@app.get("/admin/news", dependencies=[Depends(verify_admin_password)])
async def get_admin_news():
    from bc_editor_web.news import get_news_list
    items = get_news_list(active_only=False)
    return {"status": "success", "news": items}

@app.post("/admin/news", dependencies=[Depends(verify_admin_password)])
async def update_admin_news(req: NewsUpdateRequest):
    from bc_editor_web.news import save_news_list
    items_dict = [item.model_dump() for item in req.items]
    saved = save_news_list(items_dict)
    return {"status": "success", "news": saved}

@app.post("/admin/news/reset", dependencies=[Depends(verify_admin_password)])
async def reset_admin_news():
    from bc_editor_web.news import reset_news_list
    items = reset_news_list()
    return {"status": "success", "news": items}


# --- 系統營運狀態與每日修改次數限制 API ---

@app.get("/api/system/status")
def get_public_system_status():
    from bc_editor_web.system_settings import get_system_settings, DEFAULT_ITEM_LIMITS, DEFAULT_ADVANCED_FEATURE_TOGGLES
    settings = get_system_settings()
    return {
        "status": "success",
        "system": {
            "status": settings.get("status", "normal"),
            "maintenance_message": settings.get("maintenance_message", "伺服器維護中，修改器暫停開放，請稍後再試。"),
            "daily_limit_enabled": settings.get("daily_limit_enabled", True),
            "daily_limit_count": settings.get("daily_limit_count", 3),
            "enable_item_mod": settings.get("enable_item_mod", True),
            "enable_advanced_mod": settings.get("enable_advanced_mod", True),
            "item_mod_disabled_message": settings.get("item_mod_disabled_message", "道具修改功能維護中，暫停開放。"),
            "advanced_mod_disabled_message": settings.get("advanced_mod_disabled_message", "進階功能維護中，暫停開放。"),
            "welcome_popup_enabled": settings.get("welcome_popup_enabled", False),
            "welcome_popup_title": settings.get("welcome_popup_title", "公告通知"),
            "welcome_popup_message": settings.get("welcome_popup_message", ""),
            "vip_ig_url": settings.get("vip_ig_url", "https://www.instagram.com/"),
            "item_limits": settings.get("item_limits", {}),
            "vip_item_limits": settings.get("vip_item_limits", DEFAULT_ITEM_LIMITS),
            "advanced_feature_toggles": settings.get("advanced_feature_toggles", DEFAULT_ADVANCED_FEATURE_TOGGLES),
        }
    }

@app.post("/api/vip/verify")
async def verify_vip_code_api(req: VipVerifyRequest, request: Request):
    client_ip = get_client_ip(request)
    if not login_limiter.is_allowed(client_ip):
        raise HTTPException(status_code=429, detail="連線頻率過高，為保護系統請稍候 1 分鐘後再試。")
    from bc_editor_web import vip_manager
    ok, msg, info = vip_manager.validate_vip_code(req.vip_code, consume=False)
    if not ok:
        analytics.schedule_track_event("vip_verify_fail")
        raise HTTPException(status_code=400, detail=msg)
    analytics.schedule_track_event("vip_verify_ok")
    return {"status": "success", "message": msg, "vip": info}

@app.post("/api/analytics/event")
async def track_client_analytics_event(req: AnalyticsEventRequest, request: Request):
    client_ip = get_client_ip(request)
    if not login_limiter.is_allowed(client_ip):
        return {"status": "ignored"}
    event_key = analytics.ALLOWED_CLIENT_EVENTS.get((req.event or "").strip())
    if not event_key:
        raise HTTPException(status_code=400, detail="Unsupported analytics event")
    analytics.schedule_track_event(event_key)
    return {"status": "ok"}

@app.get("/admin/analytics", dependencies=[Depends(verify_admin_password)])
async def admin_get_analytics(days: int = 7):
    data = analytics.get_analytics_summary(days=days)
    return {"status": "success", "analytics": data}

@app.get("/admin/vip/codes", dependencies=[Depends(verify_admin_password)])
async def admin_list_vip_codes():
    from bc_editor_web import vip_manager
    return {"status": "success", "codes": vip_manager.list_vip_codes()}

@app.post("/admin/vip/generate", dependencies=[Depends(verify_admin_password)])
async def admin_generate_vip_code(req: VipGenerateRequest):
    from bc_editor_web import vip_manager
    record = vip_manager.generate_vip_code(
        valid_days=req.valid_days,
        daily_limit=req.daily_limit,
        max_total_uses=req.max_total_uses,
        max_inquiries=req.max_inquiries,
        note=req.note,
    )
    return {"status": "success", "record": record}

@app.post("/admin/vip/{code}/toggle", dependencies=[Depends(verify_admin_password)])
async def admin_toggle_vip_code(code: str):
    from bc_editor_web import vip_manager
    record = vip_manager.toggle_vip_code(code)
    if not record:
        raise HTTPException(status_code=404, detail="找不到該 VIP 序號")
    return {"status": "success", "record": record}

@app.delete("/admin/vip/{code}", dependencies=[Depends(verify_admin_password)])
async def admin_delete_vip_code(code: str):
    from bc_editor_web import vip_manager
    ok = vip_manager.delete_vip_code(code)
    if not ok:
        raise HTTPException(status_code=404, detail="找不到該 VIP 序號")
    return {"status": "success"}

@app.get("/admin/system/settings", dependencies=[Depends(verify_admin_password)])
async def get_admin_system_settings():
    from bc_editor_web.system_settings import get_system_settings, get_today_usage_list
    settings = get_system_settings()
    raw_usage = get_today_usage_list()
    usage = []
    for item in raw_usage:
        code = str(item.get("inquiry_code") or "")
        masked_code = (code[:4] + "****") if len(code) >= 4 else "****"
        usage.append({
            "inquiry_code_masked": masked_code,
            "count": item.get("count", 0),
            "last_used_at": item.get("last_used_at", "")
        })
    return {
        "status": "success",
        "settings": settings,
        "today_usage": usage
    }

@app.post("/admin/system/settings", dependencies=[Depends(verify_admin_password)])
async def update_admin_system_settings(req: SystemSettingsUpdateRequest):
    from bc_editor_web.system_settings import save_system_settings
    update_data = {k: v for k, v in req.model_dump().items() if v is not None}
    saved = save_system_settings(update_data)
    return {"status": "success", "settings": saved}

@app.post("/admin/system/reset-limits", dependencies=[Depends(verify_admin_password)])
async def reset_admin_system_limits():
    from bc_editor_web.system_settings import reset_limits
    reset_limits()
    return {"status": "success", "message": "已成功重設今日所有帳號之修改次數限制"}


if __name__ == "__main__":
    # Render 會自動提供 PORT 環境變數
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
