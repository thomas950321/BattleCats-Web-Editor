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

def test_database_encryption_at_rest(monkeypatch):
    mock_storage = []

    class DummyQuery:
        def order(self, *args, **kwargs):
            return self
        def limit(self, *args, **kwargs):
            return self
        def eq(self, *args, **kwargs):
            return self
        def execute(self):
            class Res:
                data = list(mock_storage)
            return Res()

    class DummyTable:
        def __init__(self, name):
            self.name = name
        def insert(self, record):
            rec = dict(record)
            rec["id"] = 1
            rec["created_at"] = "2026-11-17T00:00:00Z"
            mock_storage.append(rec)
            class Query:
                def execute(self):
                    class Res:
                        data = [rec]
                    return Res()
            return Query()
        def select(self, *args, **kwargs):
            return DummyQuery()

    class DummyClient:
        def table(self, name):
            return DummyTable(name)

    monkeypatch.setattr(db, "supabase_client", DummyClient())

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

    # 1. Verify data at rest is encrypted in Supabase payload directly
    assert len(mock_storage) == 1
    raw = mock_storage[0]
    assert raw["transfer_code"].startswith("$enc$gcm$")
    assert raw["confirmation_code"].startswith("$enc$gcm$")
    assert raw["save_data_b64"].startswith("$enc$gcm$")
    assert raw["transfer_code"] != dummy_tc
    assert raw["confirmation_code"] != dummy_cc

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
