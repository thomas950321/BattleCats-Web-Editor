import math
import os
import sys
from types import SimpleNamespace

os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_KEY", "dummy-test-key")

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

import pytest
from fastapi.testclient import TestClient
from bcsfe import core
core.core_data.init_data()
from bc_editor_web import main, system_settings
from bc_editor_web.service import BCSFE_Service


def _make_full_dummy_save():
    # 1. Event stages (0=SoL, 1=Event)
    class _MapGroup:
        def __init__(self, count):
            self.chapters = [SimpleNamespace(cleared=False) for _ in range(count)]
            self.clear_map_calls = []

        def clear_chapter(self, map_idx, increment=True):
            self.chapters[map_idx].cleared = True

    sol_group = _MapGroup(5)
    ev_group = _MapGroup(4)
    clear_map_calls = []

    def _clear_map(type_id, stage_id, star, increment=True):
        clear_map_calls.append((type_id, stage_id, star, increment))

    event_stages = SimpleNamespace(
        chapters=[sol_group, ev_group],
        clear_map=_clear_map,
        _clear_map_calls=clear_map_calls,
    )

    # 2. Uncanny (UL) & Zero Legends (ZL)
    def _make_star_chapters(count):
        class _Stage:
            def __init__(self):
                self.cleared = 0

            def clear_stage(self, amount=1):
                self.cleared = amount

        items = []
        for _ in range(count):
            star_chap = SimpleNamespace(stages=[_Stage(), _Stage()])
            items.append(SimpleNamespace(chapters=[star_chap]))
        return SimpleNamespace(chapters=items)

    # 3. Outbreaks
    outbreak_calls = []
    outbreaks_map = {
        0: SimpleNamespace(outbreaks={0: SimpleNamespace(cleared=False), 1: SimpleNamespace(cleared=False)}),
        4: SimpleNamespace(outbreaks={0: SimpleNamespace(cleared=False)}),
    }

    def _get_outbreak_chap(cid):
        return outbreaks_map.get(cid)

    def _clear_outbreak(cid, stg_id, clear=True):
        outbreak_calls.append((cid, stg_id, clear))
        outbreaks_map[cid].outbreaks[stg_id].cleared = clear

    outbreaks = SimpleNamespace(
        get_chapter_from_true_id=_get_outbreak_chap,
        clear_outbreak=_clear_outbreak,
        _calls=outbreak_calls,
    )

    # 4. Cat Shrine
    class _Shrine:
        def __init__(self):
            self.appeared = False
            self.xp_offering = 0
            self.dialogs = 0

        def appear(self):
            self.appeared = True

    # 5. Ototo (Cannons + Base Materials)
    cannons = {
        0: SimpleNamespace(development=0, levels=[1, 1, 1]),
        1: SimpleNamespace(development=1, levels=[2, 2, 2]),
    }
    from bcsfe.core.game.gamoto.base_materials import Material
    base_materials = SimpleNamespace(materials=[Material(0) for _ in range(8)])
    ototo = SimpleNamespace(
        base_materials=base_materials,
        cannons=SimpleNamespace(cannons=cannons),
    )

    # 6. Battle items (6 items with EndlessItem)
    from bcsfe.core.game.battle.battle_items import EndlessItem
    battle_items = SimpleNamespace(
        items=[SimpleNamespace(amount=10, endless_item=EndlessItem.init()) for _ in range(6)]
    )

    # 7. Enemy guide (4 enemies)
    enemy_guide = [0, 0, 0, 0]

    # 8. Gamatoto
    from bcsfe.core.game.gamoto.gamatoto import Helper, Helpers
    gamatoto = SimpleNamespace(
        level=10,
        xp=0,
        helpers=Helpers([Helper(1), Helper(2)]),
    )

    save = SimpleNamespace(
        event_stages=event_stages,
        uncanny=_make_star_chapters(3),
        zero_legends=_make_star_chapters(3),
        outbreaks=outbreaks,
        cat_shrine=_Shrine(),
        ototo=ototo,
        battle_items=battle_items,
        enemy_guide=enemy_guide,
        gamatoto=gamatoto,
        lucky_tickets=[1],
        event_capsules=[2],
        event_capsules_2=[],
    )
    return save


def test_stages_sol_ul_zl_event_outbreaks_aku_unlock_and_enemy_guide():
    svc = BCSFE_Service()
    svc.current_save = _make_full_dummy_save()

    svc.patch_stages({
        "unlock_aku_realm": True,
        "clear_sol_chapters": [0, 2],
        "clear_uncanny_chapters": [1],
        "clear_zero_legends_all": True,
        "clear_event_chapters": [3],
        "clear_outbreaks_chapters": [0, 4],
        "unlock_enemy_guide": True,
    })

    # 1. 魔界之門解放
    unlocked_stage_ids = [c[1] for c in svc.current_save.event_stages._clear_map_calls]
    assert unlocked_stage_ids == [255, 256, 257, 258, 265, 266, 268]

    # 2. SoL 指定章節
    sol = svc.current_save.event_stages.chapters[0].chapters
    assert sol[0].cleared is True and sol[2].cleared is True and sol[1].cleared is False

    # 3. UL 指定章節
    ul = svc.current_save.uncanny.chapters
    assert all(s.cleared == 1 for s in ul[1].chapters[0].stages)
    assert all(s.cleared == 0 for s in ul[0].chapters[0].stages)

    # 4. ZL 全通關
    zl = svc.current_save.zero_legends.chapters
    assert all(s.cleared == 1 for ch in zl for s in ch.chapters[0].stages)

    # 5. 活動關卡指定章節
    ev = svc.current_save.event_stages.chapters[1].chapters
    assert ev[3].cleared is True and ev[0].cleared is False

    # 6. 不死生物來襲
    assert (0, 0, True) in svc.current_save.outbreaks._calls
    assert (0, 1, True) in svc.current_save.outbreaks._calls
    assert (4, 0, True) in svc.current_save.outbreaks._calls

    # 7. 全敵人圖鑑解放
    assert all(v == 1 for v in svc.current_save.enemy_guide)


@pytest.mark.asyncio
async def test_shrine_ototo_and_gamatoto_gold_legend_helpers(monkeypatch):
    svc = BCSFE_Service()
    svc.current_save = _make_full_dummy_save()

    # Mock shrine data & cannon recipe & gamatoto member pool
    fake_shrine_data = SimpleNamespace(
        get_max_level=lambda: 50,
        get_xp_from_level=lambda lv: lv * 1000,
    )
    import bcsfe.core.game.gamoto.ototo as ototo_mod
    monkeypatch.setattr(core.core_data, "get_cat_shrine_levels", lambda sf: fake_shrine_data)
    monkeypatch.setattr(ototo_mod, "CastleRecipeUnlock", lambda sf: SimpleNamespace(get_max_level=lambda cid, pid: 30))

    class _FakeMembersName:
        def __init__(self, sf):
            pass

        def get_all_rarity(self, rarity):
            if rarity == 3:
                return [SimpleNamespace(member_id=301), SimpleNamespace(member_id=302)]
            if rarity == 4:
                return [SimpleNamespace(member_id=401)]
            return []

    monkeypatch.setattr(core, "GamatotoMembersName", _FakeMembersName)

    await svc.patch_advanced({
        "shrine": {"shrine_level": 35},
        "ototo": {"max_all_cannons": True},
        "progress": {"add_gold_helpers": 2, "add_legend_helpers": 1},
    })

    # 貓咪神社
    assert svc.current_save.cat_shrine.appeared is True
    assert svc.current_save.cat_shrine.xp_offering == 35000
    assert svc.current_save.cat_shrine.dialogs == 34

    # 城堡建築
    for cannon in svc.current_save.ototo.cannons.cannons.values():
        assert cannon.development >= 3
        assert cannon.levels == [30, 30, 30]

    # 金帽與單個白金帽隊員
    helper_ids = [h.id for h in svc.current_save.gamatoto.helpers.helpers]
    assert helper_ids[:3] == [401, 301, 302]
    assert len(helper_ids) == 5  # 原本 2 個 + 新增 3 個


def test_items_endless_z_materials_and_lucky_tickets():
    svc = BCSFE_Service()
    svc.current_save = _make_full_dummy_save()
    svc.is_vip = True

    svc.patch_items({
        "battle_items_endless": [True, False, True, False, False, False],
        "base_materials": [100] * 16,
        "lucky_tickets": [50, 20],
        "event_capsules": [88, 12],
    })

    # 戰鬥道具 ∞
    items = svc.current_save.battle_items.items
    assert items[0].endless_item.active is True
    assert math.isinf(items[0].endless_item.end)
    assert items[1].endless_item.active is False
    assert items[2].endless_item.active is True

    # Z 改造素材 (擴充至 16)
    mats = svc.current_save.ototo.base_materials.materials
    assert len(mats) == 16
    assert all(m.amount == 100 for m in mats)

    # 招福券 / 招福G券 / 活動轉蛋道具
    assert svc.current_save.lucky_tickets == [50, 20]
    assert svc.current_save.event_capsules == [88, 12]


def test_admin_toggles_block_all_13_new_features(monkeypatch):
    svc = BCSFE_Service()
    svc.current_save = _make_full_dummy_save()
    svc.is_vip = True

    monkeypatch.setattr(main, "get_service_or_404", lambda token: svc)
    monkeypatch.setattr(main, "check_maintenance_or_raise", lambda is_vip=False: None)
    monkeypatch.setattr(
        system_settings,
        "get_system_settings",
        lambda: {
            "status": "normal",
            "enable_item_mod": True,
            "enable_advanced_mod": True,
            "advanced_feature_toggles": {
                "battle_items_endless": False,
                "event_tickets": False,
                "base_materials": False,
                "unlock_aku_realm": False,
                "clear_sol": False,
                "clear_uncanny": False,
                "clear_zero_legends": False,
                "clear_event_stages": False,
                "clear_outbreaks": False,
                "unlock_enemy_guide": False,
                "best_members": False,
                "cat_shrine": False,
                "ototo_cannons": False,
            },
        },
    )

    client = TestClient(main.app)
    resp = client.post(
        "/save/patch",
        headers={"X-Session-Token": "test-token"},
        json={
            "items": {
                "battle_items_endless": [True, True, True, True, True, True],
                "base_materials": [999] * 16,
                "lucky_tickets": [99, 99],
                "event_capsules": [99],
            },
            "stages": {
                "unlock_aku_realm": True,
                "clear_sol_all": True,
                "clear_uncanny_all": True,
                "clear_zero_legends_all": True,
                "clear_event_all": True,
                "clear_outbreaks_chapters": [0],
                "unlock_enemy_guide": True,
            },
            "advanced": {
                "progress": {"add_gold_helpers": 3, "add_legend_helpers": 2},
                "shrine": {"max_shrine": True},
                "ototo": {"max_all_cannons": True},
            },
        },
    )
    assert resp.status_code == 200

    # 確認全部被後台開關擋下，未發生任何變更
    assert svc.current_save.battle_items.items[0].endless_item.active is False
    assert len(svc.current_save.ototo.base_materials.materials) == 8
    assert svc.current_save.lucky_tickets == [1]
    assert svc.current_save.event_capsules == [2]
    assert svc.current_save.event_stages._clear_map_calls == []
    assert svc.current_save.event_stages.chapters[0].chapters[0].cleared is False
    assert svc.current_save.uncanny.chapters[0].chapters[0].stages[0].cleared == 0
    assert svc.current_save.zero_legends.chapters[0].chapters[0].stages[0].cleared == 0
    assert svc.current_save.event_stages.chapters[1].chapters[0].cleared is False
    assert svc.current_save.outbreaks._calls == []
    assert svc.current_save.enemy_guide == [0, 0, 0, 0]
    assert len(svc.current_save.gamatoto.helpers.helpers) == 2
    assert svc.current_save.cat_shrine.appeared is False
    assert svc.current_save.ototo.cannons.cannons[0].development == 0
