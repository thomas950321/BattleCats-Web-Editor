import os
import sys
from types import SimpleNamespace

os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_KEY", "dummy-test-key")

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

import pytest
from bcsfe import core
from bc_editor_web.models import SavePatchRequest
from bc_editor_web.service import BCSFE_Service


def _make_dummy_save():
    cats = []
    for i in range(5):
        cat = SimpleNamespace(
            id=i,
            unlocked=False,
            upgrade=core.Upgrade(0, 0),
            form=0,
            talents=[SimpleNamespace(level=0), SimpleNamespace(level=0)],
        )

        def _unlock(sf, c=cat):
            c.unlocked = True

        def _set_upgrade(sf, upg, c=cat):
            c.upgrade = upg

        def _set_form(form_idx, sf, c=cat):
            c.form = form_idx

        cat.unlock = _unlock
        cat.set_upgrade = _set_upgrade
        cat.set_form = _set_form
        cats.append(cat)

    class _TreasureStage:
        def __init__(self):
            self.treasure = 0

        def set_treasure(self, val):
            self.treasure = val

    class _StoryChapter:
        def __init__(self):
            self.cleared = False
            self.treasure_stages = [_TreasureStage(), _TreasureStage()]

        def clear_chapter(self):
            self.cleared = True

        def get_valid_treasure_stages(self):
            return self.treasure_stages

    real_chapters = [_StoryChapter() for _ in range(9)]
    # 模擬 story.chapters (10 個元素，index 3 為空位)
    story_chapters = real_chapters[:3] + [_StoryChapter()] + real_chapters[3:]

    save = SimpleNamespace(
        cats=SimpleNamespace(cats=cats),
        special_skills=core.SpecialSkills.init(),
        gamatoto=SimpleNamespace(level=5, xp=0, helpers=None),
        story=SimpleNamespace(
            chapters=story_chapters,
            get_real_chapters=lambda: real_chapters,
        ),
    )
    return save


def test_patch_request_accepts_granular_types():
    req = SavePatchRequest(
        stages={
            "clear_story_chapters": [0, 4, 8],
            "max_treasures_chapters": [2, 6],
        },
        advanced={
            "cats": {
                "unlock_cat_ids": ["1-3"],
                "single_cat_options": {
                    "max_level": True,
                    "base_level": 50,
                    "plus_level": 10,
                    "max_talents": True,
                },
            },
            "tech": {
                "max_all_tech": False,
                "max_skill_ids": [0, 6],
            },
            "progress": {
                "max_gamatoto": False,
                "gamatoto_level": 45,
            },
        },
    )
    assert req.stages.clear_story_chapters == [0, 4, 8]
    assert req.advanced.tech["max_skill_ids"] == [0, 6]
    assert req.advanced.progress["gamatoto_level"] == 45


@pytest.mark.asyncio
async def test_single_tech_skills_and_mirror_cannon():
    svc = BCSFE_Service()
    svc.current_save = _make_dummy_save()

    await svc.patch_advanced({
        "tech": {
            "max_all_tech": False,
            "max_skill_ids": [0, 6],  # 0: 貓咪砲攻擊力(應鏡像 skills[1]), 6: 研究力(skills[7])
        }
    })

    skills = svc.current_save.special_skills.skills
    assert (skills[0].upgrade.base, skills[0].upgrade.plus) == (30, 10)
    assert (skills[1].upgrade.base, skills[1].upgrade.plus) == (30, 10)
    assert (skills[7].upgrade.base, skills[7].upgrade.plus) == (30, 10)
    assert (skills[2].upgrade.base, skills[2].upgrade.plus) == (0, 0)


@pytest.mark.asyncio
async def test_single_cat_max_level_and_talents():
    svc = BCSFE_Service()
    svc.current_save = _make_dummy_save()

    await svc.patch_advanced({
        "cats": {
            "unlock_cat_ids": ["2-3"],
            "single_cat_options": {
                "max_level": True,
                "base_level": 55,
                "plus_level": 20,
                "max_talents": True,
            },
        }
    })

    cat2 = svc.current_save.cats.cats[2]
    assert cat2.unlocked is True
    assert cat2.form == 2  # target_form=3 -> set_form(2)
    assert (cat2.upgrade.base, cat2.upgrade.plus) == (55, 20)
    assert all(t.level == 10 for t in cat2.talents)

    # 未指定的貓咪不受影響
    cat1 = svc.current_save.cats.cats[1]
    assert cat1.unlocked is False
    assert all(t.level == 0 for t in cat1.talents)


@pytest.mark.asyncio
async def test_custom_gamatoto_level_clamp():
    svc = BCSFE_Service()
    svc.current_save = _make_dummy_save()

    await svc.patch_advanced({"progress": {"gamatoto_level": 60}})
    assert svc.current_save.gamatoto.level == 60

    await svc.patch_advanced({"progress": {"gamatoto_level": 999}})
    assert svc.current_save.gamatoto.level == 130


def test_single_story_chapter_clear_and_treasures():
    svc = BCSFE_Service()
    svc.current_save = _make_dummy_save()

    svc.patch_stages({
        "clear_story_chapters": [1, 5],
        "max_treasures_chapters": [4],
    })

    real_chapters = svc.current_save.story.get_real_chapters()
    assert real_chapters[1].cleared is True
    assert real_chapters[5].cleared is True
    assert real_chapters[0].cleared is False
    assert real_chapters[4].cleared is False
    assert all(s.treasure == 3 for s in real_chapters[4].treasure_stages)
    assert all(s.treasure == 0 for s in real_chapters[1].treasure_stages)


def test_admin_feature_toggles_block_new_granular_features(monkeypatch):
    from fastapi.testclient import TestClient
    from bc_editor_web import main, system_settings

    svc = BCSFE_Service()
    svc.current_save = _make_dummy_save()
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
                "clear_world": False,
                "clear_future": True,
                "clear_cosmos": True,
                "max_treasures_world": True,
                "max_treasures_future": False,
                "max_treasures_cosmos": True,
                "cats_batch": False,
                "max_all_tech": False,
                "max_gamatoto": False,
            },
        },
    )

    client = TestClient(main.app)
    resp = client.post(
        "/save/patch",
        headers={"X-Session-Token": "test-token"},
        json={
            "stages": {
                "clear_story_chapters": [0, 4],
                "max_treasures_chapters": [1, 4],
            },
            "advanced": {
                "cats": {
                    "unlock_cat_ids": ["1-3"],
                    "single_cat_options": {
                        "max_level": True,
                        "base_level": 70,
                        "plus_level": 10,
                        "max_talents": True,
                    },
                },
                "tech": {
                    "max_all_tech": True,
                    "max_skill_ids": [0, 6],
                },
                "progress": {
                    "gamatoto_level": 88,
                },
            },
        },
    )
    assert resp.status_code == 200

    real_chapters = svc.current_save.story.get_real_chapters()
    # clear_world=False 阻擋了世界 1 (index 0)，clear_future=True 放行未來 2 (index 4)
    assert real_chapters[0].cleared is False
    assert real_chapters[4].cleared is True
    # max_treasures_world=True 放行世界 2 (index 1)，max_treasures_future=False 阻擋未來 2 (index 4)
    assert all(s.treasure == 3 for s in real_chapters[1].treasure_stages)
    assert all(s.treasure == 0 for s in real_chapters[4].treasure_stages)
    # cats_batch=False 阻擋單隻貓咪解鎖與滿等
    assert svc.current_save.cats.cats[1].unlocked is False
    # max_all_tech=False 阻擋全科技與單項科技
    assert all(s.upgrade.base == 0 for s in svc.current_save.special_skills.skills)
    # max_gamatoto=False 阻擋自訂探險隊等級
    assert svc.current_save.gamatoto.level == 5

