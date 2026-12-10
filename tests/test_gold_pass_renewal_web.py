from types import SimpleNamespace

from bc_editor_web.service import BCSFE_Service, core


class DummyGoldPass(SimpleNamespace):
    def remove_gold_pass(self, _save_file):
        self.officer_id = -1
        self.total_renewal_times = 0
        self.start_date_now = 0.0
        self.end_date_now = 0.0
        self.start_date_next = 0.0
        self.end_date_next = 0.0
        self.start_date_total = 0.0
        self.end_date_total = 0.0
        self.time_error_end = 0.0
        self.total_state_updates = 0
        self.login_bonus_date = 0.0
        self.remaing_days_popup = 0.0
        self.first_popup_flag = False
        self.badge_flag = False
        self.claimed_rewards = {}


class DummyMaxValues:
    catfood = 45000
    xp = 99999999
    normal_tickets = 2999
    rare_tickets = 299
    platinum_tickets = 9
    legend_tickets = 4
    np = 9999
    leadership = 9999
    battle_items = 9999
    catamins = 9999
    catseyes = 9999
    catfruit_new = 998
    base_materials = 9999
    labyrinth_medals = 9999
    talent_orbs = 998
    event_tickets = 9999


def build_service_with_save():
    service = BCSFE_Service()
    service.get_talent_orbs_list = lambda: []

    gold_pass = DummyGoldPass(total_renewal_times=7, officer_id=123)
    officer_pass = SimpleNamespace(play_time=12 * 3600 * 30, gold_pass=gold_pass)
    
    class DummyLogin:
        count = 5
    class DummyLogins:
        def __init__(self):
            self.login = DummyLogin()
        def get_login(self, id):
            return self.login
    
    logins_mock = DummyLogins()
    
    save = SimpleNamespace(
        inquiry_code="ABC123",
        catfood=10,
        xp=20,
        np=30,
        leadership=40,
        normal_tickets=1,
        rare_tickets=2,
        platinum_tickets=3,
        legend_tickets=4,
        platinum_shards=5,
        tutorial_state=1,
        battle_items=SimpleNamespace(items=[]),
        catamins=[],
        catseyes=[],
        catfruit=[],
        ototo=None,
        labyrinth_medals=[],
        lucky_tickets=[0],
        officer_pass=officer_pass,
        logins=logins_mock,
        show_ban_message=False,
    )
    service.current_save = save
    return service, logins_mock.login


def test_get_save_data_includes_gold_pass_renewal_times():
    service, _ = build_service_with_save()

    data = service.get_save_data()

    assert data is not None
    assert data["gold_pass_renewal_times"] == 7
    assert data["play_time"] == 12


def test_patch_items_uses_max_value_attributes(monkeypatch):
    service, _ = build_service_with_save()
    monkeypatch.setattr(core.core_data, "max_value_manager", DummyMaxValues(), raising=False)

    ok = service.patch_items({"catfood": 999999999, "xp": 12345})

    assert ok is True
    assert service.current_save.catfood == 45000
    assert service.current_save.xp == 12345


def test_patch_items_updates_gold_pass_renewal_times(monkeypatch):
    import time
    service, login_mock = build_service_with_save()
    monkeypatch.setattr(core.core_data, "max_value_manager", DummyMaxValues(), raising=False)

    ok = service.patch_items({"gold_pass_renewal_times": 123, "play_time": 24})

    assert ok is True
    gold_pass = service.current_save.officer_pass.gold_pass
    assert gold_pass.total_renewal_times == 123
    assert gold_pass.total_state_updates == 123
    assert service.current_save.officer_pass.play_time == 24 * 3600 * 30
    
    # Assert validity dates and rewards reset
    assert gold_pass.login_bonus_date == 0.0
    assert abs(gold_pass.start_date_now - time.time()) < 5
    assert gold_pass.claimed_rewards == {}
    assert login_mock.count == 0


def test_patch_items_zero_renewal_times_removes_gold_pass(monkeypatch):
    service, _ = build_service_with_save()
    monkeypatch.setattr(core.core_data, "max_value_manager", DummyMaxValues(), raising=False)

    ok = service.patch_items({"gold_pass_renewal_times": 0})

    assert ok is True
    gold_pass = service.current_save.officer_pass.gold_pass
    assert gold_pass.officer_id == -1
    assert gold_pass.total_renewal_times == 0
    assert gold_pass.end_date_total == 0.0
    assert gold_pass.claimed_rewards == {}


def test_reset_gold_pass_for_clone_clears_nyanko_club_and_login_5100():
    from bcsfe.core.game.catbase.nyanko_club import NyankoClub

    service, login_mock = build_service_with_save()
    club = NyankoClub(
        officer_id=12345,
        total_renewal_times=2,
        start_date_now=1700000000.0,
        end_date_now=1702592000.0,
        start_date_next=1702592000.0,
        end_date_next=1705184000.0,
        start_date_total=1700000000.0,
        end_date_total=1705184000.0,
        time_error_end=1700000000.0,
        total_state_updates=2,
        login_bonus_date=1702592000.0,
        claimed_rewards={0: 2, 1: 2},
        remaing_days_popup=1700000000.0,
        first_popup_flag=True,
        badge_flag=True,
    )
    service.current_save.officer_pass.gold_pass = club
    login_mock.count = 20

    service._reset_gold_pass_for_clone(service.current_save)

    assert club.officer_id == -1
    assert club.total_renewal_times == 0
    assert club.total_state_updates == 0
    assert club.claimed_rewards == {}
    assert club.login_bonus_date == 0.0
    assert club.time_error_end == 0.0
    assert club.remaing_days_popup == 0.0
    assert club.first_popup_flag is False
    assert club.badge_flag is False
    assert login_mock.count == 0
