---
title: Battlecats Web Editor
emoji: 🐱
colorFrom: blue
colorTo: indigo
sdk: docker
pinned: false
---

<div align="center">

<img src="./bc_editor_web/static/images/cat.png" alt="Battle Cats Web Editor Logo" width="180" />

# Battle Cats Web Editor

**免安裝、免越獄的《貓咪大戰爭》現代化網頁存檔編輯與安全診斷平台**

[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-blue.svg)](./LICENSE)
[![Python Version](https://img.shields.io/badge/Python-3.9%2B-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688.svg)](https://fastapi.tiangolo.com/)
[![Tests Status](https://img.shields.io/badge/Tests-Passing-brightgreen.svg)]()

</div>

---

## 專案簡介

Battle Cats Web Editor 是專為《貓咪大戰爭》玩家與存檔研究者打造的現代化網頁管理工具。本專案透過官方引繼協定與伺服器直接通訊，使用者僅需透過瀏覽器輸入遊戲引繼碼，即可在記憶體中安全載入並調整物資數量、角色階層與關卡進度，無需取得手機 Root 權限或安裝未受信任的修改版 APK。修改完成後系統自動計算簽章、執行差分同步並產生全新引繼碼，確保玩家資料無縫且安全地同步回遊戲客戶端。

## 核心價值與能力

- 記憶體級安全編輯與差分同步：所有存檔解析均在後端服務記憶體中完成，不留存明文敏感憑證，並僅針對實質變更的資料進行差分簽署上傳，顯著降低伺服器端異常偵測機率。
- 帳號鑑識診斷與防封號防護：內建五大維度存檔鑑識引擎，針對貓罐頭、經驗值、白金券等數值實施嚴格安全上限（Max Value Guard），並自動檢驗加入時間戳、遊玩強度比例與登入週期，提前阻絕封號風險。
- 歷史快照復原與無損進度移植：支援全自動本機與雲端存檔快照管理，提供隨時回滾復原能力；獨家「帳號移植（Transplant）」機制可將進度無縫遷徙至全新空殼帳號，保護本帳安全。

## 技術方案對比與設計取捨

| 評估維度 | Battle Cats Web Editor | 傳統修改版 APK / 系統 Root | 原始命令列工具 (CLI) |
|---|---|---|---|
| 執行環境 | 純現代瀏覽器（跨平台相容） | 限 Android 且需更動系統核心權限 | 本機 Python 環境與終端環境 |
| 裝置安全性 | 零裝置風險，不更動手機系統檔案 | 存在惡意程式碼注入與提權風險 | 需本機執行權限，依賴使用者操作 |
| 伺服器通訊 | 官方引繼協定封裝 + 差分簽章上傳 | 直接修改客戶端本機二進位資料庫 | 官方協定直接呼叫，無防呆介面 |
| 風險防護 | 內建上限防呆、身世鑑識與強度檢查 | 無防護，極易因數值溢位觸發封號 | 依賴使用者自行控制引數數值 |
| 存檔復原力 | 內建歷史版本快照，支援一鍵回滾 | 無復原機制，存檔損壞即永久遺失 | 需手動管理備份二進位檔案 |
| 使用門檻 | 圖像化儀表板，三步驟直覺操作 | 需繁瑣的安裝、除錯與防偵測流程 | 需具備命令列基礎與設定檔編寫能力 |

## 系統架構與資料流

系統採用解耦設計，由純原生 JavaScript 單頁前端、FastAPI 業務路由與身分驗證層、BCSFE 存檔二進位解碼引擎，以及官方通訊網關構成：

```
[ 使用者端 (Browser) ]
       │  (HTTPS / RESTful API)
       ▼
[ Web 應用層 (FastAPI 0.115) ]
  ├── 存檔快照與歷史庫 (SQLite / Supabase)
  ├── 安全鑑識與風險診斷模組 (Forensic Scanner)
  └── 記憶體會話管理器 (In-Memory Session Pool)
       │
       ▼
[ 核心業務層 (BCSFE Core Engine) ]
  ├── 二進位解密與還原 (SaveFile I/O)
  └── 數值防護邊界校驗 (Max Value Guard)
       │  (TLS Encrypted Protocol)
       ▼
[ PONOS 官方遊戲伺服器 ]
```

![系統架構互動流](./assets/architecture.png)

## 操作工作流程

1. 取得遊戲引繼碼：啟動《貓咪大戰爭》，於「標題畫面」或「設定選單」進入「轉移引繼資料」，點選「上傳存檔到伺服器」，記下轉移碼與認證碼。
2. 載入存檔並鑑識：於 Web 儀表板選擇相應版本（TW 台版、JP 日版、EN 國際版、KR 韓版），輸入憑證後系統將於記憶體載入存檔並自動執行安全檢查。
3. 數值設定與調整：依需求調整貓罐頭、XP、各類轉蛋券、指定角色階層或關卡進度，所有輸入皆受安全閥值限制。
4. 產生全新引繼碼：點選「儲存並上傳」，系統完成差分簽章與上傳後，將銷毀記憶體會話並提供新引繼碼，回到遊戲點選「恢復引繼資料」即可。

## 快速開始

### 前置需求

- Python 3.9 或更高版本
- pip 套件管理工具
- 現代標準瀏覽器（Chrome、Edge、Safari、Firefox）

### 本機安裝與啟動

```bash
# 1. 複製專案儲存庫
git clone https://github.com/thomas950321/BattleCats-Web-Editor.git
cd BattleCats-Web-Editor

# 2. 安裝核心依賴套件
pip install -r requirements.txt

# 3. 啟動 Web 服務
python bc_editor_web/main.py
```

服務啟動後，請以瀏覽器開啟 `http://localhost:8000` 即可使用。

### 容器化部署 (Docker)

```bash
docker build -t battlecats-web-editor .
docker run -d -p 8000:7860 battlecats-web-editor
```

## 專案目錄結構

```
BattleCats-Web-Editor/
├── bc_editor_web/              # Web 服務層 (FastAPI)
│   ├── static/                 # 前端單頁應用程式靜態資源 (HTML / CSS / JS)
│   ├── main.py                 # FastAPI 入口端點與中介層設定
│   ├── models.py               # Pydantic 請求與回應資料模型
│   ├── service.py              # 核心轉接層與業務邏輯封裝
│   ├── scanner.py              # 存檔安全鑑識與異常偵測模組
│   └── database.py             # 歷史存檔版本庫與快照管理
├── src/bcsfe/core/             # BCSFE 核心存檔解析引擎
│   ├── game/                   # 遊戲角色、關卡、俱樂部與本能珠物件模型
│   ├── io/                     # 二進位存檔序列化與加解密模組
│   └── server/                 # PONOS 官方伺服器通訊與引繼協定封裝
├── docs/                       # Diátaxis 技術文件與規格手冊
├── scripts/                    # 離線診斷工具、批次處理與修復腳本
├── assets/                     # 系統架構圖與視覺資源
└── tests/                      # 自動化單元測試套件
```

## 文件導覽樞紐 (Diátaxis)

本專案依照 Diátaxis 結構將深度文件分流，方便使用者與開發者精準查閱：

- 入門教學 (Tutorials)：[快速操作流程說明](#操作工作流程)
- 任務指南 (How-To Guides)：[帳號安全鑑識與高風險排查手冊](./docs/Account_Check_Guide.md)
- 規格參考 (Reference)：[專案架構與 API 藍圖索引](./docs/Project_Index.md)
- 設計解析 (Explanation)：[跨區在地化與伺服器協定支援規範](./docs/LOCALIZATION.md)
- 版本變更歷程：[繁體中文詳細更新日誌](./docs/CHANGELOG_ZH.md)

## 開發與測試規範

執行專案完整單元測試以確保修改安全與功能健全：

```bash
# 執行標準測試套件
pytest -q

# 針對黃金會員與俱樂部專案進行精準驗證
pytest -q tests/test_gold_pass_renewal_web.py tests/test_nyanko_club.py
```

## 免責聲明

- 本專案僅供軟體架構研究、網路協定安全分析與個人存檔離線備份用途。
- 請遵守合理使用原則。任何非正常超量修改皆有導致官方伺服器封鎖之風險，使用者須自行承擔帳號操作之一切後果。
- 專案開發者不鼓勵或支持任何破壞遊戲平衡或侵犯遊戲營運商權益之行為。請支持由 PONOS Corporation 開發之正版《貓咪大戰爭》。

## 致謝與開源生態

- 核心底層解析引擎：[fieryhenry/BCSFE-Python](https://github.com/fieryhenry/BCSFE-Python)
- Web 框架：[FastAPI](https://fastapi.tiangolo.com/)

## 授權條款

本專案依據 [GNU General Public License v3.0 (GPLv3)](./LICENSE) 條款開源發布。
