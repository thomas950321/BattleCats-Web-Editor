document.addEventListener('DOMContentLoaded', () => {
    let sessionToken = null;
    let editorPassword = null;
    let adminPassword = null;

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    // 元素引用
    const heroSection = document.getElementById('hero-activity-section');
    const loginPanel = document.getElementById('login-panel');
    const btnBackToHero = document.getElementById('btnBackToHero');
    const dashboard = document.getElementById('dashboard');
    const resultPanel = document.getElementById('result-panel');
    const btnLogin = document.getElementById('btnLogin');
    const btnUpload = document.getElementById('btnUpload');
    const btnRestart = document.getElementById('btnRestart');
    const notification = document.getElementById('notification');
    const resTransferCode = document.getElementById('resTransferCode');
    const resConfCode = document.getElementById('resConfCode');
    const inquiryCodeDisplay = document.getElementById('inquiryCodeDisplay');
    const resultTitle = document.getElementById('resultTitle');
    const resultWarning = document.getElementById('resultWarning');

    // 結果面板模式切換
    function setResultMode(isTransplant) {
        const origSection = document.getElementById('originalAccountSection');
        const cloneLabel = document.getElementById('cloneAccountLabel');
        const labelTC = document.getElementById('labelNewTC');
        const labelCC = document.getElementById('labelNewCC');
        if (isTransplant) {
            if (resultTitle) resultTitle.textContent = '移植成功！';
            if (resultWarning) resultWarning.textContent = '空殼帳號已注入強帳進度，以下是新的轉移號碼。';
            if (origSection) origSection.classList.add('hidden');
            if (cloneLabel) cloneLabel.classList.add('hidden');
            if (labelTC) labelTC.textContent = '轉移號碼 (Transfer Code)';
            if (labelCC) labelCC.textContent = '認證號碼 (Confirmation Code)';
        } else {
            if (resultTitle) resultTitle.textContent = '存檔上傳成功！';
            if (resultWarning) resultWarning.textContent = '請務必記下並妥善保存下列資訊，原有的轉移號碼已失效。';
            if (origSection) origSection.classList.add('hidden');
            if (cloneLabel) cloneLabel.classList.add('hidden');
            if (labelTC) labelTC.textContent = '新轉移號碼 (New Transfer Code)';
            if (labelCC) labelCC.textContent = '新認證號碼 (New Confirmation Code)';
        }
    }


    // 狀態切換 - 通知
    function showNotification(message, type = 'success') {
        notification.textContent = message;
        notification.className = `notification ${type}`;
        notification.classList.remove('hidden');
        clearTimeout(notification._t);
        notification._t = setTimeout(() => notification.classList.add('hidden'), 3000);
    }

    // 自動 Clamp (防止過大數值)
    document.addEventListener('change', e => {
        const el = e.target;
        if (el.type !== 'number' || el.value === '') return;
        const max = parseInt(el.max);
        const min = parseInt(el.min) || 0;
        const val = parseInt(el.value);
        if (!isNaN(max) && val > max) {
            el.value = max;
            showNotification(`已自動修正為上限 ${max.toLocaleString()}`, 'warn');
        } else if (val < min) {
            el.value = min;
        }
    });

    // 複製功能
    document.querySelectorAll('.btn-copy').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-target');
            const text = document.getElementById(targetId).textContent;
            navigator.clipboard.writeText(text).then(() => {
                showNotification('已複製到剪貼簿！', 'success');
            });
        });
    });

    // 返回登入時，重置結果面板到一般模式
    btnRestart.addEventListener('click', () => {
        setResultMode(false);
        location.reload();
    });

    // 分頁切換
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.tab;

            // 按鈕狀態
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // 內容狀態
            document.querySelectorAll('.tab-content').forEach(content => {
                content.classList.add('hidden');
                content.classList.remove('active');
            });
            const targetContent = document.getElementById(target);
            if (targetContent) {
                targetContent.classList.remove('hidden');
                targetContent.classList.add('active');
            }
        });
    });

    // 項目名稱映射
    const itemNames = {
        '戰鬥道具': ['加速', '寶物雷達', '土豪貓', '貓咪電腦', '洞悉先機', '狙擊手'],
        '喵力達': ['喵力達【A】', '喵力達【B】', '喵力達【C】'],
        '貓眼石': ['EX', '稀有', '激稀有', '超激稀有', '傳說', '闇'],
        '基地素材': ['紅磚', '羽毛', '備長炭', '鋼製齒輪', '黃金', '宇宙石', '神祕骨頭', '菊石'],
        '貓薄荷': [
            '紫色薄荷種子', '紅色薄荷種子', '藍色薄荷種子', '綠色薄荷種子', '黃色薄荷種子',
            '紫色貓薄荷', '紅色貓薄荷', '藍色貓薄荷', '綠色貓薄荷', '黃色貓薄荷',
            '彩虹貓薄荷',
            '古代貓薄荷種子',
            '古代貓薄荷',
            '彩虹貓薄荷種子',
            '黃金貓薄荷',
            '惡魔貓薄荷種子',
            '惡魔貓薄荷',
            '黃金貓薄荷種子',
            '紫獸石',
            '紅獸石',
            '藍獸石',
            '綠獸石',
            '黃獸石',
            '彩虹獸石',
            '紫獸結晶',
            '紅獸結晶',
            '藍獸結晶',
            '綠獸結晶',
            '黃獸結晶'
        ]
    };

    // --- 新增：批次獲得貓咪的格子管理 ---
    function addCatInput() {
        const grid = document.getElementById('catUnlockGrid');
        if (!grid) return;
        const item = document.createElement('div');
        item.className = 'flex-item';
        item.style.minWidth = '80px';
        item.innerHTML = `
            <input type="text" class="cat-unlock-input" placeholder="ID-形態" style="width: 100%; padding: 6px; border: 1px solid var(--border); border-radius: 4px;">
        `;
        grid.appendChild(item);
    }

    function initCatUnlockGrid() {
        const grid = document.getElementById('catUnlockGrid');
        if (!grid) return;
        grid.innerHTML = '';
        for (let i = 0; i < 5; i++) {
            addCatInput();
        }
    }

    function ensureGoldPassRenewalField() {
        if (document.getElementById('goldPassRenewalTimes')) return;

        const playTimeInput = document.getElementById('playTime');
        if (!playTimeInput) return;

        const playTimeItem = playTimeInput.closest('.input-item');
        const parentGrid = playTimeItem?.parentElement;
        if (!parentGrid) return;

        const field = document.createElement('div');
        field.className = 'input-item';
        field.innerHTML = `
            <label>Gold Pass Renewal Times</label>
            <input type="number" id="goldPassRenewalTimes" min="0" max="99999" placeholder="0">
            <small class="tip">Maps to officer_pass.gold_pass.total_renewal_times</small>
        `;
        parentGrid.appendChild(field);
    }

    const btnAddCatInput = document.getElementById('btnAddCatInput');
    if (btnAddCatInput) {
        btnAddCatInput.addEventListener('click', addCatInput);
    }

    // 輔助函式：生成動態網格 (使用新版 .flex-item 結構)
    function generateGrid(containerId, data, prefix) {
        const container = document.getElementById(containerId);
        if (!container) return;
        container.innerHTML = '';

        if (!Array.isArray(data)) {
            console.warn(`[Render] ${prefix} 數據為空或非數組格式`);
            data = [];
        }

        const maxLimit = (prefix === '貓薄荷' || prefix === '本能玉') ? 998 : 9999;

        data.forEach((val, i) => {
            const item = document.createElement('div');
            item.className = 'flex-item';

            let name = '';
            let amount = val;
            let id = i;
            if (typeof val === 'object' && val !== null) {
                name = val.name;
                amount = val.amount;
                id = val.id;
            } else {
                name = (itemNames[prefix] && itemNames[prefix][i]) ? itemNames[prefix][i] : `${prefix} ${i + 1}`;
            }

            item.innerHTML = `
                <label>${name}</label>
                <input type="number" class="${prefix}-input" data-index="${id}" value="${amount}" min="0" max="${maxLimit}" placeholder="0">
            `;
            container.appendChild(item);
        });
    }

    // 登入讀取
    btnLogin.addEventListener('click', async () => {
        // 修改頁密碼機制（暫時註解）
        /*
        let pwd = editorPassword;
        if (!pwd) {
            pwd = prompt("請輸入密碼以進行帳號登入與修改：");
            if (pwd === null) {
                return;
            }
            if (!pwd.trim()) {
                alert("密碼不能為空！");
                return;
            }
            pwd = pwd.trim();
        }
        */

        btnLogin.disabled = true;
        btnLogin.textContent = '讀取中...';

        const payload = {
            transfer_code: document.getElementById('transferCode').value.trim(),
            confirmation_code: document.getElementById('confCode').value.trim(),
            country_code: document.getElementById('countryCode').value,
            game_version: document.getElementById('gameVersion').value.trim()
        };

        if (!payload.transfer_code || !payload.confirmation_code) {
            showNotification('請輸入完整的轉移號碼資訊', 'error');
            btnLogin.disabled = false;
            btnLogin.textContent = '下載並讀取存檔';
            return;
        }

        try {
            const response = await fetch('/login', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json'
                    // 'X-Editor-Password': pwd
                },
                body: JSON.stringify(payload)
            });

            /*
            if (response.status === 401) {
                editorPassword = null;
                showNotification('密碼錯誤，請重新確認', 'error');
                return;
            }
            */

            const result = await response.json();

            if (result.status === 'success') {
                // editorPassword = pwd;
                sessionToken = result.session_token;
                showNotification('存檔讀取成功！');
                if (heroSection) heroSection.classList.add('hidden');
                loginPanel.classList.add('hidden');
                dashboard.classList.remove('hidden');

                // 抓取真實數據
                const saveDataRes = await fetch('/save/get', {
                    headers: { 'X-Session-Token': sessionToken }
                });
                if (!saveDataRes.ok) throw new Error('無法獲取存檔詳細數據');
                const saveData = await saveDataRes.json();
                window.lastSaveData = JSON.parse(JSON.stringify(saveData)); // 拍攝初始快照
                ensureGoldPassRenewalField();

                // 基礎物資
                document.getElementById('catfood').value = saveData.catfood;
                document.getElementById('xp').value = saveData.xp;
                document.getElementById('np').value = saveData.np || 0;
                document.getElementById('leadership').value = saveData.leadership || 0;

                // 扭蛋券
                document.getElementById('normalTickets').value = saveData.normal_tickets;
                document.getElementById('rareTickets').value = saveData.rare_tickets;
                document.getElementById('platinumTickets').value = saveData.platinum_tickets;
                document.getElementById('legendTickets').value = saveData.legend_tickets;
                document.getElementById('platinumShards').value = saveData.platinum_shards || 0;

                // 其他
                generateGrid('talent-orbs-grid', saveData.talent_orbs || [], '本能玉');
                generateGrid('labyrinthMedalsGrid', saveData.labyrinth_medals || [], '迷宮獎牌');
                document.getElementById('playTime').value = saveData.play_time || 0;
                const goldPassRenewalInput = document.getElementById('goldPassRenewalTimes');
                if (goldPassRenewalInput) {
                    goldPassRenewalInput.value = saveData.gold_pass_renewal_times || 0;
                }

                // 動態生成素材列表 (增加安全回退值)
                generateGrid('battle-items-grid', saveData.battle_items || [], '戰鬥道具');
                generateGrid('catamins-grid', saveData.catamins || [], '喵力達');
                generateGrid('catseyes-grid', saveData.catseyes || [], '貓眼石');
                generateGrid('catfruit-grid', saveData.catfruit || [], '貓薄荷');
                generateGrid('base-materials-grid', saveData.base_materials || [], '基地素材');
                initCatUnlockGrid(); // 初始化貓咪解鎖格子

                document.getElementById('inquiryCodeDisplay').textContent = `ID: ${saveData.inquiry_code || 'N/A'}`;
                const banBadge = document.getElementById('banStatusBadge');
                banBadge.style.display = 'inline-flex';
                if (saveData.banned) {
                    banBadge.style.color = '#991B1B';
                    banBadge.style.background = '#FDEDEC';
                    banBadge.style.border = '2px solid #E74C3C';
                    banBadge.textContent = '帳號已有封號標記 (本次儲存將自動為您解除)';
                } else if (saveData.show_ban_message) {
                    banBadge.style.color = '#B7791F';
                    banBadge.style.background = '#FEF9E7';
                    banBadge.style.border = '2px solid #F39C12';
                    banBadge.textContent = '帳號顯示封鎖警告 (Warning)';
                } else {
                    banBadge.style.color = '#1B5E20';
                    banBadge.style.background = '#E8F8F0';
                    banBadge.style.border = '2px solid #2ECC71';
                    banBadge.textContent = '帳號狀態安全 (無異常標記)';
                }

                if (saveData.tutorial_auto_skipped) {
                    showNotification('偵測到帳號尚未完成新手教學，已自動為您跳過！', 'success');
                }
            } else {
                showNotification('讀取失敗: ' + (result.detail || '碼錯誤或連線失敗'), 'error');
            }
        } catch (err) {
            console.error(err);
            showNotification('操作失敗: ' + err.message, 'error');
        } finally {
            btnLogin.disabled = false;
            btnLogin.textContent = '下載並讀取存檔';
        }
    });

    // 儲存並上傳
    btnUpload.addEventListener('click', async () => {
        if (!window.lastSaveData) return;
        btnUpload.disabled = true;
        btnUpload.textContent = '計算差異中...';

        try {
            const getListValues = (selector) => {
                return Array.from(document.querySelectorAll(selector))
                    .sort((a, b) => a.dataset.index - b.dataset.index)
                    .map(input => parseInt(input.value) || 0);
            };

            const getListMap = (selector) => {
                const map = {};
                document.querySelectorAll(selector).forEach(input => {
                    map[input.dataset.index] = parseInt(input.value) || 0;
                });
                return map;
            };

            // 核心：比對差異 (Dirty Check)
            const updates = {};
            const itemIds = [
                ['catfood', 'catfood'], ['xp', 'xp'], ['np', 'np'],
                ['leadership', 'leadership'], ['normalTickets', 'normal_tickets'],
                ['rareTickets', 'rare_tickets'], ['platinumTickets', 'platinum_tickets'],
                ['legendTickets', 'legend_tickets'], ['platinumShards', 'platinum_shards'],
                ['playTime', 'play_time'], ['goldPassRenewalTimes', 'gold_pass_renewal_times']
            ];

            // 1. 比對基礎數值 (增加安全檢查)
            itemIds.forEach(([domId, saveKey]) => {
                const el = document.getElementById(domId);
                if (el) {
                    const val = parseInt(el.value) || 0;
                    if (val !== window.lastSaveData[saveKey]) {
                        updates[saveKey] = val;
                    }
                }
            });

            // 2. 比對列表類 (數組)
            const listGrids = {
                battle_items: '.戰鬥道具-input',
                catamins: '.喵力達-input',
                catseyes: '.貓眼石-input',
                catfruit: '.貓薄荷-input',
                base_materials: '.基地素材-input',
                labyrinth_medals: '.迷宮獎牌-input'
            };

            for (const [key, selector] of Object.entries(listGrids)) {
                const currentList = getListValues(selector);
                const originalList = window.lastSaveData[key] || [];
                if (JSON.stringify(currentList) !== JSON.stringify(originalList)) {
                    updates[key] = currentList;
                }
            }

            // 3. 比對本能珠 (字典)
            const currentOrbs = getListMap('.本能玉-input');
            const originalOrbs = {};
            (window.lastSaveData.talent_orbs || []).forEach(o => originalOrbs[o.id] = o.amount);
            if (JSON.stringify(currentOrbs) !== JSON.stringify(originalOrbs)) {
                updates.talent_orbs = currentOrbs;
            }

            const payload = {
                items: updates,
                stages: {
                    clear_tutorial: document.getElementById('clearTutorial')?.checked || false,
                    clear_world: document.getElementById('clearWorld')?.checked || false,
                    clear_future: document.getElementById('clearFuture')?.checked || false,
                    clear_cosmos: document.getElementById('clearCosmos')?.checked || false,
                    clear_aku: document.getElementById('clearAku')?.checked || false,
                    max_treasures_world: document.getElementById('advMaxTreasuresWorld')?.checked || false,
                    max_treasures_future: document.getElementById('advMaxTreasuresFuture')?.checked || false,
                    max_treasures_cosmos: document.getElementById('advMaxTreasuresCosmos')?.checked || false,
                    unlock_medals: document.getElementById('advUnlockMedals')?.checked || false
                },
                advanced: {
                    cats: {
                        unlock_all: document.getElementById('advUnlockAll')?.checked || false,
                        max_level: document.getElementById('advMaxLevel')?.checked || false,
                        true_form: document.getElementById('advTrueForm')?.checked || false,
                        fourth_form: document.getElementById('advFourthForm')?.checked || false,
                        max_talents: document.getElementById('advMaxTalents')?.checked || false,
                        unlock_cat_ids: document.getElementById('advUnlockSingleCat')?.checked ?
                            Array.from(document.querySelectorAll('.cat-unlock-input'))
                                .map(input => input.value.trim())
                                .filter(val => val !== '') : null
                    },
                    tech: {
                        max_all_tech: document.getElementById('advMaxTech')?.checked || false
                    },
                    progress: {
                        max_gamatoto: document.getElementById('advMaxGamatoto')?.checked || false,
                        best_gamatoto_members: document.getElementById('advBestMembers')?.checked || false,
                    },
                }
            };

            // 第一步：套用修改
            btnUpload.textContent = '正在通訊...';
            const patchResp = await fetch('/save/patch', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Session-Token': sessionToken
                },
                body: JSON.stringify(payload)
            });

            if (!patchResp.ok) {
                const errData = await patchResp.json();
                throw new Error(errData.detail || '套用修改失敗');
            }

            // T-010：解析批次解鎖結果，顯示失敗明細
            const patchData = await patchResp.json();
            if (patchData.unlock_results) {
                const failed = patchData.unlock_results.filter(r => !r.ok);
                const succeeded = patchData.unlock_results.filter(r => r.ok);
                if (failed.length > 0) {
                    const failMsgs = failed.map(r => `・${r.id}：${r.msg}`).join('\n');
                    showNotification(`${succeeded.length} 隻解鎖成功，${failed.length} 隻失敗：\n${failMsgs}`, 'warn');
                } else if (succeeded.length > 0) {
                    showNotification(`${succeeded.length} 隻貓咪全部解鎖成功！`, 'success');
                }
            }

            // 第二步：執行上傳
            showNotification('正在上傳至遊戲伺服器...');
            const uploadResp = await fetch('/save/upload', {
                method: 'POST',
                headers: { 'X-Session-Token': sessionToken }
            });
            if (!uploadResp.ok) {
                const errData = await uploadResp.json();
                throw new Error(errData.detail || '伺服器上傳失敗');
            }

            const result = await uploadResp.json();

            if (result.status === 'success') {
                dashboard.classList.add('hidden');
                resultPanel.classList.remove('hidden');
                resTransferCode.textContent = result.new_transfer_code;
                resConfCode.textContent = result.new_confirmation_code;

                // 不將高敏感轉移碼／認證碼寫入瀏覽器儲存區；只在畫面上顯示一次。
                showNotification('上傳成功！請立即以安全方式保存新碼。');
            }
        } catch (err) {
            showNotification(err.message || '操作過程發生錯誤', 'error');
        } finally {
            btnUpload.disabled = false;
            btnUpload.textContent = '儲存並上傳至伺服器';
        }
    });

    const btnRecover = document.getElementById('btnRecoverLastCode');
    if (btnRecover) {
        btnRecover.addEventListener('click', () => {
            showNotification('為安全起見，網站不會在瀏覽器保存上次代碼。', 'warn');
        });
    }




    // --- 歷史存檔資料庫 (後台) 功能 ---
    const adminPanel = document.getElementById('admin-panel');
    const headerLogo = document.querySelector('.header-logo');
    const btnExitAdmin = document.getElementById('btnExitAdmin');

    function closeAdminPanel() {
        if (!adminPanel) return;
        adminPanel.classList.add('hidden');
        if (sessionToken) {
            dashboard.classList.remove('hidden');
            if (heroSection) heroSection.classList.add('hidden');
        } else {
            if (heroSection) {
                heroSection.classList.remove('hidden');
                if (loginPanel) loginPanel.classList.add('hidden');
            } else if (loginPanel) {
                loginPanel.classList.remove('hidden');
            }
        }
        resultPanel.classList.add('hidden');
    }

    if (btnExitAdmin) {
        btnExitAdmin.addEventListener('click', closeAdminPanel);
    }

    if (headerLogo && adminPanel) {
        let pressTimer = null;
        let isPressing = false;
        let wasLongPress = false;

        const cancelPress = () => {
            if (pressTimer) {
                clearTimeout(pressTimer);
                pressTimer = null;
            }
            if (isPressing) {
                isPressing = false;
                headerLogo.classList.remove('logo-pressing');
            }
        };

        const startPress = (e) => {
            // 僅響應滑鼠主鍵或觸控
            if (e.button !== undefined && e.button !== 0) return;
            cancelPress();
            isPressing = true;
            headerLogo.classList.add('logo-pressing');

            pressTimer = setTimeout(async () => {
                cancelPress();
                wasLongPress = true;
                setTimeout(() => { wasLongPress = false; }, 800);
                let pwd = adminPassword;
                if (!pwd) {
                    pwd = prompt("請輸入管理員密碼以進入後台：");
                    if (pwd === null) {
                        return;
                    }
                    if (!pwd.trim()) {
                        alert("密碼不能為空！");
                        return;
                    }
                    adminPassword = pwd.trim();
                }

                const status = await fetchHistory();
                if (status === 'success' || status === 'db_error') {
                    if (heroSection) heroSection.classList.add('hidden');
                    loginPanel.classList.add('hidden');
                    dashboard.classList.add('hidden');
                    resultPanel.classList.add('hidden');
                    adminPanel.classList.remove('hidden');
                    showNotification('已進入後台管理', 'success');
                } else if (status === 'auth_error') {
                    adminPassword = null;
                }
            }, 5000);
        };

        headerLogo.addEventListener('pointerdown', startPress);
        headerLogo.addEventListener('pointerup', cancelPress);
        headerLogo.addEventListener('pointercancel', cancelPress);
        headerLogo.addEventListener('pointerleave', cancelPress);
        headerLogo.addEventListener('contextmenu', (e) => e.preventDefault());

        // 單擊 Logo：未登入時可快速返回首頁活動輪播（若在後台或長按期間則忽略）
        headerLogo.addEventListener('click', (e) => {
            if (isPressing || wasLongPress) {
                wasLongPress = false;
                return;
            }
            if (adminPanel && !adminPanel.classList.contains('hidden')) {
                return;
            }
            if (!sessionToken) {
                if (loginPanel && !loginPanel.classList.contains('hidden')) {
                    loginPanel.classList.add('hidden');
                }
                if (resultPanel && !resultPanel.classList.contains('hidden')) {
                    resultPanel.classList.add('hidden');
                }
                if (heroSection) {
                    heroSection.classList.remove('hidden');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            }
        });
    }

    async function fetchHistory() {
        const historyList = document.getElementById('history-list');
        if (!historyList) return 'error';
        historyList.innerHTML = '<div style="text-align: center; color: var(--muted); padding: 20px;">載入中...</div>';

        try {
            const res = await fetch('/admin/history', {
                headers: {
                    'X-Admin-Password': adminPassword || ''
                }
            });
            if (res.status === 401 || res.status === 403) {
                adminPassword = null;
                showNotification('管理員密碼錯誤，請重新確認', 'error');
                closeAdminPanel();
                return 'auth_error';
            }
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || '獲取歷史紀錄失敗');

            const history = data.history || [];
            if (history.length === 0) {
                historyList.innerHTML = '<div style="text-align: center; color: var(--muted); padding: 30px; border: 1px dashed var(--border); border-radius: 8px; background: #fafbfc;">目前無存檔紀錄</div>';
                return 'success';
            }

            // 釘選的放最上面，未釘選保持原本的時間排序
            history.sort((a, b) => {
                const aPinned = a.summary?.is_pinned ? 1 : 0;
                const bPinned = b.summary?.is_pinned ? 1 : 0;
                return bPinned - aPinned;
            });

            const inquiryCounts = {};
            history.forEach(r => {
                const code = r.inquiry_code || 'N/A';
                inquiryCounts[code] = (inquiryCounts[code] || 0) + 1;
            });

            historyList.innerHTML = '';
            history.forEach(record => {
                const card = document.createElement('div');
                card.className = 'sub-section';
                card.dataset.inquiryCode = record.inquiry_code || '';
                card.style.marginBottom = '16px';
                card.style.border = '1px solid var(--border)';
                card.style.boxShadow = 'var(--shadow)';
                card.style.background = '#fff';
                card.style.padding = '16px';
                card.style.borderRadius = '8px';
                card.style.display = 'block';

                const sum = record.summary || {};
                const localTime = new Date(record.created_at + 'Z').toLocaleString('zh-TW', { hour12: false });

                card.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border); padding-bottom: 8px; margin-bottom: 12px; flex-wrap: wrap; gap: 8px;">
                        <div>
                            <span style="font-weight: 700; color: var(--text); font-size: 14px;">詢問碼 ID: ${escapeHtml(record.inquiry_code || 'N/A')}</span>
                            <span style="font-size: 11px; background: #e8f0fe; color: var(--primary); padding: 2px 6px; border-radius: 4px; margin-left: 8px; font-weight: 600;">${escapeHtml(String(record.country_code || '').toUpperCase())} v${escapeHtml(record.game_version)}</span>
                        </div>
                        <span style="font-size: 12px; color: var(--muted);">${escapeHtml(localTime)}</span>
                    </div>
                    <div style="display: flex; gap: 20px; flex-wrap: wrap; margin-bottom: 12px;">
                        <div style="flex: 1; min-width: 200px;">
                            <div style="font-size: 11px; color: var(--muted); margin-bottom: 4px;">歷史引繼代碼</div>
                            <div style="font-family: monospace; font-size: 13px; font-weight: 600; color: var(--text); margin-bottom: 4px;">轉移: ${escapeHtml(record.transfer_code)}</div>
                            <div style="font-family: monospace; font-size: 13px; font-weight: 600; color: var(--text);">認證: ${escapeHtml(record.confirmation_code)}</div>
                        </div>
                        <div style="flex: 2; min-width: 250px;">
                            <div style="font-size: 11px; color: var(--muted); margin-bottom: 4px;">存檔概要</div>
                            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;">
                                <div style="font-size: 12px;">等級: <b style="color: #d35400;">${sum.user_rank !== undefined ? sum.user_rank.toLocaleString() : 'N/A'}</b></div>
                                <div style="font-size: 12px;">貓咪: <b style="color: #8e44ad;">${sum.cats_count || 0} 隻</b></div>
                                <div style="font-size: 12px;">時數: <b style="color: #2980b9;">${sum.play_time || 0} 小時</b></div>
                                <div style="font-size: 12px;">獎章: <b style="color: #f39c12;">${sum.medals_count || 0} 個</b></div>
                                <div style="font-size: 12px;">罐頭: <b style="color: #e67e22;">${(sum.catfood || 0).toLocaleString()}</b></div>
                                <div style="font-size: 12px;">重複備份: <b style="color: #c0392b;">${inquiryCounts[record.inquiry_code || 'N/A']} 次</b></div>
                            </div>
                        </div>
                    </div>
                    <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 10px;">
                        <button class="btn-pin-record" data-id="${record.id}" style="padding: 6px 12px; font-size: 12px; background: ${sum.is_pinned ? '#fef08a' : '#f3f4f6'}; color: ${sum.is_pinned ? '#854d0e' : '#4b5563'}; border: 1px solid ${sum.is_pinned ? '#facc15' : '#d1d5db'}; border-radius: 4px; font-weight: 600; cursor: pointer;">
                            ${sum.is_pinned ? '已釘選' : '釘選'}
                        </button>
                        <button class="btn-delete-record" data-id="${record.id}" style="padding: 6px 12px; font-size: 12px; background: #fdf2f2; color: #b91c1c; border: 1px solid #f87171; border-radius: 4px; font-weight: 600; cursor: pointer;">刪除</button>
                        <button class="btn-restore-record" data-id="${record.id}" data-summary="ID: ${escapeHtml(record.inquiry_code)} (${escapeHtml(String(record.country_code || '').toUpperCase())} v${escapeHtml(record.game_version)}) | 等級: ${sum.user_rank !== undefined ? sum.user_rank.toLocaleString() : 'N/A'}, 罐頭: ${(sum.catfood || 0).toLocaleString()}, 貓咪: ${sum.cats_count || 0} 隻" style="padding: 6px 12px; font-size: 12px; background: #ecfdf5; color: #047857; border: 1px solid #34d399; border-radius: 4px; font-weight: 600; cursor: pointer;">複製</button>
                    </div>
                `;
                historyList.appendChild(card);
            });

            document.querySelectorAll('.btn-pin-record').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const recordId = btn.dataset.id;
                    try {
                        const res = await fetch(`/admin/history/${recordId}/pin`, { 
                            method: 'POST',
                            headers: {
                                'X-Admin-Password': adminPassword || ''
                            }
                        });
                        const resData = await res.json();
                        if (!res.ok) throw new Error(resData.detail || '切換釘選狀態失敗');
                        fetchHistory();
                    } catch (err) {
                        showNotification(err.message, 'error');
                    }
                });
            });

            document.querySelectorAll('.btn-delete-record').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const recordId = btn.dataset.id;
                    if (!confirm('確定要刪除這筆存檔備份紀錄嗎？此動作無法復原。')) return;
                    try {
                        const delRes = await fetch(`/admin/history/${recordId}`, { 
                            method: 'DELETE',
                            headers: {
                                'X-Admin-Password': adminPassword || ''
                            }
                        });
                        const delData = await delRes.json();
                        if (!delRes.ok) throw new Error(delData.detail || '刪除失敗');
                        showNotification('備份紀錄已成功刪除');
                        fetchHistory();
                    } catch (err) {
                        showNotification(err.message, 'error');
                    }
                });
            });

            document.querySelectorAll('.btn-restore-record').forEach(btn => {
                btn.addEventListener('click', () => {
                    const recordId = btn.dataset.id;
                    const summary = btn.dataset.summary;

                    document.getElementById('restore-record-id').value = recordId;
                    document.getElementById('restore-source-summary').textContent = summary;

                    // 重置為自動註冊勾選狀態並隱藏手動輸入框
                    const restoreAutoShell = document.getElementById('restoreAutoShell');
                    if (restoreAutoShell) {
                        restoreAutoShell.checked = true;
                    }
                    const inputs = document.getElementById('restoreManualInputs');
                    if (inputs) {
                        inputs.classList.add('hidden');
                    }

                    const formContainer = document.getElementById('restore-form-container');
                    formContainer.classList.remove('hidden');
                    formContainer.scrollIntoView({ behavior: 'smooth' });
                });
            });

            // 如果已有輸入搜尋關鍵字，套用過濾
            const searchInput = document.getElementById('historySearch');
            if (searchInput && searchInput.value.trim()) {
                searchInput.dispatchEvent(new Event('input'));
            }

            return 'success';
        } catch (err) {
            historyList.textContent = '';
            const errorBox = document.createElement('div');
            errorBox.style.cssText = 'text-align: center; color: var(--danger); padding: 20px;';
            errorBox.textContent = `錯誤: ${err.message || '獲取歷史紀錄失敗'}`;
            historyList.appendChild(errorBox);
            return 'db_error';
        }
    }

    const restoreAutoShell = document.getElementById('restoreAutoShell');
    if (restoreAutoShell) {
        restoreAutoShell.addEventListener('change', (e) => {
            const inputs = document.getElementById('restoreManualInputs');
            if (inputs) {
                if (e.target.checked) {
                    inputs.classList.add('hidden');
                } else {
                    inputs.classList.remove('hidden');
                }
            }
        });
    }

    const btnCancelRestore = document.getElementById('btnCancelRestore');
    if (btnCancelRestore) {
        btnCancelRestore.addEventListener('click', () => {
            document.getElementById('restore-form-container').classList.add('hidden');
        });
    }

    const btnStartRestore = document.getElementById('btnStartRestore');
    if (btnStartRestore) {
        btnStartRestore.addEventListener('click', async () => {
            const recordId = document.getElementById('restore-record-id').value;
            const autoShell = document.getElementById('restoreAutoShell')?.checked || false;
            const targetTC = autoShell ? null : document.getElementById('restoreDstTC').value.trim();
            const targetCC = autoShell ? null : document.getElementById('restoreDstCC').value.trim();
            const cc = document.getElementById('restoreCountryCode').value;
            const gv = document.getElementById('restoreGameVersion').value.trim();

            if (!autoShell && (!targetTC || !targetCC)) {
                showNotification('請輸入目標空殼帳號的完整代碼', 'error');
                return;
            }

            btnStartRestore.disabled = true;
            btnStartRestore.textContent = autoShell ? '註冊與複製中...' : '還原中...';

            try {
                const res = await fetch('/admin/restore', {
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json',
                        'X-Admin-Password': adminPassword || ''
                    },
                    body: JSON.stringify({
                        record_id: parseInt(recordId),
                        target_transfer_code: targetTC,
                        target_confirmation_code: targetCC,
                        country_code: cc,
                        game_version: gv
                    })
                });

                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '還原失敗');

                // 還原代碼只在畫面顯示，不寫入瀏覽器儲存區。

                setResultMode(true);
                if (typeof resultTitle !== 'undefined' && resultTitle) {
                    resultTitle.textContent = autoShell ? '存檔複製成功！' : '存檔還原成功！';
                }
                if (typeof resultWarning !== 'undefined' && resultWarning) {
                    resultWarning.textContent = autoShell 
                        ? '已自動為您註冊全新空殼帳號，並成功複製所選備份存檔，以下是新的引繼代碼。' 
                        : '目標空殼帳號已注入所選備份存檔，以下是新的引繼代碼。';
                }

                resTransferCode.textContent = data.new_transfer_code;
                resConfCode.textContent = data.new_confirmation_code;

                adminPanel.classList.add('hidden');
                document.getElementById('restore-form-container').classList.add('hidden');
                resultPanel.classList.remove('hidden');

                showNotification(autoShell ? '存檔已成功複製到全新空殼帳號！' : '存檔成功還原至目標空殼帳號！', 'success');

            } catch (err) {
                showNotification(err.message || '還原操作失敗', 'error');
            } finally {
                btnStartRestore.disabled = false;
                btnStartRestore.textContent = '開始複製並還原';
            }
        });
    }

    const historySearch = document.getElementById('historySearch');
    if (historySearch) {
        historySearch.addEventListener('input', (e) => {
            const keyword = e.target.value.trim().toLowerCase();
            const cards = document.querySelectorAll('#history-list .sub-section');
            cards.forEach(card => {
                const inquiryCode = (card.dataset.inquiryCode || '').toLowerCase();
                if (inquiryCode.includes(keyword)) {
                    card.style.display = 'block';
                } else {
                    card.style.display = 'none';
                }
            });
        });
    }

    // --- 後台輪播圖與即時消息管理 (Admin Carousel & News Manager) ---
    const tabBtnHistory = document.getElementById('tabBtnHistory');
    const tabBtnCarousel = document.getElementById('tabBtnCarousel');
    const tabBtnNews = document.getElementById('tabBtnNews');
    const adminHistoryView = document.getElementById('admin-history-view');
    const adminCarouselView = document.getElementById('admin-carousel-view');
    const adminNewsView = document.getElementById('admin-news-view');
    const carouselSlidesEditor = document.getElementById('carousel-slides-editor');
    const btnAddCarouselSlide = document.getElementById('btnAddCarouselSlide');
    const btnResetCarousel = document.getElementById('btnResetCarousel');
    const btnSaveCarousel = document.getElementById('btnSaveCarousel');
    const carouselFileInput = document.getElementById('carouselFileInput');

    let adminCarouselSlides = [];
    let currentUploadSlideIndex = null;

    function switchAdminTab(activeTab) {
        if (tabBtnHistory) tabBtnHistory.classList.toggle('active', activeTab === 'history');
        if (tabBtnCarousel) tabBtnCarousel.classList.toggle('active', activeTab === 'carousel');
        if (tabBtnNews) tabBtnNews.classList.toggle('active', activeTab === 'news');

        if (adminHistoryView) adminHistoryView.classList.toggle('hidden', activeTab !== 'history');
        if (adminCarouselView) adminCarouselView.classList.toggle('hidden', activeTab !== 'carousel');
        if (adminNewsView) adminNewsView.classList.toggle('hidden', activeTab !== 'news');
    }

    if (tabBtnHistory) {
        tabBtnHistory.addEventListener('click', () => switchAdminTab('history'));
    }
    if (tabBtnCarousel) {
        tabBtnCarousel.addEventListener('click', () => {
            switchAdminTab('carousel');
            loadAdminCarousel();
        });
    }
    if (tabBtnNews) {
        tabBtnNews.addEventListener('click', () => {
            switchAdminTab('news');
            loadAdminNews();
        });
    }

    async function loadAdminCarousel() {
        if (!carouselSlidesEditor) return;
        carouselSlidesEditor.innerHTML = '<div style="text-align: center; color: var(--muted); padding: 20px;">載入輪播圖設定中...</div>';
        try {
            const res = await fetch('/admin/carousel', {
                headers: {
                    'X-Admin-Password': adminPassword || ''
                }
            });
            if (res.status === 401 || res.status === 403) {
                adminPassword = null;
                showNotification('管理員密碼錯誤，請重新確認', 'error');
                closeAdminPanel();
                return;
            }
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || '讀取輪播圖失敗');
            adminCarouselSlides = data.slides || [];
            renderAdminCarouselEditor();
        } catch (err) {
            carouselSlidesEditor.innerHTML = `<div style="text-align: center; color: #b91c1c; padding: 20px;">載入失敗: ${escapeHtml(err.message)}</div>`;
        }
    }

    function renderAdminCarouselEditor() {
        if (!carouselSlidesEditor) return;
        if (adminCarouselSlides.length === 0) {
            carouselSlidesEditor.innerHTML = '<div style="text-align: center; color: var(--muted); padding: 30px; border: 1px dashed var(--border); border-radius: 8px; background: #fafbfc;">目前無輪播圖項目，請點擊上方「+ 新增項目」</div>';
            return;
        }

        carouselSlidesEditor.innerHTML = '';
        adminCarouselSlides.forEach((slide, idx) => {
            const item = document.createElement('div');
            item.className = 'carousel-slide-item';
            item.dataset.index = idx;

            item.innerHTML = `
                <div class="carousel-slide-header">
                    <div class="carousel-slide-title-tag">
                        <span>項目 #${idx + 1}</span>
                        <label style="display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; cursor: pointer;">
                            <input type="checkbox" class="slide-enabled-cb" ${slide.enabled ? 'checked' : ''} style="width: 15px; height: 15px;">
                            <span>啟用顯示</span>
                        </label>
                    </div>
                    <div class="carousel-slide-actions">
                        <button type="button" class="btn-secondary btn-slide-up" ${idx === 0 ? 'disabled style="opacity:0.4; cursor:not-allowed;"' : ''}>▲ 上移</button>
                        <button type="button" class="btn-secondary btn-slide-down" ${idx === adminCarouselSlides.length - 1 ? 'disabled style="opacity:0.4; cursor:not-allowed;"' : ''}>▼ 下移</button>
                        <button type="button" class="btn-danger btn-slide-del" style="background:#fdf2f2; color:#b91c1c; border:1px solid #f87171;">✖ 刪除</button>
                    </div>
                </div>
                <div class="carousel-slide-body">
                    <div class="carousel-slide-preview" style="background-image: url('${escapeHtml(slide.image_url)}');"></div>
                    <div class="carousel-slide-fields">
                        <div class="carousel-slide-field-group">
                            <label>活動 / 遊戲標題 (Alt 說明)</label>
                            <input type="text" class="slide-title-input" value="${escapeHtml(slide.title)}" placeholder="例如：GO!GO! 貓咪大彈跳">
                        </div>
                        <div class="carousel-slide-field-group">
                            <label>圖片網址 (可填寫本機路徑、外鏈或點右側上傳檔案)</label>
                            <div class="carousel-slide-img-row">
                                <input type="text" class="slide-img-input" value="${escapeHtml(slide.image_url)}" placeholder="例如：/static/images/img_game05_tw.webp">
                                <button type="button" class="btn-secondary btn-upload-img">上傳圖片</button>
                            </div>
                        </div>
                        <div class="carousel-slide-field-group">
                            <label>點擊跳轉網址 (點擊輪播時導向的目標頁面，可為空)</label>
                            <input type="text" class="slide-link-input" value="${escapeHtml(slide.link_url || '')}" placeholder="例如：https://battlecats.club/tw/series/hopping/">
                        </div>
                    </div>
                </div>
            `;

            // 事件監聽
            const previewEl = item.querySelector('.carousel-slide-preview');
            const titleInput = item.querySelector('.slide-title-input');
            const imgInput = item.querySelector('.slide-img-input');
            const linkInput = item.querySelector('.slide-link-input');
            const enabledCb = item.querySelector('.slide-enabled-cb');
            const btnUpload = item.querySelector('.btn-upload-img');
            const btnUp = item.querySelector('.btn-slide-up');
            const btnDown = item.querySelector('.btn-slide-down');
            const btnDel = item.querySelector('.btn-slide-del');

            titleInput.addEventListener('input', (e) => { slide.title = e.target.value; });
            imgInput.addEventListener('input', (e) => {
                slide.image_url = e.target.value.trim();
                previewEl.style.backgroundImage = `url('${slide.image_url}')`;
            });
            linkInput.addEventListener('input', (e) => { slide.link_url = e.target.value.trim(); });
            enabledCb.addEventListener('change', (e) => { slide.enabled = e.target.checked; });

            btnUpload.addEventListener('click', () => {
                currentUploadSlideIndex = idx;
                if (carouselFileInput) {
                    carouselFileInput.value = '';
                    carouselFileInput.click();
                }
            });

            if (btnUp) {
                btnUp.addEventListener('click', () => {
                    if (idx > 0) {
                        const temp = adminCarouselSlides[idx - 1];
                        adminCarouselSlides[idx - 1] = adminCarouselSlides[idx];
                        adminCarouselSlides[idx] = temp;
                        renderAdminCarouselEditor();
                    }
                });
            }

            if (btnDown) {
                btnDown.addEventListener('click', () => {
                    if (idx < adminCarouselSlides.length - 1) {
                        const temp = adminCarouselSlides[idx + 1];
                        adminCarouselSlides[idx + 1] = adminCarouselSlides[idx];
                        adminCarouselSlides[idx] = temp;
                        renderAdminCarouselEditor();
                    }
                });
            }

            btnDel.addEventListener('click', () => {
                if (confirm(`確定要刪除輪播項目 #${idx + 1} (${slide.title}) 嗎？`)) {
                    adminCarouselSlides.splice(idx, 1);
                    renderAdminCarouselEditor();
                }
            });

            carouselSlidesEditor.appendChild(item);
        });
    }

    // 上傳圖片處理
    if (carouselFileInput) {
        carouselFileInput.addEventListener('change', async () => {
            if (!carouselFileInput.files || !carouselFileInput.files[0] || currentUploadSlideIndex === null) return;
            const file = carouselFileInput.files[0];
            const formData = new FormData();
            formData.append('file', file);

            showNotification('正在上傳圖片...', 'info');
            try {
                const res = await fetch('/admin/carousel/upload', {
                    method: 'POST',
                    headers: {
                        'X-Admin-Password': adminPassword || ''
                    },
                    body: formData
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '上傳失敗');
                
                if (adminCarouselSlides[currentUploadSlideIndex]) {
                    adminCarouselSlides[currentUploadSlideIndex].image_url = data.url;
                    renderAdminCarouselEditor();
                    showNotification('圖片上傳成功！', 'success');
                }
            } catch (err) {
                showNotification(err.message, 'error');
            }
        });
    }

    // 新增輪播項目
    if (btnAddCarouselSlide) {
        btnAddCarouselSlide.addEventListener('click', () => {
            adminCarouselSlides.push({
                id: 'slide-' + Date.now(),
                title: '新輪播項目',
                image_url: '/static/images/img_game05_tw.webp',
                link_url: '',
                enabled: true,
                order: adminCarouselSlides.length + 1
            });
            renderAdminCarouselEditor();
            setTimeout(() => {
                if (carouselSlidesEditor) {
                    carouselSlidesEditor.scrollTop = carouselSlidesEditor.scrollHeight;
                }
            }, 100);
        });
    }

    // 恢復官方預設輪播圖
    if (btnResetCarousel) {
        btnResetCarousel.addEventListener('click', async () => {
            if (!confirm('確定要將輪播圖恢復為官方預設嗎？所有自訂修改將會被重置。')) return;
            btnResetCarousel.disabled = true;
            try {
                const res = await fetch('/admin/carousel/reset', {
                    method: 'POST',
                    headers: {
                        'X-Admin-Password': adminPassword || ''
                    }
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '重置失敗');
                adminCarouselSlides = data.slides || [];
                renderAdminCarouselEditor();
                if (typeof loadPublicCarousel === 'function') loadPublicCarousel();
                showNotification('已恢復官方預設輪播圖！', 'success');
            } catch (err) {
                showNotification(err.message, 'error');
            } finally {
                btnResetCarousel.disabled = false;
            }
        });
    }

    // 儲存所有變更
    if (btnSaveCarousel) {
        btnSaveCarousel.addEventListener('click', async () => {
            btnSaveCarousel.disabled = true;
            btnSaveCarousel.textContent = '儲存中...';
            try {
                // 重新排定順序
                adminCarouselSlides.forEach((s, idx) => {
                    s.order = idx + 1;
                });
                const res = await fetch('/admin/carousel', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Admin-Password': adminPassword || ''
                    },
                    body: JSON.stringify({ slides: adminCarouselSlides })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '儲存失敗');
                adminCarouselSlides = data.slides || [];
                renderAdminCarouselEditor();
                if (typeof loadPublicCarousel === 'function') loadPublicCarousel();
                showNotification('首頁輪播圖設定已儲存並生效！', 'success');
            } catch (err) {
                showNotification(err.message, 'error');
            } finally {
                btnSaveCarousel.disabled = false;
                btnSaveCarousel.textContent = '儲存所有變更';
            }
        });
    }

    // --- 後台即時活動消息管理 (Admin News Manager) ---
    const newsItemsEditor = document.getElementById('news-items-editor');
    const btnAddNewsItem = document.getElementById('btnAddNewsItem');
    const btnResetNews = document.getElementById('btnResetNews');
    const btnSaveNews = document.getElementById('btnSaveNews');
    const newsFileInput = document.getElementById('newsFileInput');

    let adminNewsItems = [];
    let currentUploadNewsIndex = null;

    async function loadAdminNews() {
        if (!newsItemsEditor) return;
        newsItemsEditor.innerHTML = '<div style="text-align: center; color: var(--muted); padding: 20px;">載入消息設定中...</div>';
        try {
            const res = await fetch('/admin/news', {
                headers: {
                    'X-Admin-Password': adminPassword || ''
                }
            });
            if (res.status === 401 || res.status === 403) {
                adminPassword = null;
                showNotification('管理員密碼錯誤，請重新確認', 'error');
                closeAdminPanel();
                return;
            }
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || '讀取消息失敗');
            adminNewsItems = data.news || [];
            renderAdminNewsEditor();
        } catch (err) {
            newsItemsEditor.innerHTML = `<div style="text-align: center; color: #b91c1c; padding: 20px;">載入失敗: ${escapeHtml(err.message)}</div>`;
        }
    }

    function renderAdminNewsEditor() {
        if (!newsItemsEditor) return;
        if (adminNewsItems.length === 0) {
            newsItemsEditor.innerHTML = '<div style="text-align: center; color: var(--muted); padding: 30px; border: 1px dashed var(--border); border-radius: 8px; background: #fafbfc;">目前無即時消息項目，請點擊上方「+ 新增消息」</div>';
            return;
        }

        newsItemsEditor.innerHTML = '';
        adminNewsItems.forEach((item, idx) => {
            const card = document.createElement('div');
            card.className = 'carousel-slide-item';
            card.dataset.index = idx;

            card.innerHTML = `
                <div class="carousel-slide-header">
                    <div class="carousel-slide-title-tag">
                        <span>消息 #${idx + 1}</span>
                        <label style="display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; cursor: pointer;">
                            <input type="checkbox" class="news-enabled-cb" ${item.enabled ? 'checked' : ''} style="width: 15px; height: 15px;">
                            <span>啟用顯示</span>
                        </label>
                    </div>
                    <div class="carousel-slide-actions">
                        <button type="button" class="btn-secondary btn-news-up" ${idx === 0 ? 'disabled style="opacity:0.4; cursor:not-allowed;"' : ''}>▲ 上移</button>
                        <button type="button" class="btn-secondary btn-news-down" ${idx === adminNewsItems.length - 1 ? 'disabled style="opacity:0.4; cursor:not-allowed;"' : ''}>▼ 下移</button>
                        <button type="button" class="btn-danger btn-news-del" style="background:#fdf2f2; color:#b91c1c; border:1px solid #f87171;">✖ 刪除</button>
                    </div>
                </div>
                <div class="carousel-slide-body">
                    <div class="carousel-slide-preview" style="background-image: url('${escapeHtml(item.image_url)}'); aspect-ratio: 374 / 195;"></div>
                    <div class="carousel-slide-fields">
                        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                            <div class="carousel-slide-field-group" style="flex: 1; min-width: 120px;">
                                <label>分類標籤 (如：活動、公告、更新、轉蛋)</label>
                                <input type="text" class="news-category-input" value="${escapeHtml(item.category || '活動')}" placeholder="活動">
                            </div>
                            <div class="carousel-slide-field-group" style="flex: 1; min-width: 120px;">
                                <label>發布日期 (如：2026.11.02)</label>
                                <input type="text" class="news-date-input" value="${escapeHtml(item.date || '')}" placeholder="2026.11.02">
                            </div>
                        </div>
                        <div class="carousel-slide-field-group">
                            <label>消息標題 / 摘要內容</label>
                            <input type="text" class="news-title-input" value="${escapeHtml(item.title)}" placeholder="例如：【OPEN! 大氣球遊行】 貓咪，飛向天際！">
                        </div>
                        <div class="carousel-slide-field-group">
                            <label>橫幅圖片網址 (可填寫本機路徑、外鏈或點右側上傳檔案)</label>
                            <div class="carousel-slide-img-row">
                                <input type="text" class="news-img-input" value="${escapeHtml(item.image_url)}" placeholder="例如：/static/images/news_lucky.jpg">
                                <button type="button" class="btn-secondary btn-upload-news-img">上傳圖片</button>
                            </div>
                        </div>
                        <div class="carousel-slide-field-group">
                            <label>點擊跳轉網址 (點擊消息卡片時導向的目標頁面，可為空)</label>
                            <input type="text" class="news-link-input" value="${escapeHtml(item.link_url || '')}" placeholder="例如：https://battlecats.club/tw/news/">
                        </div>
                    </div>
                </div>
            `;

            const previewEl = card.querySelector('.carousel-slide-preview');
            const categoryInput = card.querySelector('.news-category-input');
            const dateInput = card.querySelector('.news-date-input');
            const titleInput = card.querySelector('.news-title-input');
            const imgInput = card.querySelector('.news-img-input');
            const linkInput = card.querySelector('.news-link-input');
            const enabledCb = card.querySelector('.news-enabled-cb');
            const btnUpload = card.querySelector('.btn-upload-news-img');
            const btnUp = card.querySelector('.btn-news-up');
            const btnDown = card.querySelector('.btn-news-down');
            const btnDel = card.querySelector('.btn-news-del');

            categoryInput.addEventListener('input', (e) => { item.category = e.target.value.trim(); });
            dateInput.addEventListener('input', (e) => { item.date = e.target.value.trim(); });
            titleInput.addEventListener('input', (e) => { item.title = e.target.value; });
            imgInput.addEventListener('input', (e) => {
                item.image_url = e.target.value.trim();
                previewEl.style.backgroundImage = `url('${item.image_url}')`;
            });
            linkInput.addEventListener('input', (e) => { item.link_url = e.target.value.trim(); });
            enabledCb.addEventListener('change', (e) => { item.enabled = e.target.checked; });

            btnUpload.addEventListener('click', () => {
                currentUploadNewsIndex = idx;
                if (newsFileInput) {
                    newsFileInput.value = '';
                    newsFileInput.click();
                }
            });

            if (btnUp) {
                btnUp.addEventListener('click', () => {
                    if (idx > 0) {
                        const temp = adminNewsItems[idx - 1];
                        adminNewsItems[idx - 1] = adminNewsItems[idx];
                        adminNewsItems[idx] = temp;
                        renderAdminNewsEditor();
                    }
                });
            }

            if (btnDown) {
                btnDown.addEventListener('click', () => {
                    if (idx < adminNewsItems.length - 1) {
                        const temp = adminNewsItems[idx + 1];
                        adminNewsItems[idx + 1] = adminNewsItems[idx];
                        adminNewsItems[idx] = temp;
                        renderAdminNewsEditor();
                    }
                });
            }

            btnDel.addEventListener('click', () => {
                if (confirm(`確定要刪除消息項目 #${idx + 1} (${item.title}) 嗎？`)) {
                    adminNewsItems.splice(idx, 1);
                    renderAdminNewsEditor();
                }
            });

            newsItemsEditor.appendChild(card);
        });
    }

    // 上傳消息橫幅圖片
    if (newsFileInput) {
        newsFileInput.addEventListener('change', async () => {
            if (!newsFileInput.files || !newsFileInput.files[0] || currentUploadNewsIndex === null) return;
            const file = newsFileInput.files[0];
            const formData = new FormData();
            formData.append('file', file);

            showNotification('正在上傳圖片...', 'info');
            try {
                const res = await fetch('/admin/carousel/upload', {
                    method: 'POST',
                    headers: {
                        'X-Admin-Password': adminPassword || ''
                    },
                    body: formData
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '上傳失敗');
                
                if (adminNewsItems[currentUploadNewsIndex]) {
                    adminNewsItems[currentUploadNewsIndex].image_url = data.url;
                    renderAdminNewsEditor();
                    showNotification('圖片上傳成功！', 'success');
                }
            } catch (err) {
                showNotification(err.message, 'error');
            }
        });
    }

    // 新增消息項目
    if (btnAddNewsItem) {
        btnAddNewsItem.addEventListener('click', () => {
            const today = new Date();
            const dateStr = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
            adminNewsItems.push({
                id: 'news-' + Date.now(),
                category: '活動',
                date: dateStr,
                title: '【新活動消息】 請輸入活動標題',
                image_url: '/static/images/news_lucky.jpg',
                link_url: '',
                enabled: true,
                order: adminNewsItems.length + 1
            });
            renderAdminNewsEditor();
            setTimeout(() => {
                if (newsItemsEditor) {
                    newsItemsEditor.scrollTop = newsItemsEditor.scrollHeight;
                }
            }, 100);
        });
    }

    // 恢復官方預設即時活動消息
    if (btnResetNews) {
        btnResetNews.addEventListener('click', async () => {
            if (!confirm('確定要將即時消息恢復為官方預設嗎？所有自訂修改將會被重置。')) return;
            btnResetNews.disabled = true;
            try {
                const res = await fetch('/admin/news/reset', {
                    method: 'POST',
                    headers: {
                        'X-Admin-Password': adminPassword || ''
                    }
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '重置失敗');
                adminNewsItems = data.news || [];
                renderAdminNewsEditor();
                if (typeof loadPublicNews === 'function') loadPublicNews();
                showNotification('已恢復官方預設即時消息！', 'success');
            } catch (err) {
                showNotification(err.message, 'error');
            } finally {
                btnResetNews.disabled = false;
            }
        });
    }

    // 儲存所有消息變更
    if (btnSaveNews) {
        btnSaveNews.addEventListener('click', async () => {
            btnSaveNews.disabled = true;
            btnSaveNews.textContent = '儲存中...';
            try {
                adminNewsItems.forEach((item, idx) => {
                    item.order = idx + 1;
                });
                const res = await fetch('/admin/news', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Admin-Password': adminPassword || ''
                    },
                    body: JSON.stringify({ items: adminNewsItems })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '儲存失敗');
                adminNewsItems = data.news || [];
                renderAdminNewsEditor();
                if (typeof loadPublicNews === 'function') loadPublicNews();
                showNotification('即時活動消息已儲存並生效！', 'success');
            } catch (err) {
                showNotification(err.message, 'error');
            } finally {
                btnSaveNews.disabled = false;
                btnSaveNews.textContent = '儲存所有變更';
            }
        });
    }


    
    // 頂部 Languages 網頁語言切換 (切換整個網頁翻譯，不影響帳號地區)
    const langWrap = document.getElementById('langDropdownWrap');
    const langBtn = document.getElementById('langToggleBtn');
    const langMenu = document.getElementById('langMenu');

    // 表單內遊戲帳號地區切換 (只變更連線伺服器地區，不影響網頁語言)
    const formLangWrap = document.getElementById('formLangWrap');
    const formLangBtn = document.getElementById('formLangBtn');
    const formLangMenu = document.getElementById('formLangMenu');
    const formLangName = document.getElementById('formLangName');
    const formLangCode = document.getElementById('formLangCode');
    const countrySelect = document.getElementById('countryCode');

    function updateFormRegionDisplay(code) {
        const curLang = (window.getCurrentWebLang && window.getCurrentWebLang()) || 'tw';
        const dict = (window.I18N && window.I18N[curLang]) || {};
        const regName = (dict.regions && dict.regions[code]) || code.toUpperCase();
        if (formLangName) formLangName.innerText = regName;
        if (formLangCode) formLangCode.innerText = code.toUpperCase();

        if (formLangMenu) {
            formLangMenu.querySelectorAll('.form-lang-item').forEach(i => {
                i.classList.toggle('active', i.getAttribute('data-code') === code);
            });
        }
    }

    // 1. 頂部 Languages 選單：切換全站網頁語言 (i18n)
    if (langBtn && langWrap && langMenu) {
        langBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (formLangWrap) formLangWrap.classList.remove('open');
            const isOpen = langWrap.classList.toggle('open');
            langBtn.setAttribute('aria-expanded', isOpen);
        });

        langMenu.querySelectorAll('.lang-menu-item').forEach(item => {
            item.addEventListener('click', () => {
                const code = item.getAttribute('data-code');
                if (window.setWebLanguage) {
                    window.setWebLanguage(code);
                }
                langWrap.classList.remove('open');
                langBtn.setAttribute('aria-expanded', 'false');
                showNotification(window.t ? window.t('toast_lang_switched') : `已切換語言: ${code}`);
            });
        });
    }

    // 2. 表單內自訂地區選單：僅切換遊戲存檔伺服器地區
    if (formLangBtn && formLangWrap && formLangMenu) {
        formLangBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (langWrap) langWrap.classList.remove('open');
            const isOpen = formLangWrap.classList.toggle('open');
            formLangBtn.setAttribute('aria-expanded', isOpen);
        });

        formLangMenu.querySelectorAll('.form-lang-item').forEach(item => {
            item.addEventListener('click', () => {
                const code = item.getAttribute('data-code');
                if (countrySelect) {
                    countrySelect.value = code;
                    countrySelect.dispatchEvent(new Event('change'));
                }
                updateFormRegionDisplay(code);
                formLangWrap.classList.remove('open');
                formLangBtn.setAttribute('aria-expanded', 'false');
                const curLang = (window.getCurrentWebLang && window.getCurrentWebLang()) || 'tw';
                const dict = (window.I18N && window.I18N[curLang]) || {};
                const regName = (dict.regions && dict.regions[code]) || code.toUpperCase();
                showNotification((window.t ? window.t('toast_region_selected') : '已選擇遊戲地區: ') + regName);
            });
        });
    }

    // 點擊外部關閉所有選單
    document.addEventListener('click', (e) => {
        if (langWrap && !langWrap.contains(e.target)) {
            langWrap.classList.remove('open');
            if (langBtn) langBtn.setAttribute('aria-expanded', 'false');
        }
        if (formLangWrap && !formLangWrap.contains(e.target)) {
            formLangWrap.classList.remove('open');
            if (formLangBtn) formLangBtn.setAttribute('aria-expanded', 'false');
        }
    });

    if (countrySelect) {
        countrySelect.addEventListener('change', () => {
            updateFormRegionDisplay(countrySelect.value);
        });
        // Initial sync
        updateFormRegionDisplay(countrySelect.value || 'tw');
    }

    // --- 活動與遊戲輪播控制 (Hero Game Slider) ---
    const heroTrack = document.getElementById('heroGameTrack');
    const heroPrevBtn = document.getElementById('heroPrevBtn');
    const heroNextBtn = document.getElementById('heroNextBtn');
    const heroDotsWrap = document.getElementById('heroSliderDots');
    const heroSliderWrap = document.querySelector('.hero-game-slider-wrap');
    const btnStartMod = document.getElementById('btnStartMod');
    let heroSlideTimer = null;

    function initHeroSlider(slidesData) {
        if (!heroTrack) return;
        if (!slidesData || slidesData.length === 0) return;

        // 動態生成 Slide
        heroTrack.innerHTML = '';
        slidesData.forEach(slide => {
            const slideEl = document.createElement('div');
            slideEl.className = 'hero-game-slide';
            const hasLink = slide.link_url && slide.link_url.trim();
            if (hasLink) {
                slideEl.innerHTML = `
                    <a href="${escapeHtml(slide.link_url)}" target="_blank" rel="noopener noreferrer" translate="no">
                        <div class="hero-game-img" style="background-image: url('${escapeHtml(slide.image_url)}');" role="img" aria-label="${escapeHtml(slide.title)}"></div>
                    </a>
                `;
            } else {
                slideEl.innerHTML = `
                    <div class="hero-game-img" style="background-image: url('${escapeHtml(slide.image_url)}');" role="img" aria-label="${escapeHtml(slide.title)}"></div>
                `;
            }
            heroTrack.appendChild(slideEl);
        });

        // 動態生成指示點 (Dots)
        if (heroDotsWrap) {
            heroDotsWrap.innerHTML = '';
            slidesData.forEach((_, idx) => {
                const dot = document.createElement('button');
                dot.type = 'button';
                dot.className = `hero-dot ${idx === 0 ? 'active' : ''}`;
                dot.dataset.index = idx;
                dot.setAttribute('aria-label', `切換到第 ${idx + 1} 個活動`);
                dot.addEventListener('click', () => {
                    updateSlider(idx);
                    resetAutoplay();
                });
                heroDotsWrap.appendChild(dot);
            });
        }

        const totalSlides = slidesData.length;
        let currentSlide = 0;

        const updateSlider = (index) => {
            currentSlide = (index + totalSlides) % totalSlides;
            heroTrack.style.transform = `translateX(-${currentSlide * 100}%)`;
            const dots = heroDotsWrap ? heroDotsWrap.querySelectorAll('.hero-dot') : [];
            dots.forEach((dot, idx) => {
                dot.classList.toggle('active', idx === currentSlide);
            });
        };

        const nextSlide = () => updateSlider(currentSlide + 1);
        const prevSlide = () => updateSlider(currentSlide - 1);

        if (heroNextBtn) {
            heroNextBtn.onclick = () => { nextSlide(); resetAutoplay(); };
        }
        if (heroPrevBtn) {
            heroPrevBtn.onclick = () => { prevSlide(); resetAutoplay(); };
        }

        // 自動輪播
        function startAutoplay() {
            if (heroSlideTimer) clearInterval(heroSlideTimer);
            if (totalSlides > 1) {
                heroSlideTimer = setInterval(nextSlide, 4000);
            }
        }

        function stopAutoplay() {
            if (heroSlideTimer) {
                clearInterval(heroSlideTimer);
                heroSlideTimer = null;
            }
        }

        function resetAutoplay() {
            stopAutoplay();
            startAutoplay();
        }

        // 觸控滑動支援
        let touchStartX = 0;
        let touchEndX = 0;
        heroTrack.ontouchstart = (e) => {
            touchStartX = e.changedTouches[0].clientX;
            stopAutoplay();
        };

        heroTrack.ontouchend = (e) => {
            touchEndX = e.changedTouches[0].clientX;
            const diffX = touchEndX - touchStartX;
            if (diffX > 40) {
                prevSlide();
            } else if (diffX < -40) {
                nextSlide();
            }
            startAutoplay();
        };

        if (heroSliderWrap) {
            heroSliderWrap.onmouseenter = stopAutoplay;
            heroSliderWrap.onmouseleave = startAutoplay;
        }

        updateSlider(0);
        startAutoplay();
    }

    async function loadPublicCarousel() {
        try {
            const res = await fetch('/api/carousel');
            if (res.ok) {
                const data = await res.json();
                if (data.slides && data.slides.length > 0) {
                    initHeroSlider(data.slides);
                }
            }
        } catch (e) {
            console.error('無法載入輪播圖API，使用預設配置', e);
        }
    }

    // 初始化載入前台輪播圖
    loadPublicCarousel();

    // --- 即時活動消息 (Public Hero News) ---
    const heroNewsList = document.getElementById('heroNewsList');

    async function loadPublicNews() {
        if (!heroNewsList) return;
        try {
            const res = await fetch('/api/news');
            if (!res.ok) return;
            const data = await res.json();
            const items = data.news || [];
            if (items.length === 0) {
                heroNewsList.innerHTML = '<div style="color: var(--muted); padding: 20px;">目前尚無最新消息</div>';
                return;
            }

            heroNewsList.innerHTML = '';
            items.forEach(item => {
                const hasLink = Boolean(item.link_url && item.link_url.trim());
                const card = document.createElement(hasLink ? 'a' : 'div');
                card.className = 'hero-news-card';
                if (hasLink) {
                    card.href = item.link_url.trim();
                    card.target = '_blank';
                    card.rel = 'noopener noreferrer';
                }

                let tagClass = '';
                if (item.category === '公告') tagClass = 'tag-notice';
                else if (item.category === '更新') tagClass = 'tag-update';
                else if (item.category === '轉蛋') tagClass = 'tag-gacha';

                card.innerHTML = `
                    <div class="hero-news-card-banner" style="background-image: url('${escapeHtml(item.image_url)}');" role="img" aria-label="${escapeHtml(item.title)}"></div>
                    <div class="hero-news-card-meta">
                        <span class="hero-news-tag ${tagClass}">${escapeHtml(item.category || '活動')}</span>
                        <span class="hero-news-date">${escapeHtml(item.date || '')}</span>
                    </div>
                    <h3 class="hero-news-title">${escapeHtml(item.title)}</h3>
                `;
                heroNewsList.appendChild(card);
            });
        } catch (e) {
            console.error('無法載入即時活動消息', e);
        }
    }

    // 初始化載入前台即時活動消息
    loadPublicNews();

    // 「開始修改」按鈕：進入帳號輸入頁面（首頁輪播看板淡出/隱藏）
    if (btnStartMod) {
        btnStartMod.addEventListener('click', () => {
            if (heroSection) {
                heroSection.classList.add('hidden');
            }
            if (sessionToken && dashboard) {
                dashboard.classList.remove('hidden');
                dashboard.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } else if (loginPanel) {
                loginPanel.classList.remove('hidden');
                loginPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
                const tc = document.getElementById('transferCode');
                if (tc) {
                    setTimeout(() => {
                        tc.focus();
                        tc.classList.add('input-focus-highlight');
                        setTimeout(() => tc.classList.remove('input-focus-highlight'), 1200);
                    }, 250);
                }
            }
        });
    }

    // 「返回首頁」按鈕：從帳號輸入頁面返回首頁活動輪播
    if (btnBackToHero) {
        btnBackToHero.addEventListener('click', () => {
            if (loginPanel) {
                loginPanel.classList.add('hidden');
            }
            if (heroSection) {
                heroSection.classList.remove('hidden');
                heroSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    }

    // --- 法律與聲明彈窗 (Legal Modals: Disclaimer & Copyright) ---
    const disclaimerModal = document.getElementById('disclaimerModal');
    const copyrightModal = document.getElementById('copyrightModal');
    const btnDisclaimerModal = document.getElementById('btnDisclaimerModal');
    const btnCopyrightModal = document.getElementById('btnCopyrightModal');
    const btnCloseDisclaimer = document.getElementById('btnCloseDisclaimer');
    const btnCloseCopyright = document.getElementById('btnCloseCopyright');

    function openLegalModal(modal) {
        if (!modal) return;
        modal.classList.remove('hidden');
    }

    function closeLegalModal(modal) {
        if (!modal) return;
        modal.classList.add('hidden');
    }

    if (btnDisclaimerModal) {
        btnDisclaimerModal.addEventListener('click', (e) => {
            e.preventDefault();
            openLegalModal(disclaimerModal);
        });
    }

    if (btnCloseDisclaimer) {
        btnCloseDisclaimer.addEventListener('click', () => closeLegalModal(disclaimerModal));
    }

    if (btnCopyrightModal) {
        btnCopyrightModal.addEventListener('click', (e) => {
            e.preventDefault();
            openLegalModal(copyrightModal);
        });
    }

    if (btnCloseCopyright) {
        btnCloseCopyright.addEventListener('click', () => closeLegalModal(copyrightModal));
    }

    [disclaimerModal, copyrightModal].forEach(modal => {
        if (!modal) return;
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                closeLegalModal(modal);
            }
        });
    });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeLegalModal(disclaimerModal);
            closeLegalModal(copyrightModal);
        }
    });

    // --- PWA Service Worker 註冊與安裝提示 ---
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js', { scope: '/' })
                .then(reg => {
                    console.log('[PWA] Service Worker 註冊成功，Scope:', reg.scope);
                })
                .catch(err => {
                    console.warn('[PWA] Service Worker 註冊失敗:', err);
                });
        });
    }

    let deferredInstallPrompt = null;
    const btnInstallPwa = document.getElementById('btnInstallPwa');
    const sepInstallPwa = document.getElementById('sepInstallPwa');

    window.addEventListener('beforeinstallprompt', (e) => {
        // 防止瀏覽器預設 Mini-infobar
        e.preventDefault();
        deferredInstallPrompt = e;
        if (btnInstallPwa) {
            btnInstallPwa.classList.remove('hidden');
        }
        if (sepInstallPwa) {
            sepInstallPwa.classList.remove('hidden');
        }
    });

    if (btnInstallPwa) {
        btnInstallPwa.addEventListener('click', async (e) => {
            e.preventDefault();
            if (!deferredInstallPrompt) return;
            deferredInstallPrompt.prompt();
            const { outcome } = await deferredInstallPrompt.userChoice;
            console.log('[PWA] 使用者安裝選擇:', outcome);
            deferredInstallPrompt = null;
            btnInstallPwa.classList.add('hidden');
            if (sepInstallPwa) {
                sepInstallPwa.classList.add('hidden');
            }
        });
    }

    window.addEventListener('appinstalled', () => {
        console.log('[PWA] 應用程式已成功安裝');
        if (btnInstallPwa) btnInstallPwa.classList.add('hidden');
        if (sepInstallPwa) sepInstallPwa.classList.add('hidden');
        deferredInstallPrompt = null;
    });

});
