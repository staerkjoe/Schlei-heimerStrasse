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

function updateUserSelectors() {
  const userA = appState.config.userA || 'Johannes';
  const userB = appState.config.userB || 'Mitbewohner';
  const activeUser = appState.config.activeUser || userA;

  // Header Badge
  const badgeName = document.getElementById('activeUserName');
  if (badgeName) badgeName.textContent = activeUser;

  // Manual Payer
  const manualPayer = document.getElementById('manualPayer');
  if (manualPayer) {
    manualPayer.innerHTML = `
      <option value="${userA}">${userA}</option>
      <option value="${userB}">${userB}</option>
    `;
    manualPayer.value = activeUser;
  }

  // Review Payer
  const reviewPayer = document.getElementById('reviewPayer');
  if (reviewPayer) {
    reviewPayer.innerHTML = `
      <option value="${userA}">${userA}</option>
      <option value="${userB}">${userB}</option>
    `;
    reviewPayer.value = activeUser;
  }

  // Settle Payer
  const settlePayer = document.getElementById('settlePayer');
  if (settlePayer) {
    settlePayer.innerHTML = `
      <option value="${userA}">${userA}</option>
      <option value="${userB}">${userB}</option>
    `;
  }

  // Settings active user
  const settingActiveUser = document.getElementById('settingActiveUser');
  if (settingActiveUser) {
    settingActiveUser.innerHTML = `
      <option value="${userA}">${userA}</option>
      <option value="${userB}">${userB}</option>
    `;
    settingActiveUser.value = activeUser;
  }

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
