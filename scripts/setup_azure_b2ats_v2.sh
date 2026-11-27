#!/usr/bin/env bash
# ==============================================================================
# Azure Standard_B2ats_v2 (2 vCPU / 1 GiB RAM, Ubuntu 24.04 LTS) 部署腳本
# 針對無 Docker 架構：2GB Swap + venv + systemd (workers=1) + Caddy HTTPS
# 用法：
#   chmod +x scripts/setup_azure_b2ats_v2.sh
#   ./scripts/setup_azure_b2ats_v2.sh [網域名稱，選填；未填則先使用 :80 HTTP]
# ==============================================================================
set -euo pipefail

APP_USER="${APP_USER:-thomas}"
APP_DIR="${APP_DIR:-/home/${APP_USER}/BCSFE-Python}"
REPO_URL="${REPO_URL:-https://github.com/thomas950321/BattleCats-Web-Editor.git}"
DOMAIN="${1:-:80}"
PORT="${PORT:-7860}"

echo "=== [1/5] 設定 2GB Swap（若尚未啟用）==="
if ! swapon --show | grep -q '/swapfile'; then
    if [ ! -f /swapfile ]; then
        sudo fallocate -l 2G /swapfile
        sudo chmod 600 /swapfile
        sudo mkswap /swapfile
    fi
    sudo swapon /swapfile
    if ! grep -q '^/swapfile ' /etc/fstab; then
        echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
    fi
fi
free -h

echo "=== [2/5] 安裝系統依賴 (git, python3-venv, build-essential, caddy) ==="
sudo apt-get update
sudo apt-get install -y git python3-venv build-essential caddy

echo "=== [3/5] 取得/更新專案並建立 Python venv ==="
if [ ! -d "${APP_DIR}" ]; then
    git clone "${REPO_URL}" "${APP_DIR}"
fi
cd "${APP_DIR}"

if [ ! -d "${APP_DIR}/venv" ]; then
    python3 -m venv "${APP_DIR}/venv"
fi
"${APP_DIR}/venv/bin/pip" install --upgrade pip
"${APP_DIR}/venv/bin/pip" install -r "${APP_DIR}/requirements.txt"

echo "=== [4/5] 檢查 .env 與記憶體保護參數 ==="
if [ ! -f "${APP_DIR}/.env" ]; then
    cat << 'EOF' > "${APP_DIR}/.env"
# 請填入實際環境變數後再重啟服務：sudo systemctl restart bc-editor
SUPABASE_URL=
SUPABASE_KEY=
ADMIN_PASSWORD=
MAX_SESSIONS=120
SESSION_TIMEOUT_MINUTES=10
MAX_PONOS_CONCURRENCY=5
EOF
    chmod 600 "${APP_DIR}/.env"
    echo "[提醒] 已建立範本 ${APP_DIR}/.env，請務必填入 SUPABASE_URL / SUPABASE_KEY / ADMIN_PASSWORD。"
else
    chmod 600 "${APP_DIR}/.env"
fi

echo "=== [5/5] 設定 systemd 服務與 Caddy 反向代理 ==="
sudo tee /etc/systemd/system/bc-editor.service >/dev/null << EOF
[Unit]
Description=BattleCats Web Editor
After=network.target

[Service]
User=${APP_USER}
WorkingDirectory=${APP_DIR}
EnvironmentFile=${APP_DIR}/.env
Environment="PYTHONPATH=${APP_DIR}"
ExecStart=${APP_DIR}/venv/bin/uvicorn bc_editor_web.main:app --host 127.0.0.1 --port ${PORT} --workers 1
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

sudo tee /etc/caddy/Caddyfile >/dev/null << EOF
${DOMAIN} {
    reverse_proxy 127.0.0.1:${PORT}
}
EOF

sudo systemctl daemon-reload
sudo systemctl enable bc-editor
sudo systemctl restart bc-editor || true
sudo systemctl reload caddy

echo "=== 部署完成 ==="
echo "1. 檢查服務狀態：sudo systemctl status bc-editor"
echo "2. 查看即時日誌：sudo journalctl -u bc-editor -f"
echo "3. 若剛建立 .env，請編輯填入密碼與金鑰後執行：sudo systemctl restart bc-editor"
