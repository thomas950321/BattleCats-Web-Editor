import os

# Set required environment variables for test suites
os.environ.setdefault("STORAGE_ENCRYPTION_KEY", "test_storage_vault_key_for_testing_32_bytes_long")
os.environ.setdefault("ADMIN_PASSWORD", "test_admin_pwd")
os.environ.setdefault("ENABLE_TEST_MODE", "true")
