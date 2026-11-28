// i18n.js - 貓咪大戰爭線上修改器 多國語言翻譯系統
(function() {
    'use strict';

    const I18N_DICTIONARY = {
        'tw': {
            'app_title': '貓咪大戰爭線上道具修改器',
            'app_logo_alt': '貓咪大戰爭',
            'hero_game_title': '修改教學',
            'hero_btn_start': '開始修改',
            'btn_back_home': '返回首頁',
            'news_main_title': '活動消息',
            'news_sub_title': 'EVENT',
            'login_card_title': '帳號登入',
            'transfer_code_label': '轉移號碼 (Transfer Code)',
            'transfer_code_ph': '請輸入轉移號碼',
            'conf_code_label': '認證號碼 (Confirmation Code)',
            'conf_code_ph': '請輸入認證號碼',
            'region_label': '地區',
            'version_label': '版本',
            'btn_login': '下載並讀取存檔',
            'btn_guide': '如何轉移帳號教學',
            'btn_upload': '儲存並上傳至伺服器',
            'tab_items': '道具修改',
            'tab_advanced': '進階功能',
            'ban_safe': '帳號狀態安全 (無異常標記)',
            'ban_warn': '帳號顯示封鎖警告 (Warning)',
            'ban_danger': '帳號已有封號標記 (本次儲存將自動為您解除)',
            'sec_core': '核心物資',
            'label_catfood': '貓罐頭',
            'tip_catfood': '建議上限: 45,000',
            'label_xp': 'XP 經驗值',
            'tip_xp': '建議上限: 99,999,999',
            'label_np': 'NP 本能點數',
            'tip_np': '上限: 9,999',
            'label_leadership': '統率力首領旗',
            'tip_leadership': '上限: 999',
            'sec_gacha': '扭蛋券 (高風險)',
            'label_silver_ticket': '銀券 Normal',
            'tip_silver_ticket': '上限: 999',
            'label_gold_ticket': '金券 Rare',
            'tip_gold_ticket': '上限: 299',
            'label_plat_ticket': '白金券',
            'tip_plat_ticket': '上限: 9 (高風險，建議修碎片)',
            'label_legend_ticket': '傳說券',
            'tip_legend_ticket': '上限: 4 (極高風險)',
            'label_plat_shards': '白金碎片',
            'tip_plat_shards': '上限: 99',
            'sec_materials_items': '各類素材與道具',
            'sec_battle_items': '戰鬥道具 (各項上限 9,999)',
            'sec_catamin': '喵力達 (各項上限 9,999)',
            'sec_catseye': '貓眼石 (各項上限 9,999)',
            'sec_catfruit': '貓薄荷 (各項上限 998)',
            'sec_talent_orbs': '本能玉 (各項上限 998)',
            'sec_materials': '基地素材 (各項上限 9,999)',
            'sec_advanced_batch': '進階批次修改',
            'sec_cats_package': '貓咪全項套餐',
            'chk_all_cats': '全貓獲得 (EX–傳說)',
            'chk_true_form': '全形態解鎖 (三階)',
            'chk_ultra_form': '全形態解鎖 (四階)',
            'chk_max_level': '等級全滿 (含加值)',
            'chk_max_talents': '全本能滿等',
            'sec_cats_batch': '獲得特定貓咪 (批次)',
            'txt_cats_batch_tip': '在下方格子輸入貓咪 ID（每次儲存會自動過濾重複與無效 ID）：',
            'btn_add_slot': '+ 新增格子',
            'btn_confirm_cats': '確認解鎖上述貓咪',
            'sec_gamatoto': '加碼多多',
            'chk_legend_helpers': '全隊員替換為【傳說級別】(10位)',
            'chk_max_gamatoto': '加碼多多等級 130 + 滿經驗',
            'sec_main_story': '主線進度',
            'chk_treasure_eoc': '世界篇滿金寶 (1-3 章)',
            'chk_treasure_itf': '未來篇滿金寶 (1-3 章)',
            'chk_treasure_cotc': '宇宙篇滿金寶 (1-3 章)',
            'sec_stage_unlock': '關卡解鎖',
            'chk_clear_eoc': '清除世界篇 (1–3 章)',
            'chk_clear_itf': '清除未來篇 (1–3 章)',
            'chk_clear_cotc': '清除宇宙篇 (1–3 章)',
            'chk_clear_aku': '清除魔界 (Aku Realm)',
            'chk_clear_tutorial': '清除新手教學',
            'sec_other_params': '其他參數設定',
            'label_play_time': '遊戲時數 (小時)',
            'tip_play_time': '建議與存檔進度相符',
            'label_gold_pass_renewal': '黃金會員續費次數',
            'tip_gold_pass_renewal': '累計購買／續訂月數 (0 為重置或未購買)',
            'chk_unlock_medals': '解鎖全獎章成就',
            'label_labyrinth': '地下迷宮獎牌 (各項上限 9,999)',
            'res_title': '存檔上傳成功！',
            'res_warning': '請務必記下並妥善保存下列資訊，原有的轉移號碼已失效。',
            'res_new_transfer': '新轉移號碼 (New Transfer Code)',
            'res_new_conf': '新認證號碼 (New Confirmation Code)',
            'btn_copy': '複製',
            'btn_restart': '返回登入頁面',
            'footer_github': 'GitHub 專案頁',
            'footer_kofi': '贊助支持',
            'footer_copyright': '著作權聲明',
            'footer_disclaimer': '免責聲明',
            'footer_install_app': '安裝 App',
            'disclaimer_modal_title': '免責聲明',
            'copyright_modal_title': '著作權聲明',
            'modal_btn_understand': '我已了解並同意',
            'modal_btn_close': '關閉',
            'disclaimer_p1_title': '【學術交流與技術研究】',
            'disclaimer_p1_text': '本專案僅供資訊技術研究、資料結構逆向工程學習與個人存檔安全備份用途，非以商業營利或破壞遊戲平衡為目的。',
            'disclaimer_p2_title': '【合理使用與風險承擔】',
            'disclaimer_p2_text': '請務必遵守合理使用原則。過度修改遊戲數值（包含但不限於貓罐頭、票券、經驗值、角色加值等）極高機率觸發官方防作弊檢測，可能導致帳號遭暫時或永久封鎖，使用者需自行承擔相關風險與責任。',
            'disclaimer_p3_title': '【無官方授權關係】',
            'disclaimer_p3_text': '本工具為社群開源獨立開發，與遊戲開發發行商 PONOS 株式會社（PONOS Corporation）無任何官方授權、合作或附屬關係。',
            'disclaimer_p4_title': '【支持正版遊戲】',
            'disclaimer_p4_text': '請大家一同支持正版官方手遊《貓咪大戰爭》，尊重原廠開發成果，共同維護良好公平之社群環境。',
            'copyright_p1_title': '【商標與智慧財產權】',
            'copyright_p1_text': '《貓咪大戰爭》（The Battle Cats / にゃんこ大戦争）之遊戲程式、角色肖像、美術圖像與註冊商標，其一切著作權均歸屬原著作權人 PONOS 株式會社（PONOS Corporation）所有。',
            'copyright_p2_title': '【開源授權條款】',
            'copyright_p2_text': '本專案工具原始碼採 MIT License 開源協議釋出，僅供個人技術研究學習與備份使用。',
            'start_disclaimer_title': '使用須知與風險承擔同意',
            'start_disclaimer_p1_title': '【官方封號風險自負聲明】',
            'start_disclaimer_p1_text': '任何存檔數值更動均存在被官方伺服器偵測與停權封鎖之風險。本工具僅供個人備份與學術逆向研究使用，使用者須自行評估並承擔所有修改風險與帳號後果。若帳號遭受官方停權或封鎖，本站及開發管理團隊概不承擔任何形式之責任或賠償。',
            'start_disclaimer_p2_title': '【修改處理期間 嚴禁跳出或滑開網頁】',
            'start_disclaimer_p2_text': '存檔在「讀取中」、「寫入中」與「上傳至伺服器」的連線期間，請務必保持在當前網頁畫面，切勿切換應用程式、跳出網頁、滑至背景或鎖定螢幕！手機與電腦瀏覽器在背景會自動中斷網路通訊與腳本執行，極高機率導致資料傳輸失敗、認證鎖死或存檔遺失。',
            'start_disclaimer_p3_title': '【遇異常問題請截圖並私訊管理員】',
            'start_disclaimer_p3_text': '如在操作過程遇到連線超時、代碼異常、上傳失敗或任何無法解決的問題，請立即完整截圖當前畫面（包含轉移代碼與認證碼），並直接私訊管理員協助排查處理。',
            'start_disclaimer_p4_title': '【安全防護守則與操作建議】',
            'start_disclaimer_p4_text': '① 修改前請務必先在遊戲內截圖原本的轉移碼與詢問碼（Inquiry Code）備份。② 建議遵守安全建議數值（如貓罐頭 ≤ 45,000、金券 ≤ 299），避免設定異常極端數值。③ 存檔上傳成功後，請務必記下新代碼並盡速於遊戲內完成引繼。',
            'start_disclaimer_btn_cancel': '考慮一下 / 取消',
            'start_disclaimer_btn_agree': '我已了解並同意，開始修改',
            'toast_save_loaded': '存檔讀取成功！',
            'toast_calculating': '計算差異中...',
            'toast_communicating': '正在通訊...',
            'toast_lang_switched': '已切換網頁語言: 繁體中文',
            'toast_region_selected': '已選擇遊戲地區: ',
            'grid_battle_items': ['加速', '寶物雷達', '土豪貓', '貓咪電腦', '洞悉先機', '狙擊手'],
            'grid_catamin': ['喵力達【A】', '喵力達【B】', '喵力達【C】'],
            'grid_catseye': ['EX', '稀有', '激稀有', '超激稀有', '傳說', '闇'],
            'grid_materials': ['磚塊', '羽毛', '備長炭', '齒輪', '黃金', '宇宙石', '隕石', '獸石'],
            'regions': {
                'tw': 'TW (台版)',
                'jp': 'JP (日版)',
                'en': 'EN (美/歐)',
                'kr': 'KR (韓版)'
            }
        },
        'jp': {
            'app_title': 'にゃんこ大戦争 オンラインセーブデータ編集',
            'app_logo_alt': 'にゃんこ大戦争',
            'hero_game_title': '改造チュートリアル',
            'hero_btn_start': '改造を始める',
            'btn_back_home': 'トップに戻る',
            'news_main_title': 'イベント情報',
            'news_sub_title': 'EVENT',
            'login_card_title': 'アカウントログイン',
            'transfer_code_label': '引き継ぎコード (Transfer Code)',
            'transfer_code_ph': '引き継ぎコードを入力してください',
            'conf_code_label': '認証番号 (Confirmation Code)',
            'conf_code_ph': '認証番号を入力してください',
            'region_label': '地域',
            'version_label': 'バージョン',
            'btn_login': 'セーブデータをダウンロードして読み込む',
            'btn_guide': '引き継ぎ方法の解説',
            'btn_upload': 'サーバーに保存してアップロード',
            'tab_items': 'アイテム編集',
            'tab_advanced': '高度な機能',
            'ban_safe': 'アカウント状態安全 (異常なし)',
            'ban_warn': '警告フラグあり (Warning)',
            'ban_danger': 'BANフラグあり (保存時に自動解除)',
            'sec_core': '基本アイテム',
            'label_catfood': 'ネコカン',
            'tip_catfood': '推奨上限: 45,000',
            'label_xp': 'XP 経験値',
            'tip_xp': '推奨上限: 99,999,999',
            'label_np': 'NP 本能ポイント',
            'tip_np': '上限: 9,999',
            'label_leadership': 'リーダーシップ',
            'tip_leadership': '上限: 999',
            'sec_gacha': 'ガチャチケット (高リスク)',
            'label_silver_ticket': 'にゃんこチケット Normal',
            'tip_silver_ticket': '上限: 999',
            'label_gold_ticket': 'レアチケット Rare',
            'tip_gold_ticket': '上限: 299',
            'label_plat_ticket': 'プラチナチケット',
            'tip_plat_ticket': '上限: 9 (高リスク、カケラ推奨)',
            'label_legend_ticket': 'レジェンドチケット',
            'tip_legend_ticket': '上限: 4 (極高リスク)',
            'label_plat_shards': 'プラチナのかけら',
            'tip_plat_shards': '上限: 99',
            'sec_materials_items': '各種素材・アイテム',
            'sec_battle_items': '戦闘アイテム (各上限 9,999)',
            'sec_catamin': 'ニャンビタ (各上限 9,999)',
            'sec_catseye': 'キャッツアイ (各上限 9,999)',
            'sec_catfruit': 'マタタビ (各上限 998)',
            'sec_talent_orbs': '本能玉 (各上限 998)',
            'sec_materials': '城素材 (各上限 9,999)',
            'sec_advanced_batch': '高度な一括編集',
            'sec_cats_package': 'キャラクター全項目パック',
            'chk_all_cats': '全キャラクター解放 (EX–レジェンド)',
            'chk_true_form': '第3形態全解放',
            'chk_ultra_form': '第4形態全解放',
            'chk_max_level': 'レベル最大 (プラス値含む)',
            'chk_max_talents': '全本能最大',
            'sec_cats_batch': '特定キャラクター獲得 (一括)',
            'txt_cats_batch_tip': '下の枠にキャラクターIDを入力してください（重複・無効IDは自動除外されます）：',
            'btn_add_slot': '+ 枠を追加',
            'btn_confirm_cats': '上記のキャラクターを解放する',
            'sec_gamatoto': 'ガマトト探検隊',
            'chk_legend_helpers': '全隊員を【レジェンド隊員】に変更 (10名)',
            'chk_max_gamatoto': 'ガマトトレベル 130 + 経験値最大',
            'sec_main_story': 'メインストーリー進捗',
            'chk_treasure_eoc': '日本編 お宝最高 (1-3章)',
            'chk_treasure_itf': '未来編 お宝最高 (1-3章)',
            'chk_treasure_cotc': '宇宙編 お宝最高 (1-3章)',
            'sec_stage_unlock': 'ステージ解放',
            'chk_clear_eoc': '日本編クリア (1–3章)',
            'chk_clear_itf': '未来編クリア (1–3章)',
            'chk_clear_cotc': '宇宙編クリア (1–3章)',
            'chk_clear_aku': '魔界編クリア (Aku Realm)',
            'chk_clear_tutorial': 'チュートリアルクリア',
            'sec_other_params': 'その他パラメータ設定',
            'label_play_time': 'プレイ時間 (時間)',
            'tip_play_time': '進行状況に応じた設定を推奨',
            'label_gold_pass_renewal': 'ゴールド会員更新回数',
            'tip_gold_pass_renewal': '累計購入／更新回数 (0はリセットまたは未購入)',
            'chk_unlock_medals': '全にゃんこメダル解放',
            'label_labyrinth': '地下迷宮メダル (各上限 9,999)',
            'res_title': 'セーブデータのアップロードに成功しました！',
            'res_warning': '以下の情報を必ず控え、大切に保管してください。元の引き継ぎコードは無効化されました。',
            'res_new_transfer': '新しい引き継ぎコード (New Transfer Code)',
            'res_new_conf': '新しい認証番号 (New Confirmation Code)',
            'btn_copy': 'コピー',
            'btn_restart': 'ログイン画面に戻る',
            'footer_github': 'GitHub プロジェクト',
            'footer_kofi': '開発を支援',
            'footer_copyright': '著作権について',
            'footer_disclaimer': '免責事項',
            'footer_install_app': 'アプリをインストール',
            'disclaimer_modal_title': '免責事項',
            'copyright_modal_title': '著作権・商標について',
            'modal_btn_understand': '理解して同意する',
            'modal_btn_close': '閉じる',
            'disclaimer_p1_title': '【学術・技術研究目的】',
            'disclaimer_p1_text': '本ツールは技術研究、データ構造のリバースエンジニアリング学習、および個人のセーブデータバックアップ目的でのみ提供されています。商業目的やゲームバランスの破壊を意図したものではありません。',
            'disclaimer_p2_title': '【適正利用と自己責任】',
            'disclaimer_p2_text': '過度な数値変更（ネコカン、チケット、経験値、ステータス等）は公式の不正検知に抵触し、アカウントの利用停止（BAN）等のペナルティを受ける可能性があります。利用によって生じるすべてのリスクは利用者の自己責任となります。',
            'disclaimer_p3_title': '【非公式ツール】',
            'disclaimer_p3_text': '本プロジェクトは有志による独立した開発物であり、ポノス株式会社（PONOS Corporation）とは一切関係ありません。',
            'disclaimer_p4_title': '【公式版の応援】',
            'disclaimer_p4_text': '公式ゲーム『にゃんこ大戦争』を応援し、正規の方法でゲームをお楽しみください。',
            'copyright_p1_title': '【知的財産権について】',
            'copyright_p1_text': '『にゃんこ大戦争』に関わる画像、キャラクター、音声、商標等のすべての著作権および知的財産権は、ポノス株式会社（PONOS Corporation）に帰属します。',
            'copyright_p2_title': '【オープンソースライセンス】',
            'copyright_p2_text': '本ツールのソースコードは MIT License のもとで公開されています。',
            'start_disclaimer_title': 'ご利用規約とリスク同意事項',
            'start_disclaimer_p1_title': '【アカウント停止（BAN）リスクの自己責任】',
            'start_disclaimer_p1_text': 'セーブデータの改変は、公式サーバーによる検知やアカウント停止（BAN）のリスクが伴います。本ツールは個人バックアップ及び研究学習用であり、利用に伴う一切のリスクは自己責任となります。万が一アカウントが停止された場合でも、当サイトおよび管理者は一切の責任を負いません。',
            'start_disclaimer_p2_title': '【処理中の画面切り替え・バックグラウンド移行の禁止】',
            'start_disclaimer_p2_text': 'データの「読み込み中」「書き込み中」「サーバー送信中」は、絶対にページを閉じたり、アプリを切り替えたり、画面をロックしないでください。通信が切断され、データ破損や引き継ぎ失敗の原因となります。',
            'start_disclaimer_p3_title': '【異常発生時はスクショを撮り管理者に連絡】',
            'start_disclaimer_p3_text': '操作中に通信タイムアウトやエラーが発生した場合は、すぐに引き継ぎコード画面をスクリーンショットで保存し、管理者に直接ご連絡ください。',
            'start_disclaimer_p4_title': '【安全のための注意事項】',
            'start_disclaimer_p4_text': '① 作業前にゲーム内で元の引き継ぎコードとお問い合わせコードを必ず控えてください。② 安全目安値（ネコカン 45,000 以下、レアチケ 299 以下など）を守ることを推奨します。③ アップロード後は速やかにゲーム内で引き継ぎを完了させてください。',
            'start_disclaimer_btn_cancel': 'キャンセル',
            'start_disclaimer_btn_agree': '同意して開始する',
            'toast_save_loaded': 'セーブデータの読み込みに成功しました！',
            'toast_calculating': '差分を計算中...',
            'toast_communicating': 'サーバーと通信中...',
            'toast_lang_switched': '言語を切り替えました: 日本語',
            'toast_region_selected': 'ゲーム地域を選択しました: ',
            'grid_battle_items': ['スピードアップ', 'トレジャーレーダー', 'ネコボン', 'ニャンピューター', 'おかめはちもく', 'スナイパー'],
            'grid_catamin': ['ニャンビタA', 'ニャンビタB', 'ニャンビタC'],
            'grid_catseye': ['EX', 'レア', '激レア', '超激レア', '伝説', '闇'],
            'grid_materials': ['レンガ', '羽', '備長炭', '歯車', '黄金', '宇宙石', '隕石', '獣石'],
            'regions': {
                'tw': 'TW (台湾版)',
                'jp': 'JP (日本版)',
                'en': 'EN (英語版)',
                'kr': 'KR (韓国版)'
            }
        },
        'en': {
            'app_title': 'Battle Cats Online Save Editor',
            'app_logo_alt': 'The Battle Cats',
            'hero_game_title': 'Tutorial',
            'hero_btn_start': 'Start Editing',
            'btn_back_home': 'Back to Home',
            'news_main_title': 'Event News',
            'news_sub_title': 'EVENT',
            'login_card_title': 'Account Login',
            'transfer_code_label': 'Transfer Code',
            'transfer_code_ph': 'Enter Transfer Code',
            'conf_code_label': 'Confirmation Code',
            'conf_code_ph': 'Enter Confirmation Code',
            'region_label': 'Region',
            'version_label': 'Version',
            'btn_login': 'Download & Load Save',
            'btn_guide': 'Transfer Guide',
            'btn_upload': 'Save & Upload to Server',
            'tab_items': 'Items',
            'tab_advanced': 'Advanced',
            'ban_safe': 'Account Safe (No flags)',
            'ban_warn': 'Account Warning Flag',
            'ban_danger': 'Account Banned (Auto-cleared on save)',
            'sec_core': 'Core Resources',
            'label_catfood': 'Cat Food',
            'tip_catfood': 'Rec. limit: 45,000',
            'label_xp': 'XP (Experience)',
            'tip_xp': 'Rec. limit: 99,999,999',
            'label_np': 'NP (Talent Points)',
            'tip_np': 'Limit: 9,999',
            'label_leadership': 'Leadership',
            'tip_leadership': 'Limit: 999',
            'sec_gacha': 'Gacha Tickets (High Risk)',
            'label_silver_ticket': 'Normal Ticket',
            'tip_silver_ticket': 'Limit: 999',
            'label_gold_ticket': 'Rare Ticket',
            'tip_gold_ticket': 'Limit: 299',
            'label_plat_ticket': 'Platinum Ticket',
            'tip_plat_ticket': 'Limit: 9 (High risk, prefer shards)',
            'label_legend_ticket': 'Legend Ticket',
            'tip_legend_ticket': 'Limit: 4 (Extreme risk)',
            'label_plat_shards': 'Platinum Shards',
            'tip_plat_shards': 'Limit: 99',
            'sec_materials_items': 'Materials & Items',
            'sec_battle_items': 'Battle Items (Limit 9,999 each)',
            'sec_catamin': 'Catamin (Limit 9,999 each)',
            'sec_catseye': 'Catseye (Limit 9,999 each)',
            'sec_catfruit': 'Catfruit (Limit 998 each)',
            'sec_talent_orbs': 'Talent Orbs (Limit 998 each)',
            'sec_materials': 'Base Materials (Limit 9,999 each)',
            'sec_advanced_batch': 'Advanced Batch Edit',
            'sec_cats_package': 'All Cats Package',
            'chk_all_cats': 'Unlock All Cats (EX–Legend)',
            'chk_true_form': 'Unlock True Form (3rd Form)',
            'chk_ultra_form': 'Unlock Ultra Form (4th Form)',
            'chk_max_level': 'Max Level (Including Plus)',
            'chk_max_talents': 'Max All Talents',
            'sec_cats_batch': 'Get Specific Cats (Batch)',
            'txt_cats_batch_tip': 'Enter Cat IDs below (duplicates and invalid IDs will be filtered):',
            'btn_add_slot': '+ Add Field',
            'btn_confirm_cats': 'Confirm Unlock Selected Cats',
            'sec_gamatoto': 'Gamatoto Expedition',
            'chk_legend_helpers': 'Replace All Helpers with [Legend] (10 members)',
            'chk_max_gamatoto': 'Gamatoto Level 130 + Max EXP',
            'sec_main_story': 'Main Story Progress',
            'chk_treasure_eoc': 'Empire of Cats Max Treasures (Ch. 1-3)',
            'chk_treasure_itf': 'Into the Future Max Treasures (Ch. 1-3)',
            'chk_treasure_cotc': 'Cats of the Cosmos Max Treasures (Ch. 1-3)',
            'sec_stage_unlock': 'Stage Clear & Unlock',
            'chk_clear_eoc': 'Clear Empire of Cats (Ch. 1–3)',
            'chk_clear_itf': 'Clear Into the Future (Ch. 1–3)',
            'chk_clear_cotc': 'Clear Cats of the Cosmos (Ch. 1–3)',
            'chk_clear_aku': 'Clear Aku Realm',
            'chk_clear_tutorial': 'Clear Tutorial',
            'sec_other_params': 'Other Parameters',
            'label_play_time': 'Play Time (Hours)',
            'tip_play_time': 'Recommended to match actual progress',
            'label_gold_pass_renewal': 'Gold Pass Renewal Times',
            'tip_gold_pass_renewal': 'Cumulative renewals (0 = reset or not purchased)',
            'chk_unlock_medals': 'Unlock All Medals / Achievements',
            'label_labyrinth': 'Underground Labyrinth Medals (Max 9,999)',
            'res_title': 'Save Uploaded Successfully!',
            'res_warning': 'Please save the following codes carefully. The previous transfer code is now invalid.',
            'res_new_transfer': 'New Transfer Code',
            'res_new_conf': 'New Confirmation Code',
            'btn_copy': 'Copy',
            'btn_restart': 'Back to Login',
            'footer_github': 'GitHub Repository',
            'footer_kofi': 'Support on Ko-fi',
            'footer_copyright': 'Copyright Notice',
            'footer_disclaimer': 'Disclaimer',
            'footer_install_app': 'Install App',
            'disclaimer_modal_title': 'Disclaimer',
            'copyright_modal_title': 'Copyright & Trademark Notice',
            'modal_btn_understand': 'I Understand & Agree',
            'modal_btn_close': 'Close',
            'disclaimer_p1_title': '【Academic & Research Purposes】',
            'disclaimer_p1_text': 'This project is intended strictly for academic research, data structure exploration, and personal save backup purposes, not for commercial profit or disrupting fair play.',
            'disclaimer_p2_title': '【Fair Use & Risk Assumption】',
            'disclaimer_p2_text': 'Please adhere to fair use principles. Excessive modifications (such as cat food, tickets, XP, or abnormal unit stats) carry a high risk of triggering server detection and resulting in account suspension or permanent bans. Users assume all responsibility and risks.',
            'disclaimer_p3_title': '【No Affiliation】',
            'disclaimer_p3_text': 'This tool is independently developed and maintained by the community, with no affiliation, authorization, or sponsorship from PONOS Corporation.',
            'disclaimer_p4_title': '【Support the Official Game】',
            'disclaimer_p4_text': 'Please support the official game "The Battle Cats", respect developer creativity, and maintain a positive community.',
            'copyright_p1_title': '【Intellectual Property】',
            'copyright_p1_text': 'All characters, art assets, sounds, and registered trademarks of "The Battle Cats" belong to their respective copyright holder, PONOS Corporation.',
            'copyright_p2_title': '【Open Source License】',
            'copyright_p2_text': 'The source code of this tool is released under the MIT License for technical education and offline backup use.',
            'start_disclaimer_title': 'Terms of Use & Risk Acceptance',
            'start_disclaimer_p1_title': '【Account Ban Risk & Self-Responsibility】',
            'start_disclaimer_p1_text': 'Modifying save files carries the risk of official detection and account suspension (ban). This tool is strictly for personal backup and educational research. Users assume all risks; the developers and administrators bear no responsibility for any banned or damaged accounts.',
            'start_disclaimer_p2_title': '【Do NOT Leave or Minimize Browser During Process】',
            'start_disclaimer_p2_text': 'While reading, modifying, or uploading saves to the server, do NOT switch apps, leave the page, minimize the browser, or lock your screen. Mobile/desktop browsers suspend background network threads, which will cause timeout, transfer failure, or permanent save loss.',
            'start_disclaimer_p3_title': '【Take Screenshots & Contact Admin If Issues Occur】',
            'start_disclaimer_p3_text': 'If you encounter any connection errors, code abnormalities, or upload failures, please take an immediate screenshot of the codes and message the administrator for assistance.',
            'start_disclaimer_p4_title': '【Safety Guidelines & Best Practices】',
            'start_disclaimer_p4_text': '1. Always back up/screenshot your original transfer codes and Inquiry Code first. 2. Follow safe thresholds (e.g., Cat Food ≤ 45,000, Rare Tickets ≤ 299). 3. Transfer the newly generated save back to your game promptly after completion.',
            'start_disclaimer_btn_cancel': 'Cancel',
            'start_disclaimer_btn_agree': 'I Understand & Agree, Start',
            'toast_save_loaded': 'Save data loaded successfully!',
            'toast_calculating': 'Calculating changes...',
            'toast_communicating': 'Communicating with server...',
            'toast_lang_switched': 'Language switched to: English',
            'toast_region_selected': 'Selected game region: ',
            'grid_battle_items': ['Speed Up', 'Treasure Radar', 'Rich Cat', 'Cat CPU', 'Prof. Cat Jobs', 'Sniper the Cat'],
            'grid_catamin': ['Catamin A', 'Catamin B', 'Catamin C'],
            'grid_catseye': ['EX', 'Rare', 'Super Rare', 'Uber Rare', 'Legend', 'Dark'],
            'grid_materials': ['Bricks', 'Feathers', 'Coal', 'Sprockets', 'Gold', 'Meteorite', 'Beast Stones', 'Ammonite'],
            'regions': {
                'tw': 'TW (Taiwan)',
                'jp': 'JP (Japan)',
                'en': 'EN (Global)',
                'kr': 'KR (Korea)'
            }
        },
        'kr': {
            'app_title': '냥코 대전쟁 온라인 세이브 에디터',
            'app_logo_alt': '냥코 대전쟁',
            'hero_game_title': '수정 튜토리얼',
            'hero_btn_start': '수정 시작하기',
            'btn_back_home': '홈으로 돌아가기',
            'news_main_title': '이벤트 소식',
            'news_sub_title': 'EVENT',
            'login_card_title': '계정 로그인',
            'transfer_code_label': '이어하기 코드 (Transfer Code)',
            'transfer_code_ph': '이어하기 코드를 입력하세요',
            'conf_code_label': '인증번호 (Confirmation Code)',
            'conf_code_ph': '인증번호를 입력하세요',
            'region_label': '지역',
            'version_label': '버전',
            'btn_login': '세이브 데이터 다운로드 및 읽기',
            'btn_guide': '이어하기 방법 안내',
            'btn_upload': '서버에 저장 및 업로드',
            'tab_items': '아이템 수정',
            'tab_advanced': '고급 기능',
            'ban_safe': '계정 상태 안전 (이상 없음)',
            'ban_warn': '계정 경고 플래그 있음',
            'ban_danger': '계정 정지 플래그 (저장 시 자동 해제)',
            'sec_core': '핵심 물자',
            'label_catfood': '고양이 통조림',
            'tip_catfood': '권장 상한: 45,000',
            'label_xp': 'XP 경험치',
            'tip_xp': '권장 상한: 99,999,999',
            'label_np': 'NP 본능 포인트',
            'tip_np': '상한: 9,999',
            'label_leadership': '리더십',
            'tip_leadership': '상한: 999',
            'sec_gacha': '뽑기 티켓 (고위험)',
            'label_silver_ticket': '일반 티켓 Normal',
            'tip_silver_ticket': '상한: 999',
            'label_gold_ticket': '레어 티켓 Rare',
            'tip_gold_ticket': '상한: 299',
            'label_plat_ticket': '플래티넘 티켓',
            'tip_plat_ticket': '상한: 9 (고위험, 조각 권장)',
            'label_legend_ticket': '레전드 티켓',
            'tip_legend_ticket': '상한: 4 (극고위험)',
            'label_plat_shards': '플래티넘 조각',
            'tip_plat_shards': '상한: 99',
            'sec_materials_items': '각종 소재 및 아이템',
            'sec_battle_items': '전투 아이템 (각 상한 9,999)',
            'sec_catamin': '냥코 비타 (각 상한 9,999)',
            'sec_catseye': '캣츠아이 (각 상한 9,999)',
            'sec_catfruit': '개개비 (각 상한 998)',
            'sec_talent_orbs': '본능 구슬 (각 상한 998)',
            'sec_materials': '성 소재 (각 상한 9,999)',
            'sec_advanced_batch': '고급 일괄 수정',
            'sec_cats_package': '고양이 종합 패키지',
            'chk_all_cats': '전 캐릭터 획득 (EX–레전드)',
            'chk_true_form': '3진 전체 해금',
            'chk_ultra_form': '4진 전체 해금',
            'chk_max_level': '레벨 최대 (플러스 포함)',
            'chk_max_talents': '모든 본능 만렙',
            'sec_cats_batch': '특정 고양이 획득 (일괄)',
            'txt_cats_batch_tip': '아래 칸에 고양이 ID를 입력하세요 (중복 및 유효하지 않은 ID 자동 필터링):',
            'btn_add_slot': '+ 칸 추가',
            'btn_confirm_cats': '위 고양이 해금 확정',
            'sec_gamatoto': '가마토토 탐험대',
            'chk_legend_helpers': '전 대원을 [레전드 대원]으로 변경 (10명)',
            'chk_max_gamatoto': '가마토토 레벨 130 + 경험치 최대',
            'sec_main_story': '메인 스토리 진행도',
            'chk_treasure_eoc': '세계편 최고 보물 (1-3장)',
            'chk_treasure_itf': '미래편 최고 보물 (1-3장)',
            'chk_treasure_cotc': '우주편 최고 보물 (1-3장)',
            'sec_stage_unlock': '스테이지 해금',
            'chk_clear_eoc': '세계편 클리어 (1–3장)',
            'chk_clear_itf': '미래편 클리어 (1–3장)',
            'chk_clear_cotc': '우주편 클리어 (1–3장)',
            'chk_clear_aku': '마계편 클리어 (Aku Realm)',
            'chk_clear_tutorial': '튜토리얼 클리어',
            'sec_other_params': '기타 설정',
            'label_play_time': '플레이 시간 (시간)',
            'tip_play_time': '진행도에 맞는 설정 권장',
            'label_gold_pass_renewal': '골드 회원 갱신 횟수',
            'tip_gold_pass_renewal': '누적 구매／갱신 횟수 (0은 리셋 또는 미구매)',
            'chk_unlock_medals': '모든 메달 / 업적 해금',
            'label_labyrinth': '지하 미궁 메달 (각 상한 9,999)',
            'res_title': '세이브 데이터 업로드 완료!',
            'res_warning': '아래 정보를 반드시 기록하고 안전하게 보관하세요. 기존 이어하기 코드는 만료되었습니다.',
            'res_new_transfer': '새 이어하기 코드 (New Transfer Code)',
            'res_new_conf': '새 인증번호 (New Confirmation Code)',
            'btn_copy': '복사',
            'btn_restart': '로그인 화면으로 돌아가기',
            'footer_github': 'GitHub 프로젝트',
            'footer_kofi': '후원하기',
            'footer_copyright': '저작권 안내',
            'footer_disclaimer': '면책 조항',
            'footer_install_app': '앱 설치',
            'disclaimer_modal_title': '면책 조항',
            'copyright_modal_title': '저작권 및 상표 안내',
            'modal_btn_understand': '확인 및 동의',
            'modal_btn_close': '닫기',
            'disclaimer_p1_title': '【학술 교류 및 기술 연구】',
            'disclaimer_p1_text': '본 프로젝트는 정보 보안 기술 연구, 데이터 구조 학습 및 개인 세이브 데이터 백업 목적으로만 제공되며, 상업적 이익이나 게임 환경 훼손을 목적으로 하지 않습니다.',
            'disclaimer_p2_title': '【공정 이용 및 위험 부담】',
            'disclaimer_p2_text': '공정 이용 원칙을 준수해 주십시오. 과도한 수치 수정(통조림, 뽑기 티켓, 경험치, 스탯 등)은 공식 감지 시스템에 의해 계정 제재(밴)를 초래할 수 있으며, 이로 인한 모든 책임과 위험은 사용자 본인에게 있습니다.',
            'disclaimer_p3_title': '【비공식 개발 안내】',
            'disclaimer_p3_text': '본 프로젝트는 커뮤니티에서 독립적으로 개발 및 유지보수하며, PONOS(포노스) 주식회사와 어떠한 제휴나 공인 관계도 없습니다.',
            'disclaimer_p4_title': '【정품 게임 이용 권장】',
            'disclaimer_p4_text': '공식 정품 게임인 《냥코 대전쟁》을 아껴주시고, 개발사의 노고를 존중하며 건전한 게임 환경 조성에 동참해 주시기 바랍니다.',
            'copyright_p1_title': '【지식재산권 안내】',
            'copyright_p1_text': '《냥코 대전쟁》의 캐릭터, 그래픽, 사운드 및 관련 상표에 대한 모든 저작권과 지식재산권은 원저작권자인 PONOS 주식회사에 귀속됩니다.',
            'copyright_p2_title': '【오픈소스 라이선스】',
            'copyright_p2_text': '본 웹 에디터의 소스코드는 MIT License에 따라 공개되어 있습니다.',
            'start_disclaimer_title': '이용 수칙 및 위험 부담 동의',
            'start_disclaimer_p1_title': '【계정 정지(밴) 위험에 관한 본인 책임 안내】',
            'start_disclaimer_p1_text': '세이브 데이터 수정은 공식 서버의 감지 및 계정 영구 정지 위험이 따릅니다. 본 툴은 개인 백업 및 연구용으로 제공되며, 모든 이용 결과는 사용자 본인의 책임입니다. 계정 정지 시 본 사이트 및 관리팀은 일체의 책임을 지지 않습니다.',
            'start_disclaimer_p2_title': '【진행 중 브라우저 이탈 및 화면 전환 절대 금지】',
            'start_disclaimer_p2_text': '데이터 읽기, 수정 및 서버 업로드 진행 중에는 절대로 화면을 닫거나, 다른 앱으로 전환하거나, 화면을 잠그지 마십시오. 백그라운드 전환 시 통신이 차단되어 업로드 실패 및 세이브 데이터 유실이 발생할 수 있습니다.',
            'start_disclaimer_p3_title': '【문제 발생 시 스크린샷 보관 후 관리자 문의】',
            'start_disclaimer_p3_text': '작업 중 연결 시간 초과나 오류가 발생하면 즉시 현재 화면(인계 코드 포함)을 캡처하여 관리자에게 문의해 주십시오.',
            'start_disclaimer_p4_title': '【안전 수칙 및 권장 사항】',
            'start_disclaimer_p4_text': '① 작업 전 게임 내 원래 인계 코드와 문의 코드를 반드시 캡처해 두십시오. ② 권장 안전 수치(통조림 45,000 이하, 레어 티켓 299 이하)를 준수하십시오. ③ 업로드 완료 후 신규 코드로 즉시 게임에 이어하기를 완료하십시오.',
            'start_disclaimer_btn_cancel': '취소',
            'start_disclaimer_btn_agree': '동의하고 시작하기',
            'toast_save_loaded': '세이브 데이터를 성공적으로 불러왔습니다!',
            'toast_calculating': '차이점 계산 중...',
            'toast_communicating': '서버와 통신 중...',
            'toast_lang_switched': '언어가 변경되었습니다: 한국어',
            'toast_region_selected': '게임 지역을 선택했습니다: ',
            'grid_battle_items': ['스피드업', '트레저 레이다', '도령', '야옹컴', '박사', '스나이퍼'],
            'grid_catamin': ['냥코비타A', '냥코비타B', '냥코비타C'],
            'grid_catseye': ['EX', '레어', '슈퍼레어', '울트라슈퍼레어', '레전드', '다크'],
            'grid_materials': ['벽돌', '깃털', '비장탄', '톱니바퀴', '황금', '우주석', '운석', '수석'],
            'regions': {
                'tw': 'TW (대만판)',
                'jp': 'JP (일본판)',
                'en': 'EN (글로벌)',
                'kr': 'KR (한국판)'
            }
        }
    };

    window.I18N = I18N_DICTIONARY;

    window.getCurrentWebLang = function() {
        return localStorage.getItem('bc_editor_web_lang') || 'tw';
    };

    window.t = function(key) {
        const lang = window.getCurrentWebLang();
        const dict = I18N_DICTIONARY[lang] || I18N_DICTIONARY['tw'];
        return dict[key] || (I18N_DICTIONARY['tw'][key] || key);
    };

    window.setWebLanguage = function(lang) {
        if (!I18N_DICTIONARY[lang]) lang = 'tw';
        localStorage.setItem('bc_editor_web_lang', lang);
        const dict = I18N_DICTIONARY[lang];

        // 1. 更新所有帶有 data-i18n 的元素文字
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            if (dict[key] !== undefined) {
                el.textContent = dict[key];
            }
        });

        // 2. 更新所有帶有 data-i18n-ph 的 input placeholder
        document.querySelectorAll('[data-i18n-ph]').forEach(el => {
            const key = el.getAttribute('data-i18n-ph');
            if (dict[key] !== undefined) {
                el.placeholder = dict[key];
            }
        });

        // 3. 更新標題與 Logo alt
        if (dict['app_title']) {
            document.title = `${dict['app_title']} - BattleCats-Web-Editor`;
        }
        const logo = document.querySelector('.header-logo');
        if (logo && dict['app_logo_alt']) {
            logo.alt = dict['app_logo_alt'];
        }

        // 4. 更新頂部 Languages 下拉選單中 active 標記
        const langMenu = document.getElementById('langMenu');
        if (langMenu) {
            langMenu.querySelectorAll('.lang-menu-item').forEach(item => {
                item.classList.toggle('active', item.getAttribute('data-code') === lang);
            });
        }

        // 5. 更新表單內的遊戲地區文字選項 (根據當前 UI 語言顯示對應語言的地區名稱)
        const formLangMenu = document.getElementById('formLangMenu');
        const formLangName = document.getElementById('formLangName');
        const countrySelect = document.getElementById('countryCode');
        const currentRegion = countrySelect ? countrySelect.value : 'tw';

        if (dict.regions) {
            if (formLangMenu) {
                formLangMenu.querySelectorAll('.form-lang-item').forEach(item => {
                    const code = item.getAttribute('data-code');
                    const textSpan = item.querySelector('span:first-child');
                    if (textSpan && dict.regions[code]) {
                        textSpan.textContent = dict.regions[code];
                    }
                });
            }
            if (formLangName && dict.regions[currentRegion]) {
                formLangName.textContent = dict.regions[currentRegion];
            }
        }

        // 6. 更新動態物品格線標籤 (若已生成)
        const updateGridLabels = (containerId, labels) => {
            const container = document.getElementById(containerId);
            if (!container || !labels) return;
            const items = container.querySelectorAll('.input-item label');
            items.forEach((lbl, idx) => {
                if (labels[idx]) lbl.textContent = labels[idx];
            });
        };
        updateGridLabels('battle-items-grid', dict['grid_battle_items']);
        updateGridLabels('catamin-grid', dict['grid_catamin']);
        updateGridLabels('catseye-grid', dict['grid_catseye']);
        updateGridLabels('base-materials-grid', dict['grid_materials']);

        // 7. 更新安全性標章文字 (若當前處於顯示狀態)
        const banBadge = document.getElementById('banStatusBadge');
        if (banBadge && banBadge.style.display !== 'none' && window.lastSaveData) {
            if (window.lastSaveData.banned) {
                banBadge.textContent = dict['ban_danger'];
            } else if (window.lastSaveData.show_ban_message) {
                banBadge.textContent = dict['ban_warn'];
            } else {
                banBadge.textContent = dict['ban_safe'];
            }
        }

        // 觸發自定義事件供其他邏輯監聽
        window.dispatchEvent(new CustomEvent('weblangchange', { detail: { lang, dict } }));
    };

    // DOM 載入後自動套用已儲存之語言
    document.addEventListener('DOMContentLoaded', function() {
        const initialLang = window.getCurrentWebLang();
        window.setWebLanguage(initialLang);
    });
})();
