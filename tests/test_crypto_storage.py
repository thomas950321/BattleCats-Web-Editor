import pytest
import sqlite3
import json
import tempfile
import os
from pydantic import ValidationError
from bc_editor_web.crypto import SensitiveDataEncryptor, encryptor
from bc_editor_web.models import CarouselSlide, NewsItem
import bc_editor_web.database as db

def test_encryptor_roundtrip():
    raw_text = "sensitive_transfer_code_9999"
    ciphertext = encryptor.encrypt(raw_text)
    assert ciphertext.startswith("$enc$gcm$")
    assert ciphertext != raw_text

    decrypted = encryptor.decrypt(ciphertext)
    assert decrypted == raw_text

def test_encryptor_backward_compatibility():
    # Legacy unencrypted plaintext should be returned untouched
    plaintext = "legacy_unencrypted_code_1234"
    assert encryptor.decrypt(plaintext) == plaintext

def test_encryptor_empty_and_none():
    assert encryptor.encrypt("") == ""
    assert encryptor.encrypt(None) == ""
    assert encryptor.decrypt("") == ""
    assert encryptor.decrypt(None) == ""

def test_encryptor_tampered_ciphertext():
    raw_text = "some_secret_code"
    ciphertext = encryptor.encrypt(raw_text)
    # Tamper with the base64 part
    parts = ciphertext.split("$")
    # parts: ['', 'enc', 'gcm', b64_payload]
    tampered = f"$enc$gcm$brokenpayload{parts[3]}"
    # Should safely fail and return empty string or not crash
    result = encryptor.decrypt(tampered)
    assert result == ""

def test_carousel_and_news_url_validation():
    # Valid URLs
    slide_valid = CarouselSlide(
        image_url="https://example.com/pic.png",
        link_url="https://example.com/event"
    )
    assert slide_valid.link_url == "https://example.com/event"

    news_valid = NewsItem(
        image_url="http://example.com/pic.png",
        link_url="http://example.com/news"
    )
    assert news_valid.link_url == "http://example.com/news"

    # Empty / None allowed
    slide_empty = CarouselSlide(image_url="https://example.com/pic.png", link_url="")
    assert slide_empty.link_url == ""
    slide_none = CarouselSlide(image_url="https://example.com/pic.png", link_url=None)
    assert slide_none.link_url == ""

    # Dangerous URLs blocked
    with pytest.raises(ValidationError):
        CarouselSlide(image_url="https://example.com/pic.png", link_url="javascript:alert(1)")

    with pytest.raises(ValidationError):
        NewsItem(image_url="https://example.com/pic.png", link_url="javascript:/*evil*/")

    with pytest.raises(ValidationError):
        NewsItem(image_url="https://example.com/pic.png", link_url="data:text/html;base64,PHNjcmlwdD4=")

def test_database_sqlite_encryption_at_rest(tmp_path, monkeypatch):
    # Set up temporary SQLite database
    test_db = str(tmp_path / "test_bc_editor.db")
    monkeypatch.setattr(db, "DB_PATH", test_db)
    monkeypatch.setattr(db, "use_supabase", False)

    db.init_db()

    dummy_inquiry = "inq_test_123"
    dummy_tc = "tc_secret_token"
    dummy_cc = "cc_secret_token"
    dummy_save = "base64_save_mock_data_xxx"
    dummy_summary = {"catfood": 500}

    # Insert record
    db.insert_save_history(
        inquiry_code=dummy_inquiry,
        transfer_code=dummy_tc,
        confirmation_code=dummy_cc,
        country_code="tw",
        game_version="13.7.0",
        save_data_b64=dummy_save,
        summary=dummy_summary
    )

    # 1. Verify data at rest is encrypted in SQLite directly
    conn = sqlite3.connect(test_db)
    cursor = conn.cursor()
    cursor.execute("SELECT transfer_code, confirmation_code, save_data_b64 FROM save_history WHERE inquiry_code = ?", (dummy_inquiry,))
    row = cursor.fetchone()
    conn.close()

    raw_stored_tc, raw_stored_cc, raw_stored_save = row
    assert raw_stored_tc.startswith("$enc$gcm$")
    assert raw_stored_cc.startswith("$enc$gcm$")
    assert raw_stored_save.startswith("$enc$gcm$")
    assert raw_stored_tc != dummy_tc
    assert raw_stored_cc != dummy_cc

    # 2. Verify get_save_history transparently decrypts
    history = db.get_save_history()
    assert len(history) == 1
    assert history[0]["transfer_code"] == dummy_tc
    assert history[0]["confirmation_code"] == dummy_cc

    # 3. Verify get_save_record transparently decrypts
    record_id = history[0]["id"]
    record = db.get_save_record(record_id)
    assert record is not None
    assert record["transfer_code"] == dummy_tc
    assert record["confirmation_code"] == dummy_cc
    assert record["save_data_b64"] == dummy_save
