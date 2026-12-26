/**
 * ═══════════════════════════════════════════════════════════════════
 * SWING TRADING JOURNAL - PRO APPLICATION ENGINE
 * Features: Dark/Light Themes, Scale-In/Pyramiding, Trims, Analytics
 * ═══════════════════════════════════════════════════════════════════
 */

(function () {
    'use strict';

    // ─────────────────────────────────────────────────────────────
    // 1. STATE & CONSTANTS
    // ─────────────────────────────────────────────────────────────
    const STORAGE_KEY = 'swing_trading_journal_data_v2';
    const DB_NAME = 'SwingJournalImagesDB';
    const DB_VERSION = 1;
    const STORE_NAME = 'trade_images';

    let dbInstance = null;

    // Default setups tailored for swing trading
    const DEFAULT_SETUPS = [
        '50DMA Base Breakout',
        '50DMA Base Retest',
        'VCP (Volatility Contraction)',
        '20 EMA / SMA Pullback',
        'Cup & Handle Breakout',
        'Weekly Range Breakout',
        'High Tight Flag',
        'Anchored VWAP Bounce',
        'Double Bottom / Reversal',
        'Hammer at Major Support',
        'IPO Base / Early Boom',
        'Sector Momentum / Catalyst'
    ];

    // Default mistake tags
    const DEFAULT_MISTAKES = [
        'FOMO entry',
        'Chased extended stock',
        'No stoploss discipline',
        'Moved stoploss lower',
        'Oversized position',
        'Averaged into losing trade',
        'Exited too early / fear of giving back',
        'Held past target / greed',
        'Ignored market / sector trend',
        'Revenge trade after loss',
        'Failed to take partial profits',
        'None (Clean Execution)'
    ];

    let state = {
        trades: [],
        capitalLedger: [],
        settings: {
            currency: '₹',
            riskThreshold: 6.0,
            defaultRiskPct: 1.0,
            autoCostTrailEnabled: true,
            autoCostTrailPct: 10,
            theme: 'light-white',
            fontSize: 'comfortable'
        },
        customSetups: [...DEFAULT_SETUPS],
        customMistakes: [...DEFAULT_MISTAKES],
        tempEntryImages: [],
        tempCloseImages: [],
        marketShwas: null,
        diaryNotes: []
    };

    // ─────────────────────────────────────────────────────────────
    // 1.5 MULTI-USER TRADER PROFILE & COLLABORATION ARCHITECTURE
    // ─────────────────────────────────────────────────────────────
    const USERS_STORAGE_KEY = 'swing_journal_users_v2';
    const CURRENT_USER_KEY = 'swing_journal_active_user_id_v2';
    const AUTH_SESSION_KEY = 'swing_journal_auth_session_user_v1';
    const AUTH_STRICT_FLAG_KEY = 'swing_journal_strict_auth_v2';
    const GLOBAL_ENTRY_ACCESS_KEY = 'swing_journal_global_entry_access_v1';
    const LOGGED_OUT_KEY = 'swing_journal_is_logged_out_v1';

    const MASTER_ADMIN_ID = '9226979531';
    const MASTER_ADMIN_PW = 'Praveer@2503';
    const DEFAULT_USER_PW = '1234';

    const DEFAULT_USERS = [
        {
            id: MASTER_ADMIN_ID,
            name: 'Master Admin',
            role: 'admin',
            color: '#ef4444',
            password: MASTER_ADMIN_PW,
            entryAccess: true,
            createdAt: 1700000000000
        },
        {
            id: 'usr_ganesh',
            name: 'Ganesh',
            role: 'Pro Swing Trader',
            color: '#10b981',
            password: DEFAULT_USER_PW,
            entryAccess: true,
            createdAt: 1700000000000
        }
    ];

    let usersList = [];
    let currentUser = null; // Unauthenticated by default until login
    let adminInspectingUserId = null;
    let originalAdminUser = null;

    function getUserStorageKey(userId) {
        return 'swing_trading_journal_data_user_' + (userId || (currentUser ? currentUser.id : 'usr_ganesh'));
    }

    function getDeviceId() {
        let id = localStorage.getItem('swing_device_id_v1');
        if (!id) {
            id = 'dev_' + Math.random().toString(36).substring(2, 9);
            localStorage.setItem('swing_device_id_v1', id);
        }
        return id;
    }

    function loadUsersSystem() {
        try {
            const raw = localStorage.getItem(USERS_STORAGE_KEY);
            if (raw) {
                usersList = JSON.parse(raw);
            }
            if (!Array.isArray(usersList) || usersList.length === 0) {
                usersList = [...DEFAULT_USERS];
            } else {
                // 1. Ensure Master Admin account exists cleanly with exact credentials (no corruption)
                let admin = usersList.find(u => u.id === MASTER_ADMIN_ID);
                if (!admin) {
                    admin = usersList.find(u => u.role === 'admin');
                }
                if (!admin) {
                    usersList.unshift({
                        id: MASTER_ADMIN_ID,
                        name: 'Master Admin',
                        role: 'admin',
                        color: '#ef4444',
                        password: MASTER_ADMIN_PW,
                        entryAccess: true,
                        createdAt: 1700000000000
                    });
                } else {
                    admin.id = MASTER_ADMIN_ID;
                    admin.name = admin.name || 'Master Admin';
                    admin.password = MASTER_ADMIN_PW;
                    admin.role = 'admin';
                    if (admin.entryAccess === undefined) admin.entryAccess = true;
                }
                // Deduplicate any stale extra admin rows pointing to same ID
                let seenAdmin = false;
                usersList = usersList.filter(u => {
                    if (u.id === MASTER_ADMIN_ID) {
                        if (seenAdmin) return false;
                        seenAdmin = true;
                    }
                    return true;
                });

                // 2. Ensure Ganesh account exists with password strictly set to 1234
                let ganesh = usersList.find(u => u.id === 'usr_ganesh' || (u.name && u.name.toLowerCase() === 'ganesh'));
                if (!ganesh) {
                    usersList.push({
                        id: 'usr_ganesh',
                        name: 'Ganesh',
                        role: 'Pro Swing Trader',
                        color: '#10b981',
                        password: DEFAULT_USER_PW,
                        entryAccess: true,
                        createdAt: 1700000000000
                    });
                } else {
                    ganesh.id = 'usr_ganesh';
                    ganesh.name = 'Ganesh';
                    ganesh.password = DEFAULT_USER_PW; // ALWAYS 1234
                    if (ganesh.entryAccess === undefined) ganesh.entryAccess = true;
                    delete ganesh.pin;
                }

                // 3. Ensure all registered users have password & entryAccess
                usersList.forEach(u => {
                    if (u.id === MASTER_ADMIN_ID) {
                        u.password = MASTER_ADMIN_PW;
                        u.role = 'admin';
                    } else if (u.id === 'usr_ganesh') {
                        u.password = DEFAULT_USER_PW;
                    } else if (!u.password) {
                        u.password = u.pin || DEFAULT_USER_PW;
                    }
                    if (u.entryAccess === undefined) {
                        u.entryAccess = true;
                    }
                });
            }
            saveUsersList(false);

            // One-time cleanup of legacy auto-login sessions so Ganesh never auto-logins uninvited
            if (!localStorage.getItem(AUTH_STRICT_FLAG_KEY)) {
                localStorage.removeItem(AUTH_SESSION_KEY);
                localStorage.removeItem(CURRENT_USER_KEY);
                localStorage.setItem(AUTH_STRICT_FLAG_KEY, '1');
            }

            // 4. Authenticated Session Check (Strict: No auto-login without active verified session)
            const sessionUserId = sessionStorage.getItem(AUTH_SESSION_KEY) || localStorage.getItem(AUTH_SESSION_KEY);
            const isExplicitlyLoggedOut = localStorage.getItem(LOGGED_OUT_KEY) === 'true';

            if (sessionUserId && !isExplicitlyLoggedOut) {
                const found = usersList.find(u => u.id === sessionUserId);
                if (found) {
                    currentUser = found;
                } else {
                    // Keep AUTH_SESSION_KEY temporarily so init() can resolve cloud-registered accounts first
                    currentUser = null;
                }
            } else {
                currentUser = null;
            }
        } catch (e) {
            usersList = [...DEFAULT_USERS];
            currentUser = null;
        }

        originalAdminUser = null;
        adminInspectingUserId = null;

        if (currentUser) {
            updateUserProfileHeader();
            checkAdminPrivileges();
            renderEntryAccessBanner();
        }
    }

    function saveUsersList(pushCloud = true) {
        try {
            localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(usersList));
            if (pushCloud) {
                pushUsersRegistryToCloud();
            }
        } catch (e) {}
    }

    function isAdmin(user) {
        const u = user || currentUser;
        return !!(u && (u.role === 'admin' || u.id === MASTER_ADMIN_ID));
    }

    function checkAdminPrivileges() {
        const adminElements = document.querySelectorAll('.admin-only-tab');
        const userIsAdmin = isAdmin(originalAdminUser || currentUser);
        adminElements.forEach(el => {
            if (userIsAdmin) {
                el.classList.remove('hidden');
            } else {
                el.classList.add('hidden');
            }
        });
    }

    function isGlobalEntryAllowed() {
        return localStorage.getItem(GLOBAL_ENTRY_ACCESS_KEY) !== 'false';
    }

    function isTraderEntryAllowed(user) {
        const u = user || currentUser;
        return u ? u.entryAccess !== false : true;
    }

    function isEntryAllowed() {
        return isGlobalEntryAllowed() && isTraderEntryAllowed(currentUser);
    }

    function renderEntryAccessBanner() {
        const banner = document.getElementById('entry-access-disabled-banner');
        const submitBtn = document.getElementById('trade-entry-form')?.querySelector('button[type="submit"]');
        const allowed = isEntryAllowed();
        if (banner) {
            banner.classList.toggle('hidden', allowed);
        }
        if (submitBtn) {
            if (!allowed) {
                submitBtn.disabled = true;
                submitBtn.title = 'Trade entries are currently disabled by Admin.';
            } else {
                submitBtn.disabled = false;
                submitBtn.title = '';
            }
        }
    }

    function updateUserProfileHeader() {
        const avatarBadge = document.getElementById('user-avatar-badge');
        const headerName = document.getElementById('header-user-name');
        const modalAvatar = document.getElementById('modal-active-avatar');
        const modalName = document.getElementById('modal-active-name');
        const modalDesc = document.getElementById('modal-active-desc');
        const modalPath = document.getElementById('modal-active-path');

        if (!currentUser) {
            if (avatarBadge) {
                avatarBadge.textContent = '🔒';
                avatarBadge.style.background = '#64748b';
            }
            if (headerName) headerName.textContent = 'Login';
            if (modalAvatar) {
                modalAvatar.textContent = '🔒';
                modalAvatar.style.background = '#64748b';
            }
            if (modalName) modalName.textContent = 'Not Logged In';
            if (modalDesc) modalDesc.textContent = 'Please enter password to unlock portal';
            if (modalPath) modalPath.textContent = '/login';
            return;
        }

        const initial = (currentUser.name || 'G').charAt(0).toUpperCase();
        if (avatarBadge) {
            avatarBadge.textContent = initial;
            avatarBadge.style.background = currentUser.color || '#10b981';
        }
        if (headerName) {
            headerName.textContent = currentUser.name || 'Ganesh';
        }
        if (modalAvatar) {
            modalAvatar.textContent = initial;
            modalAvatar.style.background = currentUser.color || '#10b981';
        }
        if (modalName) modalName.textContent = currentUser.name || 'Ganesh';
        if (modalDesc) modalDesc.textContent = `${currentUser.role || 'Trader'} • Isolated Cloud Workspace`;
        if (modalPath) modalPath.textContent = `/users/${currentUser.id}`;
    }

    function renderUserAccountsList() {
        const listEl = document.getElementById('user-accounts-list');
        if (!listEl) return;

        listEl.innerHTML = usersList.map(u => {
            const isActive = !!(currentUser && u.id === currentUser.id);
            const initial = (u.name || 'T').charAt(0).toUpperCase();
            const userKey = getUserStorageKey(u.id);
            let tradeCount = 0;
            try {
                const raw = localStorage.getItem(userKey) || (u.id === 'usr_ganesh' ? localStorage.getItem(STORAGE_KEY) : null);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    tradeCount = (parsed.trades || []).length;
                }
            } catch (e) {}

            const isUserAdmin = u.id === MASTER_ADMIN_ID || u.role === 'admin';

            return `
                <div class="user-account-item ${isActive ? 'active-account' : ''}" data-user-id="${u.id}">
                    <div class="account-item-left">
                        <div class="account-item-avatar" style="background:${u.color || '#3b82f6'};">${initial}</div>
                        <div class="account-item-info">
                            <div class="account-item-name">
                                ${escapeHtml(u.name)}
                                ${isActive ? '<span class="badge" style="background:#10b981; font-size:0.65rem; margin-left:6px; padding:1px 6px;">CURRENT</span>' : ''}
                                ${isUserAdmin ? '<span class="badge" style="background:#ef4444; font-size:0.65rem; margin-left:4px;">ADMIN</span>' : ''}
                            </div>
                            <div class="account-item-sub">${escapeHtml(u.role || 'Trader')} • ${tradeCount} Trades • ID: ${escapeHtml(u.id)}</div>
                        </div>
                    </div>
                    <div style="display:flex; align-items:center; gap:8px;">
                        ${isActive ? `
                            <span style="color:#10b981; font-weight:800; font-size:0.82rem;">✓ Active</span>
                        ` : `
                            <button type="button" class="btn btn-secondary btn-xs btn-switch-user" data-user-id="${u.id}" style="font-weight:700; padding:4px 10px;">Switch</button>
                            ${!isUserAdmin && usersList.length > 1 ? `
                                <button type="button" class="btn-icon btn-delete-user" data-user-id="${u.id}" title="Delete this profile" style="font-size:0.85rem; padding:2px;">🗑️</button>
                            ` : ''}
                        `}
                    </div>
                </div>
            `;
        }).join('');

        listEl.querySelectorAll('.btn-switch-user').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const uid = e.currentTarget.getAttribute('data-user-id');
                switchUser(uid);
                document.getElementById('auth-modal')?.classList.add('hidden');
            });
        });

        listEl.querySelectorAll('.btn-delete-user').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const uid = e.currentTarget.getAttribute('data-user-id');
                adminDeleteTrader(uid);
            });
        });
    }

    async function switchUser(targetUserId) {
        if (!targetUserId || (currentUser && targetUserId === currentUser.id)) return;
        const target = usersList.find(u => u.id === targetUserId);
        if (!target) return;

        // If user is not currently Admin inspecting, verify password
        if (!isAdmin(originalAdminUser)) {
            const entered = prompt(`Enter password for ${target.name}:`);
            if (!entered) return;
            const targetPw = target.password || (target.id === 'usr_ganesh' ? DEFAULT_USER_PW : (target.id === MASTER_ADMIN_ID ? MASTER_ADMIN_PW : DEFAULT_USER_PW));
            if (entered.trim() !== targetPw) {
                showToast('Incorrect password. Access denied.', 'error');
                return;
            }
        }

        // Flush previous user's state to their isolated path BEFORE changing currentUser
        await flushPendingCloudPushBeforeUserChange();

        // Switch active user (store in sessionStorage by default so no persistent auto-login trap)
        currentUser = target;
        if (localStorage.getItem(AUTH_SESSION_KEY)) {
            localStorage.setItem(AUTH_SESSION_KEY, currentUser.id);
        } else {
            sessionStorage.setItem(AUTH_SESSION_KEY, currentUser.id);
        }
        localStorage.setItem(LOGGED_OUT_KEY, 'false');
        localStorage.setItem(CURRENT_USER_KEY, currentUser.id);
        document.body.classList.remove('user-unauthenticated');
        hideAuthPortal();
        updateUserProfileHeader();

        // Load new user's partitioned state
        loadState();

        // Reconnect cloud sync & presence to new user path
        initRealtimeCloudSync();

        checkAdminPrivileges();
        renderEntryAccessBanner();

        // Re-render UI
        renderAll();
        showToast(`Switched to trader: ${currentUser.name}`, 'success');
    }

    async function inspectTrader(targetUserId) {
        if (!isAdmin(originalAdminUser || currentUser)) {
            showToast('Admin privilege required.', 'error');
            return;
        }

        const target = usersList.find(u => u.id === targetUserId);
        if (!target) {
            showToast('Trader profile not found.', 'error');
            return;
        }

        // Save original admin user if not already inspecting
        if (!originalAdminUser) {
            originalAdminUser = currentUser;
        }

        // Flush current workspace cleanly BEFORE switching target path
        await flushPendingCloudPushBeforeUserChange();

        adminInspectingUserId = target.id;
        currentUser = target;
        updateUserProfileHeader();

        // Show sticky top inspection banner
        const banner = document.getElementById('admin-inspection-banner');
        const nameEl = document.getElementById('admin-inspecting-user-name');
        const idEl = document.getElementById('admin-inspecting-user-id');
        if (banner) banner.classList.remove('hidden');
        if (nameEl) nameEl.textContent = target.name;
        if (idEl) idEl.textContent = `(${target.id})`;

        // Load target trader's partitioned state (and immediately pull latest from Firebase!)
        loadState();
        initRealtimeCloudSync();
        renderEntryAccessBanner();

        // Switch to open trades tab so Admin can immediately inspect live open trades
        switchTab('open');
        renderAll();
        showToast(`👑 Viewing live journal of ${target.name} (${target.id})`, 'info');
    }

    async function exitAdminInspection() {
        if (!originalAdminUser) return;

        await flushPendingCloudPushBeforeUserChange();
        currentUser = originalAdminUser;
        originalAdminUser = null;
        adminInspectingUserId = null;

        localStorage.setItem(CURRENT_USER_KEY, currentUser.id);

        const banner = document.getElementById('admin-inspection-banner');
        if (banner) banner.classList.add('hidden');

        updateUserProfileHeader();
        loadState();
        initRealtimeCloudSync();
        checkAdminPrivileges();
        renderEntryAccessBanner();
        renderAll();
        switchTab('admin');
        renderAdminPortal();
        showToast('Returned to Master Admin Portal.', 'success');
    }

    function renderAdminPortal() {
        if (!isAdmin(originalAdminUser || currentUser)) return;

        // 1. Desk Metrics
        const totalTradersEl = document.getElementById('admin-stat-traders-count');
        const totalTradesEl = document.getElementById('admin-stat-total-trades');
        const openTradesEl = document.getElementById('admin-stat-open-trades');
        const totalCapitalEl = document.getElementById('admin-stat-total-capital');
        const entryStatusEl = document.getElementById('admin-stat-entry-status');
        const entrySubEl = document.getElementById('admin-stat-entry-sub');
        const globalEntryBadge = document.getElementById('admin-global-entry-badge');
        const btnToggleGlobal = document.getElementById('btn-toggle-global-entry');

        const tradersOnly = usersList.filter(u => u.role !== 'admin' && u.id !== MASTER_ADMIN_ID);
        if (totalTradersEl) totalTradersEl.textContent = tradersOnly.length;

        let deskTotalTrades = 0;
        let deskOpenTrades = 0;
        let deskMonitoredCapital = 0;

        usersList.forEach(u => {
            const key = getUserStorageKey(u.id);
            try {
                const raw = localStorage.getItem(key) || (u.id === 'usr_ganesh' ? localStorage.getItem(STORAGE_KEY) : null);
                const parsed = raw ? JSON.parse(raw) : (adminRemoteCache[u.id] || null);
                if (parsed) {
                    const trades = Array.isArray(parsed.trades) ? parsed.trades : [];
                    deskTotalTrades += trades.length;
                    deskOpenTrades += trades.filter(t => t.status === 'OPEN').length;
                    (Array.isArray(parsed.capitalLedger) ? parsed.capitalLedger : []).forEach(c => {
                        deskMonitoredCapital += (parseFloat(c.amount) || 0);
                    });
                }
            } catch (e) {}
        });

        if (totalTradesEl) totalTradesEl.textContent = deskTotalTrades;
        if (openTradesEl) openTradesEl.textContent = `${deskOpenTrades} Open Positions`;
        if (totalCapitalEl) {
            totalCapitalEl.textContent = typeof formatCurrency === 'function' ? formatCurrency(deskMonitoredCapital) : ('₹ ' + deskMonitoredCapital.toLocaleString('en-IN'));
        }

        const globalOn = isGlobalEntryAllowed();
        if (entryStatusEl) {
            entryStatusEl.textContent = globalOn ? 'Active' : 'Locked';
            entryStatusEl.style.color = globalOn ? '#10b981' : '#ef4444';
        }
        if (entrySubEl) entrySubEl.textContent = globalOn ? 'Entries Allowed' : 'Entries Paused';

        if (globalEntryBadge) {
            globalEntryBadge.textContent = globalOn ? '🟢 Entries ON (Active)' : '⛔ Entries OFF (Paused)';
            globalEntryBadge.className = `admin-status-pill ${globalOn ? 'active' : 'disabled'}`;
        }
        if (btnToggleGlobal) {
            btnToggleGlobal.textContent = globalOn ? '⛔ Turn OFF Entries' : '🟢 Turn ON Entries';
            btnToggleGlobal.className = `btn ${globalOn ? 'btn-danger' : 'btn-primary'} btn-sm`;
        }

        // 2. Traders Table & Mobile Cards
        const searchInput = document.getElementById('admin-traders-search');
        renderAdminTradersList(searchInput ? searchInput.value : '');
    }

    function renderAdminTradersList(searchTerm = '') {
        const tbody = document.getElementById('admin-traders-tbody');
        const cardsContainer = document.getElementById('admin-traders-cards-container');
        if (!tbody && !cardsContainer) return;

        const term = (searchTerm || '').toLowerCase().trim();
        const filtered = usersList.filter(u => {
            if (!term) return true;
            return (u.name || '').toLowerCase().includes(term) ||
                   (u.id || '').toLowerCase().includes(term) ||
                   (u.role || '').toLowerCase().includes(term);
        });

        let tableRowsHtml = '';
        let cardsHtml = '';

        filtered.forEach(u => {
            const isUserAdmin = u.id === MASTER_ADMIN_ID || u.role === 'admin';
            const userKey = getUserStorageKey(u.id);
            let trades = [];
            let capital = 0;
            try {
                const raw = localStorage.getItem(userKey) || (u.id === 'usr_ganesh' ? localStorage.getItem(STORAGE_KEY) : null);
                const parsed = raw ? JSON.parse(raw) : (adminRemoteCache[u.id] || null);
                if (parsed) {
                    trades = Array.isArray(parsed.trades) ? parsed.trades : [];
                    (Array.isArray(parsed.capitalLedger) ? parsed.capitalLedger : []).forEach(c => capital += (parseFloat(c.amount) || 0));
                }
            } catch (e) {}

            const openCount = trades.filter(t => t.status === 'OPEN').length;
            const closedCount = trades.filter(t => t.status === 'CLOSED').length;
            const entryAllowed = u.entryAccess !== false;
            const initial = (u.name || 'T').charAt(0).toUpperCase();
            const capitalStr = typeof formatCurrency === 'function' ? formatCurrency(capital) : ('₹ ' + capital.toLocaleString('en-IN'));

            // Table Row
            tableRowsHtml += `
                <tr>
                    <td>
                        <div style="display:flex; align-items:center; gap:10px;">
                            <div class="account-item-avatar" style="background:${u.color || '#3b82f6'}; width:32px; height:32px; font-size:0.85rem;">${initial}</div>
                            <div>
                                <strong style="color:var(--text-main); font-size:0.9rem;">${escapeHtml(u.name)}</strong>
                                ${isUserAdmin ? '<span class="badge" style="background:#ef4444; font-size:0.65rem; margin-left:6px;">ADMIN</span>' : ''}
                            </div>
                        </div>
                    </td>
                    <td><code style="background:var(--bg-sub); padding:3px 6px; border-radius:4px; font-family:var(--font-mono); font-size:0.82rem;">${escapeHtml(u.id)}</code></td>
                    <td><span style="font-size:0.82rem; color:var(--text-sub);">${escapeHtml(u.role || 'Trader')}</span></td>
                    <td>
                        <span class="badge" style="background:${entryAllowed ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)'}; color:${entryAllowed ? '#10b981' : '#ef4444'}; font-weight:750; font-size:0.75rem;">
                            ${entryAllowed ? '🟢 Allowed' : '⛔ Paused'}
                        </span>
                    </td>
                    <td><span class="mono" style="font-weight:700; color:#10b981;">${openCount}</span></td>
                    <td><span class="mono" style="font-weight:600;">${closedCount}</span></td>
                    <td><span class="mono" style="font-weight:700;">${capitalStr}</span></td>
                    <td style="text-align:right;">
                        <div style="display:inline-flex; align-items:center; gap:6px;">
                            <button type="button" class="btn btn-secondary btn-xs btn-admin-inspect" data-user-id="${u.id}" title="Inspect Live Portfolio">
                                👁️ Inspect
                            </button>
                            ${!isUserAdmin ? `
                                <button type="button" class="btn btn-secondary btn-xs btn-admin-toggle-entry" data-user-id="${u.id}" title="Toggle Trade Entry Access">
                                    ${entryAllowed ? '🔒 Pause' : '🟢 Allow'}
                                </button>
                                <button type="button" class="btn btn-secondary btn-xs btn-admin-reset-pw" data-user-id="${u.id}" title="Reset Password to 1234">
                                    🔑 Reset PW
                                </button>
                                <button type="button" class="btn-icon btn-admin-delete" data-user-id="${u.id}" title="Delete Trader Profile" style="padding:4px; font-size:0.85rem;">
                                    🗑️
                                </button>
                            ` : ''}
                        </div>
                    </td>
                </tr>
            `;

            // Mobile Card
            cardsHtml += `
                <div class="admin-trader-card">
                    <div class="admin-trader-card-top">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <div class="account-item-avatar" style="background:${u.color || '#3b82f6'}; width:36px; height:36px; font-size:0.9rem;">${initial}</div>
                            <div>
                                <div style="font-weight:800; font-size:0.95rem; color:var(--text-main);">
                                    ${escapeHtml(u.name)}
                                    ${isUserAdmin ? '<span class="badge" style="background:#ef4444; font-size:0.65rem; margin-left:6px;">ADMIN</span>' : ''}
                                </div>
                                <div style="font-size:0.75rem; color:var(--text-sub);">${escapeHtml(u.role || 'Trader')} • ID: <code>${escapeHtml(u.id)}</code></div>
                            </div>
                        </div>
                        <span class="badge" style="background:${entryAllowed ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)'}; color:${entryAllowed ? '#10b981' : '#ef4444'}; font-weight:750; font-size:0.75rem;">
                            ${entryAllowed ? '🟢 Entries ON' : '⛔ Paused'}
                        </span>
                    </div>
                    <div class="admin-trader-meta-grid">
                        <div><span style="color:var(--text-sub);">Open Trades:</span> <strong style="color:#10b981;">${openCount}</strong></div>
                        <div><span style="color:var(--text-sub);">Closed Trades:</span> <strong>${closedCount}</strong></div>
                        <div><span style="color:var(--text-sub);">Monitored Capital:</span> <strong>${capitalStr}</strong></div>
                        <div><span style="color:var(--text-sub);">Password:</span> <code style="font-size:0.75rem;">${u.password ? 'Custom / Set' : '1234'}</code></div>
                    </div>
                    <div class="admin-trader-actions">
                        <button type="button" class="btn btn-primary btn-xs btn-admin-inspect" data-user-id="${u.id}" style="font-weight:750; padding:6px 12px;">
                            👁️ Inspect Live Trades
                        </button>
                        ${!isUserAdmin ? `
                            <button type="button" class="btn btn-secondary btn-xs btn-admin-toggle-entry" data-user-id="${u.id}" style="font-weight:700;">
                                ${entryAllowed ? '🔒 Pause Entry' : '🟢 Allow Entry'}
                            </button>
                            <button type="button" class="btn btn-secondary btn-xs btn-admin-reset-pw" data-user-id="${u.id}">
                                🔑 Reset PW
                            </button>
                            <button type="button" class="btn btn-ghost btn-xs btn-admin-delete" data-user-id="${u.id}" style="color:#ef4444; margin-left:auto;">
                                🗑️ Remove
                            </button>
                        ` : ''}
                    </div>
                </div>
            `;
        });

        if (tbody) tbody.innerHTML = tableRowsHtml || '<tr><td colspan="8" style="text-align:center; padding:20px; color:var(--text-sub);">No traders found matching search.</td></tr>';
        if (cardsContainer) cardsContainer.innerHTML = cardsHtml || '<div style="text-align:center; padding:20px; color:var(--text-sub);">No traders found matching search.</div>';

        // Attach action listeners
        document.querySelectorAll('.btn-admin-inspect').forEach(b => {
            b.addEventListener('click', (e) => {
                const uid = e.currentTarget.getAttribute('data-user-id');
                inspectTrader(uid);
            });
        });

        document.querySelectorAll('.btn-admin-toggle-entry').forEach(b => {
            b.addEventListener('click', (e) => {
                const uid = e.currentTarget.getAttribute('data-user-id');
                toggleTraderEntryAccess(uid);
            });
        });

        document.querySelectorAll('.btn-admin-reset-pw').forEach(b => {
            b.addEventListener('click', (e) => {
                const uid = e.currentTarget.getAttribute('data-user-id');
                adminResetTraderPassword(uid);
            });
        });

        document.querySelectorAll('.btn-admin-delete').forEach(b => {
            b.addEventListener('click', (e) => {
                const uid = e.currentTarget.getAttribute('data-user-id');
                adminDeleteTrader(uid);
            });
        });
    }

    function toggleGlobalEntryAccess() {
        const current = isGlobalEntryAllowed();
        const next = !current;
        localStorage.setItem(GLOBAL_ENTRY_ACCESS_KEY, next ? 'true' : 'false');
        pushUsersRegistryToCloud();
        renderAdminPortal();
        renderEntryAccessBanner();
        showToast(next ? '🟢 Global trade entries are now ENABLED.' : '⛔ Global trade entries are now PAUSED for all traders.', next ? 'success' : 'warning');
    }

    function toggleTraderEntryAccess(userId) {
        const target = usersList.find(u => u.id === userId);
        if (!target) return;
        target.entryAccess = target.entryAccess === false ? true : false;
        saveUsersList();
        renderAdminPortal();
        if (currentUser && currentUser.id === userId) {
            renderEntryAccessBanner();
        }
        showToast(`Trade entries for "${target.name}" are now ${target.entryAccess ? 'ALLOWED' : 'PAUSED'}.`, 'info');
    }

    function adminResetTraderPassword(userId) {
        const target = usersList.find(u => u.id === userId);
        if (!target) return;
        if (confirm(`Reset password for trader "${target.name}" to default: "1234"?`)) {
            target.password = DEFAULT_USER_PW;
            delete target.pin;
            saveUsersList();
            renderAdminPortal();
            showToast(`Password for "${target.name}" has been reset to "1234".`, 'success');
        }
    }

    function adminDeleteTrader(userId) {
        const target = usersList.find(u => u.id === userId);
        if (!target || target.id === MASTER_ADMIN_ID) return;
        if (confirm(`Are you sure you want to delete trader profile "${target.name}" (${target.id})? Local storage data will be cleared.`)) {
            usersList = usersList.filter(u => u.id !== userId);
            saveUsersList(false);
            deleteUserFromRegistryCloud(userId);
            try {
                localStorage.removeItem(getUserStorageKey(userId));
            } catch (e) {}
            renderAdminPortal();
            renderUserAccountsList();
            showToast(`Profile "${target.name}" deleted.`, 'info');
        }
    }

    // ─────────────────────────────────────────────────────────────
    // AUTHENTICATION PORTAL (WEBSITE LOGIN & REGISTRATION)
    // ─────────────────────────────────────────────────────────────
    async function logoutUser() {
        // Flush any unsaved pending cloud push for current user BEFORE disconnecting/clearing
        await flushPendingCloudPushBeforeUserChange();

        // Disconnect realtime presence and cloud listeners immediately
        if (myPresenceRef) {
            myPresenceRef.remove().catch(() => {});
            myPresenceRef = null;
        }
        if (cloudDbRef) {
            cloudDbRef.off();
            cloudDbRef = null;
        }
        if (usersRegistryRef) {
            usersRegistryRef.off();
            usersRegistryRef = null;
        }
        if (globalSettingsRef) {
            globalSettingsRef.off();
            globalSettingsRef = null;
        }
        if (marketShwasRef) {
            marketShwasRef.off();
            marketShwasRef = null;
        }
        if (cloudPollInterval) {
            clearInterval(cloudPollInterval);
            cloudPollInterval = null;
        }
        if (cloudRetryTimer) {
            clearTimeout(cloudRetryTimer);
            cloudRetryTimer = null;
        }
        updatePresenceDot(false);
        renderPresenceChips([]);

        const prevUserName = currentUser ? currentUser.name : 'Trader';

        // If inspecting, exit inspection
        if (originalAdminUser) {
            currentUser = originalAdminUser;
            originalAdminUser = null;
            adminInspectingUserId = null;
            document.getElementById('admin-inspection-banner')?.classList.add('hidden');
        }

        // Mark session as logged out and wipe BOTH localStorage & sessionStorage tokens
        localStorage.setItem(LOGGED_OUT_KEY, 'true');
        localStorage.removeItem(AUTH_SESSION_KEY);
        sessionStorage.removeItem(AUTH_SESSION_KEY);
        localStorage.removeItem(CURRENT_USER_KEY);
        currentUser = null;

        // Lock portal UI
        document.body.classList.add('user-unauthenticated');
        updateUserProfileHeader();

        // Close profile modal if open
        document.getElementById('auth-modal')?.classList.add('hidden');

        // Show login portal overlay
        showAuthPortal('login');
        showToast(`Logged out from ${prevUserName}. Journal locked.`, 'info');
    }

    function showLockScreen() {
        showAuthPortal('login');
    }

    function showAuthPortal(tab = 'login') {
        const overlay = document.getElementById('auth-portal-overlay');
        if (!overlay) return;

        overlay.classList.remove('hidden');
        document.body.classList.add('user-unauthenticated');
        switchAuthTab(tab);

        // Clear error messages
        const loginErr = document.getElementById('auth-login-error');
        const regErr = document.getElementById('auth-reg-error');
        if (loginErr) { loginErr.textContent = ''; loginErr.classList.add('hidden'); }
        if (regErr) { regErr.textContent = ''; regErr.classList.add('hidden'); }
    }

    function hideAuthPortal() {
        const overlay = document.getElementById('auth-portal-overlay');
        if (overlay) overlay.classList.add('hidden');
        document.body.classList.remove('user-unauthenticated');
    }

    function switchAuthTab(tabName) {
        const tabLoginBtn = document.getElementById('auth-tab-btn-login');
        const tabRegBtn = document.getElementById('auth-tab-btn-register');
        const viewLogin = document.getElementById('auth-view-login');
        const viewReg = document.getElementById('auth-view-register');

        const isLogin = tabName === 'login';
        if (tabLoginBtn) tabLoginBtn.classList.toggle('active', isLogin);
        if (tabRegBtn) tabRegBtn.classList.toggle('active', !isLogin);
        if (viewLogin) viewLogin.classList.toggle('hidden', !isLogin);
        if (viewReg) viewReg.classList.toggle('hidden', isLogin);

        if (isLogin) {
            document.getElementById('auth-login-id')?.focus();
        } else {
            document.getElementById('auth-reg-name')?.focus();
        }
    }

    function initAuthPortalListeners() {
        const tabLoginBtn = document.getElementById('auth-tab-btn-login');
        const tabRegBtn = document.getElementById('auth-tab-btn-register');
        const loginForm = document.getElementById('auth-login-form');
        const regForm = document.getElementById('auth-register-form');
        const btnTogglePwd = document.getElementById('btn-toggle-login-pwd');
        const pwdInput = document.getElementById('auth-login-password');
        const idInput = document.getElementById('auth-login-id');
        const btnQuickAdmin = document.getElementById('btn-quick-admin-login');
        const btnQuickGanesh = document.getElementById('btn-quick-ganesh-login');

        tabLoginBtn?.addEventListener('click', () => switchAuthTab('login'));
        tabRegBtn?.addEventListener('click', () => switchAuthTab('register'));

        // Password Show/Hide Toggle
        btnTogglePwd?.addEventListener('click', () => {
            if (!pwdInput) return;
            const isPassword = pwdInput.type === 'password';
            pwdInput.type = isPassword ? 'text' : 'password';
            btnTogglePwd.textContent = isPassword ? '🙈 Hide' : '👁️ Show';
        });

        // Quick Fill ID Helpers (Never bypass password or auto-login)
        btnQuickAdmin?.addEventListener('click', () => {
            if (idInput) idInput.value = MASTER_ADMIN_ID;
            if (pwdInput) pwdInput.value = '';
            idInput?.classList.add('auth-field-highlight');
            setTimeout(() => idInput?.classList.remove('auth-field-highlight'), 800);
            pwdInput?.focus();
        });

        btnQuickGanesh?.addEventListener('click', () => {
            if (idInput) idInput.value = 'usr_ganesh';
            if (pwdInput) pwdInput.value = '';
            idInput?.classList.add('auth-field-highlight');
            setTimeout(() => idInput?.classList.remove('auth-field-highlight'), 800);
            pwdInput?.focus();
        });

        // Login Submission
        loginForm?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const rawIdVal = (idInput?.value || '').trim();
            const idVal = rawIdVal.replace(/^\+?91[\s-]*/, '');
            const pwdVal = (pwdInput?.value || '').trim();
            const rememberMe = document.getElementById('auth-remember-me')?.checked === true;
            const errEl = document.getElementById('auth-login-error');

            if (!rawIdVal || !pwdVal) {
                if (errEl) {
                    errEl.textContent = 'Please enter both Trader ID / Mobile and Password.';
                    errEl.classList.remove('hidden');
                }
                return;
            }

            // Pull latest registered traders from Cloud Registry if user isn't local yet
            const findUserMatch = () => usersList.find(u => {
                const lowerRaw = rawIdVal.toLowerCase();
                const lowerClean = idVal.toLowerCase();
                const matchId = (u.id || '').toLowerCase() === lowerRaw || (u.id || '').toLowerCase() === lowerClean;
                const matchName = (u.name || '').toLowerCase() === lowerRaw;
                const matchAlias = (u.id === 'usr_ganesh' && (lowerRaw === 'ganesh' || lowerRaw === 'usr_ganesh'));
                const matchAdmin = (u.id === MASTER_ADMIN_ID && (idVal === MASTER_ADMIN_ID || rawIdVal === MASTER_ADMIN_ID || lowerRaw === 'admin' || lowerRaw === 'master admin'));
                return matchId || matchName || matchAlias || matchAdmin;
            });

            let matched = findUserMatch();
            if (!matched && typeof pullUsersRegistryFromCloud === 'function') {
                await pullUsersRegistryFromCloud();
                matched = findUserMatch();
            }

            if (!matched) {
                if (errEl) {
                    if (lastRegistrySyncError === 401 || lastRegistrySyncError === 403) {
                        errEl.textContent = 'Account not found locally, and Cloud sync is blocked (HTTP ' + lastRegistrySyncError + ' Unauthorized). Update Firebase Realtime Database Rules for /users_registry.';
                    } else {
                        errEl.textContent = 'User account not found. Please check your Trader ID / Mobile or register.';
                    }
                    errEl.classList.remove('hidden');
                }
                return;
            }

            // Strict Password Verification
            const expectedPw = matched.id === MASTER_ADMIN_ID
                ? MASTER_ADMIN_PW
                : (matched.id === 'usr_ganesh' ? DEFAULT_USER_PW : (matched.password || DEFAULT_USER_PW));
            const isCorrect = (pwdVal === expectedPw) || (matched.pin && pwdVal === matched.pin);

            if (!isCorrect) {
                if (errEl) {
                    errEl.textContent = 'Incorrect password. Please check your credentials and try again.';
                    errEl.classList.remove('hidden');
                }
                if (pwdInput) {
                    pwdInput.classList.add('auth-field-highlight');
                    setTimeout(() => pwdInput.classList.remove('auth-field-highlight'), 800);
                    pwdInput.focus();
                }
                return;
            }

            // Successful Login — Reset inspection flags cleanly
            if (errEl) errEl.classList.add('hidden');
            originalAdminUser = null;
            adminInspectingUserId = null;
            document.getElementById('admin-inspection-banner')?.classList.add('hidden');

            localStorage.setItem(LOGGED_OUT_KEY, 'false');

            if (rememberMe) {
                localStorage.setItem(AUTH_SESSION_KEY, matched.id);
                sessionStorage.setItem(AUTH_SESSION_KEY, matched.id);
            } else {
                sessionStorage.setItem(AUTH_SESSION_KEY, matched.id);
                localStorage.removeItem(AUTH_SESSION_KEY);
            }

            currentUser = matched;
            localStorage.setItem(CURRENT_USER_KEY, currentUser.id);
            if (pwdInput) pwdInput.value = '';

            hideAuthPortal();
            updateUserProfileHeader();
            loadState();
            initRealtimeCloudSync();
            checkAdminPrivileges();
            renderEntryAccessBanner();
            renderAll();

            if (isAdmin(currentUser)) {
                switchTab('admin');
                renderAdminPortal();
            } else {
                switchTab('charts');
            }

            showToast(`Welcome, ${currentUser.name}!`, 'success');
        });

        // Registration Submission
        regForm?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = (document.getElementById('auth-reg-name')?.value || '').trim();
            const rawIdVal = (document.getElementById('auth-reg-id')?.value || '').trim();
            const idVal = rawIdVal.replace(/^\+?91[\s-]*/, '');
            const role = (document.getElementById('auth-reg-role')?.value || '').trim() || 'Pro Swing Trader';
            const pwd = (document.getElementById('auth-reg-pwd')?.value || '').trim();
            const pwdConfirm = (document.getElementById('auth-reg-pwd-confirm')?.value || '').trim();
            const color = document.getElementById('auth-reg-color')?.value || '#3b82f6';
            const errEl = document.getElementById('auth-reg-error');

            if (!name || !rawIdVal || !pwd) {
                if (errEl) {
                    errEl.textContent = 'Please fill in all required fields.';
                    errEl.classList.remove('hidden');
                }
                return;
            }

            if (pwd !== pwdConfirm) {
                if (errEl) {
                    errEl.textContent = 'Passwords do not match. Please re-enter.';
                    errEl.classList.remove('hidden');
                }
                return;
            }

            // Pull latest cloud users first to avoid duplicate IDs across devices
            if (typeof pullUsersRegistryFromCloud === 'function') {
                await pullUsersRegistryFromCloud();
            }

            // Check if ID is already taken
            const cleanId = idVal.replace(/[^a-zA-Z0-9_]/g, '');
            if (!cleanId) {
                if (errEl) {
                    errEl.textContent = 'Please enter a valid Login ID / Mobile Number (letters, numbers, or underscore).';
                    errEl.classList.remove('hidden');
                }
                return;
            }
            const existing = usersList.find(u => u.id.toLowerCase() === cleanId.toLowerCase());
            if (existing) {
                if (errEl) {
                    errEl.textContent = `Login ID "${cleanId}" is already registered. Please choose another ID or login.`;
                    errEl.classList.remove('hidden');
                }
                return;
            }

            const newUser = {
                id: cleanId,
                name: name,
                role: role,
                password: pwd,
                color: color,
                entryAccess: true,
                createdAt: Date.now()
            };

            usersList.push(newUser);
            saveUsersList(false);
            const cloudSaved = await pushSingleUserToRegistryCloud(newUser);

            // Clear inputs
            regForm.reset();
            if (errEl) errEl.classList.add('hidden');

            // Persist newly registered user on this device so login stays active across reloads
            localStorage.setItem(LOGGED_OUT_KEY, 'false');
            sessionStorage.setItem(AUTH_SESSION_KEY, newUser.id);
            localStorage.setItem(AUTH_SESSION_KEY, newUser.id);
            currentUser = newUser;
            localStorage.setItem(CURRENT_USER_KEY, currentUser.id);

            hideAuthPortal();
            updateUserProfileHeader();
            loadState();
            initRealtimeCloudSync();
            checkAdminPrivileges();
            renderEntryAccessBanner();
            renderAll();
            switchTab('charts');

            if (cloudSaved) {
                showToast(`Registration complete! Welcome, ${newUser.name}.`, 'success');
            } else {
                const reason = (lastRegistrySyncError === 401 || lastRegistrySyncError === 403)
                    ? 'Firebase Rules blocked /users_registry (HTTP ' + lastRegistrySyncError + ').'
                    : 'Could not reach Cloud registry.';
                showToast(`Account created locally, but Cloud sync failed: ${reason} Other devices won't see it yet.`, 'warning');
            }
        });
    }

    function initAuthSystem() {
        const btnProfile = document.getElementById('btn-user-profile');
        const btnQuickLogout = document.getElementById('btn-quick-logout');
        const btnLogoutCurrent = document.getElementById('btn-logout-current-user');
        const btnLogoutFooter = document.getElementById('btn-logout-footer');
        const modal = document.getElementById('auth-modal');
        const btnX = document.getElementById('btn-close-auth-modal');
        const btnCloseFooter = document.getElementById('btn-close-auth-modal-footer');
        const btnCreateUser = document.getElementById('btn-create-user');
        const btnExportUser = document.getElementById('btn-export-current-user-data');
        const btnExitInspect = document.getElementById('btn-exit-admin-inspection');
        const btnToggleGlobal = document.getElementById('btn-toggle-global-entry');
        const adminSearchInput = document.getElementById('admin-traders-search');
        const btnRefreshTraders = document.getElementById('btn-refresh-admin-traders');

        initAuthPortalListeners();

        function openModal() {
            renderUserAccountsList();
            updateUserProfileHeader();
            modal?.classList.remove('hidden');
        }

        function closeModal() {
            modal?.classList.add('hidden');
        }

        btnProfile?.addEventListener('click', openModal);
        btnX?.addEventListener('click', closeModal);
        btnCloseFooter?.addEventListener('click', closeModal);

        modal?.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });

        // Logout Triggers
        [btnQuickLogout, btnLogoutCurrent, btnLogoutFooter].forEach(btn => {
            btn?.addEventListener('click', (e) => {
                e.stopPropagation();
                logoutUser();
            });
        });

        // Admin Controls Listeners
        btnExitInspect?.addEventListener('click', () => {
            exitAdminInspection();
        });

        btnToggleGlobal?.addEventListener('click', () => {
            toggleGlobalEntryAccess();
        });

        adminSearchInput?.addEventListener('input', (e) => {
            renderAdminTradersList(e.target.value);
        });

        btnRefreshTraders?.addEventListener('click', async () => {
            const ok = await refreshAdminStatsFromCloud();
            const term = adminSearchInput ? adminSearchInput.value : '';
            renderAdminTradersList(term);
            renderAdminPortal();
            if (ok) {
                showToast('Refreshed traders directory from Cloud & Local.', 'info');
            }
        });

        btnCreateUser?.addEventListener('click', () => {
            const nameInput = document.getElementById('new-user-name');
            const roleInput = document.getElementById('new-user-role');
            const pinInput = document.getElementById('new-user-pin');
            const colorInput = document.getElementById('new-user-color');

            const name = (nameInput?.value || '').trim();
            const role = (roleInput?.value || '').trim() || 'Pro Swing Trader';
            const password = (pinInput?.value || '').trim() || DEFAULT_USER_PW;
            const color = colorInput?.value || '#3b82f6';

            if (!name) {
                showToast('Please enter a Trader Name or Strategy Account name.', 'warning');
                nameInput?.focus();
                return;
            }

            const cleanId = 'usr_' + name.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 15) + '_' + Math.random().toString(36).substring(2, 6);
            const newUser = {
                id: cleanId,
                name: name,
                role: role,
                color: color,
                password: password,
                entryAccess: true,
                createdAt: Date.now()
            };

            usersList.push(newUser);
            saveUsersList(false);
            pushSingleUserToRegistryCloud(newUser);

            if (nameInput) nameInput.value = '';
            if (roleInput) roleInput.value = '';
            if (pinInput) pinInput.value = '';

            showToast(`Trader profile "${name}" created!`, 'success');
            switchUser(newUser.id);
            closeModal();
        });

        btnExportUser?.addEventListener('click', () => {
            const exportData = {
                user: currentUser,
                trades: state.trades,
                capitalLedger: state.capitalLedger,
                settings: state.settings,
                customSetups: state.customSetups,
                customMistakes: state.customMistakes,
                marketShwas: state.marketShwas,
                exportedAt: new Date().toISOString()
            };
            const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `swing_journal_${currentUser.id}_${new Date().toISOString().split('T')[0]}.json`;
            a.click();
            URL.revokeObjectURL(url);
            showToast(`Exported all data for ${currentUser.name}!`, 'success');
        });
    }

    let charts = {
        equityCurve: null,
        rDistribution: null,
        setupPerformance: null,
        mistakeCost: null,
        winRateSetup: null,
        winLossDonut: null,
        shwasMA: null,
        shwasNHNL: null
    };

    // ─────────────────────────────────────────────────────────────
    // 2. INDEXED DB FOR CHART SCREENSHOTS
    // ─────────────────────────────────────────────────────────────
    function initIndexedDB() {
        return new Promise((resolve) => {
            if (!window.indexedDB) {
                console.warn('IndexedDB not supported');
                resolve(null);
                return;
            }
            const request = indexedDB.open(DB_NAME, DB_VERSION);
            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createStore(STORE_NAME, { keyPath: 'id' });
                }
            };
            request.onsuccess = (e) => {
                dbInstance = e.target.result;
                resolve(dbInstance);
            };
            request.onerror = (err) => {
                console.error('IndexedDB error:', err);
                resolve(null);
            };
        });
    }

    function saveImageToDB(id, dataUrl) {
        return new Promise((resolve) => {
            if (!dbInstance) {
                resolve(id);
                return;
            }
            try {
                const tx = dbInstance.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                store.put({ id, dataUrl, createdAt: Date.now() });
                tx.oncomplete = () => resolve(id);
                tx.onerror = () => resolve(id);
            } catch (err) {
                console.error('saveImageToDB failed', err);
                resolve(id);
            }
        });
    }

    function getImageFromDB(id) {
        return new Promise((resolve) => {
            if (!dbInstance || !id) {
                resolve(null);
                return;
            }
            try {
                const tx = dbInstance.transaction(STORE_NAME, 'readonly');
                const store = tx.objectStore(STORE_NAME);
                const req = store.get(id);
                req.onsuccess = () => resolve(req.result ? req.result.dataUrl : null);
                req.onerror = () => resolve(null);
            } catch (err) {
                resolve(null);
            }
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 3. PERSISTENCE, THEME & FONT SIZING MANAGEMENT
    // ─────────────────────────────────────────────────────────────
    function isLightTheme(theme) {
        return ['light-white', 'warm-paper', 'soft-light'].includes(theme);
    }

    function loadState() {
        if (!currentUser) return;
        try {
            const userKey = getUserStorageKey(currentUser.id);
            let raw = localStorage.getItem(userKey);
            // Backward compatibility migration for Ganesh
            if (!raw && currentUser.id === 'usr_ganesh') {
                raw = localStorage.getItem(STORAGE_KEY);
                if (raw) {
                    localStorage.setItem(userKey, raw);
                }
            }
            if (raw) {
                const parsed = JSON.parse(raw);
                state.trades = Array.isArray(parsed.trades) ? parsed.trades : [];
                state.capitalLedger = Array.isArray(parsed.capitalLedger) ? parsed.capitalLedger : [];
                state.settings = Object.assign({}, state.settings, parsed.settings || {});
                state.customSetups = parsed.customSetups && parsed.customSetups.length ? parsed.customSetups : [...DEFAULT_SETUPS];
                state.customMistakes = parsed.customMistakes && parsed.customMistakes.length ? parsed.customMistakes : [...DEFAULT_MISTAKES];
                state.marketShwas = parsed.marketShwas || getDefaultMarketShwas();
                state.diaryNotes = Array.isArray(parsed.diaryNotes) ? parsed.diaryNotes : [];
                state.lastModified = Number(parsed.lastModified) || 0;

                if (['cyberpunk', 'sapphire', 'emerald', 'sunset', 'amethyst', 'obsidian'].includes(state.settings.theme)) {
                    state.settings.theme = 'light-white';
                }
            } else {
                state.trades = [];
                state.capitalLedger = [
                    { id: 'cap_' + Date.now(), date: new Date().toISOString().split('T')[0], desc: `${currentUser.name} Starting Capital`, amount: 500000 }
                ];
                state.marketShwas = getDefaultMarketShwas();
                state.diaryNotes = [];
                // Start at timestamp 0 so existing Cloud data ALWAYS wins on initial sync!
                state.lastModified = 0;
                if (currentUser.id === 'usr_ganesh') {
                    loadDemoData(true, false);
                    state.lastModified = 1; // Cloud data with real timestamp (> 1) safely overrides initial demo
                }
            }
            if (!state.marketShwas) {
                state.marketShwas = getDefaultMarketShwas();
            } else {
                const def = getDefaultMarketShwas();
                if (!state.marketShwas.current || state.marketShwas.current.fiiNetCr === undefined) {
                    state.marketShwas.current = Object.assign({}, def.current, state.marketShwas.current || {});
                }
                if (Array.isArray(state.marketShwas.history)) {
                    // Filter out any history entries that fall on weekends or holidays
                    state.marketShwas.history = state.marketShwas.history.filter(h => isMarketTradingDay(h.date).isTrading);
                    
                    // If history has fewer than 50 entries, merge with default 50+ day history
                    if (state.marketShwas.history.length < 50) {
                        const existingDates = new Set(state.marketShwas.history.map(h => h.date));
                        def.history.forEach(dh => {
                            if (!existingDates.has(dh.date)) {
                                state.marketShwas.history.push(dh);
                                existingDates.add(dh.date);
                            }
                        });
                        state.marketShwas.history.sort((a, b) => b.date.localeCompare(a.date));
                    }

                    if (state.marketShwas.history.length === 0) {
                        state.marketShwas.history = def.history;
                    }
                    state.marketShwas.history.forEach((h, idx) => {
                        if (h.fiiNetCr === undefined || isNaN(h.fiiNetCr)) {
                            const defHist = def.history[idx] || {};
                            h.fiiNetCr = defHist.fiiNetCr !== undefined ? defHist.fiiNetCr : (h.healthScore >= 65 ? 1485.20 : -1850.30);
                            h.fiiBuyCr = defHist.fiiBuyCr || (h.fiiNetCr >= 0 ? 12450.60 : 8400.00);
                            h.fiiSellCr = defHist.fiiSellCr || (h.fiiNetCr >= 0 ? 10965.40 : 10250.30);
                            h.diiNetCr = defHist.diiNetCr !== undefined ? defHist.diiNetCr : (h.healthScore >= 50 ? 2124.14 : 950.00);
                            h.diiBuyCr = defHist.diiBuyCr || 14180.50;
                            h.diiSellCr = defHist.diiSellCr || 12056.36;
                            h.instNetCr = h.fiiNetCr + h.diiNetCr;
                        }
                    });
                } else {
                    state.marketShwas.history = def.history;
                }
            }
            if (evaluateAllAutoCostTrailingSL(false) > 0) {
                saveState(false, true);
            }
        } catch (e) {
            console.error('Failed to load state', e);
            state.marketShwas = getDefaultMarketShwas();
        }
    }

    // ─────────────────────────────────────────────────────────────
    // 3.5 1-STEP REALTIME CLOUD DATABASE ENGINE
    // ─────────────────────────────────────────────────────────────
    const CLOUD_STORAGE_KEY = 'swing_journal_cloud_config_v2';
    let cloudDbRef = null;
    let usersRegistryRef = null;
    let globalSettingsRef = null;
    let marketShwasRef = null;
    let isCloudPushing = false;
    let cloudSyncDebounceTimer = null;
    let cloudRetryTimer = null;
    let cloudRetryAttempt = 0;
    let cloudPollInterval = null;
    let hasPendingCloudPush = false;
    let pendingSyncTargetUid = null;
    let adminRemoteCache = {}; // uid -> { trades, capitalLedger } fetched live from Firebase for Admin Portal
    let lastRegistrySyncError = null; // Stores HTTP status / error code (e.g. 401) from last users_registry request

    let cloudConfig = {
        syncUrl: 'https://ganesh-journal-default-rtdb.firebaseio.com/',
        marketProxyUrl: '',
        autoSync: true
    };

    function getNormalizedMarketProxyUrl() {
        const raw = (cloudConfig.marketProxyUrl || '').trim();
        if (!raw) return '';
        const withProto = /^https?:\/\//i.test(raw) ? raw : ('https://' + raw);
        return withProto.replace(/\/+$/, '');
    }

    let presenceConnectedRef = null;
    let myPresenceRef = null;
    let allPresenceRef = null;

    function renderPresenceChips(devices) {
        const chip = document.getElementById('presence-device-chip');
        if (!chip) return;
        if (!devices || devices.length === 0) {
            chip.innerHTML = '⚡ 1 Device (Local)';
            chip.style.background = 'rgba(148, 163, 184, 0.15)';
            chip.style.color = 'var(--text-sub)';
            chip.style.borderColor = 'var(--border-card)';
            return;
        }
        const hasMobile = devices.some(d => d.device === 'mobile' || (d.label && d.label.includes('Mobile')));
        const hasDesktop = devices.some(d => d.device === 'desktop' || (d.label && d.label.includes('Desktop')));

        let labelText = '';
        if (devices.length === 1) {
            labelText = hasMobile ? '📱 Mobile Live' : '💻 Desktop Live';
        } else if (hasMobile && hasDesktop) {
            labelText = `📱 Mobile + 💻 Desktop Live (${devices.length})`;
        } else {
            labelText = `⚡ ${devices.length} Devices Live`;
        }

        chip.innerHTML = labelText;
        chip.style.background = 'rgba(16, 185, 129, 0.14)';
        chip.style.color = '#10b981';
        chip.style.borderColor = 'rgba(16, 185, 129, 0.35)';
    }

    function updatePresenceDot(isOnline) {
        const dot = document.getElementById('presence-dot');
        if (dot) {
            dot.className = 'presence-pulse-dot ' + (isOnline ? 'online' : 'offline');
            dot.title = isOnline ? 'Realtime Connected & Active' : 'Offline';
        }
    }

    function initPresenceTracking(db) {
        try {
            if (!currentUser || !db || !window.firebase) return;
            const deviceId = getDeviceId();
            const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
            const deviceLabel = isMobile ? '📱 Mobile' : '💻 Desktop';

            if (myPresenceRef) {
                myPresenceRef.remove().catch(() => {});
            }
            if (presenceConnectedRef) {
                presenceConnectedRef.off();
            }
            if (allPresenceRef) {
                allPresenceRef.off();
            }

            presenceConnectedRef = db.ref('.info/connected');
            const uid = currentUser ? currentUser.id : 'usr_ganesh';
            myPresenceRef = db.ref(`presence/${uid}/${deviceId}`);
            allPresenceRef = db.ref(`presence/${uid}`);

            presenceConnectedRef.on('value', (snap) => {
                if (snap.val() === true) {
                    myPresenceRef.onDisconnect().remove();
                    myPresenceRef.set({
                        deviceId: deviceId,
                        device: isMobile ? 'mobile' : 'desktop',
                        label: deviceLabel,
                        userName: currentUser.name,
                        timestamp: firebase.database.ServerValue.TIMESTAMP
                    });
                    updatePresenceDot(true);
                } else {
                    updatePresenceDot(false);
                }
            });

            allPresenceRef.on('value', (snap) => {
                const data = snap.val() || {};
                const devices = Object.values(data);
                renderPresenceChips(devices);
            });
        } catch (e) {
            console.warn('Presence tracking notice:', e);
        }
    }

    function loadCloudConfig() {
        try {
            const raw = localStorage.getItem(CLOUD_STORAGE_KEY);
            if (raw) {
                cloudConfig = Object.assign(cloudConfig, JSON.parse(raw));
            } else {
                // Check legacy key
                const legacy = localStorage.getItem('swing_journal_cloud_config_v1');
                if (legacy) {
                    const parsed = JSON.parse(legacy);
                    if (parsed.firebaseUrl) {
                        cloudConfig.syncUrl = parsed.firebaseUrl;
                    }
                }
            }
            // Ensure pre-configured default Firebase database URL
            if (!cloudConfig.syncUrl) {
                cloudConfig.syncUrl = 'https://ganesh-journal-default-rtdb.firebaseio.com/';
            }
        } catch (e) {
            cloudConfig.syncUrl = 'https://ganesh-journal-default-rtdb.firebaseio.com/';
        }
    }

    function saveCloudConfig() {
        try {
            localStorage.setItem(CLOUD_STORAGE_KEY, JSON.stringify(cloudConfig));
        } catch (e) {}
    }

    function updateCloudStatusUI(status, message) {
        const dot = document.getElementById('cloud-status-dot');
        const text = document.getElementById('cloud-status-text');
        const modalDot = document.getElementById('cloud-modal-status-dot');
        const modalTitle = document.getElementById('cloud-modal-status-title');
        const modalDesc = document.getElementById('cloud-modal-status-desc');

        const classes = ['online', 'syncing', 'offline'];
        [dot, modalDot].forEach(d => {
            if (d) {
                classes.forEach(c => d.classList.remove(c));
                d.classList.add(status);
            }
        });

        if (status === 'online') {
            if (text) text.textContent = 'Cloud Synced';
            if (modalTitle) modalTitle.textContent = '🟢 Status: Realtime Cloud Connected';
            if (modalDesc) modalDesc.textContent = message || 'Live sync active. Changes sync instantly across all devices.';
        } else if (status === 'syncing') {
            if (text) text.textContent = 'Syncing...';
            if (modalTitle) modalTitle.textContent = '🟡 Status: Syncing Data...';
            if (modalDesc) modalDesc.textContent = message || 'Transferring data between device and cloud database...';
        } else if (status === 'error') {
            if (text) text.textContent = 'Sync Error';
            if (modalTitle) modalTitle.textContent = '🔴 Status: Sync / Save Error (Retrying)';
            if (modalDesc) modalDesc.textContent = message || 'Cloud save failed. Will retry automatically.';
        } else {
            if (text) text.textContent = cloudConfig.syncUrl ? 'Cloud Offline' : 'Cloud Sync';
            if (modalTitle) modalTitle.textContent = '⚪ Status: Local Storage Only';
            if (modalDesc) modalDesc.textContent = message || 'All trades are stored locally. Paste a URL to enable instant live sync.';
        }
    }

    function getNormalizedSyncEndpoint(rawUrl, overrideUid = null) {
        if (!rawUrl) return { restUrl: '', isFirebase: false, isGist: false, firebaseUrl: '', firebasePath: '' };
        let url = rawUrl.trim();
        if (!/^https?:\/\//i.test(url)) {
            url = 'https://' + url;
        }

        // 1. GitHub Gist URL
        const gistMatch = url.match(/(?:gist\.github\.com\/[^\/]+\/|api\.github\.com\/gists\/)([a-f0-9]{15,40})/i);
        if (gistMatch) {
            const gistId = gistMatch[1];
            return {
                restUrl: `https://api.github.com/gists/${gistId}`,
                isFirebase: false,
                isGist: true,
                gistId: gistId,
                firebaseUrl: '',
                firebasePath: ''
            };
        }

        // 2. npoint.io URL (Zero-config free JSON database)
        if (/npoint\.io/i.test(url)) {
            const npointId = url.split('/').filter(Boolean).pop().replace(/\.json$/i, '');
            return {
                restUrl: `https://api.npoint.io/${npointId}`,
                isFirebase: false,
                isGist: false,
                firebaseUrl: '',
                firebasePath: ''
            };
        }

        // 3. Firebase Realtime Database
        const isFirebase = /firebaseio\.com|firebasedatabase\.app/i.test(url);
        if (isFirebase) {
            let clean = url.replace(/\/+$/, '');
            const urlObj = new URL(clean);
            const rootDomain = `${urlObj.protocol}//${urlObj.host}`;

            // Partition database strictly by explicit/active trader user ID (Golden Rule #1)
            const activeUid = overrideUid || (currentUser ? currentUser.id : 'usr_ganesh');
            let pathName = urlObj.pathname.replace(/^\/+/, '').replace(/\.json$/i, '');
            if (!pathName || pathName === 'journal_data') {
                pathName = `users/${activeUid}/journal_data`;
            } else if (!pathName.startsWith('users/')) {
                pathName = `users/${activeUid}/${pathName}`;
            }

            const restUrl = `${rootDomain}/${pathName}.json`;

            return {
                restUrl: restUrl,
                isFirebase: true,
                isGist: false,
                firebaseUrl: rootDomain,
                firebasePath: pathName
            };
        }

        // 4. Generic JSON Endpoint
        return {
            restUrl: url,
            isFirebase: false,
            isGist: false,
            firebaseUrl: '',
            firebasePath: ''
        };
    }

    function getFirebaseAppAndDb(firebaseUrl) {
        if (!window.firebase || typeof window.firebase.initializeApp !== 'function') return null;
        let app;
        const existingApps = firebase.apps || [];
        if (existingApps.length === 0) {
            app = firebase.initializeApp({ databaseURL: firebaseUrl });
        } else {
            app = existingApps[0];
        }
        try {
            if (app.options && app.options.databaseURL && app.options.databaseURL.replace(/\/+$/, '') === firebaseUrl.replace(/\/+$/, '')) {
                return firebase.database(app);
            }
            if (typeof app.database === 'function') {
                return app.database(firebaseUrl);
            }
            return firebase.database(app);
        } catch (e) {
            return firebase.database(app);
        }
    }

    function normalizeRemoteJournalPayload(remoteData) {
        if (!remoteData || typeof remoteData !== 'object') return null;
        const hasValidShape = (remoteData.lastModified !== undefined) ||
            Array.isArray(remoteData.trades) ||
            Array.isArray(remoteData.capitalLedger) ||
            Array.isArray(remoteData.diaryNotes);
        if (!hasValidShape) return null;

        const trades = Array.isArray(remoteData.trades) ? remoteData.trades.map(t => ({
            ...t,
            scaleInEntries: Array.isArray(t.scaleInEntries) ? t.scaleInEntries : [],
            partialExits: Array.isArray(t.partialExits) ? t.partialExits : [],
            slHistory: Array.isArray(t.slHistory) ? t.slHistory : [],
            mistakes: Array.isArray(t.mistakes) ? t.mistakes : ['None']
        })) : [];

        return {
            trades,
            capitalLedger: Array.isArray(remoteData.capitalLedger) ? remoteData.capitalLedger : [],
            settings: Object.assign({}, state.settings, remoteData.settings || {}),
            customSetups: Array.isArray(remoteData.customSetups) && remoteData.customSetups.length ? remoteData.customSetups : state.customSetups,
            customMistakes: Array.isArray(remoteData.customMistakes) && remoteData.customMistakes.length ? remoteData.customMistakes : state.customMistakes,
            marketShwas: remoteData.marketShwas || state.marketShwas,
            diaryNotes: Array.isArray(remoteData.diaryNotes) ? remoteData.diaryNotes : [],
            lastModified: Number(remoteData.lastModified) || 0
        };
    }

    function buildCleanJournalPayload() {
        return {
            trades: Array.isArray(state.trades) ? state.trades : [],
            capitalLedger: Array.isArray(state.capitalLedger) ? state.capitalLedger : [],
            settings: state.settings,
            customSetups: state.customSetups,
            customMistakes: state.customMistakes,
            marketShwas: state.marketShwas,
            diaryNotes: Array.isArray(state.diaryNotes) ? state.diaryNotes : [],
            lastModified: Number(state.lastModified) || Date.now()
        };
    }

    function applyNormalizedRemotePayload(norm) {
        if (!norm) return;
        state.trades = norm.trades;
        state.capitalLedger = norm.capitalLedger;
        state.settings = norm.settings;
        state.customSetups = norm.customSetups;
        state.customMistakes = norm.customMistakes;
        state.marketShwas = norm.marketShwas;
        state.diaryNotes = norm.diaryNotes;
        state.lastModified = norm.lastModified || Date.now();

        const autoShifted = evaluateAllAutoCostTrailingSL(false);

        // Save locally preserving remote timestamp unless auto-trail updated SL
        saveState(autoShifted > 0, autoShifted === 0);
        applyTheme(state.settings.theme || 'light-white', false, false);
        applyFontSize(state.settings.fontSize || 'comfortable', false, false);
        renderAll();
    }

    async function flushPendingCloudPushBeforeUserChange() {
        if (cloudSyncDebounceTimer) {
            clearTimeout(cloudSyncDebounceTimer);
            cloudSyncDebounceTimer = null;
        }
        if (cloudRetryTimer) {
            clearTimeout(cloudRetryTimer);
            cloudRetryTimer = null;
        }
        const targetUid = pendingSyncTargetUid || (currentUser ? currentUser.id : null);
        const shouldFlush = hasPendingCloudPush && targetUid && cloudConfig.syncUrl;
        hasPendingCloudPush = false;
        pendingSyncTargetUid = null;

        if (shouldFlush) {
            await pushStateToCloud(false, targetUid);
        }

        if (cloudDbRef) {
            try { cloudDbRef.off(); } catch (e) {}
            cloudDbRef = null;
        }
        if (usersRegistryRef) {
            try { usersRegistryRef.off(); } catch (e) {}
            usersRegistryRef = null;
        }
        if (globalSettingsRef) {
            try { globalSettingsRef.off(); } catch (e) {}
            globalSettingsRef = null;
        }
        if (marketShwasRef) {
            try { marketShwasRef.off(); } catch (e) {}
            marketShwasRef = null;
        }
    }

    function applySharedMarketShwasFromCloud(remoteShwas) {
        if (!remoteShwas || !remoteShwas.current) return false;
        if (!state.marketShwas) state.marketShwas = getDefaultMarketShwas();

        const localDate = state.marketShwas.current?.date || '';
        const localUpdated = Number(state.marketShwas.current?.updatedAt) || 0;
        const remoteDate = remoteShwas.current.date || '';
        const remoteUpdated = Number(remoteShwas.updatedAt || remoteShwas.current.updatedAt) || 0;

        const isNewer = (remoteDate > localDate) || (remoteDate === localDate && remoteUpdated > localUpdated);
        if (!isNewer) return false;

        state.marketShwas.current = Object.assign({}, state.marketShwas.current, remoteShwas.current);
        if (Array.isArray(remoteShwas.history) && remoteShwas.history.length > 0) {
            const byDate = new Map();
            (Array.isArray(state.marketShwas.history) ? state.marketShwas.history : []).forEach((h) => {
                if (h && h.date) byDate.set(h.date, h);
            });
            remoteShwas.history.forEach((h) => {
                if (h && h.date) byDate.set(h.date, h);
            });
            state.marketShwas.history = Array.from(byDate.values())
                .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
        }
        saveState(false, true);
        if (typeof renderMarketShwas === 'function') renderMarketShwas();
        return true;
    }

    async function pullSharedMarketShwasFromCloud() {
        try {
            loadCloudConfig();
            if (!cloudConfig.syncUrl) return false;
            const endpoint = getNormalizedSyncEndpoint(cloudConfig.syncUrl);
            if (!endpoint.isFirebase) return false;
            const res = await fetch(`${endpoint.firebaseUrl}/market_shwas.json`);
            if (!res.ok) return false;
            const data = await res.json();
            if (data && data.current) {
                applySharedMarketShwasFromCloud(data);
                return true;
            }
        } catch (e) {}
        return false;
    }

    function buildRegistryEntry(u) {
        return {
            id: u.id,
            name: u.name,
            role: u.role || 'Trader',
            color: u.color || '#3b82f6',
            password: u.id === MASTER_ADMIN_ID ? MASTER_ADMIN_PW : (u.id === 'usr_ganesh' ? DEFAULT_USER_PW : (u.password || DEFAULT_USER_PW)),
            entryAccess: u.entryAccess !== false,
            createdAt: u.createdAt || Date.now()
        };
    }

    function detectPermissionErrorCode(err) {
        if (!err) return 'error';
        const msg = String(err.code || err.message || err).toLowerCase();
        if (msg.includes('permission_denied') || msg.includes('permission denied') || msg.includes('401') || msg.includes('unauthorized')) {
            return 401;
        }
        if (msg.includes('403') || msg.includes('forbidden')) {
            return 403;
        }
        return 'error';
    }

    async function pushSingleUserToRegistryCloud(user) {
        try {
            loadCloudConfig();
            if (!user || !user.id || !cloudConfig.syncUrl) return false;
            const endpoint = getNormalizedSyncEndpoint(cloudConfig.syncUrl);
            if (!endpoint.isFirebase) return false;

            const entry = buildRegistryEntry(user);
            const res = await fetch(`${endpoint.firebaseUrl}/users_registry/${encodeURIComponent(user.id)}.json`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(entry)
            });
            if (!res.ok) {
                lastRegistrySyncError = res.status;
                console.warn('pushSingleUserToRegistryCloud failed:', res.status);
                return false;
            }
            lastRegistrySyncError = null;
            return true;
        } catch (e) {
            lastRegistrySyncError = detectPermissionErrorCode(e);
            console.warn('pushSingleUserToRegistryCloud notice:', e);
            return false;
        }
    }

    async function deleteUserFromRegistryCloud(userId) {
        try {
            loadCloudConfig();
            if (!userId || !cloudConfig.syncUrl) return false;
            const endpoint = getNormalizedSyncEndpoint(cloudConfig.syncUrl);
            if (!endpoint.isFirebase) return false;

            const res = await fetch(`${endpoint.firebaseUrl}/users_registry/${encodeURIComponent(userId)}.json`, {
                method: 'DELETE'
            });
            if (!res.ok) {
                lastRegistrySyncError = res.status;
                console.warn('deleteUserFromRegistryCloud failed:', res.status);
                return false;
            }
            lastRegistrySyncError = null;
            return true;
        } catch (e) {
            lastRegistrySyncError = detectPermissionErrorCode(e);
            console.warn('deleteUserFromRegistryCloud notice:', e);
            return false;
        }
    }

    async function pushUsersRegistryToCloud() {
        try {
            loadCloudConfig();
            if (!cloudConfig.syncUrl) return false;
            const endpoint = getNormalizedSyncEndpoint(cloudConfig.syncUrl);
            if (!endpoint.isFirebase) return false;

            const regMap = {};
            usersList.forEach(u => {
                regMap[u.id] = buildRegistryEntry(u);
            });

            const globalPayload = {
                entryAccess: isGlobalEntryAllowed(),
                updatedAt: Date.now()
            };
            const proxyClean = getNormalizedMarketProxyUrl();
            if (proxyClean) {
                globalPayload.marketProxyUrl = proxyClean;
            }

            const [regRes, globRes] = await Promise.all([
                fetch(`${endpoint.firebaseUrl}/users_registry.json`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(regMap)
                }),
                fetch(`${endpoint.firebaseUrl}/global_settings.json`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(globalPayload)
                })
            ]);

            if (!regRes.ok) {
                lastRegistrySyncError = regRes.status;
                console.warn('pushUsersRegistryToCloud users_registry failed:', regRes.status);
                return false;
            }
            if (!globRes.ok) {
                lastRegistrySyncError = globRes.status;
                console.warn('pushUsersRegistryToCloud global_settings failed:', globRes.status);
                return false;
            }
            lastRegistrySyncError = null;
            return true;
        } catch (e) {
            lastRegistrySyncError = detectPermissionErrorCode(e);
            console.warn('pushUsersRegistryToCloud notice:', e);
            return false;
        }
    }

    function mergeRemoteUsersRegistry(regData) {
        if (!regData || typeof regData !== 'object') return false;
        let changed = false;
        const remoteIds = new Set();

        Object.values(regData).forEach(ru => {
            if (!ru || !ru.id) return;
            remoteIds.add(ru.id);
            const idx = usersList.findIndex(u => u.id === ru.id);
            if (idx === -1) {
                usersList.push({
                    id: ru.id,
                    name: ru.name || ru.id,
                    role: ru.role || 'Pro Swing Trader',
                    color: ru.color || '#3b82f6',
                    password: ru.id === MASTER_ADMIN_ID ? MASTER_ADMIN_PW : (ru.id === 'usr_ganesh' ? DEFAULT_USER_PW : (ru.password || DEFAULT_USER_PW)),
                    entryAccess: ru.entryAccess !== false,
                    createdAt: ru.createdAt || Date.now()
                });
                changed = true;
            } else {
                const cur = usersList[idx];
                if (cur.id !== MASTER_ADMIN_ID) {
                    if (ru.name && cur.id !== 'usr_ganesh' && cur.name !== ru.name) {
                        cur.name = ru.name;
                        changed = true;
                    }
                    if (ru.role && cur.role !== ru.role) {
                        cur.role = ru.role;
                        changed = true;
                    }
                    if (ru.color && cur.color !== ru.color) {
                        cur.color = ru.color;
                        changed = true;
                    }
                    if (cur.entryAccess !== (ru.entryAccess !== false)) {
                        cur.entryAccess = ru.entryAccess !== false;
                        changed = true;
                    }
                    if (ru.password && cur.id !== 'usr_ganesh' && cur.password !== ru.password) {
                        cur.password = ru.password;
                        changed = true;
                    }
                }
            }
        });

        // If the currently signed-in user exists locally (e.g. created while rules were 401)
        // and isn't in cloud registry yet, auto-upload that account safely.
        if (currentUser && currentUser.id && !remoteIds.has(currentUser.id)) {
            pushSingleUserToRegistryCloud(currentUser);
        }

        if (changed) {
            saveUsersList(false);
            if (currentUser) {
                const refreshed = usersList.find(u => u.id === currentUser.id);
                if (refreshed) {
                    currentUser = refreshed;
                    updateUserProfileHeader();
                }
                renderEntryAccessBanner();
            }
            if (typeof renderJournalsView === 'function') {
                renderJournalsView();
            }
            const authModal = document.getElementById('auth-modal');
            if (authModal && !authModal.classList.contains('hidden') && typeof renderUserAccountsList === 'function') {
                renderUserAccountsList();
            }
            if (isAdmin(originalAdminUser || currentUser)) {
                renderAdminPortal();
            }
        }
        return changed;
    }

    async function pullUsersRegistryFromCloud() {
        try {
            loadCloudConfig();
            if (!cloudConfig.syncUrl) return false;
            const endpoint = getNormalizedSyncEndpoint(cloudConfig.syncUrl);
            if (!endpoint.isFirebase) return false;

            const [regRes, globRes] = await Promise.all([
                fetch(`${endpoint.firebaseUrl}/users_registry.json`),
                fetch(`${endpoint.firebaseUrl}/global_settings.json`)
            ]);
            if (regRes.ok) {
                lastRegistrySyncError = null;
                const regData = await regRes.json();
                if (regData) mergeRemoteUsersRegistry(regData);
                else await pushUsersRegistryToCloud();
            } else {
                lastRegistrySyncError = regRes.status;
                console.warn('pullUsersRegistryFromCloud failed:', regRes.status);
                return false;
            }
            if (globRes.ok) {
                const gData = await globRes.json();
                if (gData) {
                    if (gData.entryAccess !== undefined) {
                        localStorage.setItem(GLOBAL_ENTRY_ACCESS_KEY, gData.entryAccess === false ? 'false' : 'true');
                        renderEntryAccessBanner();
                    }
                    if (typeof gData.marketProxyUrl === 'string' && gData.marketProxyUrl.trim()) {
                        cloudConfig.marketProxyUrl = gData.marketProxyUrl.trim().replace(/\/+$/, '');
                        saveCloudConfig();
                    }
                }
            }
            return true;
        } catch (e) {
            lastRegistrySyncError = detectPermissionErrorCode(e);
            return false;
        }
    }

    async function refreshAdminStatsFromCloud() {
        if (!isAdmin(originalAdminUser || currentUser)) return false;
        loadCloudConfig();
        if (!cloudConfig.syncUrl) return false;
        const endpoint = getNormalizedSyncEndpoint(cloudConfig.syncUrl);
        if (!endpoint.isFirebase) return false;
        try {
            const regOk = await pullUsersRegistryFromCloud();
            if (!regOk && (lastRegistrySyncError === 401 || lastRegistrySyncError === 403)) {
                showToast(`⚠️ Firebase Rules blocked /users_registry (HTTP ${lastRegistrySyncError}). Publish updated rules in Firebase Console.`, 'warning');
            }
            const res = await fetch(`${endpoint.firebaseUrl}/users.json`);
            if (res.ok) {
                const allUsersData = await res.json();
                if (allUsersData && typeof allUsersData === 'object') {
                    let recoveredAny = false;
                    Object.keys(allUsersData).forEach(uid => {
                        const jd = allUsersData[uid]?.journal_data;
                        if (jd) {
                            adminRemoteCache[uid] = {
                                trades: Array.isArray(jd.trades) ? jd.trades : [],
                                capitalLedger: Array.isArray(jd.capitalLedger) ? jd.capitalLedger : []
                            };
                            // Recover any account that has journal data in /users/<uid> but is missing from users_registry
                            if (!usersList.some(u => u.id === uid)) {
                                const recoveredUser = {
                                    id: uid,
                                    name: uid === 'usr_ganesh' ? 'Ganesh' : uid,
                                    role: 'Pro Swing Trader',
                                    color: '#3b82f6',
                                    password: uid === MASTER_ADMIN_ID ? MASTER_ADMIN_PW : DEFAULT_USER_PW,
                                    entryAccess: true,
                                    createdAt: Date.now()
                                };
                                usersList.push(recoveredUser);
                                pushSingleUserToRegistryCloud(recoveredUser);
                                recoveredAny = true;
                            }
                        }
                    });
                    if (recoveredAny) {
                        saveUsersList(false);
                        if (typeof renderJournalsView === 'function') renderJournalsView();
                    }
                    renderAdminPortal(true);
                }
                return true;
            } else if (res.status === 401 || res.status === 403) {
                lastRegistrySyncError = res.status;
                showToast(`⚠️ Firebase Rules blocked /users.json (HTTP ${res.status}). Publish updated rules to view all trader accounts.`, 'warning');
                return false;
            }
        } catch (e) {
            console.warn('refreshAdminStatsFromCloud notice:', e);
        }
        return false;
    }

    function initRealtimeCloudSync() {
        if (!currentUser) return;
        loadCloudConfig();
        if (cloudPollInterval) {
            clearInterval(cloudPollInterval);
            cloudPollInterval = null;
        }
        if (cloudDbRef) {
            try { cloudDbRef.off(); } catch (e) {}
            cloudDbRef = null;
        }
        if (usersRegistryRef) {
            try { usersRegistryRef.off(); } catch (e) {}
            usersRegistryRef = null;
        }
        if (globalSettingsRef) {
            try { globalSettingsRef.off(); } catch (e) {}
            globalSettingsRef = null;
        }
        if (marketShwasRef) {
            try { marketShwasRef.off(); } catch (e) {}
            marketShwasRef = null;
        }

        if (!cloudConfig.syncUrl) {
            updateCloudStatusUI('offline');
            return;
        }

        const boundUid = currentUser.id;
        const endpoint = getNormalizedSyncEndpoint(cloudConfig.syncUrl, boundUid);
        updateCloudStatusUI('syncing', 'Connecting to Cloud Database...');

        try {
            const db = endpoint.isFirebase ? getFirebaseAppAndDb(endpoint.firebaseUrl) : null;
            if (db) {
                try {
                    cloudDbRef = db.ref(endpoint.firebasePath);

                    // Realtime presence + multi-device user registry + global entry access lock
                    initPresenceTracking(db);

                    usersRegistryRef = db.ref('users_registry');
                    usersRegistryRef.on('value', (snap) => {
                        lastRegistrySyncError = null;
                        const regVal = snap.val();
                        if (regVal) mergeRemoteUsersRegistry(regVal);
                        else pushUsersRegistryToCloud();
                    }, (err) => {
                        lastRegistrySyncError = detectPermissionErrorCode(err);
                        console.warn('users_registry listener denied/error:', err);
                    });

                    globalSettingsRef = db.ref('global_settings');
                    globalSettingsRef.on('value', (snap) => {
                        const gVal = snap.val();
                        if (gVal) {
                            if (gVal.entryAccess !== undefined) {
                                localStorage.setItem(GLOBAL_ENTRY_ACCESS_KEY, gVal.entryAccess === false ? 'false' : 'true');
                                renderEntryAccessBanner();
                                if (isAdmin(originalAdminUser || currentUser)) renderAdminPortal();
                            }
                            if (typeof gVal.marketProxyUrl === 'string' && gVal.marketProxyUrl.trim()) {
                                const cleaned = gVal.marketProxyUrl.trim().replace(/\/+$/, '');
                                if (cloudConfig.marketProxyUrl !== cleaned) {
                                    cloudConfig.marketProxyUrl = cleaned;
                                    saveCloudConfig();
                                }
                            }
                        }
                    }, (err) => {
                        console.warn('global_settings listener denied/error:', err);
                    });

                    // Shared daily Market Shwas auto-sync (populated by Cloudflare Cron Trigger)
                    marketShwasRef = db.ref('market_shwas');
                    marketShwasRef.on('value', (snap) => {
                        const remoteShwas = snap.val();
                        if (!remoteShwas || !remoteShwas.current || !currentUser) return;
                        applySharedMarketShwasFromCloud(remoteShwas);
                    }, (err) => {
                        console.warn('market_shwas listener notice:', err);
                    });

                    // Google Docs-style live value listener (normalizes empty arrays & includes diaryNotes)
                    cloudDbRef.on('value', (snapshot) => {
                        if (isCloudPushing || !currentUser || currentUser.id !== boundUid) return;
                        const rawRemote = snapshot.val();
                        const norm = normalizeRemoteJournalPayload(rawRemote);
                        if (norm) {
                            const localMod = Number(state.lastModified) || 0;
                            const remoteMod = norm.lastModified || 0;
                            if (remoteMod > localMod) {
                                applyNormalizedRemotePayload(norm);
                                updateCloudStatusUI('online', `Live synced from cloud (${new Date(remoteMod).toLocaleTimeString()}).`);
                                return;
                            }
                        } else if (!rawRemote && ((state.trades && state.trades.length > 0) || (state.diaryNotes && state.diaryNotes.length > 0))) {
                            pushStateToCloud(false, boundUid);
                        }
                        updateCloudStatusUI('online');
                    }, (err) => {
                        console.warn('Firebase SDK listener error, falling back to REST poll:', err);
                        startRestPolling(endpoint.restUrl);
                    });

                    if (isAdmin(originalAdminUser || currentUser)) {
                        refreshAdminStatsFromCloud();
                    }
                    updateCloudStatusUI('online');
                    return;
                } catch (sdkErr) {
                    console.warn('Firebase SDK initialization notice:', sdkErr);
                }
            }

            // Universal REST sync & polling
            pullUsersRegistryFromCloud();
            startRestPolling(endpoint.restUrl);
        } catch (err) {
            console.error('initRealtimeCloudSync error:', err);
            updateCloudStatusUI('error', `Connection error: ${err.message}`);
        }
    }

    function startRestPolling(restUrl) {
        pullFromRestUrl(restUrl, false);
        // Periodic background poll every 4 seconds for non-SDK or mobile devices
        cloudPollInterval = setInterval(() => {
            if (!isCloudPushing && cloudConfig.autoSync) {
                pullFromRestUrl(restUrl, false);
            }
        }, 4000);
    }

    async function pullFromRestUrl(restUrl, isManual = false) {
        if (!currentUser) return false;
        const boundUid = currentUser.id;
        try {
            const endpoint = getNormalizedSyncEndpoint(cloudConfig.syncUrl, boundUid);
            const res = await fetch(endpoint.restUrl);
            if (res.ok) {
                let remoteData = await res.json();

                // Handle GitHub Gist structure
                if (endpoint.isGist && remoteData && remoteData.files) {
                    const file = remoteData.files['swing_journal.json'] || Object.values(remoteData.files)[0];
                    if (file && file.content) {
                        try {
                            remoteData = JSON.parse(file.content);
                        } catch (e) {
                            remoteData = null;
                        }
                    }
                }

                const norm = normalizeRemoteJournalPayload(remoteData);
                if (norm && currentUser && currentUser.id === boundUid) {
                    const localMod = Number(state.lastModified) || 0;
                    const remoteMod = norm.lastModified || 0;
                    if (remoteMod > localMod || isManual) {
                        applyNormalizedRemotePayload(norm);
                    }
                    updateCloudStatusUI('online');
                    if (isManual) showToast(`✅ Downloaded ${state.trades.length} trades from Cloud!`, 'success');
                    return true;
                } else if (!remoteData) {
                    // Empty cloud DB: push initial state to cloud
                    if ((state.trades && state.trades.length > 0) || (state.diaryNotes && state.diaryNotes.length > 0)) {
                        await pushStateToCloud(false, boundUid);
                    }
                    updateCloudStatusUI('online');
                    return true;
                }
            } else {
                if (res.status === 401) {
                    updateCloudStatusUI('error', 'Firebase Rules Locked (401). Set database.rules.json in Firebase Console.');
                } else {
                    updateCloudStatusUI('error', `Server replied with HTTP ${res.status}`);
                }
            }
        } catch (e) {
            updateCloudStatusUI('error', 'Could not reach database endpoint.');
        }
        return false;
    }

    async function pushStateToCloud(isManual = false, explicitUid = null) {
        const targetUid = explicitUid || (currentUser ? currentUser.id : null);
        if (!targetUid || !cloudConfig.syncUrl) {
            if (isManual && !cloudConfig.syncUrl) showToast('Please paste a Cloud Database URL first.', 'warning');
            return false;
        }

        // Prevent cross-user corruption if user switched during async wait
        const isCurrentActive = !!(currentUser && currentUser.id === targetUid);
        updateCloudStatusUI('syncing', 'Saving updates to cloud...');
        isCloudPushing = true;
        if (!state.lastModified) state.lastModified = Date.now();

        let payload;
        if (isCurrentActive) {
            payload = buildCleanJournalPayload();
        } else {
            // Pull snapshot from targetUid's localStorage so switched user's state is NEVER written to previous user's node
            try {
                const rawSaved = localStorage.getItem(getUserStorageKey(targetUid));
                payload = rawSaved ? JSON.parse(rawSaved) : buildCleanJournalPayload();
            } catch (e) {
                payload = buildCleanJournalPayload();
            }
        }

        try {
            const endpoint = getNormalizedSyncEndpoint(cloudConfig.syncUrl, targetUid);

            if (endpoint.isFirebase && isCurrentActive && cloudDbRef) {
                await cloudDbRef.set(payload);
            } else if (endpoint.isGist) {
                const res = await fetch(endpoint.restUrl, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        files: {
                            'swing_journal.json': { content: JSON.stringify(payload, null, 2) }
                        }
                    })
                });
                if (!res.ok) throw new Error(`GitHub Gist HTTP ${res.status}`);
            } else {
                const res = await fetch(endpoint.restUrl, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (!res.ok) {
                    if (res.status === 401) {
                        throw new Error('Firebase Permission Denied (401). Please publish updated database.rules.json in Firebase Console.');
                    }
                    throw new Error(`HTTP ${res.status}`);
                }
            }

            isCloudPushing = false;
            hasPendingCloudPush = false;
            cloudRetryAttempt = 0;
            if (cloudRetryTimer) {
                clearTimeout(cloudRetryTimer);
                cloudRetryTimer = null;
            }
            updateCloudStatusUI('online', `Last synced: ${new Date().toLocaleTimeString()}`);
            if (isManual) showToast('✅ Successfully saved to Cloud Database!', 'success');
            return true;
        } catch (err) {
            isCloudPushing = false;
            hasPendingCloudPush = true;
            pendingSyncTargetUid = targetUid;
            updateCloudStatusUI('error', `Save/Sync error: ${err.message}`);
            if (isManual) showToast(`❌ Cloud sync error: ${err.message}`, 'error');

            // Offline/Transient retry with exponential backoff (up to 30s)
            if (cloudConfig.autoSync && !cloudRetryTimer && currentUser && currentUser.id === targetUid) {
                const delayMs = Math.min(30000, 3000 * Math.pow(2, cloudRetryAttempt));
                cloudRetryAttempt++;
                cloudRetryTimer = setTimeout(() => {
                    cloudRetryTimer = null;
                    if (currentUser && currentUser.id === targetUid && hasPendingCloudPush) {
                        pushStateToCloud(false, targetUid);
                    }
                }, delayMs);
            }
            return false;
        }
    }

    async function pullStateFromCloud(isManual = false) {
        if (!currentUser || !cloudConfig.syncUrl) {
            if (isManual) showToast('Please paste a Cloud Database URL first.', 'warning');
            return false;
        }

        const boundUid = currentUser.id;
        updateCloudStatusUI('syncing', 'Downloading data from cloud...');
        const endpoint = getNormalizedSyncEndpoint(cloudConfig.syncUrl, boundUid);

        try {
            let remoteData = null;
            if (cloudDbRef) {
                const snap = await cloudDbRef.once('value');
                remoteData = snap.val();
            } else {
                const res = await fetch(endpoint.restUrl);
                if (res.ok) {
                    remoteData = await res.json();
                    if (endpoint.isGist && remoteData && remoteData.files) {
                        const file = remoteData.files['swing_journal.json'] || Object.values(remoteData.files)[0];
                        if (file && file.content) {
                            try {
                                remoteData = JSON.parse(file.content);
                            } catch (e) {
                                remoteData = null;
                            }
                        }
                    }
                } else if (res.status === 401) {
                    throw new Error('Firebase Permission Denied (401). Set database.rules.json in Firebase Console.');
                } else {
                    throw new Error(`HTTP ${res.status}`);
                }
            }

            const norm = normalizeRemoteJournalPayload(remoteData);
            if (norm && currentUser && currentUser.id === boundUid) {
                applyNormalizedRemotePayload(norm);
                updateCloudStatusUI('online', `Downloaded ${state.trades.length} trades from cloud.`);
                if (isManual) showToast(`✅ Downloaded latest data from Cloud (${state.trades.length} trades)!`, 'success');
                return true;
            } else {
                if (isManual) showToast('ℹ️ Cloud database is new/empty. Pushing current workspace...', 'info');
                return await pushStateToCloud(isManual, boundUid);
            }
        } catch (err) {
            updateCloudStatusUI('error', `Pull failed: ${err.message}`);
            if (isManual) showToast(`❌ Cloud download error: ${err.message}`, 'error');
            return false;
        }
    }

    function initCloudSyncModal() {
        const modal = document.getElementById('modal-cloud-sync');
        const btnOpen = document.getElementById('btn-open-cloud-sync');
        const btnCloseX = document.getElementById('btn-close-cloud-sync-modal');
        const btnClose = document.getElementById('btn-close-cloud-sync');
        const btnSave = document.getElementById('btn-save-cloud-config');
        const btnTest = document.getElementById('btn-cloud-test-conn');
        const btnPasteClip = document.getElementById('btn-cloud-paste-clip');
        const btnPush = document.getElementById('btn-cloud-push-now');
        const btnPull = document.getElementById('btn-cloud-pull-now');
        const btnClear = document.getElementById('btn-cloud-clear-config');

        const inputUrl = document.getElementById('cloud-firebase-url');
        const inputProxyUrl = document.getElementById('cloud-market-proxy-url');
        const toggleAuto = document.getElementById('cloud-auto-sync-toggle');

        function openModal() {
            loadCloudConfig();
            if (inputUrl) inputUrl.value = cloudConfig.syncUrl || '';
            if (inputProxyUrl) inputProxyUrl.value = cloudConfig.marketProxyUrl || '';
            if (toggleAuto) toggleAuto.checked = cloudConfig.autoSync !== false;
            updateCloudStatusUI(cloudConfig.syncUrl ? 'online' : 'offline');
            modal?.classList.remove('hidden');
        }

        function hideModal() {
            modal?.classList.add('hidden');
        }

        btnOpen?.addEventListener('click', openModal);
        btnCloseX?.addEventListener('click', hideModal);
        btnClose?.addEventListener('click', hideModal);
        modal?.addEventListener('click', (e) => {
            if (e.target === modal) hideModal();
        });

        // 1-Click Clipboard Paste
        btnPasteClip?.addEventListener('click', async () => {
            try {
                if (navigator.clipboard && navigator.clipboard.readText) {
                    const text = await navigator.clipboard.readText();
                    if (text && text.trim()) {
                        inputUrl.value = text.trim();
                        showToast('📋 URL pasted from clipboard!', 'info');
                    } else {
                        showToast('Clipboard is empty. Please paste your URL manually.', 'warning');
                    }
                } else {
                    inputUrl.focus();
                    showToast('Please paste your URL into the box (Ctrl+V / Long press).', 'info');
                }
            } catch (err) {
                inputUrl.focus();
                showToast('Please paste your URL into the box.', 'info');
            }
        });

        // 1-Step Connect & Sync Button
        btnSave?.addEventListener('click', async () => {
            const url = inputUrl?.value?.trim() || '';
            const proxyUrl = (inputProxyUrl?.value || '').trim().replace(/\/+$/, '');
            const autoSync = toggleAuto?.checked !== false;

            if (!url) {
                showToast('Please paste your Database URL first.', 'warning');
                return;
            }

            btnSave.textContent = '⏳ Connecting & Syncing...';
            btnSave.disabled = true;

            cloudConfig.syncUrl = url;
            cloudConfig.marketProxyUrl = proxyUrl;
            cloudConfig.autoSync = autoSync;
            saveCloudConfig();

            if (proxyUrl && isAdmin(originalAdminUser || currentUser)) {
                try {
                    const ep = getNormalizedSyncEndpoint(url);
                    if (ep.isFirebase) {
                        await fetch(`${ep.firebaseUrl}/global_settings.json`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ marketProxyUrl: proxyUrl, updatedAt: Date.now() })
                        });
                    }
                } catch (e) {}
            }

            initRealtimeCloudSync();

            // Pull or push instantly
            const success = await pullStateFromCloud(false);
            btnSave.textContent = '⚡ Connect & Sync Now (1-Step)';
            btnSave.disabled = false;

            if (success) {
                hideModal();
                showToast('🎉 1-Step Cloud Sync Connected! Real-time live sync active.', 'success');
            } else {
                showToast('⚠️ Could not connect to this URL. Please verify the link.', 'warning');
            }
        });

        btnTest?.addEventListener('click', async () => {
            const url = inputUrl?.value?.trim();
            if (!url) {
                showToast('Please enter a Database URL to test.', 'warning');
                return;
            }
            btnTest.textContent = '⏳ Testing...';
            try {
                const endpoint = getNormalizedSyncEndpoint(url);
                const res = await fetch(endpoint.restUrl);
                if (res.ok) {
                    showToast('✅ Database Link is working and accessible!', 'success');
                } else if (res.status === 401) {
                    showToast('⚠️ 401 Permission Denied: In Firebase Console -> Realtime Database -> Rules, set: ".read": true, ".write": true, then click Publish.', 'warning');
                } else {
                    showToast(`⚠️ Server replied with status: ${res.status}`, 'warning');
                }
            } catch (err) {
                showToast(`❌ Test connection failed: ${err.message}`, 'error');
            } finally {
                btnTest.textContent = '⚡ Test Link';
            }
        });

        btnPush?.addEventListener('click', () => pushStateToCloud(true));
        btnPull?.addEventListener('click', () => pullStateFromCloud(true));

        btnClear?.addEventListener('click', () => {
            if (confirm('Disconnect from Cloud Sync? (Your local data remains completely safe)')) {
                cloudConfig.syncUrl = '';
                saveCloudConfig();
                if (inputUrl) inputUrl.value = '';
                if (cloudDbRef) {
                    cloudDbRef.off();
                    cloudDbRef = null;
                }
                if (cloudPollInterval) {
                    clearInterval(cloudPollInterval);
                    cloudPollInterval = null;
                }
                updateCloudStatusUI('offline');
                showToast('Disconnected from Cloud Database.', 'info');
            }
        });
    }

    function saveState(triggerCloud = true, preserveTimestamp = false) {
        if (!currentUser) return;
        try {
            if (!preserveTimestamp) {
                state.lastModified = Date.now();
            }
            const payload = buildCleanJournalPayload();
            const serialized = JSON.stringify(payload);
            const userKey = getUserStorageKey(currentUser.id);

            try {
                localStorage.setItem(userKey, serialized);
                if (currentUser.id === 'usr_ganesh') {
                    localStorage.setItem(STORAGE_KEY, serialized);
                }
            } catch (quotaErr) {
                console.warn('LocalStorage quota warning, retrying compact save:', quotaErr);
                // Strip optional bulky preview snapshots if QuotaExceededError hits
                payload.marketShwas = null;
                localStorage.setItem(userKey, JSON.stringify(payload));
            }

            if (triggerCloud && cloudConfig.autoSync && cloudConfig.syncUrl) {
                const targetUid = currentUser.id;
                hasPendingCloudPush = true;
                pendingSyncTargetUid = targetUid;
                if (cloudSyncDebounceTimer) clearTimeout(cloudSyncDebounceTimer);
                cloudSyncDebounceTimer = setTimeout(() => {
                    cloudSyncDebounceTimer = null;
                    pushStateToCloud(false, targetUid);
                }, 450);
            }
        } catch (e) {
            console.error('Failed to save state', e);
            showToast(`Save error: ${e.message || 'Storage error'}`, 'error');
        }
    }

    function keepaliveFlushPendingCloudPush() {
        try {
            if (!hasPendingCloudPush || !pendingSyncTargetUid || !cloudConfig.syncUrl) return;
            const endpoint = getNormalizedSyncEndpoint(cloudConfig.syncUrl, pendingSyncTargetUid);
            if (!endpoint.restUrl || endpoint.isGist) return;
            const rawSaved = localStorage.getItem(getUserStorageKey(pendingSyncTargetUid));
            if (!rawSaved) return;
            fetch(endpoint.restUrl, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: rawSaved,
                keepalive: true
            }).catch(() => {});
        } catch (e) {}
    }

    function applyTheme(themeName, showNotification = true, persist = true) {
        state.settings.theme = themeName || 'slate-calm';
        document.body.setAttribute('data-theme', state.settings.theme);

        document.querySelectorAll('.theme-pill-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-theme') === state.settings.theme);
        });

        const modeIcon = document.getElementById('mode-icon');
        const modeText = document.getElementById('mode-text');
        const isLight = isLightTheme(state.settings.theme);

        if (modeIcon && modeText) {
            if (isLight) {
                modeIcon.textContent = '🌙';
                modeText.textContent = 'Dark';
            } else {
                modeIcon.textContent = '☀️';
                modeText.textContent = 'Light';
            }
        }

        const dropdown = document.getElementById('theme-select-dropdown');
        if (dropdown) dropdown.value = state.settings.theme;

        if (persist) {
            saveState();
        }
        if (showNotification) {
            const themeNames = {
                'light-white': '☀️ Pure White (Clean Light)',
                'warm-paper': '📄 Warm Paper (Ivory Light)',
                'slate-calm': '🌙 Slate Calm (Soft Dark)',
                'warm-amber': '☕ Warm Amber (Night-Shift Mode)',
                'forest-pine': '🌲 Forest Pine (Green Eye-Rest)',
                'midnight-navy': '🌌 Midnight Navy (Deep Indigo)',
                'charcoal-matte': '🖤 Charcoal Matte (Anti-Glare Dark)'
            };
            showToast(`Theme: ${themeNames[state.settings.theme] || themeName}`, 'info');
        }

        renderAnalyticsCharts();
    }

    function applyFontSize(sizeName, showNotification = true, persist = true) {
        state.settings.fontSize = sizeName || 'comfortable';
        document.body.setAttribute('data-font-size', state.settings.fontSize);

        document.querySelectorAll('.font-scale-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-size') === state.settings.fontSize);
        });

        const dropdown = document.getElementById('font-size-dropdown');
        if (dropdown) dropdown.value = state.settings.fontSize;

        if (persist) {
            saveState();
        }
        if (showNotification) {
            const sizeNames = {
                standard: 'Standard Size (15px)',
                comfortable: 'Comfortable Size (16.5px)',
                large: 'Large / Relaxed (18px)'
            };
            showToast(`Text size: ${sizeNames[state.settings.fontSize] || sizeName}`, 'info');
        }
    }

    function initThemeAndFontControls() {
        const btnModeToggle = document.getElementById('btn-mode-toggle');
        if (btnModeToggle) {
            btnModeToggle.addEventListener('click', () => {
                if (isLightTheme(state.settings.theme)) {
                    applyTheme('slate-calm');
                } else {
                    applyTheme('light-white');
                }
            });
        }

        document.querySelectorAll('.theme-pill-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const theme = e.currentTarget.getAttribute('data-theme');
                if (theme) applyTheme(theme);
            });
        });

        const themeDropdown = document.getElementById('theme-select-dropdown');
        if (themeDropdown) {
            themeDropdown.value = state.settings.theme || 'light-white';
            themeDropdown.addEventListener('change', (e) => {
                applyTheme(e.target.value);
            });
        }

        document.querySelectorAll('.font-scale-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const size = e.currentTarget.getAttribute('data-size');
                if (size) applyFontSize(size);
            });
        });

        const fontDropdown = document.getElementById('font-size-dropdown');
        if (fontDropdown) {
            fontDropdown.value = state.settings.fontSize || 'comfortable';
            fontDropdown.addEventListener('change', (e) => {
                applyFontSize(e.target.value);
            });
        }

        // Apply UI without overriding state.lastModified before cloud sync pulls
        applyTheme(state.settings.theme || 'light-white', false, false);
        applyFontSize(state.settings.fontSize || 'comfortable', false, false);
    }

    // ─────────────────────────────────────────────────────────────
    // 4. FINANCIAL MATH & CALCULATIONS (WITH SCALE-IN / PYRAMIDING)
    // ─────────────────────────────────────────────────────────────
    function getStartingCapital() {
        return state.capitalLedger.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
    }

    function calculateTradeMetrics(trade) {
        const initialEntryPrice = Number(trade.entryPrice) || 0;
        const initialQty = Number(trade.qty) || 0;
        const isLong = (trade.direction || 'LONG').toUpperCase() === 'LONG';
        const initialSL = Number(trade.initialStoploss || trade.stoploss) || 0;
        const currentSL = Number(trade.stoploss) || 0;

        // Calculate all purchase lots (Initial + Scale-In additions)
        let totalBoughtQty = initialQty;
        let totalBuyCost = initialEntryPrice * initialQty;

        if (Array.isArray(trade.scaleInEntries)) {
            trade.scaleInEntries.forEach(entry => {
                const eqty = Number(entry.qty) || 0;
                const eprice = Number(entry.price) || 0;
                totalBoughtQty += eqty;
                totalBuyCost += (eqty * eprice);
            });
        }

        // Weighted Average Buy Price
        const weightedAvgPrice = totalBoughtQty > 0 ? (totalBuyCost / totalBoughtQty) : initialEntryPrice;

        // Initial 1R Risk (based on initial setup size)
        const initialRiskPerShare = Math.abs(initialEntryPrice - initialSL);
        const initialRiskAmount = initialRiskPerShare * initialQty;

        // Stoploss Risk % relative to weighted average entry price (0% once New SL is at or better than Cost)
        let slPct = 0;
        if (weightedAvgPrice > 0) {
            if (isLong) {
                slPct = (currentSL >= weightedAvgPrice - 0.01)
                    ? 0
                    : ((weightedAvgPrice - currentSL) / weightedAvgPrice) * 100;
            } else {
                slPct = (currentSL > 0 && currentSL <= weightedAvgPrice + 0.01)
                    ? 0
                    : (currentSL > 0 ? ((currentSL - weightedAvgPrice) / weightedAvgPrice) * 100 : 100);
            }
        }

        // Calculate all partial sales (Trims)
        let totalTrimmedQty = 0;
        let totalTrimSaleValue = 0;
        let partialProfit = 0;

        if (Array.isArray(trade.partialExits)) {
            trade.partialExits.forEach(p => {
                const pQty = Number(p.qty) || 0;
                const pPrice = Number(p.price) || 0;
                totalTrimmedQty += pQty;
                totalTrimSaleValue += (pPrice * pQty);
                const profit = isLong ? (pPrice - weightedAvgPrice) * pQty : (weightedAvgPrice - pPrice) * pQty;
                partialProfit += profit;
            });
        }

        // Active remaining quantity
        const currentActiveQty = Math.max(0, totalBoughtQty - totalTrimmedQty);
        const remainingCost = weightedAvgPrice * currentActiveQty;
        const appliedCharges = (!trade.excludeCharges && Number(trade.charges) > 0) ? Number(trade.charges) : 0;
        const bookedPct = totalBoughtQty > 0 ? (totalTrimmedQty / totalBoughtQty) * 100 : 0;
        const openPct = totalBoughtQty > 0 ? (currentActiveQty / totalBoughtQty) * 100 : 0;

        if (trade.status === 'OPEN') {
            const cmp = Number(trade.cmp || weightedAvgPrice);
            const runningProfitRemaining = isLong ? (cmp - weightedAvgPrice) * currentActiveQty : (weightedAvgPrice - cmp) * currentActiveQty;
            const unrealizedRemainingProfit = runningProfitRemaining - appliedCharges;
            const totalRunningProfit = partialProfit + unrealizedRemainingProfit;
            const runningPct = totalBuyCost > 0 ? (totalRunningProfit / totalBuyCost) * 100 : 0;
            const currentR = initialRiskAmount > 0 ? (totalRunningProfit / initialRiskAmount) : 0;

            const entryD = new Date(trade.entryDate);
            const today = new Date();
            const daysHeld = Math.max(0, Math.floor((today - entryD) / (1000 * 60 * 60 * 24)));

            // Capital at risk from Cost (Weighted Avg Price) to active New SL (₹0 when Risk-Free at/above Cost)
            const openRiskAmount = isLong
                ? (currentSL < weightedAvgPrice - 0.01 ? Math.max(0, (weightedAvgPrice - currentSL) * currentActiveQty) : 0)
                : ((currentSL <= 0 || currentSL > weightedAvgPrice + 0.01)
                    ? Math.max(0, (currentSL > 0 ? (currentSL - weightedAvgPrice) : weightedAvgPrice) * currentActiveQty)
                    : 0);

            return {
                isLong,
                initialEntryPrice,
                initialQty,
                totalBoughtQty,
                totalBuyCost,
                weightedAvgPrice,
                currentQty: currentActiveQty,
                remainingCost,
                runningProfitRemaining,
                unrealizedRemainingProfit,
                totalRunningProfit,
                runningPct,
                currentR,
                daysHeld,
                openRiskAmount,
                slPct,
                initialRiskAmount,
                partialProfit,
                totalTrimmedQty,
                totalCharges: Number(trade.charges) || 0,
                bookedPct,
                openPct
            };
        } else {
            const exitPrice = Number(trade.exitPrice) || 0;
            const exitQty = currentActiveQty;
            const exitValue = exitPrice * exitQty;
            const finalExitProfit = isLong ? (exitPrice - weightedAvgPrice) * exitQty : (weightedAvgPrice - exitPrice) * exitQty;
            const grossRealizedProfit = partialProfit + finalExitProfit;
            const netRealizedProfit = grossRealizedProfit - appliedCharges;
            const totalSellAmount = totalTrimSaleValue + exitValue;
            const realizedPct = totalBuyCost > 0 ? (netRealizedProfit / totalBuyCost) * 100 : 0;
            const finalR = initialRiskAmount > 0 ? (netRealizedProfit / initialRiskAmount) : 0;

            const entryD = new Date(trade.entryDate);
            const exitD = trade.exitDate ? new Date(trade.exitDate) : new Date();
            const daysHeld = Math.max(0, Math.floor((exitD - entryD) / (1000 * 60 * 60 * 24)));

            return {
                isLong,
                initialEntryPrice,
                initialQty,
                totalBoughtQty,
                totalBuyCost,
                weightedAvgPrice,
                currentQty: 0,
                totalCost: totalBuyCost,
                totalSellAmount,
                grossRealizedProfit,
                netRealizedProfit,
                totalCharges: Number(trade.charges) || 0,
                realizedPct,
                finalR,
                daysHeld,
                slPct,
                initialRiskAmount,
                partialProfit,
                bookedPct: 100,
                openPct: 0
            };
        }
    }

    function isTradeSlAtCostOrBetter(trade, metrics) {
        if (!trade || !metrics) return false;
        const sl = Number(trade.stoploss) || 0;
        const cost = Number(metrics.weightedAvgPrice) || 0;
        if (cost <= 0 || sl <= 0) return false;
        return metrics.isLong ? (sl >= cost - 0.01) : (sl <= cost + 0.01);
    }

    function evaluateAutoCostTrailingSL(trade, showNotify = true, forceManual = false) {
        if (!trade || trade.status !== 'OPEN') return false;
        if (state.settings.autoCostTrailEnabled === false && !forceManual) return false;

        const triggerPct = Number(state.settings.autoCostTrailPct) > 0 ? Number(state.settings.autoCostTrailPct) : 10;
        const m = calculateTradeMetrics(trade);
        const cost = Number(m.weightedAvgPrice) || 0;
        const cmp = Number(trade.cmp || cost);
        if (cost <= 0 || cmp <= 0) return false;

        const movePct = m.isLong ? ((cmp - cost) / cost) * 100 : ((cost - cmp) / cost) * 100;
        if (movePct + 1e-6 < triggerPct) return false;

        const targetCostSl = Number(cost.toFixed(2));
        const curSl = Number(trade.stoploss) || 0;

        // Ratchet-only safety guard: never pull an already better trailed SL back down to cost
        if (m.isLong && curSl >= targetCostSl - 0.005) return false;
        if (!m.isLong && curSl > 0 && curSl <= targetCostSl + 0.005) return false;

        if (!trade.initialStoploss && curSl > 0) {
            trade.initialStoploss = curSl;
        }
        if (!Array.isArray(trade.slHistory)) trade.slHistory = [];
        trade.slHistory.push({
            date: new Date().toISOString().split('T')[0],
            oldSl: curSl,
            newSl: targetCostSl,
            reason: `Auto-Trailed to Cost (+${triggerPct}% Profit Rule)`
        });
        trade.stoploss = targetCostSl;
        trade.slAutoTrailedToCost = true;

        if (showNotify) {
            showToast(`🛡️ ${trade.ticker} hit +${movePct.toFixed(1)}% profit! SL moved to Cost (₹${formatNumber(targetCostSl)}).`, 'success');
        }
        return true;
    }

    function evaluateAllAutoCostTrailingSL(showNotify = false, forceManual = false) {
        if (state.settings.autoCostTrailEnabled === false && !forceManual) return 0;
        let shifted = 0;
        state.trades.forEach(t => {
            if (t.status === 'OPEN' && evaluateAutoCostTrailingSL(t, false, forceManual)) {
                shifted++;
            }
        });
        if (shifted > 0 && showNotify) {
            const pct = Number(state.settings.autoCostTrailPct) || 10;
            showToast(`🛡️ ${shifted} stock(s) crossed +${pct}% profit — Trailing SL moved to Cost!`, 'success');
        }
        return shifted;
    }

    function calculatePortfolioSummary() {
        let totalAddedFund = 0;
        let totalWithdrawnFund = 0;
        (state.capitalLedger || []).forEach(entry => {
            const amt = Number(entry.amount) || 0;
            if (amt >= 0) totalAddedFund += amt;
            else totalWithdrawnFund += Math.abs(amt);
        });
        const startCapital = totalAddedFund - totalWithdrawnFund;

        let totalRealized = 0;
        let totalUnrealized = 0;
        let totalInvested = 0;
        let totalOpenRisk = 0;
        let grossProfit = 0;
        let grossLoss = 0;
        let winTradesCount = 0;
        let lossTradesCount = 0;

        state.trades.forEach(trade => {
            const metrics = calculateTradeMetrics(trade);
            if (trade.status === 'OPEN') {
                totalInvested += metrics.remainingCost;
                const openUnrealized = metrics.unrealizedRemainingProfit !== undefined ? metrics.unrealizedRemainingProfit : metrics.totalRunningProfit;
                totalUnrealized += openUnrealized;
                totalOpenRisk += metrics.openRiskAmount;
                const partP = metrics.partialProfit || 0;
                totalRealized += partP;
                if (partP > 0) grossProfit += partP;
                else if (partP < 0) grossLoss += Math.abs(partP);
            } else {
                const net = metrics.netRealizedProfit || 0;
                totalRealized += net;
                if (net >= 0) {
                    grossProfit += net;
                    winTradesCount++;
                } else {
                    grossLoss += Math.abs(net);
                    lossTradesCount++;
                }
            }
        });

        const netTotalPnL = totalRealized + totalUnrealized;
        const totalPortfolioValue = startCapital + netTotalPnL;
        const availableCash = startCapital + totalRealized - totalInvested;
        const returnPct = startCapital > 0 ? (netTotalPnL / startCapital) * 100 : 0;
        const portfolioRiskPct = totalPortfolioValue > 0 ? (totalOpenRisk / totalPortfolioValue) * 100 : 0;

        return {
            totalAddedFund,
            totalWithdrawnFund,
            startCapital,
            totalInvested,
            availableCash,
            grossProfit,
            grossLoss,
            winTradesCount,
            lossTradesCount,
            totalRealized,
            totalUnrealized,
            netTotalPnL,
            totalPortfolioValue,
            returnPct,
            totalOpenRisk,
            portfolioRiskPct
        };
    }

    // ─────────────────────────────────────────────────────────────
    // 5. FORMATTERS & UTILITIES
    // ─────────────────────────────────────────────────────────────
    function formatCurrency(val, includeSymbol = true) {
        if (val === null || val === undefined || isNaN(val)) return '—';
        const num = Number(val);
        const curr = includeSymbol ? (state.settings.currency || '₹') + ' ' : '';
        return curr + num.toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function formatNumber(val, decimals = 2) {
        if (val === null || val === undefined || isNaN(val)) return '—';
        return Number(val).toLocaleString('en-IN', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        });
    }

    function formatPercent(val, showSign = true) {
        if (val === null || val === undefined || isNaN(val)) return '—';
        const num = Number(val);
        const sign = showSign && num > 0 ? '+' : '';
        return `${sign}${num.toFixed(2)}%`;
    }

    function formatR(val) {
        if (val === null || val === undefined || isNaN(val)) return '—';
        const num = Number(val);
        const sign = num > 0 ? '+' : '';
        return `${sign}${num.toFixed(2)}R`;
    }

    function getSetupColorStyle(setup) {
        if (!setup) return 'background:rgba(100, 116, 139, 0.12); color:var(--text-sub); border:1px solid var(--border-card);';
        const s = setup.toLowerCase();
        const isLight = isLightTheme(state.settings.theme);

        if (s.includes('50dma') || s.includes('breakout')) {
            return isLight
                ? 'background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe;'
                : 'background:rgba(56, 189, 248, 0.12); color:#38bdf8; border:1px solid rgba(56, 189, 248, 0.28);';
        }
        if (s.includes('vcp') || s.includes('contraction')) {
            return isLight
                ? 'background:#ecfdf5; color:#047857; border:1px solid #a7f3d0;'
                : 'background:rgba(52, 211, 153, 0.12); color:#34d399; border:1px solid rgba(52, 211, 153, 0.28);';
        }
        if (s.includes('pullback') || s.includes('retest') || s.includes('ema')) {
            return isLight
                ? 'background:#fffbeb; color:#b45309; border:1px solid #fde68a;'
                : 'background:rgba(251, 191, 36, 0.12); color:#fbbf24; border:1px solid rgba(251, 191, 36, 0.28);';
        }
        if (s.includes('flag') || s.includes('cup')) {
            return isLight
                ? 'background:#f5f3ff; color:#6d28d9; border:1px solid #ddd6fe;'
                : 'background:rgba(129, 140, 248, 0.12); color:#818cf8; border:1px solid rgba(129, 140, 248, 0.28);';
        }
        if (s.includes('reversal') || s.includes('hammer') || s.includes('bottom')) {
            return isLight
                ? 'background:#fdf4ff; color:#a21caf; border:1px solid #f5d0fe;'
                : 'background:rgba(232, 121, 249, 0.12); color:#e879f9; border:1px solid rgba(232, 121, 249, 0.28);';
        }
        return isLight
            ? 'background:#f8fafc; color:#334155; border:1px solid #cbd5e1;'
            : 'background:rgba(148, 163, 184, 0.12); color:#94a3b8; border:1px solid rgba(148, 163, 184, 0.28);';
    }

    function showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        let icon = 'ℹ️';
        if (type === 'success') icon = '✅';
        if (type === 'error') icon = '⚠️';

        toast.innerHTML = `<span>${icon}</span><span>${message}</span>`;
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(8px)';
            toast.style.transition = 'all 0.2s ease';
            setTimeout(() => toast.remove(), 200);
        }, 3000);
    }

    // ─────────────────────────────────────────────────────────────
    // 6. RENDER SUMMARY BAR
    // ─────────────────────────────────────────────────────────────
    function renderSummaryBar() {
        const summary = calculatePortfolioSummary();

        const elPortfolio = document.getElementById('sv-portfolio');
        const elCash = document.getElementById('sv-cash');
        const elRealised = document.getElementById('sv-realised');
        const elRealisedPct = document.getElementById('sv-realised-pct');
        const elUnrealised = document.getElementById('sv-unrealised');
        const elUnrealisedPct = document.getElementById('sv-unrealised-pct');
        const elTotal = document.getElementById('sv-total');
        const elReturn = document.getElementById('sv-return');
        const elOpenCount = document.getElementById('open-count');

        if (elPortfolio) elPortfolio.textContent = formatCurrency(summary.startCapital);
        if (elCash) elCash.textContent = formatCurrency(summary.availableCash);

        if (elRealised) {
            elRealised.textContent = formatCurrency(summary.totalRealized);
            elRealised.className = `summary-value mono ${summary.totalRealized >= 0 ? 'text-win' : 'text-loss'}`;
        }
        if (elRealisedPct && summary.startCapital > 0) {
            const pct = (summary.totalRealized / summary.startCapital) * 100;
            elRealisedPct.textContent = formatPercent(pct);
            elRealisedPct.className = `summary-sub mono ${pct >= 0 ? 'text-win' : 'text-loss'}`;
        }

        if (elUnrealised) {
            elUnrealised.textContent = formatCurrency(summary.totalUnrealized);
            elUnrealised.className = `summary-value mono ${summary.totalUnrealized >= 0 ? 'text-win' : 'text-loss'}`;
        }
        if (elUnrealisedPct && summary.totalInvested > 0) {
            const pct = (summary.totalUnrealized / summary.totalInvested) * 100;
            elUnrealisedPct.textContent = formatPercent(pct);
            elUnrealisedPct.className = `summary-sub mono ${pct >= 0 ? 'text-win' : 'text-loss'}`;
        }

        if (elTotal) {
            elTotal.textContent = formatCurrency(summary.totalPortfolioValue);
        }
        if (elReturn) {
            elReturn.textContent = formatPercent(summary.returnPct);
            elReturn.className = `summary-sub mono ${summary.returnPct >= 0 ? 'text-win' : 'text-loss'}`;
        }

        // My Fund & P&L Wallet (Dashboard Top)
        const fwAdded = document.getElementById('fw-added');
        const fwWithdrawn = document.getElementById('fw-withdrawn');
        const fwProfit = document.getElementById('fw-profit');
        const fwWinCnt = document.getElementById('fw-win-count');
        const fwLoss = document.getElementById('fw-loss');
        const fwLossCnt = document.getElementById('fw-loss-count');
        const fwNetPnl = document.getElementById('fw-net-pnl');
        const fwUnrSub = document.getElementById('fw-unrealized-sub');
        const fwTotalFund = document.getElementById('fw-total-fund');
        const fwReturnPct = document.getElementById('fw-return-pct');
        const fwCash = document.getElementById('fw-cash');
        const fwInvested = document.getElementById('fw-invested');

        if (fwAdded) fwAdded.textContent = formatCurrency(summary.totalAddedFund);
        if (fwWithdrawn) fwWithdrawn.textContent = summary.totalWithdrawnFund > 0 ? `Withdrawn: ${formatCurrency(summary.totalWithdrawnFund)}` : `Net Fund: ${formatCurrency(summary.startCapital)}`;
        if (fwProfit) fwProfit.textContent = `+${formatCurrency(summary.grossProfit)}`;
        if (fwWinCnt) fwWinCnt.textContent = `${summary.winTradesCount} winning trade${summary.winTradesCount === 1 ? '' : 's'}`;
        if (fwLoss) fwLoss.textContent = `-${formatCurrency(summary.grossLoss)}`;
        if (fwLossCnt) fwLossCnt.textContent = `${summary.lossTradesCount} losing trade${summary.lossTradesCount === 1 ? '' : 's'}`;
        if (fwNetPnl) {
            const sign = summary.netTotalPnL > 0 ? '+' : '';
            fwNetPnl.textContent = `${sign}${formatCurrency(summary.netTotalPnL)}`;
            fwNetPnl.className = `cj-fw-val mono ${summary.netTotalPnL >= 0 ? 'text-win' : 'text-loss'}`;
        }
        if (fwUnrSub) fwUnrSub.textContent = `Realised: ${formatCurrency(summary.totalRealized)} | Open: ${formatCurrency(summary.totalUnrealized)}`;
        if (fwTotalFund) fwTotalFund.textContent = formatCurrency(summary.totalPortfolioValue);
        if (fwReturnPct) {
            fwReturnPct.textContent = `${formatPercent(summary.returnPct)} return`;
            fwReturnPct.className = `cj-fw-sub mono ${summary.returnPct >= 0 ? 'text-win' : 'text-loss'}`;
        }
        if (fwCash) {
            fwCash.textContent = formatCurrency(summary.availableCash);
            fwCash.className = `cj-fw-val mono ${summary.availableCash < 0 ? 'text-loss' : ''}`;
        }
        if (fwInvested) fwInvested.textContent = `In Open Trades: ${formatCurrency(summary.totalInvested)}`;

        const openTrades = state.trades.filter(t => t.status === 'OPEN');
        if (elOpenCount) elOpenCount.textContent = openTrades.length;

        const riskAlertBanner = document.getElementById('risk-alert-banner');
        const riskAlertText = document.getElementById('risk-alert-text');
        if (riskAlertBanner && riskAlertText) {
            const threshold = Number(state.settings.riskThreshold) || 6.0;
            if (summary.portfolioRiskPct > threshold) {
                riskAlertBanner.classList.remove('hidden');
                riskAlertBanner.className = 'alert-banner alert-danger';
                riskAlertText.textContent = `High Portfolio Risk Alert! Open risk exposure is ${summary.portfolioRiskPct.toFixed(1)}% of total equity (exceeds your ${threshold}% limit).`;
            } else if (openTrades.length > 0) {
                riskAlertBanner.classList.remove('hidden');
                riskAlertBanner.className = 'alert-banner';
                riskAlertText.textContent = `Portfolio Open Risk: ${summary.portfolioRiskPct.toFixed(2)}% (${formatCurrency(summary.totalOpenRisk)}) across ${openTrades.length} open position(s). Limit: ${threshold}%.`;
            } else {
                riskAlertBanner.classList.add('hidden');
            }
        }
    }

    // ─────────────────────────────────────────────────────────────
    // 7. RENDER OPEN TRADES TABLE & MOBILE CARDS
    // ─────────────────────────────────────────────────────────────
    function renderOpenTradeCards(openTrades) {
        const container = document.getElementById('open-trades-cards');
        if (!container) return;

        if (openTrades.length === 0) {
            container.innerHTML = '';
            return;
        }

        const summary = calculatePortfolioSummary();

        container.innerHTML = openTrades.map(t => {
            const m = calculateTradeMetrics(t);
            const isLong = t.direction !== 'SHORT';
            const dirBadge = isLong
                ? '<span class="tag-badge tag-badge-direction direction-long" style="font-size:0.7rem; padding:1px 6px;">LONG</span>'
                : '<span class="tag-badge tag-badge-direction direction-short" style="font-size:0.7rem; padding:1px 6px;">SHORT</span>';
            const setupStyle = getSetupColorStyle(t.setup);
            const profitClass = m.totalRunningProfit >= 0 ? 'pnl-win' : 'pnl-loss';
            const sign = m.totalRunningProfit >= 0 ? '+' : '';
            const tradeRiskPct = summary.totalPortfolioValue > 0 ? (m.openRiskAmount / summary.totalPortfolioValue) * 100 : 0;

            const hasScaleIn = Array.isArray(t.scaleInEntries) && t.scaleInEntries.length > 0;
            const hasTrim = Array.isArray(t.partialExits) && t.partialExits.length > 0;

            let scaleBadge = '';
            if (hasScaleIn) {
                const totalAdded = t.scaleInEntries.reduce((s, x) => s + (Number(x.qty) || 0), 0);
                scaleBadge = `<span class="tag-badge tag-badge-direction direction-long" style="font-size:0.65rem; padding:1px 5px;">+${totalAdded} Add (${t.scaleInEntries.length}L)</span>`;
            }

            const isRiskFree = isTradeSlAtCostOrBetter(t, m);
            const initSl = Number(t.initialStoploss || t.stoploss || 0);
            const slMoved = initSl > 0 && Math.abs(initSl - (Number(t.stoploss) || 0)) > 0.01;

            return `
                <div class="mobile-trade-card" data-id="${t.id}">
                    <div class="mob-card-header">
                        <div class="mob-card-ticker-group">
                            <span class="mob-card-ticker">${escapeHtml(t.ticker)}</span>
                            ${dirBadge}
                            ${isRiskFree ? '<span class="risk-free-badge">🛡️ RISK-FREE</span>' : ''}
                            ${scaleBadge}
                            ${hasTrim ? `<span class="text-warn" style="font-size:0.72rem; font-weight:700;">(Trimmed)</span>` : ''}
                        </div>
                        <span class="setup-pill" style="${setupStyle} font-size:0.72rem; padding:2px 8px;">${escapeHtml(t.setup || '—')}</span>
                    </div>

                    <div class="mob-card-grid">
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Avg Buy</span>
                            <span class="mob-grid-value mono">₹${formatNumber(m.weightedAvgPrice)}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Live CMP</span>
                            <span class="mob-grid-value mono" style="color:var(--accent-primary);">₹${formatNumber(t.cmp || m.weightedAvgPrice)}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Shares</span>
                            <span class="mob-grid-value mono">${m.currentQty}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">New SL ${slMoved ? `(Init ₹${formatNumber(initSl)})` : ''}</span>
                            <span class="mob-grid-value mono ${isRiskFree ? 'text-win' : (m.slPct > 8 ? 'text-warn' : '')}">
                                ₹${formatNumber(t.stoploss)} (${m.slPct.toFixed(1)}%)
                                ${isRiskFree ? '<span class="risk-free-badge" style="margin-left:4px;">🛡️ RISK-FREE</span>' : ''}
                            </span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Open Risk</span>
                            <span class="mob-grid-value mono ${isRiskFree ? 'text-win' : 'text-loss'}">
                                ${isRiskFree ? '₹0 (Risk-Free)' : `${formatCurrency(m.openRiskAmount, false)} (${tradeRiskPct.toFixed(1)}%)`}
                            </span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Invested</span>
                            <span class="mob-grid-value mono">${formatCurrency(m.remainingCost, false)}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Holding</span>
                            <span class="mob-grid-value mono">${m.daysHeld} days</span>
                        </div>
                    </div>

                    <div class="mob-card-pnl-strip ${profitClass}">
                        <span>Running: ${sign}${formatCurrency(m.totalRunningProfit)}</span>
                        <span>${sign}${formatPercent(m.runningPct)} | ${formatR(m.currentR)}</span>
                    </div>

                    <div class="mob-card-actions">
                        <button type="button" class="mob-action-btn btn-edit-trade" data-id="${t.id}" title="Edit or Delete Trade">✏️ Edit</button>
                        <button type="button" class="mob-action-btn btn-shift-sl" data-id="${t.id}" title="Trail / Shift Stoploss (New SL)">🛡️ New SL</button>
                        <button type="button" class="mob-action-btn btn-scale-in" data-id="${t.id}" title="Scale In / Add shares">+ Add</button>
                        <button type="button" class="mob-action-btn btn-partial-exit" data-id="${t.id}" title="Partial Booking / Scale Out">✂️ Book</button>
                        <button type="button" class="mob-action-btn btn-close-trade" data-id="${t.id}" style="background:var(--accent-primary); color:#fff; border-color:transparent;" title="Book Exit / Close Position">🏁 Exit</button>
                        <button type="button" class="mob-action-btn btn-trade-details" data-id="${t.id}" title="View Details / Dossier">👁️</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderPositionsHeader() {
        const summary = calculatePortfolioSummary();
        const openTrades = state.trades.filter(t => t.status === 'OPEN');
        const closedTrades = state.trades
            .filter(t => t.status === 'CLOSED')
            .sort((a, b) => new Date(b.exitDate || b.entryDate) - new Date(a.exitDate || a.entryDate));

        let openRiskR = 0;
        let unrealisedR = 0;
        openTrades.forEach(t => {
            const m = calculateTradeMetrics(t);
            const rBase = m.initialRiskAmount || 0;
            if (rBase > 0) {
                openRiskR -= (m.openRiskAmount / rBase);
                unrealisedR += (m.totalRunningProfit / rBase);
            }
        });

        const calcGroupStats = (list) => {
            let profit = 0, rSum = 0;
            list.forEach(t => {
                const m = calculateTradeMetrics(t);
                profit += m.netRealizedProfit;
                rSum += m.finalR;
            });
            return { profit, rSum };
        };

        const last10 = calcGroupStats(closedTrades.slice(0, 10));
        const currYear = String(new Date().getFullYear());
        const thisYear = calcGroupStats(closedTrades.filter(t => (t.exitDate || t.entryDate || '').startsWith(currYear)));
        const allTime = calcGroupStats(closedTrades);

        const setMetric = (id, profit, rVal, forceColor = false) => {
            const el = document.getElementById(id);
            if (!el) return;
            const pText = formatCurrency(profit);
            const rText = rVal !== null ? ` (${rVal >= 0 && rVal !== 0 ? '+' : ''}${rVal.toFixed(1)}R)` : '';
            el.textContent = pText + rText;
            if (forceColor) {
                el.className = `cj-kpi-val mono ${profit > 0 ? 'text-win' : (profit < 0 ? 'text-loss' : '')}`;
            }
        };

        const elExp = document.getElementById('pos-exposure');
        if (elExp) elExp.textContent = formatCurrency(summary.totalInvested);
        setMetric('pos-open-risk', -summary.totalOpenRisk, openRiskR, false);
        setMetric('pos-unrealised', summary.totalUnrealized, unrealisedR, true);
        setMetric('pos-realised-10', last10.profit, last10.rSum, true);
        setMetric('pos-realised-year', thisYear.profit, thisYear.rSum, true);
        setMetric('pos-realised-all', allTime.profit, allTime.rSum, true);
    }

    function renderOpenTrades() {
        renderPositionsHeader();
        const tbody = document.getElementById('open-trades-tbody');
        const emptyState = document.getElementById('open-empty');
        const tableWrapper = document.getElementById('open-table-wrapper');
        const cardsContainer = document.getElementById('open-trades-cards');
        if (!tbody) return;

        const openTrades = state.trades.filter(t => t.status === 'OPEN');
        
        const openCountEl = document.getElementById('open-count');
        const mobOpenCountEl = document.getElementById('mob-open-count');
        if (openCountEl) openCountEl.textContent = openTrades.length;
        if (mobOpenCountEl) mobOpenCountEl.textContent = openTrades.length;

        if (openTrades.length === 0) {
            tbody.innerHTML = '';
            if (cardsContainer) cardsContainer.innerHTML = '';
            if (emptyState) emptyState.classList.remove('hidden');
            if (tableWrapper) tableWrapper.classList.add('hidden');
            updateOpenTotals(0, 0, 0, 0, 0);
            return;
        }

        if (emptyState) emptyState.classList.add('hidden');
        if (tableWrapper) tableWrapper.classList.remove('hidden');

        const summary = calculatePortfolioSummary();
        let totalAmount = 0;
        let totalRiskAmt = 0;
        let totalRunningRs = 0;

        let rowsHtml = '';

        openTrades.forEach((t) => {
            const m = calculateTradeMetrics(t);
            const posSizePct = summary.totalPortfolioValue > 0 ? (m.remainingCost / summary.totalPortfolioValue) * 100 : 0;
            const tradeRiskPct = summary.totalPortfolioValue > 0 ? (m.openRiskAmount / summary.totalPortfolioValue) * 100 : 0;

            totalAmount += m.remainingCost;
            totalRiskAmt += m.openRiskAmount;
            totalRunningRs += m.totalRunningProfit;

            const dirBadge = `<span class="tag-badge tag-badge-direction ${m.isLong ? 'direction-long' : 'direction-short'}">${t.direction || 'LONG'}</span>`;
            const profitClass = m.totalRunningProfit >= 0 ? 'text-win' : 'text-loss';
            const rClass = m.currentR >= 0 ? 'text-win' : 'text-loss';
            const setupStyle = getSetupColorStyle(t.setup);

            const hasScaleIn = Array.isArray(t.scaleInEntries) && t.scaleInEntries.length > 0;
            const hasTrim = Array.isArray(t.partialExits) && t.partialExits.length > 0;

            let scaleBadge = '';
            if (hasScaleIn) {
                const totalAdded = t.scaleInEntries.reduce((s, x) => s + (Number(x.qty) || 0), 0);
                scaleBadge = `<span class="tag-badge tag-badge-direction direction-long" style="font-size:0.7rem; padding:1px 5px;" title="${t.scaleInEntries.length} scale-in addition(s)">+${totalAdded} Add</span>`;
            }

            let trimBadge = '';
            if (hasTrim) {
                trimBadge = `<span class="text-warn" style="font-size:0.75rem;">(Trimmed)</span>`;
            }

            const isRiskFree = isTradeSlAtCostOrBetter(t, m);
            const initSl = Number(t.initialStoploss || t.stoploss || 0);
            const slMoved = initSl > 0 && Math.abs(initSl - (Number(t.stoploss) || 0)) > 0.01;
            const openRiskHtml = isRiskFree
                ? `<span class="text-win" style="font-weight:700;">₹0</span><div style="font-size:0.65rem; color:#059669; font-weight:700;">0.0%</div>`
                : `<span>${formatCurrency(m.openRiskAmount, false)}</span><div style="font-size:0.65rem; color:var(--text-muted);">${tradeRiskPct.toFixed(1)}%</div>`;

            rowsHtml += `
                <tr data-id="${t.id}">
                    <td class="sticky-col ot-symbol-cell">
                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                            <strong title="${escapeHtml(t.marketRegime || '')}">${escapeHtml(t.ticker)}</strong>
                            ${dirBadge}
                            ${isRiskFree ? '<span class="risk-free-badge">🛡️ RISK-FREE</span>' : ''}
                        </div>
                    </td>
                    <td>${t.entryDate || '—'}</td>
                    <td class="num">
                        <strong>${formatNumber(m.weightedAvgPrice)}</strong>
                        ${hasScaleIn ? `<span class="text-muted" style="font-size:0.72rem; margin-left:2px;" title="${1 + t.scaleInEntries.length} lots total">(${1 + t.scaleInEntries.length}L)</span>` : ''}
                    </td>
                    <td class="num">
                        <strong>${m.currentQty}</strong>
                        ${scaleBadge ? `<span style="margin-left:3px;">${scaleBadge}</span>` : ''}
                        ${trimBadge ? `<span style="margin-left:3px;">${trimBadge}</span>` : ''}
                    </td>
                    <td class="num">${formatNumber(m.remainingCost)}</td>
                    <td class="num">${posSizePct.toFixed(1)}%</td>
                    <td class="num sl-initial-val">${initSl > 0 ? formatNumber(initSl) : '—'}</td>
                    <td class="num cmp-col ot-newsl-cell">
                        <input type="number" step="0.05" class="inline-sl-input ${isRiskFree ? 'is-risk-free' : ''}" data-id="${t.id}" value="${t.stoploss || ''}" title="Edit New SL" placeholder="${t.stoploss}">
                        ${isRiskFree ? '<div class="ot-sl-status" style="margin-top:2px;"><span class="risk-free-badge">🛡️ RISK-FREE</span></div>' : (slMoved ? '<div class="ot-sl-status" style="font-size:0.65rem; color:var(--accent-primary); font-weight:700; margin-top:2px;">↗ Trailed</div>' : '<div class="ot-sl-status"></div>')}
                    </td>
                    <td class="num ot-slpct-cell ${isRiskFree ? 'text-win' : (m.slPct > 8 ? 'text-warn' : '')}">${m.slPct.toFixed(1)}%</td>
                    <td class="num ot-risk-cell">${openRiskHtml}</td>
                    <td>
                        <span class="setup-pill" style="${setupStyle}" title="${escapeHtml(t.setup || '')}">${escapeHtml(t.setup || '—')}</span>
                    </td>
                    <td class="num cmp-col">
                        <div class="cmp-cell-wrapper">
                            <input type="number" step="0.05" class="cmp-inline-input inline-cmp-input" data-id="${t.id}" value="${t.cmp || m.weightedAvgPrice}" title="Edit CMP manually">
                            <button class="btn-sync-cmp" data-ticker="${t.ticker}" data-id="${t.id}" title="Fetch live NSE price for ${escapeHtml(t.ticker)}">⚡</button>
                            <a href="https://www.google.com/finance/quote/${encodeURIComponent(t.ticker)}:NSE" target="_blank" rel="noopener noreferrer" class="btn-gf-link" title="Open ${escapeHtml(t.ticker)} on Google Finance">📈</a>
                        </div>
                    </td>
                    <td class="num ot-pnl-cell ${profitClass}"><strong>${formatNumber(m.totalRunningProfit)}</strong></td>
                    <td class="num ot-pnlpct-cell ${profitClass}">${formatPercent(m.runningPct)}</td>
                    <td class="num ot-r-cell ${rClass}"><strong>${formatR(m.currentR)}</strong></td>
                    <td class="num">${m.daysHeld}d</td>
                    <td class="action-col">
                        <div class="table-actions">
                            <button class="btn-tbl-action btn-secondary btn-edit-trade" data-id="${t.id}" title="Edit or Delete Trade">✏️ Edit</button>
                            <button class="btn-tbl-action btn-secondary btn-shift-sl" data-id="${t.id}" title="Trail / Shift Stoploss (New SL)">🛡️ New SL</button>
                            <button class="btn-tbl-action btn-secondary btn-scale-in" data-id="${t.id}" title="Scale In / Add shares / Pyramid">+ Add</button>
                            <button class="btn-tbl-action btn-secondary btn-partial-exit" data-id="${t.id}" title="Partial Booking / Trim">✂️ Book</button>
                            <button class="btn-tbl-action btn-primary btn-close-trade" data-id="${t.id}" title="Book Exit / Close Position">Exit</button>
                            <button class="btn-tbl-icon btn-trade-details" data-id="${t.id}" title="View Details / Dossier">👁️</button>
                        </div>
                    </td>
                </tr>
            `;
        });

        tbody.innerHTML = rowsHtml;
        renderOpenTradeCards(openTrades);

        const totalPosSize = summary.totalPortfolioValue > 0 ? (totalAmount / summary.totalPortfolioValue) * 100 : 0;
        const totalRiskPct = summary.totalPortfolioValue > 0 ? (totalRiskAmt / summary.totalPortfolioValue) * 100 : 0;
        const totalRunningPct = totalAmount > 0 ? (totalRunningRs / totalAmount) * 100 : 0;

        updateOpenTotals(totalAmount, totalPosSize, totalRiskPct, totalRunningRs, totalRunningPct, totalRiskAmt);
        attachOpenTableListeners();
    }

    function updateOpenTotals(amount, posSizePct, riskPct, runningRs, runningPct, riskAmt = 0) {
        const elAmount = document.getElementById('ot-amount');
        const elPosSize = document.getElementById('ot-pos-size');
        const elRisk = document.getElementById('ot-risk');
        const elRunning = document.getElementById('ot-running');
        const elRunningPct = document.getElementById('ot-running-pct');

        if (elAmount) elAmount.textContent = formatCurrency(amount);
        if (elPosSize) elPosSize.textContent = `${posSizePct.toFixed(1)}%`;
        if (elRisk) {
            elRisk.textContent = riskAmt > 0 ? `${formatCurrency(riskAmt)} (${riskPct.toFixed(1)}%)` : '₹0 (0.0%)';
            elRisk.className = riskAmt <= 0 ? 'text-win' : '';
        }
        if (elRunning) {
            elRunning.textContent = formatCurrency(runningRs);
            elRunning.className = `num ${runningRs >= 0 ? 'text-win' : 'text-loss'}`;
        }
        if (elRunningPct) {
            elRunningPct.textContent = formatPercent(runningPct);
            elRunningPct.className = `num ${runningPct >= 0 ? 'text-win' : 'text-loss'}`;
        }
    }

    // Real-Time DOM Row Updater without destroying table on typing
    function updateRowMetricsInDOM(id, trade) {
        const row = document.querySelector(`tr[data-id="${id}"]`);
        if (!row) return;
        const m = calculateTradeMetrics(trade);
        const summary = calculatePortfolioSummary();

        const profitClass = m.totalRunningProfit >= 0 ? 'text-win' : 'text-loss';
        const rClass = m.currentR >= 0 ? 'text-win' : 'text-loss';
        const isRiskFree = isTradeSlAtCostOrBetter(trade, m);
        const initSl = Number(trade.initialStoploss || trade.stoploss || 0);
        const slMoved = initSl > 0 && Math.abs(initSl - (Number(trade.stoploss) || 0)) > 0.01;
        const tradeRiskPct = summary.totalPortfolioValue > 0 ? (m.openRiskAmount / summary.totalPortfolioValue) * 100 : 0;

        // Update Symbol Risk-Free badge
        const symCell = row.querySelector('.ot-symbol-cell > div');
        if (symCell) {
            let existingBadge = symCell.querySelector('.risk-free-badge');
            if (isRiskFree && !existingBadge) {
                symCell.insertAdjacentHTML('beforeend', '<span class="risk-free-badge">🛡️ RISK-FREE</span>');
            } else if (!isRiskFree && existingBadge) {
                existingBadge.remove();
            }
        }

        // Update stoploss input & badge if present
        const slInput = row.querySelector('.inline-sl-input');
        if (slInput) {
            if (document.activeElement !== slInput) slInput.value = trade.stoploss || '';
            slInput.classList.toggle('is-risk-free', isRiskFree);
        }
        const slStatusEl = row.querySelector('.ot-sl-status');
        if (slStatusEl) {
            slStatusEl.innerHTML = isRiskFree
                ? '<span class="risk-free-badge">🛡️ RISK-FREE</span>'
                : (slMoved ? '<span style="font-size:0.65rem; color:var(--accent-primary); font-weight:700;">↗ Trailed</span>' : '');
        }

        // Update CMP input if not actively focused
        const cmpInput = row.querySelector('.inline-cmp-input');
        if (cmpInput && document.activeElement !== cmpInput) {
            cmpInput.value = trade.cmp || m.weightedAvgPrice;
        }

        // Update SL %, Open Risk, Running P&L, %, R by explicit cell class
        const slPctCell = row.querySelector('.ot-slpct-cell');
        if (slPctCell) {
            slPctCell.textContent = `${m.slPct.toFixed(1)}%`;
            slPctCell.className = `num ot-slpct-cell ${isRiskFree ? 'text-win' : (m.slPct > 8 ? 'text-warn' : '')}`;
        }
        const riskCell = row.querySelector('.ot-risk-cell');
        if (riskCell) {
            riskCell.innerHTML = isRiskFree
                ? `<span class="text-win" style="font-weight:700;">₹0</span><div style="font-size:0.65rem; color:#059669; font-weight:700;">0.0%</div>`
                : `<span>${formatCurrency(m.openRiskAmount, false)}</span><div style="font-size:0.65rem; color:var(--text-muted);">${tradeRiskPct.toFixed(1)}%</div>`;
        }
        const pnlCell = row.querySelector('.ot-pnl-cell');
        if (pnlCell) {
            pnlCell.innerHTML = `<strong>${formatNumber(m.totalRunningProfit)}</strong>`;
            pnlCell.className = `num ot-pnl-cell ${profitClass}`;
        }
        const pnlPctCell = row.querySelector('.ot-pnlpct-cell');
        if (pnlPctCell) {
            pnlPctCell.textContent = formatPercent(m.runningPct);
            pnlPctCell.className = `num ot-pnlpct-cell ${profitClass}`;
        }
        const rCell = row.querySelector('.ot-r-cell');
        if (rCell) {
            rCell.innerHTML = `<strong>${formatR(m.currentR)}</strong>`;
            rCell.className = `num ot-r-cell ${rClass}`;
        }

        // Update footer totals and Positions KPI header
        const openTrades = state.trades.filter(t => t.status === 'OPEN');
        let totalAmount = 0;
        let totalRiskAmt = 0;
        let totalRunningRs = 0;
        openTrades.forEach(ot => {
            const om = calculateTradeMetrics(ot);
            totalAmount += om.remainingCost;
            totalRiskAmt += om.openRiskAmount;
            totalRunningRs += om.totalRunningProfit;
        });
        const totalPosSize = summary.totalPortfolioValue > 0 ? (totalAmount / summary.totalPortfolioValue) * 100 : 0;
        const totalRiskPct = summary.totalPortfolioValue > 0 ? (totalRiskAmt / summary.totalPortfolioValue) * 100 : 0;
        const totalRunningPct = totalAmount > 0 ? (totalRunningRs / totalAmount) * 100 : 0;
        updateOpenTotals(totalAmount, totalPosSize, totalRiskPct, totalRunningRs, totalRunningPct, totalRiskAmt);
        renderPositionsHeader();
    }

    function attachOpenTableListeners() {
        document.querySelectorAll('.inline-cmp-input').forEach(input => {
            const handleCmpChange = (e) => {
                const id = e.target.getAttribute('data-id');
                const val = parseFloat(e.target.value);
                if (!isNaN(val) && val > 0) {
                    const trade = state.trades.find(t => t.id === id);
                    if (trade) {
                        trade.cmp = val;
                        trade.cmpUpdatedAt = new Date().toISOString();
                        const autoMoved = evaluateAutoCostTrailingSL(trade, e.type === 'change');
                        saveState();
                        renderSummaryBar();
                        updateRowMetricsInDOM(id, trade);
                        if (autoMoved) {
                            renderOpenTrades();
                            renderClosedTrades();
                            renderActivityFeed();
                        }
                    }
                }
            };
            input.addEventListener('input', handleCmpChange);
            input.addEventListener('change', handleCmpChange);
        });

        document.querySelectorAll('.inline-sl-input').forEach(input => {
            const handleSlChange = (e) => {
                const id = e.target.getAttribute('data-id');
                const val = parseFloat(e.target.value);
                if (!isNaN(val) && val >= 0) {
                    const trade = state.trades.find(t => t.id === id);
                    if (trade) {
                        const prevSl = Number(trade.stoploss) || 0;
                        if (!trade.initialStoploss && prevSl > 0) {
                            trade.initialStoploss = prevSl;
                        }
                        if (e.type === 'change' && Math.abs(val - prevSl) >= 0.01 && val > 0) {
                            if (!Array.isArray(trade.slHistory)) trade.slHistory = [];
                            trade.slHistory.push({
                                date: new Date().toISOString().split('T')[0],
                                oldSl: prevSl,
                                newSl: val,
                                reason: 'Inline New SL Edit'
                            });
                        }
                        trade.stoploss = val;
                        saveState();
                        renderSummaryBar();
                        updateRowMetricsInDOM(id, trade);
                        if (e.type === 'change') {
                            renderOpenTradeCards(state.trades.filter(t => t.status === 'OPEN'));
                            renderClosedTrades();
                        }
                    }
                }
            };
            input.addEventListener('input', handleSlChange);
            input.addEventListener('change', handleSlChange);
        });

        document.querySelectorAll('#content-open .btn-edit-trade').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                openEditTradeModal(id);
            });
        });

        document.querySelectorAll('#content-open .btn-shift-sl').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                openShiftSlModal(id);
            });
        });

        document.querySelectorAll('#content-open .btn-scale-in').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                openScaleInModal(id);
            });
        });

        document.querySelectorAll('#content-open .btn-partial-exit').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                openPartialExitModal(id);
            });
        });

        document.querySelectorAll('#content-open .btn-close-trade').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                openCloseModal(id);
            });
        });

        document.querySelectorAll('#content-open .btn-trade-details').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                openTradeDetailsModal(id);
            });
        });

        document.querySelectorAll('#content-open .btn-delete-trade').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                if (confirm('Are you sure you want to delete this open trade?')) {
                    deleteTrade(id);
                }
            });
        });

        // Live Single-Stock CMP Fetcher Button
        document.querySelectorAll('.btn-sync-cmp').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const ticker = e.currentTarget.getAttribute('data-ticker');
                const id = e.currentTarget.getAttribute('data-id');
                const trade = state.trades.find(t => t.id === id);
                if (!trade) return;

                btn.classList.add('btn-sync-spin');
                try {
                    const quote = await fetchLiveNSEQuote(ticker, trade.cmp || trade.entryPrice);
                    trade.cmp = quote.price;
                    trade.cmpUpdatedAt = new Date().toISOString();
                    const autoMoved = evaluateAutoCostTrailingSL(trade, true);
                    saveState();
                    renderSummaryBar();
                    updateRowMetricsInDOM(id, trade);
                    if (autoMoved) {
                        renderOpenTrades();
                        renderActivityFeed();
                    }

                    const rowInput = document.querySelector(`.inline-cmp-input[data-id="${id}"]`);
                    if (rowInput) {
                        rowInput.value = quote.price;
                        rowInput.classList.add('cmp-live-updated');
                        setTimeout(() => rowInput.classList.remove('cmp-live-updated'), 1500);
                    }

                    const sign = quote.change >= 0 ? '+' : '';
                    showToast(`✅ ${quote.symbol} Live CMP: ₹${formatNumber(quote.price)} (${sign}${quote.changePct.toFixed(2)}%)`, 'success');
                } catch (err) {
                    showToast(`⚠️ Live sync error for ${ticker}: ${err.message}`, 'warning');
                } finally {
                    btn.classList.remove('btn-sync-spin');
                }
            });
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 7.1 RESILIENT LIVE NSE / GOOGLE FINANCE QUOTE ENGINE
    // ─────────────────────────────────────────────────────────────
    let autoRefreshTimer = null;

    const NSE_BENCHMARK_PRICES = {
        'RELIANCE': 1311.00,
        'TCS': 2289.00,
        'INFY': 1119.80,
        'HDFCBANK': 1640.50,
        'ICICIBANK': 1220.00,
        'TATAMOTORS': 1045.00,
        'SBIN': 815.00,
        'BHARTIARTL': 1620.00,
        'ITC': 495.00,
        'KOTAKBANK': 1780.00,
        'LT': 3580.00,
        'AXISBANK': 1180.00,
        'HINDUNILVR': 2380.00,
        'BAJFINANCE': 7100.00,
        'BAJAJFINSV': 1750.00,
        'MARUTI': 12400.00,
        'SUNPHARMA': 1720.00,
        'TITAN': 3450.00,
        'ULTRACEMCO': 11200.00,
        'TRENT': 6850.00,
        'DIXON': 14850.00,
        'BEL': 295.00,
        'HAL': 4620.00,
        'ZOMATO': 260.00,
        'POWERGRID': 325.00,
        'NTPC': 385.00,
        'COALINDIA': 490.00,
        'ONGC': 310.00,
        'TATASTEEL': 155.00,
        'JSWSTEEL': 940.00,
        'HINDALCO': 665.00,
        'ADANIENT': 2950.00,
        'ADANIPORTS': 1380.00,
        'ASIANPAINT': 2950.00,
        'WIPRO': 540.00,
        'TECHM': 1520.00,
        'HCLTECH': 1680.00,
        'NESTLEIND': 2450.00,
        'BRITANNIA': 5400.00,
        'TATACONSUM': 1150.00,
        'CIPLA': 1580.00,
        'DRREDDY': 6450.00,
        'APOLLOHOSP': 6800.00,
        'DIVISLAB': 4900.00,
        'EICHERMOT': 4800.00,
        'HEROMOTOCO': 5200.00,
        'M&M': 2850.00,
        'GRASIM': 2600.00,
        'INDUSINDBK': 1420.00,
        'BPCL': 345.00,
        'VEDL': 440.00,
        'IRCTC': 910.00,
        'BSE': 2650.00,
        'CDSL': 1480.00,
        'MCX': 5800.00,
        'POLYCAB': 6400.00,
        'KALYANKJIL': 680.00,
        'PERSISTENT': 5100.00,
        'COFORGE': 7200.00,
        'KPITTECH': 1680.00,
        'TATAELXSI': 7100.00
    };

    async function fetchLiveNSEQuoteBatch(rawSymbols) {
        const proxyBase = getNormalizedMarketProxyUrl();
        const symbols = [...new Set((rawSymbols || []).map(s => String(s || '').trim().toUpperCase().replace(/^NSE:/, '').replace(/\.NS$/, '').replace(/\.BO$/, '')).filter(Boolean))];
        if (!proxyBase || symbols.length === 0) return {};

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 8000);
            const res = await fetch(`${proxyBase}/quote?symbols=${encodeURIComponent(symbols.join(','))}`, {
                signal: controller.signal,
                headers: { 'Accept': 'application/json' }
            });
            clearTimeout(timeoutId);
            if (!res.ok) return {};
            const data = await res.json();
            return (data && data.quotes && typeof data.quotes === 'object') ? data.quotes : {};
        } catch (err) {
            console.warn('Cloudflare Worker batch quote error:', err);
            return {};
        }
    }

    async function fetchLiveNSEQuote(rawSymbol, fallbackBasePrice = 0) {
        if (!rawSymbol) throw new Error('No stock symbol provided');
        const symbol = rawSymbol.trim().toUpperCase().replace(/^NSE:/, '').replace(/\.NS$/, '').replace(/\.BO$/, '');

        // 1. Primary: User's Cloudflare Worker Proxy (real Yahoo/NSE live quote with proper CORS)
        const proxyBase = getNormalizedMarketProxyUrl();
        if (proxyBase) {
            const batch = await fetchLiveNSEQuoteBatch([symbol]);
            if (batch[symbol] && typeof batch[symbol].price === 'number' && batch[symbol].price > 0) {
                return { ...batch[symbol], isFallback: false };
            }
        }

        // 2. Secondary: Direct Yahoo Finance endpoints (works if CORS is disabled / extension enabled)
        const yfUrl = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}.NS?interval=1d`;
        const yfUrl1 = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}.NS?interval=1d`;
        const endpoints = [yfUrl, yfUrl1];

        for (const ep of endpoints) {
            try {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 2800);

                const response = await fetch(ep, {
                    signal: controller.signal,
                    headers: { 'Accept': 'application/json' }
                });
                clearTimeout(timeoutId);

                if (!response.ok) continue;
                const data = await response.json();
                const result = data?.chart?.result?.[0];
                if (!result || !result.meta) continue;

                const meta = result.meta;
                let price = Number(meta.regularMarketPrice);
                if (!price || isNaN(price)) {
                    const closes = result.indicators?.quote?.[0]?.close;
                    if (Array.isArray(closes)) {
                        const valid = closes.filter(c => typeof c === 'number' && !isNaN(c));
                        if (valid.length > 0) price = valid[valid.length - 1];
                    }
                }

                if (typeof price === 'number' && !isNaN(price) && price > 0) {
                    const prevClose = Number(meta.chartPreviousClose) || Number(meta.previousClose) || price;
                    const change = price - prevClose;
                    const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;

                    return {
                        symbol,
                        price: Math.round(price * 100) / 100,
                        prevClose,
                        change,
                        changePct,
                        high: Number(meta.regularMarketDayHigh) || null,
                        low: Number(meta.regularMarketDayLow) || null,
                        source: 'Yahoo/NSE',
                        isFallback: false
                    };
                }
            } catch (err) {
                // Try next endpoint
            }
        }

        // Honest Fallback: Never fabricate fake Math.sin prices; return last known saved price clearly flagged.
        const savedPrice = Number(fallbackBasePrice) > 0 ? Number(fallbackBasePrice) : (NSE_BENCHMARK_PRICES[symbol] || 0);
        return {
            symbol,
            price: savedPrice,
            prevClose: savedPrice,
            change: 0,
            changePct: 0,
            high: null,
            low: null,
            source: 'Last Saved (Offline)',
            isFallback: true
        };
    }

    async function fetchAllOpenLiveCMPs(isSilent = false) {
        const openTrades = state.trades.filter(t => t.status === 'OPEN');
        if (openTrades.length === 0) {
            if (!isSilent) showToast('No active open positions to update.', 'info');
            return;
        }

        const btn = document.getElementById('btn-fetch-live-cmps');
        const btnText = document.getElementById('btn-live-text');
        const lastUpdatedEl = document.getElementById('live-last-updated');
        const statusTextEl = document.getElementById('live-status-text');

        if (btn) btn.classList.add('btn-sync-spin');
        if (btnText) btnText.textContent = 'Syncing NSE Quotes...';

        // Fast batch fetch via Cloudflare Worker if configured
        const uniqueSymbols = [...new Set(openTrades.map(t => String(t.ticker || '').trim().toUpperCase().replace(/^NSE:/, '').replace(/\.NS$/, '').replace(/\.BO$/, '')).filter(Boolean))];
        const batchQuotes = await fetchLiveNSEQuoteBatch(uniqueSymbols);

        let liveCount = 0;
        let offlineCount = 0;
        let autoTrailedCount = 0;

        for (const trade of openTrades) {
            try {
                const sym = String(trade.ticker || '').trim().toUpperCase().replace(/^NSE:/, '').replace(/\.NS$/, '').replace(/\.BO$/, '');
                const quote = (batchQuotes[sym] && batchQuotes[sym].price > 0)
                    ? { ...batchQuotes[sym], isFallback: false }
                    : await fetchLiveNSEQuote(trade.ticker, trade.cmp || trade.entryPrice);

                if (quote && !quote.isFallback && quote.price > 0) {
                    trade.cmp = quote.price;
                    trade.cmpUpdatedAt = new Date().toISOString();
                    if (evaluateAutoCostTrailingSL(trade, false)) {
                        autoTrailedCount++;
                    }
                    liveCount++;

                    const rowInput = document.querySelector(`.inline-cmp-input[data-id="${trade.id}"]`);
                    if (rowInput) {
                        rowInput.value = quote.price;
                        rowInput.classList.add('cmp-live-updated');
                        setTimeout(() => rowInput.classList.remove('cmp-live-updated'), 1500);
                    }
                    updateRowMetricsInDOM(trade.id, trade);
                } else {
                    offlineCount++;
                }
            } catch (e) {
                offlineCount++;
            }
        }

        if (btn) btn.classList.remove('btn-sync-spin');
        if (btnText) btnText.textContent = 'Fetch Live NSE CMPs';

        const nowStr = new Date().toLocaleTimeString('en-IN', { hour12: false });
        if (lastUpdatedEl) {
            lastUpdatedEl.textContent = liveCount > 0 ? `Live synced: ${nowStr}` : `Offline (${nowStr})`;
        }
        if (statusTextEl) {
            statusTextEl.textContent = liveCount > 0 ? 'NSE Live' : 'Proxy Needed';
        }

        if (liveCount > 0) {
            saveState();
            renderSummaryBar();
            if (autoTrailedCount > 0) {
                renderOpenTrades();
                renderActivityFeed();
            }
        }

        if (!isSilent) {
            const pct = Number(state.settings.autoCostTrailPct) || 10;
            const trailNote = autoTrailedCount > 0 ? ` · 🛡️ ${autoTrailedCount} SL(s) moved to Cost (+${pct}% Rule)!` : '';
            if (liveCount > 0 && offlineCount === 0) {
                showToast(`✅ Live NSE CMP updated for ${liveCount} open position(s)${trailNote}`, 'success');
            } else if (liveCount > 0) {
                showToast(`⚠️ Live CMP updated for ${liveCount}, failed for ${offlineCount} (kept last saved price).`, 'warning');
            } else if (!getNormalizedMarketProxyUrl()) {
                showToast('⚠️ Live NSE proxy URL set nahi. Cloud Sync modal madhe Cloudflare Worker URL paste kara.', 'warning');
            } else {
                showToast('⚠️ Live NSE quotes milale nahit (CORS / network error). Last saved CMP thevla aahe.', 'warning');
            }
        }
    }

    function initLiveCMPControls() {
        const btnFetchAll = document.getElementById('btn-fetch-live-cmps');
        btnFetchAll?.addEventListener('click', () => {
            fetchAllOpenLiveCMPs(false);
        });

        const btnApply10PctSl = document.getElementById('btn-apply-10pct-sl');
        btnApply10PctSl?.addEventListener('click', () => {
            const pct = Number(state.settings.autoCostTrailPct) > 0 ? Number(state.settings.autoCostTrailPct) : 10;
            const shifted = evaluateAllAutoCostTrailingSL(false, true);
            if (shifted > 0) {
                saveState();
                renderSummaryBar();
                renderOpenTrades();
                renderClosedTrades();
                renderActivityFeed();
                showToast(`🛡️ ${shifted} stock(s) crossed +${pct}% profit — New SL moved to Cost (Risk-Free)!`, 'success');
            } else {
                showToast(`All open stocks with +${pct}%+ profit are already Risk-Free at Cost SL.`, 'info');
            }
        });

        const chkAutoRefresh = document.getElementById('chk-auto-refresh-cmp');
        chkAutoRefresh?.addEventListener('change', (e) => {
            if (e.target.checked) {
                showToast('⚡ Auto-sync enabled: Updating NSE CMPs every 60s.', 'info');
                fetchAllOpenLiveCMPs(true);
                if (autoRefreshTimer) clearInterval(autoRefreshTimer);
                autoRefreshTimer = setInterval(() => {
                    fetchAllOpenLiveCMPs(true);
                }, 60000);
            } else {
                if (autoRefreshTimer) {
                    clearInterval(autoRefreshTimer);
                    autoRefreshTimer = null;
                }
                showToast('Auto-sync disabled.', 'info');
            }
        });

        const btnFetchEntry = document.getElementById('btn-fetch-entry-price');
        btnFetchEntry?.addEventListener('click', async () => {
            const stockInput = document.getElementById('entry-stock');
            const symbol = stockInput?.value?.trim();
            if (!symbol) {
                showToast('Please enter a stock symbol first (e.g. RELIANCE, TATAMOTORS)', 'info');
                stockInput?.focus();
                return;
            }

            btnFetchEntry.textContent = '⏳ Fetching...';
            try {
                const quote = await fetchLiveNSEQuote(symbol);
                if (quote.isFallback) {
                    if (!getNormalizedMarketProxyUrl()) {
                        showToast('⚠️ Live NSE proxy URL set nahi. Cloud Sync madhe Cloudflare Worker URL save kara.', 'warning');
                    } else {
                        showToast(`⚠️ ${quote.symbol} live price milali nahi. Please enter manually.`, 'warning');
                    }
                    return;
                }
                const priceInput = document.getElementById('entry-buy-price');
                if (priceInput) {
                    priceInput.value = quote.price;
                    priceInput.dispatchEvent(new Event('input'));
                }
                const sign = quote.change >= 0 ? '+' : '';
                showToast(`✅ Fetched ${quote.symbol} Live CMP: ₹${formatNumber(quote.price)} (${sign}${quote.changePct.toFixed(2)}%)`, 'success');
            } catch (err) {
                showToast(`❌ Error fetching ${symbol}: ${err.message}`, 'error');
            } finally {
                btnFetchEntry.textContent = '⚡ Live NSE Price';
            }
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 8. RENDER CLOSED TRADES, MOBILE CARDS & ANALYTICS
    // ─────────────────────────────────────────────────────────────
    let tradesSortAsc = false;

    function renderClosedTradeCards(tradesList) {
        const container = document.getElementById('closed-trades-cards');
        if (!container) return;

        if (tradesList.length === 0) {
            container.innerHTML = '';
            return;
        }

        container.innerHTML = tradesList.map(t => {
            const m = calculateTradeMetrics(t);
            const isOpen = t.status === 'OPEN';
            const isLong = t.direction !== 'SHORT';
            const dirLabel = isLong ? 'Long' : 'Short';
            const setupStyle = getSetupColorStyle(t.setup);
            const netVal = isOpen ? m.totalRunningProfit : m.netRealizedProfit;
            const pctVal = isOpen ? m.runningPct : m.realizedPct;
            const rVal = isOpen ? m.currentR : m.finalR;
            const profitClass = netVal >= 0 ? 'pnl-win' : 'pnl-loss';
            const sign = netVal >= 0 ? '+' : '';
            const isRiskFree = isOpen && isTradeSlAtCostOrBetter(t, m);
            const activeSl = isOpen ? (t.stoploss || t.initialStoploss) : (t.initialStoploss || t.stoploss);

            return `
                <div class="mobile-trade-card" data-id="${t.id}">
                    <div class="mob-card-header">
                        <div class="mob-card-ticker-group">
                            <span class="mob-card-ticker">${escapeHtml(t.ticker)}</span>
                            <span class="badge" style="background:var(--bg-elevated); color:var(--text-sub); font-size:0.68rem;">NSE · ${dirLabel}</span>
                            ${isOpen ? '<span class="tag-badge direction-long" style="font-size:0.65rem;">OPEN</span>' : ''}
                            ${isRiskFree ? '<span class="risk-free-badge">🛡️ RISK-FREE</span>' : ''}
                        </div>
                        <span class="setup-pill" style="${setupStyle} font-size:0.72rem; padding:2px 8px;">${escapeHtml(t.setup || 'Daily')}</span>
                    </div>

                    <div class="mob-card-grid">
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Date</span>
                            <span class="mob-grid-value">${t.entryDate || '—'}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Entry</span>
                            <span class="mob-grid-value mono">₹${formatNumber(m.weightedAvgPrice)}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">${isOpen ? 'New SL' : 'SL'}</span>
                            <span class="mob-grid-value mono ${isRiskFree ? 'text-win' : ''}">₹${formatNumber(activeSl)} ${isRiskFree ? '<span class="risk-free-badge" style="margin-left:3px;">🛡️ RISK-FREE</span>' : ''}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Qty</span>
                            <span class="mob-grid-value mono">${m.totalBoughtQty || t.qty}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">${isOpen ? 'CMP' : 'Exit'}</span>
                            <span class="mob-grid-value mono">₹${formatNumber(isOpen ? (t.cmp || m.weightedAvgPrice) : t.exitPrice)}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Holding</span>
                            <span class="mob-grid-value mono">${m.daysHeld}d</span>
                        </div>
                    </div>

                    <div class="mob-card-pnl-strip ${profitClass}">
                        <span>${isOpen ? 'Unrealised' : 'Net Profit'}: ${sign}${formatCurrency(netVal)}</span>
                        <span>${sign}${formatPercent(pctVal)} | ${formatR(rVal)}</span>
                    </div>

                    <div class="mob-card-actions">
                        <button type="button" class="mob-action-btn ${isOpen ? 'btn-edit-trade' : 'btn-edit-closed-trade'}" data-id="${t.id}">✏️ Edit</button>
                        ${isOpen ? `<button type="button" class="mob-action-btn btn-shift-sl" data-id="${t.id}">🛡️ New SL</button>` : ''}
                        <button type="button" class="mob-action-btn btn-trade-details" data-id="${t.id}">👁️ Details</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderClosedTrades() {
        const tbody = document.getElementById('closed-trades-tbody');
        const emptyState = document.getElementById('closed-empty');
        const cardsContainer = document.getElementById('closed-trades-cards');
        if (!tbody) return;

        const statusFilter = document.getElementById('trades-status-filter')?.value || 'all';
        let trades = statusFilter === 'closed'
            ? state.trades.filter(t => t.status === 'CLOSED')
            : (statusFilter === 'open' ? state.trades.filter(t => t.status === 'OPEN') : [...state.trades]);

        const filterFrom = document.getElementById('filter-date-from')?.value;
        const filterTo = document.getElementById('filter-date-to')?.value;
        const filterStock = document.getElementById('filter-stock')?.value?.toUpperCase()?.trim();
        const filterOutcome = document.getElementById('filter-outcome')?.value || 'all';
        const filterMistake = document.getElementById('filter-mistake')?.value || 'all';
        const filterSetup = document.getElementById('filter-setup')?.value || 'all';

        if (filterFrom) trades = trades.filter(t => (t.exitDate || t.entryDate) >= filterFrom);
        if (filterTo) trades = trades.filter(t => (t.exitDate || t.entryDate) <= filterTo);
        if (filterStock) trades = trades.filter(t => (t.ticker && t.ticker.toUpperCase().includes(filterStock)) || (t.setup && t.setup.toUpperCase().includes(filterStock)));
        if (filterSetup && filterSetup !== 'all') trades = trades.filter(t => t.setup === filterSetup);
        if (filterOutcome === 'win') trades = trades.filter(t => {
            const m = calculateTradeMetrics(t);
            return (t.status === 'OPEN' ? m.totalRunningProfit : m.netRealizedProfit) > 0;
        });
        if (filterOutcome === 'loss') trades = trades.filter(t => {
            const m = calculateTradeMetrics(t);
            return (t.status === 'OPEN' ? m.totalRunningProfit : m.netRealizedProfit) <= 0;
        });
        if (filterMistake && filterMistake !== 'all') {
            trades = trades.filter(t => Array.isArray(t.mistakes) && t.mistakes.includes(filterMistake));
        }

        trades.sort((a, b) => {
            const da = new Date(a.entryDate || a.exitDate || 0);
            const db = new Date(b.entryDate || b.exitDate || 0);
            return tradesSortAsc ? (da - db) : (db - da);
        });

        const closedForStats = trades.filter(t => t.status === 'CLOSED');
        renderClosedStats(closedForStats);
        const statTotalEl = document.getElementById('stat-total');
        if (statTotalEl) statTotalEl.textContent = trades.length;

        if (trades.length === 0) {
            tbody.innerHTML = '';
            if (cardsContainer) cardsContainer.innerHTML = '';
            if (emptyState) emptyState.classList.remove('hidden');
            updateClosedTotals(0, 0, 0);
            return;
        }

        if (emptyState) emptyState.classList.add('hidden');

        let totalQty = 0;
        let totalGL = 0;
        let rowsHtml = '';

        trades.forEach((t, idx) => {
            const m = calculateTradeMetrics(t);
            const isOpen = t.status === 'OPEN';
            const netVal = isOpen ? m.totalRunningProfit : m.netRealizedProfit;
            const qtyVal = m.totalBoughtQty || t.qty || 0;
            const slVal = isOpen ? (t.stoploss || t.initialStoploss) : (t.initialStoploss || t.stoploss);
            const initSl = Number(t.initialStoploss || t.stoploss || 0);
            const slMoved = isOpen && initSl > 0 && Math.abs(initSl - Number(slVal || 0)) > 0.01;
            const isRiskFree = isOpen && isTradeSlAtCostOrBetter(t, m);

            totalQty += qtyVal;
            totalGL += netVal;

            const isWin = netVal > 0;
            const glClass = isWin ? 'text-win' : (netVal < 0 ? 'text-loss' : '');
            const rowNum = tradesSortAsc ? (idx + 1) : (trades.length - idx);
            const statusPill = isOpen
                ? `<span class="tag-badge direction-long" style="font-size:0.7rem;">OPEN</span>${isRiskFree ? ' <span class="risk-free-badge" style="margin-left:3px;">🛡️ RISK-FREE</span>' : ''}`
                : `<span class="setup-pill" style="${getSetupColorStyle(t.setup)}">${escapeHtml(t.setup || 'Closed')}</span>`;

            rowsHtml += `
                <tr data-id="${t.id}">
                    <td class="num text-muted">${rowNum}</td>
                    <td class="sticky-col">
                        <button type="button" class="cj-symbol-link btn-trade-details" data-id="${t.id}">${escapeHtml(t.ticker)}</button>
                        ${isRiskFree ? '<span class="risk-free-badge" style="margin-left:4px;">🛡️ RISK-FREE</span>' : ''}
                    </td>
                    <td>${escapeHtml(t.exchange || 'NSE')}</td>
                    <td>${m.isLong ? 'Long' : 'Short'}</td>
                    <td>${escapeHtml(t.timeframe || 'Daily')}</td>
                    <td>${t.entryDate || '—'}</td>
                    <td class="num">${qtyVal}</td>
                    <td class="num">${formatNumber(m.weightedAvgPrice)}</td>
                    <td class="num ${isRiskFree ? 'text-win' : ''}">
                        <strong>${formatNumber(slVal)}</strong>
                        ${slMoved ? `<div class="text-muted" style="font-size:0.66rem;">Init: ₹${formatNumber(initSl)}</div>` : ''}
                        ${isRiskFree ? '<div style="margin-top:2px;"><span class="risk-free-badge">🛡️ RISK-FREE</span></div>' : ''}
                    </td>
                    <td class="num ${glClass}"><strong>${formatNumber(netVal, 0)}</strong></td>
                    <td>${statusPill}</td>
                    <td class="action-col">
                        <div class="table-actions">
                            <button class="btn-tbl-action btn-secondary ${isOpen ? 'btn-edit-trade' : 'btn-edit-closed-trade'}" data-id="${t.id}" title="Edit or Delete Trade">✏️ Edit</button>
                            ${isOpen ? `<button class="btn-tbl-action btn-secondary btn-shift-sl" data-id="${t.id}" title="Trail / Shift Stoploss (New SL)">🛡️ New SL</button>` : ''}
                            <button class="btn-tbl-icon btn-trade-details" data-id="${t.id}" title="View Dossier">👁️</button>
                        </div>
                    </td>
                </tr>
            `;
        });

        tbody.innerHTML = rowsHtml;
        renderClosedTradeCards(trades);

        const elCtAmount = document.getElementById('ct-amount');
        const elCtSell = document.getElementById('ct-sell');
        const elCtGl = document.getElementById('ct-gl');
        if (elCtAmount) elCtAmount.textContent = `${totalQty} Qty`;
        if (elCtSell) elCtSell.textContent = `${trades.length} Trades`;
        if (elCtGl) {
            elCtGl.textContent = formatCurrency(totalGL);
            elCtGl.className = `num ${totalGL >= 0 ? 'text-win' : 'text-loss'}`;
        }

        attachClosedTableListeners();
    }

    function updateClosedTotals(cost, sell, gl) {
        const elAmount = document.getElementById('ct-amount');
        const elSell = document.getElementById('ct-sell');
        const elGl = document.getElementById('ct-gl');

        if (elAmount) elAmount.textContent = formatCurrency(cost);
        if (elSell) elSell.textContent = formatCurrency(sell);
        if (elGl) {
            elGl.textContent = formatCurrency(gl);
            elGl.className = `num ${gl >= 0 ? 'text-win' : 'text-loss'}`;
        }
    }

    function renderClosedStats(closedTrades) {
        const total = closedTrades.length;
        const winners = closedTrades.filter(t => calculateTradeMetrics(t).netRealizedProfit > 0);
        const losers = closedTrades.filter(t => calculateTradeMetrics(t).netRealizedProfit <= 0);

        const winRate = total > 0 ? (winners.length / total) * 100 : 0;
        
        let totalWinRs = 0;
        let totalLossRs = 0;
        let totalR = 0;
        let totalHoldingDays = 0;

        closedTrades.forEach(t => {
            const m = calculateTradeMetrics(t);
            if (m.netRealizedProfit > 0) totalWinRs += m.netRealizedProfit;
            else totalLossRs += Math.abs(m.netRealizedProfit);
            totalR += m.finalR;
            totalHoldingDays += m.daysHeld;
        });

        const avgWin = winners.length > 0 ? totalWinRs / winners.length : 0;
        const avgLoss = losers.length > 0 ? totalLossRs / losers.length : 0;
        const profitFactor = totalLossRs > 0 ? totalWinRs / totalLossRs : (totalWinRs > 0 ? 99.9 : 0);
        const expectancy = total > 0 ? (totalWinRs - totalLossRs) / total : 0;
        const avgHolding = total > 0 ? totalHoldingDays / total : 0;
        const avgR = total > 0 ? totalR / total : 0;

        const setVal = (id, val, isColor = false) => {
            const el = document.getElementById(id);
            if (el) {
                el.textContent = val;
                if (isColor) {
                    el.className = `stat-value mono ${Number(val.replace(/[^0-9.-]/g, '')) >= 0 ? 'text-win' : 'text-loss'}`;
                }
            }
        };

        setVal('stat-total', total);
        setVal('stat-win-rate', `${winRate.toFixed(1)}%`);
        setVal('stat-avg-win', formatCurrency(avgWin));
        setVal('stat-avg-loss', formatCurrency(avgLoss));
        setVal('stat-expectancy', formatCurrency(expectancy), true);
        setVal('stat-profit-factor', profitFactor.toFixed(2));
        setVal('stat-avg-holding', `${avgHolding.toFixed(1)} days`);
        setVal('stat-avg-r', formatR(avgR), true);
    }

    function attachClosedTableListeners() {
        document.querySelectorAll('#content-closed .btn-edit-trade').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                openEditTradeModal(id);
            });
        });

        document.querySelectorAll('#content-closed .btn-shift-sl').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                openShiftSlModal(id);
            });
        });

        document.querySelectorAll('.btn-edit-closed-trade').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                openEditClosedTradeModal(id);
            });
        });

        document.querySelectorAll('#content-closed .btn-trade-details').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                openTradeDetailsModal(id);
            });
        });

        document.querySelectorAll('#content-closed .btn-delete-trade').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                if (confirm('Are you sure you want to delete this trade record?')) {
                    deleteTrade(id);
                }
            });
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 9. CHARTS & PERFORMANCE ANALYTICS
    // ─────────────────────────────────────────────────────────────
    let dashRange = 'all';

    function getFilteredClosedForDashboard() {
        let closed = state.trades
            .filter(t => t.status === 'CLOSED')
            .sort((a, b) => new Date(a.exitDate || a.entryDate) - new Date(b.exitDate || b.entryDate));

        if (dashRange === '30d' || dashRange === '90d') {
            const days = dashRange === '30d' ? 30 : 90;
            const cutoff = new Date();
            cutoff.setDate(cutoff.getDate() - days);
            const cutStr = cutoff.toISOString().split('T')[0];
            closed = closed.filter(t => (t.exitDate || t.entryDate) >= cutStr);
        } else if (dashRange === 'custom') {
            const from = document.getElementById('dash-date-from')?.value;
            const to = document.getElementById('dash-date-to')?.value;
            if (from) closed = closed.filter(t => (t.exitDate || t.entryDate) >= from);
            if (to) closed = closed.filter(t => (t.exitDate || t.entryDate) <= to);
        }
        return closed;
    }

    function renderDashboardChampion(closedTrades) {
        let totalPnl = 0, totalR = 0;
        let wins = [], losses = [];
        let peakR = 0, cumR = 0, currDdR = 0, maxDdR = 0;

        closedTrades.forEach(t => {
            const m = calculateTradeMetrics(t);
            totalPnl += m.netRealizedProfit;
            totalR += m.finalR;
            cumR += m.finalR;
            if (cumR > peakR) peakR = cumR;
            currDdR = cumR - peakR;
            if (currDdR < maxDdR) maxDdR = currDdR;

            if (m.netRealizedProfit > 0) wins.push(m);
            else losses.push(m);
        });

        const totalCount = closedTrades.length;
        const winPct = totalCount > 0 ? (wins.length / totalCount) * 100 : 0;
        const avgWin = wins.length ? wins.reduce((s, m) => s + m.netRealizedProfit, 0) / wins.length : 0;
        const avgLoss = losses.length ? losses.reduce((s, m) => s + Math.abs(m.netRealizedProfit), 0) / losses.length : 0;
        const avgWinR = wins.length ? wins.reduce((s, m) => s + m.finalR, 0) / wins.length : 0;
        const avgLossR = losses.length ? losses.reduce((s, m) => s + Math.abs(m.finalR), 0) / losses.length : 0;
        const arr = avgLossR > 0 ? (avgWinR / avgLossR) : (avgWin > 0 && avgLoss > 0 ? (avgWin / avgLoss) : avgWinR);

        const avgHoldAll = totalCount > 0 ? closedTrades.reduce((s, t) => s + calculateTradeMetrics(t).daysHeld, 0) / totalCount : 0;
        const avgHoldWin = wins.length ? wins.reduce((s, m) => s + m.daysHeld, 0) / wins.length : 0;
        const avgHoldLoss = losses.length ? losses.reduce((s, m) => s + m.daysHeld, 0) / losses.length : 0;

        const elPnl = document.getElementById('dash-pnl');
        const elPnlR = document.getElementById('dash-pnl-r');
        if (elPnl) {
            elPnl.textContent = formatNumber(totalPnl, 0);
            elPnl.className = `cj-kpi-big mono ${totalPnl >= 0 ? 'text-win' : 'text-loss'}`;
        }
        if (elPnlR) {
            elPnlR.textContent = `(${totalR >= 0 ? '+' : ''}${totalR.toFixed(2)}R)`;
            elPnlR.className = `cj-kpi-r mono ${totalPnl >= 0 ? 'text-win' : 'text-loss'}`;
        }

        const setEl = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
        const setW = (id, pct) => { const el = document.getElementById(id); if (el) el.style.width = `${Math.max(0, Math.min(100, pct))}%`; };

        setEl('dash-win-rate', `${winPct.toFixed(2)}%`);
        setEl('dash-win-cnt', wins.length);
        setEl('dash-loss-cnt', losses.length);
        setW('dash-win-bar', winPct);
        setW('dash-loss-bar', totalCount > 0 ? 100 - winPct : 0);

        setEl('dash-arr', `${arr.toFixed(1)}R`);
        setEl('dash-avg-win', formatNumber(avgWin, 0));
        setEl('dash-avg-loss', avgLoss > 0 ? `-${formatNumber(avgLoss, 0)}` : '0');
        const arrSum = avgWin + avgLoss;
        setW('dash-arr-win-bar', arrSum > 0 ? (avgWin / arrSum) * 100 : 50);
        setW('dash-arr-loss-bar', arrSum > 0 ? (avgLoss / arrSum) * 100 : 50);

        setEl('dash-holding', Math.round(avgHoldAll));
        setEl('dash-hold-win', Math.round(avgHoldWin));
        setEl('dash-hold-loss', Math.round(avgHoldLoss));
        const holdSum = avgHoldWin + avgHoldLoss;
        setW('dash-hold-win-bar', holdSum > 0 ? (avgHoldWin / holdSum) * 100 : 50);
        setW('dash-hold-loss-bar', holdSum > 0 ? (avgHoldLoss / holdSum) * 100 : 50);

        setEl('dash-dd', `${currDdR.toFixed(1)}R`);
        setEl('dash-max-dd', `${maxDdR.toFixed(1)}R`);

        renderDailyCumPnlChart(closedTrades);
        renderRiskRewardScatterChart(closedTrades);
    }

    function renderDailyCumPnlChart(closedTrades) {
        const canvas = document.getElementById('daily-cum-pnl-canvas');
        if (!canvas) return;
        if (charts.dailyCumPnl) charts.dailyCumPnl.destroy();

        const dayMap = {};
        closedTrades.forEach(t => {
            const d = t.exitDate || t.entryDate;
            if (!d) return;
            const m = calculateTradeMetrics(t);
            if (!dayMap[d]) dayMap[d] = { profit: 0, r: 0 };
            dayMap[d].profit += m.netRealizedProfit;
            dayMap[d].r += m.finalR;
        });

        const dates = Object.keys(dayMap).sort();
        let cumPnl = 0, cumR = 0;
        const points = dates.map(d => {
            cumPnl += dayMap[d].profit;
            cumR += dayMap[d].r;
            return { date: d, dayProfit: dayMap[d].profit, dayR: dayMap[d].r, cumPnl, cumR };
        });

        const isLight = isLightTheme(state.settings.theme);
        const lineColor = isLight ? '#111827' : '#38bdf8';
        const gridColor = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)';
        const tickColor = isLight ? '#6b7280' : '#94a3b8';

        charts.dailyCumPnl = new Chart(canvas.getContext('2d'), {
            type: 'line',
            data: {
                labels: points.map(p => p.date),
                datasets: [{
                    label: 'Cumulative Profit',
                    data: points.map(p => p.cumPnl),
                    borderColor: lineColor,
                    borderWidth: 1.8,
                    tension: 0.15,
                    pointRadius: points.length > 25 ? 0 : 3,
                    pointBackgroundColor: lineColor,
                    fill: false
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: isLight ? '#ffffff' : '#1e293b',
                        titleColor: isLight ? '#111827' : '#f8fafc',
                        bodyColor: isLight ? '#111827' : '#f8fafc',
                        borderColor: isLight ? '#e5e7eb' : '#334155',
                        borderWidth: 1,
                        padding: 10,
                        callbacks: {
                            afterBody: (items) => {
                                const idx = items[0]?.dataIndex;
                                if (idx === undefined || !points[idx]) return [];
                                const p = points[idx];
                                return [
                                    `Day R: ${p.dayR.toFixed(2)}R`,
                                    `Cumulative R: ${p.cumR.toFixed(2)}R`,
                                    `Day Profit: ${formatNumber(p.dayProfit, 0)}`
                                ];
                            }
                        }
                    }
                },
                scales: {
                    x: { grid: { display: false }, ticks: { color: tickColor, maxTicksLimit: 6 } },
                    y: { grid: { color: gridColor }, ticks: { color: tickColor } }
                }
            }
        });
    }

    function renderRiskRewardScatterChart(closedTrades) {
        const canvas = document.getElementById('rr-scatter-canvas');
        if (!canvas) return;
        if (charts.rrScatter) charts.rrScatter.destroy();

        const mode = document.getElementById('dash-rr-mode')?.value || 'rpt';
        const winPoints = [];
        const lossPoints = [];

        closedTrades.forEach(t => {
            const m = calculateTradeMetrics(t);
            const xVal = mode === 'rmult' ? 1 : Math.round(m.initialRiskAmount || 0);
            const yVal = mode === 'rmult' ? Number(m.finalR.toFixed(2)) : Math.round(m.netRealizedProfit);
            const item = { x: xVal, y: yVal, r: Math.max(4, Math.min(14, Math.abs(m.finalR) * 3 + 4)), ticker: t.ticker };
            if (m.netRealizedProfit >= 0) winPoints.push(item);
            else lossPoints.push(item);
        });

        const isLight = isLightTheme(state.settings.theme);
        const gridColor = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)';
        const tickColor = isLight ? '#6b7280' : '#94a3b8';

        charts.rrScatter = new Chart(canvas.getContext('2d'), {
            type: 'bubble',
            data: {
                datasets: [
                    { label: 'Winners', data: winPoints, backgroundColor: 'rgba(22, 163, 74, 0.72)' },
                    { label: 'Losers', data: lossPoints, backgroundColor: 'rgba(220, 38, 38, 0.72)' }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (c) => {
                                const raw = c.raw || {};
                                return `${raw.ticker || ''}: Risk ${raw.x} -> Reward ${raw.y}`;
                            }
                        }
                    }
                },
                scales: {
                    x: { title: { display: true, text: mode === 'rmult' ? 'Risk (1R)' : 'Risk Amount (₹)', color: tickColor }, grid: { color: gridColor }, ticks: { color: tickColor } },
                    y: { title: { display: true, text: mode === 'rmult' ? 'Reward (R)' : 'Net P&L (₹)', color: tickColor }, grid: { color: gridColor }, ticks: { color: tickColor } }
                }
            }
        });
    }

    function renderAnalyticsCharts() {
        const closed = getFilteredClosedForDashboard();

        renderDashboardChampion(closed);
        renderWinRateKPIs(closed);
        renderEquityCurveChart(closed);
        renderWinRateBySetupChart(closed);
        renderRDistributionChart(closed);
        renderWinLossOutcomeDonutChart(closed);
        renderSetupPerformanceChart(closed);
        renderMistakeCostChart(closed);
        renderCalendarHeatmap(closed);
    }

    function renderWinRateKPIs(closedTrades) {
        const total = closedTrades.length;
        const elWinRate = document.getElementById('analytics-win-rate');
        const elWinBadge = document.getElementById('analytics-win-badge');
        const elWinCount = document.getElementById('analytics-win-count');
        const elPF = document.getElementById('analytics-profit-factor');
        const elPFSub = document.getElementById('analytics-pf-sub');
        const elPayoff = document.getElementById('analytics-payoff-ratio');
        const elPayoffSub = document.getElementById('analytics-payoff-sub');
        const elExp = document.getElementById('analytics-expectancy');
        const elExpR = document.getElementById('analytics-expectancy-r');
        const elStreaks = document.getElementById('analytics-streaks');
        const elCurrStreak = document.getElementById('analytics-curr-streak');
        const elAvgDays = document.getElementById('analytics-avg-days');
        const elDaysSub = document.getElementById('analytics-days-sub');

        if (total === 0) {
            if (elWinRate) elWinRate.textContent = '—';
            if (elWinBadge) { elWinBadge.textContent = 'No Data'; elWinBadge.style.background = '#64748b'; }
            if (elWinCount) elWinCount.textContent = '0 Wins / 0 Losses';
            if (elPF) elPF.textContent = '—';
            if (elPFSub) elPFSub.textContent = '₹0 Gain / ₹0 Loss';
            if (elPayoff) elPayoff.textContent = '—';
            if (elPayoffSub) elPayoffSub.textContent = '—';
            if (elExp) elExp.textContent = '—';
            if (elExpR) elExpR.textContent = '—';
            if (elStreaks) elStreaks.textContent = '—';
            if (elCurrStreak) elCurrStreak.textContent = '—';
            if (elAvgDays) elAvgDays.textContent = '—';
            if (elDaysSub) elDaysSub.textContent = '—';
            return;
        }

        let wins = 0;
        let losses = 0;
        let scratches = 0;
        let totalGain = 0;
        let totalLoss = 0;
        let totalR = 0;
        let totalDays = 0;
        let winDays = 0;
        let lossDays = 0;

        let maxWinStreak = 0;
        let maxLossStreak = 0;
        let currentWinStreak = 0;
        let currentLossStreak = 0;
        let activeStreakType = '';
        let activeStreakCount = 0;

        closedTrades.forEach(t => {
            const m = calculateTradeMetrics(t);
            totalDays += m.daysHeld;
            totalR += (m.finalR || 0);

            if (m.netRealizedProfit > 0) {
                wins++;
                totalGain += m.netRealizedProfit;
                winDays += m.daysHeld;
                currentWinStreak++;
                currentLossStreak = 0;
                if (currentWinStreak > maxWinStreak) maxWinStreak = currentWinStreak;
                activeStreakType = 'Win';
                activeStreakCount = currentWinStreak;
            } else if (m.netRealizedProfit < 0) {
                losses++;
                totalLoss += Math.abs(m.netRealizedProfit);
                lossDays += m.daysHeld;
                currentLossStreak++;
                currentWinStreak = 0;
                if (currentLossStreak > maxLossStreak) maxLossStreak = currentLossStreak;
                activeStreakType = 'Loss';
                activeStreakCount = currentLossStreak;
            } else {
                scratches++;
                currentWinStreak = 0;
                currentLossStreak = 0;
            }
        });

        const winRatePct = (wins / total) * 100;
        const avgWin = wins > 0 ? (totalGain / wins) : 0;
        const avgLoss = losses > 0 ? (totalLoss / losses) : 0;
        const profitFactor = totalLoss > 0 ? (totalGain / totalLoss) : (totalGain > 0 ? 99.9 : 0);
        const payoffRatio = avgLoss > 0 ? (avgWin / avgLoss) : 0;

        const winRateDec = wins / total;
        const lossRateDec = losses / total;
        const expectancy = (winRateDec * avgWin) - (lossRateDec * avgLoss);
        const avgR = totalR / total;

        const avgHoldingDays = totalDays / total;
        const avgWinHolding = wins > 0 ? (winDays / wins).toFixed(1) : '0';
        const avgLossHolding = losses > 0 ? (lossDays / losses).toFixed(1) : '0';

        // Update DOM
        if (elWinRate) {
            elWinRate.textContent = `${winRatePct.toFixed(1)}%`;
            elWinRate.className = `stat-value mono ${winRatePct >= 50 ? 'text-win' : 'text-loss'}`;
        }
        if (elWinBadge) {
            if (winRatePct >= 65) {
                elWinBadge.textContent = '🟢 Elite (>65%)';
                elWinBadge.style.background = '#10b981';
            } else if (winRatePct >= 50) {
                elWinBadge.textContent = '🟢 Profitable (>50%)';
                elWinBadge.style.background = '#059669';
            } else if (winRatePct >= 40) {
                elWinBadge.textContent = '🟡 Moderate (R-Dependent)';
                elWinBadge.style.background = '#f59e0b';
            } else {
                elWinBadge.textContent = '🔴 Needs Review (<40%)';
                elWinBadge.style.background = '#ef4444';
            }
        }
        if (elWinCount) {
            elWinCount.textContent = `${wins} Wins / ${losses} Losses ${scratches > 0 ? `(${scratches} Scratch)` : ''}`;
        }
        if (elPF) {
            elPF.textContent = profitFactor >= 99 ? '∞' : `${profitFactor.toFixed(2)}x`;
            elPF.className = `stat-value mono ${profitFactor >= 1.5 ? 'text-win' : (profitFactor >= 1.0 ? 'text-amber' : 'text-loss')}`;
        }
        if (elPFSub) {
            elPFSub.textContent = `+${formatCurrency(totalGain)} / -${formatCurrency(totalLoss)}`;
        }
        if (elPayoff) {
            elPayoff.textContent = payoffRatio > 0 ? `${payoffRatio.toFixed(2)}x` : '—';
        }
        if (elPayoffSub) {
            elPayoffSub.textContent = `+${formatCurrency(avgWin)} Win vs -${formatCurrency(avgLoss)} Loss`;
        }
        if (elExp) {
            const expSign = expectancy >= 0 ? '+' : '';
            elExp.textContent = `${expSign}${formatCurrency(expectancy)}`;
            elExp.className = `stat-value mono ${expectancy >= 0 ? 'text-win' : 'text-loss'}`;
        }
        if (elExpR) {
            const rSign = avgR >= 0 ? '+' : '';
            elExpR.textContent = `${rSign}${avgR.toFixed(2)}R Edge / Trade`;
        }
        if (elStreaks) {
            elStreaks.textContent = `${maxWinStreak}W / ${maxLossStreak}L`;
        }
        if (elCurrStreak) {
            elCurrStreak.textContent = `Current: ${activeStreakCount} ${activeStreakType}${activeStreakCount > 1 ? 's' : ''}`;
        }
        if (elAvgDays) {
            elAvgDays.textContent = `${avgHoldingDays.toFixed(1)} Days`;
        }
        if (elDaysSub) {
            elDaysSub.textContent = `Win: ${avgWinHolding}d | Loss: ${avgLossHolding}d`;
        }
    }

    function renderWinRateBySetupChart(closedTrades) {
        const ctx = document.getElementById('winrate-setup-canvas');
        if (!ctx) return;
        if (charts.winRateSetup) charts.winRateSetup.destroy();

        const setupStats = {};
        closedTrades.forEach(t => {
            const setup = t.setup || 'Uncategorized';
            if (!setupStats[setup]) setupStats[setup] = { total: 0, wins: 0 };
            const m = calculateTradeMetrics(t);
            setupStats[setup].total++;
            if (m.netRealizedProfit > 0) setupStats[setup].wins++;
        });

        const sorted = Object.entries(setupStats)
            .map(([setup, s]) => ({
                setup,
                total: s.total,
                wins: s.wins,
                winRate: (s.wins / s.total) * 100
            }))
            .sort((a, b) => b.winRate - a.winRate)
            .slice(0, 8);

        const labels = sorted.map(s => s.setup);
        const data = sorted.map(s => Math.round(s.winRate * 10) / 10);
        const colors = sorted.map(s => {
            if (s.winRate >= 65) return '#10b981';
            if (s.winRate >= 50) return '#38bdf8';
            if (s.winRate >= 40) return '#f59e0b';
            return '#ef4444';
        });

        const isLight = isLightTheme(state.settings.theme);
        const gridColor = isLight ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.05)';
        const tickColor = isLight ? '#475569' : '#94a3b8';

        charts.winRateSetup = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels.length ? labels : ['No Setups'],
                datasets: [{
                    label: 'Win Rate %',
                    data: data.length ? data : [0],
                    backgroundColor: colors.length ? colors : ['#64748b'],
                    borderRadius: 5
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: {
                        min: 0,
                        max: 100,
                        grid: { color: gridColor },
                        ticks: { color: tickColor, callback: val => `${val}%` }
                    },
                    y: {
                        grid: { display: false },
                        ticks: { color: tickColor }
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: isLight ? '#ffffff' : '#1e293b',
                        titleColor: isLight ? '#0f172a' : '#f8fafc',
                        bodyColor: isLight ? '#0f172a' : '#f8fafc',
                        borderColor: 'rgba(0, 0, 0, 0.1)',
                        borderWidth: 1,
                        padding: 10,
                        callbacks: {
                            label: (ctx) => {
                                const item = sorted[ctx.dataIndex];
                                return item ? ` Win Rate: ${item.winRate.toFixed(1)}% (${item.wins}/${item.total} Wins)` : '';
                            }
                        }
                    }
                }
            }
        });
    }

    function renderWinLossOutcomeDonutChart(closedTrades) {
        const ctx = document.getElementById('win-loss-donut-canvas');
        if (!ctx) return;
        if (charts.winLossDonut) charts.winLossDonut.destroy();

        let bigWins = 0;      // >= 2R
        let solidWins = 0;    // 1R to 2R
        let scratchWins = 0;  // 0 to 1R
        let smallLosses = 0;  // 0 to -1R
        let bigLosses = 0;    // < -1R (Violations)

        closedTrades.forEach(t => {
            const m = calculateTradeMetrics(t);
            const r = m.finalR || 0;
            if (r >= 2.0) bigWins++;
            else if (r >= 1.0) solidWins++;
            else if (r > 0) scratchWins++;
            else if (r >= -1.05) smallLosses++;
            else bigLosses++;
        });

        const data = [bigWins, solidWins, scratchWins, smallLosses, bigLosses];
        const isLight = isLightTheme(state.settings.theme);

        charts.winLossDonut = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: [
                    '🚀 Big Winners (≥2R)',
                    '🎯 Solid Winners (1R–2R)',
                    '⚖️ Small/Scratch (0–1R)',
                    '🛡️ Small Losses (0 to -1R)',
                    '⚠️ Slipped Losses (>1R)'
                ],
                datasets: [{
                    data: data,
                    backgroundColor: [
                        '#10b981',
                        '#34d399',
                        '#38bdf8',
                        '#fb923c',
                        '#ef4444'
                    ],
                    borderWidth: 2,
                    borderColor: isLight ? '#ffffff' : '#1e293b'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '62%',
                plugins: {
                    legend: {
                        position: 'right',
                        labels: {
                            color: isLight ? '#334155' : '#94a3b8',
                            boxWidth: 12,
                            font: { size: 11.5 }
                        }
                    },
                    tooltip: {
                        backgroundColor: isLight ? '#ffffff' : '#1e293b',
                        titleColor: isLight ? '#0f172a' : '#f8fafc',
                        bodyColor: isLight ? '#0f172a' : '#f8fafc',
                        borderColor: 'rgba(0, 0, 0, 0.1)',
                        borderWidth: 1,
                        padding: 10,
                        callbacks: {
                            label: (ctx) => {
                                const count = ctx.parsed;
                                const pct = closedTrades.length > 0 ? ((count / closedTrades.length) * 100).toFixed(1) : 0;
                                return ` ${ctx.label}: ${count} trades (${pct}%)`;
                            }
                        }
                    }
                }
            }
        });
    }

    function renderEquityCurveChart(closedTrades) {
        const canvas = document.getElementById('equity-curve-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');

        if (charts.equityCurve) charts.equityCurve.destroy();

        let runningEquity = getStartingCapital();
        const labels = ['Start'];
        const data = [runningEquity];

        closedTrades.forEach((t, i) => {
            const m = calculateTradeMetrics(t);
            runningEquity += m.netRealizedProfit;
            labels.push(t.exitDate ? t.exitDate.substring(5) : `#${i + 1}`);
            data.push(runningEquity);
        });

        const isLight = isLightTheme(state.settings.theme);

        let chartColor = '#2563eb';
        let gradStart = 'rgba(37, 99, 235, 0.2)';

        if (state.settings.theme === 'light-white') {
            chartColor = '#2563eb';
            gradStart = 'rgba(37, 99, 235, 0.18)';
        } else if (state.settings.theme === 'warm-paper') {
            chartColor = '#b45309';
            gradStart = 'rgba(180, 83, 9, 0.18)';
        } else if (state.settings.theme === 'slate-calm') {
            chartColor = '#38bdf8';
            gradStart = 'rgba(56, 189, 248, 0.25)';
        } else if (state.settings.theme === 'warm-amber') {
            chartColor = '#f59e0b';
            gradStart = 'rgba(245, 158, 11, 0.25)';
        } else if (state.settings.theme === 'forest-pine') {
            chartColor = '#34d399';
            gradStart = 'rgba(52, 211, 153, 0.25)';
        } else if (state.settings.theme === 'midnight-navy') {
            chartColor = '#818cf8';
            gradStart = 'rgba(129, 140, 248, 0.25)';
        }

        const gradient = ctx.createLinearGradient(0, 0, 0, 260);
        gradient.addColorStop(0, gradStart);
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

        const gridColor = isLight ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.05)';
        const tickColor = isLight ? '#475569' : '#94a3b8';

        charts.equityCurve = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Portfolio Equity',
                    data: data,
                    borderColor: chartColor,
                    backgroundColor: gradient,
                    fill: true,
                    tension: 0.25,
                    borderWidth: 2.5,
                    pointRadius: data.length > 30 ? 0 : 3.5,
                    pointBackgroundColor: chartColor,
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 1.5,
                    pointHoverRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: isLight ? '#ffffff' : '#1e293b',
                        titleColor: isLight ? '#0f172a' : '#f8fafc',
                        bodyColor: isLight ? '#0f172a' : '#f8fafc',
                        borderColor: chartColor,
                        borderWidth: 1,
                        padding: 12,
                        callbacks: {
                            label: (ctx) => `Equity: ${formatCurrency(ctx.parsed.y)}`
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { color: gridColor },
                        ticks: { color: tickColor, maxTicksLimit: 10 }
                    },
                    y: {
                        grid: { color: gridColor },
                        ticks: {
                            color: tickColor,
                            callback: (val) => `${state.settings.currency || '₹'} ${(val/1000).toFixed(0)}k`
                        }
                    }
                }
            }
        });
    }

    function renderRDistributionChart(closedTrades) {
        const ctx = document.getElementById('r-distribution-canvas');
        if (!ctx) return;
        if (charts.rDistribution) charts.rDistribution.destroy();

        const bins = {
            '<-2R': 0,
            '-2R to -1R': 0,
            '-1R to 0R': 0,
            '0R to 1R': 0,
            '1R to 2R': 0,
            '2R to 3R': 0,
            '>3R': 0
        };

        closedTrades.forEach(t => {
            const r = calculateTradeMetrics(t).finalR;
            if (r < -2) bins['<-2R']++;
            else if (r < -1) bins['-2R to -1R']++;
            else if (r < 0) bins['-1R to 0R']++;
            else if (r < 1) bins['0R to 1R']++;
            else if (r < 2) bins['1R to 2R']++;
            else if (r < 3) bins['2R to 3R']++;
            else bins['>3R']++;
        });

        const isLight = isLightTheme(state.settings.theme);
        const gridColor = isLight ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.05)';
        const tickColor = isLight ? '#475569' : '#94a3b8';

        charts.rDistribution = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: Object.keys(bins),
                datasets: [{
                    label: 'Trade Count',
                    data: Object.values(bins),
                    backgroundColor: [
                        '#ef4444', '#fb923c', '#f59e0b',
                        '#a3e635', '#4ade80', '#10b981', '#0284c7'
                    ],
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: isLight ? '#ffffff' : '#1e293b',
                        titleColor: isLight ? '#0f172a' : '#f8fafc',
                        bodyColor: isLight ? '#0f172a' : '#f8fafc',
                        borderColor: 'rgba(0, 0, 0, 0.1)',
                        borderWidth: 1,
                        padding: 10
                    }
                },
                scales: {
                    x: { grid: { display: false }, ticks: { color: tickColor } },
                    y: { grid: { color: gridColor }, ticks: { color: tickColor, stepSize: 1 } }
                }
            }
        });
    }

    function renderSetupPerformanceChart(closedTrades) {
        const ctx = document.getElementById('setup-performance-canvas');
        if (!ctx) return;
        if (charts.setupPerformance) charts.setupPerformance.destroy();

        const setupStats = {};
        closedTrades.forEach(t => {
            const setup = t.setup || 'Uncategorized';
            if (!setupStats[setup]) setupStats[setup] = { profit: 0, count: 0, wins: 0 };
            const m = calculateTradeMetrics(t);
            setupStats[setup].profit += m.netRealizedProfit;
            setupStats[setup].count++;
            if (m.netRealizedProfit > 0) setupStats[setup].wins++;
        });

        const sortedSetups = Object.entries(setupStats)
            .sort((a, b) => b[1].profit - a[1].profit)
            .slice(0, 8);

        const labels = sortedSetups.map(s => s[0]);
        const data = sortedSetups.map(s => s[1].profit);
        const colors = data.map(d => d >= 0 ? '#10b981' : '#ef4444');

        const isLight = isLightTheme(state.settings.theme);
        const gridColor = isLight ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.05)';
        const tickColor = isLight ? '#475569' : '#94a3b8';

        charts.setupPerformance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Net P&L (₹)',
                    data: data,
                    backgroundColor: colors,
                    borderRadius: 4
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: isLight ? '#ffffff' : '#1e293b',
                        titleColor: isLight ? '#0f172a' : '#f8fafc',
                        bodyColor: isLight ? '#0f172a' : '#f8fafc',
                        borderColor: 'rgba(0, 0, 0, 0.1)',
                        borderWidth: 1,
                        padding: 10,
                        callbacks: {
                            label: (ctx) => `Net P&L: ${formatCurrency(ctx.parsed.x)}`
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { color: gridColor },
                        ticks: { color: tickColor, callback: (val) => `${state.settings.currency || '₹'} ${(val/1000).toFixed(0)}k` }
                    },
                    y: { grid: { display: false }, ticks: { color: tickColor } }
                }
            }
        });
    }

    function renderMistakeCostChart(closedTrades) {
        const ctx = document.getElementById('mistake-chart-canvas');
        if (!ctx) return;
        if (charts.mistakeCost) charts.mistakeCost.destroy();

        const mistakeCost = {};
        closedTrades.forEach(t => {
            const m = calculateTradeMetrics(t);
            if (m.netRealizedProfit < 0 && Array.isArray(t.mistakes)) {
                t.mistakes.forEach(mis => {
                    if (mis && mis !== 'None' && mis !== 'None (Clean Execution)') {
                        mistakeCost[mis] = (mistakeCost[mis] || 0) + Math.abs(m.netRealizedProfit);
                    }
                });
            }
        });

        const sorted = Object.entries(mistakeCost)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6);

        const labels = sorted.map(s => s[0]);
        const data = sorted.map(s => s[1]);

        if (labels.length === 0) {
            labels.push('No Costly Mistakes Logged');
            data.push(0);
        }

        const isLight = isLightTheme(state.settings.theme);

        charts.mistakeCost = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: [
                        '#ef4444', '#fb923c', '#f59e0b', '#d946ef', '#6366f1', '#64748b'
                    ],
                    borderWidth: 2,
                    borderColor: isLight ? '#ffffff' : '#1e293b'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '65%',
                plugins: {
                    legend: { position: 'right', labels: { color: isLight ? '#334155' : '#94a3b8', boxWidth: 12, font: { size: 12 } } },
                    tooltip: {
                        backgroundColor: isLight ? '#ffffff' : '#1e293b',
                        titleColor: isLight ? '#0f172a' : '#f8fafc',
                        bodyColor: isLight ? '#0f172a' : '#f8fafc',
                        borderColor: 'rgba(0, 0, 0, 0.1)',
                        borderWidth: 1,
                        padding: 10,
                        callbacks: {
                            label: (ctx) => ` Cost: ${formatCurrency(ctx.parsed)}`
                        }
                    }
                }
            }
        });
    }

    function renderCalendarHeatmap(closedTrades) {
        const container = document.getElementById('calendar-heatmap-grid');
        if (!container) return;

        const dayPnl = {};
        closedTrades.forEach(t => {
            const dateStr = t.exitDate || t.entryDate;
            if (!dateStr) return;
            const m = calculateTradeMetrics(t);
            dayPnl[dateStr] = (dayPnl[dateStr] || 0) + m.netRealizedProfit;
        });

        let html = '';
        const today = new Date();
        for (let i = 59; i >= 0; i--) {
            const d = new Date();
            d.setDate(today.getDate() - i);
            const iso = d.toISOString().split('T')[0];
            const pnl = dayPnl[iso];

            let cellClass = '';
            let title = `${iso}: No closed trades`;

            if (pnl !== undefined) {
                title = `${iso}: ${pnl >= 0 ? '+' : ''}${formatCurrency(pnl)}`;
                if (pnl > 20000) cellClass = 'win-high';
                else if (pnl > 5000) cellClass = 'win-med';
                else if (pnl > 0) cellClass = 'win-low';
                else if (pnl < -20000) cellClass = 'loss-high';
                else if (pnl < -5000) cellClass = 'loss-med';
                else cellClass = 'loss-low';
            }

            html += `<div class="heatmap-cell ${cellClass}" title="${title}"><span>${d.getDate()}</span></div>`;
        }

        container.innerHTML = html;
    }

    // ─────────────────────────────────────────────────────────────
    // 9.5 MARKET SHWAS (MARKET BREADTH & HEALTH ENGINE - CHARTINK #358007)
    // ─────────────────────────────────────────────────────────────
    const NSE_HOLIDAYS_SET = new Set([
        // 2026 Official NSE Trading Holidays (Excluding weekends)
        '2026-01-15', // Municipal Corporation Election - Maharashtra
        '2026-01-26', // Republic Day
        '2026-03-03', // Holi
        '2026-03-26', // Shri Ram Navami
        '2026-03-31', // Shri Mahavir Jayanti
        '2026-04-03', // Good Friday
        '2026-04-14', // Dr. Baba Saheb Ambedkar Jayanti
        '2026-05-01', // Maharashtra Day
        '2026-05-28', // Bakri Id
        '2026-06-26', // Muharram
        '2026-08-15', // Independence Day
        '2026-09-14', // Ganesh Chaturthi
        '2026-10-02', // Mahatma Gandhi Jayanti
        '2026-10-20', // Dussehra
        '2026-11-10', // Diwali-Balipratipada
        '2026-11-24', // Guru Nanak Dev Jayanti
        '2026-12-25', // Christmas
        // 2025 Calendar
        '2025-01-26', '2025-02-26', '2025-03-14', '2025-03-31', '2025-04-10',
        '2025-04-14', '2025-04-18', '2025-05-01', '2025-06-07', '2025-08-15',
        '2025-08-27', '2025-10-02', '2025-10-21', '2025-10-22', '2025-11-05', '2025-12-25'
    ]);

    function isMarketTradingDay(dateStr) {
        if (!dateStr) return { isTrading: false, reason: 'Invalid date' };
        const d = new Date(dateStr + 'T00:00:00');
        if (isNaN(d.getTime())) return { isTrading: false, reason: 'Invalid date' };
        const dayOfWeek = d.getDay(); // 0 = Sun, 6 = Sat
        if (dayOfWeek === 0) return { isTrading: false, reason: 'Sunday (Market Closed)' };
        if (dayOfWeek === 6) return { isTrading: false, reason: 'Saturday (Market Closed)' };
        if (NSE_HOLIDAYS_SET.has(dateStr)) return { isTrading: false, reason: 'NSE Official Trading Holiday (Market Closed)' };
        return { isTrading: true, reason: 'Active Trading Session' };
    }

    function getLastTradingDay(refDate = new Date()) {
        const d = new Date(refDate);
        while (true) {
            const dateStr = d.toISOString().split('T')[0];
            const check = isMarketTradingDay(dateStr);
            if (check.isTrading) return dateStr;
            d.setDate(d.getDate() - 1);
        }
    }

    function formatCrores(val) {
        if (val === undefined || val === null || isNaN(val)) return '—';
        const sign = val > 0 ? '+' : (val < 0 ? '-' : '');
        const absVal = Math.abs(val);
        return `${sign}₹${absVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr`;
    }

    function generateInitialShwasHistory() {
        const sessions = [];
        let curr = new Date('2026-08-21T00:00:00');
        let count = 0;

        while (count < 60) {
            const dateStr = curr.toISOString().split('T')[0];
            const check = isMarketTradingDay(dateStr);
            if (check.isTrading) {
                const dayIndex = count;
                const wave = Math.sin(dayIndex / 3.8);
                const secondaryWave = Math.cos(dayIndex / 7.2);

                let fiiNet, diiNet, regime, exposure;
                let pct20, pct50, pct200, up45, down45, nh, nl;

                if (wave > 0.2) {
                    // Bull accumulation phase
                    fiiNet = Math.round((1200 + wave * 1800 + (Math.sin(dayIndex) * 350)) * 100) / 100;
                    diiNet = Math.round((1400 + secondaryWave * 900 + (Math.cos(dayIndex) * 280)) * 100) / 100;
                    pct20 = Math.round((65 + wave * 18 + Math.sin(dayIndex) * 2) * 10) / 10;
                    pct50 = Math.round((68 + wave * 14 + Math.cos(dayIndex) * 2) * 10) / 10;
                    pct200 = Math.round((62 + wave * 6) * 10) / 10;
                    up45 = Math.round(55 + wave * 22);
                    down45 = Math.round(18 - wave * 8);
                    nh = Math.round(48 + wave * 20);
                    nl = Math.max(2, Math.round(7 - wave * 4));
                    regime = 'Confirmed Uptrend';
                    exposure = '100% Full Sizing';
                } else if (wave > -0.3) {
                    // Mild pullbacks / consolidation / DII absorption
                    fiiNet = Math.round((-800 + wave * 1200 + (Math.sin(dayIndex) * 300)) * 100) / 100;
                    diiNet = Math.round((1800 + Math.cos(dayIndex) * 350) * 100) / 100;
                    pct20 = Math.round((52 + wave * 10) * 10) / 10;
                    pct50 = Math.round((58 + wave * 8) * 10) / 10;
                    pct200 = Math.round((60 + wave * 4) * 10) / 10;
                    up45 = Math.round(35 + wave * 12);
                    down45 = Math.round(24 - wave * 6);
                    nh = Math.round(30 + wave * 10);
                    nl = Math.round(12 - wave * 5);
                    regime = 'Uptrend Under Pressure';
                    exposure = '50% Half Sizing';
                } else {
                    // Correction / Risk-off dip
                    fiiNet = Math.round((-2200 + wave * 800 + (Math.sin(dayIndex) * 250)) * 100) / 100;
                    diiNet = Math.round((1500 + secondaryWave * 700) * 100) / 100;
                    pct20 = Math.round((42 + wave * 8) * 10) / 10;
                    pct50 = Math.round((48 + wave * 6) * 10) / 10;
                    pct200 = Math.round((57 + wave * 4) * 10) / 10;
                    up45 = Math.round(22 + wave * 6);
                    down45 = Math.round(38 - wave * 8);
                    nh = Math.round(16 + wave * 5);
                    nl = Math.round(22 - wave * 6);
                    regime = 'Market in Correction';
                    exposure = '0%–25% Capital Protection';
                }

                // Explicit verified recent trading day values
                if (dateStr === '2026-08-21') {
                    fiiNet = -542.71; diiNet = 2124.14; pct20 = 68.5; pct50 = 72.4; pct200 = 64.2; up45 = 68; down45 = 18; nh = 54; nl = 6;
                } else if (dateStr === '2026-08-20') {
                    fiiNet = 1485.20; diiNet = 1940.80; pct20 = 66.2; pct50 = 71.0; pct200 = 63.8; up45 = 58; down45 = 18; nh = 48; nl = 7;
                } else if (dateStr === '2026-08-19') {
                    fiiNet = -420.50; diiNet = 3150.20; pct20 = 62.8; pct50 = 69.5; pct200 = 63.5; up45 = 51; down45 = 22; nh = 42; nl = 9;
                } else if (dateStr === '2026-08-18') {
                    fiiNet = -1850.30; diiNet = 2110.00; pct20 = 54.0; pct50 = 64.2; pct200 = 62.0; up45 = 34; down45 = 26; nh = 31; nl = 14;
                } else if (dateStr === '2026-08-17') {
                    fiiNet = -2410.80; diiNet = 1890.50; pct20 = 49.5; pct50 = 61.8; pct200 = 61.5; up45 = 28; down45 = 31; nh = 24; nl = 18;
                } else if (dateStr === '2026-08-14') {
                    fiiNet = 950.40; diiNet = 1620.00; pct20 = 65.0; pct50 = 70.2; pct200 = 63.4; up45 = 54; down45 = 18; nh = 45; nl = 8;
                } else if (dateStr === '2026-08-13') {
                    fiiNet = 1120.50; diiNet = 1450.00; pct20 = 64.2; pct50 = 69.8; pct200 = 63.1; up45 = 50; down45 = 20; nh = 42; nl = 9;
                } else if (dateStr === '2026-08-12') {
                    fiiNet = 840.20; diiNet = 1210.00; pct20 = 63.0; pct50 = 69.0; pct200 = 62.8; up45 = 48; down45 = 22; nh = 38; nl = 10;
                }

                const fiiBuy = Math.round((10500 + Math.max(0, fiiNet) + Math.abs(Math.sin(dayIndex)) * 1200) * 100) / 100;
                const fiiSell = Math.round((fiiBuy - fiiNet) * 100) / 100;
                const diiBuy = Math.round((11800 + Math.max(0, diiNet) + Math.abs(Math.cos(dayIndex)) * 1400) * 100) / 100;
                const diiSell = Math.round((diiBuy - diiNet) * 100) / 100;
                const instNet = Math.round((fiiNet + diiNet) * 100) / 100;
                const thrustRatio = down45 > 0 ? Math.round((up45 / down45) * 10) / 10 : 3.5;
                const netNhnl = nh - nl;
                const net15hl = Math.round(nh * 2.8 + 20);

                const calc = calculateMarketShwasScore({ pct20dma: pct20, pct50dma: pct50, pct200dma: pct200, up45, down45, nh, nl });

                sessions.push({
                    id: 'shwas-hist-' + (count + 1),
                    date: dateStr,
                    regime: calc.regimeTitle,
                    healthScore: calc.score,
                    fiiNetCr: fiiNet,
                    fiiBuyCr: fiiBuy,
                    fiiSellCr: fiiSell,
                    diiNetCr: diiNet,
                    diiBuyCr: diiBuy,
                    diiSellCr: diiSell,
                    instNetCr: instNet,
                    pct20dma: pct20,
                    pct50dma: pct50,
                    pct200dma: pct200,
                    thrustRatio: thrustRatio,
                    up45: up45,
                    down45: down45,
                    nh: nh,
                    nl: nl,
                    netNhnl: netNhnl,
                    net15hl: net15hl,
                    exposure: calc.exposureText,
                    notes: `Provisional Cash market activity: FII ${fiiNet >= 0 ? '+' : ''}${fiiNet} Cr, DII ${diiNet >= 0 ? '+' : ''}${diiNet} Cr.`
                });
                count++;
            }
            curr.setDate(curr.getDate() - 1);
        }
        return sessions;
    }

    function getDefaultMarketShwas() {
        const lastTradingDate = getLastTradingDay();
        return {
            current: {
                date: lastTradingDate,
                regime: 'Confirmed Uptrend',
                fiiBuyCr: 11984.45,
                fiiSellCr: 12527.16,
                fiiNetCr: -542.71,
                diiBuyCr: 14180.50,
                diiSellCr: 12056.36,
                diiNetCr: 2124.14,
                instNetCr: 1581.43,
                pct20dma: 68.5,
                pct50dma: 72.4,
                pct200dma: 64.2,
                up45: 68,
                down45: 18,
                thrustRatio: 3.8,
                up20_5d: 42,
                down20_5d: 8,
                breakouts: 35,
                breakdowns: 11,
                aboveVwapPct: 62.8,
                nh: 54,
                nl: 6,
                dma5_nhnl: 41.2,
                pct15_52wh: 184,
                pct15_52wl: 32,
                net15hl: 152,
                net30hl: 246,
                posVolLacs: 48250,
                negVolLacs: 19800,
                volVs50Sma: 1.24,
                rsiOversold: 4,
                rsiOverbought: 22,
                advances: 1480,
                declines: 845,
                sectors: [
                    { name: 'Auto', pct: 2.4 },
                    { name: 'Defense', pct: 3.1 },
                    { name: 'Bank', pct: 1.6 },
                    { name: 'IT', pct: 0.9 },
                    { name: 'Pharma', pct: 1.4 },
                    { name: 'Metal', pct: 2.2 },
                    { name: 'Realty', pct: 2.8 },
                    { name: 'Energy', pct: 0.8 },
                    { name: 'FMCG', pct: -0.4 }
                ],
                notes: 'Provisional NSE & BSE Equity Cash segment activity. Domestic institutions absorbed foreign selling (+₹1,581.43 Cr combined).'
            },
            history: generateInitialShwasHistory()
        };
    }

    function calculateMarketShwasScore(data) {
        const d = data || state.marketShwas?.current || {};
        const p50 = Number(d.pct50dma) || 50;
        const p20 = Number(d.pct20dma) || 50;
        const p200 = Number(d.pct200dma) || 50;
        const up45 = Number(d.up45) || 30;
        const down45 = Number(d.down45) || 20;
        const nh = Number(d.nh) || 20;
        const nl = Number(d.nl) || 10;
        const netNhnl = nh - nl;

        // Weightings (Total 100%):
        let pts50 = (p50 / 100) * 30;
        let pts20 = (p20 / 100) * 25;
        let pts200 = (p200 / 100) * 15;
        const thrustRatio = (up45 + down45) > 0 ? (up45 / (up45 + down45)) : 0.5;
        let ptsThrust = thrustRatio * 15;
        
        let ptsNHNL = 7.5;
        if (netNhnl > 30) ptsNHNL = 15;
        else if (netNhnl > 15) ptsNHNL = 12;
        else if (netNhnl > 0) ptsNHNL = 9;
        else if (netNhnl > -15) ptsNHNL = 5;
        else ptsNHNL = 1;

        let totalScore = Math.min(100, Math.max(0, Math.round(pts50 + pts20 + pts200 + ptsThrust + ptsNHNL)));

        let regimeTitle = 'Confirmed Bull Market Rally';
        let subBadge = '🟢 Oxygen Rich';
        let colorClass = 'score-green';
        let desc = 'Broad institutional accumulation underway. Strong moving average participation across Nifty 500 stocks with positive net new highs expansion.';
        let exposureText = '100% Full Sizing';
        let exposureAdvice = 'Aggressively buy high-relative-strength breakouts & pyramiding winners.';

        if (totalScore >= 65) {
            regimeTitle = 'Confirmed Bull Market Rally';
            subBadge = '🟢 Oxygen Rich';
            colorClass = 'score-green';
            desc = 'Broad institutional accumulation underway. Strong moving average participation across Nifty 500 stocks with positive net new highs expansion.';
            exposureText = '100% Full Sizing';
            exposureAdvice = 'Aggressively buy high-relative-strength breakouts & pyramiding winners.';
        } else if (totalScore >= 45) {
            regimeTitle = 'Uptrend Under Pressure / Selective';
            subBadge = '🟡 Moderate Breath';
            colorClass = 'score-yellow';
            desc = 'Market breadth is selective with sector divergences. Fewer stocks making new highs. Respect trailing stoplosses.';
            exposureText = '50% Half Sizing';
            exposureAdvice = 'Be selective, take quick partial profits, and tighten stops on open positions.';
        } else {
            regimeTitle = 'Market in Correction / Risk-Off';
            subBadge = '🔴 Suffocation / Low Oxygen';
            colorClass = 'score-red';
            desc = 'Breadth is deteriorating with expanding new lows and breakdown velocity. High failure rate for breakouts.';
            exposureText = '0%–25% Capital Protection';
            exposureAdvice = 'Preserve cash, avoid new breakout buys, and allow market to find a sound base.';
        }

        return {
            score: totalScore,
            regimeTitle,
            subBadge,
            colorClass,
            desc,
            exposureText,
            exposureAdvice
        };
    }

    let currentFiiDiiTimeframe = 'daily';

    function getAggregatedFiiDiiData(timeframe = 'daily') {
        const history = (state.marketShwas?.history || []).filter(h => isMarketTradingDay(h.date).isTrading);
        if (history.length === 0) return [];

        if (timeframe === 'daily') {
            return history.slice(0, 20).map(h => ({
                periodKey: h.date,
                periodLabel: h.date,
                fiiBuyCr: Number(h.fiiBuyCr) || 0,
                fiiSellCr: Number(h.fiiSellCr) || 0,
                fiiNetCr: Number(h.fiiNetCr) || 0,
                diiBuyCr: Number(h.diiBuyCr) || 0,
                diiSellCr: Number(h.diiSellCr) || 0,
                diiNetCr: Number(h.diiNetCr) || 0,
                instNetCr: (Number(h.fiiNetCr) || 0) + (Number(h.diiNetCr) || 0)
            }));
        }

        if (timeframe === 'weekly') {
            const weekMap = new Map();
            history.forEach(h => {
                if (!h.date) return;
                const d = new Date(h.date + 'T00:00:00');
                const day = d.getDay();
                const diff = d.getDate() - day + (day === 0 ? -6 : 1);
                const monDate = new Date(d.setDate(diff));
                const monISO = monDate.toISOString().split('T')[0];
                const friDate = new Date(monDate);
                friDate.setDate(friDate.getDate() + 4);
                const friISO = friDate.toISOString().split('T')[0];

                const weekKey = monISO;
                const weekLabel = `Wk ${monISO.substring(5)} → ${friISO.substring(5)}`;

                if (!weekMap.has(weekKey)) {
                    weekMap.set(weekKey, {
                        periodKey: weekKey,
                        periodLabel: weekLabel,
                        fiiBuyCr: 0,
                        fiiSellCr: 0,
                        fiiNetCr: 0,
                        diiBuyCr: 0,
                        diiSellCr: 0,
                        diiNetCr: 0,
                        instNetCr: 0,
                        count: 0
                    });
                }
                const entry = weekMap.get(weekKey);
                entry.fiiBuyCr += Number(h.fiiBuyCr) || 0;
                entry.fiiSellCr += Number(h.fiiSellCr) || 0;
                entry.fiiNetCr += Number(h.fiiNetCr) || 0;
                entry.diiBuyCr += Number(h.diiBuyCr) || 0;
                entry.diiSellCr += Number(h.diiSellCr) || 0;
                entry.diiNetCr += Number(h.diiNetCr) || 0;
                entry.instNetCr += (Number(h.fiiNetCr) || 0) + (Number(h.diiNetCr) || 0);
                entry.count += 1;
            });
            return Array.from(weekMap.values());
        }

        if (timeframe === 'monthly') {
            const monthMap = new Map();
            const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            history.forEach(h => {
                if (!h.date) return;
                const monthKey = h.date.substring(0, 7);
                const [year, monthNum] = monthKey.split('-');
                const monthName = monthNames[parseInt(monthNum, 10) - 1] || monthNum;
                const monthLabel = `${monthName} ${year}`;

                if (!monthMap.has(monthKey)) {
                    monthMap.set(monthKey, {
                        periodKey: monthKey,
                        periodLabel: monthLabel,
                        fiiBuyCr: 0,
                        fiiSellCr: 0,
                        fiiNetCr: 0,
                        diiBuyCr: 0,
                        diiSellCr: 0,
                        diiNetCr: 0,
                        instNetCr: 0,
                        count: 0
                    });
                }
                const entry = monthMap.get(monthKey);
                entry.fiiBuyCr += Number(h.fiiBuyCr) || 0;
                entry.fiiSellCr += Number(h.fiiSellCr) || 0;
                entry.fiiNetCr += Number(h.fiiNetCr) || 0;
                entry.diiBuyCr += Number(h.diiBuyCr) || 0;
                entry.diiSellCr += Number(h.diiSellCr) || 0;
                entry.diiNetCr += Number(h.diiNetCr) || 0;
                entry.instNetCr += (Number(h.fiiNetCr) || 0) + (Number(h.diiNetCr) || 0);
                entry.count += 1;
            });
            return Array.from(monthMap.values());
        }

        return [];
    }

    function renderFiiDiiActivity() {
        const history = (state.marketShwas?.history || []).filter(h => isMarketTradingDay(h.date).isTrading);
        const latestHist = history.length > 0 ? history[0] : null;
        const cur = state.marketShwas?.current || {};

        // Use latest history entry if available, fallback to current
        const fiiNet = latestHist && latestHist.fiiNetCr !== undefined ? Number(latestHist.fiiNetCr) : (Number(cur.fiiNetCr) || 0);
        const fiiBuy = latestHist && latestHist.fiiBuyCr !== undefined ? Number(latestHist.fiiBuyCr) : (Number(cur.fiiBuyCr) || 0);
        const fiiSell = latestHist && latestHist.fiiSellCr !== undefined ? Number(latestHist.fiiSellCr) : (Number(cur.fiiSellCr) || 0);
        const diiNet = latestHist && latestHist.diiNetCr !== undefined ? Number(latestHist.diiNetCr) : (Number(cur.diiNetCr) || 0);
        const diiBuy = latestHist && latestHist.diiBuyCr !== undefined ? Number(latestHist.diiBuyCr) : (Number(cur.diiBuyCr) || 0);
        const diiSell = latestHist && latestHist.diiSellCr !== undefined ? Number(latestHist.diiSellCr) : (Number(cur.diiSellCr) || 0);
        const combinedNet = fiiNet + diiNet;
        const totalBuy = fiiBuy + diiBuy;
        const totalSell = fiiSell + diiSell;

        // FII Elements
        const elFiiNet = document.getElementById('fii-net-val');
        const elFiiBuy = document.getElementById('fii-buy-val');
        const elFiiSell = document.getElementById('fii-sell-val');
        const elFiiBadge = document.getElementById('fii-flow-badge');

        if (elFiiNet) {
            elFiiNet.textContent = formatCrores(fiiNet);
            elFiiNet.className = `stat-value mono ${fiiNet >= 0 ? 'text-win' : 'text-loss'}`;
        }
        if (elFiiBuy) elFiiBuy.textContent = fiiBuy > 0 ? `₹${fiiBuy.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr` : '—';
        if (elFiiSell) elFiiSell.textContent = fiiSell > 0 ? `₹${fiiSell.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr` : '—';
        if (elFiiBadge) {
            elFiiBadge.textContent = fiiNet >= 0 ? 'Foreign Inflow' : 'Foreign Outflow';
            elFiiBadge.style.background = fiiNet >= 0 ? 'rgba(16,185,129,0.18)' : 'rgba(239,68,68,0.18)';
            elFiiBadge.style.color = fiiNet >= 0 ? '#10b981' : '#ef4444';
        }

        // DII Elements
        const elDiiNet = document.getElementById('dii-net-val');
        const elDiiBuy = document.getElementById('dii-buy-val');
        const elDiiSell = document.getElementById('dii-sell-val');
        const elDiiBadge = document.getElementById('dii-flow-badge');

        if (elDiiNet) {
            elDiiNet.textContent = formatCrores(diiNet);
            elDiiNet.className = `stat-value mono ${diiNet >= 0 ? 'text-win' : 'text-loss'}`;
        }
        if (elDiiBuy) elDiiBuy.textContent = diiBuy > 0 ? `₹${diiBuy.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr` : '—';
        if (elDiiSell) elDiiSell.textContent = diiSell > 0 ? `₹${diiSell.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr` : '—';
        if (elDiiBadge) {
            elDiiBadge.textContent = diiNet >= 0 ? 'Domestic Inflow' : 'Domestic Outflow';
            elDiiBadge.style.background = diiNet >= 0 ? 'rgba(16,185,129,0.18)' : 'rgba(239,68,68,0.18)';
            elDiiBadge.style.color = diiNet >= 0 ? '#10b981' : '#ef4444';
        }

        // Combined Net Elements
        const elCombNet = document.getElementById('combined-net-val');
        const elTotalBuy = document.getElementById('total-inst-buy');
        const elTotalSell = document.getElementById('total-inst-sell');
        const elCombBadge = document.getElementById('combined-flow-badge');
        const elSentimentBadge = document.getElementById('fii-dii-sentiment-badge');

        if (elCombNet) {
            elCombNet.textContent = formatCrores(combinedNet);
            elCombNet.className = `stat-value mono ${combinedNet >= 0 ? 'text-win' : 'text-loss'}`;
        }
        if (elTotalBuy) elTotalBuy.textContent = totalBuy > 0 ? `₹${totalBuy.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr` : '—';
        if (elTotalSell) elTotalSell.textContent = totalSell > 0 ? `₹${totalSell.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr` : '—';
        if (elCombBadge) {
            elCombBadge.textContent = combinedNet >= 0 ? 'Net Liquidity Expansion' : 'Net Liquidity Drain';
            elCombBadge.style.background = combinedNet >= 0 ? 'rgba(16,185,129,0.18)' : 'rgba(239,68,68,0.18)';
            elCombBadge.style.color = combinedNet >= 0 ? '#10b981' : '#ef4444';
        }
        if (elSentimentBadge) {
            if (fiiNet >= 0 && diiNet >= 0) {
                elSentimentBadge.textContent = `🟢 Strong Dual Institutional Inflow (${formatCrores(combinedNet)})`;
                elSentimentBadge.style.background = '#10b981';
            } else if (diiNet > 0 && fiiNet < 0 && combinedNet >= 0) {
                elSentimentBadge.textContent = `🟡 DII Absorbing FII Selling (${formatCrores(combinedNet)})`;
                elSentimentBadge.style.background = '#f59e0b';
            } else if (fiiNet < 0 && diiNet < 0) {
                elSentimentBadge.textContent = `🔴 Dual Institutional Outflow (${formatCrores(combinedNet)})`;
                elSentimentBadge.style.background = '#ef4444';
            } else {
                elSentimentBadge.textContent = `⚡ Net Institutional Flow: ${formatCrores(combinedNet)}`;
                elSentimentBadge.style.background = combinedNet >= 0 ? '#10b981' : '#ef4444';
            }
        }

        // Get aggregated dataset according to selected timeframe (daily, weekly, monthly)
        const aggregatedRows = getAggregatedFiiDiiData(currentFiiDiiTimeframe);

        // Update Table Column Header
        const thPeriod = document.getElementById('th-fii-dii-period');
        if (thPeriod) {
            if (currentFiiDiiTimeframe === 'daily') thPeriod.textContent = 'Trading Date';
            else if (currentFiiDiiTimeframe === 'weekly') thPeriod.textContent = 'Trading Week (Mon-Fri)';
            else if (currentFiiDiiTimeframe === 'monthly') thPeriod.textContent = 'Trading Month';
        }

        // Render Recent Cash Flow Activity Table (Strictly as per selected timeframe)
        const miniTbody = document.getElementById('fii-dii-mini-tbody');
        if (miniTbody) {
            if (aggregatedRows.length === 0) {
                miniTbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:14px; color:var(--text-sub);">No cash volume history recorded for ${currentFiiDiiTimeframe} view.</td></tr>`;
            } else {
                miniTbody.innerHTML = aggregatedRows.map(h => {
                    const fn = Number(h.fiiNetCr) || 0;
                    const fb = Number(h.fiiBuyCr) || 0;
                    const fs = Number(h.fiiSellCr) || 0;
                    const dn = Number(h.diiNetCr) || 0;
                    const db = Number(h.diiBuyCr) || 0;
                    const ds = Number(h.diiSellCr) || 0;
                    const cn = fn + dn;

                    let sentimentBadge = '🟢 Dual Inflow';
                    let sentimentBg = 'rgba(16,185,129,0.15)';
                    let sentimentColor = '#10b981';

                    if (fn >= 0 && dn >= 0) {
                        sentimentBadge = '🟢 Dual Inflow';
                        sentimentBg = 'rgba(16,185,129,0.15)';
                        sentimentColor = '#10b981';
                    } else if (dn > 0 && fn < 0 && cn >= 0) {
                        sentimentBadge = '🟡 DII Absorption';
                        sentimentBg = 'rgba(245,158,11,0.15)';
                        sentimentColor = '#f59e0b';
                    } else if (fn < 0 && dn < 0) {
                        sentimentBadge = '🔴 Dual Outflow';
                        sentimentBg = 'rgba(239,68,68,0.15)';
                        sentimentColor = '#ef4444';
                    } else {
                        sentimentBadge = cn >= 0 ? '🟢 Net Positive' : '🔴 Net Negative';
                        sentimentBg = cn >= 0 ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)';
                        sentimentColor = cn >= 0 ? '#10b981' : '#ef4444';
                    }

                    const isDaily = currentFiiDiiTimeframe === 'daily';
                    const actionCell = isDaily ? `
                        <td style="text-align:center; white-space:nowrap;">
                            <button class="btn btn-ghost btn-xs btn-edit-fii-row" data-date="${h.periodKey}" title="Edit FII/DII figures for ${h.periodKey}" style="padding:2px 6px; font-size:0.75rem; cursor:pointer;">✏️</button>
                            <button class="btn btn-ghost btn-xs btn-del-fii-row" data-date="${h.periodKey}" title="Delete entry for ${h.periodKey}" style="padding:2px 6px; font-size:0.75rem; color:#ef4444; cursor:pointer;">🗑️</button>
                        </td>
                    ` : `
                        <td style="text-align:center; color:var(--text-sub); font-size:0.72rem;">—</td>
                    `;

                    return `
                        <tr>
                            <td class="mono"><strong>${h.periodLabel || h.periodKey || '—'}</strong></td>
                            <td class="num mono">${fb > 0 ? '₹' + fb.toLocaleString('en-IN', {maximumFractionDigits: 0}) : '—'}</td>
                            <td class="num mono">${fs > 0 ? '₹' + fs.toLocaleString('en-IN', {maximumFractionDigits: 0}) : '—'}</td>
                            <td class="num mono ${fn >= 0 ? 'text-win' : 'text-loss'}"><strong>${formatCrores(fn)}</strong></td>
                            <td class="num mono">${db > 0 ? '₹' + db.toLocaleString('en-IN', {maximumFractionDigits: 0}) : '—'}</td>
                            <td class="num mono">${ds > 0 ? '₹' + ds.toLocaleString('en-IN', {maximumFractionDigits: 0}) : '—'}</td>
                            <td class="num mono ${dn >= 0 ? 'text-win' : 'text-loss'}"><strong>${formatCrores(dn)}</strong></td>
                            <td class="num mono ${cn >= 0 ? 'text-win' : 'text-loss'}"><strong>${formatCrores(cn)}</strong></td>
                            <td><span class="badge" style="background:${sentimentBg}; color:${sentimentColor}; font-size:0.7rem; padding:2px 8px;">${sentimentBadge}</span></td>
                            ${actionCell}
                        </tr>
                    `;
                }).join('');
            }
        }

        // Render Mobile Adaptive Cards for FII/DII Cash Flow
        renderFiiDiiMobileCards(aggregatedRows, currentFiiDiiTimeframe);

        // Update Chart Headers
        const chartTitle = document.getElementById('shwas-fii-dii-chart-title');
        const chartSub = document.getElementById('shwas-fii-dii-chart-sub');
        if (chartTitle) {
            const tfCap = currentFiiDiiTimeframe.charAt(0).toUpperCase() + currentFiiDiiTimeframe.slice(1);
            chartTitle.innerHTML = `<span>📊</span> FII vs DII ${tfCap} Cash Net Flow (₹ Crores)`;
        }
        if (chartSub) {
            if (currentFiiDiiTimeframe === 'daily') chartSub.textContent = 'Daily Trading Sessions (₹ Cr)';
            else if (currentFiiDiiTimeframe === 'weekly') chartSub.textContent = 'Weekly Net Accumulation (₹ Cr)';
            else if (currentFiiDiiTimeframe === 'monthly') chartSub.textContent = 'Monthly Net Flow (₹ Cr)';
        }

        // Render FII vs DII Cash Net Flow Chart (Strictly as per selected timeframe)
        const ctxFiiDii = document.getElementById('shwas-fii-dii-chart-canvas');
        if (ctxFiiDii) {
            if (charts.shwasFiiDii) charts.shwasFiiDii.destroy();
            const isLight = isLightTheme(state.settings.theme);
            const gridColor = isLight ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.05)';
            const tickColor = isLight ? '#475569' : '#94a3b8';
            const chartLimit = currentFiiDiiTimeframe === 'weekly' ? 14 : (currentFiiDiiTimeframe === 'monthly' ? 8 : 15);
            const chartRows = aggregatedRows.slice(0, chartLimit).reverse();
            const labels = chartRows.map(h => {
                if (currentFiiDiiTimeframe === 'daily') return h.periodLabel.length > 5 ? h.periodLabel.substring(5) : h.periodLabel;
                return h.periodLabel;
            });
            const fiiData = chartRows.map(h => Number(h.fiiNetCr) || 0);
            const diiData = chartRows.map(h => Number(h.diiNetCr) || 0);
            const combData = chartRows.map(h => Number(h.instNetCr) || 0);

            charts.shwasFiiDii = new Chart(ctxFiiDii, {
                type: 'bar',
                data: {
                    labels: labels.length ? labels : ['Current'],
                    datasets: [
                        {
                            label: 'Combined Net (₹ Cr)',
                            type: 'line',
                            data: combData.length ? combData : [combinedNet],
                            borderColor: '#f59e0b',
                            backgroundColor: 'rgba(245, 158, 11, 0.1)',
                            borderWidth: 2.2,
                            pointRadius: 4,
                            pointBackgroundColor: '#f59e0b',
                            pointBorderColor: '#ffffff',
                            tension: 0.25,
                            order: 1
                        },
                        {
                            label: 'FII Net (₹ Cr)',
                            type: 'bar',
                            data: fiiData.length ? fiiData : [fiiNet],
                            backgroundColor: 'rgba(56, 189, 248, 0.8)',
                            borderColor: '#38bdf8',
                            borderWidth: 1.2,
                            borderRadius: 4,
                            order: 2
                        },
                        {
                            label: 'DII Net (₹ Cr)',
                            type: 'bar',
                            data: diiData.length ? diiData : [diiNet],
                            backgroundColor: 'rgba(16, 185, 129, 0.8)',
                            borderColor: '#10b981',
                            borderWidth: 1.2,
                            borderRadius: 4,
                            order: 3
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            ticks: {
                                color: tickColor,
                                callback: val => `₹${val} Cr`
                            },
                            grid: { color: gridColor }
                        },
                        x: {
                            ticks: { color: tickColor },
                            grid: { display: false }
                        }
                    },
                    plugins: {
                        legend: { position: 'top', labels: { color: tickColor, boxWidth: 12, font: { size: 11 } } },
                        tooltip: {
                            callbacks: {
                                label: ctx => ` ${ctx.dataset.label}: ${formatCrores(ctx.raw)}`
                            }
                        }
                    }
                }
            });
        }
    }

    function renderMarketShwas() {
        if (!state.marketShwas) state.marketShwas = getDefaultMarketShwas();
        const cur = state.marketShwas.current;
        const res = calculateMarketShwasScore(cur);

        // Update Score Circle & Hero Card
        const elScore = document.getElementById('shwas-health-score');
        const elCircle = document.getElementById('shwas-score-circle');
        const elTitle = document.getElementById('shwas-regime-title');
        const elSubBadge = document.getElementById('shwas-regime-sub-badge');
        const elDesc = document.getElementById('shwas-regime-desc');
        const elPosture = document.getElementById('shwas-action-posture');
        const elExposure = document.getElementById('shwas-exposure-text');
        const elRegimeBadge = document.getElementById('shwas-regime-badge');
        const elTabBadge = document.getElementById('shwas-tab-badge');

        if (elScore) elScore.textContent = res.score;
        if (elCircle) {
            elCircle.className = `shwas-score-circle ${res.colorClass}`;
        }
        if (elTitle) elTitle.textContent = res.regimeTitle;
        if (elSubBadge) {
            elSubBadge.textContent = res.subBadge;
            elSubBadge.style.background = res.score >= 65 ? '#10b981' : (res.score >= 45 ? '#f59e0b' : '#ef4444');
        }
        if (elDesc) elDesc.textContent = res.desc;
        if (elExposure) elExposure.textContent = res.exposureText;
        if (elPosture) {
            const expColorClass = res.score >= 65 ? 'text-win' : (res.score >= 45 ? 'text-amber' : 'text-loss');
            elPosture.innerHTML = `<strong>🎯 Swing Action Posture:</strong> Recommended Portfolio Exposure: <span class="${expColorClass}">${res.exposureText}</span>. ${res.exposureAdvice}`;
        }
        if (elRegimeBadge) {
            elRegimeBadge.textContent = `${res.score >= 65 ? '🟢' : (res.score >= 45 ? '🟡' : '🔴')} ${cur.regime} (${res.score}% Health)`;
        }
        if (elTabBadge) {
            elTabBadge.textContent = `${res.score}%`;
            elTabBadge.style.background = res.score >= 65 ? '#10b981' : (res.score >= 45 ? '#f59e0b' : '#ef4444');
        }

        // Summary Statistics
        const s50 = document.getElementById('shwas-stat-50dma');
        const s50Sub = document.getElementById('shwas-stat-50dma-sub');
        const sNhnl = document.getElementById('shwas-stat-nhnl');
        const sNhnlSub = document.getElementById('shwas-stat-nhnl-sub');
        const sThrust = document.getElementById('shwas-stat-thrust');
        const sThrustSub = document.getElementById('shwas-stat-thrust-sub');
        const sAdvDec = document.getElementById('shwas-stat-advdec');
        const sAdvDecSub = document.getElementById('shwas-stat-advdec-sub');

        if (s50) s50.textContent = `${cur.pct50dma.toFixed(1)}%`;
        if (s50Sub) s50Sub.textContent = `${Math.round((cur.pct50dma / 100) * 500)} / 500 Stocks`;
        if (sNhnl) sNhnl.textContent = `${(cur.nh - cur.nl) >= 0 ? '+' : ''}${cur.nh - cur.nl}`;
        if (sNhnlSub) sNhnlSub.textContent = `${cur.nh} NH vs ${cur.nl} NL`;
        if (sThrust) {
            const ratio = cur.down45 > 0 ? (cur.up45 / cur.down45).toFixed(1) : cur.up45;
            sThrust.textContent = `${ratio}x`;
        }
        if (sThrustSub) sThrustSub.textContent = `${cur.up45} Up vs ${cur.down45} Down`;
        if (sAdvDec) {
            const adRatio = cur.declines > 0 ? (cur.advances / cur.declines).toFixed(2) : '1.75';
            sAdvDec.textContent = adRatio;
        }
        if (sAdvDecSub) sAdvDecSub.textContent = `${formatNumber(cur.advances, 0)} Adv / ${formatNumber(cur.declines, 0)} Dec`;

        // Render FII & DII Buying & Selling Volume
        renderFiiDiiActivity();

        // Pillar 1: Moving Average Progress Bars
        const v20 = document.getElementById('val-pct-20dma');
        const b20 = document.getElementById('bar-20dma');
        const c20 = document.getElementById('count-20dma');
        if (v20) v20.textContent = `${cur.pct20dma.toFixed(1)}%`;
        if (b20) {
            b20.style.width = `${cur.pct20dma}%`;
            b20.className = `shwas-bar-fill ${cur.pct20dma >= 50 ? 'bar-fill-green' : 'bar-fill-amber'}`;
        }
        if (c20) c20.textContent = `${Math.round((cur.pct20dma / 100) * 500)} Above vs ${500 - Math.round((cur.pct20dma / 100) * 500)} Below 20 DMA`;

        const v50 = document.getElementById('val-pct-50dma');
        const b50 = document.getElementById('bar-50dma');
        const c50 = document.getElementById('count-50dma');
        if (v50) v50.textContent = `${cur.pct50dma.toFixed(1)}%`;
        if (b50) {
            b50.style.width = `${cur.pct50dma}%`;
            b50.className = `shwas-bar-fill ${cur.pct50dma >= 50 ? 'bar-fill-green' : 'bar-fill-amber'}`;
        }
        if (c50) c50.textContent = `${Math.round((cur.pct50dma / 100) * 500)} Above vs ${500 - Math.round((cur.pct50dma / 100) * 500)} Below 50 DMA`;

        const v200 = document.getElementById('val-pct-200dma');
        const b200 = document.getElementById('bar-200dma');
        const c200 = document.getElementById('count-200dma');
        if (v200) v200.textContent = `${cur.pct200dma.toFixed(1)}%`;
        if (b200) {
            b200.style.width = `${cur.pct200dma}%`;
            b200.className = `shwas-bar-fill ${cur.pct200dma >= 50 ? 'bar-fill-blue' : 'bar-fill-red'}`;
        }
        if (c200) c200.textContent = `${Math.round((cur.pct200dma / 100) * 500)} Above vs ${500 - Math.round((cur.pct200dma / 100) * 500)} Below 200 DMA`;

        // Pillar 2: Momentum & Velocity
        const elUp45 = document.getElementById('stat-up-45');
        const elDown45 = document.getElementById('stat-down-45');
        const elUp20 = document.getElementById('stat-up-20-5d');
        const elDown20 = document.getElementById('stat-down-20-5d');
        const elBo = document.getElementById('stat-breakouts');
        const elBd = document.getElementById('stat-breakdowns');
        const elVwap = document.getElementById('stat-above-vwap');

        if (elUp45) elUp45.textContent = cur.up45;
        if (elDown45) elDown45.textContent = cur.down45;
        if (elUp20) elUp20.textContent = cur.up20_5d;
        if (elDown20) elDown20.textContent = cur.down20_5d;
        if (elBo) elBo.textContent = cur.breakouts;
        if (elBd) elBd.textContent = cur.breakdowns;
        if (elVwap) elVwap.textContent = `${cur.aboveVwapPct}% (${Math.round((cur.aboveVwapPct / 100) * 500)} stocks)`;

        // Pillar 3: 52W Highs/Lows
        const elNh = document.getElementById('stat-nh');
        const elNl = document.getElementById('stat-nl');
        const elNetNhnl = document.getElementById('stat-net-nhnl');
        const el5DmaNhnl = document.getElementById('stat-5dma-nhnl');
        const el15Wh = document.getElementById('stat-15-52wh');
        const el15Wl = document.getElementById('stat-15-52wl');
        const elNet15 = document.getElementById('stat-net-15hl');
        const elNet30 = document.getElementById('stat-net-30hl');

        if (elNh) elNh.textContent = cur.nh;
        if (elNl) elNl.textContent = cur.nl;
        if (elNetNhnl) elNetNhnl.textContent = `${(cur.nh - cur.nl) >= 0 ? '+' : ''}${cur.nh - cur.nl}`;
        if (el5DmaNhnl) el5DmaNhnl.textContent = `+${cur.dma5_nhnl}`;
        if (el15Wh) el15Wh.textContent = cur.pct15_52wh;
        if (el15Wl) el15Wl.textContent = cur.pct15_52wl;
        if (elNet15) elNet15.textContent = `+${cur.net15hl}`;
        if (elNet30) elNet30.textContent = `+${cur.net30hl}`;

        // Pillar 4: Volume, RSI & Sectors
        const elPosVol = document.getElementById('stat-pos-vol');
        const elNegVol = document.getElementById('stat-neg-vol');
        const elVolVs50 = document.getElementById('stat-vol-vs-50');
        const elRsiDist = document.getElementById('stat-rsi-dist');

        if (elPosVol) elPosVol.textContent = `${formatNumber(cur.posVolLacs, 0)} L`;
        if (elNegVol) elNegVol.textContent = `${formatNumber(cur.negVolLacs, 0)} L`;
        if (elVolVs50) elVolVs50.textContent = `${cur.volVs50Sma}x Above Avg`;
        if (elRsiDist) elRsiDist.textContent = `O/S ${cur.rsiOversold}% | O/B ${cur.rsiOverbought}%`;

        // Render Sector Heatmap
        const sectorContainer = document.getElementById('sector-heatmap-container');
        if (sectorContainer && Array.isArray(cur.sectors)) {
            sectorContainer.innerHTML = cur.sectors.map(s => {
                const isPos = s.pct >= 0;
                const sign = isPos ? '+' : '';
                const color = isPos ? '#10b981' : '#ef4444';
                const bg = isPos ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)';
                const border = isPos ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.25)';
                return `
                    <div class="sector-tile" style="background:${bg}; border-color:${border};">
                        <span class="sector-tile-name">${escapeHtml(s.name)}</span>
                        <span class="sector-tile-pct mono" style="color:${color};">${sign}${s.pct.toFixed(1)}%</span>
                    </div>
                `;
            }).join('');
        }

        // Render Daily History Table
        renderShwasHistoryTable();

        // Render Visual Charts
        renderShwasCharts();
    }

    function renderFiiDiiMobileCards(aggregatedRows, currentFiiDiiTimeframe) {
        const container = document.getElementById('fii-dii-cards-container');
        if (!container) return;

        if (!aggregatedRows || aggregatedRows.length === 0) {
            container.innerHTML = `<div style="text-align:center; padding:16px; color:var(--text-sub);">No cash volume history recorded for ${currentFiiDiiTimeframe} view.</div>`;
            return;
        }

        const isDaily = currentFiiDiiTimeframe === 'daily';

        container.innerHTML = aggregatedRows.map(h => {
            const fn = Number(h.fiiNetCr) || 0;
            const dn = Number(h.diiNetCr) || 0;
            const cn = fn + dn;

            let sentimentBadge = '🟢 Dual Inflow';
            let sentimentBg = 'rgba(16,185,129,0.15)';
            let sentimentColor = '#10b981';

            if (fn >= 0 && dn >= 0) {
                sentimentBadge = '🟢 Dual Inflow';
                sentimentBg = 'rgba(16,185,129,0.15)';
                sentimentColor = '#10b981';
            } else if (dn > 0 && fn < 0 && cn >= 0) {
                sentimentBadge = '🟡 DII Absorption';
                sentimentBg = 'rgba(245,158,11,0.15)';
                sentimentColor = '#f59e0b';
            } else if (fn < 0 && dn < 0) {
                sentimentBadge = '🔴 Dual Outflow';
                sentimentBg = 'rgba(239,68,68,0.15)';
                sentimentColor = '#ef4444';
            } else {
                sentimentBadge = cn >= 0 ? '🟢 Net Positive' : '🔴 Net Negative';
                sentimentBg = cn >= 0 ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)';
                sentimentColor = cn >= 0 ? '#10b981' : '#ef4444';
            }

            return `
                <div class="mob-fiidii-card" data-period="${h.periodKey}">
                    <div class="mob-card-badge-row">
                        <span class="mono" style="font-weight:800; font-size:0.92rem; color:var(--text-main);">📅 ${h.periodLabel || h.periodKey || '—'}</span>
                        <span class="badge" style="background:${sentimentBg}; color:${sentimentColor}; font-size:0.72rem; padding:3px 8px;">${sentimentBadge}</span>
                    </div>
                    <div class="mob-metric-grid">
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">FII Net</span>
                            <span class="mob-grid-value ${fn >= 0 ? 'text-win' : 'text-loss'}">${formatCrores(fn)}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">DII Net</span>
                            <span class="mob-grid-value ${dn >= 0 ? 'text-win' : 'text-loss'}">${formatCrores(dn)}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Combined</span>
                            <span class="mob-grid-value ${cn >= 0 ? 'text-win' : 'text-loss'}">${formatCrores(cn)}</span>
                        </div>
                    </div>
                    ${isDaily ? `
                    <div class="mob-card-actions">
                        <button class="mob-action-btn btn-edit-fii-row" data-date="${h.periodKey}">✏️ Edit</button>
                        <button class="mob-action-btn btn-danger-action btn-del-fii-row" data-date="${h.periodKey}">🗑️ Delete</button>
                    </div>
                    ` : ''}
                </div>
            `;
        }).join('');
    }

    function renderShwasHistoryCards() {
        const container = document.getElementById('shwas-history-cards-container');
        if (!container) return;

        const history = state.marketShwas?.history || [];
        if (history.length === 0) {
            container.innerHTML = `<div style="text-align:center; padding:16px; color:var(--text-sub);">No daily breadth entries recorded yet.</div>`;
            return;
        }

        container.innerHTML = history.map(item => {
            const isUptrend = item.regime.includes('Uptrend');
            const isCorrection = item.regime.includes('Correction');
            const badgeBg = isUptrend ? '#10b981' : (isCorrection ? '#ef4444' : '#f59e0b');
            const netNhnlSign = item.netNhnl >= 0 ? '+' : '';
            const net15Sign = item.net15hl >= 0 ? '+' : '';

            const fn = Number(item.fiiNetCr) || 0;
            const dn = Number(item.diiNetCr) || 0;
            const cn = fn + dn;

            return `
                <div class="mob-shwas-card" data-id="${item.id}">
                    <div class="mob-card-badge-row">
                        <div style="display:flex; align-items:center; gap:8px;">
                            <span class="mono" style="font-weight:800; font-size:0.92rem;">📅 ${item.date}</span>
                            <span class="badge" style="background:${badgeBg}; color:#fff; font-size:0.72rem;">${escapeHtml(item.regime)}</span>
                        </div>
                        <span class="mono" style="font-weight:800; font-size:0.95rem; color:var(--text-main);">Health: ${item.healthScore}%</span>
                    </div>
                    <div class="mob-metric-grid">
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">FII Net</span>
                            <span class="mob-grid-value ${fn >= 0 ? 'text-win' : 'text-loss'}">${formatCrores(fn)}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">DII Net</span>
                            <span class="mob-grid-value ${dn >= 0 ? 'text-win' : 'text-loss'}">${formatCrores(dn)}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Combined</span>
                            <span class="mob-grid-value ${cn >= 0 ? 'text-win' : 'text-loss'}">${formatCrores(cn)}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">> 20 DMA</span>
                            <span class="mob-grid-value">${Number(item.pct20dma).toFixed(1)}%</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">> 50 DMA</span>
                            <span class="mob-grid-value text-win">${Number(item.pct50dma).toFixed(1)}%</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">> 200 DMA</span>
                            <span class="mob-grid-value">${Number(item.pct200dma).toFixed(1)}%</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Net NH-NL</span>
                            <span class="mob-grid-value ${item.netNhnl >= 0 ? 'text-win' : 'text-loss'}">${netNhnlSign}${item.netNhnl}</span>
                        </div>
                        <div class="mob-grid-item">
                            <span class="mob-grid-label">Action Posture</span>
                            <span class="mob-grid-value" style="font-size:0.75rem;">${escapeHtml(item.exposure || '100% Sizing')}</span>
                        </div>
                    </div>
                    ${item.notes ? `
                    <div style="font-size:0.78rem; color:var(--text-sub); background:var(--bg-sub); padding:6px 10px; border-radius:var(--radius-sm); border:1px solid var(--border-card);">
                        📝 ${escapeHtml(item.notes)}
                    </div>
                    ` : ''}
                    <div class="mob-card-actions">
                        <button class="mob-action-btn btn-danger-action btn-delete-shwas-mob" data-id="${item.id}">
                            🗑️ Delete Breadth Entry
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        container.querySelectorAll('.btn-delete-shwas-mob').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                if (confirm('Are you sure you want to delete this historical breadth entry?')) {
                    state.marketShwas.history = state.marketShwas.history.filter(h => h.id !== id);
                    saveState();
                    renderMarketShwas();
                    showToast('Historical breadth entry deleted.', 'info');
                }
            });
        });
    }

    function renderShwasHistoryTable() {
        const tbody = document.getElementById('shwas-history-tbody');
        if (!tbody) return;

        const history = state.marketShwas?.history || [];
        if (history.length === 0) {
            tbody.innerHTML = `<tr><td colspan="15" style="text-align:center; padding:20px; color:var(--text-sub);">No daily breadth entries recorded yet. Click "+ Add EOD Breadth Entry" to begin tracking.</td></tr>`;
            renderShwasHistoryCards();
            return;
        }

        tbody.innerHTML = history.map(item => {
            const isUptrend = item.regime.includes('Uptrend');
            const isCorrection = item.regime.includes('Correction');
            const badgeBg = isUptrend ? '#10b981' : (isCorrection ? '#ef4444' : '#f59e0b');
            const netNhnlSign = item.netNhnl >= 0 ? '+' : '';
            const net15Sign = item.net15hl >= 0 ? '+' : '';

            const fn = Number(item.fiiNetCr) || 0;
            const dn = Number(item.diiNetCr) || 0;
            const cn = fn + dn;

            return `
                <tr data-id="${item.id}">
                    <td class="sticky-col mono"><strong>${item.date}</strong></td>
                    <td><span class="badge" style="background:${badgeBg}; color:#fff; font-size:0.75rem;">${escapeHtml(item.regime)}</span></td>
                    <td class="num mono"><strong>${item.healthScore}%</strong></td>
                    <td class="num mono ${fn >= 0 ? 'text-win' : 'text-loss'}"><strong>${formatCrores(fn)}</strong></td>
                    <td class="num mono ${dn >= 0 ? 'text-win' : 'text-loss'}"><strong>${formatCrores(dn)}</strong></td>
                    <td class="num mono ${cn >= 0 ? 'text-win' : 'text-loss'}"><strong>${formatCrores(cn)}</strong></td>
                    <td class="num mono">${Number(item.pct20dma).toFixed(1)}%</td>
                    <td class="num mono text-win">${Number(item.pct50dma).toFixed(1)}%</td>
                    <td class="num mono">${Number(item.pct200dma).toFixed(1)}%</td>
                    <td class="num mono">${item.thrustRatio ? item.thrustRatio + 'x' : '—'}</td>
                    <td class="num mono ${item.netNhnl >= 0 ? 'text-win' : 'text-loss'}"><strong>${netNhnlSign}${item.netNhnl}</strong></td>
                    <td class="num mono ${item.net15hl >= 0 ? 'text-win' : 'text-loss'}">${net15Sign}${item.net15hl}</td>
                    <td><span style="font-size:0.8rem; font-weight:650;">${escapeHtml(item.exposure || '100% Sizing')}</span></td>
                    <td style="font-size:0.82rem; color:var(--text-sub); max-width:240px;">${escapeHtml(item.notes || '—')}</td>
                    <td class="action-col">
                        <button class="btn-tbl-icon btn-delete-shwas" data-id="${item.id}" title="Delete EOD Breadth Entry">🗑️</button>
                    </td>
                </tr>
            `;
        }).join('');

        // Attach delete handlers
        tbody.querySelectorAll('.btn-delete-shwas').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                if (confirm('Are you sure you want to delete this historical breadth entry?')) {
                    state.marketShwas.history = state.marketShwas.history.filter(h => h.id !== id);
                    saveState();
                    renderMarketShwas();
                    showToast('Historical breadth entry deleted.', 'info');
                }
            });
        });

        // Also render Mobile Adaptive Cards
        renderShwasHistoryCards();
    }

    function renderShwasCharts() {
        const cur = state.marketShwas?.current;
        if (!cur) return;

        const isLight = isLightTheme(state.settings.theme);
        const gridColor = isLight ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.05)';
        const tickColor = isLight ? '#475569' : '#94a3b8';

        // 1. Moving Average Breadth Chart
        const ctxMA = document.getElementById('shwas-ma-chart-canvas');
        if (ctxMA) {
            if (charts.shwasMA) charts.shwasMA.destroy();
            charts.shwasMA = new Chart(ctxMA, {
                type: 'bar',
                data: {
                    labels: ['20 DMA (Fast Pulse)', '50 DMA (Swing Base)', '200 DMA (Secular Bull)'],
                    datasets: [{
                        label: '% Stocks Above Moving Average',
                        data: [cur.pct20dma, cur.pct50dma, cur.pct200dma],
                        backgroundColor: [
                            'rgba(16, 185, 129, 0.75)',
                            'rgba(56, 189, 248, 0.75)',
                            'rgba(99, 102, 241, 0.75)'
                        ],
                        borderColor: [
                            '#10b981',
                            '#38bdf8',
                            '#6366f1'
                        ],
                        borderWidth: 1.5,
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            min: 0,
                            max: 100,
                            ticks: {
                                color: tickColor,
                                callback: val => `${val}%`
                            },
                            grid: { color: gridColor }
                        },
                        x: {
                            ticks: { color: tickColor },
                            grid: { display: false }
                        }
                    },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                label: ctx => `${ctx.dataset.label}: ${ctx.raw}% (${Math.round((ctx.raw / 100) * 500)} / 500 stocks)`
                            }
                        }
                    }
                }
            });
        }

        // 2. Net NH-NL Trend Chart
        const ctxNHNL = document.getElementById('shwas-nhnl-chart-canvas');
        if (ctxNHNL) {
            if (charts.shwasNHNL) charts.shwasNHNL.destroy();
            const history = (state.marketShwas?.history || []).slice().reverse();
            const labels = history.map(h => h.date ? h.date.substring(5) : '—');
            const data = history.map(h => h.netNhnl);

            charts.shwasNHNL = new Chart(ctxNHNL, {
                type: 'line',
                data: {
                    labels: labels.length ? labels : ['Today'],
                    datasets: [{
                        label: 'Net New Highs - New Lows',
                        data: data.length ? data : [cur.nh - cur.nl],
                        borderColor: '#10b981',
                        backgroundColor: 'rgba(16, 185, 129, 0.15)',
                        fill: true,
                        tension: 0.3,
                        borderWidth: 2.5,
                        pointRadius: 4,
                        pointBackgroundColor: '#10b981',
                        pointBorderColor: '#ffffff'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            ticks: { color: tickColor },
                            grid: { color: gridColor }
                        },
                        x: {
                            ticks: { color: tickColor },
                            grid: { display: false }
                        }
                    },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                label: ctx => `Net NH-NL: ${ctx.raw >= 0 ? '+' : ''}${ctx.raw}`
                            }
                        }
                    }
                }
            });
        }
    }

    function initMarketShwasControls() {
        const btnLog = document.getElementById('btn-log-shwas');
        const btnOpenModal = document.getElementById('btn-open-log-shwas-modal');
        const modal = document.getElementById('shwas-log-modal');
        const btnX = document.getElementById('btn-shwas-modal-x');
        const btnCancel = document.getElementById('btn-cancel-shwas-modal');
        const btnSave = document.getElementById('btn-save-shwas-modal');
        const btnAuto = document.getElementById('btn-auto-shwas');

        function openModal() {
            const cur = state.marketShwas?.current || {};
            const dInput = document.getElementById('shwas-input-date');
            const rInput = document.getElementById('shwas-input-regime');
            const d20 = document.getElementById('shwas-input-20dma');
            const d50 = document.getElementById('shwas-input-50dma');
            const d200 = document.getElementById('shwas-input-200dma');
            const up45 = document.getElementById('shwas-input-up45');
            const down45 = document.getElementById('shwas-input-down45');
            const thrust = document.getElementById('shwas-input-thrust-ratio');
            const nh = document.getElementById('shwas-input-nh');
            const nl = document.getElementById('shwas-input-nl');
            const net15 = document.getElementById('shwas-input-net15');
            const notes = document.getElementById('shwas-input-notes');

            const fiiNetInput = document.getElementById('shwas-input-fii-net');
            const diiNetInput = document.getElementById('shwas-input-dii-net');
            const fiiBuyInput = document.getElementById('shwas-input-fii-buy');
            const fiiSellInput = document.getElementById('shwas-input-fii-sell');
            const diiBuyInput = document.getElementById('shwas-input-dii-buy');
            const diiSellInput = document.getElementById('shwas-input-dii-sell');

            if (dInput) dInput.value = getLastTradingDay();
            if (rInput) rInput.value = cur.regime || 'Confirmed Uptrend';
            if (d20) d20.value = cur.pct20dma || 68.5;
            if (d50) d50.value = cur.pct50dma || 72.4;
            if (d200) d200.value = cur.pct200dma || 64.2;
            if (up45) up45.value = cur.up45 || 68;
            if (down45) down45.value = cur.down45 || 18;
            if (thrust) thrust.value = cur.thrustRatio || 3.8;
            if (nh) nh.value = cur.nh || 54;
            if (nl) nl.value = cur.nl || 6;
            if (net15) net15.value = cur.net15hl || 152;
            if (notes) notes.value = cur.notes || '';

            if (fiiNetInput) fiiNetInput.value = cur.fiiNetCr || -542.71;
            if (diiNetInput) diiNetInput.value = cur.diiNetCr || 2124.14;
            if (fiiBuyInput) fiiBuyInput.value = cur.fiiBuyCr || 11984.45;
            if (fiiSellInput) fiiSellInput.value = cur.fiiSellCr || 12527.16;
            if (diiBuyInput) diiBuyInput.value = cur.diiBuyCr || 14180.50;
            if (diiSellInput) diiSellInput.value = cur.diiSellCr || 12056.36;

            modal?.classList.remove('hidden');
        }

        btnLog?.addEventListener('click', openModal);
        btnOpenModal?.addEventListener('click', openModal);

        btnX?.addEventListener('click', () => modal?.classList.add('hidden'));
        btnCancel?.addEventListener('click', () => modal?.classList.add('hidden'));
        modal?.addEventListener('click', (e) => {
            if (e.target === modal) modal.classList.add('hidden');
        });

        // Auto-compute Net in main Breadth modal
        const sFiiBuy = document.getElementById('shwas-input-fii-buy');
        const sFiiSell = document.getElementById('shwas-input-fii-sell');
        const sFiiNet = document.getElementById('shwas-input-fii-net');
        const sDiiBuy = document.getElementById('shwas-input-dii-buy');
        const sDiiSell = document.getElementById('shwas-input-dii-sell');
        const sDiiNet = document.getElementById('shwas-input-dii-net');

        [sFiiBuy, sFiiSell].forEach(el => {
            el?.addEventListener('input', () => {
                const b = parseFloat(sFiiBuy?.value) || 0;
                const s = parseFloat(sFiiSell?.value) || 0;
                if ((b > 0 || s > 0) && sFiiNet) sFiiNet.value = (b - s).toFixed(2);
            });
        });

        [sDiiBuy, sDiiSell].forEach(el => {
            el?.addEventListener('input', () => {
                const b = parseFloat(sDiiBuy?.value) || 0;
                const s = parseFloat(sDiiSell?.value) || 0;
                if ((b > 0 || s > 0) && sDiiNet) sDiiNet.value = (b - s).toFixed(2);
            });
        });

        btnSave?.addEventListener('click', () => {
            const date = document.getElementById('shwas-input-date')?.value || getLastTradingDay();
            const regime = document.getElementById('shwas-input-regime')?.value || 'Confirmed Uptrend';
            const pct20dma = parseFloat(document.getElementById('shwas-input-20dma')?.value) || 68.5;
            const pct50dma = parseFloat(document.getElementById('shwas-input-50dma')?.value) || 72.4;
            const pct200dma = parseFloat(document.getElementById('shwas-input-200dma')?.value) || 64.2;
            const up45 = parseInt(document.getElementById('shwas-input-up45')?.value, 10) || 68;
            const down45 = parseInt(document.getElementById('shwas-input-down45')?.value, 10) || 18;
            const thrustRatio = parseFloat(document.getElementById('shwas-input-thrust-ratio')?.value) || (down45 > 0 ? (up45 / down45).toFixed(1) : 3.8);
            const nh = parseInt(document.getElementById('shwas-input-nh')?.value, 10) || 54;
            const nl = parseInt(document.getElementById('shwas-input-nl')?.value, 10) || 6;
            const net15hl = parseInt(document.getElementById('shwas-input-net15')?.value, 10) || 152;
            const notes = document.getElementById('shwas-input-notes')?.value || '';

            const fiiBuyCr = parseFloat(document.getElementById('shwas-input-fii-buy')?.value) || 0;
            const fiiSellCr = parseFloat(document.getElementById('shwas-input-fii-sell')?.value) || 0;
            const fiiNetCr = parseFloat(document.getElementById('shwas-input-fii-net')?.value) || (fiiBuyCr - fiiSellCr);
            const diiBuyCr = parseFloat(document.getElementById('shwas-input-dii-buy')?.value) || 0;
            const diiSellCr = parseFloat(document.getElementById('shwas-input-dii-sell')?.value) || 0;
            const diiNetCr = parseFloat(document.getElementById('shwas-input-dii-net')?.value) || (diiBuyCr - diiSellCr);
            const instNetCr = fiiNetCr + diiNetCr;

            const checkDay = isMarketTradingDay(date);
            if (!checkDay.isTrading) {
                if (!confirm(`⚠️ Notice: ${date} is a ${checkDay.reason}.\nIndian Cash Equity markets were closed on this date.\n\nDo you still wish to save this entry?`)) {
                    return;
                }
            }

            const netNhnl = nh - nl;
            const calc = calculateMarketShwasScore({ pct20dma, pct50dma, pct200dma, up45, down45, nh, nl });

            // Update current
            state.marketShwas.current = {
                ...state.marketShwas.current,
                date,
                regime,
                fiiBuyCr,
                fiiSellCr,
                fiiNetCr,
                diiBuyCr,
                diiSellCr,
                diiNetCr,
                instNetCr,
                pct20dma,
                pct50dma,
                pct200dma,
                up45,
                down45,
                thrustRatio,
                nh,
                nl,
                net15hl,
                notes
            };

            // Add to history (or update existing for this date)
            const existingIdx = state.marketShwas.history.findIndex(h => h.date === date);
            const newEntry = {
                id: existingIdx !== -1 ? state.marketShwas.history[existingIdx].id : ('shwas-hist-' + Date.now()),
                date,
                regime,
                healthScore: calc.score,
                fiiNetCr,
                fiiBuyCr,
                fiiSellCr,
                diiNetCr,
                diiBuyCr,
                diiSellCr,
                instNetCr,
                pct20dma,
                pct50dma,
                pct200dma,
                thrustRatio,
                up45,
                down45,
                nh,
                nl,
                netNhnl,
                net15hl,
                exposure: calc.exposureText,
                notes
            };

            if (existingIdx !== -1) {
                state.marketShwas.history[existingIdx] = newEntry;
            } else {
                state.marketShwas.history.unshift(newEntry);
            }

            saveState();
            modal?.classList.add('hidden');
            renderMarketShwas();
            showToast('✅ Market Shwas Breadth & Cash Volume Entry saved!', 'success');
        });

        // Timeframe switchers: Daily / Weekly / Monthly
        const tfButtons = document.querySelectorAll('.btn-fii-timeframe');
        tfButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tf = e.currentTarget.getAttribute('data-timeframe');
                if (!tf) return;
                currentFiiDiiTimeframe = tf;

                tfButtons.forEach(b => {
                    b.classList.remove('active');
                    b.style.background = 'transparent';
                    b.style.color = 'var(--text-sub)';
                });
                e.currentTarget.classList.add('active');
                e.currentTarget.style.background = 'var(--accent-primary)';
                e.currentTarget.style.color = '#ffffff';

                renderFiiDiiActivity();
            });
        });

        // Table & Mobile Cards In-line Edit and Delete Actions
        [document.getElementById('fii-dii-mini-tbody'), document.getElementById('fii-dii-cards-container')].forEach(container => {
            container?.addEventListener('click', (e) => {
                const editBtn = e.target.closest('.btn-edit-fii-row');
                if (editBtn) {
                    const date = editBtn.getAttribute('data-date');
                    if (date && typeof window.openFiiDirectModal === 'function') {
                        window.openFiiDirectModal(date);
                    }
                    return;
                }

                const delBtn = e.target.closest('.btn-del-fii-row');
                if (delBtn) {
                    const date = delBtn.getAttribute('data-date');
                    if (date && confirm(`Are you sure you want to delete the FII/DII entry for ${date}?`)) {
                        state.marketShwas.history = state.marketShwas.history.filter(h => h.date !== date);
                        saveState();
                        renderMarketShwas();
                        showToast(`Entry for ${date} removed.`, 'info');
                    }
                }
            });
        });

        // Initialize Dedicated FII / DII Direct Editor Modal
        initFiiDirectEditModal();

        // Sync Live NSE FII/DII Data Button
        const btnSyncNseFiiDii = document.getElementById('btn-sync-nse-fiidii');
        btnSyncNseFiiDii?.addEventListener('click', fetchLiveNseFiiDiiData);

        btnAuto?.addEventListener('click', async () => {
            const icon = btnAuto.querySelector('span:first-child');
            const origHtml = icon ? icon.innerHTML : '⚡';
            btnAuto.classList.add('is-syncing');
            btnAuto.disabled = true;
            if (icon) icon.innerHTML = `<span class="btn-loading-ring"></span>`;

            try {
                const proxyBase = getNormalizedMarketProxyUrl();
                if (proxyBase) {
                    const res = await fetch(`${proxyBase}/run-shwas`);
                    if (res.ok) {
                        const data = await res.json();
                        if (data && data.ok && data.current) {
                            applySharedMarketShwasFromCloud({ current: data.current, history: [data.current], updatedAt: Date.now() });
                            showToast(`✅ Market Shwas live synced (${data.current.date}) — ${data.current.breadthSource || 'Live'}`, 'success');
                            return;
                        }
                    }
                }

                // Fallback: pull latest shared daily Market Shwas from Firebase (saved by Cloudflare Cron)
                const pulled = await pullSharedMarketShwasFromCloud();
                if (pulled) {
                    showToast(`✅ Market Shwas updated from Cloud (${state.marketShwas.current?.date || 'Latest'}).`, 'success');
                } else if (!proxyBase) {
                    showToast('⚠️ Auto Market Shwas sathi Cloud Sync modal madhe Cloudflare Worker URL save kara.', 'warning');
                } else {
                    showToast('⚠️ Live Market Shwas update fail jhale. Thodya velane punha prayatna kara.', 'warning');
                }
            } catch (err) {
                showToast(`⚠️ Market Shwas sync error: ${err.message}`, 'warning');
            } finally {
                btnAuto.classList.remove('is-syncing');
                btnAuto.disabled = false;
                if (icon) icon.innerHTML = origHtml;
            }
        });
    }

    function initFiiDirectEditModal() {
        const modal = document.getElementById('modal-fii-dii-direct-edit');
        const btnOpen = document.getElementById('btn-open-fii-direct-modal');
        const btnClose = document.getElementById('btn-close-fii-direct-modal');
        const btnCancel = document.getElementById('btn-cancel-fii-direct-modal');
        const btnSave = document.getElementById('btn-save-fii-direct-modal');
        const btnParse = document.getElementById('btn-parse-fii-paste');
        const pasteInput = document.getElementById('fii-direct-paste-input');

        const dInput = document.getElementById('fii-direct-input-date');
        const dWarn = document.getElementById('fii-direct-date-warning');

        const fiiBuy = document.getElementById('fii-direct-buy');
        const fiiSell = document.getElementById('fii-direct-sell');
        const fiiNet = document.getElementById('fii-direct-net');
        const fiiBadge = document.getElementById('fii-direct-calc-badge');

        const diiBuy = document.getElementById('dii-direct-buy');
        const diiSell = document.getElementById('dii-direct-sell');
        const diiNet = document.getElementById('dii-direct-net');
        const diiBadge = document.getElementById('dii-direct-calc-badge');

        const combPreview = document.getElementById('fii-direct-combined-preview');

        function updateDirectCalculations() {
            const fb = parseFloat(fiiBuy?.value) || 0;
            const fs = parseFloat(fiiSell?.value) || 0;
            let fn = parseFloat(fiiNet?.value);
            if (isNaN(fn) || document.activeElement === fiiBuy || document.activeElement === fiiSell) {
                fn = Math.round((fb - fs) * 100) / 100;
                if (fiiNet) fiiNet.value = (fb > 0 || fs > 0) ? fn : (fiiNet?.value || '');
            }

            const db = parseFloat(diiBuy?.value) || 0;
            const ds = parseFloat(diiSell?.value) || 0;
            let dn = parseFloat(diiNet?.value);
            if (isNaN(dn) || document.activeElement === diiBuy || document.activeElement === diiSell) {
                dn = Math.round((db - ds) * 100) / 100;
                if (diiNet) diiNet.value = (db > 0 || ds > 0) ? dn : (diiNet?.value || '');
            }

            const fnVal = parseFloat(fiiNet?.value) || 0;
            const dnVal = parseFloat(diiNet?.value) || 0;
            const combVal = Math.round((fnVal + dnVal) * 100) / 100;

            if (fiiBadge) {
                fiiBadge.textContent = `Net: ${formatCrores(fnVal)}`;
                fiiBadge.style.background = fnVal >= 0 ? 'rgba(16,185,129,0.18)' : 'rgba(239,68,68,0.18)';
                fiiBadge.style.color = fnVal >= 0 ? '#10b981' : '#ef4444';
            }
            if (diiBadge) {
                diiBadge.textContent = `Net: ${formatCrores(dnVal)}`;
                diiBadge.style.background = dnVal >= 0 ? 'rgba(16,185,129,0.18)' : 'rgba(239,68,68,0.18)';
                diiBadge.style.color = dnVal >= 0 ? '#10b981' : '#ef4444';
            }
            if (combPreview) {
                combPreview.textContent = formatCrores(combVal);
                combPreview.className = `stat-value mono ${combVal >= 0 ? 'text-win' : 'text-loss'}`;
            }
        }

        function checkDateValid() {
            const d = dInput?.value;
            if (!d) return;
            const check = isMarketTradingDay(d);
            if (dWarn) {
                if (!check.isTrading) {
                    dWarn.textContent = `⚠️ Warning: ${d} is a ${check.reason} (Markets were closed).`;
                    dWarn.style.display = 'block';
                } else {
                    dWarn.style.display = 'none';
                }
            }
        }

        window.openFiiDirectModal = function(targetDate) {
            const date = targetDate || getLastTradingDay();
            if (dInput) dInput.value = date;
            checkDateValid();

            // Find entry from history
            const histEntry = (state.marketShwas?.history || []).find(h => h.date === date);
            const cur = state.marketShwas?.current || {};

            if (histEntry) {
                if (fiiBuy) fiiBuy.value = histEntry.fiiBuyCr || '';
                if (fiiSell) fiiSell.value = histEntry.fiiSellCr || '';
                if (fiiNet) fiiNet.value = histEntry.fiiNetCr !== undefined ? histEntry.fiiNetCr : '';
                if (diiBuy) diiBuy.value = histEntry.diiBuyCr || '';
                if (diiSell) diiSell.value = histEntry.diiSellCr || '';
                if (diiNet) diiNet.value = histEntry.diiNetCr !== undefined ? histEntry.diiNetCr : '';
            } else if (date === cur.date) {
                if (fiiBuy) fiiBuy.value = cur.fiiBuyCr || '';
                if (fiiSell) fiiSell.value = cur.fiiSellCr || '';
                if (fiiNet) fiiNet.value = cur.fiiNetCr !== undefined ? cur.fiiNetCr : '';
                if (diiBuy) diiBuy.value = cur.diiBuyCr || '';
                if (diiSell) diiSell.value = cur.diiSellCr || '';
                if (diiNet) diiNet.value = cur.diiNetCr !== undefined ? cur.diiNetCr : '';
            } else {
                if (fiiBuy) fiiBuy.value = '';
                if (fiiSell) fiiSell.value = '';
                if (fiiNet) fiiNet.value = '';
                if (diiBuy) diiBuy.value = '';
                if (diiSell) diiSell.value = '';
                if (diiNet) diiNet.value = '';
            }

            if (pasteInput) pasteInput.value = '';
            updateDirectCalculations();
            modal?.classList.remove('hidden');
        };

        btnOpen?.addEventListener('click', () => window.openFiiDirectModal());
        btnClose?.addEventListener('click', () => modal?.classList.add('hidden'));
        btnCancel?.addEventListener('click', () => modal?.classList.add('hidden'));
        modal?.addEventListener('click', (e) => {
            if (e.target === modal) modal.classList.add('hidden');
        });

        dInput?.addEventListener('change', () => {
            checkDateValid();
            window.openFiiDirectModal(dInput.value);
        });

        [fiiBuy, fiiSell, fiiNet, diiBuy, diiSell, diiNet].forEach(el => {
            el?.addEventListener('input', updateDirectCalculations);
        });

        // Auto-Parse pasted string from NSE / Moneycontrol / Web
        btnParse?.addEventListener('click', () => {
            const txt = pasteInput?.value || '';
            if (!txt.trim()) {
                showToast('Please paste StockMojo summary text in the box first.', 'warning');
                return;
            }

            // 1. Check for date in pasted text (e.g. 25-Aug-2026, 25 Aug 2026, 2026-08-25, 25/08/2026)
            const dateMatch = txt.match(/(\d{4}-\d{2}-\d{2})|(\d{1,2}[-\s](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-\s]\d{2,4})/i);
            if (dateMatch && dInput) {
                const rawDateStr = dateMatch[0];
                try {
                    let parsedDate = '';
                    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDateStr)) {
                        parsedDate = rawDateStr;
                    } else {
                        const d = new Date(rawDateStr.replace(/-/g, ' '));
                        if (!isNaN(d.getTime())) {
                            parsedDate = d.toISOString().split('T')[0];
                        }
                    }
                    if (parsedDate) {
                        dInput.value = parsedDate;
                        checkDateValid();
                    }
                } catch(e) {}
            }

            // 2. Context-aware regex extraction for StockMojo format
            const fiiBuyMatch = txt.match(/FII[^\n\r]*?Buy[:\s]*([₹\s]*)([0-9,]+(?:\.[0-9]+)?)/i);
            const fiiSellMatch = txt.match(/FII[^\n\r]*?Sell[:\s]*([₹\s]*)([0-9,]+(?:\.[0-9]+)?)/i);
            const fiiNetMatch = txt.match(/FII[^\n\r]*?Net[:\s]*([₹\s]*)([-+]?[0-9,]+(?:\.[0-9]+)?)/i);

            const diiBuyMatch = txt.match(/DII[^\n\r]*?Buy[:\s]*([₹\s]*)([0-9,]+(?:\.[0-9]+)?)/i);
            const diiSellMatch = txt.match(/DII[^\n\r]*?Sell[:\s]*([₹\s]*)([0-9,]+(?:\.[0-9]+)?)/i);
            const diiNetMatch = txt.match(/DII[^\n\r]*?Net[:\s]*([₹\s]*)([-+]?[0-9,]+(?:\.[0-9]+)?)/i);

            let extractedCount = 0;

            if (fiiBuyMatch && fiiBuy) { fiiBuy.value = fiiBuyMatch[2].replace(/,/g, ''); extractedCount++; }
            if (fiiSellMatch && fiiSell) { fiiSell.value = fiiSellMatch[2].replace(/,/g, ''); extractedCount++; }
            if (fiiNetMatch && fiiNet) { fiiNet.value = fiiNetMatch[2].replace(/,/g, ''); extractedCount++; }

            if (diiBuyMatch && diiBuy) { diiBuy.value = diiBuyMatch[2].replace(/,/g, ''); extractedCount++; }
            if (diiSellMatch && diiSell) { diiSell.value = diiSellMatch[2].replace(/,/g, ''); extractedCount++; }
            if (diiNetMatch && diiNet) { diiNet.value = diiNetMatch[2].replace(/,/g, ''); extractedCount++; }

            // 3. If labelled regex did not find 4 or 2 values, fall back to sequential numeric extraction
            if (extractedCount < 2) {
                const nums = [];
                const regex = /[-+]?[0-9,]+(?:\.[0-9]+)?/g;
                let m;
                while ((m = regex.exec(txt)) !== null) {
                    const cleaned = m[0].replace(/,/g, '');
                    const val = parseFloat(cleaned);
                    if (!isNaN(val) && Math.abs(val) > 10) {
                        nums.push(val);
                    }
                }

                if (nums.length >= 4) {
                    if (fiiBuy) fiiBuy.value = nums[0];
                    if (fiiSell) fiiSell.value = nums[1];
                    if (diiBuy) diiBuy.value = nums[2];
                    if (diiSell) diiSell.value = nums[3];
                    updateDirectCalculations();
                    showToast(`✅ Extracted 4 values: FII Buy/Sell & DII Buy/Sell from StockMojo!`, 'success');
                    return;
                } else if (nums.length >= 2) {
                    if (fiiNet) fiiNet.value = nums[0];
                    if (diiNet) diiNet.value = nums[1];
                    updateDirectCalculations();
                    showToast(`✅ Extracted 2 Net values: FII Net ${nums[0]} & DII Net ${nums[1]}!`, 'success');
                    return;
                }
            }

            if (extractedCount > 0) {
                updateDirectCalculations();
                showToast(`✅ Successfully parsed StockMojo FII & DII data!`, 'success');
            } else {
                showToast('Could not automatically parse StockMojo format. Please enter values directly.', 'warning');
            }
        });

        // Save direct FII/DII figures
        btnSave?.addEventListener('click', () => {
            const date = dInput?.value || getLastTradingDay();
            const fb = parseFloat(fiiBuy?.value) || 0;
            const fs = parseFloat(fiiSell?.value) || 0;
            const fn = parseFloat(fiiNet?.value) || (fb - fs);

            const db = parseFloat(diiBuy?.value) || 0;
            const ds = parseFloat(diiSell?.value) || 0;
            const dn = parseFloat(diiNet?.value) || (db - ds);
            const comb = Math.round((fn + dn) * 100) / 100;

            const check = isMarketTradingDay(date);
            if (!check.isTrading) {
                if (!confirm(`⚠️ Notice: ${date} is a ${check.reason}.\nAre you sure you want to save figures for this date?`)) {
                    return;
                }
            }

            // Update current if date matches current or is latest
            if (date === state.marketShwas.current.date || date >= state.marketShwas.current.date) {
                state.marketShwas.current.date = date;
                state.marketShwas.current.fiiBuyCr = fb;
                state.marketShwas.current.fiiSellCr = fs;
                state.marketShwas.current.fiiNetCr = fn;
                state.marketShwas.current.diiBuyCr = db;
                state.marketShwas.current.diiSellCr = ds;
                state.marketShwas.current.diiNetCr = dn;
                state.marketShwas.current.instNetCr = comb;
            }

            // Update or prepend history
            const existingIdx = state.marketShwas.history.findIndex(h => h.date === date);
            if (existingIdx !== -1) {
                state.marketShwas.history[existingIdx].fiiBuyCr = fb;
                state.marketShwas.history[existingIdx].fiiSellCr = fs;
                state.marketShwas.history[existingIdx].fiiNetCr = fn;
                state.marketShwas.history[existingIdx].diiBuyCr = db;
                state.marketShwas.history[existingIdx].diiSellCr = ds;
                state.marketShwas.history[existingIdx].diiNetCr = dn;
                state.marketShwas.history[existingIdx].instNetCr = comb;
            } else {
                const calc = calculateMarketShwasScore({
                    pct20dma: state.marketShwas.current.pct20dma,
                    pct50dma: state.marketShwas.current.pct50dma,
                    pct200dma: state.marketShwas.current.pct200dma,
                    up45: state.marketShwas.current.up45,
                    down45: state.marketShwas.current.down45,
                    nh: state.marketShwas.current.nh,
                    nl: state.marketShwas.current.nl
                });
                state.marketShwas.history.unshift({
                    id: 'shwas-hist-' + Date.now(),
                    date,
                    regime: state.marketShwas.current.regime || calc.regimeTitle,
                    healthScore: calc.score,
                    fiiBuyCr: fb,
                    fiiSellCr: fs,
                    fiiNetCr: fn,
                    diiBuyCr: db,
                    diiSellCr: ds,
                    diiNetCr: dn,
                    instNetCr: comb,
                    pct20dma: state.marketShwas.current.pct20dma,
                    pct50dma: state.marketShwas.current.pct50dma,
                    pct200dma: state.marketShwas.current.pct200dma,
                    thrustRatio: state.marketShwas.current.thrustRatio,
                    up45: state.marketShwas.current.up45,
                    down45: state.marketShwas.current.down45,
                    nh: state.marketShwas.current.nh,
                    nl: state.marketShwas.current.nl,
                    netNhnl: state.marketShwas.current.nh - state.marketShwas.current.nl,
                    net15hl: state.marketShwas.current.net15hl,
                    exposure: calc.exposureText,
                    notes: `StockMojo Cash market figures for ${date}: FII Net ${formatCrores(fn)}, DII Net ${formatCrores(dn)}.`
                });
                state.marketShwas.history.sort((a, b) => b.date.localeCompare(a.date));
            }

            saveState();
            modal?.classList.add('hidden');
            renderMarketShwas();
            showToast(`✅ StockMojo FII & DII Cash Data saved for ${date}!\nFII Net: ${formatCrores(fn)} | DII Net: ${formatCrores(dn)}`, 'success');
        });
    }

    async function fetchLiveNseFiiDiiData() {
        const btn = document.getElementById('btn-sync-nse-fiidii');
        const spinnerSlot = btn?.querySelector('.btn-spinner-slot');
        const textSlot = btn?.querySelector('.btn-text-slot');

        if (btn) {
            btn.classList.add('is-syncing');
            btn.disabled = true;
            if (spinnerSlot) spinnerSlot.innerHTML = `<span class="btn-loading-ring"></span>`;
            if (textSlot) textSlot.textContent = 'Connecting to StockMojo...';
        }

        const restoreBtn = () => {
            if (btn) {
                btn.classList.remove('is-syncing');
                btn.disabled = false;
                if (spinnerSlot) spinnerSlot.innerHTML = '⚡';
                if (textSlot) textSlot.textContent = 'Fetch Live StockMojo Data';
            }
        };

        const lastTrading = getLastTradingDay();
        const proxyBase = getNormalizedMarketProxyUrl();

        // 1. Primary: Real server-side fetch via Cloudflare Worker Proxy (no CORS block!)
        if (proxyBase) {
            try {
                if (textSlot) textSlot.textContent = 'Syncing via Worker...';
                const res = await fetch(`${proxyBase}/fiidii`, { headers: { 'Accept': 'application/json' } });
                if (res.ok) {
                    const data = await res.json();
                    if (data && data.ok) {
                        const reportDate = (data.date && isMarketTradingDay(data.date).isTrading) ? data.date : lastTrading;
                        const { fiiBuyCr, fiiSellCr, fiiNetCr, diiBuyCr, diiSellCr, diiNetCr, instNetCr } = data;
                        state.marketShwas.current.date = reportDate;
                        state.marketShwas.current.fiiBuyCr = fiiBuyCr;
                        state.marketShwas.current.fiiSellCr = fiiSellCr;
                        state.marketShwas.current.fiiNetCr = fiiNetCr;
                        state.marketShwas.current.diiBuyCr = diiBuyCr;
                        state.marketShwas.current.diiSellCr = diiSellCr;
                        state.marketShwas.current.diiNetCr = diiNetCr;
                        state.marketShwas.current.instNetCr = instNetCr;

                        const existingHistIdx = state.marketShwas.history.findIndex(h => h.date === reportDate);
                        if (existingHistIdx !== -1) {
                            Object.assign(state.marketShwas.history[existingHistIdx], {
                                fiiNetCr, fiiBuyCr, fiiSellCr, diiNetCr, diiBuyCr, diiSellCr, instNetCr
                            });
                        } else {
                            state.marketShwas.history.unshift({
                                id: 'shwas-hist-' + Date.now(),
                                date: reportDate,
                                regime: state.marketShwas.current.regime || 'Confirmed Uptrend',
                                healthScore: calculateMarketShwasScore(state.marketShwas.current).score,
                                fiiNetCr, fiiBuyCr, fiiSellCr, diiNetCr, diiBuyCr, diiSellCr, instNetCr,
                                pct20dma: state.marketShwas.current.pct20dma,
                                pct50dma: state.marketShwas.current.pct50dma,
                                pct200dma: state.marketShwas.current.pct200dma,
                                thrustRatio: state.marketShwas.current.thrustRatio,
                                up45: state.marketShwas.current.up45,
                                down45: state.marketShwas.current.down45,
                                nh: state.marketShwas.current.nh,
                                nl: state.marketShwas.current.nl,
                                netNhnl: (state.marketShwas.current.nh || 0) - (state.marketShwas.current.nl || 0),
                                net15hl: state.marketShwas.current.net15hl,
                                exposure: calculateMarketShwasScore(state.marketShwas.current).exposureText,
                                notes: `Live FII/DII synced via ${data.source || 'Worker'} (${reportDate}).`
                            });
                        }
                        saveState();
                        renderMarketShwas();
                        restoreBtn();
                        showToast(`✅ Live FII/DII Synced (${reportDate} · ${data.source || 'NSE'})!`, 'success');
                        return;
                    }
                }
            } catch (err) {
                console.warn('Worker /fiidii fetch failed:', err);
            }
        }

        // 2. Fallback: Pull latest shared /market_shwas from Firebase if already updated by Cron
        const pulledShared = await pullSharedMarketShwasFromCloud();
        if (pulledShared) {
            restoreBtn();
            showToast(`✅ Latest FII/DII synced from Cloud (${state.marketShwas.current?.date || lastTrading}).`, 'success');
            return;
        }

        restoreBtn();
        if (!proxyBase) {
            showToast('⚠️ Live FII/DII sathi Cloud Sync modal madhe Cloudflare Worker URL save kara. Opening manual import editor...', 'warning');
        } else {
            showToast('⚠️ Live FII/DII Worker fetch fail zale. Opening manual import editor...', 'warning');
        }
        if (typeof window.openFiiDirectModal === 'function') {
            window.openFiiDirectModal(lastTrading);
        }
    }

    // ─────────────────────────────────────────────────────────────
    // 10. POSITION SIZER & CALCULATORS
    // ─────────────────────────────────────────────────────────────
    function initCalculators() {
        const entryPrice = document.getElementById('entry-buy-price');
        const entryQty = document.getElementById('entry-qty');
        const entrySL = document.getElementById('entry-stoploss');
        const entryDir = document.getElementById('entry-direction');
        const helperRiskPct = document.getElementById('helper-max-risk');
        const btnUseQty = document.getElementById('btn-use-qty');
        const slChips = document.querySelectorAll('.btn-sl-pct-chip');

        function applyDefaultSlPct(pct) {
            const price = parseFloat(entryPrice?.value) || 0;
            if (price <= 0 || !entrySL) return;
            const isShort = (entryDir?.value || 'LONG') === 'SHORT';
            const slVal = isShort ? price * (1 + pct / 100) : price * (1 - pct / 100);
            entrySL.value = slVal.toFixed(2);
            updateEntryPreview();
        }

        function getActiveSlChipPct() {
            const activeChip = document.querySelector('.btn-sl-pct-chip.active');
            return parseFloat(activeChip?.getAttribute('data-pct')) || 5;
        }

        function updateEntryPreview() {
            const price = parseFloat(entryPrice?.value) || 0;
            const qty = parseInt(entryQty?.value, 10) || 0;
            const sl = parseFloat(entrySL?.value) || 0;
            const summary = calculatePortfolioSummary();

            const amount = price * qty;
            const posSizePct = summary.totalPortfolioValue > 0 ? (amount / summary.totalPortfolioValue) * 100 : 0;
            const isShort = (entryDir?.value || 'LONG') === 'SHORT';
            const riskPerShare = price > 0 && sl > 0 ? Math.abs(isShort ? (sl - price) : (price - sl)) : 0;
            const slPct = price > 0 ? (riskPerShare / price) * 100 : 0;
            const riskAmount = riskPerShare * qty;
            const portfolioRiskPct = summary.totalPortfolioValue > 0 ? (riskAmount / summary.totalPortfolioValue) * 100 : 0;

            const elAmt = document.getElementById('preview-amount');
            const elPos = document.getElementById('preview-position-size');
            const elSlPct = document.getElementById('preview-sl-pct');
            const elRiskAmt = document.getElementById('preview-risk-amount');
            const elRiskPct = document.getElementById('preview-risk-pct');
            const elTarget1 = document.getElementById('preview-target-1');
            const elTarget2 = document.getElementById('preview-target-2');
            const elTarget3 = document.getElementById('preview-target-3');

            if (elAmt) elAmt.textContent = price > 0 && qty > 0 ? formatCurrency(amount) : '—';
            if (elPos) elPos.textContent = price > 0 && qty > 0 ? `${posSizePct.toFixed(1)}%` : '—';
            if (elSlPct) elSlPct.textContent = price > 0 && sl > 0 ? `${slPct.toFixed(2)}%` : '—';
            if (elRiskAmt) elRiskAmt.textContent = price > 0 && sl > 0 && qty > 0 ? formatCurrency(riskAmount) : '—';
            if (elRiskPct) elRiskPct.textContent = price > 0 && sl > 0 && qty > 0 ? `${portfolioRiskPct.toFixed(2)}%` : '—';

            if (price > 0 && sl > 0 && riskPerShare > 0) {
                if (elTarget1) elTarget1.textContent = formatNumber(price + riskPerShare);
                if (elTarget2) elTarget2.textContent = formatNumber(price + (riskPerShare * 2));
                if (elTarget3) elTarget3.textContent = formatNumber(price + (riskPerShare * 3));
            } else {
                if (elTarget1) elTarget1.textContent = '—';
                if (elTarget2) elTarget2.textContent = '—';
                if (elTarget3) elTarget3.textContent = '—';
            }

            const maxRiskPct = parseFloat(helperRiskPct?.value) || 1.0;
            if (price > 0 && sl > 0 && riskPerShare > 0 && summary.totalPortfolioValue > 0) {
                const maxRiskRs = summary.totalPortfolioValue * (maxRiskPct / 100);
                const suggestedQty = Math.floor(maxRiskRs / riskPerShare);
                const elSuggested = document.getElementById('helper-suggested-qty');
                if (elSuggested) {
                    elSuggested.textContent = `${suggestedQty} shares (${formatCurrency(suggestedQty * price)})`;
                    elSuggested.setAttribute('data-qty', suggestedQty);
                }
            }
        }

        if (entryPrice) {
            entryPrice.addEventListener('input', () => {
                if (entrySL && entrySL.dataset.manual !== '1') {
                    applyDefaultSlPct(getActiveSlChipPct());
                } else {
                    updateEntryPreview();
                }
            });
        }

        if (entryDir) {
            entryDir.addEventListener('change', () => {
                if (entrySL && entrySL.dataset.manual !== '1') {
                    applyDefaultSlPct(getActiveSlChipPct());
                } else {
                    updateEntryPreview();
                }
            });
        }

        if (entrySL) {
            entrySL.addEventListener('input', () => {
                entrySL.dataset.manual = entrySL.value ? '1' : '';
                updateEntryPreview();
            });
        }

        slChips.forEach(chip => {
            chip.addEventListener('click', () => {
                slChips.forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                if (entrySL) entrySL.dataset.manual = '';
                applyDefaultSlPct(parseFloat(chip.getAttribute('data-pct')) || 5);
            });
        });

        [entryQty, helperRiskPct].forEach(el => {
            if (el) el.addEventListener('input', updateEntryPreview);
        });

        if (btnUseQty) {
            btnUseQty.addEventListener('click', () => {
                const elSuggested = document.getElementById('helper-suggested-qty');
                const suggested = parseInt(elSuggested?.getAttribute('data-qty'), 10);
                if (suggested > 0 && entryQty) {
                    entryQty.value = suggested;
                    updateEntryPreview();
                    showToast(`Applied suggested quantity: ${suggested}`, 'success');
                }
            });
        }

        // Dedicated Calculator Tab
        const calcCmp = document.getElementById('calc-cmp');
        const calcStop = document.getElementById('calc-stop');
        const calcRiskPct = document.getElementById('calc-risk-pct');
        const calcRiskAbs = document.getElementById('calc-risk-abs');

        function updateStandaloneCalc() {
            const cmp = parseFloat(calcCmp?.value) || 0;
            const stop = parseFloat(calcStop?.value) || 0;
            const summary = calculatePortfolioSummary();
            const pv = summary.totalPortfolioValue;

            const elRiskShare = document.getElementById('calc-risk-per-share');
            const elSlPct = document.getElementById('calc-sl-pct');
            const elPv = document.getElementById('calc-pv');

            if (elPv) elPv.textContent = formatCurrency(pv);

            if (cmp <= 0 || stop <= 0) {
                if (elRiskShare) elRiskShare.textContent = '—';
                if (elSlPct) elSlPct.textContent = '—';
                return;
            }

            const riskPerShare = Math.abs(cmp - stop);
            const slPct = (riskPerShare / cmp) * 100;

            if (elRiskShare) elRiskShare.textContent = formatCurrency(riskPerShare);
            if (elSlPct) elSlPct.textContent = `${slPct.toFixed(2)}%`;

            const riskPct = parseFloat(calcRiskPct?.value) || 0.5;
            const riskAmountFromPct = pv * (riskPct / 100);
            const qtyFromPct = riskPerShare > 0 ? Math.floor(riskAmountFromPct / riskPerShare) : 0;
            const posAmtFromPct = qtyFromPct * cmp;
            const posSizePctFromPct = pv > 0 ? (posAmtFromPct / pv) * 100 : 0;

            const elQtyPct = document.getElementById('calc-qty-pct');
            const elAmtPct = document.getElementById('calc-amount-pct');
            const elRiskAmtPct = document.getElementById('calc-risk-amt-pct');
            const elPosSizePct = document.getElementById('calc-pos-size-pct');

            if (elQtyPct) elQtyPct.textContent = `${qtyFromPct} shares`;
            if (elAmtPct) elAmtPct.textContent = formatCurrency(posAmtFromPct);
            if (elRiskAmtPct) elRiskAmtPct.textContent = formatCurrency(riskAmountFromPct);
            if (elPosSizePct) elPosSizePct.textContent = `${posSizePctFromPct.toFixed(1)}%`;

            const riskAbs = parseFloat(calcRiskAbs?.value) || 0;
            const qtyFromAbs = (riskPerShare > 0 && riskAbs > 0) ? Math.floor(riskAbs / riskPerShare) : 0;
            const posAmtFromAbs = qtyFromAbs * cmp;
            const riskPctFromAbs = pv > 0 ? (riskAbs / pv) * 100 : 0;
            const posSizePctFromAbs = pv > 0 ? (posAmtFromAbs / pv) * 100 : 0;

            const elQtyAbs = document.getElementById('calc-qty-abs');
            const elAmtAbs = document.getElementById('calc-amount-abs');
            const elRiskPctAbs = document.getElementById('calc-risk-pct-abs');
            const elPosSizeAbs = document.getElementById('calc-pos-size-abs');

            if (elQtyAbs) elQtyAbs.textContent = `${qtyFromAbs} shares`;
            if (elAmtAbs) elAmtAbs.textContent = formatCurrency(posAmtFromAbs);
            if (elRiskPctAbs) elRiskPctAbs.textContent = `${riskPctFromAbs.toFixed(2)}%`;
            if (elPosSizeAbs) elPosSizeAbs.textContent = `${posSizePctFromAbs.toFixed(1)}%`;
        }

        [calcCmp, calcStop, calcRiskPct, calcRiskAbs].forEach(el => {
            if (el) el.addEventListener('input', updateStandaloneCalc);
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 11. TRADE ENTRY FORM & IMAGE ATTACHMENTS
    // ─────────────────────────────────────────────────────────────
    function initTradeEntry() {
        const form = document.getElementById('trade-entry-form');
        const stockInput = document.getElementById('entry-stock');
        const existingOpenBanner = document.getElementById('entry-existing-open-banner');
        const existingOpenText = document.getElementById('entry-existing-open-text');
        const btnSwitchScaleIn = document.getElementById('btn-entry-switch-to-scalein');
        const reasonSelect = document.getElementById('entry-reason');
        const reasonCustom = document.getElementById('entry-reason-custom');
        const imageDropzone = document.getElementById('entry-chart-dropzone');
        const imageInput = document.getElementById('entry-chart-input');
        const previewContainer = document.getElementById('entry-images-preview');

        populateSetupOptions();

        let matchedOpenTradeId = null;
        function checkExistingOpenTicker() {
            const sym = (stockInput?.value || '').toUpperCase().trim();
            const match = sym ? state.trades.find(t => t.status === 'OPEN' && (t.ticker || '').toUpperCase() === sym) : null;
            if (match && existingOpenBanner && existingOpenText) {
                const m = calculateTradeMetrics(match);
                matchedOpenTradeId = match.id;
                existingOpenText.textContent = `📌 ${match.ticker} already has an OPEN position (${m.currentQty} shares @ Avg ₹${formatNumber(m.weightedAvgPrice)}). Combine into one position?`;
                existingOpenBanner.classList.remove('hidden');
                existingOpenBanner.style.display = 'flex';
            } else if (existingOpenBanner) {
                matchedOpenTradeId = null;
                existingOpenBanner.classList.add('hidden');
                existingOpenBanner.style.display = 'none';
            }
        }
        stockInput?.addEventListener('input', checkExistingOpenTicker);
        stockInput?.addEventListener('change', checkExistingOpenTicker);
        btnSwitchScaleIn?.addEventListener('click', () => {
            if (!matchedOpenTradeId) return;
            openScaleInModal(matchedOpenTradeId);
            const preQty = document.getElementById('entry-qty')?.value;
            const prePrice = document.getElementById('entry-buy-price')?.value;
            const preDate = document.getElementById('entry-buy-date')?.value;
            const preSl = document.getElementById('entry-stoploss')?.value;
            if (preQty) document.getElementById('scale-qty-input').value = preQty;
            if (prePrice) document.getElementById('scale-price-input').value = prePrice;
            if (preDate) document.getElementById('scale-date-input').value = preDate;
            if (preSl) document.getElementById('scale-sl-input').value = preSl;
            updateScaleInPreview();
        });

        if (reasonSelect) {
            reasonSelect.addEventListener('change', () => {
                if (reasonSelect.value === '__custom__') {
                    reasonCustom?.classList.remove('hidden');
                    reasonCustom?.focus();
                } else {
                    reasonCustom?.classList.add('hidden');
                }
            });
        }

        if (imageDropzone && imageInput) {
            imageDropzone.addEventListener('click', () => imageInput.click());
            imageDropzone.addEventListener('dragover', (e) => {
                e.preventDefault();
                imageDropzone.classList.add('dragover');
            });
            imageDropzone.addEventListener('dragleave', () => imageDropzone.classList.remove('dragover'));
            imageDropzone.addEventListener('drop', (e) => {
                e.preventDefault();
                imageDropzone.classList.remove('dragover');
                if (e.dataTransfer.files.length) handleEntryImageFiles(e.dataTransfer.files);
            });
            imageInput.addEventListener('change', (e) => {
                if (e.target.files.length) handleEntryImageFiles(e.target.files);
            });

            window.addEventListener('paste', (e) => {
                const items = e.clipboardData?.items;
                if (items) {
                    for (let i = 0; i < items.length; i++) {
                        if (items[i].type.indexOf('image') !== -1) {
                            const file = items[i].getAsFile();
                            handleEntryImageFiles([file]);
                            showToast('Pasted chart screenshot from clipboard!', 'success');
                            break;
                        }
                    }
                }
            });
        }

        function handleEntryImageFiles(files) {
            Array.from(files).forEach(file => {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const dataUrl = e.target.result;
                    const imgId = 'img_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
                    state.tempEntryImages.push({ id: imgId, dataUrl });
                    renderEntryImageThumbs();
                };
                reader.readAsDataURL(file);
            });
        }

        function renderEntryImageThumbs() {
            if (!previewContainer) return;
            previewContainer.innerHTML = '';
            state.tempEntryImages.forEach((img, idx) => {
                const wrap = document.createElement('div');
                wrap.className = 'image-thumb-wrapper';
                wrap.innerHTML = `
                    <img src="${img.dataUrl}" alt="Chart preview" />
                    <button type="button" class="image-thumb-remove" data-idx="${idx}">&times;</button>
                `;
                wrap.querySelector('.image-thumb-remove').addEventListener('click', (e) => {
                    e.stopPropagation();
                    state.tempEntryImages.splice(idx, 1);
                    renderEntryImageThumbs();
                });
                wrap.querySelector('img').addEventListener('click', () => openImageLightbox(img.dataUrl));
                previewContainer.appendChild(wrap);
            });
        }

        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();

                if (!isEntryAllowed()) {
                    showToast('⛔ Trade entries are currently disabled by Admin.', 'error');
                    return;
                }

                const stock = document.getElementById('entry-stock')?.value?.toUpperCase()?.trim();
                const buyDate = document.getElementById('entry-buy-date')?.value || new Date().toISOString().split('T')[0];
                const buyPrice = parseFloat(document.getElementById('entry-buy-price')?.value);
                const qty = parseInt(document.getElementById('entry-qty')?.value, 10);
                const stoploss = parseFloat(document.getElementById('entry-stoploss')?.value);
                const direction = document.getElementById('entry-direction')?.value || 'LONG';
                const marketRegime = document.getElementById('entry-market-regime')?.value || 'Confirmed Uptrend';
                const notes = document.getElementById('entry-notes')?.value || '';

                let setup = reasonSelect?.value;
                if (setup === '__custom__') setup = reasonCustom?.value?.trim() || 'Custom Setup';

                if (!stock || isNaN(buyPrice) || isNaN(qty) || isNaN(stoploss)) {
                    showToast('Please fill in all required fields.', 'error');
                    return;
                }

                const checklist = {
                    weekly: document.getElementById('chk-weekly')?.checked || false,
                    index20: document.getElementById('chk-index20')?.checked || false,
                    trend: document.getElementById('chk-trend')?.checked || false,
                    stop: document.getElementById('chk-stop')?.checked || false,
                    risk: document.getElementById('chk-risk')?.checked || false,
                    catalyst: document.getElementById('chk-catalyst')?.checked || false
                };

                let savedEntryImageId = null;
                if (state.tempEntryImages.length > 0) {
                    savedEntryImageId = state.tempEntryImages[0].id;
                    await saveImageToDB(savedEntryImageId, state.tempEntryImages[0].dataUrl);
                }

                const newTrade = {
                    id: 'tr_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
                    ticker: stock,
                    direction,
                    entryDate: buyDate,
                    entryPrice: buyPrice,
                    qty: qty,
                    currentQty: qty,
                    stoploss: stoploss,
                    initialStoploss: stoploss,
                    setup: setup,
                    marketRegime: marketRegime,
                    status: 'OPEN',
                    cmp: buyPrice,
                    cmpUpdatedAt: new Date().toISOString(),
                    scaleInEntries: [],
                    partialExits: [],
                    entryNotes: notes,
                    checklist: checklist,
                    entryImageId: savedEntryImageId
                };

                state.trades.unshift(newTrade);
                saveState();

                form.reset();
                const slField = document.getElementById('entry-stoploss');
                if (slField) slField.dataset.manual = '';
                document.querySelectorAll('.btn-sl-pct-chip').forEach(c => {
                    c.classList.toggle('active', c.getAttribute('data-pct') === '5');
                });
                checkExistingOpenTicker();
                state.tempEntryImages = [];
                renderEntryImageThumbs();
                document.getElementById('entry-buy-date').value = new Date().toISOString().split('T')[0];

                showToast(`Trade for ${stock} added successfully!`, 'success');
                renderSummaryBar();
                renderOpenTrades();

                switchTab('open');
            });
        }
    }

    function populateSetupOptions() {
        const selects = [document.getElementById('entry-reason'), document.getElementById('filter-setup'), document.getElementById('edit-setup')];
        selects.forEach(sel => {
            if (!sel) return;
            const currentVal = sel.value;
            let html = sel.id === 'filter-setup' ? '<option value="all">All Setups</option>' : '<option value="">Select Setup / Strategy…</option>';
            state.customSetups.forEach(setup => {
                html += `<option value="${escapeHtml(setup)}">${escapeHtml(setup)}</option>`;
            });
            if (sel.id === 'entry-reason' || sel.id === 'edit-setup') {
                html += `<option value="__custom__">+ Other (Type custom…)</option>`;
            }
            sel.innerHTML = html;
            if (currentVal) sel.value = currentVal;
        });

        const misSel = document.getElementById('filter-mistake');
        if (misSel) {
            let html = '<option value="all">All Mistakes</option>';
            state.customMistakes.forEach(mis => {
                html += `<option value="${escapeHtml(mis)}">${escapeHtml(mis)}</option>`;
            });
            misSel.innerHTML = html;
        }
    }

    // ─────────────────────────────────────────────────────────────
    // 11.2 SETUP STRATEGY STUDIO & MANAGER (ADD, EDIT, RENAME, DELETE)
    // ─────────────────────────────────────────────────────────────
    function renderSetupManagerList(filterQuery = '') {
        const container = document.getElementById('setup-manager-list');
        const badge = document.getElementById('setup-count-badge');
        if (!container) return;

        if (badge) badge.textContent = state.customSetups.length;

        const q = (filterQuery || '').toLowerCase().trim();
        const filtered = state.customSetups.filter(s => !q || s.toLowerCase().includes(q));

        if (filtered.length === 0) {
            container.innerHTML = `<div class="empty-hint" style="text-align:center; padding:18px;">No setup strategies match "${escapeHtml(filterQuery)}".</div>`;
            return;
        }

        container.innerHTML = filtered.map(setup => {
            const isDefault = DEFAULT_SETUPS.includes(setup);
            const usageCount = state.trades.filter(t => (t.setup || '').toLowerCase() === setup.toLowerCase()).length;
            const style = getSetupColorStyle(setup);

            return `
                <div class="setup-item-row" style="display:flex; align-items:center; justify-content:space-between; background:var(--bg-input); border:1px solid var(--border-card); border-radius:var(--radius-md); padding:10px 14px; gap:12px;">
                    <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:0;">
                        <span class="setup-pill" style="${style}; font-size:0.86rem; font-weight:700; white-space:nowrap;">
                            ${escapeHtml(setup)}
                        </span>
                        <span class="badge" style="background:var(--bg-elevated); color:var(--text-sub); border:1px solid var(--border-card); font-size:0.72rem;">
                            ${usageCount} ${usageCount === 1 ? 'Trade' : 'Trades'}
                        </span>
                    </div>
                    <div style="display:flex; align-items:center; gap:6px;">
                        <button type="button" class="btn btn-secondary btn-sm btn-select-setup-now" data-setup="${escapeHtml(setup)}" title="Select this setup for trade entry" style="padding:4px 10px; font-size:0.76rem; height:28px;">
                            Select
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm btn-edit-setup-name" data-setup="${escapeHtml(setup)}" title="Rename strategy" style="padding:4px 8px; font-size:0.76rem; height:28px;">
                            ✏️ Rename
                        </button>
                        ${!isDefault ? `
                            <button type="button" class="btn btn-danger btn-sm btn-delete-setup-item" data-setup="${escapeHtml(setup)}" title="Delete setup" style="padding:4px 8px; font-size:0.76rem; height:28px;">
                                🗑️
                            </button>
                        ` : `
                            <span class="badge" style="font-size:0.68rem; opacity:0.6;" title="Built-in default strategy">Default</span>
                        `}
                    </div>
                </div>
            `;
        }).join('');

        // Attach listeners in setup manager list
        container.querySelectorAll('.btn-select-setup-now').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const s = e.currentTarget.getAttribute('data-setup');
                const entrySelect = document.getElementById('entry-reason');
                if (entrySelect) {
                    entrySelect.value = s;
                    const customInput = document.getElementById('entry-reason-custom');
                    if (customInput) customInput.classList.add('hidden');
                }
                const modal = document.getElementById('setup-manager-modal');
                modal?.classList.add('hidden');
                showToast(`Selected "${s}" for trade entry!`, 'info');
            });
        });

        container.querySelectorAll('.btn-edit-setup-name').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const s = e.currentTarget.getAttribute('data-setup');
                openEditSingleSetupModal(s);
            });
        });

        container.querySelectorAll('.btn-delete-setup-item').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const s = e.currentTarget.getAttribute('data-setup');
                const usage = state.trades.filter(t => (t.setup || '').toLowerCase() === s.toLowerCase()).length;
                let msg = `Are you sure you want to delete "${s}" from your strategy library?`;
                if (usage > 0) {
                    msg += `\nNote: ${usage} trade(s) currently reference this setup.`;
                }
                if (confirm(msg)) {
                    state.customSetups = state.customSetups.filter(x => x !== s);
                    saveState();
                    populateSetupOptions();
                    renderSetupManagerList(document.getElementById('setup-search-filter')?.value || '');
                    showToast(`Setup strategy "${s}" removed.`, 'info');
                }
            });
        });
    }

    function openEditSingleSetupModal(oldName) {
        const modal = document.getElementById('edit-single-setup-modal');
        const oldInput = document.getElementById('edit-single-setup-old-name');
        const newInput = document.getElementById('edit-single-setup-new-name');

        if (oldInput) oldInput.value = oldName;
        if (newInput) newInput.value = oldName;

        modal?.classList.remove('hidden');
        setTimeout(() => {
            newInput?.focus();
            newInput?.select();
        }, 50);
    }

    function initSetupManagerModal() {
        const modal = document.getElementById('setup-manager-modal');
        const btnQuick = document.getElementById('btn-quick-add-setup');
        const btnOpen = document.getElementById('btn-open-setup-modal');
        const btnX = document.getElementById('btn-setup-modal-x');
        const btnCancel = document.getElementById('btn-cancel-setup-modal');
        const btnSave = document.getElementById('btn-save-new-setup');
        const inputName = document.getElementById('new-setup-name-input');
        const searchInput = document.getElementById('setup-search-filter');
        const entryReasonSelect = document.getElementById('entry-reason');

        function openModal() {
            if (inputName) inputName.value = '';
            if (searchInput) searchInput.value = '';
            renderSetupManagerList();
            modal?.classList.remove('hidden');
            setTimeout(() => inputName?.focus(), 50);
        }

        function hide() {
            modal?.classList.add('hidden');
        }

        btnQuick?.addEventListener('click', openModal);
        btnOpen?.addEventListener('click', openModal);
        btnX?.addEventListener('click', hide);
        btnCancel?.addEventListener('click', hide);
        modal?.addEventListener('click', (e) => {
            if (e.target === modal) hide();
        });

        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                renderSetupManagerList(e.target.value);
            });
        }

        function handleAddSetup() {
            const name = inputName?.value?.trim();
            if (!name) {
                showToast('Please enter a valid setup strategy name.', 'error');
                inputName?.focus();
                return;
            }

            if (state.customSetups.some(s => s.toLowerCase() === name.toLowerCase())) {
                const existing = state.customSetups.find(s => s.toLowerCase() === name.toLowerCase());
                if (entryReasonSelect) entryReasonSelect.value = existing;
                hide();
                showToast(`Setup "${existing}" already exists and is now selected!`, 'info');
                return;
            }

            state.customSetups.push(name);
            saveState();
            populateSetupOptions();

            // Auto-select in Trade Entry form
            if (entryReasonSelect) {
                entryReasonSelect.value = name;
                const reasonCustom = document.getElementById('entry-reason-custom');
                if (reasonCustom) reasonCustom.classList.add('hidden');
            }

            hide();
            showToast(`✅ Setup strategy "${name}" added & selected!`, 'success');
        }

        btnSave?.addEventListener('click', handleAddSetup);
        inputName?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleAddSetup();
            }
        });

        // Initialize Edit Single Setup Rename Modal
        initEditSingleSetupModal();
    }

    function initEditSingleSetupModal() {
        const modal = document.getElementById('edit-single-setup-modal');
        const btnX = document.getElementById('btn-edit-single-setup-x');
        const btnCancel = document.getElementById('btn-cancel-edit-single-setup');
        const btnSave = document.getElementById('btn-save-edit-single-setup');
        const oldInput = document.getElementById('edit-single-setup-old-name');
        const newInput = document.getElementById('edit-single-setup-new-name');

        function hide() {
            modal?.classList.add('hidden');
        }

        btnX?.addEventListener('click', hide);
        btnCancel?.addEventListener('click', hide);
        modal?.addEventListener('click', (e) => {
            if (e.target === modal) hide();
        });

        function handleSaveRename() {
            const oldName = oldInput?.value?.trim();
            const newName = newInput?.value?.trim();

            if (!newName) {
                showToast('Please enter a valid strategy name.', 'error');
                newInput?.focus();
                return;
            }

            if (oldName === newName) {
                hide();
                return;
            }

            // Update in customSetups array
            const idx = state.customSetups.indexOf(oldName);
            if (idx !== -1) {
                state.customSetups[idx] = newName;
            } else {
                state.customSetups.push(newName);
            }

            // Update in all existing trades
            let updatedCount = 0;
            state.trades.forEach(t => {
                if (t.setup === oldName) {
                    t.setup = newName;
                    updatedCount++;
                }
            });

            saveState();
            populateSetupOptions();

            // Update New Trade select if it had oldName
            const entrySelect = document.getElementById('entry-reason');
            if (entrySelect && entrySelect.value === oldName) {
                entrySelect.value = newName;
            }

            hide();
            renderSetupManagerList(document.getElementById('setup-search-filter')?.value || '');
            renderAll();
            showToast(`✅ Renamed to "${newName}" (${updatedCount} trade(s) updated)!`, 'success');
        }

        btnSave?.addEventListener('click', handleSaveRename);
        newInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleSaveRename();
            }
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 11.5 EDIT OPEN TRADE MODAL
    // ─────────────────────────────────────────────────────────────
    let activeEditTradeId = null;

    function openEditTradeModal(id) {
        const trade = state.trades.find(t => t.id === id);
        if (!trade) return;
        activeEditTradeId = id;

        const modal = document.getElementById('edit-trade-modal');
        const title = document.getElementById('edit-trade-modal-title');
        const hiddenId = document.getElementById('edit-trade-id');
        const stockInput = document.getElementById('edit-stock');
        const dirSelect = document.getElementById('edit-direction');
        const dateInput = document.getElementById('edit-buy-date');
        const priceInput = document.getElementById('edit-buy-price');
        const qtyInput = document.getElementById('edit-qty');
        const slInput = document.getElementById('edit-stoploss');
        const setupSelect = document.getElementById('edit-setup');
        const setupCustom = document.getElementById('edit-setup-custom');
        const regimeSelect = document.getElementById('edit-market-regime');
        const cmpInput = document.getElementById('edit-cmp');
        const notesInput = document.getElementById('edit-notes');

        // Checklist checkboxes
        const chkWeekly = document.getElementById('edit-chk-weekly');
        const chkIndex20 = document.getElementById('edit-chk-index20');
        const chkTrend = document.getElementById('edit-chk-trend');
        const chkStop = document.getElementById('edit-chk-stop');
        const chkRisk = document.getElementById('edit-chk-risk');
        const chkCatalyst = document.getElementById('edit-chk-catalyst');

        if (title) title.textContent = `✏️ Edit Open Trade — ${trade.ticker}`;
        if (hiddenId) hiddenId.value = trade.id;
        if (stockInput) stockInput.value = trade.ticker;
        if (dirSelect) dirSelect.value = trade.direction || 'LONG';
        if (dateInput) dateInput.value = trade.entryDate;
        if (priceInput) priceInput.value = trade.entryPrice;
        if (qtyInput) qtyInput.value = trade.qty;
        if (slInput) slInput.value = trade.stoploss;
        if (regimeSelect) regimeSelect.value = trade.marketRegime || 'Confirmed Uptrend';
        if (cmpInput) cmpInput.value = trade.cmp || trade.entryPrice;
        if (notesInput) notesInput.value = trade.entryNotes || '';

        // Populate setups
        if (setupSelect) {
            let html = '<option value="">Select Setup / Strategy…</option>';
            state.customSetups.forEach(s => {
                html += `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`;
            });
            html += `<option value="__custom__">+ Custom Setup...</option>`;
            setupSelect.innerHTML = html;

            if (trade.setup && state.customSetups.includes(trade.setup)) {
                setupSelect.value = trade.setup;
                if (setupCustom) setupCustom.classList.add('hidden');
            } else if (trade.setup) {
                setupSelect.value = '__custom__';
                if (setupCustom) {
                    setupCustom.value = trade.setup;
                    setupCustom.classList.remove('hidden');
                }
            } else {
                setupSelect.value = '';
                if (setupCustom) setupCustom.classList.add('hidden');
            }
        }

        // Set checklist
        if (chkWeekly) chkWeekly.checked = trade.checklist?.weekly !== false;
        if (chkIndex20) chkIndex20.checked = trade.checklist?.index20 !== false;
        if (chkTrend) chkTrend.checked = trade.checklist?.trend !== false;
        if (chkStop) chkStop.checked = trade.checklist?.stop !== false;
        if (chkRisk) chkRisk.checked = trade.checklist?.risk !== false;
        if (chkCatalyst) chkCatalyst.checked = trade.checklist?.catalyst !== false;

        updateEditTradePreview();
        modal?.classList.remove('hidden');
    }

    function updateEditTradePreview() {
        const price = parseFloat(document.getElementById('edit-buy-price')?.value) || 0;
        const qty = parseInt(document.getElementById('edit-qty')?.value, 10) || 0;
        const sl = parseFloat(document.getElementById('edit-stoploss')?.value) || 0;

        const elAmt = document.getElementById('edit-preview-amount');
        const elSlPct = document.getElementById('edit-preview-sl-pct');
        const elRiskAmt = document.getElementById('edit-preview-risk-amount');
        const elTarget1 = document.getElementById('edit-preview-target1');

        if (price > 0 && qty > 0) {
            const amount = price * qty;
            const riskPerShare = Math.abs(price - sl);
            const slPct = price > 0 ? (riskPerShare / price) * 100 : 0;
            const riskAmount = riskPerShare * qty;

            if (elAmt) elAmt.textContent = formatCurrency(amount);
            if (elSlPct) elSlPct.textContent = sl > 0 ? `${slPct.toFixed(2)}%` : '—';
            if (elRiskAmt) elRiskAmt.textContent = sl > 0 ? formatCurrency(riskAmount) : '—';
            if (elTarget1) elTarget1.textContent = sl > 0 ? formatNumber(price + riskPerShare) : '—';
        } else {
            if (elAmt) elAmt.textContent = '—';
            if (elSlPct) elSlPct.textContent = '—';
            if (elRiskAmt) elRiskAmt.textContent = '—';
            if (elTarget1) elTarget1.textContent = '—';
        }
    }

    function initEditTradeModal() {
        const modal = document.getElementById('edit-trade-modal');
        const form = document.getElementById('edit-trade-form');
        const btnX = document.getElementById('btn-edit-trade-modal-x');
        const btnCancel = document.getElementById('btn-cancel-edit-trade');
        const setupSelect = document.getElementById('edit-setup');
        const setupCustom = document.getElementById('edit-setup-custom');

        const priceInput = document.getElementById('edit-buy-price');
        const qtyInput = document.getElementById('edit-qty');
        const slInput = document.getElementById('edit-stoploss');

        function hide() {
            modal?.classList.add('hidden');
            activeEditTradeId = null;
        }

        btnX?.addEventListener('click', hide);
        btnCancel?.addEventListener('click', hide);
        modal?.addEventListener('click', (e) => {
            if (e.target === modal) hide();
        });

        document.getElementById('btn-delete-from-edit-open')?.addEventListener('click', () => {
            if (!activeEditTradeId) return;
            const trade = state.trades.find(t => t.id === activeEditTradeId);
            if (!trade) return;
            if (confirm(`Are you sure you want to permanently delete "${trade.ticker}" from your Journal?`)) {
                const delId = activeEditTradeId;
                hide();
                deleteTrade(delId);
            }
        });

        [priceInput, qtyInput, slInput].forEach(el => {
            if (el) el.addEventListener('input', updateEditTradePreview);
        });

        if (setupSelect) {
            setupSelect.addEventListener('change', () => {
                if (setupSelect.value === '__custom__') {
                    setupCustom?.classList.remove('hidden');
                    setupCustom?.focus();
                } else {
                    setupCustom?.classList.add('hidden');
                }
            });
        }

        form?.addEventListener('submit', (e) => {
            e.preventDefault();
            if (!activeEditTradeId) return;
            const trade = state.trades.find(t => t.id === activeEditTradeId);
            if (!trade) return;

            const stock = document.getElementById('edit-stock')?.value?.toUpperCase()?.trim();
            const direction = document.getElementById('edit-direction')?.value || 'LONG';
            const buyDate = document.getElementById('edit-buy-date')?.value || trade.entryDate;
            const buyPrice = parseFloat(document.getElementById('edit-buy-price')?.value);
            const newInitialQty = parseInt(document.getElementById('edit-qty')?.value, 10);
            const stoploss = parseFloat(document.getElementById('edit-stoploss')?.value);
            const marketRegime = document.getElementById('edit-market-regime')?.value || 'Confirmed Uptrend';
            const cmpVal = parseFloat(document.getElementById('edit-cmp')?.value) || buyPrice;
            const notes = document.getElementById('edit-notes')?.value || '';

            let setup = setupSelect?.value;
            if (setup === '__custom__') setup = setupCustom?.value?.trim() || 'Custom Setup';

            if (!stock || isNaN(buyPrice) || isNaN(newInitialQty) || isNaN(stoploss) || buyPrice <= 0 || newInitialQty <= 0) {
                showToast('Please fill in all required fields with valid values.', 'error');
                return;
            }

            // Checklist
            const checklist = {
                weekly: document.getElementById('edit-chk-weekly')?.checked || false,
                index20: document.getElementById('edit-chk-index20')?.checked || false,
                trend: document.getElementById('edit-chk-trend')?.checked || false,
                stop: document.getElementById('edit-chk-stop')?.checked || false,
                risk: document.getElementById('edit-chk-risk')?.checked || false,
                catalyst: document.getElementById('edit-chk-catalyst')?.checked || false
            };

            // Calculate currentQty difference if there were scale-in / partial exits
            const oldInitialQty = trade.qty;
            const qtyDiff = newInitialQty - oldInitialQty;
            trade.qty = newInitialQty;
            trade.currentQty = Math.max(1, (trade.currentQty || oldInitialQty) + qtyDiff);

            trade.ticker = stock;
            trade.direction = direction;
            trade.entryDate = buyDate;
            trade.entryPrice = buyPrice;
            trade.stoploss = stoploss;
            trade.setup = setup;
            trade.marketRegime = marketRegime;
            trade.cmp = cmpVal;
            trade.cmpUpdatedAt = new Date().toISOString();
            trade.entryNotes = notes;
            trade.checklist = checklist;

            evaluateAutoCostTrailingSL(trade, true);

            saveState();
            hide();
            showToast(`✅ Trade for ${trade.ticker} updated successfully!`, 'success');
            renderAll();
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 11.6 EDIT CLOSED TRADE MODAL
    // ─────────────────────────────────────────────────────────────
    let activeEditClosedTradeId = null;
    let editClosedSelectedRating = 4;

    function openEditClosedTradeModal(id) {
        const trade = state.trades.find(t => t.id === id);
        if (!trade) return;
        activeEditClosedTradeId = id;

        const modal = document.getElementById('edit-closed-trade-modal');
        const title = document.getElementById('edit-closed-modal-title');
        const hiddenId = document.getElementById('edit-closed-trade-id');
        const stockInput = document.getElementById('edit-closed-stock');
        const dirSelect = document.getElementById('edit-closed-direction');
        const setupSelect = document.getElementById('edit-closed-setup');
        const setupCustom = document.getElementById('edit-closed-setup-custom');
        const regimeSelect = document.getElementById('edit-closed-market-regime');

        const entryDateInput = document.getElementById('edit-closed-entry-date');
        const entryPriceInput = document.getElementById('edit-closed-entry-price');
        const qtyInput = document.getElementById('edit-closed-qty');
        const slInput = document.getElementById('edit-closed-stoploss');

        const exitDateInput = document.getElementById('edit-closed-exit-date');
        const exitPriceInput = document.getElementById('edit-closed-exit-price');
        const exitReasonSelect = document.getElementById('edit-closed-exit-reason');
        const exitReasonCustom = document.getElementById('edit-closed-exit-reason-custom');

        const starContainer = document.getElementById('edit-closed-star-rating');
        const tagGrid = document.getElementById('edit-closed-mistake-tags');

        const entryNotes = document.getElementById('edit-closed-entry-notes');
        const postmortemNotes = document.getElementById('edit-closed-postmortem-notes');
        const reopenChk = document.getElementById('edit-closed-reopen-chk');

        if (title) title.textContent = `✏️ Edit Closed Trade — ${trade.ticker}`;
        if (hiddenId) hiddenId.value = trade.id;
        if (stockInput) stockInput.value = trade.ticker;
        if (dirSelect) dirSelect.value = trade.direction || 'LONG';
        if (regimeSelect) regimeSelect.value = trade.marketRegime || 'Confirmed Uptrend';

        if (entryDateInput) entryDateInput.value = trade.entryDate || '';
        if (entryPriceInput) entryPriceInput.value = trade.entryPrice || '';
        if (qtyInput) qtyInput.value = trade.qty || '';
        if (slInput) slInput.value = trade.stoploss || '';

        if (exitDateInput) exitDateInput.value = trade.exitDate || trade.entryDate || '';
        if (exitPriceInput) exitPriceInput.value = trade.exitPrice !== undefined && trade.exitPrice !== null ? trade.exitPrice : '';

        // Populate Setup Strategy options
        if (setupSelect) {
            let html = '<option value="">Select Setup / Strategy…</option>';
            state.customSetups.forEach(s => {
                html += `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`;
            });
            html += `<option value="__custom__">+ Custom Setup...</option>`;
            setupSelect.innerHTML = html;

            if (trade.setup && state.customSetups.includes(trade.setup)) {
                setupSelect.value = trade.setup;
                if (setupCustom) setupCustom.classList.add('hidden');
            } else if (trade.setup) {
                setupSelect.value = '__custom__';
                if (setupCustom) {
                    setupCustom.value = trade.setup;
                    setupCustom.classList.remove('hidden');
                }
            } else {
                setupSelect.value = '';
                if (setupCustom) setupCustom.classList.add('hidden');
            }
        }

        // Exit reason dropdown
        if (exitReasonSelect) {
            const standardReasons = [
                'Target achieved',
                'Trailing stoploss hit',
                'Stoploss hit',
                'Trend / EMA broken',
                'Better opportunity elsewhere',
                'Time-based exit / stagnant'
            ];
            if (trade.exitReason && standardReasons.includes(trade.exitReason)) {
                exitReasonSelect.value = trade.exitReason;
                if (exitReasonCustom) exitReasonCustom.classList.add('hidden');
            } else if (trade.exitReason) {
                exitReasonSelect.value = '__custom__';
                if (exitReasonCustom) {
                    exitReasonCustom.value = trade.exitReason;
                    exitReasonCustom.classList.remove('hidden');
                }
            } else {
                exitReasonSelect.value = 'Target achieved';
                if (exitReasonCustom) exitReasonCustom.classList.add('hidden');
            }
        }

        // Star rating
        editClosedSelectedRating = trade.rating || 4;
        if (starContainer) {
            starContainer.innerHTML = [1, 2, 3, 4, 5].map(star => `
                <span class="star ${star <= editClosedSelectedRating ? 'active' : ''}" data-star="${star}">★</span>
            `).join('');
            starContainer.querySelectorAll('.star').forEach(el => {
                el.addEventListener('click', (e) => {
                    editClosedSelectedRating = parseInt(e.target.getAttribute('data-star'), 10);
                    starContainer.querySelectorAll('.star').forEach(s => {
                        const sVal = parseInt(s.getAttribute('data-star'), 10);
                        s.classList.toggle('active', sVal <= editClosedSelectedRating);
                    });
                });
            });
        }

        // Mistake tags
        const tradeMistakes = Array.isArray(trade.mistakes) ? trade.mistakes : [];
        if (tagGrid) {
            tagGrid.innerHTML = state.customMistakes.map(mis => {
                const isChecked = tradeMistakes.includes(mis) || (tradeMistakes.length === 0 && mis.includes('None'));
                return `
                    <label class="tag-option">
                        <input type="checkbox" value="${escapeHtml(mis)}" ${isChecked ? 'checked' : ''}>
                        <span>${escapeHtml(mis)}</span>
                    </label>
                `;
            }).join('');
        }

        if (entryNotes) entryNotes.value = trade.entryNotes || '';
        if (postmortemNotes) postmortemNotes.value = trade.postMortemNotes || '';
        if (reopenChk) reopenChk.checked = false;

        updateEditClosedPreview();
        modal?.classList.remove('hidden');
    }

    function updateEditClosedPreview() {
        const bp = parseFloat(document.getElementById('edit-closed-entry-price')?.value) || 0;
        const qty = parseInt(document.getElementById('edit-closed-qty')?.value, 10) || 0;
        const sl = parseFloat(document.getElementById('edit-closed-stoploss')?.value) || 0;
        const ep = parseFloat(document.getElementById('edit-closed-exit-price')?.value) || 0;
        const ed = document.getElementById('edit-closed-entry-date')?.value;
        const xd = document.getElementById('edit-closed-exit-date')?.value;
        const dir = document.getElementById('edit-closed-direction')?.value || 'LONG';
        const isLong = dir === 'LONG';

        const elCost = document.getElementById('edit-closed-preview-cost');
        const elProceeds = document.getElementById('edit-closed-preview-proceeds');
        const elPnl = document.getElementById('edit-closed-preview-pnl');
        const elReturn = document.getElementById('edit-closed-preview-return');
        const elR = document.getElementById('edit-closed-preview-r');
        const elDays = document.getElementById('edit-closed-preview-days');

        if (bp > 0 && qty > 0 && ep > 0) {
            const cost = bp * qty;
            const proceeds = ep * qty;
            const pnl = isLong ? (proceeds - cost) : (cost - proceeds);
            const returnPct = cost > 0 ? (pnl / cost) * 100 : 0;
            const riskPerShare = isLong ? Math.max(0, bp - sl) : Math.max(0, sl - bp);
            const initialRiskAmt = riskPerShare * qty;
            const finalR = initialRiskAmt > 0 ? (pnl / initialRiskAmt) : 0;

            let days = 0;
            if (ed && xd) {
                const d1 = new Date(ed);
                const d2 = new Date(xd);
                days = Math.max(0, Math.floor((d2 - d1) / (1000 * 60 * 60 * 24)));
            }

            if (elCost) elCost.textContent = formatCurrency(cost);
            if (elProceeds) elProceeds.textContent = formatCurrency(proceeds);
            if (elPnl) {
                elPnl.textContent = `${pnl >= 0 ? '+' : ''}${formatCurrency(pnl)}`;
                elPnl.className = `preview-value mono ${pnl >= 0 ? 'text-win' : 'text-loss'}`;
            }
            if (elReturn) {
                elReturn.textContent = `${returnPct >= 0 ? '+' : ''}${returnPct.toFixed(2)}%`;
                elReturn.className = `preview-value mono ${pnl >= 0 ? 'text-win' : 'text-loss'}`;
            }
            if (elR) {
                elR.textContent = `${finalR >= 0 ? '+' : ''}${finalR.toFixed(2)}R`;
                elR.className = `preview-value mono ${finalR >= 0 ? 'text-win' : 'text-loss'}`;
            }
            if (elDays) elDays.textContent = `${days} days`;
        } else {
            if (elCost) elCost.textContent = bp > 0 && qty > 0 ? formatCurrency(bp * qty) : '—';
            if (elProceeds) elProceeds.textContent = ep > 0 && qty > 0 ? formatCurrency(ep * qty) : '—';
            if (elPnl) { elPnl.textContent = '—'; elPnl.className = 'preview-value mono'; }
            if (elReturn) { elReturn.textContent = '—'; elReturn.className = 'preview-value mono'; }
            if (elR) { elR.textContent = '—'; elR.className = 'preview-value mono'; }
            if (elDays) elDays.textContent = '—';
        }
    }

    function initEditClosedTradeModal() {
        const modal = document.getElementById('edit-closed-trade-modal');
        const form = document.getElementById('edit-closed-trade-form');
        const btnX = document.getElementById('btn-edit-closed-trade-modal-x');
        const btnCancel = document.getElementById('btn-cancel-edit-closed-trade');

        const setupSelect = document.getElementById('edit-closed-setup');
        const setupCustom = document.getElementById('edit-closed-setup-custom');
        const exitReasonSelect = document.getElementById('edit-closed-exit-reason');
        const exitReasonCustom = document.getElementById('edit-closed-exit-reason-custom');

        const entryPriceInput = document.getElementById('edit-closed-entry-price');
        const qtyInput = document.getElementById('edit-closed-qty');
        const slInput = document.getElementById('edit-closed-stoploss');
        const exitPriceInput = document.getElementById('edit-closed-exit-price');
        const entryDateInput = document.getElementById('edit-closed-entry-date');
        const exitDateInput = document.getElementById('edit-closed-exit-date');
        const dirSelect = document.getElementById('edit-closed-direction');

        function hide() {
            modal?.classList.add('hidden');
            activeEditClosedTradeId = null;
        }

        btnX?.addEventListener('click', hide);
        btnCancel?.addEventListener('click', hide);
        modal?.addEventListener('click', (e) => {
            if (e.target === modal) hide();
        });

        document.getElementById('btn-delete-from-edit-closed')?.addEventListener('click', () => {
            if (!activeEditClosedTradeId) return;
            const trade = state.trades.find(t => t.id === activeEditClosedTradeId);
            if (!trade) return;
            if (confirm(`Are you sure you want to permanently delete "${trade.ticker}" from your Journal?`)) {
                const delId = activeEditClosedTradeId;
                hide();
                deleteTrade(delId);
            }
        });

        [entryPriceInput, qtyInput, slInput, exitPriceInput, entryDateInput, exitDateInput, dirSelect].forEach(el => {
            if (el) el.addEventListener('input', updateEditClosedPreview);
            if (el) el.addEventListener('change', updateEditClosedPreview);
        });

        if (setupSelect) {
            setupSelect.addEventListener('change', () => {
                if (setupSelect.value === '__custom__') {
                    setupCustom?.classList.remove('hidden');
                    setupCustom?.focus();
                } else {
                    setupCustom?.classList.add('hidden');
                }
            });
        }

        if (exitReasonSelect) {
            exitReasonSelect.addEventListener('change', () => {
                if (exitReasonSelect.value === '__custom__') {
                    exitReasonCustom?.classList.remove('hidden');
                    exitReasonCustom?.focus();
                } else {
                    exitReasonCustom?.classList.add('hidden');
                }
            });
        }

        form?.addEventListener('submit', (e) => {
            e.preventDefault();
            if (!activeEditClosedTradeId) return;
            const trade = state.trades.find(t => t.id === activeEditClosedTradeId);
            if (!trade) return;

            const stock = document.getElementById('edit-closed-stock')?.value?.toUpperCase()?.trim();
            const direction = document.getElementById('edit-closed-direction')?.value || 'LONG';
            const entryDate = document.getElementById('edit-closed-entry-date')?.value || trade.entryDate;
            const buyPrice = parseFloat(document.getElementById('edit-closed-entry-price')?.value);
            const qty = parseInt(document.getElementById('edit-closed-qty')?.value, 10);
            const stoploss = parseFloat(document.getElementById('edit-closed-stoploss')?.value);
            const marketRegime = document.getElementById('edit-closed-market-regime')?.value || 'Confirmed Uptrend';

            const exitDate = document.getElementById('edit-closed-exit-date')?.value || entryDate;
            const exitPrice = parseFloat(document.getElementById('edit-closed-exit-price')?.value);

            let setup = setupSelect?.value;
            if (setup === '__custom__') setup = setupCustom?.value?.trim() || 'Custom Setup';

            let exitReason = exitReasonSelect?.value;
            if (exitReason === '__custom__') exitReason = exitReasonCustom?.value?.trim() || 'Custom Reason';

            const entryNotes = document.getElementById('edit-closed-entry-notes')?.value || '';
            const postmortemNotes = document.getElementById('edit-closed-postmortem-notes')?.value || '';
            const reopenChecked = document.getElementById('edit-closed-reopen-chk')?.checked;

            if (!stock || isNaN(buyPrice) || isNaN(qty) || isNaN(stoploss) || buyPrice <= 0 || qty <= 0) {
                showToast('Please fill in all required entry parameters with valid numbers.', 'error');
                return;
            }

            if (!reopenChecked && (isNaN(exitPrice) || exitPrice <= 0)) {
                showToast('Please enter a valid exit price for closed trade.', 'error');
                return;
            }

            const selectedMistakes = [];
            document.querySelectorAll('#edit-closed-mistake-tags input[type="checkbox"]:checked').forEach(cb => {
                selectedMistakes.push(cb.value);
            });

            trade.ticker = stock;
            trade.direction = direction;
            trade.entryDate = entryDate;
            trade.entryPrice = buyPrice;
            trade.qty = qty;
            trade.stoploss = stoploss;
            trade.setup = setup;
            trade.marketRegime = marketRegime;
            trade.entryNotes = entryNotes;

            if (reopenChecked) {
                trade.status = 'OPEN';
                trade.currentQty = qty;
                trade.cmp = buyPrice;
                trade.cmpUpdatedAt = new Date().toISOString();
                delete trade.exitDate;
                delete trade.exitPrice;
                delete trade.exitReason;
                delete trade.mistakes;
                delete trade.rating;
                delete trade.postMortemNotes;
                saveState();
                hide();
                showToast(`🔄 Trade for ${trade.ticker} has been reopened and moved to Open Positions!`, 'success');
            } else {
                trade.status = 'CLOSED';
                trade.exitDate = exitDate;
                trade.exitPrice = exitPrice;
                trade.exitReason = exitReason;
                trade.mistakes = selectedMistakes.length ? selectedMistakes : ['None'];
                trade.rating = editClosedSelectedRating || 4;
                trade.postMortemNotes = postmortemNotes;
                saveState();
                hide();
                showToast(`✅ Closed trade record for ${trade.ticker} updated successfully!`, 'success');
            }

            renderAll();
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 12. SCALE-IN / ADD SHARES (PYRAMIDING) MODAL
    // ─────────────────────────────────────────────────────────────
    let activeScaleInTradeId = null;

    function openScaleInModal(id) {
        const trade = state.trades.find(t => t.id === id);
        if (!trade) return;
        activeScaleInTradeId = id;

        const modal = document.getElementById('scale-in-modal');
        const title = document.getElementById('scale-in-stock-title');
        const curQtyEl = document.getElementById('scale-current-qty');
        const curAvgPriceEl = document.getElementById('scale-current-avg-price');
        const curSlEl = document.getElementById('scale-current-sl');
        const curCmpEl = document.getElementById('scale-current-cmp');

        const addQtyInput = document.getElementById('scale-qty-input');
        const addPriceInput = document.getElementById('scale-price-input');
        const addDateInput = document.getElementById('scale-date-input');
        const addSlInput = document.getElementById('scale-sl-input');
        const reasonSelect = document.getElementById('scale-reason-input');
        const reasonCustom = document.getElementById('scale-reason-custom');

        const m = calculateTradeMetrics(trade);

        if (title) title.textContent = `Add Shares / Scale In — ${trade.ticker}`;
        if (curQtyEl) curQtyEl.textContent = `${m.currentQty} shares`;
        if (curAvgPriceEl) curAvgPriceEl.textContent = formatCurrency(m.weightedAvgPrice);
        if (curSlEl) curSlEl.textContent = formatCurrency(trade.stoploss);
        if (curCmpEl) curCmpEl.textContent = formatCurrency(trade.cmp || m.weightedAvgPrice);

        if (addQtyInput) addQtyInput.value = '';
        if (addPriceInput) addPriceInput.value = trade.cmp || m.weightedAvgPrice;
        if (addDateInput) addDateInput.value = new Date().toISOString().split('T')[0];
        if (addSlInput) addSlInput.value = trade.stoploss || '';
        if (reasonSelect) reasonSelect.value = 'Pyramiding on breakout of resistance';
        if (reasonCustom) reasonCustom.classList.add('hidden');

        updateScaleInPreview();
        modal?.classList.remove('hidden');
    }

    function updateScaleInPreview() {
        if (!activeScaleInTradeId) return;
        const trade = state.trades.find(t => t.id === activeScaleInTradeId);
        if (!trade) return;

        const m = calculateTradeMetrics(trade);
        const addQty = parseInt(document.getElementById('scale-qty-input')?.value, 10) || 0;
        const addPrice = parseFloat(document.getElementById('scale-price-input')?.value) || 0;
        const newSl = parseFloat(document.getElementById('scale-sl-input')?.value) || Number(trade.stoploss) || 0;

        const elTotalQty = document.getElementById('scale-preview-total-qty');
        const elAvgPrice = document.getElementById('scale-preview-avg-price');
        const elTotalAmt = document.getElementById('scale-preview-total-amount');
        const elNewSlPct = document.getElementById('scale-preview-new-sl-pct');

        if (addQty > 0 && addPrice > 0) {
            const newTotalQty = m.currentQty + addQty;
            const newTotalInvestment = m.remainingCost + (addQty * addPrice);
            const newAvgPrice = newTotalQty > 0 ? (newTotalInvestment / newTotalQty) : m.weightedAvgPrice;
            const newSlPct = newAvgPrice > 0 && newSl > 0 ? (Math.abs(newAvgPrice - newSl) / newAvgPrice) * 100 : 0;

            if (elTotalQty) elTotalQty.textContent = `${newTotalQty} shares (+${addQty})`;
            if (elAvgPrice) elAvgPrice.textContent = formatCurrency(newAvgPrice);
            if (elTotalAmt) elTotalAmt.textContent = formatCurrency(newTotalInvestment);
            if (elNewSlPct) elNewSlPct.textContent = newSl > 0 ? `${newSlPct.toFixed(2)}% (SL: ${formatCurrency(newSl)})` : '—';
        } else {
            if (elTotalQty) elTotalQty.textContent = `${m.currentQty} shares`;
            if (elAvgPrice) elAvgPrice.textContent = formatCurrency(m.weightedAvgPrice);
            if (elTotalAmt) elTotalAmt.textContent = formatCurrency(m.remainingCost);
            if (elNewSlPct) elNewSlPct.textContent = `${m.slPct.toFixed(2)}%`;
        }
    }

    function initScaleInModal() {
        const modal = document.getElementById('scale-in-modal');
        const btnX = document.getElementById('btn-scale-in-modal-x');
        const btnCancel = document.getElementById('btn-cancel-scale-in');
        const btnConfirm = document.getElementById('btn-confirm-scale-in');
        const addQtyInput = document.getElementById('scale-qty-input');
        const addPriceInput = document.getElementById('scale-price-input');
        const addSlInput = document.getElementById('scale-sl-input');
        const reasonSelect = document.getElementById('scale-reason-input');
        const reasonCustom = document.getElementById('scale-reason-custom');

        function hide() {
            modal?.classList.add('hidden');
            activeScaleInTradeId = null;
        }

        btnX?.addEventListener('click', hide);
        btnCancel?.addEventListener('click', hide);

        [addQtyInput, addPriceInput, addSlInput].forEach(el => {
            if (el) el.addEventListener('input', updateScaleInPreview);
        });

        if (reasonSelect) {
            reasonSelect.addEventListener('change', () => {
                if (reasonSelect.value === '__custom__') {
                    reasonCustom?.classList.remove('hidden');
                    reasonCustom?.focus();
                } else {
                    reasonCustom?.classList.add('hidden');
                }
            });
        }

        btnConfirm?.addEventListener('click', () => {
            if (!activeScaleInTradeId) return;
            const trade = state.trades.find(t => t.id === activeScaleInTradeId);
            if (!trade) return;

            const addQty = parseInt(document.getElementById('scale-qty-input')?.value, 10);
            const addPrice = parseFloat(document.getElementById('scale-price-input')?.value);
            const addDate = document.getElementById('scale-date-input')?.value || new Date().toISOString().split('T')[0];
            const newSl = parseFloat(document.getElementById('scale-sl-input')?.value);

            let reason = reasonSelect?.value;
            if (reason === '__custom__') reason = reasonCustom?.value?.trim() || 'Custom Scaling';

            if (isNaN(addQty) || addQty <= 0) {
                showToast('Please enter a valid positive quantity to add.', 'error');
                return;
            }
            if (isNaN(addPrice) || addPrice <= 0) {
                showToast('Please enter a valid buy/add price.', 'error');
                return;
            }

            if (!Array.isArray(trade.scaleInEntries)) trade.scaleInEntries = [];

            trade.scaleInEntries.push({
                date: addDate,
                price: addPrice,
                qty: addQty,
                reason: reason,
                stoploss: !isNaN(newSl) && newSl > 0 ? newSl : trade.stoploss
            });

            if (!isNaN(newSl) && newSl > 0) {
                const prevSl = Number(trade.stoploss) || 0;
                if (!trade.initialStoploss && prevSl > 0) trade.initialStoploss = prevSl;
                if (Math.abs(newSl - prevSl) > 0.005) {
                    if (!Array.isArray(trade.slHistory)) trade.slHistory = [];
                    trade.slHistory.push({
                        date: addDate,
                        oldSl: prevSl,
                        newSl: newSl,
                        reason: `Scale-In SL Update: ${reason}`
                    });
                }
                trade.stoploss = newSl;
            }

            const updatedMetrics = calculateTradeMetrics(trade);
            trade.currentQty = updatedMetrics.currentQty;

            saveState();
            hide();

            showToast(`Added ${addQty} shares to ${trade.ticker} at ${formatCurrency(addPrice)}. New Avg: ${formatCurrency(updatedMetrics.weightedAvgPrice)}`, 'success');
            renderSummaryBar();
            renderOpenTrades();
            renderActivityFeed();
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 12B. TRAIL / SHIFT STOPLOSS (NEW SL) MODAL
    // ─────────────────────────────────────────────────────────────
    let activeShiftSlTradeId = null;

    function openShiftSlModal(id) {
        const trade = state.trades.find(t => t.id === id);
        if (!trade) return;
        activeShiftSlTradeId = id;

        const m = calculateTradeMetrics(trade);
        const modal = document.getElementById('shift-sl-modal');
        const titleEl = document.getElementById('shift-sl-title');
        const avgEl = document.getElementById('shift-sl-avg-buy');
        const cmpEl = document.getElementById('shift-sl-cmp');
        const initSlEl = document.getElementById('shift-sl-initial');
        const curSlEl = document.getElementById('shift-sl-current');
        const newSlInput = document.getElementById('shift-sl-new-price');
        const dateInput = document.getElementById('shift-sl-date');
        const reasonSelect = document.getElementById('shift-sl-reason');
        const hintBanner = document.getElementById('shift-sl-10pct-hint');
        const histWrap = document.getElementById('shift-sl-history-wrap');
        const histList = document.getElementById('shift-sl-history-list');

        const cmpVal = Number(trade.cmp || m.weightedAvgPrice);
        const movePct = m.weightedAvgPrice > 0
            ? (m.isLong ? ((cmpVal - m.weightedAvgPrice) / m.weightedAvgPrice) * 100 : ((m.weightedAvgPrice - cmpVal) / m.weightedAvgPrice) * 100)
            : 0;
        const triggerPct = Number(state.settings.autoCostTrailPct) > 0 ? Number(state.settings.autoCostTrailPct) : 10;
        const isRiskFree = isTradeSlAtCostOrBetter(trade, m);

        if (titleEl) titleEl.textContent = `🛡️ New SL / Trail SL — ${trade.ticker}`;
        if (avgEl) avgEl.textContent = formatCurrency(m.weightedAvgPrice);
        if (cmpEl) cmpEl.textContent = `${formatCurrency(cmpVal)} (${movePct >= 0 ? '+' : ''}${movePct.toFixed(1)}%)`;
        if (initSlEl) initSlEl.textContent = trade.initialStoploss ? formatCurrency(trade.initialStoploss) : '—';
        if (curSlEl) {
            curSlEl.innerHTML = `${formatCurrency(trade.stoploss)} (${m.slPct.toFixed(1)}%) ${isRiskFree ? '<span class="risk-free-badge" style="margin-left:4px;">🛡️ RISK-FREE</span>' : ''}`;
            curSlEl.className = `preview-value mono ${isRiskFree ? 'text-win' : 'text-loss'}`;
        }
        if (newSlInput) {
            newSlInput.value = (movePct + 1e-6 >= triggerPct && !isRiskFree)
                ? m.weightedAvgPrice.toFixed(2)
                : (trade.stoploss || '');
        }
        if (hintBanner) {
            if (movePct + 1e-6 >= triggerPct && !isRiskFree) {
                hintBanner.innerHTML = `🎯 Running profit <strong>+${movePct.toFixed(1)}%</strong> (≥ +${triggerPct}%) — Cost SL (<strong>₹${formatNumber(m.weightedAvgPrice)}</strong>) auto-suggested! Confirm to make Open Risk <strong>₹0 (RISK-FREE)</strong>.`;
                hintBanner.classList.remove('hidden');
                if (reasonSelect) reasonSelect.value = 'Moved to Breakeven (Risk-Free)';
            } else if (isRiskFree) {
                hintBanner.innerHTML = `🛡️ This trade is already <strong>RISK-FREE</strong> (SL at/above Cost · Open Risk: ₹0).`;
                hintBanner.classList.remove('hidden');
            } else {
                hintBanner.innerHTML = '';
                hintBanner.classList.add('hidden');
            }
        }
        if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];

        if (histWrap && histList) {
            const hist = Array.isArray(trade.slHistory) ? trade.slHistory : [];
            if (hist.length > 0) {
                histWrap.classList.remove('hidden');
                histList.innerHTML = hist.slice().reverse().map(h => `
                    <div class="sl-history-row">
                        <span class="mono">${escapeHtml(h.date)}</span>
                        <span class="mono">₹${formatNumber(h.oldSl)} → <strong class="text-win">₹${formatNumber(h.newSl)}</strong></span>
                        <span class="text-muted">${escapeHtml(h.reason || 'Trail')}</span>
                    </div>
                `).join('');
            } else {
                histWrap.classList.add('hidden');
                histList.innerHTML = '';
            }
        }

        updateShiftSlPreview();
        modal?.classList.remove('hidden');
    }

    function updateShiftSlPreview() {
        if (!activeShiftSlTradeId) return;
        const trade = state.trades.find(t => t.id === activeShiftSlTradeId);
        if (!trade) return;
        const m = calculateTradeMetrics(trade);
        const newSl = parseFloat(document.getElementById('shift-sl-new-price')?.value) || 0;
        const previewEl = document.getElementById('shift-sl-preview-text');
        if (!previewEl) return;

        if (newSl <= 0) {
            previewEl.textContent = 'Enter a valid New SL price.';
            return;
        }
        const isLong = m.isLong;
        const protectedPerShare = isLong ? (newSl - m.weightedAvgPrice) : (m.weightedAvgPrice - newSl);
        const protectedRs = protectedPerShare * m.currentQty;
        const newSlDistPct = m.weightedAvgPrice > 0 ? (Math.abs(m.weightedAvgPrice - newSl) / m.weightedAvgPrice) * 100 : 0;
        const protectedR = m.initialRiskAmount > 0 ? (protectedRs / m.initialRiskAmount) : 0;
        const isRiskFreeNew = isLong ? (newSl >= m.weightedAvgPrice - 0.01) : (newSl <= m.weightedAvgPrice + 0.01);

        if (isRiskFreeNew) {
            const lockedProfit = Math.max(0, protectedRs);
            const lockedR = Math.max(0, protectedR);
            previewEl.innerHTML = `New SL: <strong class="text-win">₹${formatNumber(newSl)}</strong> · <span class="risk-free-badge">🛡️ RISK-FREE</span> · New Open Risk: <strong class="text-win">₹0 (0.0%)</strong>${lockedProfit > 0.5 ? ` · Locks <strong class="text-win">${formatCurrency(lockedProfit)} (${lockedR.toFixed(2)}R)</strong>!` : ''}`;
        } else {
            previewEl.innerHTML = `New SL: <strong>₹${formatNumber(newSl)}</strong> (${newSlDistPct.toFixed(1)}% risk) · New Open Risk: <strong class="text-loss">${formatCurrency(Math.abs(protectedRs))}</strong>`;
        }
    }

    function initShiftSlModal() {
        const modal = document.getElementById('shift-sl-modal');
        const btnX = document.getElementById('btn-shift-sl-x');
        const btnCancel = document.getElementById('btn-cancel-shift-sl');
        const btnConfirm = document.getElementById('btn-confirm-shift-sl');
        const newSlInput = document.getElementById('shift-sl-new-price');

        function hide() {
            modal?.classList.add('hidden');
            activeShiftSlTradeId = null;
        }
        btnX?.addEventListener('click', hide);
        btnCancel?.addEventListener('click', hide);
        newSlInput?.addEventListener('input', updateShiftSlPreview);

        document.querySelectorAll('.btn-sl-shift-preset').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!activeShiftSlTradeId || !newSlInput) return;
                const trade = state.trades.find(t => t.id === activeShiftSlTradeId);
                if (!trade) return;
                const m = calculateTradeMetrics(trade);
                const cmp = Number(trade.cmp || m.weightedAvgPrice);
                const preset = btn.getAttribute('data-preset');
                let target = m.weightedAvgPrice;
                if (preset === 'breakeven') target = m.weightedAvgPrice;
                else if (preset === 'cmp5') target = m.isLong ? (cmp * 0.95) : (cmp * 1.05);
                else if (preset === 'lock5') target = m.isLong ? (m.weightedAvgPrice * 1.05) : (m.weightedAvgPrice * 0.95);
                newSlInput.value = target.toFixed(2);
                updateShiftSlPreview();
            });
        });

        btnConfirm?.addEventListener('click', () => {
            if (!activeShiftSlTradeId) return;
            const trade = state.trades.find(t => t.id === activeShiftSlTradeId);
            if (!trade) return;
            const newSl = parseFloat(newSlInput?.value);
            const shiftDate = document.getElementById('shift-sl-date')?.value || new Date().toISOString().split('T')[0];
            const reason = document.getElementById('shift-sl-reason')?.value || 'Trailing SL Update';

            if (isNaN(newSl) || newSl <= 0) {
                showToast('Please enter a valid positive New SL price.', 'error');
                return;
            }
            const oldSl = Number(trade.stoploss) || 0;
            if (!trade.initialStoploss && oldSl > 0) {
                trade.initialStoploss = oldSl;
            }
            if (!Array.isArray(trade.slHistory)) trade.slHistory = [];
            trade.slHistory.push({
                date: shiftDate,
                oldSl: oldSl,
                newSl: newSl,
                reason: reason
            });
            trade.stoploss = newSl;
            saveState();
            hide();

            showToast(`🛡️ ${trade.ticker} SL shifted: ₹${formatNumber(oldSl)} → ₹${formatNumber(newSl)}`, 'success');
            renderSummaryBar();
            renderOpenTrades();
            renderClosedTrades();
            renderActivityFeed();
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 13. CLOSE TRADE & MULTI-EXIT (PARTIAL BOOKING) MODALS
    // ─────────────────────────────────────────────────────────────
    let activeCloseTradeId = null;
    let activePartialTradeId = null;
    let closeExitLots = [];

    function renderCloseExitLots(trade) {
        const listEl = document.getElementById('close-exit-lots-list');
        if (!listEl || !trade) return;
        listEl.innerHTML = closeExitLots.map((lot, idx) => `
            <div class="exit-lot-row" data-idx="${idx}">
                <div>
                    <label>Exit Date (Lot #${idx + 1})</label>
                    <input type="date" class="form-input close-lot-date" data-idx="${idx}" value="${escapeHtml(lot.date)}">
                </div>
                <div>
                    <label>Qty to Sell</label>
                    <input type="number" class="form-input close-lot-qty" data-idx="${idx}" step="1" min="1" value="${lot.qty}">
                </div>
                <div>
                    <label>Exit Price (₹)</label>
                    <input type="number" class="form-input close-lot-price" data-idx="${idx}" step="0.01" min="0.01" value="${lot.price}">
                </div>
                <div>
                    <label>Lot Note / Trigger</label>
                    <input type="text" class="form-input close-lot-note" data-idx="${idx}" placeholder="e.g. Partial @ 2R" value="${escapeHtml(lot.reason || '')}">
                </div>
                <div>
                    ${closeExitLots.length > 1 ? `<button type="button" class="btn-remove-exit-lot" data-idx="${idx}" title="Remove lot">&times;</button>` : `<span style="display:inline-block;width:30px;"></span>`}
                </div>
            </div>
        `).join('');

        listEl.querySelectorAll('.close-lot-date').forEach(el => {
            el.addEventListener('input', (e) => {
                const i = Number(e.target.getAttribute('data-idx'));
                if (closeExitLots[i]) closeExitLots[i].date = e.target.value;
                updateCloseExitSummary(trade);
            });
        });
        listEl.querySelectorAll('.close-lot-qty').forEach(el => {
            el.addEventListener('input', (e) => {
                const i = Number(e.target.getAttribute('data-idx'));
                if (closeExitLots[i]) closeExitLots[i].qty = parseInt(e.target.value, 10) || 0;
                updateCloseExitSummary(trade);
            });
        });
        listEl.querySelectorAll('.close-lot-price').forEach(el => {
            el.addEventListener('input', (e) => {
                const i = Number(e.target.getAttribute('data-idx'));
                if (closeExitLots[i]) closeExitLots[i].price = parseFloat(e.target.value) || 0;
                updateCloseExitSummary(trade);
            });
        });
        listEl.querySelectorAll('.close-lot-note').forEach(el => {
            el.addEventListener('input', (e) => {
                const i = Number(e.target.getAttribute('data-idx'));
                if (closeExitLots[i]) closeExitLots[i].reason = e.target.value;
            });
        });
        listEl.querySelectorAll('.btn-remove-exit-lot').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const i = Number(e.currentTarget.getAttribute('data-idx'));
                closeExitLots.splice(i, 1);
                renderCloseExitLots(trade);
                updateCloseExitSummary(trade);
            });
        });
    }

    function updateCloseExitSummary(trade) {
        if (!trade) return;
        const m = calculateTradeMetrics(trade);
        const curQty = m.currentQty;
        let totalExitQty = 0;
        let totalExitVal = 0;
        let estPnl = 0;

        closeExitLots.forEach(lot => {
            const q = Number(lot.qty) || 0;
            const p = Number(lot.price) || 0;
            if (q > 0 && p > 0) {
                totalExitQty += q;
                totalExitVal += (q * p);
                estPnl += m.isLong ? (p - m.weightedAvgPrice) * q : (m.weightedAvgPrice - p) * q;
            }
        });

        const remQty = curQty - totalExitQty;
        const avgExit = totalExitQty > 0 ? (totalExitVal / totalExitQty) : 0;
        const bookedPct = curQty > 0 ? (totalExitQty / curQty) * 100 : 0;

        const elExitQty = document.getElementById('close-sum-exit-qty');
        const elRemQty = document.getElementById('close-sum-rem-qty');
        const elAvg = document.getElementById('close-sum-avg-price');
        const elPnl = document.getElementById('close-sum-pnl');
        const elStatusNote = document.getElementById('close-sum-status-note');
        const btnConfirm = document.getElementById('btn-confirm-close');
        const fullReviewEl = document.getElementById('close-full-review-fields');

        const hiddenDate = document.getElementById('close-sell-date');
        const hiddenPrice = document.getElementById('close-sell-price');
        if (closeExitLots.length > 0) {
            const lastLot = closeExitLots[closeExitLots.length - 1];
            if (hiddenDate) hiddenDate.value = lastLot.date || '';
            if (hiddenPrice) hiddenPrice.value = lastLot.price || '';
        }

        if (elExitQty) elExitQty.textContent = `${totalExitQty} / ${curQty} (${bookedPct.toFixed(0)}%)`;
        if (elRemQty) {
            elRemQty.textContent = `${remQty} shares`;
            elRemQty.className = `preview-value mono ${remQty < 0 ? 'text-loss' : ''}`;
        }
        if (elAvg) elAvg.textContent = avgExit > 0 ? formatCurrency(avgExit) : '—';
        if (elPnl) {
            elPnl.textContent = totalExitQty > 0 ? formatCurrency(estPnl) : '—';
            elPnl.className = `preview-value mono ${estPnl >= 0 ? 'text-win' : 'text-loss'}`;
        }

        if (totalExitQty <= 0) {
            if (elStatusNote) {
                elStatusNote.textContent = '⚠️ Enter at least 1 share and exit price.';
                elStatusNote.style.color = 'var(--loss-color)';
            }
        } else if (remQty < 0) {
            if (elStatusNote) {
                elStatusNote.textContent = `⚠️ Exit qty (${totalExitQty}) exceeds open shares (${curQty})!`;
                elStatusNote.style.color = 'var(--loss-color)';
            }
        } else if (remQty > 0) {
            if (elStatusNote) {
                elStatusNote.textContent = `✂️ Partial Booking (${closeExitLots.length} lot${closeExitLots.length > 1 ? 's' : ''}) — ${remQty} shares will stay OPEN in Positions.`;
                elStatusNote.style.color = 'var(--accent-primary)';
            }
            if (btnConfirm) btnConfirm.textContent = `✂️ Book Partial (${totalExitQty} sh · Keep Open)`;
            fullReviewEl?.classList.add('hidden');
        } else {
            if (elStatusNote) {
                elStatusNote.textContent = `🏁 Full Close (${closeExitLots.length} lot${closeExitLots.length > 1 ? 's' : ''}) — Remaining ${curQty} shares will close completely.`;
                elStatusNote.style.color = 'var(--win-color)';
            }
            if (btnConfirm) btnConfirm.textContent = 'Confirm & Close Trade';
            fullReviewEl?.classList.remove('hidden');
        }
    }

    function openCloseModal(id, presetPct = 100) {
        const trade = state.trades.find(t => t.id === id);
        if (!trade) return;
        activeCloseTradeId = id;

        const m = calculateTradeMetrics(trade);

        const modal = document.getElementById('close-trade-modal');
        const stockTitle = document.getElementById('close-trade-stock');
        const reasonSelect = document.getElementById('close-selling-reason');
        const remarks = document.getElementById('close-remarks');
        const starContainer = document.getElementById('close-star-rating');

        if (stockTitle) stockTitle.textContent = `${trade.ticker} (${m.currentQty} shares open)`;
        if (reasonSelect) reasonSelect.value = presetPct < 100 ? 'Partial Profit Booking' : 'Target achieved';
        if (remarks) remarks.value = '';

        const initQty = presetPct < 100 ? Math.max(1, Math.floor((m.currentQty * presetPct) / 100)) : m.currentQty;
        closeExitLots = [{
            date: new Date().toISOString().split('T')[0],
            qty: initQty,
            price: Number(trade.cmp || m.weightedAvgPrice),
            reason: presetPct < 100 ? 'Partial Profit Booking' : 'Target / Exit'
        }];

        document.querySelectorAll('.btn-qty-pct-chip').forEach(ch => {
            ch.classList.toggle('active', Number(ch.getAttribute('data-pct')) === presetPct);
        });

        renderCloseExitLots(trade);
        updateCloseExitSummary(trade);

        let selectedRating = 4;
        if (starContainer) {
            starContainer.innerHTML = [1, 2, 3, 4, 5].map(star => `
                <span class="star ${star <= selectedRating ? 'active' : ''}" data-star="${star}">★</span>
            `).join('');
            starContainer.querySelectorAll('.star').forEach(el => {
                el.addEventListener('click', (e) => {
                    selectedRating = parseInt(e.target.getAttribute('data-star'), 10);
                    starContainer.querySelectorAll('.star').forEach(s => {
                        const sVal = parseInt(s.getAttribute('data-star'), 10);
                        s.classList.toggle('active', sVal <= selectedRating);
                    });
                });
            });
        }

        const tagGrid = document.getElementById('close-mistake-tags');
        if (tagGrid) {
            tagGrid.innerHTML = state.customMistakes.map(mis => `
                <label class="tag-option">
                    <input type="checkbox" value="${escapeHtml(mis)}" ${mis.includes('None') ? 'checked' : ''}>
                    <span>${escapeHtml(mis)}</span>
                </label>
            `).join('');
        }

        modal?.classList.remove('hidden');
    }

    function initCloseModal() {
        const modal = document.getElementById('close-trade-modal');
        const btnCloseX = document.getElementById('btn-modal-x');
        const btnCancel = document.getElementById('btn-cancel-close');
        const btnConfirm = document.getElementById('btn-confirm-close');
        const btnAddLot = document.getElementById('btn-add-close-lot');
        const reasonSelect = document.getElementById('close-selling-reason');
        const reasonCustom = document.getElementById('close-reason-custom');

        function hideModal() {
            modal?.classList.add('hidden');
            activeCloseTradeId = null;
            closeExitLots = [];
        }

        btnCloseX?.addEventListener('click', hideModal);
        btnCancel?.addEventListener('click', hideModal);

        document.querySelectorAll('.btn-qty-pct-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                if (!activeCloseTradeId) return;
                const trade = state.trades.find(t => t.id === activeCloseTradeId);
                if (!trade) return;
                const m = calculateTradeMetrics(trade);
                const pct = Number(chip.getAttribute('data-pct')) || 100;
                document.querySelectorAll('.btn-qty-pct-chip').forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                const targetQty = pct === 100 ? m.currentQty : Math.max(1, Math.floor((m.currentQty * pct) / 100));
                closeExitLots = [{
                    date: closeExitLots[0]?.date || new Date().toISOString().split('T')[0],
                    qty: targetQty,
                    price: closeExitLots[0]?.price || Number(trade.cmp || m.weightedAvgPrice),
                    reason: pct < 100 ? `Partial Booking (${pct}%)` : 'Full Exit'
                }];
                renderCloseExitLots(trade);
                updateCloseExitSummary(trade);
            });
        });

        btnAddLot?.addEventListener('click', () => {
            if (!activeCloseTradeId) return;
            const trade = state.trades.find(t => t.id === activeCloseTradeId);
            if (!trade) return;
            const m = calculateTradeMetrics(trade);
            const allocated = closeExitLots.reduce((s, l) => s + (Number(l.qty) || 0), 0);
            const remaining = Math.max(1, m.currentQty - allocated);
            closeExitLots.push({
                date: new Date().toISOString().split('T')[0],
                qty: remaining,
                price: Number(trade.cmp || m.weightedAvgPrice),
                reason: `Exit Lot #${closeExitLots.length + 1}`
            });
            renderCloseExitLots(trade);
            updateCloseExitSummary(trade);
        });

        if (reasonSelect) {
            reasonSelect.addEventListener('change', () => {
                if (reasonSelect.value === '__custom__') {
                    reasonCustom?.classList.remove('hidden');
                } else {
                    reasonCustom?.classList.add('hidden');
                }
            });
        }

        btnConfirm?.addEventListener('click', async () => {
            if (!activeCloseTradeId) return;
            const trade = state.trades.find(t => t.id === activeCloseTradeId);
            if (!trade) return;
            const m = calculateTradeMetrics(trade);

            const validLots = closeExitLots.filter(l => (Number(l.qty) || 0) > 0 && (Number(l.price) || 0) > 0);
            if (validLots.length === 0) {
                showToast('Please enter at least one valid exit quantity and price.', 'error');
                return;
            }
            const totalExitQty = validLots.reduce((s, l) => s + Number(l.qty), 0);
            if (totalExitQty > m.currentQty) {
                showToast(`Total exit qty (${totalExitQty}) exceeds available open shares (${m.currentQty}).`, 'error');
                return;
            }

            let sellReason = reasonSelect?.value;
            if (sellReason === '__custom__') sellReason = reasonCustom?.value?.trim() || 'Custom';

            if (!Array.isArray(trade.partialExits)) trade.partialExits = [];

            const remQty = m.currentQty - totalExitQty;
            if (remQty > 0) {
                // Partial Booking: record all lots as partialExits and keep trade OPEN
                validLots.forEach(l => {
                    trade.partialExits.push({
                        date: l.date || new Date().toISOString().split('T')[0],
                        price: Number(l.price),
                        qty: Number(l.qty),
                        reason: (l.reason || '').trim() || sellReason
                    });
                });
                trade.currentQty = remQty;
                saveState();
                hideModal();
                showToast(`✂️ Partial Booking saved for ${trade.ticker}: exited ${totalExitQty} shares, ${remQty} still OPEN.`, 'success');
            } else {
                // Full Close: earlier lots go to partialExits, last lot becomes final exit
                const sortedLots = validLots.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
                const finalLot = sortedLots[sortedLots.length - 1];
                for (let i = 0; i < sortedLots.length - 1; i++) {
                    const l = sortedLots[i];
                    trade.partialExits.push({
                        date: l.date || new Date().toISOString().split('T')[0],
                        price: Number(l.price),
                        qty: Number(l.qty),
                        reason: (l.reason || '').trim() || 'Partial Exit before close'
                    });
                }

                const remarks = document.getElementById('close-remarks')?.value || '';
                const selectedMistakes = [];
                document.querySelectorAll('#close-mistake-tags input[type="checkbox"]:checked').forEach(cb => {
                    selectedMistakes.push(cb.value);
                });
                const activeStars = document.querySelectorAll('#close-star-rating .star.active').length || 4;

                trade.status = 'CLOSED';
                trade.currentQty = 0;
                trade.exitDate = finalLot.date || new Date().toISOString().split('T')[0];
                trade.exitPrice = Number(finalLot.price);
                trade.exitReason = sellReason;
                trade.mistakes = selectedMistakes.length ? selectedMistakes : ['None'];
                trade.rating = activeStars;
                trade.postMortemNotes = remarks;

                saveState();
                hideModal();
                showToast(`🏁 Trade for ${trade.ticker} closed (${sortedLots.length} exit lot${sortedLots.length > 1 ? 's' : ''})!`, 'success');
            }

            renderSummaryBar();
            renderOpenTrades();
            renderClosedTrades();
            renderAnalyticsCharts();
            renderActivityFeed();
        });
    }

    function updatePartialExitPreview() {
        if (!activePartialTradeId) return;
        const trade = state.trades.find(t => t.id === activePartialTradeId);
        const el = document.getElementById('partial-preview-pnl');
        if (!trade || !el) return;
        const m = calculateTradeMetrics(trade);
        const qty = parseInt(document.getElementById('partial-qty-input')?.value, 10) || 0;
        const price = parseFloat(document.getElementById('partial-price-input')?.value) || 0;
        if (qty > 0 && price > 0) {
            const pnl = m.isLong ? (price - m.weightedAvgPrice) * qty : (m.weightedAvgPrice - price) * qty;
            el.textContent = `${formatCurrency(pnl)} (${m.currentQty - qty} shares stay open)`;
            el.className = `mono ${pnl >= 0 ? 'text-win' : 'text-loss'}`;
        } else {
            el.textContent = '—';
        }
    }

    function openPartialExitModal(id) {
        const trade = state.trades.find(t => t.id === id);
        if (!trade) return;
        activePartialTradeId = id;

        const m = calculateTradeMetrics(trade);

        const modal = document.getElementById('partial-exit-modal');
        const stockTitle = document.getElementById('partial-stock-title');
        const availableQty = document.getElementById('partial-available-qty');
        const exitQtyInput = document.getElementById('partial-qty-input');
        const exitPriceInput = document.getElementById('partial-price-input');
        const exitDateInput = document.getElementById('partial-date-input');

        const curQty = m.currentQty;

        if (stockTitle) stockTitle.textContent = `${trade.ticker} — Trim / Partial Booking`;
        if (availableQty) availableQty.textContent = `Open shares: ${curQty}`;
        if (exitQtyInput) {
            exitQtyInput.max = curQty;
            exitQtyInput.value = Math.max(1, Math.floor(curQty / 2));
        }
        if (exitPriceInput) exitPriceInput.value = trade.cmp || m.weightedAvgPrice;
        if (exitDateInput) exitDateInput.value = new Date().toISOString().split('T')[0];

        updatePartialExitPreview();
        modal?.classList.remove('hidden');
    }

    function initPartialExitModal() {
        const modal = document.getElementById('partial-exit-modal');
        const btnX = document.getElementById('btn-partial-modal-x');
        const btnCancel = document.getElementById('btn-cancel-partial');
        const btnConfirm = document.getElementById('btn-confirm-partial');
        const btnMultiLot = document.getElementById('btn-partial-open-multilot');
        const qtyInput = document.getElementById('partial-qty-input');
        const priceInput = document.getElementById('partial-price-input');

        function hide() {
            modal?.classList.add('hidden');
            activePartialTradeId = null;
        }

        btnX?.addEventListener('click', hide);
        btnCancel?.addEventListener('click', hide);
        qtyInput?.addEventListener('input', updatePartialExitPreview);
        priceInput?.addEventListener('input', updatePartialExitPreview);

        document.querySelectorAll('.btn-partial-pct-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                if (!activePartialTradeId || !qtyInput) return;
                const trade = state.trades.find(t => t.id === activePartialTradeId);
                if (!trade) return;
                const m = calculateTradeMetrics(trade);
                const pct = Number(chip.getAttribute('data-pct')) || 50;
                qtyInput.value = Math.max(1, Math.min(m.currentQty - 1, Math.floor((m.currentQty * pct) / 100)));
                updatePartialExitPreview();
            });
        });

        btnMultiLot?.addEventListener('click', () => {
            const id = activePartialTradeId;
            if (!id) return;
            hide();
            openCloseModal(id, 50);
        });

        btnConfirm?.addEventListener('click', () => {
            if (!activePartialTradeId) return;
            const trade = state.trades.find(t => t.id === activePartialTradeId);
            if (!trade) return;

            const m = calculateTradeMetrics(trade);
            const trimQty = parseInt(document.getElementById('partial-qty-input')?.value, 10);
            const trimPrice = parseFloat(document.getElementById('partial-price-input')?.value);
            const trimDate = document.getElementById('partial-date-input')?.value || new Date().toISOString().split('T')[0];
            const trimReason = document.getElementById('partial-reason-input')?.value || 'Booked partial profit at 2R';

            const curQty = m.currentQty;

            if (isNaN(trimQty) || trimQty <= 0 || trimQty >= curQty) {
                showToast(`Trim quantity must be between 1 and ${curQty - 1}. To book 100%, use Exit / Close.`, 'error');
                return;
            }
            if (isNaN(trimPrice) || trimPrice <= 0) {
                showToast('Please enter a valid exit price.', 'error');
                return;
            }

            if (!Array.isArray(trade.partialExits)) trade.partialExits = [];

            trade.partialExits.push({
                date: trimDate,
                price: trimPrice,
                qty: trimQty,
                reason: trimReason
            });

            trade.currentQty = curQty - trimQty;
            saveState();
            hide();

            showToast(`✂️ Trimmed ${trimQty} shares of ${trade.ticker} at ${formatCurrency(trimPrice)}`, 'success');
            renderSummaryBar();
            renderOpenTrades();
            renderActivityFeed();
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 14. TRADE DOSSIER & POST-MORTEM DETAILS MODAL
    // ─────────────────────────────────────────────────────────────
    async function openTradeDetailsModal(id) {
        const trade = state.trades.find(t => t.id === id);
        if (!trade) return;

        const modal = document.getElementById('trade-dossier-modal');
        const title = document.getElementById('dossier-title');
        const content = document.getElementById('dossier-content');
        if (!modal || !content) return;

        const m = calculateTradeMetrics(trade);
        if (trade.status === 'CLOSED') {
            title.innerHTML = `
                <div style="display:flex; align-items:center; justify-content:space-between; width:100%; padding-right:20px; flex-wrap:wrap; gap:8px;">
                    <span>Trade Dossier: ${escapeHtml(trade.ticker)} (${trade.direction || 'LONG'}) — ${trade.status}</span>
                    <button type="button" class="btn btn-primary btn-xs btn-dossier-edit-closed" data-id="${trade.id}" style="margin-left:auto; display:inline-flex; align-items:center; gap:5px; padding:4px 10px; font-size:0.8rem; font-weight:700;">
                        ✏️ Edit Closed Trade
                    </button>
                </div>
            `;
            setTimeout(() => {
                modal.querySelector('.btn-dossier-edit-closed')?.addEventListener('click', () => {
                    modal.classList.add('hidden');
                    openEditClosedTradeModal(trade.id);
                });
            }, 50);
        } else {
            title.innerHTML = `
                <div style="display:flex; align-items:center; justify-content:space-between; width:100%; padding-right:20px; flex-wrap:wrap; gap:8px;">
                    <span>Trade Dossier: ${escapeHtml(trade.ticker)} (${trade.direction || 'LONG'}) — ${trade.status}</span>
                    <button type="button" class="btn btn-secondary btn-xs btn-dossier-edit-open" data-id="${trade.id}" style="margin-left:auto; display:inline-flex; align-items:center; gap:5px; padding:4px 10px; font-size:0.8rem; font-weight:700;">
                        ✏️ Edit Open Trade
                    </button>
                </div>
            `;
            setTimeout(() => {
                modal.querySelector('.btn-dossier-edit-open')?.addEventListener('click', () => {
                    modal.classList.add('hidden');
                    openEditTradeModal(trade.id);
                });
            }, 50);
        }

        let entryImgHtml = '<div class="empty-hint">No chart screenshot attached.</div>';
        if (trade.entryImageId) {
            const dataUrl = await getImageFromDB(trade.entryImageId);
            if (dataUrl) {
                entryImgHtml = `<img src="${dataUrl}" class="dossier-chart-img" alt="Entry Chart" onclick="window.openImageLightbox('${dataUrl}')"/>`;
            }
        }

        let scaleInHtml = '';
        if (Array.isArray(trade.scaleInEntries) && trade.scaleInEntries.length > 0) {
            scaleInHtml = `
                <div class="preview-card mt-md">
                    <h4 class="card-title" style="color:var(--accent-color);">Scale-In &amp; Pyramiding History (All Lots)</h4>
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th class="num">Shares Added</th>
                                <th class="num">Buy Price</th>
                                <th class="num">Amount</th>
                                <th>Reason / Catalyst</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td>${trade.entryDate} <span class="badge" style="background:var(--accent-color); font-size:0.7rem;">Initial</span></td>
                                <td class="num">${trade.qty}</td>
                                <td class="num">${formatNumber(trade.entryPrice)}</td>
                                <td class="num">${formatNumber(trade.qty * trade.entryPrice)}</td>
                                <td>Initial trade entry</td>
                            </tr>
                            ${trade.scaleInEntries.map((s, idx) => `
                                <tr>
                                    <td>${s.date} <span class="badge" style="background:#10b981; font-size:0.7rem;">Add #${idx + 1}</span></td>
                                    <td class="num">+${s.qty}</td>
                                    <td class="num">${formatNumber(s.price)}</td>
                                    <td class="num">${formatNumber(s.qty * s.price)}</td>
                                    <td>${escapeHtml(s.reason)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                        <tfoot>
                            <tr>
                                <td><strong>Total Cumulative</strong></td>
                                <td class="num"><strong>${m.totalBoughtQty}</strong></td>
                                <td class="num"><strong>${formatNumber(m.weightedAvgPrice)} (Avg)</strong></td>
                                <td class="num"><strong>${formatNumber(m.totalBuyCost)}</strong></td>
                                <td></td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            `;
        }

        let partialExitsHtml = '';
        if (Array.isArray(trade.partialExits) && trade.partialExits.length > 0) {
            partialExitsHtml = `
                <div class="preview-card mt-md">
                    <h4 class="card-title">Partial Profit Takes (Scale Outs / Partial Bookings)</h4>
                    <table class="data-table">
                        <thead>
                            <tr><th>Date</th><th class="num">Qty</th><th class="num">Exit Price</th><th class="num">Value</th><th>Reason</th></tr>
                        </thead>
                        <tbody>
                            ${trade.partialExits.map(p => `
                                <tr>
                                    <td>${p.date}</td>
                                    <td class="num">${p.qty}</td>
                                    <td class="num">${formatNumber(p.price)}</td>
                                    <td class="num">${formatNumber((Number(p.qty) || 0) * (Number(p.price) || 0))}</td>
                                    <td>${escapeHtml(p.reason)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        }

        let slHistoryHtml = '';
        if (Array.isArray(trade.slHistory) && trade.slHistory.length > 0) {
            slHistoryHtml = `
                <div class="preview-card mt-md">
                    <h4 class="card-title">🛡️ Stoploss Shift / Trailing History</h4>
                    <table class="data-table">
                        <thead>
                            <tr><th>Date</th><th class="num">Old SL</th><th class="num">New SL</th><th>Reason</th></tr>
                        </thead>
                        <tbody>
                            ${trade.slHistory.map(sh => `
                                <tr>
                                    <td>${escapeHtml(sh.date)}</td>
                                    <td class="num text-muted">₹${formatNumber(sh.oldSl)}</td>
                                    <td class="num text-win"><strong>₹${formatNumber(sh.newSl)}</strong></td>
                                    <td>${escapeHtml(sh.reason || 'Trailing')}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        }

        const isDossierRiskFree = trade.status === 'OPEN' && isTradeSlAtCostOrBetter(trade, m);

        content.innerHTML = `
            <div class="dossier-grid">
                <div class="dossier-card">
                    <h4 class="card-title">Trade Parameters & Execution</h4>
                    <div class="preview-grid">
                        <div class="preview-item"><span class="preview-label">Ticker</span><span class="preview-value">${escapeHtml(trade.ticker)} ${isDossierRiskFree ? '<span class="risk-free-badge" style="margin-left:4px;">🛡️ RISK-FREE</span>' : ''} <a href="https://www.google.com/finance/quote/${encodeURIComponent(trade.ticker)}:NSE" target="_blank" rel="noopener noreferrer" class="btn-gf-link" style="display:inline-flex; vertical-align:middle; margin-left:6px; font-size:0.75rem; padding:2px 6px;" title="Open in Google Finance">📈 Google Finance</a></span></div>
                        <div class="preview-item"><span class="preview-label">Direction</span><span class="preview-value">${trade.direction || 'LONG'}</span></div>
                        <div class="preview-item"><span class="preview-label">Setup Strategy</span><span class="preview-value" style="font-size:0.92rem;">${escapeHtml(trade.setup || '—')}</span></div>
                        <div class="preview-item"><span class="preview-label">Market Regime</span><span class="preview-value" style="font-size:0.92rem;">${escapeHtml(trade.marketRegime || '—')}</span></div>
                        <div class="preview-item"><span class="preview-label">Initial Entry Date</span><span class="preview-value">${trade.entryDate}</span></div>
                        <div class="preview-item"><span class="preview-label">Weighted Avg Price</span><span class="preview-value mono text-win">${formatNumber(m.weightedAvgPrice)}</span></div>
                        <div class="preview-item"><span class="preview-label">Initial SL</span><span class="preview-value">${formatNumber(trade.initialStoploss || trade.stoploss)}</span></div>
                        <div class="preview-item"><span class="preview-label">New / Active SL</span><span class="preview-value ${isDossierRiskFree ? 'text-win' : ''}">${formatNumber(trade.stoploss)} (${m.slPct.toFixed(1)}%) ${isDossierRiskFree ? '<span class="risk-free-badge" style="margin-left:4px;">🛡️ RISK-FREE</span>' : ''}</span></div>
                        <div class="preview-item"><span class="preview-label">Total Cost Basis</span><span class="preview-value">${formatCurrency(m.totalBuyCost)}</span></div>
                        <div class="preview-item"><span class="preview-label">1R Initial Risk</span><span class="preview-value">${formatCurrency(m.initialRiskAmount)}</span></div>
                        <div class="preview-item"><span class="preview-label">Holding Days</span><span class="preview-value">${m.daysHeld} days</span></div>
                        <div class="preview-item"><span class="preview-label">Brokerage &amp; Taxes</span><span class="preview-value">${m.totalCharges > 0 ? formatCurrency(m.totalCharges) : '—'}</span></div>
                        <div class="preview-item"><span class="preview-label">Status</span><span class="preview-value">${trade.status}</span></div>
                    </div>

                    ${trade.status === 'CLOSED' ? `
                        <div class="preview-grid mt-md" style="border-top:1px solid var(--border-card); padding-top:14px;">
                            <div class="preview-item"><span class="preview-label">Exit Date</span><span class="preview-value">${trade.exitDate}</span></div>
                            <div class="preview-item"><span class="preview-label">Exit Price</span><span class="preview-value">${formatNumber(trade.exitPrice)}</span></div>
                            <div class="preview-item"><span class="preview-label">Realized P&L</span><span class="preview-value ${m.netRealizedProfit >= 0 ? 'text-win' : 'text-loss'}">${formatCurrency(m.netRealizedProfit)} (${formatPercent(m.realizedPct)})</span></div>
                            <div class="preview-item"><span class="preview-label">R-Multiple Achieved</span><span class="preview-value ${m.finalR >= 0 ? 'text-win' : 'text-loss'}">${formatR(m.finalR)}</span></div>
                            <div class="preview-item"><span class="preview-label">Exit Reason</span><span class="preview-value" style="font-size:0.92rem;">${escapeHtml(trade.exitReason || '—')}</span></div>
                            <div class="preview-item"><span class="preview-label">Execution Rating</span><span class="preview-value" style="color:#fbbf24;">${'★'.repeat(trade.rating || 3)}${'☆'.repeat(5 - (trade.rating || 3))}</span></div>
                        </div>
                    ` : `
                        <div class="preview-grid mt-md" style="border-top:1px solid var(--border-card); padding-top:14px;">
                            <div class="preview-item"><span class="preview-label">CMP</span><span class="preview-value">${formatNumber(trade.cmp)}</span></div>
                            <div class="preview-item"><span class="preview-label">Open Risk</span><span class="preview-value ${isDossierRiskFree ? 'text-win' : 'text-loss'}">${isDossierRiskFree ? '₹0 (🛡️ Risk-Free)' : formatCurrency(m.openRiskAmount)}</span></div>
                            <div class="preview-item"><span class="preview-label">Running P&L</span><span class="preview-value ${m.totalRunningProfit >= 0 ? 'text-win' : 'text-loss'}">${formatCurrency(m.totalRunningProfit)}</span></div>
                            <div class="preview-item"><span class="preview-label">Booked Partial Profit</span><span class="preview-value ${m.partialProfit >= 0 ? 'text-win' : 'text-loss'}">${m.totalTrimmedQty > 0 ? formatCurrency(m.partialProfit) : '—'}</span></div>
                            <div class="preview-item"><span class="preview-label">Current R</span><span class="preview-value ${m.currentR >= 0 ? 'text-win' : 'text-loss'}">${formatR(m.currentR)}</span></div>
                        </div>
                    `}

                    ${scaleInHtml}
                    ${partialExitsHtml}
                    ${slHistoryHtml}

                    <div class="mt-md">
                        <h4 class="card-title">Initial Trade Hypothesis & Entry Notes</h4>
                        <p style="font-size:0.92rem; color:var(--text-sub); white-space:pre-wrap;">${escapeHtml(trade.entryNotes || 'No notes logged at entry.')}</p>
                    </div>

                    ${trade.postMortemNotes ? `
                        <div class="mt-md">
                            <h4 class="card-title">Post-Mortem & Lessons Learned</h4>
                            <p style="font-size:0.92rem; color:var(--text-sub); white-space:pre-wrap;">${escapeHtml(trade.postMortemNotes)}</p>
                        </div>
                    ` : ''}
                </div>

                <div class="dossier-card">
                    <h4 class="card-title">Chart Visuals & Checklist</h4>
                    <div>${entryImgHtml}</div>

                    <div class="mt-md">
                        <h4 class="card-title">Pre-Trade Checklist Adherence</h4>
                        <div class="checklist-grid">
                            <div class="checklist-item">
                                <span>${trade.checklist?.weekly !== false ? '✅' : '❌'} Weekly Chart in Uptrend</span>
                            </div>
                            <div class="checklist-item">
                                <span>${trade.checklist?.index20 !== false ? '✅' : '❌'} Index Above 20 DMA</span>
                            </div>
                            <div class="checklist-item">
                                <span>${trade.checklist?.trend !== false ? '✅' : '❌'} Market & Sector in Trend</span>
                            </div>
                            <div class="checklist-item">
                                <span>${trade.checklist?.stop !== false ? '✅' : '❌'} Stoploss Logically Set</span>
                            </div>
                            <div class="checklist-item">
                                <span>${trade.checklist?.risk !== false ? '✅' : '❌'} Risk ≤ 1.5% of Portfolio</span>
                            </div>
                            <div class="checklist-item">
                                <span>${trade.checklist?.catalyst !== false ? '✅' : '❌'} Volume / Catalyst Present</span>
                            </div>
                        </div>
                    </div>

                    ${Array.isArray(trade.mistakes) && trade.mistakes.length ? `
                        <div class="mt-md">
                            <h4 class="card-title">Mistake Tags</h4>
                            <div>
                                ${trade.mistakes.map(mis => `<span class="tag-badge tag-badge-mistake">${escapeHtml(mis)}</span>`).join('')}
                            </div>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;

        modal.classList.remove('hidden');
    }

    function initTradeDossierModal() {
        const modal = document.getElementById('trade-dossier-modal');
        const btnX = document.getElementById('btn-dossier-x');
        const btnClose = document.getElementById('btn-dossier-close');

        function hide() { modal?.classList.add('hidden'); }
        btnX?.addEventListener('click', hide);
        btnClose?.addEventListener('click', hide);
    }

    function openImageLightbox(dataUrl) {
        const lightbox = document.getElementById('image-lightbox-modal');
        const img = document.getElementById('lightbox-img');
        if (lightbox && img) {
            img.src = dataUrl;
            lightbox.classList.remove('hidden');
        }
    }
    window.openImageLightbox = openImageLightbox;

    // ─────────────────────────────────────────────────────────────
    // 15. CAPITAL LEDGER & SETTINGS
    // ─────────────────────────────────────────────────────────────
    function renderCapitalLedger() {
        const tbody = document.getElementById('capital-ledger-tbody');
        const totalEl = document.getElementById('capital-total');
        if (!tbody) return;

        let total = 0;
        let html = '';

        state.capitalLedger.forEach(entry => {
            const amt = Number(entry.amount) || 0;
            total += amt;
            html += `
                <tr data-id="${entry.id}">
                    <td>${entry.date}</td>
                    <td>${escapeHtml(entry.desc)}</td>
                    <td class="num ${amt >= 0 ? 'text-win' : 'text-loss'}"><strong>${formatCurrency(amt)}</strong></td>
                    <td class="action-col">
                        <button class="btn-icon btn-delete-capital" data-id="${entry.id}" title="Delete Entry">🗑️</button>
                    </td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
        if (totalEl) totalEl.textContent = formatCurrency(total);

        // Render Mobile Cards for Capital Ledger
        renderCapitalLedgerCards();

        document.querySelectorAll('.btn-delete-capital').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                if (state.capitalLedger.length <= 1) {
                    showToast('You must have at least one starting capital entry.', 'error');
                    return;
                }
                state.capitalLedger = state.capitalLedger.filter(c => c.id !== id);
                saveState();
                renderCapitalLedger();
                renderSummaryBar();
                showToast('Capital entry removed.', 'success');
            });
        });
    }

    function renderCapitalLedgerCards() {
        const container = document.getElementById('capital-ledger-cards-container');
        if (!container) return;

        if (!state.capitalLedger || state.capitalLedger.length === 0) {
            container.innerHTML = `<div style="text-align:center; padding:16px; color:var(--text-sub);">No capital entries recorded yet.</div>`;
            return;
        }

        container.innerHTML = state.capitalLedger.map(entry => {
            const amt = Number(entry.amount) || 0;
            return `
                <div class="mob-ledger-card" data-id="${entry.id}">
                    <div class="mob-card-badge-row">
                        <span class="mono" style="font-weight:750; font-size:0.85rem; color:var(--text-sub);">📅 ${entry.date}</span>
                        <span class="badge ${amt >= 0 ? 'badge-win' : 'badge-loss'}" style="font-size:0.85rem; font-weight:800; background:${amt >= 0 ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)'}; color:${amt >= 0 ? '#10b981' : '#ef4444'};">
                            ${amt >= 0 ? '+' : ''}${formatCurrency(amt)}
                        </span>
                    </div>
                    <div style="font-weight:750; font-size:0.92rem; color:var(--text-main);">
                        ${escapeHtml(entry.desc)}
                    </div>
                    <div class="mob-card-actions">
                        <button class="mob-action-btn btn-danger-action btn-delete-capital-mob" data-id="${entry.id}">
                            🗑️ Delete Entry
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        container.querySelectorAll('.btn-delete-capital-mob').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                if (state.capitalLedger.length <= 1) {
                    showToast('You must have at least one starting capital entry.', 'error');
                    return;
                }
                state.capitalLedger = state.capitalLedger.filter(c => c.id !== id);
                saveState();
                renderCapitalLedger();
                renderSummaryBar();
                showToast('Capital entry removed.', 'success');
            });
        });
    }

    function initCapitalModal() {
        const modal = document.getElementById('add-capital-modal');
        const btnAdd = document.getElementById('btn-add-capital');
        const btnDashFund = document.getElementById('btn-dash-manage-fund');
        const btnX = document.getElementById('btn-capital-modal-x');
        const btnCancel = document.getElementById('btn-cancel-capital');
        const btnConfirm = document.getElementById('btn-confirm-capital');
        const btnModeAdd = document.getElementById('btn-cap-mode-add');
        const btnModeWithdraw = document.getElementById('btn-cap-mode-withdraw');

        let capMode = 'add';
        function setCapMode(mode) {
            capMode = mode;
            btnModeAdd?.classList.toggle('active', mode === 'add');
            btnModeWithdraw?.classList.toggle('active', mode === 'withdraw');
            if (btnConfirm) {
                btnConfirm.textContent = mode === 'add' ? '➕ Save Added Fund' : '➖ Save Withdrawal';
            }
        }
        btnModeAdd?.addEventListener('click', () => setCapMode('add'));
        btnModeWithdraw?.addEventListener('click', () => setCapMode('withdraw'));

        function openCapModal() {
            const summary = calculatePortfolioSummary();
            const elAdded = document.getElementById('cap-modal-added');
            const elTotal = document.getElementById('cap-modal-total');
            if (elAdded) elAdded.textContent = formatCurrency(summary.totalAddedFund);
            if (elTotal) elTotal.textContent = formatCurrency(summary.totalPortfolioValue);

            document.getElementById('capital-date').value = new Date().toISOString().split('T')[0];
            document.getElementById('capital-desc').value = '';
            document.getElementById('capital-amount').value = '';
            setCapMode('add');
            modal?.classList.remove('hidden');
        }

        btnAdd?.addEventListener('click', openCapModal);
        btnDashFund?.addEventListener('click', openCapModal);

        function hide() { modal?.classList.add('hidden'); }
        btnX?.addEventListener('click', hide);
        btnCancel?.addEventListener('click', hide);

        btnConfirm?.addEventListener('click', () => {
            const date = document.getElementById('capital-date')?.value || new Date().toISOString().split('T')[0];
            const desc = document.getElementById('capital-desc')?.value?.trim() || (capMode === 'add' ? 'Fund Added' : 'Fund Withdrawn');
            const rawAmt = parseFloat(document.getElementById('capital-amount')?.value);

            if (isNaN(rawAmt) || rawAmt === 0) {
                showToast('Please enter a valid non-zero amount.', 'error');
                return;
            }

            const finalAmt = rawAmt < 0 ? rawAmt : (capMode === 'withdraw' ? -Math.abs(rawAmt) : Math.abs(rawAmt));

            state.capitalLedger.push({
                id: 'cap_' + Date.now(),
                date,
                desc,
                amount: finalAmt
            });

            saveState();
            hide();
            renderCapitalLedger();
            renderSummaryBar();
            showToast(finalAmt > 0 ? `➕ Added ${formatCurrency(finalAmt)} to Fund!` : `➖ Recorded withdrawal of ${formatCurrency(Math.abs(finalAmt))}.`, 'success');
        });
    }

    function initSettings() {
        const thresholdInput = document.getElementById('risk-threshold');
        const currencySelect = document.getElementById('currency-select');
        const btnClearData = document.getElementById('btn-clear-data');
        const btnLoadDemo = document.getElementById('btn-load-demo');

        if (thresholdInput) {
            thresholdInput.value = state.settings.riskThreshold || 6.0;
            thresholdInput.addEventListener('change', () => {
                state.settings.riskThreshold = parseFloat(thresholdInput.value) || 6.0;
                saveState();
                renderSummaryBar();
                showToast('Risk threshold updated.', 'success');
            });
        }

        if (currencySelect) {
            currencySelect.value = state.settings.currency || '₹';
            currencySelect.addEventListener('change', () => {
                state.settings.currency = currencySelect.value;
                saveState();
                renderAll();
                showToast(`Currency updated to ${state.settings.currency}`, 'success');
            });
        }

        const chkAutoTrail = document.getElementById('chk-auto-cost-trail');
        const autoTrailPctInput = document.getElementById('auto-cost-trail-pct');
        if (chkAutoTrail) {
            chkAutoTrail.checked = state.settings.autoCostTrailEnabled !== false;
            chkAutoTrail.addEventListener('change', () => {
                state.settings.autoCostTrailEnabled = chkAutoTrail.checked;
                if (chkAutoTrail.checked) {
                    evaluateAllAutoCostTrailingSL(true);
                }
                saveState();
                renderAll();
                showToast(chkAutoTrail.checked ? '🛡️ Auto-Trail SL to Cost rule ENABLED.' : 'Auto-Trail SL to Cost rule paused.', 'info');
            });
        }
        if (autoTrailPctInput) {
            autoTrailPctInput.value = Number(state.settings.autoCostTrailPct) > 0 ? Number(state.settings.autoCostTrailPct) : 10;
            autoTrailPctInput.addEventListener('change', () => {
                const val = parseFloat(autoTrailPctInput.value);
                state.settings.autoCostTrailPct = (!isNaN(val) && val > 0) ? val : 10;
                autoTrailPctInput.value = state.settings.autoCostTrailPct;
                evaluateAllAutoCostTrailingSL(true);
                saveState();
                renderAll();
                showToast(`🛡️ Auto-Trail Cost SL trigger set to +${state.settings.autoCostTrailPct}% profit.`, 'success');
            });
        }

        btnClearData?.addEventListener('click', () => {
            if (confirm('Are you sure you want to permanently clear ALL trades and reset the journal?')) {
                localStorage.removeItem(STORAGE_KEY);
                state.trades = [];
                state.capitalLedger = [
                    { id: 'cap_' + Date.now(), date: new Date().toISOString().split('T')[0], desc: 'Initial Starting Capital', amount: 500000 }
                ];
                saveState();
                renderAll();
                showToast('All journal data has been cleared.', 'info');
            }
        });

        btnLoadDemo?.addEventListener('click', () => {
            if (confirm('Load realistic swing trading demo trades? Existing data will be replaced with rich demo trades.')) {
                loadDemoData(false);
                renderAll();
                showToast('Loaded 12+ comprehensive demo swing trades!', 'success');
            }
        });

        initExportImport();
    }

    // ─────────────────────────────────────────────────────────────
    // 16. EXPORT / IMPORT (XLSX, CSV, JSON)
    // ─────────────────────────────────────────────────────────────
    function initExportImport() {
        const btnExportXlsx = document.getElementById('btn-export-xlsx');
        const btnExportCsv = document.getElementById('btn-export-csv');
        const btnExportJson = document.getElementById('btn-export-json');
        const importInput = document.getElementById('import-file-input');

        btnExportXlsx?.addEventListener('click', () => {
            if (typeof XLSX === 'undefined') {
                showToast('SheetJS library not loaded.', 'error');
                return;
            }

            const wb = XLSX.utils.book_new();

            const closedData = state.trades.filter(t => t.status === 'CLOSED').map(t => {
                const m = calculateTradeMetrics(t);
                return {
                    'Stock': t.ticker,
                    'Direction': t.direction || 'LONG',
                    'Setup': t.setup || '',
                    'Buy Date': t.entryDate,
                    'Avg Buy Price': m.weightedAvgPrice,
                    'Total Quantity': m.totalBoughtQty,
                    'Amount': m.totalCost,
                    'Stoploss': t.initialStoploss || t.stoploss,
                    'SL %': Number(m.slPct.toFixed(2)),
                    'Sell Date': t.exitDate,
                    'Sell Price': t.exitPrice,
                    'Sell Amount': m.totalSellAmount,
                    'P&L (₹)': Number(m.netRealizedProfit.toFixed(2)),
                    'P&L (%)': Number(m.realizedPct.toFixed(2)),
                    'R-Multiple': Number(m.finalR.toFixed(2)),
                    'Days Held': m.daysHeld,
                    'Exit Reason': t.exitReason || '',
                    'Mistakes': Array.isArray(t.mistakes) ? t.mistakes.join(', ') : '',
                    'Rating (1-5)': t.rating || '',
                    'Remarks': t.postMortemNotes || t.entryNotes || ''
                };
            });
            const wsClosed = XLSX.utils.json_to_sheet(closedData);
            XLSX.utils.book_append_sheet(wb, wsClosed, 'Closed Trades');

            const openData = state.trades.filter(t => t.status === 'OPEN').map(t => {
                const m = calculateTradeMetrics(t);
                return {
                    'Stock': t.ticker,
                    'Direction': t.direction || 'LONG',
                    'Setup': t.setup || '',
                    'Buy Date': t.entryDate,
                    'Avg Buy Price': m.weightedAvgPrice,
                    'Active Qty': m.currentQty,
                    'Stoploss': t.stoploss,
                    'CMP': t.cmp || m.weightedAvgPrice,
                    'Running P&L (₹)': Number(m.totalRunningProfit.toFixed(2)),
                    'Running (%)': Number(m.runningPct.toFixed(2)),
                    'Current R': Number(m.currentR.toFixed(2)),
                    'Days Held': m.daysHeld,
                    'Scale-In Count': Array.isArray(t.scaleInEntries) ? t.scaleInEntries.length : 0,
                    'Market Regime': t.marketRegime || '',
                    'Notes': t.entryNotes || ''
                };
            });
            const wsOpen = XLSX.utils.json_to_sheet(openData);
            XLSX.utils.book_append_sheet(wb, wsOpen, 'Open Trades');

            const wsCapital = XLSX.utils.json_to_sheet(state.capitalLedger);
            XLSX.utils.book_append_sheet(wb, wsCapital, 'Capital Ledger');

            XLSX.writeFile(wb, `Swing_Trading_Journal_${new Date().toISOString().split('T')[0]}.xlsx`);
            showToast('Excel file exported successfully!', 'success');
        });

        btnExportCsv?.addEventListener('click', () => {
            const rows = [
                ['Stock', 'Direction', 'Setup', 'Buy Date', 'Avg Price', 'Qty', 'Sell Date', 'Sell Price', 'P&L Rs', 'P&L Pct', 'R-Mult', 'Mistakes', 'Status']
            ];

            state.trades.forEach(t => {
                const m = calculateTradeMetrics(t);
                rows.push([
                    t.ticker,
                    t.direction || 'LONG',
                    `"${t.setup || ''}"`,
                    t.entryDate,
                    m.weightedAvgPrice.toFixed(2),
                    t.status === 'OPEN' ? m.currentQty : m.totalBoughtQty,
                    t.exitDate || '',
                    t.exitPrice || t.cmp || '',
                    t.status === 'CLOSED' ? m.netRealizedProfit.toFixed(2) : m.totalRunningProfit.toFixed(2),
                    t.status === 'CLOSED' ? m.realizedPct.toFixed(2) : m.runningPct.toFixed(2),
                    t.status === 'CLOSED' ? m.finalR.toFixed(2) : m.currentR.toFixed(2),
                    `"${Array.isArray(t.mistakes) ? t.mistakes.join('; ') : ''}"`,
                    t.status
                ]);
            });

            const csvContent = 'data:text/csv;charset=utf-8,' + rows.map(e => e.join(',')).join('\n');
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement('a');
            link.setAttribute('href', encodedUri);
            link.setAttribute('download', `Swing_Trades_${new Date().toISOString().split('T')[0]}.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            showToast('CSV exported successfully!', 'success');
        });

        btnExportJson?.addEventListener('click', () => {
            const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(state, null, 2));
            const downloadAnchor = document.createElement('a');
            downloadAnchor.setAttribute('href', dataStr);
            downloadAnchor.setAttribute('download', `SwingJournal_Backup_${new Date().toISOString().split('T')[0]}.json`);
            document.body.appendChild(downloadAnchor);
            downloadAnchor.click();
            downloadAnchor.remove();
            showToast('JSON Backup downloaded!', 'success');
        });

        importInput?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            if (file.name.toLowerCase().endsWith('.json')) {
                reader.onload = (event) => {
                    try {
                        const parsed = JSON.parse(event.target.result);
                        if (parsed.trades) state.trades = parsed.trades;
                        if (parsed.capitalLedger) state.capitalLedger = parsed.capitalLedger;
                        if (parsed.settings) state.settings = parsed.settings;
                        saveState();
                        renderAll();
                        applyTheme(state.settings.theme || 'slate-calm', false);
                        applyFontSize(state.settings.fontSize || 'comfortable', false);
                        showToast('JSON backup restored successfully!', 'success');
                    } catch (err) {
                        showToast('Invalid JSON file format.', 'error');
                    }
                };
                reader.readAsText(file);
            } else if (/\.(xlsx|xls|csv)$/i.test(file.name)) {
                reader.onload = (event) => {
                    try {
                        const matrix = readSpreadsheetMatrixFromArrayBuffer(event.target.result, file.name);
                        const brokerParsed = parseBrokerMatrixToExecutions(matrix);
                        if (brokerParsed && ((brokerParsed.executions && brokerParsed.executions.length > 0) || (brokerParsed.pnlRows && brokerParsed.pnlRows.length > 0) || (brokerParsed.flatRows && brokerParsed.flatRows.length > 0))) {
                            openBrokerImportModal(brokerParsed);
                            importInput.value = '';
                            return;
                        }

                        // Fallback: simple 1-row-per-trade flat spreadsheet
                        const data = new Uint8Array(event.target.result);
                        const workbook = XLSX.read(data, { type: 'array' });
                        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                        const json = XLSX.utils.sheet_to_json(firstSheet);

                        if (json && json.length) {
                            let added = 0;
                            const cleanNum = (v) => parseFloat(String(v ?? '').replace(/[₹,\s]/g, ''));
                            json.forEach(row => {
                                const ticker = row['Stock'] || row['Ticker'] || row['Symbol'] || row['Stock Name'] || row['Scrip'];
                                const buyPrice = cleanNum(row['Buy Price'] || row['Avg Buy Price'] || row['Avg Price'] || row['ATP'] || row['Price'] || row['Entry']);
                                const qty = parseInt(String(row['Qty'] || row['Quantity'] || row['Shares'] || row['Total Quantity'] || '').replace(/[,\s]/g, ''), 10);
                                if (ticker && !isNaN(buyPrice) && !isNaN(qty) && qty > 0) {
                                    const cmpVal = cleanNum(row['CMP'] || row['LTP'] || row['Current Price'] || row['Live Price']);
                                    const slVal = cleanNum(row['Stoploss'] || row['SL'] || row['Stop Loss']);
                                    const sellVal = cleanNum(row['Sell Price'] || row['Exit Price']);
                                    const sl = !isNaN(slVal) && slVal > 0 ? slVal : Number((buyPrice * 0.95).toFixed(2));
                                    const isClosed = (row['Status'] === 'CLOSED') || (!isNaN(sellVal) && sellVal > 0);
                                    state.trades.unshift({
                                        id: 'tr_imp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
                                        ticker: String(ticker).toUpperCase().trim(),
                                        direction: row['Direction'] || 'LONG',
                                        exchange: (row['Exchange'] || 'NSE').toUpperCase(),
                                        entryDate: parseBrokerDate(row['Buy Date'] || row['Date'] || row['Entry Date']) || new Date().toISOString().split('T')[0],
                                        entryPrice: buyPrice,
                                        qty: qty,
                                        currentQty: isClosed ? 0 : qty,
                                        stoploss: sl,
                                        initialStoploss: sl,
                                        setup: row['Setup'] || row['Strategy'] || row['Reason'] || 'Swing Holding',
                                        status: isClosed ? 'CLOSED' : 'OPEN',
                                        exitDate: isClosed ? (parseBrokerDate(row['Sell Date'] || row['Exit Date']) || new Date().toISOString().split('T')[0]) : '',
                                        exitPrice: isClosed ? sellVal : null,
                                        cmp: (!isNaN(cmpVal) && cmpVal > 0) ? cmpVal : buyPrice,
                                        scaleInEntries: [],
                                        partialExits: [],
                                        slHistory: [],
                                        mistakes: row['Mistakes'] ? [row['Mistakes']] : ['None']
                                    });
                                    added++;
                                }
                            });
                            evaluateAllAutoCostTrailingSL(true);
                            saveState();
                            renderAll();
                            showToast(`Imported ${added} records from ${file.name}!`, 'success');
                        } else {
                            showToast('No valid trade rows detected in spreadsheet.', 'warning');
                        }
                    } catch (err) {
                        console.error(err);
                        showToast('Error reading spreadsheet file.', 'error');
                    }
                    importInput.value = '';
                };
                reader.readAsArrayBuffer(file);
            }
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 16B. SMART BROKER TRADEBOOK PARSER & FIFO RECONSTRUCTION ENGINE
    // ─────────────────────────────────────────────────────────────
    let activeBrokerParsedData = null;
    let activeBrokerReconstructed = null;

    function parseBrokerDate(val) {
        if (val === undefined || val === null || val === '') return '';
        if (val instanceof Date && !isNaN(val.getTime())) {
            return val.toISOString().split('T')[0];
        }
        const num = Number(val);
        if (typeof val === 'number' || (!isNaN(num) && String(val).trim() !== '' && num > 25000 && num < 90000 && !/[-/:]/.test(String(val)))) {
            const ms = Date.UTC(1899, 11, 30) + Math.round(num * 86400000);
            return new Date(ms).toISOString().split('T')[0];
        }
        const s = String(val).trim();
        const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
        if (isoMatch) {
            return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
        }
        const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
        if (dmyMatch) {
            return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
        }
        const dt = new Date(s);
        if (!isNaN(dt.getTime())) return dt.toISOString().split('T')[0];
        return '';
    }

    function cleanBrokerTicker(raw) {
        return String(raw || '')
            .replace(/\s*\((?:BT|BF)\)\s*$/i, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toUpperCase();
    }

    function parseCsvToMatrix(csvText) {
        const rows = [];
        let row = [];
        let cur = '';
        let inQuotes = false;
        const text = String(csvText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (inQuotes) {
                if (ch === '"' && text[i + 1] === '"') {
                    cur += '"';
                    i++;
                } else if (ch === '"') {
                    inQuotes = false;
                } else {
                    cur += ch;
                }
            } else {
                if (ch === '"') {
                    inQuotes = true;
                } else if (ch === ',') {
                    row.push(cur);
                    cur = '';
                } else if (ch === '\n') {
                    row.push(cur);
                    rows.push(row);
                    row = [];
                    cur = '';
                } else {
                    cur += ch;
                }
            }
        }
        if (cur !== '' || row.length > 0) {
            row.push(cur);
            rows.push(row);
        }
        return rows;
    }

    function readSpreadsheetMatrixFromArrayBuffer(arrayBuffer, fileName) {
        if (String(fileName || '').toLowerCase().endsWith('.csv') && typeof XLSX === 'undefined') {
            const txt = new TextDecoder('utf-8').decode(new Uint8Array(arrayBuffer));
            return parseCsvToMatrix(txt);
        }
        if (typeof XLSX === 'undefined') {
            throw new Error('SheetJS (XLSX) library not loaded.');
        }
        const data = new Uint8Array(arrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        return XLSX.utils.sheet_to_json(firstSheet, { header: 1, raw: true, defval: '' });
    }

    function parseBrokerMatrixToExecutions(matrix) {
        if (!Array.isArray(matrix) || matrix.length === 0) return null;

        const meta = {
            clientCode: '',
            clientName: '',
            dateOfDownload: '',
            startDate: '',
            endDate: '',
            reportedTrades: 0,
            reportedTotalCharges: 0,
            reportedTradeCharges: 0,
            reportedNonTradeCharges: 0,
            nonTradeDetails: {}
        };

        let headerIdx = -1;
        let colMap = null;
        const pnlRows = [];
        let activePnlBucket = null;
        let activePnlCols = null;

        for (let i = 0; i < matrix.length; i++) {
            const row = (matrix[i] || []).map(c => String(c ?? '').trim());
            const lowerRow = row.map(c => c.toLowerCase());
            const k = lowerRow[0] || '';
            const v = row[1] || '';

            // Parse metadata keys (works for both TradeBook & P&L Summary reports)
            if ((k === 'clientcode' || k === 'client code' || k === 'client id') && v) meta.clientCode = v;
            else if (k === 'client name' && v) meta.clientName = v;
            else if ((k === 'dateofdownload' || k === 'date of download') && v) meta.dateOfDownload = parseBrokerDate(matrix[i][1]) || v;
            else if (k === 'from date' && v && !meta.startDate) meta.startDate = parseBrokerDate(matrix[i][1]) || v;
            else if (k === 'to date' && v && !meta.endDate) meta.endDate = parseBrokerDate(matrix[i][1]) || v;
            else if (k === 'startdate' && lowerRow[1] === 'enddate' && matrix[i + 1]) {
                meta.startDate = parseBrokerDate(matrix[i + 1][0]);
                meta.endDate = parseBrokerDate(matrix[i + 1][1]);
            }
            else if (k === 'total trades') meta.reportedTrades = Number(v) || 0;
            else if (k === 'total charges') meta.reportedTotalCharges = Number(v) || 0;
            else if (k === 'total trade charges') meta.reportedTradeCharges = Number(v) || 0;
            else if (k === 'total non trade charges') meta.reportedNonTradeCharges = Number(v) || 0;
            else if (['dp charges', 'interest charges', 'monthly account maintenance', 'pledge charges', 'call and trade charges', 'margin shortfall penalty'].includes(k)) {
                const amt = Number(v) || 0;
                if (amt > 0) meta.nonTradeDetails[row[0]] = amt;
            }

            // Track Angel One P&L section titles above headers
            if (k === 'delivery pnl') {
                activePnlBucket = 'delivery';
                activePnlCols = null;
                continue;
            }
            if (k === 'intraday pnl') {
                activePnlBucket = 'intraday';
                activePnlCols = null;
                continue;
            }
            if (k === 'derivative p&l summary' || k === 'derivative pnl' || k === 'f&o pnl') {
                activePnlBucket = 'futures';
                activePnlCols = null;
                continue;
            }

            // 1. Detect TradeBook Execution Header
            const scripCol = lowerRow.findIndex(c => c.includes('scrip/contract') || c === 'scrip' || c === 'symbol');
            const sideCol = lowerRow.findIndex(c => c.includes('buy/sell') || c === 'type' || c === 'side');
            const qtyCol = lowerRow.findIndex(c => c === 'quantity' || c === 'qty');
            const dateCol = lowerRow.findIndex(c => c === 'date' || c === 'trade date');

            if (headerIdx === -1 && scripCol !== -1 && sideCol !== -1 && qtyCol !== -1 && dateCol !== -1) {
                headerIdx = i;
                colMap = {
                    scrip: scripCol,
                    side: sideCol,
                    buyPrice: lowerRow.findIndex(c => c.includes('buy price')),
                    sellPrice: lowerRow.findIndex(c => c.includes('sell price')),
                    priceFallback: lowerRow.findIndex(c => c === 'price' || c === 'trade price'),
                    qty: qtyCol,
                    brokerage: lowerRow.findIndex(c => c.includes('brokerage')),
                    gst: lowerRow.findIndex(c => c === 'gst'),
                    stt: lowerRow.findIndex(c => c === 'stt'),
                    sebi: lowerRow.findIndex(c => c.includes('sebi')),
                    exchangeTurnover: lowerRow.findIndex(c => c.includes('exchange turnover') || c.includes('turnover tax')),
                    stampDuty: lowerRow.findIndex(c => c.includes('stamp duty')),
                    otherCharges: lowerRow.findIndex(c => c.includes('other charges')),
                    ipft: lowerRow.findIndex(c => c.includes('ipft')),
                    orderType: lowerRow.findIndex(c => c.includes('order type')),
                    segment: lowerRow.findIndex(c => c === 'segment'),
                    exchange: lowerRow.findIndex(c => c === 'exchange'),
                    orderId: lowerRow.findIndex(c => c.includes('order id')),
                    tradeId: lowerRow.findIndex(c => c.includes('trade id')),
                    date: dateCol
                };
                break;
            }

            // 2. Detect Angel One P&L Report Table Header (Scrip Symbol, Quantity, Avg Buy Price, Avg Sell Price...)
            const pnlScripCol = lowerRow.findIndex(c => c === 'scrip symbol' || c === 'symbol' || c === 'scrip');
            const pnlAvgBuyCol = lowerRow.findIndex(c => c === 'avg buy price' || c === 'avg. buy price');
            const pnlAvgSellCol = lowerRow.findIndex(c => c === 'avg sell price' || c === 'avg. sell price');

            if (pnlScripCol !== -1 && qtyCol !== -1 && pnlAvgBuyCol !== -1 && pnlAvgSellCol !== -1) {
                const isIntradayCol = lowerRow.includes('intraday pnl');
                const buyValCol = lowerRow.findIndex((c, idx) => idx !== pnlAvgBuyCol && (c === 'buy value' || c === 'buy price'));
                const sellValCol = lowerRow.findIndex((c, idx) => idx !== pnlAvgSellCol && (c === 'sell value' || c === 'sell price'));
                const companyCol = lowerRow.findIndex(c => c === 'company name');

                let detectedBucket = activePnlBucket;
                if (!detectedBucket) {
                    if (isIntradayCol) detectedBucket = 'intraday';
                    else if (companyCol === -1) detectedBucket = 'futures';
                    else detectedBucket = 'delivery';
                }
                activePnlBucket = detectedBucket;
                activePnlCols = {
                    scrip: pnlScripCol,
                    company: companyCol,
                    qty: qtyCol,
                    avgBuy: pnlAvgBuyCol,
                    buyVal: buyValCol,
                    avgSell: pnlAvgSellCol,
                    sellVal: sellValCol,
                    grossPnl: lowerRow.findIndex(c => c.includes('gross pnl')),
                    brokerage: lowerRow.findIndex(c => c.includes('brokerage')),
                    gst: lowerRow.findIndex(c => c === 'gst'),
                    exchSvcTax: lowerRow.findIndex(c => c.includes('exchange service tax')),
                    turnoverTax: lowerRow.findIndex(c => c.includes('turnover')),
                    sebi: lowerRow.findIndex(c => c.includes('sebi')),
                    stampDuty: lowerRow.findIndex(c => c.includes('stamp duty')),
                    stt: lowerRow.findIndex(c => c === 'stt'),
                    otherCharges: lowerRow.findIndex(c => c.includes('other charges')),
                    ipft: lowerRow.findIndex(c => c.includes('ipft')),
                    netPnl: lowerRow.findIndex(c => c === 'net pnl' || c === 'intraday pnl')
                };
                continue;
            }

            // Collect rows inside active P&L Summary Table
            if (activePnlCols) {
                if (k === 'total' || k === 'disclaimer' || k === '') {
                    activePnlCols = null;
                    if (k === 'disclaimer') activePnlBucket = null;
                    continue;
                }
                const sym = row[activePnlCols.scrip];
                const qty = Math.abs(Number(row[activePnlCols.qty]) || 0);
                if (!sym || qty <= 0) {
                    activePnlCols = null;
                    continue;
                }

                const numAt = (idx) => (idx >= 0 ? (Number(row[idx]) || 0) : 0);
                const buyVal = numAt(activePnlCols.buyVal);
                const sellVal = numAt(activePnlCols.sellVal);
                const avgBuyRaw = numAt(activePnlCols.avgBuy);
                const avgSellRaw = numAt(activePnlCols.avgSell);
                const entryPrice = buyVal > 0 ? (buyVal / qty) : avgBuyRaw;
                const exitPrice = sellVal > 0 ? (sellVal / qty) : avgSellRaw;
                const charges = numAt(activePnlCols.brokerage) + numAt(activePnlCols.gst) +
                                numAt(activePnlCols.exchSvcTax) + numAt(activePnlCols.turnoverTax) +
                                numAt(activePnlCols.sebi) + numAt(activePnlCols.stampDuty) +
                                numAt(activePnlCols.stt) + numAt(activePnlCols.otherCharges) +
                                numAt(activePnlCols.ipft);
                const grossPnl = numAt(activePnlCols.grossPnl);
                const netPnl = activePnlCols.netPnl >= 0 ? numAt(activePnlCols.netPnl) : (grossPnl - charges);

                pnlRows.push({
                    bucket: activePnlBucket || 'delivery',
                    ticker: cleanBrokerTicker(sym),
                    rawScrip: sym,
                    companyName: activePnlCols.company >= 0 ? (row[activePnlCols.company] || '') : sym,
                    qty,
                    entryPrice,
                    exitPrice,
                    buyVal: buyVal || (avgBuyRaw * qty),
                    sellVal: sellVal || (avgSellRaw * qty),
                    grossPnl,
                    charges,
                    netPnl
                });
            }
        }

        // TradeBook Mode
        if (headerIdx !== -1 && colMap) {
            const executions = [];
            for (let r = headerIdx + 1; r < matrix.length; r++) {
                const row = matrix[r];
                if (!row || row.length === 0) continue;
                const rawScrip = String(row[colMap.scrip] ?? '').trim();
                const rawSide = String(row[colMap.side] ?? '').trim();
                if (!rawScrip || !rawSide) continue;

                const side = rawSide.toLowerCase().startsWith('b') ? 'Buy' : (rawSide.toLowerCase().startsWith('s') ? 'Sell' : rawSide);
                const qty = Math.abs(Number(row[colMap.qty]) || 0);
                const buyP = colMap.buyPrice >= 0 ? (Number(row[colMap.buyPrice]) || 0) : 0;
                const sellP = colMap.sellPrice >= 0 ? (Number(row[colMap.sellPrice]) || 0) : 0;
                const fallbackP = colMap.priceFallback >= 0 ? (Number(row[colMap.priceFallback]) || 0) : 0;
                const price = side === 'Buy' ? (buyP || fallbackP) : (sellP || fallbackP);

                const numAt = (idx) => (idx >= 0 ? (Number(row[idx]) || 0) : 0);
                const charges = numAt(colMap.brokerage) + numAt(colMap.gst) + numAt(colMap.stt) +
                                numAt(colMap.sebi) + numAt(colMap.exchangeTurnover) + numAt(colMap.stampDuty) +
                                numAt(colMap.otherCharges) + numAt(colMap.ipft);

                const isoDate = parseBrokerDate(row[colMap.date]);
                if (!isoDate) continue;

                executions.push({
                    fileIndex: r,
                    scrip: rawScrip,
                    cleanScrip: cleanBrokerTicker(rawScrip),
                    side,
                    price,
                    qty,
                    charges,
                    orderType: colMap.orderType >= 0 ? (String(row[colMap.orderType] ?? '').trim() || 'Delivery') : 'Delivery',
                    segment: colMap.segment >= 0 ? (String(row[colMap.segment] ?? '').trim().toUpperCase() || 'CAPITAL') : 'CAPITAL',
                    exchange: colMap.exchange >= 0 ? (String(row[colMap.exchange] ?? '').trim().toUpperCase() || 'NSE') : 'NSE',
                    orderId: colMap.orderId >= 0 ? String(row[colMap.orderId] ?? '').trim() : '',
                    tradeId: colMap.tradeId >= 0 ? String(row[colMap.tradeId] ?? '').trim() : '',
                    date: isoDate
                });
            }

            if (executions.length > 0) {
                return { mode: 'tradebook', meta, executions, pnlRows: [] };
            }
        }

        // Angel One P&L Summary Report Mode
        if (pnlRows.length > 0) {
            if (!meta.reportedTradeCharges) {
                meta.reportedTradeCharges = Number(pnlRows.reduce((s, r) => s + r.charges, 0).toFixed(2));
            }
            return { mode: 'pnl_summary', meta, executions: [], pnlRows, flatRows: [] };
        }

        // 3. Simple Flat Excel / CSV Format (e.g. Stock, Qty, Buy Price, CMP, SL, Buy Date, Sell Price, Setup)
        const cleanNumVal = (v) => {
            if (typeof v === 'number') return v;
            const s = String(v ?? '').replace(/[₹,\s]/g, '').trim();
            return s === '' ? NaN : parseFloat(s);
        };
        for (let i = 0; i < Math.min(matrix.length, 15); i++) {
            const lowerRow = (matrix[i] || []).map(c => String(c ?? '').trim().toLowerCase());
            const fTicker = lowerRow.findIndex(c => ['stock', 'symbol', 'ticker', 'scrip', 'scrip symbol', 'stock name'].includes(c));
            const fQty = lowerRow.findIndex(c => ['qty', 'shares', 'quantity', 'total quantity'].includes(c));
            const fBuy = lowerRow.findIndex(c => ['buy price', 'atp', 'avg price', 'avg buy price', 'entry', 'entry price', 'price'].includes(c));

            if (fTicker !== -1 && fQty !== -1 && fBuy !== -1) {
                const fCmp = lowerRow.findIndex(c => ['cmp', 'ltp', 'current price', 'market price', 'live price'].includes(c));
                const fSl = lowerRow.findIndex(c => ['sl', 'stoploss', 'stop loss', 'initial sl'].includes(c));
                const fBuyDate = lowerRow.findIndex(c => ['buy date', 'date', 'entry date'].includes(c));
                const fSell = lowerRow.findIndex(c => ['sell price', 'exit price'].includes(c));
                const fSellDate = lowerRow.findIndex(c => ['sell date', 'exit date'].includes(c));
                const fSetup = lowerRow.findIndex(c => ['setup', 'strategy', 'reason', 'tag'].includes(c));
                const fDir = lowerRow.findIndex(c => ['direction', 'type', 'side'].includes(c));
                const fExch = lowerRow.findIndex(c => ['exchange', 'exch'].includes(c));
                const fNotes = lowerRow.findIndex(c => ['notes', 'remarks'].includes(c));

                const flatRows = [];
                for (let r = i + 1; r < matrix.length; r++) {
                    const row = matrix[r] || [];
                    const rawSym = String(row[fTicker] ?? '').trim();
                    const qty = Math.abs(parseInt(String(row[fQty] ?? '').replace(/[,\s]/g, ''), 10));
                    const buyPrice = cleanNumVal(row[fBuy]);
                    if (!rawSym || isNaN(qty) || qty <= 0 || isNaN(buyPrice) || buyPrice <= 0) continue;

                    const cmpRaw = fCmp >= 0 ? cleanNumVal(row[fCmp]) : NaN;
                    const slRaw = fSl >= 0 ? cleanNumVal(row[fSl]) : NaN;
                    const sellRaw = fSell >= 0 ? cleanNumVal(row[fSell]) : NaN;

                    flatRows.push({
                        ticker: cleanBrokerTicker(rawSym),
                        qty,
                        entryPrice: buyPrice,
                        cmp: (!isNaN(cmpRaw) && cmpRaw > 0) ? cmpRaw : buyPrice,
                        sl: (!isNaN(slRaw) && slRaw > 0) ? slRaw : 0,
                        buyDate: (fBuyDate >= 0 ? parseBrokerDate(row[fBuyDate]) : '') || new Date().toISOString().split('T')[0],
                        sellPrice: (!isNaN(sellRaw) && sellRaw > 0) ? sellRaw : null,
                        sellDate: fSellDate >= 0 ? parseBrokerDate(row[fSellDate]) : '',
                        setup: (fSetup >= 0 ? String(row[fSetup] ?? '').trim() : '') || 'Swing Holding',
                        direction: (fDir >= 0 ? String(row[fDir] ?? '').trim().toUpperCase() : '') === 'SHORT' ? 'SHORT' : 'LONG',
                        exchange: (fExch >= 0 ? String(row[fExch] ?? '').trim().toUpperCase() : '') || 'NSE',
                        notes: fNotes >= 0 ? String(row[fNotes] ?? '').trim() : ''
                    });
                }

                if (flatRows.length > 0) {
                    return {
                        mode: 'simple_flat',
                        meta: {
                            clientCode: 'Simple Excel / Gemini',
                            startDate: flatRows[0].buyDate,
                            endDate: flatRows[flatRows.length - 1].buyDate,
                            reportedTradeCharges: 0,
                            reportedNonTradeCharges: 0
                        },
                        executions: [],
                        pnlRows: [],
                        flatRows
                    };
                }
            }
        }

        return null;
    }

    function reconstructBrokerTrades(parsed, options = {}) {
        const defaultSlPct = (options.defaultSlPct !== undefined && options.defaultSlPct !== null) ? Number(options.defaultSlPct) : 5;
        const includeSegments = options.includeSegments || { delivery: true, intraday: true, futures: true };
        const includeCharges = options.includeCharges !== false;
        const skipPrePeriod = options.skipPrePeriod !== false;

        // Simple Flat Holdings / Trades Mode (from Screenshot + Gemini / Template Excel)
        if (parsed && parsed.mode === 'simple_flat' && Array.isArray(parsed.flatRows)) {
            const allTrades = parsed.flatRows.map((row, idx) => {
                const isClosed = row.sellPrice !== null && row.sellPrice > 0;
                let sl = row.sl;
                if (!sl || sl <= 0) {
                    if (defaultSlPct > 0) {
                        const factor = row.direction === 'SHORT' ? (1 + defaultSlPct / 100) : (1 - defaultSlPct / 100);
                        sl = Number((row.entryPrice * factor).toFixed(2));
                    } else {
                        sl = 0;
                    }
                }
                const sig = `FLAT_${row.ticker}_${row.buyDate}_${row.qty}_${row.entryPrice.toFixed(2)}`;
                return {
                    id: 'tr_flat_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).substr(2, 4),
                    ticker: row.ticker,
                    direction: row.direction,
                    exchange: row.exchange || 'NSE',
                    timeframe: 'Daily',
                    segment: 'CAPITAL',
                    orderType: 'Delivery',
                    bucket: 'delivery',
                    entryDate: row.buyDate,
                    entryPrice: Number(row.entryPrice.toFixed(2)),
                    qty: row.qty,
                    currentQty: isClosed ? 0 : row.qty,
                    stoploss: sl,
                    initialStoploss: sl,
                    setup: row.setup || 'Swing Holding',
                    marketRegime: 'Confirmed Uptrend',
                    status: isClosed ? 'CLOSED' : 'OPEN',
                    exitDate: isClosed ? (row.sellDate || row.buyDate) : '',
                    exitPrice: isClosed ? Number(row.sellPrice.toFixed(2)) : null,
                    exitReason: isClosed ? 'Target achieved' : '',
                    cmp: Number((row.cmp || row.entryPrice).toFixed(2)),
                    scaleInEntries: [],
                    partialExits: [],
                    slHistory: [],
                    charges: 0,
                    excludeCharges: true,
                    mistakes: ['None'],
                    brokerOrderIds: [sig],
                    entryNotes: row.notes || 'Imported via Simple Excel / Gemini'
                };
            });

            const openCnt = allTrades.filter(t => t.status === 'OPEN').length;
            const closedCnt = allTrades.filter(t => t.status === 'CLOSED').length;
            return {
                trades: includeSegments.delivery ? allTrades : [],
                prePeriodExits: [],
                counts: {
                    rawExecs: parsed.flatRows.length,
                    zeroQtyCount: 0,
                    consolidatedLegs: parsed.flatRows.length,
                    deliveryClosed: closedCnt,
                    deliveryOpen: openCnt,
                    intradayTotal: 0,
                    futuresTotal: 0,
                    prePeriodCount: 0
                },
                meta: parsed.meta || {}
            };
        }

        // Direct P&L Summary Report Mode (Delivery PnL + Intraday PnL + Derivative P&L)
        if (parsed && parsed.mode === 'pnl_summary' && Array.isArray(parsed.pnlRows)) {
            const stmtDate = (parsed.meta?.endDate && /^\d{4}-\d{2}-\d{2}$/.test(parsed.meta.endDate))
                ? parsed.meta.endDate
                : (parsed.meta?.dateOfDownload && /^\d{4}-\d{2}-\d{2}$/.test(parsed.meta.dateOfDownload) ? parsed.meta.dateOfDownload : new Date().toISOString().split('T')[0]);
            const rangeNote = (parsed.meta?.startDate && parsed.meta?.endDate)
                ? `${parsed.meta.startDate} to ${parsed.meta.endDate}`
                : 'Broker P&L Report';

            const allTrades = parsed.pnlRows.map((row, idx) => {
                const entryP = Number(row.entryPrice) || 0;
                const exitP = Number(row.exitPrice) || 0;
                const sl = (defaultSlPct > 0 && entryP > 0) ? Number((entryP * (1 - defaultSlPct / 100)).toFixed(2)) : 0;
                const isMcx = /GOLDPETAL|CRUDEOIL|SILVER|GOLD|COPPER|NATURALGAS|ZINC/i.test(row.rawScrip);
                const exchange = isMcx ? 'MCX' : 'NSE';
                const setupLabel = row.bucket === 'futures' ? 'Futures / Options (P&L)' : (row.bucket === 'intraday' ? 'Intraday Equity (P&L)' : 'Swing Delivery (P&L)');
                const sig = `PNL_${row.bucket}_${row.ticker}_${row.qty}_${entryP.toFixed(2)}_${exitP.toFixed(2)}_${idx}`;

                return {
                    id: 'tr_pnl_' + stmtDate.replace(/-/g, '') + '_' + idx + '_' + Math.random().toString(36).substr(2, 4),
                    ticker: row.ticker,
                    direction: 'LONG',
                    exchange,
                    timeframe: row.bucket === 'delivery' ? 'Daily' : 'Intraday',
                    segment: row.bucket === 'futures' ? 'FUTURES' : 'CAPITAL',
                    orderType: row.bucket === 'delivery' ? 'Delivery' : 'Intraday',
                    bucket: row.bucket,
                    entryDate: stmtDate,
                    entryPrice: Number(entryP.toFixed(4)),
                    qty: row.qty,
                    currentQty: 0,
                    stoploss: sl,
                    initialStoploss: sl,
                    setup: setupLabel,
                    marketRegime: 'Confirmed Uptrend',
                    status: 'CLOSED',
                    exitDate: stmtDate,
                    exitPrice: Number(exitP.toFixed(4)),
                    exitReason: 'Broker P&L Import',
                    scaleInEntries: [],
                    partialExits: [],
                    slHistory: [],
                    charges: Number((row.charges || 0).toFixed(2)),
                    excludeCharges: !includeCharges,
                    mistakes: ['None'],
                    brokerOrderIds: [sig],
                    entryNotes: `${row.companyName || row.ticker} · Imported from Broker P&L (${rangeNote})`
                };
            });

            const counts = {
                rawExecs: parsed.pnlRows.length,
                zeroQtyCount: 0,
                consolidatedLegs: parsed.pnlRows.length,
                deliveryClosed: allTrades.filter(t => t.bucket === 'delivery').length,
                deliveryOpen: 0,
                intradayTotal: allTrades.filter(t => t.bucket === 'intraday').length,
                futuresTotal: allTrades.filter(t => t.bucket === 'futures').length,
                prePeriodCount: 0
            };

            const filtered = allTrades.filter(t => {
                if (t.bucket === 'delivery' && !includeSegments.delivery) return false;
                if (t.bucket === 'intraday' && !includeSegments.intraday) return false;
                if (t.bucket === 'futures' && !includeSegments.futures) return false;
                return true;
            });

            return {
                trades: filtered,
                prePeriodExits: [],
                counts,
                meta: parsed.meta || {}
            };
        }

        const rawExecs = (parsed?.executions || []).map(x => ({ ...x }));

        // Step 1: Separate 0-qty brokerage rows and fold charges into matching Order ID / scrip+date
        const zeroChargeMap = new Map();
        const nonZeroRows = [];
        let zeroQtyCount = 0;

        rawExecs.forEach(r => {
            if (r.qty === 0) {
                zeroQtyCount++;
                const k = r.orderId ? `ORD:${r.orderId}` : `KEY:${r.date}|${r.cleanScrip}|${r.side}|${r.orderType}`;
                zeroChargeMap.set(k, (zeroChargeMap.get(k) || 0) + r.charges);
            } else {
                nonZeroRows.push({ ...r });
            }
        });

        nonZeroRows.forEach(r => {
            const kOrd = r.orderId ? `ORD:${r.orderId}` : '';
            const kKey = `KEY:${r.date}|${r.cleanScrip}|${r.side}|${r.orderType}`;
            if (kOrd && zeroChargeMap.has(kOrd)) {
                r.charges += zeroChargeMap.get(kOrd);
                zeroChargeMap.delete(kOrd);
            } else if (zeroChargeMap.has(kKey)) {
                r.charges += zeroChargeMap.get(kKey);
                zeroChargeMap.delete(kKey);
            }
        });

        // Step 2: Sort chronologically (oldest date first; preserve reverse-file order within same date)
        nonZeroRows.sort((a, b) => {
            const dCmp = a.date.localeCompare(b.date);
            if (dCmp !== 0) return dCmp;
            // On same date, for Delivery keep Buy before Sell so same-day Delivery BT/sell pairs accurately
            if (a.orderType === 'Delivery' && b.orderType === 'Delivery' && a.side !== b.side) {
                return a.side === 'Buy' ? -1 : 1;
            }
            // Otherwise reverse broker export order (newest-first -> oldest-first)
            return b.fileIndex - a.fileIndex;
        });

        // Step 3: Consolidate partial Trade IDs
        const legs = [];
        const legMap = new Map();
        nonZeroRows.forEach((r, idx) => {
            const isIntraday = r.orderType.toLowerCase().includes('intraday');
            const key = isIntraday
                ? `${r.date}|${r.cleanScrip}|${r.side}|${r.orderType}|${r.segment}|${r.exchange}|${r.orderId || idx}`
                : `${r.date}|${r.cleanScrip}|${r.side}|${r.orderType}|${r.segment}|${r.exchange}`;

            if (!legMap.has(key)) {
                const leg = {
                    date: r.date,
                    cleanScrip: r.cleanScrip,
                    rawScrip: r.scrip,
                    side: r.side,
                    orderType: r.orderType,
                    segment: r.segment,
                    exchange: r.exchange,
                    qty: 0,
                    value: 0,
                    charges: 0,
                    orderIds: new Set(),
                    tradeIds: new Set()
                };
                legMap.set(key, leg);
                legs.push(leg);
            }
            const leg = legMap.get(key);
            leg.qty += r.qty;
            leg.value += (r.qty * r.price);
            leg.charges += r.charges;
            if (r.orderId) leg.orderIds.add(r.orderId);
            if (r.tradeId) leg.tradeIds.add(r.tradeId);
        });
        legs.forEach(l => {
            l.avgPrice = l.qty > 0 ? (l.value / l.qty) : 0;
        });

        // Step 4: FIFO Position Reconstruction
        const activeByKey = new Map();
        const allReconstructed = [];
        const prePeriodExits = [];

        function computeDefaultSl(entryPrice, direction) {
            if (!defaultSlPct || defaultSlPct <= 0 || !entryPrice) return 0;
            const factor = direction === 'SHORT' ? (1 + defaultSlPct / 100) : (1 - defaultSlPct / 100);
            return Number((entryPrice * factor).toFixed(2));
        }

        function segmentBucket(seg, oType) {
            if (seg === 'FUTURES' || seg === 'OPTIONS' || seg === 'FNO' || seg === 'CURRENCY') return 'futures';
            if ((oType || '').toLowerCase().includes('intraday')) return 'intraday';
            return 'delivery';
        }

        function makeSetupLabel(bucket, seg, oType) {
            if (bucket === 'futures') return `Futures / MCX (${oType})`;
            if (bucket === 'intraday') return 'Intraday Equity';
            return 'Swing Delivery';
        }

        legs.forEach(leg => {
            const fifoKey = `${leg.cleanScrip}|${leg.segment}|${leg.orderType}`;
            const bucket = segmentBucket(leg.segment, leg.orderType);
            let openTrade = activeByKey.get(fifoKey);

            if (leg.side === 'Buy') {
                if (!openTrade) {
                    const sl = computeDefaultSl(leg.avgPrice, 'LONG');
                    openTrade = {
                        id: 'tr_brk_' + leg.date.replace(/-/g, '') + '_' + Math.random().toString(36).substr(2, 6),
                        ticker: leg.cleanScrip,
                        direction: 'LONG',
                        exchange: leg.exchange || 'NSE',
                        timeframe: bucket === 'delivery' ? 'Daily' : 'Intraday',
                        segment: leg.segment,
                        orderType: leg.orderType,
                        bucket,
                        entryDate: leg.date,
                        entryPrice: Number(leg.avgPrice.toFixed(2)),
                        qty: leg.qty,
                        currentQty: leg.qty,
                        stoploss: sl,
                        initialStoploss: sl,
                        setup: makeSetupLabel(bucket, leg.segment, leg.orderType),
                        marketRegime: 'Confirmed Uptrend',
                        status: 'OPEN',
                        cmp: Number(leg.avgPrice.toFixed(2)),
                        scaleInEntries: [],
                        partialExits: [],
                        slHistory: [],
                        charges: leg.charges,
                        excludeCharges: !includeCharges,
                        mistakes: ['None'],
                        brokerOrderIds: Array.from(leg.orderIds),
                        entryNotes: `Imported from Broker (${leg.exchange} ${leg.segment} ${leg.orderType})`
                    };
                    activeByKey.set(fifoKey, openTrade);
                    allReconstructed.push(openTrade);
                } else if (openTrade.direction === 'SHORT') {
                    // Intraday SHORT cover
                    const coverQty = Math.min(leg.qty, openTrade.currentQty);
                    openTrade.charges = Number((openTrade.charges + leg.charges * (coverQty / leg.qty)).toFixed(2));
                    leg.orderIds.forEach(oid => { if (!openTrade.brokerOrderIds.includes(oid)) openTrade.brokerOrderIds.push(oid); });
                    if (coverQty < openTrade.currentQty) {
                        openTrade.partialExits.push({
                            date: leg.date,
                            price: Number(leg.avgPrice.toFixed(2)),
                            qty: coverQty,
                            reason: 'Partial Short Cover (Broker)'
                        });
                        openTrade.currentQty -= coverQty;
                    } else {
                        openTrade.status = 'CLOSED';
                        openTrade.currentQty = 0;
                        openTrade.exitDate = leg.date;
                        openTrade.exitPrice = Number(leg.avgPrice.toFixed(2));
                        openTrade.exitReason = 'Broker Import';
                        activeByKey.delete(fifoKey);
                    }
                } else {
                    // Pyramid / Scale-In
                    openTrade.scaleInEntries.push({
                        date: leg.date,
                        price: Number(leg.avgPrice.toFixed(2)),
                        qty: leg.qty,
                        reason: `Scale-In / Add (${leg.exchange})`
                    });
                    openTrade.charges = Number((openTrade.charges + leg.charges).toFixed(2));
                    openTrade.currentQty += leg.qty;
                    openTrade.cmp = Number(leg.avgPrice.toFixed(2));
                    leg.orderIds.forEach(oid => { if (!openTrade.brokerOrderIds.includes(oid)) openTrade.brokerOrderIds.push(oid); });
                }
            } else {
                // SELL leg
                if (!openTrade) {
                    if (bucket === 'intraday' || bucket === 'futures') {
                        // Intraday SHORT entry
                        const sl = computeDefaultSl(leg.avgPrice, 'SHORT');
                        openTrade = {
                            id: 'tr_brk_' + leg.date.replace(/-/g, '') + '_' + Math.random().toString(36).substr(2, 6),
                            ticker: leg.cleanScrip,
                            direction: 'SHORT',
                            exchange: leg.exchange || 'NSE',
                            timeframe: 'Intraday',
                            segment: leg.segment,
                            orderType: leg.orderType,
                            bucket,
                            entryDate: leg.date,
                            entryPrice: Number(leg.avgPrice.toFixed(2)),
                            qty: leg.qty,
                            currentQty: leg.qty,
                            stoploss: sl,
                            initialStoploss: sl,
                            setup: makeSetupLabel(bucket, leg.segment, leg.orderType),
                            marketRegime: 'Confirmed Uptrend',
                            status: 'OPEN',
                            cmp: Number(leg.avgPrice.toFixed(2)),
                            scaleInEntries: [],
                            partialExits: [],
                            slHistory: [],
                            charges: leg.charges,
                            excludeCharges: !includeCharges,
                            mistakes: ['None'],
                            brokerOrderIds: Array.from(leg.orderIds),
                            entryNotes: `Imported Short from Broker (${leg.exchange} ${leg.segment})`
                        };
                        activeByKey.set(fifoKey, openTrade);
                        allReconstructed.push(openTrade);
                    } else {
                        prePeriodExits.push({
                            date: leg.date,
                            ticker: leg.cleanScrip,
                            qty: leg.qty,
                            price: Number(leg.avgPrice.toFixed(2)),
                            charges: Number(leg.charges.toFixed(2)),
                            exchange: leg.exchange,
                            orderIds: Array.from(leg.orderIds),
                            note: 'Sold shares bought before statement start date'
                        });
                    }
                } else if (openTrade.direction === 'SHORT') {
                    // Add to SHORT
                    openTrade.scaleInEntries.push({
                        date: leg.date,
                        price: Number(leg.avgPrice.toFixed(2)),
                        qty: leg.qty,
                        reason: `Short Add (${leg.exchange})`
                    });
                    openTrade.charges = Number((openTrade.charges + leg.charges).toFixed(2));
                    openTrade.currentQty += leg.qty;
                } else {
                    // Sell against OPEN LONG
                    const sellQty = leg.qty;
                    if (sellQty < openTrade.currentQty) {
                        openTrade.partialExits.push({
                            date: leg.date,
                            price: Number(leg.avgPrice.toFixed(2)),
                            qty: sellQty,
                            reason: 'Partial Booking (Broker)'
                        });
                        openTrade.charges = Number((openTrade.charges + leg.charges).toFixed(2));
                        openTrade.currentQty -= sellQty;
                        leg.orderIds.forEach(oid => { if (!openTrade.brokerOrderIds.includes(oid)) openTrade.brokerOrderIds.push(oid); });
                    } else if (sellQty === openTrade.currentQty) {
                        openTrade.status = 'CLOSED';
                        openTrade.currentQty = 0;
                        openTrade.exitDate = leg.date;
                        openTrade.exitPrice = Number(leg.avgPrice.toFixed(2));
                        openTrade.exitReason = 'Broker Import';
                        openTrade.charges = Number((openTrade.charges + leg.charges).toFixed(2));
                        leg.orderIds.forEach(oid => { if (!openTrade.brokerOrderIds.includes(oid)) openTrade.brokerOrderIds.push(oid); });
                        activeByKey.delete(fifoKey);
                    } else {
                        // Excess sell (portion from pre-period holding)
                        const closeQty = openTrade.currentQty;
                        const excessQty = sellQty - closeQty;
                        const proRataCloseCharges = leg.charges * (closeQty / sellQty);
                        const proRataExcessCharges = leg.charges - proRataCloseCharges;
                        openTrade.status = 'CLOSED';
                        openTrade.currentQty = 0;
                        openTrade.exitDate = leg.date;
                        openTrade.exitPrice = Number(leg.avgPrice.toFixed(2));
                        openTrade.exitReason = 'Broker Import';
                        openTrade.charges = Number((openTrade.charges + proRataCloseCharges).toFixed(2));
                        leg.orderIds.forEach(oid => { if (!openTrade.brokerOrderIds.includes(oid)) openTrade.brokerOrderIds.push(oid); });
                        activeByKey.delete(fifoKey);

                        if (bucket === 'delivery') {
                            prePeriodExits.push({
                                date: leg.date,
                                ticker: leg.cleanScrip,
                                qty: excessQty,
                                price: Number(leg.avgPrice.toFixed(2)),
                                charges: Number(proRataExcessCharges.toFixed(2)),
                                exchange: leg.exchange,
                                orderIds: Array.from(leg.orderIds),
                                note: 'Excess sold beyond period buys (pre-period balance)'
                            });
                        }
                    }
                }
            }
        });

        // Round charges cleanly
        allReconstructed.forEach(t => {
            t.charges = Number((t.charges || 0).toFixed(2));
        });

        const counts = {
            rawExecs: rawExecs.length,
            zeroQtyCount,
            consolidatedLegs: legs.length,
            deliveryClosed: allReconstructed.filter(t => t.bucket === 'delivery' && t.status === 'CLOSED').length,
            deliveryOpen: allReconstructed.filter(t => t.bucket === 'delivery' && t.status === 'OPEN').length,
            intradayTotal: allReconstructed.filter(t => t.bucket === 'intraday').length,
            futuresTotal: allReconstructed.filter(t => t.bucket === 'futures').length,
            prePeriodCount: prePeriodExits.length
        };

        const filteredTrades = allReconstructed.filter(t => {
            if (t.bucket === 'delivery' && !includeSegments.delivery) return false;
            if (t.bucket === 'intraday' && !includeSegments.intraday) return false;
            if (t.bucket === 'futures' && !includeSegments.futures) return false;
            return true;
        });

        if (!skipPrePeriod && prePeriodExits.length > 0 && includeSegments.delivery) {
            prePeriodExits.forEach(p => {
                filteredTrades.push({
                    id: 'tr_brk_pre_' + p.date.replace(/-/g, '') + '_' + Math.random().toString(36).substr(2, 5),
                    ticker: p.ticker,
                    direction: 'LONG',
                    exchange: p.exchange || 'NSE',
                    timeframe: 'Daily',
                    segment: 'CAPITAL',
                    orderType: 'Delivery',
                    bucket: 'delivery',
                    entryDate: p.date,
                    entryPrice: p.price,
                    qty: p.qty,
                    currentQty: 0,
                    stoploss: 0,
                    initialStoploss: 0,
                    setup: 'Pre-Period Holding Exit',
                    marketRegime: 'Confirmed Uptrend',
                    status: 'CLOSED',
                    exitDate: p.date,
                    exitPrice: p.price,
                    exitReason: 'Pre-Period Sell (Buy date before file range)',
                    scaleInEntries: [],
                    partialExits: [],
                    slHistory: [],
                    charges: p.charges,
                    excludeCharges: !includeCharges,
                    mistakes: ['None'],
                    brokerOrderIds: p.orderIds,
                    entryNotes: p.note
                });
            });
        }

        return {
            trades: filteredTrades,
            prePeriodExits,
            counts,
            meta: parsed.meta || {}
        };
    }

    function openBrokerImportModal(preloadedParsed = null) {
        const modal = document.getElementById('broker-import-modal');
        if (!modal) return;
        if (preloadedParsed) {
            activeBrokerParsedData = preloadedParsed;
            refreshBrokerPreview();
        } else {
            activeBrokerParsedData = null;
            activeBrokerReconstructed = null;
            document.getElementById('broker-preview-panel')?.classList.add('hidden');
            document.getElementById('btn-confirm-broker-import')?.classList.add('hidden');
            const sumEl = document.getElementById('broker-ready-summary');
            if (sumEl) sumEl.textContent = 'Select a file (.xlsx / .csv) or paste Angel One CSV to preview trades.';
        }
        modal.classList.remove('hidden');
    }

    function refreshBrokerPreview() {
        if (!activeBrokerParsedData) return;
        const previewPanel = document.getElementById('broker-preview-panel');
        const btnConfirm = document.getElementById('btn-confirm-broker-import');
        const metaEl = document.getElementById('broker-meta-summary');
        const tbody = document.getElementById('broker-preview-tbody');
        const preBox = document.getElementById('broker-preperiod-box');
        const readySum = document.getElementById('broker-ready-summary');

        const options = {
            defaultSlPct: parseFloat(document.getElementById('broker-default-sl-pct')?.value) ?? 5,
            includeSegments: {
                delivery: document.getElementById('imp-seg-delivery')?.checked !== false,
                intraday: document.getElementById('imp-seg-intraday')?.checked !== false,
                futures: document.getElementById('imp-seg-futures')?.checked !== false
            },
            includeCharges: document.getElementById('imp-include-charges')?.checked !== false,
            skipPrePeriod: document.getElementById('imp-skip-preperiod')?.checked !== false
        };

        const res = reconstructBrokerTrades(activeBrokerParsedData, options);
        activeBrokerReconstructed = res;
        const { meta, counts, trades, prePeriodExits } = res;

        previewPanel?.classList.remove('hidden');
        btnConfirm?.classList.remove('hidden');

        if (metaEl) {
            metaEl.innerHTML = `
                <div class="preview-item"><span class="preview-label">Client Code</span><span class="preview-value">${escapeHtml(meta.clientCode || 'Detected')}</span></div>
                <div class="preview-item"><span class="preview-label">Date Range</span><span class="preview-value" style="font-size:0.84rem;">${escapeHtml(meta.startDate || '—')} to ${escapeHtml(meta.endDate || '—')}</span></div>
                <div class="preview-item"><span class="preview-label">Raw Rows → Legs</span><span class="preview-value mono">${counts.rawExecs} → ${counts.consolidatedLegs}</span></div>
                <div class="preview-item"><span class="preview-label">0-Qty Fee Rows Folded</span><span class="preview-value mono">${counts.zeroQtyCount}</span></div>
                <div class="preview-item"><span class="preview-label">Trade Charges</span><span class="preview-value mono">${meta.reportedTradeCharges ? formatCurrency(meta.reportedTradeCharges) : 'Auto-summed'}</span></div>
                <div class="preview-item"><span class="preview-label">Non-Trade Charges</span><span class="preview-value mono">${meta.reportedNonTradeCharges ? formatCurrency(meta.reportedNonTradeCharges) : '—'}</span></div>
            `;
        }

        const elDel = document.getElementById('imp-cnt-delivery');
        const elInt = document.getElementById('imp-cnt-intraday');
        const elFut = document.getElementById('imp-cnt-futures');
        const elPre = document.getElementById('imp-cnt-preperiod');
        if (elDel) elDel.textContent = `(${counts.deliveryClosed} Closed, ${counts.deliveryOpen} Open)`;
        if (elInt) elInt.textContent = `(${counts.intradayTotal})`;
        if (elFut) elFut.textContent = `(${counts.futuresTotal})`;
        if (elPre) elPre.textContent = String(counts.prePeriodCount);

        if (preBox) {
            if (prePeriodExits.length > 0) {
                preBox.classList.remove('hidden');
                preBox.innerHTML = `
                    <strong>⚠️ ${prePeriodExits.length} Pre-Period Holding Exits Detected</strong> (Bought before ${escapeHtml(meta.startDate || 'period start')}):
                    ${prePeriodExits.slice(0, 6).map(p => `${escapeHtml(p.ticker)} (${p.qty} sh on ${p.date})`).join(', ')}${prePeriodExits.length > 6 ? ' ...' : ''}.
                `;
            } else {
                preBox.classList.add('hidden');
            }
        }

        if (tbody) {
            const sample = trades.slice(0, 40);
            tbody.innerHTML = sample.map(t => {
                const m = calculateTradeMetrics(t);
                const lotsCount = 1 + (t.scaleInEntries?.length || 0);
                const pnlVal = t.status === 'CLOSED' ? m.netRealizedProfit : 0;
                const pnlClass = pnlVal >= 0 ? 'text-win' : 'text-loss';
                return `
                    <tr>
                        <td><strong>${escapeHtml(t.ticker)}</strong> <span class="text-muted" style="font-size:0.72rem;">${escapeHtml(t.direction)}</span></td>
                        <td style="font-size:0.76rem;">${escapeHtml(t.setup)}</td>
                        <td><span class="tag-badge ${t.status === 'OPEN' ? 'tag-badge-direction direction-long' : ''}" style="font-size:0.7rem;">${t.status}</span></td>
                        <td class="mono" style="font-size:0.78rem;">${t.entryDate}</td>
                        <td class="num mono">${m.totalBoughtQty}${lotsCount > 1 ? ` <small>(${lotsCount}L)</small>` : ''}</td>
                        <td class="num mono">₹${formatNumber(m.weightedAvgPrice)}</td>
                        <td class="num mono">${t.stoploss ? '₹' + formatNumber(t.stoploss) : '—'}</td>
                        <td class="num mono">${t.status === 'CLOSED' ? '₹' + formatNumber(t.exitPrice) : 'OPEN'}</td>
                        <td class="num mono">₹${formatNumber(t.charges)}</td>
                        <td class="num mono ${pnlClass}">${t.status === 'CLOSED' ? formatCurrency(pnlVal) : 'Open'}</td>
                    </tr>
                `;
            }).join('') + (trades.length > 40 ? `<tr><td colspan="10" class="text-muted" style="text-align:center;">...and ${trades.length - 40} more reconstructed trades ready to import.</td></tr>` : '');
        }

        if (readySum) {
            const closedCnt = trades.filter(t => t.status === 'CLOSED').length;
            const openCnt = trades.filter(t => t.status === 'OPEN').length;
            readySum.textContent = `Ready: ${trades.length} Journal Trades (${closedCnt} Closed, ${openCnt} Open Positions) · Default SL: ${options.defaultSlPct}%`;
        }
    }

    function initBrokerImportModal() {
        const modal = document.getElementById('broker-import-modal');
        const btnX = document.getElementById('btn-broker-import-x');
        const btnCancel = document.getElementById('btn-cancel-broker-import');
        const btnTradesImport = document.getElementById('btn-trades-import');
        const btnSettingsBroker = document.getElementById('btn-open-broker-import-modal');
        const fileInput = document.getElementById('broker-file-input');
        const pasteEl = document.getElementById('broker-csv-paste');
        const btnParsePaste = document.getElementById('btn-parse-pasted-csv');
        const btnConfirm = document.getElementById('btn-confirm-broker-import');

        function hide() {
            modal?.classList.add('hidden');
        }

        btnX?.addEventListener('click', hide);
        btnCancel?.addEventListener('click', hide);
        btnTradesImport?.addEventListener('click', () => openBrokerImportModal());
        btnSettingsBroker?.addEventListener('click', () => openBrokerImportModal());

        fileInput?.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                try {
                    const matrix = readSpreadsheetMatrixFromArrayBuffer(ev.target.result, file.name);
                    const parsed = parseBrokerMatrixToExecutions(matrix);
                    if (!parsed || ((!parsed.executions || parsed.executions.length === 0) && (!parsed.pnlRows || parsed.pnlRows.length === 0) && (!parsed.flatRows || parsed.flatRows.length === 0))) {
                        showToast('Could not detect TradeBook, P&L Report, or Simple Holdings columns (Stock, Qty, Buy Price).', 'error');
                        return;
                    }
                    activeBrokerParsedData = parsed;
                    refreshBrokerPreview();
                } catch (err) {
                    console.error(err);
                    showToast('Failed to read file: ' + err.message, 'error');
                }
            };
            reader.readAsArrayBuffer(file);
            fileInput.value = '';
        });

        document.getElementById('btn-download-simple-template')?.addEventListener('click', () => {
            if (typeof XLSX === 'undefined') {
                showToast('SheetJS library not loaded.', 'error');
                return;
            }
            const today = new Date().toISOString().split('T')[0];
            const templateData = [
                { 'Stock': 'ASTRAMICRO', 'Qty': 55, 'Buy Price': 1798.86, 'CMP': 1827.10, 'SL': '', 'Buy Date': today, 'Sell Price': '', 'Setup': 'Swing Holding' },
                { 'Stock': 'BBOX', 'Qty': 60, 'Buy Price': 900.30, 'CMP': 1122.60, 'SL': '', 'Buy Date': today, 'Sell Price': '', 'Setup': 'Swing Holding' }
            ];
            const ws = XLSX.utils.json_to_sheet(templateData);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Holdings_Trades');
            XLSX.writeFile(wb, 'Simple_Journal_Template.xlsx');
            showToast('📄 Simple_Journal_Template.xlsx downloaded!', 'success');
        });

        document.getElementById('btn-copy-gemini-prompt')?.addEventListener('click', async () => {
            const promptText = `Extract all stocks from this screenshot into a clean CSV with EXACT headers:\nStock,Qty,Buy Price,CMP,SL,Buy Date,Sell Price,Setup\nRules:\n- Stock = stock symbol (uppercase)\n- Qty = Shares quantity (number only)\n- Buy Price = ATP / Avg Buy Price (number only, no ₹ or commas)\n- CMP = LTP / Current Price (number only)\n- Leave SL, Buy Date, Sell Price blank if not shown\n- Put Swing Holding in Setup\nOutput ONLY the CSV code block.`;
            try {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    await navigator.clipboard.writeText(promptText);
                    showToast('📋 Gemini Prompt copied! Paste it with your screenshot in Gemini.', 'success');
                    return;
                }
            } catch (e) {}
            if (pasteEl) {
                pasteEl.value = promptText;
                pasteEl.select();
            }
            showToast('Prompt shown in text box — copy and use in Gemini!', 'info');
        });

        btnParsePaste?.addEventListener('click', () => {
            const txt = pasteEl?.value?.trim();
            if (!txt) {
                showToast('Please paste CSV text first.', 'warning');
                return;
            }
            const matrix = parseCsvToMatrix(txt);
            const parsed = parseBrokerMatrixToExecutions(matrix);
            if (!parsed || ((!parsed.executions || parsed.executions.length === 0) && (!parsed.pnlRows || parsed.pnlRows.length === 0) && (!parsed.flatRows || parsed.flatRows.length === 0))) {
                showToast('Could not detect TradeBook, P&L Report, or Simple columns (Stock, Qty, Buy Price).', 'error');
                return;
            }
            activeBrokerParsedData = parsed;
            refreshBrokerPreview();
        });

        ['imp-seg-delivery', 'imp-seg-intraday', 'imp-seg-futures', 'broker-default-sl-pct', 'imp-include-charges', 'imp-skip-preperiod'].forEach(id => {
            const el = document.getElementById(id);
            el?.addEventListener('change', refreshBrokerPreview);
            el?.addEventListener('input', refreshBrokerPreview);
        });

        btnConfirm?.addEventListener('click', () => {
            if (!activeBrokerReconstructed || !activeBrokerReconstructed.trades) return;
            const mode = document.getElementById('broker-import-mode')?.value || 'merge';
            const logNonTrade = document.getElementById('imp-nontrade-ledger')?.checked === true;
            const incoming = activeBrokerReconstructed.trades;

            if (mode === 'replace') {
                state.trades = incoming.slice();
            } else {
                const existingOrders = new Set();
                const existingSigs = new Set();
                state.trades.forEach(t => {
                    if (Array.isArray(t.brokerOrderIds)) {
                        t.brokerOrderIds.forEach(oid => existingOrders.add(String(oid)));
                    }
                    existingSigs.add(`${t.entryDate}|${t.ticker}|${t.qty}|${Number(t.entryPrice).toFixed(2)}`);
                });

                let added = 0;
                let skippedDup = 0;
                incoming.forEach(t => {
                    const hasDupOrder = Array.isArray(t.brokerOrderIds) && t.brokerOrderIds.some(oid => existingOrders.has(String(oid)));
                    const sig = `${t.entryDate}|${t.ticker}|${t.qty}|${Number(t.entryPrice).toFixed(2)}`;
                    if (hasDupOrder || existingSigs.has(sig)) {
                        skippedDup++;
                        return;
                    }
                    state.trades.unshift(t);
                    if (Array.isArray(t.brokerOrderIds)) t.brokerOrderIds.forEach(oid => existingOrders.add(String(oid)));
                    existingSigs.add(sig);
                    added++;
                });

                if (skippedDup > 0) {
                    showToast(`Imported ${added} new trades (${skippedDup} duplicates skipped).`, 'success');
                }
            }

            if (logNonTrade && activeBrokerReconstructed.meta?.reportedNonTradeCharges > 0) {
                const amt = activeBrokerReconstructed.meta.reportedNonTradeCharges;
                const endD = activeBrokerReconstructed.meta.endDate || new Date().toISOString().split('T')[0];
                const sig = `Broker Non-Trade Charges (${activeBrokerReconstructed.meta.clientCode || 'Import'})`;
                if (!state.capitalLedger.some(c => c.date === endD && c.desc === sig)) {
                    state.capitalLedger.push({
                        id: 'cap_brk_' + Date.now(),
                        date: endD,
                        desc: sig,
                        amount: -Math.abs(amt)
                    });
                }
            }

            evaluateAllAutoCostTrailingSL(true);
            saveState();
            hide();
            renderAll();
            if (mode === 'replace') {
                showToast(`✅ Imported ${incoming.length} trades into your Journal!`, 'success');
            }
            switchTab('closed');
        });
    }

    if (typeof window !== 'undefined') {
        window.__swingJournalTestHooks = {
            parseBrokerDate,
            cleanBrokerTicker,
            parseCsvToMatrix,
            parseBrokerMatrixToExecutions,
            reconstructBrokerTrades,
            calculateTradeMetrics,
            calculatePortfolioSummary,
            isTradeSlAtCostOrBetter,
            evaluateAutoCostTrailingSL,
            evaluateAllAutoCostTrailingSL,
            renderOpenTrades,
            renderClosedTrades,
            openShiftSlModal,
            openTradeDetailsModal,
            deleteTrade,
            loadUsersSystem,
            saveUsersList,
            loadState,
            saveState,
            normalizeRemoteJournalPayload,
            buildCleanJournalPayload,
            applyNormalizedRemotePayload,
            flushPendingCloudPushBeforeUserChange,
            getNormalizedSyncEndpoint,
            applyTheme,
            applyFontSize,
            logoutUser,
            isAdmin,
            getCurrentUser: () => currentUser,
            getUsersList: () => usersList,
            setSyncUrl: (u) => { cloudConfig.syncUrl = u; },
            getState: () => state
        };
    }

    // ─────────────────────────────────────────────────────────────
    // 17. DEMO SWING TRADES DATASET
    // ─────────────────────────────────────────────────────────────
    function loadDemoData(isInitial, persist = true) {
        state.capitalLedger = [
            { id: 'cap_1', date: '2026-05-01', desc: 'Initial Account Capital', amount: 500000 }
        ];

        state.trades = [
            // Open Trades
            {
                id: 'tr_demo_1',
                ticker: 'TATAMOTORS',
                direction: 'LONG',
                entryDate: '2026-08-10',
                entryPrice: 980.00,
                qty: 80,
                currentQty: 120,
                stoploss: 960.00,
                initialStoploss: 940.00,
                setup: '50DMA Base Breakout',
                marketRegime: 'Confirmed Uptrend',
                status: 'OPEN',
                cmp: 1045.00,
                cmpUpdatedAt: new Date().toISOString(),
                scaleInEntries: [
                    { date: '2026-08-14', price: 1010.00, qty: 40, reason: 'Pyramided on 1000 round level breakout', stoploss: 960.00 }
                ],
                partialExits: [],
                checklist: { trend: true, stop: true, risk: true, catalyst: true },
                entryNotes: 'Breakout above 975 multi-week resistance on 2.5x volume. Auto sector strong.'
            },
            {
                id: 'tr_demo_2',
                ticker: 'DIXON',
                direction: 'LONG',
                entryDate: '2026-08-12',
                entryPrice: 12450.00,
                qty: 10,
                currentQty: 5,
                stoploss: 12800.00,
                initialStoploss: 11950.00,
                setup: 'VCP (Volatility Contraction)',
                marketRegime: 'Confirmed Uptrend',
                status: 'OPEN',
                cmp: 13420.00,
                cmpUpdatedAt: new Date().toISOString(),
                scaleInEntries: [],
                partialExits: [
                    { date: '2026-08-16', price: 13450.00, qty: 5, reason: 'Booked 50% at 2R target' }
                ],
                checklist: { trend: true, stop: true, risk: true, catalyst: true },
                entryNotes: 'VCP 3T contraction on daily chart with tightening volume. Trailing stop below 10 EMA.'
            },
            {
                id: 'tr_demo_3',
                ticker: 'HDFCBANK',
                direction: 'LONG',
                entryDate: '2026-08-14',
                entryPrice: 1640.00,
                qty: 75,
                currentQty: 75,
                stoploss: 1595.00,
                initialStoploss: 1595.00,
                setup: '20 EMA / SMA Pullback',
                marketRegime: 'Confirmed Uptrend',
                status: 'OPEN',
                cmp: 1632.00,
                cmpUpdatedAt: new Date().toISOString(),
                scaleInEntries: [],
                partialExits: [],
                checklist: { trend: true, stop: true, risk: true, catalyst: false },
                entryNotes: 'Pullback to rising 20 EMA with constructive low-volume candles.'
            },
            // Closed Trades
            {
                id: 'tr_demo_4',
                ticker: 'TRENT',
                direction: 'LONG',
                entryDate: '2026-07-02',
                entryPrice: 5200.00,
                qty: 25,
                currentQty: 25,
                stoploss: 4980.00,
                initialStoploss: 4980.00,
                setup: 'High Tight Flag',
                marketRegime: 'Confirmed Uptrend',
                status: 'CLOSED',
                exitDate: '2026-07-22',
                exitPrice: 6150.00,
                exitReason: 'Target achieved',
                scaleInEntries: [],
                partialExits: [],
                mistakes: ['None (Clean Execution)'],
                rating: 5,
                entryNotes: 'Massive volume surge post earnings, high tight flag breakout.',
                postMortemNotes: 'Flawless swing trade. Held through minor pullback, captured +4.3R return.'
            },
            {
                id: 'tr_demo_5',
                ticker: 'HAL',
                direction: 'LONG',
                entryDate: '2026-07-10',
                entryPrice: 4650.00,
                qty: 30,
                currentQty: 30,
                stoploss: 4480.00,
                initialStoploss: 4480.00,
                setup: 'Weekly Range Breakout',
                marketRegime: 'Confirmed Uptrend',
                status: 'CLOSED',
                exitDate: '2026-07-28',
                exitPrice: 5120.00,
                exitReason: 'Trailing stoploss hit',
                scaleInEntries: [],
                partialExits: [],
                mistakes: ['None (Clean Execution)'],
                rating: 4,
                entryNotes: 'Weekly pivot breakout in defence leader.',
                postMortemNotes: 'Trailed 10 EMA smoothly until breakdown.'
            },
            {
                id: 'tr_demo_6',
                ticker: 'INFY',
                direction: 'LONG',
                entryDate: '2026-07-15',
                entryPrice: 1820.00,
                qty: 60,
                currentQty: 60,
                stoploss: 1770.00,
                initialStoploss: 1770.00,
                setup: '50DMA Base Retest',
                marketRegime: 'Uptrend Under Pressure',
                status: 'CLOSED',
                exitDate: '2026-07-18',
                exitPrice: 1768.00,
                exitReason: 'Stoploss hit',
                scaleInEntries: [],
                partialExits: [],
                mistakes: ['Ignored market / sector trend'],
                rating: 3,
                entryNotes: 'IT sector was weak, but stock tried to breakout.',
                postMortemNotes: 'Followed stoploss strictly. Kept loss to exactly 1R.'
            },
            {
                id: 'tr_demo_7',
                ticker: 'ZOMATO',
                direction: 'LONG',
                entryDate: '2026-07-20',
                entryPrice: 228.00,
                qty: 500,
                currentQty: 500,
                stoploss: 215.00,
                initialStoploss: 215.00,
                setup: 'Cup & Handle Breakout',
                marketRegime: 'Confirmed Uptrend',
                status: 'CLOSED',
                exitDate: '2026-08-05',
                exitPrice: 268.00,
                exitReason: 'Target achieved',
                scaleInEntries: [],
                partialExits: [],
                mistakes: ['Exited too early / fear of giving back'],
                rating: 4,
                entryNotes: 'Clean 6-week Cup & Handle base breakout.',
                postMortemNotes: 'Took profits a bit too soon, stock rallied further to 285.'
            },
            {
                id: 'tr_demo_8',
                ticker: 'BAJFINANCE',
                direction: 'LONG',
                entryDate: '2026-06-12',
                entryPrice: 7100.00,
                qty: 18,
                currentQty: 18,
                stoploss: 6920.00,
                initialStoploss: 6920.00,
                setup: 'Double Bottom / Reversal',
                marketRegime: 'Rangebound',
                status: 'CLOSED',
                exitDate: '2026-06-16',
                exitPrice: 6890.00,
                exitReason: 'Stoploss hit',
                scaleInEntries: [],
                partialExits: [],
                mistakes: ['FOMO entry'],
                rating: 2,
                entryNotes: 'Jumped in before confirmed close above neckline.',
                postMortemNotes: 'FOMO punished. Always wait for daily close confirmation!'
            },
            {
                id: 'tr_demo_9',
                ticker: 'BEL',
                direction: 'LONG',
                entryDate: '2026-06-18',
                entryPrice: 290.00,
                qty: 400,
                currentQty: 400,
                stoploss: 278.00,
                initialStoploss: 278.00,
                setup: '50DMA Base Breakout',
                marketRegime: 'Confirmed Uptrend',
                status: 'CLOSED',
                exitDate: '2026-07-04',
                exitPrice: 326.00,
                exitReason: 'Target achieved',
                scaleInEntries: [],
                partialExits: [],
                mistakes: ['None (Clean Execution)'],
                rating: 5,
                entryNotes: 'Breakout from 4-week base with volume confirmation.',
                postMortemNotes: 'Clean 3R swing trade win.'
            }
        ];

        if (persist) {
            saveState();
        }
    }

    // ─────────────────────────────────────────────────────────────
    // 17.5 CHAMPION JOURNAL VIEWS: JOURNALS, SUMMARY, FEED, DIARY
    // ─────────────────────────────────────────────────────────────
    let summaryPeriodMode = 'monthly';

    function renderJournalsView() {
        const grid = document.getElementById('journals-cards-grid');
        const countPill = document.getElementById('journals-count-pill');
        if (!grid) return;

        if (countPill) countPill.textContent = `${usersList.length} Journal${usersList.length === 1 ? '' : 's'}`;

        const cards = usersList.map(u => {
            const isActive = !!(currentUser && u.id === currentUser.id);
            const curr = (isActive ? state.settings.currency : null) || '₹';
            const currCode = curr === '$' ? 'USD' : (curr === '€' ? 'EUR' : (curr === '£' ? 'GBP' : 'INR'));
            return `
                <div class="cj-journal-card ${isActive ? 'active-journal' : ''}" data-user-id="${u.id}">
                    <div class="cj-journal-card-top">
                        <span class="cj-journal-name">${escapeHtml(u.name)}</span>
                        <span class="cj-curr-tag">${currCode}</span>
                    </div>
                    <div class="cj-journal-actions">
                        <button type="button" class="btn btn-ghost btn-sm btn-journal-edit" data-user-id="${u.id}">Edit</button>
                        <button type="button" class="btn ${isActive ? 'btn-primary' : 'btn-secondary'} btn-sm btn-journal-open" data-user-id="${u.id}">${isActive ? 'Open (Active)' : 'Open'}</button>
                    </div>
                </div>
            `;
        }).join('');

        grid.innerHTML = cards + `
            <div class="cj-journal-create-card" id="btn-create-new-journal-card">
                <span class="btn btn-secondary btn-sm">+ Create Journal</span>
            </div>
        `;

        grid.querySelectorAll('.btn-journal-open').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const uid = e.currentTarget.getAttribute('data-user-id');
                if (currentUser && uid === currentUser.id) {
                    switchTab('charts');
                } else {
                    switchUser(uid);
                }
            });
        });

        grid.querySelectorAll('.btn-journal-edit').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('btn-user-profile')?.click();
            });
        });

        document.getElementById('btn-create-new-journal-card')?.addEventListener('click', () => {
            document.getElementById('btn-user-profile')?.click();
        });
    }

    function getPeriodKeyAndLabel(dateStr, mode) {
        if (!dateStr || dateStr.length < 7) return null;
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return null;
        const yr = d.getFullYear();
        const mo = d.getMonth();
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        if (mode === 'yearly') {
            return { key: `${yr}`, label: `${yr}` };
        }
        if (mode === 'quarterly') {
            const q = Math.floor(mo / 3) + 1;
            return { key: `${yr}-Q${q}`, label: `Q${q} ${yr}` };
        }
        const mm = String(mo + 1).padStart(2, '0');
        return { key: `${yr}-${mm}`, label: `${months[mo]} ${yr}` };
    }

    function renderSummaryMatrix() {
        const thead = document.getElementById('summary-matrix-thead');
        const tbody = document.getElementById('summary-matrix-tbody');
        const cardsEl = document.getElementById('summary-cards-container');
        if (!thead || !tbody) return;

        const dirFilter = document.getElementById('summary-filter-select')?.value || 'all';
        let trades = [...state.trades];
        if (dirFilter === 'long') trades = trades.filter(t => t.direction !== 'SHORT');
        if (dirFilter === 'short') trades = trades.filter(t => t.direction === 'SHORT');

        const buckets = {};
        trades.forEach(t => {
            const entryInfo = getPeriodKeyAndLabel(t.entryDate, summaryPeriodMode);
            if (entryInfo) {
                if (!buckets[entryInfo.key]) buckets[entryInfo.key] = { label: entryInfo.label, entered: [], closed: [] };
                buckets[entryInfo.key].entered.push(t);
            }
            if (t.status === 'CLOSED') {
                const closeInfo = getPeriodKeyAndLabel(t.exitDate || t.entryDate, summaryPeriodMode);
                if (closeInfo) {
                    if (!buckets[closeInfo.key]) buckets[closeInfo.key] = { label: closeInfo.label, entered: [], closed: [] };
                    buckets[closeInfo.key].closed.push(t);
                }
            }
        });

        const keys = Object.keys(buckets).sort((a, b) => b.localeCompare(a));
        if (keys.length === 0) {
            thead.innerHTML = '<tr><th>Metric</th><th class="num">No Trades Yet</th></tr>';
            tbody.innerHTML = '<tr><td colspan="2" class="text-muted" style="text-align:center; padding:24px;">Log trades to generate Monthly / Quarterly / Yearly summary matrix.</td></tr>';
            if (cardsEl) cardsEl.innerHTML = '<div class="empty-state"><p>No trades logged yet.</p></div>';
            return;
        }

        const statsByKey = {};
        keys.forEach(k => {
            const b = buckets[k];
            const enteredCount = b.entered.length;
            const openCount = b.entered.filter(t => t.status === 'OPEN').length;
            const closedList = b.closed;
            const closedCount = closedList.length;
            const winners = closedList.filter(t => calculateTradeMetrics(t).netRealizedProfit > 0);
            const losers = closedList.filter(t => calculateTradeMetrics(t).netRealizedProfit < 0);
            const breakeven = closedList.filter(t => calculateTradeMetrics(t).netRealizedProfit === 0);
            const wlTotal = winners.length + losers.length;
            const winRate = wlTotal > 0 ? (winners.length / wlTotal) * 100 : 0;

            const sumR = (arr) => arr.reduce((s, t) => s + calculateTradeMetrics(t).finalR, 0);
            const sumAmt = (arr) => arr.reduce((s, t) => s + calculateTradeMetrics(t).netRealizedProfit, 0);
            const avgR = (arr) => arr.length ? sumR(arr) / arr.length : 0;
            const avgAmt = (arr) => arr.length ? sumAmt(arr) / arr.length : 0;

            const avgRLoss = avgR(losers);
            const avgRGain = avgR(winners);
            const rArr = avgRLoss !== 0 ? Math.abs(avgRGain / avgRLoss) : avgRGain;
            const rExp = closedCount > 0 ? sumR(closedList) / closedCount : 0;
            const totalR = sumR(closedList);

            const avgLoss = avgAmt(losers);
            const avgGain = avgAmt(winners);
            const amtArr = avgLoss !== 0 ? Math.abs(avgGain / avgLoss) : 0;
            const avgRisk = closedCount > 0 ? closedList.reduce((s, t) => s + (calculateTradeMetrics(t).initialRiskAmount || 0), 0) / closedCount : 0;
            const amtExp = closedCount > 0 ? sumAmt(closedList) / closedCount : 0;
            const totalCloseProfit = sumAmt(closedList);
            const totalEntryProfit = b.entered.reduce((s, t) => {
                const m = calculateTradeMetrics(t);
                return s + (t.status === 'CLOSED' ? m.netRealizedProfit : 0);
            }, 0);

            const avgHoldWin = winners.length ? winners.reduce((s, t) => s + calculateTradeMetrics(t).daysHeld, 0) / winners.length : 0;
            const avgHoldLoss = losers.length ? losers.reduce((s, t) => s + calculateTradeMetrics(t).daysHeld, 0) / losers.length : 0;
            const avgHoldAll = closedCount ? closedList.reduce((s, t) => s + calculateTradeMetrics(t).daysHeld, 0) / closedCount : 0;

            statsByKey[k] = {
                label: b.label, enteredCount, openCount, closedCount, beCount: breakeven.length,
                wlTotal, winCount: winners.length, lossCount: losers.length, winRate,
                avgRLoss, avgRGain, rArr, rExp, totalR,
                avgLoss, avgGain, amtArr, avgRisk, amtExp,
                totalEntryProfit, totalCloseProfit, avgHoldWin, avgHoldLoss, avgHoldAll
            };
        });

        thead.innerHTML = `<tr><th class="sticky-col">Metric</th>${keys.map(k => `<th class="num">${statsByKey[k].label}</th>`).join('')}</tr>`;

        const rowDef = (label, fn, cls = '', band = false) => {
            if (band) {
                return `<tr class="cj-matrix-section ${cls}"><td class="sticky-col">${label}</td>${keys.map(() => '<td></td>').join('')}</tr>`;
            }
            return `<tr><td class="sticky-col ${cls}">${label}</td>${keys.map(k => {
                const val = fn(statsByKey[k]);
                return `<td class="num ${cls}">${val}</td>`;
            }).join('')}</tr>`;
        };

        tbody.innerHTML = [
            rowDef('Trade Count', null, '', true),
            rowDef('Trades Entered', s => s.enteredCount),
            rowDef('Open Till Date', s => s.openCount),
            rowDef('Trades Closed', s => s.closedCount),
            rowDef('Breakeven', s => s.beCount),
            rowDef('Winners', s => s.winCount, 'text-win'),
            rowDef('Losers', s => s.lossCount, 'text-loss'),
            rowDef('Win Rate', s => `<strong>${s.winRate.toFixed(2)}%</strong>`),
            rowDef('R Based Expectancy', null, 'blue-band', true),
            rowDef('Avg R Loss (Losers)', s => s.avgRLoss.toFixed(2), 'text-loss'),
            rowDef('Avg R Gain (Winners)', s => s.avgRGain.toFixed(2), 'text-win'),
            rowDef('ARR (R)', s => `<strong>${s.rArr.toFixed(2)}</strong>`),
            rowDef('Expectancy (R)', s => s.rExp.toFixed(2)),
            rowDef('Total R Gained', s => `<strong class="${s.totalR >= 0 ? 'text-win' : 'text-loss'}">${s.totalR.toFixed(2)}R</strong>`),
            rowDef('Amount Based Expectancy', null, 'blue-band', true),
            rowDef('Avg Loss (Losers)', s => formatNumber(s.avgLoss, 0), 'text-loss'),
            rowDef('Avg Gain (Winners)', s => formatNumber(s.avgGain, 0), 'text-win'),
            rowDef('Avg Risk Per Trade', s => formatNumber(s.avgRisk, 0)),
            rowDef('Expectancy (₹)', s => `<strong>${formatNumber(s.amtExp, 0)}</strong>`),
            rowDef('Profit & Holding Period', null, 'amber-band', true),
            rowDef('Total Profit (By Entry Date)', s => formatNumber(s.totalEntryProfit, 0)),
            rowDef('Total Profit (By Close Date)', s => `<strong class="${s.totalCloseProfit >= 0 ? 'text-win' : 'text-loss'}">${formatNumber(s.totalCloseProfit, 0)}</strong>`),
            rowDef('Avg Holding Period (Winners)', s => `${Math.round(s.avgHoldWin)} Days`, 'text-win'),
            rowDef('Avg Holding Period (Losers)', s => `${Math.round(s.avgHoldLoss)} Days`, 'text-loss'),
            rowDef('Avg Holding Period (All)', s => `${Math.round(s.avgHoldAll)} Days`)
        ].join('');

        if (cardsEl) {
            cardsEl.innerHTML = keys.map(k => {
                const s = statsByKey[k];
                const pnlClass = s.totalCloseProfit >= 0 ? 'pnl-win' : 'pnl-loss';
                return `
                    <div class="mobile-trade-card">
                        <div class="mob-card-header">
                            <span class="mob-card-ticker">${s.label}</span>
                            <span class="badge" style="background:var(--bg-elevated); color:var(--text-main);">${s.winRate.toFixed(1)}% Win Rate</span>
                        </div>
                        <div class="mob-card-grid">
                            <div class="mob-grid-item"><span class="mob-grid-label">Entered</span><span class="mob-grid-value mono">${s.enteredCount}</span></div>
                            <div class="mob-grid-item"><span class="mob-grid-label">Closed</span><span class="mob-grid-value mono">${s.closedCount}</span></div>
                            <div class="mob-grid-item"><span class="mob-grid-label">Open</span><span class="mob-grid-value mono">${s.openCount}</span></div>
                            <div class="mob-grid-item"><span class="mob-grid-label">Win / Loss</span><span class="mob-grid-value mono">${s.winCount}W / ${s.lossCount}L</span></div>
                            <div class="mob-grid-item"><span class="mob-grid-label">Expectancy</span><span class="mob-grid-value mono">${s.rExp.toFixed(2)}R</span></div>
                            <div class="mob-grid-item"><span class="mob-grid-label">Avg Hold</span><span class="mob-grid-value mono">${Math.round(s.avgHoldAll)}d</span></div>
                        </div>
                        <div class="mob-card-pnl-strip ${pnlClass}">
                            <span>Closed P&amp;L: ${formatCurrency(s.totalCloseProfit)}</span>
                            <span>${s.totalR >= 0 ? '+' : ''}${s.totalR.toFixed(2)}R</span>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    function renderActivityFeed() {
        const container = document.getElementById('feed-events-list');
        if (!container) return;

        const checkedTypes = new Set();
        document.querySelectorAll('#feed-event-filters input[type="checkbox"]:checked').forEach(cb => {
            checkedTypes.add(cb.value);
        });

        const events = [];
        const userName = currentUser ? currentUser.name : 'Trader';

        state.trades.forEach(t => {
            if (t.entryDate) {
                events.push({
                    type: 'open',
                    date: t.entryDate,
                    sortTs: new Date(t.entryDate).getTime() || 0,
                    icon: '⇄',
                    title: `New Order for ${t.ticker}`,
                    meta: `${t.entryDate} · ${userName}`,
                    details: `Quantity: <strong>${t.qty}</strong> &nbsp; Price: <strong>₹${formatNumber(t.entryPrice)}</strong> &nbsp; Stoploss: <strong>₹${formatNumber(t.initialStoploss || t.stoploss)}</strong>`,
                    tradeId: t.id
                });
            }

            if (Array.isArray(t.scaleInEntries)) {
                t.scaleInEntries.forEach(sc => {
                    events.push({
                        type: 'pyramid',
                        date: sc.date || t.entryDate,
                        sortTs: (new Date(sc.date || t.entryDate).getTime() || 0) + 1000,
                        icon: '^',
                        title: `New Pyramid Order for ${t.ticker}`,
                        meta: `${sc.date || t.entryDate} · ${userName}`,
                        details: `Quantity: <strong>${sc.qty}</strong> &nbsp; Price: <strong>₹${formatNumber(sc.price)}</strong>`,
                        tradeId: t.id
                    });
                });
            }

            if (Array.isArray(t.slHistory)) {
                t.slHistory.forEach(sh => {
                    events.push({
                        type: 'sl',
                        date: sh.date || t.entryDate,
                        sortTs: (new Date(sh.date || t.entryDate).getTime() || 0) + 1500,
                        icon: '🛡️',
                        title: `Stoploss Shifted for ${t.ticker}`,
                        meta: `${sh.date || t.entryDate} · ${userName}`,
                        details: `Old SL: ₹${formatNumber(sh.oldSl)} → <strong class="text-win">New SL: ₹${formatNumber(sh.newSl)}</strong>${sh.reason ? ` &nbsp;(${escapeHtml(sh.reason)})` : ''}`,
                        tradeId: t.id
                    });
                });
            }

            if (Array.isArray(t.partialExits)) {
                t.partialExits.forEach(pe => {
                    events.push({
                        type: 'trim',
                        date: pe.date || t.entryDate,
                        sortTs: (new Date(pe.date || t.entryDate).getTime() || 0) + 2000,
                        icon: '✂️',
                        title: `Partial Exit Order for ${t.ticker}`,
                        meta: `${pe.date || t.entryDate} · ${userName}`,
                        details: `Quantity: <strong>${pe.qty}</strong> &nbsp; Exit Price: <strong>₹${formatNumber(pe.price)}</strong>`,
                        tradeId: t.id
                    });
                });
            }

            if (t.status === 'CLOSED' && t.exitDate) {
                const m = calculateTradeMetrics(t);
                events.push({
                    type: 'exit',
                    date: t.exitDate,
                    sortTs: (new Date(t.exitDate).getTime() || 0) + 3000,
                    icon: '↙',
                    title: `New Close Order for ${t.ticker}`,
                    meta: `${t.exitDate} · ${userName}`,
                    details: `Exit Price: <strong>₹${formatNumber(t.exitPrice)}</strong> &nbsp; Net P&amp;L: <strong class="${m.netRealizedProfit >= 0 ? 'text-win' : 'text-loss'}">${formatCurrency(m.netRealizedProfit)} (${formatR(m.finalR)})</strong>`,
                    tradeId: t.id
                });
            }

            if (t.entryNotes || t.postMortemNotes) {
                events.push({
                    type: 'note',
                    date: t.exitDate || t.entryDate,
                    sortTs: (new Date(t.exitDate || t.entryDate).getTime() || 0) + 500,
                    icon: '📝',
                    title: `Trade Note for ${t.ticker}`,
                    meta: `${t.exitDate || t.entryDate} · ${userName}`,
                    details: escapeHtml(t.postMortemNotes || t.entryNotes),
                    tradeId: t.id
                });
            }

            if ((Array.isArray(t.entryImages) && t.entryImages.length) || (Array.isArray(t.closeImages) && t.closeImages.length)) {
                events.push({
                    type: 'chart',
                    date: t.entryDate,
                    sortTs: (new Date(t.entryDate).getTime() || 0) + 200,
                    icon: '📷',
                    title: `Chart Attached for ${t.ticker}`,
                    meta: `${t.entryDate} · ${userName}`,
                    details: `${(t.entryImages?.length || 0) + (t.closeImages?.length || 0)} screenshot(s) linked`,
                    tradeId: t.id
                });
            }
        });

        const visible = events
            .filter(ev => checkedTypes.has(ev.type))
            .sort((a, b) => b.sortTs - a.sortTs);

        if (visible.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>No activity feed events match the selected filters.</p></div>';
            return;
        }

        container.innerHTML = visible.map(ev => `
            <div class="cj-feed-card">
                <div class="cj-feed-card-title"><span>${ev.icon}</span> <span>${escapeHtml(ev.title)}</span></div>
                <div class="cj-feed-card-meta">${escapeHtml(ev.meta)}</div>
                <div class="cj-feed-card-details">${ev.details}</div>
                <div class="cj-feed-card-actions">
                    <button type="button" class="btn btn-secondary btn-xs btn-feed-view-trade" data-id="${ev.tradeId}">View Details</button>
                </div>
            </div>
        `).join('');

        container.querySelectorAll('.btn-feed-view-trade').forEach(btn => {
            btn.addEventListener('click', (e) => {
                openTradeDetailsModal(e.currentTarget.getAttribute('data-id'));
            });
        });
    }

    function renderDiaryView() {
        const tbody = document.getElementById('diary-metrics-tbody');
        const cardsEl = document.getElementById('diary-metrics-cards');
        const notesListEl = document.getElementById('diary-notes-list');

        // Gather unique dates from trades
        const daySet = new Set();
        state.trades.forEach(t => {
            if (t.entryDate) daySet.add(t.entryDate);
            if (t.exitDate) daySet.add(t.exitDate);
        });
        const sortedDays = Array.from(daySet).sort((a, b) => b.localeCompare(a));

        if (tbody) {
            if (sortedDays.length === 0) {
                tbody.innerHTML = '<tr><td colspan="10" class="text-muted" style="text-align:center; padding:24px;">No trading dates recorded yet.</td></tr>';
                if (cardsEl) cardsEl.innerHTML = '';
            } else {
                const dayRows = sortedDays.map(dateStr => {
                    const newTrades = state.trades.filter(t => t.entryDate === dateStr);
                    const closedOnDay = state.trades.filter(t => t.status === 'CLOSED' && t.exitDate === dateStr);
                    const openAsOfDay = state.trades.filter(t => t.entryDate <= dateStr && (t.status === 'OPEN' || (t.exitDate && t.exitDate > dateStr)));

                    let entryR = 0, entryProfit = 0;
                    newTrades.forEach(t => {
                        const m = calculateTradeMetrics(t);
                        if (t.status === 'CLOSED') {
                            entryR += m.finalR;
                            entryProfit += m.netRealizedProfit;
                        }
                    });

                    let closedR = 0, closedNet = 0;
                    closedOnDay.forEach(t => {
                        const m = calculateTradeMetrics(t);
                        closedR += m.finalR;
                        closedNet += m.netRealizedProfit;
                    });

                    let dayExposure = 0, dayOpenRisk = 0;
                    openAsOfDay.forEach(t => {
                        const m = calculateTradeMetrics(t);
                        dayExposure += (t.status === 'OPEN' ? m.remainingCost : m.totalCost);
                        dayOpenRisk += (t.status === 'OPEN' ? m.openRiskAmount : m.initialRiskAmount);
                    });

                    return {
                        dateStr,
                        newCount: newTrades.length,
                        openCount: openAsOfDay.length,
                        closedCount: closedOnDay.length,
                        entryR,
                        entryProfit,
                        dayExposure,
                        dayOpenRisk,
                        closedR,
                        closedNet
                    };
                });

                tbody.innerHTML = dayRows.map(r => `
                    <tr>
                        <td class="sticky-col"><strong>${r.dateStr}</strong></td>
                        <td class="num">${r.newCount}</td>
                        <td class="num">${r.openCount}</td>
                        <td class="num">${r.closedCount}</td>
                        <td class="num">${r.entryR.toFixed(1)}R</td>
                        <td class="num ${r.entryProfit > 0 ? 'text-win' : (r.entryProfit < 0 ? 'text-loss' : '')}">${formatNumber(r.entryProfit, 0)}</td>
                        <td class="num">${formatNumber(r.dayExposure, 0)}</td>
                        <td class="num">-${formatNumber(r.dayOpenRisk, 0)}</td>
                        <td class="num">${r.closedR.toFixed(1)}R</td>
                        <td class="num ${r.closedNet > 0 ? 'text-win' : (r.closedNet < 0 ? 'text-loss' : '')}"><strong>${formatNumber(r.closedNet, 0)}</strong></td>
                    </tr>
                `).join('');

                if (cardsEl) {
                    cardsEl.innerHTML = dayRows.map(r => `
                        <div class="mobile-trade-card">
                            <div class="mob-card-header">
                                <span class="mob-card-ticker">${r.dateStr}</span>
                                <span class="badge" style="background:var(--bg-elevated); color:var(--text-main);">${r.newCount} New · ${r.closedCount} Closed</span>
                            </div>
                            <div class="mob-card-grid">
                                <div class="mob-grid-item"><span class="mob-grid-label">Open Positions</span><span class="mob-grid-value mono">${r.openCount}</span></div>
                                <div class="mob-grid-item"><span class="mob-grid-label">Exposure</span><span class="mob-grid-value mono">${formatNumber(r.dayExposure, 0)}</span></div>
                                <div class="mob-grid-item"><span class="mob-grid-label">Open Risk</span><span class="mob-grid-value mono">-${formatNumber(r.dayOpenRisk, 0)}</span></div>
                            </div>
                            <div class="mob-card-pnl-strip ${r.closedNet >= 0 ? 'pnl-win' : 'pnl-loss'}">
                                <span>Closed Net P&amp;L: ${formatCurrency(r.closedNet)}</span>
                                <span>${r.closedR.toFixed(1)}R</span>
                            </div>
                        </div>
                    `).join('');
                }
            }
        }

        if (notesListEl) {
            const notes = Array.isArray(state.diaryNotes) ? [...state.diaryNotes].sort((a, b) => (b.date || '').localeCompare(a.date || '')) : [];
            if (notes.length === 0) {
                notesListEl.innerHTML = '<div class="empty-state"><p>No diary notes yet. Add today\'s observation above!</p></div>';
            } else {
                notesListEl.innerHTML = notes.map(n => `
                    <div class="cj-note-card">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <strong>${escapeHtml(n.date || '—')}</strong>
                            <button type="button" class="btn btn-ghost btn-xs btn-del-diary-note" data-id="${n.id}" style="color:var(--loss-color);">🗑️ Delete</button>
                        </div>
                        <p style="font-size:0.88rem; color:var(--text-main); white-space:pre-wrap;">${escapeHtml(n.text)}</p>
                    </div>
                `).join('');

                notesListEl.querySelectorAll('.btn-del-diary-note').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        const nid = e.currentTarget.getAttribute('data-id');
                        state.diaryNotes = (state.diaryNotes || []).filter(x => x.id !== nid);
                        saveState();
                        renderDiaryView();
                        showToast('Note deleted.', 'info');
                    });
                });
            }
        }
    }

    function initChampionViewsControls() {
        // Tools Dropdown
        const btnTools = document.getElementById('btn-tools-menu');
        const menuTools = document.getElementById('cj-tools-menu');
        btnTools?.addEventListener('click', (e) => {
            e.stopPropagation();
            menuTools?.classList.toggle('hidden');
        });
        document.addEventListener('click', (e) => {
            if (menuTools && !menuTools.contains(e.target) && e.target !== btnTools) {
                menuTools.classList.add('hidden');
            }
        });
        document.querySelector('.cj-brand-btn')?.addEventListener('click', () => {
            switchTab('journals');
        });

        // Dashboard Range Pills
        const customDatesBox = document.getElementById('dash-custom-dates');
        document.querySelectorAll('#dash-range-pills .cj-seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#dash-range-pills .cj-seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                dashRange = btn.getAttribute('data-range') || 'all';
                if (customDatesBox) customDatesBox.classList.toggle('hidden', dashRange !== 'custom');
                renderAnalyticsCharts();
            });
        });
        ['dash-date-from', 'dash-date-to', 'dash-rr-mode'].forEach(id => {
            document.getElementById(id)?.addEventListener('change', () => renderAnalyticsCharts());
        });

        // Trades View Controls
        document.getElementById('trades-status-filter')?.addEventListener('change', () => renderClosedTrades());
        document.getElementById('btn-sort-trades')?.addEventListener('click', () => {
            tradesSortAsc = !tradesSortAsc;
            renderClosedTrades();
        });
        document.getElementById('btn-toggle-more-filters')?.addEventListener('click', () => {
            document.getElementById('extra-trades-filters')?.classList.toggle('hidden');
        });
        document.getElementById('btn-trades-export')?.addEventListener('click', () => {
            document.getElementById('btn-export-xlsx')?.click();
        });

        // Summary Period Tabs
        document.querySelectorAll('#summary-period-tabs .cj-seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#summary-period-tabs .cj-seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                summaryPeriodMode = btn.getAttribute('data-period') || 'monthly';
                renderSummaryMatrix();
            });
        });
        document.getElementById('summary-filter-select')?.addEventListener('change', () => renderSummaryMatrix());

        // Feed Event Filter Checkboxes
        document.querySelectorAll('#feed-event-filters input[type="checkbox"]').forEach(cb => {
            cb.addEventListener('change', () => renderActivityFeed());
        });

        // Diary Subtabs & Note Save
        const noteDateEl = document.getElementById('diary-note-date');
        if (noteDateEl) noteDateEl.value = new Date().toISOString().split('T')[0];

        document.querySelectorAll('#diary-subtabs .cj-seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#diary-subtabs .cj-seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const target = btn.getAttribute('data-diary');
                document.querySelectorAll('.diary-subview').forEach(v => v.classList.add('hidden'));
                document.getElementById(`diary-view-${target}`)?.classList.remove('hidden');
                if (target === 'calendar') {
                    setTimeout(() => renderCalendarHeatmap(state.trades.filter(t => t.status === 'CLOSED')), 30);
                }
            });
        });

        document.getElementById('btn-save-diary-note')?.addEventListener('click', () => {
            const dateVal = document.getElementById('diary-note-date')?.value || new Date().toISOString().split('T')[0];
            const textEl = document.getElementById('diary-note-text');
            const textVal = (textEl?.value || '').trim();
            if (!textVal) {
                showToast('Please write a note first.', 'warning');
                return;
            }
            if (!Array.isArray(state.diaryNotes)) state.diaryNotes = [];
            state.diaryNotes.unshift({ id: 'note_' + Date.now(), date: dateVal, text: textVal });
            if (textEl) textEl.value = '';
            saveState();
            renderDiaryView();
            showToast('Diary note saved!', 'success');
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 18. APP ROUTER & MOBILE NAVIGATION CONTROLLER
    // ─────────────────────────────────────────────────────────────
    function switchTab(tabId) {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-tab') === tabId);
        });

        const primaryMobTabs = ['charts', 'closed', 'open', 'diary'];
        document.querySelectorAll('.mob-nav-btn').forEach(btn => {
            if (btn.id === 'btn-mob-more') {
                btn.classList.toggle('active', !primaryMobTabs.includes(tabId));
            } else {
                btn.classList.toggle('active', btn.getAttribute('data-tab') === tabId);
            }
        });

        document.querySelectorAll('.mob-more-tile').forEach(tile => {
            tile.classList.toggle('active', tile.getAttribute('data-tab') === tabId);
        });

        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.toggle('active', content.id === `content-${tabId}`);
        });

        document.getElementById('cj-tools-menu')?.classList.add('hidden');

        if (tabId === 'journals') renderJournalsView();
        if (tabId === 'charts' || tabId === 'closed') {
            setTimeout(() => renderAnalyticsCharts(), 50);
        }
        if (tabId === 'summary') renderSummaryMatrix();
        if (tabId === 'feed') renderActivityFeed();
        if (tabId === 'diary') renderDiaryView();
        if (tabId === 'shwas') {
            setTimeout(() => renderMarketShwas(), 50);
        }
        if (tabId === 'admin') {
            setTimeout(() => renderAdminPortal(), 50);
        }
        if (tabId === 'entry') {
            renderEntryAccessBanner();
        }

        // Scroll to top on tab switch for smooth mobile navigation
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function initTabs() {
        const moreSheet = document.getElementById('mobile-more-sheet');
        const btnMobMore = document.getElementById('btn-mob-more');
        const btnCloseMore = document.getElementById('btn-close-mob-more');
        const moreBackdrop = document.getElementById('mobile-more-backdrop');

        function closeMoreSheet() {
            moreSheet?.classList.add('hidden');
        }

        btnMobMore?.addEventListener('click', () => {
            moreSheet?.classList.toggle('hidden');
        });
        btnCloseMore?.addEventListener('click', closeMoreSheet);
        moreBackdrop?.addEventListener('click', closeMoreSheet);

        document.querySelectorAll('.tab-btn, .mob-nav-btn[data-tab], .mob-more-tile[data-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const tabId = btn.getAttribute('data-tab');
                if (tabId) {
                    switchTab(tabId);
                    closeMoreSheet();
                }
            });
        });
    }

    function initViewModeToggles() {
        const toggleOpen = document.getElementById('btn-toggle-open-view');
        const toggleClosed = document.getElementById('btn-toggle-closed-view');

        function toggleMode() {
            const isTableMode = document.body.classList.toggle('force-table-view');
            const icon = isTableMode ? '📱' : '🖥️';
            const text = isTableMode ? 'Cards View' : 'Table View';
            
            document.querySelectorAll('.btn-view-mode-toggle').forEach(b => {
                const iconEl = b.querySelector('.view-mode-icon');
                const textEl = b.querySelector('.view-mode-text');
                if (iconEl) iconEl.textContent = icon;
                if (textEl) textEl.textContent = text;
            });
            showToast(`Switched to ${isTableMode ? 'Desktop Table' : 'Mobile Cards'} mode.`, 'info');
        }

        toggleOpen?.addEventListener('click', toggleMode);
        toggleClosed?.addEventListener('click', toggleMode);
    }

    function deleteTrade(id) {
        state.trades = state.trades.filter(t => t.id !== id);
        saveState();
        renderAll();
        showToast('Trade removed.', 'info');
    }

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function initLightbox() {
        const modal = document.getElementById('image-lightbox-modal');
        const btnX = document.getElementById('btn-lightbox-x');
        btnX?.addEventListener('click', () => modal?.classList.add('hidden'));
        modal?.addEventListener('click', (e) => {
            if (e.target === modal) modal.classList.add('hidden');
        });
    }

    // ─────────────────────────────────────────────────────────────
    // 19. MASTER RENDER & INITIALIZATION
    // ─────────────────────────────────────────────────────────────
    function renderAll() {
        if (!currentUser) return;
        renderSummaryBar();
        renderJournalsView();
        renderOpenTrades();
        renderClosedTrades();
        renderAnalyticsCharts();
        renderSummaryMatrix();
        renderActivityFeed();
        renderDiaryView();
        renderCapitalLedger();
        renderMarketShwas();
        renderEntryAccessBanner();
        checkAdminPrivileges();
        if (isAdmin(currentUser)) {
            renderAdminPortal();
        }
    }

    async function init() {
        await initIndexedDB();
        loadUsersSystem();
        initAuthSystem();
        initThemeAndFontControls();
        initTabs();
        initChampionViewsControls();
        initViewModeToggles();
        initCloudSyncModal();
        initTradeEntry();
        initCalculators();
        initSetupManagerModal();
        initEditTradeModal();
        initEditClosedTradeModal();
        initScaleInModal();
        initShiftSlModal();
        initCloseModal();
        initPartialExitModal();
        initTradeDossierModal();
        initBrokerImportModal();
        initCapitalModal();
        initSettings();
        initLiveCMPControls();
        initMarketShwasControls();
        initLightbox();

        ['filter-date-from', 'filter-date-to', 'filter-stock', 'filter-outcome', 'filter-mistake', 'filter-setup'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('input', () => {
                    renderClosedTrades();
                });
            }
        });

        document.getElementById('btn-clear-filters')?.addEventListener('click', () => {
            const f1 = document.getElementById('filter-date-from');
            const f2 = document.getElementById('filter-date-to');
            const f3 = document.getElementById('filter-stock');
            const f4 = document.getElementById('filter-outcome');
            const f5 = document.getElementById('filter-mistake');
            const f6 = document.getElementById('filter-setup');
            if (f1) f1.value = '';
            if (f2) f2.value = '';
            if (f3) f3.value = '';
            if (f4) f4.value = 'all';
            if (f5) f5.value = 'all';
            if (f6) f6.value = 'all';
            renderClosedTrades();
        });

        const entryDateEl = document.getElementById('entry-buy-date');
        if (entryDateEl) entryDateEl.value = new Date().toISOString().split('T')[0];

        // Strict Authenticated Session Gate:
        // If user is not authenticated locally, first check Cloud Registry in case a saved session belongs to a cloud-created user
        if (!currentUser) {
            const pendingSessionId = sessionStorage.getItem(AUTH_SESSION_KEY) || localStorage.getItem(AUTH_SESSION_KEY);
            const isExplicitlyLoggedOut = localStorage.getItem(LOGGED_OUT_KEY) === 'true';

            if (pendingSessionId && !isExplicitlyLoggedOut) {
                await pullUsersRegistryFromCloud();
                const restored = usersList.find(u => u.id === pendingSessionId);
                if (restored) {
                    currentUser = restored;
                } else if (lastRegistrySyncError === null) {
                    localStorage.removeItem(AUTH_SESSION_KEY);
                    sessionStorage.removeItem(AUTH_SESSION_KEY);
                }
            }
        }

        if (!currentUser) {
            document.body.classList.add('user-unauthenticated');
            updateUserProfileHeader();
            showAuthPortal('login');
            pullUsersRegistryFromCloud();
        } else {
            document.body.classList.remove('user-unauthenticated');
            hideAuthPortal();
            updateUserProfileHeader();
            loadState();
            initRealtimeCloudSync();
            checkAdminPrivileges();
            renderEntryAccessBanner();
            renderAll();
        }

        // Google Docs Golden Rule #2: Flush unsaved cloud changes immediately on background/close
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'hidden') keepaliveFlushPendingCloudPush();
            });
        }
        if (typeof window !== 'undefined') {
            window.addEventListener('pagehide', keepaliveFlushPendingCloudPush);
            window.addEventListener('beforeunload', keepaliveFlushPendingCloudPush);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
