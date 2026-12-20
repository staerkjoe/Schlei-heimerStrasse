
function openSettingsModal() {
  const modal = document.getElementById('settingsModal');
  document.getElementById('settingAppUrl').value = appState.config.scriptUrl || '';
  document.getElementById('settingSecret').value = appState.config.secretToken || '';
  document.getElementById('settingUserA').value = appState.config.userA || 'Johannes';
  document.getElementById('settingUserB').value = appState.config.userB || 'Mitbewohner';
  document.getElementById('settingDemoToggle').checked = appState.config.isDemo;

  updateUserSelectors();
  modal.classList.add('open');
}

function closeSettingsModal() {
  const modal = document.getElementById('settingsModal');
  if (modal) modal.classList.remove('open');
}

function handleSaveSettings() {
  const url = document.getElementById('settingAppUrl').value.trim();
  const secret = document.getElementById('settingSecret').value.trim();
  const userA = document.getElementById('settingUserA').value.trim() || 'Johannes';
  const userB = document.getElementById('settingUserB').value.trim() || 'Mitbewohner';
  const activeUser = document.getElementById('settingActiveUser').value;
  const isDemo = document.getElementById('settingDemoToggle').checked;

  saveConfig({
    scriptUrl: url,
    secretToken: secret,
    userA: userA,
    userB: userB,
    activeUser: activeUser,
    isDemo: isDemo
  });

  updateUserSelectors();
  initUI();
  renderApp();
  closeSettingsModal();
  showToast('Einstellungen gespeichert');

  if (!isDemo && url) {
    syncWithBackend();
  }
}

async function testConnectionAndSync() {
  const btn = document.getElementById('btnTestConnection');
  btn.textContent = 'Verbinde mit Google Apps Script...';
  btn.disabled = true;

  const url = document.getElementById('settingAppUrl').value.trim();
  const secret = document.getElementById('settingSecret').value.trim();

  if (!url) {
    showToast('Bitte Web-App-URL eingeben');
    btn.textContent = '🔄 Verbindung testen & synchronisieren';
    btn.disabled = false;
    return;
  }

  saveConfig({ scriptUrl: url, secretToken: secret, isDemo: false });

  try {
    const res = await callBackend('init', {});
    if (!res.success) throw new Error(res.error || 'Server lehnte Anfrage ab');

    appState.transactions = res.transactions || [];
    appState.items = res.items || [];
    appState.balance = res.balance || calculateBalanceLocally(appState.transactions);
    if (res.config) {
      saveConfig({
        userA: res.config.userA || appState.config.userA,
        userB: res.config.userB || appState.config.userB,
        isDemo: false
      });
    }

    saveCache();
    updateUserSelectors();
    initUI();
    renderApp();

    showToast('Erfolgreich mit Google Sheets verbunden! 🚀');
    closeSettingsModal();

  } catch (err) {
    console.error('Verbindungsfehler:', err);
    showToast('Verbindung fehlgeschlagen: ' + err.message);
  } finally {
    btn.textContent = '🔄 Verbindung testen & synchronisieren';
    btn.disabled = false;
  }
}

async function syncWithBackend() {
  try {
    const statusDot = document.getElementById('statusDot');
    const statusText = document.getElementById('statusText');
    if (statusDot) statusDot.className = 'status-dot';
    if (statusText) statusText.textContent = 'Synchronisiere...';

    const res = await callBackend('init', {});
    if (res.success) {
      appState.transactions = res.transactions || [];
      appState.items = res.items || [];
      appState.balance = res.balance || calculateBalanceLocally(appState.transactions);
      saveCache();
      renderApp();
      if (statusText) statusText.textContent = 'Online';
    }
  } catch (err) {
    console.warn('Hintergrund-Sync fehlgeschlagen:', err);
    const statusDot = document.getElementById('statusDot');
    const statusText = document.getElementById('statusText');
    if (statusDot) statusDot.className = 'status-dot offline';
    if (statusText) statusText.textContent = 'Offline (Cache)';
  }
}

function initSettingsListeners() {
  document.getElementById('openSettingsBtn').addEventListener('click', openSettingsModal);
  document.getElementById('btnCloseSettings').addEventListener('click', closeSettingsModal);
  document.getElementById('btnSaveSettings').addEventListener('click', handleSaveSettings);
  document.getElementById('btnTestConnection').addEventListener('click', testConnectionAndSync);
  document.getElementById('demoBannerBtn').addEventListener('click', openSettingsModal);
}
