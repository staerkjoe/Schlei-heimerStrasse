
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

  if (!isDemo && !url) {
    showToast('Demo-Modus aus: Bitte zuerst die Web-App-URL eingeben');
    return;
  }

  const demoChanged = isDemo !== appState.config.isDemo;

  saveConfig({
    scriptUrl: url,
    secretToken: secret,
    userA: userA,
    userB: userB,
    activeUser: activeUser,
    isDemo: isDemo
  });

  if (demoChanged) swapDataset(isDemo);

  updateUserSelectors();
  initUI();
  renderApp();
  closeSettingsModal();
  showToast('Einstellungen gespeichert');

  if (isDemo) {
    setSyncStatus('demo');
  } else {
    syncWithBackend();
  }
}

function swapDataset(toDemo) {
  if (toDemo) {
    appState.transactions = [...MOCK_DATA.transactions];
    appState.items = [...MOCK_DATA.items];
    appState.balance = calculateBalanceLocally(appState.transactions);
    return;
  }
  let data = {};
  try {
    data = JSON.parse(localStorage.getItem(STORAGE_KEYS.CACHED_DATA)) || {};
  } catch (e) {
    console.warn('Cache ungültig:', e);
  }
  appState.transactions = (data.transactions || []).filter(t => !String(t.id).startsWith('txn_mock_'));
  appState.items = (data.items || []).filter(i => !String(i.id).startsWith('item_mock_'));
  appState.balance = calculateBalanceLocally(appState.transactions);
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

  const wasDemo = appState.config.isDemo;
  saveConfig({ scriptUrl: url, secretToken: secret, isDemo: false });
  if (wasDemo) swapDataset(false);
  setSyncStatus('syncing');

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

    setSyncStatus('online');
    showToast('Erfolgreich mit Google Sheets verbunden! 🚀');
    closeSettingsModal();

  } catch (err) {
    console.error('Verbindungsfehler:', err);
    setSyncStatus('offline');
    showToast('Verbindung fehlgeschlagen: ' + err.message);
  } finally {
    btn.textContent = '🔄 Verbindung testen & synchronisieren';
    btn.disabled = false;
  }
}

async function syncWithBackend() {
  if (appState.config.isDemo) {
    setSyncStatus('demo');
    return;
  }
  try {
    setSyncStatus('syncing');
    const res = await callBackend('init', {});
    if (!res.success) throw new Error(res.error || 'Server lehnte Anfrage ab');
    if (appState.config.isDemo) return;
    appState.transactions = res.transactions || [];
    appState.items = res.items || [];
    appState.balance = res.balance || calculateBalanceLocally(appState.transactions);
    saveCache();
    renderApp();
    setSyncStatus('online');
  } catch (err) {
    console.warn('Hintergrund-Sync fehlgeschlagen:', err);
    setSyncStatus('offline');
  }
}

function initSettingsListeners() {
  if (appState.config.isDemo) setSyncStatus('demo');
  document.getElementById('openSettingsBtn').addEventListener('click', openSettingsModal);
  document.getElementById('btnCloseSettings').addEventListener('click', closeSettingsModal);
  document.getElementById('btnSaveSettings').addEventListener('click', handleSaveSettings);
  document.getElementById('btnTestConnection').addEventListener('click', testConnectionAndSync);
  document.getElementById('demoBannerBtn').addEventListener('click', openSettingsModal);
}
