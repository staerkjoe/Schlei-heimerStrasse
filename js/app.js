/**
 * WG-Kasse Schleißheimer Straße - Bootstrap, Tabs und Rendering-Einstieg
 */

document.addEventListener('DOMContentLoaded', () => {
  initUI();
  initAppListeners();
  initSettingsListeners();
  initCaptureListeners();
  initReviewListeners();
  initSaldoListeners();
  initAnalyseListeners();
  initPantryListeners();
  loadCachedOrInitialData();
  updateUserSelectors();
  renderApp();

  if (appState.config.scriptUrl && !appState.config.isDemo) {
    syncWithBackend();
  }
});

function initUI() {
  setTodayInDateFields(['manualDate', 'reviewDate', 'settleDate']);

  const demoBanner = document.getElementById('demoBanner');
  if (demoBanner) {
    demoBanner.style.display = appState.config.isDemo ? 'flex' : 'none';
  }
}

function initAppListeners() {
  document.querySelectorAll('.bottom-nav .nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');
      switchTab(targetTab);
    });
  });

  document.addEventListener('click', event => {
    if (event.target.classList && event.target.classList.contains('modal-overlay')) {
      event.target.classList.remove('open');
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const open = document.querySelectorAll('.modal-overlay.open');
    if (open.length) open[open.length - 1].classList.remove('open');
  });

  const activeUserBadge = document.getElementById('activeUserBadge');
  if (activeUserBadge) {
    activeUserBadge.addEventListener('click', toggleActiveUser);
  }
}

function switchTab(tabId) {
  appState.activeTab = tabId;
  document.querySelectorAll('.tab-view').forEach(view => {
    view.classList.toggle('active', view.id === tabId);
  });
  document.querySelectorAll('.bottom-nav .nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-tab') === tabId);
  });

  if (tabId === 'tab-analyse') {
    renderAnalytics();
  } else if (tabId === 'tab-zuletzt') {
    renderPantry();
  }
}

function toggleActiveUser() {
  const nextUser = appState.config.activeUser === appState.config.userA ? appState.config.userB : appState.config.userA;
  appState.config.activeUser = nextUser;
  saveConfig({ activeUser: nextUser });
  updateUserSelectors();
  renderSaldo();
  showToast(`Aktiver Nutzer gewechselt zu: ${nextUser}`);
}

function setUserOptions(select, userA, userB, selected) {
  if (!select) return;
  select.innerHTML = '';
  [userA, userB].forEach(name => select.add(new Option(name, name)));
  if (selected !== undefined) select.value = selected;
}

function updateUserSelectors() {
  const userA = appState.config.userA || 'Johannes';
  const userB = appState.config.userB || 'David';
  const activeUser = appState.config.activeUser || userA;

  const badgeName = document.getElementById('activeUserName');
  if (badgeName) badgeName.textContent = activeUser;

  setUserOptions(document.getElementById('manualPayer'), userA, userB, activeUser);
  setUserOptions(document.getElementById('reviewPayer'), userA, userB, activeUser);
  setUserOptions(document.getElementById('settlePayer'), userA, userB);
  setUserOptions(document.getElementById('settingActiveUser'), userA, userB, activeUser);

  // Analytics Labels
  const userALabel = document.getElementById('statUserALabel');
  const userBLabel = document.getElementById('statUserBLabel');
  if (userALabel) userALabel.textContent = userA;
  if (userBLabel) userBLabel.textContent = userB;
}

function renderApp() {
  renderSaldo();
  renderTransactions();
  renderRecentItems();
  if (appState.activeTab === 'tab-analyse') renderAnalytics();
}
