(function () {
  'use strict';

  const KEY = 'cleverKitimotoMenuV1';
  const CUSTOM_KEY = 'cleverKitimotoCustomMenusV1';
  const ORDER_HISTORY_KEY = 'cleverKitimotoOrderHistoryV1';
  const VISIT_LOG_KEY = 'cleverKitimotoVisitLogV1';
  const SALES_ITEMS_KEY = 'cleverKitimotoSalesItemsV1';
  const SALES_LOG_KEY = 'cleverKitimotoSalesLogV1';
  const STOCK_LOG_KEY = 'cleverKitimotoStockLogV1';
  const EXPENSES_KEY = 'cleverKitimotoExpensesV1';
  const BRANCHES_KEY = 'cleverKitimotoBranchesV1';
  const STAFF_BRANCHES_KEY = 'cleverKitimotoStaffBranchesV1';
  const STAFF_ACCOUNTS_KEY = 'cleverKitimotoStaffAccountsV1';
  const CURRENT_BRANCH_KEY = 'cleverKitimotoCurrentBranchV1';
  const POS_DRAFTS_KEY = 'ckPosDraftsV1';
  const ALL_BRANCHES_ID = '__all__';
  const SESSION_KEY = 'cleverKitimotoAdminSession';
  const MAX_ATTEMPTS = 5;
  const LOCK_MS = 60000;

  const ROLE_LABELS = {
    admin: 'Admin',
    manager: 'Meneja',
    seller: 'Muuzaji'
  };

  const DEFAULT_ACCOUNTS = [];

  const PERMS = {
    admin: ['dashboard', 'orders', 'users', 'visits', 'export', 'reports', 'prices', 'menus', 'save', 'reset', 'clear', 'sales', 'sales_items', 'sales_clear', 'sales_manage', 'stock_add', 'expenses', 'branches', 'staff_manage', 'backup', 'eod'],
    manager: ['dashboard', 'orders', 'users', 'visits', 'export', 'reports', 'prices', 'menus', 'save', 'sales', 'sales_items', 'sales_manage', 'stock_add', 'expenses', 'branches', 'eod'],
    seller: ['dashboard', 'orders', 'sales', 'stock_view', 'sales_manage']
  };

  let attempts = 0;
  let lockedUntil = 0;
  let userFilter = 'all';
  let userQuery = '';
  let stockQuery = '';
  let stockStatusFilter = 'all';
  let saleCart = [];
  let saleCartDraftContext = '';
  let posActiveTab = 'sell';
  let posCatFilter = 'all';
  let posSearchQuery = '';

  const ORDER_STATUSES = ['pending', 'preparing', 'ready', 'delivered', 'cancelled'];
  const ORDER_STATUS_LABELS = {
    pending: 'Mpya',
    preparing: 'Inaandaliwa',
    ready: 'Tayari',
    delivered: 'Imewasilishwa',
    cancelled: 'Imefutwa'
  };
  const STOCK_TYPE_LABELS = {
    sale: 'Mauzo',
    in: 'Ongezeko',
    wastage: 'Uharibifu',
    adjust: 'Marekebisho'
  };
  const BACKUP_PREFIX = 'cleverKitimoto';

  const ADMIN_VIEWS = [
    { id: 'dashboardPanel', label: 'Dashboard', icon: '📊', perm: 'dashboard' },
    { id: 'sellerOrdersPanel', label: 'Oda za Wateja', icon: '🛎️', perm: 'orders' },
    { id: 'salesPanel', label: 'Smart POS', icon: '⚡', perm: 'sales' },
    { id: 'stockPanel', label: 'Stock', icon: '📦', permAny: ['stock_add', 'stock_view'] },
    { id: 'reportsPanel', label: 'Ripoti', icon: '📋', perm: 'reports' },
    { id: 'salesItemsSection', label: 'Bidhaa', icon: '🏷️', perm: 'sales_items' },
    { id: 'menuView', label: 'Menu & Bei', icon: '💰', permAny: ['prices', 'menus'] },
    { id: 'branchPanel', label: 'Matawi', icon: '🏪', perm: 'branches' },
    { id: 'staffPanel', label: 'Wafanyakazi', icon: '👥', perm: 'staff_manage' },
    { id: 'toolsPanel', label: 'Zana', icon: '🔧', perm: 'backup' }
  ];

  let currentAdminView = 'dashboardPanel';
  let cloudOrdersCache = null;
  let cloudOrdersUnsub = null;
  let cloudSalesCache = null;
  let cloudSalesUnsub = null;
  let cloudStorageUnsub = null;
  let smartSyncBadgeTimer = null;
  let smartSyncListener = null;
  let profitPeriod = 'today';

  const groups = {
    'Choma': [['choma','½ KG','9,000'],['choma1','1 KG','18,000'],['choma15','1½ KG','27,000'],['choma2','2 KG','36,000']],
    'Choma ya Foil': [['foil','½ KG','9,000'],['foil1','1 KG','18,000'],['foil15','1½ KG','27,000'],['foil2','2 KG','36,000']],
    'Rosti': [['rosti','½ KG','8,500'],['rosti1','1 KG','17,000'],['rosti15','1½ KG','25,500'],['rosti2','2 KG','34,000']],
    'Kavu': [['kavu','½ KG','8,500'],['kavu1','1 KG','17,000'],['kavu15','1½ KG','25,500'],['kavu2','2 KG','34,000']],
    'Kisinia Packages': [['single','Single — Mtu 1','20,000'],['couple','Couple — Watu 2','35,000'],['family','Family — Watu 4','65,000']],
    'Mixed Packages': [['mixedhalf','½ KG Mix','25,000'],['mixedone','1 KG Mix','35,000'],['mixedtwo','2 KG Mix Special','65,000']],
    'Zege': [['zegeSingle','Zege Single','15,000'],['zegeCouple','Zege Couple','30,000'],['zegeSpecial','Zege Special','35,000']],
    'Sides': [['chipsiKavu','Chipsi kavu','2,000'],['chipsiYai','Chipsi yai','3,000'],['chipsiPlainMasala','Chipsi plain masala','7,000'],['ndizi','Ndizi','500'],['ndiziChoma','Ndizi choma','2,500'],['ugali','Ugali','1,000'],['ugaliDona','Ugali dona','2,500'],['ugaliSembe','Ugali sembe','2,500'],['kachumbari','Kachumbari','1,000']]
  };

  const defaults = Object.fromEntries(Object.values(groups).flat().map(x => [x[0], x[2]]));

  function $(id) { return document.getElementById(id); }

  function getAllBranches() {
    try {
      const saved = JSON.parse(localStorage.getItem(BRANCHES_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function getBranches() {
    return getAllBranches().filter(b => b.active !== false);
  }

  function getBranchById(id) {
    return getAllBranches().find(b => b.id === id) || null;
  }

  function initBranches() {
    if (getAllBranches().length) return;
    const main = {
      id: 'br-main',
      name: 'Clever Kitimoto — Main',
      location: 'Dar es Salaam',
      phone: '0683 497 330',
      active: true,
      createdAt: new Date().toISOString()
    };
    localStorage.setItem(BRANCHES_KEY, JSON.stringify([main]));
    setCurrentBranchId(main.id);
  }

  function migrateBranchData() {
    const branches = getBranches();
    if (!branches.length) return;
    const mainId = branches[0].id;
    [SALES_ITEMS_KEY, SALES_LOG_KEY, STOCK_LOG_KEY].forEach(base => {
      const legacy = localStorage.getItem(base);
      const mainKey = branchStorageKey(base, mainId);
      if (legacy && !localStorage.getItem(mainKey)) {
        localStorage.setItem(mainKey, legacy);
      }
    });
    if (!getCurrentBranchId()) setCurrentBranchId(mainId);
  }

  function branchStorageKey(baseKey, branchId) {
    return baseKey + '__' + (branchId || getCurrentBranchId() || 'default');
  }

  function getStaffAccountsRaw() {
    try {
      const saved = JSON.parse(localStorage.getItem(STAFF_ACCOUNTS_KEY) || 'null');
      return Array.isArray(saved) ? saved : null;
    } catch {
      return null;
    }
  }

  function saveStaffAccountsRaw(list) {
    localStorage.setItem(STAFF_ACCOUNTS_KEY, JSON.stringify(list));
  }

  function initStaffAccounts() {
    if (getStaffAccountsRaw()) return;
    saveStaffAccountsRaw(DEFAULT_ACCOUNTS.map(a => ({
      ...a,
      active: true,
      protected: a.role === 'admin' || a.protected === true,
      createdAt: new Date().toISOString()
    })));
  }

  function getAllAccountsIncludingInactive() {
    initStaffAccounts();
    return getStaffAccountsRaw() || [];
  }

  function getAllAccounts() {
    return getAllAccountsIncludingInactive().filter(a => a.active !== false);
  }

  function findAccount(user, pass) {
    const u = (user || '').trim().toLowerCase();
    return getAllAccounts().find(a => a.user === u && a.pass === pass) || null;
  }

  function getAccountByUser(user) {
    const u = (user || '').trim().toLowerCase();
    return getAllAccountsIncludingInactive().find(a => a.user === u) || null;
  }

  function getStaffBranchMap() {
    try {
      const saved = JSON.parse(localStorage.getItem(STAFF_BRANCHES_KEY) || '{}');
      return saved && typeof saved === 'object' ? saved : {};
    } catch {
      return {};
    }
  }

  function saveStaffBranchMap(map) {
    localStorage.setItem(STAFF_BRANCHES_KEY, JSON.stringify(map));
  }

  function getSellerAccounts() {
    return getAllAccounts().filter(a => a.role === 'seller');
  }

  function getManageableStaff() {
    return getAllAccounts().filter(a => a.role === 'seller' || a.role === 'manager');
  }

  function initStaffBranches() {
    const map = { ...getStaffBranchMap() };
    const defaultBranch = getBranches()[0]?.id || 'br-main';
    let changed = false;
    getSellerAccounts().forEach(a => {
      if (!map[a.user]) {
        map[a.user] = a.branchId || defaultBranch;
        changed = true;
      }
    });
    if (changed) saveStaffBranchMap(map);
  }

  function getAssignedBranchId(user) {
    const u = (user || getSession()?.user || '').toLowerCase();
    if (!u) return '';
    const session = getSession();
    if (session?.user?.toLowerCase() === u && session.branchId) return session.branchId;
    const map = getStaffBranchMap();
    if (map[u]) return map[u];
    const acct = getAccountByUser(u);
    return acct?.branchId || map[u] || getBranches()[0]?.id || '';
  }

  function isBranchLocked() {
    return getSession()?.role === 'seller';
  }

  function applySessionBranch() {
    if (!isBranchLocked()) return;
    const id = getAssignedBranchId();
    const branch = getBranchById(id);
    if (branch && branch.active !== false) {
      setCurrentBranchId(id);
    }
  }

  function assignStaffBranch(user, branchId) {
    if (!hasPerm('branches') && !hasPerm('staff_manage')) return false;
    if (!getSellerAccounts().some(a => a.user === user)) return false;
    if (!getBranches().some(b => b.id === branchId)) return false;
    const map = getStaffBranchMap();
    map[user] = branchId;
    saveStaffBranchMap(map);
    const list = getAllAccountsIncludingInactive();
    const idx = list.findIndex(a => a.user === user && a.active !== false);
    if (idx >= 0) {
      list[idx] = { ...list[idx], branchId };
      saveStaffAccountsRaw(list);
    }
    return true;
  }

  async function reassignStaffFromBranch(branchId) {
    const map = getStaffBranchMap();
    const fallback = getBranches().find(b => b.id !== branchId)?.id;
    if (!fallback) return false;
    let changed = false;
    Object.keys(map).forEach(user => {
      if (map[user] === branchId) {
        map[user] = fallback;
        changed = true;
      }
    });
    if (changed) await saveDatabaseFirst(STAFF_BRANCHES_KEY, map);
    return changed;
  }

  function canViewAllBranches() {
    return !isBranchLocked() && getBranches().length > 1
      && (hasPerm('branches') || hasPerm('reports') || hasPerm('dashboard'));
  }

  function isAllBranchesMode() {
    return getCurrentBranchId() === ALL_BRANCHES_ID;
  }

  function requireSingleBranch(actionLabel) {
    if (!isAllBranchesMode()) return getCurrentBranchId();
    showAdminToast('Chagua tawi moja kwenye juu ili ' + (actionLabel || 'kufanya hii'), 'warn');
    return null;
  }

  function loadAllBranchesData(baseKey, fallback) {
    const merged = [];
    getBranches().forEach(b => {
      const data = loadBranchDataFor(baseKey, b.id, fallback);
      const arr = Array.isArray(data) ? data : [];
      arr.forEach(row => {
        merged.push({
          ...row,
          branchId: row.branchId || b.id,
          branchName: row.branchName || b.name
        });
      });
    });
    return merged.sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
  }

  function loadSalesItemsForBranch(branchId) {
    const saved = loadBranchDataFor(SALES_ITEMS_KEY, branchId, '[]');
    return Array.isArray(saved) ? saved : [];
  }

  function findItemBranchId(itemId) {
    if (!isAllBranchesMode()) return getCurrentBranchId();
    for (const b of getBranches()) {
      if (loadSalesItemsForBranch(b.id).some(x => x.id === itemId)) return b.id;
    }
    return getCurrentBranchId();
  }

  function getSaleBranchId(sale) {
    return sale?.branchId || getCurrentBranchId();
  }

  function getCurrentBranchId() {
    if (isBranchLocked()) {
      const assigned = getAssignedBranchId();
      if (assigned && getBranches().some(b => b.id === assigned)) return assigned;
    }
    const id = sessionStorage.getItem(CURRENT_BRANCH_KEY) || localStorage.getItem(CURRENT_BRANCH_KEY);
    if (id === ALL_BRANCHES_ID && canViewAllBranches()) return ALL_BRANCHES_ID;
    if (id && getBranches().some(b => b.id === id)) return id;
    if (canViewAllBranches()) return ALL_BRANCHES_ID;
    return getBranches()[0]?.id || '';
  }

  function getCurrentBranch() {
    if (isAllBranchesMode()) {
      const n = getBranches().length;
      return {
        id: ALL_BRANCHES_ID,
        name: 'Matawi Yote',
        location: n + ' matawi — muhtasari wa pamoja',
        phone: ''
      };
    }
    return getBranchById(getCurrentBranchId());
  }

  function setCurrentBranchId(id) {
    if (!id) return;
    sessionStorage.setItem(CURRENT_BRANCH_KEY, id);
    localStorage.setItem(CURRENT_BRANCH_KEY, id);
  }

  function loadBranchData(baseKey, fallback, branchId) {
    return loadBranchDataFor(baseKey, branchId || getCurrentBranchId(), fallback);
  }

  function loadBranchDataFor(baseKey, branchId, fallback) {
    try {
      const raw = localStorage.getItem(branchStorageKey(baseKey, branchId));
      if (raw != null) return JSON.parse(raw);
      if (fallback !== undefined) return typeof fallback === 'string' ? JSON.parse(fallback) : fallback;
      return [];
    } catch {
      return fallback !== undefined && typeof fallback !== 'string' ? fallback : [];
    }
  }

  function saveBranchData(baseKey, data, branchId) {
    localStorage.setItem(branchStorageKey(baseKey, branchId), JSON.stringify(data));
  }

  function switchBranch(branchId) {
    if (isBranchLocked()) {
      const assigned = getAssignedBranchId();
      if (branchId !== assigned) {
        showAdminToast('Huwezi kubadili tawi. Umepewa: ' + (getBranchById(assigned)?.name || assigned), 'warn');
        populateBranchSelect();
        return;
      }
    }
    if (branchId === ALL_BRANCHES_ID) {
      if (!canViewAllBranches()) return;
      setCurrentBranchId(ALL_BRANCHES_ID);
      populateBranchSelect();
      updateBranchBar();
      refreshBranchViews();
      showAdminToast('📊 Matawi Yote — unaona data ya kila tawi pamoja');
      return;
    }
    if (!getBranchById(branchId)) return;
    setCurrentBranchId(branchId);
    populateBranchSelect();
    updateBranchBar();
    refreshBranchViews();
    showAdminToast('🏪 Tawi: ' + (getCurrentBranch()?.name || branchId));
  }

  function refreshBranchViews() {
    render();
    renderDashboard();
    renderUsers();
    renderOrders();
    renderVisits();
    renderSales();
    migrateStockFields();
    populateSaleItemSelect();
    renderSalesItems();
    renderStock();
    renderPosUI();
    renderBranches();
    initCloudSales();
  }

  function populateBranchSelect() {
    const sel = $('branchSelect');
    if (!sel) return;
    const locked = isBranchLocked();
    const branches = locked
      ? getBranches().filter(b => b.id === getAssignedBranchId())
      : getBranches();
    const current = getCurrentBranchId();
    let html = '';
    if (canViewAllBranches()) {
      html += `<option value="${ALL_BRANCHES_ID}"${current === ALL_BRANCHES_ID ? ' selected' : ''}>📊 Matawi Yote (${branches.length})</option>`;
    }
    html += branches.map(b =>
      `<option value="${escapeHtml(b.id)}"${b.id === current ? ' selected' : ''}>${escapeHtml(b.name)}</option>`
    ).join('');
    sel.innerHTML = html;
    sel.disabled = locked;
  }

  function updateBranchBar() {
    const b = getCurrentBranch();
    const label = $('currentBranchLabel');
    const sub = $('branchBarSub');
    const barLabel = document.querySelector('.branch-bar-label');
    if (barLabel) {
      barLabel.textContent = isBranchLocked() ? 'Tawi lako' : (isAllBranchesMode() ? 'Muhtasari' : 'Chuja tawi');
    }
    if (label) label.textContent = b?.name || '—';
    if (sub && b) {
      sub.textContent = isAllBranchesMode()
        ? 'Dashboard, ripoti, stock, na mauzo — matawi yote kwa pamoja'
        : isBranchLocked()
        ? ([b.location, b.phone].filter(Boolean).join(' · ') || 'Oda na mauzo ya tawi hili')
        : 'Oda na mauzo ya tawi hili' + ([b.location, b.phone].filter(Boolean).length ? ' · ' + [b.location, b.phone].filter(Boolean).join(' · ') : '');
    }
    $('app')?.classList.toggle('all-branches-mode', isAllBranchesMode());
    $('branchBar')?.classList.toggle('branch-bar-all', isAllBranchesMode());
    $('branchBar')?.classList.toggle('branch-bar-locked', isBranchLocked());
    $('branchBarRight')?.classList.toggle('hidden', isBranchLocked());
  }

  async function registerBranch() {
    if (!hasPerm('branches')) return;
    const cloud = window.CleverCloudSync;
    if (!cloud?.isEnabled?.()) {
      showAdminToast('Unganisha Supabase kwanza: Zana → Unganisha Supabase. Tawi halijahifadhiwa kwenye simu pekee.', 'warn');
      return;
    }
    const name = ($('branchName')?.value || '').replace(/\s+/g, ' ').trim();
    const location = ($('branchLocation')?.value || '').replace(/\s+/g, ' ').trim();
    const phone = ($('branchPhone')?.value || '').replace(/\s+/g, ' ').trim();
    const latText = ($('branchLat')?.value || '').trim();
    const lngText = ($('branchLng')?.value || '').trim();
    const lat = latText ? Number(latText) : null;
    const lng = lngText ? Number(lngText) : null;
    if (!name) {
      showAdminToast('Weka jina la tawi.', 'warn');
      $('branchName')?.focus();
      return;
    }
    if (phone && !/^[+0-9() -]{7,25}$/.test(phone)) {
      showAdminToast('Weka namba ya simu sahihi ya tawi.', 'warn');
      $('branchPhone')?.focus();
      return;
    }
    if ((latText && !lngText) || (!latText && lngText) ||
        (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) ||
        (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180))) {
      showAdminToast('Weka latitude na longitude sahihi pamoja, au acha zote wazi.', 'warn');
      return;
    }
    const button = $('registerBranchBtn');
    const oldLabel = button?.innerHTML;
    if (button) { button.disabled = true; button.textContent = '⏳ Inahifadhi database...'; }
    try {
      // Refresh before writing so a branch created on another device is not lost.
      await cloud.pullFromCloud();
      const list = getAllBranches();
      const nameKey = name.toLocaleLowerCase();
      if (list.some(b => String(b.name || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase() === nameKey && b.active !== false)) {
        showAdminToast('Tawi lenye jina hili lipo tayari.', 'warn');
        $('branchName')?.focus();
        return;
      }
      const branch = {
        id: 'br-' + Date.now(),
        name,
        location: location || '',
        phone: phone || '',
        ...(lat !== null && lng !== null ? { lat, lng } : {}),
        active: true,
        createdAt: new Date().toISOString()
      };

      // Write the initial stock and the branch list to Supabase first. The
      // browser copy is updated only after each database write succeeds.
      await seedBranchSalesItemsInDatabase(branch.id);
      await saveDatabaseFirst(BRANCHES_KEY, [...list, branch]);

      ['branchName', 'branchLocation', 'branchPhone', 'branchLat', 'branchLng'].forEach(id => { if ($(id)) $(id).value = ''; });
      updateBranchDraft();
      switchBranch(branch.id);
      showAdminToast('✓ Tawi limehifadhiwa Supabase na kufunguliwa: ' + name);
    } catch (err) {
      console.error('Could not save branch to database', err);
      showAdminToast('Tawi halijahifadhiwa. Angalia Supabase/mtandao kisha jaribu tena: ' + (err.message || ''), 'warn');
    } finally {
      if (button) { button.disabled = false; button.innerHTML = oldLabel; }
    }
  }

  function updateBranchDraft() {
    const draft = $('branchDraft');
    if (!draft) return;
    const name = ($('branchName')?.value || '').replace(/\s+/g, ' ').trim();
    const location = ($('branchLocation')?.value || '').replace(/\s+/g, ' ').trim();
    const phone = ($('branchPhone')?.value || '').replace(/\s+/g, ' ').trim();
    const lat = ($('branchLat')?.value || '').trim();
    const lng = ($('branchLng')?.value || '').trim();
    if (!name && !location && !phone && !lat && !lng) {
      draft.classList.add('hidden');
      draft.innerHTML = '';
      return;
    }
    draft.classList.remove('hidden');
    draft.innerHTML = `
      <span class="branch-draft-icon" aria-hidden="true">👀</span>
      <div><strong>Tawi litakaloanzishwa</strong><span>${escapeHtml(name || 'Weka jina la tawi')}${location ? ' · ' + escapeHtml(location) : ''}${phone ? ' · ' + escapeHtml(phone) : ''}${lat && lng ? ' · GPS tayari' : ''}</span></div>`;
  }

  function captureBranchLocation() {
    if (!navigator.geolocation) {
      showAdminToast('Kifaa hiki hakiwezi kupata eneo la sasa.', 'warn');
      return;
    }
    const button = $('branchUseCurrentLocation');
    if (button) { button.disabled = true; button.textContent = '⏳ Inatafuta eneo...'; }
    navigator.geolocation.getCurrentPosition(position => {
      $('branchLat').value = position.coords.latitude.toFixed(6);
      $('branchLng').value = position.coords.longitude.toFixed(6);
      updateBranchDraft();
      showAdminToast('✓ Eneo la tawi limewekwa. Sajili tawi kuhifadhi.');
      if (button) { button.disabled = false; button.textContent = '📍 Weka eneo la tawi hili'; }
    }, () => {
      showAdminToast('Eneo halikupatikana. Ruhusu location au weka coordinates mwenyewe.', 'warn');
      if (button) { button.disabled = false; button.textContent = '📍 Weka eneo la tawi hili'; }
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
  }

  function renderBranchWorkspaceSummary(list) {
    const summary = $('branchSetupSummary');
    const badge = $('branchCountBadge');
    const count = list.length;
    if (badge) badge.textContent = count + (count === 1 ? ' tawi' : ' matawi');
    if (!summary) return;
    const current = getCurrentBranch();
    summary.innerHTML = `
      <span class="branch-summary-icon" aria-hidden="true">✨</span>
      <span><strong>${count ? count + ' ' + (count === 1 ? 'tawi linafanya kazi' : 'matawi yanafanya kazi') : 'Anza kwa kuongeza tawi lako la kwanza'}</strong>
      ${current?.name ? ' · Tawi lililofunguliwa: ' + escapeHtml(current.name) : ''}</span>`;
  }

  function initSalesItemsForBranch(branchId) {
    const key = branchStorageKey(SALES_ITEMS_KEY, branchId);
    if (localStorage.getItem(key)) return;
    const mainId = getBranches()[0]?.id;
    if (mainId && mainId !== branchId) {
      const copy = localStorage.getItem(branchStorageKey(SALES_ITEMS_KEY, mainId));
      if (copy) {
        localStorage.setItem(key, copy);
        return;
      }
    }
    const items = DEFAULT_SALES_ITEMS.map((x, i) => ({
      id: 'si-' + branchId + '-' + i,
      ...x,
      trackStock: true,
      active: true
    }));
    localStorage.setItem(key, JSON.stringify(items));
  }

  async function seedBranchSalesItemsInDatabase(branchId) {
    const key = branchStorageKey(SALES_ITEMS_KEY, branchId);
    if (localStorage.getItem(key)) return;
    const mainId = getBranches()[0]?.id;
    const mainItems = mainId && mainId !== branchId
      ? localStorage.getItem(branchStorageKey(SALES_ITEMS_KEY, mainId))
      : null;
    let items;
    try { items = mainItems ? JSON.parse(mainItems) : null; } catch { items = null; }
    if (!Array.isArray(items)) {
      items = DEFAULT_SALES_ITEMS.map((x, i) => ({
        id: 'si-' + branchId + '-' + i,
        ...x,
        trackStock: true,
        active: true
      }));
    }
    await saveDatabaseFirst(key, items);
  }

  async function deactivateBranch(id) {
    if (!hasPerm('branches')) return;
    const cloud = window.CleverCloudSync;
    if (!cloud?.isEnabled?.()) {
      showAdminToast('Unganisha Supabase kwanza. Mabadiliko ya tawi hayafanywi kwenye simu pekee.', 'warn');
      return;
    }
    const branches = getBranches();
    if (branches.length <= 1) {
      showAdminToast('Huwezi kufuta tawi la mwisho.', 'warn');
      return;
    }
    if (!confirm('Zima tawi hili kwenye database? Rekodi zake zitabaki Supabase.')) return;
    try {
      await cloud.pullFromCloud();
      const list = getAllBranches().map(b =>
        b.id === id ? { ...b, active: false } : b
      );
      await reassignStaffFromBranch(id);
      await saveDatabaseFirst(BRANCHES_KEY, list);
      if (getCurrentBranchId() === id) {
        setCurrentBranchId(getBranches()[0]?.id || '');
      }
      populateBranchSelect();
      updateBranchBar();
      renderBranches();
      refreshBranchViews();
      showAdminToast('✓ Tawi limezimwa kwenye Supabase');
    } catch (err) {
      console.error('Could not deactivate branch in database', err);
      showAdminToast('Tawi halijabadilishwa kwenye database. Jaribu tena: ' + (err.message || ''), 'warn');
    }
  }

  function renderBranches() {
    const el = $('branchesList');
    if (!el) return;
    const list = getBranches();
    renderBranchWorkspaceSummary(list);
    if (!list.length) {
      el.innerHTML = '<div class="empty">Hakuna matawi. Ongeza tawi la kwanza hapo juu.</div>';
      return;
    }
    el.innerHTML = (canViewAllBranches() ? `
      <article class="branch-card branch-all-card${isAllBranchesMode() ? ' branch-current' : ''}">
        <div class="branch-card-main">
          <div class="branch-card-head">
            <strong>📊 Matawi Yote</strong>
            ${isAllBranchesMode() ? '<span class="branch-now">Inaonekana sasa</span>' : ''}
          </div>
          <div class="branch-meta">Angalia mauzo, stock, faida, na ripoti za matawi ${list.length} kwa pamoja</div>
        </div>
        <div class="branch-card-actions">
          ${!isAllBranchesMode() ? `<button type="button" class="btn btn-save btn-sm" data-switch-branch="${ALL_BRANCHES_ID}">Fungua Yote</button>` : ''}
        </div>
      </article>` : '') + list.map(b => {
      const isCurrent = !isAllBranchesMode() && b.id === getCurrentBranchId();
      const sales = loadBranchDataFor(SALES_LOG_KEY, b.id, []);
      const branchSales = Array.isArray(sales) ? sales : [];
      const revenue = branchSales.reduce((s, x) => s + (Number(x.total) || 0), 0);
      const items = loadBranchDataFor(SALES_ITEMS_KEY, b.id, []);
      const stockItems = (Array.isArray(items) ? items : []).filter(x => x.trackStock !== false);
      const low = stockItems.filter(x => getStockStatus(x) === 'low').length;
      const out = stockItems.filter(x => getStockStatus(x) === 'out').length;
      return `
        <article class="branch-card${isCurrent ? ' branch-current' : ''}">
          <div class="branch-card-main">
            <div class="branch-card-head">
              <strong>${escapeHtml(b.name)}</strong>
              ${isCurrent ? '<span class="branch-now">Tawi la sasa</span>' : ''}
            </div>
            <div class="branch-meta">${escapeHtml([b.location, b.phone].filter(Boolean).join(' · ') || '—')}</div>
            <div class="branch-stats-mini">
              <span>Mauzo: ${branchSales.length}</span>
              <span>Mapato: TSH ${formatMoney(revenue)}</span>
              ${low ? `<span class="warn">Chini: ${low}</span>` : ''}
              ${out ? `<span class="danger">Imeisha: ${out}</span>` : ''}
            </div>
          </div>
          <div class="branch-card-actions">
            ${!isCurrent ? `<button type="button" class="btn btn-save btn-sm" data-switch-branch="${escapeHtml(b.id)}">Fungua</button>` : ''}
            ${hasPerm('branches') ? `<button type="button" class="btn btn-delete btn-sm" data-delete-branch="${escapeHtml(b.id)}">Futa</button>` : ''}
          </div>
        </article>`;
    }).join('');

    el.querySelectorAll('[data-switch-branch]').forEach(btn => {
      btn.addEventListener('click', () => switchBranch(btn.dataset.switchBranch));
    });
    el.querySelectorAll('[data-delete-branch]').forEach(btn => {
      btn.addEventListener('click', () => deactivateBranch(btn.dataset.deleteBranch));
    });
    renderStaffAssignments();
  }

  function toggleStaffAddBranchField() {
    const role = $('staffAddRole')?.value;
    const wrap = $('staffAddBranchField');
    if (wrap) wrap.classList.toggle('hidden', role !== 'seller');
  }

  async function addStaffAccount() {
    if (!hasPerm('staff_manage')) return;
    const user = ($('staffAddUser')?.value || '').trim().toLowerCase();
    const email = ($('staffAddEmail')?.value || '').trim().toLowerCase();
    const pass = $('staffAddPass')?.value || '';
    const pass2 = $('staffAddPass2')?.value || '';
    const role = $('staffAddRole')?.value || 'seller';
    const branchId = $('staffAddBranch')?.value || getBranches()[0]?.id;

    if (!user || user.length < 2) {
      showAdminToast('Weka jina la mtumiaji (angalau herufi 2).', 'warn');
      return;
    }
    if (!/^[a-z0-9._-]+$/.test(user)) {
      showAdminToast('Jina la mtumiaji: herufi ndogo, namba, . _ - tu.', 'warn');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showAdminToast('Weka barua pepe sahihi ya mfanyakazi.', 'warn');
      return;
    }
    if (!pass || pass.length < 8) {
      showAdminToast('Nenosiri lazima liwe angalau herufi 8.', 'warn');
      return;
    }
    if (pass !== pass2) {
      showAdminToast('Nenosiri hazifanani.', 'warn');
      return;
    }
    if (role !== 'manager' && role !== 'seller') {
      showAdminToast('Chagua jukumu: Meneja au Muuzaji.', 'warn');
      return;
    }
    if (role === 'seller' && (!getBranchById(branchId) || getBranchById(branchId).active === false)) {
      showAdminToast('Chagua tawi linalofanya kazi kwa muuzaji.', 'warn');
      return;
    }

    const list = getAllAccountsIncludingInactive();
    if (list.some(a => (a.user === user || String(a.email || '').toLowerCase() === email) && a.active !== false)) {
      showAdminToast('Jina la mtumiaji lipo tayari.', 'warn');
      return;
    }

    const entry = {
      user,
      email,
      role,
      active: true,
      protected: false,
      createdAt: new Date().toISOString()
    };
    const branchMap = getStaffBranchMap();
    if (role === 'seller') {
      entry.branchId = branchId;
      branchMap[user] = branchId;
    } else {
      delete branchMap[user];
    }

    const inactiveIdx = list.findIndex(a => a.user === user && a.active === false);
    if (inactiveIdx >= 0) {
      list[inactiveIdx] = { ...entry, createdAt: list[inactiveIdx].createdAt || entry.createdAt };
    } else {
      list.push(entry);
    }
    const cfg = window.CleverOrdersCloud?.config?.();
    const sb = window.supabase?.createClient && cfg?.supabaseUrl && cfg?.supabaseAnonKey
      ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
    if (!sb) { showAdminToast('Supabase haijaunganishwa.', 'warn'); return; }
    const { data: sessionData } = await sb.auth.getSession();
    if (!sessionData?.session) { showAdminToast('Ingia tena kama Admin kisha ujaribu.', 'warn'); return; }
    const button = $('addStaffBtn');
    const oldLabel = button?.innerHTML;
    if (button) { button.disabled = true; button.textContent = '⏳ Inatengeneza akaunti...'; }
    try {
      const { error: createError } = await sb.functions.invoke('admin-create-staff', {
        body: { email, password: pass, role, branchId: role === 'seller' ? branchId : null }
      });
      if (createError) throw createError;
      await saveDatabaseFirst(STAFF_BRANCHES_KEY, branchMap);
      const safeStaffList = list.map(({ pass: _legacyPassword, ...account }) => account);
      await saveDatabaseFirst(STAFF_ACCOUNTS_KEY, safeStaffList);
    } catch (err) {
      console.error('Could not register staff account in database', err);
      showAdminToast('Akaunti haikutengenezwa: ' + (err.message || 'Angalia Supabase na Edge Function.'), 'warn');
      return;
    } finally {
      if (button) { button.disabled = false; button.innerHTML = oldLabel; }
    }

    ['staffAddUser', 'staffAddEmail', 'staffAddPass', 'staffAddPass2'].forEach(id => { if ($(id)) $(id).value = ''; });
    renderStaffManagement();
    renderStaffAssignments();
    showAdminToast('✓ Akaunti imeongezwa: ' + user + ' (' + (ROLE_LABELS[role] || role) + ')');
  }

  function changeStaffPassword() {
    if (!hasPerm('staff_manage')) return;
    const user = $('staffChangeUser')?.value;
    const newPass = $('staffNewPass')?.value || '';
    const newPass2 = $('staffNewPass2')?.value || '';
    if (!user) {
      showAdminToast('Chagua mtumiaji.', 'warn');
      return;
    }
    if (!newPass || newPass.length < 6) {
      showAdminToast('Nenosiri jipya lazima liwe angalau herufi 6.', 'warn');
      return;
    }
    if (newPass !== newPass2) {
      showAdminToast('Nenosiri jipya hazifanani.', 'warn');
      return;
    }
    const list = getAllAccountsIncludingInactive();
    const idx = list.findIndex(a => a.user === user && a.active !== false);
    if (idx < 0) {
      showAdminToast('Akaunti haijapatikana.', 'warn');
      return;
    }
    list[idx] = { ...list[idx], pass: newPass };
    saveStaffAccountsRaw(list);
    ['staffNewPass', 'staffNewPass2'].forEach(id => { if ($(id)) $(id).value = ''; });
    showAdminToast('✓ Nenosiri limebadilishwa kwa ' + user);
  }

  function deactivateStaffAccount(user) {
    if (!hasPerm('staff_manage')) return;
    const session = getSession();
    if (session?.user === user) {
      showAdminToast('Huwezi kufuta akaunti yako mwenyewe.', 'warn');
      return;
    }
    const list = getAllAccountsIncludingInactive();
    const acct = list.find(a => a.user === user);
    if (!acct || acct.protected) {
      showAdminToast('Huwezi kufuta akaunti hii.', 'warn');
      return;
    }
    if (!confirm('Futa akaunti ya ' + user + '?')) return;
    saveStaffAccountsRaw(list.map(a => a.user === user ? { ...a, active: false } : a));
    renderStaffManagement();
    renderStaffAssignments();
    showAdminToast('✓ Akaunti imefutwa: ' + user);
  }

  function populateStaffFormSelects() {
    const changeSel = $('staffChangeUser');
    const branchSel = $('staffAddBranch');
    const staff = getAllAccountsIncludingInactive().filter(a => a.active !== false);
    if (changeSel) {
      changeSel.innerHTML = staff.map(a =>
        `<option value="${escapeHtml(a.user)}">${escapeHtml(a.user)} (${escapeHtml(ROLE_LABELS[a.role] || a.role)})</option>`
      ).join('');
    }
    if (branchSel) {
      branchSel.innerHTML = getBranches().map(b =>
        `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}</option>`
      ).join('');
    }
    toggleStaffAddBranchField();
  }

  function changeStaffBranch(user, branchId) {
    if (!assignStaffBranch(user, branchId)) {
      showAdminToast('Imeshindwa kubadilisha tawi.', 'warn');
      return;
    }
    renderStaffManagement();
    renderStaffAssignments();
    showAdminToast('✓ ' + user + ' sasa ni kwenye tawi: ' + (getBranchById(branchId)?.name || branchId));
  }

  function renderStaffManagement() {
    const el = $('staffList');
    if (!el || !hasPerm('staff_manage')) return;
    renderStaffSalesPerformance();
    populateStaffFormSelects();
    const branches = getBranches();
    const staff = getAllAccounts().slice().sort((a, b) => {
      const order = { admin: 0, manager: 1, seller: 2 };
      return (order[a.role] ?? 9) - (order[b.role] ?? 9) || a.user.localeCompare(b.user);
    });
    if (!staff.length) {
      el.innerHTML = '<div class="empty">Hakuna wafanyakazi.</div>';
      return;
    }
    el.innerHTML = staff.map(a => {
      const branchId = a.role === 'seller' ? getAssignedBranchId(a.user) : '';
      const branchOpts = branches.map(b =>
        `<option value="${escapeHtml(b.id)}"${b.id === branchId ? ' selected' : ''}>${escapeHtml(b.name)}</option>`
      ).join('');
      return `
        <article class="staff-card staff-role-${a.role}${a.protected ? ' staff-protected' : ''}">
          <div class="staff-card-main">
            <div class="staff-card-head">
              <strong>${escapeHtml(a.user)}</strong>
              <span class="role-badge role-${a.role}">${escapeHtml(ROLE_LABELS[a.role] || a.role)}</span>
              ${a.protected ? '<span class="staff-tag">Imelindwa</span>' : ''}
            </div>
            <div class="staff-card-meta">
              ${a.role === 'seller'
                ? `<label class="staff-branch-inline"><span>🏪 Tawi:</span><select class="staff-branch-select" data-staff-branch="${escapeHtml(a.user)}">${branchOpts}</select></label>`
                : a.role === 'manager' ? 'Meneja — matawi yote' : 'Admin kamili'}
            </div>
          </div>
          <div class="staff-card-actions">
            ${!a.protected ? `<button type="button" class="btn btn-delete btn-sm" data-delete-staff="${escapeHtml(a.user)}">Futa</button>` : ''}
          </div>
        </article>`;
    }).join('');
    el.querySelectorAll('[data-delete-staff]').forEach(btn => {
      btn.addEventListener('click', () => deactivateStaffAccount(btn.dataset.deleteStaff));
    });
    el.querySelectorAll('[data-staff-branch]').forEach(sel => {
      sel.addEventListener('change', () => changeStaffBranch(sel.dataset.staffBranch, sel.value));
    });
  }

  function darDateKey(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Africa/Dar_es_Salaam', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date);
    const part = type => parts.find(x => x.type === type)?.value || '';
    return `${part('year')}-${part('month')}-${part('day')}`;
  }

  function salesDateKey(iso) {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? '' : darDateKey(date);
  }

  function renderStaffSalesPerformance() {
    const listEl = $('staffSalesPerformance');
    const summaryEl = $('staffSalesSummary');
    const mixEl = $('staffSalesPaymentMix');
    const dateEl = $('staffSalesDate');
    if (!listEl || !summaryEl || !mixEl) return;
    if (dateEl && !dateEl.value) dateEl.value = darDateKey();
    const selectedDate = dateEl?.value || darDateKey();
    const allSales = getSalesLog().filter(sale => salesDateKey(sale.at) === selectedDate);
    const staffAccounts = getAllAccounts().filter(account => ['admin', 'manager', 'seller'].includes(account.role));
    const groups = new Map();
    staffAccounts.forEach(account => {
      const key = String(account.user || '').trim().toLowerCase();
      if (key) groups.set(key, { name: account.user, role: account.role, sales: [] });
    });
    allSales.forEach(sale => {
      const rawName = String(sale.seller || 'staff').trim() || 'staff';
      const key = rawName.toLowerCase();
      if (!groups.has(key)) groups.set(key, { name: rawName, role: '', sales: [] });
      groups.get(key).sales.push(sale);
    });

    const methods = [
      { key: 'cash', label: 'Cash', icon: '💵' },
      { key: 'mpesa', label: 'M-Pesa', icon: '📱' },
      { key: 'lipa', label: 'Lipa namba', icon: '💳' },
      { key: 'other', label: 'Nyingine', icon: '💰' }
    ];
    const getMethod = payment => ['cash', 'mpesa', 'lipa'].includes(payment) ? payment : 'other';
    const total = allSales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
    const receipts = new Set(allSales.map(sale => sale.receiptId || sale.id).filter(Boolean)).size;
    const methodTotals = Object.fromEntries(methods.map(method => [method.key, 0]));
    allSales.forEach(sale => { methodTotals[getMethod(sale.payment)] += Number(sale.total) || 0; });

    summaryEl.innerHTML = `
      <div class="staff-sales-stat highlight"><span>Mauzo yote</span><strong>TSH ${formatMoney(total)}</strong></div>
      <div class="staff-sales-stat"><span>Risiti</span><strong>${receipts}</strong></div>
      <div class="staff-sales-stat"><span>Bidhaa zilizouzwa</span><strong>${allSales.length}</strong></div>
      <div class="staff-sales-stat"><span>Tarehe · ${escapeHtml(getCurrentBranch()?.name || 'Tawi')}</span><strong>${escapeHtml(selectedDate)}</strong></div>`;

    mixEl.innerHTML = `<div class="staff-payment-title"><span>Mgao wa malipo ya siku</span><small>Asilimia huhesabiwa kwa thamani ya mauzo</small></div>
      <div class="staff-payment-grid">${methods.map(method => {
        const amount = methodTotals[method.key];
        const pct = total ? Math.round(amount / total * 100) : 0;
        return `<div class="staff-payment-card">
          <div class="staff-payment-card-head"><span>${method.icon} ${method.label}</span><b>${pct}%</b></div>
          <strong>TSH ${formatMoney(amount)}</strong>
          <div class="staff-payment-track"><i style="width:${pct}%"></i></div>
        </div>`;
      }).join('')}</div>`;

    const sorted = Array.from(groups.values()).sort((a, b) => {
      const totalA = a.sales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
      const totalB = b.sales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
      return totalB - totalA || a.name.localeCompare(b.name);
    });
    if (!sorted.length) {
      listEl.innerHTML = '<div class="staff-sales-empty">Hakuna wafanyakazi au mauzo ya kuonyesha.</div>';
      return;
    }
    listEl.innerHTML = sorted.map(person => {
      const personTotal = person.sales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
      const personReceipts = new Set(person.sales.map(sale => sale.receiptId || sale.id).filter(Boolean)).size;
      const personMethods = Object.fromEntries(methods.map(method => [method.key, 0]));
      person.sales.forEach(sale => { personMethods[getMethod(sale.payment)] += Number(sale.total) || 0; });
      const role = ROLE_LABELS[person.role] || (person.role ? person.role : 'Rekodi ya mauzo');
      return `<article class="staff-performance-card">
        <div class="staff-performance-head">
          <div><strong>${escapeHtml(person.name)}</strong><span>${escapeHtml(role)}${isAllBranchesMode() ? ' · Matawi yote' : ''}</span></div>
          <div class="staff-performance-total"><small>Mauzo yake</small><b>TSH ${formatMoney(personTotal)}</b></div>
        </div>
        <div class="staff-performance-meta"><span>🧾 ${personReceipts} risiti</span><span>📦 ${person.sales.length} bidhaa</span></div>
        <div class="staff-performance-payments">${methods.map(method => {
          const amount = personMethods[method.key];
          const pct = personTotal ? Math.round(amount / personTotal * 100) : 0;
          return `<div><span>${method.icon} ${method.label}</span><b>${pct}% · TSH ${formatMoney(amount)}</b></div>`;
        }).join('')}</div>
        ${person.sales.length ? `<details class="staff-performance-details">
          <summary>Ona mauzo yote (${person.sales.length})</summary>
          <div class="staff-transaction-list">${person.sales.slice().sort((a, b) => new Date(b.at) - new Date(a.at)).map(sale => `
            <div class="staff-transaction"><div><strong>${escapeHtml(sale.itemName || 'Bidhaa')}</strong><span>${escapeHtml(String(sale.qty || 0))} ${escapeHtml(sale.unit || '')} · ${escapeHtml(paymentLabel(sale.payment))}${isAllBranchesMode() ? ' · ' + escapeHtml(sale.branchName || 'Tawi') : ''}</span></div><b>TSH ${formatMoney(sale.total)}</b></div>
          `).join('')}</div>
        </details>` : '<div class="staff-no-sales">Hakuna mauzo siku hii.</div>'}
      </article>`;
    }).join('');
  }

  function populateStaffAssignSelects() {
    const userSel = $('staffAssignUser');
    const branchSel = $('staffAssignBranch');
    if (!userSel || !branchSel) return;
    const sellers = getSellerAccounts();
    userSel.innerHTML = sellers.map(a =>
      `<option value="${escapeHtml(a.user)}">${escapeHtml(a.user)} (${escapeHtml(ROLE_LABELS.seller)})</option>`
    ).join('');
    branchSel.innerHTML = getBranches().map(b =>
      `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}</option>`
    ).join('');
    const map = getStaffBranchMap();
    const first = sellers[0]?.user;
    if (first && map[first]) branchSel.value = map[first];
  }

  function saveStaffBranchAssignment() {
    if (!hasPerm('branches')) return;
    const user = $('staffAssignUser')?.value;
    const branchId = $('staffAssignBranch')?.value;
    if (!user || !branchId) {
      showAdminToast('Chagua muuzaji na tawi.', 'warn');
      return;
    }
    if (!assignStaffBranch(user, branchId)) {
      showAdminToast('Imeshindwa kuhifadhi. Jaribu tena.', 'warn');
      return;
    }
    renderStaffAssignments();
    showAdminToast('✓ ' + user + ' amepewa tawi: ' + (getBranchById(branchId)?.name || branchId));
  }

  function renderStaffAssignments() {
    const el = $('staffBranchList');
    if (!el || !hasPerm('branches')) return;
    populateStaffAssignSelects();
    const map = getStaffBranchMap();
    const sellers = getSellerAccounts();
    if (!sellers.length) {
      el.innerHTML = '<div class="empty">Hakuna akaunti za muuzaji.</div>';
      return;
    }
    el.innerHTML = `
      <div class="staff-branch-head">Muuzaji waliopewa tawi</div>
      <ul class="staff-branch-list">
        ${sellers.map(a => {
          const bid = map[a.user] || a.branchId || '—';
          const b = getBranchById(bid);
          return `
            <li class="staff-branch-row">
              <span class="staff-branch-user">👤 ${escapeHtml(a.user)}</span>
              <span class="staff-branch-arrow">→</span>
              <span class="staff-branch-name">🏪 ${escapeHtml(b?.name || bid)}</span>
            </li>`;
        }).join('')}
      </ul>`;
  }

  function setError(msg) {
    const el = $('err');
    if (el) el.textContent = msg || '';
  }

  function getSession() {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      if (!s || !s.role || !s.user || s.exp <= Date.now()) return null;
      return s;
    } catch {
      return null;
    }
  }

  function getPosDraftContext() {
    const session = getSession();
    const branchId = getCurrentBranchId();
    return branchId && session?.user ? branchId + '::' + session.user : '';
  }

  function readPosDrafts() {
    try {
      const drafts = JSON.parse(localStorage.getItem(POS_DRAFTS_KEY) || '{}');
      return drafts && typeof drafts === 'object' && !Array.isArray(drafts) ? drafts : {};
    } catch { return {}; }
  }

  function saveCurrentPosDraft() {
    if (!saleCartDraftContext) return;
    const drafts = readPosDrafts();
    if (saleCart.length) drafts[saleCartDraftContext] = saleCart;
    else delete drafts[saleCartDraftContext];
    localStorage.setItem(POS_DRAFTS_KEY, JSON.stringify(drafts));
  }

  function restorePosDraftForCurrentContext() {
    const context = getPosDraftContext();
    if (!context || context === saleCartDraftContext) return;
    saveCurrentPosDraft();
    const drafts = readPosDrafts();
    const draft = drafts[context];
    saleCart = Array.isArray(draft) ? draft.filter(line => line && line.itemId && Number(line.qty) > 0) : [];
    saleCartDraftContext = context;
    renderSaleCart();
    if (saleCart.length) showAdminToast('Rasimu ya risiti imerejeshwa — endelea kuuza.');
  }

  function hasPerm(perm) {
    const role = getSession()?.role;
    return !!(role && (PERMS[role] || []).includes(perm));
  }

  function isSellerQuick() {
    return hasPerm('sales') && !hasPerm('reports');
  }

  function setSellerPayment(pay) {
    if ($('salePayment')) $('salePayment').value = pay;
    document.querySelectorAll('.seller-pay-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.pay === pay);
    });
    updatePosCashChange();
  }

  function canAccessView(view) {
    if (view.perm) return hasPerm(view.perm);
    if (view.permAny) return view.permAny.some(p => hasPerm(p));
    return true;
  }

  function getAvailableViews() {
    return ADMIN_VIEWS.filter(canAccessView);
  }

  function getViewMeta(viewId) {
    return ADMIN_VIEWS.find(v => v.id === viewId) || { id: viewId, label: 'Admin', icon: '📌' };
  }

  function setViewElementsVisible(viewId, visible) {
    if (viewId === 'menuView') {
      $('menuView')?.classList.toggle('hidden', !visible);
      if (visible) {
        $('priceSection')?.classList.toggle('hidden', !hasPerm('prices'));
        $('priceForms')?.classList.toggle('hidden', !hasPerm('prices'));
        $('menuSection')?.classList.toggle('hidden', !hasPerm('menus'));
        $('customMenuSection')?.classList.toggle('hidden', !hasPerm('menus'));
        $('saveSection')?.classList.toggle('hidden', !hasPerm('save'));
      }
      return;
    }
    const el = $(viewId);
    if (el) el.classList.toggle('hidden', !visible);
  }

  function hideAllAdminViews() {
    ADMIN_VIEWS.forEach(v => setViewElementsVisible(v.id, false));
    document.querySelectorAll('.admin-view, .admin-view-group').forEach(el => el.classList.remove('active'));
  }

  function switchAdminView(viewId, opts = {}) {
    if (isSellerQuick()) {
      if (viewId === 'salesPanel' || viewId === 'stockPanel' || viewId === 'sellerOrdersPanel') switchSellerTab(viewId);
      return;
    }
    const views = getAvailableViews();
    const target = views.find(v => v.id === viewId) ? viewId : views[0]?.id;
    if (!target) return;

    currentAdminView = target;
    hideAllAdminViews();
    setViewElementsVisible(target, true);
    const activeEl = $(target);
    activeEl?.classList.add('active');

    const meta = getViewMeta(target);
    const titleEl = $('adminPageTitle');
    const subEl = $('adminPageSub');
    const branch = getCurrentBranch();
    if (titleEl) titleEl.textContent = (meta.icon ? meta.icon + ' ' : '') + meta.label;
    if (subEl) {
      const customSub = activeEl?.dataset?.viewSub || $('menuView')?.dataset?.viewSub;
      subEl.textContent = customSub || meta.label + (branch ? ' · ' + branch.name : '');
    }

    document.querySelectorAll('.admin-nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.adminView === target);
    });
    document.querySelectorAll('.admin-mobile-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.adminView === target);
    });

    if (target === 'stockPanel') renderStock();
    if (target === 'salesPanel') renderPosUI();
    if (target === 'reportsPanel') {
      renderOrders();
      renderProfitReport();
    }
    if (target === 'toolsPanel') populateCloudConfigForm();
    if (!opts.silent) {
      $('adminMain')?.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (window.innerWidth < 960) {
      $('adminSidebar')?.classList.remove('open');
      $('adminLayout')?.classList.remove('sidebar-open');
    }
  }

  function renderAdminNav() {
    const nav = $('adminNav');
    const mobile = $('adminMobileNav');
    const sidebar = $('adminSidebar');
    const pageHead = $('adminPageHead');
    const layout = $('adminLayout');
    const menuToggle = $('adminMenuToggle');
    const sellerQuick = isSellerQuick();
    const views = getAvailableViews();

    sidebar?.classList.toggle('hidden', sellerQuick);
    mobile?.classList.toggle('hidden', sellerQuick || !views.length);
    pageHead?.classList.toggle('hidden', sellerQuick);
    layout?.classList.toggle('has-sidebar', !sellerQuick && views.length > 0);
    $('app')?.classList.toggle('admin-shell-mode', !sellerQuick && views.length > 0);
    menuToggle?.classList.toggle('hidden', sellerQuick);

    const navHtml = views.map(v => `
      <button type="button" class="admin-nav-item${currentAdminView === v.id ? ' active' : ''}" data-admin-view="${v.id}">
        <span class="admin-nav-icon">${v.icon}</span>
        <span class="admin-nav-label">${escapeHtml(v.label)}</span>
      </button>
    `).join('');

    if (nav) {
      nav.innerHTML = navHtml;
      nav.querySelectorAll('.admin-nav-item').forEach(btn => {
        btn.addEventListener('click', () => switchAdminView(btn.dataset.adminView));
      });
    }
    if (mobile) {
      mobile.innerHTML = views.map(v => `
        <button type="button" class="admin-mobile-item${currentAdminView === v.id ? ' active' : ''}" data-admin-view="${v.id}">
          <span>${v.icon}</span><small>${escapeHtml(v.label)}</small>
        </button>
      `).join('');
      mobile.querySelectorAll('.admin-mobile-item').forEach(btn => {
        btn.addEventListener('click', () => switchAdminView(btn.dataset.adminView));
      });
    }
    updateNavBadges();
  }

  function switchSellerTab(tabId, opts = {}) {
    if (!isSellerQuick()) {
      switchAdminView(tabId);
      return;
    }
    hideAllAdminViews();
    setViewElementsVisible(tabId, true);
    $(tabId)?.classList.add('active');
    if (tabId === 'sellerOrdersPanel') {
      document.querySelectorAll('.seller-tab').forEach(btn => btn.classList.toggle('active', btn.dataset.sellerTab === tabId));
      renderOrders();
    } else if (tabId === 'stockPanel') {
      document.querySelectorAll('.seller-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.sellerTab === 'stockPanel');
      });
      renderStock();
    } else if (tabId === 'salesPanel') {
      const posTab = opts.posTab || posActiveTab || 'sell';
      switchPosTab(posTab, { silent: true });
      document.querySelectorAll('.seller-tab').forEach(btn => {
        if (btn.dataset.sellerTab === 'stockPanel') {
          btn.classList.toggle('active', false);
        } else if (btn.dataset.posTab) {
          btn.classList.toggle('active', btn.dataset.posTab === posTab);
        } else {
          btn.classList.toggle('active', btn.dataset.sellerTab === 'salesPanel' && posTab === 'sell');
        }
      });
      renderPosUI();
    }
    $('adminMain')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateSellerQuickUI() {
    if (!isSellerQuick()) return;
    const sales = getSalesLog().filter(x => isToday(x.at));
    const todayTotal = sales.reduce((s, x) => s + (Number(x.total) || 0), 0);
    const todayKg = Math.round(sales.reduce((s, x) => {
      if (x.unit === 'KG') return s + (Number(x.qty) || 0);
      return s;
    }, 0) * 10) / 10;
    const stock = computeStockStats();
    const stockLabel = stock.out ? stock.out + ' imeisha' : stock.low ? stock.low + ' chini' : 'Salama';
    const branch = getCurrentBranch();

    const strip = $('sellerTodayStrip');
    if (strip) {
      strip.innerHTML = `
        <div class="seller-strip-inner">
          <div>
            <span class="seller-strip-eyebrow">${escapeHtml(branch?.name || 'Mauzo')}</span>
            <strong class="seller-strip-total">TSH ${formatMoney(todayTotal)}</strong>
            <span class="seller-strip-meta">${sales.length} mauzo leo · ${todayKg || 0} KG</span>
          </div>
          <div class="seller-strip-stock seller-strip-stock-${stock.out ? 'danger' : stock.low ? 'warn' : 'ok'}">
            <span>Stock</span>
            <b>${escapeHtml(stockLabel)}</b>
          </div>
        </div>`;
    }

    const quickTotal = $('sellerQuickTotal');
    if (quickTotal) quickTotal.textContent = 'Leo: TSH ' + formatMoney(todayTotal);
  }

  function isSessionValid() {
    return !!getSession();
  }

  function createSession(user, role, branchId) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      user,
      role,
      branchId: role === 'seller' ? (branchId || '') : null,
      exp: Date.now() + 8 * 60 * 60 * 1000
    }));
  }

  function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
  }

  function applyRoleUI() {
    const s = getSession();
    const badge = $('roleBadge');
    const sessionBadge = $('sessionBadge');
    if (badge && s) {
      badge.textContent = ROLE_LABELS[s.role] || s.role;
      badge.className = 'role-badge role-' + s.role;
    }
    if (sessionBadge && s) {
      sessionBadge.textContent = isSellerQuick() ? '⚡ Mauzo Haraka' : '🔓 ' + (ROLE_LABELS[s.role] || s.role);
    }

    $('priceSection')?.classList.toggle('hidden', !hasPerm('prices'));
    $('priceForms')?.classList.toggle('hidden', !hasPerm('prices'));
    $('menuSection')?.classList.toggle('hidden', !hasPerm('menus'));
    $('customMenuSection')?.classList.toggle('hidden', !hasPerm('menus'));
    $('saveSection')?.classList.toggle('hidden', !hasPerm('save'));
    $('menuView')?.classList.toggle('hidden', !hasPerm('prices') && !hasPerm('menus'));
    $('salesItemsSection')?.classList.toggle('hidden', !hasPerm('sales_items'));
    const canEditStock = hasPerm('stock_add');
    const canViewStock = hasPerm('stock_view');
    $('stockPanel')?.classList.toggle('hidden', !canEditStock && !canViewStock);
    $('stockAlerts')?.classList.toggle('hidden', !canEditStock);
    const stockNote = $('stockPanelNote');
    if (stockNote) {
      stockNote.textContent = canEditStock
        ? 'Ongeza stock, fuatilia kilo zilizobaki — mauzo hupunguza otomatiki'
        : 'Muhtasari wa stock tu — huwezi kuhariri au kuongeza';
    }
    $('clearSalesBtn')?.classList.toggle('hidden', !hasPerm('sales_clear'));
    $('resetBtn')?.classList.toggle('hidden', !hasPerm('reset'));
    $('clearOrdersBtn')?.classList.toggle('hidden', !hasPerm('clear'));
    $('clearVisitsBtn')?.classList.toggle('hidden', !hasPerm('clear'));
    $('branchPanel')?.classList.toggle('hidden', !hasPerm('branches'));
    $('staffPanel')?.classList.toggle('hidden', !hasPerm('staff_manage'));
    $('toolsPanel')?.classList.toggle('hidden', !hasPerm('backup'));
    $('printEodBtn')?.classList.toggle('hidden', !hasPerm('eod'));
    $('dashNotice')?.classList.toggle('hidden', !hasPerm('branches') || getBranches().length <= 1);
    $('branchRegisterForm')?.classList.toggle('hidden', !hasPerm('branches'));
    $('registerBranchBtn')?.classList.toggle('hidden', !hasPerm('branches'));
    $('reportsPanel')?.classList.toggle('hidden', !hasPerm('reports'));
    $('dashboardPanel')?.classList.toggle('hidden', !hasPerm('dashboard'));
    $('salesPanel')?.classList.toggle('hidden', !hasPerm('sales'));
    document.querySelector('.dash-export-actions')?.classList.toggle('hidden', !hasPerm('export'));

    const sellerQuick = isSellerQuick();
    $('app')?.classList.toggle('seller-quick-mode', sellerQuick);
    $('sellerQuickBar')?.classList.toggle('hidden', !sellerQuick);
    $('sellerTodayStrip')?.classList.toggle('hidden', !sellerQuick);
    $('sellerPayQuick')?.classList.toggle('hidden', !sellerQuick);
    $('sellerTotalDisplay')?.classList.toggle('hidden', !sellerQuick);
    $('sellerMoreToggle')?.classList.toggle('hidden', !sellerQuick);
    $('dashboardPanel')?.classList.toggle('hidden', sellerQuick || !hasPerm('dashboard'));

    const paySelectField = document.querySelector('.field-pay-select');
    if (paySelectField) paySelectField.classList.toggle('hidden', sellerQuick);

    const salesTitle = $('salesPanelTitle');
    const salesNote = $('salesPanelNote');
    if (sellerQuick) {
      if (salesTitle) salesTitle.textContent = '⚡ Smart POS';
      if (salesNote) salesNote.textContent = 'Gusa bidhaa → kiasi → malipo → rekodi au ongeza kwenye risiti';
      document.querySelectorAll('.seller-optional').forEach(el => el.classList.add('hidden'));
      $('recordSaleBtn').textContent = saleCart.length ? '✓ Rekodi Risiti' : '✓ Rekodi Sasa';
      switchSellerTab('salesPanel', { posTab: 'sell' });
      updateSellerQuickUI();
      setSellerPayment($('salePayment')?.value || 'cash');
      renderSaleCart();
      renderPosUI();
    } else {
      if (salesTitle) salesTitle.textContent = '⚡ Smart POS';
      if (salesNote) salesNote.textContent = 'Mauzo, risiti, na stock — chagua bidhaa, ongeza kwenye risiti, rekodi malipo';
      document.querySelectorAll('.seller-optional').forEach(el => el.classList.remove('hidden'));
      $('recordSaleBtn').textContent = '✓ Rekodi Mauzo';
      renderSaleCart();
      renderPosUI();
    }

    document.querySelectorAll('#priceForms .panel').forEach(p => {
      p.classList.toggle('hidden', !hasPerm('prices'));
    });

    renderAdminNav();
    if (sellerQuick) {
      switchSellerTab(currentAdminView === 'stockPanel' ? 'stockPanel' : 'salesPanel');
    } else {
      const views = getAvailableViews();
      const preferred = views.find(v => v.id === currentAdminView) ? currentAdminView
        : views.find(v => v.id === 'dashboardPanel')?.id
        || views[0]?.id;
      if (preferred) switchAdminView(preferred, { silent: true });
    }
  }

  function updateNavBadges() {
    const pending = getOrders().filter(o => getOrderStatus(o) === 'pending').length;
    const show = pending > 0 && hasPerm('reports');
    const label = pending > 99 ? '99+' : String(pending);

    document.querySelectorAll('.admin-nav-item[data-admin-view="reportsPanel"]').forEach(btn => {
      let badge = btn.querySelector('.admin-nav-badge');
      if (show) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'admin-nav-badge';
          btn.appendChild(badge);
        }
        badge.textContent = label;
      } else if (badge) {
        badge.remove();
      }
    });

    document.querySelectorAll('.admin-mobile-item[data-admin-view="reportsPanel"]').forEach(btn => {
      let badge = btn.querySelector('.admin-mobile-badge');
      if (show) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'admin-mobile-badge';
          btn.appendChild(badge);
        }
        badge.textContent = label;
      } else if (badge) {
        badge.remove();
      }
    });
  }

  function updateSmartSyncBadge(at) {
    const el = $('smartSyncBadge');
    const btn = $('smartRefreshBtn');
    const sync = window.CleverSmartSync;
    const cloudOn = window.CleverCloudSync?.isEnabled?.() || window.CleverOrdersCloud?.isEnabled?.();
    if (!el || !cloudOn) {
      el?.classList.add('hidden');
      btn?.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    btn?.classList.remove('hidden');
    const when = at || sync?.getLastSyncAt?.() || 0;
    el.textContent = '🔄 ' + (sync?.formatAgo?.(when) || '—');
    el.title = 'Imesasishwa otomatiki kila sekunde 30 · bonyeza Sasisha kwa haraka';
  }

  function updateSmartAlertsBar() {
    const bar = $('smartAlertsBar');
    if (!bar) return;
    const alerts = [];
    const pending = getOrders().filter(o => getOrderStatus(o) === 'pending').length;
    if (pending && hasPerm('reports')) {
      alerts.push({
        type: 'orders',
        text: '🔔 ' + pending + ' oda zinasubiri',
        action: () => (isSellerQuick() ? null : switchAdminView('reportsPanel'))
      });
    }
    const stock = computeStockStats();
    if (stock.out && (hasPerm('stock_view') || hasPerm('stock_add'))) {
      alerts.push({
        type: 'stock',
        text: '📦 ' + stock.out + ' bidhaa zimeisha',
        action: () => switchAdminView(isSellerQuick() ? 'stockPanel' : 'stockPanel')
      });
    } else if (stock.low && (hasPerm('stock_view') || hasPerm('stock_add'))) {
      alerts.push({
        type: 'stock-warn',
        text: '📦 ' + stock.low + ' bidhaa stock chini',
        action: () => switchAdminView('stockPanel')
      });
    }
    if (!alerts.length) {
      bar.classList.add('hidden');
      bar.innerHTML = '';
      return;
    }
    bar.classList.remove('hidden');
    bar.innerHTML = alerts.map(a =>
      '<button type="button" class="smart-alert smart-alert-' + a.type + '">' + escapeHtml(a.text) + '</button>'
    ).join('');
    bar.querySelectorAll('button').forEach((btn, i) => {
      btn.addEventListener('click', () => alerts[i].action?.());
    });
  }

  function applySmartSyncDetail(d) {
    if (!d) return;
    updateSmartSyncBadge(d.at);
    if (d.orders) {
      cloudOrdersCache = d.orders;
      localStorage.setItem(ORDER_HISTORY_KEY, JSON.stringify(d.orders));
    }
    if (d.storageChanged > 0) refreshAllFromCloudStorage();
    else if (d.orders) {
      renderOrders();
      renderDashboard();
      updateNavBadges();
      updateSmartAlertsBar();
    }
    if (d.newOrders?.length && !d.silent) {
      showAdminToast('🔔 Oda mpya ' + d.newOrders.length + '! Angalia Ripoti → Oda', 'warn');
    } else if (d.storageChanged && !d.orders) {
      updateSmartAlertsBar();
      updateSellerQuickUI();
    }
    updateCloudBadge();
  }

  function initSmartSync() {
    const sync = window.CleverSmartSync;
    if (!sync) return;
    if (smartSyncListener) {
      document.removeEventListener('clever-smart-sync', smartSyncListener);
    }
    smartSyncListener = e => applySmartSyncDetail(e.detail);
    document.addEventListener('clever-smart-sync', smartSyncListener);
    if (!sync.isRunning()) sync.start();
    if (smartSyncBadgeTimer) clearInterval(smartSyncBadgeTimer);
    smartSyncBadgeTimer = setInterval(() => updateSmartSyncBadge(), 8000);
    updateSmartSyncBadge();
    $('smartRefreshBtn')?.classList.toggle('hidden', !(window.CleverCloudSync?.isEnabled?.() || window.CleverOrdersCloud?.isEnabled?.()));
  }

  function stopSmartSync() {
    window.CleverSmartSync?.stop();
    if (smartSyncBadgeTimer) {
      clearInterval(smartSyncBadgeTimer);
      smartSyncBadgeTimer = null;
    }
    if (smartSyncListener) {
      document.removeEventListener('clever-smart-sync', smartSyncListener);
      smartSyncListener = null;
    }
  }

  async function manualSmartRefresh() {
    const btn = $('smartRefreshBtn');
    const badge = $('smartSyncBadge');
    btn?.classList.add('syncing');
    badge?.classList.add('syncing');
    try {
      const detail = await window.CleverSmartSync?.tick({ silent: false });
      if (detail) applySmartSyncDetail(detail);
      else refreshAllFromCloudStorage();
      showAdminToast('✓ Data imesasishwa');
    } catch (err) {
      showAdminToast('Imeshindwa kusasisha: ' + (err.message || 'jaribu tena'), 'warn');
    } finally {
      btn?.classList.remove('syncing');
      badge?.classList.remove('syncing');
    }
  }

  function refreshAllFromCloudStorage() {
    render();
    renderDashboard();
    renderUsers();
    renderOrders();
    renderVisits();
    renderSales();
    initSalesItems();
    migrateStockFields();
    populateSaleItemSelect();
    renderSalesItems();
    renderStock();
    renderPosUI();
    renderBranches();
    renderStaffManagement();
    renderSaleCart();
    updateSellerQuickUI();
    updateNavBadges();
    updateSmartAlertsBar();
    renderProfitReport();
  }

  async function initCloudStorage() {
    const sync = window.CleverCloudSync;
    if (cloudStorageUnsub) {
      cloudStorageUnsub();
      cloudStorageUnsub = null;
    }
    if (!sync?.isEnabled()) return;
    try {
      await sync.syncBootstrap();
      cloudStorageUnsub = sync.onRemoteChange(() => refreshAllFromCloudStorage());
      updateCloudBadge();
      return true;
    } catch (err) {
      console.warn('Cloud storage bootstrap failed', err);
      sync.flushPending?.().catch(() => {});
      updateCloudBadge();
      return false;
    }
  }

  async function showApp() {
    initStaffAccounts();
    initBranches();
    migrateBranchData();
    initStaffBranches();
    getBranches().forEach(b => initSalesItemsForBranch(b.id));
    applySessionBranch();
    $('login')?.classList.add('hidden');
    $('app')?.classList.remove('hidden');

    await initCloudStorage();
    initCloudOrders();
    initSmartSync();

    applyRoleUI();
    populateBranchSelect();
    updateBranchBar();
    refreshAllFromCloudStorage();
    populateCloudConfigForm();
  }

  function showLogin() {
    $('login')?.classList.remove('hidden');
    $('app')?.classList.add('hidden');
  }

  function applySellerEntry() {
    if (new URLSearchParams(window.location.search).get('seller') !== '1') return;
    const subtitle = document.querySelector('.login-sub');
    const submit = document.querySelector('#loginForm button[type="submit"]');
    if (subtitle) subtitle.textContent = 'Ingia kwa akaunti ya Muuzaji ili uanze kuuza haraka.';
    if (submit) submit.textContent = '⚡ Ingia Mauzo Haraka →';
    $('username')?.setAttribute('placeholder', 'Jina la akaunti ya muuzaji');
    document.title = 'Clever Kitimoto — Mauzo Haraka';
  }

  async function login() {
    const now = Date.now();
    if (now < lockedUntil) {
      const sec = Math.ceil((lockedUntil - now) / 1000);
      setError('Umejaribu mara nyingi. Subiri sekunde ' + sec + '.');
      return;
    }

    const loginName = ($('username')?.value || '').trim().toLowerCase();
    const pass = $('password')?.value || '';

    if (!loginName || !pass) {
      setError('Weka username au barua pepe pamoja na nenosiri.');
      return;
    }
    // Support staff usernames created by the admin portal as login aliases.
    // The password is still checked by Supabase Auth; local account data is only
    // used to resolve a username to its Auth email, never to authenticate.
    const usernameEmails = { admin: 'clever@gmail.com', clever: 'clever@gmail.com' };
    const staffMatch = loginName.includes('@') ? null : getAllAccounts().find(account =>
      String(account.user || '').trim().toLowerCase() === loginName && account.email
    );
    const email = loginName.includes('@') ? loginName : (staffMatch?.email || usernameEmails[loginName]);
    if (!email) {
      setError('Username hii haijaunganishwa na akaunti ya barua pepe.');
      return;
    }
    const cfg = window.CleverOrdersCloud?.config?.();
    const sb = window.supabase?.createClient && cfg?.supabaseUrl && cfg?.supabaseAnonKey
      ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
    if (!sb) { setError('Supabase haijaunganishwa. Wasiliana na Admin.'); return; }
    let data;
    let error;
    try {
      ({ data, error } = await sb.auth.signInWithPassword({ email, password: pass }));
    } catch (err) {
      console.error('Supabase sign-in failed', err);
      setError('Imeshindikana kuwasiliana na Supabase. Angalia intaneti kisha ujaribu tena.');
      return;
    }
    const user = data?.user;
    const role = user?.app_metadata?.role;
    const branchId = user?.app_metadata?.branch_id || '';
    if (error || !user || !['admin', 'manager', 'seller'].includes(role)) {
      if (user) await sb.auth.signOut();
      setError(error ? 'Barua pepe au nenosiri si sahihi.' : 'Akaunti haina jukumu lililoruhusiwa. Wasiliana na Admin.');
      $('password').value = '';
      $('password')?.focus();
      return;
    }
    if (role === 'seller' && !branchId) {
      await sb.auth.signOut();
      setError('Akaunti ya muuzaji haina tawi lililowekwa. Wasiliana na Admin.');
      return;
    }
    attempts = 0;
    setError('');
    createSession(user.email, role, branchId);
    showApp();
  }

  async function sendPasswordRecovery() {
    const loginName = ($('username')?.value || '').trim().toLowerCase();
    if (!loginName) {
      setError('Weka barua pepe yako ya kazi kwenye sehemu ya username kwanza.');
      $('username')?.focus();
      return;
    }
    const usernameEmails = { admin: 'clever@gmail.com', clever: 'clever@gmail.com' };
    const staffMatch = loginName.includes('@') ? null : getAllAccounts().find(account =>
      String(account.user || '').trim().toLowerCase() === loginName && account.email
    );
    const email = loginName.includes('@') ? loginName : (staffMatch?.email || usernameEmails[loginName]);
    if (!email) {
      setError('Username hii haina barua pepe iliyounganishwa. Tumia barua pepe yako ya kazi.');
      return;
    }
    const cfg = window.CleverOrdersCloud?.config?.();
    const sb = window.supabase?.createClient && cfg?.supabaseUrl && cfg?.supabaseAnonKey
      ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
    if (!sb) { setError('Supabase haijaunganishwa. Wasiliana na Admin.'); return; }

    const button = $('forgotPassword');
    if (button) button.disabled = true;
    try {
      const redirectTo = new URL('admin.html', window.location.href).href;
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
      setError('');
      alert('Ikiwa akaunti ipo, kiungo cha kubadilisha nenosiri kimetumwa kwenye barua pepe hiyo. Angalia pia Spam.');
    } catch (err) {
      console.error('Password recovery request failed', err);
      setError('Imeshindikana kutuma kiungo. Hakikisha barua pepe ni sahihi na jaribu tena.');
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function handlePasswordRecovery() {
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const recovery = params.get('type') === 'recovery' || hash.get('type') === 'recovery';
    if (!recovery) return;

    const cfg = window.CleverOrdersCloud?.config?.();
    const sb = window.supabase?.createClient && cfg?.supabaseUrl && cfg?.supabaseAnonKey
      ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
    if (!sb) { setError('Supabase haijaunganishwa. Kiungo hakijaweza kufunguliwa.'); return; }

    const { data, error } = await sb.auth.getSession();
    if (error || !data?.session) {
      setError('Kiungo cha kubadilisha nenosiri kimeisha muda au si sahihi. Omba kiungo kipya.');
      return;
    }
    const password = window.prompt('Weka nenosiri jipya (angalau herufi 6):');
    if (password === null) return;
    if (password.length < 6) {
      setError('Nenosiri jipya lazima liwe na angalau herufi 6. Fungua kiungo tena kujaribu.');
      return;
    }
    const result = await sb.auth.updateUser({ password });
    if (result.error) {
      setError('Nenosiri halikubadilika. Fungua kiungo kipya na ujaribu tena.');
      return;
    }
    await sb.auth.signOut();
    history.replaceState(null, '', window.location.pathname);
    $('username').value = result.data?.user?.email || '';
    setError('Nenosiri limebadilishwa. Sasa ingia kwa nenosiri jipya.');
  }

  function logout() {
    if (!confirm('Toka kwenye Admin?')) return;
    window.CleverOrdersCloud?.stopSync();
    window.CleverOrdersCloud?.stopSalesSync();
    window.CleverCloudSync?.stopSync();
    stopSmartSync();
    const cfg = window.CleverOrdersCloud?.config?.();
    if (window.supabase?.createClient && cfg?.supabaseUrl && cfg?.supabaseAnonKey) {
      window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey).auth.signOut().catch(() => {});
    }
    cloudOrdersCache = null;
    cloudOrdersUnsub = null;
    cloudSalesCache = null;
    cloudSalesUnsub = null;
    clearSession();
    showLogin();
    $('password').value = '';
    setError('');
  }

  function togglePassword() {
    const input = $('password');
    const btn = $('togglePass');
    if (!input || !btn) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? '🙈' : '👁';
    btn.setAttribute('aria-label', show ? 'Ficha nenosiri' : 'Onyesha nenosiri');
  }

  function render() {
    const d = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    let out = '';
    for (const [g, items] of Object.entries(groups)) {
      out += `<div class="panel"><h2>${g === 'Sides' ? 'Vionjo vya pembeni' : g}</h2>`;
      if (g === 'Sides') out += '<p class="panel-note">Badilisha jina au bei ya kila kiambatanisho. Bonyeza Save Changes ili wateja waone mabadiliko.</p>';
      out += '<div class="grid">';
      for (const [k, l, v] of items) {
        if (g === 'Sides') {
          const nameKey = 'sideName_' + k;
          out += `<div class="field"><label>Jina la kiambatanisho</label><input data-side-name-key="${nameKey}" value="${escapeHtml(d[nameKey] || l)}"></div>`;
          out += `<div class="field"><label>Bei ya ${escapeHtml(d[nameKey] || l)} (TSH)</label><input data-key="${k}" inputmode="numeric" value="${escapeHtml(d[k] || v)}"></div>`;
        } else {
          out += `<div class="field"><label>${l}</label><input data-key="${k}" value="${d[k] || v}"></div>`;
        }
      }
      out += '</div></div>';
    }
    $('priceForms').innerHTML = out;
    renderCustom();
    applyRoleUI();
  }

  function normalisePrice(value) {
    const clean = String(value ?? '').replace(/TSH/gi, '').replace(/,/g, '').trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) return null;
    const amount = Number(clean);
    if (!Number.isFinite(amount) || amount < 0) return null;
    return String(Math.round(amount));
  }

  async function saveToStorage(key, value) {
    const cloud = window.CleverCloudSync;
    if (!cloud?.isEnabled?.()) throw new Error('Unganisha Supabase kwanza. Data haijahifadhiwa kwenye database.');
    const saved = await cloud.pushKey(key, value);
    if (!saved) throw new Error('Supabase haijakubali kuhifadhi data.');
    cloud.cacheLocal(key, value);
  }

  async function saveDatabaseFirst(key, value) {
    const sync = window.CleverCloudSync;
    if (!sync?.isEnabled?.()) {
      throw new Error('Supabase haijaunganishwa');
    }
    const saved = await sync.pushKey(key, value);
    if (!saved) throw new Error('Haikuweza kufikia Supabase');
    // This is only a fast, offline cache. Supabase has already accepted the
    // data above and remains the source of truth for branches.
    sync.cacheLocal(key, value);
  }

  async function save() {
    if (!hasPerm('save')) { alert('Huna ruhusa ya kuhifadhi bei.'); return; }
    const d = {};
    const invalid = [];
    document.querySelectorAll('[data-key]').forEach(i => {
      const price = normalisePrice(i.value);
      if (price === null) invalid.push(i.previousElementSibling?.textContent || 'bei');
      else d[i.dataset.key] = price;
    });
    document.querySelectorAll('[data-side-name-key]').forEach(input => {
      const name = input.value.trim();
      if (!name || name.length > 60) invalid.push('jina la kiambatanisho');
      else d[input.dataset.sideNameKey] = name;
    });
    if (invalid.length) {
      alert('Weka bei sahihi (namba isiyo hasi) kwenye: ' + invalid.join(', '));
      return;
    }

    const button = $('saveBtn');
    const oldLabel = button?.innerHTML;
    if (button) { button.disabled = true; button.textContent = '⏳ Inahifadhi...'; }
    try {
      await saveToStorage(KEY, d);
      render();
    } catch (err) {
      console.error('Could not save menu prices online', err);
      alert('Bei hazijahifadhiwa. Database haikukubali mabadiliko; jaribu tena baada ya kuangalia Supabase na intaneti.');
      return;
    }
    try {
      // Keep the POS price list aligned with the menu as soon as prices change.
      if (hasPerm('sales_items')) await syncMenuPricesToPos();
      alert('Bei za menu na POS zimehifadhiwa database.');
    } catch (err) {
      console.error('Menu prices saved but POS price sync failed', err);
      alert('Bei za menu zimehifadhiwa database, lakini POS haijasawazishwa: ' + (err.message || 'Jaribu tena.'));
    } finally {
      if (button) { button.disabled = false; button.innerHTML = oldLabel; }
    }
  }

  function resetPrices() {
    if (!hasPerm('reset')) return;
    if (confirm('Rudisha bei zote kwenye default?')) {
      localStorage.removeItem(KEY);
      render();
    }
  }

  function getCustom() {
    try { return JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]'); } catch { return []; }
  }

  async function addMenu() {
    if (!hasPerm('menus')) return;
    const name = $('newName').value.trim();
    const category = $('newCategory').value;
    const price = normalisePrice($('newPrice').value);
    const size = $('newSize').value.trim();
    const desc = $('newDesc').value.trim();
    const image = $('newImage').value.trim();
    const addToPos = $('newAddToPos')?.checked !== false;
    const unit = $('newUnit')?.value || 'Kifurushi';
    const costPrice = Math.max(0, parseInt($('newCost')?.value, 10) || 0);
    const stock = parseFloat($('newStock')?.value);
    const lowStock = parseFloat($('newLowStock')?.value);
    if (!name || price === null || price === '0') { alert('Tafadhali weka jina la menu na bei sahihi.'); return; }
    const branchId = addToPos ? requireSingleBranch('kuongeza menu kwenye POS') : null;
    if (addToPos && !branchId) return;
    const list = getCustom();
    if (list.some(x => String(x.name || '').trim().toLowerCase() === name.toLowerCase() && x.active !== false)) {
      alert('Menu yenye jina hili ipo tayari. Badilisha jina au futa menu ya zamani kwanza.');
      return;
    }
    const menu = { id: Date.now().toString(), name, category, price, size, desc, image, active: true, posItems: {} };
    const button = $('addMenuBtn');
    const oldLabel = button?.innerHTML;
    if (button) { button.disabled = true; button.textContent = '⏳ Inaongeza...'; }
    try {
      if (addToPos) {
        const item = await addMenuToPosItem(menu, { branchId, unit, costPrice, stock, lowStock });
        if (item) menu.posItems[branchId] = item.id;
      }
      list.push(menu);
      await saveToStorage(CUSTOM_KEY, list);
      ['newName', 'newPrice', 'newSize', 'newCost', 'newStock', 'newLowStock', 'newDesc', 'newImage'].forEach(id => { if ($(id)) $(id).value = ''; });
      renderCustom();
      populateSaleItemSelect();
      renderSalesItems();
      renderStock();
      alert('Menu imehifadhiwa kwenye database, POS na stock.');
    } catch (err) {
      console.error('Could not save custom menu online', err);
      renderCustom();
      alert('Menu haijahifadhiwa database. Angalia Supabase na ujaribu tena.');
    } finally {
      if (button) { button.disabled = false; button.innerHTML = oldLabel; }
    }
  }

  async function addMenuToPosItem(menu, options) {
    const branchId = options?.branchId || getCurrentBranchId();
    const list = loadSalesItemsForBranch(branchId);
    const existing = list.find(x => String(x.name || '').trim().toLowerCase() === String(menu.name || '').trim().toLowerCase() && x.active !== false);
    if (existing) {
      showAdminToast('Menu ipo tayari kwenye POS: ' + menu.name, 'warn');
      return existing;
    }
    const def = defaultStockForUnit(options.unit);
    const item = {
      id: 'si-menu-' + menu.id + '-' + Date.now(),
      name: menu.name,
      category: menu.category === 'Other' ? 'Nyingine' : menu.category,
      unit: options.unit,
      price: parseInt(menu.price, 10),
      costPrice: options.costPrice,
      stock: Number.isFinite(options.stock) && options.stock >= 0 ? options.stock : def.stock,
      lowStock: Number.isFinite(options.lowStock) && options.lowStock >= 0 ? options.lowStock : def.lowStock,
      trackStock: true,
      active: true,
      sourceMenuId: menu.id
    };
    list.push(item);
    await saveDatabaseFirst(branchStorageKey(SALES_ITEMS_KEY, branchId), list);
    return item;
  }

  function renderCustom() {
    const el = $('customMenus');
    if (!el) return;
    const list = getCustom();
    if (!list.length) { el.innerHTML = '<div class="empty">Bado hujaongeza menu mpya.</div>'; return; }
    el.innerHTML = list.map(x => `
      <div class="custom-row">
        <div><b>${escapeHtml(x.name)}</b><div class="mini">${escapeHtml(x.category)} · ${escapeHtml(x.size || '')} · TSH ${escapeHtml(x.price)}${Object.keys(x.posItems || {}).length ? ' · ✓ POS & stock' : ''}</div></div>
        <button class="btn btn-delete" type="button" data-delete="${escapeHtml(x.id)}">🗑 Delete</button>
      </div>
    `).join('');
    el.querySelectorAll('[data-delete]').forEach(btn => {
      btn.addEventListener('click', () => deleteMenu(btn.dataset.delete));
    });
  }

  async function deleteMenu(id) {
    if (!confirm('Futa menu hii?')) return;
    const menu = getCustom().find(x => x.id === id);
    const list = getCustom().filter(x => x.id !== id);
    try {
      // A deleted public menu must not remain sellable by accident in POS.
      for (const [branchId, itemId] of Object.entries(menu?.posItems || {})) {
        const items = loadSalesItemsForBranch(branchId).map(item =>
          item.id === itemId ? { ...item, active: false } : item
        );
        await saveDatabaseFirst(branchStorageKey(SALES_ITEMS_KEY, branchId), items);
      }
      await saveToStorage(CUSTOM_KEY, list);
      renderCustom();
      populateSaleItemSelect();
      renderSalesItems();
      renderStock();
    } catch (err) {
      console.error('Could not delete custom menu online', err);
      renderCustom();
      alert('Menu imeondolewa kwenye kifaa hiki, lakini mabadiliko hayajahifadhiwa mtandaoni.');
    }
  }

  const DEFAULT_SALES_ITEMS = [
    { name: 'Choma', category: 'Choma', unit: 'KG', price: 18000, costPrice: 12000, stock: 20, lowStock: 3 },
    { name: 'Choma ya Foil', category: 'Choma ya Foil', unit: 'KG', price: 18000, costPrice: 12000, stock: 20, lowStock: 3 },
    { name: 'Rosti', category: 'Rosti', unit: 'KG', price: 17000, costPrice: 11000, stock: 20, lowStock: 3 },
    { name: 'Kavu', category: 'Kavu', unit: 'KG', price: 17000, costPrice: 11000, stock: 20, lowStock: 3 },
    { name: '½ KG Mix', category: 'Mix', unit: 'Kifurushi', price: 25000, costPrice: 16000, stock: 12, lowStock: 2 },
    { name: '1 KG Mix', category: 'Mix', unit: 'Kifurushi', price: 35000, costPrice: 22000, stock: 10, lowStock: 2 },
    { name: 'Kisinia Single', category: 'Kisinia', unit: 'Kifurushi', price: 20000, costPrice: 13000, stock: 15, lowStock: 3 },
    { name: 'Kisinia Couple', category: 'Kisinia', unit: 'Kifurushi', price: 35000, costPrice: 22000, stock: 10, lowStock: 2 },
    { name: 'Kisinia Family', category: 'Kisinia', unit: 'Kifurushi', price: 65000, costPrice: 42000, stock: 6, lowStock: 1 },
    { name: 'Chipsi Kavu', category: 'Sides', unit: 'Sahani', price: 2000, costPrice: 800, stock: 40, lowStock: 8 },
    { name: 'Chipsi Yai', category: 'Sides', unit: 'Sahani', price: 3000, costPrice: 1200, stock: 30, lowStock: 6 },
    { name: 'Ugali', category: 'Sides', unit: 'Kipande', price: 1000, costPrice: 400, stock: 50, lowStock: 10 },
    { name: 'Ndizi', category: 'Sides', unit: 'Kipande', price: 500, costPrice: 200, stock: 60, lowStock: 12 }
  ];

  function getSalesItems() {
    try {
      if (isAllBranchesMode()) {
        const items = [];
        getBranches().forEach(b => {
          loadSalesItemsForBranch(b.id).filter(x => x.active !== false).forEach(x => {
            items.push({ ...x, branchId: b.id, branchName: b.name });
          });
        });
        return items;
      }
      const saved = loadBranchData(SALES_ITEMS_KEY, '[]');
      return Array.isArray(saved) ? saved.filter(x => x.active !== false) : [];
    } catch {
      return [];
    }
  }

  function getAllSalesItems() {
    try {
      if (isAllBranchesMode()) {
        const items = [];
        getBranches().forEach(b => {
          loadSalesItemsForBranch(b.id).forEach(x => {
            items.push({ ...x, branchId: b.id, branchName: b.name });
          });
        });
        return items;
      }
      const saved = loadBranchData(SALES_ITEMS_KEY, '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function initSalesItems() {
    if (getAllSalesItems().length) return;
    initSalesItemsForBranch(getCurrentBranchId());
  }

  function defaultStockForUnit(unit) {
    if (unit === 'KG') return { stock: 20, lowStock: 3 };
    if (unit === 'Kifurushi') return { stock: 10, lowStock: 2 };
    return { stock: 30, lowStock: 5 };
  }

  function migrateStockFields() {
    if (isAllBranchesMode()) {
      getBranches().forEach(b => migrateStockFieldsForBranch(b.id));
      return;
    }
    migrateStockFieldsForBranch(getCurrentBranchId());
  }

  function migrateStockFieldsForBranch(branchId) {
    const list = loadSalesItemsForBranch(branchId);
    let changed = false;
    const migrated = list.map(x => {
      if (x.stock != null && x.lowStock != null && x.trackStock != null) return x;
      changed = true;
      const def = defaultStockForUnit(x.unit);
      return {
        ...x,
        stock: x.stock != null ? x.stock : def.stock,
        lowStock: x.lowStock != null ? x.lowStock : def.lowStock,
        trackStock: x.trackStock !== false
      };
    });
    if (changed) saveBranchData(SALES_ITEMS_KEY, migrated, branchId);
  }

  function getStockLog() {
    try {
      if (isAllBranchesMode()) {
        return loadAllBranchesData(STOCK_LOG_KEY, []);
      }
      const saved = loadBranchData(STOCK_LOG_KEY, '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  // Expenses are stored per branch just like stock and sales. This makes the
  // profit figure usable for a real outlet instead of only showing food cost.
  function getExpenses() {
    try {
      if (isAllBranchesMode()) return loadAllBranchesData(EXPENSES_KEY, []);
      const saved = loadBranchData(EXPENSES_KEY, '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function addExpense() {
    if (!hasPerm('expenses')) return;
    const branchId = requireSingleBranch('kuongeza gharama');
    if (!branchId) return;
    const amount = Math.round(Number($('expenseAmount')?.value) || 0);
    const category = $('expenseCategory')?.value || 'Nyingine';
    const note = ($('expenseNote')?.value || '').trim();
    const dateValue = $('expenseDate')?.value;
    if (amount <= 0) {
      showAdminToast('Weka kiasi sahihi cha gharama.', 'warn');
      $('expenseAmount')?.focus();
      return;
    }
    const branch = getBranchById(branchId);
    const at = dateValue ? new Date(dateValue + 'T12:00:00').toISOString() : new Date().toISOString();
    const list = loadBranchDataFor(EXPENSES_KEY, branchId, []);
    list.unshift({
      id: 'exp-' + Date.now(), at, amount, category, note,
      user: getSession()?.user || 'staff', branchId,
      branchName: branch?.name || ''
    });
    if (list.length > 500) list.length = 500;
    saveBranchData(EXPENSES_KEY, list, branchId);
    if ($('expenseAmount')) $('expenseAmount').value = '';
    if ($('expenseNote')) $('expenseNote').value = '';
    renderProfitReport();
    renderDashboard();
    showAdminToast('✓ Gharama imehifadhiwa kwa ' + (branch?.name || 'tawi hili'));
  }

  function deleteExpense(id) {
    if (!hasPerm('expenses')) return;
    const expense = getExpenses().find(x => x.id === id);
    if (!expense || !confirm('Futa gharama hii?')) return;
    const branchId = expense.branchId || getCurrentBranchId();
    const list = loadBranchDataFor(EXPENSES_KEY, branchId, []).filter(x => x.id !== id);
    saveBranchData(EXPENSES_KEY, list, branchId);
    renderProfitReport();
    renderDashboard();
    showAdminToast('Gharama imefutwa.');
  }

  function getStockStatus(item) {
    if (!item || item.trackStock === false) return 'untracked';
    const stock = Number(item.stock) || 0;
    const low = Number(item.lowStock) || 0;
    if (stock <= 0) return 'out';
    if (stock <= low) return 'low';
    return 'ok';
  }

  function stockStatusLabel(status) {
    return ({ ok: 'Salama', low: 'Chini', out: 'Imeisha', untracked: '—' }[status] || '—');
  }

  function formatStockQty(n, unit) {
    const v = Math.round(Number(n) * 100) / 100;
    return v + ' ' + (unit || '');
  }

  function stockQuantityIsValid(item, qty) {
    if (!item || !Number.isFinite(qty) || qty <= 0) return false;
    return item.unit === 'KG' || item.unit === 'Lita' || Number.isInteger(qty);
  }

  function saveSalesItemsList(list, branchId) {
    const bid = branchId || findItemBranchId(list[0]?.id) || getCurrentBranchId();
    if (bid === ALL_BRANCHES_ID) return;
    saveBranchData(SALES_ITEMS_KEY, list, bid);
  }

  function updateItemStock(itemId, delta, type, note, ref, targetBranchId) {
    const branchId = targetBranchId || findItemBranchId(itemId);
    if (branchId === ALL_BRANCHES_ID) return null;
    const list = loadSalesItemsForBranch(branchId);
    const idx = list.findIndex(x => x.id === itemId && x.active !== false);
    if (idx < 0) return null;
    const item = list[idx];
    if (item.trackStock === false) return item;

    const before = Number(item.stock) || 0;
    const after = Math.max(0, Math.round((before + delta) * 100) / 100);
    list[idx] = { ...item, stock: after };
    saveBranchData(SALES_ITEMS_KEY, list, branchId);

    const session = getSession();
    const branch = getBranchById(branchId);
    const log = loadBranchDataFor(STOCK_LOG_KEY, branchId, []);
    const stockLog = Array.isArray(log) ? log : [];
    stockLog.unshift({
      id: 'stk-' + Date.now(),
      at: new Date().toISOString(),
      type,
      itemId,
      itemName: item.name,
      unit: item.unit,
      qty: Math.abs(delta),
      delta,
      before,
      after,
      note: note || '',
      ref: ref || '',
      user: session?.user || 'staff',
      branchId: branch?.id || branchId,
      branchName: branch?.name || ''
    });
    if (stockLog.length > 500) stockLog.length = 500;
    saveBranchData(STOCK_LOG_KEY, stockLog, branchId);

    return { ...list[idx], branchId, branchName: branch?.name };
  }

  function addStockToItem(itemId, qty, note) {
    if (!hasPerm('stock_add')) {
      showAdminToast('Huna ruhusa ya kuongeza stock.', 'warn');
      return null;
    }
    const amount = parseFloat(qty);
    const item = getAllSalesItems().find(x => x.id === itemId && x.active !== false);
    if (!stockQuantityIsValid(item, amount)) {
      showAdminToast(item && !['KG', 'Lita'].includes(item.unit) ? 'Weka idadi kamili ya bidhaa.' : 'Weka kiasi cha stock sahihi.', 'warn');
      return null;
    }
    const updated = updateItemStock(itemId, amount, 'in', note || 'Ongezeko la stock');
    if (updated) {
      populateSaleItemSelect();
      renderSalesItems();
      renderStock();
      renderDashboard();
      showAdminToast('✓ Stock imepokelewa: ' + updated.name + ' → ' + formatStockQty(updated.stock, updated.unit));
    }
    return updated;
  }

  function recordWastage(itemId) {
    showWastageDialog(itemId);
  }

  function showBranchStockDialog() {
    if (!hasPerm('stock_add')) return;
    const branches = isBranchLocked() ? getBranches().filter(b => b.id === getAssignedBranchId()) : getBranches();
    const body = $('adminDialogBody');
    const dialog = $('adminDialog');
    const okBtn = $('adminDialogOk');
    if (!branches.length || !body || !dialog || !okBtn) return;
    const initialBranch = branches.some(b => b.id === getCurrentBranchId()) ? getCurrentBranchId() : branches[0].id;
    body.innerHTML = `<div class="edit-sale-dialog"><h3 class="ssd-title" id="adminDialogTitle">➕ Ongeza Stock kwa Tawi</h3><p class="ssd-sub">Chagua tawi, bidhaa, na kiasi. Stock itahifadhiwa kwenye tawi hilo pekee.</p><div class="edit-sale-grid"><label class="field field-wide"><span>Tawi</span><select id="branchStockBranch">${branches.map(b => `<option value="${escapeHtml(b.id)}"${b.id === initialBranch ? ' selected' : ''}>${escapeHtml(b.name)}</option>`).join('')}</select></label><label class="field field-wide"><span>Bidhaa</span><select id="branchStockItem"></select></label><label class="field"><span>Kiasi cha kuongeza</span><input id="branchStockQty" type="number" min="0.01" step="0.01" placeholder="Mfano: 5"></label><label class="field field-wide"><span>Maelezo (hiari)</span><input id="branchStockNote" placeholder="Mfano: Stock mpya imefika"></label></div></div>`;
    const itemSelect = $('branchStockItem');
    const fillItems = () => {
      const branchId = $('branchStockBranch')?.value;
      const items = loadSalesItemsForBranch(branchId).filter(x => x.active !== false && x.trackStock !== false);
      itemSelect.innerHTML = items.length ? items.map(x => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)} — iliyopo: ${escapeHtml(formatStockQty(x.stock, x.unit))}</option>`).join('') : '<option value="">Hakuna bidhaa za stock kwenye tawi hili</option>';
    };
    fillItems();
    $('branchStockBranch')?.addEventListener('change', fillItems);
    $('adminDialogCancel')?.classList.remove('hidden');
    okBtn.textContent = '💾 Hifadhi Stock';
    if (adminDialogOkHandler) okBtn.removeEventListener('click', adminDialogOkHandler);
    adminDialogOkHandler = () => {
      const branchId = $('branchStockBranch')?.value;
      const itemId = $('branchStockItem')?.value;
      const qty = parseFloat($('branchStockQty')?.value);
      const note = ($('branchStockNote')?.value || '').trim();
      const item = loadSalesItemsForBranch(branchId).find(x => x.id === itemId && x.active !== false);
      if (!branchId || !itemId || !stockQuantityIsValid(item, qty)) { showAdminToast(item && !['KG', 'Lita'].includes(item.unit) ? 'Weka idadi kamili ya bidhaa.' : 'Chagua tawi, bidhaa na kiasi sahihi.', 'warn'); return; }
      const updated = updateItemStock(itemId, qty, 'in', note || 'Ongezeko la stock kwa tawi', '', branchId);
      if (!updated) { showAdminToast('Imeshindwa kuhifadhi stock.', 'warn'); return; }
      closeAdminDialog();
      if (branchId === getCurrentBranchId()) { populateSaleItemSelect(); renderSalesItems(); renderStock(); renderDashboard(); }
      showAdminToast('✓ Stock imehifadhiwa: ' + updated.name + ' — ' + (getBranchById(branchId)?.name || 'Tawi'));
    };
    dialog.classList.add('open');
    dialog.setAttribute('aria-hidden', 'false');
  }

  let stockAdjustmentItemId = null;

  function showStockAdjustmentDialog(itemId) {
    if (!hasPerm('stock_add')) return;
    const item = getAllSalesItems().find(x => x.id === itemId && x.active !== false);
    const body = $('adminDialogBody');
    const dialog = $('adminDialog');
    const okBtn = $('adminDialogOk');
    if (!item || !body || !dialog || !okBtn) return;
    stockAdjustmentItemId = itemId;
    body.innerHTML = `
      <div class="edit-sale-dialog">
        <h3 class="ssd-title" id="adminDialogTitle">✏ Rekebisha Stock</h3>
        <p class="ssd-sub"><b>${escapeHtml(item.name)}</b> · Iliyopo sasa: ${escapeHtml(formatStockQty(item.stock, item.unit))}</p>
        <div class="edit-sale-grid">
          <label class="field"><span>Stock halisi iliyopo (${escapeHtml(item.unit)})</span>
          <input id="adjustStockValue" type="number" min="0" step="${item.unit === 'KG' || item.unit === 'Lita' ? '0.01' : '1'}" value="${Number(item.stock) || 0}">
          </label>
          <label class="field field-wide"><span>Sababu ya marekebisho</span>
            <input id="adjustStockNote" placeholder="Mfano: Hesabu ya stoo ya jioni">
          </label>
        </div>
      </div>`;
    $('adminDialogCancel')?.classList.remove('hidden');
    okBtn.textContent = '💾 Hifadhi Stock';
    if (adminDialogOkHandler) okBtn.removeEventListener('click', adminDialogOkHandler);
    adminDialogOkHandler = () => saveStockAdjustment();
    dialog.classList.add('open');
    dialog.setAttribute('aria-hidden', 'false');
  }

  function saveStockAdjustment() {
    if (!stockAdjustmentItemId || !hasPerm('stock_add')) return;
    const item = getAllSalesItems().find(x => x.id === stockAdjustmentItemId && x.active !== false);
    const target = Number($('adjustStockValue')?.value);
    const note = ($('adjustStockNote')?.value || '').trim();
    if (!item || !Number.isFinite(target) || target < 0 || (item.unit !== 'KG' && item.unit !== 'Lita' && !Number.isInteger(target))) {
      showAdminToast('Weka stock sahihi.', 'warn');
      return;
    }
    const delta = Math.round((target - (Number(item.stock) || 0)) * 100) / 100;
    if (!delta) {
      closeAdminDialog();
      showAdminToast('Stock haijabadilika.');
      return;
    }
    const updated = updateItemStock(item.id, delta, 'adjust', note || 'Marekebisho ya stock');
    stockAdjustmentItemId = null;
    closeAdminDialog();
    if (updated) {
      populateSaleItemSelect();
      renderSalesItems();
      renderStock();
      renderDashboard();
      showAdminToast('✓ Stock imerekebishwa: ' + updated.name + ' → ' + formatStockQty(updated.stock, updated.unit));
    }
  }

  function renderStockLog() {
    const section = $('stockLogSection');
    const el = $('stockLogList');
    if (!section || !el) return;
    const canView = hasPerm('stock_add');
    section.classList.toggle('hidden', !canView);
    if (!canView) return;
    const log = getStockLog().slice(0, 40);
    if (!log.length) {
      el.innerHTML = '<div class="empty">Hakuna mabadiliko ya stock bado.</div>';
      return;
    }
    el.innerHTML = log.map(entry => `
      <article class="stock-log-row stock-log-${escapeHtml(entry.type || 'adjust')}">
        <div class="stock-log-main">
          <strong>${escapeHtml(entry.itemName || '—')}</strong>
          <span class="stock-log-meta">${escapeHtml(STOCK_TYPE_LABELS[entry.type] || entry.type || '—')} · ${escapeHtml(formatOrderDate(entry.at))}</span>
        </div>
        <div class="stock-log-qty">${entry.delta < 0 ? '' : '+'}${escapeHtml(String(entry.delta))} ${escapeHtml(entry.unit || '')}</div>
        <div class="stock-log-after">${escapeHtml(formatStockQty(entry.after, entry.unit))}</div>
        <div class="stock-log-note">${escapeHtml(entry.note || entry.user || '—')}</div>
      </article>
    `).join('');
  }

  function computeStockStats() {
    const items = getSalesItems().filter(x => x.trackStock !== false);
    let low = 0;
    let out = 0;
    items.forEach(x => {
      const status = getStockStatus(x);
      if (status === 'low') low += 1;
      if (status === 'out') out += 1;
    });
    return {
      tracked: items.length,
      low,
      out,
      ok: items.length - low - out,
      categories: new Set(items.map(x => x.category).filter(Boolean)).size
    };
  }

  function renderStock() {
    renderStockSummary();
    renderStockAlerts();
    renderStockList();
    renderStockLog();
  }

  function renderStockSummary() {
    const el = $('stockSummary');
    if (!el) return;
    const s = computeStockStats();
    el.innerHTML = `
      <div class="summary-chip"><span>Bidhaa zinazofuatiliwa</span><b>${s.tracked}</b></div>
      <div class="summary-chip"><span>Salama</span><b>${s.ok}</b></div>
      <div class="summary-chip ${s.low ? 'warn' : ''}"><span>Chini</span><b>${s.low}</b></div>
      <div class="summary-chip ${s.out ? 'danger' : ''}"><span>Imeisha</span><b>${s.out}</b></div>
      <div class="summary-chip highlight"><span>Aina za bidhaa</span><b>${s.categories}</b></div>
    `;
  }

  function renderStockAlerts() {
    const el = $('stockAlerts');
    if (!el) return;
    const alerts = getSalesItems()
      .filter(x => x.trackStock !== false)
      .filter(x => getStockStatus(x) !== 'ok')
      .sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0));

    if (!alerts.length) {
      el.innerHTML = '<div class="stock-alert-ok">✓ Stock zote ziko salama kwa sasa</div>';
      return;
    }

    el.innerHTML = alerts.map(x => {
      const status = getStockStatus(x);
      return `
        <div class="stock-alert stock-alert-${status}">
          <span>${status === 'out' ? '🔴' : '⚠️'} <b>${escapeHtml(x.name)}</b>${x.branchName ? ' · ' + escapeHtml(x.branchName) : ''} — ${escapeHtml(formatStockQty(x.stock, x.unit))} (${escapeHtml(stockStatusLabel(status))})</span>
          ${hasPerm('stock_add') ? `<button type="button" class="btn btn-back btn-sm" data-stock-jump="${escapeHtml((x.branchId || getCurrentBranchId()) + '::' + x.id)}">Angalia bidhaa ↓</button>` : ''}
        </div>`;
    }).join('');

    el.querySelectorAll('[data-stock-jump]').forEach(btn => {
      btn.addEventListener('click', () => {
        stockQuery = '';
        stockStatusFilter = 'all';
        if ($('stockSearch')) $('stockSearch').value = '';
        if ($('stockStatusFilter')) $('stockStatusFilter').value = 'all';
        renderStockList();
        const row = Array.from(document.querySelectorAll('[data-stock-row]')).find(x => x.dataset.stockRow === btn.dataset.stockJump);
        row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        row?.querySelector('[data-stock-input]')?.focus();
      });
    });
  }

  function renderStockList() {
    const el = $('stockList');
    if (!el) return;
    const query = stockQuery.trim().toLowerCase();
    const allItems = getSalesItems();
    const items = allItems.filter(x => {
      const haystack = `${x.name || ''} ${x.category || ''} ${x.unit || ''}`.toLowerCase();
      if (query && !haystack.includes(query)) return false;
      const status = getStockStatus(x);
      if (stockStatusFilter === 'ok') return status === 'ok';
      return stockStatusFilter === 'all' || status === stockStatusFilter;
    });
    if (!items.length) {
      el.innerHTML = allItems.length
        ? '<div class="empty">Hakuna bidhaa zinazolingana na utafutaji au kichujio hiki.</div>'
        : '<div class="empty">Hakuna bidhaa za kufuatilia stock.</div>';
      return;
    }

    el.innerHTML = items.map(x => {
      const status = getStockStatus(x);
      const stock = Number(x.stock) || 0;
      const low = Number(x.lowStock) || 0;
      const cap = Math.max(stock, low * 4, 1);
      const pct = Math.min(100, Math.round((stock / cap) * 100));
      const canAdd = hasPerm('stock_add') && !isAllBranchesMode();
      const stockRowKey = (x.branchId || getCurrentBranchId()) + '::' + x.id;
      const branchName = x.branchName || getBranchById(x.branchId || getCurrentBranchId())?.name || 'Tawi hili';

      return `
        <article class="stock-row stock-${status}" data-stock-row="${escapeHtml(stockRowKey)}">
          <div class="stock-row-main">
            <div class="stock-row-head">
              <div>
                <strong>${escapeHtml(x.name)}</strong>
                <span class="stock-meta">${escapeHtml(branchName)} · ${escapeHtml(x.category)} · ${escapeHtml(x.unit)}</span>
              </div>
              <span class="stock-badge stock-badge-${status}">${escapeHtml(stockStatusLabel(status))}</span>
            </div>
            <div class="stock-count${status === 'low' ? ' is-low' : ''}${status === 'out' ? ' is-out' : ''}">
              <span>${x.trackStock === false ? 'HAIFUATILIWI' : 'IMEBAKI'}</span>
              <strong>${x.trackStock === false ? '—' : escapeHtml(formatStockQty(stock, x.unit))}</strong>
            </div>
            <div class="stock-bar-wrap">
              <div class="stock-bar"><div class="stock-bar-fill stock-bar-${status}" style="width:${pct}%"></div></div>
              <span class="stock-qty-label"><b>${escapeHtml(formatStockQty(stock, x.unit))}</b> · tahadhari kuanzia ${escapeHtml(formatStockQty(low, x.unit))}</span>
            </div>
          </div>
          ${canAdd && x.trackStock === false ? `
          <div class="stock-row-actions"><button type="button" class="btn btn-back btn-sm" data-stock-track="${escapeHtml(x.id)}">Washa stock ya bidhaa</button></div>` : canAdd ? `
          <div class="stock-row-actions">
            <div class="stock-custom-add">
              <input type="number" min="${x.unit === 'KG' || x.unit === 'Lita' ? '0.01' : '1'}" step="${x.unit === 'KG' || x.unit === 'Lita' ? '0.01' : '1'}" placeholder="Kiasi" data-stock-input="${escapeHtml(x.id)}" aria-label="Ongeza stock ${escapeHtml(x.name)}">
              <button type="button" class="btn btn-save btn-sm" data-stock-custom="${escapeHtml(x.id)}">+ Ongeza</button>
            </div>
            <button type="button" class="btn btn-back btn-sm" data-stock-edit="${escapeHtml(x.id)}">✏ Hesabu upya</button>
            <button type="button" class="btn btn-reset btn-sm" data-stock-waste="${escapeHtml(x.id)}">− Tupa</button>
            <button type="button" class="btn btn-delete btn-sm" data-stock-delete="${escapeHtml(x.id)}">🗑 Ondoa</button>
          </div>` : `
          <div class="stock-row-view">${isAllBranchesMode() ? 'Chagua tawi moja ili kusimamia stock' : x.trackStock === false ? 'Haifuatiliwi' : 'Angalia tu'}</div>`}
        </article>`;
    }).join('');

    el.querySelectorAll('[data-stock-add]').forEach(btn => {
      btn.addEventListener('click', () => addStockToItem(btn.dataset.stockAdd, btn.dataset.stockQty));
    });
    el.querySelectorAll('[data-stock-custom]').forEach(btn => {
      btn.addEventListener('click', () => {
        const input = el.querySelector('[data-stock-input="' + btn.dataset.stockCustom + '"]');
        addStockToItem(btn.dataset.stockCustom, input?.value);
        if (input) input.value = '';
      });
    });
    el.querySelectorAll('[data-stock-waste]').forEach(btn => {
      btn.addEventListener('click', () => recordWastage(btn.dataset.stockWaste));
    });
    el.querySelectorAll('[data-stock-edit]').forEach(btn => {
      btn.addEventListener('click', () => showStockAdjustmentDialog(btn.dataset.stockEdit));
    });
    el.querySelectorAll('[data-stock-track]').forEach(btn => {
      btn.addEventListener('click', () => showEditSalesItemDialog(btn.dataset.stockTrack));
    });
    el.querySelectorAll('[data-stock-delete]').forEach(btn => {
      btn.addEventListener('click', () => deleteSalesItem(btn.dataset.stockDelete));
    });
  }

  function mergeSalesLogs(local, cloud) {
    const byId = {};
    (local || []).forEach(s => { if (s?.id) byId[s.id] = s; });
    (cloud || []).forEach(s => { if (s?.id) byId[s.id] = s; });
    return Object.values(byId).sort((a, b) => new Date(b.at) - new Date(a.at));
  }

  function getSalesLog() {
    try {
      let local;
      if (isAllBranchesMode()) {
        local = loadAllBranchesData(SALES_LOG_KEY, []);
      } else {
        local = loadBranchData(SALES_LOG_KEY, '[]');
        local = Array.isArray(local) ? local : [];
      }
      if (cloudSalesCache && window.CleverOrdersCloud?.isEnabled()) {
        return mergeSalesLogs(local, cloudSalesCache);
      }
      return local;
    } catch {
      return [];
    }
  }

  function getBranchSalesLog(branchId) {
    try {
      const bid = branchId || getCurrentBranchId();
      if (bid === ALL_BRANCHES_ID) return getSalesLog();
      const saved = loadBranchDataFor(SALES_LOG_KEY, bid, '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function persistSalesLog(log, branchId) {
    const bid = branchId || getCurrentBranchId();
    if (bid === ALL_BRANCHES_ID) return;
    saveBranchData(SALES_LOG_KEY, log, bid);
    if (cloudSalesCache && !isAllBranchesMode()) cloudSalesCache = log.slice();
  }

  function findSaleById(saleId) {
    return getSalesLog().find(s => s.id === saleId) || null;
  }

  function canManageSales() {
    return hasPerm('sales_manage');
  }

  function refreshAfterSaleChange() {
    renderSales();
    renderStock();
    renderDashboard();
    populateSaleItemSelect();
    updateSellerQuickUI();
    renderPosUI();
    renderProfitReport();
  }

  async function removeSaleFromCloud(saleId) {
    const cloud = window.CleverOrdersCloud;
    if (!cloud?.isEnabled() || !saleId) return;
    try {
      await cloud.deleteSale(saleId);
    } catch (err) {
      console.warn('Cloud sale delete failed', err);
      showAdminToast('Imefutwa kwa simu — cloud: ' + (err.message || 'imeshindwa'), 'warn');
    }
  }

  function restoreSaleStock(sale) {
    const item = getAllSalesItems().find(x => x.id === sale.itemId && x.active !== false);
    if (!item || item.trackStock === false) return;
    updateItemStock(sale.itemId, Number(sale.qty) || 0, 'adjust', 'Rudisha stock — mauzo yamefutwa', sale.id);
  }

  function adjustSaleStock(sale, oldQty, newQty) {
    const item = getAllSalesItems().find(x => x.id === sale.itemId && x.active !== false);
    if (!item || item.trackStock === false) return true;
    const delta = (Number(oldQty) || 0) - (Number(newQty) || 0);
    if (!delta) return true;
    const avail = Number(item.stock) || 0;
    if (delta < 0 && Math.abs(delta) > avail) {
      showAdminToast('Stock haitoshi kwa kiasi hiki. Ipo: ' + formatStockQty(avail, item.unit), 'warn');
      return false;
    }
    updateItemStock(sale.itemId, delta, 'adjust', 'Marekebisho mauzo', sale.id);
    return true;
  }

  async function deleteSaleRecord(saleId) {
    if (!canManageSales()) return;
    const sale = findSaleById(saleId);
    if (!sale) {
      showAdminToast('Mauzo hayajapatikana.', 'warn');
      return;
    }
    if (!confirm('Futa mauzo: ' + sale.itemName + ' (' + sale.qty + ' ' + sale.unit + ') — TSH ' + formatMoney(sale.total) + '?')) return;
    restoreSaleStock(sale);
    const bid = getSaleBranchId(sale);
    persistSalesLog(getBranchSalesLog(bid).filter(s => s.id !== saleId), bid);
    await removeSaleFromCloud(saleId);
    refreshAfterSaleChange();
    showAdminToast('✓ Mauzo yamefutwa');
  }

  async function deleteReceiptRecord(receiptId) {
    if (!canManageSales() || !receiptId) return;
    const sales = getSalesLog().filter(s => s.receiptId === receiptId);
    if (!sales.length) {
      showAdminToast('Risiti haijapatikana.', 'warn');
      return;
    }
    const total = sales.reduce((s, x) => s + (Number(x.total) || 0), 0);
    if (!confirm('Futa risiti nzima (' + sales.length + ' bidhaa, TSH ' + formatMoney(total) + ')? Stock itarudishwa.')) return;
    sales.forEach(restoreSaleStock);
    const byBranch = {};
    sales.forEach(s => {
      const bid = getSaleBranchId(s);
      if (!byBranch[bid]) byBranch[bid] = new Set();
      byBranch[bid].add(s.id);
    });
    Object.entries(byBranch).forEach(([bid, idSet]) => {
      persistSalesLog(getBranchSalesLog(bid).filter(s => !idSet.has(s.id)), bid);
    });
    await Promise.all(sales.map(s => removeSaleFromCloud(s.id)));
    refreshAfterSaleChange();
    showAdminToast('✓ Risiti imefutwa');
  }

  let editSaleId = null;
  let adminDialogOkHandler = null;

  function showEditSaleDialog(saleId) {
    if (!canManageSales()) return;
    const sale = findSaleById(saleId);
    if (!sale) {
      showAdminToast('Mauzo hayajapatikana.', 'warn');
      return;
    }
    editSaleId = saleId;
    const body = $('adminDialogBody');
    const dialog = $('adminDialog');
    const okBtn = $('adminDialogOk');
    const cancelBtn = $('adminDialogCancel');
    if (!body || !dialog || !okBtn) return;

    body.innerHTML = `
      <div class="edit-sale-dialog">
        <h3 class="ssd-title" id="adminDialogTitle">✏ Hariri Mauzo</h3>
        <p class="ssd-sub">${escapeHtml(sale.itemName)} · ${escapeHtml(formatOrderDate(sale.at))}${sale.receiptId ? ' · Risiti ' + escapeHtml(sale.receiptId) : ''}</p>
        <div class="edit-sale-grid">
          <label class="field"><span>Kiasi</span>
            <input id="editSaleQty" type="number" min="0.01" step="0.01" value="${escapeHtml(String(sale.qty))}">
          </label>
          <label class="field"><span>Jumla (TSH)</span>
            <input id="editSaleTotal" type="number" min="1" step="1" value="${Number(sale.total) || 0}">
          </label>
          <label class="field"><span>Malipo</span>
            <select id="editSalePayment">
              <option value="cash"${sale.payment === 'cash' ? ' selected' : ''}>Cash</option>
              <option value="mpesa"${sale.payment === 'mpesa' ? ' selected' : ''}>M-Pesa</option>
              <option value="lipa"${sale.payment === 'lipa' ? ' selected' : ''}>Lipa namba</option>
            </select>
          </label>
          <label class="field"><span>Simu</span>
            <input id="editSalePhone" type="tel" value="${escapeHtml(sale.phone || '')}" placeholder="07XX XXX XXX">
          </label>
          <label class="field field-wide"><span>Maelezo</span>
            <input id="editSaleNotes" type="text" value="${escapeHtml(sale.notes || '')}">
          </label>
        </div>
      </div>`;

    cancelBtn?.classList.remove('hidden');
    okBtn.textContent = '💾 Hifadhi';
    if (adminDialogTimer) {
      clearTimeout(adminDialogTimer);
      adminDialogTimer = null;
    }
    if (adminDialogOkHandler) okBtn.removeEventListener('click', adminDialogOkHandler);
    adminDialogOkHandler = () => saveEditedSale();
    dialog.classList.add('open');
    dialog.setAttribute('aria-hidden', 'false');
  }

  async function saveEditedSale() {
    if (!editSaleId || !canManageSales()) return;
    const sale = findSaleById(editSaleId);
    if (!sale) {
      closeAdminDialog();
      return;
    }
    const qty = parseFloat($('editSaleQty')?.value);
    const total = parseInt($('editSaleTotal')?.value, 10);
    const payment = $('editSalePayment')?.value || 'cash';
    const phone = ($('editSalePhone')?.value || '').trim();
    const notes = ($('editSaleNotes')?.value || '').trim();
    if (!qty || qty <= 0) { showAdminToast('Weka kiasi sahihi.', 'warn'); return; }
    if (!total || total <= 0) { showAdminToast('Weka jumla sahihi.', 'warn'); return; }
    const oldQty = Number(sale.qty) || 0;
    if (!adjustSaleStock(sale, oldQty, qty)) return;

    const item = getAllSalesItems().find(x => x.id === sale.itemId);
    const econ = buildSaleEconomicsFields(item || { costPrice: sale.costPrice }, qty, total);
    const session = getSession();
    const updated = {
      ...sale,
      qty,
      total,
      unitPrice: qty ? Math.round(total / qty) : sale.unitPrice,
      payment,
      phone,
      notes,
      costPrice: econ.costPrice,
      costTotal: econ.costTotal,
      profit: econ.profit,
      marginPct: econ.marginPct,
      editedAt: new Date().toISOString(),
      editedBy: session?.user || 'staff'
    };

    persistSalesLog(getBranchSalesLog(getSaleBranchId(sale)).map(s => s.id === editSaleId ? updated : s), getSaleBranchId(sale));
    const cloud = window.CleverOrdersCloud;
    if (cloud?.isEnabled()) {
      try {
        await cloud.saveSale(updated);
      } catch (err) {
        showAdminToast('Imehifadhiwa kwa simu tu: ' + (err.message || 'cloud imeshindwa'), 'warn');
      }
    }
    editSaleId = null;
    closeAdminDialog();
    refreshAfterSaleChange();
    showAdminToast('✓ Mauzo yamebadilishwa');
  }

  function renderSaleManageActions(sale) {
    if (!canManageSales()) return '';
    return `<div class="sale-manage-actions">
      <button type="button" class="btn btn-back btn-sm" data-edit-sale="${escapeHtml(sale.id)}">✏ Hariri</button>
      <button type="button" class="btn btn-delete btn-sm" data-delete-sale="${escapeHtml(sale.id)}">🗑 Futa</button>
    </div>`;
  }

  function bindSaleManageEvents(root) {
    if (!root || !canManageSales()) return;
    root.querySelectorAll('[data-edit-sale]').forEach(btn => {
      btn.addEventListener('click', () => showEditSaleDialog(btn.dataset.editSale));
    });
    root.querySelectorAll('[data-delete-sale]').forEach(btn => {
      btn.addEventListener('click', () => deleteSaleRecord(btn.dataset.deleteSale));
    });
    root.querySelectorAll('[data-delete-receipt]').forEach(btn => {
      btn.addEventListener('click', () => deleteReceiptRecord(btn.dataset.deleteReceipt));
    });
  }

  function getItemCostPrice(itemOrId) {
    const item = typeof itemOrId === 'string'
      ? getAllSalesItems().find(x => x.id === itemOrId)
      : itemOrId;
    return Number(item?.costPrice) || 0;
  }

  function buildSaleEconomicsFields(item, qty, total) {
    const costPrice = getItemCostPrice(item);
    const q = Number(qty) || 0;
    const costTotal = Math.round(costPrice * q);
    const revenue = Number(total) || 0;
    const profit = revenue - costTotal;
    const marginPct = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;
    return { costPrice, costTotal, profit, marginPct };
  }

  function resolveSaleEconomics(sale) {
    if (sale?.costTotal != null && sale?.profit != null) {
      return {
        costPrice: Number(sale.costPrice) || 0,
        costTotal: Number(sale.costTotal) || 0,
        profit: Number(sale.profit) || 0,
        marginPct: Number(sale.marginPct) || 0
      };
    }
    const item = getAllSalesItems().find(x => x.id === sale?.itemId);
    const costPrice = Number(sale?.costPrice) || getItemCostPrice(item);
    const qty = Number(sale?.qty) || 0;
    const costTotal = Math.round(costPrice * qty);
    const revenue = Number(sale?.total) || 0;
    const profit = revenue - costTotal;
    const marginPct = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;
    return { costPrice, costTotal, profit, marginPct };
  }

  function filterByPeriod(items, dateField, period) {
    const now = new Date();
    return items.filter(x => {
      const iso = x[dateField];
      if (!iso) return false;
      if (period === 'all') return true;
      if (period === 'today') return isToday(iso);
      const d = new Date(iso);
      if (period === 'week') {
        const start = new Date(now);
        start.setHours(0, 0, 0, 0);
        start.setDate(start.getDate() - 6);
        return d >= start;
      }
      if (period === 'month') {
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      }
      return true;
    });
  }

  function profitPeriodLabel(period) {
    return ({ today: 'Leo', week: 'Wiki 7', month: 'Mwezi huu', all: 'Muda wote' }[period] || period);
  }

  function computeProfitStats(period = profitPeriod) {
    const sales = filterByPeriod(getSalesLog(), 'at', period);
    let revenue = 0;
    let cost = 0;
    let profit = 0;
    const byItem = {};

    sales.forEach(sale => {
      const econ = resolveSaleEconomics(sale);
      const rev = Number(sale.total) || 0;
      revenue += rev;
      cost += econ.costTotal;
      profit += econ.profit;
      const key = sale.itemName || 'Nyingine';
      if (!byItem[key]) {
        byItem[key] = { qty: 0, revenue: 0, cost: 0, profit: 0, unit: sale.unit, count: 0 };
      }
      byItem[key].qty += Number(sale.qty) || 0;
      byItem[key].revenue += rev;
      byItem[key].cost += econ.costTotal;
      byItem[key].profit += econ.profit;
      byItem[key].count += 1;
    });

    const wastage = filterByPeriod(getStockLog().filter(x => x.type === 'wastage'), 'at', period);
    let wastageLoss = 0;
    wastage.forEach(w => {
      const item = getAllSalesItems().find(x => x.id === w.itemId)
        || getAllSalesItems().find(x => x.name === w.itemName);
      wastageLoss += Math.round(getItemCostPrice(item) * (Number(w.qty) || 0));
    });

    const expenses = filterByPeriod(getExpenses(), 'at', period);
    const expenseTotal = expenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
    const netProfit = profit - wastageLoss - expenseTotal;
    const marginPct = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;
    const netMarginPct = revenue > 0 ? Math.round((netProfit / revenue) * 100) : 0;
    const hasCostData = cost > 0 || getSalesItems().some(x => Number(x.costPrice) > 0);

    return {
      period,
      revenue,
      cost,
      profit,
      netProfit,
      wastageLoss,
      wastageCount: wastage.length,
      expenses,
      expenseTotal,
      expenseCount: expenses.length,
      ownerShare: netProfit > 0 ? Math.round(netProfit * 0.40) : 0,
      businessShare: netProfit > 0 ? Math.round(netProfit * 0.60) : 0,
      marginPct,
      netMarginPct,
      count: sales.length,
      byItem,
      topByRevenue: Object.entries(byItem).sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 10),
      topByQty: Object.entries(byItem).sort((a, b) => b[1].qty - a[1].qty).slice(0, 10),
      topByProfit: Object.entries(byItem).sort((a, b) => b[1].profit - a[1].profit).slice(0, 10),
      hasCostData
    };
  }

  function updateSalesItemCost(id, costPrice) {
    if (!hasPerm('sales_items')) return;
    const cost = Math.max(0, parseInt(String(costPrice), 10) || 0);
    const item = getAllSalesItems().find(x => x.id === id);
    const branchId = item?.branchId || findItemBranchId(id);
    if (branchId === ALL_BRANCHES_ID) return;
    const list = loadSalesItemsForBranch(branchId).map(x =>
      x.id === id ? { ...x, costPrice: cost } : x
    );
    saveBranchData(SALES_ITEMS_KEY, list, branchId);
    renderSalesItems();
    renderProfitReport();
    renderDashboard();
  }

  function renderProfitReport() {
    const root = $('profitReportRoot');
    if (!root || !hasPerm('reports')) return;
    const p = computeProfitStats(profitPeriod);
    const branch = getCurrentBranch();

    root.innerHTML = `
      <p class="panel-note panel-note-tight profit-report-note">
        ${escapeHtml(profitPeriodLabel(p.period))}${branch ? ' · ' + escapeHtml(branch.name) : ''} · ${p.count} mauzo
        ${!p.hasCostData ? ' · <b>Weka bei ya kununua kwenye Bidhaa ili kuona faida sahihi</b>' : ''}
      </p>
      <div class="profit-kpi-grid">
        <article class="profit-kpi profit-kpi-revenue">
          <span>Mapato (Mauzo)</span>
          <strong>TSH ${formatMoney(p.revenue)}</strong>
        </article>
        <article class="profit-kpi profit-kpi-cost">
          <span>Gharama ya Bidhaa</span>
          <strong>TSH ${formatMoney(p.cost)}</strong>
        </article>
        <article class="profit-kpi profit-kpi-profit${p.profit >= 0 ? '' : ' profit-kpi-loss'}">
          <span>Faida Jumla</span>
          <strong>TSH ${formatMoney(p.profit)}</strong>
          <small>${p.marginPct}% margin</small>
        </article>
        <article class="profit-kpi profit-kpi-wastage">
          <span>Hasara — Uharibifu</span>
          <strong>TSH ${formatMoney(p.wastageLoss)}</strong>
          <small>${p.wastageCount} rekodi</small>
        </article>
        <article class="profit-kpi profit-kpi-expense">
          <span>Gharama Zote</span>
          <strong>TSH ${formatMoney(p.expenseTotal)}</strong>
          <small>${p.expenseCount} rekodi za matumizi</small>
        </article>
        <article class="profit-kpi profit-kpi-net${p.netProfit >= 0 ? ' profit-kpi-net-ok' : ' profit-kpi-loss'}">
          <span>Faida Halisi baada ya gharama</span>
          <strong>TSH ${formatMoney(p.netProfit)}</strong>
          <small>${p.netMarginPct}% net margin</small>
        </article>
      </div>
      <section class="profit-split-card">
        <div>
          <span class="profit-split-kicker">MGAWANYO WA FAIDA HALISI · ${escapeHtml(branch?.name || 'Matawi Yote')}</span>
          <h3>Baada ya gharama ya bidhaa, uharibifu na matumizi yote</h3>
          <p>${p.netProfit > 0 ? 'Faida ya kugawa ni TSH ' + formatMoney(p.netProfit) + '.' : 'Hakuna faida ya kugawa hadi faida halisi iwe zaidi ya sifuri.'}</p>
        </div>
        <div class="profit-split-values">
          <div class="profit-share profit-share-owner"><span>40% Mwenye Biashara</span><b>TSH ${formatMoney(p.ownerShare)}</b></div>
          <div class="profit-share profit-share-business"><span>60% Biashara / Akiba</span><b>TSH ${formatMoney(p.businessShare)}</b></div>
        </div>
      </section>
      <section class="expense-ledger">
        <div class="expense-ledger-head">
          <div><h3>🧾 Matumizi ya Tawi</h3><p>Rekodi kodi, mishahara, mkaa, usafiri, ununuzi wa nyama na gharama nyingine. Hizi hupunguzwa kabla ya mgao wa 40% / 60%.</p></div>
        </div>
        ${hasPerm('expenses') && !isAllBranchesMode() ? `
          <div class="expense-form">
            <label><span>Tarehe</span><input id="expenseDate" type="date" value="${new Date().toISOString().slice(0, 10)}"></label>
            <label><span>Aina ya gharama</span><select id="expenseCategory"><option>Ununuzi wa nyama</option><option>Mshahara</option><option>Kodi</option><option>Mkaa / Gesi</option><option>Usafiri</option><option>Umeme / Maji</option><option>Matengenezo</option><option>Nyingine</option></select></label>
            <label><span>Kiasi (TSH)</span><input id="expenseAmount" type="number" min="1" step="100" inputmode="numeric" placeholder="Mfano 50000"></label>
            <label class="expense-note-field"><span>Maelezo</span><input id="expenseNote" maxlength="120" placeholder="Mfano: Mkaa wa leo"></label>
            <button class="btn btn-save" type="button" id="addExpenseBtn">+ Hifadhi Gharama</button>
          </div>` : `<p class="expense-ledger-note">${isAllBranchesMode() ? 'Chagua tawi moja juu ili kurekodi gharama.' : 'Huna ruhusa ya kurekodi gharama.'}</p>`}
        <div class="expense-list">
          ${p.expenses.length ? p.expenses.slice(0, 30).map(expense => `
            <div class="expense-row">
              <div><b>${escapeHtml(expense.category || 'Nyingine')}</b><span>${escapeHtml(formatOrderDate(expense.at))}${expense.branchName ? ' · ' + escapeHtml(expense.branchName) : ''}${expense.note ? ' · ' + escapeHtml(expense.note) : ''}</span></div>
              <strong>TSH ${formatMoney(expense.amount)}</strong>
              ${hasPerm('expenses') && !isAllBranchesMode() ? `<button class="btn btn-delete btn-sm" type="button" data-delete-expense="${escapeHtml(expense.id)}">Futa</button>` : ''}
            </div>`).join('') : '<p class="dash-empty">Hakuna matumizi yaliyorekodiwa kwa kipindi hiki.</p>'}
        </div>
      </section>
      <div class="profit-grid-2">
        <article class="profit-card">
          <h3>🏆 Zinazouzwa Zaidi — Mapato</h3>
          ${p.topByRevenue.length ? `
            <table class="profit-table">
              <thead><tr><th>#</th><th>Bidhaa</th><th>Kiasi</th><th>Mapato</th><th>Faida</th></tr></thead>
              <tbody>${p.topByRevenue.map(([name, d], i) => `
                <tr>
                  <td>${i + 1}</td>
                  <td><b>${escapeHtml(name)}</b></td>
                  <td>${d.qty} ${escapeHtml(d.unit)}</td>
                  <td>TSH ${formatMoney(d.revenue)}</td>
                  <td class="${d.profit >= 0 ? 'profit-pos' : 'profit-neg'}">TSH ${formatMoney(d.profit)}</td>
                </tr>`).join('')}
              </tbody>
            </table>` : '<p class="dash-empty">Hakuna mauzo kwa kipindi hiki.</p>'}
        </article>
        <article class="profit-card">
          <h3>📦 Zinazouzwa Zaidi — Kiasi</h3>
          ${p.topByQty.length ? `
            <table class="profit-table">
              <thead><tr><th>#</th><th>Bidhaa</th><th>Kiasi</th><th>Mauzo</th><th>Mapato</th></tr></thead>
              <tbody>${p.topByQty.map(([name, d], i) => `
                <tr>
                  <td>${i + 1}</td>
                  <td><b>${escapeHtml(name)}</b></td>
                  <td>${d.qty} ${escapeHtml(d.unit)}</td>
                  <td>${d.count}×</td>
                  <td>TSH ${formatMoney(d.revenue)}</td>
                </tr>`).join('')}
              </tbody>
            </table>` : '<p class="dash-empty">Hakuna mauzo kwa kipindi hiki.</p>'}
        </article>
        <article class="profit-card profit-card-wide">
          <h3>💎 Faida kwa Bidhaa</h3>
          ${p.topByProfit.length ? `
            <table class="profit-table">
              <thead><tr><th>#</th><th>Bidhaa</th><th>Mapato</th><th>Gharama</th><th>Faida</th><th>Margin</th></tr></thead>
              <tbody>${p.topByProfit.map(([name, d], i) => {
                const m = d.revenue > 0 ? Math.round((d.profit / d.revenue) * 100) : 0;
                return `
                <tr>
                  <td>${i + 1}</td>
                  <td><b>${escapeHtml(name)}</b></td>
                  <td>TSH ${formatMoney(d.revenue)}</td>
                  <td>TSH ${formatMoney(d.cost)}</td>
                  <td class="${d.profit >= 0 ? 'profit-pos' : 'profit-neg'}">TSH ${formatMoney(d.profit)}</td>
                  <td>${m}%</td>
                </tr>`;
              }).join('')}
              </tbody>
            </table>` : '<p class="dash-empty">Weka gharama za bidhaa kisha rekodi mauzo.</p>'}
        </article>
      </div>`;
    $('addExpenseBtn')?.addEventListener('click', addExpense);
    root.querySelectorAll('[data-delete-expense]').forEach(btn => {
      btn.addEventListener('click', () => deleteExpense(btn.dataset.deleteExpense));
    });
  }

  function exportProfitCsv() {
    if (!hasPerm('reports')) return;
    const p = computeProfitStats(profitPeriod);
    const branch = getCurrentBranch();
    const header = ['Bidhaa', 'Kiasi', 'Kipimo', 'Mauzo', 'Mapato TSH', 'Gharama TSH', 'Faida TSH', 'Margin %'];
    const rows = [header.join(',')];
    Object.entries(p.byItem).sort((a, b) => b[1].revenue - a[1].revenue).forEach(([name, d]) => {
      const m = d.revenue > 0 ? Math.round((d.profit / d.revenue) * 100) : 0;
      rows.push([
        csvEscape(name),
        csvEscape(d.qty),
        csvEscape(d.unit),
        csvEscape(d.count),
        csvEscape(d.revenue),
        csvEscape(d.cost),
        csvEscape(d.profit),
        csvEscape(m)
      ].join(','));
    });
    rows.push('');
    rows.push(['JUMLA', '', '', csvEscape(p.count), csvEscape(p.revenue), csvEscape(p.cost), csvEscape(p.profit), csvEscape(p.marginPct)].join(','));
    rows.push(['Uharibifu', '', '', csvEscape(p.wastageCount), '', csvEscape(p.wastageLoss), '', ''].join(','));
    rows.push(['Matumizi mengine', '', '', csvEscape(p.expenseCount), '', csvEscape(p.expenseTotal), '', ''].join(','));
    rows.push(['FAIDA HALISI', '', '', '', csvEscape(p.revenue), '', csvEscape(p.netProfit), csvEscape(p.netMarginPct)].join(','));
    rows.push(['MGAO 40% Mwenye Biashara', '', '', '', '', '', csvEscape(p.ownerShare), '40%'].join(','));
    rows.push(['MGAO 60% Biashara / Akiba', '', '', '', '', '', csvEscape(p.businessShare), '60%'].join(','));
    const slug = (branch?.name || 'faida').replace(/[^\w\-]+/g, '-').slice(0, 24);
    downloadCsv('clever-kitimoto-faida-' + slug + '-' + profitPeriod + '-' + new Date().toISOString().slice(0, 10) + '.csv', rows);
    showAdminToast('✓ Ripoti ya faida imepakuliwa');
  }

  function syncSaleToCloud(sale) {
    const cloud = window.CleverOrdersCloud;
    if (!cloud?.isEnabled() || !sale) return Promise.resolve(false);
    return cloud.saveSale(sale)
      .then(() => {
        updateCloudBadge();
        return true;
      })
      .catch(err => {
        console.warn('POS cloud save failed', err);
        showAdminToast('Mauzo yamehifadhiwa kwa simu tu: ' + (err.message || 'Supabase imeshindwa'), 'warn');
        return false;
      });
  }

  function syncSalesToCloud(sales) {
    const cloud = window.CleverOrdersCloud;
    if (!cloud?.isEnabled() || !sales?.length) return Promise.resolve(false);
    return cloud.saveSales(sales)
      .then(() => {
        updateCloudBadge();
        return true;
      })
      .catch(err => {
        console.warn('POS cloud batch save failed', err);
        showAdminToast('Risiti imehifadhiwa kwa simu tu: ' + (err.message || 'Supabase imeshindwa'), 'warn');
        return false;
      });
  }

  function addSalesItem() {
    if (!hasPerm('sales_items')) return;
    if (!requireSingleBranch('kuongeza bidhaa')) return;
    const name = $('salesItemName')?.value.trim();
    const category = $('salesItemCategoryCustom')?.value.trim() || $('salesItemCategory')?.value || 'Nyingine';
    const unit = $('salesItemUnit')?.value || 'KG';
    const price = parseInt($('salesItemPrice')?.value, 10);
    const costPrice = parseInt($('salesItemCost')?.value, 10) || 0;
    const stock = parseFloat($('salesItemStock')?.value);
    const lowStock = parseFloat($('salesItemLowStock')?.value);
    if (!name || !price) {
      showAdminToast('Weka jina la bidhaa na bei.', 'warn');
      return;
    }
    const def = defaultStockForUnit(unit);
    const list = getAllSalesItems();
    list.push({
      id: 'si-' + Date.now(),
      name,
      category,
      unit,
      price,
      costPrice,
      stock: Number.isFinite(stock) && stock >= 0 ? stock : def.stock,
      lowStock: Number.isFinite(lowStock) && lowStock >= 0 ? lowStock : def.lowStock,
      trackStock: true,
      active: true
    });
    saveSalesItemsList(list);
    ['salesItemName', 'salesItemPrice', 'salesItemCost', 'salesItemStock', 'salesItemLowStock', 'salesItemCategoryCustom'].forEach(id => { if ($(id)) $(id).value = ''; });
    renderSalesItems();
    populateSaleItemSelect();
    renderStock();
    showAdminToast('✓ Bidhaa imeongezwa na stock ya kuanza.');
  }

  function deleteSalesItem(id) {
    if (!hasPerm('sales_items')) return;
    if (!confirm('Futa bidhaa hii?')) return;
    const item = getAllSalesItems().find(x => x.id === id);
    const branchId = item?.branchId || findItemBranchId(id);
    if (branchId === ALL_BRANCHES_ID) return;
    const list = loadSalesItemsForBranch(branchId).map(x =>
      x.id === id ? { ...x, active: false } : x
    );
    saveBranchData(SALES_ITEMS_KEY, list, branchId);
    renderSalesItems();
    populateSaleItemSelect();
    renderStock();
  }

  let editSalesItemId = null;

  function showEditSalesItemDialog(id) {
    if (!hasPerm('sales_items')) return;
    const item = getAllSalesItems().find(x => x.id === id);
    const body = $('adminDialogBody');
    const dialog = $('adminDialog');
    const okBtn = $('adminDialogOk');
    if (!item || !body || !dialog || !okBtn) return;
    editSalesItemId = id;
    body.innerHTML = `
      <div class="edit-sale-dialog">
        <h3 class="ssd-title" id="adminDialogTitle">✏ Hariri Bidhaa</h3>
        <p class="ssd-sub">Badilisha jina, bei, gharama au stock ya bidhaa.</p>
        <div class="edit-sale-grid">
          <label class="field field-wide"><span>Jina la bidhaa</span><input id="editItemName" value="${escapeHtml(item.name || '')}"></label>
          <label class="field"><span>Aina</span><input id="editItemCategory" value="${escapeHtml(item.category || 'Nyingine')}" maxlength="40"></label>
          <label class="field"><span>Kipimo</span><select id="editItemUnit">${['KG','Lita','Chupa','Kopo','Glasi','Kipande','Tunda','Fungu','Sahani','Kifurushi','Pakiti'].map(unit => `<option value="${unit}"${unit === item.unit ? ' selected' : ''}>${unit}</option>`).join('')}${!['KG','Lita','Chupa','Kopo','Glasi','Kipande','Tunda','Fungu','Sahani','Kifurushi','Pakiti'].includes(item.unit) ? `<option selected value="${escapeHtml(item.unit)}">${escapeHtml(item.unit)}</option>` : ''}</select></label>
          <label class="field"><span>Bei ya kuuza (TSH)</span><input id="editItemPrice" type="number" min="0" value="${Number(item.price) || 0}"></label>
          <label class="field"><span>Gharama / kipimo (TSH)</span><input id="editItemCost" type="number" min="0" value="${Number(item.costPrice) || 0}"></label>
          <label class="field"><span>Stock iliyopo</span><input id="editItemStock" type="number" min="0" step="0.01" value="${Number(item.stock) || 0}"></label>
          <label class="field"><span>Onyo chini ya stock</span><input id="editItemLowStock" type="number" min="0" step="0.01" value="${Number(item.lowStock) || 0}"></label>
          <label class="field field-wide"><span><input id="editItemTrackStock" type="checkbox"${item.trackStock === false ? '' : ' checked'}> Fuatilia stock, mauzo na tahadhari kwa bidhaa hii</span></label>
        </div>
      </div>`;
    $('adminDialogCancel')?.classList.remove('hidden');
    okBtn.textContent = '💾 Hifadhi';
    if (adminDialogOkHandler) okBtn.removeEventListener('click', adminDialogOkHandler);
    adminDialogOkHandler = () => saveEditedSalesItem();
    dialog.classList.add('open');
    dialog.setAttribute('aria-hidden', 'false');
  }

  async function saveEditedSalesItem() {
    if (!editSalesItemId || !hasPerm('sales_items')) return;
    const name = ($('editItemName')?.value || '').trim();
    const price = Number($('editItemPrice')?.value);
    if (!name || !Number.isFinite(price) || price < 0) { showAdminToast('Weka jina na bei sahihi.', 'warn'); return; }
    const item = getAllSalesItems().find(x => x.id === editSalesItemId);
    if (!item) return;
    const branchId = item.branchId || findItemBranchId(item.id);
    if (!branchId || branchId === ALL_BRANCHES_ID) {
      showAdminToast('Chagua tawi moja kabla ya kuhifadhi bidhaa.', 'warn');
      return;
    }
    const targetStock = Math.max(0, Number($('editItemStock')?.value) || 0);
    const updated = {
      ...item, name, price,
      category: ($('editItemCategory')?.value || 'Nyingine').trim() || 'Nyingine',
      unit: $('editItemUnit')?.value || item.unit,
      costPrice: Math.max(0, Number($('editItemCost')?.value) || 0),
      stock: Number(item.stock) || 0,
      trackStock: $('editItemTrackStock')?.checked !== false,
      lowStock: Math.max(0, Number($('editItemLowStock')?.value) || 0),
      editedAt: new Date().toISOString()
    };
    if (updated.unit !== 'KG' && updated.unit !== 'Lita' && !Number.isInteger(targetStock)) {
      showAdminToast('Weka idadi kamili ya stock kwa kipimo hiki.', 'warn');
      return;
    }
    const cloud = window.CleverCloudSync;
    if (!cloud?.isEnabled?.()) {
      showAdminToast('Unganisha Supabase kwanza. Bidhaa haijahifadhiwa.', 'warn');
      return;
    }
    const itemKey = branchStorageKey(SALES_ITEMS_KEY, branchId);
    const stockKey = branchStorageKey(STOCK_LOG_KEY, branchId);
    const items = loadSalesItemsForBranch(branchId).map(x => x.id === updated.id ? updated : x);
    const stockDelta = Math.round((targetStock - (Number(item.stock) || 0)) * 100) / 100;
    const stockLog = loadBranchDataFor(STOCK_LOG_KEY, branchId, []);
    const nextStockLog = Array.isArray(stockLog) ? stockLog.slice() : [];
    if (stockDelta) {
      const branch = getBranchById(branchId);
      nextStockLog.unshift({
        id: 'stk-' + Date.now(), at: new Date().toISOString(), type: 'adjust',
        itemId: updated.id, itemName: updated.name, unit: updated.unit,
        qty: Math.abs(stockDelta), delta: stockDelta, before: Number(item.stock) || 0,
        after: targetStock, note: 'Marekebisho kutoka kuhariri bidhaa',
        user: getSession()?.user || 'staff', branchId, branchName: branch?.name || ''
      });
      if (nextStockLog.length > 500) nextStockLog.length = 500;
    }
    const okBtn = $('adminDialogOk');
    const previousLabel = okBtn?.textContent;
    if (okBtn) { okBtn.disabled = true; okBtn.textContent = '⏳ Inahifadhi database...'; }
    try {
      const itemSaved = await cloud.pushKey(itemKey, items);
      if (!itemSaved) throw new Error('Supabase haijakubali kuhifadhi bidhaa.');
      if (stockDelta) {
        const logSaved = await cloud.pushKey(stockKey, nextStockLog);
        if (!logSaved) throw new Error('Supabase haijakubali kuhifadhi historia ya stock.');
      }
      cloud.cacheLocal(itemKey, items);
      if (stockDelta) cloud.cacheLocal(stockKey, nextStockLog);
    } catch (err) {
      console.error('Product save to Supabase failed', err);
      showAdminToast('Haijahifadhiwa database: ' + (err.message || 'Angalia muunganisho wa Supabase.'), 'warn');
      if (okBtn) { okBtn.disabled = false; okBtn.textContent = previousLabel || '💾 Hifadhi'; }
      return;
    }
    if (okBtn) { okBtn.disabled = false; okBtn.textContent = previousLabel || '💾 Hifadhi'; }
    editSalesItemId = null;
    closeAdminDialog();
    renderSalesItems();
    populateSaleItemSelect();
    renderStock();
    showAdminToast('✓ Bidhaa imehaririwa');
  }

  function renderSalesItems() {
    const el = $('salesItemsList');
    if (!el) return;
    const list = getSalesItems();
    if (!list.length) {
      el.innerHTML = '<div class="empty">Hakuna bidhaa. Ongeza bidhaa za mauzo hapo juu.</div>';
      return;
    }
    el.innerHTML = list.map(x => {
      const status = getStockStatus(x);
      const cost = Number(x.costPrice) || 0;
      const margin = x.price > 0 && cost > 0 ? Math.round(((x.price - cost) / x.price) * 100) : null;
      const deleteBtn = hasPerm('sales_items')
        ? `<div class="sales-item-actions"><button class="btn btn-back" type="button" data-edit-sales="${escapeHtml(x.id)}">✏ Hariri</button><button class="btn btn-delete" type="button" data-delete-sales="${escapeHtml(x.id)}">🗑 Futa</button></div>`
        : '';
      const costField = hasPerm('sales_items')
        ? `<label class="sales-item-cost-edit">Gharama/kipimo
            <input type="number" min="0" class="sales-cost-input" data-cost-item="${escapeHtml(x.id)}" value="${cost || ''}" placeholder="0">
          </label>`
        : (cost ? `<div class="mini">Gharama: TSH ${formatMoney(cost)}${margin != null ? ' · Margin ' + margin + '%' : ''}</div>` : '');
      return `
      <div class="custom-row sales-item-row">
        <div>
          <b>${escapeHtml(x.name)}</b>
          <div class="mini">${escapeHtml(x.category)} · ${escapeHtml(x.unit)} · Uza: TSH ${formatMoney(x.price)} / ${escapeHtml(x.unit)}</div>
          ${costField}
          <div class="mini stock-mini stock-mini-${status}">Stock: ${escapeHtml(formatStockQty(x.stock, x.unit))} · ${escapeHtml(stockStatusLabel(status))}</div>
        </div>
        ${deleteBtn}
      </div>`;
    }).join('');
    el.querySelectorAll('[data-delete-sales]').forEach(btn => {
      btn.addEventListener('click', () => deleteSalesItem(btn.dataset.deleteSales));
    });
    el.querySelectorAll('[data-edit-sales]').forEach(btn => {
      btn.addEventListener('click', () => showEditSalesItemDialog(btn.dataset.editSales));
    });
    el.querySelectorAll('.sales-cost-input').forEach(input => {
      input.addEventListener('change', () => updateSalesItemCost(input.dataset.costItem, input.value));
    });
  }

  function populateSaleItemSelect() {
    const sel = $('saleItemSelect');
    if (!sel) return;
    const items = getSalesItems();
    const current = sel.value;
    sel.innerHTML = '<option value="">Chagua bidhaa...</option>' +
      items.map(x => {
        const status = getStockStatus(x);
        const stockTxt = x.trackStock === false ? '' : ' · Stoo: ' + formatStockQty(x.stock, x.unit);
        const warn = status === 'out' ? ' ⛔ IMEISHA' : status === 'low' ? ' ⚠ Chini' : '';
        const disabled = status === 'out' ? ' disabled' : '';
        return `<option value="${escapeHtml(x.id)}"${disabled}>${escapeHtml(x.name)} — TSH ${formatMoney(x.price)}/${escapeHtml(x.unit)}${escapeHtml(stockTxt)}${warn}</option>`;
      }).join('');
    if (current && items.some(x => x.id === current)) sel.value = current;
    updateSaleTotalPreview();
    renderSaleQtyPresets();
    renderPosProductGrid();
  }

  function getSelectedSaleItem() {
    const id = $('saleItemSelect')?.value;
    return getSalesItems().find(x => x.id === id) || null;
  }

  function saleQtyIsValid(item, qty) {
    if (!item || !Number.isFinite(qty) || qty <= 0) return false;
    if (item.unit === 'KG' || item.unit === 'Lita') return true;
    return Number.isInteger(qty);
  }

  function updateSaleTotalPreview() {
    const item = getSelectedSaleItem();
    const qty = parseFloat($('saleQty')?.value) || 0;
    const hint = $('salePriceHint');
    const totalEl = $('saleTotal');
    if (!item) {
      if (hint) hint.textContent = 'Chagua bidhaa kwanza';
      return;
    }
    const unitPrice = Number(item.price) || 0;
    const qtyInput = $('saleQty');
    const fractionalUnit = item.unit === 'KG' || item.unit === 'Lita';
    if (qtyInput) {
      qtyInput.step = fractionalUnit ? '0.01' : '1';
      qtyInput.min = fractionalUnit ? '0.01' : '1';
      qtyInput.placeholder = fractionalUnit ? 'Mfano: 0.5 au 1' : 'Weka idadi';
    }
    const total = (item.unit === 'KG' || item.unit === 'Lita')
      ? Math.round(unitPrice * qty)
      : Math.round(unitPrice * (qty || 1));
    if (hint) {
      let text = 'TSH ' + formatMoney(unitPrice) + ' / ' + item.unit;
      if (qty > 0) text += ' · Jumla: TSH ' + formatMoney(total);
      if (item.trackStock !== false) {
        const status = getStockStatus(item);
        text += ' · Stoo: ' + formatStockQty(item.stock, item.unit);
        if (status === 'out') text += ' · IMEISHA';
        else if (status === 'low') text += ' · Chini';
        if (qty > 0 && qty > (Number(item.stock) || 0)) text += ' · HAITOSHI!';
      }
      hint.textContent = text;
      hint.classList.toggle('field-hint-warn', item.trackStock !== false && (getStockStatus(item) !== 'ok' || qty > (Number(item.stock) || 0)));
    }
    if (totalEl && qty > 0 && !totalEl.dataset.manual) {
      totalEl.value = total;
    }
    const big = $('sellerTotalBig');
    if (big) {
      const shown = totalEl?.value ? Number(totalEl.value) : (qty > 0 && item ? total : 0);
      big.textContent = shown ? 'TSH ' + formatMoney(shown) : '—';
    }
    const stockPreview = $('saleStockPreview');
    if (stockPreview) {
      const branch = getCurrentBranch();
      if (!item || item.trackStock === false) {
        stockPreview.classList.add('hidden');
        stockPreview.textContent = '';
      } else {
        const reserved = saleCart.filter(line => line.itemId === item.id).reduce((sum, line) => sum + (Number(line.qty) || 0), 0);
        const requested = reserved + qty;
        const remaining = (Number(item.stock) || 0) - requested;
        const enough = requested <= 0 || remaining >= 0;
        stockPreview.classList.remove('hidden');
        stockPreview.classList.toggle('warn', !enough || remaining <= (Number(item.lowStock) || 0));
        stockPreview.innerHTML = `<span>📦 Stock ${requested > 0 && enough ? 'baada ya mauzo' : 'iliyopo'}: <b>${escapeHtml(formatStockQty(requested > 0 && enough ? remaining : item.stock, item.unit))}</b></span><small>${escapeHtml(branch?.name || 'Tawi hili')}${requested > 0 && !enough ? ' · Stock haitoshi' : ''}</small>`;
      }
    }
    updatePosCashChange();
  }

  function switchPosTab(tab, opts = {}) {
    posActiveTab = tab === 'receipts' ? 'receipts' : 'sell';
    document.querySelectorAll('.pos-tab').forEach(btn => {
      const active = btn.dataset.posTab === posActiveTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    $('posPaneSell')?.classList.toggle('hidden', posActiveTab !== 'sell');
    $('posPaneReceipts')?.classList.toggle('hidden', posActiveTab !== 'receipts');
    if (posActiveTab === 'receipts') renderPosReceipts();
    if (!opts.silent && isSellerQuick()) {
      document.querySelectorAll('.seller-tab[data-pos-tab]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.posTab === posActiveTab && btn.dataset.sellerTab === 'salesPanel');
      });
      document.querySelectorAll('.seller-tab[data-seller-tab="stockPanel"]').forEach(btn => {
        btn.classList.toggle('active', false);
      });
    }
  }

  function getPosCategories() {
    const cats = new Set();
    getSalesItems().forEach(x => { if (x.category) cats.add(x.category); });
    return ['all', ...Array.from(cats).sort()];
  }

  function getPosFilteredItems() {
    const q = posSearchQuery.trim().toLowerCase();
    return getSalesItems().filter(x => {
      if (posCatFilter !== 'all' && x.category !== posCatFilter) return false;
      if (!q) return true;
      return (x.name || '').toLowerCase().includes(q) ||
        (x.category || '').toLowerCase().includes(q);
    });
  }

  function getSmartPosSuggestions() {
    const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const sales = getSalesLog().filter(x => {
      const at = new Date(x.at || 0).getTime();
      return Number.isFinite(at) && at >= since;
    });
    const counts = {};
    sales.forEach(x => {
      const k = x.itemId || x.itemName;
      if (!k) return;
      counts[k] = (counts[k] || 0) + (Number(x.qty) || 1);
    });
    const items = getSalesItems();
    const byId = Object.fromEntries(items.map(x => [x.id, x]));
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id, qty]) => {
        const item = byId[id] || items.find(x => x.name === id);
        return item ? { item, soldToday: qty } : null;
      })
      .filter(Boolean);
  }

  function selectPosProduct(itemId) {
    const sel = $('saleItemSelect');
    if (!sel || !itemId) return;
    sel.value = itemId;
    if ($('saleTotal')) delete $('saleTotal').dataset.manual;
    const item = getSelectedSaleItem();
    if (item && $('saleQty') && !$('saleQty').value) $('saleQty').value = '1';
    updateSaleTotalPreview();
    renderSaleQtyPresets();
    document.querySelectorAll('.pos-product-tile').forEach(el => {
      el.classList.toggle('selected', el.dataset.posItem === itemId);
    });
    $('saleQty')?.focus();
  }

  function renderPosCatChips() {
    const el = $('posCatChips');
    if (!el) return;
    const cats = getPosCategories();
    el.innerHTML = cats.map(cat => `
      <button type="button" class="pos-cat-chip${posCatFilter === cat ? ' active' : ''}" data-pos-cat="${escapeHtml(cat)}">
        ${cat === 'all' ? 'Zote' : escapeHtml(cat)}
      </button>
    `).join('');
    el.querySelectorAll('[data-pos-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        posCatFilter = btn.dataset.posCat || 'all';
        renderPosProductGrid();
      });
    });
  }

  function renderPosSmartSuggestions() {
    const wrap = $('posSmartSuggestions');
    if (!wrap) return;
    const suggestions = getSmartPosSuggestions();
    if (!suggestions.length) {
      wrap.classList.add('hidden');
      wrap.innerHTML = '';
      return;
    }
    wrap.classList.remove('hidden');
    wrap.innerHTML = `
      <span class="pos-suggest-label">⚡ Vinavyouzwa zaidi siku 30 zilizopita</span>
      <div class="pos-suggest-row">
        ${suggestions.map(({ item, soldToday }) => {
          const status = getStockStatus(item);
          const disabled = status === 'out';
          return `<button type="button" class="pos-suggest-btn${disabled ? ' disabled' : ''}" data-pos-item="${escapeHtml(item.id)}"${disabled ? ' disabled' : ''}>
            ${escapeHtml(item.name)} <small>${soldToday}×</small>
          </button>`;
        }).join('')}
      </div>`;
    wrap.querySelectorAll('[data-pos-item]').forEach(btn => {
      btn.addEventListener('click', () => selectPosProduct(btn.dataset.posItem));
    });
  }

  function renderPosProductGrid() {
    renderPosCatChips();
    renderPosSmartSuggestions();
    const el = $('posProductGrid');
    if (!el) return;
    if (isAllBranchesMode()) {
      el.innerHTML = '<div class="pos-grid-empty pos-all-branches-msg">📊 Uko kwenye <b>Matawi Yote</b>. Chagua tawi moja juu ili kuuza kwa Smart POS.</div>';
      return;
    }
    const items = getPosFilteredItems();
    if (!items.length) {
      el.innerHTML = '<div class="pos-grid-empty">Hakuna bidhaa. Ongeza kwenye Bidhaa za Mauzo.</div>';
      return;
    }
    const selected = $('saleItemSelect')?.value || '';
    el.innerHTML = items.map(x => {
      const status = getStockStatus(x);
      const stockTxt = x.trackStock === false ? '' : formatStockQty(x.stock, x.unit);
      return `
        <button type="button" class="pos-product-tile pos-tile-${status}${selected === x.id ? ' selected' : ''}${status === 'out' ? ' out' : ''}"
          data-pos-item="${escapeHtml(x.id)}"${status === 'out' ? ' disabled' : ''}>
          <span class="pos-tile-cat">${escapeHtml(x.category || '')}</span>
          <strong class="pos-tile-name">${escapeHtml(x.name)}</strong>
          <span class="pos-tile-price">TSH ${formatMoney(x.price)}<small>/${escapeHtml(x.unit)}</small></span>
          ${stockTxt ? '<span class="pos-tile-stock">' + escapeHtml(stockTxt) + '</span>' : ''}
          ${status === 'low' ? '<span class="pos-tile-badge warn">Chini</span>' : ''}
          ${status === 'out' ? '<span class="pos-tile-badge out">Imeisha</span>' : ''}
        </button>`;
    }).join('');
    el.querySelectorAll('[data-pos-item]').forEach(btn => {
      btn.addEventListener('click', () => selectPosProduct(btn.dataset.posItem));
    });
  }

  function getReceiptsGrouped(todayOnly = true) {
    const sales = getSalesLog().filter(x => !todayOnly || isToday(x.at));
    const map = {};
    sales.forEach(sale => {
      const rid = sale.receiptId || sale.id;
      if (!map[rid]) {
        map[rid] = {
          receiptId: rid,
          at: sale.at,
          payment: sale.payment,
          phone: sale.phone,
          notes: sale.notes,
          seller: sale.seller,
          branchName: sale.branchName,
          lines: [],
          total: 0
        };
      }
      map[rid].lines.push(sale);
      map[rid].total += Number(sale.total) || 0;
      if (sale.at < map[rid].at) map[rid].at = sale.at;
    });
    return Object.values(map).sort((a, b) => new Date(b.at) - new Date(a.at));
  }

  function renderPosReceipts() {
    const el = $('posReceiptsList');
    if (!el) return;
    const receipts = getReceiptsGrouped(true);
    if (!receipts.length) {
      el.innerHTML = '<div class="empty">Hakuna risiti leo bado. Rekodi mauzo kwenye tab ya Uza.</div>';
      return;
    }
    el.innerHTML = receipts.map(r => `
      <article class="pos-receipt-card">
        <div class="pos-receipt-head">
          <div>
            <strong>${escapeHtml(formatOrderDate(r.at))}</strong>
            <span class="order-meta">${escapeHtml(paymentLabel(r.payment))} · ${escapeHtml(r.seller || 'staff')}${r.lines.length > 1 ? ' · ' + r.lines.length + ' bidhaa' : ''}</span>
          </div>
          <strong class="order-total">TSH ${formatMoney(r.total)}</strong>
        </div>
        <ul class="pos-receipt-lines">
          ${r.lines.map(l => `<li><span>${escapeHtml(String(l.qty))} ${escapeHtml(l.unit)} ${escapeHtml(l.itemName)} · TSH ${formatMoney(l.total)}</span>${canManageSales() ? `<span class="receipt-line-actions"><button type="button" class="btn btn-back btn-xs" data-edit-sale="${escapeHtml(l.id)}">Hariri</button><button type="button" class="btn btn-delete btn-xs" data-delete-sale="${escapeHtml(l.id)}">Futa</button></span>` : ''}</li>`).join('')}
        </ul>
        <button type="button" class="btn btn-back btn-sm" data-print-receipt="${escapeHtml(r.receiptId)}">🖨 Chapisha Risiti</button>
        ${canManageSales() ? `<button type="button" class="btn btn-delete btn-sm" data-delete-receipt="${escapeHtml(r.receiptId)}">🗑 Futa Risiti</button>` : ''}
      </article>
    `).join('');
    el.querySelectorAll('[data-print-receipt]').forEach(btn => {
      btn.addEventListener('click', () => printReceipt(btn.dataset.printReceipt));
    });
    bindSaleManageEvents(el);
  }

  function buildReceiptHtml(receiptId) {
    const receipts = getReceiptsGrouped(false);
    const r = receipts.find(x => x.receiptId === receiptId);
    if (!r) return null;
    const branch = getCurrentBranch();
    const payIcon = { cash: '💵', mpesa: '📱', lipa: '💳' }[r.payment] || '💰';
    const linesHtml = r.lines.map(l =>
      `<tr><td>${escapeHtml(l.itemName)}</td><td>${escapeHtml(String(l.qty))} ${escapeHtml(l.unit)}</td><td>TSH ${formatMoney(l.total)}</td></tr>`
    ).join('');
    return `<!DOCTYPE html><html><head><title>Risiti ${escapeHtml(receiptId)}</title>
      <style>
        body{font-family:system-ui,sans-serif;max-width:320px;margin:24px auto;color:#2d1a12}
        h1{font-size:1.1rem;margin:0 0 4px;color:#7a1515}
        .meta{font-size:0.75rem;color:#666;margin-bottom:12px}
        table{width:100%;border-collapse:collapse;font-size:0.85rem}
        td{padding:4px 0;border-bottom:1px dashed #ddd}
        td:last-child{text-align:right;font-weight:700}
        .total{margin-top:12px;padding-top:8px;border-top:2px solid #7a1515;font-size:1.1rem;font-weight:800;text-align:right}
        .foot{margin-top:16px;font-size:0.7rem;color:#888;text-align:center}
      </style></head><body>
      <h1>Clever Kitimoto</h1>
      <div class="meta">${escapeHtml(branch?.name || r.branchName || '')}<br>${escapeHtml(formatOrderDate(r.at))}<br>${payIcon} ${escapeHtml(paymentLabel(r.payment))} · ${escapeHtml(r.seller || '')}</div>
      ${r.phone ? '<div class="meta">Simu: ' + escapeHtml(r.phone) + '</div>' : ''}
      <table>${linesHtml}</table>
      <div class="total">JUMLA: TSH ${formatMoney(r.total)}</div>
      ${r.notes ? '<div class="meta">Maelezo: ' + escapeHtml(r.notes) + '</div>' : ''}
      <div class="foot">Asante kwa kununua! · ${escapeHtml(receiptId)}</div>
    </body></html>`;
  }

  function printReceipt(receiptId) {
    const html = buildReceiptHtml(receiptId);
    if (!html) {
      showAdminToast('Risiti haijapatikana.', 'warn');
      return;
    }
    const w = window.open('', '_blank', 'width=400,height=640');
    if (!w) { showAdminToast('Ruhusu pop-ups kuchapisha risiti.', 'warn'); return; }
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  }

  function updatePosCashChange() {
    const wrap = $('posCashChange');
    const payment = $('salePayment')?.value || 'cash';
    if (!wrap) return;
    const show = payment === 'cash' && (hasPerm('sales'));
    wrap.classList.toggle('hidden', !show);
    if (!show) return;
    const paid = parseInt($('posCashPaid')?.value, 10) || 0;
    const cartTotal = saleCart.length ? getSaleCartTotal() : 0;
    const lineTotal = parseInt($('saleTotal')?.value, 10) || 0;
    const due = cartTotal || lineTotal;
    const changeEl = $('posChangeDue');
    if (!changeEl) return;
    if (!due || !paid) {
      changeEl.textContent = '—';
      changeEl.classList.remove('pos-change-ok', 'pos-change-warn');
      return;
    }
    const change = paid - due;
    changeEl.textContent = change >= 0 ? 'TSH ' + formatMoney(change) : 'Punguza TSH ' + formatMoney(Math.abs(change));
    changeEl.classList.toggle('pos-change-ok', change >= 0);
    changeEl.classList.toggle('pos-change-warn', change < 0);
  }

  function renderPosUI() {
    if (!hasPerm('sales')) return;
    restorePosDraftForCurrentContext();
    renderPosProductGrid();
    updatePosCashChange();
    if (posActiveTab === 'receipts') renderPosReceipts();
  }

  function getSavedMenuPrices() {
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    } catch {
      return { ...defaults };
    }
  }

  async function syncMenuPricesToPos() {
    if (!hasPerm('sales_items')) return;
    const branchId = requireSingleBranch('kusawazisha bei za POS');
    if (!branchId) throw new Error('Chagua tawi moja kwanza.');
    const saved = getSavedMenuPrices();
    const list = getAllSalesItems();
    let updated = 0;
    list.forEach((item, idx) => {
      if (item.active === false) return;
      let newPrice = null;
      Object.values(groups).flat().forEach(([id, label, defPrice]) => {
        const labelNorm = label.toLowerCase();
        const nameNorm = item.name.toLowerCase();
        if (!labelNorm.includes(nameNorm.split(' ')[0].toLowerCase())) return;
        const priceStr = saved[id] || defPrice;
        const pkgPrice = parseInt(String(priceStr).replace(/,/g, ''), 10);
        if (!pkgPrice) return;
        if (item.unit === 'KG') {
          const kgMatch = label.match(/([\d½]+)\s*KG/i);
          if (kgMatch) {
            const kg = parseFloat(String(kgMatch[1]).replace('½', '0.5')) || 1;
            const perKg = Math.round(pkgPrice / kg);
            if (label.includes('1 KG') || kg === 1) newPrice = perKg;
          }
        } else if (labelNorm.includes(item.name.toLowerCase()) || nameNorm.includes(label.split('—')[0].trim().toLowerCase())) {
          newPrice = pkgPrice;
        }
      });
      if (newPrice && newPrice !== item.price) {
        list[idx] = { ...item, price: newPrice };
        updated += 1;
      }
    });
    if (updated) {
      const cloud = window.CleverCloudSync;
      if (!cloud?.isEnabled?.()) throw new Error('Unganisha Supabase kwanza.');
      const key = branchStorageKey(SALES_ITEMS_KEY, branchId);
      const saved = await cloud.pushKey(key, list);
      if (!saved) throw new Error('Supabase haijakubali bei za POS.');
      cloud.cacheLocal(key, list);
      populateSaleItemSelect();
      renderSalesItems();
      renderPosUI();
      showAdminToast('✓ Bei ' + updated + ' zimehifadhiwa database na kusasishwa POS');
    } else {
      showAdminToast('Bei ziko sawa na Menu tayari.', 'warn');
    }
  }

  function showWastageDialog(itemId) {
    if (!hasPerm('stock_add')) return;
    const item = getAllSalesItems().find(x => x.id === itemId && x.active !== false);
    if (!item) return;
    const body = $('adminDialogBody');
    const dialog = $('adminDialog');
    if (!body || !dialog) return;
    body.innerHTML = `
      <div class="wastage-dialog">
        <h3 class="ssd-title" id="adminDialogTitle">− Rekodi Uharibifu</h3>
        <p class="ssd-sub">${escapeHtml(item.name)} · Stoo: ${escapeHtml(formatStockQty(item.stock, item.unit))}</p>
        <div class="field"><label>Kiasi (${escapeHtml(item.unit)})</label>
          <input id="wastageQty" type="number" min="${item.unit === 'KG' || item.unit === 'Lita' ? '0.01' : '1'}" step="${item.unit === 'KG' || item.unit === 'Lita' ? '0.01' : '1'}" value="${item.unit === 'KG' || item.unit === 'Lita' ? '0.5' : '1'}"></div>
        <div class="field"><label>Sababu</label>
          <input id="wastageReason" type="text" value="Uharibifu" placeholder="Sababu ya uharibifu"></div>
      </div>`;
    dialog.classList.add('open');
    dialog.setAttribute('aria-hidden', 'false');
    const okBtn = $('adminDialogOk');
    if (okBtn) {
      okBtn.textContent = 'Rekodi Uharibifu';
      if (adminDialogOkHandler) okBtn.removeEventListener('click', adminDialogOkHandler);
      adminDialogOkHandler = () => {
        const qty = parseFloat($('wastageQty')?.value);
        const reason = $('wastageReason')?.value.trim() || 'Uharibifu';
        if (!stockQuantityIsValid(item, qty)) {
          showAdminToast(item.unit === 'KG' || item.unit === 'Lita' ? 'Weka kiasi sahihi.' : 'Weka idadi kamili ya bidhaa.', 'warn');
          return;
        }
        const avail = Number(item.stock) || 0;
        if (qty > avail) {
          showAdminToast('Stock haitoshi. Ipo tu: ' + formatStockQty(avail, item.unit), 'warn');
          return;
        }
        const updated = updateItemStock(itemId, -qty, 'wastage', reason);
        if (updated) {
          populateSaleItemSelect();
          renderSalesItems();
          renderStock();
          renderDashboard();
          renderPosUI();
          showAdminToast('✓ Uharibifu umerekodiwa: -' + formatStockQty(qty, item.unit));
        }
        closeAdminDialog();
      };
    }
  }

  function showReceiptSuccessDialog(receiptId, lineCount, grandTotal, cloudSaved) {
    const body = $('adminDialogBody');
    const dialog = $('adminDialog');
    if (!body || !dialog) return;
    const stats = computeSalesStats();
    const cloudNote = cloudSaved ? ' · ☁️ Imesave Supabase' : (window.CleverOrdersCloud?.isEnabled() ? ' · ⚠️ Simu tu' : '');
    body.innerHTML = `
      <div class="sale-success-dialog">
        <div class="ssd-icon-wrap" aria-hidden="true">
          <span class="ssd-ring"></span>
          <span class="ssd-check">✓</span>
        </div>
        <h3 class="ssd-title" id="adminDialogTitle">Risiti Imerekodiwa!</h3>
        <p class="ssd-sub">${lineCount} bidhaa · TSH ${formatMoney(grandTotal)}${cloudNote}</p>
        <div class="ssd-total ssd-total-inline"><span>Jumla Risiti</span><strong>TSH ${formatMoney(grandTotal)}</strong></div>
        <div class="ssd-smart">
          <div class="ssd-smart-chip"><span>Leo</span><b>TSH ${formatMoney(stats.todayTotal)}</b></div>
          <div class="ssd-smart-chip"><span>Mauzo leo</span><b>${stats.todayCount}</b></div>
        </div>
        <button type="button" class="btn btn-save ssd-print-btn" id="ssdPrintReceiptBtn">🖨 Chapisha Risiti</button>
      </div>`;
    dialog.classList.add('open');
    dialog.setAttribute('aria-hidden', 'false');
    $('ssdPrintReceiptBtn')?.addEventListener('click', () => printReceipt(receiptId));
    if (adminDialogTimer) clearTimeout(adminDialogTimer);
    adminDialogTimer = setTimeout(closeAdminDialog, 12000);
  }

  function renderSaleQtyPresets() {
    const wrap = $('saleQtyPresets');
    const item = getSelectedSaleItem();
    if (!wrap) return;
    if (!item || !['KG', 'Lita'].includes(item.unit)) {
      wrap.innerHTML = '';
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    wrap.innerHTML = [0.5, 1, 1.5, 2].map(qty =>
      `<button type="button" class="sales-qty-btn" data-qty="${qty}">${qty} ${escapeHtml(item.unit)}</button>`
    ).join('');
    wrap.querySelectorAll('.sales-qty-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if ($('saleQty')) $('saleQty').value = btn.dataset.qty;
        if ($('saleTotal')) delete $('saleTotal').dataset.manual;
        updateSaleTotalPreview();
      });
    });
  }

  function getSaleCartTotal() {
    return saleCart.reduce((s, x) => s + (Number(x.total) || 0), 0);
  }

  function renderSaleCart() {
    const wrap = $('saleCartWrap');
    const list = $('saleCartList');
    const totalEl = $('saleCartTotal');
    const addBtn = $('addToSaleCartBtn');
    if (!wrap || !list) return;
    const showCart = hasPerm('sales');
    wrap.classList.toggle('hidden', !showCart || !saleCart.length);
    if (addBtn) addBtn.classList.toggle('hidden', !showCart);
    const recordBtn = $('recordSaleBtn');
    if (recordBtn && isSellerQuick()) {
      recordBtn.textContent = saleCart.length ? '✓ Rekodi Risiti (' + saleCart.length + ')' : '✓ Rekodi Sasa';
    }
    if (!saleCart.length) return;
    list.innerHTML = saleCart.map((line, idx) => `
      <div class="sale-cart-line">
        <div class="sale-cart-line-main">
          <strong>${escapeHtml(line.itemName)}</strong>
          <span>${escapeHtml(String(line.qty))} ${escapeHtml(line.unit)} · TSH ${formatMoney(line.total)}</span>
        </div>
        <div class="sale-cart-line-controls" aria-label="Badilisha kiasi cha ${escapeHtml(line.itemName)}">
          <button type="button" class="sale-cart-qty" data-cart-down="${idx}" aria-label="Punguza ${escapeHtml(line.itemName)}">−</button>
          <b>${escapeHtml(String(line.qty))}</b>
          <button type="button" class="sale-cart-qty" data-cart-up="${idx}" aria-label="Ongeza ${escapeHtml(line.itemName)}">+</button>
          <button type="button" class="btn btn-delete btn-sm" data-cart-remove="${idx}" aria-label="Ondoa ${escapeHtml(line.itemName)}">×</button>
        </div>
      </div>
    `).join('');
    if (totalEl) totalEl.textContent = 'TSH ' + formatMoney(getSaleCartTotal());
    list.querySelectorAll('[data-cart-remove]').forEach(btn => {
      btn.addEventListener('click', () => {
        saleCart.splice(Number(btn.dataset.cartRemove), 1);
        saveCurrentPosDraft();
        renderSaleCart();
      });
    });
    list.querySelectorAll('[data-cart-down], [data-cart-up]').forEach(btn => {
      btn.addEventListener('click', () => changeSaleCartQty(Number(btn.dataset.cartDown ?? btn.dataset.cartUp), btn.hasAttribute('data-cart-up') ? 1 : -1));
    });
    updatePosCashChange();
  }

  function changeSaleCartQty(index, direction) {
    const line = saleCart[index];
    if (!line) return;
    const step = ['KG', 'Lita'].includes(line.unit) ? 0.5 : 1;
    const nextQty = Math.round((Number(line.qty) + step * direction) * 100) / 100;
    if (nextQty <= 0) {
      saleCart.splice(index, 1);
    } else {
      if (line.trackStock !== false) {
        const item = getAllSalesItems().find(x => x.id === line.itemId);
        const reservedElsewhere = saleCart.reduce((sum, other, i) => sum + (i !== index && other.itemId === line.itemId ? Number(other.qty) || 0 : 0), 0);
        const available = Number(item?.stock) || 0;
        if (reservedElsewhere + nextQty > available) {
          showAdminToast('Stock haitoshi. Ipo: ' + formatStockQty(available, line.unit), 'warn');
          return;
        }
      }
      const rate = (Number(line.total) || 0) / (Number(line.qty) || 1);
      line.qty = nextQty;
      line.total = Math.round(rate * nextQty);
    }
    saveCurrentPosDraft();
    renderSaleCart();
    renderPosProductGrid();
  }

  function addToSaleCart() {
    if (!hasPerm('sales')) return;
    if (!requireSingleBranch('kuuza')) return;
    const item = getSelectedSaleItem();
    const qty = parseFloat($('saleQty')?.value);
    const total = parseInt($('saleTotal')?.value, 10);
    if (!item) { showAdminToast('Chagua bidhaa kwanza.', 'warn'); return; }
    if (!saleQtyIsValid(item, qty)) { showAdminToast(item.unit === 'KG' || item.unit === 'Lita' ? 'Weka kiasi sahihi.' : 'Weka idadi kamili ya bidhaa.', 'warn'); return; }
    if (!total || total <= 0) { showAdminToast('Weka bei ya mauzo.', 'warn'); return; }
    if (item.trackStock !== false) {
      const inCart = saleCart.filter(x => x.itemId === item.id).reduce((s, x) => s + x.qty, 0);
      const avail = Number(item.stock) || 0;
      if (inCart + qty > avail) {
        showAdminToast('Stock haitoshi kwa risiti. Ipo: ' + formatStockQty(avail, item.unit), 'warn');
        return;
      }
    }
    saleCart.push({
      itemId: item.id,
      itemName: item.name,
      category: item.category,
      qty,
      unit: item.unit,
      unitPrice: item.price,
      costPrice: getItemCostPrice(item),
      total,
      trackStock: item.trackStock !== false
    });
    saveCurrentPosDraft();
    ['saleQty', 'saleTotal'].forEach(id => {
      if ($(id)) {
        $(id).value = '';
        if (id === 'saleTotal') delete $(id).dataset.manual;
      }
    });
    if ($('saleItemSelect')) $('saleItemSelect').value = '';
    updateSaleTotalPreview();
    renderSaleQtyPresets();
    renderSaleCart();
    showAdminToast('✓ Imeongezwa kwenye risiti');
    updatePosCashChange();
  }

  function clearSaleCart() {
    saleCart = [];
    saveCurrentPosDraft();
    renderSaleCart();
  }

  async function recordSaleCart() {
    if (!hasPerm('sales') || !saleCart.length) return;
    const writeBranch = requireSingleBranch('kuuza');
    if (!writeBranch) return;
    const payment = $('salePayment')?.value || 'cash';
    const phone = $('salePhone')?.value.trim() || '';
    const notes = $('saleNotes')?.value.trim() || '';
    const paid = Number($('posCashPaid')?.value) || 0;
    const receiptTotal = getSaleCartTotal();
    if (payment === 'cash' && paid > 0 && paid < receiptTotal) {
      showAdminToast('Kiasi kilicholipwa ni kidogo kwa TSH ' + formatMoney(receiptTotal - paid) + '.', 'warn');
      $('posCashPaid')?.focus();
      return;
    }
    const session = getSession();
    const branch = getBranchById(writeBranch);
    const receiptId = 'rcpt-' + Date.now();
    const log = getBranchSalesLog(writeBranch);
    let grandTotal = 0;

    const currentItems = getAllSalesItems();
    const cartQtyByItem = new Map();
    for (const line of saleCart) {
      cartQtyByItem.set(line.itemId, (cartQtyByItem.get(line.itemId) || 0) + (Number(line.qty) || 0));
    }
    for (const [itemId, requestedQty] of cartQtyByItem) {
      const item = currentItems.find(x => x.id === itemId && x.active !== false);
      if (!item) {
        showAdminToast('Bidhaa kwenye risiti haipatikani tena. Ondoa na ongeza tena.', 'warn');
        return;
      }
      if (item.trackStock !== false && requestedQty > (Number(item.stock) || 0)) {
        showAdminToast('Stock haitoshi kwa ' + item.name + '. Ipo: ' + formatStockQty(item.stock, item.unit), 'warn');
        return;
      }
    }

    const lineCount = saleCart.length;
    const newSales = [];
    saleCart.forEach(line => {
      const econ = buildSaleEconomicsFields(
        currentItems.find(x => x.id === line.itemId),
        line.qty,
        line.total
      );
      const sale = {
        id: 'sale-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        receiptId,
        at: new Date().toISOString(),
        itemId: line.itemId,
        itemName: line.itemName,
        category: line.category,
        qty: line.qty,
        unit: line.unit,
        unitPrice: line.unitPrice,
        costPrice: line.costPrice ?? econ.costPrice,
        costTotal: econ.costTotal,
        profit: econ.profit,
        marginPct: econ.marginPct,
        total: line.total,
        payment,
        phone,
        notes,
        seller: session?.user || 'staff',
        branchId: branch?.id || '',
        branchName: branch?.name || ''
      };
      log.unshift(sale);
      newSales.push(sale);
      grandTotal += line.total;
      if (line.trackStock !== false) {
        updateItemStock(line.itemId, -line.qty, 'sale', 'Mauzo (risiti)', sale.id);
      }
    });
    if (log.length > 500) log.length = 500;
    saveBranchData(SALES_LOG_KEY, log, writeBranch);

    saleCart = [];
    saveCurrentPosDraft();
    ['salePhone', 'saleNotes'].forEach(id => { if ($(id)) $(id).value = ''; });
    renderSaleCart();
    renderSales();
    renderStock();
    renderDashboard();
    populateSaleItemSelect();
    updateSellerQuickUI();
    renderPosUI();
    if ($('posCashPaid')) $('posCashPaid').value = '';
    updatePosCashChange();

    const cloudSaved = await syncSalesToCloud(newSales);
    showReceiptSuccessDialog(receiptId, lineCount, grandTotal, cloudSaved);
  }

  async function recordSale() {
    if (!hasPerm('sales')) return;
    if (!requireSingleBranch('kuuza')) return;
    if (saleCart.length) {
      recordSaleCart();
      return;
    }
    const item = getSelectedSaleItem();
    const qty = parseFloat($('saleQty')?.value);
    const total = parseInt($('saleTotal')?.value, 10);
    const payment = $('salePayment')?.value || 'cash';
    const phone = $('salePhone')?.value.trim() || '';
    const notes = $('saleNotes')?.value.trim() || '';
    const session = getSession();

    if (!item) { showAdminToast('Chagua bidhaa kwanza.', 'warn'); return; }
    if (!saleQtyIsValid(item, qty)) { showAdminToast(item.unit === 'KG' || item.unit === 'Lita' ? 'Weka kiasi sahihi.' : 'Weka idadi kamili ya bidhaa.', 'warn'); return; }
    if (!total || total <= 0) { showAdminToast('Weka bei ya mauzo.', 'warn'); return; }
    const paid = Number($('posCashPaid')?.value) || 0;
    if (payment === 'cash' && paid > 0 && paid < total) {
      showAdminToast('Kiasi kilicholipwa ni kidogo kwa TSH ' + formatMoney(total - paid) + '.', 'warn');
      $('posCashPaid')?.focus();
      return;
    }

    if (item.trackStock !== false) {
      const avail = Number(item.stock) || 0;
      if (avail <= 0) {
        showAdminToast('Stock imeisha kwa ' + item.name + '. Ongeza stock kwanza.', 'warn');
        return;
      }
      if (qty > avail) {
        showAdminToast('Stock haitoshi. Ipo tu: ' + formatStockQty(avail, item.unit), 'warn');
        return;
      }
    }

    const writeBranch = getCurrentBranchId();
    const branch = getBranchById(writeBranch);
    const receiptId = 'rcpt-' + Date.now();
    const econ = buildSaleEconomicsFields(item, qty, total);
    const sale = {
      id: 'sale-' + Date.now(),
      receiptId,
      at: new Date().toISOString(),
      itemId: item.id,
      itemName: item.name,
      category: item.category,
      qty,
      unit: item.unit,
      unitPrice: item.price,
      costPrice: econ.costPrice,
      costTotal: econ.costTotal,
      profit: econ.profit,
      marginPct: econ.marginPct,
      total,
      payment,
      phone,
      notes,
      seller: session?.user || 'staff',
      branchId: branch?.id || '',
      branchName: branch?.name || ''
    };

    const log = getBranchSalesLog(writeBranch);
    log.unshift(sale);
    if (log.length > 500) log.length = 500;
    saveBranchData(SALES_LOG_KEY, log, writeBranch);
    saveCurrentPosDraft();

    let stockAfter = null;
    if (item.trackStock !== false) {
      stockAfter = updateItemStock(item.id, -qty, 'sale', 'Mauzo', sale.id);
    }
    sale.stockAfter = stockAfter ? stockAfter.stock : null;

    ['saleQty', 'saleTotal', 'salePhone', 'saleNotes'].forEach(id => {
      if ($(id)) {
        $(id).value = '';
        if (id === 'saleTotal') delete $(id).dataset.manual;
      }
    });
    if ($('saleItemSelect')) $('saleItemSelect').value = '';
    updateSaleTotalPreview();
    renderSaleQtyPresets();
    renderSales();
    renderStock();
    renderDashboard();
    populateSaleItemSelect();
    renderPosUI();
    if ($('posCashPaid')) $('posCashPaid').value = '';
    updatePosCashChange();
    updateSellerQuickUI();

    const cloudSaved = await syncSaleToCloud(sale);
    showSaleSuccessDialog(sale, cloudSaved);
  }

  function computeSalesStats() {
    const sales = getSalesLog();
    const total = sales.reduce((s, x) => s + (Number(x.total) || 0), 0);
    const today = sales.filter(x => isToday(x.at));
    const todayTotal = today.reduce((s, x) => s + (Number(x.total) || 0), 0);
    let totalProfit = 0;
    let todayProfit = 0;
    const kgSold = sales.reduce((s, x) => {
      if (x.unit === 'KG') return s + (Number(x.qty) || 0);
      return s;
    }, 0);
    const byItem = {};
    sales.forEach(x => {
      const econ = resolveSaleEconomics(x);
      totalProfit += econ.profit;
      if (isToday(x.at)) todayProfit += econ.profit;
      const key = x.itemName || 'Nyingine';
      if (!byItem[key]) byItem[key] = { qty: 0, total: 0, profit: 0, unit: x.unit, count: 0 };
      byItem[key].qty += Number(x.qty) || 0;
      byItem[key].total += Number(x.total) || 0;
      byItem[key].profit += econ.profit;
      byItem[key].count += 1;
    });
    return {
      count: sales.length,
      total,
      todayCount: today.length,
      todayTotal,
      totalProfit,
      todayProfit,
      kgSold: Math.round(kgSold * 10) / 10,
      byItem
    };
  }

  function renderSalesSummary() {
    const el = $('salesSummary');
    if (!el) return;
    const s = computeSalesStats();
    const pToday = computeProfitStats('today');
    el.innerHTML = `
      <div class="summary-chip highlight"><span>Jumla Mauzo</span><b>TSH ${formatMoney(s.total)}</b></div>
      <div class="summary-chip"><span>Leo</span><b>TSH ${formatMoney(s.todayTotal)}</b></div>
      <div class="summary-chip profit-chip"><span>Faida Leo</span><b>TSH ${formatMoney(pToday.netProfit)}</b></div>
      <div class="summary-chip"><span>Mauzo</span><b>${s.count}</b></div>
      <div class="summary-chip"><span>Leo</span><b>${s.todayCount}</b></div>
      <div class="summary-chip"><span>KG iliyouzwa</span><b>${s.kgSold || '—'}</b></div>
    `;
  }

  function renderSalesBreakdown() {
    const el = $('salesBreakdown');
    if (!el) return;
    const { byItem } = computeSalesStats();
    const entries = Object.entries(byItem).sort((a, b) => b[1].total - a[1].total);
    if (!entries.length) {
      el.innerHTML = '';
      return;
    }
    el.innerHTML = `
      <div class="sales-breakdown-head">🏆 Bidhaa zinazouzwa zaidi</div>
      <div class="sales-breakdown-grid">
        ${entries.slice(0, 8).map(([name, data], i) => `
          <div class="sales-breakdown-chip">
            <span class="sales-rank-num">${i + 1}</span>
            <b>${escapeHtml(name)}</b>
            <span>${data.qty} ${escapeHtml(data.unit)} · ${data.count || 0}× · TSH ${formatMoney(data.total)}</span>
            ${data.profit != null ? '<small>Faida: TSH ' + formatMoney(data.profit) + '</small>' : ''}
          </div>
        `).join('')}
      </div>`;
  }

  function renderSales() {
    renderSalesSummary();
    renderSalesBreakdown();
    renderStaffSalesPerformance();
    renderDashboard();
    const el = $('salesList');
    if (!el) return;
    const sales = getSalesLog();
    if (!sales.length) {
      el.innerHTML = '<div class="empty">Hakuna mauzo bado. Rekodi mauzo kwenye sehemu ya Mauzo ya Nyama.</div>';
      return;
    }
    el.innerHTML = sales.slice(0, 100).map(x => `
      <article class="order-card sales-card">
        <div class="order-card-head">
          <div>
            <strong>${escapeHtml(formatOrderDate(x.at))}</strong>
            <span class="order-meta">${escapeHtml(x.category)} · ${escapeHtml(paymentLabel(x.payment))} · ${escapeHtml(x.seller || 'staff')}${(isAllBranchesMode() || x.branchName) ? ' · 🏪 ' + escapeHtml(x.branchName || '—') : ''}${x.editedAt ? ' · ✏ imehaririwa' : ''}</span>
          </div>
          <strong class="order-total">TSH ${formatMoney(x.total)}</strong>
        </div>
        <div class="order-card-body">
          <div class="order-row"><span>Bidhaa</span><b>${escapeHtml(x.itemName)}</b></div>
          <div class="order-row"><span>Kiasi</span><b>${escapeHtml(String(x.qty))} ${escapeHtml(x.unit)}</b></div>
          ${x.receiptId ? '<div class="order-row"><span>Risiti</span><b>' + escapeHtml(x.receiptId) + '</b></div>' : ''}
          ${x.phone ? '<div class="order-row"><span>Simu</span><b>' + escapeHtml(x.phone) + '</b></div>' : ''}
          ${x.notes ? '<div class="order-row"><span>Maelezo</span><b>' + escapeHtml(x.notes) + '</b></div>' : ''}
        </div>
        ${renderSaleManageActions(x)}
      </article>
    `).join('');
    bindSaleManageEvents(el);
  }

  function exportSalesCsv() {
    const sales = getSalesLog();
    const branch = getCurrentBranch();
    if (!sales.length) { alert('Hakuna mauzo ya kupakua.'); return; }
    const header = ['Tarehe', 'Tawi', 'Bidhaa', 'Aina', 'Kiasi', 'Kipimo', 'Bei/TSH', 'Gharama', 'Faida', 'Jumla TSH', 'Malipo', 'Simu', 'Maelezo', 'Muuzaji'];
    const rows = [header.join(',')];
    sales.forEach(x => {
      const econ = resolveSaleEconomics(x);
      rows.push([
        csvEscape(formatOrderDate(x.at)),
        csvEscape(x.branchName || branch?.name || ''),
        csvEscape(x.itemName),
        csvEscape(x.category),
        csvEscape(x.qty),
        csvEscape(x.unit),
        csvEscape(x.unitPrice),
        csvEscape(econ.costTotal),
        csvEscape(econ.profit),
        csvEscape(x.total),
        csvEscape(paymentLabel(x.payment)),
        csvEscape(x.phone),
        csvEscape(x.notes),
        csvEscape(x.seller)
      ].join(','));
    });
    const slug = (branch?.name || 'mauzo').replace(/[^\w\-]+/g, '-').slice(0, 24);
    downloadCsv('clever-kitimoto-mauzo-' + slug + '-' + new Date().toISOString().slice(0, 10) + '.csv', rows);
  }

  function clearSales() {
    if (!hasPerm('sales_clear')) return;
    if (isAllBranchesMode()) {
      if (!confirm('Futa mauzo ya MATAWI YOTE? Hii haiwezi rudishwa.')) return;
      getBranches().forEach(b => localStorage.removeItem(branchStorageKey(SALES_LOG_KEY, b.id)));
    } else {
      const branch = getCurrentBranch();
      const label = branch?.name || 'tawi hili';
      if (!confirm('Futa historia yote ya mauzo kwa ' + label + '?')) return;
      localStorage.removeItem(branchStorageKey(SALES_LOG_KEY));
    }
    renderSales();
  }

  function escapeHtml(v) {
    return String(v).replace(/[&<>'"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;' }[c]));
  }

  let adminDialogTimer = null;
  let adminToastTimer = null;

  function closeAdminDialog() {
    const el = $('adminDialog');
    if (!el) return;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
    if (adminDialogTimer) {
      clearTimeout(adminDialogTimer);
      adminDialogTimer = null;
    }
    editSaleId = null;
    const okBtn = $('adminDialogOk');
    adminDialogOkHandler = null;
    if (okBtn) okBtn.textContent = 'Sawa ✓';
    $('adminDialogCancel')?.classList.add('hidden');
  }

  function showAdminToast(msg, type) {
    const el = $('adminToast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'admin-toast visible' + (type ? ' admin-toast-' + type : '');
    if (adminToastTimer) clearTimeout(adminToastTimer);
    adminToastTimer = setTimeout(() => {
      el.classList.remove('visible');
    }, 3200);
  }

  function showSaleSuccessDialog(sale, cloudSaved) {
    const body = $('adminDialogBody');
    const dialog = $('adminDialog');
    if (!body || !dialog) return;

    const stats = computeSalesStats();
    const payIcon = { cash: '💵', mpesa: '📱', lipa: '💳' }[sale.payment] || '💰';
    const cloudNote = cloudSaved ? ' · ☁️ Imesave Supabase' : (window.CleverOrdersCloud?.isEnabled() ? ' · ⚠️ Simu tu (hakijasave online)' : '');

    body.innerHTML = `
      <div class="sale-success-dialog">
        <div class="ssd-icon-wrap" aria-hidden="true">
          <span class="ssd-ring"></span>
          <span class="ssd-check">✓</span>
        </div>
        <h3 class="ssd-title" id="adminDialogTitle">Mauzo Yamerekodiwa!</h3>
        <p class="ssd-sub">Imehifadhiwa kwa mafanikio · ${escapeHtml(formatOrderDate(sale.at))}${sale.branchName ? ' · ' + escapeHtml(sale.branchName) : ''}${cloudNote}</p>
        <div class="ssd-card">
          <div class="ssd-item-head">
            <span class="ssd-cat">${escapeHtml(sale.category || 'Bidhaa')}</span>
            <strong>${escapeHtml(sale.itemName)}</strong>
          </div>
          <div class="ssd-rows">
            <div class="ssd-row"><span>Kiasi</span><b>${escapeHtml(String(sale.qty))} ${escapeHtml(sale.unit)}</b></div>
            <div class="ssd-row"><span>Malipo</span><b>${payIcon} ${escapeHtml(paymentLabel(sale.payment))}</b></div>
            ${sale.phone ? '<div class="ssd-row"><span>Simu</span><b>' + escapeHtml(sale.phone) + '</b></div>' : ''}
            ${sale.notes ? '<div class="ssd-row"><span>Maelezo</span><b>' + escapeHtml(sale.notes) + '</b></div>' : ''}
            <div class="ssd-row"><span>Muuzaji</span><b>${escapeHtml(sale.seller || 'staff')}</b></div>
            ${sale.stockAfter != null ? '<div class="ssd-row"><span>Stock baada ya mauzo</span><b>' + escapeHtml(formatStockQty(sale.stockAfter, sale.unit)) + '</b></div>' : ''}
          </div>
          <div class="ssd-total">
            <span>Jumla</span>
            <strong>TSH ${formatMoney(sale.total)}</strong>
          </div>
        </div>
        <div class="ssd-smart">
          <div class="ssd-smart-chip"><span>Leo</span><b>TSH ${formatMoney(stats.todayTotal)}</b></div>
          <div class="ssd-smart-chip"><span>Mauzo leo</span><b>${stats.todayCount}</b></div>
          <div class="ssd-smart-chip"><span>KG leo</span><b>${stats.kgSold || '—'}</b></div>
        </div>
        <button type="button" class="btn btn-save ssd-print-btn" id="ssdPrintReceiptBtn">🖨 Chapisha Risiti</button>
      </div>`;

    dialog.classList.add('open');
    dialog.setAttribute('aria-hidden', 'false');
    $('adminDialogOk')?.focus();
    $('ssdPrintReceiptBtn')?.addEventListener('click', () => printReceipt(sale.receiptId || sale.id));

    if (adminDialogTimer) clearTimeout(adminDialogTimer);
    adminDialogTimer = setTimeout(closeAdminDialog, 7000);
  }

  function formatMoney(n) {
    return Number(n || 0).toLocaleString('en-US');
  }

  function isToday(iso) {
    const d = new Date(iso);
    const t = new Date();
    return d.getDate() === t.getDate() && d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear();
  }

  function getVisits() {
    try {
      const saved = JSON.parse(localStorage.getItem(VISIT_LOG_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function computeStats() {
    const orders = getOrders();
    const visits = getVisits();
    const totalRevenue = orders.reduce((s, o) => s + orderAmount(o), 0);
    const todayOrders = orders.filter(o => isToday(o.at));
    const todayVisits = visits.filter(v => isToday(v.at));
    const uniqueVisitors = new Set(visits.map(v => v.visitorId)).size;
    const uniqueCustomers = new Set(orders.map(o => (o.phone || '').trim()).filter(Boolean)).size;
    const menu = orders.filter(o => o.channel === 'menu').length;
    const whatsapp = orders.filter(o => o.channel === 'whatsapp').length;
    const sms = orders.filter(o => o.channel === 'sms').length;
    const sales = computeSalesStats();
    const stock = computeStockStats();

    return {
      orderCount: orders.length,
      totalRevenue,
      todayOrderCount: todayOrders.length,
      todayRevenue: todayOrders.reduce((s, o) => s + orderAmount(o), 0),
      visitCount: visits.length,
      todayVisitCount: todayVisits.length,
      uniqueVisitors,
      uniqueCustomers,
      menu,
      whatsapp,
      sms,
      salesCount: sales.count,
      salesTotal: sales.total,
      salesToday: sales.todayTotal,
      salesTodayCount: sales.todayCount,
      kgSold: sales.kgSold,
      stockLow: stock.low,
      stockOut: stock.out,
      stockKg: stock.totalKg
    };
  }

  function computeDashboardData() {
    const s = computeStats();
    const sales = getSalesLog();
    const orders = getOrders();
    const todaySales = sales.filter(x => isToday(x.at));

    const todayByItem = {};
    todaySales.forEach(x => {
      const k = x.itemName || 'Nyingine';
      if (!todayByItem[k]) todayByItem[k] = { qty: 0, total: 0, unit: x.unit };
      todayByItem[k].qty += Number(x.qty) || 0;
      todayByItem[k].total += Number(x.total) || 0;
    });
    const topToday = Object.entries(todayByItem).sort((a, b) => b[1].total - a[1].total)[0] || null;
    const todayKg = Math.round(todaySales.reduce((sum, x) => {
      if (x.unit === 'KG') return sum + (Number(x.qty) || 0);
      return sum;
    }, 0) * 10) / 10;
    const showReports = hasPerm('reports');
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = i === 0 ? 'Leo' : d.toLocaleDateString('sw-TZ', { weekday: 'short' });
      const daySales = sales.filter(x => x.at && x.at.slice(0, 10) === key);
      const dayOrders = orders.filter(x => x.at && x.at.slice(0, 10) === key);
      const salesTotal = daySales.reduce((sum, x) => sum + (Number(x.total) || 0), 0);
      const ordersTotal = dayOrders.reduce((sum, o) => sum + orderAmount(o), 0);
      days.push({
        key,
        label,
        salesTotal,
        ordersTotal,
        total: salesTotal + ordersTotal,
        count: daySales.length + dayOrders.length,
        isToday: i === 0
      });
    }
    const maxDayTotal = Math.max(...days.map(d => d.total), 1);

    const activity = [
      ...sales.slice(0, 25).map(x => ({
        type: 'sale',
        at: x.at,
        title: x.itemName,
        sub: String(x.qty) + ' ' + (x.unit || ''),
        amount: Number(x.total) || 0,
        payment: x.payment,
        seller: x.seller
      })),
      ...(showReports ? orders.slice(0, 25).map(o => ({
        type: 'order',
        at: o.at,
        title: o.phone || 'Oda mpya',
        sub: ((o.items || []).length) + ' bidhaa · ' + (o.channel || '—'),
        amount: orderAmount(o),
        payment: o.payment,
        seller: o.channel
      })) : [])
    ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 3);

    const insights = [];
    if (s.stockOut > 0) {
      insights.push({
        type: 'danger',
        icon: '🔴',
        text: s.stockOut + ' bidhaa zimeisha' + (showReports ? ' — ongeza haraka!' : ' — wasiliana na Meneja')
      });
    } else if (s.stockLow > 0) {
      insights.push({ type: 'warn', icon: '⚠️', text: s.stockLow + ' bidhaa ziko chini ya kiwango cha onyo' });
    } else {
      insights.push({ type: 'ok', icon: '✓', text: 'Stock zote ziko salama kwa tawi hili' });
    }

    const todayCombined = s.todayRevenue + s.salesToday;
    if (showReports) {
      if (todayCombined > 0) {
        insights.push({ type: 'money', icon: '💰', text: 'Mapato ya leo: TSH ' + formatMoney(todayCombined) });
      } else {
        insights.push({ type: 'info', icon: '📋', text: 'Hakuna mapato leo bado — rekodi mauzo au subiri oda' });
      }
    } else if (s.salesToday > 0) {
      insights.push({ type: 'money', icon: '💰', text: 'Mauzo ya leo: TSH ' + formatMoney(s.salesToday) });
    } else {
      insights.push({ type: 'info', icon: '📋', text: 'Hakuna mauzo leo bado — rekodi mauzo ya kwanza' });
    }

    if (topToday) {
      insights.push({
        type: 'hot',
        icon: '🔥',
        text: 'Leo ' + topToday[0] + ' inaongoza (TSH ' + formatMoney(topToday[1].total) + ')'
      });
    }

    if (showReports && s.todayVisitCount > 0 && s.todayVisitCount > s.todayOrderCount) {
      insights.push({
        type: 'info',
        icon: '👀',
        text: s.todayVisitCount + ' wageni leo, oda ' + s.todayOrderCount + ' — fuatilia ubadilishaji'
      });
    }

    if (s.salesTodayCount > 0) {
      insights.push({
        type: 'sale',
        icon: '🥩',
        text: s.salesTodayCount + ' mauzo leo · ' + (s.kgSold ? s.kgSold + ' KG jumla' : 'rekodi imeendelea vizuri')
      });
    }

    const { byItem } = computeSalesStats();
    const topAll = Object.entries(byItem).sort((a, b) => b[1].total - a[1].total).slice(0, 5);
    const topByQty = Object.entries(byItem).sort((a, b) => b[1].qty - a[1].qty).slice(0, 3);
    const profitToday = computeProfitStats('today');

    if (profitToday.hasCostData && (profitToday.profit !== 0 || profitToday.revenue > 0)) {
      insights.push({
        type: profitToday.netProfit >= 0 ? 'money' : 'danger',
        icon: profitToday.netProfit >= 0 ? '📈' : '📉',
        text: 'Faida halisi leo: TSH ' + formatMoney(profitToday.netProfit) + ' (' + profitToday.netMarginPct + '% net)'
      });
    }
    if (topByQty[0]) {
      insights.push({
        type: 'hot',
        icon: '🏆',
        text: 'Inayouzwa zaidi (kiasi): ' + topByQty[0][0] + ' — ' + topByQty[0][1].qty + ' ' + (topByQty[0][1].unit || '')
      });
    }

    const stock = computeStockStats();
    const stockPct = stock.tracked ? Math.round((stock.ok / stock.tracked) * 100) : 100;

    const payMix = { cash: 0, mpesa: 0, lipa: 0 };
    todaySales.forEach(x => {
      if (payMix[x.payment] != null) payMix[x.payment] += Number(x.total) || 0;
    });
    const payTotal = Object.values(payMix).reduce((a, b) => a + b, 0) || 1;

    return {
      ...s,
      topToday,
      days,
      maxDayTotal,
      activity,
      insights,
      topAll,
      topByQty,
      profitToday,
      stockPct,
      todayCombined,
      stock,
      payMix,
      payTotal,
      todayKg,
      showReports
    };
  }

  function dashGreeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Habari za asubuhi';
    if (h < 17) return 'Habari za mchana';
    return 'Habari za jioni';
  }

  function dashStatusLabel(d, sellerMode) {
    if (d.stockOut > 0) return { text: 'Stock inahitaji umakini', cls: 'danger' };
    if (d.stockLow > 0) return { text: 'Stock chini — angalia stoo', cls: 'warn' };
    const active = sellerMode ? d.salesToday > 0 : d.todayCombined > 0;
    if (active) return { text: 'Unafanya vizuri leo', cls: 'ok' };
    return { text: 'Tayari kwa siku mpya', cls: 'neutral' };
  }

  function scrollToPanel(id) {
    const viewMap = { priceSection: 'menuView', priceForms: 'menuView', menuSection: 'menuView', customMenuSection: 'menuView', saveSection: 'menuView' };
    const viewId = viewMap[id] || id;
    if ($(viewId) || ADMIN_VIEWS.some(v => v.id === viewId)) {
      switchAdminView(viewId);
      return;
    }
    const el = $(id);
    if (!el) return;
    el.classList.remove('hidden');
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderDashboard() {
    const root = $('dashboardRoot');
    if (isSellerQuick()) {
      updateSellerQuickUI();
      return;
    }
    if (!root) return;

    const d = computeDashboardData();
    const branch = getCurrentBranch();
    const status = dashStatusLabel(d, false);
    const now = new Date();
    const dateStr = now.toLocaleDateString('sw-TZ', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    const canSales = hasPerm('sales');
    const canStock = hasPerm('stock_add') || hasPerm('stock_view');

    const dashSubtitle = document.querySelector('#dashboardPanel .panel-note-tight');
    if (dashSubtitle) {
      dashSubtitle.textContent = 'Muhtasari wa biashara — mauzo, stock, na wateja kwa muda halisi';
    }

    root.classList.remove('dashboard-root-seller');

    const combinedTotal = d.totalRevenue + d.salesTotal;
    const avgOrder = d.orderCount ? Math.round(d.totalRevenue / d.orderCount) : 0;

    root.innerHTML = `
      <section class="dash-hero">
        <div class="dash-hero-main">
          <span class="dash-hero-greet">${dashGreeting()} 👋</span>
          <h3 class="dash-hero-title">${escapeHtml(branch?.name || 'Clever Kitimoto')}</h3>
          <p class="dash-hero-date">${escapeHtml(dateStr)}</p>
          <div class="dash-hero-tags">
            <span class="dash-pill dash-pill-${status.cls}">${escapeHtml(status.text)}</span>
            ${branch?.location ? '<span class="dash-pill dash-pill-muted">📍 ' + escapeHtml(branch.location) + '</span>' : ''}
          </div>
        </div>
        <div class="dash-hero-kpi">
          <span class="dash-hero-kpi-label">Mapato Leo</span>
          <strong class="dash-hero-kpi-value">TSH ${formatMoney(d.todayCombined)}</strong>
          <span class="dash-hero-kpi-sub">${d.todayOrderCount + d.salesTodayCount} shughuli leo${d.profitToday?.hasCostData ? ' · Faida TSH ' + formatMoney(d.profitToday.netProfit) : ''}</span>
        </div>
      </section>

      <div class="dash-insights" role="list">
        ${d.insights.map(ins => `
          <div class="dash-insight dash-insight-${ins.type}" role="listitem">
            <span class="dash-insight-icon" aria-hidden="true">${ins.icon}</span>
            <span>${escapeHtml(ins.text)}</span>
          </div>
        `).join('')}
      </div>

      <div class="dash-kpi-grid">
        <article class="dash-kpi dash-kpi-primary">
          <div class="dash-kpi-icon" aria-hidden="true">💰</div>
          <div class="dash-kpi-body">
            <span class="dash-kpi-label">Jumla Mapato</span>
            <strong class="dash-kpi-value">TSH ${formatMoney(combinedTotal)}</strong>
            <span class="dash-kpi-sub">Oda TSH ${formatMoney(d.totalRevenue)} · Mauzo TSH ${formatMoney(d.salesTotal)}</span>
          </div>
        </article>
        <article class="dash-kpi dash-kpi-sales">
          <div class="dash-kpi-icon" aria-hidden="true">🥩</div>
          <div class="dash-kpi-body">
            <span class="dash-kpi-label">Mauzo ya Nyama</span>
            <strong class="dash-kpi-value">${d.salesCount}</strong>
            <span class="dash-kpi-sub">Leo ${d.salesTodayCount} · ${d.kgSold || 0} KG · TSH ${formatMoney(d.salesToday)}</span>
          </div>
        </article>
        <article class="dash-kpi dash-kpi-stock${d.stockOut ? ' dash-kpi-danger' : d.stockLow ? ' dash-kpi-warn' : ''}">
          <div class="dash-kpi-ring" style="--pct:${d.stockPct}" aria-hidden="true">
            <span>${d.stockPct}%</span>
          </div>
          <div class="dash-kpi-body">
            <span class="dash-kpi-label">Stock / Stoo</span>
            <strong class="dash-kpi-value">${d.stockOut ? d.stockOut + ' imeisha' : d.stockLow ? d.stockLow + ' chini' : 'Salama'}</strong>
            <span class="dash-kpi-sub">${d.stockKg || 0} KG kwenye stoo · ${d.stock.ok}/${d.stock.tracked} bidhaa</span>
          </div>
        </article>
        <article class="dash-kpi dash-kpi-profit${d.profitToday?.netProfit >= 0 ? '' : ' dash-kpi-danger'}">
          <div class="dash-kpi-icon" aria-hidden="true">📈</div>
          <div class="dash-kpi-body">
            <span class="dash-kpi-label">Faida Halisi Leo</span>
            <strong class="dash-kpi-value">TSH ${formatMoney(d.profitToday?.netProfit || 0)}</strong>
            <span class="dash-kpi-sub">Faida ${formatMoney(d.profitToday?.profit || 0)} · Uharibifu ${formatMoney(d.profitToday?.wastageLoss || 0)} · ${d.profitToday?.netMarginPct || 0}% net</span>
          </div>
        </article>
        <article class="dash-kpi">
          <div class="dash-kpi-icon" aria-hidden="true">📱</div>
          <div class="dash-kpi-body">
            <span class="dash-kpi-label">Wateja & Oda</span>
            <strong class="dash-kpi-value">${d.orderCount}</strong>
            <span class="dash-kpi-sub">${d.uniqueCustomers} wateja · Leo ${d.todayOrderCount} · Menu ${d.menu} · WA ${d.whatsapp} · SMS ${d.sms}</span>
          </div>
        </article>
      </div>

      <div class="dash-main-grid">
        <article class="dash-card dash-card-chart">
          <div class="dash-card-head">
            <h4>📈 Mapato — Siku 7</h4>
            <span class="dash-card-meta">Oda + mauzo kwa tawi</span>
          </div>
          <div class="dash-chart">
            ${d.days.map(day => {
              return `
                <div class="dash-bar-col${day.isToday ? ' is-today' : ''}">
                  <div class="dash-bar-wrap">
                    <div class="dash-bar dash-bar-sales" style="height:${day.salesTotal ? Math.max(4, Math.round((day.salesTotal / d.maxDayTotal) * 100)) : 0}%" title="Mauzo"></div>
                    <div class="dash-bar dash-bar-orders" style="height:${day.ordersTotal ? Math.max(4, Math.round((day.ordersTotal / d.maxDayTotal) * 100)) : 0}%" title="Oda"></div>
                  </div>
                  <span class="dash-bar-val">${day.total ? (day.total >= 1000 ? Math.round(day.total / 1000) + 'k' : day.total) : '—'}</span>
                  <span class="dash-bar-label">${escapeHtml(day.label)}</span>
                </div>`;
            }).join('')}
          </div>
          <div class="dash-chart-legend">
            <span><i class="leg leg-sales"></i> Mauzo</span>
            <span><i class="leg leg-orders"></i> Oda</span>
          </div>
        </article>

        <article class="dash-card">
          <div class="dash-card-head">
            <h4>🏆 Bidhaa Zinazouzwa</h4>
            <span class="dash-card-meta">Mapato & faida · bonyeza Ripoti → Faida</span>
          </div>
          ${d.topAll.length ? `
            <ul class="dash-rank-list">
              ${d.topAll.map(([name, data], i) => {
                const pct = d.salesTotal ? Math.round((data.total / d.salesTotal) * 100) : 0;
                return `
                  <li class="dash-rank-item">
                    <span class="dash-rank-num">${i + 1}</span>
                    <div class="dash-rank-body">
                      <div class="dash-rank-row">
                        <strong>${escapeHtml(name)}</strong>
                        <span>TSH ${formatMoney(data.total)}</span>
                      </div>
                      <div class="dash-rank-bar"><span style="width:${pct}%"></span></div>
                      <small>${data.qty} ${escapeHtml(data.unit)} · ${data.count || 0}× · ${pct}% ya mauzo${data.profit != null ? ' · Faida TSH ' + formatMoney(data.profit) : ''}</small>
                    </div>
                  </li>`;
              }).join('')}
            </ul>` : '<p class="dash-empty">Hakuna mauzo bado. Rekodi mauzo ya kwanza.</p>'}
        </article>

        <article class="dash-card">
          <div class="dash-card-head">
            <h4>📦 Zinazouzwa Zaidi — Kiasi</h4>
            <span class="dash-card-meta">Kwa idadi / kilo</span>
          </div>
          ${d.topByQty?.length ? `
            <ul class="dash-rank-list">
              ${d.topByQty.map(([name, data], i) => `
                <li class="dash-rank-item">
                  <span class="dash-rank-num">${i + 1}</span>
                  <div class="dash-rank-body">
                    <div class="dash-rank-row">
                      <strong>${escapeHtml(name)}</strong>
                      <span>${data.qty} ${escapeHtml(data.unit)}</span>
                    </div>
                    <small>${data.count || 0} mauzo · TSH ${formatMoney(data.total)}</small>
                  </div>
                </li>`).join('')}
            </ul>` : '<p class="dash-empty">Hakuna data bado.</p>'}
        </article>

        <article class="dash-card">
          <div class="dash-card-head">
            <h4>💳 Malipo Leo</h4>
            <span class="dash-card-meta">Mauzo ya leo tu</span>
          </div>
          ${d.payTotal > 1 ? `
            <ul class="dash-pay-list">
              ${[
                { key: 'cash', label: 'Cash', icon: '💵' },
                { key: 'mpesa', label: 'M-Pesa', icon: '📱' },
                { key: 'lipa', label: 'Lipa namba', icon: '💳' }
              ].map(p => {
                const amt = d.payMix[p.key] || 0;
                const pct = Math.round((amt / d.payTotal) * 100);
                return `
                  <li class="dash-pay-item">
                    <span class="dash-pay-icon">${p.icon}</span>
                    <div class="dash-pay-body">
                      <div class="dash-rank-row">
                        <strong>${p.label}</strong>
                        <span>TSH ${formatMoney(amt)}</span>
                      </div>
                      <div class="dash-rank-bar dash-pay-bar"><span style="width:${pct}%"></span></div>
                    </div>
                    <span class="dash-pay-pct">${pct}%</span>
                  </li>`;
              }).join('')}
            </ul>` : '<p class="dash-empty">Hakuna mauzo ya leo bado.</p>'}
        </article>

        <article class="dash-card dash-card-stats">
          <div class="dash-card-head">
            <h4>📊 Takwimu za Haraka</h4>
          </div>
          <div class="dash-mini-stats">
            <div class="dash-mini-stat">
              <span>Wageni</span>
              <b>${d.visitCount}</b>
              <small>Leo ${d.todayVisitCount}</small>
            </div>
            <div class="dash-mini-stat">
              <span>Unique</span>
              <b>${d.uniqueVisitors}</b>
              <small>wageni tofauti</small>
            </div>
            <div class="dash-mini-stat">
              <span>Wastani Oda</span>
              <b>${avgOrder ? 'TSH ' + formatMoney(avgOrder) : '—'}</b>
              <small>bila delivery</small>
            </div>
            <div class="dash-mini-stat">
              <span>Mauzo Leo</span>
              <b>TSH ${formatMoney(d.salesToday)}</b>
              <small>${d.salesTodayCount} rekodi</small>
            </div>
          </div>
        </article>
      </div>

      <div class="dash-bottom-grid">
        <article class="dash-card dash-card-activity">
          <div class="dash-card-head">
            <h4>⚡ Shughuli za Hivi Karibuni</h4>
            <span class="dash-card-meta">Mauzo & oda</span>
          </div>
          ${d.activity.length ? `
            <ul class="dash-activity-list">
              ${d.activity.map(a => `
                <li class="dash-activity-item dash-activity-${a.type}">
                  <span class="dash-activity-icon">${a.type === 'sale' ? '🥩' : '📲'}</span>
                  <div class="dash-activity-body">
                    <strong>${escapeHtml(a.title)}</strong>
                    <span>${escapeHtml(a.sub)} · ${escapeHtml(formatOrderDate(a.at))}</span>
                  </div>
                  <div class="dash-activity-amt">
                    <b>TSH ${formatMoney(a.amount)}</b>
                    <small>${escapeHtml(paymentLabel(a.payment))}</small>
                  </div>
                </li>
              `).join('')}
            </ul>` : '<p class="dash-empty">Hakuna shughuli bado. Rekodi mauzo au subiri oda kutoka menu.</p>'}
        </article>

        <article class="dash-card dash-card-actions">
          <div class="dash-card-head">
            <h4>🚀 Vitendo vya Haraka</h4>
          </div>
          <div class="dash-quick-actions">
            ${canSales ? '<button type="button" class="dash-action-btn" data-dash-scroll="salesPanel"><span>⚡</span> Smart POS</button>' : ''}
            ${canStock ? '<button type="button" class="dash-action-btn" data-dash-scroll="stockPanel"><span>📦</span> Angalia Stock</button>' : ''}
            ${hasPerm('reports') ? '<button type="button" class="dash-action-btn" data-dash-scroll="reportsPanel" data-profit-tab="1"><span>📈</span> Faida & Hasara</button>' : ''}
            ${hasPerm('reports') ? '<button type="button" class="dash-action-btn" data-dash-scroll="reportsPanel"><span>📋</span> Ripoti Zote</button>' : ''}
            ${hasPerm('branches') ? '<button type="button" class="dash-action-btn" data-dash-scroll="branchPanel"><span>🏪</span> Dhibiti Matawi</button>' : ''}
            ${hasPerm('staff_manage') ? '<button type="button" class="dash-action-btn" data-dash-scroll="staffPanel"><span>👥</span> Wafanyakazi</button>' : ''}
            ${hasPerm('backup') ? '<button type="button" class="dash-action-btn" data-dash-scroll="toolsPanel"><span>🔧</span> Backup</button>' : ''}
            ${hasPerm('eod') ? '<button type="button" class="dash-action-btn" id="dashEodBtn"><span>📅</span> Funga Siku</button>' : ''}
            <button type="button" class="dash-action-btn" id="dashRefreshBtn"><span>🔄</span> Onyesha Upya</button>
          </div>
          <p class="dash-action-note">Data inasasishwa otomatiki unaporekodi mauzo, stock, au oda.</p>
        </article>
      </div>
    `;
  }

  function renderOrdersSummary(orders = getOrdersForCurrentBranch()) {
    const el = $('ordersSummary');
    if (!el) return;
    const total = orders.reduce((s, o) => s + orderAmount(o), 0);
    const pending = orders.filter(o => getOrderStatus(o) === 'pending').length;
    const preparing = orders.filter(o => getOrderStatus(o) === 'preparing').length;
    el.innerHTML = `
      <div class="summary-chip"><span>Oda</span><b>${orders.length}</b></div>
      <div class="summary-chip warn"><span>Mpya</span><b>${pending}</b></div>
      <div class="summary-chip"><span>Inaandaliwa</span><b>${preparing}</b></div>
      <div class="summary-chip highlight"><span>Jumla ya Mapato</span><b>TSH ${formatMoney(total)}</b></div>
    `;
  }

  function renderVisitsSummary() {
    const el = $('visitsSummary');
    if (!el) return;
    const visits = getVisits();
    const unique = new Set(visits.map(v => v.visitorId)).size;
    const mobile = visits.filter(v => v.device === 'Mobile').length;
    el.innerHTML = `
      <div class="summary-chip"><span>Wageni</span><b>${visits.length}</b></div>
      <div class="summary-chip"><span>Unique</span><b>${unique}</b></div>
      <div class="summary-chip"><span>Mobile</span><b>${mobile}</b></div>
      <div class="summary-chip"><span>Desktop</span><b>${visits.length - mobile}</b></div>
    `;
  }

  function shortReferrer(ref) {
    if (!ref || ref === 'Direct') return 'Direct';
    try {
      const u = new URL(ref);
      return u.hostname.replace(/^www\./, '');
    } catch {
      return ref.slice(0, 40);
    }
  }

  function normalizePhone(phone) {
    const d = String(phone || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.startsWith('255')) return d;
    if (d.startsWith('0')) return '255' + d.slice(1);
    return d;
  }

  function buildUserList() {
    const orders = getOrders();
    const visits = getVisits();
    const map = new Map();

    orders.forEach(o => {
      const phone = (o.phone || '').trim();
      if (!phone) return;
      const key = 'c:' + phone;
      if (!map.has(key)) {
        map.set(key, {
          type: 'customer',
          phone,
          orderCount: 0,
          totalSpent: 0,
          lastAt: o.at,
          lastAddress: o.address || '',
          lastChannel: o.channel || '',
          channels: new Set()
        });
      }
      const u = map.get(key);
      u.orderCount += 1;
      u.totalSpent += orderAmount(o);
      if (o.channel) u.channels.add(o.channel);
      if (new Date(o.at) >= new Date(u.lastAt)) {
        u.lastAt = o.at;
        u.lastAddress = o.address || u.lastAddress;
        u.lastChannel = o.channel || u.lastChannel;
      }
    });

    visits.forEach(v => {
      const id = v.visitorId || 'unknown';
      const key = 'v:' + id;
      if (!map.has(key)) {
        map.set(key, {
          type: 'visitor',
          visitorId: id,
          visitCount: 0,
          lastAt: v.at,
          device: v.device || '—',
          lastReferrer: v.referrer || 'Direct',
          firstAt: v.at
        });
      }
      const u = map.get(key);
      u.visitCount += 1;
      if (new Date(v.at) >= new Date(u.lastAt)) {
        u.lastAt = v.at;
        u.device = v.device || u.device;
        u.lastReferrer = v.referrer || u.lastReferrer;
      }
      if (new Date(v.at) <= new Date(u.firstAt)) u.firstAt = v.at;
    });

    return Array.from(map.values()).sort((a, b) => new Date(b.lastAt) - new Date(a.lastAt));
  }

  function userMatchesFilter(u) {
    if (userFilter === 'customer' && u.type !== 'customer') return false;
    if (userFilter === 'visitor' && u.type !== 'visitor') return false;
    if (!userQuery) return true;
    const q = userQuery.toLowerCase();
    if (u.type === 'customer') {
      return [u.phone, u.lastAddress, u.lastChannel].some(v => String(v || '').toLowerCase().includes(q));
    }
    return [u.visitorId, u.device, u.lastReferrer].some(v => String(v || '').toLowerCase().includes(q));
  }

  function renderUsersSummary(list) {
    const el = $('usersSummary');
    if (!el) return;
    const customers = list.filter(u => u.type === 'customer');
    const visitors = list.filter(u => u.type === 'visitor');
    const revenue = customers.reduce((s, u) => s + u.totalSpent, 0);
    el.innerHTML = `
      <div class="summary-chip"><span>Wateja wote</span><b>${list.length}</b></div>
      <div class="summary-chip"><span>Waliagiza</span><b>${customers.length}</b></div>
      <div class="summary-chip"><span>Wageni</span><b>${visitors.length}</b></div>
      <div class="summary-chip highlight"><span>Mapato (wateja)</span><b>TSH ${formatMoney(revenue)}</b></div>
    `;
  }

  function renderUsers() {
    const el = $('usersList');
    if (!el) return;
    const all = buildUserList();
    const list = all.filter(userMatchesFilter);
    renderUsersSummary(all);

    if (!list.length) {
      el.innerHTML = '<div class="empty">Hakuna wateja bado. Wateja wataonekana baada ya kuagiza au kufungua menu.</div>';
      return;
    }

    el.innerHTML = list.map(u => {
      if (u.type === 'customer') {
        const wa = normalizePhone(u.phone);
        const channels = [...u.channels].join(', ') || '—';
        return `
          <article class="user-card user-customer">
            <div class="user-avatar customer">📱</div>
            <div class="user-body">
              <div class="user-head">
                <div>
                  <strong class="user-title">${escapeHtml(u.phone)}</strong>
                  <span class="user-badge customer">Mteja · ${u.orderCount} oda</span>
                </div>
                <strong class="user-spent">TSH ${formatMoney(u.totalSpent)}</strong>
              </div>
              <div class="user-meta">
                <span>🕐 ${escapeHtml(formatOrderDate(u.lastAt))}</span>
                ${u.lastAddress ? '<span>📍 ' + escapeHtml(u.lastAddress) + '</span>' : ''}
                <span>📲 ${escapeHtml(channels)}</span>
              </div>
            </div>
            <div class="user-actions">
              <a class="btn btn-save btn-sm" href="https://wa.me/${escapeHtml(wa)}" target="_blank" rel="noopener">WhatsApp</a>
              <a class="btn btn-back btn-sm" href="sms:${escapeHtml(wa)}">SMS</a>
            </div>
          </article>
        `;
      }

      return `
        <article class="user-card user-visitor">
          <div class="user-avatar visitor">${u.device === 'Mobile' ? '📱' : '💻'}</div>
          <div class="user-body">
            <div class="user-head">
              <div>
                <strong class="user-title">Mgeni <code>${escapeHtml((u.visitorId || '').slice(-8))}</code></strong>
                <span class="user-badge visitor">${u.visitCount} ziara</span>
              </div>
            </div>
            <div class="user-meta">
              <span>🕐 ${escapeHtml(formatOrderDate(u.lastAt))}</span>
              <span>${escapeHtml(u.device || '—')}</span>
              <span>↗ ${escapeHtml(shortReferrer(u.lastReferrer))}</span>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function exportUsersCsv() {
    const list = buildUserList();
    if (!list.length) { alert('Hakuna wateja wa kupakua.'); return; }
    const header = ['Aina', 'Simu/ID', 'Oda', 'Ziara', 'Jumla TSH', 'Mwisho', 'Mahali/Kifaa', 'Channel/Chanzo'];
    const rows = [header.join(',')];
    list.forEach(u => {
      if (u.type === 'customer') {
        rows.push([
          csvEscape('Mteja'),
          csvEscape(u.phone),
          csvEscape(u.orderCount),
          csvEscape(''),
          csvEscape(u.totalSpent),
          csvEscape(formatOrderDate(u.lastAt)),
          csvEscape(u.lastAddress),
          csvEscape([...u.channels].join(', '))
        ].join(','));
      } else {
        rows.push([
          csvEscape('Mgeni'),
          csvEscape(u.visitorId),
          csvEscape(''),
          csvEscape(u.visitCount),
          csvEscape(''),
          csvEscape(formatOrderDate(u.lastAt)),
          csvEscape(u.device),
          csvEscape(u.lastReferrer)
        ].join(','));
      }
    });
    downloadCsv('clever-kitimoto-wateja-' + new Date().toISOString().slice(0, 10) + '.csv', rows);
  }

  function renderVisits() {
    const el = $('visitsList');
    if (!el) return;
    renderVisitsSummary();
    const visits = getVisits();
    if (!visits.length) {
      el.innerHTML = '<tr><td colspan="5" class="empty-cell">Hakuna wageni bado. Wageni wataonekana watakapofungua menu.</td></tr>';
      return;
    }
    el.innerHTML = visits.map(v => `
      <tr>
        <td>${escapeHtml(formatOrderDate(v.at))}</td>
        <td><code class="visitor-id">${escapeHtml((v.visitorId || '—').slice(-10))}</code></td>
        <td>${escapeHtml(v.device || '—')}</td>
        <td>${escapeHtml(v.page || '—')}</td>
        <td>${escapeHtml(shortReferrer(v.referrer))}</td>
      </tr>
    `).join('');
  }

  function csvEscape(val) {
    const s = String(val ?? '');
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function downloadCsv(filename, rows) {
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function exportOrdersCsv() {
    const orders = getOrders();
    if (!orders.length) { alert('Hakuna oda za kupakua.'); return; }
    const header = ['Tarehe', 'Simu', 'Channel', 'Malipo', 'Hali ya malipo', 'Aina', 'Mahali', 'Maelezo', 'Jumla TSH', 'Bidhaa'];
    const rows = [header.join(',')];
    orders.forEach(o => {
      const items = (o.items || []).map(i =>
        orderItemQuantityLabel(i) + ' ' + i.name + (i.detail && !orderItemKg(i) ? ' (' + i.detail + ')' : '') +
          (i.price ? ' @ TSH ' + i.price + ' / ' + (orderItemKg(i) ? orderItemKg(i) + ' KG' : 'portion') : '') +
          ((i.addons || []).filter(addon => Number(addon.qty) > 0).length
            ? ' + ' + (i.addons || []).filter(addon => Number(addon.qty) > 0).map(addon => addon.name + ' (' + addon.qty + ')').join(', ')
            : '')
      ).join('; ');
      rows.push([
        csvEscape(formatOrderDate(o.at)),
        csvEscape(o.phone),
        csvEscape(o.channel),
        csvEscape(paymentLabel(o.payment)),
        csvEscape(o.payment === 'snippe' ? paymentStatusLabel(o.paymentStatus || 'pending') : '—'),
        csvEscape(o.fulfillment === 'pickup' ? 'Pickup' : 'Delivery'),
        csvEscape(o.address),
        csvEscape(o.notes),
        csvEscape(orderAmount(o)),
        csvEscape(items)
      ].join(','));
    });
    downloadCsv('clever-kitimoto-oda-' + new Date().toISOString().slice(0, 10) + '.csv', rows);
  }

  function exportVisitsCsv() {
    const visits = getVisits();
    if (!visits.length) { alert('Hakuna wageni wa kupakua.'); return; }
    const header = ['Tarehe', 'Visitor ID', 'Kifaa', 'Ukurasa', 'Chanzo', 'Lugha', 'Screen'];
    const rows = [header.join(',')];
    visits.forEach(v => {
      rows.push([
        csvEscape(formatOrderDate(v.at)),
        csvEscape(v.visitorId),
        csvEscape(v.device),
        csvEscape(v.page),
        csvEscape(v.referrer),
        csvEscape(v.lang),
        csvEscape(v.screen)
      ].join(','));
    });
    downloadCsv('clever-kitimoto-wageni-' + new Date().toISOString().slice(0, 10) + '.csv', rows);
  }

  function printReport() {
    const s = computeStats();
    const branch = getCurrentBranch();
    const orders = getOrders();
    const visits = getVisits();
    const salesStats = computeSalesStats();
    const eod = computeEodReport();
    const w = window.open('', '_blank');
    if (!w) { alert('Ruhusu pop-ups kuchapisha ripoti.'); return; }
    const orderRows = orders.slice(0, 50).map(o => `
      <tr>
        <td>${escapeHtml(formatOrderDate(o.at))}</td>
        <td>${escapeHtml(o.phone || '—')}</td>
        <td>${escapeHtml(o.channel || '—')}</td>
        <td>TSH ${formatMoney(o.subtotal)}</td>
      </tr>
    `).join('');
    const visitRows = visits.slice(0, 50).map(v => `
      <tr>
        <td>${escapeHtml(formatOrderDate(v.at))}</td>
        <td>${escapeHtml((v.visitorId || '').slice(-10))}</td>
        <td>${escapeHtml(v.device || '—')}</td>
        <td>${escapeHtml(shortReferrer(v.referrer))}</td>
      </tr>
    `).join('');
    w.document.write(`<!DOCTYPE html><html><head><title>Clever Kitimoto Ripoti</title>
      <style>
        body{font-family:system-ui,sans-serif;padding:24px;color:#2d1a12}
        h1{color:#7a1515;margin:0 0 4px} .meta{color:#6b5344;font-size:14px;margin-bottom:24px}
        .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:28px}
        .stat{border:1px solid #ddd;border-radius:10px;padding:12px;background:#fff8e7}
        .stat span{display:block;font-size:11px;text-transform:uppercase;color:#6b5344}
        .stat b{font-size:20px;color:#7a1515}
        h2{font-size:16px;color:#7a1515;margin:24px 0 8px}
        table{width:100%;border-collapse:collapse;font-size:12px}
        th,td{border:1px solid #ddd;padding:8px;text-align:left}
        th{background:#7a1515;color:#fff}
      </style></head><body>
      <h1>Clever Kitimoto — Ripoti</h1>
      <p class="meta">Imetengenezwa: ${escapeHtml(new Date().toLocaleString('sw-TZ'))}${branch ? ' · Tawi: ' + escapeHtml(branch.name) : ''}</p>
      <div class="stats">
        <div class="stat"><span>Jumla Mapato (Oda)</span><b>TSH ${formatMoney(s.totalRevenue)}</b></div>
        <div class="stat"><span>Mauzo Leo (POS)</span><b>TSH ${formatMoney(eod.totalSales)}</b></div>
        <div class="stat"><span>KG Leo</span><b>${eod.kgSold || '—'}</b></div>
        <div class="stat"><span>Oda Zote</span><b>${s.orderCount}</b></div>
        <div class="stat"><span>Wageni</span><b>${s.visitCount}</b></div>
        <div class="stat"><span>Rekodi Mauzo</span><b>${salesStats.count}</b></div>
      </div>
      <h2>Oda (50 za mwisho)</h2>
      <table><thead><tr><th>Tarehe</th><th>Simu</th><th>Channel</th><th>Jumla</th></tr></thead>
      <tbody>${orderRows || '<tr><td colspan="4">Hakuna oda</td></tr>'}</tbody></table>
      <h2>Wageni (50 wa mwisho)</h2>
      <table><thead><tr><th>Tarehe</th><th>Mgeni</th><th>Kifaa</th><th>Chanzo</th></tr></thead>
      <tbody>${visitRows || '<tr><td colspan="4">Hakuna wageni</td></tr>'}</tbody></table>
      </body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }

  function switchReportTab(tab) {
    document.querySelectorAll('.report-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    $('usersPane')?.classList.toggle('active', tab === 'users');
    $('ordersPane')?.classList.toggle('active', tab === 'orders');
    $('profitPane')?.classList.toggle('active', tab === 'profit');
    $('salesPane')?.classList.toggle('active', tab === 'sales');
    $('visitsPane')?.classList.toggle('active', tab === 'visits');
    if (tab === 'profit') renderProfitReport();
    if (tab === 'sales') renderSales();
  }

  const CLOUD_MIGRATION_SQL = `-- Clever Kitimoto — run ONCE in Supabase SQL Editor
-- Adds app_storage (menu, stock, branches, staff, visits)

create table if not exists public.app_storage (
  storage_key text primary key,
  data jsonb,
  updated_at timestamptz not null default now()
);
alter table public.app_storage enable row level security;
drop policy if exists "app_storage_public_read" on public.app_storage;
drop policy if exists "app_storage_public_insert" on public.app_storage;
drop policy if exists "app_storage_public_update" on public.app_storage;
create policy "app_storage_public_read" on public.app_storage for select using (true);
create policy "app_storage_public_insert" on public.app_storage for insert with check (true);
create policy "app_storage_public_update" on public.app_storage for update using (true);
alter table public.app_storage replica identity full;`;

  function getSupabaseSqlEditorUrl() {
    const url = window.CleverOrdersCloud?.config()?.supabaseUrl || '';
    const m = url.match(/https:\/\/([^.]+)\.supabase\.co/);
    if (m) return 'https://supabase.com/dashboard/project/' + m[1] + '/sql/new';
    return 'https://supabase.com/dashboard';
  }

  async function probeCloudTable(table, testRow, idField) {
    const c = window.CleverOrdersCloud?.config();
    if (!c?.supabaseUrl || !c?.supabaseAnonKey) return false;
    const base = c.supabaseUrl.replace(/\/$/, '') + '/rest/v1/' + table;
    const headers = {
      apikey: c.supabaseAnonKey,
      Authorization: 'Bearer ' + c.supabaseAnonKey,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    };
    const testId = testRow[idField];
    try {
      const ins = await fetch(base, { method: 'POST', headers, body: JSON.stringify(testRow) });
      if (ins.status === 201) {
        await fetch(base + '?' + idField + '=eq.' + encodeURIComponent(testId), {
          method: 'DELETE', headers: { apikey: c.supabaseAnonKey, Authorization: 'Bearer ' + c.supabaseAnonKey }
        });
        return true;
      }
      if (ins.status === 404) return false;
      return ins.ok;
    } catch {
      return false;
    }
  }

  async function checkCloudTables() {
    const ts = Date.now();
    const orders = await probeCloudTable('orders', {
      id: 'probe-order-' + ts, channel: 'test', subtotal: 0, items: [], status: 'test'
    }, 'id');
    const sales = await probeCloudTable('sales', {
      id: 'probe-sale-' + ts, item_name: 'test', total: 0, branch_id: 'test'
    }, 'id');
    const appStorage = await probeCloudTable('app_storage', {
      storage_key: 'probe-storage-' + ts,
      data: { ok: true },
      updated_at: new Date().toISOString()
    }, 'storage_key');
    return { orders, sales, appStorage };
  }

  function renderCloudTableStatus(tables) {
    const wrap = $('cloudTableStatus');
    const chips = $('cloudTableChips');
    const migBox = $('cloudMigrationBox');
    const sqlTa = $('cloudMigrationSql');
    const sqlLink = $('cloudSqlEditorLink');
    if (!wrap || !chips) return;

    if (!tables) {
      wrap.classList.add('hidden');
      migBox?.classList.add('hidden');
      return;
    }

    wrap.classList.remove('hidden');
    const rows = [
      { key: 'orders', label: 'Oda (orders)', ok: tables.orders },
      { key: 'sales', label: 'Mauzo POS (sales)', ok: tables.sales },
      { key: 'app_storage', label: 'Menu/Stock/Matawi (app_storage)', ok: tables.appStorage }
    ];
    chips.innerHTML = rows.map(r => `
      <span class="cloud-table-chip${r.ok ? ' ok' : ' missing'}">${r.ok ? '✓' : '✗'} ${escapeHtml(r.label)}</span>
    `).join('');

    if (sqlTa && !sqlTa.value) sqlTa.value = CLOUD_MIGRATION_SQL;
    if (sqlLink) sqlLink.href = getSupabaseSqlEditorUrl();

    if (!tables.appStorage) {
      migBox?.classList.remove('hidden');
    } else {
      migBox?.classList.add('hidden');
    }
  }

  async function refreshCloudTableStatus() {
    const cloud = window.CleverOrdersCloud;
    if (!cloud?.isEnabled()) {
      renderCloudTableStatus(null);
      return;
    }
    try {
      const tables = await checkCloudTables();
      renderCloudTableStatus(tables);
      if (!tables.appStorage) {
        const text = $('cloudStatusText');
        if (text && cloud.isConnected()) {
          text.textContent = 'Imeunganishwa kwa oda/mauzo — lakini app_storage haipo. Run SQL hapa chini ili menu & stock zisave online.';
        }
      }
    } catch (err) {
      console.warn('Cloud table check failed', err);
    }
  }

  function copyCloudMigrationSql() {
    const sql = $('cloudMigrationSql')?.value || CLOUD_MIGRATION_SQL;
    navigator.clipboard?.writeText(sql).then(() => {
      showAdminToast('✓ SQL imenakiliwa — bandika kwenye Supabase SQL Editor → Run');
    }).catch(() => {
      $('cloudMigrationSql')?.select();
      showAdminToast('Nakili manually kutoka kisanduku cha SQL.', 'warn');
    });
  }

  function renderCloudStatus() {
    const text = $('cloudStatusText');
    const pill = $('cloudStatusPill');
    const cloud = window.CleverOrdersCloud;
    if (!text || !pill) return;
    if (!cloud?.isEnabled()) {
      text.textContent = 'Haijaunganishwa. Jaza Supabase URL + Anon Key hapo juu, kisha Hifadhi & Unganisha.';
      pill.textContent = 'Offline';
      pill.className = 'cloud-status-pill cloud-status-off';
      return;
    }
    if (cloud.isConnected()) {
      text.textContent = 'Imeunganishwa! Data yote (menu, stock, mauzo, oda, wafanyakazi) inahifadhiwa Supabase mtandaoni.';
      pill.textContent = '☁️ Live — Data Online';
      pill.className = 'cloud-status-pill cloud-status-live';
    } else {
      text.textContent = 'Config ipo lakini muunganisho umeshindwa — angalia URL, anon key, na schema.sql.';
      pill.textContent = 'Hitilafu';
      pill.className = 'cloud-status-pill cloud-status-warn';
    }
  }

  function populateCloudConfigForm() {
    const c = window.CleverOrdersCloud?.config() || {};
    if ($('cloudEnabled')) $('cloudEnabled').checked = !!c.enabled;
    if ($('cloudSupabaseUrl')) $('cloudSupabaseUrl').value = c.supabaseUrl || '';
    if ($('cloudSupabaseKey')) $('cloudSupabaseKey').value = c.supabaseAnonKey || '';
    if ($('cloudMigrationSql')) $('cloudMigrationSql').value = CLOUD_MIGRATION_SQL;
    if ($('cloudSqlEditorLink')) $('cloudSqlEditorLink').href = getSupabaseSqlEditorUrl();
    renderCloudStatus();
    refreshCloudTableStatus();
  }

  function readCloudConfigForm() {
    return {
      enabled: !!$('cloudEnabled')?.checked,
      supabaseUrl: ($('cloudSupabaseUrl')?.value || '').trim(),
      supabaseAnonKey: ($('cloudSupabaseKey')?.value || '').trim()
    };
  }

  function saveCloudConfigFromAdmin() {
    if (!hasPerm('backup')) return;
    const cfg = readCloudConfigForm();
    if (cfg.enabled) {
      if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
        showAdminToast('Weka Supabase URL na Anon Key.', 'warn');
        return;
      }
    }
    window.CleverOrdersCloud.saveConfig(cfg);
    if (cfg.enabled) {
      initCloudOrders();
      initCloudStorage().then(() => refreshAllFromCloudStorage());
      initSmartSync();
    } else {
      stopSmartSync();
      cloudOrdersCache = null;
    }
    populateCloudConfigForm();
    showAdminToast(cfg.enabled ? '✓ Supabase imeunganishwa' : '✓ Cloud imezimwa');
  }

  async function testCloudConfigFromAdmin() {
    if (!hasPerm('backup')) return;
    const cfg = readCloudConfigForm();
    if (!cfg.enabled || !cfg.supabaseUrl) {
      showAdminToast('Weka config na uwezeshe kwanza.', 'warn');
      return;
    }
    window.CleverOrdersCloud.saveConfig(cfg);
    try {
      await window.CleverOrdersCloud.testConnection();
      if (window.CleverCloudSync?.isEnabled()) {
        await window.CleverCloudSync.testConnection();
      }
      initCloudOrders();
      await initCloudStorage();
      if (window.CleverCloudSync?.isEnabled()) {
        await window.CleverCloudSync.pushAllLocal();
      }
      populateCloudConfigForm();
      initSmartSync();
      const tables = await checkCloudTables();
      if (!tables.appStorage) {
        showAdminToast('Oda & mauzo OK — run SQL ya app_storage (Zana) ili menu/stock zisave online', 'warn');
      } else {
        showAdminToast('✓ Muunganisho kamili — data YOTE itahifadhiwa online');
      }
    } catch (e) {
      renderCloudStatus();
      await refreshCloudTableStatus();
      showAdminToast('Imeshindwa: ' + (e.message || 'run supabase/schema.sql kwanza'), 'warn');
    }
  }

  function downloadCloudConfigFile() {
    const cfg = readCloudConfigForm();
    const body = `/**\n * Clever Kitimoto — online orders config\n * Generated from Admin → Zana\n */\nwindow.CLEVER_KITIMOTO_CLOUD = ${JSON.stringify(cfg, null, 2)};\n`;
    const blob = new Blob([body], { type: 'application/javascript' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cloud-config.js';
    a.click();
    URL.revokeObjectURL(a.href);
    showAdminToast('✓ Pakua cloud-config.js — weka kwenye assets/js/ na push GitHub');
  }

  function updateCloudBadge() {
    const badge = $('cloudBadge');
    if (!badge) return;
    const cloud = window.CleverCloudSync;
    const enabled = cloud?.isEnabled?.();
    const connected = cloud?.isConnected?.();
    const state = cloud?.getSyncState?.() || { pending: 0, error: '' };
    const show = !!enabled;
    badge.classList.toggle('hidden', !show);
    badge.classList.toggle('cloud-badge-live', !!connected && state.pending === 0);
    badge.textContent = state.pending
      ? '☁️ Inasubiri ' + state.pending
      : connected ? '☁️ Database' : '☁️ Offline';
    badge.title = state.error
      ? 'Data bado iko kwenye kifaa; database imeshindwa: ' + state.error
      : state.pending
      ? 'Kuna mabadiliko yanayosubiri kuhifadhiwa kwenye database.'
      : connected ? 'Database imeunganishwa; data inahifadhiwa Supabase.' : show ? 'Supabase imewekwa lakini haijaunganishwa kwa sasa.' : '';
    renderCloudStatus();
  }

  document.addEventListener('clever-cloud-storage-sync', updateCloudBadge);

  function initCloudSales() {
    const cloud = window.CleverOrdersCloud;
    if (cloudSalesUnsub) {
      cloudSalesUnsub();
      cloudSalesUnsub = null;
    }
    if (!cloud?.isEnabled()) {
      cloudSalesCache = null;
      return;
    }
    const branchId = isAllBranchesMode() ? null : getCurrentBranchId();
    cloudSalesUnsub = cloud.subscribeSales(branchId, sales => {
      cloudSalesCache = sales;
      updateCloudBadge();
      renderSales();
      renderDashboard();
      updateSellerQuickUI();
      renderPosUI();
    });
  }

  function initCloudOrders() {
    const cloud = window.CleverOrdersCloud;
    if (cloudOrdersUnsub) {
      cloudOrdersUnsub();
      cloudOrdersUnsub = null;
    }
    if (!cloud?.isEnabled()) {
      cloudOrdersCache = null;
      cloudSalesCache = null;
      updateCloudBadge();
      renderCloudStatus();
      return;
    }
    cloudOrdersUnsub = cloud.subscribeOrders(orders => {
      cloudOrdersCache = orders;
      localStorage.setItem(ORDER_HISTORY_KEY, JSON.stringify(orders));
      updateCloudBadge();
      renderOrders();
      renderDashboard();
      renderUsers();
    });
    initCloudSales();
    updateCloudBadge();
  }

  function getOrders() {
    if (cloudOrdersCache) return cloudOrdersCache;
    try {
      const saved = JSON.parse(localStorage.getItem(ORDER_HISTORY_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function getOrderBranchId(order) {
    return order?.branchId || order?.branch_id || '';
  }

  function getOrdersForCurrentBranch(orders = getOrders()) {
    if (isAllBranchesMode()) return orders;
    const branchId = getCurrentBranchId();
    return orders.filter(order => {
      const orderBranchId = getOrderBranchId(order);
      return orderBranchId ? orderBranchId === branchId : !isBranchLocked();
    });
  }

  function saveOrders(list) {
    if (window.CleverOrdersCloud?.isEnabled()) {
      cloudOrdersCache = list;
    }
    localStorage.setItem(ORDER_HISTORY_KEY, JSON.stringify(list));
  }

  function getOrderStatus(order) {
    const s = order?.status || 'pending';
    return ORDER_STATUSES.includes(s) ? s : 'pending';
  }

  function orderStatusLabel(status) {
    return ORDER_STATUS_LABELS[status] || status || 'Mpya';
  }

  function updateOrderStatus(orderId, status) {
    if (!hasPerm('orders')) return;
    if (!ORDER_STATUSES.includes(status)) return;
    const orders = getOrders();
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx < 0) return;
    const patch = {
      status,
      statusAt: new Date().toISOString(),
      statusBy: getSession()?.user || 'staff'
    };
    orders[idx] = { ...orders[idx], ...patch };
    saveOrders(orders);
    if (window.CleverOrdersCloud?.isEnabled()) {
      window.CleverOrdersCloud.updateOrder(orderId, patch).catch(err => {
        console.warn('Cloud status update failed', err);
        showAdminToast('Imeshindwa kusasisha mtandaoni.', 'warn');
      });
    }
    renderOrders();
    renderDashboard();
    showAdminToast('✓ Oda: ' + orderStatusLabel(status));
  }

  async function assignOrderToCurrentBranch(orderId) {
    if (!hasPerm('orders') || isBranchLocked() || isAllBranchesMode()) return;
    const branch = getCurrentBranch();
    if (!branch) return;
    const order = getOrders().find(item => item.id === orderId);
    if (!order) return;
    try {
      if (window.CleverOrdersCloud?.isEnabled()) {
        await window.CleverOrdersCloud.updateOrderBranch(orderId, branch.id, branch.name, order.notes || '');
      }
      const latest = getOrders();
      const idx = latest.findIndex(item => item.id === orderId);
      if (idx < 0) return;
      latest[idx] = { ...latest[idx], branchId: branch.id, branchName: branch.name };
      saveOrders(latest);
      renderOrders();
      showAdminToast('✓ Oda imewekwa kwenye tawi: ' + branch.name);
    } catch (err) {
      console.error('Could not assign order branch', err);
      showAdminToast('Oda haikupelekwa kwenye tawi. Jaribu tena: ' + (err.message || ''), 'warn');
    }
  }

  function renderOrderStatusActions(order) {
    if (!hasPerm('orders')) return '';
    const status = getOrderStatus(order);
    if (status === 'delivered' || status === 'cancelled') return '';
    const actions = {
      pending: [
        { status: 'preparing', label: 'Anza Kuandaa' },
        { status: 'cancelled', label: 'Ghairi', danger: true }
      ],
      preparing: [
        { status: 'ready', label: 'Tayari' },
        { status: 'cancelled', label: 'Ghairi', danger: true }
      ],
      ready: [
        { status: 'delivered', label: 'Imewasilishwa' },
        { status: 'cancelled', label: 'Ghairi', danger: true }
      ]
    }[status] || [];
    return actions.map(a =>
      `<button type="button" class="btn btn-sm ${a.danger ? 'btn-delete' : 'btn-save'}" data-order-status="${escapeHtml(order.id)}" data-status="${a.status}">${escapeHtml(a.label)}</button>`
    ).join('');
  }

  function computeEodReport() {
    const sales = getSalesLog().filter(x => isToday(x.at));
    const orders = getOrders().filter(o => isToday(o.at));
    const stock = computeStockStats();
    const payMix = { cash: 0, mpesa: 0, lipa: 0 };
    sales.forEach(x => {
      const p = x.payment || 'cash';
      if (payMix[p] != null) payMix[p] += Number(x.total) || 0;
    });
    const kgSold = sales.reduce((s, x) => x.unit === 'KG' ? s + (Number(x.qty) || 0) : s, 0);
    const pendingOrders = orders.filter(o => getOrderStatus(o) === 'pending').length;
    const byItem = {};
    sales.forEach(x => {
      const key = x.itemName || 'Nyingine';
      if (!byItem[key]) byItem[key] = { qty: 0, total: 0, unit: x.unit };
      byItem[key].qty += Number(x.qty) || 0;
      byItem[key].total += Number(x.total) || 0;
    });
    const topItems = Object.entries(byItem).sort((a, b) => b[1].total - a[1].total).slice(0, 8);
    const topByQty = Object.entries(byItem).sort((a, b) => b[1].qty - a[1].qty).slice(0, 5);
    const totalSales = sales.reduce((s, x) => s + (Number(x.total) || 0), 0);
    const profitStats = computeProfitStats('today');
    const wastage = getStockLog().filter(x => isToday(x.at) && x.type === 'wastage');
    const wastageKg = wastage.reduce((s, x) => x.unit === 'KG' ? s + (Number(x.qty) || 0) : s, 0);
    return {
      sales,
      orders,
      stock,
      payMix,
      kgSold: Math.round(kgSold * 10) / 10,
      pendingOrders,
      topItems,
      topByQty,
      profitStats,
      totalSales,
      salesCount: sales.length,
      ordersCount: orders.length,
      wastageKg: Math.round(wastageKg * 10) / 10,
      wastageCount: wastage.length
    };
  }

  function printEodReport() {
    if (!hasPerm('eod')) return;
    const branch = getCurrentBranch();
    const session = getSession();
    const d = computeEodReport();
    const w = window.open('', '_blank');
    if (!w) { alert('Ruhusu pop-ups kuchapisha ripoti.'); return; }
    const itemRows = d.topItems.map(([name, data]) =>
      `<tr><td>${escapeHtml(name)}</td><td>${data.qty} ${escapeHtml(data.unit)}</td><td>TSH ${formatMoney(data.total)}</td></tr>`
    ).join('');
    const qtyRows = (d.topByQty || []).map(([name, data]) =>
      `<tr><td>${escapeHtml(name)}</td><td>${data.qty} ${escapeHtml(data.unit)}</td><td>${data.qty}</td></tr>`
    ).join('');
    w.document.write(`<!DOCTYPE html><html><head><title>Funga Siku — Clever Kitimoto</title>
      <style>
        body{font-family:system-ui,sans-serif;padding:24px;color:#2d1a12;max-width:720px;margin:0 auto}
        h1{color:#7a1515;margin:0 0 4px} .meta{color:#6b5344;font-size:14px;margin-bottom:24px}
        .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:24px}
        .stat{border:1px solid #ddd;border-radius:10px;padding:12px;background:#fff8e7}
        .stat span{display:block;font-size:10px;text-transform:uppercase;color:#6b5344}
        .stat b{font-size:18px;color:#7a1515}
        h2{font-size:15px;color:#7a1515;margin:20px 0 8px}
        table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:16px}
        th,td{border:1px solid #ddd;padding:8px;text-align:left}
        th{background:#7a1515;color:#fff}
        .foot{margin-top:28px;font-size:12px;color:#6b5344;border-top:1px dashed #ccc;padding-top:12px}
      </style></head><body>
      <h1>📅 Ripoti ya Kufunga Siku</h1>
      <p class="meta">${escapeHtml(new Date().toLocaleDateString('sw-TZ', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}${branch ? ' · ' + escapeHtml(branch.name) : ''} · ${escapeHtml(session?.user || 'staff')}</p>
      <div class="stats">
        <div class="stat"><span>Mapato ya Mauzo</span><b>TSH ${formatMoney(d.totalSales)}</b></div>
        <div class="stat"><span>Faida Jumla</span><b>TSH ${formatMoney(d.profitStats?.profit || 0)}</b></div>
        <div class="stat"><span>Faida Halisi</span><b>TSH ${formatMoney(d.profitStats?.netProfit || 0)}</b></div>
        <div class="stat"><span>Rekodi za Mauzo</span><b>${d.salesCount}</b></div>
        <div class="stat"><span>KG Iliyouzwa</span><b>${d.kgSold || '—'}</b></div>
        <div class="stat"><span>Cash</span><b>TSH ${formatMoney(d.payMix.cash)}</b></div>
        <div class="stat"><span>M-Pesa</span><b>TSH ${formatMoney(d.payMix.mpesa)}</b></div>
        <div class="stat"><span>Lipa Namba</span><b>TSH ${formatMoney(d.payMix.lipa)}</b></div>
        <div class="stat"><span>Oda za Leo</span><b>${d.ordersCount}</b></div>
        <div class="stat"><span>Oda Mpya</span><b>${d.pendingOrders}</b></div>
        <div class="stat"><span>Uharibifu (KG)</span><b>${d.wastageKg || '—'}</b></div>
        <div class="stat"><span>Hasara Uharibifu</span><b>TSH ${formatMoney(d.profitStats?.wastageLoss || 0)}</b></div>
      </div>
      <h2>Stock — Muhtasari</h2>
      <div class="stats">
        <div class="stat"><span>Salama</span><b>${d.stock.ok}</b></div>
        <div class="stat"><span>Chini</span><b>${d.stock.low}</b></div>
        <div class="stat"><span>Imeisha</span><b>${d.stock.out}</b></div>
      </div>
      <h2>Bidhaa Zilizouzwa Zaidi Leo — Mapato</h2>
      <table><thead><tr><th>Bidhaa</th><th>Kiasi</th><th>Mapato</th></tr></thead>
      <tbody>${itemRows || '<tr><td colspan="3">Hakuna mauzo leo</td></tr>'}</tbody></table>
      <h2>Bidhaa Zilizouzwa Zaidi Leo — Kiasi</h2>
      <table><thead><tr><th>Bidhaa</th><th>Kipimo</th><th>Kiasi</th></tr></thead>
      <tbody>${qtyRows || '<tr><td colspan="3">Hakuna mauzo leo</td></tr>'}</tbody></table>
      <p class="foot">Clever Kitimoto · Ripoti ya kufunga siku · ${escapeHtml(new Date().toLocaleString('sw-TZ'))}</p>
      </body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }

  function getAllBackupKeys() {
    return Object.keys(localStorage).filter(k => k.startsWith(BACKUP_PREFIX));
  }

  const LOCAL_KEEP_KEYS = new Set([
    'cleverKitimotoCloudConfigV1'
  ]);

  async function clearLocalAppData() {
    if (!hasPerm('backup')) return;
    if (!confirm('Futa data yote ya simu (localStorage)?\n\nHii haifuti Supabase — data mtandaoni inabaki.\nEndelea?')) return;
    if (!confirm('Uhakika? Backup ipo? Hatua hii haiwezi rudishwa kwa urahisi.')) return;

    const kept = {};
    LOCAL_KEEP_KEYS.forEach(k => {
      const v = localStorage.getItem(k);
      if (v != null) kept[k] = v;
    });

    getAllBackupKeys().forEach(k => {
      if (!LOCAL_KEEP_KEYS.has(k)) localStorage.removeItem(k);
    });
    localStorage.removeItem(POS_DRAFTS_KEY);

    Object.entries(kept).forEach(([k, v]) => localStorage.setItem(k, v));

    saleCart = [];
    cloudOrdersCache = null;
    cloudSalesCache = null;
    userFilter = 'all';
    userQuery = '';

    if (window.CleverCloudSync?.isEnabled()) {
      try {
        await window.CleverCloudSync.syncBootstrap();
        showAdminToast('✓ Local imefutwa — data imerudishwa kutoka Supabase');
      } catch (err) {
        showAdminToast('Local imefutwa lakini cloud pull imeshindwa: ' + (err.message || ''), 'warn');
        initStaffAccounts();
        initBranches();
        migrateBranchData();
        initStaffBranches();
        getBranches().forEach(b => initSalesItemsForBranch(b.id));
      }
    } else {
      initStaffAccounts();
      initBranches();
      migrateBranchData();
      initStaffBranches();
      getBranches().forEach(b => initSalesItemsForBranch(b.id));
      showAdminToast('✓ Data ya simu imefutwa — defaults zimerudishwa');
    }

    applySessionBranch();
    initCloudOrders();
    await initCloudStorage();
    initSmartSync();
    refreshAllFromCloudStorage();
    populateCloudConfigForm();
  }

  function exportBackup() {
    if (!hasPerm('backup')) return;
    const data = {
      version: 1,
      app: 'Clever Kitimoto',
      exportedAt: new Date().toISOString(),
      keys: {}
    };
    getAllBackupKeys().forEach(k => { data.keys[k] = localStorage.getItem(k); });
    downloadJson('clever-kitimoto-backup-' + new Date().toISOString().slice(0, 10) + '.json', data);
    showAdminToast('✓ Backup imepakuliwa');
  }

  function importBackupFile(file) {
    if (!hasPerm('backup') || !file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data?.keys || typeof data.keys !== 'object') {
          showAdminToast('Faili si backup sahihi.', 'warn');
          return;
        }
        const count = Object.keys(data.keys).length;
        if (!confirm('Rudisha backup ya vitufe ' + count + '? Data ya sasa itaandikwa juu.')) return;
        Object.entries(data.keys).forEach(([k, v]) => {
          if (k.startsWith(BACKUP_PREFIX) && typeof v === 'string') localStorage.setItem(k, v);
        });
        saleCart = [];
        showApp();
        showAdminToast('✓ Backup imerudishwa — onyesha upya ukurasa ikiwa ni lazima');
      } catch {
        showAdminToast('Faili haijasomwa. Hakikisha ni JSON sahihi.', 'warn');
      }
    };
    reader.readAsText(file);
  }

  function downloadJson(filename, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function formatOrderDate(iso) {
    try {
      return new Date(iso).toLocaleString('sw-TZ', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    } catch {
      return iso || '—';
    }
  }

  function paymentLabel(val) {
    return ({ mpesa: 'M-Pesa', snippe: 'Snippe online', cash: 'Cash', lipa: 'Lipa namba' }[val] || val || '—');
  }

  function orderAmount(order) {
    return Number(order?.total) || Number(order?.subtotal) || 0;
  }

  function paymentStatusLabel(status) {
    return ({ completed: 'Imelipwa', pending: 'Malipo yanasubiri', failed: 'Malipo yameshindwa', expired: 'Malipo yameisha muda', voided: 'Malipo yameghairiwa' }[status] || 'Haijalipwa');
  }

  function orderItemKg(item) {
    const text = ((item.detail || '') + ' ' + (item.name || '')).toLowerCase();
    if (text.includes('0.5') || text.includes('½') || text.includes('nusu')) return 0.5;
    if (text.includes('1½') || text.includes('1.5')) return 1.5;
    const match = text.match(/(\d+(?:\.\d+)?)\s*kg/);
    return match ? Number(match[1]) : 0;
  }

  function orderItemQuantityLabel(item) {
    const qty = Number(item.qty) || 0;
    const kg = orderItemKg(item);
    if (kg > 0) {
      const total = Number((kg * qty).toFixed(2));
      return total + ' KG' + (qty > 1 ? ' (' + qty + ' × ' + kg + ' KG)' : '');
    }
    return qty + (qty === 1 ? ' portion' : ' portions');
  }

  function renderOrders() {
    const el = $('ordersList');
    if (!el) return;
    const orders = getOrdersForCurrentBranch();
    renderOrdersSummary(orders);
    renderDashboard();
    renderUsers();
    if (!orders.length) {
      el.innerHTML = '<div class="empty">Hakuna oda bado. Oda za wateja zitaonekana hapa baada ya kutumwa kupitia menu.</div>';
      if ($('sellerOrdersList')) $('sellerOrdersList').innerHTML = el.innerHTML;
      return;
    }
    el.innerHTML = orders.map(o => {
      const items = (o.items || []).map(i => {
        const sides = (i.addons || []).filter(addon => Number(addon.qty) > 0).map(addon =>
          escapeHtml(addon.name + ' (' + addon.qty + ')' + (addon.price ? ' · TSH ' + addon.price : ''))
        ).join(', ');
        const kgPerItem = orderItemKg(i);
        return '<li>' + escapeHtml(orderItemQuantityLabel(i) + ' ' + i.name + (i.detail && !kgPerItem ? ' — ' + i.detail : '') +
          (i.price ? ' @ TSH ' + i.price + ' / ' + (kgPerItem ? kgPerItem + ' KG' : 'portion') : '')) +
          (sides ? '<small class="order-item-addons">Vionjo: ' + sides + '</small>' : '') + '</li>';
      }).join('');
      const sub = orderAmount(o) ? 'TSH ' + formatMoney(orderAmount(o)) : '—';
      const status = getOrderStatus(o);
      const statusActions = renderOrderStatusActions(o);
      const orderBranchId = getOrderBranchId(o);
      const orderBranch = orderBranchId ? (o.branchName || getBranchById(orderBranchId)?.name || orderBranchId) : '⚠ Tawi halijachaguliwa';
      const canAssignBranch = !orderBranchId && !isAllBranchesMode() && !isBranchLocked() && hasPerm('orders');
      return `
        <article class="order-card order-status-${status}">
          <div class="order-card-head">
            <div>
              <strong>${escapeHtml(formatOrderDate(o.at))}</strong>
              <span class="order-meta">${escapeHtml(o.channel === 'menu' ? 'Menu ya mtandaoni' : o.channel || '—')} · ${escapeHtml(paymentLabel(o.payment))} · 🏪 ${escapeHtml(orderBranch)}</span>
              ${o.payment === 'snippe' ? '<span class="order-payment-badge payment-' + escapeHtml(o.paymentStatus || 'pending') + '">' + escapeHtml(paymentStatusLabel(o.paymentStatus || 'pending')) + '</span>' : ''}
              <span class="order-status-badge status-${status}">${escapeHtml(orderStatusLabel(status))}</span>
            </div>
            <strong class="order-total">${escapeHtml(sub)}</strong>
          </div>
          <div class="order-card-body">
            <div class="order-row"><span>Simu</span><b>${escapeHtml(o.phone || '—')}</b></div>
            <div class="order-row"><span>Aina</span><b>${escapeHtml(o.fulfillment === 'pickup' ? 'Pickup' : 'Delivery')}</b></div>
            ${o.address ? '<div class="order-row"><span>Mahali</span><b>' + escapeHtml(o.address) + '</b></div>' : ''}
            ${o.notes ? '<div class="order-row"><span>Maelezo</span><b>' + escapeHtml(o.notes) + '</b></div>' : ''}
          </div>
          ${items ? '<ul class="order-items">' + items + '</ul>' : ''}
          ${canAssignBranch ? '<div class="order-status-actions"><button type="button" class="btn btn-save btn-sm" data-order-branch="' + escapeHtml(o.id) + '">Weka kwenye ' + escapeHtml(getCurrentBranch()?.name || 'tawi hili') + '</button></div>' : ''}
          ${statusActions ? '<div class="order-status-actions">' + statusActions + '</div>' : ''}
        </article>
      `;
    }).join('');
    el.querySelectorAll('[data-order-status]').forEach(btn => {
      btn.addEventListener('click', () => updateOrderStatus(btn.dataset.orderStatus, btn.dataset.status));
    });
    el.querySelectorAll('[data-order-branch]').forEach(btn => {
      btn.addEventListener('click', () => assignOrderToCurrentBranch(btn.dataset.orderBranch));
    });
    const sellerList = $('sellerOrdersList');
    if (sellerList) {
      sellerList.innerHTML = el.innerHTML;
      sellerList.querySelectorAll('[data-order-status]').forEach(btn => {
        btn.addEventListener('click', () => updateOrderStatus(btn.dataset.orderStatus, btn.dataset.status));
      });
      sellerList.querySelectorAll('[data-order-branch]').forEach(btn => {
        btn.addEventListener('click', () => assignOrderToCurrentBranch(btn.dataset.orderBranch));
      });
    }
  }

  function clearOrders() {
    if (!hasPerm('clear')) return;
    if (window.CleverOrdersCloud?.isEnabled()) {
      showAdminToast('Oda za mtandaoni hazifutwi hapa — futa kwenye Supabase Dashboard.', 'warn');
      return;
    }
    if (!confirm('Futa historia yote ya oda?')) return;
    localStorage.removeItem(ORDER_HISTORY_KEY);
    renderOrders();
    renderUsers();
  }

  function clearVisits() {
    if (!hasPerm('clear')) return;
    if (!confirm('Futa historia yote ya wageni?')) return;
    localStorage.removeItem(VISIT_LOG_KEY);
    renderVisits();
    renderUsers();
    renderDashboard();
  }

  function bindEvents() {
    $('smartRefreshBtn')?.addEventListener('click', manualSmartRefresh);
    $('addBranchStockBtn')?.addEventListener('click', showBranchStockDialog);
    $('stockSearch')?.addEventListener('input', e => {
      stockQuery = e.target.value || '';
      renderStockList();
    });
    $('stockStatusFilter')?.addEventListener('change', e => {
      stockStatusFilter = e.target.value || 'all';
      renderStockList();
    });
    $('adminMenuToggle')?.addEventListener('click', () => {
      $('adminSidebar')?.classList.toggle('open');
      $('adminLayout')?.classList.toggle('sidebar-open');
    });
    $('registerBranchBtn')?.addEventListener('click', registerBranch);
    $('branchUseCurrentLocation')?.addEventListener('click', captureBranchLocation);
    ['branchName', 'branchLocation', 'branchPhone', 'branchLat', 'branchLng'].forEach(id => {
      $(id)?.addEventListener('input', updateBranchDraft);
    });
    $('branchPhone')?.addEventListener('blur', () => {
      const input = $('branchPhone');
      if (input) input.value = input.value.replace(/\s+/g, ' ').trim();
      updateBranchDraft();
    });
    $('saveStaffBranchBtn')?.addEventListener('click', saveStaffBranchAssignment);
    $('addStaffBtn')?.addEventListener('click', addStaffAccount);
    $('changeStaffPassBtn')?.addEventListener('click', changeStaffPassword);
    $('staffAddRole')?.addEventListener('change', toggleStaffAddBranchField);
    $('staffSalesDate')?.addEventListener('change', renderStaffSalesPerformance);
    $('branchSelect')?.addEventListener('change', e => {
      if (e.target.value) switchBranch(e.target.value);
    });
    $('dashboardRoot')?.addEventListener('click', e => {
      const scrollBtn = e.target.closest('[data-dash-scroll]');
      if (scrollBtn) {
        if (scrollBtn.dataset.profitTab) {
          switchAdminView('reportsPanel');
          switchReportTab('profit');
          return;
        }
        scrollToPanel(scrollBtn.dataset.dashScroll);
        return;
      }
      if (e.target.closest('#dashRefreshBtn')) {
        manualSmartRefresh();
        return;
      }
      if (e.target.closest('#dashEodBtn')) printEodReport();
    });
    document.querySelectorAll('.seller-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.sellerTab;
        const posTab = btn.dataset.posTab;
        if (posTab) switchPosTab(posTab);
        switchSellerTab(tab, { posTab: posTab || 'sell' });
      });
    });
    document.querySelectorAll('.pos-tab').forEach(btn => {
      btn.addEventListener('click', () => switchPosTab(btn.dataset.posTab));
    });
    $('posSearch')?.addEventListener('input', e => {
      posSearchQuery = e.target.value || '';
      renderPosProductGrid();
    });
    $('posCashPaid')?.addEventListener('input', updatePosCashChange);
    $('posRefreshReceiptsBtn')?.addEventListener('click', renderPosReceipts);
    $('syncMenuToPosBtn')?.addEventListener('click', () => {
      syncMenuPricesToPos().catch(err => showAdminToast('Bei hazijasawazishwa: ' + (err.message || 'Angalia database.'), 'warn'));
    });
    $('salePayment')?.addEventListener('change', updatePosCashChange);
    document.querySelectorAll('.seller-pay-btn').forEach(btn => {
      btn.addEventListener('click', () => setSellerPayment(btn.dataset.pay));
    });
    $('sellerMoreToggle')?.addEventListener('click', () => {
      const fields = document.querySelectorAll('.seller-optional');
      const open = fields[0]?.classList.contains('hidden');
      fields.forEach(el => el.classList.toggle('hidden', !open));
      if ($('sellerMoreToggle')) {
        $('sellerMoreToggle').textContent = open ? '− Ficha simu / maelezo' : '+ Simu / Maelezo (hiari)';
      }
    });
    $('loginForm')?.addEventListener('submit', e => { e.preventDefault(); login(); });
    $('forgotPassword')?.addEventListener('click', sendPasswordRecovery);
    $('togglePass')?.addEventListener('click', togglePassword);
    $('logoutBtn')?.addEventListener('click', logout);
    $('saveBtn')?.addEventListener('click', save);
    $('resetBtn')?.addEventListener('click', resetPrices);
    $('addMenuBtn')?.addEventListener('click', addMenu);
    $('clearOrdersBtn')?.addEventListener('click', clearOrders);
    $('clearVisitsBtn')?.addEventListener('click', clearVisits);
    $('exportOrdersBtn')?.addEventListener('click', exportOrdersCsv);
    $('exportUsersBtn')?.addEventListener('click', exportUsersCsv);
    $('exportVisitsBtn')?.addEventListener('click', exportVisitsCsv);
    $('exportSalesBtn')?.addEventListener('click', exportSalesCsv);
    $('printReportBtn')?.addEventListener('click', printReport);
    $('printEodBtn')?.addEventListener('click', printEodReport);
    $('exportBackupBtn')?.addEventListener('click', exportBackup);
    $('clearLocalDataBtn')?.addEventListener('click', clearLocalAppData);
    $('importBackupInput')?.addEventListener('change', e => {
      const file = e.target.files?.[0];
      if (file) importBackupFile(file);
      e.target.value = '';
    });
    $('saveCloudConfigBtn')?.addEventListener('click', saveCloudConfigFromAdmin);
    $('testCloudConfigBtn')?.addEventListener('click', testCloudConfigFromAdmin);
    $('downloadCloudConfigBtn')?.addEventListener('click', downloadCloudConfigFile);
    $('copyCloudMigrationBtn')?.addEventListener('click', copyCloudMigrationSql);
    $('addToSaleCartBtn')?.addEventListener('click', addToSaleCart);
    $('recordSaleCartBtn')?.addEventListener('click', recordSaleCart);
    $('clearSaleCartBtn')?.addEventListener('click', clearSaleCart);
    $('recordSaleBtn')?.addEventListener('click', recordSale);
    $('addSalesItemBtn')?.addEventListener('click', addSalesItem);
    $('salesItemCategory')?.addEventListener('change', e => {
      $('salesItemCategoryCustom')?.classList.toggle('hidden', e.target.value !== 'Nyingine');
      if (e.target.value !== 'Nyingine' && $('salesItemCategoryCustom')) $('salesItemCategoryCustom').value = '';
    });
    $('clearSalesBtn')?.addEventListener('click', clearSales);
    $('saleItemSelect')?.addEventListener('change', () => {
      if ($('saleTotal')) delete $('saleTotal').dataset.manual;
      updateSaleTotalPreview();
      renderSaleQtyPresets();
    });
    $('saleQty')?.addEventListener('input', () => {
      if ($('saleTotal')) delete $('saleTotal').dataset.manual;
      updateSaleTotalPreview();
    });
    $('saleTotal')?.addEventListener('input', () => {
      if ($('saleTotal')) $('saleTotal').dataset.manual = '1';
      updateSaleTotalPreview();
    });
    $('userSearch')?.addEventListener('input', e => {
      userQuery = e.target.value.trim();
      renderUsers();
    });
    document.querySelectorAll('.user-filter').forEach(btn => {
      btn.addEventListener('click', () => {
        userFilter = btn.dataset.filter || 'all';
        document.querySelectorAll('.user-filter').forEach(b => b.classList.toggle('active', b === btn));
        renderUsers();
      });
    });
    document.querySelectorAll('.report-tab').forEach(btn => {
      btn.addEventListener('click', () => switchReportTab(btn.dataset.tab));
    });
    document.querySelectorAll('.profit-period-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        profitPeriod = btn.dataset.profitPeriod || 'today';
        document.querySelectorAll('.profit-period-tab').forEach(b => {
          b.classList.toggle('active', b.dataset.profitPeriod === profitPeriod);
        });
        renderProfitReport();
      });
    });
    $('exportProfitBtn')?.addEventListener('click', exportProfitCsv);
    $('adminDialogOk')?.addEventListener('click', () => {
      if (adminDialogOkHandler) adminDialogOkHandler();
      else closeAdminDialog();
    });
    $('adminDialogCancel')?.addEventListener('click', closeAdminDialog);
    $('adminDialogBackdrop')?.addEventListener('click', closeAdminDialog);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && $('adminDialog')?.classList.contains('open')) closeAdminDialog();
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        const active = document.activeElement;
        const inPos = $('salesPanel') && !$('salesPanel').classList.contains('hidden');
        const dialogOpen = $('adminDialog')?.classList.contains('open');
        if (inPos && !dialogOpen && hasPerm('sales') && posActiveTab === 'sell') {
          const tag = active?.tagName?.toLowerCase();
          if (tag !== 'textarea' && tag !== 'button' && active?.type !== 'submit') {
            e.preventDefault();
            recordSale();
          }
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    applySellerEntry();
    bindEvents();
    const cfg = window.CleverOrdersCloud?.config?.();
    if (window.supabase?.createClient && cfg?.supabaseUrl && cfg?.supabaseAnonKey) {
      const authClient = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      handlePasswordRecovery();
      authClient.auth.getSession().then(({ data }) => {
        const user = data?.session?.user;
        const role = user?.app_metadata?.role;
        if (user && ['admin', 'manager', 'seller'].includes(role)) {
          createSession(user.email, role, user.app_metadata.branch_id);
          showApp();
        } else { clearSession(); showLogin(); }
      });
    } else showLogin();
  });
})();
