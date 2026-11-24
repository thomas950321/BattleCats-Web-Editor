FROM python:3.11-slim

# 設定工作目錄
WORKDIR /app

# 安裝系統依賴 (如果核心需要編譯某些東西)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# 複製依賴清單並安裝
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 建立測試存檔所需的目錄 (Linux 預設路徑)
RUN mkdir -p /root/Documents/bcsfe/saves/

# 複製專案原始碼 (包含 bc_editor_web 和 src，排除 .git 與測試目錄)
COPY bc_editor_web/ ./bc_editor_web/
COPY src/ ./src/
COPY setup.py pyproject.toml requirements.txt ./

# 將範例存檔放到預期位置，讓 TEST 模式可用
RUN cp bc_editor_web/test_data/SAVE_DATA /root/Documents/bcsfe/saves/SAVE_DATA

# 設定環境變數，確保 Python 能找到模組
ENV PYTHONPATH=/app
ENV PORT=7860

# 暴露連接埠
EXPOSE 7860

# 啟動指令
CMD ["python", "bc_editor_web/main.py"]
