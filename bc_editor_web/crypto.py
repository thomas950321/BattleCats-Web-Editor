import os
import base64
from typing import Optional
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives import hashes

class SensitiveDataEncryptor:
    """
    AES-256-GCM 敏感資料靜態儲存加密管理器 (遵循 OWASP 規範)
    - 採用 HKDF-SHA256 衍生 256 位元 (32 bytes) 專用密鑰
    - 獨立金鑰來源 (優先 STORAGE_ENCRYPTION_KEY / SECRET_KEY，不與可輪換的 ADMIN_PASSWORD 耦合)
    - 每次加密動態生成 12 位元組密碼學安全隨機 Nonce
    - 輸出格式：$enc$gcm${base64(nonce + ciphertext + auth_tag)}
    - 支援未加密舊資料平滑向下相容 (Zero-downtime migration)
    """
    PREFIX = "$enc$gcm$"

    def __init__(self, secret_key: Optional[str] = None):
        key_source = (
            secret_key
            or os.environ.get("STORAGE_ENCRYPTION_KEY")
            or os.environ.get("SECRET_KEY")
        )
        if not key_source:
            raise RuntimeError(
                "STORAGE_ENCRYPTION_KEY 或 SECRET_KEY 必須設定，"
                "不可使用硬編碼回退金鑰。"
            )
        hkdf = HKDF(
            algorithm=hashes.SHA256(),
            length=32,
            salt=b"bcsfe-history-storage-salt-v1",
            info=b"aes-256-gcm-storage",
        )
        self.key = hkdf.derive(key_source.encode("utf-8"))
        self.aesgcm = AESGCM(self.key)

    def encrypt(self, plaintext: str) -> str:
        if not plaintext:
            return ""
        nonce = os.urandom(12)
        ciphertext = self.aesgcm.encrypt(nonce, plaintext.encode("utf-8"), None)
        combined = nonce + ciphertext
        return self.PREFIX + base64.b64encode(combined).decode("utf-8")

    def decrypt(self, stored_val: str) -> str:
        if not stored_val or not isinstance(stored_val, str):
            return stored_val or ""
        # 平滑向下相容未加密舊資料
        if not stored_val.startswith(self.PREFIX):
            return stored_val
        try:
            raw_b64 = stored_val[len(self.PREFIX):]
            combined = base64.b64decode(raw_b64.encode("utf-8"))
            if len(combined) < 28:
                return stored_val
            nonce = combined[:12]
            ciphertext = combined[12:]
            decrypted = self.aesgcm.decrypt(nonce, ciphertext, None)
            return decrypted.decode("utf-8")
        except Exception as e:
            print(f"[CRYPTO] Decryption warning: {e}", flush=True)
            return ""

encryptor = SensitiveDataEncryptor()
