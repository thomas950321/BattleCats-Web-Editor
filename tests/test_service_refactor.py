import asyncio
import base64
import io
import pathlib
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from dotenv import load_dotenv
load_dotenv()

from PIL import Image

from bc_editor_web.carousel import save_uploaded_image
from bc_editor_web.service import BCSFE_Service, core

TEST_SAVE_PATH = pathlib.Path(__file__).resolve().parents[1] / "bc_editor_web" / "test_data" / "SAVE_DATA"


def _load_real_save() -> core.SaveFile:
    core.core_data.init_data()
    data = core.Data(TEST_SAVE_PATH.read_bytes())
    return core.SaveFile(dt=data)


def test_clone_save_progress_with_real_save():
    svc = BCSFE_Service()
    source_save = _load_real_save()
    target_save = _load_real_save()

    source_save.catfood = 12345
    source_save.xp = 654321
    source_save.show_ban_message = True
    source_save.banned = True
    if getattr(source_save, "stamp_data", None) is not None:
        source_save.stamp_data.current_stamp = 35

    target_save.inquiry_code = "TARGET_INQUIRY"
    target_save.player_id = 987654321
    target_save.extra_residue = "should_be_removed"
    target_save.timestamp = 1000.0

    svc._clone_save_progress(source_save, target_save, "test")

    assert target_save.inquiry_code == "TARGET_INQUIRY"
    assert target_save.player_id == 987654321
    assert target_save.catfood == 12345
    assert target_save.xp == 654321
    assert not hasattr(target_save, "extra_residue")
    assert target_save.show_ban_message is False
    assert target_save.banned is False
    assert target_save.timestamp > 1_000_000_000
    if getattr(target_save, "stamp_data", None) is not None:
        assert target_save.stamp_data.current_stamp == 30
        assert len(target_save.stamp_data.collected_stamp) == 30
    assert target_save.officer_pass.gold_pass.total_renewal_times == 0


def test_transplant_and_restore_mocked_upload():
    source_save = _load_real_save()
    target_save = _load_real_save()
    source_save.catfood = 22222
    target_save.inquiry_code = "DEST_IQ"

    svc = BCSFE_Service()

    async def fake_login(tc, cc, country, gv):
        svc.current_save = source_save if tc == "src_tc" else target_save
        svc.server_handler = SimpleNamespace(save_file=svc.current_save)
        return True, "ok"

    svc.login_and_fetch = fake_login
    svc.upload = AsyncMock(return_value=({"transfer_code": "new_tc", "confirmation_code": "new_cc"}, "ok"))

    res, _ = asyncio.run(svc.transplant_account("src_tc", "1111", "dst_tc", "2222", "tw", "15.5.0"))
    assert res == {"new_transfer_code": "new_tc", "new_confirmation_code": "new_cc"}
    assert target_save.catfood == 22222
    assert target_save.inquiry_code == "DEST_IQ"

    raw_b64 = base64.b64encode(TEST_SAVE_PATH.read_bytes()).decode("ascii")
    with patch("bc_editor_web.database.get_save_record", return_value={"save_data_b64": raw_b64}):
        res2, _ = asyncio.run(svc.restore_save_to_account(1, "dst_tc", "2222", "tw", "15.5.0"))
    assert res2 == {"new_transfer_code": "new_tc", "new_confirmation_code": "new_cc"}


def test_patch_items_add_limits_and_patch_advanced():
    svc = BCSFE_Service()
    save = _load_real_save()
    save.xp = 100
    save.normal_tickets = 5
    save.rare_tickets = 2
    svc.current_save = save

    fake_settings = {
        "item_limits": {"xp": 1_000_000, "normal_tickets": 50, "rare_tickets": 20},
        "vip_item_limits": {"xp": 99_999_999, "normal_tickets": 999, "rare_tickets": 299},
    }
    with patch("bc_editor_web.system_settings.get_system_settings", return_value=fake_settings):
        assert svc.patch_items({"xp_add": 500, "normal_tickets_add": 10, "rare_tickets_add": 5}) is True

    assert save.xp == 600
    assert save.normal_tickets == 15
    assert save.rare_tickets == 7

    asyncio.run(svc.patch_advanced({"special": {"max_tech_full": True}}))
    assert all(s.upgrade.base == 30 and s.upgrade.plus == 10 for s in save.special_skills.skills)


def test_carousel_save_uploaded_image_webp():
    buf = io.BytesIO()
    Image.new("RGB", (20, 20), color=(255, 0, 0)).save(buf, format="PNG")
    data_url = save_uploaded_image("test.png", buf.getvalue())
    assert data_url.startswith("data:image/webp;base64,")
