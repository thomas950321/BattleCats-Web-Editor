import time
from types import SimpleNamespace

from bc_editor_web.scanner import run_diagnosis


def _make_clean_save():
    now = time.time()
    gold_pass = SimpleNamespace(
        officer_id=-1,
        total_renewal_times=0,
        start_date_now=0.0,
        end_date_now=0.0,
        start_date_next=0.0,
        end_date_next=0.0,
        start_date_total=0.0,
        end_date_total=0.0,
        time_error_end=0.0,
        total_state_updates=0,
        login_bonus_date=0.0,
        claimed_rewards={},
        remaing_days_popup=0.0,
        first_popup_flag=False,
        badge_flag=False,
    )
    officer_pass = SimpleNamespace(
        play_time=300 * 3600 * 30,
        gold_pass=gold_pass,
    )

    class DummyLogins:
        def __init__(self):
            self.logins = {
                1: SimpleNamespace(count=100),
                2: SimpleNamespace(count=20),
                3: SimpleNamespace(count=10),
                4: SimpleNamespace(count=5),
                5: SimpleNamespace(count=5),
                5100: SimpleNamespace(count=0),
            }

        def get_login(self, login_id):
            return self.logins.get(login_id)

    return SimpleNamespace(
        inquiry_code="5c3d1234",
        date="2026-01-01",
        timestamp=now,
        game_version=SimpleNamespace(to_string=lambda: "16.0.0"),
        officer_pass=officer_pass,
        logins=DummyLogins(),
        catfood=1000,
        rare_tickets=10,
        normal_tickets=20,
        platinum_tickets=1,
        legend_tickets=0,
        platinum_shards=10,
        np=500,
        xp=1_000_000,
        leadership=50,
        banned=False,
        show_ban_message=False,
        tutorial_state=1,
        story=SimpleNamespace(chapters=[SimpleNamespace(progress=48) for _ in range(3)]),
        cats=SimpleNamespace(
            cats=[
                SimpleNamespace(
                    unlocked=1,
                    upgrade=SimpleNamespace(base=19, plus=0),
                    unlocked_forms=1,
                    current_form=1,
                )
            ]
        ),
        ototo=SimpleNamespace(base_materials=SimpleNamespace(materials=[SimpleNamespace(amount=10)])),
        talent_orbs=SimpleNamespace(orbs={1: SimpleNamespace(value=2)}),
        next_week_timestamp=now - 120 * 86400,
    )


def test_scanner_clean_save_is_safe():
    sf = _make_clean_save()
    report = run_diagnosis(sf)
    assert report["verdict"] == "SAFE"
    assert report["issues"] == []


def test_scanner_gold_pass_residual_state_warns():
    sf = _make_clean_save()
    gp = sf.officer_pass.gold_pass
    gp.total_state_updates = 2
    gp.claimed_rewards = {0: 2, 1: 2}
    sf.logins.logins[5100].count = 20

    report = run_diagnosis(sf)
    assert report["verdict"] == "WARNING"
    assert any(i["category"] == "黃金會員" and i["level"] == "WARNING" for i in report["issues"])


def test_scanner_gold_pass_zero_renewal_with_active_dates_is_critical():
    sf = _make_clean_save()
    sf.officer_pass.gold_pass.end_date_now = time.time() + 86400

    report = run_diagnosis(sf)
    assert report["verdict"] == "CRITICAL"
    assert any(i["category"] == "黃金會員" and i["level"] == "CRITICAL" for i in report["issues"])


def test_scanner_future_timestamp_warns():
    sf = _make_clean_save()
    sf.last_checked_expedition_time = time.time() + 45 * 86400

    report = run_diagnosis(sf)
    assert report["verdict"] == "WARNING"
    assert any(i["category"] == "時間戳異常" for i in report["issues"])


def test_scanner_cat_contradiction_overlevel_and_materials():
    sf = _make_clean_save()
    sf.cats.cats.append(
        SimpleNamespace(
            unlocked=0,
            upgrade=SimpleNamespace(base=950, plus=0),
            unlocked_forms=0,
            current_form=0,
        )
    )
    sf.ototo.base_materials.materials[0].amount = 10_000
    sf.talent_orbs.orbs[1].value = 999

    report = run_diagnosis(sf)
    categories = {i["category"] for i in report["issues"]}
    assert "貓咪資料" in categories
    assert "基地素材" in categories
    assert "本能珠" in categories


def test_scanner_tutorial_contradiction_is_critical():
    sf = _make_clean_save()
    sf.tutorial_state = 0

    report = run_diagnosis(sf)
    assert report["verdict"] == "CRITICAL"
    assert any(i["category"] == "教學矛盾" and i["level"] == "CRITICAL" for i in report["issues"])
