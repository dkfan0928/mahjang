/* ================================================================
   牌局记账 — PWA App Logic (Personal Win/Loss Tracker)
   ================================================================ */

// ==================== Constants ====================

const GAME_TYPES = {
  mahjong: '麻将',
  doudizhu: '斗地主',
  texas: '德州扑克',
  other: '其他'
};

const GAME_ICONS = {
  mahjong: '🀄',
  doudizhu: '🃏',
  texas: '♠️',
  other: '🎲'
};

// ==================== Database ====================

const DB_NAME = 'cardledger-db';
const DB_VERSION = 1;

let db = null;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains('games')) {
        const gs = d.createObjectStore('games', { keyPath: 'id' });
        gs.createIndex('date', 'date', { unique: false });
        gs.createIndex('type', 'type', { unique: false });
      }
    };
    req.onsuccess = (e) => { db = e.target.result; resolve(db); };
    req.onerror = () => reject(req.error);
  });
}

function dbPut(store, obj) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(obj);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function dbGetAll(store) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function dbGet(store, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function dbDelete(store, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ==================== Helpers ====================

function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function fmtDate(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const week = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
  return `${m}月${day}日 周${week}`;
}

function getMonthKey(isoStr) {
  const d = new Date(isoStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function scoreClass(n) {
  if (n > 0) return 'win';
  if (n < 0) return 'loss';
  return 'zero';
}

function fmtAmount(n) {
  if (n > 0) return `+${n}`;
  return `${n}`;
}

function escHtml(s) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return s.replace(/[&<>"']/g, c => map[c]);
}

// ==================== Toast ====================

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 1800);
}

// ==================== Navigation ====================

let currentView = 'dashboard';
let viewHistoryStack = [];

function navigate(view, pushHistory = true) {
  if (view === currentView) return;

  if (pushHistory && currentView !== 'dashboard') {
    viewHistoryStack.push(currentView);
  }

  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const target = document.getElementById('view-' + view);
  if (target) target.classList.add('active');

  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  const tabBtn = document.querySelector(`.tab-btn[data-view="${view}"]`);
  if (tabBtn) tabBtn.classList.add('active');

  const backBtn = document.getElementById('btn-back');
  const titles = { dashboard: '牌局记账', history: '历史记录', stats: '数据统计' };
  document.getElementById('header-title').textContent = titles[view] || '牌局记账';

  if (view === 'dashboard') {
    backBtn.classList.add('hidden');
    viewHistoryStack = [];
  } else {
    backBtn.classList.remove('hidden');
  }

  currentView = view;

  switch (view) {
    case 'dashboard': renderDashboard(); break;
    case 'history': renderHistory(); break;
    case 'stats': renderStats(); break;
  }
}

function goBack() {
  const prev = viewHistoryStack.pop();
  if (prev) {
    navigate(prev, false);
  } else {
    navigate('dashboard', false);
  }
}

// ==================== Dashboard ====================

async function renderDashboard() {
  const games = await dbGetAll('games');
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  let monthNet = 0, monthCount = 0;
  let totalNet = 0;

  for (const g of games) {
    totalNet += g.amount;
    if (getMonthKey(g.date) === thisMonth) {
      monthNet += g.amount;
      monthCount++;
    }
  }

  document.getElementById('stat-month-net').textContent = fmtAmount(monthNet);
  document.getElementById('stat-month-net').className = 'sum-num ' + scoreClass(monthNet);
  document.getElementById('stat-total-net').textContent = fmtAmount(totalNet);
  document.getElementById('stat-total-net').className = 'sum-num ' + scoreClass(totalNet);
  document.getElementById('stat-total-games').textContent = games.length;

  const recent = games.sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created)).slice(0, 8);
  const listEl = document.getElementById('recent-games');
  const emptyEl = document.getElementById('empty-dashboard');

  if (recent.length === 0) {
    listEl.innerHTML = '';
    emptyEl.classList.remove('hidden');
  } else {
    emptyEl.classList.add('hidden');
    listEl.innerHTML = recent.map(g => gameCardHTML(g)).join('');
  }
}

function gameCardHTML(g) {
  return `
    <div class="game-card" onclick="showGameDetail('${g.id}')">
      <div class="game-card-top">
        <span class="game-type-badge">${GAME_ICONS[g.type] || ''} ${GAME_TYPES[g.type] || g.type}</span>
        <span class="game-date">${fmtDate(g.date)}</span>
      </div>
      <span class="game-amount ${scoreClass(g.amount)}">${fmtAmount(g.amount)}</span>
      ${g.notes ? `<div style="font-size:13px;color:var(--text-muted);margin-top:6px">📝 ${escHtml(g.notes)}</div>` : ''}
    </div>
  `;
}

// ==================== History ====================

async function renderHistory() {
  const games = await dbGetAll('games');
  games.sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created));

  const monthSelect = document.getElementById('filter-month');
  const months = [...new Set(games.map(g => getMonthKey(g.date)))].sort().reverse();
  const currentVal = monthSelect.value;
  monthSelect.innerHTML = '<option value="all">全部月份</option>' +
    months.map(m => {
      const [y, mo] = m.split('-');
      return `<option value="${m}">${y}年${mo}月</option>`;
    }).join('');
  monthSelect.value = currentVal;

  applyHistoryFilter(games);
}

function applyHistoryFilter(games) {
  const typeFilter = document.getElementById('filter-type').value;
  const monthFilter = document.getElementById('filter-month').value;

  let filtered = games;
  if (typeFilter !== 'all') filtered = filtered.filter(g => g.type === typeFilter);
  if (monthFilter !== 'all') filtered = filtered.filter(g => getMonthKey(g.date) === monthFilter);

  const listEl = document.getElementById('history-list');
  const emptyEl = document.getElementById('empty-history');

  if (filtered.length === 0) {
    listEl.innerHTML = '';
    emptyEl.classList.remove('hidden');
  } else {
    emptyEl.classList.add('hidden');
    listEl.innerHTML = filtered.map(g => gameCardHTML(g)).join('');
  }
}

// ==================== Statistics ====================

async function renderStats() {
  const games = await dbGetAll('games');

  if (games.length === 0) {
    document.getElementById('stats-content').classList.add('hidden');
    document.getElementById('empty-stats').classList.remove('hidden');
    return;
  }

  document.getElementById('stats-content').classList.remove('hidden');
  document.getElementById('empty-stats').classList.add('hidden');

  let totalGames = games.length;
  let wins = games.filter(g => g.amount > 0).length;
  let losses = games.filter(g => g.amount < 0).length;
  let totalBalance = games.reduce((s, g) => s + g.amount, 0);

  document.getElementById('stat-games').textContent = totalGames;
  document.getElementById('stat-wins').textContent = wins;
  document.getElementById('stat-losses').textContent = losses;

  // Monthly summary
  renderMonthlySummary(games);

  // Yearly summary
  renderYearlySummary(games);

  // Recent results
  const recent = games.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  const recentEl = document.getElementById('stats-recent');
  recentEl.innerHTML = recent.map(g => `
    <div class="game-card" onclick="showGameDetail('${g.id}')">
      <div class="game-card-top">
        <span class="game-type-badge">${GAME_ICONS[g.type] || ''} ${GAME_TYPES[g.type] || g.type}</span>
        <span class="game-date">${fmtDate(g.date)}</span>
      </div>
      <span class="game-amount ${scoreClass(g.amount)}">${fmtAmount(g.amount)}</span>
    </div>
  `).join('');
}

function renderMonthlySummary(games) {
  const container = document.getElementById('stats-monthly');
  if (!container) return;

  const now = new Date();
  const thisYear = now.getFullYear();
  const months = Array.from({ length: 12 }, (_, i) => {
    const key = `${thisYear}-${String(i + 1).padStart(2, '0')}`;
    const monthGames = games.filter(g => getMonthKey(g.date) === key);
    const total = monthGames.reduce((s, g) => s + g.amount, 0);
    return { month: i + 1, total, count: monthGames.length };
  });

  container.innerHTML = months.map(m => {
    const hasData = m.count > 0;
    return `
      <div class="month-cell ${hasData ? '' : 'empty'}">
        <div class="month-cell-name">${m.month}月</div>
        <div class="month-cell-amount ${scoreClass(m.total)}">${hasData ? fmtAmount(m.total) : '-'}</div>
        <div class="month-cell-games">${hasData ? m.count + '局' : ''}</div>
      </div>
    `;
  }).join('');
}

function renderYearlySummary(games) {
  const container = document.getElementById('stats-yearly');
  if (!container) return;

  const yearMap = {};
  for (const g of games) {
    const year = new Date(g.date).getFullYear();
    if (!yearMap[year]) yearMap[year] = { total: 0, count: 0, wins: 0, losses: 0 };
    yearMap[year].total += g.amount;
    yearMap[year].count++;
    if (g.amount > 0) yearMap[year].wins++;
    if (g.amount < 0) yearMap[year].losses++;
  }

  const years = Object.keys(yearMap).sort().reverse();

  if (years.length === 0) {
    container.innerHTML = '<div class="empty-state"><p>暂无数据</p></div>';
    return;
  }

  container.innerHTML = years.map(y => {
    const d = yearMap[y];
    return `
      <div class="yearly-row">
        <div class="yearly-row-left">
          <span class="yearly-row-year">${y}年</span>
          <span class="yearly-row-games">${d.count}局 · ${d.wins}胜${d.losses}负</span>
        </div>
        <span class="yearly-row-amount ${scoreClass(d.total)}">${fmtAmount(d.total)}</span>
      </div>
    `;
  }).join('');
}

// ==================== Game Modal ====================

let editingGameId = null;
let selectedGameType = null;

function showNewGame() {
  editingGameId = null;
  selectedGameType = null;

  document.getElementById('modal-game-title').textContent = '新牌局';
  document.getElementById('game-date').value = todayStr();
  document.getElementById('game-amount').value = '';
  document.getElementById('game-notes').value = '';
  document.getElementById('btn-save-game').textContent = '保存';

  document.querySelectorAll('#game-type-chips .type-chip').forEach(c => c.classList.remove('selected'));
  setWinLoseToggle(true);
  onAmountChange();

  document.getElementById('modal-game').classList.remove('hidden');
  setTimeout(() => document.getElementById('game-amount').focus(), 300);
}

function setWinLoseToggle(isWin) {
  const btnWin = document.getElementById('toggle-win');
  const btnLose = document.getElementById('toggle-lose');
  btnWin.classList.toggle('active', isWin);
  btnLose.classList.toggle('active', !isWin);
}

function setAmount(val) {
  const input = document.getElementById('game-amount');
  input.value = val;
  onAmountChange();
  input.focus();
}

function onAmountChange() {
  const input = document.getElementById('game-amount');
  const val = parseInt(input.value) || 0;
  input.classList.toggle('has-value', val > 0);
}

async function editGame(id) {
  const g = await dbGet('games', id);
  if (!g) return;

  editingGameId = id;
  selectedGameType = g.type;

  document.getElementById('modal-game-title').textContent = '编辑牌局';
  document.getElementById('game-date').value = g.date;
  document.getElementById('game-amount').value = Math.abs(g.amount);
  document.getElementById('game-notes').value = g.notes || '';
  document.getElementById('btn-save-game').textContent = '更新';
  setWinLoseToggle(g.amount > 0);
  onAmountChange();

  document.querySelectorAll('#game-type-chips .type-chip').forEach(c => {
    c.classList.toggle('selected', c.dataset.type === g.type);
  });

  document.getElementById('modal-detail').classList.add('hidden');
  document.getElementById('modal-game').classList.remove('hidden');
}

async function saveGame() {
  if (!selectedGameType) { showToast('请选择玩法'); return; }

  const date = document.getElementById('game-date').value || todayStr();
  const absAmount = parseInt(document.getElementById('game-amount').value) || 0;
  const isWin = document.getElementById('toggle-win').classList.contains('active');
  const amount = isWin ? absAmount : -absAmount;
  const notes = document.getElementById('game-notes').value.trim();

  if (amount === 0) { showToast('请输入输赢金额'); return; }

  const game = {
    id: editingGameId || genId(),
    type: selectedGameType,
    date,
    amount,
    notes,
    created: new Date().toISOString()
  };

  await dbPut('games', game);
  document.getElementById('modal-game').classList.add('hidden');
  showToast(editingGameId ? '已更新' : '已保存');
  renderCurrentView();
  editingGameId = null;
}

// ==================== Game Detail ====================

async function showGameDetail(id) {
  const g = await dbGet('games', id);
  if (!g) return;

  const content = document.getElementById('detail-content');
  content.innerHTML = `
    <div class="detail-meta">
      <span class="game-type-badge">${GAME_ICONS[g.type] || ''} ${GAME_TYPES[g.type] || g.type}</span>
      <span class="detail-date">${fmtDate(g.date)}</span>
    </div>
    <div style="text-align:center;padding:16px 0">
      <span class="game-amount ${scoreClass(g.amount)}" style="font-size:40px">${fmtAmount(g.amount)}</span>
    </div>
    ${g.notes ? `<div class="detail-notes">📝 ${escHtml(g.notes)}</div>` : ''}
  `;

  document.getElementById('btn-delete-game').onclick = () => deleteGame(id);
  document.getElementById('btn-edit-game').onclick = () => editGame(id);
  document.getElementById('modal-detail').classList.remove('hidden');
}

async function deleteGame(id) {
  if (!confirm('确定删除这条记录吗？')) return;
  await dbDelete('games', id);
  document.getElementById('modal-detail').classList.add('hidden');
  showToast('已删除');
  renderCurrentView();
}

function renderCurrentView() {
  switch (currentView) {
    case 'dashboard': renderDashboard(); break;
    case 'history': renderHistory(); break;
    case 'stats': renderStats(); break;
  }
}

// ==================== Event Bindings ====================

function bindEvents() {
  // Tab navigation
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => navigate(btn.dataset.view));
  });

  // Back button
  document.getElementById('btn-back').addEventListener('click', goBack);

  // FAB
  document.getElementById('btn-new-game').addEventListener('click', showNewGame);

  // Game modal
  document.getElementById('btn-close-game').addEventListener('click', () => {
    document.getElementById('modal-game').classList.add('hidden');
    editingGameId = null;
  });
  document.getElementById('btn-save-game').addEventListener('click', saveGame);

  // Game type chips
  document.querySelectorAll('#game-type-chips .type-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#game-type-chips .type-chip').forEach(c => c.classList.remove('selected'));
      chip.classList.add('selected');
      selectedGameType = chip.dataset.type;
    });
  });

  // Win/Lose toggle
  document.getElementById('toggle-win').addEventListener('click', () => setWinLoseToggle(true));
  document.getElementById('toggle-lose').addEventListener('click', () => setWinLoseToggle(false));

  // Detail modal
  document.getElementById('btn-close-detail').addEventListener('click', () => {
    document.getElementById('modal-detail').classList.add('hidden');
  });

  // History filters
  document.getElementById('filter-type').addEventListener('change', () => {
    dbGetAll('games').then(applyHistoryFilter);
  });
  document.getElementById('filter-month').addEventListener('change', () => {
    dbGetAll('games').then(applyHistoryFilter);
  });

  // Amount input Enter key
  document.getElementById('game-amount').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveGame();
  });

  // Close modals on overlay click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.classList.add('hidden');
    });
  });
}

// ==================== Service Worker ====================

function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

// ==================== Init ====================

async function init() {
  await openDB();
  bindEvents();
  registerSW();
  navigate('dashboard', false);
}

document.addEventListener('DOMContentLoaded', init);
