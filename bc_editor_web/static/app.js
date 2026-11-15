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
    const loginPanel = document.getElementById('login-panel');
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
        } else {
            loginPanel.classList.remove('hidden');
        }
        resultPanel.classList.add('hidden');
    }

    if (btnExitAdmin) {
        btnExitAdmin.addEventListener('click', closeAdminPanel);
    }

    if (headerLogo && adminPanel) {
        let pressTimer = null;
        let isPressing = false;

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

});
