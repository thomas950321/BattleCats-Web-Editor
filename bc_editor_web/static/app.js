document.addEventListener('DOMContentLoaded', () => {
    let sessionToken = null;
    let editorPassword = null;
    let adminPassword = window.adminPassword || null;

    function getAdminPassword() {
        return adminPassword || window.adminPassword || '';
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function sanitizeUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return '';
        const trimmed = rawUrl.trim();
        if (/^https?:\/\//i.test(trimmed)) {
            return trimmed;
        }
        return '';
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

    // --- 系統公告與提示彈窗 (System Notice / Alert Modal) ---
    const systemAlertModal = document.getElementById('systemAlertModal');
    const systemAlertTitle = document.getElementById('systemAlertTitle');
    const systemAlertMessage = document.getElementById('systemAlertMessage');
    const systemAlertIndicator = document.getElementById('systemAlertIndicator');
    const btnCloseSystemAlert = document.getElementById('btnCloseSystemAlert');

    let cachedSystemStatus = null;
    let systemStatusPromise = null;
    let welcomePopupShown = false;

    // --- VIP 狀態與彈窗管理 ---
    let activeVipCode = sessionStorage.getItem('bc_vip_code') || '';
    let activeVipInfo = null;
    try {
        const rawVip = sessionStorage.getItem('bc_vip_info');
        if (rawVip) activeVipInfo = JSON.parse(rawVip);
    } catch (_) {
        activeVipInfo = null;
    }

    const headerVipBtn = document.getElementById('headerVipBtn');
    const headerVipBtnText = document.getElementById('headerVipBtnText');
    const vipTopBanner = document.getElementById('vipTopBanner');
    const btnOpenVipFromBanner = document.getElementById('btnOpenVipFromBanner');
    const vipBannerTitle = document.getElementById('vipBannerTitle');
    const loginVipActiveBadge = document.getElementById('loginVipActiveBadge');
    const loginVipActiveText = document.getElementById('loginVipActiveText');

    const vipUpgradeModal = document.getElementById('vipUpgradeModal');
    const vipUpgradeTitleText = document.getElementById('vipUpgradeTitleText');
    const vipLiveStatusCard = document.getElementById('vipLiveStatusCard');
    const vipLiveCodeBadge = document.getElementById('vipLiveCodeBadge');
    const vipLiveTodayRemain = document.getElementById('vipLiveTodayRemain');
    const vipLiveCreatedAt = document.getElementById('vipLiveCreatedAt');
    const vipLiveExpires = document.getElementById('vipLiveExpires');
    const vipLiveTotalUses = document.getElementById('vipLiveTotalUses');
    const vipLiveBoundCount = document.getElementById('vipLiveBoundCount');
    const vipModalPerksList = document.getElementById('vipModalPerksList');
    const vipPlansBox = document.getElementById('vipPlansBox');
    const vipPromoBuyBox = document.getElementById('vipPromoBuyBox');
    const btnNavDrawerOpenVip = document.getElementById('btnNavDrawerOpenVip');
    const btnVipIgLink = document.getElementById('btnVipIgLink');
    const vipCodeInput = document.getElementById('vipCodeInput');
    const btnVerifyVipCode = document.getElementById('btnVerifyVipCode');
    const vipVerifyStatusMsg = document.getElementById('vipVerifyStatusMsg');
    const vipActiveActionsRow = document.getElementById('vipActiveActionsRow');
    const btnClearVipCode = document.getElementById('btnClearVipCode');
    const btnCloseVipModal = document.getElementById('btnCloseVipModal');
    const btnAlertEnterVip = document.getElementById('btnAlertEnterVip');

    function renderVipLiveCard() {
        const isVip = Boolean(activeVipCode && activeVipInfo);
        if (vipLiveStatusCard) vipLiveStatusCard.classList.toggle('hidden', !isVip);
        if (vipModalPerksList) vipModalPerksList.classList.toggle('hidden', isVip);
        if (vipPlansBox) vipPlansBox.classList.toggle('hidden', isVip);
        if (vipPromoBuyBox) vipPromoBuyBox.classList.toggle('hidden', isVip);
        if (vipUpgradeTitleText) {
            vipUpgradeTitleText.textContent = isVip ? 'VIP 會員狀態與即時額度' : '升級 VIP 會員專屬特權';
        }
        if (!isVip) return;

        const info = activeVipInfo;
        if (vipLiveCodeBadge) vipLiveCodeBadge.textContent = info.code || activeVipCode;
        if (vipLiveTodayRemain) {
            const dailyLimit = (info.daily_limit !== undefined && info.daily_limit !== null) ? info.daily_limit : 10;
            if (dailyLimit === 0) {
                vipLiveTodayRemain.textContent = `不限（今日已用 ${info.today_used || 0} 次）`;
            } else {
                const remain = (info.today_remaining !== undefined && info.today_remaining !== null)
                    ? info.today_remaining
                    : dailyLimit;
                vipLiveTodayRemain.textContent = `${remain} / ${dailyLimit} 次`;
            }
        }
        if (vipLiveCreatedAt) {
            vipLiveCreatedAt.textContent = info.created_str || '--';
        }
        if (vipLiveExpires) {
            if (!info.expires_at || info.expires_at === 0) {
                vipLiveExpires.textContent = '永久有效';
            } else {
                const daysStr = (info.remaining_days !== undefined && info.remaining_days !== null)
                    ? `（剩 ${info.remaining_days} 天）`
                    : '';
                vipLiveExpires.textContent = `${info.expires_str || ''}${daysStr}`;
            }
        }
        if (vipLiveTotalUses) {
            const used = info.total_used || 0;
            if (info.max_total_uses && info.max_total_uses > 0) {
                vipLiveTotalUses.textContent = `剩 ${info.total_remaining} / ${info.max_total_uses} 次`;
            } else {
                vipLiveTotalUses.textContent = `已用 ${used} 次（不限）`;
            }
        }
        if (vipLiveBoundCount) {
            const bound = info.bound_count || 0;
            vipLiveBoundCount.textContent = (info.max_inquiries && info.max_inquiries > 0)
                ? `${bound} / ${info.max_inquiries} 個`
                : `${bound} 個（不限）`;
        }
    }

    function updateVipUiState() {
        const isVip = Boolean(activeVipCode);
        if (headerVipBtn) headerVipBtn.classList.toggle('is-vip-active', isVip);
        if (headerVipBtnText) headerVipBtnText.textContent = isVip ? 'VIP 已啟用' : '升級 VIP';
        if (vipTopBanner) vipTopBanner.classList.toggle('hidden', isVip);
        if (vipBannerTitle) {
            vipBannerTitle.textContent = isVip && activeVipInfo
                ? `VIP 會員已啟用（每日上限 ${activeVipInfo.daily_limit || 10} 次，期限：${activeVipInfo.expires_str || '有效'}）`
                : '升級 VIP 會員，解鎖完整權限';
        }
        if (btnOpenVipFromBanner) {
            btnOpenVipFromBanner.textContent = isVip ? '管理 VIP 序號' : '升級 VIP / 輸入 VIP 序號';
        }
        if (loginVipActiveBadge) {
            loginVipActiveBadge.classList.toggle('hidden', !isVip);
            if (loginVipActiveText && isVip && activeVipInfo) {
                const hasTotal = activeVipInfo.max_total_uses > 0 && activeVipInfo.total_remaining !== undefined && activeVipInfo.total_remaining !== null;
                const hasDaily = activeVipInfo.daily_limit > 0 && activeVipInfo.today_remaining !== undefined && activeVipInfo.today_remaining !== null;
                let remainText = '不限次數';
                if (hasTotal && hasDaily) {
                    remainText = `剩餘 ${Math.min(activeVipInfo.today_remaining, activeVipInfo.total_remaining)} 次`;
                } else if (hasTotal) {
                    remainText = `剩餘 ${activeVipInfo.total_remaining} 次`;
                } else if (hasDaily) {
                    remainText = `剩餘 ${activeVipInfo.today_remaining} 次`;
                } else if (activeVipInfo.daily_limit > 0) {
                    remainText = `剩餘 ${activeVipInfo.daily_limit} 次`;
                }
                loginVipActiveText.textContent = `VIP 已啟用（${remainText}）`;
            }
        }
        if (vipActiveActionsRow) {
            vipActiveActionsRow.classList.toggle('hidden', !isVip);
        }
        renderVipLiveCard();
        if (cachedSystemStatus && typeof applyFeatureModuleStatus === 'function') {
            applyFeatureModuleStatus(cachedSystemStatus);
        }
    }

    function trackAnalyticsEvent(eventName) {
        try {
            fetch('/api/analytics/event', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ event: eventName }),
                keepalive: true,
            }).catch(() => {});
        } catch (_) {}
    }

    function openVipModal(focusInput = false) {
        if (!vipUpgradeModal) return;
        trackAnalyticsEvent('vip_modal_open');
        if (btnVipIgLink && cachedSystemStatus && cachedSystemStatus.vip_ig_url) {
            btnVipIgLink.href = cachedSystemStatus.vip_ig_url;
        }
        if (vipCodeInput && activeVipCode) {
            vipCodeInput.value = activeVipCode;
        }
        renderVipLiveCard();
        if (vipVerifyStatusMsg) {
            if (activeVipCode && activeVipInfo) {
                vipVerifyStatusMsg.style.color = '#059669';
                vipVerifyStatusMsg.textContent = '已即時同步最新剩餘次數與有效期限';
            } else {
                vipVerifyStatusMsg.textContent = '';
            }
        }
        vipUpgradeModal.classList.remove('hidden');
        if (activeVipCode) {
            verifyAndActivateVipCode(activeVipCode, true);
        }
        if (focusInput && vipCodeInput) {
            setTimeout(() => vipCodeInput.focus(), 60);
        }
    }

    function closeVipModal() {
        if (vipUpgradeModal) vipUpgradeModal.classList.add('hidden');
    }

    async function verifyAndActivateVipCode(rawCode, silent = false) {
        const clean = (rawCode || '').trim().toUpperCase();
        if (!clean) {
            if (!silent && vipVerifyStatusMsg) {
                vipVerifyStatusMsg.style.color = '#DC2626';
                vipVerifyStatusMsg.textContent = '請輸入 VIP 序號';
            }
            return false;
        }
        try {
            const res = await fetch('/api/vip/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ vip_code: clean })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                if (silent) {
                    activeVipCode = '';
                    activeVipInfo = null;
                    sessionStorage.removeItem('bc_vip_code');
                    sessionStorage.removeItem('bc_vip_info');
                    updateVipUiState();
                } else if (vipVerifyStatusMsg) {
                    vipVerifyStatusMsg.style.color = '#DC2626';
                    vipVerifyStatusMsg.textContent = '❌ ' + (data.detail || '序號無效或已過期');
                }
                return false;
            }
            activeVipCode = data.vip.code;
            activeVipInfo = data.vip;
            sessionStorage.setItem('bc_vip_code', activeVipCode);
            sessionStorage.setItem('bc_vip_info', JSON.stringify(activeVipInfo));
            updateVipUiState();
            if (!silent) {
                if (vipVerifyStatusMsg) {
                    vipVerifyStatusMsg.style.color = '#059669';
                    vipVerifyStatusMsg.textContent = `✅ 驗證成功！每日上限 ${activeVipInfo.daily_limit} 次（有效期限：${activeVipInfo.expires_str}）`;
                }
                showNotification('VIP 序號已啟用！已解鎖進階功能與維護通行權限', 'success');
            }
            return true;
        } catch (err) {
            if (!silent && vipVerifyStatusMsg) {
                vipVerifyStatusMsg.style.color = '#DC2626';
                vipVerifyStatusMsg.textContent = '❌ 網路連線失敗，請稍後再試';
            }
            return false;
        }
    }

    if (headerVipBtn) headerVipBtn.addEventListener('click', () => openVipModal(false));
    if (btnOpenVipFromBanner) btnOpenVipFromBanner.addEventListener('click', () => openVipModal(false));
    if (btnVipIgLink) btnVipIgLink.addEventListener('click', () => trackAnalyticsEvent('vip_click_ig'));
    const btnVipLineLinkEl = document.getElementById('btnVipLineLink');
    if (btnVipLineLinkEl) btnVipLineLinkEl.addEventListener('click', () => trackAnalyticsEvent('vip_click_line'));
    if (btnCloseVipModal) btnCloseVipModal.addEventListener('click', closeVipModal);
    if (vipUpgradeModal) {
        vipUpgradeModal.addEventListener('click', (e) => {
            if (e.target === vipUpgradeModal) closeVipModal();
        });
    }
    if (btnVerifyVipCode) {
        btnVerifyVipCode.addEventListener('click', () => {
            verifyAndActivateVipCode(vipCodeInput ? vipCodeInput.value : '');
        });
    }
    if (vipCodeInput) {
        vipCodeInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                verifyAndActivateVipCode(vipCodeInput.value);
            }
        });
    }
    if (btnClearVipCode) {
        btnClearVipCode.addEventListener('click', () => {
            activeVipCode = '';
            activeVipInfo = null;
            sessionStorage.removeItem('bc_vip_code');
            sessionStorage.removeItem('bc_vip_info');
            if (vipCodeInput) vipCodeInput.value = '';
            if (vipVerifyStatusMsg) {
                vipVerifyStatusMsg.style.color = '#6B7280';
                vipVerifyStatusMsg.textContent = '已登出 VIP 會員';
            }
            updateVipUiState();
        });
    }
    if (btnAlertEnterVip) {
        btnAlertEnterVip.addEventListener('click', () => {
            closeSystemAlert();
            openVipModal(true);
        });
    }
    if (btnNavDrawerOpenVip) {
        btnNavDrawerOpenVip.addEventListener('click', () => {
            if (typeof closeNavDrawer === 'function') closeNavDrawer();
            openVipModal(false);
        });
    }

    function showSystemAlert(title, message, isWarning = false, showVipBypass = false) {
        if (!systemAlertModal) {
            alert((title ? title + '\n\n' : '') + message);
            return;
        }
        if (systemAlertTitle) systemAlertTitle.textContent = title || '系統提示';
        if (systemAlertMessage) systemAlertMessage.textContent = message || '';
        if (systemAlertIndicator) {
            systemAlertIndicator.style.backgroundColor = isWarning ? '#E74C3C' : '#E67E22';
        }
        if (btnAlertEnterVip) {
            btnAlertEnterVip.classList.toggle('hidden', !showVipBypass || Boolean(activeVipCode));
        }
        systemAlertModal.classList.remove('hidden');
    }

    function closeSystemAlert() {
        if (systemAlertModal) systemAlertModal.classList.add('hidden');
    }

    if (btnCloseSystemAlert) {
        btnCloseSystemAlert.addEventListener('click', closeSystemAlert);
    }
    if (systemAlertModal) {
        systemAlertModal.addEventListener('click', (e) => {
            if (e.target === systemAlertModal) closeSystemAlert();
        });
    }

    let cachedSystemStatusRefReady = true;
    if (activeVipCode) {
        verifyAndActivateVipCode(activeVipCode, true);
    } else {
        updateVipUiState();
    }

    function maybeShowWelcomePopup(system) {
        if (welcomePopupShown || !system) return;
        const msg = (system.welcome_popup_message || '').trim();
        if (!system.welcome_popup_enabled || !msg) return;
        const modal = document.getElementById('welcomePopupModal');
        const titleEl = document.getElementById('welcomePopupTitle');
        const msgEl = document.getElementById('welcomePopupMessage');
        if (!modal || !msgEl) return;
        if (titleEl) {
            titleEl.textContent = (system.welcome_popup_title || '').trim() || '公告通知';
        }
        msgEl.textContent = msg;
        modal.classList.remove('hidden');
        welcomePopupShown = true;
    }

    (function initWelcomePopupEvents() {
        const modal = document.getElementById('welcomePopupModal');
        const btnClose = document.getElementById('btnCloseWelcomePopup');
        if (!modal) return;
        const closeFn = () => modal.classList.add('hidden');
        if (btnClose) btnClose.addEventListener('click', closeFn);
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeFn();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeFn();
        });
    })();

    async function fetchSystemStatus(force = false) {
        if (systemStatusPromise && !force) {
            return systemStatusPromise;
        }
        systemStatusPromise = (async () => {
            try {
                const res = await fetch('/api/system/status');
                if (res.ok) {
                    const data = await res.json();
                    cachedSystemStatus = data.system;
                    if (typeof applyFeatureModuleStatus === 'function') {
                        applyFeatureModuleStatus(cachedSystemStatus);
                    }
                    maybeShowWelcomePopup(cachedSystemStatus);
                    return cachedSystemStatus;
                }
            } catch (e) {
                console.warn('無法獲取系統狀態:', e);
            } finally {
                systemStatusPromise = null;
            }
            return cachedSystemStatus;
        })();
        return systemStatusPromise;
    }
    fetchSystemStatus();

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

    // 返回登入時，跳出二次確認彈窗提醒使用者備份
    const confirmReturnModal = document.getElementById('confirmReturnModal');
    const btnCancelReturn = document.getElementById('btnCancelReturn');
    const btnConfirmReturn = document.getElementById('btnConfirmReturn');

    if (btnRestart) {
        btnRestart.addEventListener('click', () => {
            if (confirmReturnModal) {
                confirmReturnModal.classList.remove('hidden');
            } else {
                if (confirm('重要提醒：\n您是否已妥善儲存、複製或截圖新的轉移號碼與認證號碼？\n返回後本頁面資料將立即清除且無法復原！若未記下新號碼將永久遺失存檔！\n\n確定要返回登入頁面嗎？')) {
                    setResultMode(false);
                    location.reload();
                }
            }
        });
    }

    if (btnCancelReturn && confirmReturnModal) {
        btnCancelReturn.addEventListener('click', () => {
            confirmReturnModal.classList.add('hidden');
        });
    }

    if (btnConfirmReturn) {
        btnConfirmReturn.addEventListener('click', () => {
            setResultMode(false);
            location.reload();
        });
    }

    if (confirmReturnModal) {
        confirmReturnModal.addEventListener('click', (e) => {
            if (e.target === confirmReturnModal) {
                confirmReturnModal.classList.add('hidden');
            }
        });
    }

    // 分頁切換
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.tab;

            // 檢查模組是否遭後台關閉（非 VIP 時進階功能顯示升級 VIP 彈窗）
            if (target === 'items' && !activeVipCode && cachedSystemStatus && cachedSystemStatus.enable_item_mod === false) {
                const msg = cachedSystemStatus.item_mod_disabled_message || '道具修改功能維護中，暫停開放。';
                showSystemAlert('功能暫停開放', msg, true);
                return;
            }
            if (target === 'advanced' && !activeVipCode && cachedSystemStatus && cachedSystemStatus.enable_advanced_mod === false) {
                openVipModal(false);
                return;
            }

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

    const DEFAULT_ITEM_LIMITS = {
        catfood: 45000,
        xp: 99999999,
        np: 9999,
        leadership: 999,
        normal_tickets: 999,
        rare_tickets: 299,
        platinum_tickets: 9,
        platinum_shards: 99,
        legend_tickets: 4,
        battle_items: 9999,
        catamins: 9999,
        catseyes: 9999,
        catfruit: 998,
        base_materials: 9999,
        talent_orbs: 998
    };

    const DEFAULT_ADVANCED_FEATURE_TOGGLES = {
        catfood: true,
        xp: true,
        np: true,
        leadership: true,
        normal_tickets: true,
        rare_tickets: true,
        platinum_tickets: true,
        platinum_shards: true,
        legend_tickets: true,
        battle_items: true,
        battle_items_endless: true,
        catamins: true,
        catseyes: true,
        catfruit: true,
        base_materials: true,
        talent_orbs: true,
        event_tickets: true,
        clear_tutorial: true,
        clear_world: true,
        clear_future: true,
        clear_cosmos: true,
        clear_aku: true,
        unlock_aku_realm: true,
        clear_sol: true,
        clear_uncanny: true,
        clear_zero_legends: true,
        clear_event_stages: true,
        clear_outbreaks: true,
        max_treasures_world: true,
        max_treasures_future: true,
        max_treasures_cosmos: true,
        unlock_medals: true,
        unlock_enemy_guide: true,
        unlock_all_cats: true,
        max_level: true,
        true_form: true,
        fourth_form: true,
        max_talents: true,
        cats_batch: true,
        max_all_tech: true,
        max_gamatoto: true,
        best_members: true,
        cat_shrine: true,
        ototo_cannons: true,
        labyrinth_medals: true,
        play_time: true,
        gold_pass_renewal: true
    };

    function getActiveAdvancedFeatureToggles(sys) {
        return Object.assign({}, DEFAULT_ADVANCED_FEATURE_TOGGLES, (sys && sys.advanced_feature_toggles) || {});
    }

    function isAdvFeatureEnabled(key) {
        const toggles = getActiveAdvancedFeatureToggles(cachedSystemStatus);
        return toggles[key] !== false;
    }

    function applyAdvancedFeatureToggles(rawToggles) {
        const toggles = Object.assign({}, DEFAULT_ADVANCED_FEATURE_TOGGLES, rawToggles || {});
        const advRoot = document.getElementById('advanced');
        if (!advRoot) return;

        Object.keys(DEFAULT_ADVANCED_FEATURE_TOGGLES).forEach(key => {
            const enabled = toggles[key] !== false;
            advRoot.querySelectorAll(`[data-adv-feature="${key}"]`).forEach(el => {
                el.classList.toggle('hidden', !enabled);
            });
        });

        // 若子區塊底下所有細項都已隱藏，自動隱藏該子區塊
        advRoot.querySelectorAll('.story-sub-group').forEach(group => {
            const childItems = group.querySelectorAll('[data-adv-feature]');
            if (childItems.length === 0) return;
            const anyVisible = Array.from(childItems).some(item => !item.classList.contains('hidden'));
            group.classList.toggle('hidden', !anyVisible);
        });

        // 若整個分類卡片底下所有細項都已隱藏，自動隱藏該分類卡片
        advRoot.querySelectorAll('.adv-card').forEach(card => {
            if (card.hasAttribute('data-adv-feature')) return;
            const childItems = card.querySelectorAll('[data-adv-feature]');
            if (childItems.length === 0) return;
            const anyVisible = Array.from(childItems).some(item => !item.classList.contains('hidden'));
            card.classList.toggle('hidden', !anyVisible);
        });
    }

    function getActiveItemLimits(sys) {
        return Object.assign({}, DEFAULT_ITEM_LIMITS, (sys && sys.item_limits) || {});
    }

    function updateAddPreviews() {
        const snap = window.lastSaveData || {};
        const vipCaps = (cachedSystemStatus && cachedSystemStatus.vip_item_limits) ? cachedSystemStatus.vip_item_limits : {
            xp: 99999999,
            normal_tickets: 999,
            rare_tickets: 299
        };
        const items = [
            ['xpAdd', 'xp', 'previewXp', 'safeCapXp'],
            ['normalTicketsAdd', 'normal_tickets', 'previewNormalTickets', 'safeCapNormalTickets'],
            ['rareTicketsAdd', 'rare_tickets', 'previewRareTickets', 'safeCapRareTickets']
        ];
        items.forEach(([addId, key, previewId, safeCapId]) => {
            const addEl = document.getElementById(addId);
            const prevEl = document.getElementById(previewId);
            const safeCapEl = document.getElementById(safeCapId);
            const baseSafeCap = Number(vipCaps[key] || 0);
            if (safeCapEl && baseSafeCap > 0) {
                safeCapEl.textContent = `安全上限: ${baseSafeCap.toLocaleString()}`;
            }
            if (!addEl || !prevEl) return;
            const cur = Math.max(0, parseInt(snap[key], 10) || 0);
            const addVal = Math.max(0, parseInt(addEl.value, 10) || 0);
            const safeCap = Math.max(baseSafeCap, cur);
            const rawNext = cur + addVal;
            const nextVal = Math.min(safeCap, rawNext);
            if (rawNext > baseSafeCap && baseSafeCap > 0) {
                prevEl.style.color = '#D97706';
                prevEl.textContent = `修改後總數: ${nextVal.toLocaleString()}（超過安全上限，已調回 ${safeCap.toLocaleString()}）`;
            } else {
                prevEl.style.color = '#059669';
                prevEl.textContent = `修改後總數: ${nextVal.toLocaleString()}`;
            }
        });
    }

    ['xpAdd', 'normalTicketsAdd', 'rareTicketsAdd'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', updateAddPreviews);
            el.addEventListener('change', updateAddPreviews);
        }
    });
    document.querySelectorAll('.btn-fill-add').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.dataset.target;
            const input = document.getElementById(targetId);
            if (!input) return;
            const keyMap = { xpAdd: 'xp', normalTicketsAdd: 'normal_tickets', rareTicketsAdd: 'rare_tickets' };
            const fallbackCaps = { xp: 99999999, normal_tickets: 999, rare_tickets: 299 };
            const freeLimits = (cachedSystemStatus && cachedSystemStatus.item_limits) ? cachedSystemStatus.item_limits : fallbackCaps;
            let maxVal = parseInt(input.max, 10);
            if (isNaN(maxVal) || maxVal < 0) {
                const k = keyMap[targetId];
                maxVal = (k && freeLimits[k] !== undefined) ? parseInt(freeLimits[k], 10) : 0;
            }
            if (!isNaN(maxVal) && maxVal >= 0) {
                input.value = maxVal;
                updateAddPreviews();
            }
        });
    });

    function applyItemLimits(sys) {
        const limits = getActiveItemLimits(sys);
        const freeLimits = (sys && sys.item_limits) ? sys.item_limits : limits;
        const inputBindings = [
            ['catfood', 'catfood', false],
            ['advXp', 'xp', false],
            ['np', 'np', false],
            ['leadership', 'leadership', false],
            ['advNormalTickets', 'normal_tickets', false],
            ['advRareTickets', 'rare_tickets', false],
            ['platinumTickets', 'platinum_tickets', true],
            ['platinumShards', 'platinum_shards', false],
            ['legendTickets', 'legend_tickets', true]
        ];
        inputBindings.forEach(([domId, key, keepParenNote]) => {
            const input = document.getElementById(domId);
            if (!input) return;
            const limitVal = limits[key];
            input.max = limitVal;
            const tipEl = input.parentElement ? input.parentElement.querySelector('small.tip') : null;
            if (tipEl) {
                const numStr = Number(limitVal).toLocaleString();
                if (keepParenNote && tipEl.textContent.includes('(')) {
                    tipEl.textContent = tipEl.textContent.replace(/:\s*[\d,]+/, `: ${numStr}`);
                } else {
                    const prefix = tipEl.textContent.split(':')[0] || '上限';
                    tipEl.textContent = `${prefix}: ${numStr}`;
                }
            }
        });

        const addBindings = [
            ['xpAdd', 'xp', 'tipXpAdd'],
            ['normalTicketsAdd', 'normal_tickets', 'tipNormalAdd'],
            ['rareTicketsAdd', 'rare_tickets', 'tipRareAdd']
        ];
        addBindings.forEach(([domId, key, tipId]) => {
            const input = document.getElementById(domId);
            if (!input) return;
            const addCap = freeLimits[key] !== undefined ? freeLimits[key] : limits[key];
            input.max = addCap;
            const tipEl = document.getElementById(tipId);
            if (tipEl) {
                tipEl.textContent = `單次可加上限: ${Number(addCap).toLocaleString()}`;
            }
        });
        updateAddPreviews();

        const gridBindings = [
            ['battle-items-grid', 'battle_items', '戰鬥道具'],
            ['catamins-grid', 'catamins', '喵力達'],
            ['catseyes-grid', 'catseyes', '貓眼石'],
            ['catfruit-grid', 'catfruit', '貓薄荷'],
            ['base-materials-grid', 'base_materials', '基地素材'],
            ['talent-orbs-grid', 'talent_orbs', '本能玉']
        ];
        gridBindings.forEach(([gridId, key, prefix]) => {
            const grid = document.getElementById(gridId);
            if (!grid) return;
            const limitVal = limits[key];
            grid.querySelectorAll(`input.${prefix}-input`).forEach(inp => {
                inp.max = limitVal;
            });
            const heading = grid.parentElement ? grid.parentElement.querySelector('h4') : null;
            if (heading) {
                heading.textContent = heading.textContent.replace(/[\d,]+(?=\D*$)/, Number(limitVal).toLocaleString());
            }
        });
    }

    window.addEventListener('weblangchange', () => {
        if (cachedSystemStatus) {
            applyItemLimits(cachedSystemStatus);
        }
    });

    function applyFeatureModuleStatus(sys) {
        if (!sys) return;
        const isVip = Boolean(activeVipCode);
        if (isVip && sys.vip_item_limits) {
            applyItemLimits({ item_limits: sys.vip_item_limits });
        } else {
            applyItemLimits(sys);
        }
        applyAdvancedFeatureToggles(sys.advanced_feature_toggles);
        const btnItems = document.querySelector('.dashboard-tabs .tab-btn[data-tab="items"]');
        const btnAdv = document.querySelector('.dashboard-tabs .tab-btn[data-tab="advanced"]');
        const advVipLockBadge = document.getElementById('advVipLockBadge');
        const secItems = document.getElementById('items');
        const secAdv = document.getElementById('advanced');

        const canItems = (sys.enable_item_mod !== false) || isVip;
        const canAdv = (sys.enable_advanced_mod !== false) || isVip;

        if (btnItems) btnItems.classList.toggle('hidden', !canItems);
        // 進階功能永遠保持可見，非 VIP 且未開放時顯示上鎖 🔒 樣式
        if (btnAdv) {
            btnAdv.classList.remove('hidden');
            btnAdv.classList.toggle('vip-locked', !canAdv);
        }
        if (advVipLockBadge) {
            advVipLockBadge.classList.toggle('hidden', canAdv);
        }

        if (!canItems && canAdv) {
            if (btnAdv && !btnAdv.classList.contains('active')) btnAdv.click();
        } else if (!canAdv && canItems) {
            if (btnItems && !btnItems.classList.contains('active')) {
                btnItems.click();
            } else if (secAdv && secAdv.classList.contains('active') && secItems) {
                secAdv.classList.add('hidden');
                secAdv.classList.remove('active');
                secItems.classList.remove('hidden');
                secItems.classList.add('active');
            }
        } else if (!canItems && !canAdv) {
            if (secItems) secItems.classList.add('hidden');
            if (secAdv) secAdv.classList.add('hidden');
        }
    }

    // 項目名稱映射
    const itemNames = {
        '戰鬥道具': ['加速', '寶物雷達', '土豪貓', '貓咪電腦', '洞悉先機', '狙擊手'],
        '喵力達': ['喵力達【A】', '喵力達【B】', '喵力達【C】'],
        '貓眼石': ['EX', '稀有', '激稀有', '超激稀有', '傳說', '闇'],
        '基地素材': [
            '紅磚', '羽毛', '備長炭', '鋼製齒輪', '黃金', '宇宙石', '神祕骨頭', '菊石',
            '紅磚 Z', '羽毛 Z', '備長炭 Z', '鋼製齒輪 Z', '黃金 Z', '宇宙石 Z', '神祕骨頭 Z', '菊石 Z'
        ],
        '招福券': ['招福券', '招福G券'],
        '活動轉蛋': ['活動轉蛋券 1', '活動轉蛋券 2', '活動轉蛋券 3', '活動轉蛋券 4'],
        '迷宮獎牌': ['青銅勳章', '白銀勳章', '黃金勳章', '白金勳章'],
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
        // 欄位已直接整合於 index.html
        return;
    }

    const btnAddCatInput = document.getElementById('btnAddCatInput');
    if (btnAddCatInput) {
        btnAddCatInput.addEventListener('click', addCatInput);
    }

    // 輔助函式：生成動態網格 (使用新版 .flex-item .input-item 結構)
    function generateGrid(containerId, data, prefix) {
        const container = document.getElementById(containerId);
        if (!container) return;
        container.innerHTML = '';

        if (!Array.isArray(data)) {
            console.warn(`[Render] ${prefix} 數據為空或非數組格式`);
            data = [];
        }

        const limits = getActiveItemLimits(cachedSystemStatus);
        const prefixToKey = {
            '戰鬥道具': 'battle_items',
            '喵力達': 'catamins',
            '貓眼石': 'catseyes',
            '貓薄荷': 'catfruit',
            '基地素材': 'base_materials',
            '本能玉': 'talent_orbs',
            '招福券': 'event_tickets',
            '活動轉蛋': 'event_tickets'
        };
        const limitKey = prefixToKey[prefix];
        const maxLimit = limitKey ? limits[limitKey] : 9999;

        data.forEach((val, i) => {
            const item = document.createElement('div');
            item.className = 'flex-item input-item';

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
            game_version: document.getElementById('gameVersion').value.trim(),
            vip_code: activeVipCode || null
        };

        if (!payload.transfer_code || !payload.confirmation_code) {
            showNotification('請輸入完整的轉移號碼資訊', 'error');
            btnLogin.disabled = false;
            btnLogin.textContent = '下載並讀取存檔';
            return;
        }

        try {
            const loginHeaders = { 'Content-Type': 'application/json' };
            if (activeVipCode) loginHeaders['X-VIP-Code'] = activeVipCode;
            const response = await fetch('/login', {
                method: 'POST',
                headers: loginHeaders,
                body: JSON.stringify(payload)
            });

            if (response.status === 503) {
                const errData = await response.json().catch(() => ({}));
                const msg = errData.detail || '伺服器維護中，修改器暫停開放，請稍後再試。';
                showSystemAlert('伺服器維護暫停開放', msg, true, true);
                return;
            }

            if (response.status === 429) {
                const errData = await response.json().catch(() => ({}));
                const msg = errData.detail || '今日此免費修改次數達上限，請明日再試或聯絡管理員。';
                showSystemAlert('今日修改次數已達上限', msg, true);
                return;
            }

            const result = await response.json();

            if (result.status === 'success') {
                // editorPassword = pwd;
                sessionToken = result.session_token;
                if (result.is_vip && result.vip_item_limits) {
                    applyItemLimits({ item_limits: result.vip_item_limits });
                }
                showNotification(result.is_vip ? 'VIP 存檔讀取成功！' : '存檔讀取成功！');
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

                // 基礎物資 (進階自由輸入 + 一般增量模式)
                document.getElementById('catfood').value = saveData.catfood;
                const advXpEl = document.getElementById('advXp');
                if (advXpEl) advXpEl.value = saveData.xp;
                document.getElementById('np').value = saveData.np || 0;
                document.getElementById('leadership').value = saveData.leadership || 0;

                // 扭蛋券
                const advNormEl = document.getElementById('advNormalTickets');
                if (advNormEl) advNormEl.value = saveData.normal_tickets;
                const advRareEl = document.getElementById('advRareTickets');
                if (advRareEl) advRareEl.value = saveData.rare_tickets;
                document.getElementById('platinumTickets').value = saveData.platinum_tickets;
                document.getElementById('legendTickets').value = saveData.legend_tickets;
                document.getElementById('platinumShards').value = saveData.platinum_shards || 0;

                // 一般增量模式欄位初始化
                const curXpEl = document.getElementById('curXp');
                const curNormEl = document.getElementById('curNormalTickets');
                const curRareEl = document.getElementById('curRareTickets');
                if (curXpEl) curXpEl.textContent = Number(saveData.xp || 0).toLocaleString();
                if (curNormEl) curNormEl.textContent = Number(saveData.normal_tickets || 0).toLocaleString();
                if (curRareEl) curRareEl.textContent = Number(saveData.rare_tickets || 0).toLocaleString();
                ['xpAdd', 'normalTicketsAdd', 'rareTicketsAdd'].forEach(id => {
                    const el = document.getElementById(id);
                    if (el) el.value = 0;
                });
                updateAddPreviews();

                // 其他
                generateGrid('talent-orbs-grid', saveData.talent_orbs || [], '本能玉');
                const labMedals = (saveData.labyrinth_medals && saveData.labyrinth_medals.length >= 4)
                    ? saveData.labyrinth_medals
                    : [0, 0, 0, 0];
                generateGrid('labyrinthMedalsGrid', labMedals, '迷宮獎牌');
                document.getElementById('playTime').value = saveData.play_time || 0;
                const gamatotoLvInput = document.getElementById('gamatotoLevel');
                if (gamatotoLvInput) {
                    gamatotoLvInput.value = saveData.gamatoto_level || 1;
                }
                const shrineLvInput = document.getElementById('shrineLevel');
                if (shrineLvInput) {
                    shrineLvInput.value = saveData.shrine_level || 1;
                }
                const goldPassRenewalInput = document.getElementById('goldPassRenewalTimes');
                if (goldPassRenewalInput) {
                    goldPassRenewalInput.value = saveData.gold_pass_renewal_times || 0;
                }

                // 動態生成素材列表 (增加安全回退值)
                generateGrid('battle-items-grid', saveData.battle_items || [], '戰鬥道具');
                const endlessContainer = document.getElementById('battle-items-endless-grid');
                if (endlessContainer) {
                    endlessContainer.innerHTML = '';
                    const endlessStates = saveData.battle_items_endless || [];
                    itemNames['戰鬥道具'].forEach((itemName, idx) => {
                        const label = document.createElement('label');
                        label.className = 'flex-item';
                        label.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;';
                        const checkedAttr = endlessStates[idx] ? 'checked' : '';
                        label.innerHTML = `<input type="checkbox" class="battle-item-endless-chk" data-index="${idx}" ${checkedAttr}> <span>${itemName} ∞</span>`;
                        endlessContainer.appendChild(label);
                    });
                }
                const luckyArr = (saveData.lucky_tickets && saveData.lucky_tickets.length >= 2)
                    ? saveData.lucky_tickets
                    : [...(saveData.lucky_tickets || []), 0, 0].slice(0, 2);
                generateGrid('lucky-tickets-grid', luckyArr, '招福券');
                const capsuleArr = (saveData.event_capsules && saveData.event_capsules.length > 0)
                    ? saveData.event_capsules
                    : [0];
                generateGrid('event-capsules-grid', capsuleArr, '活動轉蛋');

                generateGrid('catamins-grid', saveData.catamins || [], '喵力達');
                generateGrid('catseyes-grid', saveData.catseyes || [], '貓眼石');
                generateGrid('catfruit-grid', saveData.catfruit || [], '貓薄荷');
                const baseMats = (saveData.base_materials || []).slice();
                while (baseMats.length < 16) baseMats.push(0);
                generateGrid('base-materials-grid', baseMats, '基地素材');
                initCatUnlockGrid(); // 初始化貓咪解鎖格子

                document.getElementById('inquiryCodeDisplay').textContent = `ID: ${saveData.inquiry_code || 'N/A'}`;
                const banBadge = document.getElementById('banStatusBadge');
                if (banBadge) {
                    if (!activeVipCode && !result.is_vip) {
                        banBadge.style.display = 'none';
                    } else {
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
                    }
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
                ['catfood', 'catfood'], ['advXp', 'xp'], ['np', 'np'],
                ['leadership', 'leadership'], ['advNormalTickets', 'normal_tickets'],
                ['advRareTickets', 'rare_tickets'], ['platinumTickets', 'platinum_tickets'],
                ['legendTickets', 'legend_tickets'], ['platinumShards', 'platinum_shards'],
                ['playTime', 'play_time'], ['goldPassRenewalTimes', 'gold_pass_renewal_times']
            ];

            // 1. 比對基礎數值 (增加安全檢查，並依進階功能開關過濾)
            const itemToggleMap = {
                gold_pass_renewal_times: 'gold_pass_renewal'
            };
            itemIds.forEach(([domId, saveKey]) => {
                const toggleKey = itemToggleMap[saveKey] || saveKey;
                if (!isAdvFeatureEnabled(toggleKey)) return;
                const el = document.getElementById(domId);
                if (el) {
                    const val = parseInt(el.value) || 0;
                    if (val !== window.lastSaveData[saveKey]) {
                        updates[saveKey] = val;
                    }
                }
            });

            // 1.5 一般增量修改 (若進階自由輸入未改動，則套用本次增加量)
            const addMappings = [
                ['xpAdd', 'xp', 'xp_add'],
                ['normalTicketsAdd', 'normal_tickets', 'normal_tickets_add'],
                ['rareTicketsAdd', 'rare_tickets', 'rare_tickets_add']
            ];
            addMappings.forEach(([domId, absKey, addKey]) => {
                const el = document.getElementById(domId);
                if (el && updates[absKey] === undefined) {
                    const addVal = Math.max(0, parseInt(el.value) || 0);
                    if (addVal > 0) {
                        updates[addKey] = addVal;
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
                labyrinth_medals: '.迷宮獎牌-input',
                lucky_tickets: '.招福券-input',
                event_capsules: '.活動轉蛋-input'
            };

            for (const [key, selector] of Object.entries(listGrids)) {
                const toggleKey = (key === 'lucky_tickets' || key === 'event_capsules') ? 'event_tickets' : key;
                if (!isAdvFeatureEnabled(toggleKey)) continue;
                const currentList = getListValues(selector);
                const originalList = window.lastSaveData[key] || [];
                if (key === 'lucky_tickets' || key === 'event_capsules' || key === 'base_materials') {
                    // 若陣列原本較短（補齊顯示 0），只有實際有非 0 變更或原陣列不同才送出
                    const paddedOrig = originalList.slice();
                    while (paddedOrig.length < currentList.length) paddedOrig.push(0);
                    if (JSON.stringify(currentList) !== JSON.stringify(paddedOrig)) {
                        updates[key] = currentList;
                    }
                } else if (JSON.stringify(currentList) !== JSON.stringify(originalList)) {
                    updates[key] = currentList;
                }
            }

            if (isAdvFeatureEnabled('battle_items_endless')) {
                const endlessChks = Array.from(document.querySelectorAll('.battle-item-endless-chk'));
                if (endlessChks.length > 0) {
                    const currentEndless = endlessChks.map(el => Boolean(el.checked));
                    const origEndless = (window.lastSaveData.battle_items_endless || []);
                    const paddedOrigEndless = currentEndless.map((_, i) => Boolean(origEndless[i]));
                    if (JSON.stringify(currentEndless) !== JSON.stringify(paddedOrigEndless)) {
                        updates.battle_items_endless = currentEndless;
                    }
                }
            }

            // 3. 比對本能珠 (字典)
            if (isAdvFeatureEnabled('talent_orbs')) {
                const currentOrbs = getListMap('.本能玉-input');
                const originalOrbs = {};
                (window.lastSaveData.talent_orbs || []).forEach(o => originalOrbs[o.id] = o.amount);
                if (JSON.stringify(currentOrbs) !== JSON.stringify(originalOrbs)) {
                    updates.talent_orbs = currentOrbs;
                }
            }

            const clearStoryChapters = Array.from(document.querySelectorAll('.story-clear-chapter:checked'))
                .map(el => parseInt(el.value, 10))
                .filter(n => !Number.isNaN(n) && (
                    (n <= 2 && isAdvFeatureEnabled('clear_world')) ||
                    (n >= 3 && n <= 5 && isAdvFeatureEnabled('clear_future')) ||
                    (n >= 6 && n <= 8 && isAdvFeatureEnabled('clear_cosmos'))
                ));
            const maxTreasureChapters = Array.from(document.querySelectorAll('.story-treasure-chapter:checked'))
                .map(el => parseInt(el.value, 10))
                .filter(n => !Number.isNaN(n) && (
                    (n <= 2 && isAdvFeatureEnabled('max_treasures_world')) ||
                    (n >= 3 && n <= 5 && isAdvFeatureEnabled('max_treasures_future')) ||
                    (n >= 6 && n <= 8 && isAdvFeatureEnabled('max_treasures_cosmos'))
                ));
            const techMaxAll = isAdvFeatureEnabled('max_all_tech') && Boolean(document.getElementById('advMaxTech')?.checked);
            const techSkillIds = (!techMaxAll && isAdvFeatureEnabled('max_all_tech'))
                ? Array.from(document.querySelectorAll('.tech-skill-checkbox:checked'))
                    .map(el => parseInt(el.value, 10))
                    .filter(n => !Number.isNaN(n))
                : [];
            const maxGamatotoChecked = isAdvFeatureEnabled('max_gamatoto') && Boolean(document.getElementById('advMaxGamatoto')?.checked);
            const gamatotoLvEl = document.getElementById('gamatotoLevel');
            const parsedGamatotoLv = gamatotoLvEl ? parseInt(gamatotoLvEl.value, 10) : NaN;
            const origGamatotoLv = window.lastSaveData?.gamatoto_level ?? 1;
            const customGamatotoLv = (!maxGamatotoChecked && isAdvFeatureEnabled('max_gamatoto') && !Number.isNaN(parsedGamatotoLv) && parsedGamatotoLv !== origGamatotoLv)
                ? Math.max(1, Math.min(130, parsedGamatotoLv))
                : null;
            const singleCatMaxLv = Boolean(document.getElementById('advSingleCatMaxLevel')?.checked);
            const singleCatMaxTalents = Boolean(document.getElementById('advSingleCatMaxTalents')?.checked);
            const singleCatBaseLv = parseInt(document.getElementById('singleCatBaseLv')?.value, 10);
            const singleCatPlusLv = parseInt(document.getElementById('singleCatPlusLv')?.value, 10);

            const parseCsvInts = (id) => {
                const raw = document.getElementById(id)?.value || '';
                const nums = raw.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !Number.isNaN(n) && n >= 0);
                return nums.length > 0 ? nums : null;
            };

            const outbreakChapters = isAdvFeatureEnabled('clear_outbreaks')
                ? Array.from(document.querySelectorAll('.outbreak-clear-chapter:checked'))
                    .map(el => parseInt(el.value, 10))
                    .filter(n => !Number.isNaN(n))
                : [];

            const addGoldHelpers = isAdvFeatureEnabled('best_members') ? Math.max(0, parseInt(document.getElementById('addGoldHelpers')?.value, 10) || 0) : 0;
            const addLegendHelpers = isAdvFeatureEnabled('best_members') ? Math.max(0, parseInt(document.getElementById('addLegendHelpers')?.value, 10) || 0) : 0;

            const maxShrineChecked = isAdvFeatureEnabled('cat_shrine') && Boolean(document.getElementById('advMaxShrine')?.checked);
            const shrineLvEl = document.getElementById('shrineLevel');
            const parsedShrineLv = shrineLvEl ? parseInt(shrineLvEl.value, 10) : NaN;
            const origShrineLv = window.lastSaveData?.shrine_level ?? 1;
            const customShrineLv = (!maxShrineChecked && isAdvFeatureEnabled('cat_shrine') && !Number.isNaN(parsedShrineLv) && parsedShrineLv !== origShrineLv)
                ? Math.max(1, Math.min(100, parsedShrineLv))
                : null;

            const maxAllCannonsChecked = isAdvFeatureEnabled('ototo_cannons') && Boolean(document.getElementById('advMaxAllCannons')?.checked);
            const cannonLvEl = document.getElementById('cannonLevel');
            const parsedCannonLv = cannonLvEl ? parseInt(cannonLvEl.value, 10) : NaN;
            const customCannonLv = (!maxAllCannonsChecked && isAdvFeatureEnabled('ototo_cannons') && !Number.isNaN(parsedCannonLv) && parsedCannonLv > 0)
                ? Math.max(1, Math.min(30, parsedCannonLv))
                : null;

            const payload = {
                items: updates,
                stages: {
                    clear_tutorial: isAdvFeatureEnabled('clear_tutorial') && Boolean(document.getElementById('clearTutorial')?.checked),
                    clear_world: isAdvFeatureEnabled('clear_world') && Boolean(document.getElementById('clearWorld')?.checked),
                    clear_future: isAdvFeatureEnabled('clear_future') && Boolean(document.getElementById('clearFuture')?.checked),
                    clear_cosmos: isAdvFeatureEnabled('clear_cosmos') && Boolean(document.getElementById('clearCosmos')?.checked),
                    clear_aku: isAdvFeatureEnabled('clear_aku') && Boolean(document.getElementById('clearAku')?.checked),
                    unlock_aku_realm: isAdvFeatureEnabled('unlock_aku_realm') && Boolean(document.getElementById('unlockAkuRealm')?.checked),
                    max_treasures_world: isAdvFeatureEnabled('max_treasures_world') && Boolean(document.getElementById('advMaxTreasuresWorld')?.checked),
                    max_treasures_future: isAdvFeatureEnabled('max_treasures_future') && Boolean(document.getElementById('advMaxTreasuresFuture')?.checked),
                    max_treasures_cosmos: isAdvFeatureEnabled('max_treasures_cosmos') && Boolean(document.getElementById('advMaxTreasuresCosmos')?.checked),
                    clear_story_chapters: clearStoryChapters.length > 0 ? clearStoryChapters : null,
                    max_treasures_chapters: maxTreasureChapters.length > 0 ? maxTreasureChapters : null,
                    clear_sol_all: isAdvFeatureEnabled('clear_sol') && Boolean(document.getElementById('advClearSolAll')?.checked),
                    clear_sol_chapters: isAdvFeatureEnabled('clear_sol') ? parseCsvInts('clearSolChapters') : null,
                    clear_uncanny_all: isAdvFeatureEnabled('clear_uncanny') && Boolean(document.getElementById('advClearUncannyAll')?.checked),
                    clear_uncanny_chapters: isAdvFeatureEnabled('clear_uncanny') ? parseCsvInts('clearUncannyChapters') : null,
                    clear_zero_legends_all: isAdvFeatureEnabled('clear_zero_legends') && Boolean(document.getElementById('advClearZeroLegendsAll')?.checked),
                    clear_zero_legends_chapters: isAdvFeatureEnabled('clear_zero_legends') ? parseCsvInts('clearZeroLegendsChapters') : null,
                    clear_event_all: isAdvFeatureEnabled('clear_event_stages') && Boolean(document.getElementById('advClearEventAll')?.checked),
                    clear_event_chapters: isAdvFeatureEnabled('clear_event_stages') ? parseCsvInts('clearEventChapters') : null,
                    clear_outbreaks_chapters: outbreakChapters.length > 0 ? outbreakChapters : null,
                    unlock_medals: isAdvFeatureEnabled('unlock_medals') && Boolean(document.getElementById('advUnlockMedals')?.checked),
                    unlock_enemy_guide: isAdvFeatureEnabled('unlock_enemy_guide') && Boolean(document.getElementById('advUnlockEnemyGuide')?.checked)
                },
                advanced: {
                    cats: {
                        unlock_all: isAdvFeatureEnabled('unlock_all_cats') && Boolean(document.getElementById('advUnlockAll')?.checked),
                        max_level: isAdvFeatureEnabled('max_level') && Boolean(document.getElementById('advMaxLevel')?.checked),
                        true_form: isAdvFeatureEnabled('true_form') && Boolean(document.getElementById('advTrueForm')?.checked),
                        fourth_form: isAdvFeatureEnabled('fourth_form') && Boolean(document.getElementById('advFourthForm')?.checked),
                        max_talents: isAdvFeatureEnabled('max_talents') && Boolean(document.getElementById('advMaxTalents')?.checked),
                        unlock_cat_ids: (isAdvFeatureEnabled('cats_batch') && document.getElementById('advUnlockSingleCat')?.checked) ?
                            Array.from(document.querySelectorAll('.cat-unlock-input'))
                                .map(input => input.value.trim())
                                .filter(val => val !== '') : null,
                        single_cat_options: (isAdvFeatureEnabled('cats_batch') && document.getElementById('advUnlockSingleCat')?.checked && (singleCatMaxLv || singleCatMaxTalents)) ? {
                            max_level: singleCatMaxLv,
                            base_level: Number.isNaN(singleCatBaseLv) ? 80 : singleCatBaseLv,
                            plus_level: Number.isNaN(singleCatPlusLv) ? 0 : singleCatPlusLv,
                            max_talents: singleCatMaxTalents
                        } : null
                    },
                    tech: {
                        max_all_tech: techMaxAll,
                        max_skill_ids: techSkillIds.length > 0 ? techSkillIds : null
                    },
                    progress: {
                        max_gamatoto: maxGamatotoChecked,
                        gamatoto_level: customGamatotoLv,
                        best_gamatoto_members: isAdvFeatureEnabled('best_members') && Boolean(document.getElementById('advBestMembers')?.checked),
                        add_gold_helpers: addGoldHelpers > 0 ? addGoldHelpers : null,
                        add_legend_helpers: addLegendHelpers > 0 ? addLegendHelpers : null,
                    },
                    shrine: (maxShrineChecked || customShrineLv !== null) ? {
                        max_shrine: maxShrineChecked,
                        shrine_level: customShrineLv
                    } : null,
                    ototo: (maxAllCannonsChecked || customCannonLv !== null) ? {
                        max_all_cannons: maxAllCannonsChecked,
                        cannon_level: customCannonLv
                    } : null,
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

    async function fetchHistory(preserveScroll = false) {
        const historyList = document.getElementById('history-list');
        if (!historyList) return 'error';

        // 記住當前滾動位置（包含列表內部滾動與外層視窗滾動）
        const savedListScroll = historyList.scrollTop;
        const savedWindowScroll = window.scrollY;

        if (!preserveScroll) {
            historyList.innerHTML = '<div style="text-align: center; color: var(--muted); padding: 20px;">載入中...</div>';
        }

        try {
            const res = await fetch('/admin/history', {
                headers: {
                    'X-Admin-Password': getAdminPassword()
                }
            });
            if (res.status === 401 || res.status === 403 || res.status === 429) {
                const errData = await res.json().catch(() => ({}));
                adminPassword = null;
                showNotification(errData.detail || '管理員密碼錯誤，請重新確認', 'error');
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
                const sum = record.summary || {};
                const card = document.createElement('div');
                card.className = 'sub-section';
                card.dataset.inquiryCode = record.inquiry_code || '';
                card.dataset.userRank = (sum.user_rank !== undefined && sum.user_rank !== null) ? String(sum.user_rank) : '';
                card.dataset.transferCode = record.transfer_code || '';
                card.style.marginBottom = '16px';
                card.style.border = '1px solid var(--border)';
                card.style.boxShadow = 'var(--shadow)';
                card.style.background = '#fff';
                card.style.padding = '16px';
                card.style.borderRadius = '8px';
                card.style.display = 'block';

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
                btn.addEventListener('click', async (e) => {
                    e.preventDefault();
                    const recordId = btn.dataset.id;
                    btn.disabled = true;
                    try {
                        const res = await fetch(`/admin/history/${recordId}/pin`, { 
                            method: 'POST',
                            headers: {
                                'X-Admin-Password': getAdminPassword()
                            }
                        });
                        const resData = await res.json();
                        if (!res.ok) throw new Error(resData.detail || '切換釘選狀態失敗');
                        await fetchHistory(true);
                    } catch (err) {
                        btn.disabled = false;
                        showNotification(err.message, 'error');
                    }
                });
            });

            document.querySelectorAll('.btn-delete-record').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    e.preventDefault();
                    const recordId = btn.dataset.id;
                    if (!confirm('確定要刪除這筆存檔備份紀錄嗎？此動作無法復原。')) return;
                    btn.disabled = true;
                    const card = btn.closest('.sub-section');
                    if (card) {
                        card.style.opacity = '0.4';
                        card.style.pointerEvents = 'none';
                    }
                    try {
                        const delRes = await fetch(`/admin/history/${recordId}`, { 
                            method: 'DELETE',
                            headers: {
                                'X-Admin-Password': getAdminPassword()
                            }
                        });
                        const delData = await delRes.json();
                        if (!delRes.ok) throw new Error(delData.detail || '刪除失敗');
                        showNotification('備份紀錄已成功刪除');
                        await fetchHistory(true);
                    } catch (err) {
                        if (card) {
                            card.style.opacity = '1';
                            card.style.pointerEvents = '';
                        }
                        btn.disabled = false;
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

            // 如果已有輸入搜尋關鍵字或區間，套用過濾
            if (typeof filterHistoryCards === 'function') {
                filterHistoryCards();
            }

            // 若為保持滾動位置更新，在 DOM 回流完成後立即還原滾動條位置，避免跳回頂端
            if (preserveScroll) {
                historyList.scrollTop = savedListScroll;
                window.scrollTo({ top: savedWindowScroll, behavior: 'instant' });
                requestAnimationFrame(() => {
                    historyList.scrollTop = savedListScroll;
                    window.scrollTo({ top: savedWindowScroll, behavior: 'instant' });
                });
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
                        'X-Admin-Password': getAdminPassword()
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

    // --- 歷史存檔紀錄智慧搜尋與等級篩選 (Smart Filter) ---
    function filterHistoryCards() {
        const historySearch = document.getElementById('historySearch');
        const historyRankMin = document.getElementById('historyRankMin');
        const historyRankMax = document.getElementById('historyRankMax');
        const countEl = document.getElementById('historyFilterCount');

        const searchVal = (historySearch ? historySearch.value : '').trim();
        const rankMinVal = historyRankMin ? historyRankMin.value.trim() : '';
        const rankMaxVal = historyRankMax ? historyRankMax.value.trim() : '';

        let minRank = rankMinVal ? parseInt(rankMinVal, 10) : null;
        let maxRank = rankMaxVal ? parseInt(rankMaxVal, 10) : null;
        if (minRank !== null && isNaN(minRank)) minRank = null;
        if (maxRank !== null && isNaN(maxRank)) maxRank = null;

        let textKeyword = '';

        // 若搜尋框有輸入，優先檢查是否為區間語法
        if (searchVal) {
            // 1. 區間格式：15000-18000, 15000~18000, 15000..18000, 15000 到 18000, 15,000 - 18,000
            const rangeMatch = searchVal.match(/^([0-9,]+)\s*(?:-|~|\.\.|至|到)\s*([0-9,]+)$/);
            // 2. 大於/高於格式：>=15000, >15000, 高於 15000
            const gteMatch = searchVal.match(/^(?:>=|>|高於|大於)\s*([0-9,]+)$/);
            // 3. 小於/低於格式：<=18000, <18000, 低於 18000
            const lteMatch = searchVal.match(/^(?:<=|<|低於|小於)\s*([0-9,]+)$/);

            if (rangeMatch) {
                const r1 = parseInt(rangeMatch[1].replace(/,/g, ''), 10);
                const r2 = parseInt(rangeMatch[2].replace(/,/g, ''), 10);
                minRank = Math.min(r1, r2);
                maxRank = Math.max(r1, r2);
            } else if (gteMatch) {
                minRank = parseInt(gteMatch[1].replace(/,/g, ''), 10);
            } else if (lteMatch) {
                maxRank = parseInt(lteMatch[1].replace(/,/g, ''), 10);
            } else {
                textKeyword = searchVal.toLowerCase();
            }
        }

        const cards = document.querySelectorAll('#history-list .sub-section');
        let visibleCount = 0;

        cards.forEach(card => {
            const inquiryCode = (card.dataset.inquiryCode || '').toLowerCase();
            const transferCode = (card.dataset.transferCode || '').toLowerCase();
            const userRankStr = card.dataset.userRank || '';
            const userRank = userRankStr !== '' ? parseInt(userRankStr, 10) : null;

            let matchText = true;
            let matchRank = true;

            if (textKeyword) {
                const matchInquiry = inquiryCode.includes(textKeyword);
                const matchTransfer = transferCode.includes(textKeyword);

                // 檢查是否包含純數字匹配等級（精確匹配或包含）
                const cleanNum = textKeyword.replace(/,/g, '');
                const isNumeric = /^[0-9]+$/.test(cleanNum);
                const matchRankNum = isNumeric && userRankStr && (userRankStr === cleanNum || userRankStr.includes(cleanNum));

                matchText = matchInquiry || matchTransfer || matchRankNum;
            }

            // 檢查等級區間
            if (minRank !== null) {
                if (userRank === null || userRank < minRank) {
                    matchRank = false;
                }
            }
            if (maxRank !== null) {
                if (userRank === null || userRank > maxRank) {
                    matchRank = false;
                }
            }

            if (matchText && matchRank) {
                card.style.display = 'block';
                visibleCount++;
            } else {
                card.style.display = 'none';
            }
        });

        if (countEl) {
            if (cards.length > 0) {
                countEl.textContent = `顯示 ${visibleCount} / ${cards.length} 筆帳號`;
            } else {
                countEl.textContent = '';
            }
        }
    }

    const historySearch = document.getElementById('historySearch');
    const historyRankMin = document.getElementById('historyRankMin');
    const historyRankMax = document.getElementById('historyRankMax');
    const btnClearRankFilter = document.getElementById('btnClearRankFilter');

    if (historySearch) {
        historySearch.addEventListener('input', filterHistoryCards);
    }
    if (historyRankMin) {
        historyRankMin.addEventListener('input', filterHistoryCards);
    }
    if (historyRankMax) {
        historyRankMax.addEventListener('input', filterHistoryCards);
    }

    document.querySelectorAll('.btn-rank-quick').forEach(btn => {
        btn.addEventListener('click', () => {
            if (historyRankMin) historyRankMin.value = btn.dataset.min || '';
            if (historyRankMax) historyRankMax.value = btn.dataset.max || '';
            filterHistoryCards();
        });
    });

    if (btnClearRankFilter) {
        btnClearRankFilter.addEventListener('click', () => {
            if (historySearch) historySearch.value = '';
            if (historyRankMin) historyRankMin.value = '';
            if (historyRankMax) historyRankMax.value = '';
            filterHistoryCards();
        });
    }

    // --- 後台輪播圖、即時消息與系統設定管理 ---
    const tabBtnHistory = document.getElementById('tabBtnHistory');
    const tabBtnCarousel = document.getElementById('tabBtnCarousel');
    const tabBtnNews = document.getElementById('tabBtnNews');
    const tabBtnSystemSettings = document.getElementById('tabBtnSystemSettings');
    const tabBtnVip = document.getElementById('tabBtnVip');
    const tabBtnAnalytics = document.getElementById('tabBtnAnalytics');
    const adminHistoryView = document.getElementById('admin-history-view');
    const adminCarouselView = document.getElementById('admin-carousel-view');
    const adminNewsView = document.getElementById('admin-news-view');
    const adminSettingsView = document.getElementById('admin-settings-view');
    const adminVipView = document.getElementById('admin-vip-view');
    const adminAnalyticsView = document.getElementById('admin-analytics-view');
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
        if (tabBtnSystemSettings) tabBtnSystemSettings.classList.toggle('active', activeTab === 'settings');
        if (tabBtnVip) tabBtnVip.classList.toggle('active', activeTab === 'vip');
        if (tabBtnAnalytics) tabBtnAnalytics.classList.toggle('active', activeTab === 'analytics');

        if (adminHistoryView) adminHistoryView.classList.toggle('hidden', activeTab !== 'history');
        if (adminCarouselView) adminCarouselView.classList.toggle('hidden', activeTab !== 'carousel');
        if (adminNewsView) adminNewsView.classList.toggle('hidden', activeTab !== 'news');
        if (adminSettingsView) adminSettingsView.classList.toggle('hidden', activeTab !== 'settings');
        if (adminVipView) adminVipView.classList.toggle('hidden', activeTab !== 'vip');
        if (adminAnalyticsView) adminAnalyticsView.classList.toggle('hidden', activeTab !== 'analytics');
    }

    if (tabBtnHistory) {
        tabBtnHistory.addEventListener('click', () => {
            switchAdminTab('history');
            fetchHistory();
        });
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
    if (tabBtnSystemSettings) {
        tabBtnSystemSettings.addEventListener('click', () => {
            switchAdminTab('settings');
            loadAdminSystemSettings();
        });
    }
    if (tabBtnVip) {
        tabBtnVip.addEventListener('click', () => {
            switchAdminTab('vip');
            loadAdminVipCodes();
        });
    }

    // --- 後台流量與轉換統計（純手寫輕量 SVG/HTML） ---
    let analyticsCurrentDays = 7;
    let analyticsCurrentMetric = 'uv';
    let analyticsCachedData = null;

    const ANALYTICS_METRIC_META = {
        uv: { label: 'UV 訪客', color: '#2563EB' },
        pv: { label: 'PV 瀏覽', color: '#0EA5E9' },
        logins: { label: '登入人數', color: '#10B981' },
        uploads: { label: '實際修改人數', color: '#F59E0B' },
        vip_users: { label: 'VIP 使用人數', color: '#EC4899' },
    };

    function renderAnalyticsSvgChart(series, metricKey) {
        const container = document.getElementById('analyticsChartContainer');
        if (!container) return;
        if (!Array.isArray(series) || series.length === 0) {
            container.innerHTML = '<div style="text-align:center;color:var(--muted);padding:28px 0;">尚無統計資料</div>';
            return;
        }
        const meta = ANALYTICS_METRIC_META[metricKey] || ANALYTICS_METRIC_META.uv;
        const values = series.map(d => Number(d[metricKey] || 0));
        const maxVal = Math.max(1, ...values);

        const W = 680;
        const H = 220;
        const padL = 38;
        const padR = 16;
        const padT = 18;
        const padB = 34;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const n = series.length;
        const stepX = plotW / Math.max(1, n);
        const barW = Math.min(34, Math.max(6, stepX * 0.62));
        const labelEvery = n > 14 ? Math.ceil(n / 10) : 1;

        let gridSvg = '';
        for (let i = 0; i <= 4; i++) {
            const val = Math.round((maxVal * i) / 4);
            const y = padT + plotH - (plotH * i) / 4;
            gridSvg += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#E2E8F0" stroke-width="1" />`;
            gridSvg += `<text x="${padL - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#64748B">${val}</text>`;
        }

        let barsSvg = '';
        let linePoints = [];
        series.forEach((d, idx) => {
            const v = Number(d[metricKey] || 0);
            const cx = padL + stepX * idx + stepX / 2;
            const h = (v / maxVal) * plotH;
            const y = padT + plotH - h;
            const x = cx - barW / 2;
            linePoints.push(`${cx.toFixed(1)},${y.toFixed(1)}`);

            barsSvg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="3" fill="${meta.color}" opacity="0.22"><title>${escapeHtml(d.date)}｜${meta.label}: ${v}</title></rect>`;
            barsSvg += `<circle cx="${cx.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${meta.color}"><title>${escapeHtml(d.date)}｜${meta.label}: ${v}</title></circle>`;
            if (n <= 10 && v > 0) {
                barsSvg += `<text x="${cx.toFixed(1)}" y="${Math.max(11, y - 6).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${meta.color}">${v}</text>`;
            }
            if (idx % labelEvery === 0 || idx === n - 1) {
                barsSvg += `<text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="10.5" fill="#64748B">${escapeHtml(d.label || d.date.slice(5))}</text>`;
            }
        });

        const polyline = n > 1
            ? `<polyline fill="none" stroke="${meta.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="${linePoints.join(' ')}" />`
            : '';

        container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:100%;height:auto;display:block;" role="img" aria-label="${meta.label} 趨勢圖">${gridSvg}${barsSvg}${polyline}</svg>`;
    }

    function renderAnalyticsBars(containerId, items, colorHex, showRate) {
        const el = document.getElementById(containerId);
        if (!el) return;
        if (!Array.isArray(items) || items.length === 0) {
            el.innerHTML = '<div style="color:var(--muted);font-size:12.5px;">尚無資料</div>';
            return;
        }
        const maxCnt = Math.max(1, ...items.map(i => Number(i.count || 0)));
        el.innerHTML = items.map(item => {
            const cnt = Number(item.count || 0);
            const widthPct = cnt > 0 ? Math.max(4, Math.round((cnt / maxCnt) * 100)) : 0;
            const tail = showRate
                ? `${cnt} (${Number(item.rate_from_prev || 0).toFixed(1)}%)`
                : `${cnt} (${Number(item.share || 0).toFixed(1)}%)`;
            return `<div class="analytics-bar-row">
                <div class="analytics-bar-head"><span>${escapeHtml(item.label || '')}</span><span>${tail}</span></div>
                <div class="analytics-bar-track"><div class="analytics-bar-fill" style="width:${widthPct}%;background:${colorHex};"></div></div>
            </div>`;
        }).join('');
    }

    function renderAdminAnalytics(data) {
        analyticsCachedData = data;
        const k = data.kpis || {};
        const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };

        setTxt('analyticsDateRangeText', `統計區間：${data.start_date} ～ ${data.end_date}（台灣時間 UTC+8）`);
        setTxt('kpiUv', `${k.total_uv ?? 0}`);
        setTxt('kpiPvSub', `瀏覽總次數 (PV)：${k.total_pv ?? 0}`);
        setTxt('kpiLoginUsers', `${k.unique_logins ?? 0}`);
        setTxt('kpiLoginSub', `登入總次數：${k.login_count ?? 0}`);
        setTxt('kpiUploadUsers', `${k.unique_uploads ?? 0}`);
        setTxt('kpiUploadSub', `修改總次數：${k.upload_count ?? 0}`);
        setTxt('kpiVipUsers', `${k.unique_vip_users ?? 0}`);
        setTxt('kpiVipSub', `VIP 序號數：${k.unique_vip_codes ?? 0}｜上傳佔比：${k.vip_upload_share ?? 0}%`);
        setTxt('kpiBlockedLimit', `${k.blocked_limit ?? 0}`);
        setTxt('kpiBlockedSub', `維護擋下：${k.blocked_maint ?? 0}｜登入失敗：${k.login_fail ?? 0}`);
        setTxt('kpiVipClicks', `${k.vip_total_clicks ?? 0}`);
        setTxt('kpiVipClicksSub', `IG：${k.vip_click_ig ?? 0}｜LINE：${k.vip_click_line ?? 0}`);

        renderAnalyticsSvgChart(data.daily_series || [], analyticsCurrentMetric);
        renderAnalyticsBars('analyticsFunnelContainer', data.funnel || [], '#F59E0B', true);
        renderAnalyticsBars('analyticsPagesContainer', data.pages || [], '#2563EB', false);
    }

    async function loadAdminAnalytics(days = analyticsCurrentDays) {
        analyticsCurrentDays = Number(days) || 7;
        const chartEl = document.getElementById('analyticsChartContainer');
        if (chartEl) chartEl.innerHTML = '<div style="text-align:center;color:var(--muted);padding:28px 0;">載入統計資料中...</div>';
        try {
            const resp = await fetch(`/admin/analytics?days=${encodeURIComponent(analyticsCurrentDays)}`, {
                headers: { 'X-Admin-Password': adminPassword }
            });
            if (!resp.ok) {
                throw new Error(`HTTP ${resp.status}`);
            }
            const json = await resp.json();
            if (json && json.analytics) {
                renderAdminAnalytics(json.analytics);
            }
        } catch (err) {
            if (chartEl) chartEl.innerHTML = `<div style="text-align:center;color:#DC2626;padding:24px 0;">載入失敗：${escapeHtml(err.message)}</div>`;
        }
    }

    if (tabBtnAnalytics) {
        tabBtnAnalytics.addEventListener('click', () => {
            switchAdminTab('analytics');
            loadAdminAnalytics(analyticsCurrentDays);
        });
    }
    const btnRefreshAnalytics = document.getElementById('btnRefreshAnalytics');
    if (btnRefreshAnalytics) {
        btnRefreshAnalytics.addEventListener('click', () => loadAdminAnalytics(analyticsCurrentDays));
    }
    document.querySelectorAll('.analytics-range-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.analytics-range-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            loadAdminAnalytics(Number(btn.dataset.days) || 7);
        });
    });
    document.querySelectorAll('.analytics-metric-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.analytics-metric-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            analyticsCurrentMetric = btn.dataset.metric || 'uv';
            if (analyticsCachedData) {
                renderAnalyticsSvgChart(analyticsCachedData.daily_series || [], analyticsCurrentMetric);
            }
        });
    });

    async function loadAdminCarousel() {
        if (!carouselSlidesEditor) return;
        carouselSlidesEditor.innerHTML = '<div style="text-align: center; color: var(--muted); padding: 20px;">載入輪播圖設定中...</div>';
        try {
            const res = await fetch('/admin/carousel', {
                headers: {
                    'X-Admin-Password': getAdminPassword()
                }
            });
            if (res.status === 401 || res.status === 403 || res.status === 429) {
                const errData = await res.json().catch(() => ({}));
                adminPassword = null;
                showNotification(errData.detail || '管理員密碼錯誤，請重新確認', 'error');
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

            const pos = (slide.image_position || 'center').trim();
            const presets = ['center', 'top', 'center 20%', 'bottom', 'center 80%', 'left', 'right'];
            const isCustom = !presets.includes(pos);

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
                    <div class="carousel-slide-preview" style="background-image: url('${escapeHtml(slide.image_url)}'); background-position: ${escapeHtml(pos)};"></div>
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
                            <label>圖片對齊位置 (防止上方/下方文字被裁切)</label>
                            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                                <select class="slide-position-select" style="flex: 1; min-width: 180px; padding: 7px 10px; border: 1px solid var(--border); border-radius: 6px; background: white; font-weight: 500;">
                                    <option value="center" ${pos === 'center' ? 'selected' : ''}>垂直水平置中 (center)</option>
                                    <option value="top" ${pos === 'top' ? 'selected' : ''}>頂部對齊 (top - 避免裁切上方文字)</option>
                                    <option value="center 20%" ${pos === 'center 20%' ? 'selected' : ''}>偏上方 (center 20%)</option>
                                    <option value="bottom" ${pos === 'bottom' ? 'selected' : ''}>底部對齊 (bottom - 避免裁切下方內容)</option>
                                    <option value="center 80%" ${pos === 'center 80%' ? 'selected' : ''}>偏下方 (center 80%)</option>
                                    <option value="left" ${pos === 'left' ? 'selected' : ''}>靠左對齊 (left)</option>
                                    <option value="right" ${pos === 'right' ? 'selected' : ''}>靠右對齊 (right)</option>
                                    <option value="custom" ${isCustom ? 'selected' : ''}>自訂位置...</option>
                                </select>
                                <input type="text" class="slide-position-custom" value="${escapeHtml(pos)}" placeholder="例如：top 或 50% 20%" style="flex: 1; min-width: 140px; padding: 7px 10px; border: 1px solid var(--border); border-radius: 6px; display: ${isCustom ? 'block' : 'none'};">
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
            const posSelect = item.querySelector('.slide-position-select');
            const posCustom = item.querySelector('.slide-position-custom');
            const btnUp = item.querySelector('.btn-slide-up');
            const btnDown = item.querySelector('.btn-slide-down');
            const btnDel = item.querySelector('.btn-slide-del');

            titleInput.addEventListener('input', (e) => { slide.title = e.target.value; });
            imgInput.addEventListener('input', (e) => {
                slide.image_url = e.target.value.trim();
                const safeUrl = slide.image_url.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
                previewEl.style.backgroundImage = `url('${safeUrl}')`;
            });
            linkInput.addEventListener('input', (e) => { slide.link_url = e.target.value.trim(); });
            enabledCb.addEventListener('change', (e) => { slide.enabled = e.target.checked; });

            posSelect.addEventListener('change', (e) => {
                const val = e.target.value;
                if (val === 'custom') {
                    posCustom.style.display = 'block';
                    posCustom.focus();
                    slide.image_position = posCustom.value.trim() || 'center';
                } else {
                    posCustom.style.display = 'none';
                    posCustom.value = val;
                    slide.image_position = val;
                }
                previewEl.style.backgroundPosition = slide.image_position;
            });

            posCustom.addEventListener('input', (e) => {
                slide.image_position = e.target.value.trim() || 'center';
                previewEl.style.backgroundPosition = slide.image_position;
            });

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
                        'X-Admin-Password': getAdminPassword()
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
                        'X-Admin-Password': getAdminPassword()
                    }
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '重置失敗');
                adminCarouselSlides = data.slides || [];
                renderAdminCarouselEditor();
                try {
                    localStorage.setItem('bc_cached_carousel', JSON.stringify(adminCarouselSlides));
                } catch (e) {}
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
                        'X-Admin-Password': getAdminPassword()
                    },
                    body: JSON.stringify({ slides: adminCarouselSlides })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '儲存失敗');
                adminCarouselSlides = data.slides || [];
                renderAdminCarouselEditor();
                try {
                    localStorage.setItem('bc_cached_carousel', JSON.stringify(adminCarouselSlides));
                } catch (e) {}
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
                    'X-Admin-Password': getAdminPassword()
                }
            });
            if (res.status === 401 || res.status === 403 || res.status === 429) {
                const errData = await res.json().catch(() => ({}));
                adminPassword = null;
                showNotification(errData.detail || '管理員密碼錯誤，請重新確認', 'error');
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

            const pos = (item.image_position || 'center').trim();
            const presets = ['center', 'top', 'center 20%', 'bottom', 'center 80%', 'left', 'right'];
            const isCustom = !presets.includes(pos);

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
                    <div class="carousel-slide-preview" style="background-image: url('${escapeHtml(item.image_url)}'); background-position: ${escapeHtml(pos)}; aspect-ratio: 374 / 195;"></div>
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
                            <label>圖片對齊位置 (防止上方/下方文字被裁切)</label>
                            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                                <select class="news-position-select" style="flex: 1; min-width: 180px; padding: 7px 10px; border: 1px solid var(--border); border-radius: 6px; background: white; font-weight: 500;">
                                    <option value="center" ${pos === 'center' ? 'selected' : ''}>垂直水平置中 (center)</option>
                                    <option value="top" ${pos === 'top' ? 'selected' : ''}>頂部對齊 (top - 避免裁切上方文字)</option>
                                    <option value="center 20%" ${pos === 'center 20%' ? 'selected' : ''}>偏上方 (center 20%)</option>
                                    <option value="bottom" ${pos === 'bottom' ? 'selected' : ''}>底部對齊 (bottom - 避免裁切下方內容)</option>
                                    <option value="center 80%" ${pos === 'center 80%' ? 'selected' : ''}>偏下方 (center 80%)</option>
                                    <option value="left" ${pos === 'left' ? 'selected' : ''}>靠左對齊 (left)</option>
                                    <option value="right" ${pos === 'right' ? 'selected' : ''}>靠右對齊 (right)</option>
                                    <option value="custom" ${isCustom ? 'selected' : ''}>自訂位置...</option>
                                </select>
                                <input type="text" class="news-position-custom" value="${escapeHtml(pos)}" placeholder="例如：top 或 50% 20%" style="flex: 1; min-width: 140px; padding: 7px 10px; border: 1px solid var(--border); border-radius: 6px; display: ${isCustom ? 'block' : 'none'};">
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
            const posSelect = card.querySelector('.news-position-select');
            const posCustom = card.querySelector('.news-position-custom');
            const btnUp = card.querySelector('.btn-news-up');
            const btnDown = card.querySelector('.btn-news-down');
            const btnDel = card.querySelector('.btn-news-del');

            categoryInput.addEventListener('input', (e) => { item.category = e.target.value.trim(); });
            dateInput.addEventListener('input', (e) => { item.date = e.target.value.trim(); });
            titleInput.addEventListener('input', (e) => { item.title = e.target.value; });
            imgInput.addEventListener('input', (e) => {
                item.image_url = e.target.value.trim();
                const safeUrl = item.image_url.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
                previewEl.style.backgroundImage = `url('${safeUrl}')`;
            });
            linkInput.addEventListener('input', (e) => { item.link_url = e.target.value.trim(); });
            enabledCb.addEventListener('change', (e) => { item.enabled = e.target.checked; });

            posSelect.addEventListener('change', (e) => {
                const val = e.target.value;
                if (val === 'custom') {
                    posCustom.style.display = 'block';
                    posCustom.focus();
                    item.image_position = posCustom.value.trim() || 'center';
                } else {
                    posCustom.style.display = 'none';
                    posCustom.value = val;
                    item.image_position = val;
                }
                previewEl.style.backgroundPosition = item.image_position;
            });

            posCustom.addEventListener('input', (e) => {
                item.image_position = e.target.value.trim() || 'center';
                previewEl.style.backgroundPosition = item.image_position;
            });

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
                        'X-Admin-Password': getAdminPassword()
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
                        'X-Admin-Password': getAdminPassword()
                    }
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '重置失敗');
                adminNewsItems = data.news || [];
                renderAdminNewsEditor();
                try {
                    localStorage.setItem('bc_cached_news', JSON.stringify(adminNewsItems));
                } catch (e) {}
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
                        'X-Admin-Password': getAdminPassword()
                    },
                    body: JSON.stringify({ items: adminNewsItems })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '儲存失敗');
                adminNewsItems = data.news || [];
                renderAdminNewsEditor();
                try {
                    localStorage.setItem('bc_cached_news', JSON.stringify(adminNewsItems));
                } catch (e) {}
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

    // --- 系統狀態與次數限制管理 (Admin System Settings Manager) ---
    const adminMaintenanceMsg = document.getElementById('adminMaintenanceMsg');
    const adminDailyLimitEnabled = document.getElementById('adminDailyLimitEnabled');
    const adminDailyLimitCount = document.getElementById('adminDailyLimitCount');
    const adminDailyLimitMsg = document.getElementById('adminDailyLimitMsg');
    const adminEnableItemMod = document.getElementById('adminEnableItemMod');
    const adminEnableAdvancedMod = document.getElementById('adminEnableAdvancedMod');
    const adminItemModDisabledMsg = document.getElementById('adminItemModDisabledMsg');
    const adminAdvancedModDisabledMsg = document.getElementById('adminAdvancedModDisabledMsg');
    const adminWelcomePopupEnabled = document.getElementById('adminWelcomePopupEnabled');
    const adminWelcomePopupTitle = document.getElementById('adminWelcomePopupTitle');
    const adminWelcomePopupMessage = document.getElementById('adminWelcomePopupMessage');
    const adminVipIgUrl = document.getElementById('adminVipIgUrl');
    const btnResetItemLimits = document.getElementById('btnResetItemLimits');
    const btnSaveSystemSettings = document.getElementById('btnSaveSystemSettings');

    function populateAdminItemLimits(itemLimits) {
        const limits = Object.assign({}, DEFAULT_ITEM_LIMITS, itemLimits || {});
        Object.keys(DEFAULT_ITEM_LIMITS).forEach(key => {
            const el = document.getElementById(`adminLimit_${key}`);
            if (el) el.value = limits[key];
        });
    }

    function collectAdminItemLimits() {
        const limits = {};
        Object.keys(DEFAULT_ITEM_LIMITS).forEach(key => {
            const el = document.getElementById(`adminLimit_${key}`);
            if (el) {
                const parsed = parseInt(el.value, 10);
                limits[key] = isNaN(parsed) ? DEFAULT_ITEM_LIMITS[key] : Math.max(0, parsed);
            } else {
                limits[key] = DEFAULT_ITEM_LIMITS[key];
            }
        });
        return limits;
    }

    function populateAdminVipItemLimits(vipItemLimits) {
        const limits = Object.assign({}, DEFAULT_ITEM_LIMITS, vipItemLimits || {});
        Object.keys(DEFAULT_ITEM_LIMITS).forEach(key => {
            const el = document.getElementById(`adminVipLimit_${key}`);
            if (el) el.value = limits[key];
        });
    }

    function collectAdminVipItemLimits() {
        const limits = {};
        Object.keys(DEFAULT_ITEM_LIMITS).forEach(key => {
            const el = document.getElementById(`adminVipLimit_${key}`);
            if (el) {
                const parsed = parseInt(el.value, 10);
                limits[key] = isNaN(parsed) ? DEFAULT_ITEM_LIMITS[key] : Math.max(0, parsed);
            } else {
                limits[key] = DEFAULT_ITEM_LIMITS[key];
            }
        });
        return limits;
    }

    if (btnResetItemLimits) {
        btnResetItemLimits.addEventListener('click', () => {
            populateAdminItemLimits(DEFAULT_ITEM_LIMITS);
            showNotification('已恢復一般預設上限數值（請點擊「儲存系統設定」以套用）', 'info');
        });
    }
    const btnResetVipItemLimits = document.getElementById('btnResetVipItemLimits');
    if (btnResetVipItemLimits) {
        btnResetVipItemLimits.addEventListener('click', () => {
            populateAdminVipItemLimits(DEFAULT_ITEM_LIMITS);
            showNotification('已恢復 VIP 預設上限數值（請點擊「儲存系統設定」以套用）', 'info');
        });
    }

    function populateAdminAdvancedFeatureToggles(rawToggles) {
        const toggles = Object.assign({}, DEFAULT_ADVANCED_FEATURE_TOGGLES, rawToggles || {});
        Object.keys(DEFAULT_ADVANCED_FEATURE_TOGGLES).forEach(key => {
            const el = document.getElementById(`adminAdvToggle_${key}`);
            if (el) el.checked = toggles[key] !== false;
        });
    }

    function collectAdminAdvancedFeatureToggles() {
        const toggles = {};
        Object.keys(DEFAULT_ADVANCED_FEATURE_TOGGLES).forEach(key => {
            const el = document.getElementById(`adminAdvToggle_${key}`);
            toggles[key] = el ? Boolean(el.checked) : DEFAULT_ADVANCED_FEATURE_TOGGLES[key];
        });
        return toggles;
    }

    const btnEnableAllAdvFeatures = document.getElementById('btnEnableAllAdvFeatures');
    const btnDisableAllAdvFeatures = document.getElementById('btnDisableAllAdvFeatures');
    const btnResetAdvFeatures = document.getElementById('btnResetAdvFeatures');
    if (btnEnableAllAdvFeatures) {
        btnEnableAllAdvFeatures.addEventListener('click', () => {
            const allOn = {};
            Object.keys(DEFAULT_ADVANCED_FEATURE_TOGGLES).forEach(k => { allOn[k] = true; });
            populateAdminAdvancedFeatureToggles(allOn);
            showNotification('已全部勾選進階功能細項（請點擊「儲存系統設定」以套用）', 'info');
        });
    }
    if (btnDisableAllAdvFeatures) {
        btnDisableAllAdvFeatures.addEventListener('click', () => {
            const allOff = {};
            Object.keys(DEFAULT_ADVANCED_FEATURE_TOGGLES).forEach(k => { allOff[k] = false; });
            populateAdminAdvancedFeatureToggles(allOff);
            showNotification('已全部取消勾選進階功能細項（請點擊「儲存系統設定」以套用）', 'info');
        });
    }
    if (btnResetAdvFeatures) {
        btnResetAdvFeatures.addEventListener('click', () => {
            populateAdminAdvancedFeatureToggles(DEFAULT_ADVANCED_FEATURE_TOGGLES);
            showNotification('已恢復進階功能細項預設開關（請點擊「儲存系統設定」以套用）', 'info');
        });
    }
    const btnResetDailyLimits = document.getElementById('btnResetDailyLimits');
    const btnRefreshDailyUsage = document.getElementById('btnRefreshDailyUsage');
    const todayUsageTableBody = document.getElementById('todayUsageTableBody');
    const btnPresetMaint = document.getElementById('btnPresetMaint');
    const btnPresetClosed = document.getElementById('btnPresetClosed');

    if (btnPresetMaint && adminMaintenanceMsg) {
        btnPresetMaint.addEventListener('click', () => {
            adminMaintenanceMsg.value = '伺服器維護暫停開放，請稍後再試。';
        });
    }
    if (btnPresetClosed && adminMaintenanceMsg) {
        btnPresetClosed.addEventListener('click', () => {
            adminMaintenanceMsg.value = '修改器目前暫停開放，敬請見諒。';
        });
    }

    async function loadAdminSystemSettings() {
        if (!adminSettingsView) return;
        if (todayUsageTableBody) {
            todayUsageTableBody.innerHTML = '<tr><td colspan="3" style="text-align: center; color: var(--muted); padding: 14px;">載入設定與使用紀錄中...</td></tr>';
        }
        try {
            const res = await fetch('/admin/system/settings', {
                headers: { 'X-Admin-Password': getAdminPassword() }
            });
            if (res.status === 401 || res.status === 403 || res.status === 429) {
                const errData = await res.json().catch(() => ({}));
                adminPassword = null;
                window.adminPassword = null;
                showNotification(errData.detail || '管理員密碼錯誤，請重新確認', 'error');
                closeAdminPanel();
                return;
            }
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || '載入系統設定失敗');
            
            const s = data.settings || {};
            // 設定 Radio
            const statusRadios = document.querySelectorAll('input[name="adminSystemStatus"]');
            statusRadios.forEach(r => {
                r.checked = (r.value === (s.status || 'normal'));
            });

            if (adminMaintenanceMsg) {
                adminMaintenanceMsg.value = s.maintenance_message || '伺服器維護暫停開放，請稍後再試。';
            }
            if (adminDailyLimitEnabled) {
                adminDailyLimitEnabled.checked = (s.daily_limit_enabled !== false);
            }
            if (adminDailyLimitCount) {
                adminDailyLimitCount.value = (s.daily_limit_count !== undefined) ? s.daily_limit_count : 3;
            }
            if (adminDailyLimitMsg) {
                adminDailyLimitMsg.value = s.daily_limit_message || '今日此免費修改次數達上限，請明日再試或聯絡管理員。';
            }
            if (adminEnableItemMod) {
                adminEnableItemMod.checked = (s.enable_item_mod !== false);
            }
            if (adminEnableAdvancedMod) {
                adminEnableAdvancedMod.checked = (s.enable_advanced_mod !== false);
            }
            if (adminItemModDisabledMsg) {
                adminItemModDisabledMsg.value = s.item_mod_disabled_message || '道具修改功能維護中，暫停開放。';
            }
            if (adminAdvancedModDisabledMsg) {
                adminAdvancedModDisabledMsg.value = s.advanced_mod_disabled_message || '進階功能維護中，暫停開放。';
            }
            if (adminWelcomePopupEnabled) {
                adminWelcomePopupEnabled.checked = Boolean(s.welcome_popup_enabled);
            }
            if (adminWelcomePopupTitle) {
                adminWelcomePopupTitle.value = s.welcome_popup_title || '公告通知';
            }
            if (adminWelcomePopupMessage) {
                adminWelcomePopupMessage.value = s.welcome_popup_message || '';
            }
            if (adminVipIgUrl) {
                adminVipIgUrl.value = s.vip_ig_url || 'https://www.instagram.com/meom.9423966';
            }
            populateAdminItemLimits(s.item_limits);
            populateAdminVipItemLimits(s.vip_item_limits);
            populateAdminAdvancedFeatureToggles(s.advanced_feature_toggles);

            renderTodayUsageTable(data.today_usage || []);
        } catch (err) {
            console.error(err);
            showNotification('載入系統設定失敗: ' + err.message, 'error');
            if (todayUsageTableBody) {
                todayUsageTableBody.innerHTML = `<tr><td colspan="3" style="text-align: center; color: #b91c1c; padding: 14px;">載入失敗: ${escapeHtml(err.message)}</td></tr>`;
            }
        }
    }

    function formatUtc8DateTime(raw) {
        if (!raw) return '-';
        const s = String(raw).trim();
        if (!s) return '-';
        const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
        const d = new Date(hasTz ? s : `${s}Z`);
        if (isNaN(d.getTime())) return s;
        const utc8 = new Date(d.getTime() + 8 * 60 * 60 * 1000);
        const pad = (n) => String(n).padStart(2, '0');
        return `${utc8.getUTCFullYear()}-${pad(utc8.getUTCMonth() + 1)}-${pad(utc8.getUTCDate())} ${pad(utc8.getUTCHours())}:${pad(utc8.getUTCMinutes())}:${pad(utc8.getUTCSeconds())}`;
    }

    function renderTodayUsageTable(list) {
        if (!todayUsageTableBody) return;
        if (!list || list.length === 0) {
            todayUsageTableBody.innerHTML = '<tr><td colspan="3" style="text-align: center; color: var(--muted); padding: 14px;">今日尚無任何帳號修改紀錄</td></tr>';
            return;
        }
        let html = '';
        list.forEach(item => {
            const formattedTime = formatUtc8DateTime(item.last_used_at);
            html += `
                <tr style="border-bottom: 1px solid var(--border-color);">
                    <td style="padding: 6px 8px; font-family: monospace; font-weight: bold; color: var(--text-color);">${escapeHtml(item.inquiry_code_masked || '****')}</td>
                    <td style="padding: 6px 8px;"><span class="badge" style="background: rgba(230, 126, 34, 0.15); color: #E67E22; font-weight: bold;">${item.count || 0} 次</span></td>
                    <td style="padding: 6px 8px; color: var(--muted); font-size: 12px; font-family: monospace;">${escapeHtml(formattedTime)}</td>
                </tr>
            `;
        });
        todayUsageTableBody.innerHTML = html;
    }

    if (btnSaveSystemSettings) {
        btnSaveSystemSettings.addEventListener('click', async () => {
            btnSaveSystemSettings.disabled = true;
            btnSaveSystemSettings.textContent = '儲存中...';
            try {
                const selectedRadio = document.querySelector('input[name="adminSystemStatus"]:checked');
                const statusVal = selectedRadio ? selectedRadio.value : 'normal';
                const payload = {
                    status: statusVal,
                    maintenance_message: adminMaintenanceMsg ? adminMaintenanceMsg.value.trim() : '',
                    daily_limit_enabled: adminDailyLimitEnabled ? adminDailyLimitEnabled.checked : true,
                    daily_limit_count: adminDailyLimitCount ? parseInt(adminDailyLimitCount.value, 10) : 3,
                    daily_limit_message: adminDailyLimitMsg ? adminDailyLimitMsg.value.trim() : '',
                    enable_item_mod: adminEnableItemMod ? adminEnableItemMod.checked : true,
                    enable_advanced_mod: adminEnableAdvancedMod ? adminEnableAdvancedMod.checked : true,
                    item_mod_disabled_message: adminItemModDisabledMsg ? adminItemModDisabledMsg.value.trim() : '',
                    advanced_mod_disabled_message: adminAdvancedModDisabledMsg ? adminAdvancedModDisabledMsg.value.trim() : '',
                    welcome_popup_enabled: adminWelcomePopupEnabled ? adminWelcomePopupEnabled.checked : false,
                    welcome_popup_title: adminWelcomePopupTitle ? adminWelcomePopupTitle.value.trim() : '公告通知',
                    welcome_popup_message: adminWelcomePopupMessage ? adminWelcomePopupMessage.value.trim() : '',
                    vip_ig_url: adminVipIgUrl ? adminVipIgUrl.value.trim() : '',
                    item_limits: collectAdminItemLimits(),
                    vip_item_limits: collectAdminVipItemLimits(),
                    advanced_feature_toggles: collectAdminAdvancedFeatureToggles()
                };
                const res = await fetch('/admin/system/settings', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Admin-Password': getAdminPassword()
                    },
                    body: JSON.stringify(payload)
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '儲存失敗');
                showNotification('系統設定已成功儲存！', 'success');
                if (typeof fetchSystemStatus === 'function') fetchSystemStatus(true);
            } catch (err) {
                console.error(err);
                showNotification('儲存失敗: ' + err.message, 'error');
            } finally {
                btnSaveSystemSettings.disabled = false;
                btnSaveSystemSettings.textContent = '儲存系統設定';
            }
        });
    }

    if (btnResetDailyLimits) {
        btnResetDailyLimits.addEventListener('click', async () => {
            if (!confirm('確定要重設今日所有帳號的修改次數嗎？\n這將歸零今日所有紀錄，允許已達上限的帳號重新修改。')) {
                return;
            }
            btnResetDailyLimits.disabled = true;
            try {
                const res = await fetch('/admin/system/reset-limits', {
                    method: 'POST',
                    headers: {
                        'X-Admin-Password': getAdminPassword()
                    }
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '重設失敗');
                showNotification(data.message || '今日修改次數限制已重設！', 'success');
                loadAdminSystemSettings();
            } catch (err) {
                showNotification('重設失敗: ' + err.message, 'error');
            } finally {
                btnResetDailyLimits.disabled = false;
            }
        });
    }

    if (btnRefreshDailyUsage) {
        btnRefreshDailyUsage.addEventListener('click', loadAdminSystemSettings);
    }

    // --- 後台 VIP 序號生成與管理 (Admin VIP Manager) ---
    const adminVipValidDays = document.getElementById('adminVipValidDays');
    const adminVipDailyLimit = document.getElementById('adminVipDailyLimit');
    const adminVipMaxTotal = document.getElementById('adminVipMaxTotal');
    const adminVipMaxInquiries = document.getElementById('adminVipMaxInquiries');
    const adminVipNote = document.getElementById('adminVipNote');
    const btnGenerateVipCode = document.getElementById('btnGenerateVipCode');
    const adminVipGeneratedBox = document.getElementById('adminVipGeneratedBox');
    const adminVipGeneratedText = document.getElementById('adminVipGeneratedText');
    const btnCopyGeneratedVip = document.getElementById('btnCopyGeneratedVip');
    const btnRefreshVipCodes = document.getElementById('btnRefreshVipCodes');
    const adminVipTableBody = document.getElementById('adminVipTableBody');

    async function loadAdminVipCodes() {
        if (!adminVipTableBody) return;
        adminVipTableBody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--muted); padding: 16px;">載入中...</td></tr>';
        try {
            const res = await fetch('/admin/vip/codes', {
                headers: { 'X-Admin-Password': getAdminPassword() }
            });
            if (!res.ok) throw new Error('載入失敗');
            const data = await res.json();
            renderAdminVipTable(data.codes || []);
        } catch (err) {
            adminVipTableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: #EF4444; padding: 16px;">載入失敗：${escapeHtml(err.message)}</td></tr>`;
        }
    }

    function renderAdminVipTable(codes) {
        if (!adminVipTableBody) return;
        if (!codes || codes.length === 0) {
            adminVipTableBody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--muted); padding: 16px;">尚無任何 VIP 序號，請在上方生成</td></tr>';
            return;
        }
        let html = '';
        codes.forEach(item => {
            let statusBadge = '<span style="color:#10B981;font-weight:bold;">有效</span>';
            if (!item.active) {
                statusBadge = '<span style="color:#EF4444;font-weight:bold;">已停用</span>';
            } else if (item.is_expired) {
                statusBadge = '<span style="color:#F59E0B;font-weight:bold;">已過期</span>';
            }
            const createdText = (!item.created_at || item.created_at === 0)
                ? '--'
                : formatUtc8DateTime(new Date(item.created_at * 1000).toISOString());
            const expText = (!item.expires_at || item.expires_at === 0)
                ? '永久'
                : formatUtc8DateTime(new Date(item.expires_at * 1000).toISOString());
            const totalText = (item.max_total_uses && item.max_total_uses > 0)
                ? `${item.total_used || 0} / ${item.max_total_uses}`
                : `${item.total_used || 0} / 不限`;
            const boundArr = item.bound_inquiries || [];
            const maskedBoundArr = item.bound_inquiries_masked || boundArr.map(c => {
                const s = String(c || '');
                return s.length >= 4 ? `${s.slice(0, 4)}****` : '****';
            });
            const boundText = (item.max_inquiries && item.max_inquiries > 0)
                ? `${boundArr.length} / ${item.max_inquiries}`
                : `${boundArr.length} / 不限`;
            const boundListHtml = maskedBoundArr.length > 0
                ? `<div style="font-family: monospace; font-size: 11px; color: var(--muted); margin-top: 2px;">${maskedBoundArr.map(c => escapeHtml(c)).join(', ')}</div>`
                : '';

            const dailyText = (item.daily_limit === 0) ? '每日不限' : `${item.daily_limit || 10} 次/日`;

            html += `
                <tr style="border-bottom: 1px solid var(--border-color);">
                    <td data-label="序號" style="font-family: monospace; font-weight: 800;">
                        <span class="vip-code-cell">
                            <span>${escapeHtml(item.code)}</span>
                            <button type="button" class="btn-secondary btn-copy-vip-row" data-code="${escapeHtml(item.code)}" style="margin:0;padding:2px 8px;font-size:11px;">複製</button>
                        </span>
                    </td>
                    <td data-label="狀態">${statusBadge}</td>
                    <td data-label="開啟時間" style="font-size: 11px; color: var(--muted);">${escapeHtml(createdText)}</td>
                    <td data-label="有效期限" style="font-size: 11px; color: var(--muted);">${escapeHtml(expText)}</td>
                    <td data-label="每日 / 總次數">${escapeHtml(dailyText)}（累計 ${escapeHtml(totalText)}）</td>
                    <td data-label="綁定帳號">${escapeHtml(boundText)}${boundListHtml}</td>
                    <td data-label="備註">${escapeHtml(item.note || '-')}</td>
                    <td data-label="操作">
                        <span class="vip-actions-cell">
                            <button type="button" class="btn-secondary btn-toggle-vip-row" data-code="${escapeHtml(item.code)}" style="margin:0;padding:4px 10px;font-size:11px;">${item.active ? '停用' : '啟用'}</button>
                            <button type="button" class="btn-secondary btn-delete-vip-row" data-code="${escapeHtml(item.code)}" style="margin:0;padding:4px 10px;font-size:11px;color:#EF4444;">刪除</button>
                        </span>
                    </td>
                </tr>
            `;
        });
        adminVipTableBody.innerHTML = html;

        adminVipTableBody.querySelectorAll('.btn-copy-vip-row').forEach(btn => {
            btn.addEventListener('click', () => {
                navigator.clipboard.writeText(btn.dataset.code).then(() => {
                    showNotification(`已複製序號 ${btn.dataset.code}`, 'success');
                });
            });
        });
        adminVipTableBody.querySelectorAll('.btn-toggle-vip-row').forEach(btn => {
            btn.addEventListener('click', async () => {
                const res = await fetch(`/admin/vip/${encodeURIComponent(btn.dataset.code)}/toggle`, {
                    method: 'POST',
                    headers: { 'X-Admin-Password': getAdminPassword() }
                });
                if (res.ok) {
                    showNotification('序號狀態已更新', 'success');
                    loadAdminVipCodes();
                } else {
                    showNotification('操作失敗', 'error');
                }
            });
        });
        adminVipTableBody.querySelectorAll('.btn-delete-vip-row').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (!confirm(`確定要刪除 VIP 序號 ${btn.dataset.code} 嗎？`)) return;
                const res = await fetch(`/admin/vip/${encodeURIComponent(btn.dataset.code)}`, {
                    method: 'DELETE',
                    headers: { 'X-Admin-Password': getAdminPassword() }
                });
                if (res.ok) {
                    showNotification('序號已刪除', 'success');
                    loadAdminVipCodes();
                } else {
                    showNotification('刪除失敗', 'error');
                }
            });
        });
    }

    const btnPresetVip1Day = document.getElementById('btnPresetVip1Day');
    const btnPresetVip7Day = document.getElementById('btnPresetVip7Day');
    if (btnPresetVip1Day) {
        btnPresetVip1Day.addEventListener('click', () => {
            if (adminVipValidDays) adminVipValidDays.value = 1;
            if (adminVipDailyLimit) adminVipDailyLimit.value = 0;
            if (adminVipMaxTotal) adminVipMaxTotal.value = 2;
            if (adminVipMaxInquiries) adminVipMaxInquiries.value = 1;
            if (adminVipNote) adminVipNote.value = '單日體驗卡 ($100)';
        });
    }
    if (btnPresetVip7Day) {
        btnPresetVip7Day.addEventListener('click', () => {
            if (adminVipValidDays) adminVipValidDays.value = 7;
            if (adminVipDailyLimit) adminVipDailyLimit.value = 0;
            if (adminVipMaxTotal) adminVipMaxTotal.value = 14;
            if (adminVipMaxInquiries) adminVipMaxInquiries.value = 1;
            if (adminVipNote) adminVipNote.value = '七日體驗卡 ($300)';
        });
    }

    if (btnGenerateVipCode) {
        btnGenerateVipCode.addEventListener('click', async () => {
            btnGenerateVipCode.disabled = true;
            btnGenerateVipCode.textContent = '生成中...';
            try {
                const parsedDaily = adminVipDailyLimit ? parseInt(adminVipDailyLimit.value, 10) : 0;
                const payload = {
                    valid_days: adminVipValidDays ? parseInt(adminVipValidDays.value, 10) || 0 : 30,
                    daily_limit: !isNaN(parsedDaily) ? Math.max(0, parsedDaily) : 0,
                    max_total_uses: adminVipMaxTotal ? parseInt(adminVipMaxTotal.value, 10) || 0 : 0,
                    max_inquiries: adminVipMaxInquiries ? parseInt(adminVipMaxInquiries.value, 10) || 0 : 1,
                    note: adminVipNote ? adminVipNote.value.trim() : ''
                };
                const res = await fetch('/admin/vip/generate', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Admin-Password': getAdminPassword()
                    },
                    body: JSON.stringify(payload)
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || '生成失敗');
                if (adminVipGeneratedBox && adminVipGeneratedText) {
                    adminVipGeneratedText.textContent = data.record.code;
                    adminVipGeneratedBox.classList.remove('hidden');
                }
                showNotification(`成功生成 VIP 序號：${data.record.code}`, 'success');
                loadAdminVipCodes();
            } catch (err) {
                showNotification('生成失敗: ' + err.message, 'error');
            } finally {
                btnGenerateVipCode.disabled = false;
                btnGenerateVipCode.textContent = '生成 VIP 序號';
            }
        });
    }
    if (btnCopyGeneratedVip && adminVipGeneratedText) {
        btnCopyGeneratedVip.addEventListener('click', () => {
            const code = adminVipGeneratedText.textContent.trim();
            if (code) {
                navigator.clipboard.writeText(code).then(() => {
                    showNotification(`已複製序號 ${code}`, 'success');
                });
            }
        });
    }
    if (btnRefreshVipCodes) {
        btnRefreshVipCodes.addEventListener('click', loadAdminVipCodes);
    }


    
    // --- 左上角漢堡導覽選單 (Nav Drawer) 控制 ---
    const navToggleBtn = document.getElementById('navToggleBtn');
    const navCloseBtn = document.getElementById('navCloseBtn');
    const navDrawerOverlay = document.getElementById('navDrawerOverlay');
    const navDrawerMenu = document.getElementById('navDrawerMenu');

    function openNavDrawer() {
        if (!navDrawerMenu) return;
        navDrawerMenu.classList.add('open');
        navDrawerMenu.setAttribute('aria-hidden', 'false');
        navDrawerMenu.removeAttribute('inert');
        if (navDrawerOverlay) navDrawerOverlay.classList.remove('hidden');
        if (navToggleBtn) navToggleBtn.setAttribute('aria-expanded', 'true');
        document.body.style.overflow = 'hidden';
    }

    function closeNavDrawer() {
        if (!navDrawerMenu) return;
        navDrawerMenu.classList.remove('open');
        navDrawerMenu.setAttribute('aria-hidden', 'true');
        navDrawerMenu.setAttribute('inert', '');
        if (navDrawerOverlay) navDrawerOverlay.classList.add('hidden');
        if (navToggleBtn) navToggleBtn.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
    }

    if (navToggleBtn) {
        navToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openNavDrawer();
        });
    }
    if (navCloseBtn) {
        navCloseBtn.addEventListener('click', closeNavDrawer);
    }
    if (navDrawerOverlay) {
        navDrawerOverlay.addEventListener('click', closeNavDrawer);
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && navDrawerMenu && navDrawerMenu.classList.contains('open')) {
            closeNavDrawer();
        }
    });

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
            const safeLink = sanitizeUrl(slide.link_url);
            const pos = slide.image_position || 'center';
            if (safeLink) {
                slideEl.innerHTML = `
                    <a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer" translate="no">
                        <div class="hero-game-img" style="background-image: url('${escapeHtml(slide.image_url)}'); background-position: ${escapeHtml(pos)};" role="img" aria-label="${escapeHtml(slide.title)}"></div>
                    </a>
                `;
            } else {
                slideEl.innerHTML = `
                    <div class="hero-game-img" style="background-image: url('${escapeHtml(slide.image_url)}'); background-position: ${escapeHtml(pos)};" role="img" aria-label="${escapeHtml(slide.title)}"></div>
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
        // 先嘗試從 localStorage 快取立即渲染，達到 0 毫秒秒開且徹底杜絕閃現預設圖
        try {
            const cached = localStorage.getItem('bc_cached_carousel');
            if (cached) {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    initHeroSlider(parsed);
                }
            }
        } catch (e) {}

        try {
            const res = await fetch('/api/carousel');
            if (res.ok) {
                const data = await res.json();
                if (data.slides && data.slides.length > 0) {
                    try {
                        localStorage.setItem('bc_cached_carousel', JSON.stringify(data.slides));
                    } catch (e) {}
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

    function renderPublicNewsCards(items) {
        if (!heroNewsList) return;
        if (!items || items.length === 0) {
            heroNewsList.innerHTML = '<div style="color: var(--muted); padding: 20px;">目前尚無最新消息</div>';
            return;
        }

        heroNewsList.innerHTML = '';
        items.forEach(item => {
            const safeLink = sanitizeUrl(item.link_url);
            const hasLink = Boolean(safeLink);
            const card = document.createElement(hasLink ? 'a' : 'div');
            card.className = 'hero-news-card';
            if (hasLink) {
                card.href = safeLink;
                card.target = '_blank';
                card.rel = 'noopener noreferrer';
            }

            let tagClass = '';
            if (item.category === '公告') tagClass = 'tag-notice';
            else if (item.category === '更新') tagClass = 'tag-update';
            else if (item.category === '轉蛋') tagClass = 'tag-gacha';

            const pos = item.image_position || 'center';

            card.innerHTML = `
                <div class="hero-news-card-banner" style="background-image: url('${escapeHtml(item.image_url)}'); background-position: ${escapeHtml(pos)};" role="img" aria-label="${escapeHtml(item.title)}"></div>
                <div class="hero-news-card-meta">
                    <span class="hero-news-tag ${tagClass}">${escapeHtml(item.category || '活動')}</span>
                    <span class="hero-news-date">${escapeHtml(item.date || '')}</span>
                </div>
                <h3 class="hero-news-title">${escapeHtml(item.title)}</h3>
            `;
            heroNewsList.appendChild(card);
        });
    }

    async function loadPublicNews() {
        if (!heroNewsList) return;

        // 先嘗試快取渲染
        try {
            const cached = localStorage.getItem('bc_cached_news');
            if (cached) {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    renderPublicNewsCards(parsed);
                }
            }
        } catch (e) {}

        try {
            const res = await fetch('/api/news');
            if (!res.ok) return;
            const data = await res.json();
            const items = data.news || [];
            if (items.length > 0) {
                try {
                    localStorage.setItem('bc_cached_news', JSON.stringify(items));
                } catch (e) {}
            }
            renderPublicNewsCards(items);
        } catch (e) {
            console.error('無法載入即時活動消息', e);
        }
    }

    // 初始化載入前台即時活動消息
    loadPublicNews();

    // --- 使用者操作須知與風險承擔同意彈窗 (Start Mod User Disclaimer) ---
    const startModDisclaimerModal = document.getElementById('startModDisclaimerModal');
    const btnCancelStartMod = document.getElementById('btnCancelStartMod');
    const btnConfirmStartMod = document.getElementById('btnConfirmStartMod');

    function proceedToStartMod() {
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
    }

    // 「開始修改」按鈕：立即開啟須知彈窗，背景同步檢核最新系統營運狀態（避免阻塞 3~5 秒）
    if (btnStartMod) {
        btnStartMod.addEventListener('click', () => {
            if (!activeVipCode && cachedSystemStatus && cachedSystemStatus.status && cachedSystemStatus.status !== 'normal') {
                const msg = cachedSystemStatus.maintenance_message || '伺服器維護暫停開放，請稍後再試。';
                showSystemAlert('伺服器維護暫停開放', msg, true, true);
                return;
            }

            if (startModDisclaimerModal) {
                openLegalModal(startModDisclaimerModal);
            } else {
                proceedToStartMod();
            }

            // 背景刷新最新營運狀態，若後台剛切換為維護中則即時攔截
            fetchSystemStatus(true).then((sys) => {
                if (!activeVipCode && sys && sys.status && sys.status !== 'normal') {
                    if (startModDisclaimerModal) closeLegalModal(startModDisclaimerModal);
                    const msg = sys.maintenance_message || '伺服器維護暫停開放，請稍後再試。';
                    showSystemAlert('伺服器維護暫停開放', msg, true, true);
                }
            });
        });
    }

    if (btnCancelStartMod) {
        btnCancelStartMod.addEventListener('click', () => {
            closeLegalModal(startModDisclaimerModal);
        });
    }

    if (btnConfirmStartMod) {
        btnConfirmStartMod.addEventListener('click', () => {
            closeLegalModal(startModDisclaimerModal);
            if (!activeVipCode && cachedSystemStatus && cachedSystemStatus.status && cachedSystemStatus.status !== 'normal') {
                const msg = cachedSystemStatus.maintenance_message || '伺服器維護暫停開放，請稍後再試。';
                showSystemAlert('伺服器維護暫停開放', msg, true, true);
                return;
            }
            proceedToStartMod();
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

    [disclaimerModal, copyrightModal, startModDisclaimerModal].forEach(modal => {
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
            closeLegalModal(startModDisclaimerModal);
            closeSystemAlert();
            if (confirmReturnModal) confirmReturnModal.classList.add('hidden');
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
    const btnInstallPwaDrawer = document.getElementById('btnInstallPwaDrawer');

    function isStandaloneInstalled() {
        return Boolean(
            (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
            window.navigator.standalone === true
        );
    }

    let isPwaInstalled = isStandaloneInstalled() || (() => {
        try { return localStorage.getItem('bc_pwa_installed') === '1'; } catch (e) { return false; }
    })();

    if (typeof navigator.getInstalledRelatedApps === 'function') {
        navigator.getInstalledRelatedApps().then((apps) => {
            if (Array.isArray(apps) && apps.length > 0) {
                isPwaInstalled = true;
                try { localStorage.setItem('bc_pwa_installed', '1'); } catch (e) {}
            }
        }).catch(() => {});
    }

    function updatePwaInstallVisibility(show) {
        if (btnInstallPwa) btnInstallPwa.classList.toggle('hidden', !show);
        if (sepInstallPwa) sepInstallPwa.classList.toggle('hidden', !show);
        // 側邊欄「安裝 App」按鈕保持永久顯示
        if (btnInstallPwaDrawer) btnInstallPwaDrawer.classList.remove('hidden');
    }

    async function handlePwaInstall(e) {
        if (e) e.preventDefault();
        if (typeof closeNavDrawer === 'function') {
            closeNavDrawer();
        }

        if (deferredInstallPrompt) {
            deferredInstallPrompt.prompt();
            const { outcome } = await deferredInstallPrompt.userChoice;
            console.log('[PWA] 使用者安裝選擇:', outcome);
            if (outcome === 'accepted') {
                isPwaInstalled = true;
                try { localStorage.setItem('bc_pwa_installed', '1'); } catch (err) {}
            }
            deferredInstallPrompt = null;
            updatePwaInstallVisibility(false);
            return;
        }

        if (isPwaInstalled || isStandaloneInstalled()) {
            showSystemAlert('已安裝應用程式', '您已安裝過本 App，請直接從裝置桌面或主畫面圖示開啟使用！');
            return;
        }

        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        if (isIOS) {
            showSystemAlert('安裝 App 說明', '請點擊 Safari 下方「分享」按鈕，並選擇「加入主畫面」即可安裝使用。');
        } else {
            showSystemAlert('安裝 App 說明', '若尚未安裝，請點擊瀏覽器網址列右側的「安裝」圖示或選單中的「安裝應用程式」；若已安裝過，請直接從桌面圖示開啟。');
        }
    }

    window.addEventListener('beforeinstallprompt', (e) => {
        // 防止瀏覽器預設 Mini-infobar
        e.preventDefault();
        deferredInstallPrompt = e;
        // 若瀏覽器再次觸發安裝提示（例如使用者曾移除 App），重置已安裝狀態
        isPwaInstalled = false;
        try { localStorage.removeItem('bc_pwa_installed'); } catch (err) {}
        updatePwaInstallVisibility(true);
    });

    if (btnInstallPwa) {
        btnInstallPwa.addEventListener('click', handlePwaInstall);
    }
    if (btnInstallPwaDrawer) {
        btnInstallPwaDrawer.addEventListener('click', handlePwaInstall);
    }

    window.addEventListener('appinstalled', () => {
        console.log('[PWA] 應用程式已成功安裝');
        isPwaInstalled = true;
        try { localStorage.setItem('bc_pwa_installed', '1'); } catch (err) {}
        updatePwaInstallVisibility(false);
        deferredInstallPrompt = null;
    });

});
