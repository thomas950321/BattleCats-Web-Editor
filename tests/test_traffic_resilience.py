import pytest
import time
from unittest.mock import MagicMock
from fastapi.testclient import TestClient
from bc_editor_web.main import app, login_limiter, get_client_ip
from bc_editor_web.service import SessionManager, PONOS_SEMAPHORE, BCSFE_Service

client = TestClient(app)

def test_ponos_semaphore():
    assert PONOS_SEMAPHORE._value >= 1, "Semaphore should have positive capacity"

def test_session_manager_eviction():
    # 測試 SessionManager 滿額自動淘汰機制
    sm = SessionManager(timeout_minutes=1, max_sessions=5)
    sessions = []
    for _ in range(5):
        s_id = sm.create()
        sessions.append(s_id)
        time.sleep(0.01)

    assert len(sm._sessions) == 5

    # 新增第 6 個 session，應觸發淘汰最舊的 session
    s_new = sm.create()
    assert len(sm._sessions) <= 5
    # 最舊的 session 應該已經被淘汰
    assert sm.get(sessions[0]) is None
    # 最新建立的 session 必須存在
    assert sm.get(s_new) is not None

def test_session_cleanup_frees_resources():
    sm = SessionManager(timeout_minutes=0.001)
    s_id = sm.create()
    svc = sm.get(s_id)
    svc.current_save = MagicMock()
    time.sleep(0.1)

    # 執行清理
    cleaned = sm.cleanup_expired()
    assert cleaned == 1
    assert sm.get(s_id) is None
    assert svc.current_save is None

def test_ip_rate_limiter():
    from bc_editor_web.main import IPRateLimiter
    limiter = IPRateLimiter(max_requests=3, window_seconds=10)
    test_ip = "192.168.1.100"

    assert limiter.is_allowed(test_ip) is True
    assert limiter.is_allowed(test_ip) is True
    assert limiter.is_allowed(test_ip) is True
    # 第 4 次應該被攔截
    assert limiter.is_allowed(test_ip) is False

def test_cache_control_headers():
    res = client.get("/robots.txt")
    assert "public" in res.headers.get("Cache-Control", "")
